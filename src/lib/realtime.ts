import "server-only";
import pg from "pg";
import { connectionConfig, isPooledConnection } from "./dbconfig";
import type { ChangeEntity } from "./types";

/**
 * Real-time fan-out.
 *
 * Every write to the database fires a Postgres `NOTIFY board_changes` (see the
 * triggers in db/migrations/001_init.sql). This module keeps ONE dedicated
 * connection listening on that channel and relays each notification to all
 * browsers connected to /api/stream over Server-Sent Events.
 *
 * Because the signal comes from the database itself, changes made by any
 * process - another server instance, psql, a migration - still reach every
 * browser.
 */

type Subscriber = (entity: ChangeEntity) => void;

type Hub = {
  subscribers: Set<Subscriber>;
  client: pg.Client | null;
  connecting: Promise<void> | null;
};

const globalForRealtime = globalThis as unknown as { __yuantaHub?: Hub };

// Logged at most once per process, not once per connection attempt.
let warnedAboutPooler = false;

function hub(): Hub {
  if (!globalForRealtime.__yuantaHub) {
    globalForRealtime.__yuantaHub = { subscribers: new Set(), client: null, connecting: null };
  }
  return globalForRealtime.__yuantaHub;
}

function broadcast(entity: ChangeEntity) {
  for (const subscriber of hub().subscribers) {
    try {
      subscriber(entity);
    } catch {
      // A dead SSE stream must not break delivery to the others.
    }
  }
}

async function ensureListener(): Promise<void> {
  const h = hub();
  if (h.client) return;
  if (h.connecting) return h.connecting;

  h.connecting = (async () => {
    if (isPooledConnection() && !warnedAboutPooler) {
      warnedAboutPooler = true;
      console.warn(
        "[realtime] DATABASE_URL looks like a connection pooler. Transaction-mode " +
          "poolers never deliver LISTEN/NOTIFY, so live updates will not arrive and " +
          "browsers will fall back to polling. Point DATABASE_URL at the direct " +
          "(non-pooled) endpoint instead.",
      );
    }

    const client = new pg.Client(connectionConfig());

    const reset = () => {
      if (hub().client === client) hub().client = null;
    };
    client.on("error", reset);
    client.on("end", reset);
    client.on("notification", (message) => {
      if (!message.payload) return;
      try {
        const parsed = JSON.parse(message.payload) as { entity?: ChangeEntity };
        if (parsed.entity) broadcast(parsed.entity);
      } catch {
        // Ignore malformed payloads rather than killing the listener.
      }
    });

    await client.connect();
    await client.query("LISTEN board_changes");
    hub().client = client;
  })();

  try {
    await h.connecting;
  } finally {
    h.connecting = null;
  }
}

export async function subscribe(subscriber: Subscriber): Promise<() => void> {
  hub().subscribers.add(subscriber);
  try {
    await ensureListener();
  } catch {
    // If the listener cannot start, clients fall back to the periodic refetch
    // driven by the heartbeat on the SSE route.
  }
  return () => {
    const h = hub();
    h.subscribers.delete(subscriber);
    // Nobody is watching any more, so let the database connection go. A
    // serverless Postgres such as Neon can only auto-suspend once nothing holds
    // a connection open, and an idle LISTEN would keep it billing all night.
    if (h.subscribers.size === 0 && h.client) {
      const client = h.client;
      h.client = null;
      void client.end().catch(() => {});
    }
  };
}

/**
 * Re-checks the listener connection. Called on each SSE heartbeat so a dropped
 * database connection is re-established without user action.
 */
export async function keepAlive(): Promise<void> {
  if (hub().subscribers.size === 0) return;
  await ensureListener().catch(() => {});
}

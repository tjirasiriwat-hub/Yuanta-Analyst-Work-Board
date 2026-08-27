import "server-only";
import pg from "pg";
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
    const sslMode = (process.env.DATABASE_SSL ?? "").toLowerCase();
    const client = new pg.Client({
      connectionString: process.env.DATABASE_URL,
      ssl: ["require", "true", "1"].includes(sslMode) ? { rejectUnauthorized: false } : undefined,
    });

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
    hub().subscribers.delete(subscriber);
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

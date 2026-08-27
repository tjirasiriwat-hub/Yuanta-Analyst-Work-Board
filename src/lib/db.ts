import "server-only";
import { Pool, type PoolClient } from "pg";
import { connectionConfig } from "./dbconfig";

// A single pool is shared across route handlers. In development Next.js reloads
// modules on every change, so the pool is cached on globalThis to avoid leaking
// connections.
const globalForDb = globalThis as unknown as { __yuantaPool?: Pool };

function createPool(): Pool {
  return new Pool({
    ...connectionConfig(),
    max: 10,
    idleTimeoutMillis: 30_000,
  });
}

export function pool(): Pool {
  if (!globalForDb.__yuantaPool) globalForDb.__yuantaPool = createPool();
  return globalForDb.__yuantaPool;
}

export async function query<T extends object = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const result = await pool().query(text, params as never[]);
  return result.rows as T[];
}

/** Runs `fn` inside a transaction, rolling back on any thrown error. */
export async function transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

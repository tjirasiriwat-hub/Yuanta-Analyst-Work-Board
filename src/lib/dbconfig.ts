import "server-only";
import type { ClientConfig } from "pg";

/**
 * Connection settings shared by the query pool and the real-time listener.
 *
 * DATABASE_SSL:
 *   require / true / 1  - TLS with full certificate verification. Correct for
 *                         Neon, Render, RDS and anything with a public CA cert.
 *   no-verify           - TLS without verifying the certificate. Only for a
 *                         server using a self-signed cert on a trusted network.
 *   disable / unset     - no TLS. Local development only.
 */
export function connectionConfig(): ClientConfig {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local and point it at your PostgreSQL database.",
    );
  }

  const mode = (process.env.DATABASE_SSL ?? "").toLowerCase();
  let ssl: ClientConfig["ssl"];
  if (["require", "true", "1"].includes(mode)) {
    // Verifying the certificate is what makes TLS worth having: without it the
    // connection is still encrypted but open to a man-in-the-middle.
    ssl = { rejectUnauthorized: true };
  } else if (mode === "no-verify") {
    ssl = { rejectUnauthorized: false };
  } else {
    ssl = undefined;
  }

  return { connectionString, ssl };
}

/**
 * True when DATABASE_URL points at a connection pooler (Neon's `-pooler` host,
 * or a PgBouncer port). Poolers run in transaction mode, where LISTEN/NOTIFY
 * silently never delivers - so the real-time channel would appear to work and
 * simply never fire. Callers warn rather than fail, since queries still work.
 */
export function isPooledConnection(): boolean {
  const url = process.env.DATABASE_URL ?? "";
  return /-pooler\./.test(url) || /:6543\b/.test(url) || /pgbouncer=true/.test(url);
}

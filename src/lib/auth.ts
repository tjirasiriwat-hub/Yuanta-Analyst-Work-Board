import "server-only";
import type { NextRequest } from "next/server";

/**
 * Authentication seam.
 *
 * Version 1 is an internal, link-shared board with no per-user login, so this
 * always allows the request. Every API route already calls it, which means
 * adding real authentication later is a change to this one file:
 *
 *   - verify a session cookie / SSO header here,
 *   - return `{ ok: false }` to have the route answer 401,
 *   - use `actor` for an audit trail column.
 *
 * The database is never exposed to the browser: credentials live only in
 * server-side environment variables, so no client can write to it directly.
 */
export type Principal = { ok: true; actor: string } | { ok: false };

export function authorize(_request: NextRequest): Principal {
  return { ok: true, actor: "team" };
}

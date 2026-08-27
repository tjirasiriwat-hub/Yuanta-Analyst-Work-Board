import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { authorize } from "./auth";
import type { FieldErrors } from "./validation";

export function jsonError(
  message: string,
  status: number,
  extra: Record<string, unknown> = {},
): NextResponse {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export function validationError(fields: FieldErrors): NextResponse {
  return jsonError("validation_failed", 422, { fields });
}

/** 409 - the row changed since the client loaded it (optimistic locking). */
export function conflictError(): NextResponse {
  return jsonError("stale_record", 409);
}

export async function readBody(request: NextRequest): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Wraps a route handler with authorization and uniform error reporting. */
export function handler(
  fn: (request: NextRequest, context: { params: Promise<Record<string, string>> }) => Promise<Response>,
) {
  return async (request: NextRequest, context: { params: Promise<Record<string, string>> }) => {
    if (!authorize(request).ok) return jsonError("unauthorized", 401);
    try {
      return await fn(request, context);
    } catch (error) {
      const err = error as { code?: string; constraint?: string; message?: string };
      // Unique analyst name
      if (err.code === "23505") return jsonError("duplicate", 409);
      // Referenced analyst still has historical rows
      if (err.code === "23503") return jsonError("in_use", 409);
      if (err.code === "22P02" || err.code === "23514") return jsonError("invalid_input", 400);
      console.error("[api]", err.message ?? error);
      return jsonError("server_error", 500);
    }
  };
}

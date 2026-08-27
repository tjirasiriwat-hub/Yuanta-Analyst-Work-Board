import { NextResponse } from "next/server";
import { conflictError, handler, jsonError, readBody, validationError } from "@/lib/api";
import { analystUsage, deleteAnalyst, updateAnalyst } from "@/lib/repository";
import { cleanText, E } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const PUT = handler(async (request, { params }) => {
  const { id } = await params;
  const body = await readBody(request);
  const name = cleanText(body.name);
  if (!name) return validationError({ name: E.required });
  if (name.length > 120) return validationError({ name: E.tooLong });

  const active = body.active === undefined ? true : Boolean(body.active);
  const result = await updateAnalyst(id, name, active, cleanText(body.updated_at) || null);
  if (result === "missing") return jsonError("not_found", 404);
  if (result === "stale") return conflictError();
  return NextResponse.json({ data: result });
});

export const DELETE = handler(async (_request, { params }) => {
  const { id } = await params;
  // Historical data is never destroyed on the user's behalf: an analyst who
  // already appears on a publication or a meeting must be set inactive instead.
  const usage = await analystUsage(id);
  if (usage > 0) return jsonError("in_use", 409, { usage });
  const deleted = await deleteAnalyst(id);
  return deleted ? NextResponse.json({ data: { id } }) : jsonError("not_found", 404);
});

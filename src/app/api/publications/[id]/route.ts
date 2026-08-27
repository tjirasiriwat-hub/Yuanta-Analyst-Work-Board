import { NextResponse } from "next/server";
import { conflictError, handler, jsonError, readBody, validationError } from "@/lib/api";
import { deletePublication, updatePublication } from "@/lib/repository";
import { cleanText, validatePublication } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const PUT = handler(async (request, { params }) => {
  const { id } = await params;
  const body = await readBody(request);
  const parsed = validatePublication(body);
  if (parsed.errors) return validationError(parsed.errors);

  const result = await updatePublication(id, parsed.data, cleanText(body.updated_at) || null);
  if (result === "missing") return jsonError("not_found", 404);
  if (result === "stale") return conflictError();
  return NextResponse.json({ data: result });
});

export const DELETE = handler(async (_request, { params }) => {
  const { id } = await params;
  const deleted = await deletePublication(id);
  return deleted ? NextResponse.json({ data: { id } }) : jsonError("not_found", 404);
});

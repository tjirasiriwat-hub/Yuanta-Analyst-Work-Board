import { NextResponse } from "next/server";
import { handler, readBody, validationError } from "@/lib/api";
import { createAnalyst, listAnalysts } from "@/lib/repository";
import { cleanText, E } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const GET = handler(async () => NextResponse.json({ data: await listAnalysts() }));

export const POST = handler(async (request) => {
  const body = await readBody(request);
  const name = cleanText(body.name);
  if (!name) return validationError({ name: E.required });
  if (name.length > 120) return validationError({ name: E.tooLong });
  const active = body.active === undefined ? true : Boolean(body.active);
  return NextResponse.json({ data: await createAnalyst(name, active) }, { status: 201 });
});

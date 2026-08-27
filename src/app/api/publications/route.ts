import { NextResponse } from "next/server";
import { handler, readBody, validationError } from "@/lib/api";
import { createPublication, listPublications } from "@/lib/repository";
import { validatePublication } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const GET = handler(async (request) => {
  const p = request.nextUrl.searchParams;
  const data = await listPublications({
    from: p.get("from"),
    to: p.get("to"),
    stock: p.get("stock"),
    analystId: p.get("analyst"),
    researchType: p.get("type"),
  });
  return NextResponse.json({ data });
});

export const POST = handler(async (request) => {
  const parsed = validatePublication(await readBody(request));
  if (parsed.errors) return validationError(parsed.errors);
  return NextResponse.json({ data: await createPublication(parsed.data) }, { status: 201 });
});

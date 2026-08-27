import { NextResponse } from "next/server";
import { handler, readBody, validationError } from "@/lib/api";
import { createMeeting, listMeetings } from "@/lib/repository";
import { validateMeeting } from "@/lib/validation";

export const dynamic = "force-dynamic";

export const GET = handler(async (request) => {
  const p = request.nextUrl.searchParams;
  const data = await listMeetings({
    from: p.get("from"),
    to: p.get("to"),
    analystId: p.get("analyst"),
  });
  return NextResponse.json({ data });
});

export const POST = handler(async (request) => {
  const parsed = validateMeeting(await readBody(request));
  if (parsed.errors) return validationError(parsed.errors);
  return NextResponse.json({ data: await createMeeting(parsed.data) }, { status: 201 });
});

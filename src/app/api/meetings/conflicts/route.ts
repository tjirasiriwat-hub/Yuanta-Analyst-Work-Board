import { NextResponse } from "next/server";
import { handler } from "@/lib/api";
import { findScheduleConflicts } from "@/lib/repository";

export const dynamic = "force-dynamic";

/**
 * Reports other meetings already booked for the same analyst at the same slot.
 * Purely advisory - the UI shows a warning and still lets the user save.
 */
export const GET = handler(async (request) => {
  const p = request.nextUrl.searchParams;
  const analyst = p.get("analyst");
  const date = p.get("date");
  const time = p.get("time");
  if (!analyst || !date || !time) return NextResponse.json({ data: [] });
  const data = await findScheduleConflicts(analyst, date, time.slice(0, 5), p.get("exclude"));
  return NextResponse.json({ data });
});

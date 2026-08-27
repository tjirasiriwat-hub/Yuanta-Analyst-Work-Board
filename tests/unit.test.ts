import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addDays,
  formatDate,
  parseDMY,
  formatLongDate,
  formatMonthLabel,
  meetingTimeSlots,
  monthsBetween,
} from "../src/lib/dates.ts";
import { validateMeeting, validatePublication, cleanSymbol } from "../src/lib/validation.ts";

test("dates render as DD/MM/YYYY with a Gregorian year", () => {
  assert.equal(formatDate("2026-08-27"), "27/08/2026");
  assert.equal(formatLongDate("2026-08-27", "en"), "27 August 2026");
  assert.equal(formatLongDate("2026-08-27", "th"), "27 สิงหาคม 2026");
  assert.equal(formatMonthLabel("2026-08", "en"), "Aug 2026");
});

test("addDays crosses month and year boundaries", () => {
  assert.equal(addDays("2026-08-31", 1), "2026-09-01");
  assert.equal(addDays("2026-01-01", -1), "2025-12-31");
});

test("meeting slots run 07:00-20:00 every 15 minutes", () => {
  const slots = meetingTimeSlots();
  assert.equal(slots[0], "07:00");
  assert.equal(slots[1], "07:15");
  assert.equal(slots.at(-1), "20:00");
  assert.equal(slots.length, 53);
});

test("monthsBetween fills every month inclusively", () => {
  assert.deepEqual(monthsBetween("2025-11-01", "2026-02-01"), [
    "2025-11",
    "2025-12",
    "2026-01",
    "2026-02",
  ]);
});

test("stock symbols are trimmed and uppercased", () => {
  assert.equal(cleanSymbol("  advanc "), "ADVANC");
});

test("publication validation reports each missing field", () => {
  const result = validatePublication({});
  assert.equal(result.data, null);
  assert.deepEqual(Object.keys(result.errors!).sort(), [
    "analyst_ids",
    "publication_date",
    "research_type",
    "stock_symbol",
  ]);
});

test("Other research type requires a description", () => {
  const base = {
    publication_date: "2026-08-27",
    stock_symbol: "STA",
    research_type: "other",
    analyst_ids: ["a"],
  };
  assert.equal(validatePublication(base).errors?.other_type, "required");
  const ok = validatePublication({ ...base, other_type: " Sector Outlook " });
  assert.equal(ok.data?.other_type, "Sector Outlook");
});

test("a non-Other publication never keeps an other_type", () => {
  const result = validatePublication({
    publication_date: "2026-08-27",
    stock_symbol: "STA",
    research_type: "analyst_note",
    other_type: "ignored",
    analyst_ids: ["a"],
  });
  assert.equal(result.data?.other_type, null);
});

test("the same analyst cannot be credited twice", () => {
  const result = validatePublication({
    publication_date: "2026-08-27",
    stock_symbol: "STA",
    research_type: "analyst_note",
    analyst_ids: ["a", "a"],
  });
  assert.equal(result.errors?.analyst_ids, "duplicate_analyst");
});

test("meeting time must sit inside the 07:00-20:00 window", () => {
  const base = {
    analyst_id: "a",
    company_symbol: "GULF",
    meeting_date: "2026-08-27",
    meeting_type: "analyst_meeting",
  };
  assert.equal(validateMeeting({ ...base, meeting_time: "06:45" }).errors?.meeting_time, "invalid_time");
  assert.equal(validateMeeting({ ...base, meeting_time: "20:15" }).errors?.meeting_time, "invalid_time");
  assert.equal(validateMeeting({ ...base, meeting_time: "20:00" }).errors, null);
  assert.equal(validateMeeting({ ...base, meeting_time: "07:00:00" }).data?.meeting_time, "07:00");
});

test("meeting validation reports each missing field", () => {
  const result = validateMeeting({});
  assert.deepEqual(Object.keys(result.errors!).sort(), [
    "analyst_id",
    "company_symbol",
    "meeting_date",
    "meeting_time",
    "meeting_type",
  ]);
});

test("parseDMY accepts what people actually type", () => {
  assert.equal(parseDMY("27/08/2026"), "2026-08-27");
  assert.equal(parseDMY("7/8/2026"), "2026-08-07");
  assert.equal(parseDMY("27-08-2026"), "2026-08-27");
  assert.equal(parseDMY("27.08.2026"), "2026-08-27");
  assert.equal(parseDMY("27082026"), "2026-08-27");
  assert.equal(parseDMY("29/02/2024"), "2024-02-29");
});

test("parseDMY rejects dates that do not exist", () => {
  assert.equal(parseDMY("31/02/2026"), null);
  assert.equal(parseDMY("29/02/2025"), null);
  assert.equal(parseDMY("08/27/2026"), null);
  assert.equal(parseDMY("2026-08-27"), null);
  assert.equal(parseDMY(""), null);
  assert.equal(parseDMY("not a date"), null);
});

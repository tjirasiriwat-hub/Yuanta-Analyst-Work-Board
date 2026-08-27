/**
 * End-to-end API check against a running server.
 *   BASE_URL=http://127.0.0.1:3000 node scripts/smoke.mjs
 * Exercises every write path, then cleans up after itself.
 */
const BASE = process.env.BASE_URL ?? "http://127.0.0.1:3000";

let passed = 0;
const failures = [];

function check(name, condition, detail = "") {
  if (condition) {
    passed++;
    console.log(`  ok   ${name}`);
  } else {
    failures.push(`${name}${detail ? ` - ${detail}` : ""}`);
    console.log(`  FAIL ${name}${detail ? ` - ${detail}` : ""}`);
  }
}

async function call(method, path, body) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let payload = {};
  try {
    payload = JSON.parse(text);
  } catch {
    payload = { raw: text.slice(0, 200) };
  }
  return { status: response.status, ...payload };
}

const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};
const stamp = Date.now();

console.log(`\nRunning API checks against ${BASE}\n`);

// --------------------------------------------------------------- analysts
console.log("Analysts");
const a1 = await call("POST", "/api/analysts", { name: `Smoke A ${stamp}` });
check("create analyst", a1.status === 201 && a1.data?.id);
const a2 = await call("POST", "/api/analysts", { name: `Smoke B ${stamp}` });
check("create second analyst", a2.status === 201);
const a3 = await call("POST", "/api/analysts", { name: `Smoke C ${stamp}` });
check("create third analyst", a3.status === 201);

check(
  "blank analyst name rejected",
  (await call("POST", "/api/analysts", { name: "   " })).status === 422,
);
check(
  "duplicate analyst name rejected",
  (await call("POST", "/api/analysts", { name: `smoke a ${stamp}` })).status === 409,
);

const renamed = await call("PUT", `/api/analysts/${a1.data.id}`, {
  name: `Smoke A renamed ${stamp}`,
  active: true,
  updated_at: a1.data.updated_at,
});
check("rename analyst", renamed.status === 200 && renamed.data.name.includes("renamed"));
check(
  "stale analyst update is rejected (optimistic locking)",
  (
    await call("PUT", `/api/analysts/${a1.data.id}`, {
      name: "Should not apply",
      active: true,
      updated_at: a1.data.updated_at,
    })
  ).status === 409,
);

// --------------------------------------------------------- publications
console.log("\nResearch publications");
const p1 = await call("POST", "/api/publications", {
  publication_date: day(-1),
  stock_symbol: " advanc ",
  research_type: "company_update",
  analyst_ids: [a1.data.id, a2.data.id],
});
check("create publication with two analysts", p1.status === 201 && p1.data?.analysts.length === 2);
check("stock symbol trimmed and uppercased", p1.data?.stock_symbol === "ADVANC");

const p2 = await call("POST", "/api/publications", {
  publication_date: day(-1),
  stock_symbol: "AAA",
  research_type: "other",
  other_type: "Sector Outlook",
  analyst_ids: [a3.data.id],
});
check("create Other publication", p2.status === 201 && p2.data.other_type === "Sector Outlook");

check(
  "Other without a description is rejected",
  (
    await call("POST", "/api/publications", {
      publication_date: day(0),
      stock_symbol: "BBB",
      research_type: "other",
      analyst_ids: [a1.data.id],
    })
  ).fields?.other_type === "required",
);
check(
  "publication with no analyst is rejected",
  (
    await call("POST", "/api/publications", {
      publication_date: day(0),
      stock_symbol: "BBB",
      research_type: "analyst_note",
      analyst_ids: [],
    })
  ).fields?.analyst_ids === "required",
);
check(
  "duplicate analyst on one publication is rejected",
  (
    await call("POST", "/api/publications", {
      publication_date: day(0),
      stock_symbol: "BBB",
      research_type: "analyst_note",
      analyst_ids: [a1.data.id, a1.data.id],
    })
  ).fields?.analyst_ids === "duplicate_analyst",
);

const p1Updated = await call("PUT", `/api/publications/${p1.data.id}`, {
  publication_date: day(-1),
  stock_symbol: "ADVANC",
  research_type: "earnings_results",
  analyst_ids: [a1.data.id],
  updated_at: p1.data.updated_at,
});
check(
  "edit publication and reduce it to one analyst",
  p1Updated.status === 200 &&
    p1Updated.data.research_type === "earnings_results" &&
    p1Updated.data.analysts.length === 1,
);

// sorting: newest date first, then stock A-Z
const sorted = await call("GET", `/api/publications?from=${day(-1)}&to=${day(-1)}`);
const symbols = sorted.data.map((p) => p.stock_symbol);
check(
  "same-day publications sort by stock A-Z",
  JSON.stringify(symbols) === JSON.stringify([...symbols].sort()),
  symbols.join(","),
);
const all = await call("GET", "/api/publications");
const dates = all.data.map((p) => p.publication_date);
check(
  "publications sort newest date first",
  JSON.stringify(dates) === JSON.stringify([...dates].sort().reverse()),
);

// filters
check(
  "filter by stock",
  (await call("GET", "/api/publications?stock=ADVANC")).data.every((p) =>
    p.stock_symbol.includes("ADVANC"),
  ),
);
check(
  "filter by research type",
  (await call("GET", "/api/publications?type=other")).data.every((p) => p.research_type === "other"),
);
check(
  "filter by analyst",
  (await call("GET", `/api/publications?analyst=${a3.data.id}`)).data.every((p) =>
    p.analysts.some((x) => x.id === a3.data.id),
  ),
);
check(
  "filter by date range",
  (await call("GET", `/api/publications?from=${day(-1)}&to=${day(-1)}`)).data.every(
    (p) => p.publication_date === day(-1),
  ),
);

// --------------------------------------------------------------- meetings
console.log("\nMeetings");
const m1 = await call("POST", "/api/meetings", {
  analyst_id: a1.data.id,
  company_symbol: " sta ",
  meeting_date: day(0),
  meeting_time: "09:00",
  meeting_type: "analyst_meeting",
});
check("create meeting", m1.status === 201 && m1.data.company_symbol === "STA");

const m2 = await call("POST", "/api/meetings", {
  analyst_id: a2.data.id,
  company_symbol: "GULF",
  meeting_date: day(0),
  meeting_time: "09:00",
  meeting_type: "company_visit",
});
check("two analysts may share the same slot", m2.status === 201);

const m3 = await call("POST", "/api/meetings", {
  analyst_id: a1.data.id,
  company_symbol: "MGC",
  meeting_date: day(0),
  meeting_time: "09:00",
  meeting_type: "plant_visit",
});
check("double booking the same analyst is allowed (warning only)", m3.status === 201);

const conflicts = await call(
  "GET",
  `/api/meetings/conflicts?analyst=${a1.data.id}&date=${day(0)}&time=09:00&exclude=${m3.data.id}`,
);
check("conflict endpoint reports the other booking", conflicts.data.length === 1);
check(
  "conflict endpoint is quiet for a free slot",
  (
    await call(
      "GET",
      `/api/meetings/conflicts?analyst=${a1.data.id}&date=${day(0)}&time=16:45`,
    )
  ).data.length === 0,
);

check(
  "meeting outside 07:00-20:00 is rejected",
  (
    await call("POST", "/api/meetings", {
      analyst_id: a1.data.id,
      company_symbol: "X",
      meeting_date: day(0),
      meeting_time: "21:00",
      meeting_type: "analyst_meeting",
    })
  ).fields?.meeting_time === "invalid_time",
);
check(
  "meeting with missing fields is rejected",
  (await call("POST", "/api/meetings", {})).status === 422,
);

const m1Updated = await call("PUT", `/api/meetings/${m1.data.id}`, {
  analyst_id: a2.data.id,
  company_symbol: "STA",
  meeting_date: day(1),
  meeting_time: "13:30",
  meeting_type: "company_update",
  updated_at: m1.data.updated_at,
});
check(
  "edit meeting",
  m1Updated.status === 200 &&
    m1Updated.data.meeting_time === "13:30" &&
    m1Updated.data.meeting_date === day(1),
);

const todayMeetings = await call("GET", `/api/meetings?from=${day(0)}&to=${day(0)}`);
check("today filter returns only today", todayMeetings.data.every((m) => m.meeting_date === day(0)));
const times = todayMeetings.data.map((m) => m.meeting_time);
check(
  "meetings sort by time ascending",
  JSON.stringify(times) === JSON.stringify([...times].sort()),
);
check(
  "custom range covers several days",
  (await call("GET", `/api/meetings?from=${day(-1)}&to=${day(1)}`)).data.length >=
    todayMeetings.data.length,
);

// ----------------------------------------------------- analyst delete rules
console.log("\nAnalyst delete rules");
check(
  "analyst with history cannot be deleted",
  (await call("DELETE", `/api/analysts/${a1.data.id}`)).status === 409,
);
const inactive = await call("PUT", `/api/analysts/${a1.data.id}`, {
  name: `Smoke A renamed ${stamp}`,
  active: false,
});
check("analyst can be set inactive instead", inactive.status === 200 && inactive.data.active === false);
check(
  "historical publication keeps the inactive analyst",
  (await call("GET", `/api/publications?analyst=${a1.data.id}`)).data.length > 0,
);

// --------------------------------------------------------------- realtime
console.log("\nReal-time and export");
const streamResponse = await fetch(`${BASE}/api/stream`, { headers: { Accept: "text/event-stream" } });
check(
  "SSE stream opens",
  streamResponse.ok && streamResponse.headers.get("content-type")?.includes("text/event-stream"),
);
const reader = streamResponse.body.getReader();
const first = await reader.read();
const firstChunk = new TextDecoder().decode(first.value ?? new Uint8Array());
check("SSE sends a ready event", firstChunk.includes("event: ready"));

// A write from this process must reach the open stream.
const notified = (async () => {
  const decoder = new TextDecoder();
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const chunk = await reader.read();
    if (chunk.done) return false;
    if (decoder.decode(chunk.value).includes("data: meetings")) return true;
  }
  return false;
})();
await call("POST", "/api/meetings", {
  analyst_id: a2.data.id,
  company_symbol: "RTX",
  meeting_date: day(2),
  meeting_time: "11:00",
  meeting_type: "analyst_meeting",
});
check("a write is pushed to connected clients", await notified);
await reader.cancel().catch(() => {});

// ----------------------------------------------------------------- export
const xlsxAll = await fetch(`${BASE}/api/export`);
const buffer = Buffer.from(await xlsxAll.arrayBuffer());
check(
  "export returns a real .xlsx",
  xlsxAll.ok &&
    buffer.subarray(0, 2).toString() === "PK" &&
    xlsxAll.headers.get("content-type")?.includes("spreadsheetml"),
);
const xlsxFiltered = await fetch(`${BASE}/api/export?stock=ADVANC`);
check("filtered export succeeds", xlsxFiltered.ok && (await xlsxFiltered.arrayBuffer()).byteLength > 0);

// ---------------------------------------------------------------- cleanup
console.log("\nCleanup");
const meetingsToRemove = (await call("GET", "/api/meetings")).data.filter((m) =>
  [a1.data.id, a2.data.id, a3.data.id].includes(m.analyst_id),
);
for (const meeting of meetingsToRemove) await call("DELETE", `/api/meetings/${meeting.id}`);
for (const publication of [p1, p2])
  await call("DELETE", `/api/publications/${publication.data.id}`);
check(
  "publication delete removes the row",
  (await call("GET", `/api/publications?stock=AAA`)).data.length === 0,
);
for (const analyst of [a1, a2, a3])
  check(
    `analyst ${analyst.data.name} deletable once history is gone`,
    (await call("DELETE", `/api/analysts/${analyst.data.id}`)).status === 200,
  );

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length > 0) {
  console.log(failures.map((f) => ` - ${f}`).join("\n"));
  process.exit(1);
}

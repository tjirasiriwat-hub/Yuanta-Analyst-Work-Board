import { newClient } from "./db.mjs";

// Sample data so a fresh install is immediately explorable.
const analysts = [
  "สมชาย วิเคราะห์ดี",
  "ณัฐพล ทองเจริญ",
  "Pimchanok S.",
  "Thanakorn P.",
  "Warisara K. (Inactive)",
];

const client = newClient();
await client.connect();

const existing = await client.query("SELECT count(*)::int AS n FROM analysts");
if (existing.rows[0].n > 0) {
  console.log("Database already has data - seed skipped.");
  await client.end();
  process.exit(0);
}

await client.query("BEGIN");

const ids = [];
for (const name of analysts) {
  const active = !name.includes("Inactive");
  const clean = name.replace(" (Inactive)", "");
  const res = await client.query(
    "INSERT INTO analysts (name, active) VALUES ($1, $2) RETURNING id",
    [clean, active],
  );
  ids.push(res.rows[0].id);
}

const today = new Date();
const day = (offset) => {
  const d = new Date(today);
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};

const publications = [
  { date: day(-1), stock: "ADVANC", type: "company_update", other: null, authors: [0] },
  { date: day(-1), stock: "GULF", type: "analyst_note", other: null, authors: [1, 2] },
  { date: day(-3), stock: "STA", type: "earnings_results", other: null, authors: [2] },
  { date: day(-8), stock: "MGC", type: "other", other: "Sector Outlook", authors: [0, 3] },
  { date: day(-20), stock: "AURA", type: "company_update", other: null, authors: [3] },
  { date: day(-45), stock: "ADVANC", type: "earnings_results", other: null, authors: [0, 1] },
  { date: day(-70), stock: "GULF", type: "company_update", other: null, authors: [4] },
];

for (const p of publications) {
  const res = await client.query(
    `INSERT INTO research_publications (publication_date, stock_symbol, research_type, other_type)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [p.date, p.stock, p.type, p.other],
  );
  await Promise.all(
    p.authors.map((a, i) =>
      client.query(
        "INSERT INTO research_publication_analysts (publication_id, analyst_id, position) VALUES ($1, $2, $3)",
        [res.rows[0].id, ids[a], i],
      ),
    ),
  );
}

const meetings = [
  { a: 0, c: "STA", d: day(0), t: "09:00", type: "analyst_meeting" },
  { a: 1, c: "GULF", d: day(0), t: "10:30", type: "company_visit" },
  { a: 2, c: "ADVANC", d: day(0), t: "10:30", type: "company_update" },
  { a: 0, c: "MGC", d: day(0), t: "14:15", type: "plant_visit" },
  { a: 3, c: "AURA", d: day(1), t: "08:30", type: "company_update" },
  { a: 1, c: "STA", d: day(1), t: "13:00", type: "analyst_meeting" },
  { a: 2, c: "GULF", d: day(-1), t: "11:00", type: "analyst_meeting" },
];

for (const m of meetings) {
  await client.query(
    `INSERT INTO meetings (analyst_id, company_symbol, meeting_date, meeting_time, meeting_type)
     VALUES ($1, $2, $3, $4, $5)`,
    [ids[m.a], m.c, m.d, m.t, m.type],
  );
}

await client.query("COMMIT");
console.log(
  `Seeded ${analysts.length} analysts, ${publications.length} publications, ${meetings.length} meetings.`,
);
await client.end();

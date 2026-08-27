import fs from "node:fs";
import path from "node:path";
import { newClient } from "./db.mjs";

const dir = path.resolve(process.cwd(), "db/migrations");
const client = newClient();
await client.connect();

await client.query(`
  CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )
`);

const applied = new Set(
  (await client.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name),
);
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

let count = 0;
for (const file of files) {
  if (applied.has(file)) continue;
  const sql = fs.readFileSync(path.join(dir, file), "utf8");
  try {
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
    await client.query("COMMIT");
    console.log(`applied  ${file}`);
    count++;
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(`failed   ${file}\n${err.message}`);
    await client.end();
    process.exit(1);
  }
}

console.log(count === 0 ? "Database already up to date." : `Applied ${count} migration(s).`);
await client.end();

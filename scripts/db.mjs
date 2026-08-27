import fs from "node:fs";
import path from "node:path";
import pg from "pg";

// Load .env.local then .env without adding a runtime dependency to the app.
for (const file of [".env.local", ".env"]) {
  const full = path.resolve(process.cwd(), file);
  if (!fs.existsSync(full)) continue;
  for (const line of fs.readFileSync(full, "utf8").split("\n")) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    const value = match[2].replace(/^["']|["']$/g, "");
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
}

export function connectionString() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set. Copy .env.example to .env.local first.");
    process.exit(1);
  }
  return url;
}

export function newClient() {
  const ssl = ["require", "true", "1"].includes((process.env.DATABASE_SSL ?? "").toLowerCase())
    ? { rejectUnauthorized: false }
    : undefined;
  return new pg.Client({ connectionString: connectionString(), ssl });
}

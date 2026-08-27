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
    // This is the first thing that fails on a fresh deploy, so spell out the
    // fix rather than leaving a bare stack trace in the host's build log.
    console.error(
      [
        "",
        "DATABASE_URL is not set, so there is no database to migrate.",
        "",
        "  Local development : copy .env.example to .env.local and fill in DATABASE_URL",
        "  Render            : Dashboard -> your service -> Environment -> add DATABASE_URL",
        "  Other hosts       : set DATABASE_URL in the environment before running this",
        "",
        "Create the database first (Neon, Render Postgres, or your own server), then",
        "paste its connection string. On Neon use the DIRECT connection string - a host",
        "containing '-pooler' breaks real-time updates.",
        "",
      ].join("\n"),
    );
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

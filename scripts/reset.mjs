import { newClient } from "./db.mjs";

const client = newClient();
await client.connect();
await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
console.log("Schema dropped and recreated.");
await client.end();

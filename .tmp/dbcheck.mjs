// Connectivity probe: reports whether the app's DATABASE_URL connects and what
// the workspace currently contains. Never prints credentials.
import { readFileSync } from "node:fs";
import mysql from "mysql2/promise";

const raw = readFileSync(new URL("../.env", import.meta.url), "utf8");
const line = raw.split(/\r?\n/).find(l => l.trim().startsWith("DATABASE_URL="));
if (!line) {
  console.log("NO_DATABASE_URL");
  process.exit(1);
}
const url = line.slice("DATABASE_URL=".length).trim().replace(/^["']|["']$/g, "");
const u = new URL(url);
console.log("target host:", u.hostname, "port:", u.port || "default", "user:", u.username, "db:", u.pathname.replace("/", ""));

try {
  const conn = await mysql.createConnection({
    host: u.hostname,
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: u.pathname.replace("/", ""),
  });
  const [users] = await conn.query("SELECT COUNT(*) AS c FROM users").catch(() => [[{ c: "no users table" }]]);
  const [assets] = await conn.query("SELECT COUNT(*) AS c FROM assets").catch(() => [[{ c: "no assets table" }]]);
  console.log("CONNECTED users:", users[0].c, "assets:", assets[0].c);
  await conn.end();
} catch (error) {
  console.log("CONNECT_FAILED:", error.code || error.message);
}

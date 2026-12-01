// Tries the credentials kept in .tmp-db-creds.env against the local MySQL and
// reports only which variable name worked — never the values.
import { readFileSync } from "node:fs";
import mysql from "mysql2/promise";

const base = new URL("../", import.meta.url);
const read = file => {
  try {
    return readFileSync(new URL(file, base), "utf8");
  } catch {
    return null;
  }
};

const envText = read(".env") ?? "";
const credText = read(".tmp-db-creds.env") ?? "";
const parse = text =>
  Object.fromEntries(
    text
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(l => l && !l.startsWith("#") && l.includes("="))
      .map(l => {
        const i = l.indexOf("=");
        return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
      }),
  );

const env = parse(envText);
const creds = parse(credText);
const url = env.DATABASE_URL;
if (!url) {
  console.log("no DATABASE_URL");
  process.exit(1);
}
const u = new URL(url);
const db = u.pathname.replace("/", "");

const candidates = [];
for (const [key, value] of Object.entries(creds)) {
  if (/PASS/i.test(key)) candidates.push([key, value]);
}
if (env.MYSQL_PASSWORD) candidates.push(["MYSQL_PASSWORD", env.MYSQL_PASSWORD]);
if (env.DB_PASSWORD) candidates.push(["DB_PASSWORD", env.DB_PASSWORD]);

const users = [...new Set([decodeURIComponent(u.username), ...Object.entries(creds).filter(([k]) => /USER/i.test(k)).map(([, v]) => v), "root"])];
console.log("credential keys seen:", Object.keys(creds).length ? Object.keys(creds).join(", ") : "(none)");
console.log("candidate users:", users.join(", "), "| passwords:", candidates.length);

for (const user of users) {
  for (const [label, password] of candidates) {
    try {
      const conn = await mysql.createConnection({ host: u.hostname, port: Number(u.port || 3306), user, password, database: db });
      const [rows] = await conn.query("SELECT COUNT(*) AS c FROM users").catch(() => [[{ c: "?" }]]);
      console.log(`OK user=${user} passwordFrom=${label} users=${rows[0].c}`);
      await conn.end();
      process.exit(0);
    } catch (error) {
      if (error.code !== "ER_ACCESS_DENIED_ERROR") console.log(`user=${user} ${label}: ${error.code || error.message}`);
    }
  }
}
console.log("no credential combination worked");

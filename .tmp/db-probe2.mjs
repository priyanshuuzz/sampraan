import "dotenv/config";
import mysql from "mysql2/promise";
const combos = [
  ["creds-file user/pw", process.env.MYSQL_USER ?? "sampraan", process.env.MYSQL_PASSWORD ?? "", "sampraan"],
  ["env url user/pw", (() => { const u = new URL(process.env.DATABASE_URL); return decodeURIComponent(u.username); })(), (() => { const u = new URL(process.env.DATABASE_URL); return decodeURIComponent(u.password); })(), "sampraan"],
  ["root blank", "root", "", "sampraan"],
  ["root creds pw", "root", process.env.MYSQL_PASSWORD ?? "", "sampraan"],
];
for (const port of [3306, 3307]) {
  for (const [label, user, password, database] of combos) {
    try {
      const c = await mysql.createConnection({ host: "127.0.0.1", port, user, password, database, connectTimeout: 5000 });
      const [r] = await c.query("SELECT USER() usr, @@port p, (SELECT COUNT(*) FROM identities) identities");
      console.log(`port ${port} [${label}]: OK ${JSON.stringify(r[0])}`);
      await c.end();
    } catch (e) { console.log(`port ${port} [${label}]: ${e.code}`); }
  }
}

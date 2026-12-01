import mysql from "mysql2/promise";
const u = new URL(process.env.DATABASE_URL);
for (const port of [3306, 3307]) {
  try {
    const c = await mysql.createConnection({ host: "127.0.0.1", port, user: decodeURIComponent(u.username), password: decodeURIComponent(u.password), database: u.pathname.replace(/^\//, "") });
    const [r] = await c.query("SELECT DATABASE() db, USER() usr, @@port p");
    console.log(`port ${port}: OK`, JSON.stringify(r[0]));
    await c.end();
  } catch (e) { console.log(`port ${port}: ${e.code} ${e.sqlMessage}`); }
}

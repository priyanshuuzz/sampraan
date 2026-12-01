import mysql from "mysql2/promise";
for (const [label, url] of [
  ["rehearsal", "mysql://sampraan:rehearsal-app-pw-2026@127.0.0.1:3308/sampraan_rehearsal"],
  ["dev", "mysql://root@127.0.0.1:3307/sampraan"],
]) {
  try {
    const db = await mysql.createConnection(url);
    const [rows] = await db.execute("SELECT id, name FROM roles ORDER BY id");
    console.log(label, JSON.stringify(rows));
    await db.end();
  } catch (error) { console.log(label, "ERR", error.message.slice(0, 120)); }
}

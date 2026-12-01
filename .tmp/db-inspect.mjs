import "dotenv/config";
import mysql from "mysql2/promise";
const c = await mysql.createConnection(process.env.DATABASE_URL);
const [tables] = await c.query("SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE() ORDER BY table_name");
console.log("TABLES:", tables.map(t => Object.values(t)[0]).join(", "));
for (const q of [
  ["users", "SELECT id, openId, email, role FROM users ORDER BY id"],
  ["identities", "SELECT id, displayName, organization, status, lifecycleState, did, linkedUserId FROM identities ORDER BY createdAt"],
  ["assets", "SELECT assetId, name, classification, status, ownerIdentityId, custodianIdentityId FROM assets ORDER BY createdAt"],
  ["roles", "SELECT * FROM roles LIMIT 20"],
]) {
  try { const [rows] = await c.query(q[1]); console.log(`\n== ${q[0]} (${rows.length}) ==`); console.log(JSON.stringify(rows, null, 1).slice(0, 2500)); }
  catch (e) { console.log(`\n== ${q[0]} FAILED: ${e.message}`); }
}
const [cols] = await c.query("SELECT table_name, column_name FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name IN ('identityRoles','rolePermissions','permissions','assetContentVersions','assetAccessGrants') ORDER BY table_name, ordinal_position");
console.log("\n== role/content columns ==");
for (const r of cols) console.log(`${r.TABLE_NAME}.${r.COLUMN_NAME}`);
await c.end();

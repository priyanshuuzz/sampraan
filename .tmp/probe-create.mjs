const BASE = "http://127.0.0.1:3210";
const login = async (email, password) => {
  const r = await fetch(`${BASE}/api/trpc/auth.login?batch=1`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ "0": { json: { email, password } } }) });
  const j = await r.json();
  const cookie = (r.headers.getSetCookie?.() ?? []).map(l => l.split(";")[0]).find(p => p.startsWith("app_session_id="));
  return { cookie, body: j };
};
const mysql = (await import("mysql2/promise")).default;
const db = await mysql.createConnection("mysql://sampraan:rehearsal-app-pw-2026@127.0.0.1:3308/sampraan_rehearsal");
const [rows] = await db.execute("SELECT u.email FROM users u WHERE u.openId LIKE 'acceptance-%provisioner' ORDER BY u.id DESC LIMIT 1");
await db.end();
const email = rows[0]?.email;
console.log("provisioner:", email);
const { cookie, body } = await login(email, "SampraanAcceptance#2026");
console.log("login ok:", Boolean(cookie), JSON.stringify(body).slice(0, 120));
const did = `did:sampraan:probe-${Date.now()}`;
const call = await fetch(`${BASE}/api/trpc/identities.create?batch=1`, {
  method: "POST",
  headers: { "content-type": "application/json", cookie },
  body: JSON.stringify({ "0": { json: { displayName: "Probe Identity", organization: "ORG PROBE", did, status: "ACTIVE" } } }),
});
const payload = await call.json();
console.log("status:", call.status);
console.log("response keys:", payload?.[0]?.result?.data?.json ? Object.keys(payload[0].result.data.json) : JSON.stringify(payload).slice(0, 400));
console.log("json:", JSON.stringify(payload?.[0]?.result?.data?.json).slice(0, 500));

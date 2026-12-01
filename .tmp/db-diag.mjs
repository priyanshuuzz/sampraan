const raw = process.env.DATABASE_URL ?? "";
try {
  const u = new URL(raw);
  console.log("host:", u.hostname, "port:", u.port, "user:", u.username, "db:", u.pathname, "pwlen:", u.password.length);
} catch (e) { console.log("URL parse failed:", e.message, "raw prefix:", raw.slice(0, 20)); }
const cr = process.env.MYSQL_ROOT_PASSWORD ?? process.env.DB_ROOT_PASSWORD ?? "";
console.log("creds-file vars present:", Object.keys(process.env).filter(k => /MYSQL|DB_|DATABASE/i.test(k)).join(","));
console.log("root pw len:", cr.length);

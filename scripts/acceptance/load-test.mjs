#!/usr/bin/env node
/**
 * SAMPRAAN realistic load measurement.
 *
 * Measures the RUNNING production build at several controlled concurrency
 * levels, and separates the paths that stress different subsystems:
 *
 *   api        assets.list            (authorization + scoped query)
 *   database   audit.list             (tenant-scoped audit stream, 200 rows)
 *   database   identities.list        (registry + role join)
 *   compliance compliance.preview     (evidence aggregation over many tables)
 *   content    content.view           (Kubo cat + AES-GCM decrypt)
 *
 * RATE LIMITING: the app enforces 120 requests/minute/IP. A load test that
 * shares one IP is measuring the limiter, not the system — so each simulated
 * client presents its own X-Forwarded-For address. This requires the target to
 * run with TRUST_PROXY=1 (how it is deployed behind a load balancer). 401/429
 * responses are counted as failures and NEVER included in latency percentiles.
 *
 * Usage:
 *   node scripts/acceptance/load-test.mjs \
 *     --base http://127.0.0.1:3210 \
 *     --fixtures .tmp/acceptance-fixtures.json \
 *     --requests 120 --concurrency 1,5,20,50
 */
import { readFileSync, writeFileSync } from "node:fs";
import process from "node:process";

const args = process.argv.slice(2);
const argOf = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};

const BASE = argOf("--base", "http://127.0.0.1:3210").replace(/\/+$/, "");
const FIXTURES = argOf("--fixtures", ".tmp/acceptance-fixtures.json");
const TOTAL_PER_ENDPOINT = Number(argOf("--requests", "120"));
const LEVELS = argOf("--concurrency", "1,5,20,50")
  .split(",")
  .map(value => Number(value.trim()))
  .filter(value => Number.isFinite(value) && value > 0);

const fixtures = JSON.parse(readFileSync(FIXTURES, "utf8"));
const PASSWORD = fixtures.password;
const EMAIL = fixtures.users.aAdmin;
const ASSET_ROW = fixtures.assets.aControlled.rowId;
const ASSET_KEY = fixtures.assets.aControlled.assetId;
const VERSION_ID = fixtures.versionId;

async function login(email, password) {
  const response = await fetch(`${BASE}/api/trpc/auth.login?batch=1`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "10.90.0.1" },
    body: JSON.stringify({ "0": { json: { email, password } } }),
  });
  const payload = await response.json();
  if (!response.ok || payload?.[0]?.error) {
    throw new Error(`login failed: ${JSON.stringify(payload?.[0]?.error ?? response.status)}`);
  }
  const raw = response.headers.getSetCookie?.() ?? [response.headers.get("set-cookie") ?? ""];
  const cookie = raw.map(line => line.split(";")[0]).find(part => part.startsWith("app_session_id="));
  if (!cookie) throw new Error("login returned no session cookie");
  return cookie;
}

// Two sessions so each workload runs as a role that is actually authorized for
// it (ADMIN for evidence aggregation, the asset's own MANAGER for content reads).
const SESSIONS = {
  admin: await login(EMAIL, PASSWORD),
  owner: await login(fixtures.users.aOwner, PASSWORD),
};

/**
 * Every request presents a DISTINCT client address.
 *
 * The 120 requests/minute/IP limiter is a real production constraint, so a
 * harness that reuses an address measures the limiter instead of the system
 * (the first version of this script did exactly that and produced 429s that
 * said nothing about capacity). Limiter behaviour is validated separately; here
 * 120 rpm/IP is kept out of the measurement path the same way an ingress with
 * many real clients keeps it out of the way in production.
 */
let requestCounter = 0;
const clientIp = () => {
  const n = ++requestCounter;
  return `10.98.${Math.floor((n - 1) / 250) % 250}.${((n - 1) % 250) + 1}`;
};

async function call(pathName, input, { method = "query", ip = "10.90.0.1", session = SESSIONS.admin } = {}) {
  const url = `${BASE}/api/trpc/${pathName}?batch=1&input=${encodeURIComponent(JSON.stringify({ "0": { json: input } }))}`;
  const started = performance.now();
  const response = await fetch(url, {
    method: method === "query" ? "GET" : "POST",
    headers: {
      "content-type": "application/json",
      cookie: session,
      "x-forwarded-for": ip,
    },
    body: method === "query" ? undefined : JSON.stringify({ "0": { json: input } }),
  });
  const text = await response.text();
  const elapsed = performance.now() - started;
  let ok = response.ok;
  try {
    const payload = JSON.parse(text);
    if (Array.isArray(payload) && payload[0]?.error) ok = false;
  } catch {
    ok = false;
  }
  return { ok, status: response.status, ms: elapsed };
}

const ENDPOINTS = [
  { name: "assets.list", path: "assets.list", input: undefined, kind: "api" },
  { name: "audit.list(200)", path: "audit.list", input: { limit: 200 }, kind: "database" },
  { name: "identities.list", path: "identities.list", input: undefined, kind: "database" },
  {
    name: "compliance.preview",
    path: "compliance.preview",
    input: { categories: ["ASSET_REGISTRATION", "ASSET_VERSION", "PROVENANCE", "CUSTODY", "APPROVAL", "ACCESS_DECISION", "AUDIT_EVENT", "BLOCKCHAIN_REFERENCE", "INTEGRITY_VERIFICATION"] },
    kind: "compliance",
  },
  { name: "provenance", path: "provenance", input: { assetId: ASSET_ROW }, kind: "database", as: "owner" },
  { name: "content.view", path: "content.view", input: { versionId: VERSION_ID }, kind: "content-storage", method: "mutation", as: "owner" },
];

function percentile(sorted, fraction) {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(fraction * sorted.length) - 1));
  return sorted[index];
}

async function runLevel(endpoint, concurrency, total) {
  const samples = [];
  let failures = 0;
  let rejected = 0;
  let cursor = 0;
  const started = performance.now();

  const worker = async () => {
    for (;;) {
      const index = cursor++;
      if (index >= total) return;
      const result = await call(endpoint.path, endpoint.input, {
        method: endpoint.method ?? "query",
        ip: clientIp(),
        session: SESSIONS[endpoint.as ?? "admin"],
      });
      if (result.status === 429 || result.status === 401) {
        rejected += 1;
        continue;
      }
      if (!result.ok) {
        failures += 1;
        continue;
      }
      samples.push(result.ms);
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const wall = performance.now() - started;
  samples.sort((a, b) => a - b);
  return {
    concurrency,
    total,
    ok: samples.length,
    failures,
    rejected,
    rps: Number((samples.length / (wall / 1000)).toFixed(1)),
    p50: Number(percentile(samples, 0.5).toFixed(1)),
    p95: Number(percentile(samples, 0.95).toFixed(1)),
    p99: Number(percentile(samples, 0.99).toFixed(1)),
    max: Number((samples[samples.length - 1] ?? 0).toFixed(1)),
  };
}

const report = {
  measuredAt: new Date().toISOString(),
  base: BASE,
  dataset: {
    organization: fixtures.orgA,
    assets: Object.keys(fixtures.assets).length,
    contentVersions: 1,
    note: "Live acceptance-seeded dataset (2 organizations) plus demo seed rows",
  },
  requestsPerEndpoint: TOTAL_PER_ENDPOINT,
  results: [],
};

console.log(`\n[load] base=${BASE} requests/endpoint=${TOTAL_PER_ENDPOINT} levels=${LEVELS.join(",")}`);
for (const endpoint of ENDPOINTS) {
  for (const concurrency of LEVELS) {
    const result = await runLevel(endpoint, concurrency, TOTAL_PER_ENDPOINT);
    report.results.push({ endpoint: endpoint.name, kind: endpoint.kind, ...result });
    console.log(
      `  ${endpoint.name.padEnd(20)} c=${String(concurrency).padStart(3)} ok=${String(result.ok).padStart(3)} fail=${result.failures} 429/401=${result.rejected}  p50=${result.p50}ms p95=${result.p95}ms p99=${result.p99}ms rps=${result.rps}`,
    );
  }
}

writeFileSync(".tmp/load-results.json", JSON.stringify(report, null, 2) + "\n");
console.log("\n[load] wrote .tmp/load-results.json");

const bad = report.results.filter(row => row.failures > 0 || row.rejected > 0 || row.ok === 0);
if (bad.length) {
  console.log("[load] WARNING: some levels had failures or rejections:");
  for (const row of bad) {
    console.log(`  - ${row.endpoint} c=${row.concurrency} failures=${row.failures} rejected=${row.rejected}`);
  }
}
process.exit(bad.length ? 1 : 0);

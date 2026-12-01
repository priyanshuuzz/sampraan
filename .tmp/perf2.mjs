// Rate-limit-aware latency probe: 50 requests per endpoint at concurrency 5,
// paced so the server's 120 requests/minute limiter is never tripped.
import { readFileSync } from "node:fs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:3111";
const cookieFile = process.argv[3] ?? ".tmp/pj.txt";
const perEndpoint = Number(process.argv[4] ?? "50");
const concurrency = 5;

const cookie = readFileSync(cookieFile, "utf8")
  .split(/\r?\n/)
  .map(line => line.replace(/^#HttpOnly_/, ""))
  .filter(line => line && !line.startsWith("#"))
  .map(line => {
    const parts = line.split("\t");
    return `${parts[5]}=${parts[6]}`;
  })
  .join("; ");

const endpoints = [
  ["assets.list", null],
  ["audit.list", { limit: 50 }],
  ["compliance.list", {}],
  ["identities.list", null],
];

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[index];
}

async function one(name, input) {
  const url = new URL(`/api/trpc/${name}`, baseUrl);
  url.searchParams.set("batch", "1");
  url.searchParams.set("input", JSON.stringify({ 0: { json: input } }));
  const started = performance.now();
  const res = await fetch(url, { headers: { cookie } });
  const body = await res.json().catch(() => null);
  const ms = performance.now() - started;
  const payload = Array.isArray(body) ? body[0] : body;
  return { ms, status: res.status, ok: res.ok && !payload?.error, error: payload?.error?.json?.code };
}

const results = {};
let first = true;
for (const [name, input] of endpoints) {
  if (!first) await sleep(65_000); // fresh rate-limit window
  first = false;
  const warmup = await one(name, input);
  if (!warmup.ok) {
    results[name] = { error: `warmup failed: http ${warmup.status} ${warmup.error ?? ""}`.trim() };
    continue;
  }
  const latencies = [];
  let errors = 0;
  let next = 0;
  async function worker() {
    while (next < perEndpoint) {
      next += 1;
      const result = await one(name, input);
      latencies.push(result.ms);
      if (!result.ok) errors += 1;
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  latencies.sort((a, b) => a - b);
  results[name] = {
    requests: perEndpoint,
    concurrency,
    errors,
    p50_ms: Number(percentile(latencies, 50).toFixed(1)),
    p95_ms: Number(percentile(latencies, 95).toFixed(1)),
    p99_ms: Number(percentile(latencies, 99).toFixed(1)),
    max_ms: Number(latencies[latencies.length - 1].toFixed(1)),
  };
}

console.log(JSON.stringify({ baseUrl, generatedAt: new Date().toISOString(), results }, null, 2));

// Measured latency probe against a running SAMPRAAN server.
// Usage: node .tmp/perf.mjs <baseUrl> <cookieFile> <concurrency> <perEndpoint>
import { readFileSync } from "node:fs";

const [baseUrl = "http://127.0.0.1:3100", cookieFile = ".tmp/cj.txt", concurrencyArg = "10", totalArg = "200"] = process.argv.slice(2);
const concurrency = Number(concurrencyArg);
const total = Number(totalArg);
const cookie = readFileSync(cookieFile, "utf8")
  .split(/\r?\n/)
  // Netscape cookie jars prefix HttpOnly cookies with `#HttpOnly_`; that is
  // NOT a comment and must be kept (the session cookie is HttpOnly).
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
  ["compliance.list", null],
  ["identities.list", null],
];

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
  const body = await res.json();
  const ms = performance.now() - started;
  return { ms, ok: res.ok && !body[0]?.error, status: res.status };
}

const results = {};
for (const [name, input] of endpoints) {
  // Warm-up (connection/JIT), excluded from the measurement.
  await one(name, input);
  const latencies = [];
  let errors = 0;
  let next = 0;
  async function worker() {
    while (next < total) {
      next += 1;
      const result = await one(name, input);
      latencies.push(result.ms);
      if (!result.ok) errors += 1;
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  latencies.sort((a, b) => a - b);
  results[name] = {
    requests: total,
    concurrency,
    errors,
    p50_ms: Number(percentile(latencies, 50).toFixed(1)),
    p95_ms: Number(percentile(latencies, 95).toFixed(1)),
    p99_ms: Number(percentile(latencies, 99).toFixed(1)),
    max_ms: Number(latencies[latencies.length - 1].toFixed(1)),
  };
}

console.log(JSON.stringify({ baseUrl, generatedAt: new Date().toISOString(), results }, null, 2));

#!/usr/bin/env node
/**
 * LIVE TinyFish verification (credential-gated).
 *
 * Runs a REAL Search call and a REAL Fetch call against the documented public
 * endpoints using TINYFISH_API_KEY from the environment. This is the only script
 * that proves the integration works against the live provider — the Vitest
 * suites are mocked by design.
 *
 * Usage:
 *   node --env-file=.env scripts/verify-tinyfish.mjs
 *   node --env-file=.env scripts/verify-tinyfish.mjs "your public query"
 *
 * Exit codes:
 *   0  both calls succeeded and the responses were normalized
 *   2  TINYFISH_API_KEY is not set (verification BLOCKED, nothing was faked)
 *   1  a real call failed (the failure is printed)
 *
 * The API key is never printed: only its presence and the HTTP status codes.
 */
const API_KEY = (process.env.TINYFISH_API_KEY ?? "").trim();
const SEARCH_URL = (process.env.TINYFISH_SEARCH_URL ?? "https://api.search.tinyfish.ai").trim();
const FETCH_URL = (process.env.TINYFISH_FETCH_URL ?? "https://api.fetch.tinyfish.ai").trim();
const query = process.argv[2] ?? "IEC 61800 motor controller standards";
const TIMEOUT_MS = 60_000;

function redact(value) {
  return String(value ?? "").split(API_KEY).join("[REDACTED]");
}

async function call(url, init) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const body = await response.text();
    return { status: response.status, ok: response.ok, body };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  if (!API_KEY) {
    console.error("BLOCKED: TINYFISH_API_KEY is not set in this environment.");
    console.error("         Nothing was verified against the live API. Set the key (server-side) and re-run:");
    console.error("         node --env-file=.env scripts/verify-tinyfish.mjs");
    process.exit(2);
  }

  console.log(`TinyFish live verification`);
  console.log(`  key      : present (value never printed)`);
  console.log(`  search   : ${SEARCH_URL}`);
  console.log(`  fetch    : ${FETCH_URL}`);
  console.log(`  query    : ${query}`);

  // ------------------------------------------------------------- 1. Search
  const searchUrl = new URL(SEARCH_URL);
  searchUrl.searchParams.set("query", query);
  searchUrl.searchParams.set("language", "en");
  const search = await call(searchUrl.toString(), { headers: { "X-API-Key": API_KEY, Accept: "application/json" } });
  console.log(`\n[1/2] SEARCH → HTTP ${search.status}`);
  if (!search.ok) {
    console.error(redact(search.body).slice(0, 600));
    process.exit(1);
  }
  const searchJson = JSON.parse(search.body);
  const results = Array.isArray(searchJson.results) ? searchJson.results : [];
  console.log(`  results: ${results.length} (total_results=${searchJson.total_results ?? "n/a"})`);
  for (const result of results.slice(0, 3)) {
    console.log(`   - ${String(result.title ?? "(untitled)").slice(0, 90)} · ${result.site_name ?? ""} · ${result.url}`);
  }
  const target = results.find(result => typeof result.url === "string" && /^https:\/\//.test(result.url))?.url;
  if (!target) {
    console.error("  no usable https result to fetch — stopping after search");
    process.exit(1);
  }

  // -------------------------------------------------------------- 2. Fetch
  const fetchResult = await call(FETCH_URL, {
    method: "POST",
    headers: { "X-API-Key": API_KEY, Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ urls: [target], format: "markdown", purpose: "verify TinyFish integration" }),
  });
  console.log(`\n[2/2] FETCH  → HTTP ${fetchResult.status}`);
  if (!fetchResult.ok) {
    console.error(redact(fetchResult.body).slice(0, 600));
    process.exit(1);
  }
  const fetchJson = JSON.parse(fetchResult.body);
  const pages = Array.isArray(fetchJson.results) ? fetchJson.results : [];
  const errors = Array.isArray(fetchJson.errors) ? fetchJson.errors : [];
  console.log(`  pages: ${pages.length} · per-url errors: ${errors.length}`);
  for (const page of pages.slice(0, 2)) {
    console.log(`   - ${String(page.title ?? "(untitled)").slice(0, 90)} · ${page.final_url ?? page.url}`);
    console.log(`     extracted chars: ${typeof page.text === "string" ? page.text.length : 0} · format: ${page.format ?? "n/a"}`);
  }
  for (const error of errors.slice(0, 3)) {
    console.log(`   ! ${error.url} → ${error.error}${error.status ? ` (HTTP ${error.status})` : ""}`);
  }
  if (pages.length === 0) {
    console.error("\nFAILED: Fetch returned no page content (see per-URL errors above).");
    process.exit(1);
  }

  console.log("\nPASS: live TinyFish Search and Fetch both responded with normalized, usable content.");
  console.log("      This proves the credential and endpoints; the application-level workflow is covered by the mocked test suites.");
}

main().catch(error => {
  console.error("Live verification FAILED:", redact(error instanceof Error ? error.message : error));
  process.exit(1);
});

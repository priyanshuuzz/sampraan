#!/usr/bin/env node
/**
 * SAMPRAAN quality gate.
 *
 * Runs the checks that must pass before any module is considered complete,
 * in dependency order, and stops at the first failure with its real exit code:
 *
 *   1. typecheck            (tsc --noEmit)
 *   2. repository inventory (docs/architecture/generated-inventory.*)
 *   3. test suite           (offline profile: live-chain suites are skipped)
 *   4. production build
 *
 *   pnpm run harness:gate          offline gate (default for local + CI)
 *   SAMPRAAN_REQUIRE_CHAIN=1 pnpm run harness:gate
 *                                  also demands the Besu live-chain suites
 *
 * The offline profile sets SAMPRAAN_SKIP_LIVE_CHAIN=1, which the chain tests
 * honour explicitly; it never marks a skipped suite as passed.
 */
import { spawnSync } from "node:child_process";

const requireChain = process.env.SAMPRAAN_REQUIRE_CHAIN === "1";
const env = { ...process.env };
if (!requireChain) env.SAMPRAAN_SKIP_LIVE_CHAIN = "1";

const steps = [
  { name: "typecheck", cmd: "pnpm", args: ["run", "check"] },
  { name: "inventory", cmd: "node", args: ["scripts/harness/inventory.mjs"] },
  { name: "tests", cmd: "pnpm", args: ["test"] },
  { name: "build", cmd: "pnpm", args: ["run", "build"] },
];

const catalog = new Map();
const started = Date.now();

for (const step of steps) {
  const at = Date.now();
  const label = `[gate] ${step.name}`;
  process.stdout.write(`${label} … `);
  const result = spawnSync(step.cmd, step.args, {
    stdio: ["ignore", "pipe", "inherit"],
    env,
    shell: process.platform === "win32",
    encoding: "utf8",
  });
  const ms = Date.now() - at;
  if (result.status !== 0) {
    process.stdout.write(`FAIL (${ms} ms, exit ${result.status})\n`);
    if (result.stdout) process.stdout.write(result.stdout);
    catalog.set(step.name, { ok: false, ms, exit: result.status });
    report(catalog, false);
    process.exit(result.status ?? 1);
  }
  const summary = (result.stdout ?? "")
    .split(/\r?\n/)
    .filter(line => /Tests\s+\d|inventory:|Test Files/.test(line))
    .slice(-2)
    .join(" · ");
  process.stdout.write(`ok (${ms} ms)${summary ? ` — ${summary}` : ""}\n`);
  catalog.set(step.name, { ok: true, ms });
}

report(catalog, true);

function report(map, ok) {
  const total = Date.now() - started;
  console.log(`\n[gate] ${ok ? "PASS" : "FAILED"} in ${(total / 1000).toFixed(1)}s · profile=${requireChain ? "chain-required" : "offline"}`);
  for (const [name, entry] of map) {
    console.log(`  ${entry.ok ? "PASS" : "FAIL"}  ${name}${entry.ok ? "" : ` (exit ${entry.exit})`}`);
  }
  if (!requireChain) {
    console.log("  note: live Besu/IPFS suites were skipped, not passed. Run with SAMPRAAN_REQUIRE_CHAIN=1 to require them.");
  }
}

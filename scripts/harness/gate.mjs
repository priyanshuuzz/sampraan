#!/usr/bin/env node
/**
 * SAMPRAAN quality / release gate.
 *
 * Runs the checks that must pass before any release, in dependency order, and
 * stops at the first failure with its real exit code.
 *
 *   pnpm run harness:gate
 *     offline gate: typecheck → inventory → tests (live suites skipped
 *     explicitly) → build. Database-backed suites are NOT provisioned here and
 *     are reported as skipped — never as passes.
 *
 *   pnpm run harness:gate:release
 *     RELEASE gate. Requires:
 *       - a live Besu/QBFT chain at BLOCKCHAIN_RPC_URL,
 *       - a live Kubo node at IPFS_API_URL (default http://127.0.0.1:5001/api/v0),
 *       - SAMPRAAN_GATE_MYSQL_URL pointing at a LOOPBACK MySQL 8 server.
 *     It provisions a throwaway database, applies the packaged migrations,
 *     verifies the schema and RBAC baseline, seeds only the deterministic
 *     fixtures, runs the five DB-backed suites explicitly (asserting ZERO
 *     skipped), then the full suite, then the production build, and finally
 *     drops the database again. See scripts/harness/gate-db.mjs.
 *
 *   SAMPRAAN_GATE_MYSQL_URL=… pnpm run harness:gate
 *     offline gate with DB provisioning: same DB steps, live chain/Kubo still
 *     skipped explicitly.
 *
 * A skipped suite is never counted as a passed one.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import {
  GateDbError,
  assertDbSuiteCounts,
  dropDatabase,
  provisionGateDatabase,
  resolveGateDbConfig,
} from "./gate-db.mjs";

const args = process.argv.slice(2);
const releaseProfile = args.includes("--release");
const forceDb = args.includes("--db") || process.env.SAMPRAAN_REQUIRE_DB === "1";
const requireChain =
  releaseProfile || process.env.SAMPRAAN_REQUIRE_CHAIN === "1";
const requireLiveIpfs =
  releaseProfile || process.env.SAMPRAAN_REQUIRE_LIVE_IPFS === "1";
const requireDb = releaseProfile || forceDb || Boolean(process.env.SAMPRAAN_GATE_MYSQL_URL);

const env = { ...process.env };
if (!requireChain) env.SAMPRAAN_SKIP_LIVE_CHAIN = "1";
else delete env.SAMPRAAN_SKIP_LIVE_CHAIN;
if (!requireLiveIpfs) env.SAMPRAAN_SKIP_LIVE_IPFS = "1";
else {
  delete env.SAMPRAAN_SKIP_LIVE_IPFS;
  // The live Kubo suite requires an explicit endpoint. Default to the documented
  // self-hosted node, but never invent a remote one: if it is not reachable the
  // suite fails, which is exactly what the release profile is for.
  if (!env.IPFS_API_URL) env.IPFS_API_URL = "http://127.0.0.1:5001/api/v0";
}

const DB_SUITES = [
  "server/crypto-assurance.db.test.ts",
  "server/modules/did/did-auth.db.test.ts",
  "server/modules/did/did-hardening.test.ts",
  "server/modules/asset-content/grants.reissue.test.ts",
  "server/db/rbac-baseline.test.ts",
];

const REPORT_DIR = path.resolve(".tmp");
const DB_TEST_REPORT = path.join(REPORT_DIR, "gate-db-tests.json");

const catalog = [];
const started = Date.now();
let provisioned = null;

function record(name, ok, detail = {}) {
  catalog.push({ name, ok, ...detail });
}

function runStep(name, command, stepArgs, stepEnv = env) {
  const at = Date.now();
  process.stdout.write(`[gate] ${name} … `);
  const result = spawnSync(command, stepArgs, {
    stdio: ["ignore", "pipe", "inherit"],
    env: stepEnv,
    shell: process.platform === "win32",
    encoding: "utf8",
  });
  const ms = Date.now() - at;
  if (result.status !== 0) {
    process.stdout.write(`FAIL (${ms} ms, exit ${result.status})\n`);
    if (result.stdout) process.stdout.write(result.stdout);
    record(name, false, { ms, exit: result.status });
    return { ok: false, ms, status: result.status, stdout: result.stdout ?? "" };
  }
  const summary = (result.stdout ?? "")
    .split(/\r?\n/)
    .filter(line => /Tests\s+\d|inventory:|Test Files/.test(line))
    .slice(-2)
    .join(" · ");
  process.stdout.write(`ok (${ms} ms)${summary ? ` — ${summary}` : ""}\n`);
  record(name, true, { ms });
  return { ok: true, ms, status: 0, stdout: result.stdout ?? "" };
}

/* ------------------------------------------------------------- provisioning */

async function provision() {
  process.stdout.write("[gate] provision-db … ");
  const at = Date.now();
  try {
    provisioned = await provisionGateDatabase({
      env,
      log: message => console.log(`\n${message}`),
    });
    process.stdout.write(`[gate] provision-db … ok (${Date.now() - at} ms)\n`);
    record("provision-db", true, { ms: Date.now() - at });
    return true;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error(`\n[gate] provision-db … FAIL (${Date.now() - at} ms)\n${detail}`);
    record("provision-db", false, { ms: Date.now() - at, exit: 1 });
    return false;
  }
}

async function cleanup() {
  if (!provisioned) return;
  try {
    const config = resolveGateDbConfig(env);
    const mysql = await import("mysql2/promise");
    await dropDatabase(mysql.createConnection.bind(mysql), config.baseUrl, provisioned.database, message =>
      console.log(`\n${message}`),
    );
  } catch (error) {
    console.error(`\n[gate] cleanup WARNING: ${error instanceof Error ? error.message : String(error)}`);
  }
  provisioned = null;
}

async function finish(ok) {
  await cleanup();
  const total = Date.now() - started;
  const profile =
    requireChain && requireLiveIpfs ? "release-live" : requireChain || requireLiveIpfs ? "partial-live" : "offline";
  console.log(`\n[gate] ${ok ? "PASS" : "FAILED"} in ${(total / 1000).toFixed(1)}s · profile=${profile}`);
  for (const entry of catalog) {
    console.log(`  ${entry.ok ? "PASS" : "FAIL"}  ${entry.name}${entry.ok ? "" : ` (exit ${entry.exit ?? 1})`}`);
  }
  if (!requireChain || !requireLiveIpfs) {
    console.log(
      "  note: skipped live suites are NOT passes. Offline profile skips live Besu + live Kubo; " +
        "run `pnpm run harness:gate:release` (requires the QBFT network and Kubo node) for the release gate.",
    );
  }
  if (!requireDb) {
    console.log(
      "  note: DB-backed suites (52 tests) were SKIPPED — not passed. Set SAMPRAAN_GATE_MYSQL_URL to provision " +
        "a throwaway database (see docs/engineering/CI-CD-PIPELINE.md); the release profile requires it.",
    );
  }
  if (provisioned) {
    console.log(`  note: DB-backed suites ran against ${provisioned.database} (dropped after the run).`);
  }
  process.exit(ok ? 0 : 1);
}

/* -------------------------------------------------------------------- main */

async function main() {
  mkdirSync(REPORT_DIR, { recursive: true });
  rmSync(DB_TEST_REPORT, { force: true });

  // Deterministic offline behaviour: without provisioning, do not let a
  // developer's .env DATABASE_URL silently make the result depend on their
  // machine. Empty value + explicit skip keeps the gate reproducible.
  if (!requireDb) {
    env.DATABASE_URL = "";
    env.SAMPRAAN_SKIP_DB_TESTS = "1";
  }

  const steps = [
    { name: "typecheck", cmd: "pnpm", args: ["run", "check"] },
    { name: "inventory", cmd: "node", args: ["scripts/harness/inventory.mjs"] },
  ];

  for (const step of steps) {
    const result = runStep(step.name, step.cmd, step.args);
    if (!result.ok) return finish(false);
  }

  if (requireDb) {
    const ok = await provision();
    if (!ok) return finish(false);
    const dbEnv = { ...env, DATABASE_URL: provisioned.url };
    delete dbEnv.SAMPRAAN_SKIP_DB_TESTS;

    const dbRun = runStep(
      "db-suites",
      "pnpm",
      [
        "exec",
        "vitest",
        "run",
        ...DB_SUITES,
        "--reporter=json",
        "--outputFile",
        DB_TEST_REPORT,
      ],
      dbEnv,
    );
    if (!dbRun.ok) return finish(false);

    // A JSON reporter file is the only trustworthy source of counts: a run that
    // skipped its suites would otherwise look green.
    let counts;
    try {
      counts = JSON.parse(readFileSync(DB_TEST_REPORT, "utf8"));
    } catch (error) {
      console.error(`[gate] db-suites FAILED: cannot read ${DB_TEST_REPORT}: ${error.message}`);
      record("db-suites-assert", false, { exit: 1 });
      return finish(false);
    }
    let assertion;
    try {
      assertion = assertDbSuiteCounts(counts);
      console.log(
        `[gate] db-suites-assert … ok — ${assertion.passed} passed, ${assertion.failed} failed, ${assertion.pending} skipped`,
      );
    } catch (error) {
      record("db-suites-assert", false, { exit: 1 });
      console.error(`[gate] ${error instanceof Error ? error.message : String(error)}`);
      return finish(false);
    }
    record("db-suites-assert", true, { ms: 0 });
    env.DATABASE_URL = provisioned.url;
    delete env.SAMPRAAN_SKIP_DB_TESTS;
  }

  const tests = runStep("tests", "pnpm", ["test"]);
  if (!tests.ok) return finish(false);
  const build = runStep("build", "pnpm", ["run", "build"]);
  if (!build.ok) return finish(false);

  return finish(true);
}

// Interruption must not leave a database behind.
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    console.log(`\n[gate] ${signal} — cleaning up`);
    await cleanup();
    process.exit(130);
  });
}

main().catch(async error => {
  console.error(`[gate] unexpected failure: ${error instanceof Error ? error.stack : String(error)}`);
  if (error instanceof GateDbError) console.error(error.message);
  await finish(false);
});

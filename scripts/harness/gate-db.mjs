#!/usr/bin/env node
/**
 * RELEASE GATE — EPHEMERAL DATABASE PROVISIONING (T-35).
 *
 * The release gate historically required a live Besu chain and a live Kubo node
 * but no database, so five DB-backed suites (52 tests) silently auto-skipped
 * inside the gate run. Their green result never covered DID hardening, grant
 * re-issue or the RBAC drift repair; those tests were only ever executed by hand
 * against a database a developer had prepared.
 *
 * This module closes that gap. Given ONE administrative MySQL URL it:
 *
 *   1. validates connectivity,
 *   2. refuses a non-loopback server (a release gate must never touch a
 *      production database) unless explicitly overridden,
 *   3. creates a uniquely named throwaway database,
 *   4. applies every migration through the PACKAGED runner
 *      (`server/migrate.ts`, the same code as `dist/migrate.js`),
 *   5. verifies the resulting schema (tables, journal, RBAC baseline),
 *   6. seeds only the deterministic fixture rows the DB suites require,
 *   7. verifies those fixtures,
 *   8. drops the database again — on success, on failure and on interruption.
 *
 * Every step is a hard failure. A missing URL in the release profile is a
 * failure, never a skip. Parallel runs get distinct database names.
 *
 * Configuration:
 *   SAMPRAAN_GATE_MYSQL_URL   mysql://user:pass@127.0.0.1:3308  (NO database path)
 *   SAMPRAAN_GATE_DB_NAME     optional explicit name (must match the gate prefix)
 *   SAMPRAAN_GATE_RUN_ID      optional run id used in the generated name
 *   SAMPRAAN_GATE_ALLOW_REMOTE_DB=1  allow a non-loopback host (CI service only)
 */

import { createRequire } from "node:module";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";

const require = createRequire(import.meta.url);

/** Every database this module creates starts with this prefix. */
export const GATE_DB_PREFIX = "sampraan_gate_";

/** Minimum schema the migrations must have produced. */
export const MIN_SCHEMA = Object.freeze({ tables: 37, journal: 11, roles: 4, permissions: 14 });

/**
 * Fixtures the DB-backed suites address by name. These are TEST FIXTURES
 * mirrored from the suites themselves — not a developer's demo database state.
 * `scripts/harness/gate-db.mjs` seeds exactly these rows and nothing else.
 */
export const GATE_FIXTURES = Object.freeze({
  identities: [
    {
      id: "11111111-1111-4111-8111-111111111111",
      displayName: "Gate Fixture Admin",
      organization: "SAMPRAAN GATE FIXTURE",
      did: "did:sampraan:dev-admin-aarav",
    },
    {
      id: "22222222-2222-4222-8222-222222222222",
      displayName: "Gate Fixture User",
      organization: "SAMPRAAN GATE FIXTURE",
      did: "did:sampraan:dev-user-riya",
    },
  ],
  didRecords: [
    {
      id: "33333333-3333-4333-8333-333333333333",
      identityId: "22222222-2222-4222-8222-222222222222",
      did: "did:sampraan:dev-user-riya",
      method: "sampraan",
      subject: "did:sampraan:dev-user-riya",
      keyIdentifier: "key-1-000000000000",
    },
  ],
});

export class GateDbError extends Error {
  constructor(step, message) {
    super(`[gate-db:${step}] ${message}`);
    this.name = "GateDbError";
    this.step = step;
  }
}

/* ------------------------------------------------------------------ config */

/** Parse and validate the administrative URL. Never logs credentials. */
export function resolveGateDbConfig(env = process.env) {
  const raw = env.SAMPRAAN_GATE_MYSQL_URL;
  if (!raw) {
    throw new GateDbError(
      "config",
      "SAMPRAAN_GATE_MYSQL_URL is not set. The release gate must provision its own database: " +
        "export SAMPRAAN_GATE_MYSQL_URL='mysql://root:password@127.0.0.1:3308' (no database path). " +
        "See docs/engineering/CI-CD-PIPELINE.md for the throwaway MySQL container command.",
    );
  }
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new GateDbError("config", "SAMPRAAN_GATE_MYSQL_URL is not a valid URL.");
  }
  if (parsed.protocol !== "mysql:") {
    throw new GateDbError("config", `SAMPRAAN_GATE_MYSQL_URL must use mysql:// (got ${parsed.protocol}//).`);
  }
  const databasePath = parsed.pathname.replace(/^\/+|\/+$/g, "");
  if (databasePath) {
    throw new GateDbError(
      "config",
      "SAMPRAAN_GATE_MYSQL_URL must NOT name a database — the gate creates its own throwaway database. " +
        "Remove the path so a typo can never target an existing database.",
    );
  }
  const host = parsed.hostname;
  const loopback = host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "[::1]";
  if (!loopback && env.SAMPRAAN_GATE_ALLOW_REMOTE_DB !== "1") {
    throw new GateDbError(
      "config",
      `refusing a non-loopback database host (${host}). A release gate must never provision against a ` +
        "shared or production server. Set SAMPRAAN_GATE_ALLOW_REMOTE_DB=1 only for an ephemeral CI service.",
    );
  }
  const runId = String(env.SAMPRAAN_GATE_RUN_ID ?? `${Date.now().toString(36)}_${process.pid}`)
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 40);
  if (!runId) throw new GateDbError("config", "SAMPRAAN_GATE_RUN_ID produced an empty run id.");
  const database = env.SAMPRAAN_GATE_DB_NAME ?? `${GATE_DB_PREFIX}${runId}`;

  return { baseUrl: raw, database, runId, host, user: parsed.username };
}

/** A gate database name must be impossible to confuse with a real one. */
export function assertSafeDatabaseName(name) {
  if (typeof name !== "string" || !new RegExp(`^${GATE_DB_PREFIX}[a-z0-9_]{1,48}$`).test(name)) {
    throw new GateDbError(
      "config",
      `refusing to create/drop database "${name}": gate databases must match ${GATE_DB_PREFIX}[a-z0-9_]{1,48}.`,
    );
  }
  return name;
}

/** DATABASE_URL for the throwaway database (path appended to the admin base). */
export function gateDatabaseUrl(baseUrl, database) {
  assertSafeDatabaseName(database);
  const parsed = new URL(baseUrl);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

/** host:port/database only — credentials never appear in logs or reports. */
export function describeTarget(baseUrl, database) {
  const parsed = new URL(baseUrl);
  return `${parsed.hostname}:${parsed.port || "3306"}/${database}`;
}

/* --------------------------------------------------------------- plumbing */

function defaultConnect() {
  // Lazy: unit tests inject a fake connect and must not need mysql2.
  const mysql = require("mysql2/promise");
  return mysql.createConnection.bind(mysql);
}

function defaultRun(command, args, options = {}) {
  return spawnSync(command, args, {
    stdio: ["ignore", "pipe", "pipe"],
    encoding: "utf8",
    shell: process.platform === "win32",
    ...options,
  });
}

async function withConnection(connect, url, fn) {
  const connection = await connect(url);
  try {
    return await fn(connection);
  } finally {
    await connection.end?.();
  }
}

const firstRow = rows => (Array.isArray(rows) ? rows[0] : rows);

async function scalar(connection, sql, params = []) {
  const [rows] = await connection.execute(sql, params);
  const row = firstRow(rows);
  return Number(Object.values(row ?? {})[0] ?? -1);
}

/* ------------------------------------------------------------------ steps */

export async function assertConnectivity(connect, baseUrl) {
  try {
    return await withConnection(connect, baseUrl, async connection => {
      const [rows] = await connection.query("SELECT 1 AS ok, VERSION() AS version");
      const row = firstRow(rows);
      if (Number(row?.ok) !== 1) throw new Error("SELECT 1 did not return 1");
      return String(row.version ?? "unknown");
    });
  } catch (error) {
    throw new GateDbError(
      "connectivity",
      `cannot reach the gate MySQL server: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

export async function createDatabase(connect, baseUrl, database) {
  assertSafeDatabaseName(database);
  try {
    await withConnection(connect, baseUrl, connection =>
      connection.query(`CREATE DATABASE \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`),
    );
  } catch (error) {
    throw new GateDbError(
      "create",
      `could not create ${database}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

export async function dropDatabase(connect, baseUrl, database, log = () => {}) {
  assertSafeDatabaseName(database);
  try {
    await withConnection(connect, baseUrl, connection => connection.query(`DROP DATABASE IF EXISTS \`${database}\``));
    log(`[gate-db] dropped ${database}`);
    return true;
  } catch (error) {
    // Cleanup failure must be visible but must never replace the real failure.
    log(`[gate-db] WARNING: could not drop ${database}: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}

/**
 * Apply every migration through the SAME runner the production image ships
 * (`server/migrate.ts`, bundled to `dist/migrate.js`). A non-zero exit is a hard
 * failure: the gate must never run tests against a half-migrated schema.
 */
export async function applyMigrations({ run = defaultRun, databaseUrl, log = () => {} }) {
  const result = run(process.execPath, ["--import", "tsx", "server/migrate.ts"], {
    env: { ...process.env, DATABASE_URL: databaseUrl, NODE_ENV: "test" },
  });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  if (result.status !== 0) {
    throw new GateDbError(
      "migrate",
      `migration runner exited ${result.status}:\n${output.trim().slice(-4000)}`,
    );
  }
  if (!/All pending migrations applied successfully/.test(output)) {
    throw new GateDbError("migrate", `migration runner did not confirm success:\n${output.trim().slice(-2000)}`);
  }
  log("[gate-db] migrations applied");
  return output;
}

/**
 * Counts from the DB-suite JSON report. A skipped or empty run is a FAILURE: the
 * whole point of T-35 is that the gate must not go green while DB tests skip.
 */
export function assertDbSuiteCounts(counts) {
  const passed = Number(counts?.numPassedTests ?? 0);
  const failed = Number(counts?.numFailedTests ?? 0);
  const pending = Number(counts?.numPendingTests ?? 0);
  if (failed > 0 || pending > 0 || passed === 0) {
    throw new GateDbError(
      "db-suites",
      `DB-backed suites did not complete: ${passed} passed / ${failed} failed / ${pending} skipped`,
    );
  }
  return { passed, failed, pending };
}

/** Assert the schema really is migrated and the RBAC baseline was written. */
export async function verifySchema(connect, databaseUrl) {
  return withConnection(connect, databaseUrl, async connection => {
    const [[tables]] = await connection.query(
      "SELECT COUNT(*) AS total FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'",
    );
    const journal = await scalar(connection, "SELECT COUNT(*) FROM `__drizzle_migrations`");
    let roles = -1;
    let permissions = -1;
    let grants = -1;
    try {
      roles = await scalar(connection, "SELECT COUNT(*) FROM `roles`");
      permissions = await scalar(connection, "SELECT COUNT(*) FROM `permissions`");
      grants = await scalar(connection, "SELECT COUNT(*) FROM `role_permissions`");
    } catch {
      // Reported by the assertions below with a clear message.
    }
    const summary = { tables: Number(tables.total), journal, roles, permissions, grants };
    if (summary.tables < MIN_SCHEMA.tables) {
      throw new GateDbError("verify", `only ${summary.tables} tables exist; expected >= ${MIN_SCHEMA.tables}`);
    }
    if (summary.journal < MIN_SCHEMA.journal) {
      throw new GateDbError("verify", `only ${summary.journal} applied migrations; expected >= ${MIN_SCHEMA.journal}`);
    }
    if (summary.roles < MIN_SCHEMA.roles || summary.permissions < MIN_SCHEMA.permissions) {
      throw new GateDbError(
        "verify",
        `RBAC baseline incomplete: ${summary.roles} role(s), ${summary.permissions} permission(s); ` +
          `expected >= ${MIN_SCHEMA.roles} and >= ${MIN_SCHEMA.permissions}`,
      );
    }
    if (summary.grants <= 0) {
      throw new GateDbError("verify", "RBAC baseline wrote no role_permissions rows");
    }
    return summary;
  });
}

/** Insert ONLY the deterministic fixtures the DB-backed suites address. */
export async function seedFixtures(connect, databaseUrl) {
  try {
    return await withConnection(connect, databaseUrl, async connection => {
      for (const identity of GATE_FIXTURES.identities) {
        await connection.execute(
          "INSERT INTO `identities` (`id`, `displayName`, `organization`, `status`, `did`, `lifecycleState`, `scope`) " +
            "VALUES (?, ?, ?, 'ACTIVE', ?, 'VERIFIED', ?) " +
            "ON DUPLICATE KEY UPDATE `displayName` = VALUES(`displayName`), `organization` = VALUES(`organization`), " +
            "`status` = 'ACTIVE', `lifecycleState` = 'VERIFIED'",
          [identity.id, identity.displayName, identity.organization, identity.did, identity.organization],
        );
      }
      for (const record of GATE_FIXTURES.didRecords) {
        await connection.execute(
          "INSERT INTO `did_records` (`id`, `identityId`, `did`, `method`, `subject`, `status`, `keyStatus`, `keyIdentifier`) " +
            "VALUES (?, ?, ?, ?, ?, 'ACTIVE', 'ACTIVE', ?) " +
            "ON DUPLICATE KEY UPDATE `status` = 'ACTIVE', `keyStatus` = 'ACTIVE'",
          [record.id, record.identityId, record.did, record.method, record.subject, record.keyIdentifier],
        );
      }
      return { identities: GATE_FIXTURES.identities.length, didRecords: GATE_FIXTURES.didRecords.length };
    });
  } catch (error) {
    throw new GateDbError(
      "seed",
      `could not write the deterministic fixtures: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/** Verify the fixture rows are readable exactly as the suites will read them. */
export async function verifyFixtures(connect, databaseUrl) {
  return withConnection(connect, databaseUrl, async connection => {
    const identities = await scalar(
      connection,
      "SELECT COUNT(*) FROM `identities` WHERE `did` IN (?, ?)",
      GATE_FIXTURES.identities.map(identity => identity.did),
    );
    const didRecords = await scalar(
      connection,
      "SELECT COUNT(*) FROM `did_records` WHERE `did` = ? AND `status` = 'ACTIVE'",
      [GATE_FIXTURES.didRecords[0].did],
    );
    if (identities !== GATE_FIXTURES.identities.length) {
      throw new GateDbError("verify-fixtures", `${identities} fixture identities found, expected ${GATE_FIXTURES.identities.length}`);
    }
    if (didRecords !== 1) {
      throw new GateDbError("verify-fixtures", `${didRecords} active fixture DID records found, expected 1`);
    }
    return { identities, didRecords };
  });
}

/* ------------------------------------------------------------- provisioner */

/**
 * Full provisioning sequence. Returns `{ database, url, summary, version }`.
 * On ANY failure the database is dropped before the error propagates.
 */
export async function provisionGateDatabase({
  env = process.env,
  connect = defaultConnect(),
  run = defaultRun,
  log = message => console.log(message),
} = {}) {
  const config = resolveGateDbConfig(env);
  assertSafeDatabaseName(config.database);
  const target = describeTarget(config.baseUrl, config.database);
  log(`[gate-db] provisioning ${target}`);

  const version = await assertConnectivity(connect, config.baseUrl);
  log(`[gate-db] server reachable (MySQL ${version})`);

  await createDatabase(connect, config.baseUrl, config.database);
  const url = gateDatabaseUrl(config.baseUrl, config.database);

  try {
    await applyMigrations({ run, databaseUrl: url, log });
    const summary = await verifySchema(connect, url);
    log(
      `[gate-db] schema verified: ${summary.tables} tables, ${summary.journal} migrations, ` +
        `${summary.roles} role(s), ${summary.permissions} permission(s), ${summary.grants} grant(s)`,
    );
    const fixtures = await seedFixtures(connect, url);
    await verifyFixtures(connect, url);
    log(`[gate-db] fixtures ready: ${fixtures.identities} identity(ies), ${fixtures.didRecords} DID record(s)`);
    return { database: config.database, url, summary, fixtures, version };
  } catch (error) {
    await dropDatabase(connect, config.baseUrl, config.database, log);
    throw error;
  }
}

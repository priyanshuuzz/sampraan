/**
 * RELEASE GATE — regression tests for the ephemeral database provisioner.
 *
 * These pin the failure modes that made T-35 possible in the first place: a gate
 * that silently skips its database tests, or that reports success after a failed
 * migration / seed, is worse than no gate at all. Every case here asserts a HARD
 * failure (and, where a database was created, that it is dropped again).
 *
 * No live MySQL is touched: a scripted connection factory stands in for the
 * driver, so these tests run everywhere and never point at a real database.
 */
import { describe, expect, it } from "vitest";
import {
  GateDbError,
  GATE_DB_PREFIX,
  assertDbSuiteCounts,
  assertSafeDatabaseName,
  createDatabase,
  gateDatabaseUrl,
  provisionGateDatabase,
  resolveGateDbConfig,
  verifySchema,
} from "../scripts/harness/gate-db.mjs";

const BASE = "mysql://root:pw@127.0.0.1:3308";

type Scripted = {
  tables?: number;
  journal?: number;
  roles?: number;
  permissions?: number;
  grants?: number;
  identities?: number;
  didRecords?: number;
  failOn?: string;
};

/** Minimal mysql2-compatible connection that answers by SQL text. */
function scriptedConnect(options: Scripted = {}) {
  const state = {
    dropped: [] as string[],
    created: [] as string[],
    failOn: options.failOn,
  };
  const numbers: Record<string, number> = {
    tables: options.tables ?? 38,
    journal: options.journal ?? 11,
    roles: options.roles ?? 4,
    permissions: options.permissions ?? 14,
    grants: options.grants ?? 24,
    identities: options.identities ?? 2,
    didRecords: options.didRecords ?? 1,
  };

  const connect = async (url: string) => {
    const database = new URL(url).pathname.replace(/^\//, "");
    return {
      async query(sql: string) {
        if (state.failOn && sql.includes(state.failOn)) throw new Error(`scripted failure: ${state.failOn}`);
        if (sql.startsWith("SELECT 1 AS ok")) return [[{ ok: 1, version: "8.4.0-scripted" }], []];
        if (sql.startsWith("CREATE DATABASE")) {
          state.created.push(/`([^`]+)`/.exec(sql)?.[1] ?? database);
          return [{ affectedRows: 1 }, []];
        }
        if (sql.startsWith("DROP DATABASE")) {
          state.dropped.push(/`([^`]+)`/.exec(sql)?.[1] ?? database);
          return [{ affectedRows: 1 }, []];
        }
        if (sql.includes("information_schema.tables")) return [[{ total: numbers.tables }], []];
        if (sql.includes("__drizzle_migrations")) return [[{ total: numbers.journal }], []];
        throw new Error(`unscripted query: ${sql}`);
      },
      async execute(sql: string) {
        if (state.failOn && sql.includes(state.failOn)) throw new Error(`scripted failure: ${state.failOn}`);
        if (sql.includes("__drizzle_migrations")) return [[{ total: numbers.journal }], []];
        if (sql.includes("information_schema.tables")) return [[{ total: numbers.tables }], []];
        if (sql.includes("FROM `roles`")) return [[{ total: numbers.roles }], []];
        if (sql.includes("FROM `permissions`")) return [[{ total: numbers.permissions }], []];
        if (sql.includes("FROM `role_permissions`")) return [[{ total: numbers.grants }], []];
        if (sql.includes("FROM `identities`")) return [[{ total: numbers.identities }], []];
        if (sql.includes("FROM `did_records`")) return [[{ total: numbers.didRecords }], []];
        if (sql.includes("INSERT INTO")) return [{ affectedRows: 1 }, []];
        throw new Error(`unscripted execute: ${sql}`);
      },
      async end() {},
    };
  };
  return { connect, state };
}

const migrateOk = { status: 0, stdout: "[Migrate] All pending migrations applied successfully.\n", stderr: "" };

describe("gate database configuration", () => {
  it("fails hard when the gate MySQL URL is missing (no silent skip)", () => {
    expect(() => resolveGateDbConfig({})).toThrow(GateDbError);
    try {
      resolveGateDbConfig({});
    } catch (error) {
      expect((error as GateDbError).step).toBe("config");
      expect((error as GateDbError).message).toContain("SAMPRAAN_GATE_MYSQL_URL");
    }
  });

  it("refuses a URL that already names a database", () => {
    expect(() => resolveGateDbConfig({ SAMPRAAN_GATE_MYSQL_URL: `${BASE}/sampraan` })).toThrow(
      /must NOT name a database/,
    );
  });

  it("refuses a non-loopback host (never provision against production)", () => {
    expect(() => resolveGateDbConfig({ SAMPRAAN_GATE_MYSQL_URL: "mysql://root:pw@db.prod.example:3306" })).toThrow(
      /non-loopback/,
    );
    // The override exists ONLY for an ephemeral CI service and still requires
    // the connection URL to name no existing database.
    expect(
      resolveGateDbConfig({
        SAMPRAAN_GATE_MYSQL_URL: "mysql://root:pw@db.ci.internal:3306",
        SAMPRAAN_GATE_ALLOW_REMOTE_DB: "1",
        SAMPRAAN_GATE_RUN_ID: "ci",
      }).database,
    ).toBe(`${GATE_DB_PREFIX}ci`);
  });

  it("accepts a loopback server and derives a prefixed, run-scoped name", () => {
    const config = resolveGateDbConfig({ SAMPRAAN_GATE_MYSQL_URL: BASE, SAMPRAAN_GATE_RUN_ID: "Run-42" });
    expect(config.database).toBe(`${GATE_DB_PREFIX}run42`);
    expect(config.host).toBe("127.0.0.1");
  });

  it("refuses to create or drop a database name outside the gate namespace", () => {
    expect(() => assertSafeDatabaseName("sampraan")).toThrow(/must match/);
    expect(() => assertSafeDatabaseName("sampraan_gate_")).toThrow(/must match/);
    expect(() => assertSafeDatabaseName("sampraan_gate_ok")).not.toThrow();
  });

  it("builds DATABASE_URL without leaking the admin query string", () => {
    expect(gateDatabaseUrl(`${BASE}?ssl=false`, "sampraan_gate_x")).toBe(
      "mysql://root:pw@127.0.0.1:3308/sampraan_gate_x?ssl=false",
    );
  });
});

describe("gate database provisioning", () => {
  it("creates, migrates, verifies and seeds a throwaway database", async () => {
    const { connect, state } = scriptedConnect();
    const result = await provisionGateDatabase({
      env: { SAMPRAAN_GATE_MYSQL_URL: BASE, SAMPRAAN_GATE_RUN_ID: "happy" },
      connect,
      run: () => migrateOk,
      log: () => {},
    });
    expect(result.database).toBe("sampraan_gate_happy");
    expect(result.summary.tables).toBe(38);
    expect(state.created).toEqual(["sampraan_gate_happy"]);
    expect(state.dropped).toEqual([]);
  });

  it("fails and drops the database when the migration runner exits non-zero", async () => {
    const { connect, state } = scriptedConnect();
    await expect(
      provisionGateDatabase({
        env: { SAMPRAAN_GATE_MYSQL_URL: BASE, SAMPRAAN_GATE_RUN_ID: "badmig" },
        connect,
        run: () => ({ status: 1, stdout: "", stderr: "[Migrate] Migration FAILED: duplicate column" }),
        log: () => {},
      }),
    ).rejects.toThrow(/migration runner exited 1/);
    expect(state.dropped).toEqual(["sampraan_gate_badmig"]);
  });

  it("fails when the runner exits 0 without confirming the migration", async () => {
    const { connect } = scriptedConnect();
    await expect(
      provisionGateDatabase({
        env: { SAMPRAAN_GATE_MYSQL_URL: BASE, SAMPRAAN_GATE_RUN_ID: "quiet" },
        connect,
        run: () => ({ status: 0, stdout: "nothing happened", stderr: "" }),
        log: () => {},
      }),
    ).rejects.toThrow(/did not confirm success/);
  });

  it("fails when the migrated schema is incomplete", async () => {
    const { connect, state } = scriptedConnect({ tables: 3 });
    await expect(
      provisionGateDatabase({
        env: { SAMPRAAN_GATE_MYSQL_URL: BASE, SAMPRAAN_GATE_RUN_ID: "thin" },
        connect,
        run: () => migrateOk,
        log: () => {},
      }),
    ).rejects.toThrow(/only 3 tables/);
    expect(state.dropped).toEqual(["sampraan_gate_thin"]);
  });

  it("fails when the RBAC baseline was not written", async () => {
    const { connect } = scriptedConnect({ roles: 0, permissions: 0, grants: 0 });
    await expect(
      provisionGateDatabase({
        env: { SAMPRAAN_GATE_MYSQL_URL: BASE, SAMPRAAN_GATE_RUN_ID: "norbac" },
        connect,
        run: () => migrateOk,
        log: () => {},
      }),
    ).rejects.toThrow(/RBAC baseline incomplete/);
  });

  it("fails and drops the database when fixture seeding fails", async () => {
    const { connect, state } = scriptedConnect({ failOn: "INSERT INTO `identities`" });
    await expect(
      provisionGateDatabase({
        env: { SAMPRAAN_GATE_MYSQL_URL: BASE, SAMPRAAN_GATE_RUN_ID: "badseed" },
        connect,
        run: () => migrateOk,
        log: () => {},
      }),
    ).rejects.toThrow(/could not write the deterministic fixtures/);
    expect(state.dropped).toEqual(["sampraan_gate_badseed"]);
  });

  it("fails when the fixtures are not readable after seeding", async () => {
    const { connect } = scriptedConnect({ identities: 1 });
    await expect(
      provisionGateDatabase({
        env: { SAMPRAAN_GATE_MYSQL_URL: BASE, SAMPRAAN_GATE_RUN_ID: "badverify" },
        connect,
        run: () => migrateOk,
        log: () => {},
      }),
    ).rejects.toThrow(/fixture identities found/);
  });

  it("reports an unreachable server instead of proceeding", async () => {
    const connect = async () => ({
      async query() {
        throw new Error("ECONNREFUSED 127.0.0.1:3308");
      },
      async execute() {
        throw new Error("ECONNREFUSED");
      },
      async end() {},
    });
    await expect(
      provisionGateDatabase({ env: { SAMPRAAN_GATE_MYSQL_URL: BASE }, connect, run: () => migrateOk, log: () => {} }),
    ).rejects.toThrow(/cannot reach the gate MySQL server/);
  });

  it("createDatabase refuses an unsafe name before touching the server", async () => {
    const { connect, state } = scriptedConnect();
    await expect(createDatabase(connect, BASE, "sampraan")).rejects.toThrow(/must match/);
    expect(state.created).toEqual([]);
  });

  it("verifySchema surfaces missing RBAC grants distinctly", async () => {
    const { connect } = scriptedConnect({ grants: 0 });
    await expect(verifySchema(connect, `${BASE}/sampraan_gate_x`)).rejects.toThrow(/wrote no role_permissions/);
  });
});

describe("gate database-suite counts", () => {
  it("accepts a complete run", () => {
    expect(assertDbSuiteCounts({ numPassedTests: 52, numFailedTests: 0, numPendingTests: 0 })).toEqual({
      passed: 52,
      failed: 0,
      pending: 0,
    });
  });

  it("rejects a run that skipped its DB suites (skips are not passes)", () => {
    expect(() => assertDbSuiteCounts({ numPassedTests: 0, numFailedTests: 0, numPendingTests: 52 })).toThrow(
      GateDbError,
    );
  });

  it("rejects a run containing failed tests", () => {
    expect(() => assertDbSuiteCounts({ numPassedTests: 51, numFailedTests: 1, numPendingTests: 0 })).toThrow(
      /1 failed/,
    );
  });

  it("rejects an empty report (a missing or unreadable run is not green)", () => {
    expect(() => assertDbSuiteCounts(undefined)).toThrow(/passed/);
  });
});

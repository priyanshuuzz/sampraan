import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * SEC-07 regression: /ready is UNAUTHENTICATED.
 *
 * A failed schema probe used to return the raw driver message, which published
 * the probe SQL (table names and WHERE clause) to any anonymous caller. The
 * detail must now be a stable category (plus a driver CODE at most), never the
 * statement text.
 */

const dbMock = vi.hoisted(() => ({
  execute: vi.fn(),
  getDb: vi.fn(),
}));

vi.mock("../../db", async importOriginal => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, getDb: dbMock.getDb };
});

import { checkSchemaReady } from "./schema-readiness";

beforeEach(() => {
  vi.clearAllMocks();
  dbMock.getDb.mockResolvedValue({ execute: dbMock.execute });
});

describe("schema readiness probe", () => {
  it("reports MIGRATED when every required table is present", async () => {
    dbMock.execute.mockResolvedValue([
      [
        { tableName: "identities" },
        { tableName: "did_key_records" },
        { tableName: "asset_content_versions" },
        { tableName: "mint_requests" },
        { tableName: "assurance_challenges" },
      ],
    ]);
    const result = await checkSchemaReady();
    expect(result.ready).toBe(true);
    expect(result.detail).toBe("MIGRATED");
  });

  it("names the missing tables when the schema is behind", async () => {
    dbMock.execute.mockResolvedValue([[{ tableName: "identities" }]]);
    const result = await checkSchemaReady();
    expect(result.ready).toBe(false);
    expect(result.detail).toContain("SCHEMA_OUT_OF_DATE");
    expect(result.missingTables.length).toBeGreaterThan(0);
  });

  it("never publishes SQL text or schema internals when the probe throws", async () => {
    const driverError = Object.assign(
      new Error(
        "Failed query: \n      SELECT TABLE_NAME AS tableName\n      FROM information_schema.tables\n      WHERE table_schema = DATABASE()",
      ),
      { code: "ER_NO_SUCH_TABLE" },
    );
    dbMock.execute.mockRejectedValue(driverError);

    const result = await checkSchemaReady();
    expect(result.ready).toBe(false);
    expect(result.detail).not.toContain("SELECT");
    expect(result.detail).not.toContain("information_schema");
    expect(result.detail).not.toContain("TABLE_NAME");
    expect(result.detail).toBe("SCHEMA_PROBE_FAILED (ER_NO_SUCH_TABLE)");
  });

  it("omits an unrecognised error code instead of echoing the message", async () => {
    dbMock.execute.mockRejectedValue(new Error("connect ECONNREFUSED 10.0.0.5:3306"));
    const result = await checkSchemaReady();
    expect(result.detail).toBe("SCHEMA_PROBE_FAILED");
    expect(result.detail).not.toContain("10.0.0.5");
  });

  it("fails closed when no database handle exists", async () => {
    dbMock.getDb.mockResolvedValue(null);
    const result = await checkSchemaReady();
    expect(result.ready).toBe(false);
    expect(result.detail).toBe("DATABASE_UNAVAILABLE");
  });
});

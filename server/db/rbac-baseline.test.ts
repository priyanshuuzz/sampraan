/**
 * RBAC baseline regression (LIVE database).
 *
 * Guards the deployment defect this module was written for: a freshly migrated
 * database had zero roles/permissions, so an identity could be minted but never
 * granted a tenant role. Runs against the database in DATABASE_URL; skipped when
 * no database is configured or when SAMPRAAN_SKIP_DB_TESTS=1.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/mysql2";
import { sql } from "drizzle-orm";
import {
  ensureRbacBaseline,
  PERMISSION_KEYS,
  ROLE_PERMISSIONS,
} from "./rbac-baseline";

const databaseUrl = process.env.DATABASE_URL;
const skip = !databaseUrl || process.env.SAMPRAAN_SKIP_DB_TESTS === "1";

describe.skipIf(skip)("RBAC baseline seeding (live database)", () => {
  // Created lazily: the suite body of a skipped describe still executes, and
  // drizzle(undefined) throws at construction time, which would turn an
  // intentional opt-out into a collection error.
  let db: ReturnType<typeof drizzle>;
  beforeAll(() => {
    db = drizzle(databaseUrl as string);
  });

  afterAll(async () => {
    // drizzle's pool keeps the process alive under vitest forceExit-less runs.
    await (db as unknown as { $client?: { end?: () => Promise<void> } }).$client?.end?.();
  });

  const count = async (query: ReturnType<typeof sql>): Promise<number> => {
    const rows = (await db.execute(query)) as unknown as [Array<{ total: number | string }>];
    return Number(rows[0]?.[0]?.total ?? -1);
  };

  it("is idempotent: running it twice changes nothing and duplicates nothing", async () => {
    const first = await ensureRbacBaseline(db);
    const second = await ensureRbacBaseline(db);

    expect(second.roles).toBe(first.roles);
    expect(second.permissions).toBe(first.permissions);
    expect(second.grants).toBe(first.grants);
  });

  it("creates every canonical role, permission and grant", async () => {
    const result = await ensureRbacBaseline(db);

    for (const name of Object.keys(ROLE_PERMISSIONS)) {
      const present = await count(sql`SELECT COUNT(*) AS total FROM roles WHERE name = ${name}`);
      expect(present, `role ${name} must exist`).toBe(1);
    }
    for (const key of PERMISSION_KEYS) {
      const present = await count(sql`SELECT COUNT(*) AS total FROM permissions WHERE \`key\` = ${key}`);
      expect(present, `permission ${key} must exist`).toBe(1);
    }

    // Exact grant count per role — least privilege, no accidental extras added
    // by this module (pre-existing extras are preserved, so only assert >=).
    for (const [roleName, keys] of Object.entries(ROLE_PERMISSIONS)) {
      const granted = await count(sql`
        SELECT COUNT(*) AS total
        FROM role_permissions rp
        JOIN roles r ON r.id = rp.roleId
        JOIN permissions p ON p.id = rp.permissionId
        WHERE r.name = ${roleName} AND p.\`key\` IN (${sql.join(keys.map(key => sql`${key}`), sql`, `)})
      `);
      expect(granted, `role ${roleName} grants`).toBe(keys.length);
    }

    expect(result.roles).toBeGreaterThanOrEqual(4);
    expect(result.permissions).toBeGreaterThanOrEqual(PERMISSION_KEYS.length);
  });

  it("repairs a role whose grants were removed (drift is healed, not ignored)", async () => {
    await ensureRbacBaseline(db);
    await db.execute(sql`
      DELETE rp FROM role_permissions rp
      JOIN roles r ON r.id = rp.roleId
      JOIN permissions p ON p.id = rp.permissionId
      WHERE r.name = 'AUDITOR' AND p.\`key\` = 'audit:read'
    `);
    const before = await count(sql`
      SELECT COUNT(*) AS total
      FROM role_permissions rp JOIN roles r ON r.id = rp.roleId
      WHERE r.name = 'AUDITOR'
    `);

    await ensureRbacBaseline(db);

    const after = await count(sql`
      SELECT COUNT(*) AS total
      FROM role_permissions rp JOIN roles r ON r.id = rp.roleId
      WHERE r.name = 'AUDITOR'
    `);
    expect(after).toBe(before + 1);

    const auditRead = await count(sql`
      SELECT COUNT(*) AS total
      FROM role_permissions rp
      JOIN roles r ON r.id = rp.roleId
      JOIN permissions p ON p.id = rp.permissionId
      WHERE r.name = 'AUDITOR' AND p.\`key\` = 'audit:read'
    `);
    expect(auditRead).toBe(1);
  });

  it("leaves the administrator's full capability set intact", async () => {
    await ensureRbacBaseline(db);
    const adminGrants = await count(sql`
      SELECT COUNT(*) AS total
      FROM role_permissions rp JOIN roles r ON r.id = rp.roleId
      WHERE r.name = 'ADMIN'
    `);
    expect(adminGrants).toBeGreaterThanOrEqual(PERMISSION_KEYS.length);
  });
});

/**
 * Persistence for Asset Intelligence.
 *
 * Kept out of the (already large) `server/db.ts` on purpose: this module is the
 * only writer of the three research tables, so its organization/asset scoping
 * rules live next to the queries that implement them.
 *
 * Every function degrades to null/[] when the database is unavailable, exactly
 * like the rest of the read model, so a missing DB never fabricates success.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  researchBriefs,
  researchRequests,
  researchSources,
  type InsertResearchBrief,
  type InsertResearchRequest,
  type InsertResearchSource,
  type ResearchBrief,
  type ResearchRequest,
  type ResearchSource,
} from "../../../drizzle/schema";
import { getDb } from "../../db";

export type ResearchStore = {
  createRequest: (values: Omit<InsertResearchRequest, "id" | "createdAt">) => Promise<ResearchRequest | null>;
  updateRequest: (id: string, patch: Partial<InsertResearchRequest>) => Promise<ResearchRequest | null>;
  getRequest: (id: string) => Promise<ResearchRequest | null>;
  listRequestsForAsset: (assetRowId: string, limit?: number) => Promise<ResearchRequest[]>;
  listActiveRequestsForAsset: (assetRowId: string) => Promise<ResearchRequest[]>;
  createSources: (values: Omit<InsertResearchSource, "id" | "createdAt">[]) => Promise<ResearchSource[]>;
  listSources: (requestId: string) => Promise<ResearchSource[]>;
  getSource: (sourceId: string) => Promise<ResearchSource | null>;
  createBrief: (values: Omit<InsertResearchBrief, "id" | "createdAt">) => Promise<ResearchBrief | null>;
  listBriefs: (requestId: string) => Promise<ResearchBrief[]>;
  getBrief: (briefId: string) => Promise<ResearchBrief | null>;
  /**
   * Guarded by `expectedStatus` when provided: returns null when the row is no
   * longer in that state, so two concurrent reviewers cannot both decide.
   */
  updateBrief: (briefId: string, patch: Partial<InsertResearchBrief>, expectedStatus?: ResearchBrief["status"]) => Promise<ResearchBrief | null>;
};

const ACTIVE_STATUSES = ["PENDING", "PROCESSING", "DRAFT_READY"] as const;

export const researchStore: ResearchStore = {
  async createRequest(values) {
    const db = await getDb();
    if (!db) return null;
    const id = crypto.randomUUID();
    await db.insert(researchRequests).values({ ...values, id });
    const rows = await db.select().from(researchRequests).where(eq(researchRequests.id, id)).limit(1);
    return rows[0] ?? null;
  },

  async updateRequest(id, patch) {
    const db = await getDb();
    if (!db) return null;
    await db.update(researchRequests).set(patch).where(eq(researchRequests.id, id));
    const rows = await db.select().from(researchRequests).where(eq(researchRequests.id, id)).limit(1);
    return rows[0] ?? null;
  },

  async getRequest(id) {
    const db = await getDb();
    if (!db) return null;
    const rows = await db.select().from(researchRequests).where(eq(researchRequests.id, id)).limit(1);
    return rows[0] ?? null;
  },

  async listRequestsForAsset(assetRowId, limit = 25) {
    const db = await getDb();
    if (!db) return [];
    return db
      .select()
      .from(researchRequests)
      .where(eq(researchRequests.assetId, assetRowId))
      .orderBy(desc(researchRequests.createdAt))
      .limit(Math.min(Math.max(limit, 1), 100));
  },

  async listActiveRequestsForAsset(assetRowId) {
    const db = await getDb();
    if (!db) return [];
    return db
      .select()
      .from(researchRequests)
      .where(and(eq(researchRequests.assetId, assetRowId), inArray(researchRequests.status, [...ACTIVE_STATUSES])))
      .orderBy(desc(researchRequests.createdAt))
      .limit(10);
  },

  async createSources(values) {
    const db = await getDb();
    if (!db || values.length === 0) return [];
    const rows = values.map(value => ({ ...value, id: crypto.randomUUID() }));
    await db.insert(researchSources).values(rows);
    return db
      .select()
      .from(researchSources)
      .where(eq(researchSources.requestId, values[0].requestId))
      .orderBy(researchSources.position);
  },

  async listSources(requestId) {
    const db = await getDb();
    if (!db) return [];
    return db.select().from(researchSources).where(eq(researchSources.requestId, requestId)).orderBy(researchSources.position);
  },

  async getSource(sourceId) {
    const db = await getDb();
    if (!db) return null;
    const rows = await db.select().from(researchSources).where(eq(researchSources.id, sourceId)).limit(1);
    return rows[0] ?? null;
  },

  async createBrief(values) {
    const db = await getDb();
    if (!db) return null;
    const id = crypto.randomUUID();
    await db.insert(researchBriefs).values({ ...values, id });
    const rows = await db.select().from(researchBriefs).where(eq(researchBriefs.id, id)).limit(1);
    return rows[0] ?? null;
  },

  async listBriefs(requestId) {
    const db = await getDb();
    if (!db) return [];
    return db.select().from(researchBriefs).where(eq(researchBriefs.requestId, requestId)).orderBy(desc(researchBriefs.revision));
  },

  async getBrief(briefId) {
    const db = await getDb();
    if (!db) return null;
    const rows = await db.select().from(researchBriefs).where(eq(researchBriefs.id, briefId)).limit(1);
    return rows[0] ?? null;
  },

  async updateBrief(briefId, patch, expectedStatus) {
    const db = await getDb();
    if (!db) return null;
    const result = await db
      .update(researchBriefs)
      .set(patch)
      .where(expectedStatus ? and(eq(researchBriefs.id, briefId), eq(researchBriefs.status, expectedStatus)) : eq(researchBriefs.id, briefId));
    const affected = (result as unknown as [{ affectedRows?: number }])[0]?.affectedRows ?? 0;
    if (expectedStatus && affected === 0) return null;
    const rows = await db.select().from(researchBriefs).where(eq(researchBriefs.id, briefId)).limit(1);
    return rows[0] ?? null;
  },
};


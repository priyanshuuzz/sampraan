/**
 * Persistence for evidence pack metadata + contents.
 *
 * The stored row is the authoritative copy an export is verified against. It
 * contains evidence METADATA only (no asset content, no keys, no storage refs).
 * Reads are always organization-scoped; a cross-organization lookup returns
 * null so the router can answer NOT_FOUND without confirming existence.
 */
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "../../db";
import { evidencePacks } from "../../../drizzle/schema";
import type { AdvisoryNarrative, PackContents } from "./evidence.types";

export interface EvidencePackRecord {
  id: string;
  packId: string;
  organization: string;
  requestedByIdentityId: string;
  categories: string[];
  itemCount: number;
  /** Items carrying a recorded chain receipt (not independently verified). */
  anchoredCount: number;
  recordedCount: number;
  unavailableCount: number;
  integrityHash: string;
  contents: PackContents;
  advisory: AdvisoryNarrative;
  createdAt: Date | null;
  lastExportedAt: Date | null;
  exportCount: number;
}

export interface CreateEvidencePackInput {
  packId: string;
  organization: string;
  requestedByIdentityId: string;
  contents: PackContents;
  advisory: AdvisoryNarrative;
  integrityHash: string;
}

export async function insertEvidencePack(input: CreateEvidencePackInput): Promise<EvidencePackRecord> {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  const id = crypto.randomUUID();
  await db.insert(evidencePacks).values({
    id,
    packId: input.packId,
    organization: input.organization,
    requestedByIdentityId: input.requestedByIdentityId,
    categories: input.contents.scope.categories,
    itemCount: input.contents.counts.items,
    anchoredCount: input.contents.counts.anchored,
    recordedCount: input.contents.counts.recorded,
    unavailableCount: input.contents.counts.unavailableCategories,
    integrityHash: input.integrityHash,
    contents: input.contents,
    advisory: input.advisory,
  });
  const stored = await findEvidencePack(input.organization, input.packId);
  if (!stored) throw new Error("Evidence pack could not be read back after insert");
  return stored;
}

function toRecord(row: typeof evidencePacks.$inferSelect): EvidencePackRecord {
  return {
    id: row.id,
    packId: row.packId,
    organization: row.organization,
    requestedByIdentityId: row.requestedByIdentityId,
    categories: Array.isArray(row.categories) ? (row.categories as string[]) : [],
    itemCount: row.itemCount,
    anchoredCount: row.anchoredCount,
    recordedCount: row.recordedCount,
    unavailableCount: row.unavailableCount,
    integrityHash: row.integrityHash,
    contents: row.contents as PackContents,
    advisory: row.advisory as AdvisoryNarrative,
    createdAt: row.createdAt ?? null,
    lastExportedAt: row.lastExportedAt ?? null,
    exportCount: row.exportCount ?? 0,
  };
}

export async function findEvidencePack(
  organization: string,
  packId: string,
): Promise<EvidencePackRecord | null> {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select()
    .from(evidencePacks)
    .where(and(eq(evidencePacks.organization, organization), eq(evidencePacks.packId, packId)))
    .limit(1);
  return rows[0] ? toRecord(rows[0]) : null;
}

export async function listEvidencePacks(organization: string, limit = 25): Promise<EvidencePackRecord[]> {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select()
    .from(evidencePacks)
    .where(eq(evidencePacks.organization, organization))
    .orderBy(desc(evidencePacks.createdAt))
    .limit(Math.min(Math.max(limit, 1), 100));
  return rows.map(toRecord);
}

/** Export bookkeeping; also proves the pack was handed out. */
export async function markEvidencePackExported(organization: string, packId: string): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not configured");
  await db
    .update(evidencePacks)
    .set({ lastExportedAt: new Date(), exportCount: sql`${evidencePacks.exportCount} + 1` })
    .where(and(eq(evidencePacks.organization, organization), eq(evidencePacks.packId, packId)));
}

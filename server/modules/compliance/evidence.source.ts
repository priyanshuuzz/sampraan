/**
 * Database adapter for the evidence source port.
 *
 * Every query is filtered server-side:
 *  - assets are selected by their OWNER identity's organization (tenancy is
 *    ownership, not a free-form column on the asset);
 *  - child records are selected by the already-scoped asset ids, never by a
 *    client-supplied list;
 *  - version rows project metadata only (no storage reference, no wrapped key).
 */
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { getDb } from "../../db";
import {
  assetApprovals,
  assetContentVersions,
  assetCustody,
  assets,
  auditEvents,
  authorizationDecisions,
  identities,
} from "../../../drizzle/schema";
import type {
  EvidenceSource,
  SourceApproval,
  SourceAsset,
  SourceAuditEvent,
  SourceCustody,
  SourceDecision,
  SourceVersion,
} from "./evidence.collect";

const iso = (value: Date | string | null | undefined): string | null =>
  value ? new Date(value).toISOString() : null;

export function createDatabaseEvidenceSource(): EvidenceSource {
  return {
    async listAssets(organization: string): Promise<SourceAsset[]> {
      const db = await getDb();
      if (!db) return [];
      const rows = await db
        .select({
          id: assets.id,
          assetId: assets.assetId,
          name: assets.name,
          type: assets.type,
          classification: assets.classification,
          status: assets.status,
          ownerIdentityId: assets.ownerIdentityId,
          custodianIdentityId: assets.custodianIdentityId,
          integrityHash: assets.integrityHash,
          tokenId: assets.tokenId,
          createdAt: assets.createdAt,
        })
        .from(assets)
        .innerJoin(identities, eq(identities.id, assets.ownerIdentityId))
        .where(eq(identities.organization, organization));
      return rows.map(row => ({ ...row, createdAt: iso(row.createdAt) }));
    },

    async listAuditEvents(assetIdentifiers: string[], from, to): Promise<SourceAuditEvent[]> {
      const db = await getDb();
      if (!db || assetIdentifiers.length === 0) return [];
      const clauses = [eq(auditEvents.resourceType, "ASSET"), inArray(auditEvents.resourceId, assetIdentifiers)];
      if (from) clauses.push(gte(auditEvents.timestamp, new Date(from)));
      if (to) clauses.push(lte(auditEvents.timestamp, new Date(to)));
      const rows = await db
        .select({
          id: auditEvents.id,
          actorIdentityId: auditEvents.actorIdentityId,
          action: auditEvents.action,
          resourceType: auditEvents.resourceType,
          resourceId: auditEvents.resourceId,
          decision: auditEvents.decision,
          reason: auditEvents.reason,
          timestamp: auditEvents.timestamp,
          transactionHash: auditEvents.transactionHash,
          blockNumber: auditEvents.blockNumber,
          source: auditEvents.source,
        })
        .from(auditEvents)
        .where(and(...clauses))
        .orderBy(auditEvents.timestamp);
      return rows.map(row => ({ ...row, timestamp: iso(row.timestamp) }));
    },

    async listCustody(assetRowIds: string[]): Promise<SourceCustody[]> {
      const db = await getDb();
      if (!db || assetRowIds.length === 0) return [];
      const rows = await db
        .select()
        .from(assetCustody)
        .where(inArray(assetCustody.assetId, assetRowIds));
      return rows.map(row => ({
        id: row.id,
        assetRowId: row.assetId,
        custodianIdentityId: row.custodianIdentityId,
        reason: row.reason,
        startedAt: iso(row.startedAt),
        endedAt: iso(row.endedAt),
      }));
    },

    async listVersions(assetRowIds: string[]): Promise<SourceVersion[]> {
      const db = await getDb();
      if (!db || assetRowIds.length === 0) return [];
      const rows = await db
        .select({
          id: assetContentVersions.id,
          assetId: assetContentVersions.assetId,
          versionNumber: assetContentVersions.versionNumber,
          mimeType: assetContentVersions.mimeType,
          sizeBytes: assetContentVersions.sizeBytes,
          contentHash: assetContentVersions.contentHash,
          createdByIdentityId: assetContentVersions.createdByIdentityId,
          createdAt: assetContentVersions.createdAt,
          createdTxHash: assetContentVersions.createdTxHash,
          createdBlockNumber: assetContentVersions.createdBlockNumber,
        })
        .from(assetContentVersions)
        .where(inArray(assetContentVersions.assetId, assetRowIds));
      return rows.map(row => ({ ...row, assetRowId: row.assetId, createdAt: iso(row.createdAt) }));
    },

    async listApprovals(assetRowIds: string[]): Promise<SourceApproval[]> {
      const db = await getDb();
      if (!db || assetRowIds.length === 0) return [];
      const rows = await db
        .select()
        .from(assetApprovals)
        .where(inArray(assetApprovals.assetId, assetRowIds));
      return rows.map(row => ({
        id: row.id,
        assetRowId: row.assetId,
        requesterIdentityId: row.requesterIdentityId,
        approverIdentityId: row.approverIdentityId,
        action: row.action,
        status: row.status,
        reason: row.reason,
        createdAt: iso(row.createdAt),
        decidedAt: iso(row.decidedAt),
        executedAt: iso(row.executedAt),
      }));
    },

    async listDecisions(assetIdentifiers: string[], from, to): Promise<SourceDecision[]> {
      const db = await getDb();
      if (!db || assetIdentifiers.length === 0) return [];
      const clauses = [inArray(authorizationDecisions.resourceId, assetIdentifiers)];
      if (from) clauses.push(gte(authorizationDecisions.timestamp, new Date(from)));
      if (to) clauses.push(lte(authorizationDecisions.timestamp, new Date(to)));
      const rows = await db
        .select({
          id: authorizationDecisions.id,
          actorIdentityId: authorizationDecisions.actorIdentityId,
          resourceType: authorizationDecisions.resourceType,
          resourceId: authorizationDecisions.resourceId,
          action: authorizationDecisions.action,
          decision: authorizationDecisions.decision,
          reason: authorizationDecisions.reason,
          timestamp: authorizationDecisions.timestamp,
        })
        .from(authorizationDecisions)
        .where(and(...clauses));
      return rows.map(row => ({ ...row, timestamp: iso(row.timestamp) }));
    },
  };
}

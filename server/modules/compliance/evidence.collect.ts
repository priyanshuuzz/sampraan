/**
 * Evidence collection (M1).
 *
 * Aggregates only records that already exist. The source is a port so the
 * aggregation can be tested against fixtures, but the organization boundary is
 * applied here as well as in the database adapter (defence in depth).
 *
 * Scope for v1: the organization's ASSETS and the records attached to them.
 * Identity-registry events are deliberately out of scope — see LIMITATIONS.
 */
import {
  EVIDENCE_CATEGORY_LABELS,
  type EvidenceCategory,
  type EvidenceGap,
  type EvidenceItem,
  type PackContents,
} from "./evidence.types";
import {
  actorReferenceFor,
  classifyChainEvidence,
  countEvidence,
  evidenceIdFor,
  normaliseEvidence,
  orderCategories,
} from "./evidence.pack";

/* ------------------------------------------------------------------ */
/* Source port                                                         */
/* ------------------------------------------------------------------ */

export interface SourceAsset {
  id: string;
  assetId: string;
  name: string;
  type: string;
  classification: string;
  status: string;
  ownerIdentityId: string;
  custodianIdentityId: string;
  integrityHash: string | null;
  tokenId: string | null;
  createdAt: string | null;
}

export interface SourceAuditEvent {
  id: string;
  actorIdentityId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  decision: string | null;
  reason: string | null;
  timestamp: string | null;
  transactionHash: string | null;
  blockNumber: number | null;
  source: string;
}

export interface SourceCustody {
  id: string;
  assetRowId: string;
  custodianIdentityId: string;
  reason: string | null;
  startedAt: string | null;
  endedAt: string | null;
}

export interface SourceVersion {
  id: string;
  assetRowId: string;
  versionNumber: number;
  mimeType: string;
  sizeBytes: number;
  contentHash: string;
  createdByIdentityId: string;
  createdAt: string | null;
  createdTxHash: string | null;
  createdBlockNumber: number | null;
}

export interface SourceApproval {
  id: string;
  assetRowId: string;
  requesterIdentityId: string;
  approverIdentityId: string | null;
  action: string;
  status: string;
  reason: string | null;
  createdAt: string | null;
  decidedAt: string | null;
  executedAt: string | null;
}

export interface SourceDecision {
  id: string;
  actorIdentityId: string;
  resourceType: string;
  resourceId: string;
  action: string;
  decision: string;
  reason: string;
  timestamp: string | null;
}

export interface EvidenceSource {
  /** Assets whose OWNER identity belongs to `organization` (SQL-side filter). */
  listAssets(organization: string): Promise<SourceAsset[]>;
  listAuditEvents(assetIdentifiers: string[], from: string | null, to: string | null): Promise<SourceAuditEvent[]>;
  listCustody(assetRowIds: string[]): Promise<SourceCustody[]>;
  listVersions(assetRowIds: string[]): Promise<SourceVersion[]>;
  listApprovals(assetRowIds: string[]): Promise<SourceApproval[]>;
  listDecisions(assetIdentifiers: string[], from: string | null, to: string | null): Promise<SourceDecision[]>;
}

/* ------------------------------------------------------------------ */
/* Request + collection                                                */
/* ------------------------------------------------------------------ */

export interface EvidenceRequest {
  organization: string;
  categories: EvidenceCategory[];
  assetRowIds?: string[];
  from?: string | null;
  to?: string | null;
}

export const LIMITATIONS: readonly string[] = [
  "This pack is a read-only projection of SAMPRAAN records at generation time; it is not a legal opinion and does not by itself certify regulatory compliance.",
  "Items labelled ANCHORED carry a transaction hash and block number recorded from a confirmed ledger receipt. No item is labelled VERIFIED: the ledger is not re-queried and no transaction is independently re-verified when a pack is generated.",
  "Application-only records are labelled RECORDED. They are evidence that SAMPRAAN recorded an event, not proof that a blockchain transaction occurred.",
  "The pack's own integrity is verifiable after the fact by recomputing its sha256 hash. That check proves the pack was not altered; it says nothing about the underlying transactions.",
  "Asset CONTENT is never included. Version items carry metadata and content hashes only; plaintext is not re-hashed during generation.",
  "Identity-registry lifecycle events (role changes, DID key rotations) are outside this pack's v1 scope unless attached to a scoped asset.",
  "Evidence created after the pack's generation timestamp is not included; regenerate the pack to capture later events.",
];

const REGISTRATION_ACTIONS = new Set(["ASSET_CREATED", "ASSET_REGISTERED_ON_CHAIN"]);
const PROVENANCE_ACTIONS = new Set([
  "ASSET_TRANSFERRED",
  "ASSET_TRANSFERRED_ON_CHAIN",
  "ASSET_ASSIGNED",
  "ASSET_ASSIGNED_ON_CHAIN",
  "ASSET_ACTIVATED",
  "ASSET_REVOKED",
  "ASSET_SUSPENDED",
  "ASSET_STATUS_CHANGED_ON_CHAIN",
  "ASSET_MINTED",
]);

function withinPeriod(iso: string | null, from: string | null, to: string | null): boolean {
  if (!iso) return true;
  if (from && iso < from) return false;
  if (to && iso > to) return false;
  return true;
}

function truncate(value: string | null, max = 240): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max)}…` : trimmed;
}

/**
 * Collect a deterministic evidence set for one organization.
 *
 * `organization` MUST come from the authenticated actor; callers never pass a
 * client-supplied tenant id.
 */
export async function collectEvidence(source: EvidenceSource, request: EvidenceRequest): Promise<PackContents> {
  const organization = request.organization;
  const categories = orderCategories(request.categories);
  const from = request.from ?? null;
  const to = request.to ?? null;

  const orgAssets = await source.listAssets(organization);
  const allowedRows = new Set(orgAssets.map(asset => asset.id));
  const requestedRows = request.assetRowIds && request.assetRowIds.length > 0
    ? orgAssets.filter(asset => request.assetRowIds!.includes(asset.id))
    : orgAssets;

  const assets = requestedRows;
  const assetRowIds = assets.map(asset => asset.id);
  const assetIds = assets.map(asset => asset.assetId);
  const assetByRow = new Map(assets.map(asset => [asset.id, asset]));
  const assetByBusinessId = new Map(assets.map(asset => [asset.assetId, asset]));
  // Some historical rows key on the business assetId and some on the row id;
  // both are already restricted to the organization's assets.
  const assetIdentifiers = [...assetIds, ...assetRowIds];

  const wants = (category: EvidenceCategory) => categories.includes(category);
  const needsAudit =
    wants("ASSET_REGISTRATION") || wants("PROVENANCE") || wants("AUDIT_EVENT") || wants("BLOCKCHAIN_REFERENCE");

  const [auditEvents, custody, versions, approvals, decisions] = await Promise.all([
    needsAudit && assetIdentifiers.length > 0
      ? source.listAuditEvents(assetIdentifiers, from, to)
      : Promise.resolve([]),
    wants("CUSTODY") && assetRowIds.length > 0 ? source.listCustody(assetRowIds) : Promise.resolve([]),
    wants("ASSET_VERSION") && assetRowIds.length > 0 ? source.listVersions(assetRowIds) : Promise.resolve([]),
    wants("APPROVAL") && assetRowIds.length > 0 ? source.listApprovals(assetRowIds) : Promise.resolve([]),
    wants("ACCESS_DECISION") && assetIdentifiers.length > 0
      ? source.listDecisions(assetIdentifiers, from, to)
      : Promise.resolve([]),
  ]);

  const items: EvidenceItem[] = [];
  const push = (item: EvidenceItem) => items.push(item);

  /* --- registration: one item per scoped asset --------------------- */
  if (wants("ASSET_REGISTRATION")) {
    for (const asset of assets) {
      const anchorEvent = auditEvents.find(
        event =>
          (event.resourceId === asset.assetId || event.resourceId === asset.id) &&
          REGISTRATION_ACTIONS.has(event.action) &&
          Boolean(event.transactionHash),
      );
      const verification = classifyChainEvidence(
        anchorEvent?.transactionHash ?? null,
        anchorEvent?.blockNumber ?? null,
      );
      push({
        evidenceId: evidenceIdFor("assets", asset.id, "registration"),
        organization,
        category: "ASSET_REGISTRATION",
        source: { type: "assets", recordId: asset.id, reference: `assets:${asset.id}` },
        asset: { rowId: asset.id, assetId: asset.assetId },
        occurredAt: asset.createdAt,
        transactionHash: anchorEvent?.transactionHash ?? null,
        blockNumber: anchorEvent?.blockNumber ?? null,
        integrityReference: asset.integrityHash,
        actorReference: actorReferenceFor(asset.ownerIdentityId, organization),
        verification,
        statement: `${asset.name} (${asset.assetId}, ${asset.type}, ${asset.classification}) recorded with status ${asset.status}.`,
      });
    }
  }

  /* --- provenance + audit events ----------------------------------- */
  const registrationEventIds = new Set(
    auditEvents.filter(event => REGISTRATION_ACTIONS.has(event.action)).map(event => event.id),
  );

  for (const event of auditEvents) {
    if (!withinPeriod(event.timestamp, from, to)) continue;
    const asset =
      (event.resourceId ? assetByBusinessId.get(event.resourceId) : undefined) ??
      (event.resourceId ? assetByRow.get(event.resourceId) : undefined);
    if (!asset) continue; // never attach an event to an asset outside scope
    const isProvenance = PROVENANCE_ACTIONS.has(event.action) || event.source === "CHAIN_READ_MODEL";
    if (isProvenance && wants("PROVENANCE")) {
      const verification = classifyChainEvidence(event.transactionHash, event.blockNumber);
      push({
        evidenceId: evidenceIdFor("audit_events", event.id),
        organization,
        category: "PROVENANCE",
        source: { type: "audit_events", recordId: event.id, reference: `audit_events:${event.id}` },
        asset: { rowId: asset.id, assetId: asset.assetId },
        occurredAt: event.timestamp,
        transactionHash: event.transactionHash,
        blockNumber: event.blockNumber,
        integrityReference: asset.integrityHash ?? null,
        actorReference: actorReferenceFor(event.actorIdentityId, organization),
        verification,
        statement: `${event.action}${event.decision ? ` (${event.decision})` : ""} on ${asset.assetId}${truncate(event.reason) ? `: ${truncate(event.reason)}` : ""}`,
      });
      continue;
    }
    if (!wants("AUDIT_EVENT")) continue;
    // A registration event is represented by the registration item; do not
    // count the same source record twice when that category is selected.
    if (registrationEventIds.has(event.id) && wants("ASSET_REGISTRATION")) continue;
    const verification = classifyChainEvidence(event.transactionHash, event.blockNumber);
    push({
      evidenceId: evidenceIdFor("audit_events", event.id),
      organization,
      category: "AUDIT_EVENT",
      source: { type: "audit_events", recordId: event.id, reference: `audit_events:${event.id}` },
      asset: { rowId: asset.id, assetId: asset.assetId },
      occurredAt: event.timestamp,
      transactionHash: event.transactionHash,
      blockNumber: event.blockNumber,
      integrityReference: null,
      actorReference: actorReferenceFor(event.actorIdentityId, organization),
      verification,
      statement: `${event.action}${event.decision ? ` (${event.decision})` : ""} recorded for ${asset.assetId}${truncate(event.reason) ? `: ${truncate(event.reason)}` : ""}`,
    });
  }

  /* --- distinct chain references ----------------------------------- */
  if (wants("BLOCKCHAIN_REFERENCE")) {
    const seen = new Set<string>();
    for (const event of auditEvents) {
      if (!event.transactionHash) continue;
      const key = `${event.transactionHash}:${event.blockNumber ?? ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const asset =
        (event.resourceId ? assetByBusinessId.get(event.resourceId) : undefined) ??
        (event.resourceId ? assetByRow.get(event.resourceId) : undefined) ??
        null;
      if (!asset) continue;
      const verification = classifyChainEvidence(event.transactionHash, event.blockNumber);
      push({
        evidenceId: evidenceIdFor("chain_reference", key),
        organization,
        category: "BLOCKCHAIN_REFERENCE",
        source: {
          type: "audit_events",
          recordId: event.id,
          reference: `audit_events:${event.id}#chain`,
        },
        asset: { rowId: asset.id, assetId: asset.assetId },
        occurredAt: event.timestamp,
        transactionHash: event.transactionHash,
        blockNumber: event.blockNumber,
        integrityReference: null,
        actorReference: null,
        verification,
        statement: `Ledger reference for ${event.action} on ${asset.assetId}${event.blockNumber !== null ? ` at block ${event.blockNumber}` : ""}.`,
      });
    }
  }

  /* --- custody read model ------------------------------------------ */
  if (wants("CUSTODY")) {
    for (const row of custody) {
      const asset = assetByRow.get(row.assetRowId);
      if (!asset) continue;
      if (!withinPeriod(row.startedAt, from, to)) continue;
      push({
        evidenceId: evidenceIdFor("asset_custody", row.id),
        organization,
        category: "CUSTODY",
        source: { type: "asset_custody", recordId: row.id, reference: `asset_custody:${row.id}` },
        asset: { rowId: asset.id, assetId: asset.assetId },
        occurredAt: row.startedAt,
        transactionHash: null,
        blockNumber: null,
        integrityReference: null,
        actorReference: actorReferenceFor(row.custodianIdentityId, organization),
        verification: {
          status: "RECORDED",
          method: "SOURCE_RECORD",
          note: "Custody row written by the read model after a confirmed transition; no transaction hash is stored on this row.",
        },
        statement: `Custody interval${row.endedAt ? ` closed at ${row.endedAt}` : " open"}${truncate(row.reason) ? `: ${truncate(row.reason)}` : ""}.`,
      });
    }
  }

  /* --- content versions (metadata only) ---------------------------- */
  if (wants("ASSET_VERSION")) {
    for (const version of versions) {
      const asset = assetByRow.get(version.assetRowId);
      if (!asset) continue;
      if (!withinPeriod(version.createdAt, from, to)) continue;
      const verification = classifyChainEvidence(version.createdTxHash, version.createdBlockNumber);
      push({
        evidenceId: evidenceIdFor("asset_content_versions", version.id),
        organization,
        category: "ASSET_VERSION",
        source: {
          type: "asset_content_versions",
          recordId: version.id,
          reference: `asset_content_versions:${version.id}`,
        },
        asset: { rowId: asset.id, assetId: asset.assetId },
        occurredAt: version.createdAt,
        transactionHash: version.createdTxHash,
        blockNumber: version.createdBlockNumber,
        integrityReference: version.contentHash,
        actorReference: actorReferenceFor(version.createdByIdentityId, organization),
        verification,
        statement: `Version ${version.versionNumber} (${version.mimeType}, ${version.sizeBytes} bytes) recorded with content hash ${version.contentHash.slice(0, 16)}…`,
      });
    }
  }

  /* --- approvals --------------------------------------------------- */
  if (wants("APPROVAL")) {
    for (const approval of approvals) {
      const asset = assetByRow.get(approval.assetRowId);
      if (!asset) continue;
      if (!withinPeriod(approval.createdAt, from, to)) continue;
      push({
        evidenceId: evidenceIdFor("asset_approvals", approval.id),
        organization,
        category: "APPROVAL",
        source: {
          type: "asset_approvals",
          recordId: approval.id,
          reference: `asset_approvals:${approval.id}`,
        },
        asset: { rowId: asset.id, assetId: asset.assetId },
        occurredAt: approval.decidedAt ?? approval.createdAt,
        transactionHash: null,
        blockNumber: null,
        integrityReference: null,
        actorReference: actorReferenceFor(approval.approverIdentityId ?? approval.requesterIdentityId, organization),
        verification: {
          status: "RECORDED",
          method: "SOURCE_RECORD",
          note: "Maker-checker record from the system of record; no chain anchor is stored on this row.",
        },
        statement: `${approval.action} ${approval.status}${truncate(approval.reason) ? `: ${truncate(approval.reason)}` : ""}.`,
      });
    }
  }

  /* --- authorization decisions ------------------------------------- */
  if (wants("ACCESS_DECISION")) {
    for (const decision of decisions) {
      const asset = assetByBusinessId.get(decision.resourceId) ?? assetByRow.get(decision.resourceId);
      if (!asset) continue;
      if (!withinPeriod(decision.timestamp, from, to)) continue;
      push({
        evidenceId: evidenceIdFor("authorization_decisions", decision.id),
        organization,
        category: "ACCESS_DECISION",
        source: {
          type: "authorization_decisions",
          recordId: decision.id,
          reference: `authorization_decisions:${decision.id}`,
        },
        asset: { rowId: asset.id, assetId: asset.assetId },
        occurredAt: decision.timestamp,
        transactionHash: null,
        blockNumber: null,
        integrityReference: null,
        actorReference: actorReferenceFor(decision.actorIdentityId, organization),
        verification: {
          status: "RECORDED",
          method: "SOURCE_RECORD",
          note: "Policy decision evaluated by SAMPRAAN; not a blockchain record.",
        },
        statement: `${decision.action} on ${decision.resourceType} ${asset.assetId} → ${decision.decision}: ${truncate(decision.reason, 200)}`,
      });
    }
  }

  /* --- integrity references ---------------------------------------- */
  if (wants("INTEGRITY_VERIFICATION")) {
    for (const asset of assets) {
      const hashes = [
        asset.integrityHash,
        ...versions.filter(version => version.assetRowId === asset.id).map(version => version.contentHash),
      ].filter((hash): hash is string => Boolean(hash));
      if (hashes.length === 0) continue;
      push({
        evidenceId: evidenceIdFor("assets", asset.id, "integrity"),
        organization,
        category: "INTEGRITY_VERIFICATION",
        source: { type: "assets", recordId: asset.id, reference: `assets:${asset.id}#integrity` },
        asset: { rowId: asset.id, assetId: asset.assetId },
        occurredAt: asset.createdAt,
        transactionHash: null,
        blockNumber: null,
        integrityReference: hashes[0],
        actorReference: null,
        verification: {
          status: "RECORDED",
          method: "HASH_RECORDED",
          note: "Content/integrity hashes are recorded but plaintext is not re-hashed during pack generation; verification status is not upgraded here.",
        },
        statement: `${hashes.length} integrity hash(es) recorded; primary ${hashes[0].slice(0, 16)}…`,
      });
    }
  }

  const normalised = normaliseEvidence(items, organization, assetRowIds);

  const gaps: EvidenceGap[] = [];
  for (const category of categories) {
    if (normalised.some(item => item.category === category)) continue;
    if (category === "ASSET_REGISTRATION" && assets.length === 0) {
      gaps.push({
        category,
        status: "UNAVAILABLE",
        reason: "No assets belong to this organization (or the requested asset filter matched none).",
      });
      continue;
    }
    if (category === "INTEGRITY_VERIFICATION" && assets.length === 0) continue;
    gaps.push({
      category,
      status: "UNAVAILABLE",
      reason:
        assets.length === 0
          ? "No scoped assets exist, so this category has no source records."
          : `${EVIDENCE_CATEGORY_LABELS[category]}: no matching records were found in the requested scope or period.`,
    });
  }

  return {
    format: "sampraan.evidence-pack/v1",
    organization,
    scope: { organization, categories, assetRowIds, assetIds, from, to },
    items: normalised,
    unavailable: gaps,
    counts: countEvidence(normalised, gaps, assets.length),
    chainVerification: {
      performed: false,
      method: "RECORDED_RECEIPT_ONLY",
      note: "Chain references in this pack are copied from stored receipts. No ledger query was issued and no transaction was independently confirmed during generation.",
    },
    limitations: [...LIMITATIONS],
  };
}

/**
 * Compliance evidence pack contracts (M1).
 *
 * A pack is a READ-ONLY projection of records the platform already holds. No
 * type here carries content, keys, storage references or model text in an
 * evidence slot: model output has its own `AdvisoryNarrative` type and can
 * never be promoted to `EvidenceItem`.
 */

export const EVIDENCE_CATEGORIES = [
  "ASSET_REGISTRATION",
  "ASSET_VERSION",
  "PROVENANCE",
  "CUSTODY",
  "APPROVAL",
  "ACCESS_DECISION",
  "AUDIT_EVENT",
  "BLOCKCHAIN_REFERENCE",
  "INTEGRITY_VERIFICATION",
] as const;

export type EvidenceCategory = (typeof EVIDENCE_CATEGORIES)[number];

export const EVIDENCE_CATEGORY_LABELS: Record<EvidenceCategory, string> = {
  ASSET_REGISTRATION: "Asset registration",
  ASSET_VERSION: "Asset version history",
  PROVENANCE: "Provenance and custody transitions",
  CUSTODY: "Custody read model",
  APPROVAL: "Maker-checker approval records",
  ACCESS_DECISION: "Authorization decisions",
  AUDIT_EVENT: "Related audit events",
  BLOCKCHAIN_REFERENCE: "Blockchain transaction references",
  INTEGRITY_VERIFICATION: "Integrity hash records",
};

/**
 * Verification vocabulary. Deliberately conservative:
 *  - ANCHORED  — the record carries a transaction hash AND block number that
 *                were written from a confirmed ledger receipt. This is NOT a
 *                re-verification: the ledger is not re-queried during pack
 *                assembly, so no item may claim independent chain verification.
 *  - RECORDED  — the record exists in the system of record but has no chain
 *                anchor (or only a partial reference).
 *  - UNAVAILABLE — a selected category produced no records; represented as a
 *                gap, never as an invented evidence item.
 *  - AI_INTERPRETATION — advisory narrative only; never evidence.
 *
 * A pack-level integrity verification (recomputing the pack hash) is a real
 * verification and is reported separately by the verify procedure; it says
 * nothing about the underlying chain transactions.
 */
export type VerificationStatus = "ANCHORED" | "RECORDED" | "UNAVAILABLE" | "AI_INTERPRETATION";

export type VerificationMethod =
  | "CHAIN_ANCHOR_RECORDED"
  | "SOURCE_RECORD"
  | "PARTIAL_CHAIN_REFERENCE"
  | "HASH_RECORDED"
  | "NO_RECORD";

export interface EvidenceItem {
  /** Deterministic identifier derived from source type + record id (+ aspect). */
  evidenceId: string;
  organization: string;
  category: EvidenceCategory;
  source: {
    type: string;
    recordId: string;
    /** Stable reference an auditor can use to find the original record. */
    reference: string;
  };
  asset: { rowId: string; assetId: string } | null;
  occurredAt: string | null;
  transactionHash: string | null;
  blockNumber: number | null;
  /** Content hash / integrity value when the source record carries one. */
  integrityReference: string | null;
  /** Pseudonymous actor reference; never a DID, email or display name. */
  actorReference: string | null;
  verification: {
    status: Exclude<VerificationStatus, "UNAVAILABLE" | "AI_INTERPRETATION">;
    method: VerificationMethod;
    note: string;
  };
  /** Human-readable statement built only from the record's own fields. */
  statement: string;
}

/** Missing evidence is recorded as a gap, not as a fabricated item. */
export interface EvidenceGap {
  category: EvidenceCategory;
  status: "UNAVAILABLE";
  reason: string;
}

export interface EvidenceScope {
  organization: string;
  categories: EvidenceCategory[];
  /** Resolved asset row ids that are inside the organization boundary. */
  assetRowIds: string[];
  assetIds: string[];
  from: string | null;
  to: string | null;
}

export interface EvidenceCounts {
  items: number;
  /** Items carrying a recorded chain receipt (tx hash + block). Not verified. */
  anchored: number;
  recorded: number;
  assets: number;
  unavailableCategories: number;
}

/**
 * Explicit statement of what the pack did NOT do. Present on every pack so a
 * reader cannot mistake a recorded receipt for an independent verification.
 */
export interface PackChainVerification {
  performed: false;
  method: "RECORDED_RECEIPT_ONLY";
  note: string;
}

export interface PackContents {
  format: "sampraan.evidence-pack/v1";
  organization: string;
  scope: EvidenceScope;
  items: EvidenceItem[];
  unavailable: EvidenceGap[];
  counts: EvidenceCounts;
  chainVerification: PackChainVerification;
  limitations: string[];
}

/** Model output. Structurally separate from evidence and always advisory. */
export interface AdvisoryNarrative {
  advisory: true;
  text: string;
  deterministic: boolean;
  providerId: string;
  model: string;
  degraded: boolean;
  /** "grounded" = every cited reference existed in the pack. Never evidence. */
  grounding: "grounded" | "rejected" | "not_attempted";
  latencyMs: number;
  note: string;
}

export interface EvidencePack {
  packId: string;
  organization: string;
  generatedAt: string;
  requestedBy: { identityId: string; actorReference: string };
  integrityHash: string;
  contents: PackContents;
  advisory: AdvisoryNarrative;
  exportedAt: string | null;
  exportCount: number;
}

export interface EvidencePackSummary {
  packId: string;
  organization: string;
  generatedAt: string;
  categories: EvidenceCategory[];
  counts: EvidenceCounts;
  integrityHash: string;
  exportedAt: string | null;
  exportCount: number;
}

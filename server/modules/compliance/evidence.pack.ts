/**
 * Deterministic pack assembly primitives.
 *
 * Everything in this file is pure: given the same records it produces the same
 * identifiers and the same integrity hash, in any input order. That property is
 * what makes an exported pack verifiable later.
 */
import { createHash } from "node:crypto";
import {
  type EvidenceCategory,
  type EvidenceCounts,
  type EvidenceGap,
  type EvidenceItem,
  type PackContents,
} from "./evidence.types";

/** Stable stringify: object keys sorted, arrays preserved, no whitespace. */
export function canonicalise(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalise).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, entry]) => entry !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${canonicalise(entry)}`).join(",")}}`;
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

/** Deterministic evidence id. Same source record => same id, always. */
export function evidenceIdFor(sourceType: string, recordId: string, aspect = ""): string {
  return `ev_${sha256Hex(`${sourceType}\u0000${recordId}\u0000${aspect}`).slice(0, 24)}`;
}

/**
 * Pseudonymise an identity for the evidence trail. DIDs and display names are
 * not evidence fields; a salted short digest keeps correlation possible inside
 * one organization while preventing cross-organization linkage.
 */
export function actorReferenceFor(identityId: string | null, organization: string): string | null {
  if (!identityId) return null;
  return `idn_${sha256Hex(`${organization}\u0000${identityId}`).slice(0, 12)}`;
}

export interface ChainVerification {
  status: "ANCHORED" | "RECORDED";
  method: "CHAIN_ANCHOR_RECORDED" | "PARTIAL_CHAIN_REFERENCE" | "SOURCE_RECORD";
  note: string;
}

/**
 * Classify a record's chain evidence. Never promotes a partial reference, never
 * claims live ledger confirmation, and never uses the word "verified": a stored
 * receipt is evidence that a hash was recorded, not proof the ledger was
 * re-queried or the transaction independently checked.
 */
export function classifyChainEvidence(
  transactionHash: string | null,
  blockNumber: number | null,
): ChainVerification {
  if (transactionHash && blockNumber !== null && Number.isFinite(blockNumber)) {
    return {
      status: "ANCHORED",
      method: "CHAIN_ANCHOR_RECORDED",
      note: "A transaction hash and block number were recorded from a confirmed ledger receipt. The ledger was not re-queried and the transaction was not independently re-verified during pack assembly.",
    };
  }
  if (transactionHash) {
    return {
      status: "RECORDED",
      method: "PARTIAL_CHAIN_REFERENCE",
      note: "A transaction hash is recorded without a block number; treat as recorded, not confirmed.",
    };
  }
  return {
    status: "RECORDED",
    method: "SOURCE_RECORD",
    note: "Application record; no blockchain anchor is recorded for this item.",
  };
}

/**
 * Drop items that are outside the resolved organization scope and collapse
 * duplicates. Defence in depth: the source query already scopes, but a pack
 * must never include a out-of-scope asset even if a source adapter misbehaves.
 */
export function normaliseEvidence(
  items: EvidenceItem[],
  organization: string,
  scopedAssetRowIds: readonly string[],
): EvidenceItem[] {
  const allowed = new Set(scopedAssetRowIds);
  const seen = new Map<string, EvidenceItem>();
  for (const item of items) {
    if (item.organization !== organization) continue;
    if (item.asset && !allowed.has(item.asset.rowId)) continue;
    const existing = seen.get(item.evidenceId);
    if (!existing) {
      seen.set(item.evidenceId, item);
      continue;
    }
    // Exact duplicate -> keep one. Conflicting duplicates -> keep the one with
    // the stronger verification, then the earlier timestamp, deterministically.
    const rank = (candidate: EvidenceItem): number =>
      candidate.verification.status === "ANCHORED" ? 0 : 1;
    const byRank = rank(item) - rank(existing);
    if (byRank < 0) seen.set(item.evidenceId, item);
    else if (byRank === 0 && String(item.occurredAt ?? "") < String(existing.occurredAt ?? "")) {
      seen.set(item.evidenceId, item);
    }
  }
  return [...seen.values()].sort((a, b) => {
    const byTime = String(a.occurredAt ?? "").localeCompare(String(b.occurredAt ?? ""));
    return byTime !== 0 ? byTime : a.evidenceId.localeCompare(b.evidenceId);
  });
}

export function countEvidence(items: EvidenceItem[], gaps: EvidenceGap[], assetCount: number): EvidenceCounts {
  return {
    items: items.length,
    anchored: items.filter(item => item.verification.status === "ANCHORED").length,
    recorded: items.filter(item => item.verification.status === "RECORDED").length,
    assets: assetCount,
    unavailableCategories: gaps.length,
  };
}

/**
 * Integrity hash inputs. Volatile fields (generation time, pack id, AI text,
 * export bookkeeping) are excluded so an export can be verified after the fact
 * and the same evidence always hashes identically.
 */
export function hashableContents(contents: PackContents): unknown {
  return {
    format: contents.format,
    organization: contents.organization,
    scope: {
      organization: contents.scope.organization,
      categories: [...contents.scope.categories].sort(),
      assetRowIds: [...contents.scope.assetRowIds].sort(),
      assetIds: [...contents.scope.assetIds].sort(),
      from: contents.scope.from,
      to: contents.scope.to,
    },
    // The whole normalized item is hashed: identifiers, source references,
    // timestamps, chain references, display statement and verification status.
    // Anything an auditor reads in the export is therefore tamper-evident.
    items: contents.items,
    unavailable: [...contents.unavailable]
      .map(gap => ({ category: gap.category, reason: gap.reason }))
      .sort((a, b) => a.category.localeCompare(b.category)),
    counts: contents.counts,
    chainVerification: contents.chainVerification,
  };
}

export function computePackHash(contents: PackContents): string {
  return sha256Hex(canonicalise(hashableContents(contents)));
}

export function verifyPackHash(contents: PackContents, expected: string): boolean {
  return computePackHash(contents) === expected;
}

/** Selected categories in catalogue order, deduplicated. */
export function orderCategories(categories: readonly EvidenceCategory[]): EvidenceCategory[] {
  return [...new Set(categories)];
}

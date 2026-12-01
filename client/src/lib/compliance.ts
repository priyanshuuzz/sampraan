/**
 * Compliance evidence UI helpers.
 *
 * Deliberately DOM-free so the existing node-environment vitest setup can test
 * them without adding jsdom or a component-testing dependency. Types are
 * imported type-only from the server module so the client contract cannot
 * drift from the API.
 */
import type {
  AdvisoryNarrative,
  EvidenceCategory,
  EvidenceItem,
  EvidencePack,
  EvidencePackSummary,
  PackContents,
  VerificationStatus,
} from "../../../server/modules/compliance/evidence.types";

export type { AdvisoryNarrative, EvidenceCategory, EvidenceItem, EvidencePack, EvidencePackSummary, PackContents };
export type ComplianceTone = "mint" | "amber" | "red" | "muted";

/** Status tone. ANCHORED is deliberately not "green-verified": it is a record. */
export function verificationTone(status: VerificationStatus | EvidenceItem["verification"]["status"]): ComplianceTone {
  if (status === "ANCHORED") return "mint";
  if (status === "RECORDED") return "amber";
  if (status === "UNAVAILABLE") return "muted";
  return "muted";
}

export function verificationLabel(status: VerificationStatus | EvidenceItem["verification"]["status"]): string {
  if (status === "ANCHORED") return "ANCHORED";
  if (status === "RECORDED") return "RECORDED";
  if (status === "UNAVAILABLE") return "UNAVAILABLE";
  return "AI INTERPRETATION";
}

/** One-line counter summary of a pack, used in list rows and previews. */
export function countsSummary(counts: PackContents["counts"]): string {
  return `${counts.items} items · ${counts.anchored} anchored · ${counts.recorded} recorded · ${counts.unavailableCategories} gaps`;
}

/** Human-readable list of categories with no source records. */
export function gapSummary(contents: Pick<PackContents, "unavailable">): string {
  if (contents.unavailable.length === 0) return "Every selected category returned at least one record.";
  const names = contents.unavailable.map(gap => gap.category.replaceAll("_", " ").toLowerCase());
  return `No records found for: ${names.join(", ")}. Listed as gaps, never as evidence.`;
}

/** Safe download filename — a pack id is server-generated but still sanitised. */
export function exportFilename(packId: string, format: "json" | "markdown"): string {
  const safe =
    packId
      .replace(/[^A-Za-z0-9._-]+/g, "-")
      .replace(/\.{2,}/g, ".")
      .replace(/^[.-]+/, "")
      .replace(/[.-]+$/, "") || "evidence-pack";
  return `${safe}.${format === "json" ? "json" : "md"}`;
}

export function formatIso(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

/** Convert a date input (YYYY-MM-DD) into the ISO instant the API expects. */
export function dayToIso(day: string, edge: "start" | "end"): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
  const suffix = edge === "start" ? "T00:00:00.000Z" : "T23:59:59.999Z";
  const date = new Date(`${day}${suffix}`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** Advisory narrative is always visually distinct from evidence. */
export function advisoryHeading(advisory: AdvisoryNarrative): string {
  if (advisory.deterministic) return "AI ADVISORY — DETERMINISTIC FALLBACK (NOT EVIDENCE)";
  if (advisory.degraded) return "AI ADVISORY — DEGRADED PROVIDER (NOT EVIDENCE)";
  return "AI ADVISORY — MODEL INTERPRETATION (NOT EVIDENCE)";
}

/** True when the pack declares that no chain verification was performed. */
export function declaresNoChainVerification(contents: Pick<PackContents, "chainVerification">): boolean {
  return contents.chainVerification?.performed === false;
}

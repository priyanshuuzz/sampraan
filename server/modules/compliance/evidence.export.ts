/**
 * Evidence pack export.
 *
 * Two formats, both generated server-side from the stored pack:
 *  - JSON: the machine-readable artifact an auditor can retain and re-verify.
 *  - Markdown: a human-readable report (no PDF renderer is present in the
 *    project, and adding a PDF dependency was not justified for this pass).
 *
 * Neither format includes asset content, keys or storage references.
 */
import type { EvidencePack } from "./evidence.types";
import { sha256Hex } from "./evidence.pack";

export const EXPORT_FORMATS = ["json", "markdown"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export interface EvidenceExport {
  packId: string;
  format: ExportFormat;
  contentType: string;
  filename: string;
  content: string;
  contentHash: string;
  generatedAt: string;
}

const DISCLAIMER =
  "Generation of an evidence pack does not certify regulatory compliance. Items labelled RECORDED are application evidence, not blockchain confirmations; items labelled ANCHORED carry a stored receipt and were not independently re-verified against the ledger.";

export function buildEvidenceExport(pack: EvidencePack, format: ExportFormat): EvidenceExport {
  const generatedAt = new Date().toISOString();
  const base = {
    format: pack.contents.format,
    organization: pack.organization,
    packId: pack.packId,
    generatedAt,
    requestedBy: pack.requestedBy.actorReference,
    scope: {
      categories: pack.contents.scope.categories,
      assetRowIds: pack.contents.scope.assetRowIds,
      assetIds: pack.contents.scope.assetIds,
      from: pack.contents.scope.from,
      to: pack.contents.scope.to,
    },
    integrity: {
      algorithm: "sha256",
      canonicalisation: "sampraan.evidence-pack.hashable/v1",
      integrityHash: pack.integrityHash,
      covers: "scope, evidence items (ids, source references, timestamps, chain references, verification status), unavailable gaps and counts",
      excludes: "generation timestamp, pack id, AI advisory narrative, export bookkeeping",
    },
    inventory: pack.contents.counts,
    chainVerification: pack.contents.chainVerification,
    evidence: pack.contents.items,
    unavailable: pack.contents.unavailable,
    ai: { ...pack.advisory, advisory: true as const },
    limitations: pack.contents.limitations,
    disclaimer: DISCLAIMER,
  };

  if (format === "json") {
    const content = JSON.stringify(base, null, 2);
    return {
      packId: pack.packId,
      format,
      contentType: "application/json",
      filename: `${pack.packId}.json`,
      content,
      contentHash: sha256Hex(content),
      generatedAt,
    };
  }

  const lines: string[] = [];
  lines.push(`# Compliance evidence pack ${pack.packId}`);
  lines.push("");
  lines.push(`- Organization: ${pack.organization}`);
  lines.push(`- Generated: ${generatedAt}`);
  lines.push(`- Pack generated at: ${pack.generatedAt}`);
  lines.push(`- Integrity hash (sha256): \`${pack.integrityHash}\``);
  lines.push(`- Items: ${pack.contents.counts.items} (${pack.contents.counts.anchored} anchored to a recorded chain receipt, ${pack.contents.counts.recorded} recorded)`);
  lines.push(`- Chain verification: not performed — ${pack.contents.chainVerification.method} (${pack.contents.chainVerification.note})`);
  lines.push(`- Assets in scope: ${pack.contents.counts.assets}`);
  lines.push("");
  lines.push("## Scope");
  lines.push("");
  lines.push(`- Categories: ${pack.contents.scope.categories.join(", ")}`);
  lines.push(`- Period: ${pack.contents.scope.from ?? "unbounded"} → ${pack.contents.scope.to ?? "unbounded"}`);
  lines.push(`- Asset ids: ${pack.contents.scope.assetIds.join(", ") || "none"}`);
  lines.push("");
  lines.push("## Evidence inventory");
  lines.push("");
  lines.push("| Evidence id | Category | Status | Occurred | Source reference | Transaction | Block |");
  lines.push("| --- | --- | --- | --- | --- | --- | --- |");
  for (const item of pack.contents.items) {
    lines.push(
      `| ${item.evidenceId} | ${item.category} | ${item.verification.status} | ${item.occurredAt ?? "—"} | ${item.source.reference} | ${item.transactionHash ?? "—"} | ${item.blockNumber ?? "—"} |`,
    );
  }
  if (pack.contents.items.length === 0) lines.push("| — | — | — | — | — | — | — |");
  lines.push("");
  lines.push("## Evidence detail");
  lines.push("");
  for (const item of pack.contents.items) {
    lines.push(`### ${item.evidenceId} — ${item.category}`);
    lines.push("");
    lines.push(item.statement);
    lines.push("");
    lines.push(`- Verification: ${item.verification.status} (${item.verification.method}) — ${item.verification.note}`);
    lines.push(`- Source: \`${item.source.reference}\``);
    if (item.integrityReference) lines.push(`- Integrity reference: \`${item.integrityReference}\``);
    if (item.actorReference) lines.push(`- Actor reference: ${item.actorReference}`);
    lines.push("");
  }
  lines.push("## Unavailable evidence");
  lines.push("");
  if (pack.contents.unavailable.length === 0) {
    lines.push("No gaps were reported for the selected categories.");
  } else {
    for (const gap of pack.contents.unavailable) lines.push(`- ${gap.category}: ${gap.reason}`);
  }
  lines.push("");
  lines.push("## Advisory AI narrative (not evidence)");
  lines.push("");
  lines.push(pack.advisory.text);
  lines.push("");
  lines.push(`- Provider: ${pack.advisory.providerId} (${pack.advisory.model}), grounding: ${pack.advisory.grounding}, degraded: ${pack.advisory.degraded}`);
  lines.push("");
  lines.push("## Limitations");
  lines.push("");
  for (const limitation of pack.contents.limitations) lines.push(`- ${limitation}`);
  lines.push("");
  lines.push(`> ${DISCLAIMER}`);
  lines.push("");

  const content = lines.join("\n");
  return {
    packId: pack.packId,
    format,
    contentType: "text/markdown",
    filename: `${pack.packId}.md`,
    content,
    contentHash: sha256Hex(content),
    generatedAt,
  };
}

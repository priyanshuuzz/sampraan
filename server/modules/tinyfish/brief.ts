/**
 * Deterministic, source-linked research brief builder.
 *
 * IMPORTANT HONESTY CONSTRAINT: SAMPRAAN has no configured LLM provider
 * (`_core/systemRouter.ts` records that the template llm router was removed,
 * and no provider key exists in the environment). This builder therefore makes
 * NO generative claim: it produces an EXTRACTIVE brief — verbatim excerpts from
 * the retrieved public pages, grouped and cited — and states that plainly in
 * the document and in the `generator` provenance field.
 *
 * Nothing here is invented: every sentence in the findings section comes from a
 * fetched page, and every claim is labelled with the source it came from.
 */
import { createHash } from "node:crypto";

export const BRIEF_GENERATOR = "EXTRACTIVE_NO_LLM" as const;

export interface BriefSourceInput {
  /** Citation label, e.g. "S1". */
  label: string;
  title: string | null;
  domain: string;
  url: string;
  publishedDate: string | null;
  retrievedAt: Date;
  contentHash: string;
  /** Normalized public page text. */
  text: string;
}

export interface BriefSourceReference {
  label: string;
  title: string | null;
  domain: string;
  url: string;
  publishedDate: string | null;
  retrievedAt: string;
  contentHash: string;
}

export interface BuiltBrief {
  content: string;
  sourceReferences: BriefSourceReference[];
  generator: typeof BRIEF_GENERATOR;
  briefHash: string;
}

const MAX_EXCERPT_CHARS = 700;
const MAX_FINDING_SENTENCES = 3;

/** Split normalized page text into candidate sentences. */
function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map(sentence => sentence.trim())
    .filter(sentence => sentence.length >= 60)
    .map(sentence => (sentence.length > 360 ? `${sentence.slice(0, 360)}…` : sentence));
}

function excerpt(text: string): string {
  const picked = sentences(text).slice(0, MAX_FINDING_SENTENCES);
  const joined = picked.length ? picked.join(" ") : text.replace(/\s+/g, " ").trim();
  return joined.length > MAX_EXCERPT_CHARS ? `${joined.slice(0, MAX_EXCERPT_CHARS)}…` : joined;
}

/** Question tokens used only for an honest corroboration count, never for scoring. */
function questionTokens(question: string): string[] {
  const stop = new Set(["the", "and", "for", "with", "that", "this", "from", "what", "which", "when", "where", "how", "are", "does", "into", "about", "public", "should", "would", "could", "their", "have", "been"]);
  return Array.from(
    new Set(
      question
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, " ")
        .split(/\s+/)
        .filter(token => token.length >= 4 && !stop.has(token))
    )
  ).slice(0, 12);
}

/**
 * Build the draft brief. The result is ALWAYS a draft for a human reviewer:
 * this function never marks anything approved.
 */
export function buildExtractiveBrief(input: {
  assetKey: string;
  assetName: string | null;
  question: string;
  sources: BriefSourceInput[];
  /** ISO timestamp of generation (injected for determinism in tests). */
  generatedAt: string;
}): BuiltBrief {
  const sources = input.sources;
  const tokens = questionTokens(input.question);
  const lines: string[] = [];

  lines.push("ASSET INTELLIGENCE — PUBLIC RESEARCH BRIEF (DRAFT)");
  lines.push("=".repeat(64));
  lines.push(`Asset reference : ${input.assetKey}`);
  if (input.assetName) lines.push(`Asset title     : ${input.assetName}`);
  lines.push(`Research question: ${input.question}`);
  lines.push(`Generated       : ${input.generatedAt}`);
  lines.push(`Sources used    : ${sources.length}`);
  lines.push("");
  lines.push("REVIEW STATUS: DRAFT — this brief has NOT been approved. It is not an");
  lines.push("authoritative statement about the asset and must not be attached to any");
  lines.push("governed record until a reviewer approves it.");
  lines.push("");
  lines.push("METHOD AND PROVENANCE");
  lines.push("---------------------");
  lines.push("This brief was produced DETERMINISTICALLY by extracting verbatim passages");
  lines.push("from the public pages listed under SOURCES. No generative model was used:");
  lines.push("no text below is synthesised, paraphrased, or inferred by SAMPRAAN. Nothing");
  lines.push("in this document comes from SAMPRAAN's confidential asset content — only");
  lines.push("explicitly approved public metadata was sent to the research provider.");
  lines.push(`Generator: ${BRIEF_GENERATOR}`);
  lines.push("");

  lines.push("SUMMARY");
  lines.push("-------");
  if (sources.length === 0) {
    lines.push("No public sources were retrieved, so no summary can be produced. This is");
    lines.push("not a finding about the asset — it means the public research returned");
    lines.push("nothing usable. Retry later or refine the research question.");
  } else {
    for (const source of sources) {
      lines.push(`[${source.label}] ${source.domain}${source.title ? ` — ${source.title}` : ""}`);
    }
  }
  lines.push("");

  lines.push("KEY FINDINGS (VERBATIM EXCERPTS FROM PUBLIC SOURCES)");
  lines.push("----------------------------------------------------");
  if (sources.length === 0) {
    lines.push("(none)");
  }
  for (const source of sources) {
    lines.push(`[${source.label}] ${source.title ?? source.domain}`);
    lines.push(`      ${excerpt(source.text)}`);
    lines.push(`      source: ${source.url}`);
    lines.push("");
  }

  lines.push("CROSS-SOURCE CORROBORATION");
  lines.push("--------------------------");
  const corroborating = sources.filter(source => {
    const haystack = source.text.toLowerCase();
    return tokens.some(token => haystack.includes(token));
  });
  const distinctDomains = new Set(corroborating.map(source => source.domain));
  lines.push(`Question terms matched in ${corroborating.length} of ${sources.length} source(s) across ${distinctDomains.size} domain(s).`);
  if (distinctDomains.size < 2) {
    lines.push("FLAG: NO INDEPENDENT CORROBORATION — fewer than two domains support these");
    lines.push("      findings. Treat every statement as UNVERIFIED until a reviewer checks it.");
  } else {
    lines.push("FLAG: corroboration is a mechanical term match only. It is NOT a judgement");
    lines.push("      that the sources agree; disagreements must be resolved by the reviewer.");
  }
  lines.push("");

  lines.push("REVIEW FLAGS");
  lines.push("------------");
  const undated = sources.filter(source => !source.publishedDate);
  if (undated.length) {
    lines.push(`- ${undated.length} source(s) carry no publication date (${undated.map(source => source.label).join(", ")}) — currency is unverified.`);
  }
  if (sources.some(source => source.text.includes("…[truncated]"))) {
    lines.push("- At least one source excerpt was truncated at the storage limit; consult the original page.");
  }
  lines.push("- Public web content can be wrong, outdated, or adversarial. Excerpts are quoted, not endorsed.");
  lines.push("- No finding in this draft has been verified against SAMPRAAN's confidential asset content.");
  lines.push("");

  lines.push("SOURCES");
  lines.push("-------");
  if (sources.length === 0) {
    lines.push("(none retrieved)");
  }
  for (const source of sources) {
    lines.push(`[${source.label}] ${source.title ?? "(untitled)"}`);
    lines.push(`      ${source.url}`);
    lines.push(`      domain: ${source.domain} · published: ${source.publishedDate ?? "unknown"} · retrieved: ${source.retrievedAt.toISOString()}`);
    lines.push(`      content sha256: ${source.contentHash}`);
  }
  lines.push("");
  lines.push("END OF DRAFT BRIEF");

  const content = lines.join("\n");
  const sourceReferences: BriefSourceReference[] = sources.map(source => ({
    label: source.label,
    title: source.title,
    domain: source.domain,
    url: source.url,
    publishedDate: source.publishedDate,
    retrievedAt: source.retrievedAt.toISOString(),
    contentHash: source.contentHash,
  }));

  return { content, sourceReferences, generator: BRIEF_GENERATOR, briefHash: computeBriefHash(content, sourceReferences) };
}

/**
 * Canonical hash of a brief: content plus the exact source set it cites.
 * Revisions therefore have distinct hashes, and an approved hash pins BOTH.
 */
export function computeBriefHash(content: string, sourceReferences: BriefSourceReference[]): string {
  const canonical = JSON.stringify({
    content,
    sources: sourceReferences.map(reference => ({
      label: reference.label,
      url: reference.url,
      contentHash: reference.contentHash,
      retrievedAt: reference.retrievedAt,
    })),
  });
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

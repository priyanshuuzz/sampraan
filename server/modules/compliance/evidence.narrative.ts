/**
 * Advisory narrative for an evidence pack.
 *
 * The model may rephrase the collected facts, explain provenance and list
 * gaps. It may NOT add references, change verification status or assert
 * compliance. Output is stored as `AdvisoryNarrative`, never as evidence, and
 * is discarded wholesale when it violates those rules.
 *
 * When no model is configured the deterministic narrative is returned, so pack
 * generation never depends on an external provider.
 */
import type { Actor } from "../authorization/actor.service";
import { aiStatus, completeWithAudit } from "../ai/gateway";
import type { AdvisoryNarrative, PackContents } from "./evidence.types";

const HASH_PATTERN = /0x[a-fA-F0-9]{64}/g;
const BLOCK_PATTERN = /\bblock\s+(\d{1,12})\b/gi;
/** Phrases that would turn advice into a compliance certification. */
const PROHIBITED_CLAIMS = /\b(certif\w*|compliant|compliance[- ]certified|audit (passed|approved)|guarantee\w*)\b/i;

export function deterministicNarrative(contents: PackContents): string {
  const { counts } = contents;
  const missing = contents.unavailable.map(gap => gap.category);
  const parts = [
    `Evidence pack for ${contents.organization}: ${counts.items} item(s) across ${counts.assets} asset(s).`,
    `${counts.anchored} item(s) carry a recorded chain receipt and are labelled ANCHORED; ${counts.recorded} are RECORDED application evidence.`,
  ];
  if (missing.length > 0) {
    parts.push(`No records were found for: ${missing.join(", ")}. These are listed as unavailable gaps, not as evidence.`);
  } else {
    parts.push("Every selected category returned at least one record.");
  }
  parts.push(
    "Advisory only: this narrative is generated from the pack's own items, does not alter verification status, and is not compliance certification.",
  );
  return parts.join(" ");
}

/** References the model cites that are not present in the pack. */
export function ungroundedEvidenceReferences(text: string, contents: PackContents): string[] {
  const hashes = new Set(
    contents.items
      .map(item => item.transactionHash?.toLowerCase())
      .filter((hash): hash is string => Boolean(hash)),
  );
  const blocks = new Set(
    contents.items
      .map(item => item.blockNumber)
      .filter((block): block is number => block !== null),
  );
  const offenders: string[] = [];
  for (const hash of text.match(HASH_PATTERN) ?? []) {
    if (!hashes.has(hash.toLowerCase())) offenders.push(hash);
  }
  for (const match of text.matchAll(BLOCK_PATTERN)) {
    const block = Number(match[1]);
    if (!blocks.has(block)) offenders.push(`block ${block}`);
  }
  return offenders;
}

export interface NarrativeOptions {
  actor: Actor;
  contents: PackContents;
  /** Test seam: force the deterministic path. */
  useModel?: boolean;
}

export async function buildAdvisoryNarrative(options: NarrativeOptions): Promise<AdvisoryNarrative> {
  const deterministic = deterministicNarrative(options.contents);
  const status = aiStatus();
  const base = {
    advisory: true as const,
    note: "AI-generated interpretation. Advisory only: it is not evidence, does not change verification status and is not a compliance certification.",
  };

  if (options.useModel === false || !status.modelAvailable) {
    return {
      ...base,
      text: deterministic,
      deterministic: true,
      providerId: status.provider.id,
      model: status.provider.model,
      degraded: true,
      grounding: "not_attempted",
      latencyMs: 0,
    };
  }

  const facts = options.contents.items
    .slice(0, 80)
    .map(item => `- [${item.category}/${item.verification.status}] ${item.statement}${item.transactionHash ? ` (tx ${item.transactionHash}, block ${item.blockNumber ?? "unknown"})` : ""}`)
    .join("\n");
  const gaps = options.contents.unavailable.map(gap => `- missing: ${gap.category} (${gap.reason})`).join("\n");
  const started = Date.now();

  let completion;
  try {
    completion = await completeWithAudit({
      actor: options.actor,
      purpose: "compliance.evidence.summary",
      messages: [
        {
          role: "system",
          content:
            "You summarise compliance evidence packs for an enterprise governance console. Use ONLY the provided items. " +
            "Never invent transaction hashes, block numbers, records or actors. Never state that the organization is compliant, certified or that an audit passed. " +
            "3-5 short sentences. No markdown.",
        },
        { role: "user", content: `Items:\n${facts}\n\nUnavailable categories:\n${gaps || "- none"}` },
      ],
      maxTokens: 320,
    });
  } catch {
    // Provider outage must not block pack creation.
    return {
      ...base,
      text: deterministic,
      deterministic: true,
      providerId: status.provider.id,
      model: status.provider.model,
      degraded: true,
      grounding: "not_attempted",
      latencyMs: Date.now() - started,
    };
  }

  const offenders = ungroundedEvidenceReferences(completion.text, options.contents);
  if (offenders.length > 0 || PROHIBITED_CLAIMS.test(completion.text)) {
    return {
      ...base,
      text: deterministic,
      deterministic: true,
      providerId: completion.providerId,
      model: completion.model,
      degraded: true,
      grounding: "rejected",
      latencyMs: Date.now() - started,
    };
  }

  return {
    ...base,
    text: completion.text,
    deterministic: false,
    providerId: completion.providerId,
    model: completion.model,
    degraded: completion.degraded,
    grounding: "grounded",
    latencyMs: Date.now() - started,
  };
}

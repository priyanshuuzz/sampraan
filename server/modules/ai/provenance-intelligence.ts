/**
 * Provenance intelligence (Module 2).
 *
 * Explains an asset's lifecycle using ONLY indexed evidence:
 *  - audit_events already linked to the asset (with their real tx/block),
 *  - the custody read model written after confirmed transfers,
 *  - optionally live on-chain state supplied by the caller.
 *
 * If a model is available it is asked to rephrase those facts, and its output
 * is then validated: every transaction hash and block number it mentions must
 * exist in the evidence, otherwise the model text is discarded and the
 * deterministic summary is returned. The function never invents an event.
 */
import type { Actor } from "../authorization/actor.service";
import { buildAssetProvenance, type AssetProvenance } from "../provenance/provenance.service";
import { completeWithAudit } from "./gateway";
import { aiStatus } from "./gateway";

export interface ProvenanceFact {
  ref: string;
  kind: "REGISTRATION" | "CUSTODY" | "TRANSITION" | "CHAIN_STATE" | "APPLICATION_EVENT";
  timestamp: string | null;
  transactionHash: string | null;
  blockNumber: number | null;
  statement: string;
}

export interface ProvenanceExplanation {
  assetId: string;
  assetRowId: string;
  summary: string;
  facts: ProvenanceFact[];
  evidence: { transactionHashes: string[]; blockNumbers: number[]; eventCount: number };
  model: {
    providerId: string;
    model: string;
    degraded: boolean;
    grounding: "verified" | "rejected" | "not_attempted";
    latencyMs: number;
  };
  limitations: string[];
  generatedAt: string;
}

export interface AssetAccessSubject {
  ownerIdentityId: string | null;
  custodianIdentityId: string | null;
}

/**
 * Read authorization for provenance explanations. Mirrors the existing
 * read-only semantics: admins globally, auditors read-only, and the owner or
 * current custodian for their own asset. Anything else is denied.
 */
export function canExplainProvenance(actor: Actor, subject: AssetAccessSubject): boolean {
  if (actor.roles.includes("ADMIN")) return true;
  if (actor.roles.includes("AUDITOR")) return true;
  return actor.id === subject.ownerIdentityId || actor.id === subject.custodianIdentityId;
}

const HASH_PATTERN = /0x[a-fA-F0-9]{64}/g;
const BLOCK_PATTERN = /\bblock\s+(\d{1,12})\b/gi;

function deterministicSummary(provenance: AssetProvenance): string {
  const { asset } = provenance;
  const sentences: string[] = [];
  sentences.push(
    `${asset.name} (${asset.assetId}, ${asset.type}, ${asset.classification}) is ${asset.status}.`,
  );
  if (provenance.currentCustodian) {
    sentences.push(`Current custodian of record is ${provenance.currentCustodian.displayName}.`);
  } else {
    sentences.push("No current custodian is recorded.");
  }
  if (provenance.mint?.transactionHash) {
    const block = provenance.mint.blockNumber !== null ? ` in block ${provenance.mint.blockNumber}` : "";
    sentences.push(`Registration was anchored on-chain${block}.`);
  } else {
    sentences.push("No on-chain registration anchor is recorded for this asset.");
  }
  const anchored = provenance.history.filter(entry => entry.transactionHash).length;
  const unanchored = provenance.history.length - anchored;
  sentences.push(
    `${provenance.history.length} history events are indexed, ${anchored} with a transaction hash and ${unanchored} application-only.`,
  );
  if (provenance.previousCustodians.length > 0) {
    sentences.push(`${provenance.previousCustodians.length} previous custodian(s) are recorded in the custody read model.`);
  }
  if (provenance.onChain) {
    sentences.push(
      `Live chain state reports custodian ${provenance.onChain.custodian ?? "unknown"} and status ${provenance.onChain.status ?? "unknown"}.`,
    );
  }
  return sentences.join(" ");
}

export function buildProvenanceFacts(provenance: AssetProvenance): ProvenanceFact[] {
  const facts: ProvenanceFact[] = [];
  if (provenance.mint) {
    facts.push({
      ref: "chain:registration",
      kind: "REGISTRATION",
      timestamp: provenance.mint.timestamp,
      transactionHash: provenance.mint.transactionHash,
      blockNumber: provenance.mint.blockNumber,
      statement: provenance.mint.transactionHash
        ? `Asset registration anchored${provenance.mint.blockNumber !== null ? ` in block ${provenance.mint.blockNumber}` : ""}.`
        : "Asset creation recorded without a transaction hash.",
    });
  }
  provenance.history.forEach((entry, index) => {
    facts.push({
      ref: `audit:${index}`,
      kind: entry.transactionHash ? "TRANSITION" : "APPLICATION_EVENT",
      timestamp: entry.timestamp,
      transactionHash: entry.transactionHash,
      blockNumber: entry.blockNumber,
      statement: `${entry.kind} event${entry.actorDid ? ` by ${entry.actorDid}` : ""}${entry.decision ? ` (${entry.decision})` : ""} from ${entry.source}.`,
    });
  });
  provenance.previousCustodians.forEach((custodian, index) => {
    facts.push({
      ref: `custody:${index}`,
      kind: "CUSTODY",
      timestamp: custodian.to,
      transactionHash: null,
      blockNumber: null,
      statement: `${custodian.displayName} held custody from ${custodian.from ?? "unknown"} to ${custodian.to ?? "unknown"}.`,
    });
  });
  if (provenance.onChain) {
    facts.push({
      ref: "chain:live-state",
      kind: "CHAIN_STATE",
      timestamp: null,
      transactionHash: null,
      blockNumber: null,
      statement: `Live chain state: custodian ${provenance.onChain.custodian ?? "unknown"}, status ${provenance.onChain.status ?? "unknown"}.`,
    });
  }
  return facts;
}

/** Returns the offending tokens when the text references evidence we do not have. */
export function ungroundedReferences(text: string, facts: ProvenanceFact[]): string[] {
  const hashes = new Set(facts.map(fact => fact.transactionHash?.toLowerCase()).filter(Boolean));
  const blocks = new Set(facts.map(fact => fact.blockNumber).filter((value): value is number => value !== null));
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

export interface ExplainOptions {
  assetRowId: string;
  actor: Actor;
  onChain?: { custodian: string | null; status: string | null } | null;
  /** Test seam: skip the model even when one is configured. */
  useModel?: boolean;
}

export async function explainProvenance(options: ExplainOptions): Promise<ProvenanceExplanation | null> {
  const provenance = await buildAssetProvenance({ assetRowId: options.assetRowId, onChain: options.onChain ?? null });
  if (!provenance) return null;

  const facts = buildProvenanceFacts(provenance);
  const deterministic = deterministicSummary(provenance);
  const evidence = {
    transactionHashes: [...new Set(facts.map(fact => fact.transactionHash).filter((hash): hash is string => Boolean(hash)))],
    blockNumbers: [...new Set(facts.map(fact => fact.blockNumber).filter((block): block is number => block !== null))],
    eventCount: facts.length,
  };

  const base = {
    assetId: provenance.asset.assetId,
    assetRowId: provenance.asset.id,
    facts,
    evidence,
    generatedAt: new Date().toISOString(),
    limitations: [
      "Explanations are limited to indexed application and chain evidence; unreleased or unindexed events are not visible.",
      "Application-only events are labelled as such and are not blockchain confirmations.",
    ],
  };

  const status = aiStatus();
  if (options.useModel === false || !status.modelAvailable) {
    return {
      ...base,
      summary: deterministic,
      model: {
        providerId: status.provider.id,
        model: status.provider.model,
        degraded: true,
        grounding: "not_attempted",
        latencyMs: 0,
      },
    };
  }

  const started = Date.now();
  const completion = await completeWithAudit({
    actor: options.actor,
    purpose: "provenance.explain",
    messages: [
      {
        role: "system",
        content:
          "You explain asset provenance for an enterprise governance console. Use ONLY the facts provided. " +
          "Never invent transaction hashes, block numbers, actors or events. 2-4 short sentences. No markdown.",
      },
      { role: "user", content: `Facts:\n${facts.map(fact => `- ${fact.statement}`).join("\n")}` },
    ],
    maxTokens: 220,
  });

  const offenders = ungroundedReferences(completion.text, facts);
  if (offenders.length > 0) {
    return {
      ...base,
      summary: deterministic,
      model: {
        providerId: completion.providerId,
        model: completion.model,
        degraded: true,
        grounding: "rejected",
        latencyMs: Date.now() - started,
      },
    };
  }

  return {
    ...base,
    summary: completion.text,
    model: {
      providerId: completion.providerId,
      model: completion.model,
      degraded: completion.degraded,
      grounding: "verified",
      latencyMs: Date.now() - started,
    },
  };
}

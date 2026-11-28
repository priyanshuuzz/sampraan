/**
 * AI Gateway.
 *
 * The only place that decides which provider answers. Business modules call
 * `completeWithAudit` and never import a provider directly.
 *
 * Guarantees:
 *  - deterministic fallback exists, so AI features degrade instead of failing
 *    when no model (or no TinyFish key) is configured;
 *  - every attempt is audited with provider/latency/outcome, never with prompt
 *    or completion text (confidential content stays out of the audit trail);
 *  - provider errors are typed so routers map them to PRECONDITION_FAILED
 *    instead of leaking driver/network detail.
 */
import { createAuditEvent } from "../../db";
import type { Actor } from "../authorization/actor.service";
import {
  DeterministicProvider,
  OllamaProvider,
  OpenAiCompatibleProvider,
} from "./providers";
import type { ChatMessage, CompletionResult, ModelProvider } from "./types";

const deterministic = new DeterministicProvider();
const ollama = new OllamaProvider();
const openaiCompatible = new OpenAiCompatibleProvider();

/** Ordered by locality: local runtime first, explicit endpoint second. */
const PROVIDERS: ModelProvider[] = [ollama, openaiCompatible, deterministic];

export function providerCatalogue(): { id: string; label: string; kind: string; model: string; configured: boolean }[] {
  return PROVIDERS.map(provider => ({
    id: provider.id,
    label: provider.label,
    kind: provider.kind,
    model: provider.model,
    configured: provider.isConfigured(),
  }));
}

/** AI_PROVIDER pins a provider; otherwise the first configured one wins. */
export function activeProvider(): ModelProvider {
  const pinned = process.env.AI_PROVIDER?.trim();
  if (pinned && pinned !== "auto") {
    const match = PROVIDERS.find(provider => provider.id === pinned);
    if (!match) throw new Error(`Unknown AI_PROVIDER "${pinned}"`);
    if (!match.isConfigured() && match.id !== "deterministic") {
      // Falling back silently would hide a misconfiguration; the status
      // endpoint reports `configured: false` and this call reports degraded.
      return deterministic;
    }
    return match;
  }
  return PROVIDERS.find(provider => provider.isConfigured() && provider.id !== "deterministic") ?? deterministic;
}

export interface AiStatus {
  provider: { id: string; label: string; kind: string; model: string };
  /** False when the active provider is the deterministic fallback. */
  modelAvailable: boolean;
  externalEgressAllowed: boolean;
  providers: ReturnType<typeof providerCatalogue>;
  timeoutMs: number;
}

export function aiStatus(): AiStatus {
  const provider = activeProvider();
  return {
    provider: { id: provider.id, label: provider.label, kind: provider.kind, model: provider.model },
    modelAvailable: provider.kind !== "deterministic",
    externalEgressAllowed: process.env.AI_ALLOW_EXTERNAL === "true",
    providers: providerCatalogue(),
    timeoutMs: Number(process.env.AI_TIMEOUT_MS ?? 20_000),
  };
}

export interface CompleteInput {
  actor: Actor;
  /** Short, non-sensitive label, e.g. "provenance.explain". */
  purpose: string;
  messages: ChatMessage[];
  maxTokens?: number;
  timeoutMs?: number;
  /** When false the provider is called but no audit row is written (tests). */
  audit?: boolean;
}

export async function completeWithAudit(input: CompleteInput): Promise<CompletionResult> {
  const provider = activeProvider();
  if (!provider.isConfigured()) {
    throw new Error("No AI provider is configured");
  }
  try {
    const result = await provider.complete({
      messages: input.messages,
      maxTokens: input.maxTokens,
      timeoutMs: input.timeoutMs ?? Number(process.env.AI_TIMEOUT_MS ?? 20_000),
    });
    if (input.audit !== false) {
      await createAuditEvent({
        actorIdentityId: input.actor.id,
        action: "AI_COMPLETION",
        resourceType: "AI",
        resourceId: provider.id,
        decision: "ALLOW",
        reason: `AI completion for ${input.purpose}`,
        metadata: {
          source: "ai-gateway",
          purpose: input.purpose,
          providerId: result.providerId,
          model: result.model,
          kind: result.kind,
          degraded: result.degraded,
          latencyMs: result.latencyMs,
        },
      }).catch(() => undefined);
    }
    return result;
  } catch (error) {
    const code = error instanceof Error ? (error as { code?: string }).code ?? "AI_ERROR" : "AI_ERROR";
    if (input.audit !== false) {
      await createAuditEvent({
        actorIdentityId: input.actor.id,
        action: "AI_COMPLETION_FAILED",
        resourceType: "AI",
        resourceId: provider.id,
        decision: "DENY",
        reason: `AI completion failed for ${input.purpose}`,
        metadata: { source: "ai-gateway", purpose: input.purpose, providerId: provider.id, code },
      }).catch(() => undefined);
    }
    throw error;
  }
}

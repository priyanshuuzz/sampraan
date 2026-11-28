/**
 * AI provider contracts.
 *
 * Business modules depend on these interfaces only. No provider SDK, base URL,
 * model name or API key is allowed to leak into a router or service.
 */

export type ProviderKind = "deterministic" | "local" | "self-hosted" | "external";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface CompletionRequest {
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}

export interface CompletionUsage {
  promptTokens: number | null;
  completionTokens: number | null;
}

export interface CompletionResult {
  text: string;
  providerId: string;
  model: string;
  kind: ProviderKind;
  /** True when the answer did not come from a real model (fallback path). */
  degraded: boolean;
  latencyMs: number;
  usage: CompletionUsage;
}

export interface ModelProvider {
  id: string;
  label: string;
  kind: ProviderKind;
  model: string;
  /** Configuration present AND safe (external egress explicitly allowed). */
  isConfigured(): boolean;
  complete(request: CompletionRequest): Promise<CompletionResult>;
}

export type AiErrorCode =
  | "AI_NOT_CONFIGURED"
  | "AI_UNREACHABLE"
  | "AI_TIMEOUT"
  | "AI_BAD_RESPONSE"
  | "AI_EXTERNAL_NOT_ALLOWED";

export class AiProviderError extends Error {
  readonly code: AiErrorCode;
  readonly providerId: string;

  constructor(code: AiErrorCode, providerId: string, message: string) {
    super(message);
    this.name = "AiProviderError";
    this.code = code;
    this.providerId = providerId;
  }
}

/** Default budget for a single completion. */
export const DEFAULT_AI_TIMEOUT_MS = 20_000;
/** Hard cap on text returned to a caller (protects the API and the audit trail). */
export const MAX_COMPLETION_CHARS = 8_000;

export function clampText(text: string, max = MAX_COMPLETION_CHARS): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** Host-safe form of a URL for logs: origin only, never credentials or path. */
export function safeOrigin(raw: string): string {
  try {
    return new URL(raw).origin;
  } catch {
    return "<invalid-url>";
  }
}

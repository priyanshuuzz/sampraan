/**
 * Providers.
 *
 * Three adapters, deliberately small:
 *  - deterministic: always available, never leaves the process;
 *  - ollama: a local/self-hosted runtime over its HTTP API;
 *  - openai-compatible: any OpenAI-shaped server (vLLM, llama.cpp server, or a
 *    hosted API) — gated so confidential data cannot leave the host by accident.
 *
 * Adding a provider means adding one file that implements ModelProvider; no
 * business module changes.
 */
import {
  AiProviderError,
  clampText,
  safeOrigin,
  type CompletionRequest,
  type CompletionResult,
  type ModelProvider,
} from "./types";

/** Extractive fallback: works offline, deterministic, clearly marked degraded. */
export class DeterministicProvider implements ModelProvider {
  id = "deterministic";
  label = "Deterministic extractive (no model)";
  kind = "deterministic" as const;
  model = "none";

  isConfigured(): boolean {
    return true;
  }

  async complete(request: CompletionRequest): Promise<CompletionResult> {
    const started = Date.now();
    const userText = [...request.messages].reverse().find(m => m.role === "user")?.content ?? "";
    const lines = userText
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(line => line.startsWith("- ") || line.startsWith("• "));
    const text = lines.length
      ? lines.map(line => line.replace(/^[-•]\s*/, "")).join(" ")
      : "No model is configured. Only deterministic, evidence-linked analysis is available.";
    return {
      text: clampText(text),
      providerId: this.id,
      model: this.model,
      kind: this.kind,
      degraded: true,
      latencyMs: Date.now() - started,
      usage: { promptTokens: null, completionTokens: null },
    };
  }
}

const DEFAULT_OLLAMA_BASE = "http://127.0.0.1:11434";

function ollamaBase(): string {
  return (process.env.OLLAMA_BASE_URL?.trim() || DEFAULT_OLLAMA_BASE).replace(/\/+$/, "");
}

export class OllamaProvider implements ModelProvider {
  id = "ollama";
  label = "Ollama (local inference)";
  kind = "local" as const;
  model = process.env.AI_MODEL?.trim() || "llama3.2:3b";

  isConfigured(): boolean {
    return process.env.AI_PROVIDER === "ollama" || Boolean(process.env.OLLAMA_BASE_URL?.trim());
  }

  async complete(request: CompletionRequest): Promise<CompletionResult> {
    if (!this.isConfigured()) {
      throw new AiProviderError("AI_NOT_CONFIGURED", this.id, "Ollama is not configured");
    }
    const started = Date.now();
    const base = ollamaBase();
    const timeoutMs = request.timeoutMs ?? 20_000;
    let response: Response;
    try {
      response = await fetch(`${base}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: this.model,
          stream: false,
          messages: request.messages,
          options: {
            temperature: request.temperature ?? 0.2,
            num_predict: request.maxTokens ?? 512,
          },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const aborted = error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
      throw new AiProviderError(
        aborted ? "AI_TIMEOUT" : "AI_UNREACHABLE",
        this.id,
        aborted
          ? `Ollama did not answer within ${timeoutMs} ms`
          : `Ollama is unreachable at ${safeOrigin(base)}`,
      );
    }
    if (!response.ok) {
      throw new AiProviderError(
        "AI_UNREACHABLE",
        this.id,
        `Ollama answered HTTP ${response.status} at ${safeOrigin(base)}`,
      );
    }
    const payload = (await response.json().catch(() => null)) as
      | { message?: { content?: unknown } }
      | null;
    const text = payload?.message?.content;
    if (typeof text !== "string" || text.trim().length === 0) {
      throw new AiProviderError("AI_BAD_RESPONSE", this.id, "Ollama returned no message content");
    }
    return {
      text: clampText(text.trim()),
      providerId: this.id,
      model: this.model,
      kind: this.kind,
      degraded: false,
      latencyMs: Date.now() - started,
      usage: { promptTokens: null, completionTokens: null },
    };
  }
}

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "host.docker.internal"]);

function isLoopback(raw: string): boolean {
  try {
    return LOOPBACK_HOSTS.has(new URL(raw).hostname);
  } catch {
    return false;
  }
}

/**
 * OpenAI-shaped provider. An external (non-loopback) endpoint is only usable
 * when the operator sets AI_ALLOW_EXTERNAL=true — a deliberate egress switch,
 * because confidential asset metadata must never leave the host unannounced.
 */
export class OpenAiCompatibleProvider implements ModelProvider {
  id = "openai-compatible";
  label = "OpenAI-compatible endpoint";
  kind = "self-hosted" as const;
  model = process.env.AI_MODEL?.trim() || "";

  private baseUrl(): string {
    return (process.env.AI_BASE_URL?.trim() || "").replace(/\/+$/, "");
  }

  private externalAllowed(): boolean {
    return process.env.AI_ALLOW_EXTERNAL === "true";
  }

  isConfigured(): boolean {
    const base = this.baseUrl();
    if (!base || !this.model) return false;
    if (!isLoopback(base) && !this.externalAllowed()) return false;
    return true;
  }

  async complete(request: CompletionRequest): Promise<CompletionResult> {
    const base = this.baseUrl();
    if (!base || !this.model) {
      throw new AiProviderError("AI_NOT_CONFIGURED", this.id, "AI_BASE_URL/AI_MODEL are not set");
    }
    if (!isLoopback(base) && !this.externalAllowed()) {
      throw new AiProviderError(
        "AI_EXTERNAL_NOT_ALLOWED",
        this.id,
        "External model egress is disabled; set AI_ALLOW_EXTERNAL=true to authorize it",
      );
    }
    const started = Date.now();
    const timeoutMs = request.timeoutMs ?? 20_000;
    const headers: Record<string, string> = { "content-type": "application/json" };
    const key = process.env.AI_API_KEY?.trim();
    if (key) headers.authorization = `Bearer ${key}`;
    let response: Response;
    try {
      response = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model: this.model,
          messages: request.messages,
          max_tokens: request.maxTokens ?? 512,
          temperature: request.temperature ?? 0.2,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const aborted = error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
      throw new AiProviderError(
        aborted ? "AI_TIMEOUT" : "AI_UNREACHABLE",
        this.id,
        aborted
          ? `Model endpoint did not answer within ${timeoutMs} ms`
          : `Model endpoint is unreachable at ${safeOrigin(base)}`,
      );
    }
    if (!response.ok) {
      throw new AiProviderError("AI_UNREACHABLE", this.id, `Model endpoint answered HTTP ${response.status}`);
    }
    const payload = (await response.json().catch(() => null)) as
      | { choices?: { message?: { content?: unknown } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } }
      | null;
    const text = payload?.choices?.[0]?.message?.content;
    if (typeof text !== "string" || text.trim().length === 0) {
      throw new AiProviderError("AI_BAD_RESPONSE", this.id, "Model endpoint returned no message content");
    }
    return {
      text: clampText(text.trim()),
      providerId: this.id,
      model: this.model,
      kind: isLoopback(base) ? "self-hosted" : "external",
      degraded: false,
      latencyMs: Date.now() - started,
      usage: {
        promptTokens: typeof payload?.usage?.prompt_tokens === "number" ? payload.usage.prompt_tokens : null,
        completionTokens:
          typeof payload?.usage?.completion_tokens === "number" ? payload.usage.completion_tokens : null,
      },
    };
  }
}

/**
 * Centralized TinyFish client (Search + Fetch).
 *
 * Responsibilities:
 *  - the ONLY place the API key is attached (X-API-Key header, server-side)
 *  - typed request/response handling with response-size caps
 *  - input validation (query bounds, URL allowlist/SSRF guard, batch limits)
 *  - per-request timeout via AbortController
 *  - retry with jittered exponential backoff for retryable failures,
 *    honouring Retry-After
 *  - structured errors (TinyFishError) and secret-free logging
 *  - a correlation id threaded through logs, errors and audit metadata
 *
 * Everything external goes through `fetchImpl`, which is injectable so the
 * whole surface is testable without network access.
 */
import { createHash, randomUUID } from "node:crypto";
import { loadTinyFishConfig, type TinyFishConfig } from "./tinyfish.config";
import { TinyFishError, codeForStatus, describeTinyFishError } from "./tinyfish.errors";
import {
  tinyFishErrorEnvelope,
  tinyFishFetchResponse,
  tinyFishSearchResponse,
  type TinyFishFetchErrorItem,
  type TinyFishFetchResultItem,
  type TinyFishSearchResultItem,
} from "./tinyfish.schemas";
import { assertPublicHttpUrl, canonicalizePublicUrl } from "./url-guard";

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface TinyFishClientOptions {
  config?: TinyFishConfig;
  fetchImpl?: FetchLike;
  /** Injectable for deterministic backoff tests. */
  sleep?: (ms: number) => Promise<void>;
  /** Injectable DNS resolver for the URL guard (tests). */
  resolve?: (hostname: string) => Promise<string[]>;
  /** Injectable clock (tests). */
  now?: () => number;
}

export interface SearchParams {
  query: string;
  /** Short statement of intent (documented optional parameter). */
  purpose?: string;
  language?: string;
  location?: string;
  /** Page index, 0-based (documented; max 10). */
  page?: number;
  includeDomains?: string[];
  excludeDomains?: string[];
}

export interface NormalizedSearchResult {
  position: number;
  title: string;
  url: string;
  siteName: string;
  snippet: string;
  publishedDate: string | null;
}

export interface SearchOutcome {
  query: string;
  page: number;
  totalResults: number;
  results: NormalizedSearchResult[];
  correlationId: string;
}

export interface FetchParams {
  urls: string[];
  purpose?: string;
  /** Bounded per-URL budget accepted by the provider (1..110000 ms). */
  perUrlTimeoutMs?: number;
}

export interface NormalizedFetchedPage {
  url: string;
  finalUrl: string;
  title: string | null;
  description: string | null;
  language: string | null;
  publishedDate: string | null;
  /** Extracted page content (markdown), already bounded. */
  text: string;
  /** sha256 of the normalized text — content-addressed provenance. */
  contentHash: string;
}

export interface FetchOutcome {
  pages: NormalizedFetchedPage[];
  errors: TinyFishFetchErrorItem[];
  correlationId: string;
}

/** Maximum characters of extracted page text kept per source. */
export const MAX_PAGE_TEXT_CHARS = 24_000;
/** Maximum characters of a search snippet kept per result. */
export const MAX_SNIPPET_CHARS = 2_000;
/** Minimum extracted characters for a page to be considered usable. */
export const MIN_PAGE_TEXT_CHARS = 200;

const defaultSleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

/** Collapse whitespace so hashing is stable across provider formatting noise. */
function normalizeText(raw: string): string {
  return raw.replace(/\u0000/g, "").replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{4,}/g, "\n\n\n").trim();
}

export function hashText(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

function clampText(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n…[truncated]`;
}

function parseRetryAfter(header: string | null, now: number): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1_000, 30_000);
  const date = Date.parse(header);
  if (Number.isFinite(date)) return Math.max(0, Math.min(date - now, 30_000));
  return undefined;
}

export class TinyFishClient {
  private readonly config: TinyFishConfig;
  private readonly fetchImpl: FetchLike;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly resolve?: (hostname: string) => Promise<string[]>;
  private readonly now: () => number;

  constructor(options: TinyFishClientOptions = {}) {
    this.config = options.config ?? loadTinyFishConfig();
    const globalFetch = (globalThis as { fetch?: FetchLike }).fetch;
    this.fetchImpl = options.fetchImpl ?? (globalFetch ? globalFetch.bind(globalThis) : () => Promise.reject(new TinyFishError("NETWORK_ERROR", "No fetch implementation is available")));
    this.sleep = options.sleep ?? defaultSleep;
    this.resolve = options.resolve;
    this.now = options.now ?? Date.now;
  }

  get configured(): boolean {
    return this.config.configured;
  }

  /** Issued per call; returned to the caller and never derived from the key. */
  private requireKey(correlationId: string): string {
    if (!this.config.configured) {
      throw new TinyFishError("NOT_CONFIGURED", "TinyFish is not configured on this deployment (TINYFISH_API_KEY is unset)", { correlationId });
    }
    return this.config.apiKey;
  }

  /**
   * Perform one HTTP call with timeout + retry. The API key is attached here
   * and nowhere else, and it is never included in an error, log or return value.
   */
  private async request(input: {
    endpoint: string;
    url: string;
    method: "GET" | "POST";
    body?: unknown;
    correlationId: string;
    operation: "search" | "fetch";
  }): Promise<unknown> {
    const apiKey = this.requireKey(input.correlationId);
    const attempts = this.config.maxRetries + 1;
    let lastError: TinyFishError | null = null;

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.config.requestTimeoutMs);
      try {
        const response = await this.fetchImpl(input.url, {
          method: input.method,
          headers: {
            "X-API-Key": apiKey,
            Accept: "application/json",
            ...(input.body === undefined ? {} : { "Content-Type": "application/json" }),
          },
          body: input.body === undefined ? undefined : JSON.stringify(input.body),
          signal: controller.signal,
          redirect: "error",
        });

        const raw = await response.text();
        if (raw.length > this.config.maxResponseBytes) {
          throw new TinyFishError("RESPONSE_TOO_LARGE", `Provider response exceeded ${this.config.maxResponseBytes} bytes`, {
            httpStatus: response.status,
            correlationId: input.correlationId,
          });
        }

        if (!response.ok) {
          const code = codeForStatus(response.status);
          const envelope = tinyFishErrorEnvelope.safeParse(safeJson(raw));
          const upstreamCode = envelope.success ? envelope.data.error?.code ?? null : null;
          const retryAfterMs = parseRetryAfter(response.headers.get("retry-after"), this.now());
          throw new TinyFishError(code, this.safeUpstreamMessage(code, upstreamCode), {
            httpStatus: response.status,
            correlationId: input.correlationId,
            retryAfterMs,
          });
        }

        const parsed = safeJson(raw);
        if (parsed === undefined) {
          throw new TinyFishError("INVALID_RESPONSE", "Provider returned a non-JSON body", {
            httpStatus: response.status,
            correlationId: input.correlationId,
          });
        }
        return parsed;
      } catch (error) {
        const normalized = this.normalizeError(error, input.correlationId);
        lastError = normalized;
        const canRetry = normalized.retryable && attempt < attempts;
        // Safe structured log: no key, no body, no headers.
        console.warn(
          JSON.stringify({
            event: "tinyfish_request_failed",
            operation: input.operation,
            endpoint: input.endpoint,
            attempt,
            attempts,
            code: normalized.code,
            httpStatus: normalized.httpStatus ?? null,
            correlationId: input.correlationId,
            retrying: canRetry,
          })
        );
        if (!canRetry) throw normalized;
        const base = normalized.retryAfterMs ?? Math.min(500 * 2 ** (attempt - 1), 5_000);
        const jitter = Math.floor(Math.random() * 150);
        await this.sleep(base + jitter);
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastError ?? new TinyFishError("UPSTREAM_ERROR", "TinyFish request failed", { correlationId: input.correlationId });
  }

  /** Map a provider error code to a stable, credential-free message. */
  private safeUpstreamMessage(code: TinyFishError["code"], upstreamCode: string | null): string {
    const detail = upstreamCode ? ` (${upstreamCode.replace(/[^A-Z_]/g, "").slice(0, 40)})` : "";
    switch (code) {
      case "AUTHENTICATION_FAILED":
        return "TinyFish rejected the configured API key";
      case "FORBIDDEN":
        return `TinyFish refused the request${detail}`;
      case "QUOTA_EXHAUSTED":
        return `TinyFish daily allowance is exhausted${detail}`;
      case "RATE_LIMITED":
        return "TinyFish rate limit reached — retry later";
      case "INVALID_INPUT":
        return `TinyFish rejected the request parameters${detail}`;
      case "UPSTREAM_UNAVAILABLE":
        return "TinyFish is temporarily unavailable";
      default:
        return `TinyFish returned an upstream error${detail}`;
    }
  }

  private normalizeError(error: unknown, correlationId: string): TinyFishError {
    if (error instanceof TinyFishError) {
      return error.correlationId ? error : new TinyFishError(error.code, error.message, { httpStatus: error.httpStatus, correlationId, retryAfterMs: error.retryAfterMs });
    }
    const name = (error as { name?: string })?.name;
    if (name === "AbortError" || name === "TimeoutError") {
      return new TinyFishError("TIMEOUT", `TinyFish did not respond within ${this.config.requestTimeoutMs} ms`, { correlationId });
    }
    // Never surface the raw transport message: it can embed the request URL
    // (with query text) and driver internals.
    return new TinyFishError("NETWORK_ERROR", "TinyFish request failed at the network layer", { correlationId, cause: error });
  }

  /**
   * Search the public web.
   * GET {searchUrl}?query=…&purpose=…&language=…&location=…&page=…
   */
  async search(params: SearchParams): Promise<SearchOutcome> {
    const query = (params.query ?? "").trim();
    if (query.length < 2 || query.length > 400) {
      throw new TinyFishError("INVALID_INPUT", "Search query must be between 2 and 400 characters");
    }
    const correlationId = randomUUID();
    const url = new URL(this.config.searchUrl);
    url.searchParams.set("query", query);
    if (params.purpose) url.searchParams.set("purpose", params.purpose.slice(0, 2_000));
    if (params.language && /^[a-z]{2}(-[A-Z]{2})?$/.test(params.language)) url.searchParams.set("language", params.language);
    if (params.location && /^[A-Z]{2}$/.test(params.location)) url.searchParams.set("location", params.location);
    if (params.page !== undefined && Number.isInteger(params.page) && params.page >= 0 && params.page <= 10) {
      url.searchParams.set("page", String(params.page));
    }
    if (params.includeDomains?.length) {
      url.searchParams.set("include_domains", params.includeDomains.slice(0, 10).join(","));
    }
    if (params.excludeDomains?.length) {
      url.searchParams.set("exclude_domains", params.excludeDomains.slice(0, 10).join(","));
    }

    const payload = await this.request({
      endpoint: "search",
      url: url.toString(),
      method: "GET",
      correlationId,
      operation: "search",
    });

    const parsed = tinyFishSearchResponse.safeParse(payload);
    if (!parsed.success) {
      throw new TinyFishError("INVALID_RESPONSE", "TinyFish search response did not match the documented schema", { correlationId });
    }

    const results: NormalizedSearchResult[] = parsed.data.results.map((item: TinyFishSearchResultItem, index) => ({
      position: item.position ?? index + 1,
      title: (item.title ?? "").trim().slice(0, 300) || "(untitled)",
      url: item.url.trim(),
      siteName: (item.site_name ?? safeDomain(item.url)).slice(0, 255),
      snippet: normalizeText(item.snippet ?? "").slice(0, MAX_SNIPPET_CHARS),
      publishedDate: item.date ?? null,
    }));

    return {
      query: parsed.data.query ?? query,
      page: parsed.data.page ?? params.page ?? 0,
      totalResults: parsed.data.total_results ?? results.length,
      results,
      correlationId,
    };
  }

  /**
   * Fetch and extract public pages.
   * POST {fetchUrl} with { urls, format: "markdown", purpose, per_url_timeout_ms }.
   *
   * Every URL is put through the SSRF guard BEFORE the request; the provider is
   * never asked to reach anything SAMPRAAN would refuse to reach itself.
   */
  async fetchPages(params: FetchParams): Promise<FetchOutcome> {
    const correlationId = randomUUID();
    const requested = Array.from(new Set((params.urls ?? []).map(url => url.trim()).filter(Boolean)));
    if (requested.length === 0) {
      throw new TinyFishError("INVALID_INPUT", "At least one URL is required", { correlationId });
    }
    if (requested.length > this.config.maxFetchUrls) {
      throw new TinyFishError("INVALID_INPUT", `At most ${this.config.maxFetchUrls} URLs may be fetched per request`, { correlationId });
    }

    const guardOptions = this.resolve ? { resolve: this.resolve } : {};
    const validated: string[] = [];
    for (const candidate of requested) {
      try {
        const url = await assertPublicHttpUrl(candidate, guardOptions);
        validated.push(canonicalizePublicUrl(url.toString()));
      } catch (error) {
        throw new TinyFishError("BLOCKED_URL", `Refusing to fetch a non-public URL: ${(error as Error).message}`, { correlationId });
      }
    }

    const payload = await this.request({
      endpoint: "fetch",
      url: this.config.fetchUrl,
      method: "POST",
      correlationId,
      operation: "fetch",
      body: {
        urls: validated,
        format: "markdown",
        ...(params.purpose ? { purpose: params.purpose.slice(0, 2_000) } : {}),
        ...(params.perUrlTimeoutMs
          ? { per_url_timeout_ms: Math.min(Math.max(params.perUrlTimeoutMs, 1), 110_000) }
          : {}),
      },
    });

    const parsed = tinyFishFetchResponse.safeParse(payload);
    if (!parsed.success) {
      throw new TinyFishError("INVALID_RESPONSE", "TinyFish fetch response did not match the documented schema", { correlationId });
    }

    const pages: NormalizedFetchedPage[] = [];
    for (const item of parsed.data.results as TinyFishFetchResultItem[]) {
      const text = typeof item.text === "string" ? normalizeText(item.text) : "";
      if (text.length < MIN_PAGE_TEXT_CHARS) continue;
      const bounded = clampText(text, MAX_PAGE_TEXT_CHARS);
      let finalUrl: string;
      try {
        finalUrl = canonicalizePublicUrl(item.final_url ?? item.url);
      } catch {
        // A redirect into non-public space is dropped, not stored.
        continue;
      }
      pages.push({
        url: item.url,
        finalUrl,
        title: item.title?.trim().slice(0, 300) || null,
        description: item.description?.trim().slice(0, 1_000) || null,
        language: item.language ?? null,
        publishedDate: item.published_date ?? null,
        text: bounded,
        contentHash: hashText(bounded),
      });
    }

    return { pages, errors: parsed.data.errors as TinyFishFetchErrorItem[], correlationId };
  }
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function safeDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return "";
  }
}

/** Process-wide default client (lazy, so a test can set env first). */
let defaultClient: TinyFishClient | null = null;
export function getTinyFishClient(): TinyFishClient {
  if (!defaultClient) defaultClient = new TinyFishClient();
  return defaultClient;
}
/** Test/ops hook: replace the singleton (null resets to lazy default). */
export function setTinyFishClient(client: TinyFishClient | null): void {
  defaultClient = client;
}

/** Secret-free description used by /health and the capabilities route. */
export { describeTinyFish } from "./tinyfish.config";
export { describeTinyFishError, isTinyFishError, TinyFishError } from "./tinyfish.errors";

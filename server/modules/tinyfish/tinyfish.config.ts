/**
 * TinyFish provider configuration.
 *
 * CREDENTIAL RULES (enforced by construction, not convention):
 *  - TINYFISH_API_KEY is read from the SERVER process environment only.
 *  - It is never returned from an API route, never logged, never placed in a
 *    response, and never exposed through a VITE_-prefixed variable.
 *  - `configured` is a boolean presence flag: that is the ONLY thing the
 *    frontend is ever told about the credential.
 *
 * Endpoints and parameters below are taken from the official TinyFish
 * documentation (Search: GET https://api.search.tinyfish.ai, Fetch:
 * POST https://api.fetch.tinyfish.ai). Both require the X-API-Key header.
 * No undocumented parameter is sent.
 */

export interface TinyFishConfig {
  /** Server-side API credential. Empty string when not provisioned. */
  apiKey: string;
  searchUrl: string;
  fetchUrl: string;
  /** Per-request network deadline (ms). */
  requestTimeoutMs: number;
  /** Retries AFTER the first attempt (exponential backoff, jittered). */
  maxRetries: number;
  /** Hard cap on a response body, read before JSON parsing. */
  maxResponseBytes: number;
  /** Hard cap on URLs per Fetch call (documented maximum is 10). */
  maxFetchUrls: number;
  configured: boolean;
}

const intEnv = (raw: string | undefined, fallback: number, min: number, max: number): number => {
  const parsed = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
};

export function loadTinyFishConfig(env: NodeJS.ProcessEnv = process.env): TinyFishConfig {
  const apiKey = (env.TINYFISH_API_KEY ?? "").trim();
  return {
    apiKey,
    // Overridable ONLY for local test harnesses/proxies; defaults are the
    // documented public endpoints.
    searchUrl: (env.TINYFISH_SEARCH_URL ?? "https://api.search.tinyfish.ai").trim(),
    fetchUrl: (env.TINYFISH_FETCH_URL ?? "https://api.fetch.tinyfish.ai").trim(),
    requestTimeoutMs: intEnv(env.TINYFISH_TIMEOUT_MS, 30_000, 1_000, 150_000),
    maxRetries: intEnv(env.TINYFISH_MAX_RETRIES, 2, 0, 4),
    maxResponseBytes: intEnv(env.TINYFISH_MAX_RESPONSE_BYTES, 2 * 1024 * 1024, 16_384, 8 * 1024 * 1024),
    maxFetchUrls: intEnv(env.TINYFISH_MAX_FETCH_URLS, 5, 1, 10),
    configured: apiKey.length > 0,
  };
}

/**
 * Presence-only description for /health and the capabilities route.
 * Deliberately contains no part of the credential — not even a prefix.
 */
export function describeTinyFish(config: TinyFishConfig = loadTinyFishConfig()) {
  return {
    provider: "TINYFISH" as const,
    configured: config.configured,
    searchEndpoint: config.searchUrl,
    fetchEndpoint: config.fetchUrl,
    timeoutMs: config.requestTimeoutMs,
    maxFetchUrls: config.maxFetchUrls,
  };
}

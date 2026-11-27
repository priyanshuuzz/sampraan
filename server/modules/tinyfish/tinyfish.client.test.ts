/**
 * TinyFish client unit tests — no network, no live credential.
 *
 * Pins: authentication header placement, documented request parameters,
 * response normalization, timeout, rate-limit retry with Retry-After, response
 * size cap, schema validation, SSRF refusal BEFORE any request, and the rule
 * that no error/log ever contains the API key.
 */
import { describe, expect, it, vi } from "vitest";
import { TinyFishClient } from "./tinyfish.client";
import { loadTinyFishConfig } from "./tinyfish.config";
import { isTinyFishError } from "./tinyfish.errors";
import { jsonResponse } from "./research.test-fixtures";

const API_KEY = "tf_live_SECRET_VALUE_should_never_leak";

const config = loadTinyFishConfig({
  TINYFISH_API_KEY: API_KEY,
  TINYFISH_SEARCH_URL: "https://api.search.tinyfish.ai",
  TINYFISH_FETCH_URL: "https://api.fetch.tinyfish.ai",
  TINYFISH_TIMEOUT_MS: "5000",
  TINYFISH_MAX_RETRIES: "1",
  TINYFISH_MAX_FETCH_URLS: "3",
} as NodeJS.ProcessEnv);

const searchBody = {
  query: "motor controller standards",
  results: [
    { position: 1, site_name: "iec.ch", title: "IEC 61800", snippet: "Adjustable speed drives.", url: "https://iec.ch/61800", date: "2024-01-01" },
    { position: 2, site_name: "example.org", title: "Design notes", snippet: "Field oriented control.", url: "https://example.org/notes" },
  ],
  total_results: 2,
  page: 0,
};

const fetchBody = {
  results: [
    {
      url: "https://iec.ch/61800",
      final_url: "https://iec.ch/61800",
      title: "IEC 61800",
      description: "Adjustable speed electrical power drive systems",
      published_date: "2024-01-01",
      language: "en",
      format: "markdown",
      text: "The IEC 61800 series covers adjustable speed electrical power drive systems. ".repeat(8),
      latency_ms: 120,
    },
  ],
  errors: [],
};

describe("TinyFishClient.search", () => {
  it("authenticates with X-API-Key and sends only documented parameters", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(searchBody));
    const client = new TinyFishClient({ config, fetchImpl });

    const result = await client.search({ query: "motor controller standards", purpose: "public standards", language: "en", page: 0 });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe("https://api.search.tinyfish.ai/");
    expect(parsed.searchParams.get("query")).toBe("motor controller standards");
    expect(parsed.searchParams.get("purpose")).toBe("public standards");
    expect(parsed.searchParams.get("language")).toBe("en");
    expect(parsed.searchParams.get("page")).toBe("0");
    expect((init.headers as Record<string, string>)["X-API-Key"]).toBe(API_KEY);
    expect(init.method).toBe("GET");

    expect(result.results).toHaveLength(2);
    expect(result.results[0]).toMatchObject({ title: "IEC 61800", siteName: "iec.ch", url: "https://iec.ch/61800" });
    expect(result.totalResults).toBe(2);
  });

  it("rejects an out-of-bounds query before calling the provider", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(searchBody));
    const client = new TinyFishClient({ config, fetchImpl });
    await expect(client.search({ query: "x" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("refuses to run at all when no key is configured (and never calls fetch)", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(searchBody));
    const client = new TinyFishClient({ config: loadTinyFishConfig({} as NodeJS.ProcessEnv), fetchImpl });
    await expect(client.search({ query: "motor controller standards" })).rejects.toMatchObject({ code: "NOT_CONFIGURED" });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(client.configured).toBe(false);
  });

  it("maps 401 to AUTHENTICATION_FAILED without echoing the key", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ error: { code: "INVALID_API_KEY", message: `bad key ${API_KEY}` } }, { status: 401 }));
    const client = new TinyFishClient({ config, fetchImpl });
    const error = await client.search({ query: "motor controller standards" }).catch((e: unknown) => e);
    expect(isTinyFishError(error)).toBe(true);
    expect((error as { code: string }).code).toBe("AUTHENTICATION_FAILED");
    expect((error as Error).message).not.toContain(API_KEY);
    expect(fetchImpl).toHaveBeenCalledTimes(1); // auth errors are not retried
  });

  it("retries a 429 honouring Retry-After and then succeeds", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: { code: "RATE_LIMIT_EXCEEDED" } }, { status: 429, headers: { "retry-after": "0" } }))
      .mockResolvedValueOnce(jsonResponse(searchBody));
    const sleep = vi.fn(async () => undefined);
    const client = new TinyFishClient({ config, fetchImpl, sleep });

    const result = await client.search({ query: "motor controller standards" });
    expect(result.results).toHaveLength(2);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalled();
  });

  it("surfaces an exhausted rate limit after the retry budget", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ error: { code: "RATE_LIMIT_EXCEEDED" } }, { status: 429 }));
    const client = new TinyFishClient({ config, fetchImpl, sleep: async () => undefined });
    await expect(client.search({ query: "motor controller standards" })).rejects.toMatchObject({ code: "RATE_LIMITED" });
    expect(fetchImpl).toHaveBeenCalledTimes(2); // 1 attempt + 1 retry
  });

  it("aborts a hung request as TIMEOUT", async () => {
    const fetchImpl = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const error = new Error("aborted");
            error.name = "AbortError";
            reject(error);
          });
        })
    );
    const client = new TinyFishClient({
      config: { ...config, requestTimeoutMs: 20, maxRetries: 0 },
      fetchImpl: fetchImpl as unknown as (input: string, init?: RequestInit) => Promise<Response>,
    });
    await expect(client.search({ query: "motor controller standards" })).rejects.toMatchObject({ code: "TIMEOUT" });
  });

  it("rejects an oversized response body", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse("x".repeat(2_000)));
    const client = new TinyFishClient({ config: { ...config, maxResponseBytes: 512 }, fetchImpl });
    await expect(client.search({ query: "motor controller standards" })).rejects.toMatchObject({ code: "RESPONSE_TOO_LARGE" });
  });

  it("rejects a non-JSON body", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse("<html>maintenance</html>"));
    const client = new TinyFishClient({ config: config, fetchImpl });
    await expect(client.search({ query: "motor controller standards" })).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("rejects a JSON body that violates the documented schema", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ results: [{ title: "no url" }] }));
    const client = new TinyFishClient({ config, fetchImpl });
    await expect(client.search({ query: "motor controller standards" })).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });
});

describe("TinyFishClient.fetchPages", () => {
  it("POSTs documented fields, normalizes and content-addresses the page", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(fetchBody));
    const client = new TinyFishClient({ config, fetchImpl, resolve: async () => ["93.184.216.34"] });

    const outcome = await client.fetchPages({ urls: ["https://iec.ch/61800"], purpose: "public standards", perUrlTimeoutMs: 30_000 });

    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(init.method).toBe("POST");
    expect(body.format).toBe("markdown");
    expect(body.urls).toEqual(["https://iec.ch/61800"]);
    expect(body.per_url_timeout_ms).toBe(30_000);
    expect(body.purpose).toBe("public standards");
    // No undocumented keys are invented.
    expect(Object.keys(body).sort()).toEqual(["format", "per_url_timeout_ms", "purpose", "urls"]);

    expect(outcome.pages).toHaveLength(1);
    expect(outcome.pages[0].contentHash).toMatch(/^[0-9a-f]{64}$/);
    expect(outcome.pages[0].text.length).toBeLessThanOrEqual(24_100);
  });

  it("refuses a private URL BEFORE any provider request (SSRF guard)", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(fetchBody));
    const client = new TinyFishClient({ config, fetchImpl });
    await expect(client.fetchPages({ urls: ["http://127.0.0.1:8080/admin"] })).rejects.toMatchObject({ code: "BLOCKED_URL" });
    await expect(client.fetchPages({ urls: ["http://169.254.169.254/latest/meta-data"] })).rejects.toMatchObject({ code: "BLOCKED_URL" });
    await expect(client.fetchPages({ urls: ["http://localhost/internal"] })).rejects.toMatchObject({ code: "BLOCKED_URL" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("enforces the batch limit", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(fetchBody));
    const client = new TinyFishClient({ config, fetchImpl });
    await expect(
      client.fetchPages({ urls: ["https://a.example.com", "https://b.example.com", "https://c.example.com", "https://d.example.com"] })
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("passes per-URL provider errors through and drops unusable pages", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        results: [
          { url: "https://iec.ch/61800", text: "too short", title: "stub" },
          { url: "https://example.org/notes", text: "Usable public content. ".repeat(20), title: "Notes" },
        ],
        errors: [{ url: "https://blocked.example", error: "bot_blocked" }],
      })
    );
    const client = new TinyFishClient({ config, fetchImpl, resolve: async () => ["93.184.216.34"] });
    const outcome = await client.fetchPages({ urls: ["https://iec.ch/61800", "https://example.org/notes"] });
    expect(outcome.pages).toHaveLength(1);
    expect(outcome.pages[0].title).toBe("Notes");
    expect(outcome.errors[0]).toMatchObject({ error: "bot_blocked" });
  });

  it("never includes the API key in a thrown error message", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ error: { code: "FORBIDDEN", message: API_KEY } }, { status: 403 }));
    const client = new TinyFishClient({ config, fetchImpl, resolve: async () => ["93.184.216.34"] });
    const error = await client.fetchPages({ urls: ["https://iec.ch/61800"], purpose: "x" }).catch((e: unknown) => e);
    expect((error as Error).message).not.toContain(API_KEY);
  });
});

import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker, { parseApiOrigin } from "./index.js";

/**
 * The Worker module cannot export a plain string (workerd rejects any export
 * that is not a function or an ExportedHandler), so its CSP is read out of the
 * source so the two shell code paths can still be compared.
 */
const WORKER_SOURCE = readFileSync(new URL("./index.js", import.meta.url), "utf8");
const WORKER_CSP = (() => {
  const block = /const CONTENT_SECURITY_POLICY = \[([\s\S]*?)\]\.join\("; "\);/.exec(WORKER_SOURCE);
  if (!block) throw new Error("CONTENT_SECURITY_POLICY not found in worker/index.js");
  return (block[1].match(/"[^"]*"/g) ?? []).map(part => part.slice(1, -1)).join("; ");
})();

/**
 * Regression tests for the Cloudflare gateway (worker/index.js).
 *
 * The gateway is the only component that can send a browser request, and its
 * reply will carry the SAMPRAAN session cookie, to another host. These tests
 * pin the security contract:
 *  - the destination comes exclusively from SAMPRAAN_API_ORIGIN;
 *  - only HTTPS origins are proxied (HTTP is allowed for loopback dev only);
 *  - client-supplied forwarding headers never reach the backend;
 *  - request bodies, methods, redirects, cookies and content types survive;
 *  - missing API paths never become index.html.
 */

const HTML = "<!doctype html><html><body><div id=root></div></body></html>";

function assetsStub() {
  return {
    fetch: vi.fn(async (request: Request) => {
      const { pathname } = new URL(request.url);
      if (pathname === "/" || pathname === "/index.html") {
        return new Response(HTML, {
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      }
      if (pathname.startsWith("/assets/")) {
        return new Response("console.log(1)", {
          headers: { "content-type": "text/javascript" },
        });
      }
      return new Response("not found", { status: 404 });
    }),
  };
}

function makeEnv(overrides: Record<string, unknown> = {}) {
  return { env: { ASSETS: assetsStub(), ...overrides } };
}

describe("parseApiOrigin", () => {
  it("accepts a bare HTTPS origin", () => {
    expect(parseApiOrigin("https://api.example.com")?.origin?.origin).toBe(
      "https://api.example.com"
    );
    expect(parseApiOrigin("  https://api.example.com:8443  ")?.origin?.port).toBe("8443");
    expect(parseApiOrigin("https://api.example.com/")?.origin?.host).toBe("api.example.com");
  });

  it("reports a missing configuration instead of a scheme error", () => {
    expect(parseApiOrigin(undefined).error).toBe("API_ORIGIN_NOT_CONFIGURED");
    expect(parseApiOrigin("").error).toBe("API_ORIGIN_NOT_CONFIGURED");
    expect(parseApiOrigin("   ").error).toBe("API_ORIGIN_NOT_CONFIGURED");
    expect(parseApiOrigin(123 as unknown as string).error).toBe("API_ORIGIN_NOT_CONFIGURED");
  });

  it("refuses plain HTTP for non-loopback hosts", () => {
    expect(parseApiOrigin("http://api.example.com").error).toBe("API_ORIGIN_INSECURE");
    expect(parseApiOrigin("http://10.0.0.4:3000").error).toBe("API_ORIGIN_INSECURE");
  });

  it("allows plain HTTP only for loopback development hosts", () => {
    expect(parseApiOrigin("http://127.0.0.1:5599")?.origin?.host).toBe("127.0.0.1:5599");
    expect(parseApiOrigin("http://localhost:3000")?.origin?.host).toBe("localhost:3000");
    expect(parseApiOrigin("http://[::1]:3000")?.origin?.host).toBe("[::1]:3000");
  });

  it("rejects unsafe schemes, embedded credentials, paths, queries and fragments", () => {
    for (const value of [
      "ftp://api.example.com",
      "file:///etc/passwd",
      "javascript:alert(1)",
      "data:text/html,x",
      "https://user:pass@api.example.com",
      "https://user@api.example.com",
      "https://api.example.com/base",
      "https://api.example.com?x=1",
      "https://api.example.com#frag",
      "not a url",
    ]) {
      expect(parseApiOrigin(value), value).toEqual({ error: "API_ORIGIN_INVALID" });
    }
  });
});

describe("gateway", () => {
  let upstream: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    upstream = vi.fn(async () => new Response("{}", { headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", upstream);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("fails closed with a stable code when no origin is configured", async () => {
    const { env } = makeEnv();
    const response = await worker.fetch(new Request("https://app.example.com/api/trpc/auth.me"), env as never);

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toMatchObject({ error: "API_ORIGIN_NOT_CONFIGURED" });
    expect(upstream).not.toHaveBeenCalled();
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("refuses to proxy to a plaintext non-loopback origin", async () => {
    const { env } = makeEnv({ SAMPRAAN_API_ORIGIN: "http://api.example.com" });
    const response = await worker.fetch(new Request("https://app.example.com/api/trpc"), env as never);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ error: "API_ORIGIN_INSECURE" });
    expect(upstream).not.toHaveBeenCalled();
  });

  it("proxies path and query to the configured origin only", async () => {
    const { env } = makeEnv({ SAMPRAAN_API_ORIGIN: "https://api.example.com" });
    await worker.fetch(
      new Request("https://app.example.com/api/trpc/asset.list?batch=1&input=%7B%7D"),
      env as never
    );

    const [target] = upstream.mock.calls[0] as [URL];
    expect(String(target)).toBe("https://api.example.com/api/trpc/asset.list?batch=1&input=%7B%7D");
  });

  it("cannot be redirected to another host by a protocol-relative request path", async () => {
    const { env } = makeEnv({ SAMPRAAN_API_ORIGIN: "https://api.example.com" });

    // A `//host/...` path is not API-shaped, so it never reaches the proxy at
    // all (it is handled as a navigation/asset request).
    await worker.fetch(new Request("https://app.example.com//evil.example/api/x"), env as never);
    expect(upstream).not.toHaveBeenCalled();

    // Even when a double slash appears INSIDE an API path, `new URL(path, origin)
    // would have treated it as protocol-relative and rewritten the host; the
    // gateway builds the URL by concatenation so the destination cannot move.
    await worker.fetch(new Request("https://app.example.com/api//evil.example/x"), env as never);
    const [target] = upstream.mock.calls[0] as [URL];
    expect(target.host).toBe("api.example.com");
    expect(String(target)).toBe("https://api.example.com/api//evil.example/x");
  });

  it("never trusts client-supplied forwarding headers", async () => {
    const { env } = makeEnv({ SAMPRAAN_API_ORIGIN: "https://api.example.com" });
    await worker.fetch(
      new Request("https://app.example.com/api/trpc", {
        headers: {
          "x-forwarded-for": "6.6.6.6, 7.7.7.7",
          "x-forwarded-proto": "http",
          "x-forwarded-host": "evil.example",
          "x-forwarded-port": "1234",
          forwarded: "for=6.6.6.6",
          "x-real-ip": "6.6.6.6",
          "true-client-ip": "6.6.6.6",
          "cf-connecting-ip": "203.0.113.9",
          cookie: "app_session_id=abc",
        },
      }),
      env as never
    );

    const [, init] = upstream.mock.calls[0] as [URL, RequestInit];
    const sent = new Headers(init.headers);
    expect(sent.get("x-forwarded-for")).toBe("203.0.113.9");
    expect(sent.get("x-forwarded-proto")).toBe("https");
    expect(sent.get("x-forwarded-host")).toBe("app.example.com");
    expect(sent.get("x-forwarded-port")).toBeNull();
    expect(sent.get("forwarded")).toBeNull();
    expect(sent.get("x-real-ip")).toBeNull();
    expect(sent.get("true-client-ip")).toBeNull();
    // The session cookie still reaches the backend, unchanged.
    expect(sent.get("cookie")).toBe("app_session_id=abc");
  });

  it("sends no X-Forwarded-For when the edge address is absent or malformed", async () => {
    const { env } = makeEnv({ SAMPRAAN_API_ORIGIN: "https://api.example.com" });

    await worker.fetch(new Request("https://app.example.com/api/x"), env as never);
    expect(new Headers((upstream.mock.calls[0][1] as RequestInit).headers).get("x-forwarded-for")).toBeNull();

    await worker.fetch(
      new Request("https://app.example.com/api/x", {
        headers: { "x-forwarded-for": "6.6.6.6", "cf-connecting-ip": "not-an-ip" },
      }),
      env as never
    );
    expect(new Headers((upstream.mock.calls[1][1] as RequestInit).headers).get("x-forwarded-for")).toBeNull();
  });

  it("preserves method, body and content type for POST/PUT/PATCH/DELETE and multipart", async () => {
    const { env } = makeEnv({ SAMPRAAN_API_ORIGIN: "https://api.example.com" });

    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      upstream.mockClear();
      await worker.fetch(
        new Request("https://app.example.com/api/trpc/x", {
          method,
          headers: { "content-type": "application/json" },
          body: method === "DELETE" ? undefined : JSON.stringify({ hello: method }),
        }),
        env as never
      );

      const [, init] = upstream.mock.calls[0] as [URL, RequestInit];
      expect(init.method).toBe(method);
      if (method !== "DELETE") {
        expect(await new Response(init.body as ReadableStream).text()).toBe(
          JSON.stringify({ hello: method })
        );
      } else {
        expect(init.body).toBeNull();
      }
    }

    // Multipart bodies are streamed through untouched (boundary preserved).
    upstream.mockClear();
    const form = new FormData();
    form.set("file", new Blob(["payload"], { type: "text/plain" }), "a.txt");
    await worker.fetch(new Request("https://app.example.com/api/upload", { method: "POST", body: form }), env as never);

    const [, init] = upstream.mock.calls[0] as [URL, RequestInit];
    const contentType = new Headers(init.headers).get("content-type") ?? "";
    expect(contentType).toMatch(/^multipart\/form-data; boundary=/);
    const forwardedBody = await new Response(init.body as ReadableStream).text();
    expect(forwardedBody).toContain("payload");
    expect(forwardedBody).toContain("a.txt");
  });

  it("passes redirects, Set-Cookie and content types straight through", async () => {
    upstream.mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: {
          location: "/",
          "set-cookie": "app_session_id=tok; Max-Age=3600; Path=/; HttpOnly; Secure; SameSite=Lax",
          "content-type": "text/plain",
        },
      })
    );

    const { env } = makeEnv({ SAMPRAAN_API_ORIGIN: "https://api.example.com" });
    const response = await worker.fetch(
      new Request("https://app.example.com/api/oauth/callback?code=c&state=s"),
      env as never
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/");
    expect(response.headers.get("set-cookie")).toBe(
      "app_session_id=tok; Max-Age=3600; Path=/; HttpOnly; Secure; SameSite=Lax"
    );
    expect(response.headers.get("content-type")).toBe("text/plain");
    // No cookie was rewritten or dropped by the gateway.
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect((upstream.mock.calls[0][1] as RequestInit).redirect).toBe("manual");
  });

  it("defaults API responses to no-store but honours an explicit upstream directive", async () => {
    const { env } = makeEnv({ SAMPRAAN_API_ORIGIN: "https://api.example.com" });

    let response = await worker.fetch(new Request("https://app.example.com/api/x"), env as never);
    expect(response.headers.get("cache-control")).toBe("no-store");

    upstream.mockResolvedValueOnce(
      new Response("payload", { headers: { "cache-control": "public, max-age=60, immutable" } })
    );
    response = await worker.fetch(new Request("https://app.example.com/api/x"), env as never);
    expect(response.headers.get("cache-control")).toBe("public, max-age=60, immutable");
  });

  it("routes /api/*, /health, /ready and /oauth/* to the backend", async () => {
    const { env } = makeEnv({ SAMPRAAN_API_ORIGIN: "https://api.example.com" });

    for (const path of [
      "/api/trpc/auth.me",
      "/api/oauth/callback",
      "/api",
      "/health",
      "/ready",
      "/oauth/authorize",
    ]) {
      upstream.mockClear();
      await worker.fetch(new Request(`https://app.example.com${path}`), env as never);
      expect(upstream, path).toHaveBeenCalledTimes(1);
    }
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("never turns a missing API request into index.html", async () => {
    const { env } = makeEnv({ SAMPRAAN_API_ORIGIN: "https://api.example.com" });
    upstream.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "NOT_FOUND" }), {
        status: 404,
        headers: { "content-type": "application/json" },
      })
    );

    const response = await worker.fetch(new Request("https://app.example.com/api/trpc/nope"), env as never);

    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(await response.text()).not.toContain("<div id=root>");
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("serves real assets and falls back to a hardened index.html for deep links", async () => {
    const { env } = makeEnv({ SAMPRAAN_API_ORIGIN: "https://api.example.com" });

    const asset = await worker.fetch(new Request("https://app.example.com/assets/index-abc.js"), env as never);
    expect(asset.status).toBe(200);
    expect(asset.headers.get("content-type")).toBe("text/javascript");

    const deepLink = await worker.fetch(
      new Request("https://app.example.com/compliance", {
        headers: { "if-none-match": 'W/"stale"', "if-modified-since": "Wed, 21 Oct 2015 07:28:00 GMT" },
      }),
      env as never
    );

    expect(deepLink.status).toBe(200);
    expect(await deepLink.text()).toBe(HTML);
    expect(deepLink.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(deepLink.headers.get("cache-control")).toBe("no-store");
    expect(deepLink.headers.get("x-content-type-options")).toBe("nosniff");
    expect(deepLink.headers.get("x-frame-options")).toBe("DENY");
    expect(deepLink.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(deepLink.headers.get("strict-transport-security")).toContain("max-age=31536000");

    // Conditional headers are stripped from the shell lookup so a 304 can never
    // be re-labelled as an empty 200.
    const shellRequest = env.ASSETS.fetch.mock.calls.at(-1)?.[0] as Request;
    expect(new URL(shellRequest.url).pathname).toBe("/");
    expect(shellRequest.headers.get("if-none-match")).toBeNull();
    expect(shellRequest.headers.get("if-modified-since")).toBeNull();
  });

  it("follows a clean-URL redirect when resolving the shell", async () => {
    const env = {
      SAMPRAAN_API_ORIGIN: "https://api.example.com",
      ASSETS: {
        fetch: vi.fn(async (request: Request) => {
          const { pathname } = new URL(request.url);
          if (pathname === "/") {
            return new Response(null, { status: 307, headers: { location: "/index.html" } });
          }
          if (pathname === "/index.html") {
            return new Response(HTML, { headers: { "content-type": "text/html; charset=utf-8" } });
          }
          return new Response("not found", { status: 404 });
        }),
      },
    };

    const response = await worker.fetch(new Request("https://app.example.com/compliance"), env as never);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe(HTML);
    expect(env.ASSETS.fetch).toHaveBeenCalledTimes(3);
  });

  it("rejects non-GET/HEAD navigation requests with 405 and an Allow header", async () => {
    const { env } = makeEnv({ SAMPRAAN_API_ORIGIN: "https://api.example.com" });
    const response = await worker.fetch(
      new Request("https://app.example.com/compliance", { method: "POST", body: "{}" }),
      env as never
    );

    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("GET, HEAD");
    expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  });

  it("answers 502 instead of leaking an internal error when the backend is unreachable", async () => {
    upstream.mockRejectedValueOnce(new Error("connect ECONNREFUSED 10.0.0.4:3000"));
    const { env } = makeEnv({ SAMPRAAN_API_ORIGIN: "https://api.example.com" });

    const response = await worker.fetch(new Request("https://app.example.com/api/x"), env as never);
    const body = await response.text();

    expect(response.status).toBe(502);
    expect(body).toContain("API_UNREACHABLE");
    expect(body).not.toContain("ECONNREFUSED");
    expect(body).not.toContain("10.0.0.4");
  });
});

/**
 * The shell is served by two code paths: "/" and "/index.html" come straight
 * from the asset layer (client/public/_headers), while SPA deep links are
 * generated by the Worker (CONTENT_SECURITY_POLICY). Both must expose the same
 * protection, so the two definitions are pinned together here.
 */
describe("static asset headers (client/public/_headers)", () => {
  const raw = readFileSync(new URL("../client/public/_headers", import.meta.url), "utf8");

  it("declares the same Content-Security-Policy as the Worker", () => {
    const match = /^\s*Content-Security-Policy:\s*(.+)$/m.exec(raw);
    expect(match).not.toBeNull();
    expect(match?.[1].trim()).toBe(WORKER_CSP);
    // Guard the extractor itself: an empty comparison would pass trivially.
    expect(WORKER_CSP).toContain("default-src 'self'");
    expect(WORKER_CSP).toContain("connect-src 'self'");
  });

  it("hardens every asset response and caches hashed assets immutably", () => {
    const globalBlock = raw.split(/\n\s*\n/).find(block => block.trim().startsWith("/*"));
    expect(globalBlock).toBeDefined();
    expect(globalBlock).toContain("X-Content-Type-Options: nosniff");
    expect(globalBlock).toContain("X-Frame-Options: DENY");
    expect(globalBlock).toContain("Strict-Transport-Security: max-age=31536000; includeSubDomains");
    expect(raw).toMatch(/\/assets\/\*\n\s+Cache-Control: public, max-age=31536000, immutable/);
  });

  it("ships the file into the Vite build output", () => {
    // publicDir is client/public -> the file is copied to dist/public by `vite build`.
    expect(raw.length).toBeGreaterThan(0);
  });
});

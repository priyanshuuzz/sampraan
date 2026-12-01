/**
 * SAMPRAAN Cloudflare Worker — edge frontend + same-origin API gateway.
 *
 * SAMPRAAN's backend is a long-running Node/Express + tRPC service bound to
 * MySQL, Hyperledger Besu/QBFT and Kubo/IPFS. None of that can run inside a
 * Worker, and it must not be force-fitted into one. Cloudflare therefore hosts
 * exactly one thing: the static Vite build produced by `pnpm run build`
 * (dist/public), plus a thin, origin-pinned gateway so the browser keeps
 * talking to the API on its OWN origin.
 *
 * Why the gateway: the client (client/src/main.tsx) calls `/api/trpc` with
 * `credentials: "include"` — a same-origin, cookie-bearing session. If the
 * static site were served without a gateway, every API call would resolve
 * against the Worker origin and fail. Proxying server-side keeps the session
 * cookie first-party, keeps the backend URL out of browser code, and keeps
 * database/RPC/IPFS credentials server-side where they belong.
 *
 * Configuration: SAMPRAAN_API_ORIGIN (e.g. https://api.example.com) must be set
 * as a Worker secret/variable in the Cloudflare dashboard. It must be a bare
 * HTTPS origin: no credentials, no path, no query, no fragment. Plain HTTP is
 * accepted ONLY for a loopback host, so `wrangler dev` can talk to a local
 * backend; any other non-HTTPS value is refused rather than silently used.
 * When it is absent or invalid the gateway fails closed with 503 and a stable
 * machine-readable code instead of silently returning HTML to the tRPC client.
 *
 * Routing (Cloudflare resolves static assets first; the handler runs only for
 * requests that match no asset):
 *   /api/*, /health, /ready, /oauth/*  -> proxied to SAMPRAAN_API_ORIGIN
 *   everything else (GET/HEAD)         -> index.html (SPA deep links)
 *
 * The destination is ALWAYS derived from the configured origin plus the
 * request's path and query — never from anything the client can influence.
 */

const HOP_BY_HOP_HEADERS = [
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
];

/**
 * Client-supplied routing/identity headers. They are either overwritten from a
 * trusted source or dropped outright: the backend runs with `TRUST_PROXY=1`,
 * so an attacker-controlled X-Forwarded-For would become `req.ip` and hand out
 * a fresh rate-limit bucket (or frame another client) on every request.
 */
const SPOOFABLE_FORWARD_HEADERS = [
  "forwarded",
  "x-forwarded-for",
  "x-forwarded-proto",
  "x-forwarded-host",
  "x-forwarded-port",
  "x-real-ip",
  "true-client-ip",
  "x-client-ip",
  "x-cluster-client-ip",
];

const API_PATTERNS = [/^\/api(?:\/|$)/, /^\/health$/, /^\/ready$/, /^\/oauth(?:\/|$)/];

/** Hosts for which plain HTTP is acceptable (local development only). */
const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/**
 * Content Security Policy for the SPA shell. This mirrors the policy the
 * Express server applied before the frontend moved to Cloudflare
 * (server/common/security.ts) so the deployed page does not lose protection it
 * previously had: same-origin scripts, inline styles for Tailwind/Radix, and
 * Google Fonts as the only third-party origin.
 *
 * Keep this byte-identical to the Content-Security-Policy in
 * client/public/_headers, which covers the shell when the asset layer serves it
 * directly (/ and /index.html). worker/index.test.ts asserts the two match.
 *
 * Deliberately NOT exported: workerd only accepts function/ExportedHandler
 * module exports, so a string export makes the Worker fail to start
 * ("Incorrect type for map entry").
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const IPV4_PATTERN = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const IPV6_PATTERN = /^[0-9a-fA-F:]+$/;

function isApiPath(pathname) {
  return API_PATTERNS.some(pattern => pattern.test(pathname));
}

function json(status, payload, extraHeaders) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...extraHeaders,
    },
  });
}

function misconfigured(code, message) {
  return json(503, { error: code, message });
}

/**
 * Validate SAMPRAAN_API_ORIGIN.
 *
 * Returns `{ origin }` for a usable value or `{ error }` with a stable code.
 * This is the only place a destination is chosen, and it is operator-provided:
 * no request header, query parameter or path segment can redirect traffic.
 */
export function parseApiOrigin(raw) {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return { error: "API_ORIGIN_NOT_CONFIGURED" };

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return { error: "API_ORIGIN_INVALID" };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { error: "API_ORIGIN_INVALID" };
  }
  if (parsed.protocol === "http:" && !LOOPBACK_HOSTNAMES.has(parsed.hostname)) {
    // Refuse to hand session cookies and credentials to a plaintext endpoint.
    return { error: "API_ORIGIN_INSECURE" };
  }
  if (parsed.username || parsed.password) {
    // Credentials in a Worker variable would also leak into logs and errors.
    return { error: "API_ORIGIN_INVALID" };
  }
  if ((parsed.pathname && parsed.pathname !== "/") || parsed.search || parsed.hash) {
    // A base path would be silently dropped when the upstream URL is built, so
    // reject it instead of proxying to an unexpected location.
    return { error: "API_ORIGIN_INVALID" };
  }

  return { origin: parsed };
}

/** Cloudflare's authoritative client IP, or null when it is absent/malformed. */
function trustedClientIp(request) {
  const raw = request.headers.get("cf-connecting-ip");
  if (!raw) return null;
  const value = raw.trim();
  if (!value || value.length > 45) return null;
  if (IPV4_PATTERN.test(value)) {
    return value.split(".").every(part => Number(part) <= 255) ? value : null;
  }
  if (value.includes(":") && IPV6_PATTERN.test(value)) return value;
  return null;
}

/**
 * Build the upstream URL from the validated origin and the incoming path/search.
 *
 * The path is concatenated onto `origin.origin` rather than resolved against the
 * origin as a base: `new URL("//evil.example/x", origin)` would treat the path
 * as a protocol-relative URL and rewrite the HOST. String concatenation cannot,
 * because a request pathname always begins with a single "/".
 */
function buildUpstreamUrl(origin, url) {
  return new URL(`${origin.origin}${url.pathname}${url.search}`);
}

function forwardedHeaders(request, url) {
  const headers = new Headers(request.headers);
  for (const header of HOP_BY_HOP_HEADERS) headers.delete(header);
  for (const header of SPOOFABLE_FORWARD_HEADERS) headers.delete(header);

  // Only the edge-supplied address is trusted; a browser-supplied
  // X-Forwarded-For was deleted above and is never read.
  const clientIp = trustedClientIp(request);
  if (clientIp) headers.set("x-forwarded-for", clientIp);
  headers.set("x-forwarded-proto", url.protocol.replace(":", ""));
  headers.set("x-forwarded-host", url.host);
  return headers;
}

async function proxyToBackend(request, env, url) {
  const { origin, error } = parseApiOrigin(env.SAMPRAAN_API_ORIGIN);
  if (!origin) {
    switch (error) {
      case "API_ORIGIN_NOT_CONFIGURED":
        return misconfigured(
          error,
          "This SAMPRAAN deployment has no backend origin configured. Set SAMPRAAN_API_ORIGIN to the HTTPS origin of the SAMPRAAN API service."
        );
      case "API_ORIGIN_INSECURE":
        return misconfigured(
          error,
          "SAMPRAAN_API_ORIGIN must use https:// (plain http:// is only accepted for a loopback host during local development)."
        );
      default:
        return misconfigured(
          error,
          "SAMPRAAN_API_ORIGIN must be a bare HTTPS origin such as https://api.example.com — no path, query, fragment or credentials."
        );
    }
  }

  const headers = forwardedHeaders(request, url);
  const upstreamUrl = buildUpstreamUrl(origin, url);

  const init = {
    method: request.method,
    headers,
    redirect: "manual",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    // Streamed, never buffered: Cloudflare enforces the body-size ceiling and
    // the backend enforces its own (1 MB JSON / ~29 MB upload) limits.
    init.body = request.body;
    // `duplex` is a no-op in workerd but required by Node/undici's fetch, which
    // the local verification harness runs the same handler under.
    init.duplex = "half";
  }

  let upstream;
  try {
    upstream = await fetch(upstreamUrl, init);
  } catch {
    return json(502, {
      error: "API_UNREACHABLE",
      message: "The configured SAMPRAAN backend origin could not be reached.",
    });
  }

  const responseHeaders = new Headers(upstream.headers);
  for (const header of HOP_BY_HOP_HEADERS) responseHeaders.delete(header);
  // Authenticated API payloads must never be stored by an intermediary or the
  // browser cache; respect an explicit upstream directive when present.
  if (!responseHeaders.has("cache-control")) {
    responseHeaders.set("cache-control", "no-store");
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}

function hardenedHtmlHeaders(source, url) {
  const headers = new Headers(source);
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "no-store");
  headers.set("x-content-type-options", "nosniff");
  headers.set("x-frame-options", "DENY");
  headers.set("referrer-policy", "no-referrer");
  headers.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
  headers.set("content-security-policy", CONTENT_SECURITY_POLICY);
  if (url.protocol === "https:") {
    headers.set("strict-transport-security", "max-age=31536000; includeSubDomains");
  }
  return headers;
}

async function serveSpa(request, env, url) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return json(
      405,
      { error: "METHOD_NOT_ALLOWED" },
      { allow: "GET, HEAD" }
    );
  }

  const asset = await env.ASSETS.fetch(request);
  if (asset.status !== 404) return asset;

  // Deep links (/app, /compliance, ...) belong to the client router. The shell
  // is fetched with a clean header set: replaying If-None-Match would let the
  // asset layer answer 304 (empty body), which would be re-labelled 200 here
  // and hand the browser a blank page.
  //
  // The shell is requested at "/" rather than "/index.html" because the asset
  // layer's clean-URL handling answers a direct /index.html request with a 307
  // to "/"; one redirect is followed if it is ever issued anyway.
  const shellHeaders = { accept: "text/html" };
  const shellRequest = shellUrl =>
    new Request(shellUrl, { method: request.method, headers: shellHeaders });

  let shell = await env.ASSETS.fetch(shellRequest(new URL("/", url)));
  const location = shell.headers.get("location");
  if (shell.status >= 300 && shell.status < 400 && location) {
    shell = await env.ASSETS.fetch(shellRequest(new URL(location, url)));
  }
  if (shell.status !== 200) return asset;

  return new Response(shell.body, {
    status: 200,
    statusText: "OK",
    headers: hardenedHtmlHeaders(shell.headers, url),
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (isApiPath(url.pathname)) {
      return proxyToBackend(request, env, url);
    }
    return serveSpa(request, env, url);
  },
};

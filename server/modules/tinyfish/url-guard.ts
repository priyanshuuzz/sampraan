/**
 * Public-URL guard (SSRF protection for the Fetch API).
 *
 * TinyFish Fetch already rejects private address space, but SAMPRAAN must not
 * rely on a third party for its own network boundary: every URL that can reach
 * the provider — whether it came from a search result or from any other code
 * path — is validated HERE first, and unvalidated URLs never leave the server.
 *
 * The guard is deliberately fail-closed:
 *  - only http/https
 *  - no embedded credentials, no fragments
 *  - no loopback/private/link-local/CGNAT/multicast/metadata IPv4 literals
 *  - no internal hostnames (localhost, *.local, *.internal, *.lan, …)
 *  - no IPv6 literals(1), no bare hostnames without a dot
 *  - ports restricted to 80/443 (or the scheme default)
 *  - DNS resolution must yield ONLY public addresses; a resolution failure is
 *    a rejection, never an allow
 *  - length and character bounds
 *
 * (1) Literal IPv6 URLs are refused outright: the public-research use case does
 *     not need them, and refusing them removes an entire class of range-parsing
 *     bypasses.
 */

export class BlockedUrlError extends Error {
  readonly reason: string;
  constructor(reason: string) {
    super(reason);
    this.name = "BlockedUrlError";
    this.reason = reason;
  }
}

export const MAX_URL_LENGTH = 2048;

const ALLOWED_PORTS = new Set(["", "80", "443"]);

const BLOCKED_HOST_SUFFIXES = [
  ".localhost",
  ".local",
  ".localdomain",
  ".internal",
  ".intranet",
  ".lan",
  ".home.arpa",
  ".corp",
  ".test",
  ".invalid",
  ".example",
];

const BLOCKED_HOSTS = new Set([
  "localhost",
  "metadata",
  "metadata.google.internal",
  "instance-data",
  "169.254.169.254",
]);

/** Reserved / non-public IPv4 ranges (CIDR blocks). */
const BLOCKED_V4_RANGES: { base: number; mask: number; label: string }[] = [
  { base: ipv4ToInt("0.0.0.0"), mask: 8, label: "0.0.0.0/8" },
  { base: ipv4ToInt("10.0.0.0"), mask: 8, label: "10.0.0.0/8" },
  { base: ipv4ToInt("100.64.0.0"), mask: 10, label: "100.64.0.0/10 (CGNAT)" },
  { base: ipv4ToInt("127.0.0.0"), mask: 8, label: "127.0.0.0/8 (loopback)" },
  { base: ipv4ToInt("169.254.0.0"), mask: 16, label: "169.254.0.0/16 (link-local/metadata)" },
  { base: ipv4ToInt("172.16.0.0"), mask: 12, label: "172.16.0.0/12" },
  { base: ipv4ToInt("192.0.0.0"), mask: 24, label: "192.0.0.0/24" },
  { base: ipv4ToInt("192.0.2.0"), mask: 24, label: "192.0.2.0/24 (documentation)" },
  { base: ipv4ToInt("192.168.0.0"), mask: 16, label: "192.168.0.0/16" },
  { base: ipv4ToInt("198.18.0.0"), mask: 15, label: "198.18.0.0/15 (benchmark)" },
  { base: ipv4ToInt("198.51.100.0"), mask: 24, label: "198.51.100.0/24 (documentation)" },
  { base: ipv4ToInt("203.0.113.0"), mask: 24, label: "203.0.113.0/24 (documentation)" },
  { base: ipv4ToInt("224.0.0.0"), mask: 4, label: "224.0.0.0/4 (multicast)" },
  { base: ipv4ToInt("240.0.0.0"), mask: 4, label: "240.0.0.0/4 (reserved)" },
];

function ipv4ToInt(address: string): number {
  const parts = address.split(".");
  return ((Number(parts[0]) << 24) | (Number(parts[1]) << 16) | (Number(parts[2]) << 8) | Number(parts[3])) >>> 0;
}

function parseIpv4(address: string): number | null {
  const parts = address.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    // Reject leading zeros ("010.0.0.1") — some resolvers read them as octal.
    if (part.length > 1 && part.startsWith("0")) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    value = (value << 8) | octet;
  }
  return value >>> 0;
}

/** True when an IPv4 literal belongs to reserved / non-public space. */
export function isBlockedIpv4(address: string): boolean {
  const value = parseIpv4(address);
  if (value === null) return false;
  return BLOCKED_V4_RANGES.some(range => {
    const maskBits = range.mask;
    const mask = maskBits === 0 ? 0 : (0xffffffff << (32 - maskBits)) >>> 0;
    return (value & mask) === (range.base & mask);
  });
}

/**
 * True when an IP literal (v4 or v6) is NOT a public unicast address.
 * IPv6 handling is intentionally conservative: allow only global unicast
 * 2000::/3 and refuse everything else (loopback, ULA, link-local, multicast,
 * v4-mapped, unspecified).
 */
export function isBlockedAddress(address: string): boolean {
  const normalized = address.trim().replace(/^\[|\]$/g, "").toLowerCase();
  if (normalized.includes(":")) {
    if (!/^[0-9a-f:.]+$/.test(normalized)) return true;
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("::ffff:")) return true;
    if (/^f[cd][0-9a-f]{2}:/.test(normalized)) return true; // fc00::/7 ULA
    if (/^fe[89ab][0-9a-f]:/.test(normalized)) return true; // fe80::/10 link-local
    if (/^ff[0-9a-f]{2}:/.test(normalized)) return true; // multicast
    return !/^[23][0-9a-f]{0,3}:/.test(normalized);
  }
  if (parseIpv4(normalized) !== null) return isBlockedIpv4(normalized);
  return true; // not an address literal at all — handled by hostname checks
}

/**
 * Structural validation (no DNS): scheme, credentials, host shape, port.
 * Returns the canonical URL (fragment removed) or throws BlockedUrlError.
 */
export function guardPublicUrl(rawUrl: string): URL {
  if (typeof rawUrl !== "string") throw new BlockedUrlError("URL must be a string");
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0) throw new BlockedUrlError("URL is empty");
  if (trimmed.length > MAX_URL_LENGTH) throw new BlockedUrlError("URL exceeds the maximum length");
  // Control characters / whitespace in a URL are an obfuscation vector.
  if (/[\u0000-\u0020\u007f]/.test(trimmed)) throw new BlockedUrlError("URL contains control characters");

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new BlockedUrlError("URL is not a valid absolute URL");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new BlockedUrlError(`Scheme ${parsed.protocol.replace(":", "")} is not permitted`);
  }
  if (parsed.username || parsed.password) throw new BlockedUrlError("URL must not contain credentials");
  if (!ALLOWED_PORTS.has(parsed.port)) throw new BlockedUrlError(`Port ${parsed.port} is not permitted`);

  const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (host.length === 0) throw new BlockedUrlError("URL has no hostname");
  if (BLOCKED_HOSTS.has(host)) throw new BlockedUrlError(`Host ${host} is not a public host`);
  if (BLOCKED_HOST_SUFFIXES.some(suffix => host.endsWith(suffix))) {
    throw new BlockedUrlError(`Host ${host} is an internal hostname`);
  }
  if (host.includes(":")) throw new BlockedUrlError("IPv6 literal hosts are not permitted");
  if (parseIpv4(host) !== null) {
    if (isBlockedIpv4(host)) throw new BlockedUrlError(`Host ${host} is a private or reserved address`);
  } else if (!host.includes(".")) {
    // A single-label hostname resolves through local search domains.
    throw new BlockedUrlError(`Host ${host} is a single-label hostname`);
  }

  parsed.hash = "";
  return parsed;
}

export interface GuardOptions {
  /** Injectable resolver (tests). Defaults to dns.lookup with all addresses. */
  resolve?: (hostname: string) => Promise<string[]>;
}

const defaultResolve = async (hostname: string): Promise<string[]> => {
  const dns = await import("node:dns/promises");
  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  return records.map(record => record.address);
};

/**
 * Full guard: structural checks AND DNS resolution, refusing any host that
 * resolves (even partially) into private space. Resolution failure = rejection.
 */
export async function assertPublicHttpUrl(rawUrl: string, options: GuardOptions = {}): Promise<URL> {
  const url = guardPublicUrl(rawUrl);
  const host = url.hostname.toLowerCase();
  const isLiteral = parseIpv4(host) !== null;

  // HTTPS is required except for explicitly public plain-HTTP fetches; both are
  // allowed by the provider, so both are allowed here after the checks.
  if (isLiteral) return url;

  const resolve = options.resolve ?? defaultResolve;
  let addresses: string[];
  try {
    addresses = await resolve(host);
  } catch {
    throw new BlockedUrlError(`Host ${host} could not be resolved`);
  }
  if (!addresses.length) throw new BlockedUrlError(`Host ${host} did not resolve to any address`);
  for (const address of addresses) {
    if (isBlockedAddress(address)) {
      throw new BlockedUrlError(`Host ${host} resolves to a non-public address`);
    }
  }
  return url;
}

/** Non-throwing variant used when filtering upstream search results. */
export async function isPublicHttpUrl(rawUrl: string, options: GuardOptions = {}): Promise<boolean> {
  try {
    await assertPublicHttpUrl(rawUrl, options);
    return true;
  } catch {
    return false;
  }
}

/** Canonical form used for de-duplication and storage. */
export function canonicalizePublicUrl(rawUrl: string): string {
  const url = guardPublicUrl(rawUrl);
  url.hash = "";
  // Drop a trailing slash on the root path so "/" and "" collapse.
  if (url.pathname === "/") url.pathname = "/";
  return url.toString();
}

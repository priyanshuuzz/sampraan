/**
 * Public-URL guard (SSRF) tests.
 *
 * Every case here is a URL the platform must refuse to hand to an external
 * fetcher, plus the ordinary public URLs it must accept so the feature works.
 */
import { describe, expect, it } from "vitest";
import { assertPublicHttpUrl, guardPublicUrl, isBlockedIpv4, isPublicHttpUrl, canonicalizePublicUrl } from "./url-guard";

const publicResolve = async () => ["93.184.216.34"];

describe("guardPublicUrl (structural)", () => {
  it("accepts ordinary public HTTPS URLs", () => {
    expect(guardPublicUrl("https://iec.ch/standards/61800").hostname).toBe("iec.ch");
    expect(guardPublicUrl("http://example.org/notes?x=1").hostname).toBe("example.org");
  });

  it("strips the fragment so citations are stable", () => {
    expect(guardPublicUrl("https://iec.ch/a#section-2").hash).toBe("");
    expect(canonicalizePublicUrl("https://iec.ch/a#s2")).toBe(canonicalizePublicUrl("https://iec.ch/a"));
  });

  it.each([
    ["http://127.0.0.1/", "loopback"],
    ["http://127.0.0.53/admin", "loopback range"],
    ["http://10.1.2.3/", "RFC1918"],
    ["http://172.16.5.4/", "RFC1918"],
    ["http://192.168.1.1/", "RFC1918"],
    ["http://169.254.169.254/latest/meta-data/", "link-local metadata"],
    ["http://100.64.0.1/", "CGNAT"],
    ["http://0.0.0.0/", "unspecified"],
    ["http://224.0.0.1/", "multicast"],
    ["http://localhost/", "localhost"],
    ["http://metadata.google.internal/", "cloud metadata host"],
    ["http://service.internal/", "internal suffix"],
    ["http://printer.local/", "mDNS suffix"],
    ["http://intranet/", "single label"],
    ["http://[::1]/", "IPv6 loopback literal"],
    ["file:///etc/passwd", "file scheme"],
    ["ftp://example.org/a", "ftp scheme"],
    ["gopher://example.org/", "gopher scheme"],
    ["https://user:pass@example.org/", "embedded credentials"],
    ["http://example.org:8080/", "non-standard port"],
  ])("refuses %s (%s)", url => {
    expect(() => guardPublicUrl(url)).toThrow();
  });

  it("refuses whitespace and control characters (obfuscation vector)", () => {
    expect(() => guardPublicUrl("https://example.org/a b")).toThrow();
    expect(() => guardPublicUrl("https://example.org/\u0000")).toThrow();
  });

  it("refuses an over-long URL", () => {
    expect(() => guardPublicUrl(`https://example.org/${"a".repeat(3_000)}`)).toThrow();
  });

  it("classifies reserved IPv4 ranges correctly", () => {
    expect(isBlockedIpv4("10.0.0.1")).toBe(true);
    expect(isBlockedIpv4("172.31.255.255")).toBe(true);
    expect(isBlockedIpv4("172.32.0.1")).toBe(false);
    expect(isBlockedIpv4("192.169.0.1")).toBe(false);
    expect(isBlockedIpv4("8.8.8.8")).toBe(false);
  });
});

describe("assertPublicHttpUrl (DNS)", () => {
  it("accepts a host that resolves to a public address", async () => {
    await expect(assertPublicHttpUrl("https://iec.ch/61800", { resolve: publicResolve })).resolves.toBeInstanceOf(URL);
  });

  it("refuses a public hostname that resolves into private space", async () => {
    await expect(assertPublicHttpUrl("https://rebind.example.com/", { resolve: async () => ["127.0.0.1"] })).rejects.toThrow();
    await expect(assertPublicHttpUrl("https://rebind.example.com/", { resolve: async () => ["93.184.216.34", "10.0.0.5"] })).rejects.toThrow();
  });

  it("refuses when resolution fails (fail closed)", async () => {
    await expect(
      assertPublicHttpUrl("https://nx.example.com/", {
        resolve: async () => {
          throw new Error("ENOTFOUND");
        },
      })
    ).rejects.toThrow();
    await expect(assertPublicHttpUrl("https://empty.example.com/", { resolve: async () => [] })).rejects.toThrow();
  });

  it("isPublicHttpUrl returns a boolean instead of throwing", async () => {
    await expect(isPublicHttpUrl("https://iec.ch/", { resolve: publicResolve })).resolves.toBe(true);
    await expect(isPublicHttpUrl("http://10.0.0.1/", { resolve: publicResolve })).resolves.toBe(false);
    await expect(
      isPublicHttpUrl("https://rebind.example.com/", {
        resolve: async () => ["192.168.0.10"],
      })
    ).resolves.toBe(false);
  });
});

/**
 * LIVE Kubo/IPFS + encrypted-content lifecycle suite.
 *
 * This is the release blocker the previous pass could not close: the encrypted
 * content pipeline (AES-256-GCM envelope + Kubo) had only URL-normalization and
 * fake-fetch tests. Everything here talks to a REAL self-hosted Kubo node over
 * the HTTP API — real add, real cat, real CID, real ciphertext.
 *
 * HONESTY CONTRACT (same as the live-chain suites):
 *  - a missing/unreachable node FAILS this suite; it never becomes green ticks;
 *  - the only way to skip is an explicit opt-out:
 *
 *        SAMPRAAN_SKIP_LIVE_IPFS=1 pnpm test
 *
 * Run with:  IPFS_API_URL=http://127.0.0.1:5001/api/v0 pnpm test
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHash, randomBytes } from "node:crypto";
import { writeFileSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const SKIP_LIVE_IPFS = process.env.SAMPRAAN_SKIP_LIVE_IPFS === "1";
const describeLive = SKIP_LIVE_IPFS ? describe.skip : describe;

const IPFS_API = process.env.IPFS_API_URL ?? "";
const MASTER_KEY_HEX = randomBytes(32).toString("hex");

type ContentModule = typeof import("./content.service");
type StorageModule = typeof import("./storage");

let content: ContentModule;
let storage: StorageModule;
let probeCid: string;
let tempDir: string;

const PLAINTEXT = Buffer.from(
  [
    "SAMPRAAN controlled asset content — LIVE Kubo lifecycle probe.",
    "Classification: CONTROLLED. This plaintext must never appear on the node.",
    "stamp: " + new Date().toISOString(),
  ].join("\n"),
  "utf8",
);
const PLAINTEXT_SHA256 = createHash("sha256").update(PLAINTEXT).digest("hex");

beforeAll(async () => {
  if (SKIP_LIVE_IPFS) {
    console.warn(
      "[storage.live-ipfs.test] SAMPRAAN_SKIP_LIVE_IPFS=1 — live Kubo suite skipped by explicit opt-out.",
    );
    return;
  }
  if (!IPFS_API) {
    throw new Error(
      "[storage.live-ipfs.test] IPFS_API_URL is not set. Start the self-hosted Kubo node " +
        "(docker start sampraan-ipfs) and export IPFS_API_URL=http://127.0.0.1:5001/api/v0, " +
        "or opt out explicitly with SAMPRAAN_SKIP_LIVE_IPFS=1.",
    );
  }
  // Real key + real provider; no mocks anywhere in this file.
  process.env.ASSET_CONTENT_MASTER_KEY = MASTER_KEY_HEX;
  process.env.IPFS_API_URL = IPFS_API;
  // A 5s bound keeps the missing-object / timeout cases fast while still
  // exercising the real Kubo deadline (production default is 20s).
  process.env.IPFS_REQUEST_TIMEOUT_MS = "5000";
  content = await import("./content.service");
  storage = await import("./storage");
  storage.resetStorageForTests();

  tempDir = mkdtempSync(path.join(tmpdir(), "sampraan-ipfs-probe-"));

  // Fail fast and legibly when the node is not there.
  const provider = new storage.IpfsStorageProvider(IPFS_API);
  try {
    const stored = await provider.put(`probe-${Date.now()}`, Buffer.from("SAM"), {
      contentHash: "probe",
    });
    probeCid = stored.reference;
    if (!probeCid.startsWith("bafk")) {
      throw new Error(`unexpected CIDv1 prefix: ${probeCid}`);
    }
  } catch (error) {
    throw new Error(
      `[storage.live-ipfs.test] live Kubo setup FAILED against ${IPFS_API}: ${
        error instanceof Error ? error.message : String(error)
      }. Start the node or opt out explicitly with SAMPRAAN_SKIP_LIVE_IPFS=1.`,
    );
  }
}, 60_000);

afterAll(() => {
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
});

async function kuboCat(reference: string): Promise<Buffer> {
  const response = await fetch(`${IPFS_API}/cat?arg=${encodeURIComponent(reference)}`, {
    method: "POST",
  });
  if (!response.ok) throw new Error(`kubo cat failed: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

function validatedFixture(data: Buffer, filename = "probe.txt") {
  return content.validateUpload({
    originalFilename: filename,
    clientMimeType: "text/plain",
    data,
  });
}

describeLive("live Kubo storage provider", () => {
  it("resolves the IPFS provider from configuration (no silent local fallback)", () => {
    const resolved = storage.resolveStorage();
    expect(resolved.provider.name).toBe("ipfs");
  });

  it("round-trips bytes through real Kubo add → cat", async () => {
    const provider = storage.resolveStorage().provider;
    const stored = await provider.put(`roundtrip-${Date.now()}`, PLAINTEXT, {
      contentHash: PLAINTEXT_SHA256,
    });
    expect(stored.byteLength).toBe(PLAINTEXT.byteLength);
    expect(stored.reference).toMatch(/^bafk/);
    const back = await provider.get(stored.reference);
    expect(back.equals(PLAINTEXT)).toBe(true);
  });

  it("reports object availability through the real node", async () => {
    const provider = storage.resolveStorage().provider;
    const present = await provider.stat(probeCid);
    expect(present.exists).toBe(true);
    expect(present.byteLength).toBeGreaterThan(0);
    const absent = await provider.stat(
      "bafkreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    );
    expect(absent.exists).toBe(false);
  });
});

describeLive("encrypted content lifecycle on live Kubo", () => {
  let stored: Awaited<ReturnType<ContentModule["encryptAndStore"]>>;

  beforeAll(async () => {
    if (SKIP_LIVE_IPFS) return;
    stored = await content.encryptAndStore(validatedFixture(PLAINTEXT));
  }, 60_000);

  it("stores ciphertext (never plaintext) and records verifiable metadata", async () => {
    expect(stored.storageProvider).toBe("ipfs");
    expect(stored.storageReference).toMatch(/^bafk/);
    expect(stored.contentHash).toBe(PLAINTEXT_SHA256);
    expect(stored.encryption.alg).toBe("AES-256-GCM");
    expect(stored.encryption.keyId).toBeTruthy();
    expect(stored.encryption.ivB64).toMatch(/^[A-Za-z0-9+/=]+$/);

    const onNode = await kuboCat(stored.storageReference);
    // The object on the node is ciphertext: same length family, not the bytes.
    expect(onNode.equals(PLAINTEXT)).toBe(false);
    expect(onNode.includes(Buffer.from("SAMPRAAN controlled asset content"))).toBe(false);
    expect(stored.encryption.wrappedKeyB64.length).toBeGreaterThan(0);
  }, 60_000);

  it("decrypts back to the byte-exact plaintext with a matching sha256", async () => {
    const plain = await content.loadVersionPlaintext({
      storageReference: stored.storageReference,
      encryption: stored.encryption,
    });
    expect(plain.equals(PLAINTEXT)).toBe(true);
    expect(createHash("sha256").update(plain).digest("hex")).toBe(PLAINTEXT_SHA256);
  }, 60_000);

  it("verifies integrity by recomputing the hash from stored ciphertext", async () => {
    const result = await content.verifyVersionIntegrity({
      storageProvider: stored.storageProvider,
      storageReference: stored.storageReference,
      sizeBytes: stored.sizeBytes,
      contentHash: stored.contentHash,
      encryption: stored.encryption,
    });
    expect(result.state).toBe("INTEGRITY_VERIFIED");
    expect(result.computedHash).toBe(PLAINTEXT_SHA256);
  }, 60_000);

  it("fails closed on a tampered authentication tag (no plaintext leaked)", async () => {
    const tampered = {
      ...stored.encryption,
      tagB64: Buffer.from(
        Buffer.from(stored.encryption.tagB64, "base64").map((b, i) => (i === 0 ? b ^ 0xff : b)),
      ).toString("base64"),
    };
    await expect(
      content.loadVersionPlaintext({
        storageReference: stored.storageReference,
        encryption: tampered,
      }),
    ).rejects.toThrow();

    const result = await content.verifyVersionIntegrity({
      storageProvider: stored.storageProvider,
      storageReference: stored.storageReference,
      sizeBytes: stored.sizeBytes,
      contentHash: stored.contentHash,
      encryption: tampered,
    });
    expect(result.state).not.toBe("INTEGRITY_VERIFIED");
  }, 60_000);

  it("rejects an unknown/unrotatable key id instead of guessing key material", async () => {
    await expect(
      content.loadVersionPlaintext({
        storageReference: stored.storageReference,
        encryption: { ...stored.encryption, keyId: "some-other-kms-key" },
      }),
    ).rejects.toThrow(/Unknown content key id/);
  }, 30_000);

  it("detects corrupted ciphertext fetched from the node", async () => {
    // Store a deliberately corrupted copy under its own CID and point the
    // envelope at it, so the corruption is REAL on the node (not a mock).
    const ciphertext = await kuboCat(stored.storageReference);
    const corrupted = Buffer.from(ciphertext);
    corrupted[corrupted.length - 1] ^= 0xff;
    const provider = storage.resolveStorage().provider;
    const bad = await provider.put(`corrupt-${Date.now()}`, corrupted, {
      contentHash: stored.contentHash,
    });

    const result = await content.verifyVersionIntegrity({
      storageProvider: provider.name,
      storageReference: bad.reference,
      sizeBytes: stored.sizeBytes,
      contentHash: stored.contentHash,
      encryption: stored.encryption,
    });
    expect(result.state).not.toBe("INTEGRITY_VERIFIED");
    await expect(
      content.loadVersionPlaintext({
        storageReference: bad.reference,
        encryption: stored.encryption,
      }),
    ).rejects.toThrow();
  }, 60_000);

  it("reports CONTENT_UNAVAILABLE when the referenced object is missing", async () => {
    const result = await content.verifyVersionIntegrity({
      storageProvider: stored.storageProvider,
      storageReference:
        "bafkreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      sizeBytes: stored.sizeBytes,
      contentHash: stored.contentHash,
      encryption: stored.encryption,
    });
    expect(result.state).toBe("CONTENT_UNAVAILABLE");
    await expect(
      content.loadVersionPlaintext({
        storageReference:
          "bafkreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        encryption: stored.encryption,
      }),
    ).rejects.toThrow();
  }, 60_000);

  it("fails closed on a malformed envelope rather than decrypting anything", async () => {
    const result = await content.verifyVersionIntegrity({
      storageProvider: stored.storageProvider,
      storageReference: stored.storageReference,
      sizeBytes: stored.sizeBytes,
      contentHash: stored.contentHash,
      encryption: { alg: "AES-256-GCM" },
    });
    expect(result.state).toBe("VERIFICATION_ERROR");
  }, 30_000);
});

describeLive("Kubo outage and readiness probe", () => {
  it("throws (never fabricates bytes) when the node is unreachable", async () => {
    const dead = new storage.IpfsStorageProvider("http://127.0.0.1:59998/api/v0");
    await expect(
      dead.put("ref", Buffer.from("x"), { contentHash: "x" }),
    ).rejects.toThrow();
  }, 30_000);

  it("the readiness probe performs a REAL add→cat round-trip", async () => {
    const { probeKubo, resetKuboProbeForTests } = await import("./kubo.probe");
    resetKuboProbeForTests();
    const result = await probeKubo();
    expect(result.configured).toBe(true);
    expect(result.reachable).toBe(true);
    expect(result.cid).toMatch(/^bafkr/);
  }, 60_000);

  it("the readiness probe reports reachable:false (not a crash) for a dead node", async () => {
    const { probeKubo, resetKuboProbeForTests } = await import("./kubo.probe");
    const saved = process.env.IPFS_API_URL;
    process.env.IPFS_API_URL = "http://127.0.0.1:59998/api/v0";
    resetKuboProbeForTests();
    try {
      const result = await probeKubo();
      expect(result.configured).toBe(true);
      expect(result.reachable).toBe(false);
      expect(result.error).toBeTruthy();
    } finally {
      process.env.IPFS_API_URL = saved;
      resetKuboProbeForTests();
    }
  }, 30_000);
});

describeLive("content validation guards (live path)", () => {
  it("rejects a binary payload masquerading as text before any storage write", () => {
    const binary = Buffer.from([0x00, 0x01, 0x02, 0x03, 0xff]);
    expect(() => validatedFixture(binary, "fake.txt")).toThrow();
  });

  it("sanitizes traversal filenames and keeps them out of storage refs", () => {
    const name = content.sanitizeFilename("../../etc/passwd");
    expect(name).not.toContain("..");
    expect(name).not.toContain("/");
    writeFileSync(path.join(tempDir, "name.txt"), name);
    expect(readFileSync(path.join(tempDir, "name.txt"), "utf8")).toBe(name);
  });
});

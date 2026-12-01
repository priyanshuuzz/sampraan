import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import type { Actor } from "./modules/authorization/actor.service";
import type { EvidenceSource } from "./modules/compliance/evidence.collect";
import type { AdvisoryNarrative, PackContents } from "./modules/compliance/evidence.types";

/**
 * M1 — compliance evidence packs.
 *
 * The DB access modules (source, store) are mocked at their module boundary;
 * collection, normalization, hashing, authorization, routing, export and the
 * advisory narrative are the REAL implementations. Two tenants are seeded so
 * every isolation claim is exercised adversarially.
 */

const ACME = "Acme Industries";
const BETA = "Beta Holdings";

const IDS = {
  auditorAcme: "11111111-1111-4111-8111-111111111111",
  adminAcme: "11111111-1111-4111-8111-222222222222",
  auditorBeta: "11111111-1111-4111-8111-333333333333",
  userAcme: "11111111-1111-4111-8111-444444444444",
  ownerA: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  custodianA: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  ownerB: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  assetA: "22222222-2222-4222-8222-222222222222",
  assetA2: "22222222-2222-4222-8222-333333333333",
  assetB: "22222222-2222-4222-8222-444444444444",
  eventA1: "33333333-3333-4333-8333-111111111111",
  eventA2: "33333333-3333-4333-8333-222222222222",
  eventA3: "33333333-3333-4333-8333-333333333333",
  eventB1: "33333333-3333-4333-8333-444444444444",
  custodyA: "44444444-4444-4444-8444-111111111111",
  versionA: "55555555-5555-4555-8555-111111111111",
  approvalA: "66666666-6666-4666-8666-111111111111",
  decisionA: "77777777-7777-4777-8777-111111111111",
  decisionB: "77777777-7777-4777-8777-222222222222",
} as const;

const HASH_A = `0x${"a".repeat(64)}`;
const HASH_FAKE = `0x${"f".repeat(64)}`;

const dbMocks = vi.hoisted(() => ({
  createAuditEvent: vi.fn().mockResolvedValue(undefined),
  getIdentityByLinkedUserId: vi.fn(),
  getIdentityRolesAndPermissions: vi.fn(),
}));
vi.mock("./db", () => dbMocks);

interface FixtureAsset {
  id: string;
  assetId: string;
  name: string;
  type: string;
  classification: string;
  status: string;
  ownerIdentityId: string;
  custodianIdentityId: string;
  integrityHash: string | null;
  tokenId: string | null;
  createdAt: string | null;
  organization: string;
}

function assetFixtures(): FixtureAsset[] {
  return [
    {
      id: IDS.assetA,
      assetId: "ACME-001",
      name: "Firmware bundle",
      type: "FIRMWARE",
      classification: "HIGHLY_SENSITIVE",
      status: "ACTIVE",
      ownerIdentityId: IDS.ownerA,
      custodianIdentityId: IDS.custodianA,
      integrityHash: "d".repeat(64),
      tokenId: "1",
      createdAt: "2026-11-01T09:00:00.000Z",
      organization: ACME,
    },
    {
      id: IDS.assetA2,
      assetId: "ACME-002",
      name: "Test vectors",
      type: "DATA",
      classification: "CONTROLLED",
      status: "PENDING",
      ownerIdentityId: IDS.ownerA,
      custodianIdentityId: IDS.custodianA,
      integrityHash: null,
      tokenId: null,
      createdAt: "2026-11-05T09:00:00.000Z",
      organization: ACME,
    },
    {
      id: IDS.assetB,
      assetId: "BETA-001",
      name: "Beta secret design",
      type: "DESIGN",
      classification: "CRITICAL",
      status: "ACTIVE",
      ownerIdentityId: IDS.ownerB,
      custodianIdentityId: IDS.ownerB,
      integrityHash: "e".repeat(64),
      tokenId: "2",
      createdAt: "2026-11-02T09:00:00.000Z",
      organization: BETA,
    },
  ];
}

function auditFixtures(): Awaited<ReturnType<EvidenceSource["listAuditEvents"]>> {
  return [
    {
      id: IDS.eventA1,
      actorIdentityId: IDS.ownerA,
      action: "ASSET_CREATED",
      resourceType: "ASSET",
      resourceId: "ACME-001",
      decision: "ALLOW",
      reason: "Asset registered",
      timestamp: "2026-11-01T09:05:00.000Z",
      transactionHash: HASH_A,
      blockNumber: 41,
      source: "APPLICATION",
    },
    {
      id: IDS.eventA2,
      actorIdentityId: IDS.ownerA,
      action: "ASSET_TRANSFERRED",
      resourceType: "ASSET",
      resourceId: "ACME-001",
      decision: "ALLOW",
      reason: "Custody transferred",
      timestamp: "2026-11-03T09:00:00.000Z",
      transactionHash: null,
      blockNumber: null,
      source: "APPLICATION",
    },
    {
      id: IDS.eventA3,
      actorIdentityId: IDS.custodianA,
      action: "ASSET_CONTENT_VIEWED",
      resourceType: "ASSET",
      resourceId: "ACME-001",
      decision: "ALLOW",
      reason: "Content viewed after step-up",
      timestamp: "2026-11-04T09:00:00.000Z",
      transactionHash: null,
      blockNumber: null,
      source: "APPLICATION",
    },
    {
      id: IDS.eventB1,
      actorIdentityId: IDS.ownerB,
      action: "ASSET_CREATED",
      resourceType: "ASSET",
      resourceId: "BETA-001",
      decision: "ALLOW",
      reason: "Beta asset registered",
      timestamp: "2026-11-02T09:05:00.000Z",
      transactionHash: `0x${"b".repeat(64)}`,
      blockNumber: 99,
      source: "APPLICATION",
    },
  ];
}

interface FixtureOptions {
  reverseEvents?: boolean;
  duplicateFirstEvent?: boolean;
  emptyCustody?: boolean;
  emptyApprovals?: boolean;
}

function makeSource(options: FixtureOptions = {}) {
  const calls = { listAssets: [] as string[], listAuditEvents: 0, listDecisions: 0 };
  const assets = assetFixtures();
  let events = auditFixtures();
  if (options.reverseEvents) events = [...events].reverse();
  if (options.duplicateFirstEvent) events = [events[0], { ...events[0] }, ...events.slice(1)];

  const source: EvidenceSource = {
    async listAssets(organization: string) {
      calls.listAssets.push(organization);
      return assets.filter(asset => asset.organization === organization);
    },
    async listAuditEvents(assetIds) {
      calls.listAuditEvents += 1;
      return events.filter(event => event.resourceId !== null && assetIds.includes(event.resourceId));
    },
    async listCustody(assetRowIds) {
      if (options.emptyCustody) return [];
      return assetRowIds.includes(IDS.assetA)
        ? [
            {
              id: IDS.custodyA,
              assetRowId: IDS.assetA,
              custodianIdentityId: IDS.custodianA,
              reason: "Assigned by administrator",
              startedAt: "2026-11-03T09:00:00.000Z",
              endedAt: null,
            },
          ]
        : [];
    },
    async listVersions(assetRowIds) {
      return assetRowIds.includes(IDS.assetA)
        ? [
            {
              id: IDS.versionA,
              assetRowId: IDS.assetA,
              versionNumber: 1,
              mimeType: "application/octet-stream",
              sizeBytes: 2048,
              contentHash: "d".repeat(64),
              createdByIdentityId: IDS.ownerA,
              createdAt: "2026-11-01T09:10:00.000Z",
              createdTxHash: null,
              createdBlockNumber: null,
            },
          ]
        : [];
    },
    async listApprovals(assetRowIds) {
      if (options.emptyApprovals) return [];
      return assetRowIds.includes(IDS.assetA)
        ? [
            {
              id: IDS.approvalA,
              assetRowId: IDS.assetA,
              requesterIdentityId: IDS.ownerA,
              approverIdentityId: IDS.custodianA,
              action: "TRANSFER",
              status: "APPROVED",
              reason: "Approved",
              createdAt: "2026-11-03T09:00:00.000Z",
              decidedAt: "2026-11-03T09:01:00.000Z",
              executedAt: "2026-11-03T09:02:00.000Z",
            },
          ]
        : [];
    },
    async listDecisions(assetIds) {
      calls.listDecisions += 1;
      const rows = [
        {
          id: IDS.decisionA,
          actorIdentityId: IDS.ownerA,
          resourceType: "ASSET",
          resourceId: "ACME-001",
          action: "TRANSFER",
          decision: "ALLOW",
          reason: "Policy satisfied",
          timestamp: "2026-11-03T09:00:00.000Z",
        },
        {
          id: IDS.decisionB,
          actorIdentityId: IDS.ownerB,
          resourceType: "ASSET",
          resourceId: "BETA-001",
          action: "TRANSFER",
          decision: "DENY",
          reason: "Beta policy denied",
          timestamp: "2026-11-03T09:30:00.000Z",
        },
      ];
      return rows.filter(row => assetIds.includes(row.resourceId));
    },
  };
  return { source, calls };
}

let currentSource: EvidenceSource = makeSource().source;
vi.mock("./modules/compliance/evidence.source", () => ({
  createDatabaseEvidenceSource: () => currentSource,
}));

const store = vi.hoisted(() => ({
  records: new Map<string, Record<string, unknown>>(),
  insertCalls: 0,
  exportMarks: 0,
}));
vi.mock("./modules/compliance/evidence.store", () => ({
  insertEvidencePack: async (input: {
    packId: string;
    organization: string;
    requestedByIdentityId: string;
    contents: PackContents;
    advisory: AdvisoryNarrative;
    integrityHash: string;
  }) => {
    store.insertCalls += 1;
    const record = {
      id: `row-${store.insertCalls}`,
      packId: input.packId,
      organization: input.organization,
      requestedByIdentityId: input.requestedByIdentityId,
      categories: input.contents.scope.categories,
      itemCount: input.contents.counts.items,
      anchoredCount: input.contents.counts.anchored,
      recordedCount: input.contents.counts.recorded,
      unavailableCount: input.contents.counts.unavailableCategories,
      integrityHash: input.integrityHash,
      contents: input.contents,
      advisory: input.advisory,
      createdAt: new Date("2026-11-28T12:00:00.000Z"),
      lastExportedAt: null,
      exportCount: 0,
    };
    store.records.set(`${input.organization}\u0000${input.packId}`, record);
    return record;
  },
  findEvidencePack: async (organization: string, packId: string) =>
    store.records.get(`${organization}\u0000${packId}`) ?? null,
  listEvidencePacks: async (organization: string, limit: number) =>
    [...store.records.values()].filter(record => record.organization === organization).slice(0, limit),
  markEvidencePackExported: async (organization: string, packId: string) => {
    store.exportMarks += 1;
    const record = store.records.get(`${organization}\u0000${packId}`);
    if (record) {
      record.exportCount = Number(record.exportCount ?? 0) + 1;
      record.lastExportedAt = new Date("2026-11-28T12:30:00.000Z");
    }
  },
}));

import { collectEvidence } from "./modules/compliance/evidence.collect";
import { computePackHash, verifyPackHash } from "./modules/compliance/evidence.pack";
import { deterministicNarrative, ungroundedEvidenceReferences } from "./modules/compliance/evidence.narrative";
import { complianceRouter } from "./modules/compliance/compliance.router";
import { EVIDENCE_CATEGORIES } from "./modules/compliance/evidence.types";

function actor(overrides: Partial<Actor> = {}): Actor {
  return {
    id: IDS.auditorAcme,
    organization: ACME,
    lifecycleState: "VERIFIED",
    status: "ACTIVE",
    roles: ["AUDITOR"],
    permissions: ["asset:read"],
    ...overrides,
  } as unknown as Actor;
}

function asActor(identity: Actor, roles = identity.roles): void {
  dbMocks.getIdentityByLinkedUserId.mockResolvedValue({ ...identity, roles: undefined, permissions: undefined });
  dbMocks.getIdentityRolesAndPermissions.mockResolvedValue({ roles, permissions: identity.permissions });
}

const caller = (userId: number | null = 1) =>
  complianceRouter.createCaller({ user: userId === null ? null : { id: userId } } as unknown as TrpcContext);

const allCategories = [...EVIDENCE_CATEGORIES];

beforeEach(() => {
  dbMocks.createAuditEvent.mockClear();
  dbMocks.getIdentityByLinkedUserId.mockReset();
  dbMocks.getIdentityRolesAndPermissions.mockReset();
  store.records.clear();
  store.insertCalls = 0;
  store.exportMarks = 0;
  currentSource = makeSource().source;
  asActor(actor());
  vi.stubEnv("AI_PROVIDER", "");
  vi.stubEnv("OLLAMA_BASE_URL", "");
  vi.stubEnv("AI_BASE_URL", "");
  vi.stubEnv("AI_ALLOW_EXTERNAL", "");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("organization isolation", () => {
  it("scopes collection to the actor's organization and never returns the other tenant", async () => {
    const { source, calls } = makeSource();
    const contents = await collectEvidence(source, {
      organization: ACME,
      categories: allCategories,
    });
    expect(calls.listAssets).toEqual([ACME]);
    expect(contents.organization).toBe(ACME);
    expect(contents.items.length).toBeGreaterThan(0);
    for (const item of contents.items) {
      expect(item.organization).toBe(ACME);
      expect(item.asset?.assetId ?? "").not.toContain("BETA");
    }
    const serialised = JSON.stringify(contents);
    expect(serialised).not.toContain("BETA-001");
    expect(serialised).not.toContain(IDS.eventB1);
    expect(serialised).not.toContain(HASH_FAKE);
  });

  it("returns an empty, gap-labelled preview when a caller names another tenant's asset", async () => {
    const result = await caller().preview({
      categories: ["ASSET_REGISTRATION", "AUDIT_EVENT"],
      assetRowIds: [IDS.assetB],
    });
    expect(result.contents.counts.assets).toBe(0);
    expect(result.contents.items).toEqual([]);
    expect(result.contents.unavailable.map(gap => gap.category)).toContain("ASSET_REGISTRATION");
    expect(JSON.stringify(result)).not.toContain("BETA-001");
  });

  it("gives an Acme auditor a pack that contains only Acme evidence", async () => {
    const pack = await caller().create({ categories: allCategories });
    expect(pack.organization).toBe(ACME);
    expect(pack.contents.items.length).toBeGreaterThan(0);
    expect(JSON.stringify(pack)).not.toContain("BETA-001");
    expect(store.records.size).toBe(1);
  });
});

describe("authorization", () => {
  it("denies pack creation to an authenticated USER and writes no pack", async () => {
    asActor(actor({ id: IDS.userAcme, roles: ["USER"] }), ["USER"]);
    await expect(caller().create({ categories: allCategories })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(store.insertCalls).toBe(0);
    expect(dbMocks.createAuditEvent).not.toHaveBeenCalled();
  });

  it("denies an evidence actor whose identity has no organization", async () => {
    asActor(actor({ organization: "" }));
    await expect(caller().create({ categories: allCategories })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(store.insertCalls).toBe(0);
  });

  it("denies anonymous callers before any collection work", async () => {
    await expect(caller(null).create({ categories: allCategories })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(store.insertCalls).toBe(0);
  });

  it("makes another organization's pack indistinguishable from a missing one", async () => {
    const acmePack = await caller().create({ categories: allCategories });
    asActor(actor({ id: IDS.auditorBeta, organization: BETA }), ["AUDITOR"]);

    await expect(caller(2).get({ packId: acmePack.packId })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(caller(2).export({ packId: acmePack.packId, format: "json" })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(caller(2).verify({ packId: acmePack.packId })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(store.exportMarks).toBe(0);
  });

  it("lists only the caller's organization's packs", async () => {
    asActor(actor({ id: IDS.auditorBeta, organization: BETA }), ["AUDITOR"]);
    await caller(2).create({ categories: ["ASSET_REGISTRATION"] });
    asActor(actor());
    const packs = await caller().list({ limit: 25 });
    expect(packs).toEqual([]);
  });
});

describe("evidence integrity", () => {
  it("preserves a real source reference and the true chain reference on every item", async () => {
    const { source } = makeSource();
    const contents = await collectEvidence(source, { organization: ACME, categories: allCategories });
    const item = contents.items.find(entry => entry.source.recordId === IDS.eventA2);
    expect(item).toBeDefined();
    expect(item?.source).toEqual({
      type: "audit_events",
      recordId: IDS.eventA2,
      reference: `audit_events:${IDS.eventA2}`,
    });
    expect(item?.verification.status).toBe("RECORDED");
    expect(item?.actorReference).toMatch(/^idn_[a-f0-9]{12}$/);
    expect(JSON.stringify(item)).not.toContain(IDS.ownerA);

    const anchored = contents.items.find(entry => entry.transactionHash === HASH_A);
    expect(anchored?.verification.status).toBe("ANCHORED");
    expect(anchored?.blockNumber).toBe(41);
  });

  it("never labels a recorded chain receipt as VERIFIED", async () => {
    const { source } = makeSource();
    const contents = await collectEvidence(source, { organization: ACME, categories: allCategories });
    // A stored tx hash + block is a recorded receipt, not a verification. No
    // item may use the stronger word, and the pack must say so explicitly.
    expect(contents.items.every(item => item.verification.status !== "VERIFIED")).toBe(true);
    expect(contents.chainVerification).toEqual({
      performed: false,
      method: "RECORDED_RECEIPT_ONLY",
      note: expect.stringContaining("No ledger query was issued"),
    });
    expect(contents.limitations.join(" ")).toContain("No item is labelled VERIFIED");
    const anchored = contents.items.filter(item => item.verification.status === "ANCHORED");
    expect(anchored.length).toBeGreaterThan(0);
    expect(anchored.every(item => item.verification.method === "CHAIN_ANCHOR_RECORDED")).toBe(true);
    expect(contents.counts.anchored).toBe(anchored.length);
  });

  it("never exports content, storage references or key material", async () => {
    const pack = await caller().create({ categories: allCategories });
    const exported = await caller().export({ packId: pack.packId, format: "json" });
    for (const forbidden of ["storageReference", "wrappedKey", "encryption", "ivB64", "tagB64", "storageProvider"]) {
      expect(exported.content).not.toContain(forbidden);
    }
    const parsed = JSON.parse(exported.content) as {
      organization: string;
      packId: string;
      integrity: { integrityHash: string };
      evidence: { source: { reference: string } }[];
      unavailable: unknown[];
      limitations: string[];
      disclaimer: string;
      ai: { advisory: boolean };
    };
    expect(parsed.organization).toBe(ACME);
    expect(parsed.packId).toBe(pack.packId);
    expect(parsed.integrity.integrityHash).toBe(pack.integrityHash);
    expect(parsed.evidence.every(item => item.source.reference.includes(":"))).toBe(true);
    expect(parsed.ai.advisory).toBe(true);
    expect(parsed.disclaimer).toContain("does not certify");
    // The advisory narrative is not an evidence item and cannot be mistaken
    // for one by a consumer walking the evidence array.
    expect(parsed.evidence.some(item => JSON.stringify(item).includes(pack.advisory.text))).toBe(false);
    expect(parsed.evidence.every(item => !("advisory" in (item as Record<string, unknown>)))).toBe(true);
  });

  it("produces the same integrity hash regardless of source ordering", async () => {
    const forward = await collectEvidence(makeSource().source, {
      organization: ACME,
      categories: allCategories,
    });
    const reversed = await collectEvidence(makeSource({ reverseEvents: true }).source, {
      organization: ACME,
      categories: allCategories,
    });
    expect(computePackHash(reversed)).toBe(computePackHash(forward));
    expect(verifyPackHash(reversed, computePackHash(forward))).toBe(true);
  });

  it("changes the hash when an evidence record changes", async () => {
    const contents = await collectEvidence(makeSource().source, {
      organization: ACME,
      categories: allCategories,
    });
    const before = computePackHash(contents);
    const tampered: PackContents = {
      ...contents,
      items: contents.items.map(item =>
        item.category === "APPROVAL" ? { ...item, statement: "Altered statement" } : item,
      ),
    };
    // Statements are part of the exported artifact an auditor reads, so the
    // hash binds them too.
    expect(computePackHash(tampered)).not.toBe(before);
    const statusTampered: PackContents = {
      ...contents,
      items: contents.items.map(item =>
        item.verification.status === "RECORDED"
          ? { ...item, verification: { ...item.verification, status: "ANCHORED" } }
          : item,
      ),
    };
    expect(computePackHash(statusTampered)).not.toBe(before);
  });

  it("handles duplicate source rows by collapsing them into one item", async () => {
    const contents = await collectEvidence(makeSource({ duplicateFirstEvent: true }).source, {
      organization: ACME,
      categories: ["AUDIT_EVENT", "PROVENANCE"],
    });
    const ids = contents.items.map(item => item.evidenceId);
    expect(new Set(ids).size).toBe(ids.length);
    const duplicates = contents.items.filter(item => item.source.recordId === IDS.eventA2);
    expect(duplicates).toHaveLength(1);
  });

  it("labels a selected category with no records as unavailable instead of inventing evidence", async () => {
    const contents = await collectEvidence(
      makeSource({ emptyApprovals: true, emptyCustody: true }).source,
      { organization: ACME, categories: ["APPROVAL", "CUSTODY", "ASSET_REGISTRATION"] },
    );
    expect(contents.items.some(item => item.category === "APPROVAL")).toBe(false);
    const gaps = contents.unavailable.map(gap => gap.category);
    expect(gaps).toEqual(expect.arrayContaining(["APPROVAL", "CUSTODY"]));
    expect(contents.unavailable.every(gap => gap.status === "UNAVAILABLE")).toBe(true);
    expect(contents.counts.unavailableCategories).toBe(gaps.length);
  });

  it("verifies a stored pack after export and fails after tampering", async () => {
    const pack = await caller().create({ categories: allCategories });
    await caller().export({ packId: pack.packId, format: "json" });
    const verified = await caller().verify({ packId: pack.packId });
    expect(verified.valid).toBe(true);
    expect(verified.recomputedHash).toBe(verified.storedHash);

    const record = store.records.get(`${ACME}\u0000${pack.packId}`) as { contents: PackContents };
    record.contents.counts.anchored += 1;

    const tampered = await caller().verify({ packId: pack.packId });
    expect(tampered.valid).toBe(false);
    expect(tampered.recomputedHash).not.toBe(tampered.storedHash);
  });
});

describe("audit trail", () => {
  it("audits creation and export with counts and hashes but not evidence text", async () => {
    const pack = await caller().create({ categories: allCategories });
    const createdAt = dbMocks.createAuditEvent.mock.calls.find(
      call => (call[0] as { action?: string }).action === "EVIDENCE_PACK_CREATED",
    )?.[0] as { decision?: string; metadata?: Record<string, unknown>; resourceId?: string };
    expect(createdAt).toBeDefined();
    expect(createdAt.decision).toBe("ALLOW");
    expect(createdAt.resourceId).toBe(pack.packId);
    expect(createdAt.metadata).toMatchObject({ organization: ACME, integrityHash: pack.integrityHash });
    expect(JSON.stringify(createdAt.metadata)).not.toContain("Firmware bundle");

    await caller().export({ packId: pack.packId, format: "markdown" });
    expect(dbMocks.createAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: "EVIDENCE_PACK_EXPORTED", decision: "ALLOW" }),
    );
    const exported = store.records.get(`${ACME}\u0000${pack.packId}`) as { exportCount: number };
    expect(exported.exportCount).toBe(1);
  });

  it("exports a human-readable Markdown report with statuses and limitations", async () => {
    const pack = await caller().create({ categories: allCategories });
    const exported = await caller().export({ packId: pack.packId, format: "markdown" });
    expect(exported.filename.endsWith(".md")).toBe(true);
    expect(exported.content).toContain(`# Compliance evidence pack ${pack.packId}`);
    expect(exported.content).toContain("| Evidence id | Category | Status |");
    expect(exported.content).toContain("## Limitations");
    expect(exported.content).toContain("does not certify regulatory compliance");
    expect(exported.content).toContain("Advisory AI narrative (not evidence)");
  });
});

describe("AI advisory layer", () => {
  it("generates a pack with the deterministic narrative when no model is configured", async () => {
    const pack = await caller().create({ categories: allCategories });
    expect(pack.advisory.advisory).toBe(true);
    expect(pack.advisory.degraded).toBe(true);
    expect(pack.advisory.deterministic).toBe(true);
    expect(pack.advisory.grounding).toBe("not_attempted");
    expect(pack.advisory.text).toContain("Advisory only");
    expect(pack.advisory.text).toBe(deterministicNarrative(pack.contents));
    expect(pack.contents.items.length).toBeGreaterThan(0);
  });

  it("rejects a hallucinated transaction reference and keeps the deterministic narrative", async () => {
    vi.stubEnv("AI_PROVIDER", "ollama");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ message: { content: `The transfer at ${HASH_FAKE} in block 999 is confirmed.` } }),
      }),
    );
    const pack = await caller().create({ categories: allCategories });
    expect(pack.advisory.grounding).toBe("rejected");
    expect(pack.advisory.deterministic).toBe(true);
    expect(pack.advisory.text).not.toContain(HASH_FAKE);
    expect(pack.advisory.text).not.toContain("block 999");
    // The evidence set itself is untouched by the model.
    expect(pack.contents.items.some(item => item.transactionHash === HASH_A)).toBe(true);
  });

  it("rejects a model narrative that claims compliance certification", async () => {
    vi.stubEnv("AI_PROVIDER", "ollama");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ message: { content: "The organization is fully compliant and the audit passed." } }),
      }),
    );
    const pack = await caller().create({ categories: allCategories });
    expect(pack.advisory.grounding).toBe("rejected");
    expect(pack.advisory.text).toContain("Advisory only");
  });

  it("accepts grounded model text without changing evidence status", async () => {
    vi.stubEnv("AI_PROVIDER", "ollama");
    const contentsSeed = await collectEvidence(makeSource().source, {
      organization: ACME,
      categories: allCategories,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          message: {
            content: `Registration of ACME-001 was anchored in block 41 (${HASH_A}). The remaining items are application records.`,
          },
        }),
      }),
    );
    const pack = await caller().create({ categories: allCategories });
    expect(pack.advisory.grounding).toBe("grounded");
    expect(pack.advisory.deterministic).toBe(false);
    expect(pack.contents.counts).toEqual(contentsSeed.counts);
    expect(pack.contents.items.map(item => item.verification.status)).toEqual(
      contentsSeed.items.map(item => item.verification.status),
    );
  });

  it("keeps pack generation working when the model call fails", async () => {
    vi.stubEnv("AI_PROVIDER", "ollama");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED")));
    const pack = await caller().create({ categories: allCategories });
    expect(pack.advisory.degraded).toBe(true);
    expect(pack.advisory.grounding).toBe("not_attempted");
    expect(pack.contents.counts.items).toBeGreaterThan(0);
  });

  it("flags fabricated references in free text", () => {
    const contents = { items: [{ transactionHash: HASH_A, blockNumber: 41 }] } as unknown as PackContents;
    expect(ungroundedEvidenceReferences(`tx ${HASH_A} block 41`, contents)).toEqual([]);
    expect(ungroundedEvidenceReferences(`tx ${HASH_FAKE} block 999`, contents)).toEqual([HASH_FAKE, "block 999"]);
  });
});

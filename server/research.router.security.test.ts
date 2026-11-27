/**
 * Asset Intelligence — procedure-level security + end-to-end journey tests.
 *
 * MOCKED EXTERNAL APIS: the TinyFish HTTP surface is stubbed through an injected
 * fetch, DNS is stubbed, and MySQL is replaced by the in-memory research store.
 * No live credential and no network call is involved, so this file proves the
 * SAMPRAAN-side contract only (authorization, validation, workflow, evidence) —
 * it does NOT prove the real TinyFish API works. See scripts/verify-tinyfish.mjs
 * for the live, credential-gated check.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset, Identity, User } from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";

vi.mock("./modules/blockchain/blockchain.service", () => ({
  blockchainService: {
    mode: "MOCK",
    operatorAddress: null,
    getNetworkStatus: vi.fn(async () => ({ connected: false, mode: "MOCK", network: "test", latestBlock: 0 })),
  },
  besuBlockchainService: null,
}));

vi.mock("./modules/blockchain/anchoring.service", () => ({
  anchoringService: {
    anchorIdentity: vi.fn(async () => ({ outcome: "SKIPPED" })),
    anchorAsset: vi.fn(async () => ({ outcome: "SKIPPED" })),
    anchorAssetVersion: vi.fn(async () => ({ outcome: "SKIPPED" })),
    anchorResearchBrief: vi.fn(async () => ({ outcome: "SKIPPED", reason: "contract gap" })),
  },
  deriveIdentityWallet: vi.fn(() => "0xderived"),
}));

vi.mock("./modules/did/did-auth.service", async importOriginal => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, hasValidStepUp: vi.fn(async () => false) };
});

vi.mock("./db", async importOriginal => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    getAssetById: vi.fn(),
    getIdentityById: vi.fn(),
    getIdentityByLinkedUserId: vi.fn(),
    getIdentityRolesAndPermissions: vi.fn(),
    listActiveAssetAccessGrants: vi.fn(async () => []),
    createAuditEvent: vi.fn(async (input: unknown) => input),
  };
});

vi.mock("./modules/tinyfish/research.store", async () => {
  const { createInMemoryResearchStore } = await import("./modules/tinyfish/research.test-fixtures");
  return { researchStore: createInMemoryResearchStore() };
});

// No real DNS in tests: every hostname resolves to a public address.
vi.mock("node:dns/promises", () => ({
  lookup: vi.fn(async () => [{ address: "93.184.216.34", family: 4 }]),
}));

import { appRouter } from "./routers";
import { createAuditEvent, getAssetById, getIdentityById, getIdentityByLinkedUserId, getIdentityRolesAndPermissions } from "./db";
import { researchStore } from "./modules/tinyfish/research.store";
import { resetResearchThrottle } from "./modules/tinyfish/research-throttle";
import { TinyFishClient, setTinyFishClient } from "./modules/tinyfish/tinyfish.client";
import { loadTinyFishConfig } from "./modules/tinyfish/tinyfish.config";
import { anchoringService } from "./modules/blockchain/anchoring.service";
import { jsonResponse } from "./modules/tinyfish/research.test-fixtures";

const API_KEY = "tf_test_KEY_MUST_NEVER_APPEAR_IN_A_RESPONSE";
const ORG = "Bharat Electronics Limited";

const asset: Asset = {
  id: "11111111-1111-4111-8111-111111111111",
  assetId: "BEL-FW-2026-014",
  name: "Motor Controller Design Package",
  type: "FIRMWARE",
  classification: "PUBLIC",
  description: "Confidential schematic summary — MUST NEVER LEAVE THE PLATFORM",
  ownerIdentityId: "22222222-2222-4222-8222-222222222222",
  custodianIdentityId: "22222222-2222-4222-8222-222222222222",
  integrityHash: null,
  tokenId: "1",
  status: "ACTIVE",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

const ownerIdentity = {
  id: asset.ownerIdentityId,
  linkedUserId: 10,
  displayName: "Owner",
  organization: ORG,
  status: "ACTIVE",
  did: "did:sampraan:owner",
  lifecycleState: "VERIFIED",
} as unknown as Identity;

const managerIdentity = {
  id: "33333333-3333-4333-8333-333333333333",
  linkedUserId: 1,
  displayName: "Requester Manager",
  organization: ORG,
  status: "ACTIVE",
  did: "did:sampraan:manager",
  lifecycleState: "VERIFIED",
} as unknown as Identity;

const adminIdentity = {
  id: "44444444-4444-4444-8444-444444444444",
  linkedUserId: 2,
  displayName: "Reviewer Admin",
  organization: ORG,
  status: "ACTIVE",
  did: "did:sampraan:admin",
  lifecycleState: "VERIFIED",
} as unknown as Identity;

const outsiderIdentity = {
  id: "55555555-5555-4555-8555-555555555555",
  linkedUserId: 3,
  displayName: "Other Org Manager",
  organization: "Unrelated Organization",
  status: "ACTIVE",
  did: "did:sampraan:outsider",
  lifecycleState: "VERIFIED",
} as unknown as Identity;

const user = (id: number, role: "admin" | "user" = "user"): User =>
  ({
    id,
    openId: `open-${id}`,
    name: `User ${id}`,
    email: null,
    loginMethod: null,
    role,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  }) as User;

const makeContext = (u: User | null): TrpcContext =>
  ({
    user: u,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => undefined } as unknown as TrpcContext["res"],
  }) as TrpcContext;

const searchBody = {
  query: "IEC standards motor controller",
  results: [
    { position: 1, site_name: "iec.ch", title: "IEC 61800-5-1", snippet: "Drive systems safety", url: "https://iec.ch/61800-5-1" },
    { position: 2, site_name: "example.org", title: "Motor control reference", snippet: "Design guidance", url: "https://example.org/motor-control" },
  ],
  total_results: 2,
  page: 0,
};

const pageBody = (url: string) => ({
  results: [
    {
      url,
      final_url: url,
      title: "Public reference",
      description: "Public reference page",
      published_date: "2024-05-01",
      language: "en",
      format: "markdown",
      text:
        "Industrial motor controllers are specified by the IEC 61800 series, which covers safety, electromagnetic compatibility and thermal derating requirements for adjustable speed drive systems. " +
        "Drive manufacturers document conformity with these standards before a controller is released for industrial commissioning. " +
        "Installers must verify protective earthing and short-circuit coordination against the applicable part of the series.",
    },
  ],
  errors: [],
});

function configuredClient(fetchImpl: (url: string, init?: RequestInit) => Promise<Response>) {
  return new TinyFishClient({
    config: loadTinyFishConfig({
      TINYFISH_API_KEY: API_KEY,
      TINYFISH_TIMEOUT_MS: "5000",
      TINYFISH_MAX_RETRIES: "0",
    } as unknown as NodeJS.ProcessEnv),
    fetchImpl,
    sleep: async () => undefined,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  resetResearchThrottle();
  (researchStore.requests as Map<string, unknown>).clear();
  (researchStore.sources as Map<string, unknown>).clear();
  (researchStore.briefs as Map<string, unknown>).clear();

  vi.mocked(getAssetById).mockResolvedValue(asset);
  vi.mocked(getIdentityById).mockResolvedValue(ownerIdentity);
  vi.mocked(getIdentityByLinkedUserId).mockImplementation(async (linkedUserId: number) => {
    if (linkedUserId === 1) return managerIdentity;
    if (linkedUserId === 2) return adminIdentity;
    if (linkedUserId === 3) return outsiderIdentity;
    return ownerIdentity;
  });
  vi.mocked(getIdentityRolesAndPermissions).mockImplementation(async (identityId: string) => {
    if (identityId === managerIdentity.id) return { roles: ["MANAGER"], permissions: ["asset:read", "asset:edit"] };
    if (identityId === adminIdentity.id) return { roles: ["ADMIN"], permissions: ["asset:read", "administration:manage"] };
    if (identityId === outsiderIdentity.id) return { roles: ["MANAGER"], permissions: ["asset:read", "asset:edit"] };
    return { roles: ["ADMIN"], permissions: ["asset:read", "administration:manage"] };
  });

  setTinyFishClient(configuredClient(async url => (url.includes("api.search") ? jsonResponse(searchBody) : jsonResponse(pageBody("https://iec.ch/61800-5-1")))));
});

describe("research.capabilities", () => {
  it("reports configuration without exposing the credential", async () => {
    const caller = appRouter.createCaller(makeContext(user(1)));
    const capabilities = await caller.research.capabilities();
    expect(capabilities.configured).toBe(true);
    expect(capabilities.approvals).toMatchObject({ mandatory: true, separationOfDuties: true });
    expect(JSON.stringify(capabilities)).not.toContain(API_KEY);
    expect(JSON.stringify(capabilities)).not.toContain("tf_test");
  });

  it("requires a session", async () => {
    const caller = appRouter.createCaller(makeContext(null));
    await expect(caller.research.capabilities()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

describe("research.start authorization and validation", () => {
  const question = "Which IEC standards apply to industrial motor controller design?";

  it("rejects starting research without a session", async () => {
    const caller = appRouter.createCaller(makeContext(null));
    await expect(caller.research.start({ assetId: asset.id, question })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("rejects a session with no SAMPRAAN identity", async () => {
    vi.mocked(getIdentityByLinkedUserId).mockResolvedValue(undefined as unknown as Identity);
    const caller = appRouter.createCaller(makeContext(user(9)));
    await expect(caller.research.start({ assetId: asset.id, question })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("rejects a cross-organization request", async () => {
    const caller = appRouter.createCaller(makeContext(user(3)));
    await expect(caller.research.start({ assetId: asset.id, question })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(researchStore.requests.size).toBe(0);
  });

  it("rejects an undersized question at the schema boundary", async () => {
    const caller = appRouter.createCaller(makeContext(user(1)));
    await expect(caller.research.start({ assetId: asset.id, question: "why" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("rejects a non-existent asset", async () => {
    vi.mocked(getAssetById).mockResolvedValue(undefined);
    const caller = appRouter.createCaller(makeContext(user(1)));
    await expect(caller.research.start({ assetId: "99999999-9999-4999-8999-999999999999", question })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("fails closed with a clear precondition when the provider is not configured", async () => {
    setTinyFishClient(new TinyFishClient({ config: loadTinyFishConfig({} as unknown as NodeJS.ProcessEnv) }));
    const caller = appRouter.createCaller(makeContext(user(1)));
    await expect(caller.research.start({ assetId: asset.id, question })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(researchStore.requests.size).toBe(0);
  });

  it("refuses a confidential asset before contacting the provider", async () => {
    const sensitive: Asset = { ...asset, classification: "HIGHLY_SENSITIVE" };
    vi.mocked(getAssetById).mockResolvedValue(sensitive);
    const fetchImpl = vi.fn(async () => jsonResponse(searchBody));
    setTinyFishClient(configuredClient(fetchImpl));

    const caller = appRouter.createCaller(makeContext(user(1)));
    await expect(caller.research.start({ assetId: asset.id, question })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("throttles repeated initiation attempts per identity", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(searchBody));
    setTinyFishClient(configuredClient(fetchImpl));
    const caller = appRouter.createCaller(makeContext(user(1)));

    for (let attempt = 0; attempt < 5; attempt += 1) {
      // Each attempt is either a run or a duplicate refusal; both consume budget.
      await caller.research.start({ assetId: asset.id, question }).catch(() => undefined);
    }
    await expect(caller.research.start({ assetId: asset.id, question })).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });
});

describe("Asset Intelligence end-to-end journey (mocked provider)", () => {
  const question = "Which IEC standards apply to industrial motor controller design?";

  it("start → sources → draft → approve → history", async () => {
    const securityFetch = vi.fn(async (url: string, init?: RequestInit) =>
      url.includes("api.search") ? jsonResponse(searchBody) : jsonResponse(pageBody(JSON.parse(String(init?.body)).urls[0]))
    );
    setTinyFishClient(configuredClient(securityFetch));

    // 1. Manager starts research on the asset.
    const managerCaller = appRouter.createCaller(makeContext(user(1)));
    const started = await managerCaller.research.start({ assetId: asset.id, question });
    expect(started.request.status).toBe("DRAFT_READY");
    expect(started.brief?.status).toBe("DRAFT");
    expect(started.sources.length).toBeGreaterThan(0);
    expect(started.sharedFields).toContain("assetCategory");
    // The asset's confidential description and business key never reach the provider.
    const searchUrl = String(securityFetch.mock.calls.find(call => String(call[0]).includes("api.search"))?.[0]);
    expect(decodeURIComponent(searchUrl)).not.toContain("Confidential schematic summary");
    expect(decodeURIComponent(searchUrl)).not.toContain(asset.assetId);
    // Nor does any response echo the credential.
    expect(JSON.stringify(started)).not.toContain(API_KEY);

    // 2. Status is pollable and shows the stage timeline.
    const status = await managerCaller.research.status({ requestId: started.request.id });
    expect(status.status).toBe("DRAFT_READY");
    expect(Array.isArray(status.stageTimeline)).toBe(true);
    expect((status.stageTimeline as { stage: string }[]).map(entry => entry.stage)).toContain("READY_FOR_REVIEW");

    // 3. The result exposes sources + the source-linked draft.
    const result = await managerCaller.research.result({ requestId: started.request.id });
    expect(result.sources[0]).toMatchObject({ label: "S1", domain: expect.any(String) });
    expect(result.briefs).toHaveLength(1);
    expect(result.briefs[0].status).toBe("DRAFT");
    expect(result.briefs[0].content).toContain("[S1]");
    expect(result.briefs[0].generator).toBe("EXTRACTIVE_NO_LLM");

    // 4. Source detail is retrievable by an authorized reader.
    const source = await managerCaller.research.source({ sourceId: result.sources[0].id });
    expect(source.url).toMatch(/^https:\/\//);

    // 5. The requester cannot approve their own research.
    await expect(managerCaller.research.approve({ briefId: result.briefs[0].id })).rejects.toMatchObject({ code: "FORBIDDEN" });

    // 6. A distinct authorized reviewer approves; only the hash is anchored.
    const adminCaller = appRouter.createCaller(makeContext(user(2)));
    const approved = await adminCaller.research.approve({ briefId: result.briefs[0].id, note: "Sources checked" });
    expect(approved.brief.status).toBe("APPROVED");
    expect(approved.request.status).toBe("APPROVED");
    expect(approved.brief.onChainTxHash).toBeNull(); // contract gap: honest SKIPPED
    const anchorMock = vi.mocked(anchoringService.anchorResearchBrief);
    expect(anchorMock).toHaveBeenCalledTimes(1);
    const anchorArg = anchorMock.mock.calls[0][0] as Record<string, unknown>;
    expect(Object.keys(anchorArg).sort()).toEqual(["assetKey", "briefHash", "reviewerDid"]);
    expect(JSON.stringify(anchorArg)).not.toContain("IEC 61800 series");

    // 7. History records who requested, the reviewer, status and hash.
    const history = await adminCaller.research.history({ assetId: asset.id, limit: 20 });
    expect(history.requests).toHaveLength(1);
    expect(history.requests[0]).toMatchObject({
      status: "APPROVED",
      requestedByIdentityId: managerIdentity.id,
    });
    expect(history.requests[0].brief).toMatchObject({ status: "APPROVED", reviewerIdentityId: adminIdentity.id });

    // 8. Audit evidence captured the whole lifecycle, attributed to real actors.
    const auditActions = vi.mocked(createAuditEvent).mock.calls.map(call => (call[0] as { action: string }).action);
    expect(auditActions).toEqual(
      expect.arrayContaining(["RESEARCH_REQUESTED", "RESEARCH_DRAFT_READY", "RESEARCH_BRIEF_APPROVED"])
    );
    const approvalEvent = vi
      .mocked(createAuditEvent)
      .mock.calls.map(call => call[0] as { action: string; actorIdentityId?: string | null; metadata?: Record<string, unknown> })
      .find(entry => entry.action === "RESEARCH_BRIEF_APPROVED");
    expect(approvalEvent?.actorIdentityId).toBe(adminIdentity.id);
  });

  it("isolates research results across organizations and unauthorized identities", async () => {
    const managerCaller = appRouter.createCaller(makeContext(user(1)));
    const started = await managerCaller.research.start({ assetId: asset.id, question: "Which IEC standards apply to motor controllers?" });

    // Another organization's manager is refused outright.
    const outsiderCaller = appRouter.createCaller(makeContext(user(3)));
    await expect(outsiderCaller.research.result({ requestId: started.request.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(outsiderCaller.research.status({ requestId: started.request.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(outsiderCaller.research.history({ assetId: asset.id })).rejects.toMatchObject({ code: "FORBIDDEN" });

    // A session without a SAMPRAAN identity is refused too.
    vi.mocked(getIdentityByLinkedUserId).mockResolvedValue(undefined as unknown as Identity);
    const anonymousCaller = appRouter.createCaller(makeContext(user(7)));
    await expect(anonymousCaller.research.result({ requestId: started.request.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("records a rejection and refuses to attach a rejected brief", async () => {
    const managerCaller = appRouter.createCaller(makeContext(user(1)));
    const started = await managerCaller.research.start({ assetId: asset.id, question: "Which IEC standards apply to motor controllers?" });

    const adminCaller = appRouter.createCaller(makeContext(user(2)));
    const rejected = await adminCaller.research.reject({ briefId: started.brief!.id, reason: "Sources not authoritative" });
    expect(rejected.brief.status).toBe("REJECTED");
    expect(rejected.request.status).toBe("REJECTED");

    await expect(adminCaller.research.approve({ briefId: started.brief!.id })).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

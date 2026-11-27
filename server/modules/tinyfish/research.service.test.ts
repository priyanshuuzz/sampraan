/**
 * Asset Intelligence orchestration + review workflow tests.
 *
 * Everything runs against the in-memory store and a fake provider client, so
 * these are MOCKED tests (no network, no credential). They pin the security
 * boundary: authority, organization isolation, classification gating,
 * sanitization, duplicate prevention, mandatory human approval, separation of
 * duties, hash-only anchoring and revision history.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ResearchError,
  assertResearchAccess,
  decideResearchBrief,
  editResearchBrief,
  startAssetResearch,
  type ResearchActor,
  type ResearchAsset,
  type ResearchDeps,
  type StartResearchInput,
} from "./research.service";
import { createAuditCollector, createInMemoryResearchStore } from "./research.test-fixtures";

const asset: ResearchAsset = {
  id: "11111111-1111-4111-8111-111111111111",
  assetId: "BEL-FW-2026-014",
  name: "Motor Controller Design Package",
  type: "FIRMWARE",
  classification: "PUBLIC",
  status: "ACTIVE",
  ownerIdentityId: "owner-1",
  custodianIdentityId: "custodian-1",
};

const requester: ResearchActor = {
  platformUserId: 1,
  openId: "user-1",
  platformRole: "user",
  identity: {
    id: "actor-1",
    did: "did:sampraan:actor-1",
    displayName: "Requester One",
    organization: "Bharat Electronics Limited",
    status: "ACTIVE",
    lifecycleState: "VERIFIED",
  },
  roles: ["MANAGER"],
  permissions: ["asset:read", "asset:edit"],
};

const reviewer: ResearchActor = {
  platformUserId: 2,
  openId: "user-2",
  platformRole: "user",
  identity: {
    id: "actor-2",
    did: "did:sampraan:actor-2",
    displayName: "Reviewer Two",
    organization: "Bharat Electronics Limited",
    status: "ACTIVE",
    lifecycleState: "VERIFIED",
  },
  roles: ["ADMIN"],
  permissions: ["asset:read", "administration:manage"],
};

const outsiderActor: ResearchActor = {
  platformUserId: 3,
  openId: "user-3",
  platformRole: "user",
  identity: {
    id: "actor-3",
    did: "did:sampraan:actor-3",
    displayName: "Other Org Manager",
    organization: "Different Organization Ltd",
    status: "ACTIVE",
    lifecycleState: "VERIFIED",
  },
  roles: ["MANAGER"],
  permissions: ["asset:read", "asset:edit"],
};

const question = "Which IEC standards apply to industrial motor controller design?";

const pageText =
  "The IEC 61800 series specifies adjustable speed electrical power drive systems for industrial use. " +
  "Motor controller designs must document electromagnetic compatibility limits and thermal derating. " +
  "Installers are required to verify protective earthing before commissioning any drive equipment.";

type TestDeps = Omit<ResearchDeps, "store"> & {
  store: ReturnType<typeof createInMemoryResearchStore>;
  audits: ReturnType<typeof createAuditCollector>;
  anchorCalls: unknown[];
};

function createDeps(overrides: Partial<ResearchDeps> = {}): TestDeps {
  const store = createInMemoryResearchStore();
  const audits = createAuditCollector();
  const anchorCalls: unknown[] = [];
  const deps: ResearchDeps = {
    client: {
      configured: true,
      search: vi.fn(async () => ({
        correlationId: "corr-1",
        results: [
          { position: 1, title: "IEC 61800", url: "https://iec.ch/61800", siteName: "iec.ch", snippet: "drives", publishedDate: "2024-01-01" },
          { position: 2, title: "Design notes", url: "https://example.org/notes", siteName: "example.org", snippet: "control", publishedDate: null },
        ],
      })),
      fetchPages: vi.fn(async () => ({
        correlationId: "corr-2",
        errors: [],
        pages: [
          {
            url: "https://iec.ch/61800",
            finalUrl: "https://iec.ch/61800",
            title: "IEC 61800",
            description: "Adjustable speed drive systems",
            language: "en",
            publishedDate: "2024-01-01",
            text: pageText,
            contentHash: "b".repeat(64),
          },
          {
            url: "https://example.org/notes",
            finalUrl: "https://example.org/notes",
            title: "Design notes",
            description: null,
            language: "en",
            publishedDate: null,
            text: pageText,
            contentHash: "c".repeat(64),
          },
        ],
      })),
    },
    store,
    audit: audits.audit,
    anchorBrief: vi.fn(async input => {
      anchorCalls.push(input);
      return { outcome: "SKIPPED", reason: "contract gap (test)" };
    }),
    isPublicUrl: async () => true,
    now: () => new Date("2026-02-03T04:05:06.000Z"),
    ...overrides,
  };
  return Object.assign(deps, { audits, anchorCalls });
}

const startInput = (actor: ResearchActor, overrides: Partial<StartResearchInput> = {}): StartResearchInput => ({
  actor,
  asset,
  ownerOrganization: "Bharat Electronics Limited",
  question,
  ...overrides,
});

describe("startAssetResearch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("denies a session with no SAMPRAAN identity", async () => {
    const deps = createDeps();
    await expect(
      startAssetResearch(
        startInput({ ...requester, identity: null }),
        deps
      )
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(deps.audits.actions()).toContain("RESEARCH_DENIED");
    expect(deps.store.requests.size).toBe(0);
  });

  it("denies a suspended identity and an unverified lifecycle", async () => {
    const deps = createDeps();
    await expect(
      startAssetResearch(
        startInput({ ...requester, identity: { ...requester.identity!, status: "SUSPENDED" } }),
        deps
      )
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      startAssetResearch(
        startInput({ ...requester, identity: { ...requester.identity!, lifecycleState: "PENDING" } }),
        deps
      )
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("denies a read-only AUDITOR from initiating (research is a mutation)", async () => {
    const deps = createDeps();
    const auditor: ResearchActor = { ...requester, roles: ["AUDITOR"], permissions: ["asset:read", "audit:read"] };
    await expect(startAssetResearch(startInput(auditor), deps)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(deps.client.search).not.toHaveBeenCalled();
    expect(deps.store.requests.size).toBe(0);
    expect(deps.audits.actions()).toContain("RESEARCH_DENIED");
  });

  it("denies cross-organization research and fails closed without an owner organization", async () => {
    const deps = createDeps();
    await expect(startAssetResearch(startInput(outsiderActor), deps)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      startAssetResearch(startInput(requester, { ownerOrganization: null }), deps)
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(deps.store.requests.size).toBe(0);
    expect(deps.audits.events.every(event => event.action !== "RESEARCH_REQUESTED")).toBe(true);
  });

  it("denies a confidential classification before any external call", async () => {
    const deps = createDeps();
    // Owner of a SENSITIVE asset passes the VIEW gate (no step-up probe in this
    // harness), so the CLASSIFICATION gate is what must refuse the run.
    const ownerActor: ResearchActor = { ...requester, identity: { ...requester.identity!, id: asset.ownerIdentityId } };
    await expect(
      startAssetResearch(startInput(ownerActor, { asset: { ...asset, classification: "SENSITIVE" } }), deps)
    ).rejects.toMatchObject({ code: "SANITIZATION_BLOCKED" });
    // A CRITICAL asset is refused by the VIEW gate itself — also before the provider.
    await expect(
      startAssetResearch(startInput(requester, { asset: { ...asset, classification: "CRITICAL" } }), deps)
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(deps.client.search).not.toHaveBeenCalled();
  });

  it("fails closed when the provider is not configured", async () => {
    const deps = createDeps();
    const unconfigured = { ...deps, client: { ...deps.client, configured: false } };
    await expect(startAssetResearch(startInput(requester), unconfigured)).rejects.toMatchObject({ code: "NOT_CONFIGURED" });
    expect(unconfigured.client.search).not.toHaveBeenCalled();
    expect(deps.store.requests.size).toBe(0);
  });

  it("refuses to submit a question that contains credential material", async () => {
    const deps = createDeps();
    await expect(
      startAssetResearch(startInput(requester, { question: "Look up standards with password: hunter2 please" }), deps)
    ).rejects.toMatchObject({ code: "SANITIZATION_BLOCKED" });
    expect(deps.client.search).not.toHaveBeenCalled();
    expect(deps.audits.actions()).toContain("RESEARCH_SANITIZATION_BLOCKED");
  });

  it("produces a DRAFT brief linked to the asset, with sources and no external secrets", async () => {
    const deps = createDeps();
    const result = await startAssetResearch(startInput(requester), deps);

    expect(result.request.status).toBe("DRAFT_READY");
    expect(result.request.stage).toBe("READY_FOR_REVIEW");
    expect(result.request.assetId).toBe(asset.id);
    expect(result.request.requestedByIdentityId).toBe("actor-1");
    expect(result.sources).toHaveLength(2);
    expect(result.brief?.status).toBe("DRAFT");
    expect(result.brief?.revision).toBe(1);
    expect(result.brief?.generator).toBe("EXTRACTIVE_NO_LLM");
    expect(result.brief?.content).toContain("[S1]");

    // The outgoing search query contains the research question and category but
    // never the asset identifier, DID, owner or classification.
    const searchArg = (deps.client.search as unknown as { mock: { calls: [{ query: string; purpose: string }][] } }).mock.calls[0][0];
    expect(searchArg.query).toContain("IEC standards");
    expect(searchArg.query).not.toContain("BEL-FW-2026-014");
    expect(searchArg.query).not.toContain("did:");
    expect(searchArg.query).not.toContain("PUBLIC");
    expect(result.request.sharedFields).toEqual(["assetCategory", "researchQuestion", "keywords"]);
    expect(result.request.sharedContext).not.toHaveProperty("assetTitle");

    // Audit evidence records the request and the draft-ready handoff.
    expect(deps.audits.actions()).toContain("RESEARCH_REQUESTED");
    expect(deps.audits.actions()).toContain("RESEARCH_DRAFT_READY");
    const ready = deps.audits.events.find(event => event.action === "RESEARCH_DRAFT_READY");
    expect(ready?.metadata).toMatchObject({ approvalRequired: true, generator: "EXTRACTIVE_NO_LLM" });
  });

  it("marks the run FAILED (and writes no brief) when the provider fails", async () => {
    const deps = createDeps({
      client: {
        configured: true,
        search: vi.fn(async () => {
          throw Object.assign(new Error("upstream down"), { name: "TinyFishError", code: "UPSTREAM_UNAVAILABLE", retryable: false });
        }),
        fetchPages: vi.fn(),
      } as unknown as ResearchDeps["client"],
    });
    await expect(startAssetResearch(startInput(requester), deps)).rejects.toMatchObject({ code: "PROVIDER_FAILED" });
    const [request] = Array.from(deps.store.requests.values());
    expect(request.status).toBe("FAILED");
    expect(request.failureReason).toBeTruthy();
    expect(deps.store.briefs.size).toBe(0);
    expect(deps.audits.actions()).toContain("RESEARCH_FAILED");
  });

  it("does not start a second run while one is already active", async () => {
    const deps = createDeps();
    await startAssetResearch(startInput(requester), deps);
    await expect(startAssetResearch(startInput(requester), deps)).rejects.toMatchObject({ code: "DUPLICATE" });
    expect(deps.store.requests.size).toBe(1);
  });

  it("honours the injected throttle decision", async () => {
    const deps = createDeps();
    await expect(
      startAssetResearch(startInput(requester, { throttle: { allowed: false, retryAfterMs: 60_000, reason: "too many" } }), deps)
    ).rejects.toMatchObject({ code: "RATE_LIMITED" });
    expect(deps.client.search).not.toHaveBeenCalled();
    expect(deps.audits.actions()).toContain("RESEARCH_THROTTLED");
  });
});

describe("review workflow", () => {
  const runOnce = async () => {
    const deps = createDeps();
    const result = await startAssetResearch(startInput(requester), deps);
    return { deps, result };
  };

  it("refuses self-approval (separation of duties)", async () => {
    const { deps, result } = await runOnce();
    await expect(
      decideResearchBrief(
        { actor: requester, asset, ownerOrganization: "Bharat Electronics Limited", briefId: result.brief!.id, decision: "APPROVED" },
        deps
      )
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(deps.audits.actions()).toContain("RESEARCH_REVIEW_DENIED");
  });

  it("refuses approval from an identity without a review role", async () => {
    const { deps, result } = await runOnce();
    const auditor: ResearchActor = {
      ...reviewer,
      identity: { ...reviewer.identity!, id: "actor-auditor", did: "did:sampraan:auditor" },
      roles: ["AUDITOR"],
      permissions: ["asset:read", "audit:read"],
    };
    await expect(
      decideResearchBrief(
        { actor: auditor, asset, ownerOrganization: "Bharat Electronics Limited", briefId: result.brief!.id, decision: "APPROVED" },
        deps
      )
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("refuses cross-organization review", async () => {
    const { deps, result } = await runOnce();
    await expect(
      decideResearchBrief(
        {
          actor: { ...outsiderActor, roles: ["ADMIN"], permissions: ["asset:read", "administration:manage"] },
          asset,
          ownerOrganization: "Bharat Electronics Limited",
          briefId: result.brief!.id,
          decision: "APPROVED",
        },
        deps
      )
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("approves by a distinct reviewer and anchors ONLY the hash", async () => {
    const { deps, result } = await runOnce();
    const decided = await decideResearchBrief(
      {
        actor: reviewer,
        asset,
        ownerOrganization: "Bharat Electronics Limited",
        briefId: result.brief!.id,
        decision: "APPROVED",
        note: "Sources checked",
      },
      deps
    );

    expect(decided.brief.status).toBe("APPROVED");
    expect(decided.brief.reviewerIdentityId).toBe("actor-2");
    expect(decided.request.status).toBe("APPROVED");
    expect(decided.anchor).toMatchObject({ outcome: "SKIPPED" });

    expect(deps.anchorCalls).toHaveLength(1);
    const anchorArg = deps.anchorCalls[0] as Record<string, unknown>;
    expect(Object.keys(anchorArg).sort()).toEqual(["assetKey", "briefHash", "reviewerDid"]);
    expect(String(anchorArg.briefHash)).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(anchorArg)).not.toContain("IEC 61800 series");

    const approved = deps.audits.events.find(event => event.action === "RESEARCH_BRIEF_APPROVED");
    expect(approved?.metadata).toMatchObject({ briefHash: result.brief!.briefHash, reviewerDid: "did:sampraan:actor-2" });
  });

  it("cannot approve the same draft twice", async () => {
    const { deps, result } = await runOnce();
    await decideResearchBrief(
      { actor: reviewer, asset, ownerOrganization: "Bharat Electronics Limited", briefId: result.brief!.id, decision: "APPROVED" },
      deps
    );
    await expect(
      decideResearchBrief(
        { actor: reviewer, asset, ownerOrganization: "Bharat Electronics Limited", briefId: result.brief!.id, decision: "APPROVED" },
        deps
      )
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("rejects a draft with a recorded reason", async () => {
    const { deps, result } = await runOnce();
    const decided = await decideResearchBrief(
      {
        actor: reviewer,
        asset,
        ownerOrganization: "Bharat Electronics Limited",
        briefId: result.brief!.id,
        decision: "REJECTED",
        note: "Sources are not authoritative",
      },
      deps
    );
    expect(decided.brief.status).toBe("REJECTED");
    expect(decided.brief.reviewNote).toBe("Sources are not authoritative");
    expect(decided.request.status).toBe("REJECTED");
    expect(decided.anchor).toBeNull();
    expect(deps.anchorCalls).toHaveLength(0);
    expect(deps.audits.actions()).toContain("RESEARCH_BRIEF_REJECTED");
  });

  it("editing a draft creates a new revision and supersedes the previous one", async () => {
    const { deps, result } = await runOnce();
    const edited = await editResearchBrief(
      { actor: requester, asset, briefId: result.brief!.id, content: "HUMAN-EDITED DRAFT\n\nReviewed excerpt with corrected citation [S1]." },
      deps
    );
    expect(edited.revision).toBe(2);
    expect(edited.generator).toBe("HUMAN_EDITED_DRAFT");
    expect(edited.briefHash).not.toBe(result.brief!.briefHash);
    expect(deps.store.briefs.get(result.brief!.id)?.status).toBe("SUPERSEDED");
    expect(deps.store.briefs.get(result.brief!.id)?.supersededById).toBe(edited.id);
    expect(deps.audits.actions()).toContain("RESEARCH_BRIEF_EDITED");
  });

  it("an approved brief can no longer be edited", async () => {
    const { deps, result } = await runOnce();
    await decideResearchBrief(
      { actor: reviewer, asset, ownerOrganization: "Bharat Electronics Limited", briefId: result.brief!.id, decision: "APPROVED" },
      deps
    );
    await expect(
      editResearchBrief({ actor: requester, asset, briefId: result.brief!.id, content: "tampering with approved content" }, deps)
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("assertResearchAccess (tenant isolation)", () => {
  it("allows the owning organization and refuses another organization", async () => {
    const deps = createDeps();
    await expect(assertResearchAccess(requester, asset, "Bharat Electronics Limited", deps)).resolves.toBeUndefined();
    await expect(assertResearchAccess(outsiderActor, asset, "Bharat Electronics Limited", deps)).rejects.toBeInstanceOf(ResearchError);
    await expect(assertResearchAccess(requester, asset, null, deps)).rejects.toBeInstanceOf(ResearchError);
  });

  it("refuses an unregistered session", async () => {
    const deps = createDeps();
    await expect(assertResearchAccess({ ...requester, identity: null }, asset, "Bharat Electronics Limited", deps)).rejects.toBeInstanceOf(ResearchError);
  });
});

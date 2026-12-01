import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import type { Actor } from "./modules/authorization/actor.service";
import type { TrpcContext } from "./_core/context";
import type { AssetProvenance } from "./modules/provenance/provenance.service";

/**
 * AI layer — provider independence, egress control, tool authorization and
 * grounded provenance. The DB and provenance read model are mocked; the rules
 * exercised here are implementation contracts, not UI behaviour.
 */

const dbMocks = vi.hoisted(() => ({
  createAuditEvent: vi.fn().mockResolvedValue(undefined),
  getAssetById: vi.fn(),
  getIdentityByLinkedUserId: vi.fn(),
  getIdentityById: vi.fn(),
  getIdentityRolesAndPermissions: vi.fn(),
}));
vi.mock("./db", () => dbMocks);

const provenanceMocks = vi.hoisted(() => ({ buildAssetProvenance: vi.fn() }));
vi.mock("./modules/provenance/provenance.service", () => provenanceMocks);

import { DeterministicProvider, OllamaProvider, OpenAiCompatibleProvider } from "./modules/ai/providers";
import { activeProvider, aiStatus } from "./modules/ai/gateway";
import { AGENT_TOOLS, invokeAgentTool, type AgentToolDefinition } from "./modules/ai/tool-gateway";
import {
  canExplainProvenance,
  explainProvenance,
  ungroundedReferences,
} from "./modules/ai/provenance-intelligence";
import { aiRouter } from "./modules/ai/ai.router";

const HASH_A = `0x${"a".repeat(64)}`;
const HASH_FAKE = `0x${"b".repeat(64)}`;

function actor(overrides: Partial<Actor> = {}): Actor {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    organization: "Acme",
    lifecycleState: "VERIFIED",
    status: "ACTIVE",
    roles: ["USER"],
    permissions: ["asset:read"],
    ...overrides,
  } as unknown as Actor;
}

function provenanceFixture(): AssetProvenance {
  return {
    asset: {
      id: "22222222-2222-4222-8222-222222222222",
      assetId: "DEV-FIRMWARE-001",
      name: "Firmware bundle",
      type: "FIRMWARE",
      classification: "HIGHLY_SENSITIVE",
      status: "ACTIVE",
      tokenId: "1",
    },
    creator: null,
    creatorWalletAddress: null,
    currentCustodian: null,
    previousCustodians: [],
    mint: { transactionHash: HASH_A, blockNumber: 41, timestamp: "2026-11-01T10:00:00.000Z" },
    transfers: [],
    history: [
      {
        kind: "MINT",
        timestamp: "2026-11-01T10:00:00.000Z",
        actorIdentityId: null,
        actorDid: null,
        transactionHash: HASH_A,
        blockNumber: 41,
        decision: "ALLOW",
        reason: "registered",
        source: "CHAIN",
      },
      {
        kind: "EVENT",
        timestamp: "2026-11-02T10:00:00.000Z",
        actorIdentityId: null,
        actorDid: null,
        transactionHash: null,
        blockNumber: null,
        decision: "ALLOW",
        reason: "viewed",
        source: "APPLICATION",
      },
    ],
    onChain: null,
  };
}

beforeEach(() => {
  dbMocks.createAuditEvent.mockClear();
  provenanceMocks.buildAssetProvenance.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("provider independence", () => {
  it("routes to the deterministic provider when nothing is configured", () => {
    vi.stubEnv("AI_PROVIDER", "");
    vi.stubEnv("OLLAMA_BASE_URL", "");
    vi.stubEnv("AI_BASE_URL", "");
    expect(activeProvider().id).toBe("deterministic");
    expect(aiStatus().modelAvailable).toBe(false);
  });

  it("always exposes a working deterministic completion", async () => {
    const result = await new DeterministicProvider().complete({
      messages: [{ role: "user", content: "- fact one\n- fact two" }],
    });
    expect(result.degraded).toBe(true);
    expect(result.text).toContain("fact one");
  });

  it("maps a hung Ollama request to AI_TIMEOUT without echoing the API path", async () => {
    vi.stubEnv("AI_PROVIDER", "ollama");
    const timeout = Object.assign(new Error("aborted"), { name: "TimeoutError" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(timeout));
    const provider = new OllamaProvider();
    expect(provider.isConfigured()).toBe(true);
    const error = await provider
      .complete({ messages: [{ role: "user", content: "hi" }], timeoutMs: 10 })
      .catch((caught: unknown) => caught as { code?: string; message?: string });
    expect(error).toMatchObject({ code: "AI_TIMEOUT" });
    expect(String(error.message)).not.toContain("/api/chat");
  });

  it("refuses an external model host unless egress is explicitly allowed", async () => {
    vi.stubEnv("AI_BASE_URL", "https://models.example.com/v1");
    vi.stubEnv("AI_MODEL", "some-model");
    vi.stubEnv("AI_ALLOW_EXTERNAL", "");
    const provider = new OpenAiCompatibleProvider();
    expect(provider.isConfigured()).toBe(false);
    await expect(provider.complete({ messages: [{ role: "user", content: "hi" }] })).rejects.toMatchObject({
      code: "AI_EXTERNAL_NOT_ALLOWED",
    });
  });

  it("accepts a loopback OpenAI-compatible endpoint without the egress switch", () => {
    vi.stubEnv("AI_BASE_URL", "http://127.0.0.1:8000/v1");
    vi.stubEnv("AI_MODEL", "local-model");
    vi.stubEnv("AI_ALLOW_EXTERNAL", "");
    expect(new OpenAiCompatibleProvider().isConfigured()).toBe(true);
  });
});

describe("agent tool gateway", () => {
  const customTool = (overrides: Partial<AgentToolDefinition> = {}): AgentToolDefinition => ({
    id: "test.read",
    purpose: "test",
    requiredPermission: "asset:read",
    riskLevel: "LOW",
    timeoutMs: 50,
    requiresHumanApproval: false,
    inputSchema: z.object({ assetRowId: z.string().uuid() }).strict(),
    execute: vi.fn().mockResolvedValue({ ok: true }),
    ...overrides,
  });

  it("contains only read-only tools — no shell, SQL, signer or network tool", () => {
    expect(AGENT_TOOLS.length).toBeGreaterThan(0);
    for (const tool of AGENT_TOOLS) {
      expect(tool.riskLevel).toBe("LOW");
      expect(tool.id).not.toMatch(/shell|exec|sql|wallet|sign|http|fetch/i);
    }
  });

  it("denies an unknown tool and audits the DENY", async () => {
    await expect(invokeAgentTool({ actor: actor(), toolId: "shell.exec", input: {} })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(dbMocks.createAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: "AI_TOOL_INVOKED", decision: "DENY" }),
    );
  });

  it("denies a tool the actor lacks permission for, without running it", async () => {
    const tool = customTool();
    await expect(
      invokeAgentTool({
        actor: actor({ permissions: [] }),
        toolId: tool.id,
        input: { assetRowId: provenanceFixture().asset.id },
        registry: [tool],
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(tool.execute).not.toHaveBeenCalled();
  });

  it("requires human approval for tools flagged as such", async () => {
    const tool = customTool({ requiresHumanApproval: true });
    await expect(
      invokeAgentTool({
        actor: actor({ roles: ["ADMIN"] }),
        toolId: tool.id,
        input: { assetRowId: provenanceFixture().asset.id },
        registry: [tool],
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(tool.execute).not.toHaveBeenCalled();
  });

  it("rejects unknown fields before execution (no prompt-driven argument injection)", async () => {
    const tool = customTool();
    await expect(
      invokeAgentTool({
        actor: actor(),
        toolId: tool.id,
        input: { assetRowId: provenanceFixture().asset.id, sql: "DROP TABLE assets" },
        registry: [tool],
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(tool.execute).not.toHaveBeenCalled();
  });

  it("times out a slow tool instead of hanging the request", async () => {
    const tool = customTool({
      timeoutMs: 5,
      execute: vi.fn().mockImplementation(() => new Promise(resolve => setTimeout(resolve, 50))),
    });
    await expect(
      invokeAgentTool({
        actor: actor(),
        toolId: tool.id,
        input: { assetRowId: provenanceFixture().asset.id },
        registry: [tool],
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });

  it("executes an authorized tool and audits the ALLOW without the payload", async () => {
    const tool = customTool();
    await expect(
      invokeAgentTool({
        actor: actor(),
        toolId: tool.id,
        input: { assetRowId: provenanceFixture().asset.id },
        registry: [tool],
      }),
    ).resolves.toEqual({ ok: true });
    const entry = dbMocks.createAuditEvent.mock.calls.at(-1)?.[0] as {
      metadata?: Record<string, unknown>;
    };
    expect(entry).toMatchObject({ action: "AI_TOOL_INVOKED", decision: "ALLOW" });
    expect(JSON.stringify(entry.metadata)).not.toContain(provenanceFixture().asset.id);
  });
});

describe("provenance intelligence grounding", () => {
  it("flags model text that cites evidence we do not have", () => {
    const facts = [
      { ref: "chain:registration", kind: "REGISTRATION" as const, timestamp: null, transactionHash: HASH_A, blockNumber: 41, statement: "" },
    ];
    expect(ungroundedReferences(`Anchored at ${HASH_A} in block 41.`, facts)).toEqual([]);
    expect(ungroundedReferences(`Transferred at ${HASH_FAKE} in block 999.`, facts)).toEqual([HASH_FAKE, "block 999"]);
  });

  it("returns a deterministic, evidence-only summary when no model exists", async () => {
    vi.stubEnv("AI_PROVIDER", "");
    provenanceMocks.buildAssetProvenance.mockResolvedValue(provenanceFixture());
    const explanation = await explainProvenance({ assetRowId: provenanceFixture().asset.id, actor: actor() });
    expect(explanation?.model.grounding).toBe("not_attempted");
    expect(explanation?.model.degraded).toBe(true);
    expect(explanation?.summary).toContain("1 with a transaction hash and 1 application-only");
    expect(explanation?.evidence.transactionHashes).toEqual([HASH_A]);
  });

  it("rejects a hallucinated transaction hash and falls back to the deterministic summary", async () => {
    vi.stubEnv("AI_PROVIDER", "ollama");
    provenanceMocks.buildAssetProvenance.mockResolvedValue(provenanceFixture());
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ message: { content: `Moved in block 999 at ${HASH_FAKE}.` } }),
      }),
    );
    const explanation = await explainProvenance({ assetRowId: provenanceFixture().asset.id, actor: actor() });
    expect(explanation?.model.grounding).toBe("rejected");
    expect(explanation?.summary).not.toContain(HASH_FAKE);
    expect(explanation?.summary).not.toContain("block 999");
  });

  it("accepts grounded model text", async () => {
    vi.stubEnv("AI_PROVIDER", "ollama");
    provenanceMocks.buildAssetProvenance.mockResolvedValue(provenanceFixture());
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ message: { content: `Registered in block 41 (${HASH_A}).` } }),
      }),
    );
    const explanation = await explainProvenance({ assetRowId: provenanceFixture().asset.id, actor: actor() });
    expect(explanation?.model.grounding).toBe("verified");
    expect(explanation?.summary).toContain("block 41");
  });

  it("lets owner, custodian and auditor read; denies an unrelated user", () => {
    const subject = { ownerIdentityId: "owner", custodianIdentityId: null };
    expect(canExplainProvenance(actor({ id: "owner" }), subject)).toBe(true);
    expect(canExplainProvenance(actor({ roles: ["AUDITOR"] }), subject)).toBe(true);
    expect(canExplainProvenance(actor({ id: "stranger" }), subject)).toBe(false);
  });
});

describe("ai router", () => {
  const caller = (user: { id: number } | null) =>
    aiRouter.createCaller({ user } as unknown as TrpcContext);

  it("rejects anonymous callers before any model or DB work", async () => {
    await expect(caller(null).status()).rejects.toBeInstanceOf(TRPCError);
  });

  it("denies provenance explanations for an unrelated actor and audits it", async () => {
    // SEC-05: the tenant guard resolves visibility by OWNER/CUSTODIAN identity
    // organization. This actor is in the SAME organization as the owner, so the
    // tenant gate passes and the ordinary role gate is what must deny.
    dbMocks.getIdentityById.mockImplementation(async (id: string | null) =>
      id ? { id, organization: "Acme" } : null,
    );
    dbMocks.getIdentityByLinkedUserId.mockResolvedValue({ ...actor(), id: "stranger" });
    dbMocks.getIdentityRolesAndPermissions.mockResolvedValue({ roles: ["USER"], permissions: ["asset:read"] });
    dbMocks.getAssetById.mockResolvedValue({
      id: provenanceFixture().asset.id,
      assetId: provenanceFixture().asset.assetId,
      ownerIdentityId: "owner",
      custodianIdentityId: null,
    });
    await expect(
      caller({ id: 1 }).provenanceExplain({ assetId: provenanceFixture().asset.id }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(dbMocks.createAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: "AI_PROVENANCE_EXPLAINED", decision: "DENY" }),
    );
    expect(provenanceMocks.buildAssetProvenance).not.toHaveBeenCalled();
  });
});


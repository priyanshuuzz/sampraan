import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset, Identity, User } from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";

/**
 * SEC-05 (P0) regression: AI provenance explanations are tenant-scoped.
 *
 * `canExplainProvenance` grants ADMIN and any AUDITOR access to any asset so an
 * organization-wide auditor can review its own tenant. The rule was applied
 * WITHOUT an organization check, so an Organization B auditor could pass an
 * Organization A asset row id to `ai.provenanceExplain` and receive the
 * custodian of record, the full indexed history and every transaction hash —
 * confidential provenance, disclosed across tenants, with a FORBIDDEN/NOT_FOUND
 * difference that also acted as an existence oracle.
 */

const ORG_A = "ORG ALPHA";
const ORG_B = "ORG BETA";

const ownerA = "aaaaaaaa-1111-4111-8111-111111111111";
const custodianA = "aaaaaaaa-2222-4222-8222-222222222222";
const ownerB = "bbbbbbbb-1111-4111-8111-111111111111";
const custodianB = "bbbbbbbb-2222-4222-8222-222222222222";

const assetA: Asset = {
  id: "11111111-1111-4111-8111-111111111111",
  assetId: "ASSET-ALPHA-1",
  name: "Alpha asset",
  type: "DOCUMENT",
  classification: "CONTROLLED",
  description: null,
  ownerIdentityId: ownerA,
  custodianIdentityId: custodianA,
  integrityHash: null,
  tokenId: null,
  status: "ACTIVE",
  createdAt: new Date(),
  updatedAt: new Date(),
} as Asset;

const assetB: Asset = {
  ...assetA,
  id: "22222222-2222-4222-8222-222222222222",
  assetId: "ASSET-BETA-1",
  ownerIdentityId: ownerB,
  custodianIdentityId: custodianB,
} as Asset;

function identity(id: string, organization: string, linkedUserId: number | null = null): Identity {
  return {
    id,
    linkedUserId,
    displayName: id,
    organization,
    status: "ACTIVE",
    lifecycleState: "VERIFIED",
    did: `did:sampraan:${id.replace(/[^a-z0-9]/gi, "")}`,
    createdAt: new Date(),
    updatedAt: new Date(),
    revokedAt: null,
  } as Identity;
}

const auditorBIdentity = identity("bbbbbbbb-9999-4999-8999-999999999999", ORG_B, 2);

const mocks = vi.hoisted(() => ({
  getAssetById: vi.fn(),
  getIdentityById: vi.fn(),
  getIdentityByLinkedUserId: vi.fn(),
  getIdentityRolesAndPermissions: vi.fn(),
  createAuditEvent: vi.fn(),
  explainProvenance: vi.fn(),
}));

vi.mock("./db", async importOriginal => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, ...mocks };
});

vi.mock("./modules/ai/provenance-intelligence", async importOriginal => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, explainProvenance: mocks.explainProvenance };
});

vi.mock("./modules/security-intelligence/intelligence.service", () => ({
  recordIntelligenceScanEvidence: vi.fn(),
  scheduleIntelligenceScan: vi.fn(),
  securityIntelligenceService: { scan: vi.fn(async () => ({ created: 0 })) },
}));

vi.mock("./modules/blockchain/blockchain.service", () => ({
  blockchainService: {
    mode: "MOCK",
    operatorAddress: null,
    getNetworkStatus: vi.fn(async () => ({ connected: false, mode: "MOCK", latestBlock: 0 })),
  },
  besuBlockchainService: null,
}));

vi.mock("./modules/blockchain/anchoring.service", () => ({
  anchoringService: { anchorAsset: vi.fn(async () => null) },
  deriveIdentityWallet: vi.fn(() => "0xderived"),
}));

import { appRouter } from "./routers";

function makeContext(user: User | null): TrpcContext {
  return {
    user,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => undefined } as unknown as TrpcContext["res"],
  };
}

function userFor(id: number, role: "user" | "admin" = "user"): User {
  return {
    id,
    openId: `open-${id}`,
    name: `User ${id}`,
    email: null,
    loginMethod: null,
    role,
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  } as User;
}

const caller = (user: User | null) => appRouter.createCaller(makeContext(user));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getIdentityByLinkedUserId.mockImplementation(async (userId: number) =>
    userId === 2 ? auditorBIdentity : undefined,
  );
  mocks.getIdentityById.mockImplementation(async (id: string) => {
    if (id === ownerA) return identity(ownerA, ORG_A);
    if (id === custodianA) return identity(custodianA, ORG_A);
    if (id === ownerB) return identity(ownerB, ORG_B);
    if (id === custodianB) return identity(custodianB, ORG_B);
    return undefined;
  });
  mocks.getAssetById.mockImplementation(async (id: string) =>
    [assetA, assetB].find(asset => asset.id === id),
  );
  // The actor IS a real AUDITOR — the exact role the leak relied on.
  mocks.getIdentityRolesAndPermissions.mockResolvedValue({
    roles: ["AUDITOR"],
    permissions: ["identity:read", "asset:read", "audit:read"],
  });
  mocks.createAuditEvent.mockResolvedValue(undefined);
  mocks.explainProvenance.mockResolvedValue({
    asset: { assetId: "LEAKED" },
    facts: ["leaked custodian", "leaked tx hash"],
    model: { providerId: "deterministic", model: "none", degraded: true, grounding: "not_attempted" },
    evidence: { transactionHashes: ["0xdeadbeef"] },
  });
});

describe("SEC-05 cross-organization AI provenance isolation", () => {
  it("denies an auditor of another organization the provenance explanation", async () => {
    // The session identity belongs to ORG B; assetA belongs to ORG A.
    await expect(
      caller(userFor(2)).ai.provenanceExplain({ assetId: assetA.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(mocks.explainProvenance).not.toHaveBeenCalled();
  });

  it("never reaches the model for a foreign asset (no cost, no data egress)", async () => {
    await caller(userFor(2))
      .ai.provenanceExplain({ assetId: assetA.id })
      .catch(() => undefined);
    expect(mocks.explainProvenance).not.toHaveBeenCalled();
  });

  it("is NOT a FORBIDDEN/NOT_FOUND existence oracle", async () => {
    const foreign = await caller(userFor(2))
      .ai.provenanceExplain({ assetId: assetA.id })
      .then(() => null)
      .catch((error: { code?: string; message?: string }) => error);
    const missing = await caller(userFor(2))
      .ai.provenanceExplain({ assetId: "99999999-9999-4999-8999-999999999999" })
      .then(() => null)
      .catch((error: { code?: string; message?: string }) => error);
    expect(foreign).not.toBeNull();
    expect(missing).not.toBeNull();
    expect(foreign!.code).toBe(missing!.code);
    expect(foreign!.message).toBe(missing!.message);
  });

  it("still explains provenance for an asset in the auditor's OWN organization", async () => {
    // Both the actor's identity and assetB belong to ORG B.
    await caller(userFor(2)).ai.provenanceExplain({ assetId: assetB.id });
    expect(mocks.explainProvenance).toHaveBeenCalled();
  });
});

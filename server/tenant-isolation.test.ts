import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset, Identity, User } from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";

/**
 * Cross-organization isolation regression suite.
 *
 * Before this suite existed, the record-level read paths (assets.list/detail,
 * provenance, approvals, identity registry, audit stream, observatory) returned
 * every organization's rows to any authenticated user, and authorizeTransfer
 * would evaluate a transfer of a foreign organization's asset. These tests pin
 * the boundary:
 *  - the organization is resolved from the SESSION's linked identity only;
 *  - a foreign asset is NOT_FOUND, never FORBIDDEN (no existence oracle);
 *  - a platform administrator (users.role === "admin") is the only all-tenant
 *    reader;
 *  - an identity with no organization sees nothing.
 */

const ORG_A = "ORG ALPHA";
const ORG_B = "ORG BETA";

const assetA: Asset = {
  id: "11111111-1111-4111-8111-111111111111",
  assetId: "ASSET-ALPHA-1",
  name: "Alpha asset",
  type: "DOCUMENT",
  classification: "CONTROLLED",
  description: null,
  ownerIdentityId: "aaaaaaaa-1111-4111-8111-111111111111",
  custodianIdentityId: "aaaaaaaa-2222-4222-8222-222222222222",
  integrityHash: null,
  tokenId: null,
  status: "ACTIVE",
  createdAt: new Date(),
  updatedAt: new Date(),
};

const assetB: Asset = {
  ...assetA,
  id: "22222222-2222-4222-8222-222222222222",
  assetId: "ASSET-BETA-1",
  name: "Beta asset",
  ownerIdentityId: "bbbbbbbb-1111-4111-8111-111111111111",
  custodianIdentityId: "bbbbbbbb-2222-4222-8222-222222222222",
};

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

const identitiesById = new Map<string, Identity>([
  [assetA.ownerIdentityId, identity(assetA.ownerIdentityId, ORG_A)],
  [assetA.custodianIdentityId, identity(assetA.custodianIdentityId, ORG_A)],
  [assetB.ownerIdentityId, identity(assetB.ownerIdentityId, ORG_B)],
  [assetB.custodianIdentityId, identity(assetB.custodianIdentityId, ORG_B)],
]);

const actorA = identity("aaaaaaaa-9999-4999-8999-999999999999", ORG_A, 1);
const actorB = identity("bbbbbbbb-9999-4999-8999-999999999999", ORG_B, 2);
const actorNoOrg = identity("cccccccc-9999-4999-8999-999999999999", "", 3);
const linkedById = new Map<number, Identity>([
  [1, actorA],
  [2, actorB],
  [3, actorNoOrg],
]);
const identities = [...identitiesById.values(), actorA, actorB, actorNoOrg];

const dbMocks = vi.hoisted(() => ({
  getIdentityByLinkedUserId: vi.fn(),
  getIdentityById: vi.fn(),
  getAssetById: vi.fn(),
  getAssetByAssetId: vi.fn(),
  getIdentityRolesAndPermissions: vi.fn(),
  listAssets: vi.fn(),
  listAssetsForOrganization: vi.fn(),
  listAuditEvents: vi.fn(),
  listAuditEventsForOrganization: vi.fn(),
  getIdentitiesWithRoles: vi.fn(),
  listIdentityAuditEvents: vi.fn(),
  listAssetApprovals: vi.fn(),
  listAssetAuditEvents: vi.fn(),
  listSecurityAlerts: vi.fn(),
  listSecurityAlertsForOrganization: vi.fn(),
  getSecurityAlertById: vi.fn(),
  listIdentities: vi.fn(),
  getAssetApproval: vi.fn(),
  getActiveAssetApproval: vi.fn(),
  createAssetApproval: vi.fn(),
  updateAssetApprovalStatus: vi.fn(),
  createAuditEvent: vi.fn(),
  createAuthorizationDecision: vi.fn(),
}));

vi.mock("./db", async importOriginal => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, ...dbMocks };
});

vi.mock("./modules/blockchain/blockchain.service", () => ({
  blockchainService: {
    mode: "MOCK",
    operatorAddress: null,
    getNetworkStatus: vi.fn(async () => ({ connected: false, mode: "MOCK", network: "test", latestBlock: 0 })),
    getLatestBlock: vi.fn(async () => 0),
    submitTransaction: vi.fn(),
    getTransaction: vi.fn(),
    getEvents: vi.fn(async () => []),
  },
  besuBlockchainService: null,
}));

vi.mock("./modules/blockchain/anchoring.service", () => ({
  anchoringService: {
    anchorIdentity: vi.fn(async () => ({ outcome: "SKIPPED", reason: "mock" })),
    anchorAsset: vi.fn(async () => ({ outcome: "SKIPPED", reason: "mock" })),
  },
  deriveIdentityWallet: vi.fn(() => "0xderivedwallet"),
}));

vi.mock("./modules/security-intelligence/intelligence.service", () => ({
  recordIntelligenceScanEvidence: vi.fn(),
  scheduleIntelligenceScan: vi.fn(),
  securityIntelligenceService: { scan: vi.fn(async () => ({ created: 0 })) },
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

async function expectTrpcCode(promise: Promise<unknown>, code: string): Promise<void> {
  await expect(promise).rejects.toMatchObject({ code });
}

beforeEach(() => {
  vi.clearAllMocks();
  dbMocks.getIdentityByLinkedUserId.mockImplementation(async (userId: number) => linkedById.get(userId));
  dbMocks.getIdentityById.mockImplementation(async (id: string) => identitiesById.get(id));
  dbMocks.getAssetById.mockImplementation(async (id: string) =>
    [assetA, assetB].find(asset => asset.id === id),
  );
  dbMocks.getAssetByAssetId.mockImplementation(async (assetId: string) =>
    [assetA, assetB].find(asset => asset.assetId === assetId),
  );
  dbMocks.getIdentityRolesAndPermissions.mockResolvedValue({ roles: ["MANAGER"], permissions: ["asset:transfer"] });
  dbMocks.listAssets.mockResolvedValue([assetA, assetB]);
  dbMocks.listAssetsForOrganization.mockImplementation(async (organization: string) =>
    organization === ORG_A ? [assetA] : organization === ORG_B ? [assetB] : [],
  );
  dbMocks.listAuditEvents.mockResolvedValue([]);
  dbMocks.listAuditEventsForOrganization.mockResolvedValue([]);
  dbMocks.getIdentitiesWithRoles.mockImplementation(async (organization?: string) =>
    organization ? identities.filter(i => i.organization === organization) : identities,
  );
  dbMocks.listIdentityAuditEvents.mockResolvedValue([]);
  dbMocks.listAssetApprovals.mockResolvedValue([]);
  dbMocks.listAssetAuditEvents.mockResolvedValue([]);
  dbMocks.listSecurityAlerts.mockResolvedValue([]);
  dbMocks.listSecurityAlertsForOrganization.mockResolvedValue([]);
  dbMocks.getSecurityAlertById.mockResolvedValue(undefined);
  dbMocks.listIdentities.mockResolvedValue(identities);
  dbMocks.createAuditEvent.mockResolvedValue(undefined);
  dbMocks.createAuthorizationDecision.mockResolvedValue(undefined);
});

describe("organization tenant scope", () => {
  it("lists only the actor's own organization's assets", async () => {
    const rows = await caller(userFor(1)).assets.list();
    expect(rows.map(row => row.assetId)).toEqual(["ASSET-ALPHA-1"]);
    expect(dbMocks.listAssetsForOrganization).toHaveBeenCalledWith(ORG_A);
  });

  it("returns an empty registry for an identity with no organization", async () => {
    await expect(caller(userFor(3)).assets.list()).resolves.toEqual([]);
    expect(dbMocks.listAssetsForOrganization).not.toHaveBeenCalled();
  });

  it("lets a platform administrator read every organization", async () => {
    const rows = await caller(userFor(99, "admin")).assets.list();
    expect(rows).toHaveLength(2);
    expect(dbMocks.listAssets).toHaveBeenCalled();
  });

  it("hides a foreign asset behind NOT_FOUND on detail", async () => {
    await expectTrpcCode(caller(userFor(1)).assets.detail({ assetId: assetB.id }), "NOT_FOUND");
    await expect(caller(userFor(1)).assets.detail({ assetId: assetA.id })).resolves.toMatchObject({
      asset: { assetId: "ASSET-ALPHA-1" },
    });
  });

  it("refuses to evaluate a transfer of a foreign asset before any policy work", async () => {
    await expectTrpcCode(
      caller(userFor(1)).assets.authorizeTransfer({ assetId: assetB.id }),
      "NOT_FOUND",
    );
  });

  it("scopes the audit stream to the actor's organization", async () => {
    await caller(userFor(1)).audit.list({ limit: 10 });
    expect(dbMocks.listAuditEventsForOrganization).toHaveBeenCalledWith(ORG_A, ["ASSET-ALPHA-1"], 10);
    expect(dbMocks.listAuditEvents).not.toHaveBeenCalled();
  });

  it("blocks audit.forAsset for a foreign asset", async () => {
    await expectTrpcCode(caller(userFor(1)).audit.forAsset({ assetId: "ASSET-BETA-1" }), "NOT_FOUND");
  });

  it("scopes the identity registry and identity detail", async () => {
    const rows = await caller(userFor(1)).identities.list();
    expect(rows.every(row => row.organization === ORG_A)).toBe(true);
    await expectTrpcCode(
      caller(userFor(1)).identities.detail({ identityId: assetB.ownerIdentityId }),
      "NOT_FOUND",
    );
  });

  it("blocks provenance and approval reads for a foreign asset", async () => {
    await expectTrpcCode(caller(userFor(1)).provenance({ assetId: assetB.id }), "NOT_FOUND");
    await expectTrpcCode(
      caller(userFor(1)).approvals.list({ assetId: assetB.id }),
      "NOT_FOUND",
    );
  });

  it("requires authentication for the observatory", async () => {
    await expectTrpcCode(caller(null).observatory(), "UNAUTHORIZED");
  });

  // SEC-06: a step-up challenge is bound to one asset row id. Issuing one for a
  // FOREIGN asset disclosed that the row exists and handed the caller a
  // server-signed challenge naming it — an existence oracle plus a purpose token
  // for an asset they must not touch.
  it("blocks step-up challenge issuance for a foreign asset", async () => {
    await expectTrpcCode(
      caller(userFor(1)).stepup.requestChallenge({ assetId: assetB.id, operation: "content-edit" }),
      "NOT_FOUND",
    );
  });

  it("blocks step-up verification for a foreign asset", async () => {
    await expectTrpcCode(
      caller(userFor(1)).stepup.verify({
        assetId: assetB.id,
        nonce: "0123456789abcdef0123456789abcdef",
        signature: "0x" + "11".repeat(65),
        operation: "content-edit",
      }),
      "NOT_FOUND",
    );
  });

  it("scopes security alerts and refuses to change a foreign alert", async () => {
    await caller(userFor(1)).alerts.list();
    expect(dbMocks.listSecurityAlertsForOrganization).toHaveBeenCalledWith(ORG_A);

    dbMocks.getSecurityAlertById.mockResolvedValue({
      id: "33333333-3333-4333-8333-333333333333",
      identityId: assetB.ownerIdentityId,
      assetId: null,
    });
    await expectTrpcCode(
      caller(userFor(1)).alerts.setStatus({
        alertId: "33333333-3333-4333-8333-333333333333",
        status: "RESOLVED",
      }),
      "NOT_FOUND",
    );
  });
});

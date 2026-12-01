import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Asset, AssetContentVersion, Identity, User } from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";

/**
 * SEC-04 (P0) regression: CONTENT is tenant-scoped, not just the registry.
 *
 * The content gate authorizes on role + classification + ownership/custody +
 * grants. That rule intentionally lets an organization-wide auditor holding
 * `asset:read` view a CONTROLLED asset it does not own — which, before the fix,
 * applied ACROSS organizations. Any identity with asset:read could name a
 * foreign asset/version id and receive another tenant's decrypted plaintext,
 * losing the existence oracle AND the confidentiality boundary at once.
 *
 * These tests pin:
 *  - a foreign-organization asset is NOT_FOUND on every content procedure
 *    (list/detail/view/verifyIntegrity/createVersion/grants/grant/revokeGrant),
 *  - holding the same `asset:read` permission does not help,
 *  - no version metadata (storageReference, encryption envelope) is exposed,
 *  - the same-organization reader still works,
 *  - a platform administrator still reaches every organization.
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
  name: "Alpha controlled asset",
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
  name: "Beta controlled asset",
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

const actorA = identity("aaaaaaaa-9999-4999-8999-999999999999", ORG_A, 1);
const actorB = identity("bbbbbbbb-9999-4999-8999-999999999999", ORG_B, 2);
const adminIdentity = identity("dddddddd-9999-4999-8999-999999999999", ORG_A, 99);

const identitiesById = new Map<string, Identity>([
  [ownerA, identity(ownerA, ORG_A)],
  [custodianA, identity(custodianA, ORG_A)],
  [ownerB, identity(ownerB, ORG_B)],
  [custodianB, identity(custodianB, ORG_B)],
]);
const linkedById = new Map<number, Identity>([
  [1, actorA],
  [2, actorB],
  [99, adminIdentity],
]);

function versionFor(asset: Asset, id: string): AssetContentVersion {
  return {
    id,
    assetId: asset.id,
    versionNumber: 1,
    filename: "secret.txt",
    originalFilename: "secret.txt",
    mimeType: "text/plain",
    sizeBytes: 21,
    contentHash: "d".repeat(64),
    storageProvider: "ipfs",
    // MUST never leave the server: this is a confidential storage locator.
    storageReference: "bafkreiTopSecretReferenceThatMustNotLeak",
    encryption: {
      alg: "AES-256-GCM",
      keyId: "local-dev-v1",
      wrappedKeyB64: "wrapped-key-material",
      ivB64: "iv",
      tagB64: "tag",
    },
    createdByIdentityId: ownerA,
    changeNote: null,
    createdTxHash: null,
    createdBlockNumber: null,
    createdAt: new Date(),
  } as AssetContentVersion;
}

const versionA = versionFor(
  assetA,
  "33333333-3333-4333-8333-333333333333",
);
const versionB = versionFor(assetB, "44444444-4444-4444-8444-444444444444");

const dbMocks = vi.hoisted(() => ({
  getAssetById: vi.fn(),
  getAssetContentVersionById: vi.fn(),
  getIdentityByLinkedUserId: vi.fn(),
  getIdentityById: vi.fn(),
  getIdentityRolesAndPermissions: vi.fn(),
  listActiveAssetAccessGrants: vi.fn(),
  listAssetAccessGrants: vi.fn(),
  listAssetContentVersions: vi.fn(),
  getNextAssetVersionNumber: vi.fn(),
  createAssetContentVersion: vi.fn(),
  createAssetAccessGrant: vi.fn(),
  revokeAssetAccessGrant: vi.fn(),
  getAssetIdForGrant: vi.fn(),
  createAuditEvent: vi.fn(),
  createAuthorizationDecision: vi.fn(),
}));

vi.mock("./db", async importOriginal => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    ...dbMocks,
    // Modules the router imports transitively but does not exercise here.
    getAssetContentVersionsByAsset: vi.fn(async () => []),
  };
});

vi.mock("./modules/blockchain/blockchain.service", () => ({
  blockchainService: {
    mode: "MOCK",
    operatorAddress: null,
    getNetworkStatus: vi.fn(async () => ({ connected: false, mode: "MOCK", latestBlock: 0 })),
  },
  besuBlockchainService: null,
}));

vi.mock("./modules/blockchain/anchoring.service", () => ({
  anchoringService: { anchorAssetVersion: vi.fn(async () => null) },
  deriveIdentityWallet: vi.fn(() => "0xderived"),
}));

vi.mock("./modules/did/did-auth.service", async importOriginal => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, hasValidStepUp: vi.fn(async () => true) };
});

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

beforeEach(() => {
  vi.clearAllMocks();
  dbMocks.getIdentityByLinkedUserId.mockImplementation(async (userId: number) => linkedById.get(userId));
  dbMocks.getIdentityById.mockImplementation(async (id: string) => identitiesById.get(id));
  dbMocks.getAssetById.mockImplementation(async (id: string) =>
    [assetA, assetB].find(asset => asset.id === id),
  );
  dbMocks.getAssetContentVersionById.mockImplementation(async (id: string) =>
    [versionA, versionB].find(version => version.id === id),
  );
  // BOTH actors hold the SAME organization-wide read envelope: an auditor's
  // asset:read. That is exactly the permission that must NOT cross tenants.
  dbMocks.getIdentityRolesAndPermissions.mockResolvedValue({
    roles: ["AUDITOR"],
    permissions: ["asset:read"],
  });
  dbMocks.listActiveAssetAccessGrants.mockResolvedValue([]);
  dbMocks.listAssetAccessGrants.mockResolvedValue([]);
  dbMocks.listAssetContentVersions.mockImplementation(async (assetId: string) =>
    assetId === assetA.id ? [versionA] : assetId === assetB.id ? [versionB] : [],
  );
  dbMocks.getNextAssetVersionNumber.mockResolvedValue(2);
  dbMocks.createAssetContentVersion.mockResolvedValue(null);
  dbMocks.createAssetAccessGrant.mockResolvedValue(null);
  dbMocks.revokeAssetAccessGrant.mockResolvedValue(true);
  dbMocks.getAssetIdForGrant.mockResolvedValue(null);
  dbMocks.createAuditEvent.mockResolvedValue(undefined);
  dbMocks.createAuthorizationDecision.mockResolvedValue(undefined);
});

async function expectNotFound(promise: Promise<unknown>): Promise<void> {
  await expect(promise).rejects.toMatchObject({ code: "NOT_FOUND" });
}

describe("SEC-04 cross-organization content isolation", () => {
  it("denies content.list on a foreign asset even with the same asset:read permission", async () => {
    await expectNotFound(caller(userFor(1)).content.list({ assetId: assetB.id }));
    expect(dbMocks.listAssetContentVersions).not.toHaveBeenCalledWith(assetB.id);
  });

  it("denies content.detail (version metadata) on a foreign version", async () => {
    await expectNotFound(caller(userFor(1)).content.detail({ versionId: versionB.id }));
  });

  it("denies content.view — the decrypted-plaintext path — on a foreign version", async () => {
    await expectNotFound(caller(userFor(1)).content.view({ versionId: versionB.id }));
  });

  it("denies content.verifyIntegrity on a foreign version", async () => {
    await expectNotFound(caller(userFor(1)).content.verifyIntegrity({ versionId: versionB.id }));
  });

  it("denies content.createVersion (new ciphertext written into a foreign asset)", async () => {
    await expectNotFound(
      caller(userFor(1)).content.createVersion({
        assetId: assetB.id,
        filename: "injected.txt",
        clientMimeType: "text/plain",
        dataBase64: Buffer.from("injected").toString("base64"),
      }),
    );
    expect(dbMocks.createAssetContentVersion).not.toHaveBeenCalled();
  });

  it("denies content.grants and content.grant (ACL enumeration/manipulation)", async () => {
    await expectNotFound(caller(userFor(1)).content.grants({ assetId: assetB.id }));
    await expectNotFound(
      caller(userFor(1)).content.grant({
        assetId: assetB.id,
        granteeIdentityId: actorA.id,
        permission: "VIEW",
      }),
    );
    expect(dbMocks.createAssetAccessGrant).not.toHaveBeenCalled();
  });

  it("denies content.revokeGrant when the grant belongs to a foreign asset", async () => {
    dbMocks.getAssetIdForGrant.mockResolvedValue({
      assetId: assetB.id,
      granteeIdentityId: ownerB,
      permission: "VIEW",
    });
    await expectNotFound(
      caller(userFor(1)).content.revokeGrant({ grantId: "55555555-5555-4555-8555-555555555555" }),
    );
    expect(dbMocks.revokeAssetAccessGrant).not.toHaveBeenCalled();
  });

  it("returns NOT_FOUND (no existence oracle), never FORBIDDEN", async () => {
    const error = await caller(userFor(1))
      .content.view({ versionId: versionB.id })
      .then(() => null)
      .catch((e: unknown) => e as { code?: string; message?: string });
    expect(error).not.toBeNull();
    expect(error!.code).toBe("NOT_FOUND");
    expect(error!.message).not.toMatch(/forbidden|permission|another organization/i);
  });

  it("records the cross-tenant attempt as audit evidence", async () => {
    await expectNotFound(caller(userFor(1)).content.view({ versionId: versionB.id }));
    const denial = dbMocks.createAuditEvent.mock.calls.find(
      ([event]: [{ action: string }]) => event.action === "ASSET_CONTENT_TENANT_DENIED",
    );
    expect(denial).toBeDefined();
  });

  it("still serves the actor's OWN organization content", async () => {
    const result = await caller(userFor(1)).content.list({ assetId: assetA.id });
    expect(result.versions.map(v => v.id)).toEqual([versionA.id]);
  });

  it("never exposes storage references or the encryption envelope to clients", async () => {
    const result = await caller(userFor(1)).content.list({ assetId: assetA.id });
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("bafkreiTopSecretReferenceThatMustNotLeak");
    expect(serialized).not.toContain("wrapped-key-material");
    const keys = Object.keys(result.versions[0] as Record<string, unknown>);
    expect(keys).not.toContain("storageReference");
    expect(keys).not.toContain("encryption");
  });

  it("keeps the platform administrator's break-glass access to every organization", async () => {
    // The platform administrator bypasses TENANT scoping; content disclosure
    // still requires a linked, attributable identity (a disclosure nobody can
    // be held to is not acceptable evidence).
    const result = await caller(userFor(99, "admin")).content.list({ assetId: assetB.id });
    expect(result.versions.map(v => v.id)).toEqual([versionB.id]);
  });

  it("refuses content disclosure to a platform admin with NO linked identity (attribution)", async () => {
    // userFor(98) has no identity in linkedById: tenant scope says platformAdmin,
    // but the content gate cannot attribute the disclosure, so it fails closed.
    await expect(caller(userFor(98, "admin")).content.list({ assetId: assetA.id })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("denies an anonymous caller before any tenant resolution", async () => {
    await expect(caller(null).content.list({ assetId: assetA.id })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });
});

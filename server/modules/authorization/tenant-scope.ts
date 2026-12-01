/**
 * Organization tenant scope.
 *
 * The organization is ALWAYS derived from the authenticated session's linked
 * SAMPRAAN identity — never from request input. This closes a class of
 * cross-organization IDORs on the record-level read paths (asset registry,
 * provenance, approvals, identity registry, audit stream) that previously
 * returned every tenant's rows to any authenticated user.
 *
 * Two explicit escape hatches exist and neither can be selected by a client:
 *  - the PLATFORM administrator (`users.role === "admin"`) may see all
 *    organizations (break-glass administration);
 *  - an identity with no organization sees nothing (fail closed).
 *
 * Asset visibility is ownership-based, matching the existing data model: an
 * actor sees an asset when the OWNER or the CUSTODIAN identity belongs to the
 * actor's organization. Cross-organization custody is not modelled (T-24).
 */
import { TRPCError } from "@trpc/server";
import type { Asset, Identity } from "../../../drizzle/schema";
import { getAssetById, getIdentityById, getIdentityByLinkedUserId } from "../../db";

export interface TenantScope {
  userId: number;
  identityId: string | null;
  organization: string | null;
  platformAdmin: boolean;
}

function normalized(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Resolve the caller's tenant scope from the SESSION, never from input. */
export async function resolveTenantScope(
  user: { id: number; role?: string | null } | null,
): Promise<TenantScope> {
  if (!user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Authentication required" });
  }
  if (user.role === "admin") {
    return { userId: user.id, identityId: null, organization: null, platformAdmin: true };
  }
  const identity = await getIdentityByLinkedUserId(user.id);
  return {
    userId: user.id,
    identityId: identity?.id ?? null,
    organization: normalized(identity?.organization),
    platformAdmin: false,
  };
}

/**
 * Ownership-based visibility for a single asset. Accepts a preloaded identity
 * map so list endpoints do not issue a query per row.
 */
export async function assetVisibleToScope(
  scope: TenantScope,
  asset: Pick<Asset, "ownerIdentityId" | "custodianIdentityId">,
  identitiesById?: Map<string, Pick<Identity, "organization">>,
): Promise<boolean> {
  if (scope.platformAdmin) return true;
  if (!scope.organization) return false;

  const organizationOf = async (identityId: string): Promise<string | null> => {
    const cached = identitiesById?.get(identityId);
    if (cached) return normalized(cached.organization);
    const identity = await getIdentityById(identityId);
    return normalized(identity?.organization);
  };

  const [ownerOrg, custodianOrg] = await Promise.all([
    organizationOf(asset.ownerIdentityId),
    organizationOf(asset.custodianIdentityId),
  ]);
  return ownerOrg === scope.organization || custodianOrg === scope.organization;
}

/**
 * NOT_FOUND (not FORBIDDEN) so a foreign asset is indistinguishable from a
 * missing one — no existence oracle across tenants.
 */
export async function requireAssetVisible(
  scope: TenantScope,
  asset: Pick<Asset, "ownerIdentityId" | "custodianIdentityId">,
): Promise<void> {
  if (!(await assetVisibleToScope(scope, asset))) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Asset not found" });
  }
}

/** An identity row is visible only within its own organization. */
export function identityVisibleToScope(
  scope: TenantScope,
  identity: Pick<Identity, "organization">,
): boolean {
  if (scope.platformAdmin) return true;
  if (!scope.organization) return false;
  return normalized(identity.organization) === scope.organization;
}

export function requireIdentityVisible(
  scope: TenantScope,
  identity: Pick<Identity, "organization">,
): void {
  if (!identityVisibleToScope(scope, identity)) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Identity not found" });
  }
}

/**
 * A security alert is visible when the identity or asset it concerns is
 * visible to the caller. Platform-level alerts (no reference) are visible only
 * to a platform administrator.
 */
export async function alertVisibleToScope(
  scope: TenantScope,
  alert: { identityId: string | null; assetId: string | null },
): Promise<boolean> {
  if (scope.platformAdmin) return true;
  if (!scope.organization) return false;
  if (alert.identityId) {
    const identity = await getIdentityById(alert.identityId);
    if (identity && identityVisibleToScope(scope, identity)) return true;
  }
  if (alert.assetId) {
    const asset = await getAssetById(alert.assetId);
    if (asset && (await assetVisibleToScope(scope, asset))) return true;
  }
  return false;
}

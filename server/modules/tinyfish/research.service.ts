/**
 * Asset Intelligence orchestration.
 *
 * Flow (every step reuses an existing SAMPRAAN control):
 *   1. session identity + DID are resolved server-side by the router
 *   2. evaluateContentAccess (the SAME gate the encrypted content module uses)
 *      decides whether this identity may see this asset at all
 *   3. organization isolation: cross-organization research is refused
 *   4. sanitizeResearchMetadata builds the only payload that may leave
 *   5. TinyFish Search → public-URL guard → de-duplicate → TinyFish Fetch
 *   6. deterministic extractive brief is written as a DRAFT revision
 *   7. an authorized reviewer (never the requester) approves or rejects
 *   8. only the approved brief HASH is offered to the existing anchoring
 *      workflow — full text never goes on-chain
 *
 * The service never grants access, never approves its own output, and never
 * signs anything: it produces evidence for humans.
 */
import { evaluateContentAccess, type ContentActor, type ContentResource } from "../asset-content/content.service";
import { buildExtractiveBrief, computeBriefHash, BRIEF_GENERATOR, type BriefSourceReference } from "./brief";
import { composeSearchQuery, sanitizeResearchMetadata, describeSanitizationError, MetadataSanitizationError } from "./sanitization";
import type { ResearchStore } from "./research.store";
import type { ResearchBrief, ResearchRequest, ResearchSource } from "../../../drizzle/schema";
import { describeTinyFishError, isTinyFishError } from "./tinyfish.errors";

export type ResearchStage =
  | "VALIDATING_PERMISSIONS"
  | "PREPARING_PUBLIC_METADATA"
  | "SEARCHING_PUBLIC_SOURCES"
  | "FETCHING_SELECTED_PAGES"
  | "PREPARING_RESEARCH_BRIEF"
  | "READY_FOR_REVIEW";

export const RESEARCH_STAGES: ResearchStage[] = [
  "VALIDATING_PERMISSIONS",
  "PREPARING_PUBLIC_METADATA",
  "SEARCHING_PUBLIC_SOURCES",
  "FETCHING_SELECTED_PAGES",
  "PREPARING_RESEARCH_BRIEF",
  "READY_FOR_REVIEW",
];

export class ResearchError extends Error {
  readonly code:
    | "NOT_CONFIGURED"
    | "UNAUTHORIZED"
    | "FORBIDDEN"
    | "SANITIZATION_BLOCKED"
    | "DUPLICATE"
    | "CONFLICT"
    | "NOT_FOUND"
    | "RATE_LIMITED"
    | "PROVIDER_FAILED"
    | "NO_SOURCES"
    | "INTERNAL";
  readonly retryAfterMs?: number;
  constructor(code: ResearchError["code"], message: string, retryAfterMs?: number) {
    super(message);
    this.name = "ResearchError";
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
}

export interface ResearchActor {
  platformUserId: number;
  openId: string;
  platformRole: "admin" | "user";
  identity: {
    id: string;
    did: string;
    displayName: string;
    organization: string;
    status: "ACTIVE" | "SUSPENDED" | "REVOKED";
    lifecycleState: "PENDING" | "VERIFIED" | "SUSPENDED" | "DEACTIVATED";
  } | null;
  roles: string[];
  permissions: string[];
}

export interface ResearchAsset {
  id: string;
  assetId: string;
  name: string;
  type: string;
  classification: "PUBLIC" | "CONTROLLED" | "SENSITIVE" | "HIGHLY_SENSITIVE" | "CRITICAL";
  status: "ACTIVE" | "PENDING" | "REVOKED";
  ownerIdentityId: string;
  custodianIdentityId: string;
}

export type AnchorBriefResult = { outcome: string; transactionHash?: string; blockNumber?: number; reason?: string };

export interface ResearchDeps {
  client: {
    configured: boolean;
    search: (params: { query: string; purpose?: string; language?: string; location?: string }) => Promise<{
      results: { position: number; title: string; url: string; siteName: string; snippet: string; publishedDate: string | null }[];
      correlationId: string;
    }>;
    fetchPages: (params: { urls: string[]; purpose?: string; perUrlTimeoutMs?: number }) => Promise<{
      pages: { url: string; finalUrl: string; title: string | null; description: string | null; language: string | null; publishedDate: string | null; text: string; contentHash: string }[];
      errors: { url: string; error: string; status?: number }[];
      correlationId: string;
    }>;
  };
  store: ResearchStore;
  /** Persist an audit event (the caller passes the real createAuditEvent). */
  audit: (input: {
    actorIdentityId: string | null;
    action: string;
    resourceType: string;
    resourceId: string | null;
    decision?: "ALLOW" | "DENY" | "CHALLENGE";
    reason?: string | null;
    transactionHash?: string | null;
    blockNumber?: number | null;
    metadata?: Record<string, unknown>;
  }) => Promise<unknown>;
  /** Existing best-effort anchoring workflow (hash-only commitment). */
  anchorBrief: (input: { assetKey: string; briefHash: string; reviewerDid: string }) => Promise<AnchorBriefResult>;
  /** Public-URL guard used to filter search results (injectable for tests). */
  isPublicUrl?: (url: string) => Promise<boolean>;
  now?: () => Date;
  /** Max distinct sources stored per run. */
  maxSources?: number;
  /** Identity ids with an active, unexpired step-up for this purpose (optional). */
  stepUpProbe?: (identityId: string, purpose: string) => Promise<boolean>;
  /** Explicit content grants (VIEW/EDIT) for the actor on this asset. */
  grantProbe?: (assetRowId: string, identityId: string) => Promise<string[]>;
}

const toContentActor = (actor: ResearchActor): ContentActor => ({
  platformUserId: actor.platformUserId,
  openId: actor.openId,
  platformRole: actor.platformRole,
  identity: actor.identity
    ? {
        id: actor.identity.id,
        did: actor.identity.did,
        status: actor.identity.status,
        lifecycleState: actor.identity.lifecycleState,
      }
    : null,
  roles: actor.roles,
  permissions: actor.permissions,
});

const toContentResource = (asset: ResearchAsset): ContentResource => ({
  id: asset.id,
  assetId: asset.assetId,
  classification: asset.classification,
  status: asset.status,
  ownerIdentityId: asset.ownerIdentityId,
  custodianIdentityId: asset.custodianIdentityId,
});

/** Shared "may this identity see this asset" gate (RBAC + ABAC + classification). */
async function authorizeAssetView(
  deps: Pick<ResearchDeps, "grantProbe" | "stepUpProbe">,
  actor: ResearchActor,
  asset: ResearchAsset
): Promise<{ decision: "ALLOW" | "DENY" | "CHALLENGE"; reason: string }> {
  const decision = await evaluateContentAccess({
    actor: toContentActor(actor),
    asset: toContentResource(asset),
    action: "VIEW",
    purpose: `content-view:${asset.id}`,
    stepUpProbe: deps.stepUpProbe,
    grantProbe: deps.grantProbe,
  });
  return { decision: decision.decision, reason: decision.reason };
}

/**
 * Read-side gate shared by every research query in the router: the actor must
 * be an ACTIVE/VERIFIED identity that may VIEW the asset, inside the asset's
 * organization boundary. Throws ResearchError (FORBIDDEN) otherwise.
 */
export async function assertResearchAccess(
  actor: ResearchActor,
  asset: ResearchAsset,
  ownerOrganization: string | null,
  deps: Pick<ResearchDeps, "grantProbe" | "stepUpProbe">
): Promise<void> {
  if (!actor.identity) throw new ResearchError("FORBIDDEN", "A SAMPRAAN identity is required to read asset research");
  if (actor.identity.status !== "ACTIVE" || actor.identity.lifecycleState !== "VERIFIED") {
    throw new ResearchError("FORBIDDEN", "Only ACTIVE, VERIFIED identities may read asset research");
  }
  const view = await authorizeAssetView(deps, actor, asset);
  if (view.decision !== "ALLOW") throw new ResearchError("FORBIDDEN", view.reason);
  if (actor.platformRole !== "admin") {
    if (!ownerOrganization || ownerOrganization !== actor.identity.organization) {
      throw new ResearchError("FORBIDDEN", "Cross-organization research is not visible to this identity");
    }
  }
}

function isResearchReviewer(actor: ResearchActor): boolean {
  if (!actor.identity) return false;
  if (actor.platformRole === "admin") return true;
  if (actor.roles.includes("ADMIN") || actor.roles.includes("MANAGER")) return true;
  return actor.permissions.includes("administration:manage") || actor.permissions.includes("asset:edit");
}

const RESEARCHABLE = new Set(["PUBLIC", "CONTROLLED"]);

export interface StartResearchInput {
  actor: ResearchActor;
  asset: ResearchAsset;
  /** Organization of the asset's OWNER identity (resolved server-side). */
  ownerOrganization: string | null;
  question: string;
  keywords?: string[];
  industry?: string;
  geography?: string;
  includeTitle?: boolean;
  assetVersionId?: string | null;
  /** Injected throttle state (the router records the start after success). */
  throttle?: { allowed: boolean; retryAfterMs: number; reason?: string };
}

export interface StartResearchResult {
  request: ResearchRequest;
  sources: ResearchSource[];
  brief: ResearchBrief | null;
  /** Sanitized metadata categories shared externally (never their content). */
  sharedFields: string[];
}

/**
 * Run the full research pipeline synchronously and return the DRAFT state.
 *
 * Awaited (not fire-and-forget) deliberately: the caller gets a truthful final
 * status, failures are returned as errors instead of vanishing in a background
 * task, and the stored stage timeline still exposes every step to the UI.
 */
export async function startAssetResearch(input: StartResearchInput, deps: ResearchDeps): Promise<StartResearchResult> {
  const now = deps.now ?? (() => new Date());
  const { actor, asset } = input;

  // ---------------------------------------------------------------- 1. auth
  if (!actor.identity) {
    await deps.audit({
      actorIdentityId: null,
      action: "RESEARCH_DENIED",
      resourceType: "ASSET",
      resourceId: asset.assetId,
      decision: "DENY",
      reason: "No SAMPRAAN identity is linked to this session",
      metadata: { source: "asset-intelligence", stage: "VALIDATING_PERMISSIONS" },
    });
    throw new ResearchError("FORBIDDEN", "A SAMPRAAN identity is required to request research");
  }
  if (actor.identity.status !== "ACTIVE" || actor.identity.lifecycleState !== "VERIFIED") {
    const reason = `Identity is ${actor.identity.lifecycleState !== "VERIFIED" ? actor.identity.lifecycleState.toLowerCase() : actor.identity.status.toLowerCase()}`;
    await deps.audit({
      actorIdentityId: actor.identity.id,
      action: "RESEARCH_DENIED",
      resourceType: "ASSET",
      resourceId: asset.assetId,
      decision: "DENY",
      reason,
      metadata: { source: "asset-intelligence", stage: "VALIDATING_PERMISSIONS" },
    });
    throw new ResearchError("FORBIDDEN", reason);
  }

  const view = await authorizeAssetView(deps, actor, asset);
  if (view.decision !== "ALLOW") {
    await deps.audit({
      actorIdentityId: actor.identity.id,
      action: "RESEARCH_DENIED",
      resourceType: "ASSET",
      resourceId: asset.assetId,
      decision: "DENY",
      reason: view.reason,
      metadata: { source: "asset-intelligence", stage: "VALIDATING_PERMISSIONS", policyDecision: view.decision },
    });
    throw new ResearchError("FORBIDDEN", view.reason);
  }

  // Initiation is a MUTATION (it writes research rows and spends external
  // provider quota), so a read-only role must not trigger it. This keeps the
  // AUDITOR envelope intact: auditors may read research results, never start a
  // run. Managers/admins hold one of the write capabilities below.
  const canInitiate =
    actor.platformRole === "admin" ||
    actor.roles.includes("ADMIN") ||
    actor.permissions.includes("asset:edit") ||
    actor.permissions.includes("asset:create") ||
    actor.permissions.includes("administration:manage");
  if (!canInitiate) {
    const reason = `Role ${actor.roles[0] ?? actor.platformRole} is read-only and may not initiate external public research`;
    await deps.audit({
      actorIdentityId: actor.identity.id,
      action: "RESEARCH_DENIED",
      resourceType: "ASSET",
      resourceId: asset.assetId,
      decision: "DENY",
      reason,
      metadata: { source: "asset-intelligence", stage: "VALIDATING_PERMISSIONS", roles: actor.roles },
    });
    throw new ResearchError("FORBIDDEN", reason);
  }

  // Organization isolation: fail closed when the boundary is unknown.
  if (actor.platformRole !== "admin") {
    if (!input.ownerOrganization) {
      await deps.audit({
        actorIdentityId: actor.identity.id,
        action: "RESEARCH_DENIED",
        resourceType: "ASSET",
        resourceId: asset.assetId,
        decision: "DENY",
        reason: "Asset organization could not be resolved — cross-organization research is refused",
        metadata: { source: "asset-intelligence", stage: "VALIDATING_PERMISSIONS" },
      });
      throw new ResearchError("FORBIDDEN", "Asset organization could not be resolved");
    }
    if (input.ownerOrganization !== actor.identity.organization) {
      await deps.audit({
        actorIdentityId: actor.identity.id,
        action: "RESEARCH_DENIED",
        resourceType: "ASSET",
        resourceId: asset.assetId,
        decision: "DENY",
        reason: "Cross-organization research requests are not permitted",
        metadata: { source: "asset-intelligence", stage: "VALIDATING_PERMISSIONS" },
      });
      throw new ResearchError("FORBIDDEN", "Cross-organization research requests are not permitted");
    }
  }

  if (!RESEARCHABLE.has(asset.classification)) {
    await deps.audit({
      actorIdentityId: actor.identity.id,
      action: "RESEARCH_DENIED",
      resourceType: "ASSET",
      resourceId: asset.assetId,
      decision: "DENY",
      reason: `Classification ${asset.classification} is not eligible for external public research`,
      metadata: { source: "asset-intelligence", stage: "VALIDATING_PERMISSIONS", classification: asset.classification },
    });
    throw new ResearchError("SANITIZATION_BLOCKED", `Assets classified ${asset.classification} cannot be researched externally`);
  }

  if (!deps.client.configured) {
    await deps.audit({
      actorIdentityId: actor.identity.id,
      action: "RESEARCH_UNAVAILABLE",
      resourceType: "ASSET",
      resourceId: asset.assetId,
      decision: "CHALLENGE",
      reason: "TinyFish is not configured on this deployment",
      metadata: { source: "asset-intelligence" },
    });
    throw new ResearchError("NOT_CONFIGURED", "TinyFish is not configured on this deployment");
  }

  if (input.throttle && !input.throttle.allowed) {
    await deps.audit({
      actorIdentityId: actor.identity.id,
      action: "RESEARCH_THROTTLED",
      resourceType: "ASSET",
      resourceId: asset.assetId,
      decision: "DENY",
      reason: input.throttle.reason ?? "Research rate limit reached",
      metadata: { source: "asset-intelligence", retryAfterMs: input.throttle.retryAfterMs },
    });
    throw new ResearchError("RATE_LIMITED", input.throttle.reason ?? "Research rate limit reached", input.throttle.retryAfterMs);
  }

  // ------------------------------------------------- 2. duplicate submission
  const active = await deps.store.listActiveRequestsForAsset(asset.id);
  const processing = active.find(request => request.status === "PENDING" || request.status === "PROCESSING");
  if (processing) {
    throw new ResearchError("DUPLICATE", "A research run for this asset is already in progress");
  }
  const freshDraft = active.find(
    request => request.status === "DRAFT_READY" && now().getTime() - new Date(request.createdAt).getTime() < 2 * 60 * 1000
  );
  if (freshDraft) {
    throw new ResearchError("DUPLICATE", "A draft brief was produced for this asset in the last two minutes — review it before starting another run", 120_000);
  }

  // ------------------------------------------------ 3. sanitize (fail closed)
  let sanitized;
  try {
    sanitized = sanitizeResearchMetadata({
      asset: { classification: asset.classification, name: asset.name, type: asset.type },
      question: input.question,
      keywords: input.keywords,
      industry: input.industry,
      geography: input.geography,
      includeTitle: input.includeTitle,
    });
  } catch (error) {
    await deps.audit({
      actorIdentityId: actor.identity.id,
      action: "RESEARCH_SANITIZATION_BLOCKED",
      resourceType: "ASSET",
      resourceId: asset.assetId,
      decision: "DENY",
      reason: describeSanitizationError(error),
      metadata: {
        source: "asset-intelligence",
        stage: "PREPARING_PUBLIC_METADATA",
        code: error instanceof MetadataSanitizationError ? error.code : "UNKNOWN",
        field: error instanceof MetadataSanitizationError ? error.field : null,
      },
    });
    throw new ResearchError("SANITIZATION_BLOCKED", describeSanitizationError(error));
  }

  const request = await deps.store.createRequest({
    assetId: asset.id,
    assetVersionId: input.assetVersionId ?? null,
    requestedByIdentityId: actor.identity.id,
    organization: actor.identity.organization,
    question: sanitized.metadata.researchQuestion,
    sharedContext: sanitized.metadata,
    sharedFields: sanitized.sharedFields,
    status: "PENDING",
    stage: "VALIDATING_PERMISSIONS",
    stageTimeline: [{ stage: "VALIDATING_PERMISSIONS", at: now().toISOString() }],
    correlationId: `research-${asset.id.slice(0, 8)}-${now().getTime()}`,
    provider: "TINYFISH",
    searchResultCount: 0,
    fetchedSourceCount: 0,
    startedAt: now(),
  });
  if (!request) {
    throw new ResearchError("INTERNAL", "Research request could not be persisted");
  }

  const timeline: { stage: string; at: string }[] = [{ stage: "VALIDATING_PERMISSIONS", at: now().toISOString() }];
  const advance = async (stage: ResearchStage) => {
    timeline.push({ stage, at: now().toISOString() });
    await deps.store.updateRequest(request.id, { stage, stageTimeline: timeline, status: stage === "VALIDATING_PERMISSIONS" ? "PENDING" : "PROCESSING" });
  };

  try {
    await advance("PREPARING_PUBLIC_METADATA");
    await deps.audit({
      actorIdentityId: actor.identity.id,
      action: "RESEARCH_REQUESTED",
      resourceType: "ASSET",
      resourceId: asset.assetId,
      decision: "ALLOW",
      reason: `Public research requested (${sanitized.sharedFields.join(", ")} shared externally)`,
      metadata: {
        source: "asset-intelligence",
        requestId: request.id,
        sharedFields: sanitized.sharedFields,
        includeTitle: sanitized.titleIncluded,
        classification: asset.classification,
        assetVersionId: input.assetVersionId ?? null,
      },
    });

    const { query, purpose } = composeSearchQuery(sanitized.metadata);

    await advance("SEARCHING_PUBLIC_SOURCES");
    const search = await deps.client.search({ query, purpose, language: "en" });
    const guard = deps.isPublicUrl ?? (async () => true);
    const selected: { title: string; url: string; publishedDate: string | null }[] = [];
    const seenUrls = new Set<string>();
    const perDomain = new Map<string, number>();
    for (const result of search.results) {
      if (selected.length >= (deps.maxSources ?? 4)) break;
      const url = result.url;
      if (!/^https?:\/\//i.test(url)) continue;
      if (seenUrls.has(url)) continue;
      if (!(await guard(url))) continue;
      let domain = "";
      try {
        domain = new URL(url).hostname.toLowerCase();
      } catch {
        continue;
      }
      const domainCount = perDomain.get(domain) ?? 0;
      if (domainCount >= 2) continue;
      perDomain.set(domain, domainCount + 1);
      seenUrls.add(url);
      selected.push({ title: result.title, url, publishedDate: result.publishedDate });
    }

    await deps.store.updateRequest(request.id, { searchResultCount: search.results.length });
    if (selected.length === 0) {
      throw new ResearchError("NO_SOURCES", "Public search returned no usable sources for this question");
    }

    await advance("FETCHING_SELECTED_PAGES");
    const fetched = await deps.client.fetchPages({
      urls: selected.map(item => item.url),
      purpose,
      perUrlTimeoutMs: 30_000,
    });

    const usable = fetched.pages.slice(0, deps.maxSources ?? 4);
    if (usable.length === 0) {
      const firstError = fetched.errors[0]?.error ?? "no extractable content";
      throw new ResearchError("NO_SOURCES", `No public page could be retrieved (${firstError})`);
    }

    const retrievedAt = now();
    const requestedByUrl = new Map(selected.map(item => [item.url, item]));
    const sources = await deps.store.createSources(
      usable.map((page, index) => ({
        requestId: request.id,
        position: index + 1,
        title: (page.title ?? requestedByUrl.get(page.url)?.title ?? page.finalUrl).slice(0, 300),
        canonicalUrl: page.finalUrl,
        domain: (() => {
          try {
            return new URL(page.finalUrl).hostname.toLowerCase().slice(0, 255);
          } catch {
            return "unknown";
          }
        })(),
        excerpt: page.text.slice(0, 4_000),
        normalizedSummary: page.description ?? page.text.slice(0, 1_000),
        contentHash: page.contentHash,
        publishedDate: page.publishedDate ?? requestedByUrl.get(page.url)?.publishedDate ?? null,
        retrievedAt,
      }))
    );
    if (sources.length === 0) {
      throw new ResearchError("INTERNAL", "Retrieved sources could not be persisted");
    }

    await advance("PREPARING_RESEARCH_BRIEF");
    const built = buildExtractiveBrief({
      assetKey: asset.assetId,
      assetName: sanitized.metadata.assetTitle ?? null,
      question: sanitized.metadata.researchQuestion,
      generatedAt: now().toISOString(),
      sources: sources.map((source, index) => ({
        label: `S${index + 1}`,
        title: source.title ?? null,
        domain: source.domain,
        url: source.canonicalUrl,
        publishedDate: source.publishedDate ?? null,
        retrievedAt: new Date(source.retrievedAt),
        contentHash: source.contentHash,
        text: source.excerpt ?? "",
      })),
    });

    const brief = await deps.store.createBrief({
      requestId: request.id,
      assetId: asset.id,
      assetVersionId: input.assetVersionId ?? null,
      revision: 1,
      content: built.content,
      sourceReferences: built.sourceReferences,
      generator: BRIEF_GENERATOR,
      briefHash: built.briefHash,
      status: "DRAFT",
      createdByIdentityId: actor.identity.id,
    });
    if (!brief) throw new ResearchError("INTERNAL", "Draft brief could not be persisted");

    await advance("READY_FOR_REVIEW");
    const updated = await deps.store.updateRequest(request.id, {
      status: "DRAFT_READY",
      stage: "READY_FOR_REVIEW",
      stageTimeline: [...timeline, { stage: "READY_FOR_REVIEW", at: now().toISOString() }],
      fetchedSourceCount: sources.length,
      completedAt: now(),
      failureReason: null,
    });

    await deps.audit({
      actorIdentityId: actor.identity.id,
      action: "RESEARCH_DRAFT_READY",
      resourceType: "ASSET",
      resourceId: asset.assetId,
      decision: "CHALLENGE",
      reason: `Draft brief ${brief.id} ready for human review (${sources.length} public sources)`,
      metadata: {
        source: "asset-intelligence",
        requestId: request.id,
        briefId: brief.id,
        briefHash: brief.briefHash,
        generator: BRIEF_GENERATOR,
        sourceCount: sources.length,
        domains: Array.from(new Set(sources.map(source => source.domain))).slice(0, 10),
        approvalRequired: true,
      },
    });

    return {
      request: updated ?? request,
      sources,
      brief,
      sharedFields: sanitized.sharedFields,
    };
  } catch (error) {
    const reason = isTinyFishError(error)
      ? describeTinyFishError(error)
      : error instanceof ResearchError
        ? error.message
        : error instanceof Error
          ? error.message
          : String(error);
    await deps.store.updateRequest(request.id, {
      status: "FAILED",
      stage: "FAILED",
      stageTimeline: [...timeline, { stage: "FAILED", at: now().toISOString() }],
      failureReason: `${reason}`.slice(0, 480),
      completedAt: now(),
    });
    await deps.audit({
      actorIdentityId: actor.identity.id,
      action: "RESEARCH_FAILED",
      resourceType: "ASSET",
      resourceId: asset.assetId,
      decision: "DENY",
      reason: `${reason}`.slice(0, 480),
      metadata: { source: "asset-intelligence", requestId: request.id, code: isTinyFishError(error) ? error.code : error instanceof ResearchError ? error.code : "UNKNOWN" },
    });
    if (isTinyFishError(error) && error.code === "RATE_LIMITED") {
      throw new ResearchError("RATE_LIMITED", reason, error.retryAfterMs);
    }
    if (error instanceof ResearchError) throw error;
    throw new ResearchError("PROVIDER_FAILED", reason);
  }
}

/* -------------------------------------------------------------- review flow */

export interface DecideBriefInput {
  actor: ResearchActor;
  asset: ResearchAsset;
  ownerOrganization: string | null;
  briefId: string;
  decision: "APPROVED" | "REJECTED";
  note?: string;
}

export interface DecideBriefResult {
  brief: ResearchBrief;
  request: ResearchRequest;
  anchor: AnchorBriefResult | null;
}

/**
 * Approve or reject a DRAFT brief. Approval is mandatory before a brief can be
 * associated with the asset, and the requester can never approve their own run
 * (separation of duties, the same rule the approval workflow enforces).
 */
export async function decideResearchBrief(input: DecideBriefInput, deps: ResearchDeps): Promise<DecideBriefResult> {
  const now = deps.now ?? (() => new Date());
  const { actor, asset } = input;

  if (!actor.identity) throw new ResearchError("FORBIDDEN", "A SAMPRAAN identity is required to review research");
  if (actor.identity.status !== "ACTIVE" || actor.identity.lifecycleState !== "VERIFIED") {
    throw new ResearchError("FORBIDDEN", "Only ACTIVE, VERIFIED identities may review research briefs");
  }

  const brief = await deps.store.getBrief(input.briefId);
  if (!brief) throw new ResearchError("NOT_FOUND", "Research brief not found");
  if (brief.assetId !== asset.id) throw new ResearchError("NOT_FOUND", "Research brief does not belong to this asset");

  const request = await deps.store.getRequest(brief.requestId);
  if (!request) throw new ResearchError("NOT_FOUND", "Research request not found");

  // A reviewer must be able to see the asset they are signing off on.
  const view = await authorizeAssetView(deps, actor, asset);
  if (view.decision !== "ALLOW") {
    await deps.audit({
      actorIdentityId: actor.identity.id,
      action: "RESEARCH_REVIEW_DENIED",
      resourceType: "ASSET",
      resourceId: asset.assetId,
      decision: "DENY",
      reason: view.reason,
      metadata: { source: "asset-intelligence", briefId: brief.id },
    });
    throw new ResearchError("FORBIDDEN", view.reason);
  }

  // Organization isolation applies to review too.
  if (actor.platformRole !== "admin" && (!input.ownerOrganization || input.ownerOrganization !== actor.identity.organization)) {
    await deps.audit({
      actorIdentityId: actor.identity.id,
      action: "RESEARCH_REVIEW_DENIED",
      resourceType: "ASSET",
      resourceId: asset.assetId,
      decision: "DENY",
      reason: "Cross-organization research review is not permitted",
      metadata: { source: "asset-intelligence", briefId: brief.id },
    });
    throw new ResearchError("FORBIDDEN", "Cross-organization research review is not permitted");
  }

  if (!isResearchReviewer(actor)) {
    await deps.audit({
      actorIdentityId: actor.identity.id,
      action: "RESEARCH_REVIEW_DENIED",
      resourceType: "ASSET",
      resourceId: asset.assetId,
      decision: "DENY",
      reason: `Role ${actor.roles[0] ?? actor.platformRole} may not approve research briefs`,
      metadata: { source: "asset-intelligence", briefId: brief.id, roles: actor.roles },
    });
    throw new ResearchError("FORBIDDEN", "Only administrators or managers may review research briefs");
  }

  if (request.requestedByIdentityId === actor.identity.id) {
    await deps.audit({
      actorIdentityId: actor.identity.id,
      action: "RESEARCH_REVIEW_DENIED",
      resourceType: "ASSET",
      resourceId: asset.assetId,
      decision: "DENY",
      reason: "Separation of duties: the requester may not review their own research",
      metadata: { source: "asset-intelligence", briefId: brief.id },
    });
    throw new ResearchError("FORBIDDEN", "Separation of duties: the requester may not approve their own research");
  }

  if (brief.status !== "DRAFT") {
    throw new ResearchError("CONFLICT", `This brief is already ${brief.status.toLowerCase()}`);
  }

  // Status-guarded write: exactly one reviewer can move a DRAFT out of DRAFT.
  const transitioned = await deps.store.updateBrief(
    brief.id,
    {
      status: input.decision,
      reviewerIdentityId: actor.identity.id,
      reviewedAt: now(),
      reviewNote: input.note?.slice(0, 300) ?? null,
    },
    "DRAFT"
  );
  if (!transitioned) throw new ResearchError("CONFLICT", "This brief was already decided by another reviewer");

  let anchor: AnchorBriefResult | null = null;
  if (input.decision === "APPROVED") {
    // Only the approved HASH enters the governance-recording workflow.
    anchor = await deps.anchorBrief({
      assetKey: asset.assetId,
      briefHash: brief.briefHash,
      reviewerDid: actor.identity.did,
    });
    const anchored = anchor.outcome === "ANCHORED";
    const finalBrief = isAnchored(anchor)
      ? await deps.store.updateBrief(brief.id, {
          onChainTxHash: anchor.transactionHash ?? null,
          onChainBlockNumber: anchor.blockNumber ?? null,
        })
      : transitioned;
    const updatedRequest = await deps.store.updateRequest(request.id, { status: "APPROVED", completedAt: now() });
    await deps.audit({
      actorIdentityId: actor.identity.id,
      action: "RESEARCH_BRIEF_APPROVED",
      resourceType: "ASSET",
      resourceId: asset.assetId,
      decision: "ALLOW",
      reason: `Research brief ${brief.id} (revision ${brief.revision}) approved by ${actor.identity.displayName}`,
      transactionHash: anchored ? anchor.transactionHash ?? null : null,
      blockNumber: anchored ? anchor.blockNumber ?? null : null,
      metadata: {
        source: "asset-intelligence",
        requestId: request.id,
        briefId: brief.id,
        revision: brief.revision,
        briefHash: brief.briefHash,
        reviewerDid: actor.identity.did,
        anchorOutcome: anchor.outcome,
        anchorReason: anchor.reason ?? null,
        note: input.note ?? null,
      },
    });
    return { brief: finalBrief ?? transitioned, request: updatedRequest ?? request, anchor };
  }

  const updatedRequest = await deps.store.updateRequest(request.id, { status: "REJECTED", completedAt: now() });
  await deps.audit({
    actorIdentityId: actor.identity.id,
    action: "RESEARCH_BRIEF_REJECTED",
    resourceType: "ASSET",
    resourceId: asset.assetId,
    decision: "DENY",
    reason: `Research brief ${brief.id} (revision ${brief.revision}) rejected by ${actor.identity.displayName}`,
    metadata: {
      source: "asset-intelligence",
      requestId: request.id,
      briefId: brief.id,
      revision: brief.revision,
      briefHash: brief.briefHash,
      reviewerDid: actor.identity.did,
      note: input.note ?? null,
    },
  });
  return { brief: transitioned, request: updatedRequest ?? request, anchor };
}

function isAnchored(anchor: AnchorBriefResult | null): anchor is AnchorBriefResult & { transactionHash?: string } {
  return anchor !== null && anchor.outcome === "ANCHORED";
}

export interface EditBriefInput {
  actor: ResearchActor;
  asset: ResearchAsset;
  briefId: string;
  content: string;
}

/**
 * Edit a DRAFT: writes a NEW revision and supersedes the previous one, so the
 * review history is preserved and the earlier hash remains checkable.
 */
export async function editResearchBrief(input: EditBriefInput, deps: ResearchDeps): Promise<ResearchBrief> {
  const now = deps.now ?? (() => new Date());
  const { actor, asset } = input;
  if (!actor.identity) throw new ResearchError("FORBIDDEN", "A SAMPRAAN identity is required to edit research");

  const brief = await deps.store.getBrief(input.briefId);
  if (!brief || brief.assetId !== asset.id) throw new ResearchError("NOT_FOUND", "Research brief not found");
  if (brief.status !== "DRAFT") throw new ResearchError("CONFLICT", `Only a draft brief can be edited (this one is ${brief.status.toLowerCase()})`);

  const request = await deps.store.getRequest(brief.requestId);
  if (!request) throw new ResearchError("NOT_FOUND", "Research request not found");

  const view = await authorizeAssetView(deps, actor, asset);
  if (view.decision !== "ALLOW") throw new ResearchError("FORBIDDEN", view.reason);

  const isRequester = request.requestedByIdentityId === actor.identity.id;
  if (!isRequester && !isResearchReviewer(actor)) {
    throw new ResearchError("FORBIDDEN", "Only the requester or an authorized reviewer may edit this draft");
  }

  const content = input.content.trim();
  if (content.length < 20 || content.length > 40_000) {
    throw new ResearchError("CONFLICT", "Brief content must be between 20 and 40,000 characters");
  }

  const references = (brief.sourceReferences as BriefSourceReference[] | null) ?? [];
  const revision = brief.revision + 1;
  const created = await deps.store.createBrief({
    requestId: brief.requestId,
    assetId: brief.assetId,
    assetVersionId: brief.assetVersionId,
    revision,
    content,
    sourceReferences: references,
    // Human edit: provenance must say so, never claim extraction or an LLM.
    generator: "HUMAN_EDITED_DRAFT",
    briefHash: computeBriefHash(content, references),
    status: "DRAFT",
    createdByIdentityId: actor.identity.id,
  });
  if (!created) throw new ResearchError("INTERNAL", "The edited revision could not be persisted");

  await deps.store.updateBrief(brief.id, { status: "SUPERSEDED", supersededById: created.id });
  await deps.audit({
    actorIdentityId: actor.identity.id,
    action: "RESEARCH_BRIEF_EDITED",
    resourceType: "ASSET",
    resourceId: asset.assetId,
    decision: "ALLOW",
    reason: `Draft revision ${revision} created by ${actor.identity.displayName}`,
    metadata: {
      source: "asset-intelligence",
      requestId: brief.requestId,
      previousBriefId: brief.id,
      previousHash: brief.briefHash,
      briefId: created.id,
      briefHash: created.briefHash,
      revision,
    },
  });
  return created;
}

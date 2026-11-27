/**
 * SAMPRAAN Asset Intelligence — research router.
 *
 * Every procedure resolves the actor, the asset and its organization
 * SERVER-SIDE, then reuses the existing authorization gate
 * (evaluateContentAccess → RBAC + ABAC + classification + lifecycle) before it
 * touches a research row. The client only ever names an asset/brief and
 * supplies a bounded question or draft text.
 *
 * TinyFish never participates in any authorization decision here: it supplies
 * public content, and every access/approval decision is SAMPRAAN's.
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { protectedProcedure, router } from "../../_core/trpc";
import {
  createAuditEvent,
  getAssetById,
  getIdentityById,
  getIdentityByLinkedUserId,
  getIdentityRolesAndPermissions,
  listActiveAssetAccessGrants,
} from "../../db";
import { anchoringService } from "../blockchain/anchoring.service";
import { hasValidStepUp } from "../did/did-auth.service";
import { getTinyFishClient, describeTinyFish } from "./tinyfish.client";
import { researchStore } from "./research.store";
import { checkResearchThrottle, recordResearchStart } from "./research-throttle";
import { isPublicHttpUrl } from "./url-guard";
import { RESEARCH_STAGES, ResearchError, assertResearchAccess, decideResearchBrief, editResearchBrief, startAssetResearch, type ResearchActor, type ResearchAsset, type ResearchDeps } from "./research.service";
import { SHAREABLE_FIELDS } from "./sanitization";

type Ctx = { user: { id: number; openId: string; role: string } };

/** Resolve the session's SAMPRAAN identity + RBAC envelope (server-side only). */
async function resolveActor(ctx: Ctx): Promise<ResearchActor> {
  const identity = await getIdentityByLinkedUserId(ctx.user.id);
  const { roles, permissions } = identity
    ? await getIdentityRolesAndPermissions(identity.id)
    : { roles: [] as string[], permissions: [] as string[] };
  return {
    platformUserId: ctx.user.id,
    openId: ctx.user.openId,
    platformRole: ctx.user.role === "admin" ? "admin" : "user",
    identity: identity
      ? {
          id: identity.id,
          did: identity.did,
          displayName: identity.displayName,
          organization: identity.organization,
          status: identity.status as "ACTIVE" | "SUSPENDED" | "REVOKED",
          lifecycleState: identity.lifecycleState as "PENDING" | "VERIFIED" | "SUSPENDED" | "DEACTIVATED",
        }
      : null,
    roles,
    permissions: ctx.user.role === "admin" ? Array.from(new Set([...permissions, "administration:manage"])) : permissions,
  };
}

const toResearchAsset = (asset: NonNullable<Awaited<ReturnType<typeof getAssetById>>>): ResearchAsset => ({
  id: asset.id,
  assetId: asset.assetId,
  name: asset.name,
  type: asset.type,
  classification: asset.classification as ResearchAsset["classification"],
  status: asset.status as ResearchAsset["status"],
  ownerIdentityId: asset.ownerIdentityId,
  custodianIdentityId: asset.custodianIdentityId,
});

/** Resolve the logical asset + its owner organization, or fail closed. */
async function resolveAsset(assetRowId: string): Promise<{ asset: ResearchAsset; ownerOrganization: string | null }> {
  const row = await getAssetById(assetRowId);
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Asset not found" });
  const owner = await getIdentityById(row.ownerIdentityId);
  return { asset: toResearchAsset(row), ownerOrganization: owner?.organization ?? null };
}

/** Shared dependencies: the real client, store, audit trail and anchoring. */
function buildDeps(): ResearchDeps {
  return {
    client: getTinyFishClient(),
    store: researchStore,
    audit: input =>
      createAuditEvent({
        actorIdentityId: input.actorIdentityId,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        decision: input.decision,
        reason: input.reason ?? null,
        transactionHash: input.transactionHash ?? null,
        blockNumber: input.blockNumber ?? null,
        metadata: input.metadata ?? null,
      }).catch(() => undefined),
    anchorBrief: input => anchoringService.anchorResearchBrief(input),
    isPublicUrl: url => isPublicHttpUrl(url),
    // The provider's own Fetch rejects private space too; this guard is ours.
    stepUpProbe: (identityId, purpose) => hasValidStepUp(identityId, purpose),
    grantProbe: (assetRowId, identityId) =>
      listActiveAssetAccessGrants(assetRowId, identityId).then(rows => rows.map(row => row.permission)),
  };
}

/** Translate service/provider failures into safe tRPC errors. */
function toTrpcError(error: unknown): never {
  if (error instanceof ResearchError) {
    const message = error.message.slice(0, 480);
    switch (error.code) {
      case "NOT_CONFIGURED":
        throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Asset Intelligence is not configured on this deployment (TINYFISH_API_KEY is unset)" });
      case "UNAUTHORIZED":
        throw new TRPCError({ code: "UNAUTHORIZED", message });
      case "FORBIDDEN":
        throw new TRPCError({ code: "FORBIDDEN", message });
      case "NOT_FOUND":
        throw new TRPCError({ code: "NOT_FOUND", message });
      case "SANITIZATION_BLOCKED":
        throw new TRPCError({ code: "BAD_REQUEST", message });
      case "DUPLICATE":
      case "CONFLICT":
        throw new TRPCError({ code: "CONFLICT", message });
      case "RATE_LIMITED":
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: `${message}${error.retryAfterMs ? ` — retry in ${Math.ceil(error.retryAfterMs / 60000)} min` : ""}`,
        });
      case "NO_SOURCES":
        throw new TRPCError({ code: "BAD_GATEWAY", message });
      case "PROVIDER_FAILED":
        throw new TRPCError({ code: "BAD_GATEWAY", message: `Public research provider failed: ${message}` });
      default:
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "The research operation could not be completed safely" });
    }
  }
  throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "The research operation could not be completed safely" });
}

/** Public projection: never leaks storage internals or encryption envelopes. */
function publicSource(source: {
  id: string;
  position: number;
  title: string | null;
  canonicalUrl: string;
  domain: string;
  contentHash: string;
  publishedDate: string | null;
  retrievedAt: Date;
  excerpt: string | null;
}) {
  return {
    id: source.id,
    position: source.position,
    label: `S${source.position}`,
    title: source.title,
    url: source.canonicalUrl,
    domain: source.domain,
    contentHash: source.contentHash,
    publishedDate: source.publishedDate,
    retrievedAt: source.retrievedAt,
    excerpt: source.excerpt,
  };
}

export const assetIntelligenceRouter = router({
  /**
   * Deployment capability probe. Returns the PRESENCE of the provider
   * credential only — never the credential, never a prefix of it.
   */
  capabilities: protectedProcedure.query(() => {
    const client = getTinyFishClient();
    let description: ReturnType<typeof describeTinyFish> | null = null;
    try {
      description = describeTinyFish();
    } catch {
      description = null;
    }
    return {
      provider: "TINYFISH" as const,
      configured: client.configured,
      searchEndpoint: description?.searchEndpoint ?? null,
      fetchEndpoint: description?.fetchEndpoint ?? null,
      stages: RESEARCH_STAGES,
      shareableFields: SHAREABLE_FIELDS,
      approvals: {
        mandatory: true,
        separationOfDuties: true,
        reviewers: ["ADMIN", "MANAGER"],
      },
      // Stated as data so the UI cannot over-claim what the provider is used for.
      externalUsage: "public metadata and public page retrieval only",
    };
  }),

  /** Start a research run for one asset. */
  start: protectedProcedure
    .input(
      z.object({
        assetId: z.string().uuid(),
        question: z.string().trim().min(12).max(300),
        keywords: z.array(z.string().trim().min(2).max(60)).max(8).optional(),
        industry: z.string().trim().min(2).max(80).optional(),
        geography: z.string().trim().min(2).max(80).optional(),
        includeTitle: z.boolean().default(false),
        assetVersionId: z.string().uuid().nullish(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const actor = await resolveActor(ctx);
      if (!actor.identity) throw new TRPCError({ code: "FORBIDDEN", message: "A SAMPRAAN identity is required to request research" });
      const { asset, ownerOrganization } = await resolveAsset(input.assetId);
      const deps = buildDeps();

      const throttle = checkResearchThrottle(actor.identity.id);
      if (!throttle.allowed) {
        // Count denied attempts too, so a blocked actor cannot hammer the limit.
        recordResearchStart(actor.identity.id);
        toTrpcError(new ResearchError("RATE_LIMITED", throttle.reason ?? "Research rate limit reached", throttle.retryAfterMs));
      }
      recordResearchStart(actor.identity.id);

      try {
        const result = await startAssetResearch(
          {
            actor,
            asset,
            ownerOrganization,
            question: input.question,
            keywords: input.keywords,
            industry: input.industry,
            geography: input.geography,
            includeTitle: input.includeTitle,
            assetVersionId: input.assetVersionId ?? null,
            throttle,
          },
          deps
        );
        return {
          request: result.request,
          sharedFields: result.sharedFields,
          brief: result.brief,
          sources: result.sources.map(publicSource),
        };
      } catch (error) {
        toTrpcError(error);
      }
    }),

  /** Poll the status of a research run. */
  status: protectedProcedure.input(z.object({ requestId: z.string().uuid() })).query(async ({ ctx, input }) => {
    const actor = await resolveActor(ctx);
    const request = await researchStore.getRequest(input.requestId);
    if (!request) throw new TRPCError({ code: "NOT_FOUND", message: "Research request not found" });
    const { asset, ownerOrganization } = await resolveAsset(request.assetId);
    try {
      await assertResearchAccess(actor, asset, ownerOrganization, buildDeps());
    } catch (error) {
      toTrpcError(error);
    }
    return {
      id: request.id,
      assetId: asset.id,
      assetKey: asset.assetId,
      assetVersionId: request.assetVersionId,
      status: request.status,
      stage: request.stage,
      stageTimeline: request.stageTimeline ?? [],
      question: request.question,
      sharedFields: request.sharedFields,
      searchResultCount: request.searchResultCount,
      fetchedSourceCount: request.fetchedSourceCount,
      failureReason: request.failureReason,
      requestedByIdentityId: request.requestedByIdentityId,
      createdAt: request.createdAt,
      startedAt: request.startedAt,
      completedAt: request.completedAt,
    };
  }),

  /** Full result: request + sources + every brief revision (newest first). */
  result: protectedProcedure.input(z.object({ requestId: z.string().uuid() })).query(async ({ ctx, input }) => {
    const actor = await resolveActor(ctx);
    const request = await researchStore.getRequest(input.requestId);
    if (!request) throw new TRPCError({ code: "NOT_FOUND", message: "Research request not found" });
    const { asset, ownerOrganization } = await resolveAsset(request.assetId);
    try {
      await assertResearchAccess(actor, asset, ownerOrganization, buildDeps());
    } catch (error) {
      toTrpcError(error);
    }
    const [sources, briefs] = await Promise.all([researchStore.listSources(request.id), researchStore.listBriefs(request.id)]);
    return {
      request: {
        id: request.id,
        assetId: asset.id,
        assetKey: asset.assetId,
        assetVersionId: request.assetVersionId,
        status: request.status,
        stage: request.stage,
        stageTimeline: request.stageTimeline ?? [],
        question: request.question,
        sharedFields: request.sharedFields,
        requestedByIdentityId: request.requestedByIdentityId,
        createdAt: request.createdAt,
        completedAt: request.completedAt,
        failureReason: request.failureReason,
      },
      sources: sources.map(publicSource),
      briefs: briefs.map(brief => ({
        id: brief.id,
        revision: brief.revision,
        content: brief.content,
        sourceReferences: brief.sourceReferences,
        generator: brief.generator,
        briefHash: brief.briefHash,
        status: brief.status,
        createdByIdentityId: brief.createdByIdentityId,
        reviewerIdentityId: brief.reviewerIdentityId,
        reviewedAt: brief.reviewedAt,
        reviewNote: brief.reviewNote,
        onChainTxHash: brief.onChainTxHash,
        onChainBlockNumber: brief.onChainBlockNumber,
        supersededById: brief.supersededById,
        createdAt: brief.createdAt,
      })),
    };
  }),

  /** One public source (authorized readers of the parent request). */
  source: protectedProcedure.input(z.object({ sourceId: z.string().uuid() })).query(async ({ ctx, input }) => {
    const actor = await resolveActor(ctx);
    const source = await researchStore.getSource(input.sourceId);
    if (!source) throw new TRPCError({ code: "NOT_FOUND", message: "Research source not found" });
    const request = await researchStore.getRequest(source.requestId);
    if (!request) throw new TRPCError({ code: "NOT_FOUND", message: "Research request not found" });
    const { asset, ownerOrganization } = await resolveAsset(request.assetId);
    try {
      await assertResearchAccess(actor, asset, ownerOrganization, buildDeps());
    } catch (error) {
      toTrpcError(error);
    }
    return publicSource(source);
  }),

  /** Edit a draft: creates a new revision, supersedes the previous one. */
  editDraft: protectedProcedure
    .input(z.object({ briefId: z.string().uuid(), content: z.string().min(20).max(40_000) }))
    .mutation(async ({ ctx, input }) => {
      const actor = await resolveActor(ctx);
      const brief = await researchStore.getBrief(input.briefId);
      if (!brief) throw new TRPCError({ code: "NOT_FOUND", message: "Research brief not found" });
      const { asset } = await resolveAsset(brief.assetId);
      try {
        const updated = await editResearchBrief({ actor, asset, briefId: input.briefId, content: input.content }, buildDeps());
        return updated;
      } catch (error) {
        toTrpcError(error);
      }
    }),

  /** Approve a draft (human review is mandatory; requester ≠ reviewer). */
  approve: protectedProcedure
    .input(z.object({ briefId: z.string().uuid(), note: z.string().trim().max(300).optional() }))
    .mutation(async ({ ctx, input }) => {
      const actor = await resolveActor(ctx);
      const brief = await researchStore.getBrief(input.briefId);
      if (!brief) throw new TRPCError({ code: "NOT_FOUND", message: "Research brief not found" });
      const { asset, ownerOrganization } = await resolveAsset(brief.assetId);
      try {
        return await decideResearchBrief(
          { actor, asset, ownerOrganization, briefId: input.briefId, decision: "APPROVED", note: input.note },
          buildDeps()
        );
      } catch (error) {
        toTrpcError(error);
      }
    }),

  /** Reject a draft with a mandatory reason. */
  reject: protectedProcedure
    .input(z.object({ briefId: z.string().uuid(), reason: z.string().trim().min(3).max(300) }))
    .mutation(async ({ ctx, input }) => {
      const actor = await resolveActor(ctx);
      const brief = await researchStore.getBrief(input.briefId);
      if (!brief) throw new TRPCError({ code: "NOT_FOUND", message: "Research brief not found" });
      const { asset, ownerOrganization } = await resolveAsset(brief.assetId);
      try {
        return await decideResearchBrief(
          { actor, asset, ownerOrganization, briefId: input.briefId, decision: "REJECTED", note: input.reason },
          buildDeps()
        );
      } catch (error) {
        toTrpcError(error);
      }
    }),

  /** Research history for one asset (authorized readers only). */
  history: protectedProcedure
    .input(z.object({ assetId: z.string().uuid(), limit: z.number().int().min(1).max(50).default(20) }))
    .query(async ({ ctx, input }) => {
      const actor = await resolveActor(ctx);
      const { asset, ownerOrganization } = await resolveAsset(input.assetId);
      try {
        await assertResearchAccess(actor, asset, ownerOrganization, buildDeps());
      } catch (error) {
        toTrpcError(error);
      }
      const requests = await researchStore.listRequestsForAsset(asset.id, input.limit);
      const withBriefs = await Promise.all(
        requests.map(async request => {
          const briefs = await researchStore.listBriefs(request.id);
          const current = briefs[0] ?? null;
          return {
            id: request.id,
            status: request.status,
            question: request.question,
            requestedByIdentityId: request.requestedByIdentityId,
            assetVersionId: request.assetVersionId,
            createdAt: request.createdAt,
            completedAt: request.completedAt,
            failureReason: request.failureReason,
            sharedFields: request.sharedFields,
            brief: current
              ? {
                  id: current.id,
                  revision: current.revision,
                  status: current.status,
                  briefHash: current.briefHash,
                  generator: current.generator,
                  reviewerIdentityId: current.reviewerIdentityId,
                  reviewedAt: current.reviewedAt,
                  onChainTxHash: current.onChainTxHash,
                }
              : null,
          };
        })
      );
      return { assetId: asset.id, assetKey: asset.assetId, requests: withBriefs };
    }),
});

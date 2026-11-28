/**
 * AI router.
 *
 * Every procedure authenticates first, resolves the actor from the session and
 * enforces asset scope server-side. Model output is advisory: it is audited,
 * labelled with its provider and grounding status, and never mutates state.
 */
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "../../_core/trpc";
import { createAuditEvent, getAssetById } from "../../db";
import { requireActor } from "../authorization/actor.service";
import { aiStatus } from "./gateway";
import { canExplainProvenance, explainProvenance } from "./provenance-intelligence";
import { listAgentTools } from "./tool-gateway";

export const aiRouter = router({
  /** Configuration + available agent tools. No endpoint, key or model secret. */
  status: protectedProcedure.query(async ({ ctx }) => {
    await requireActor(ctx.user);
    return { ...aiStatus(), tools: listAgentTools() };
  }),

  /**
   * Evidence-grounded provenance explanation. This is a mutation because it
   * may call a model and always writes an audit row.
   */
  provenanceExplain: protectedProcedure
    .input(z.object({ assetId: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const actor = await requireActor(ctx.user);
      const asset = await getAssetById(input.assetId);
      if (!asset) throw new TRPCError({ code: "NOT_FOUND", message: "Asset not found" });

      if (!canExplainProvenance(actor, asset)) {
        await createAuditEvent({
          actorIdentityId: actor.id,
          action: "AI_PROVENANCE_EXPLAINED",
          resourceType: "ASSET",
          resourceId: asset.assetId,
          decision: "DENY",
          reason: "Actor is not the owner, custodian, auditor or admin of this asset",
          metadata: { source: "ai-provenance", assetRowId: asset.id },
        }).catch(() => undefined);
        throw new TRPCError({ code: "FORBIDDEN", message: "You cannot explain provenance for this asset" });
      }

      const explanation = await explainProvenance({ assetRowId: asset.id, actor });
      if (!explanation) throw new TRPCError({ code: "NOT_FOUND", message: "Asset not found" });

      await createAuditEvent({
        actorIdentityId: actor.id,
        action: "AI_PROVENANCE_EXPLAINED",
        resourceType: "ASSET",
        resourceId: asset.assetId,
        decision: "ALLOW",
        reason: "Provenance explanation generated from indexed evidence",
        metadata: {
          source: "ai-provenance",
          providerId: explanation.model.providerId,
          model: explanation.model.model,
          degraded: explanation.model.degraded,
          grounding: explanation.model.grounding,
          factCount: explanation.facts.length,
          txCount: explanation.evidence.transactionHashes.length,
        },
      }).catch(() => undefined);

      return explanation;
    }),
});

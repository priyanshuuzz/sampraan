/**
 * Compliance evidence pack router (M1).
 *
 * Authorization happens first on every procedure: authenticated session →
 * shared actor gate → ADMIN/AUDITOR role → non-empty organization. The
 * organization is taken from the actor's identity, never from input, and every
 * read/write is scoped to it. Creation and export are audited; the audit row
 * carries counts and hashes, never evidence text.
 */
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "../../_core/trpc";
import { createAuditEvent } from "../../db";
import type { Actor } from "../authorization/actor.service";
import { actorReferenceFor, computePackHash, verifyPackHash } from "./evidence.pack";
import { buildAdvisoryNarrative, deterministicNarrative } from "./evidence.narrative";
import { canExportEvidence, requireEvidenceActor } from "./evidence.authorization";
import { collectEvidence, type EvidenceRequest } from "./evidence.collect";
import { buildEvidenceExport, EXPORT_FORMATS } from "./evidence.export";
import { createDatabaseEvidenceSource } from "./evidence.source";
import {
  findEvidencePack,
  insertEvidencePack,
  listEvidencePacks,
  markEvidencePackExported,
  type EvidencePackRecord,
} from "./evidence.store";
import {
  EVIDENCE_CATEGORIES,
  EVIDENCE_CATEGORY_LABELS,
  type AdvisoryNarrative,
  type EvidencePack,
  type EvidencePackSummary,
  type PackContents,
} from "./evidence.types";

const categoryEnum = z.enum(EVIDENCE_CATEGORIES);

const scopeInput = z
  .object({
    categories: z.array(categoryEnum).min(1).max(EVIDENCE_CATEGORIES.length),
    assetRowIds: z.array(z.string().uuid()).max(100).optional(),
    from: z.string().datetime({ offset: true }).optional(),
    to: z.string().datetime({ offset: true }).optional(),
  })
  .strict()
  .refine(value => !value.from || !value.to || value.from <= value.to, {
    message: "from must not be after to",
  });

type ScopeInput = z.infer<typeof scopeInput>;

function toRequest(organization: string, input: ScopeInput): EvidenceRequest {
  return {
    organization,
    categories: input.categories,
    assetRowIds: input.assetRowIds,
    from: input.from ?? null,
    to: input.to ?? null,
  };
}

async function audit(
  actor: Actor,
  packId: string,
  decision: "ALLOW" | "DENY",
  action: string,
  reason: string,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  await createAuditEvent({
    actorIdentityId: actor.id,
    action,
    resourceType: "EVIDENCE_PACK",
    resourceId: packId,
    decision,
    reason,
    metadata: { source: "compliance-evidence", organization: actor.organization, ...metadata },
  }).catch(() => undefined);
}

function recordToPack(record: EvidencePackRecord): EvidencePack {
  return {
    packId: record.packId,
    organization: record.organization,
    generatedAt: (record.createdAt ?? new Date()).toISOString(),
    requestedBy: {
      identityId: record.requestedByIdentityId,
      actorReference:
        actorReferenceFor(record.requestedByIdentityId, record.organization) ?? "idn_unknown",
    },
    integrityHash: record.integrityHash,
    contents: record.contents,
    advisory: record.advisory,
    exportedAt: record.lastExportedAt ? new Date(record.lastExportedAt).toISOString() : null,
    exportCount: record.exportCount,
  };
}

function summarise(record: EvidencePackRecord): EvidencePackSummary {
  return {
    packId: record.packId,
    organization: record.organization,
    generatedAt: (record.createdAt ?? new Date()).toISOString(),
    categories: record.contents.scope.categories,
    counts: record.contents.counts,
    integrityHash: record.integrityHash,
    exportedAt: record.lastExportedAt ? new Date(record.lastExportedAt).toISOString() : null,
    exportCount: record.exportCount,
  };
}

function newPackId(hash: string): string {
  // Hash prefix makes the id evidence-derived; the suffix keeps ids unique when
  // the same evidence set is packed twice.
  return `EVP-${hash.slice(0, 12).toUpperCase()}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
}

async function loadScopedPack(organization: string, packId: string): Promise<EvidencePackRecord> {
  const record = await findEvidencePack(organization, packId);
  // NOT_FOUND (not FORBIDDEN): a pack in another organization must not be
  // distinguishable from one that does not exist.
  if (!record) throw new TRPCError({ code: "NOT_FOUND", message: "Evidence pack not found" });
  if (record.organization !== organization) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Evidence pack not found" });
  }
  return record;
}

export const complianceRouter = router({
  /** Catalogue for the UI: categories and what each one covers. */
  categories: protectedProcedure.query(async ({ ctx }) => {
    await requireEvidenceActor(ctx.user);
    return EVIDENCE_CATEGORIES.map(category => ({
      id: category,
      label: EVIDENCE_CATEGORY_LABELS[category],
    }));
  }),

  /**
   * Dry run: collect and hash without persisting. Deterministic narrative only,
   * so preview never calls a model and never writes an audit row.
   */
  preview: protectedProcedure.input(scopeInput).query(async ({ ctx, input }) => {
    const { organization } = await requireEvidenceActor(ctx.user);
    const source = createDatabaseEvidenceSource();
    const contents: PackContents = await collectEvidence(source, toRequest(organization, input));
    const integrityHash = computePackHash(contents);
    return {
      organization,
      integrityHash,
      contents,
      advisory: {
        advisory: true as const,
        text: deterministicNarrative(contents),
        deterministic: true,
        providerId: "deterministic",
        model: "none",
        degraded: true,
        grounding: "not_attempted" as const,
        latencyMs: 0,
        note: "Preview uses the deterministic narrative; a model is only consulted on creation.",
      },
    };
  }),

  /** Persist a pack. Creation is audited with counts and the integrity hash. */
  create: protectedProcedure.input(scopeInput).mutation(async ({ ctx, input }) => {
    const { actor, organization } = await requireEvidenceActor(ctx.user);
    const source = createDatabaseEvidenceSource();
    const contents = await collectEvidence(source, toRequest(organization, input));
    const advisory: AdvisoryNarrative = await buildAdvisoryNarrative({ actor, contents });
    const integrityHash = computePackHash(contents);
    const packId = newPackId(integrityHash);

    const record = await insertEvidencePack({
      packId,
      organization,
      requestedByIdentityId: actor.id,
      contents,
      advisory,
      integrityHash,
    });

    await audit(actor, packId, "ALLOW", "EVIDENCE_PACK_CREATED", "Evidence pack generated from organization-scoped records", {
      packId,
      integrityHash,
      itemCount: contents.counts.items,
      anchoredCount: contents.counts.anchored,
      recordedCount: contents.counts.recorded,
      unavailableCount: contents.counts.unavailableCategories,
      categories: contents.scope.categories,
      aiGrounding: advisory.grounding,
      aiDegraded: advisory.degraded,
    });

    return recordToPack(record);
  }),

  /** Pack metadata for the current organization only. */
  list: protectedProcedure
    .input(z.object({ limit: z.number().int().min(1).max(100).default(25) }).optional())
    .query(async ({ ctx, input }) => {
      const { organization } = await requireEvidenceActor(ctx.user);
      const records = await listEvidencePacks(organization, input?.limit ?? 25);
      return records.map(summarise);
    }),

  /** One pack, organization-scoped. */
  get: protectedProcedure.input(z.object({ packId: z.string().min(4).max(64) })).query(async ({ ctx, input }) => {
    const { organization } = await requireEvidenceActor(ctx.user);
    const record = await loadScopedPack(organization, input.packId);
    return recordToPack(record);
  }),

  /**
   * Re-verify the stored pack against its integrity hash. Pure read: no audit
   * row and no mutation, so it can be called by an auditor at any time.
   */
  verify: protectedProcedure.input(z.object({ packId: z.string().min(4).max(64) })).query(async ({ ctx, input }) => {
    const { organization } = await requireEvidenceActor(ctx.user);
    const record = await loadScopedPack(organization, input.packId);
    const recomputed = computePackHash(record.contents);
    return {
      packId: record.packId,
      organization: record.organization,
      algorithm: "sha256",
      storedHash: record.integrityHash,
      recomputedHash: recomputed,
      valid: verifyPackHash(record.contents, record.integrityHash),
      itemCount: record.contents.counts.items,
      verifiedAt: new Date().toISOString(),
    };
  }),

  /** Authorized download. Same authorization decision as creation. */
  export: protectedProcedure
    .input(
      z
        .object({
          packId: z.string().min(4).max(64),
          format: z.enum(EXPORT_FORMATS).default("json"),
        })
        .strict(),
    )
    .mutation(async ({ ctx, input }) => {
      const { actor, organization } = await requireEvidenceActor(ctx.user);
      if (!canExportEvidence({ actor, organization })) {
        await audit(actor, input.packId, "DENY", "EVIDENCE_PACK_EXPORT_DENIED", "Actor may not export evidence packs");
        throw new TRPCError({ code: "FORBIDDEN", message: "You may not export evidence packs" });
      }
      const record = await loadScopedPack(organization, input.packId);
      const pack = recordToPack(record);
      const exported = buildEvidenceExport(pack, input.format);
      await markEvidencePackExported(organization, record.packId);
      await audit(actor, record.packId, "ALLOW", "EVIDENCE_PACK_EXPORTED", "Evidence pack exported", {
        packId: record.packId,
        format: exported.format,
        exportContentHash: exported.contentHash,
        integrityHash: record.integrityHash,
        itemCount: record.contents.counts.items,
      });
      return exported;
    }),
});

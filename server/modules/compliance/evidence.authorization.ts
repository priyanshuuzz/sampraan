/**
 * Evidence pack authorization.
 *
 * Reuses the shared actor gate (`requireActor`) — there is no second
 * session→identity implementation. On top of it, evidence access requires:
 *  - an ADMIN or AUDITOR role (an authenticated USER is not enough);
 *  - a non-empty organization on the actor's own identity record, which is the
 *    ONLY tenant boundary accepted (never a client-supplied organization).
 */
import { TRPCError } from "@trpc/server";
import type { Actor } from "../authorization/actor.service";
import { requireActor } from "../authorization/actor.service";

export const EVIDENCE_ROLES = ["ADMIN", "AUDITOR"] as const;

export interface EvidenceActor {
  actor: Actor;
  organization: string;
}

export async function requireEvidenceActor(user: { id: number } | null): Promise<EvidenceActor> {
  const actor = await requireActor(user);
  const allowed = EVIDENCE_ROLES.some(role => actor.roles.includes(role));
  if (!allowed) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Compliance evidence requires the ADMIN or AUDITOR role",
    });
  }
  const organization = (actor.organization ?? "").trim();
  if (!organization) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Your identity has no organization; evidence packs are organization-scoped",
    });
  }
  return { actor, organization };
}

/** Export is the same authorization decision as creation — no weaker path. */
export function canExportEvidence(subject: EvidenceActor): boolean {
  return EVIDENCE_ROLES.some(role => subject.actor.roles.includes(role));
}

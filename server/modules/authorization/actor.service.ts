/**
 * Shared session→actor resolution.
 *
 * This is the single authorization entry point for "who is acting". It was
 * extracted from the governance router so AI and future modules cannot grow a
 * parallel (and subtly different) copy of the lifecycle gate.
 *
 * Rules (unchanged from governance, document §19):
 *  - the actor is ALWAYS derived from the session user id, never from input;
 *  - a session without a linked SAMPRAAN identity is rejected;
 *  - only VERIFIED + ACTIVE identities may perform protected operations
 *    (defends against read-model drift vs the session gate);
 *  - roles and permissions are read from the database at call time.
 */
import { TRPCError } from "@trpc/server";
import { getIdentityByLinkedUserId, getIdentityRolesAndPermissions } from "../../db";

export type Actor = NonNullable<Awaited<ReturnType<typeof getIdentityByLinkedUserId>>> & {
  roles: string[];
  permissions: string[];
};

export async function requireActor(user: { id: number } | null): Promise<Actor> {
  if (!user) throw new TRPCError({ code: "UNAUTHORIZED", message: "Authentication required" });
  const identity = await getIdentityByLinkedUserId(user.id);
  if (!identity) {
    throw new TRPCError({ code: "FORBIDDEN", message: "No SAMPRAAN identity is linked to this session" });
  }
  if (identity.lifecycleState !== "VERIFIED" || identity.status !== "ACTIVE") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: `Identity lifecycle is ${identity.lifecycleState}; protected operations are blocked`,
    });
  }
  const { roles, permissions } = await getIdentityRolesAndPermissions(identity.id);
  return Object.assign(identity, { roles, permissions });
}

export function hasRole(actor: Actor, role: string): boolean {
  return actor.roles.includes(role);
}

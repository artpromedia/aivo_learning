/**
 * F2 — server-owned party resolution. A caller never names their own party:
 * each party is derived from the verified JWT subject against the live rows
 * (learners.parent_id, learner_parents seats, users.role + users.tenant_id,
 * the candidate record's guardian). A JWT role is a hint for the admin
 * parties only; the users row is the authority, so a removed assignment is
 * refused on the very next request.
 */
import type { LearnerContinuityTransition } from "@aivo/db";
import type { AuthUser } from "../../auth.js";
import { loadActorUser, type Db, type LearnerSummary, type TransitionContext } from "./context.js";
import { ADMIN_ROLES, PLATFORM_ROLES, normalizeRole, type ContinuityParty } from "./state.js";

export interface PartyResolution {
  parties: Set<ContinuityParty>;
  /** The caller belongs to the learner's tenant or the destination tenant (403 vs 404). */
  inScope: boolean;
}

export async function resolveParties(
  db: Db,
  claims: Pick<AuthUser, "sub" | "tenantId" | "role">,
  transition: Pick<LearnerContinuityTransition, "destinationTenantId" | "kind" | "request" | "requestedBy">,
  ctx: Pick<TransitionContext, "learner" | "seats">,
  candidateLearner: LearnerSummary | null,
): Promise<PartyResolution> {
  const parties = new Set<ContinuityParty>();
  const role = normalizeRole(claims.role);
  const actor = await loadActorUser(db, claims.sub);
  const live = actor && !actor.deactivatedAt ? actor : null;
  const liveRole = live ? normalizeRole(live.role) : "";

  if (PLATFORM_ROLES.has(role) && liveRole && PLATFORM_ROLES.has(liveRole)) {
    parties.add("platform_reviewer");
  }
  if (ctx.learner.parentId === claims.sub && claims.tenantId === ctx.learner.tenantId) {
    parties.add("source_guardian");
  }
  if (
    !parties.has("source_guardian") &&
    ctx.seats.some((s) => !s.isPrimary && s.userId === claims.sub && ["ACCEPTED", "ACTIVE"].includes(s.status))
  ) {
    parties.add("second_guardian");
  }
  if (
    ADMIN_ROLES.has(role) &&
    live &&
    ADMIN_ROLES.has(liveRole) &&
    transition.destinationTenantId &&
    live.tenantId === transition.destinationTenantId &&
    claims.tenantId === transition.destinationTenantId
  ) {
    parties.add("destination_admin");
  }
  if (
    transition.kind === "duplicate_review" &&
    candidateLearner &&
    candidateLearner.parentId === claims.sub &&
    claims.tenantId === candidateLearner.tenantId
  ) {
    parties.add("destination_guardian");
  }
  const inScope =
    parties.size > 0 ||
    claims.tenantId === ctx.learner.tenantId ||
    (!!transition.destinationTenantId && claims.tenantId === transition.destinationTenantId);
  return { parties, inScope };
}

/**
 * Re-verify that an actor STILL holds `party` (used at commit, where a
 * decision recorded earlier must not carry authority its holder has since
 * lost — a removed admin assignment or a moved parent_id).
 */
export async function actorStillHoldsParty(
  db: Db,
  party: ContinuityParty,
  actor: { actorId: string; actorRole: string; actorTenantId: string | null },
  transition: Pick<LearnerContinuityTransition, "destinationTenantId" | "kind" | "request" | "requestedBy">,
  ctx: Pick<TransitionContext, "learner" | "seats">,
  candidateLearner: LearnerSummary | null,
): Promise<boolean> {
  const resolved = await resolveParties(
    db,
    { sub: actor.actorId, tenantId: actor.actorTenantId ?? "", role: actor.actorRole },
    transition,
    ctx,
    candidateLearner,
  );
  return resolved.parties.has(party);
}

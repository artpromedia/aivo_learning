/**
 * Server-side parent→learner access resolution for server components.
 *
 * The learner-profile layout is a React server component: it CANNOT loop back
 * through its own HTTP BFF the way client code does (`fetch("/api/bff/…")`
 * has no absolute origin server-side and would carry no session cookie), so
 * gating it on the client API layer denied access to every legitimate parent.
 * This helper answers the same question in-process:
 *
 *   1) local web-BFF roster — the guardian scope is enforced by the query
 *      itself (tenant + guardianIds membership);
 *   2) canonically via family-svc, called DIRECTLY at its configured base URL
 *      with the session's identity token (or a minted stand-in), mirroring
 *      the effective-grant rule the client path uses.
 *
 * Fail-closed: no session, no matching row, and no confirming grant → denied.
 */
import { and, arrayContains, eq } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { learners, iepProfiles } from "@/server/db/schema";
import { getSession } from "@/lib/auth/session";
import { mintServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";
import type { Learner } from "@/lib/contracts/types";
import { toLearnerDto } from "./learner-dto";
import { resolveSetupState, setupComplete } from "./setup-state";

export interface ParentLearnerAccess {
  allowed: boolean;
  /** The learner record when one could be resolved (local roster or family-svc detail). */
  learner: Learner | null;
  /**
   * The stable family-svc policy reason when the canonical per-learner read
   * denied the caller (`policy.denied_status_expired`, `policy.denied_status_revoked`,
   * `policy.denied_no_grant`, `no_relationship`, `authorization_unavailable`) —
   * an ended co-parent relationship is a permission state, not "not found".
   */
  reason?: string;
}

const DENIED: ParentLearnerAccess = { allowed: false, learner: null };

/** The structured denial every family-svc learner read sends (lib/learner-read-access.ts sendLearnerReadDenied). */
const POLICY_DENIAL_RE = /^(policy\.denied_[a-z_]+|no_relationship|authorization_unavailable)$/;

async function policyDenialReason(res: Response): Promise<string | null> {
  if (res.status !== 403) return null;
  try {
    const body = (await res.json()) as { code?: unknown } | null;
    const code = body && typeof body.code === "string" ? body.code : null;
    return code && POLICY_DENIAL_RE.test(code) ? code : null;
  } catch {
    return null;
  }
}

export async function resolveParentLearnerAccess(
  actor: { id: string; tenantId?: string; role?: string },
  learnerId: string,
): Promise<ParentLearnerAccess> {
  // 1) Local web-BFF roster. Guardian membership is always required; the
  // tenant condition applies whenever the session carries a resolved tenant.
  const db = await getDb();
  const [row] = await db
    .select()
    .from(learners)
    .where(and(
      eq(learners.id, learnerId),
      ...(actor.tenantId ? [eq(learners.tenantId, actor.tenantId)] : []),
      arrayContains(learners.guardianIds, [actor.id]),
    ))
    .limit(1);
  if (row) {
    const [iep] = await db
      .select({ learnerId: iepProfiles.learnerId })
      .from(iepProfiles)
      .where(and(
        eq(iepProfiles.tenantId, row.tenantId),
        eq(iepProfiles.status, "active"),
        eq(iepProfiles.learnerId, learnerId),
      ))
      .limit(1);
    const setup = await resolveSetupState(db, row.tenantId, [learnerId]);
    return {
      allowed: true,
      learner: toLearnerDto(row, {
        hasIep: Boolean(iep),
        setupComplete: setupComplete(setup, learnerId),
      }),
    };
  }

  // 2) Canonical: family-svc effective grants + learner detail, direct fetch.
  const base = serviceBaseUrl("family");
  if (!base) return DENIED;
  const session = await getSession();
  if (!session) return DENIED;
  const token = session.accessToken ?? (await mintServiceToken(session));
  if (!token) return DENIED;
  const headers = { authorization: `Bearer ${token}`, accept: "application/json" };

  let allowed = false;
  try {
    const res = await fetch(
      buildUpstreamUrl(base, ["api", "access", "learner", learnerId, "effective"], ""),
      { headers },
    );
    if (!res.ok) return DENIED;
    const wire = (await res.json()) as { grants?: Array<{ relationship: string; status: string }> };
    allowed = Array.isArray(wire?.grants) &&
      wire.grants.some((g) => g.relationship === "guardian" && g.status === "ACCEPTED");
  } catch {
    return DENIED;
  }
  if (!allowed) return DENIED;

  try {
    const res = await fetch(
      buildUpstreamUrl(base, ["api", "family", "learners", learnerId, "detail"], ""),
      { headers },
    );
    if (res.ok) return { allowed: true, learner: (await res.json()) as Learner };
    // The canonical per-learner read is authoritative (audit A01 / C01 fix
    // round 5, F2): a structured policy denial — an expired / revoked /
    // scope-less co-parent grant, or an authorization lookup failure —
    // means the caller may NOT read this learner, whatever the grant list
    // said. Surface the reason instead of "allowed, learner unknown".
    const reason = await policyDenialReason(res);
    if (reason) return { allowed: false, learner: null, reason };
  } catch {
    // Access is confirmed; a transport failure on the detail read shouldn't
    // lock the page.
  }
  return { allowed: true, learner: null };
}

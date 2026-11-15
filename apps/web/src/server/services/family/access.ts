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
import { mayWriteLocalMirror, readCanonicalPlacements, refreshLocalPlacement } from "./canonical-placement-sync";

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

export interface ResolveParentLearnerAccessOptions {
  /**
   * Read the learner's name, grade and date of birth back from identity-svc
   * before the local row is returned (C6), the way the parent roster does
   * (canonical-placement-sync). Child settings saves to identity-svc only,
   * so without this the learner profile header kept the creation-time grade
   * and age until a roster read refreshed the row. Fail-soft: with no
   * canonical answer the row is returned as stored. Off by default: the
   * access checks that only need a yes or no do not pay for the read.
   */
  refreshPlacement?: boolean;
}

export async function resolveParentLearnerAccess(
  actor: { id: string; tenantId?: string; role?: string },
  learnerId: string,
  opts: ResolveParentLearnerAccessOptions = {},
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
    const placed = opts.refreshPlacement ? await withCanonicalPlacement(db, actor, row) : row;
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
      learner: toLearnerDto(placed, {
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

/**
 * The guardian's local row with identity-svc's name, grade and date of birth
 * laid over it (written back unless the session is read-only). Never throws;
 * returns the row as stored when there is no canonical answer.
 */
async function withCanonicalPlacement<T extends Parameters<typeof refreshLocalPlacement>[2][number]>(
  db: Awaited<ReturnType<typeof getDb>>,
  actor: { id: string; tenantId?: string; role?: string },
  row: T,
): Promise<T> {
  if (!actor.tenantId || actor.role !== "parent") return row;
  const scoped = { id: actor.id, role: actor.role, tenantId: actor.tenantId };
  try {
    const canonical = await readCanonicalPlacements(scoped);
    if (!canonical) return row;
    const [refreshed] = await refreshLocalPlacement(db, scoped, [row], canonical, {
      persist: await mayWriteLocalMirror(),
    });
    return refreshed ?? row;
  } catch {
    return row;
  }
}

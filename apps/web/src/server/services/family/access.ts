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
}

const DENIED: ParentLearnerAccess = { allowed: false, learner: null };

export async function resolveParentLearnerAccess(
  actor: { id: string; tenantId?: string },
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
  } catch {
    // Access is confirmed; the detail read failing shouldn't lock the page.
  }
  return { allowed: true, learner: null };
}

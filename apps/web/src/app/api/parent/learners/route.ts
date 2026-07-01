import { and, arrayContains, count, eq, inArray } from "drizzle-orm";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import { learners, iepProfiles, tenants } from "@/server/db/schema";
import type { FunctioningLevel, Learner } from "@/lib/contracts/types";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { mintServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LEVEL: Record<string, FunctioningLevel> = {
  STANDARD: 1,
  SUPPORTED: 2,
  LOW_VERBAL: 3,
  NON_VERBAL: 4,
  PRE_SYMBOLIC: 5,
};

function gradeAge(grade: string): number {
  const n = Number(/\d+/.exec(grade)?.[0] ?? 0);
  if (n > 0) return n + 5;
  if (/k|kindergarten/i.test(grade)) return 5;
  return 0;
}

function gradeBand(grade: string): string {
  const n = Number(/\d+/.exec(grade)?.[0] ?? 0);
  if (!n) return grade;
  if (n <= 2) return "K-2";
  if (n <= 5) return "3-5";
  if (n <= 8) return "6-8";
  return "9-12";
}

/** AddLearner grade-band choice → a representative `grade` string the readers understand. */
const GRADE_FROM_BAND: Record<string, string> = {
  preK: "PreK",
  k2: "Grade 1",
  g35: "Grade 4",
  g68: "Grade 7",
  g912: "Grade 10",
};

function toLearnerDto(row: {
  id: string;
  firstName: string;
  lastName: string;
  grade: string;
  functioningLevel: string;
  guardianIds: string[];
}, hasIep: boolean): Learner {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    age: gradeAge(row.grade),
    gradeBand: gradeBand(row.grade),
    functioningLevel: LEVEL[row.functioningLevel] ?? 1,
    status: hasIep ? "active" : "setup_needed",
    streakDays: 0,
    hasIep,
    guardianIds: row.guardianIds,
  };
}

/**
 * Canonical learner roster lives in family-svc (`aivo.learners`). The web BFF has its own
 * Drizzle copy in `aivo_web.learners` for legacy/dev seed data; in production a parent's
 * real learners exist only in family-svc. When the local roster is empty we proxy to
 * family-svc's `/api/family/activity-feed/:parentId` (returns `{learners:[{id,name}]}`) and
 * adapt it into the `Learner` envelope the FE expects. Failure is silent — caller still
 * gets the local result.
 */
async function fetchLearnersFromFamilySvc(actor: {
  id: string;
  tenantId: string;
  role: string;
}): Promise<Learner[] | null> {
  const base = serviceBaseUrl("family");
  if (!base) return null;
  const session = await getSession();
  if (!session) return null;
  const token = session.accessToken ?? (await mintServiceToken(session));
  if (!token) return null;
  const url = buildUpstreamUrl(base, ["api", "family", "activity-feed", actor.id], "");
  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json",
        "x-aivo-user": actor.id,
        "x-aivo-active-role": actor.role,
      },
    });
  } catch {
    return null;
  }
  if (!res.ok) return null;
  let wire: { learners?: Array<{ id: string; name: string }> };
  try {
    wire = (await res.json()) as { learners?: Array<{ id: string; name: string }> };
  } catch {
    return null;
  }
  const items = wire.learners ?? [];
  return items.map((l) => {
    const parts = (l.name ?? "").trim().split(/\s+/).filter(Boolean);
    const firstName = parts[0] || "Learner";
    const lastName = parts.slice(1).join(" ");
    return {
      id: l.id,
      firstName,
      lastName,
      age: 0,
      gradeBand: "",
      functioningLevel: 1,
      status: "setup_needed",
      streakDays: 0,
      hasIep: false,
      guardianIds: [actor.id],
    };
  });
}

/**
 * Provision the canonical learner in identity-svc (`aivo.learners`) so the rest of the platform —
 * assessment-svc (adaptive baseline), family-svc (dashboard/IEP/activity) — can find it. The web
 * BFF's local `aivo_web.learners` is dev/seed only; in production a learner created there is
 * invisible to the services (baseline → 404 "Learner not found", family reads → 403). When
 * IDENTITY_SVC_URL is configured we create it canonically and use the returned id everywhere.
 * Returns null (→ caller falls back to the local insert) when identity-svc is unset/unreachable.
 */
async function provisionLearnerInIdentitySvc(
  actor: { id: string; tenantId: string; role: string },
  input: { firstName: string; grade: string },
): Promise<Learner | "limit" | null> {
  const base = serviceBaseUrl("identity");
  if (!base) return null;
  const session = await getSession();
  if (!session) return null;
  const token = session.accessToken ?? (await mintServiceToken(session));
  if (!token) return null;
  const url = buildUpstreamUrl(base, ["api", "users", "learners"], "");
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json",
        "content-type": "application/json",
        "x-aivo-user": actor.id,
        "x-aivo-active-role": actor.role,
      },
      body: JSON.stringify({ name: input.firstName, gradeLevel: input.grade }),
    });
  } catch {
    return null;
  }
  // Seat/plan limit reached — surface it, don't silently create an orphan local record.
  if (res.status === 409) return "limit";
  if (!res.ok) return null;
  let wire: { learner?: { id: string; name?: string; gradeLevel?: string } };
  try {
    wire = (await res.json()) as { learner?: { id: string; name?: string; gradeLevel?: string } };
  } catch {
    return null;
  }
  const l = wire.learner;
  if (!l?.id) return null;
  const parts = (l.name ?? input.firstName).trim().split(/\s+/).filter(Boolean);
  return {
    id: l.id,
    firstName: parts[0] || input.firstName,
    lastName: parts.slice(1).join(" "),
    age: gradeAge(l.gradeLevel ?? input.grade),
    gradeBand: gradeBand(l.gradeLevel ?? input.grade),
    functioningLevel: 1,
    status: "setup_needed",
    streakDays: 0,
    hasIep: false,
    guardianIds: [actor.id],
  };
}

/**
 * Per-plan learner seat caps for the LOCAL insert path (F-31).
 *
 * When identity-svc is configured, the canonical seat/plan cap is enforced there
 * (a 409 → "limit"). When it is NOT configured we still insert locally, so the
 * SAME cap must be enforced here — otherwise a plan limit is silently bypassable
 * by deploying without identity-svc. This mirrors identity-svc's semantics
 * (services/identity-svc/src/routes/users.ts):
 *   - a B2C family/parent-pay tenant is capped at 1 learner per guardian;
 *   - other plans cap by the plan's seat allowance (null = unlimited, e.g.
 *     enterprise/district contracts whose limit is governed elsewhere).
 * `null` means "no fixed cap enforced locally".
 */
const PLAN_LEARNER_LIMITS: Record<string, number | null> = {
  family: 1,
  free: 1,
  basic: 1,
  parent_pay: 1,
  pro: 3,
  premium: 5,
  school: null,
  district: null,
  enterprise: null,
};

/**
 * Resolve the learner cap + current usage for the actor, mirroring identity-svc.
 * Returns `{ limit, used }` where `limit === null` means uncapped locally.
 * A family/parent tenant caps PER GUARDIAN; a seat-licensed tenant caps per
 * tenant. When no tenant row exists (dev default), we treat the caller as a
 * family/parent context and count their own learners — the safe, restrictive
 * default that matches the consumer product.
 */
async function resolveLearnerCap(
  db: Awaited<ReturnType<typeof getDb>>,
  actor: { id: string; tenantId: string },
): Promise<{ limit: number | null; used: number }> {
  const [tenant] = await db
    .select({ type: tenants.type, plan: tenants.plan })
    .from(tenants)
    .where(eq(tenants.id, actor.tenantId))
    .limit(1);

  const type = tenant?.type ?? "family";
  const plan = tenant?.plan ?? "family";

  // Family / consumer context: cap per guardian (B2C_PARENT_PAY parity).
  if (type === "family") {
    const limit = PLAN_LEARNER_LIMITS[plan] ?? PLAN_LEARNER_LIMITS.family ?? 1;
    if (limit === null) return { limit: null, used: 0 };
    const [{ value: used } = { value: 0 }] = await db
      .select({ value: count() })
      .from(learners)
      .where(and(
        eq(learners.tenantId, actor.tenantId),
        arrayContains(learners.guardianIds, [actor.id]),
      ));
    return { limit, used: Number(used) };
  }

  // Seat-licensed (school/district/enterprise): cap per tenant by plan.
  const limit = plan in PLAN_LEARNER_LIMITS ? PLAN_LEARNER_LIMITS[plan] : null;
  if (limit === null) return { limit: null, used: 0 };
  const [{ value: used } = { value: 0 }] = await db
    .select({ value: count() })
    .from(learners)
    .where(eq(learners.tenantId, actor.tenantId));
  return { limit, used: Number(used) };
}

/** GET /api/parent/learners - signed-in parent's scoped learner roster. */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const rows = await db
      .select()
      .from(learners)
      .where(and(
        eq(learners.tenantId, auth.actor.tenantId),
        arrayContains(learners.guardianIds, [auth.actor.id]),
      ));

    const learnerIds = rows.map((row) => row.id);
    const ieps = learnerIds.length
      ? await db
        .select({ learnerId: iepProfiles.learnerId })
        .from(iepProfiles)
        .where(and(
          eq(iepProfiles.tenantId, auth.actor.tenantId),
          eq(iepProfiles.status, "active"),
          inArray(iepProfiles.learnerId, learnerIds),
        ))
      : [];
    const learnersWithIep = new Set(ieps.map((row) => row.learnerId));

    const data: Learner[] = rows.map((row) => toLearnerDto(row, learnersWithIep.has(row.id)));

    // When the legacy local roster is empty, fall through to family-svc — that's where a real
    // parent's learners actually live in production. Bug repro: a learner created via the
    // services path (identity-svc / family-svc) never lands in aivo_web.learners, so this
    // route would otherwise return [], leaving the FE without an activeLearner and every
    // per-learner URL collapses to `/learners//x` → 404.
    if (data.length === 0) {
      const fromFamily = await fetchLearnersFromFamilySvc(auth.actor);
      if (fromFamily && fromFamily.length > 0) return ok(fromFamily);
    }

    return ok(data);
  });
}

/**
 * POST /api/parent/learners — create a learner under the signed-in guardian.
 *
 * The onboarding "Add learner" step calls this so the child is a real, persisted
 * record (scoped to the actor's tenant + guardianIds) that the rest of the flow —
 * assessment, brain review, PIN, the learner stage — threads by id. No fixture.
 */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;

    const body = (await req.json().catch(() => null)) as
      | { firstName?: string; lastName?: string; grade?: string; iep?: string }
      | null;
    const firstName = String(body?.firstName ?? "").trim();
    if (!firstName) return fail("INVALID_NAME", "A first name is required", 400);

    const grade = GRADE_FROM_BAND[String(body?.grade ?? "")] ?? "Grade 3";
    const db = await getDb();

    // Full provisioning: when identity-svc is configured, the canonical learner lives in
    // `aivo.learners` (what assessment-svc + family-svc read). Create it there so the baseline,
    // dashboard, and IEP reads all resolve by the SAME id. We ALSO mirror it into the local
    // aivo_web roster (same id + guardian) so the web BFF surfaces — assessment, brain review,
    // local fallbacks — pass their tenant+guardian scope checks instead of 403'ing.
    const provisioned = await provisionLearnerInIdentitySvc(auth.actor, { firstName, grade });
    if (provisioned === "limit") return fail("LEARNER_LIMIT", "Your plan’s learner limit has been reached. Upgrade to add more.", 409);
    if (provisioned) {
      await db
        .insert(learners)
        .values({
          id: provisioned.id,
          tenantId: auth.actor.tenantId,
          firstName: provisioned.firstName,
          lastName: provisioned.lastName ?? "",
          grade,
          guardianIds: [auth.actor.id],
        })
        .onConflictDoNothing();
      return ok(provisioned);
    }

    // F-31: enforce the plan/seat cap on the LOCAL insert path too. Without
    // identity-svc there is no upstream 409, so this is the only place the cap
    // is applied — mirror the identity-svc LEARNER_LIMIT behavior (409) so a
    // plan limit holds regardless of topology.
    const cap = await resolveLearnerCap(db, auth.actor);
    if (cap.limit !== null && cap.used >= cap.limit) {
      return fail(
        "LEARNER_LIMIT",
        "Your plan’s learner limit has been reached. Upgrade to add more.",
        409,
      );
    }

    const [row] = await db
      .insert(learners)
      .values({
        tenantId: auth.actor.tenantId,
        firstName,
        lastName: String(body?.lastName ?? "").trim(),
        grade,
        guardianIds: [auth.actor.id],
      })
      .returning();

    await appendAudit(db, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "learner_created",
      resource: `learner/${row.id}`,
      subjectId: row.id,
      details: { gradeBand: String(body?.grade ?? "") },
    });

    return ok(toLearnerDto(row, false));
  });
}

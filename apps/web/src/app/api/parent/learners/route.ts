import { and, arrayContains, eq, inArray } from "drizzle-orm";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import { learners, iepProfiles } from "@/server/db/schema";
import type { Learner } from "@/lib/contracts/types";
import { NextResponse } from "next/server";
import { getServiceSession, mintServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";
import { toLearnerDto, gradeAge, gradeBand } from "@/server/services/family/learner-dto";
import { resolveSetupState, setupComplete } from "@/server/services/family/setup-state";
import { normalizeIepAnswer, resolveEnrolledGrade, type IepAnswer } from "@/lib/onboarding/exact-grade";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Legacy default for older clients that send no grade at all (the web picker requires one). */
const LEGACY_DEFAULT_GRADE = "Grade 3";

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
  // Cookie OR verified-Bearer session: the mobile app authenticates this
  // route with a Bearer token, and reading only the cookie here silently
  // returned an empty roster for every native parent whose learners live in
  // family-svc (the production topology).
  const session = await getServiceSession();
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
 * invisible to the services (baseline and family reads → 403, as for any unauthorized id). When
 * IDENTITY_SVC_URL is configured we create it canonically and use the returned id everywhere.
 * Returns a typed outcome; only an unconfigured development topology may use the local store.
 */
async function provisionLearnerInIdentitySvc(
  actor: { id: string; tenantId: string; role: string },
  input: {
    firstName: string;
    grade: string;
    operationKey: string;
    reportedIepStatus?: string;
    dateOfBirth?: string;
    supportPreferences?: Record<string, unknown>;
    hasIep?: IepAnswer;
    zipCode?: string;
    country?: string;
    region?: string;
    schoolingMode?: string;
  },
): Promise<Learner | "limit" | "unconfigured" | "failed" | "conflict"> {
  const base = serviceBaseUrl("identity");
  if (!base) return "unconfigured";
  const session = await getServiceSession();
  if (!session) return "failed";
  const token = session.accessToken ?? (await mintServiceToken(session));
  if (!token) return "failed";
  const url = buildUpstreamUrl(base, ["api", "users", "learners"], "");
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json",
        "content-type": "application/json",
        "idempotency-key": input.operationKey,
        "x-aivo-user": actor.id,
        "x-aivo-active-role": actor.role,
      },
      // Location travels to the canonical create so curriculum resolution
      // uses the SAME normalized inputs the affiliation preview used
      // (region included) — never a second, divergent contract.
      body: JSON.stringify({
        name: input.firstName,
        reportedIepStatus: input.reportedIepStatus,
        dateOfBirth: input.dateOfBirth,
        supportPreferences: input.supportPreferences,
        gradeLevel: input.grade,
        // FX05: the guardian's IEP/504 answer, forwarded verbatim. Identity-svc
        // persists it once its create schema accepts `hasIep`
        // (docs/launch-redteam-2026-10-27/changes/FX05-contract-request.md).
        hasIep: input.hasIep,
        zipCode: input.zipCode || undefined,
        country: input.country || undefined,
        region: input.region || undefined,
      }),
    });
  } catch {
    return "failed";
  }
  // Seat/plan limit reached — surface it, don't silently create an orphan local record.
  if (res.status === 409) {
    const error = await res.json().catch(() => ({}));
    if (error.error === "idempotency_conflict") return "conflict";
    if (error.error !== "Learner limit reached" && !String(error.error ?? "").toLowerCase().includes("seat")) return "failed";
    return "limit";
  }
  if (!res.ok) return "failed";
  let wire: { learner?: { id: string; name?: string; gradeLevel?: string } };
  try {
    wire = (await res.json()) as { learner?: { id: string; name?: string; gradeLevel?: string } };
  } catch {
    return "failed";
  }
  const l = wire.learner;
  if (!l?.id) return "failed";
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
    hasIep: false, // a reported need is not a verified IEP
    guardianIds: [actor.id],
  };
}

/*
 * No LOCAL learner cap (supersedes F-31's plan-tiered caps).
 *
 * Family / consumer tenants have NO learner cap: subscriptions are strictly
 * per learner — one subscription covers exactly one learner, never two — so
 * a parent may add any number of learners. Each new learner starts on Free
 * and gets its own subscription when the parent buys a plan for that
 * specific learner; adding a learner is never gated on any other learner's
 * plan. This mirrors identity-svc (services/identity-svc/src/routes/users.ts).
 *
 * Seat-licensed tenants (school/district/enterprise) are capped by their
 * contract's seat allowance — one seat maps to one learner. That limit is
 * enforced canonically in identity-svc (`tenants.seat_limit`), whose 409
 * surfaces here as the "limit" → LEARNER_LIMIT response above.
 */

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
    const setup = await resolveSetupState(db, auth.actor.tenantId, learnerIds);

    const data: Learner[] = rows.map((row) =>
      toLearnerDto(row, {
        hasIep: learnersWithIep.has(row.id),
        setupComplete: setupComplete(setup, row.id),
      }),
    );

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
      | {
          firstName?: string;
          lastName?: string;
          grade?: string;
          iep?: string;
          reportedIepStatus?: string;
          dateOfBirth?: string;
          supportPreferences?: Record<string, unknown>;
          zipCode?: string;
          country?: string;
          region?: string;
          schoolingMode?: string;
        }
      | null;
    const firstName = String(body?.firstName ?? "").trim();
    if (!firstName) return fail("INVALID_NAME", "A first name is required", 400);

    // FX05: the exact enrolled grade travels unchanged — never rounded to a band.
    const resolvedGrade = resolveEnrolledGrade(body?.grade);
    if (resolvedGrade.kind === "invalid") return fail("INVALID_GRADE", "Choose a grade from PreK, K or 1–12", 400);
    const grade = resolvedGrade.kind === "missing" ? LEGACY_DEFAULT_GRADE : resolvedGrade.gradeLevel;
    const hasIep = normalizeIepAnswer(body?.iep);
    const db = await getDb();

    const idemKey = req.headers.get("idempotency-key") || "";
    if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/.test(idemKey)) return fail("IDEMPOTENCY_KEY_REQUIRED", "Please retry this save with the same operation reference.", 428);

    // Full provisioning: when identity-svc is configured, the canonical learner lives in
    // `aivo.learners` (what assessment-svc + family-svc read). Create it there so the baseline,
    // dashboard, and IEP reads all resolve by the SAME id. We ALSO mirror it into the local
    // aivo_web roster (same id + guardian) so the web BFF surfaces — assessment, brain review,
    // local fallbacks — pass their tenant+guardian scope checks instead of 403'ing.
    const provisioned = await provisionLearnerInIdentitySvc(auth.actor, {
      firstName,
      grade,
      operationKey: idemKey,
      reportedIepStatus: body?.reportedIepStatus ?? (body?.iep === "yes" || body?.iep === "no" ? body.iep : "unknown"),
      dateOfBirth: body?.dateOfBirth,
      supportPreferences: body?.supportPreferences,
      hasIep,
      zipCode: body?.zipCode,
      country: body?.country,
      region: body?.region,
      schoolingMode: body?.schoolingMode,
    });
    // Only seat-licensed (school/district) tenants can hit this: identity-svc
    // enforces the contract's seat limit. Family accounts are never capped —
    // subscriptions are per learner, so parents add as many learners as they
    // like and buy a plan per learner.
    if (provisioned === "conflict") return fail("IDEMPOTENCY_CONFLICT", "This operation reference belongs to a different save. Reconcile that save before starting another.", 409);
    if (provisioned === "limit") return fail("LEARNER_LIMIT", "This account’s contract seat limit has been reached. Contact your school or district administrator to add seats.", 409);

    // CM-15 fix: a canonical-create FAILURE is a visible, retryable error —
    // never a silent local-only learner that the rest of the platform can't
    // see (baseline 404s, family reads 403). The local insert remains ONLY
    // for the identity-svc-unconfigured topology (dev/family-local stacks).
    if (
      provisioned === "failed" ||
      (provisioned === "unconfigured" && process.env.NODE_ENV === "production")
    ) {
      return fail(
        "IDENTITY_UNAVAILABLE",
        "We could not confirm this save yet. Retry with the same operation reference.",
        503,
      );
    }

    if (provisioned !== "unconfigured") {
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
      await appendAudit(db, {
        tenantId: auth.actor.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: "learner_created",
        resource: `learner/${provisioned.id}`,
        subjectId: provisioned.id,
        details: { gradeLevel: grade, gradeSource: resolvedGrade.kind, hasIep: hasIep ?? null, store: "identity" },
      });
      return ok(provisioned);
    }

    // No local learner cap: subscriptions are per learner (see the note
    // above), so the local insert path admits any number of learners for a
    // family guardian. Seat-licensed tenants are capped upstream in
    // identity-svc; this path exists ONLY when identity-svc is not
    // configured — a topology that only exists for family/dev contexts.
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
      details: { gradeLevel: grade, gradeSource: resolvedGrade.kind, hasIep: hasIep ?? null, store: "local" },
    });

    // A just-created learner has no assessment or baseline yet: setup pending.
    return ok(toLearnerDto(row, { hasIep: false, setupComplete: false }));
  });
}

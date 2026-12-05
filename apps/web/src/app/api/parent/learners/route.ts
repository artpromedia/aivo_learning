import { and, arrayContains, eq, inArray, sql } from "drizzle-orm";
import { resolveGradeForCreate, parseStoredGradeLevel, toStoredGradeLevel, type GradeResolution } from "@aivo/grade-placement";
import { authorize, fail, failTyped, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import { learners, iepProfiles, learnerCreateOperations } from "@/server/db/schema";
import type { Learner } from "@/lib/contracts/types";
import { NextResponse } from "next/server";
import { getServiceSession, mintServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";
import { toLearnerDto, gradeAge, gradeBand, UNKNOWN_LEVEL_FALLBACK } from "@/server/services/family/learner-dto";
import { resolveSetupState, setupComplete } from "@/server/services/family/setup-state";
import { fetchOnboardingStages } from "@/server/services/family/onboarding-stages";
import { isGuardianRosterEntry } from "@/lib/api/wire/family";
import {
  familyOnlyPlacement,
  mayWriteLocalMirror,
  readCanonicalPlacements,
  refreshLocalPlacement,
} from "@/server/services/family/canonical-placement-sync";
import { normalizeIepAnswer } from "@/lib/onboarding/exact-grade";
import { LEARNER_NAME_MAX_LENGTH } from "@/lib/onboarding/learner-name";
import {
  ageFacts,
  forwardedGradeLevel,
  gradeErrorResponse,
  hashLearnerCreateBody,
  invalidSchoolingModeResponse,
  isAgeBand,
  isGradeSource,
  locationFromBody,
  parseSchoolingMode,
} from "@/server/services/family/learner-onboarding";
import {
  callIdentity,
  identityRejectedResponse,
  identityUnavailableResponse,
  readIdentityRejection,
  type IdentityRejection,
} from "@/server/services/family/identity-upstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Canonical learner roster lives in family-svc (`aivo.learners`). The web BFF has its own
 * Drizzle copy in `aivo_web.learners` for legacy/dev seed data; in production a parent's
 * real learners exist only in family-svc. The GET roster unions the local copy with
 * family-svc's `/api/family/activity-feed/:parentId` (returns `{learners:[{id,name}]}`) and
 * adapt it into the `Learner` envelope the FE expects. An unreachable or failing family-svc
 * is reported as `unavailable` so a local copy is never presented as the whole roster.
 *
 * family-svc's feed carries only `{id, name}`. The `age: 0` and `gradeBand: ""` set here are
 * placeholders the contract requires, not facts: GET replaces them from the canonical record
 * (familyOnlyPlacement) or marks the learner `placementUnavailable`.
 *
 * D12: the feed says nothing about the functioning level, the IEP or setup either. The level is
 * the repository's safe-unknown fallback (UNKNOWN_LEVEL_FALLBACK, SUPPORTED: never the densest
 * screen), and both it and `hasIep` are listed in `withheld`, the marker that says "not a fact
 * about this learner". `status` starts as `unknown` (D12: rendered with no badge) and GET replaces
 * it from the canonical onboarding stage when assessment-svc answers for the learner.
 */
type FamilyRoster =
  | { kind: "notConfigured" }
  | { kind: "unavailable" }
  | { kind: "ok"; learners: Learner[] };

async function fetchLearnersFromFamilySvc(actor: {
  id: string;
  tenantId: string;
  role: string;
}): Promise<FamilyRoster> {
  const base = serviceBaseUrl("family");
  if (!base) return { kind: "notConfigured" };
  // Cookie OR verified-Bearer session: the mobile app authenticates this
  // route with a Bearer token, and reading only the cookie here silently
  // returned an empty roster for every native parent whose learners live in
  // family-svc (the production topology).
  const session = await getServiceSession();
  if (!session) return { kind: "unavailable" };
  const token = session.accessToken ?? (await mintServiceToken(session));
  if (!token) return { kind: "unavailable" };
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
    return { kind: "unavailable" };
  }
  if (!res.ok) return { kind: "unavailable" };
  let wire: { learners?: Array<{ id: string; name: string; relationship?: string }> };
  try {
    wire = (await res.json()) as { learners?: Array<{ id: string; name: string; relationship?: string }> };
  } catch {
    return { kind: "unavailable" };
  }
  if (!wire || (wire.learners !== undefined && !Array.isArray(wire.learners))) return { kind: "unavailable" };
  // D10: family-svc's roster also carries this parent's co-parent seats
  // (`relationship: "co_parent"`), whose authority is the seat's own
  // permission profile. This roster presents each learner with the caller in
  // `guardianIds`, i.e. as a full guardian, so it keeps the owner entries
  // only; no web surface reads a co-parent profile yet.
  const items = (wire.learners ?? []).filter((l) => isGuardianRosterEntry(l));
  return { kind: "ok", learners: items.map((l) => {
    const parts = (l.name ?? "").trim().split(/\s+/).filter(Boolean);
    const firstName = parts[0] || "Learner";
    const lastName = parts.slice(1).join(" ");
    return {
      id: l.id,
      firstName,
      lastName,
      age: 0,
      gradeBand: "",
      functioningLevel: UNKNOWN_LEVEL_FALLBACK,
      // D12: no service has answered for this learner's setup yet.
      status: "unknown",
      streakDays: 0,
      hasIep: false,
      withheld: ["functioningLevel", "hasIep"],
      guardianIds: [actor.id],
    };
  }) };
}

/** What identity-svc returns for a created learner (fields this route reads). */
interface IdentityLearnerWire {
  id?: string;
  name?: string;
  gradeLevel?: unknown;
  gradeSource?: unknown;
  gradeSchoolYear?: unknown;
  gradeRuleVersion?: unknown;
  ageYears?: unknown;
  ageBand?: unknown;
  needsGradeConfirmation?: unknown;
  needsDateOfBirth?: unknown;
}

type ProvisionOutcome =
  | { kind: "created"; learner: IdentityLearnerWire & { id: string }; requiresParentConsent: boolean | null }
  | { kind: "unconfigured" }
  | { kind: "unavailable" }
  | { kind: "limit" }
  | { kind: "conflict" }
  | { kind: "duplicate"; learnerId: string }
  | { kind: "rejected"; rejection: IdentityRejection };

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
    operationKey: string;
    allowDuplicate?: boolean;
    reportedIepStatus?: string;
    /** Validated, normalized `YYYY-MM-DD`; the only place the date leaves the BFF. */
    dateOfBirth: string | null;
    /** The grade as the parent gave it (see forwardedGradeLevel); absent for date-only. */
    gradeLevel?: string;
    location: { zip: string } | { country: string } | null;
    schoolingMode: string | null;
    supportPreferences?: Record<string, unknown>;
    zipCode?: string;
    country?: string;
    region?: string;
  },
): Promise<ProvisionOutcome> {
  // Location travels to the canonical create so curriculum resolution uses
  // the SAME normalized inputs the affiliation preview used (zipCode,
  // country, region) and the grade rule gets `location`. The IEP answer
  // travels ONCE, as `reportedIepStatus`: `hasIep` is no longer forwarded
  // (identity-svc dropped it; the web maps the answer onto reportedIepStatus).
  const call = await callIdentity(actor, "POST", ["api", "users", "learners"], {
    headers: { "idempotency-key": input.operationKey },
    body: {
      name: input.firstName,
      ...(input.allowDuplicate ? { allowDuplicate: true } : {}),
      reportedIepStatus: input.reportedIepStatus,
      ...(input.dateOfBirth ? { dateOfBirth: input.dateOfBirth } : {}),
      ...(input.gradeLevel ? { gradeLevel: input.gradeLevel } : {}),
      ...(input.location ? { location: input.location } : {}),
      ...(input.schoolingMode ? { schoolingMode: input.schoolingMode } : {}),
      supportPreferences: input.supportPreferences,
      zipCode: input.zipCode || undefined,
      country: input.country || undefined,
      region: input.region || undefined,
    },
  });
  if (call.kind !== "response") return call;
  const body = (call.json ?? {}) as { error?: unknown; code?: unknown; existingLearnerId?: unknown; learner?: IdentityLearnerWire; requiresParentConsent?: unknown };
  if (call.status === 409) {
    if (body.code === "duplicate_learner" && typeof body.existingLearnerId === "string" && body.existingLearnerId) {
      return { kind: "duplicate", learnerId: body.existingLearnerId };
    }
    if (body.error === "idempotency_conflict" || body.code === "IDEMPOTENCY_CONFLICT") return { kind: "conflict" };
    // Seat/plan limit reached — surface it, don't silently create an orphan local record.
    const said = String(body.error ?? "").toLowerCase();
    if (body.error === "Learner limit reached" || said.includes("seat") || body.code === "LEARNER_LIMIT") return { kind: "limit" };
  }
  if (call.status >= 400) return { kind: "rejected", rejection: readIdentityRejection(call.status, call.json, call.retryAfter) };
  if (call.status < 200 || call.status >= 300) return { kind: "unavailable" };
  // A 2xx we cannot read may still have created the learner: the outcome is
  // unknown, so it is the retryable 503 (same key dedupes upstream).
  const l = body.learner;
  if (!l || typeof l.id !== "string" || !l.id) return { kind: "unavailable" };
  return {
    kind: "created",
    learner: l as IdentityLearnerWire & { id: string },
    requiresParentConsent: typeof body.requiresParentConsent === "boolean" ? body.requiresParentConsent : null,
  };
}

/**
 * A store write whose failure reaches the logs WITHOUT its parameters.
 * Drizzle's error message embeds the query parameters, which here include
 * the child's date of birth, and guard() logs the message of anything that
 * throws. Only the SQLSTATE survives.
 */
async function storeWrite<T>(op: () => Promise<T>): Promise<T> {
  try {
    return await op();
  } catch (err) {
    const e = err as { code?: unknown; cause?: { code?: unknown } };
    const sqlstate = typeof e?.cause?.code === "string" ? e.cause.code : typeof e?.code === "string" ? e.code : "unknown";
    throw new Error(`learner_store_write_failed (sqlstate ${sqlstate})`);
  }
}

/** The values both stores persist for a new learner (never the ZIP in audit or logs). */
function provenanceColumns(resolution: GradeResolution, extra: { schoolingMode: string | null; postalCode: string | null; country: string | null }) {
  return {
    dateOfBirth: resolution.dateOfBirth,
    gradeSource: resolution.gradeSource,
    gradeSchoolYear: resolution.schoolYear,
    gradeRuleVersion: resolution.ruleVersion,
    gradeNeedsConfirmation: resolution.needsGradeConfirmation,
    schoolingMode: extra.schoolingMode,
    postalCode: extra.postalCode,
    country: extra.country,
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
    const localRows = await db
      .select()
      .from(learners)
      .where(and(
        eq(learners.tenantId, auth.actor.tenantId),
        arrayContains(learners.guardianIds, [auth.actor.id]),
      ));
    // Edits (child settings, grade confirmation, the school-year rollover)
    // are written to identity-svc only; without this read-back the list kept
    // the creation-time grade and age. ONE canonical read per request, made
    // whether or not this guardian has local rows: it refreshes the local
    // rows here and fills in the family-only learners below. Fail-soft: with
    // no canonical answer (null) the local rows are served as they are.
    // A read-only "View As" session is shown the canonical values and
    // writes nothing: the local rows stay as stored. A write that changes a
    // row appends one `learner_mirror_synced` audit event for it, none when
    // nothing changes (O31).
    const canonical = await readCanonicalPlacements(auth.actor);
    const rows = await refreshLocalPlacement(db, auth.actor, localRows, canonical, {
      persist: canonical ? await mayWriteLocalMirror() : false,
      audit: { actorRole: auth.actor.role, via: "parent_roster" },
    });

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

    // family-svc is the canonical roster: a learner created on the services path (identity-svc /
    // family-svc) never lands in aivo_web.learners, so the local copy alone can be empty or
    // partial. Union both by id (local DTO wins); a failing family-svc is unavailable, never a
    // shorter roster.
    const fromFamily = await fetchLearnersFromFamilySvc(auth.actor);
    if (fromFamily.kind === "unavailable") {
      return fail("ROSTER_UNAVAILABLE", "We could not load your learners right now. Please try again shortly.", 503);
    }
    const familyOnlyIds = new Set<string>();
    if (fromFamily.kind === "ok") {
      const localIds = new Set(data.map((l) => l.id));
      for (const l of fromFamily.learners) if (!localIds.has(l.id)) familyOnlyIds.add(l.id);
      // A family-only learner has no local row to read a grade or an age
      // from. Its placement is the canonical one when identity-svc answered
      // for it; otherwise it is marked `placementUnavailable`, so no surface
      // prints the placeholders as "Age 0" or an empty grade.
      data.push(
        ...fromFamily.learners
          .filter((l) => !localIds.has(l.id))
          .map((l) => ({ ...l, ...familyOnlyPlacement(canonical?.get(l.id)) })),
      );
    }

    // OD-2 §1: the canonical onboarding stage per learner, from the one
    // service that decides it. Absent when it could not be read: the roster
    // itself is still the roster, and the clients treat a missing stage as
    // unknown (never as "not started").
    const stages = await fetchOnboardingStages(auth.actor, data.map((l) => l.id));
    if (stages) {
      for (const learner of data) {
        const stage = stages.get(learner.id);
        if (!stage) continue;
        learner.onboardingStage = stage.onboardingStage;
        learner.setupComplete = stage.setupComplete;
        // A family-only learner has no local evidence: its status is the
        // canonical answer, not the placeholder.
        if (familyOnlyIds.has(learner.id)) learner.status = stage.setupComplete ? "active" : "setup_needed";
      }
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
 *
 * Grade and date of birth (docs/onboarding/dob-grade-wire-contract.md): the
 * body is validated with @aivo/grade-placement's resolveGradeForCreate BEFORE
 * either store is touched. A date of birth alone selects the grade from the
 * cutoff (`suggested_auto`); a parent's exact grade is kept as given; a legacy
 * band keeps its LOWEST grade (`legacy_band`); nothing at all is refused
 * (400 GRADE_OR_DOB_REQUIRED). There is no default grade any more.
 */
function duplicateLearnerResponse(learnerId: string) {
  return failTyped("DUPLICATE_LEARNER", "This guardian already has a learner profile matching these details.", 409,
    { retryable: false, extra: { details: { existingLearnerId: learnerId } } });
}

export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;

    const body = (await req.json().catch(() => null)) as
      | {
          firstName?: string;
          lastName?: string;
          grade?: unknown;
          iep?: string;
          reportedIepStatus?: string;
          dateOfBirth?: unknown;
          allowDuplicate?: boolean;
          supportPreferences?: Record<string, unknown>;
          zipCode?: unknown;
          zip?: unknown;
          country?: unknown;
          location?: unknown;
          region?: string;
          schoolingMode?: unknown;
        }
      | null;
    const firstName = String(body?.firstName ?? "").trim();
    if (!firstName) return fail("INVALID_NAME", "A first name is required", 400);
    // identity-svc stores the name in a 255-character column. A longer name
    // can never be saved, so it is refused here for certain rather than
    // reported as an unknown outcome the client would retry.
    if (firstName.length > LEARNER_NAME_MAX_LENGTH) {
      return failTyped("INVALID_NAME", `A first name can be at most ${LEARNER_NAME_MAX_LENGTH} characters`, 400, { retryable: false, detail: "too_long" });
    }

    // The one grade rule (shared with identity-svc), before any store.
    const located = locationFromBody(body);
    if (!located.ok) return gradeErrorResponse(located.error);
    const location = located.location;
    const resolved = resolveGradeForCreate({ dateOfBirth: body?.dateOfBirth, grade: body?.grade, location });
    if (!resolved.ok) return gradeErrorResponse(resolved.error);
    const resolution = resolved.value;
    const schoolingMode = parseSchoolingMode(body?.schoolingMode);
    if (!schoolingMode.ok) return invalidSchoolingModeResponse();
    const hasIep = normalizeIepAnswer(body?.iep);

    const idemKey = req.headers.get("idempotency-key") || "";
    if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$/.test(idemKey)) return fail("IDEMPOTENCY_KEY_REQUIRED", "Please retry this save with the same operation reference.", 428);

    if (body?.region !== undefined && body.region !== null) {
      if (typeof body.region !== "string" || body.region.length > 100 || /[\u0000-\u001f\u007f]/.test(body.region)) {
        return failTyped("INVALID_REGION", "Enter a valid region or province (up to 100 characters).", 400, { retryable: false });
      }
    }
    const normalizedRegion = typeof body?.region === "string" ? body.region.trim() || undefined : undefined;

    const db = await getDb();
    const postalCode = location && "zip" in location && location.zip ? location.zip.trim().slice(0, 5) : null;
    const country = postalCode ? "US" : location && "country" in location && location.country ? location.country.trim().toUpperCase() : null;
    const forwardLocation = postalCode ? { zip: postalCode } : country ? { country } : null;
    const columns = provenanceColumns(resolution, { schoolingMode: schoolingMode.stored, postalCode, country });
    const auditDetails = (store: "identity" | "local", gradeLevel: string, gradeSource: string | null) => ({
      // Never the date of birth, never the ZIP: grade provenance only.
      gradeLevel,
      gradeSource,
      gradeRuleVersion: resolution.ruleVersion,
      needsGradeConfirmation: resolution.needsGradeConfirmation,
      needsDateOfBirth: resolution.needsDateOfBirth,
      hasIep: hasIep ?? null,
      store,
    });

    // Full provisioning: when identity-svc is configured, the canonical learner lives in
    // `aivo.learners` (what assessment-svc + family-svc read). Create it there so the baseline,
    // dashboard, and IEP reads all resolve by the SAME id. We ALSO mirror it into the local
    // aivo_web roster (same id + guardian) so the web BFF surfaces — assessment, brain review,
    // local fallbacks — pass their tenant+guardian scope checks instead of 403'ing.
    const provisioned = await provisionLearnerInIdentitySvc(auth.actor, {
      firstName,
      operationKey: idemKey,
      ...(body?.allowDuplicate === true ? { allowDuplicate: true } : {}),
      reportedIepStatus: body?.reportedIepStatus ?? (body?.iep === "yes" || body?.iep === "no" ? body.iep : "unknown"),
      dateOfBirth: resolution.dateOfBirth,
      gradeLevel: forwardedGradeLevel(body?.grade),
      location: forwardLocation,
      schoolingMode: schoolingMode.value,
      supportPreferences: body?.supportPreferences,
      zipCode: typeof body?.zipCode === "string" ? body.zipCode.trim() || undefined : undefined,
      country: typeof body?.country === "string" ? body.country.trim().toUpperCase() || undefined : undefined,
      region: normalizedRegion,
    });
    // Only seat-licensed (school/district) tenants can hit this: identity-svc
    // enforces the contract's seat limit. Family accounts are never capped —
    // subscriptions are per learner, so parents add as many learners as they
    // like and buy a plan per learner.
    if (provisioned.kind === "conflict") return fail("IDEMPOTENCY_CONFLICT", "This operation reference belongs to a different save. Reconcile that save before starting another.", 409);
    if (provisioned.kind === "limit") return fail("LEARNER_LIMIT", "This account’s contract seat limit has been reached. Contact your school or district administrator to add seats.", 409);
    // identity-svc refused for certain (4xx): its status and code, never 503.
    if (provisioned.kind === "duplicate") return duplicateLearnerResponse(provisioned.learnerId);
    if (provisioned.kind === "rejected") return identityRejectedResponse(provisioned.rejection);

    // CM-15 fix: a canonical-create FAILURE is a visible, retryable error —
    // never a silent local-only learner that the rest of the platform can't
    // see (baseline 404s, family reads 403). The local insert remains ONLY
    // for the identity-svc-unconfigured topology (dev/family-local stacks).
    if (
      provisioned.kind === "unavailable" ||
      (provisioned.kind === "unconfigured" && process.env.NODE_ENV === "production")
    ) {
      return identityUnavailableResponse();
    }

    if (provisioned.kind === "created") {
      const l = provisioned.learner;
      // identity-svc ran the same rule; its stored values are canonical. A
      // value it does not return yet falls back to this route's resolution.
      const identityGrade = parseStoredGradeLevel(l.gradeLevel);
      const gradeLevel = identityGrade ? toStoredGradeLevel(identityGrade) : resolution.gradeLevel;
      const gradeSource = isGradeSource(l.gradeSource) ? l.gradeSource : gradeLevel === resolution.gradeLevel ? resolution.gradeSource : null;
      const gradeSchoolYear = typeof l.gradeSchoolYear === "string" ? l.gradeSchoolYear : resolution.schoolYear;
      const gradeRuleVersion = typeof l.gradeRuleVersion === "string" ? l.gradeRuleVersion : resolution.ruleVersion;
      const needsGradeConfirmation = typeof l.needsGradeConfirmation === "boolean" ? l.needsGradeConfirmation : resolution.needsGradeConfirmation;
      const parts = (l.name ?? firstName).trim().split(/\s+/).filter(Boolean);
      const lastName = parts.slice(1).join(" ");

      await storeWrite(() =>
        db
          .insert(learners)
          .values({
            id: l.id,
            tenantId: auth.actor.tenantId,
            firstName: parts[0] || firstName,
            lastName,
            grade: gradeLevel,
            guardianIds: [auth.actor.id],
            ...columns,
            gradeSource,
            gradeSchoolYear,
            gradeRuleVersion,
            gradeNeedsConfirmation: needsGradeConfirmation,
          })
          .onConflictDoNothing(),
      );
      await appendAudit(db, {
        tenantId: auth.actor.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: "learner_created",
        resource: `learner/${l.id}`,
        subjectId: l.id,
        details: auditDetails("identity", gradeLevel, gradeSource),
      });

      const facts = ageFacts(resolution.dateOfBirth, gradeAge(gradeLevel));
      const dto: Learner = {
        id: l.id,
        firstName: parts[0] || firstName,
        lastName,
        age: facts.age,
        gradeBand: gradeBand(gradeLevel),
        functioningLevel: 1,
        status: "setup_needed",
        streakDays: 0,
        hasIep: false, // a reported need is not a verified IEP
        guardianIds: [auth.actor.id],
        gradeLevel,
        gradeSource,
        gradeSchoolYear,
        gradeRuleVersion,
        ageYears: typeof l.ageYears === "number" ? l.ageYears : facts.ageYears,
        ageBand: isAgeBand(l.ageBand) ? l.ageBand : facts.ageBand,
        needsGradeConfirmation,
        needsDateOfBirth: typeof l.needsDateOfBirth === "boolean" ? l.needsDateOfBirth : facts.needsDateOfBirth,
        // Either side saying "under 13" (or "unknown age") keeps the consent rule on.
        requiresParentConsent: facts.requiresParentConsent || provisioned.requiresParentConsent === true,
      };
      return ok(dto);
    }

    // The LOCAL store honours the Idempotency-Key exactly as identity-svc
    // does (docs/onboarding/part-b-frontend-requests.md item 4): a same-key,
    // same-body replay returns the learner the first call created, and a
    // same-key, different-body request is the same 409 the identity path
    // answers — otherwise the client's retry flow cannot be exercised in the
    // identity-unconfigured (dev/PGlite) topology.
    return storeWrite(() => db.transaction(async (tx) => {
      // Serialize distinct operation keys for the same guardian as well as retries.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${"web-learner-create:" + auth.actor.tenantId + ":" + auth.actor.id}, 0))`);
      const bodyHash = hashLearnerCreateBody(body);
      const [priorOp] = await tx
        .select()
        .from(learnerCreateOperations)
        .where(and(
          eq(learnerCreateOperations.tenantId, auth.actor.tenantId),
          eq(learnerCreateOperations.guardianId, auth.actor.id),
          eq(learnerCreateOperations.operationKey, idemKey),
        ))
        .limit(1);
      if (priorOp) {
        if (priorOp.bodyHash !== bodyHash) {
          return fail("IDEMPOTENCY_CONFLICT", "This operation reference belongs to a different save. Reconcile that save before starting another.", 409);
        }
        const [existing] = await tx
          .select()
          .from(learners)
          .where(and(eq(learners.id, priorOp.learnerId), eq(learners.tenantId, auth.actor.tenantId)))
          .limit(1);
        // Replay of the committed save: the first learner, no second row, no
        // second audit event.
        if (existing) return ok(toLearnerDto(existing, { hasIep: false, setupComplete: false }));
        // The first effect no longer exists (row removed in a dev store):
        // clear the stale record and run the create afresh below.
        await tx.delete(learnerCreateOperations).where(eq(learnerCreateOperations.id, priorOp.id));
      }

      if (body?.allowDuplicate !== true) {
        const [match] = await tx.select({ id: learners.id }).from(learners).where(and(
          eq(learners.tenantId, auth.actor.tenantId), arrayContains(learners.guardianIds, [auth.actor.id]),
          sql`lower(btrim(${learners.firstName})) = ${firstName.toLowerCase()}`,
          sql`lower(btrim(${learners.lastName})) = ${String(body?.lastName ?? "").trim().toLowerCase()}`,
          resolution.dateOfBirth
            ? sql`(${learners.dateOfBirth} = ${resolution.dateOfBirth}::date OR (${learners.dateOfBirth} IS NULL AND ${learners.grade} = ${resolution.gradeLevel}))`
            : eq(learners.grade, resolution.gradeLevel),
        )).limit(1);
        if (match) return duplicateLearnerResponse(match.id);
      }

      // No local learner cap: subscriptions are per learner (see the note
      // above), so the local insert path admits any number of learners for a
      // family guardian. Seat-licensed tenants are capped upstream in
      // identity-svc; this path exists ONLY when identity-svc is not
      // configured — a topology that only exists for family/dev contexts.
      const [row] = await tx
          .insert(learners)
          .values({
            tenantId: auth.actor.tenantId,
            firstName,
            lastName: String(body?.lastName ?? "").trim(),
            grade: resolution.gradeLevel,
            guardianIds: [auth.actor.id],
            ...columns,
          })
          .returning();
      await tx
          .insert(learnerCreateOperations)
          .values({
            tenantId: auth.actor.tenantId,
            guardianId: auth.actor.id,
            operationKey: idemKey,
            bodyHash,
            learnerId: row.id,
          })
          .onConflictDoNothing();

      await appendAudit(tx, {
        tenantId: auth.actor.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: "learner_created",
        resource: `learner/${row.id}`,
        subjectId: row.id,
        details: auditDetails("local", resolution.gradeLevel, resolution.gradeSource),
      });

      // A just-created learner has no assessment or baseline yet: setup pending.
      return ok(toLearnerDto(row, { hasIep: false, setupComplete: false }));
    }));
  });
}

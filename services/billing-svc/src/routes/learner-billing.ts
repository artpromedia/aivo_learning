/**
 * Per-learner billing & entitlement API (canonical 4-plan model).
 *
 *   GET  /api/billing/learners/:learnerId/plan
 *   GET  /api/billing/learners/:learnerId/entitlements
 *   GET  /api/billing/learners/:learnerId/subjects
 *   PUT  /api/billing/learners/:learnerId/subjects
 *   GET  /api/billing/learners/:learnerId/usage
 *   POST /api/billing/learners/:learnerId/upgrade-requests
 *
 * Every mutation is authenticated, learner-scoped, validated, transactional,
 * and emits an audit event (+ outbox event where a notification is required).
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { requireBillingSupportReason } from "../lib/support-read.js";
import {
  verifyJWT,
  type JWTPayload,
  checkActiveRole,
  ACTIVE_ROLE_HEADER,
  FORBIDDEN_ROLE_CODE,
} from "@aivo/security";
import {
  FAMILY_TRIAL_OFFER_VERSION,
  displayPriceForOffer,
  getPlanDefinition,
  isConsumerPlanId,
  offerTermsFor,
  planDefinitionForOffer,
  resolveOfferVersion,
  getSubjectMeta,
  getTutorKeyForSubject,
  getSubjectsForTutor,
  isSubjectId,
  isProSelectableSubject,
  PRO_SELECTABLE_SUBJECT_IDS,
  remainingProSelections,
  weeklyAllowanceSeconds,
  usageWeekKey,
  usageWeekResetsAt,
  remainingSeconds,
  type SubjectId,
} from "@aivo/billing-entitlements";
import { createLogger } from "@aivo/observability";
import { and, eq, inArray, sql } from "drizzle-orm";
import { learnerParents } from "@aivo/db";
import { emitBillingAudit } from "../lib/audit.js";
import { acquisitionOfferVersion } from "../lib/stripe.js";
import {
  homeworkHelperUsageView,
  isLearnerPlanResolutionError,
  readHomeworkHelperBalance,
  type HomeworkHelperUsageView,
} from "@aivo/entitlement-runtime";
import {
  loadLearnerRow,
  loadLearnerEffectivePlan,
  loadActiveSelections,
  applyLearnerSubjectSelections,
} from "../lib/learner-assignments.js";
import {
  resolveAccess,
  resolveLearnerEntitlementSnapshot,
  loadWeeklyUsage,
} from "../lib/learner-access.js";
import { createUpgradeRequest } from "../lib/upgrade-requests.js";

import { certificationRequestContext, UnsupportedEnrollmentError, withEnrollmentTransaction } from "../lib/enrollment-qualification.js";

const log = createLogger("billing-svc.learner-billing");

// PLATFORM_ADMIN is the only GLOBAL authority. District/sponsor roles are
// tenant-scoped authority — never global, and only over learners in their own
// tenant (audit A02: "District admin is never a global administrator").
const PLATFORM_ADMIN_ROLE = "PLATFORM_ADMIN";
const DISTRICT_AUTHORITY_ROLES = new Set([
  "DISTRICT_ADMIN",
  "NONPROFIT_ADMIN",
  "FOUNDATION_ADMIN",
  "SCHOOL_ADMIN",
  "SPED_LEAD",
]);

// "admin"    → platform support (global)
// "parent"   → the learner's account-owner parent
// "learner"  → the learner themself (read-only)
// "district" → a district/sponsor admin in the LEARNER'S tenant (read; may
//              manage only a district-SPONSORED plan, never a family's private
//              consumer plan). Bare same-tenant membership is NOT a scope.
// "coparent" → a second parent holding a live `learner_parents` seat for THIS
//              learner (read-only). Both parents see the same plan, weekly
//              balance and reset for the learner; only the account owner can
//              change the plan or what is paid for. A parent seat never
//              implies billing ownership.
type ScopeRole = "admin" | "district" | "parent" | "coparent" | "learner";

/** `learner_parents` statuses that grant a second parent read access. */
const LIVE_PARENT_SEAT_STATUSES = ["ACCEPTED", "ACTIVE"];

/** Does `userId` hold a live, non-primary-or-primary parent seat for the learner? */
async function holdsLiveParentSeat(db: any, learnerId: string, userId: string): Promise<boolean> {
  try {
    const rows = await db
      .select({ id: learnerParents.id })
      .from(learnerParents)
      .where(
        and(
          eq(learnerParents.learnerId, learnerId),
          eq(learnerParents.userId, userId),
          inArray(learnerParents.status, LIVE_PARENT_SEAT_STATUSES),
        ),
      )
      .limit(1);
    return rows.length > 0;
  } catch {
    // A failed lookup never widens access: the caller is not a co-parent.
    return false;
  }
}

async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<JWTPayload | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization header", code: "missing_bearer_token" });
    return null;
  }
  let user: JWTPayload;
  try {
    user = await verifyJWT(auth.slice(7));
  } catch {
    reply.status(401).send({ error: "Invalid token", code: "invalid_token" });
    return null;
  }
  const activeRole = checkActiveRole(user.role, req.headers[ACTIVE_ROLE_HEADER], {
    availableRoles: user.availableRoles,
  });
  if (!activeRole.ok) {
    reply.status(403).send({ error: "Forbidden role", code: FORBIDDEN_ROLE_CODE });
    return null;
  }
  return user;
}

interface Scope {
  user: JWTPayload;
  learner: { id: string; tenantId: string | null; parentId: string | null; userId: string | null; name: string | null };
  role: ScopeRole;
}

/**
 * The learner themself presenting the learners-ROW id instead of their
 * users.id. A web PIN session (apps/web signInLearner) is minted
 * `sub` = learners.id with no `learnerId` claim; identity-svc learner tokens
 * carry `sub` = users.id (matched above) and the row id in the verified
 * `learnerId` claim. Only a LEARNER token, only in the learner's own tenant,
 * and only for that learner's own row: it grants no other role anything.
 */
function isLearnerSessionSelf(
  user: JWTPayload,
  learner: { id: string; tenantId: string | null },
): boolean {
  if (String(user.role ?? "").toUpperCase() !== "LEARNER") return false;
  if (!user.tenantId || !learner.tenantId || user.tenantId !== learner.tenantId) return false;
  if (user.sub === learner.id) return true;
  return typeof user.learnerId === "string" && user.learnerId === learner.id;
}

/**
 * The users.id that acts in a scope, for user-keyed columns (the upgrade
 * request's requested_by_user_id references users.id) and audit actors. The
 * learner acts as their own user account (learners.userId) whichever learner
 * identity they signed in with, so both identities write the same id.
 */
function actingUserId(scope: Scope): string {
  if (scope.role === "learner" && scope.learner.userId) return scope.learner.userId;
  return scope.user.sub;
}

/** Resolve + authorize the caller against a learner. */
async function scopeLearner(
  db: any,
  req: FastifyRequest,
  reply: FastifyReply,
  learnerId: string,
): Promise<Scope | null> {
  const user = await requireAuth(req, reply);
  if (!user) return null;
  const learner = await loadLearnerRow(db, learnerId);
  if (!learner) {
    reply.status(404).send({ error: "Learner not found" });
    return null;
  }
  let role: ScopeRole | null = null;
  if (user.role === PLATFORM_ADMIN_ROLE) role = "admin";
  else if (user.sub && user.sub === learner.parentId) role = "parent";
  else if (user.sub && user.sub === learner.userId) role = "learner";
  else if (isLearnerSessionSelf(user, learner)) role = "learner";
  // A district/sponsor admin is authority ONLY over learners in their own
  // tenant. This is NOT the old bare-tenant fallback: a same-tenant LEARNER or
  // TEACHER (or any non-authority role) no longer resolves to a billing scope
  // at all, closing the "tenant membership becomes billing authority" hole.
  else if (
    DISTRICT_AUTHORITY_ROLES.has(user.role) &&
    user.tenantId &&
    learner.tenantId &&
    user.tenantId === learner.tenantId
  ) {
    role = "district";
  } else if (
    String(user.role ?? "").toUpperCase() === "PARENT" &&
    user.sub &&
    (await holdsLiveParentSeat(db, learner.id, user.sub))
  ) {
    role = "coparent";
  }
  if (!role) {
    reply.status(403).send({ error: "Access denied" });
    return null;
  }
  return { user, learner, role };
}

/**
 * May this scope CHANGE the learner's plan / paid selections?
 *
 * - platform admin & the account-owner parent: yes.
 * - a district/sponsor admin: only for a district-SPONSORED (enterprise) plan
 *   in their tenant — never a family's private consumer subscription.
 * - the learner themself: never.
 */
function canManagePlan(role: ScopeRole, eff: { sponsorshipType: string }): boolean {
  if (role === "admin" || role === "parent") return true;
  if (role === "district") return eff.sponsorshipType === "enterprise";
  return false;
}

export function registerLearnerBillingRoutes(app: FastifyInstance, db: any): void {
  app.post<{ Params: { learnerId: string }; Body: { planId: "pro" | "premium" } }>(
    "/api/billing/learners/:learnerId/trial",
    { schema: {
      params: { type: "object", required: ["learnerId"], properties: { learnerId: { type: "string", format: "uuid" } } },
      body: { type: "object", required: ["planId"], additionalProperties: false, properties: { planId: { enum: ["pro", "premium"] } } },
    } },
    async (req, reply) => {
      const scope = await scopeLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;
      const { learner, user } = scope;
      if (scope.role !== "parent" || user.role !== "PARENT" || !learner.tenantId || user.tenantId !== learner.tenantId)
        return reply.code(403).send({ code: "owner_required", error: "Only the learner’s account owner can start a trial." });
      if (acquisitionOfferVersion() !== FAMILY_TRIAL_OFFER_VERSION)
        return reply.code(409).send({ code: "offer.stale", error: "Refresh the available family plans." });
      const planId = req.body.planId;
      try {
        const row = await withEnrollmentTransaction(db, {
          operation: "checkout", tenantId: learner.tenantId, learnerId: learner.id, planId,
          ...certificationRequestContext(user, req.headers, "family-plan-trial"),
        }, async (tx) => {
          const result = await tx.execute(sql`SELECT * FROM start_family_plan_trial(
            ${learner.tenantId}::uuid, ${learner.id}::uuid, ${user.sub}::uuid, ${planId}, ${FAMILY_TRIAL_OFFER_VERSION})`);
          const record = (result.rows ?? result)[0];
          if (!record) throw new Error("Missing trial decision");
          if (record.outcome === "started") await emitBillingAudit(tx, log, {
            strict: true, eventType: "family.trial_started", tenantId: learner.tenantId, userId: user.sub,
            resourceId: learner.id, details: { planId, endsAt: new Date(record.ends).toISOString() },
          });
          return record;
        });
        if (row.outcome === "forbidden") return reply.code(403).send({ code: "owner_required", error: "Family account required." });
        if (row.outcome !== "started" && row.outcome !== "active")
          return reply.code(409).send({ code: row.outcome, error: "This household is ineligible for a new trial." });
        return reply.header("Cache-Control", "no-store").code(row.outcome === "started" ? 201 : 200).send({
          learnerId: learner.id, planId, startedAt: new Date(row.started).toISOString(),
          endsAt: new Date(row.ends).toISOString(), autoRenews: false, nextPlan: "free",
        });
      } catch (err) {
        if (err instanceof UnsupportedEnrollmentError) return reply.code(409).send({ code: err.code, error: err.message });
        throw err;
      }
    },
  );

  // GET plan ----------------------------------------------------------------
  app.get<{ Params: { learnerId: string } }>(
    "/api/billing/learners/:learnerId/plan",
    async (req, reply) => {
      const scope = await scopeLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;
      // X27: a PLATFORM_ADMIN read of another tenant's learner billing states an audited reason.
      if (
        !(await requireBillingSupportReason(db, req, reply, scope.user, {
          tenantId: scope.learner.tenantId,
          resource: "learner_plan",
          learnerId: scope.learner.id,
        }))
      )
        return;
      let eff: Awaited<ReturnType<typeof loadLearnerEffectivePlan>>;
      try {
        eff = await loadLearnerEffectivePlan(db, scope.learner.id, scope.learner.tenantId);
      } catch (err) {
        const code = isLearnerPlanResolutionError(err) ? err.code : "learner_plan_lookup_failed";
        log.error("learner plan resolution failed", { code, requestId: req.id });
        return reply.header("Cache-Control", "no-store").code(503).send({ error: { code, retryable: true } });
      }
      // The offer that governs THIS learner: the version stamped on the
      // purchase for a paid plan, the offer on sale for Free. The price and
      // terms below are that offer's, never the offer on sale for a payer.
      const offer = resolveOfferVersion({
        planId: eff.planId,
        storedVersion: eff.source === "assignment" ? eff.planVersion : null,
        acquisitionVersion: acquisitionOfferVersion(),
      });
      const def = planDefinitionForOffer(eff.planId, offer.version);
      const terms = isConsumerPlanId(eff.planId) ? offerTermsFor(eff.planId, offer.version) : null;

      let collaborationLimits = def.collaborationLimits;
      let sponsor: {
        name: string;
        contractId: string | null;
        tierDisplayName: string;
        termEndsAt: string | null;
        whatSponsorSees: "aggregate_only" | "consented_summary";
        dataOwnership: "family";
      } | null = null;

      if (eff.sponsorshipType === "enterprise") {
        let sponsorName = "Sponsoring Organization";
        let termEndsAt: string | null = eff.currentPeriodEnd?.toISOString?.() ?? null;
        let whatSponsorSees: "aggregate_only" | "consented_summary" = "aggregate_only";
        try {
          const { enterpriseContracts, tenants, learners: learnersTable } = await import("@aivo/db");
          if (eff.enterpriseContractId) {
            const [c] = await db
              .select()
              .from(enterpriseContracts)
              .where(eq(enterpriseContracts.id, eff.enterpriseContractId))
              .limit(1);
            if (c) {
              if (c.organizationName) sponsorName = c.organizationName;
              else if (c.tenantId) {
                const [st] = await db
                  .select({ name: tenants.name })
                  .from(tenants)
                  .where(eq(tenants.id, c.tenantId))
                  .limit(1);
                if (st?.name) sponsorName = st.name;
              }
              if (c.endsAt) termEndsAt = new Date(c.endsAt).toISOString();
              if (c.collaborationLimitsProvisioned) {
                collaborationLimits = {
                  parent: c.parentsPerLearner ?? def.collaborationLimits.parent,
                  caregiver: c.caregiversPerLearner ?? def.collaborationLimits.caregiver,
                  therapist:
                    c.parentInvitedTherapistsPerLearner ?? def.collaborationLimits.therapist,
                  teacher: c.parentInvitedTeachersPerLearner ?? def.collaborationLimits.teacher,
                };
              }
            }
          } else if (scope.learner.tenantId) {
            const [st] = await db
              .select({ name: tenants.name })
              .from(tenants)
              .where(eq(tenants.id, scope.learner.tenantId))
              .limit(1);
            if (st?.name) sponsorName = st.name;
          }
          const [lRow] = await db
            .select({ supportPreferences: learnersTable.supportPreferences })
            .from(learnersTable)
            .where(eq(learnersTable.id, scope.learner.id))
            .limit(1);
          const consentObj = (lRow?.supportPreferences as any)?.sponsorDataConsent;
          if (consentObj?.granted === true) whatSponsorSees = "consented_summary";
        } catch {
          // Keep safe aggregate-only defaults if auxiliary lookup fails.
        }
        sponsor = {
          name: sponsorName,
          contractId: eff.enterpriseContractId,
          tierDisplayName: def.displayName,
          termEndsAt,
          whatSponsorSees,
          dataOwnership: "family",
        };
      }

      return {
        learnerId: eff.learnerId,
        planId: eff.planId,
        planVersion: eff.planVersion,
        offerVersion: offer.version,
        offerVersionBasis: offer.basis,
        // True when a paid stamp is not a registered offer: baseline terms
        // apply and the row is listed for reconciliation.
        needsReconciliation: offer.needsReconciliation,
        displayName: def.displayName,
        priceLabel:
          eff.sponsorshipType === "enterprise"
            ? `Sponsored by ${sponsor?.name ?? "your organization"}`
            : displayPriceForOffer(eff.planId, offer.version),
        amountCents: eff.sponsorshipType === "enterprise" ? 0 : def.amountCents,
        collaborationLimits,
        homeworkHelper: terms?.homeworkHelper ?? null,
        parentIepReport: terms?.parentIepReport ?? null,
        // Whether THIS viewer may change the plan (a second parent may not).
        canManagePlan: canManagePlan(scope.role, eff),
        viewerRole: scope.role,
        sponsorshipType: eff.sponsorshipType,
        sponsor,
        isFamilyTrial: eff.isFamilyTrial === true,
        status: eff.status,
        source: eff.source,
        cancelAtPeriodEnd: eff.cancelAtPeriodEnd,
        currentPeriodEnd: eff.currentPeriodEnd?.toISOString?.() ?? null,
        selectedSubjects: eff.selectedSubjects,
        selectableSubjectLimit: def.selectableSubjectLimit,
      };
    },
  );

  // GET entitlements (per-subject lock state) -------------------------------
  app.get<{ Params: { learnerId: string } }>(
    "/api/billing/learners/:learnerId/entitlements",
    async (req, reply) => {
      const scope = await scopeLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;
      // X27: a PLATFORM_ADMIN read of another tenant's learner billing states an audited reason.
      if (
        !(await requireBillingSupportReason(db, req, reply, scope.user, {
          tenantId: scope.learner.tenantId,
          resource: "learner_entitlements",
          learnerId: scope.learner.id,
        }))
      )
        return;
      const { effective, subjects } = await resolveLearnerEntitlementSnapshot(
        db,
        scope.learner.id,
        scope.learner.tenantId,
        new Date(),
      );
      return {
        learnerId: effective.learnerId,
        planId: effective.planId,
        sponsorshipType: effective.sponsorshipType,
        subjects: subjects.map((s) => ({
          subjectId: s.subjectId,
          subjectName: getSubjectMeta(s.subjectId).name,
          tutorKey: s.tutorKey,
          allowed: s.access.allowed,
          entitlementSource: s.access.entitlementSource,
          denialReason: s.access.denialReason,
          usageLimited: s.access.usageLimited,
          remainingSeconds: s.access.remainingSeconds,
          resetsAt: s.access.resetsAt,
          recommendedPlanId: s.access.recommendedPlanId,
          upgradeAction: s.access.upgradeAction,
        })),
      };
    },
  );

  // GET subjects (Pro selections) -------------------------------------------
  app.get<{ Params: { learnerId: string } }>(
    "/api/billing/learners/:learnerId/subjects",
    async (req, reply) => {
      const scope = await scopeLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;
      // X27: a PLATFORM_ADMIN read of another tenant's learner billing states an audited reason.
      if (
        !(await requireBillingSupportReason(db, req, reply, scope.user, {
          tenantId: scope.learner.tenantId,
          resource: "learner_subjects",
          learnerId: scope.learner.id,
        }))
      )
        return;
      const eff = await loadLearnerEffectivePlan(db, scope.learner.id, scope.learner.tenantId);
      const active = await loadActiveSelections(db, scope.learner.id);
      return {
        learnerId: scope.learner.id,
        planId: eff.planId,
        selectableSubjectLimit: getPlanDefinition(eff.planId).selectableSubjectLimit,
        selectedSubjects: active.map((id) => ({ id, name: getSubjectMeta(id).name })),
        remainingSelections: remainingProSelections(active.length),
        eligibleSubjects: PRO_SELECTABLE_SUBJECT_IDS.map((id) => ({
          id,
          name: getSubjectMeta(id).name,
        })),
      };
    },
  );

  // PUT subjects (set Pro selections; parent only) --------------------------
  app.put<{ Params: { learnerId: string }; Body: { subjects?: unknown } }>(
    "/api/billing/learners/:learnerId/subjects",
    async (req, reply) => {
      const scope = await scopeLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;
      // Load the effective plan first so the management decision can see the
      // sponsorship type (a district admin may manage only sponsored plans).
      const eff = await loadLearnerEffectivePlan(db, scope.learner.id, scope.learner.tenantId);
      if (!canManagePlan(scope.role, eff)) {
        return reply
          .status(403)
          .send({ error: "Only the account-owner parent or an authorized admin may change subjects" });
      }
      const raw = Array.isArray((req.body as any)?.subjects) ? (req.body as any).subjects : [];
      const subjectIds: SubjectId[] = [];
      for (const v of raw) {
        if (typeof v === "string" && isSubjectId(v) && isProSelectableSubject(v)) {
          subjectIds.push(v);
        } else {
          return reply
            .status(400)
            .send({ error: `Invalid or non-selectable subject: ${String(v)}` });
        }
      }
      if (eff.planId !== "pro") {
        return reply
          .status(409)
          .send({ error: "Additional subject selection is only available on the Pro plan" });
      }
      const result = await applyLearnerSubjectSelections(db, {
        learnerId: scope.learner.id,
        subjectIds,
        selectedBy: scope.user.sub,
      });
      if (!result.ok) {
        return reply.status(422).send({ error: `Invalid selection: ${result.error}` });
      }
      await emitBillingAudit(db, log, {
        eventType: "learner.subject_selected",
        tenantId: scope.learner.tenantId,
        userId: scope.user.sub,
        resourceId: scope.learner.id,
        details: { subjects: result.active },
      });
      return { learnerId: scope.learner.id, selectedSubjects: result.active };
    },
  );

  // GET usage (weekly Free metering) ----------------------------------------
  app.get<{ Params: { learnerId: string } }>(
    "/api/billing/learners/:learnerId/usage",
    async (req, reply) => {
      const scope = await scopeLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;
      // X27: a PLATFORM_ADMIN read of another tenant's learner billing states an audited reason.
      if (
        !(await requireBillingSupportReason(db, req, reply, scope.user, {
          tenantId: scope.learner.tenantId,
          resource: "learner_usage",
          learnerId: scope.learner.id,
        }))
      )
        return;
      const eff = await loadLearnerEffectivePlan(db, scope.learner.id, scope.learner.tenantId);
      const now = new Date();
      const week = usageWeekKey(now);
      const usage = await loadWeeklyUsage(db, scope.learner.id, week);
      const limit = weeklyAllowanceSeconds(eff.planId);
      // Homework Helper is a separate monthly allowance; it never draws on
      // the weekly figures above. `unknown` (never `unlimited`) when the
      // meter cannot be read, so a client does not show time that may not
      // be there.
      let homeworkHelper: HomeworkHelperUsageView | { state: "unknown" };
      try {
        homeworkHelper = homeworkHelperUsageView(
          await readHomeworkHelperBalance(db, {
            learnerId: scope.learner.id,
            tenantId: scope.learner.tenantId,
            at: now,
          }),
        );
      } catch (err) {
        log.error("homework helper balance unavailable", { learnerId: scope.learner.id, err: String(err) });
        homeworkHelper = { state: "unknown" };
      }
      return {
        learnerId: scope.learner.id,
        planId: eff.planId,
        usageWeek: week,
        usageLimited: limit != null,
        weeklyLimitSeconds: limit,
        usedSeconds: usage.committedSeconds,
        reservedSeconds: usage.reservedSeconds,
        remainingSeconds: remainingSeconds(limit, usage),
        resetsAt: usageWeekResetsAt(now),
        homeworkHelper,
      };
    },
  );

  // POST upgrade-request -----------------------------------------------------
  app.post<{
    Params: { learnerId: string };
    Body: { subjectId?: string; tutorKey?: string; activityType?: string };
  }>("/api/billing/learners/:learnerId/upgrade-requests", async (req, reply) => {
    const scope = await scopeLearner(db, req, reply, req.params.learnerId);
    if (!scope) return;
    const body = req.body ?? {};

    // Resolve the (tutor, subject) the gate is about.
    let subjectId: SubjectId | null = null;
    if (typeof body.subjectId === "string" && isSubjectId(body.subjectId)) {
      subjectId = body.subjectId;
    } else if (typeof body.tutorKey === "string") {
      const subs = getSubjectsForTutor(body.tutorKey as any);
      subjectId = subs[0] ?? null;
    }
    if (!subjectId) {
      return reply.status(400).send({ error: "subjectId or tutorKey is required" });
    }
    const tutorKey = getTutorKeyForSubject(subjectId);

    const { access, effective } = await resolveAccess(db, {
      learnerId: scope.learner.id,
      tenantId: scope.learner.tenantId,
      tutorKey,
      subjectId,
      requestedAt: new Date(),
    });

    if (access.allowed) {
      return reply.send({ allowed: true, message: "Already entitled; no upgrade needed" });
    }

    const result = await createUpgradeRequest(db, {
      learner: {
        id: scope.learner.id,
        tenantId: scope.learner.tenantId,
        parentId: scope.learner.parentId,
        name: scope.learner.name,
      },
      requestedByUserId: actingUserId(scope),
      requestedSubjectId: subjectId,
      requestedTutorKey: tutorKey,
      access,
      storedPlanVersion: effective.source === "assignment" ? effective.planVersion : null,
    });

    await emitBillingAudit(db, log, {
      eventType: "learner.upgrade_requested",
      tenantId: scope.learner.tenantId,
      userId: actingUserId(scope),
      resourceId: scope.learner.id,
      details: { reason: result.reason, recommendedPlanId: result.recommendedPlanId },
    });
    if (result.created) {
      await emitBillingAudit(db, log, {
        eventType: "parent.upgrade_email_enqueued",
        tenantId: scope.learner.tenantId,
        resourceId: result.id,
        details: { reason: result.reason },
      });
    }

    return reply.send({
      allowed: false,
      requestId: result.id,
      status: result.status,
      created: result.created,
      reason: result.reason,
      recommendedPlanId: result.recommendedPlanId,
      upgradeAction: access.upgradeAction,
      confirmationRoute: result.confirmationRoute,
    });
  });

  // ── J1.4: "What your sponsor sees" + per-family child-level sharing consent ──
  app.get<{ Params: { learnerId: string } }>(
    "/api/billing/learners/:learnerId/sponsor-privacy",
    async (req, reply) => {
      const scope = await scopeLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;
      const { learners: learnersTable } = await import("@aivo/db");
      const [row] = await db
        .select({ supportPreferences: learnersTable.supportPreferences })
        .from(learnersTable)
        .where(eq(learnersTable.id, scope.learner.id))
        .limit(1);
      const consent = (row?.supportPreferences as any)?.sponsorDataConsent ?? null;
      const shareChildSummary = consent?.granted === true;
      return {
        learnerId: scope.learner.id,
        dataOwnership: "family",
        defaultPosture: "aggregate_only",
        shareChildSummary,
        updatedAt: consent?.updatedAt ?? null,
        updatedBy: consent?.updatedBy ?? null,
        whatSponsorSees: shareChildSummary
          ? [
              "Active learning minutes and attendance summary for this child",
              "High-level subject progress indicators (non-clinical)",
            ]
          : [
              "Only de-identified cohort aggregates with small-cell suppression (groups smaller than 5 are hidden)",
              "Seat activation status (active vs. dormant)",
            ],
        whatSponsorNeverSees: [
          "IEP documents, disability labels, or special-education legal records",
          "Sensory or clinical profiles",
          "Private tutor chats, homework photos, or family messages",
        ],
      };
    },
  );

  app.put<{ Params: { learnerId: string }; Body: { shareChildSummary?: boolean } }>(
    "/api/billing/learners/:learnerId/sponsor-privacy",
    async (req, reply) => {
      const scope = await scopeLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;
      if (scope.role !== "parent" && scope.role !== "admin") {
        return reply
          .code(403)
          .send({ error: "Only the learner's guardian may change sponsor data sharing consent." });
      }
      const shareChildSummary = Boolean(req.body?.shareChildSummary === true);
      const now = new Date();
      const { learners: learnersTable } = await import("@aivo/db");
      const [row] = await db
        .select({ supportPreferences: learnersTable.supportPreferences })
        .from(learnersTable)
        .where(eq(learnersTable.id, scope.learner.id))
        .limit(1);
      const prefs =
        row?.supportPreferences && typeof row.supportPreferences === "object"
          ? { ...(row.supportPreferences as Record<string, unknown>) }
          : {};
      prefs.sponsorDataConsent = {
        granted: shareChildSummary,
        updatedAt: now.toISOString(),
        updatedBy: scope.user.sub,
      };
      await db
        .update(learnersTable)
        .set({ supportPreferences: prefs, updatedAt: now })
        .where(eq(learnersTable.id, scope.learner.id));

      await emitBillingAudit(db, log, {
        eventType: shareChildSummary
          ? "learner.sponsor_sharing_consented"
          : "learner.sponsor_sharing_revoked",
        tenantId: scope.learner.tenantId,
        userId: scope.user.sub,
        resourceId: scope.learner.id,
        details: { shareChildSummary },
      });

      return {
        ok: true,
        learnerId: scope.learner.id,
        shareChildSummary,
        whatSponsorSees: shareChildSummary ? "consented_summary" : "aggregate_only",
        updatedAt: now.toISOString(),
      };
    },
  );
}

import { runProvisionOperation, ProvisionOperationError } from "../lib/provision-operation.js";
import { FastifyInstance } from "fastify";
import crypto from "crypto";
import {
  users,
  learners,
  tenants,
  schools,
  classrooms,
  classroomEnrollments,
  consentRecords,
  languageProfiles,
  learnerCaregivers,
  learnerTeachers,
  learnerTherapists,
  learnerParents,
  auditEvents,
  appendAudit,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  inviteGuardianForLearner,
  sendTeacherProvisionInvite,
  hashInviteToken,
  INVITE_TTL_HOURS,
} from "../lib/district-onboarding.js";
import {
  frameworkScopeOf,
  lookupCurriculumAsync,
  lookupCurriculumByCountry,
  resolveJurisdictionViaCurriculumSvc,
  withoutDistrictAffiliation,
  type CurriculumResult,
} from "../services/curriculum-lookup.js";
import {
  alignmentAfterGradeChange,
  alignmentWithEnrolledGrade,
} from "../services/enrollment-alignment.js";
import { setLearnerPin } from "../services/learner-pin.js";
import { enqueueEnrolledGradeCommand } from "../lib/brain-grade-command.js";
import {
  ageBandFromDob,
  guardianLearnerIds,
  parseSchoolingMode,
  placementForCreate,
  placementForUpdate,
  placementLocation,
  presentLearner,
  presentLearnersFor,
  requiresParentConsentFor,
  safeErrorForLog,
} from "../lib/learner-grade.js";
import { nameTooLongRefusal } from "../lib/learner-name.js";
import { registerOnboardingConfirmationRoutes } from "./onboarding-confirmations.js";
import { identityRouteLog } from "../lib/route-log.js";

function clientIpOf(req: any): string | null {
  return req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
}

function ipHashOf(ip: string | null): string | null {
  if (!ip) return null;
  return crypto.createHash("sha256").update(ip).digest("hex");
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

async function authenticate(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ error: "Missing authorization header", code: "unauthenticated" });
  }
  try {
    const payload = await verifyJWT(auth.slice(7));
    req.user = payload;
  } catch {
    return reply.status(401).send({ error: "Invalid token", code: "unauthenticated" });
  }
}

// Resolve learners that the given user has been granted access to via an
// ACCEPTED collaboration invite (caregiver / teacher / therapist). A single
// user can be connected to many learners across tenants.
async function fetchConnectedLearners(db: any, userId: string): Promise<any[]> {
  const [careRows, teachRows, theraRows] = await Promise.all([
    db
      .select({ learnerId: learnerCaregivers.learnerId })
      .from(learnerCaregivers)
      .where(
        and(
          eq(learnerCaregivers.caregiverUserId, userId),
          eq(learnerCaregivers.status, "ACCEPTED"),
        ),
      ),
    db
      .select({ learnerId: learnerTeachers.learnerId })
      .from(learnerTeachers)
      .where(
        and(eq(learnerTeachers.teacherUserId, userId), eq(learnerTeachers.status, "ACCEPTED")),
      ),
    db
      .select({ learnerId: learnerTherapists.learnerId })
      .from(learnerTherapists)
      .where(
        and(
          eq(learnerTherapists.therapistUserId, userId),
          eq(learnerTherapists.status, "ACCEPTED"),
        ),
      ),
  ]);

  const ids = Array.from(
    new Set<string>([
      ...careRows.map((r: any) => r.learnerId),
      ...teachRows.map((r: any) => r.learnerId),
      ...theraRows.map((r: any) => r.learnerId),
    ]),
  );
  if (ids.length === 0) return [];
  return db.select().from(learners).where(inArray(learners.id, ids));
}

/**
 * D9: the learners this parent holds an ACCEPTED co-guardian seat on
 * (learner_parents, status ACCEPTED or ACTIVE: the same "accepted" set
 * family-svc, @aivo/db learner-access and this service's guardian check in
 * lib/learner-grade.ts use). A seat counts only for a learner in the seat's
 * own tenant; pending, suspended, declined, expired, revoked and removed
 * seats never list a learner.
 */
async function fetchCoParentedLearners(db: any, userId: string): Promise<any[]> {
  const seats: Array<{ learnerId: string; tenantId: string }> = await db
    .select({ learnerId: learnerParents.learnerId, tenantId: learnerParents.tenantId })
    .from(learnerParents)
    .where(and(eq(learnerParents.userId, userId), inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"])));
  if (seats.length === 0) return [];
  const seatKeys = new Set(seats.map((s) => `${s.learnerId}:${s.tenantId}`));
  const rows = await db
    .select()
    .from(learners)
    .where(inArray(learners.id, [...new Set(seats.map((s) => s.learnerId))]));
  return rows.filter((r: any) => seatKeys.has(`${r.id}:${r.tenantId}`));
}

function mergeLearners(a: any[], b: any[]): any[] {
  const seen = new Set<string>();
  const out: any[] = [];
  for (const row of [...a, ...b]) {
    if (!row?.id || seen.has(row.id)) continue;
    seen.add(row.id);
    out.push(row);
  }
  return out;
}

export async function registerUserRoutes(app: FastifyInstance) {
  app.get(
    "/api/users/me",
    {
      schema: { tags: ["Users"], security: [{ bearerAuth: [] }] },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const [u] = await db.select().from(users).where(eq(users.id, user.sub)).limit(1);
      if (!u) throw { statusCode: 404, message: "User not found" };
      return {
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.role,
        tenantId: u.tenantId,
        avatarUrl: u.avatarUrl,
        timezone: u.timezone ?? null,
        tzSource: u.tzSource ?? null,
      };
    },
  );

  /**
   * C8 (mobile Settings, staff + caregiver): the signed-in account's own
   * profile — name and email — for any role. Identity comes from the
   * verified session only; there is no user-id parameter. Typed outcomes:
   * 404 `account_not_found` (token for a deleted account), 503
   * `temporarily_unavailable` (never a 500 or an empty profile). `name` is
   * null when the account has none — the client shows its placeholder, never
   * the email or an id in its place. Sent `private, no-store`.
   */
  app.get(
    "/api/users/me/profile",
    {
      schema: { tags: ["Users"], security: [{ bearerAuth: [] }] },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      reply.header("cache-control", "private, no-store");
      let row: any;
      try {
        [row] = await db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
            emailVerified: users.emailVerified,
            role: users.role,
            tenantId: users.tenantId,
            avatarUrl: users.avatarUrl,
          })
          .from(users)
          .where(eq(users.id, user.sub))
          .limit(1);
      } catch (err) {
        identityRouteLog.logger.warn({ err: (err as Error)?.message }, "profile read failed");
        return reply
          .status(503)
          .send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
      }
      if (!row) return reply.status(404).send({ error: "account_not_found", code: "account_not_found" });
      const name = typeof row.name === "string" && row.name.trim() ? row.name.trim() : null;
      return {
        profile: {
          id: row.id,
          name,
          email: row.email ?? null,
          emailVerified: row.emailVerified === true,
          role: row.role,
          tenantId: row.tenantId ?? null,
          avatarUrl: row.avatarUrl ?? null,
        },
        readAt: new Date().toISOString(),
      };
    },
  );

  // Sprint A8 — per-user timezone. `source:"auto"` (browser-detected) never
  // overwrites an explicit `source:"user"` choice; the value must be a real
  // IANA zone (validated with Intl, not a regex).
  app.patch(
    "/api/users/me/timezone",
    {
      schema: {
        tags: ["Users"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["timezone", "source"],
          additionalProperties: false,
          properties: {
            timezone: { type: "string", minLength: 1, maxLength: 64 },
            source: { type: "string", enum: ["auto", "user"] },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { timezone, source } = req.body as { timezone: string; source: "auto" | "user" };
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: timezone });
      } catch {
        return reply.status(400).send({ error: "Unknown IANA timezone" });
      }
      const [current] = await db.select().from(users).where(eq(users.id, user.sub)).limit(1);
      if (!current) throw { statusCode: 404, message: "User not found" };
      if (source === "auto" && current.tzSource === "user") {
        return { timezone: current.timezone, tzSource: current.tzSource, unchanged: true };
      }
      await db
        .update(users)
        .set({ timezone, tzSource: source })
        .where(eq(users.id, user.sub));
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: user.tenantId || null,
        userId: user.sub,
        eventType: "USER_TIMEZONE_UPDATED",
        resourceType: "user",
        resourceId: user.sub,
        details: { timezone, source },
        ipAddress: clientIpOf(req),
        userAgent: (req.headers["user-agent"] as string) || null,
      });
      return { timezone, tzSource: source };
    },
  );

  app.get(
    "/api/users/learners",
    {
      schema: { tags: ["Users"], security: [{ bearerAuth: [] }] },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      // Every learner in the answer carries the grade-placement fields
      // (gradeSource, gradeSchoolYear, gradeRuleVersion, ageYears, ageBand,
      // needsGradeConfirmation, needsDateOfBirth); dateOfBirth itself only
      // for the learners this caller is a guardian of.
      const present = (rows: any[]) => presentLearnersFor(db, user, rows);
      try {
        if (
          ![
            "LEARNER",
            "PARENT",
            "TEACHER",
            "CAREGIVER",
            "THERAPIST",
            "PLATFORM_ADMIN",
            "DISTRICT_ADMIN",
          ].includes(user.role)
        ) {
          throw { statusCode: 403, message: "Not authorized" };
        }

        // A LEARNER may only see their own learner record. This drives
        // the tier-theme provider in the learner dashboard layout — without
        // it, gradeLevel stays null and every learner falls back to EARLY.
        if (user.role === "LEARNER") {
          if (!isUuid(user.sub)) {
            return [];
          }
          const results = await db.select().from(learners).where(eq(learners.userId, user.sub));
          return present(results);
        }

        if (user.role === "PARENT") {
          if (!isUuid(user.sub)) {
            return [];
          }

          let tenantId = user.tenantId as string | undefined;
          if (!tenantId) {
            const [self] = await db
              .select({ tenantId: users.tenantId })
              .from(users)
              .where(eq(users.id, user.sub))
              .limit(1);
            tenantId = self?.tenantId ?? undefined;
          }

          const parentFilter = tenantId
            ? and(eq(learners.parentId, user.sub), eq(learners.tenantId, tenantId))
            : eq(learners.parentId, user.sub);

          const owned = await db.select().from(learners).where(parentFilter);
          const [coParented, connected] = await Promise.all([
            fetchCoParentedLearners(db, user.sub),
            fetchConnectedLearners(db, user.sub),
          ]);
          return present(mergeLearners(mergeLearners(owned, coParented), connected));
        }

        if (user.role === "CAREGIVER" || user.role === "TEACHER" || user.role === "THERAPIST") {
          if (!isUuid(user.sub)) {
            return [];
          }
          const connected = await fetchConnectedLearners(db, user.sub);
          return present(connected);
        }

        if (user.role === "PLATFORM_ADMIN") {
          const results = await db.select().from(learners);
          return present(results);
        }

        if (!user.tenantId) {
          throw { statusCode: 400, message: "Missing tenant context" };
        }

        const results = await db
          .select()
          .from(learners)
          .where(eq(learners.tenantId, user.tenantId));
        return present(results);
      } catch (err) {
        // The two refusals thrown above (a role with no learner list, an
        // org actor without a tenant) keep the answer they have always had,
        // an empty list: callers in those roles rely on it, and changing it
        // is not part of D9. Anything else is an internal failure, and D9:
        // it is a typed 503, never `200 []`, which every caller (the web BFF
        // roster, the learner tier theme) reads as "no learners".
        const status = (err as { statusCode?: unknown })?.statusCode;
        if (status === 400 || status === 403) return [];
        identityRouteLog.logger.error({ err: safeErrorForLog(err), userSub: user?.sub, role: user?.role }, "Failed to fetch learners");
        return reply.code(503).send({
          error: "temporarily_unavailable",
          code: "temporarily_unavailable",
          retryable: true,
        });
      }
    },
  );

  /**
   * Create a learner (docs/onboarding/dob-grade-design.md §1).
   *
   * Grade placement (@aivo/grade-placement resolveGradeForCreate):
   *   - `dateOfBirth` `YYYY-MM-DD` (a real date, not in the future, age 2 to
   *     22) and/or `gradeLevel` (an exact grade `PreK` | `K` | `1`..`12`, the
   *     stored spelling `Grade 6`, or a legacy band code `preK` | `k2` |
   *     `g35` | `g68` | `g912`);
   *   - `location` `{ zip }` (US) or `{ country }` (ISO alpha-2) picks the
   *     cutoff; without it the legacy `zipCode` / `country` fields are used
   *     when they have that shape, else the default rule;
   *   - `schoolingMode` in_school | homeschool | hybrid | not_in_school |
   *     unknown (unknown is stored as NULL: needs review).
   * Bad input is a typed 400 `{ code, error, detail?, retryable: false }`
   * (INVALID_DATE_OF_BIRTH, GRADE_OR_DOB_REQUIRED, INVALID_GRADE,
   * GRADE_RANGE_NOT_ACCEPTED, INVALID_LOCATION, INVALID_SCHOOLING_MODE),
   * never a 500. A parent must send a date of birth or a grade; org
   * provisioning may send neither (the guardian completes it; the learner
   * then reads needsGradeConfirmation + needsDateOfBirth).
   *
   * IEP: `reportedIepStatus` is the single IEP field. A `hasIep` some
   * clients still send is ignored (never stored).
   */
  app.post(
    "/api/users/learners",
    {
      schema: {
        tags: ["Users"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["name"],
          properties: {
            name: { type: "string" },
            dateOfBirth: { type: "string" },
            gradeLevel: { type: "string" },
            // Validated in the handler so a bad value is a typed 400.
            location: {},
            schoolingMode: { type: "string" },
            pin: { type: "string", minLength: 4, maxLength: 6 },
            diagnoses: { type: "array", items: { type: "string" } },
            reportedIepStatus: { type: "string", enum: ["yes", "no", "unknown", "prefer_not_to_say"] },
            supportPreferences: { type: "object", additionalProperties: false, properties: {
              readAloud: { type: "boolean" }, reducedMotion: { type: "boolean" },
              largeText: { type: "boolean" }, sensoryMode: { type: "string", enum: ["standard", "calm", "high-contrast"] }
            } },
            zipCode: { type: "string" },
            country: { type: "string" },
            region: { type: "string", maxLength: 64 },
            preferredLanguage: { type: "string" },
            // §24/§12 — org provisioning (district/school/NGO admin actor only).
            // The guardian is invited into the parent assessment + learner
            // baseline onboarding for this child; the teacher is linked to its
            // caseload. PLATFORM_ADMIN may target an explicit tenant.
            guardianEmail: { type: "string" },
            guardianName: { type: "string" },
            teacherEmail: { type: "string" },
            schoolId: { type: "string" },
            tenantId: { type: "string" },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user;
      const actorId = String(user?.sub ?? "");
      const tenantId = String(user?.role === "PLATFORM_ADMIN" ? ((req.body as any)?.tenantId ?? user?.tenantId ?? "") : (user?.tenantId ?? ""));
      const key = req.headers["idempotency-key"];
      if (typeof key !== "string") return reply.code(428).send({ error: "idempotency_key_required" });
      let statusCode = 200;
      let captured: any;
      const captureReply: any = {
        status(code: number) { statusCode = code; return this; },
        code(code: number) { statusCode = code; return this; },
        send(payload: any) { captured = payload; return payload; },
      };
      const perform = async (db: any, reply: any) => {

      const user = (req as any).user;
      const body = req.body as any;
      // §24/§12 — org admins (district/school/NGO/foundation/platform) may
      // provision a learner on behalf of a guardian. PARENT keeps the original
      // self-serve path where the caller IS the parent.
      const ADMIN_PROVISION_ROLES = [
        "DISTRICT_ADMIN",
        "SCHOOL_ADMIN",
        "SPED_LEAD",
        "TEACHER",
        "NONPROFIT_ADMIN",
        "FOUNDATION_ADMIN",
        "PLATFORM_ADMIN",
      ];
      const isAdminActor = ADMIN_PROVISION_ROLES.includes(String(user.role));
      try {
        if (user.role !== "PARENT" && !isAdminActor) {
          return reply.status(403).send({ error: "You are not allowed to create learners" });
        }

        // A name the column cannot hold is refused here, not at the insert
        // (see ../lib/learner-name.ts).
        const longName = nameTooLongRefusal(body.name, "name") ?? nameTooLongRefusal(body.guardianName, "guardianName");
        if (longName) return reply.status(longName.status).send(longName.body);

        // Grade placement first: bad input is a typed 400 before anything is
        // written (and the whole operation rolls back on any 4xx anyway).
        const loc = placementLocation(body);
        if (!loc.ok) return reply.status(loc.refusal.status).send(loc.refusal.body);
        const mode = parseSchoolingMode(body.schoolingMode);
        if (!mode.ok) return reply.status(mode.refusal.status).send(mode.refusal.body);
        const placement = placementForCreate(body, loc.location, { gradeOptional: isAdminActor });
        if (!placement.ok) return reply.status(placement.refusal.status).send(placement.refusal.body);
        const placed = placement.columns;
        // An explicit `location` also feeds the curriculum lookup when the
        // legacy zipCode / country fields are absent; the legacy fields keep
        // driving it exactly as before otherwise.
        const explicit = body.location != null ? loc.location : null;
        const requestedZip: string | undefined =
          (typeof body.zipCode === "string" && body.zipCode) || explicit?.zip || undefined;
        const country: string | undefined =
          (typeof body.country === "string" && body.country) ||
          (explicit?.country ? explicit.country.toUpperCase() : explicit?.zip ? "US" : undefined);
        // This family enrollment field is a US ZIP, not an international postcode.
        const zipCode = !isAdminActor && country && country.trim().toUpperCase() !== "US"
          ? undefined
          : requestedZip;

        let parentUserId: string | undefined;
        let tenantId: string | undefined;
        // Org-provisioning context — populated only for admin actors so the
        // post-create linkage + response know who to invite.
        let guardianEmail: string | undefined;
        let guardianName: string | undefined;
        let guardianIsNew = false;
        let schoolMeta: { id: string; name: string; tenantId: string } | null = null;
        const adminUserId = isUuid(user.sub) ? user.sub : undefined;

        if (!isAdminActor) {
          // ---- Parent self-serve (unchanged): the caller IS the parent. ----
          parentUserId = isUuid(user.sub) ? user.sub : undefined;
          tenantId = user.tenantId as string | undefined;
          if (!parentUserId || !tenantId) {
            const selfWhere = isUuid(user.sub)
              ? eq(users.id, user.sub)
              : typeof user.email === "string" && user.email.length > 0
                ? eq(users.email, user.email)
                : undefined;
            if (selfWhere) {
              const [self] = await db
                .select({ id: users.id, tenantId: users.tenantId })
                .from(users)
                .where(selfWhere)
                .limit(1);
              parentUserId = parentUserId ?? self?.id ?? undefined;
              tenantId = tenantId ?? self?.tenantId ?? undefined;
            }
          }
          if (!parentUserId) {
            return reply.status(400).send({ error: "Invalid parent identity context" });
          }
          if (!tenantId) {
            return reply.status(400).send({ error: "Missing tenant context" });
          }
        } else {
          // ---- Org provisioning (admin actor). ----
          // The acting admin's own tenant scopes the learner; PLATFORM_ADMIN may
          // target an explicit tenant via body.tenantId.
          tenantId =
            user.role === "PLATFORM_ADMIN"
              ? (typeof body.tenantId === "string" && body.tenantId) || (user.tenantId as string)
              : (user.tenantId as string);
          if (!isUuid(tenantId)) {
            return reply
              .status(400)
              .send({ error: "A tenant-scoped admin is required to provision a learner" });
          }
          guardianEmail =
            typeof body.guardianEmail === "string" ? body.guardianEmail.trim().toLowerCase() : "";
          if (!guardianEmail) {
            return reply
              .status(400)
              .send({ error: "guardianEmail is required to provision a learner" });
          }
          guardianName =
            (typeof body.guardianName === "string" && body.guardianName.trim()) || guardianEmail;

          // Resolve the school. School admins / teachers provision into their own
          // school, so default to the actor's school when the body omits one;
          // district/platform admins choose explicitly. Either way the school is
          // validated against the acting tenant (defence in depth).
          let resolvedSchoolId: string | undefined =
            typeof body.schoolId === "string" && body.schoolId ? body.schoolId : undefined;
          if (!resolvedSchoolId && adminUserId) {
            const [self] = await db
              .select({ schoolId: users.schoolId })
              .from(users)
              .where(eq(users.id, adminUserId))
              .limit(1);
            resolvedSchoolId = (self?.schoolId as string | null) ?? undefined;
          }
          if (resolvedSchoolId) {
            if (!isUuid(resolvedSchoolId)) {
              return reply.status(400).send({ error: "Invalid schoolId" });
            }
            const [school] = await db
              .select({ id: schools.id, name: schools.name, tenantId: schools.tenantId })
              .from(schools)
              .where(eq(schools.id, resolvedSchoolId))
              .limit(1);
            if (!school || school.tenantId !== tenantId) {
              return reply.status(400).send({ error: "School is not part of your organization" });
            }
            schoolMeta = { id: school.id, name: school.name, tenantId: school.tenantId };
          }

          // Find-or-create the guardian PARENT user (pending until they accept).
          // `users.email` is GLOBALLY unique (users_email_unique), so this lookup
          // MUST be global — not tenant-scoped. A tenant-scoped lookup misses an
          // email that already exists in another tenant, and the follow-up INSERT
          // then violates the unique index → the whole provision 500s ("Failed to
          // create learner").
          //
          // What we do with an existing match depends on WHO owns the email:
          //  * an existing consumer PARENT (in any tenant) is reused — a parent
          //    can have children across districts under one identity; an account
          //    with a password is linked, a pending one still gets the invite.
          //  * an email that already belongs to a STAFF/ADMIN account (platform/
          //    district/school admin, SPED lead, teacher, …) is NOT reused as a
          //    guardian — conflating a staff identity with a consumer parent is
          //    wrong. We fail closed with an actionable 409 so the admin supplies
          //    the parent's own email instead.
          const [existingGuardian] = await db
            .select({ id: users.id, passwordHash: users.passwordHash, role: users.role })
            .from(users)
            .where(eq(users.email, guardianEmail))
            .limit(1);
          if (existingGuardian) {
            if (String(existingGuardian.role) !== "PARENT") {
              return reply.status(409).send({
                error:
                  "That guardian email already belongs to a staff or admin account. Use the parent's own email address.",
                code: "guardian_email_in_use",
                field: "guardianEmail",
              });
            }
            parentUserId = existingGuardian.id;
            // A pending guardian (no password yet) still needs onboarding.
            guardianIsNew = !existingGuardian.passwordHash;
          } else {
            const [createdGuardian] = await db
              .insert(users)
              .values({
                tenantId,
                email: guardianEmail,
                name: guardianName,
                role: "PARENT",
                emailVerified: false,
              } as any)
              .returning({ id: users.id });
            parentUserId = createdGuardian.id;
            guardianIsNew = true;
          }
        }

        // Both branches must have resolved a parent + tenant by here.
        if (!parentUserId || !tenantId) {
          return reply.status(400).send({ error: "Could not resolve provisioning context" });
        }

        // Licensing enforcement.
        //   * B2C_PARENT_PAY tenants: NO learner cap. Subscriptions are
        //     strictly per learner (one subscription ↔ one learner, never
        //     two), so a parent may add any number of learners — each starts
        //     on Free and gets its own subscription when the parent buys a
        //     plan for that specific learner. Adding a learner is never
        //     gated on any other learner's plan.
        //   * B2B_SEAT_LICENSED tenants: capped by tenants.seat_limit
        //     (NULL = unlimited); one seat maps to one learner.
        // We read the tenant licensing tier inside the handler instead of
        // caching so a tier upgrade takes effect on the next request.
        // J1.1: One seat model — B2B_SEAT_LICENSED tenants enforce capacity
        // against the locked `seat_pools` row (not lock-free `tenants.seat_limit`).
        // B2C_FAMILY tenants remain strictly per-learner with unlimited children.
        const { checkTenantSeatCapacityLocked, claimEnterpriseSeatForLearner } = await import(
          "../lib/enterprise-seat-claim.js"
        );
        const capCheck =
          typeof db.transaction === "function"
            ? await db.transaction((tx: any) => checkTenantSeatCapacityLocked(tx, tenantId))
            : await checkTenantSeatCapacityLocked(db, tenantId);
        if (!capCheck.ok) {
          return reply.status(409).send({
            error: capCheck.error,
            code: capCheck.code,
            licensingTier: "B2B_SEAT_LICENSED",
            seatLimit: capCheck.total,
            currentSeats: capCheck.used,
          });
        }

        // runProvisionOperation locks the tenant row before entering this transaction.
        // Only this guardian's children can be proposed as an existing profile.
        if (body.allowDuplicate !== true && typeof body.name === "string" && body.name.trim()) {
          const name = body.name.trim().toLowerCase();
          const candidates = await db.select({
            id: learners.id, dateOfBirth: learners.dateOfBirth, gradeLevel: learners.gradeLevel,
          }).from(learners).where(and(
            eq(learners.tenantId, tenantId), eq(learners.parentId, parentUserId), isNull(learners.districtReleasedAt),
            sql`lower(btrim(${learners.name})) = ${name}`,
          ));
          const match = candidates.find((row: { dateOfBirth: string | null; gradeLevel: string | null }) => {
            if (placed.dateOfBirth && row.dateOfBirth) return placed.dateOfBirth === row.dateOfBirth;
            return (body.checkDuplicate === true || typeof body.gradeLevel === "string")
              && row.gradeLevel != null && row.gradeLevel === placed.gradeLevel;
          });
          if (match) return reply.status(409).send({
            code: "duplicate_learner", existingLearnerId: match.id,
            error: "This guardian already has a learner profile matching these details.",
          });
        }

        const [learnerUser] = await db
          .insert(users)
          .values({
            tenantId,
            name: body.name,
            role: "LEARNER",
          })
          .returning();

        const region = typeof body.region === "string" ? body.region.trim() || undefined : undefined;
        const resolvedCurriculum = await lookupCurriculumAsync({
          zipCode,
          country,
          region,
        });
        const homeMode = mode.value === "homeschool" || mode.value === "not_in_school";
        const curriculum = isAdminActor || (homeMode && resolvedCurriculum.country === "US")
          ? resolvedCurriculum
          : withoutDistrictAffiliation(resolvedCurriculum);
        const curriculumScope = frameworkScopeOf(curriculum);

        // F-43: when the jurisdiction can't be resolved to a real framework the
        // resolver returns a pending placeholder. The learner is still created,
        // but we leave `curriculum_framework` NULL (so it surfaces in the
        // district manual-review / unmapped queue) and stamp the source +
        // jurisdiction label instead of silently persisting a wrong default.
        const curriculumPending = curriculum.pending === true;

        const [learner] = await db
            .insert(learners)
            .values({
              tenantId,
              userId: learnerUser.id,
              parentId: parentUserId,
              name: body.name,
              // A `YYYY-MM-DD` calendar day (never a Date): see learner-grade.ts.
              dateOfBirth: placed.dateOfBirth ?? undefined,
              gradeLevel: placed.gradeLevel ?? undefined,
              gradeSource: placed.gradeSource,
              gradeSchoolYear: placed.gradeSchoolYear,
              gradeRuleVersion: placed.gradeRuleVersion,
              gradeNeedsConfirmation: placed.gradeNeedsConfirmation,
              ...(mode.value !== undefined ? { schoolingMode: mode.value } : {}),
              diagnoses: body.diagnoses || [],
              reportedIepStatus: body.reportedIepStatus ?? null,
              supportPreferences: body.supportPreferences ?? {},
              zipCode,
              country: country || "US",
              region: isAdminActor ? body.region : curriculum.region ?? curriculum.state ?? region,
              schoolId: schoolMeta?.id ?? undefined,
              districtId: curriculum.districtId,
              districtName: curriculum.districtName,
              // NULL framework => manual-review queue when pending; never a guess.
              curriculumFramework: curriculumPending ? null : curriculum.curriculumFramework,
              curriculumSource: curriculumPending ? "pending_review" : curriculum.curriculumAlignment.source,
              jurisdiction: curriculumPending ? curriculum.jurisdiction ?? null : undefined,
              // Jurisdiction lookup + enrolled-grade keys: learning-svc
              // generates from grade_band/delivery_level, so they must be
              // present from day one (the baseline later refines
              // delivery_level from θ).
              curriculumAlignment: alignmentWithEnrolledGrade(
                curriculum.curriculumAlignment,
                placed.gradeLevel,
              ),
            })
            .returning();

        // J1.2: Bind B2B learners to their organization's seat pool + contract
        // plan assignment atomically (skipped cleanly for B2C_FAMILY tenants).
        const seatClaim = await claimEnterpriseSeatForLearner(db, {
          tenantId,
          learnerId: learner.id,
          accountOwnerId: parentUserId,
          schoolId: schoolMeta?.id ?? null,
          assignedBy: user?.sub ?? null,
        });
        if (!seatClaim.ok) {
          return reply.status(409).send({
            error: seatClaim.error,
            code: seatClaim.code,
            licensingTier: "B2B_SEAT_LICENSED",
            seatLimit: seatClaim.total,
            currentSeats: seatClaim.used,
          });
        }


        if (body.preferredLanguage) {
          // Cross-platform unification (Task #34): the learner's preferred
          // language drives tutor-response language across web + mobile, so a
          // failed write must be visible (logged), not silently swallowed.
          // It stays non-fatal — the learner is already created — but is no
          // longer invisible when it breaks.
          try {
            await db
              .insert(languageProfiles)
              .values({
                learnerId: learner.id,
                primaryLanguage: body.preferredLanguage,
                preferredInstructionLanguage: body.preferredLanguage,
              });
          } catch (langErr) {
            identityRouteLog.logger.error(
              { err: langErr, learnerId: learner.id, preferredLanguage: body.preferredLanguage },
              "Failed to persist learner language profile",
            );
          }
        }

        if (body.pin) {
          await setLearnerPin(db, learnerUser.id, body.pin);
        }

        // Creation is not an affirmative COPPA consent event. The dedicated
        // guardian consent ceremony owns its record and evidence.

        // Sprint A6 — derive the consent regime from the birth date and
        // return it so clients gate the learner surface deterministically.
        // Calendar arithmetic on the validated date (@aivo/grade-placement
        // isUnder13); no date fails CLOSED (treated as under 13).
        const requiresParentConsent = requiresParentConsentFor(placed.dateOfBirth);

        const ip = clientIpOf(req);
        const ua = (req.headers["user-agent"] as string) || null;
        await appendAudit(db, "audit_events", auditEvents, {
          tenantId,
          userId: isAdminActor ? (adminUserId ?? parentUserId) : parentUserId,
          eventType: "LEARNER_CREATED",
          resourceType: "learner",
          resourceId: learner.id,
          details: {
            // Never the date of birth (nor an exact age): the age band only.
            ageBand: ageBandFromDob(placed.dateOfBirth),
            gradeSource: placed.gradeSource,
            gradeSchoolYear: placed.gradeSchoolYear,
            needsGradeConfirmation: learner.gradeNeedsConfirmation ?? null,
            needsDateOfBirth: !placed.dateOfBirth,
            requiresParentConsent,
            hasPin: !!body.pin,
            reportedIepStatus: body.reportedIepStatus ?? "unknown",
            // F-43: flag learners routed to the curriculum manual-review queue
            // (jurisdiction unresolved) so provisioning + review are auditable.
            ...(curriculumPending
              ? { curriculumPendingReview: true, jurisdiction: curriculum.jurisdiction ?? null }
              : {}),
            ...(isAdminActor
              ? {
                  provisionedBy: { role: user.role, sub: user.sub },
                  guardianEmail,
                  teacherEmail:
                    typeof body.teacherEmail === "string" ? body.teacherEmail : undefined,
                  schoolId: schoolMeta?.id ?? null,
                }
              : {}),
          },
          ipAddress: ip,
          userAgent: ua,
        });
        // §24/§12 — post-create org linkage. Each step is fail-soft so a
        // delivery hiccup never rolls back a successfully provisioned learner;
        // every persisted invite row can be resent from an admin surface.
        const provisioning: Record<string, unknown> = {};
        if (isAdminActor) {
          // Guardian onboarding: a brand-new / not-yet-activated guardian gets a
          // single-use invite that lands them on the parent assessment + learner
          // baseline for this child. An already-active guardian is just linked
          // (the learner appears on their dashboard; they complete the
          // assessment from there).
          if (guardianIsNew) {
            try {
              const [tenantRow2] = await db
                .select({ name: tenants.name })
                .from(tenants)
                .where(eq(tenants.id, tenantId))
                .limit(1);
              const g = await inviteGuardianForLearner(db, {
                tenant: { id: tenantId, name: tenantRow2?.name ?? "your organization" },
                learnerId: learner.id,
                learnerName: body.name,
                guardianEmail: guardianEmail!,
                guardianName: guardianName!,
                schoolId: schoolMeta?.id ?? null,
                schoolName: schoolMeta?.name ?? null,
                actor: { sub: user.sub, email: user.email, role: user.role },
                clientIp: ip,
                userAgent: ua,
              });
              provisioning.guardian = {
                status: "invited",
                email: guardianEmail,
                emailSent: g.emailSent,
                inviteUrl: g.inviteUrl,
              };
            } catch (gErr) {
              identityRouteLog.logger.error({ err: gErr, learnerId: learner.id }, "Guardian onboarding invite failed");
              provisioning.guardian = { status: "invite_failed", email: guardianEmail };
            }
          } else {
            provisioning.guardian = { status: "linked", email: guardianEmail };
          }

          // A teacher provisioning a learner auto-joins their own caseload — no
          // self-invite needed (the actor is already an accepted teacher).
          if (user.role === "TEACHER" && adminUserId) {
            try {
              await db.insert(learnerTeachers).values({
                tenantId,
                learnerId: learner.id,
                teacherEmail: (typeof user.email === "string" && user.email.toLowerCase()) || "teacher",
                teacherUserId: adminUserId,
                invitedBy: adminUserId,
                status: "ACCEPTED",
                role: "teacher",
                source: "district",
                acceptedAt: new Date(),
              } as any);
              provisioning.teacher = { status: "linked", email: user.email };
            } catch (selfErr) {
              identityRouteLog.logger.error({ err: selfErr, learnerId: learner.id }, "Teacher self-link failed");
            }

            // Also enroll into the teacher's classroom so classroom-scoped
            // surfaces (gradebook-by-class, classroom quizzes, analytics) include
            // the learner — parity with the lightweight "add student" enroll path.
            if (schoolMeta?.id) {
              try {
                let [classroom] = await db
                  .select({ id: classrooms.id })
                  .from(classrooms)
                  .where(eq(classrooms.teacherId, adminUserId))
                  .limit(1);
                if (!classroom) {
                  [classroom] = await db
                    .insert(classrooms)
                    .values({
                      schoolId: schoolMeta.id,
                      tenantId: schoolMeta.tenantId,
                      name: "My Class",
                      teacherId: adminUserId,
                      gradeLevel: placed.gradeLevel ?? null,
                    })
                    .returning({ id: classrooms.id });
                }
                await db
                  .insert(classroomEnrollments)
                  .values({ classroomId: classroom.id, learnerId: learner.id } as any)
                  .onConflictDoNothing();
              } catch (enrollErr) {
                identityRouteLog.logger.error(
                  { err: enrollErr, learnerId: learner.id },
                  "Teacher classroom enrollment failed",
                );
              }
            }
          }

          // Teacher linkage (optional): attach another teacher to the caseload via
          // learner_teachers (source=district). Acceptance reuses family-svc's
          // collaboration flow.
          const teacherEmail =
            typeof body.teacherEmail === "string" ? body.teacherEmail.trim().toLowerCase() : "";
          if (teacherEmail) {
            try {
              const [teacherUser] = await db
                .select({ id: users.id })
                .from(users)
                .where(
                  and(
                    eq(users.tenantId, tenantId),
                    eq(users.email, teacherEmail),
                    eq(users.role, "TEACHER"),
                  ),
                )
                .limit(1);
              if (teacherUser) {
                await db.insert(learnerTeachers).values({
                  tenantId,
                  learnerId: learner.id,
                  teacherEmail,
                  teacherUserId: teacherUser.id,
                  invitedBy: adminUserId ?? parentUserId,
                  status: "ACCEPTED",
                  role: "teacher",
                  source: "district",
                  acceptedAt: new Date(),
                } as any);
                provisioning.teacher = { status: "linked", email: teacherEmail };
              } else {
                const rawToken = crypto.randomBytes(32).toString("base64url");
                await db.insert(learnerTeachers).values({
                  tenantId,
                  learnerId: learner.id,
                  teacherEmail,
                  invitedBy: adminUserId ?? parentUserId,
                  status: "PENDING",
                  role: "teacher",
                  source: "district",
                  tokenHash: hashInviteToken(rawToken),
                  expiresAt: new Date(Date.now() + INVITE_TTL_HOURS * 60 * 60 * 1000),
                } as any);
                const inviteUrl = `${process.env.WEB_BASE_URL || "https://app.aivolearning.com"}/accept-invite?token=${rawToken}`;
                const sent = await sendTeacherProvisionInvite({
                  to: teacherEmail,
                  name: teacherEmail,
                  schoolName: schoolMeta?.name ?? null,
                  inviteUrl,
                });
                provisioning.teacher = {
                  status: "invited",
                  email: teacherEmail,
                  emailSent: sent,
                  inviteUrl: process.env.NODE_ENV !== "production" ? inviteUrl : undefined,
                };
              }
            } catch (tErr) {
              identityRouteLog.logger.error({ err: tErr, learnerId: learner.id }, "Teacher linkage failed");
              provisioning.teacher = { status: "link_failed", email: teacherEmail };
            }
          }
        }

        return {
          // The date of birth goes back only to the parent who created the
          // learner (the parent of record); an org admin provisioning on a
          // guardian's behalf gets the age band.
          learner: presentLearner(learner, {
            includeDateOfBirth: !isAdminActor && !user.act && !user.imp_sid,
          }),
          curriculumScope,
          requiresParentConsent,
          // F-43: signal that the learner's curriculum could not be resolved and
          // was routed to the district manual-review queue (framework left NULL).
          ...(curriculumPending
            ? { curriculumReviewPending: true, jurisdiction: curriculum.jurisdiction ?? null }
            : {}),
          user: { id: learnerUser.id, name: learnerUser.name, role: "LEARNER" },
          ...(isAdminActor ? { provisioning } : {}),
        };
      } catch (err: any) {
        // safeErrorForLog: a database error's parameters can carry the date of birth.
        identityRouteLog.logger.error({ err: safeErrorForLog(err), userSub: user?.sub, role: user?.role }, "Failed to create learner");
        return reply.status(500).send({ error: "Failed to create learner" });
      }
      };
      try {
        const result = await runProvisionOperation((app as any).db, {
          actorId, tenantId, key, body: req.body, actorRole: user.role,
        }, async (tx) => {
          const value = await perform(tx, captureReply);
          return { statusCode, payload: captured ?? value };
        });
        reply.header("idempotency-replayed", String(result.replayed));
        return reply.code(result.statusCode).send(result.payload);
      } catch (error: any) {
        if (error.provisionResult) return reply.code(error.provisionResult.statusCode).send(error.provisionResult.payload);
        if (error instanceof ProvisionOperationError) return reply.code(error.statusCode).send({ error: error.code });
        identityRouteLog.logger.error({ err: safeErrorForLog(error) }, "Canonical learner operation failed");
        return reply.code(503).send({ error: "provision_unavailable", retryable: true });
      }

    },
  );

  app.put(
    "/api/users/learners/:learnerId",
    {
      schema: {
        tags: ["Users"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          properties: {
            pin: { type: "string", minLength: 4, maxLength: 6 },
            name: { type: "string" },
            gradeLevel: { type: "string" },
            dateOfBirth: { type: "string" },
            // Validated in the handler so a bad value is a typed 400.
            location: {},
          },
        },
      },
      preHandler: authenticate,
    },
    /**
     * Update a learner. `gradeLevel` and `dateOfBirth` are validated exactly
     * like the create (typed 400s, never a 500); see placementForUpdate in
     * ../lib/learner-grade.ts for the grade source each change records. The
     * answer adds `learner` (the presented row: placement fields always,
     * dateOfBirth for the guardian only).
     */
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as {
        pin?: string;
        name?: string;
        gradeLevel?: string;
        dateOfBirth?: string;
        location?: unknown;
      };

      if (!["PARENT", "PLATFORM_ADMIN"].includes(user.role)) {
        return reply.status(403).send({ error: "Not authorized" });
      }

      const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId));
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (user.role === "PARENT" && learner.parentId !== user.sub) {
        return reply.status(403).send({ error: "Not authorized" });
      }
      if (learner.tenantId !== user.tenantId && user.role !== "PLATFORM_ADMIN") {
        return reply.status(403).send({ error: "Not authorized" });
      }

      // Validate before anything is written (a refused name, grade or date
      // must not leave a half-applied PIN or name change behind).
      const longName = nameTooLongRefusal(body.name, "name");
      if (longName) return reply.status(longName.status).send(longName.body);
      const placement = placementForUpdate(learner, body);
      if (!placement.ok) return reply.status(placement.refusal.status).send(placement.refusal.body);
      const placed = placement.columns;

      if (body.pin) {
        // Legacy-era learners (pre web-v2) can lack the underlying LEARNER
        // users row the PIN credential keys on. The old `&& learner.userId`
        // guard SKIPPED the write yet still audited "changed: pin" — the
        // parent saw success and the gate answered "Invalid learner" forever
        // (production: learner df472882, 2026-08-24). Backfill the user row
        // instead; only an actual write failure reaches the caller.
        let learnerUserId: string = learner.userId;
        if (!learnerUserId) {
          const [learnerUser] = await db
            .insert(users)
            .values({
              tenantId: learner.tenantId,
              name: learner.name ?? "Learner",
              role: "LEARNER" as any,
            })
            .returning();
          learnerUserId = learnerUser.id;
          await db.update(learners).set({ userId: learnerUserId }).where(eq(learners.id, learnerId));
        }
        await setLearnerPin(db, learnerUserId, body.pin);
      }

      const updateFields: Record<string, unknown> = {};
      if (body.name) updateFields.name = body.name;
      // Placement columns (stored grade spelling, grade source, school year,
      // rule version, confirmation flag, the `YYYY-MM-DD` date of birth).
      for (const [k, v] of Object.entries(placed)) if (v !== undefined) updateFields[k] = v;
      const newGradeLevel =
        typeof placed.gradeLevel === "string" && placed.gradeLevel !== learner.gradeLevel ? placed.gradeLevel : null;
      if (newGradeLevel) {
        // Keep curriculum_alignment.grade_band in sync with the enrolled
        // grade; a baseline-derived delivery_level is recomputed against the
        // new band from the recorded θ (alignmentAfterGradeChange).
        const nextAlignment = alignmentAfterGradeChange(
          learner.curriculumAlignment as Record<string, unknown> | null,
          newGradeLevel,
        );
        if (nextAlignment) {
          updateFields.curriculumAlignment = nextAlignment;
        } else {
          identityRouteLog.logger.warn(
            { event: "curriculum_alignment.grade_band_unresolvable", learnerId, gradeLevel: newGradeLevel },
            "gradeLevel update did not parse to a grade band; alignment left unchanged",
          );
        }
      }

      // D9: lessons read the BRAIN's grade_band, which brain-svc owns. A
      // resolvable grade change is handed to brain-svc as an owner command in
      // the SAME transaction as the learners update (no direct brain write).
      const propagateGrade = Boolean(newGradeLevel && updateFields.curriculumAlignment);
      if (Object.keys(updateFields).length > 0) {
        await db.transaction(async (tx: any) => {
          await tx.update(learners).set(updateFields).where(eq(learners.id, learnerId));
          if (propagateGrade) {
            await enqueueEnrolledGradeCommand(tx, {
              tenantId: learner.tenantId,
              learnerId,
              gradeLevel: newGradeLevel!,
              previousGradeLevel: learner.gradeLevel ?? null,
            });
          }
        });
      }

      const changedKeys = Object.keys(body).filter((k) => (body as any)[k] !== undefined);
      if (changedKeys.length > 0) {
        await appendAudit(db, "audit_events", auditEvents, {
          tenantId: learner.tenantId || null,
          userId: user.sub,
          eventType: "LEARNER_UPDATED",
          resourceType: "learner",
          resourceId: learnerId,
          // Field names only. A date of birth is never written here: its
          // change is recorded as the age band it produces.
          details: {
            changed: changedKeys,
            ...(placed.dateOfBirth ? { ageBand: ageBandFromDob(placed.dateOfBirth) } : {}),
            ...(placed.gradeSource ? { gradeSource: placed.gradeSource } : {}),
            ...(placed.gradeNeedsConfirmation !== undefined
              ? { needsGradeConfirmation: placed.gradeNeedsConfirmation }
              : {}),
          },
          ipAddress: clientIpOf(req),
          userAgent: (req.headers["user-agent"] as string) || null,
        });
      }

      const [updated] = await db.select().from(learners).where(eq(learners.id, learnerId));
      const guardianOf = await guardianLearnerIds(db, user, [learnerId]);
      return {
        success: true,
        learnerId,
        learner: updated ? presentLearner(updated, { includeDateOfBirth: guardianOf.has(learnerId) }) : null,
      };
    },
  );

  // Manual curriculum override after enrollment. Curriculum is normally
  // resolved from the learner's location at creation time; this lets an
  // authorized admin re-point a learner to a different jurisdiction/curriculum
  // (e.g. a transfer, or a correction). The override:
  //   - requires a reason,
  //   - re-resolves the framework from curriculum-svc so we never persist a
  //     curriculum that doesn't exist in the catalogue,
  //   - stamps curriculum_source = "manual_override",
  //   - is audit-logged with before/after on the learner's tenant chain.
  // Authorized roles: any admin that may PROVISION a learner may also correct
  // its curriculum (F-41) — an admin who can create the learner should be able
  // to fix a mis-resolved jurisdiction rather than filing a ticket. This is the
  // same ADMIN_PROVISION_ROLES set used at learner-creation
  // (DISTRICT_ADMIN / SCHOOL_ADMIN / SPED_LEAD / NONPROFIT_ADMIN /
  // FOUNDATION_ADMIN / PLATFORM_ADMIN). PLATFORM_ADMIN may override any
  // learner; every other admin is confined to its own tenant (enforced below).
  app.patch(
    "/api/users/learners/:learnerId/curriculum",
    {
      schema: {
        tags: ["Users"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["reason"],
          properties: {
            reason: { type: "string", minLength: 1, maxLength: 1000 },
            districtId: { type: "string" },
            country: { type: "string" },
            region: { type: "string" },
            zipCode: { type: "string" },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const body = (req.body ?? {}) as {
        reason?: string;
        districtId?: string;
        country?: string;
        region?: string;
        zipCode?: string;
      };

      const CURRICULUM_OVERRIDE_ROLES = [
        "DISTRICT_ADMIN",
        "SCHOOL_ADMIN",
        "SPED_LEAD",
        "NONPROFIT_ADMIN",
        "FOUNDATION_ADMIN",
        "PLATFORM_ADMIN",
      ];
      if (!CURRICULUM_OVERRIDE_ROLES.includes(String(user.role))) {
        return reply.status(403).send({ error: "Not authorized to override curriculum" });
      }
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      if (!reason) return reply.status(400).send({ error: "reason is required" });

      const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId));
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (user.role !== "PLATFORM_ADMIN" && learner.tenantId !== user.tenantId) {
        return reply.status(403).send({ error: "Not authorized" });
      }

      const country = (body.country || learner.country || "").toString().toUpperCase() || undefined;
      const region = body.region || undefined;
      const zipCode = body.zipCode || undefined;
      const districtId = body.districtId || undefined;
      if (!districtId && !zipCode && !country) {
        return reply
          .status(400)
          .send({ error: "Provide a districtId, zipCode, or country to resolve curriculum" });
      }

      // Resolve via curriculum-svc (authoritative); fall back to the zip/country
      // resolver. Never persist an unresolved curriculum.
      let resolved: CurriculumResult | null = null;
      if (districtId && country) {
        resolved = await resolveJurisdictionViaCurriculumSvc({ country, region, postalCode: zipCode, districtId });
      }
      if (!resolved && (zipCode || country)) {
        const looked = await lookupCurriculumAsync({ zipCode, country, region });
        // An override is a deliberate admin correction, not silent
        // provisioning: if the async resolver only produced a manual-review
        // placeholder (F-43) but the admin explicitly supplied a country, accept
        // the country-level framework here rather than refusing the override.
        resolved = looked.pending ? (country ? lookupCurriculumByCountry(country) : null) : looked;
      }
      if (!resolved || resolved.pending || !resolved.curriculumFramework) {
        return reply
          .status(422)
          .send({ error: "Could not resolve a curriculum for the provided location" });
      }

      const before = {
        districtId: learner.districtId ?? null,
        districtName: learner.districtName ?? null,
        curriculumFramework: learner.curriculumFramework ?? null,
        curriculumSource: learner.curriculumSource ?? null,
      };

      await db
        .update(learners)
        .set({
          districtId: resolved.districtId ?? learner.districtId ?? null,
          districtName: resolved.districtName ?? learner.districtName ?? null,
          curriculumFramework: resolved.curriculumFramework,
          curriculumAlignment: { ...resolved.curriculumAlignment, source: "manual_override" },
          curriculumSource: "manual_override",
          ...(country ? { country } : {}),
          ...(region ? { region } : {}),
          ...(zipCode ? { zipCode } : {}),
        })
        .where(eq(learners.id, learnerId));

      const after = {
        districtId: resolved.districtId ?? null,
        districtName: resolved.districtName ?? null,
        curriculumFramework: resolved.curriculumFramework,
        curriculumSource: "manual_override",
      };

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: learner.tenantId || null,
        userId: user.sub,
        eventType: "LEARNER_CURRICULUM_OVERRIDDEN",
        resourceType: "learner",
        resourceId: learnerId,
        details: { reason, before, after },
        ipAddress: clientIpOf(req),
        userAgent: (req.headers["user-agent"] as string) || null,
      });

      return { success: true, learnerId, curriculum: after };
    },
  );

  // Welcome confirmations (terms, guardian attestation): /api/users/me/onboarding-confirmations.
  await registerOnboardingConfirmationRoutes(app, { authenticate });
}

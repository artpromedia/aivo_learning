/**
 * Sprint 1 (invite-flows): school-admin teacher management.
 *
 * Endpoints under /api/school/* let a SCHOOL_ADMIN (or a DISTRICT_ADMIN /
 * PLATFORM_ADMIN acting on a school) invite and manage teachers within a
 * single school. Scope is enforced by `requireSchoolAdmin`, which injects
 * `req.tenantId`, `req.schoolId`, and `req.user`:
 *   - SCHOOL_ADMIN   → schoolId is pinned from their JWT.
 *   - DISTRICT_ADMIN → schoolId comes from the request and is verified here
 *                      to belong to the caller's tenant.
 *
 * Teacher invites reuse the token-hashed `district_admin_invites` table
 * (role = TEACHER) and the production `/api/auth/accept-invite` acceptance
 * flow, so an invited teacher sets their own password — no out-of-band
 * temporary passwords.
 */
import { FastifyInstance } from "fastify";
import {
  users,
  schools,
  learners,
  learnerProfiles,
  iepProfiles,
  languageProfiles,
  districtAdminInvites,
  appendAudit,
  adminAuditLog,
} from "@aivo/db";
import { eq, and, isNull, inArray, ilike, exists, notExists, count, sql } from "drizzle-orm";
import crypto from "crypto";
import { createLogger } from "@aivo/observability";
import { Permission } from "@aivo/security";
import { requireSchoolAdmin } from "../hooks/require-school-admin.js";
import {
  delegatedAdminRbacV2Enabled,
  requestPermissionForScope,
  type PermissionScope,
} from "../lib/permissions.js";
import { alignmentWithEnrolledGrade } from "../services/enrollment-alignment.js";
import { loadSchoolAssignments } from "../lib/school-assignments.js";

const logger = createLogger("identity-svc.school");

const INVITE_TTL_HOURS = 72;

const IS_PROD = process.env.NODE_ENV === "production";
function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`identity-svc: ${name} must be set in production`);
  return devDefault;
}
const COMMS_SVC_URL = requireUrl("COMMS_SVC_URL", "http://localhost:3003");

function hashInviteToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Scope-aware RBAC v2 gate. Flag OFF → legacy coarse role gating (the
 * requireSchoolAdmin preHandler) stands alone, exactly as before. Flag ON →
 * union of the static role matrix and ACTIVE delegated grants, resolved at
 * SCHOOL scope: a grant pinned to school X authorizes school X only. When a
 * district/platform admin operates without a pinned schoolId the natural
 * scope widens to their district (school resolution still 404s foreign
 * schools afterwards).
 */
async function ensureSchoolPermission(req: any, reply: any, permission: Permission): Promise<boolean> {
  if (!delegatedAdminRbacV2Enabled()) return true;
  const scope: PermissionScope = req.schoolId
    ? { scopeType: "school", scopeId: req.schoolId }
    : { scopeType: "district", scopeId: req.tenantId };
  const db = (req.server as any)?.db;
  if (await requestPermissionForScope(req, db, permission, scope)) {
    return true;
  }
  reply.status(403).send({ error: "Forbidden" });
  return false;
}

async function emailTeacherInvite(opts: {
  to: string;
  name: string;
  schoolName?: string;
  inviteUrl: string;
}) {
  const internalKey = process.env.INTERNAL_SERVICE_KEY || "";
  try {
    await fetch(`${COMMS_SVC_URL}/api/comms/internal/teacher-invite`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": internalKey },
      body: JSON.stringify({
        to: opts.to,
        name: opts.name,
        schoolName: opts.schoolName,
        inviteUrl: opts.inviteUrl,
      }),
    });
  } catch (err) {
    // Fail-soft: the invite row is already persisted; the admin can resend.
    logger.warn("teacher invite email enqueue failed", { err: String(err) });
  }
}

export async function registerSchoolRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  // Resolve + verify the target school for this request. `requireSchoolAdmin`
  // already resolved and AUTHORIZED the school (schools table / legacy alias
  // mapping, tenant ownership, durable assignment) into `req.schoolScope` —
  // this helper just surfaces it, and 400s routes that need a school when a
  // DISTRICT_ADMIN addressed none. The former PLATFORM_ADMIN any-school
  // branch is gone (P0-4: the hook never admits that role; operators arrive
  // via audited impersonation carrying a customer role, and dead permissive
  // code must not outlive its gate).
  async function resolveSchool(req: any, reply: any): Promise<{ id: string; name: string } | null> {
    const sid = req.schoolId as string | undefined;
    if (!sid) {
      reply.status(400).send({ error: "schoolId is required" });
      return null;
    }
    const scope = req.schoolScope as { schoolId: string; schoolName: string | null } | null;
    if (scope && scope.schoolId === sid) {
      return { id: scope.schoolId, name: scope.schoolName ?? "" };
    }
    // Defensive re-read (hook contract regression): tenant-scoped, no
    // role-based widening.
    const [school] = await db
      .select({ id: schools.id, name: schools.name })
      .from(schools)
      .where(and(eq(schools.id, sid), eq(schools.tenantId, req.tenantId)))
      .limit(1);
    if (!school) {
      reply.status(404).send({ error: "School not found in your scope" });
      return null;
    }
    return school;
  }

  // --- LIST teachers + pending teacher invites for the school -------
  app.get(
    "/api/school/teachers",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.StaffRead))) return;
      const school = await resolveSchool(req, reply);
      if (!school) return;

      const teachers = await db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          deactivatedAt: users.deactivatedAt,
          lastLoginAt: users.lastLoginAt,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(and(eq(users.schoolId, school.id), eq(users.role, "TEACHER")))
        .orderBy(users.createdAt);

      const pendingInvites = await db
        .select({
          id: districtAdminInvites.id,
          email: districtAdminInvites.email,
          name: districtAdminInvites.name,
          expiresAt: districtAdminInvites.expiresAt,
          createdAt: districtAdminInvites.createdAt,
        })
        .from(districtAdminInvites)
        .where(
          and(
            eq(districtAdminInvites.schoolId, school.id),
            eq(districtAdminInvites.role, "TEACHER"),
            isNull(districtAdminInvites.acceptedAt),
            isNull(districtAdminInvites.revokedAt),
          ),
        )
        .orderBy(districtAdminInvites.createdAt);

      return { school: { id: school.id, name: school.name }, teachers, pendingInvites };
    },
  );

  // --- INVITE a teacher --------------------------------------------
  app.post(
    "/api/school/teachers",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.TeacherCreate))) return;
      const school = await resolveSchool(req, reply);
      if (!school) return;

      const { email, name } = (req.body || {}) as { email?: string; name?: string };
      const lowerEmail = (email || "").trim().toLowerCase();
      const displayName = (name || "").trim();
      if (!EMAIL_RE.test(lowerEmail)) {
        return reply.status(400).send({ error: "A valid email is required" });
      }
      if (!displayName) {
        return reply.status(400).send({ error: "name is required" });
      }

      // Reject if a user with this email already exists in the tenant.
      const [existing] = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.tenantId, req.tenantId), eq(users.email, lowerEmail)))
        .limit(1);
      if (existing) {
        return reply
          .status(409)
          .send({ error: "A user with this email already exists in your district." });
      }

      // Reject if there's an outstanding invite for this email.
      const [openInvite] = await db
        .select({ id: districtAdminInvites.id })
        .from(districtAdminInvites)
        .where(
          and(
            eq(districtAdminInvites.tenantId, req.tenantId),
            eq(districtAdminInvites.email, lowerEmail),
            isNull(districtAdminInvites.acceptedAt),
            isNull(districtAdminInvites.revokedAt),
          ),
        )
        .limit(1);
      if (openInvite) {
        return reply.status(409).send({ error: "An invite is already pending for this email." });
      }

      const rawToken = crypto.randomBytes(32).toString("base64url");
      const tokenHash = hashInviteToken(rawToken);
      const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 3600 * 1000);

      const [invite] = await db
        .insert(districtAdminInvites)
        .values({
          tenantId: req.tenantId,
          email: lowerEmail,
          name: displayName,
          role: "TEACHER",
          schoolId: school.id,
          invitedBy: req.user.sub,
          tokenHash,
          expiresAt,
        })
        .returning();

      const inviteUrl = `${process.env.WEB_BASE_URL || "https://app.aivolearning.com"}/accept-invite?token=${rawToken}`;
      await emailTeacherInvite({
        to: lowerEmail,
        name: displayName,
        schoolName: school.name,
        inviteUrl,
      });

      try {
        await appendAudit(db, "admin_audit_log", adminAuditLog, {
          tenantId: req.tenantId,
          action: "teacher.invited",
          actorId: req.user.sub,
          actorEmail: req.user.email,
          actorRole: req.user.role,
          onBehalfOfId: null,
          resourceType: "district_admin_invite",
          resourceId: invite.id,
          details: { email: lowerEmail, name: displayName, schoolId: school.id },
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) ?? null,
        });
      } catch (err) {
        logger.warn("teacher invite audit append failed", { err: String(err) });
      }

      return {
        invite: {
          id: invite.id,
          email: lowerEmail,
          name: displayName,
          role: "TEACHER",
          schoolId: school.id,
          expiresAt,
        },
      };
    },
  );

  // --- REVOKE a pending teacher invite -----------------------------
  app.delete(
    "/api/school/teachers/invites/:id",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.UserManage))) return;
      const school = await resolveSchool(req, reply);
      if (!school) return;
      const { id } = req.params as { id: string };

      const [invite] = await db
        .select()
        .from(districtAdminInvites)
        .where(
          and(
            eq(districtAdminInvites.id, id),
            eq(districtAdminInvites.schoolId, school.id),
            eq(districtAdminInvites.role, "TEACHER"),
          ),
        )
        .limit(1);
      if (!invite) return reply.status(404).send({ error: "Invite not found" });
      if (invite.acceptedAt) {
        return reply.status(400).send({ error: "Cannot revoke an accepted invite" });
      }

      await db
        .update(districtAdminInvites)
        .set({ revokedAt: new Date() })
        .where(eq(districtAdminInvites.id, id));

      try {
        await appendAudit(db, "admin_audit_log", adminAuditLog, {
          tenantId: req.tenantId,
          action: "teacher.invite_revoked",
          actorId: req.user.sub,
          actorEmail: req.user.email,
          actorRole: req.user.role,
          onBehalfOfId: null,
          resourceType: "district_admin_invite",
          resourceId: id,
          details: { email: invite.email, schoolId: school.id },
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) ?? null,
        });
      } catch (err) {
        logger.warn("teacher invite revoke audit append failed", { err: String(err) });
      }

      return { success: true };
    },
  );

  // ------------------------------------------------------------------
  // Learner directory (contract C-1 + the legacy roster shape).
  //
  // Two response shapes from one route, chosen by the REQUEST:
  //   - Any of ?q= ?limit= ?cursor= ?sort= ?view= present → the PAGED
  //     directory envelope (GridPage-shaped: rows/total/asOf/nextCursor/
  //     prevCursor/missingSources/hiddenColumns + serverSearched:true).
  //     Search, sort, view filters and pagination all run in SQL, so a
  //     3,000-learner secondary school never downloads its full roster
  //     for a directory page or a command-palette search.
  //   - No directory params → the legacy `{ school, learners }` roster,
  //     unchanged for existing consumers.
  //
  // What the paged rows serve is only what identity-svc can serve
  // TRUTHFULLY:
  //   - `baseline` from learner_profiles (one row per learner, written
  //     when the adaptive baseline finalises): "complete" | "notStarted".
  //   - the `services` view from finalised iep_profiles rows.
  //   - `enrollment` has no source-of-record column anywhere, so it is
  //     null and NAMED in missingSources — never fabricated.
  // ------------------------------------------------------------------
  const LEARNER_PAGE_LIMIT_MAX = 100;
  const LEARNER_PAGE_LIMIT_DEFAULT = 50;
  const LEARNER_VIEWS = new Set(["all", "needsBaseline", "services"]);

  const decodeCursor = (raw: string | undefined): number => {
    if (!raw) return 0;
    try {
      const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as { o?: unknown };
      const offset = Number(parsed?.o);
      return Number.isFinite(offset) && offset >= 0 ? Math.floor(offset) : 0;
    } catch {
      return 0;
    }
  };
  const encodeCursor = (offset: number): string =>
    Buffer.from(JSON.stringify({ o: offset }), "utf8").toString("base64url");

  app.get(
    "/api/school/learners",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.LearnerRead))) return;
      const school = await resolveSchool(req, reply);
      if (!school) return;

      const query = (req.query ?? {}) as {
        q?: string;
        limit?: string;
        cursor?: string;
        sort?: string;
        dir?: string;
        view?: string;
      };
      const paged =
        query.q !== undefined ||
        query.limit !== undefined ||
        query.cursor !== undefined ||
        query.sort !== undefined ||
        query.view !== undefined;

      if (!paged) {
        const rows = await db
          .select({
            id: learners.id,
            userId: learners.userId,
            parentId: learners.parentId,
            name: learners.name,
            gradeLevel: learners.gradeLevel,
            functioningLevel: learners.functioningLevel,
            schoolId: learners.schoolId,
            createdAt: learners.createdAt,
          })
          .from(learners)
          .where(and(eq(learners.schoolId, school.id), eq(learners.tenantId, req.tenantId)))
          .orderBy(learners.createdAt);

        return {
          school,
          learners: rows,
        };
      }

      // ---- Contract C-1: paged, server-searched directory ----
      const needle = String(query.q ?? "").trim();
      const view = LEARNER_VIEWS.has(String(query.view ?? "")) ? String(query.view) : "all";
      const limit = Math.min(
        LEARNER_PAGE_LIMIT_MAX,
        Math.max(1, Number.parseInt(query.limit ?? "", 10) || LEARNER_PAGE_LIMIT_DEFAULT),
      );
      const offset = decodeCursor(query.cursor);
      const sortKey = query.sort === "gradeLevel" ? "gradeLevel" : "name";
      const desc_ = query.dir === "desc";

      const conditions = [
        eq(learners.schoolId, school.id),
        eq(learners.tenantId, req.tenantId),
      ];
      if (needle) {
        conditions.push(ilike(learners.name, `%${needle.replace(/[%_\\]/g, "\\$&")}%`));
      }
      if (view === "needsBaseline") {
        // No finalised baseline profile: the adaptive baseline writes ONE
        // learner_profiles row per learner when it completes.
        conditions.push(
          notExists(
            db
              .select({ one: learnerProfiles.id })
              .from(learnerProfiles)
              .where(eq(learnerProfiles.learnerId, learners.id)),
          ),
        );
      }
      if (view === "services") {
        conditions.push(
          exists(
            db
              .select({ one: iepProfiles.id })
              .from(iepProfiles)
              .where(
                and(
                  eq(iepProfiles.learnerId, learners.id),
                  eq(iepProfiles.lifecycleState, "finalised"),
                ),
              ),
          ),
        );
      }
      const where = and(...conditions);

      // Grade levels are strings ("K", "1"…"12"): length-then-value keeps
      // 2 before 10 without pretending the column is numeric.
      const gradeOrder = sql`length(coalesce(${learners.gradeLevel}, '')), coalesce(${learners.gradeLevel}, '')`;
      const orderBy =
        sortKey === "gradeLevel"
          ? desc_
            ? sql`length(coalesce(${learners.gradeLevel}, '')) DESC, coalesce(${learners.gradeLevel}, '') DESC, ${learners.name} ASC`
            : sql`${gradeOrder}, ${learners.name} ASC`
          : desc_
            ? sql`${learners.name} DESC`
            : sql`${learners.name} ASC`;

      const [rows, [totalRow]] = await Promise.all([
        db
          .select({
            id: learners.id,
            userId: learners.userId,
            name: learners.name,
            gradeLevel: learners.gradeLevel,
            schoolId: learners.schoolId,
            baselineCompletedAt: learnerProfiles.baselineCompletedAt,
          })
          .from(learners)
          .leftJoin(learnerProfiles, eq(learnerProfiles.learnerId, learners.id))
          .where(where)
          .orderBy(orderBy)
          .limit(limit)
          .offset(offset),
        db.select({ count: count() }).from(learners).where(where),
      ]);

      const total = Number(totalRow?.count ?? 0);
      return {
        school,
        rows: (rows as Array<{
          id: string;
          userId: string | null;
          name: string;
          gradeLevel: string | null;
          schoolId: string | null;
          baselineCompletedAt: Date | string | null;
        }>).map((row) => ({
          id: row.id,
          userId: row.userId,
          name: row.name,
          gradeLevel: row.gradeLevel,
          schoolId: row.schoolId,
          // No source-of-record enrollment column exists anywhere — null,
          // and named in missingSources below. Never fabricated.
          enrollment: null,
          baseline: row.baselineCompletedAt ? "complete" : "notStarted",
        })),
        total,
        asOf: new Date().toISOString(),
        nextCursor: offset + limit < total ? encodeCursor(offset + limit) : null,
        prevCursor: offset > 0 ? encodeCursor(Math.max(0, offset - limit)) : null,
        serverSearched: true,
        missingSources: ["enrollment"],
        hiddenColumns: [],
      };
    },
  );

  app.get(
    "/api/school/learners/:learnerId",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.LearnerRead))) return;
      const school = await resolveSchool(req, reply);
      if (!school) return;
      const { learnerId } = req.params as { learnerId: string };

      const [learner] = await db
        .select()
        .from(learners)
        .where(
          and(
            eq(learners.id, learnerId),
            eq(learners.schoolId, school.id),
            eq(learners.tenantId, req.tenantId),
          ),
        )
        .limit(1);
      if (!learner) {
        return reply.status(404).send({ error: "Learner not found in your school" });
      }

      return { school, learner };
    },
  );

  app.post(
    "/api/school/learners",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.LearnerCreate))) return;
      const school = await resolveSchool(req, reply);
      if (!school) return;

      const body = (req.body || {}) as {
        name?: string;
        dateOfBirth?: string;
        gradeLevel?: string;
        functioningLevel?: string;
        communicationMode?: string;
        diagnoses?: string[];
        zipCode?: string;
        country?: string;
        region?: string;
        preferredLanguage?: string;
      };
      const displayName = String(body.name || "").trim();
      if (!displayName) {
        return reply.status(400).send({ error: "name is required" });
      }

      const [placeholderParent] = await db
        .insert(users)
        .values({
          tenantId: req.tenantId,
          name: `${displayName} Family`,
          role: "PARENT",
          schoolId: school.id,
        } as any)
        .returning();

      const [learnerUser] = await db
        .insert(users)
        .values({
          tenantId: req.tenantId,
          name: displayName,
          role: "LEARNER",
          schoolId: school.id,
        } as any)
        .returning();

      let learner: any;
      try {
        [learner] = await db
          .insert(learners)
          .values({
            tenantId: req.tenantId,
            userId: learnerUser.id,
            parentId: placeholderParent.id,
            schoolId: school.id,
            name: displayName,
            dateOfBirth: body.dateOfBirth ? new Date(body.dateOfBirth) : undefined,
            gradeLevel: body.gradeLevel,
            functioningLevel: body.functioningLevel,
            communicationMode: body.communicationMode,
            diagnoses: body.diagnoses || [],
            zipCode: body.zipCode,
            country: body.country || "US",
            region: body.region,
            // Enrolled-grade keys so lesson generation has a real grade
            // target from day one (baseline later refines delivery_level).
            curriculumAlignment: alignmentWithEnrolledGrade(null, body.gradeLevel),
          } as any)
          .returning();
      } catch (err) {
        logger.warn("school learner extended insert failed", { err: String(err) });
        [learner] = await db
          .insert(learners)
          .values({
            tenantId: req.tenantId,
            userId: learnerUser.id,
            parentId: placeholderParent.id,
            schoolId: school.id,
            name: displayName,
          } as any)
          .returning();
      }

      if (body.preferredLanguage) {
        await db
          .insert(languageProfiles)
          .values({
            learnerId: learner.id,
            primaryLanguage: body.preferredLanguage,
            preferredInstructionLanguage: body.preferredLanguage,
          } as any)
          .catch(() => {});
      }

      try {
        await appendAudit(db, "admin_audit_log", adminAuditLog, {
          tenantId: req.tenantId,
          action: "learner.created",
          actorId: req.user.sub,
          actorEmail: req.user.email,
          actorRole: req.user.role,
          onBehalfOfId: null,
          resourceType: "learner",
          resourceId: learner.id,
          details: { name: displayName, schoolId: school.id, userId: learnerUser.id },
          ipAddress: req.ip ?? null,
          userAgent: (req.headers["user-agent"] as string) ?? null,
        });
      } catch (err) {
        logger.warn("school learner audit append failed", { err: String(err) });
      }

      return reply.status(201).send({
        learner,
        user: { id: learnerUser.id, name: learnerUser.name, role: learnerUser.role },
        placeholderParent: { id: placeholderParent.id, name: placeholderParent.name },
      });
    },
  );

  // --- LIST therapists (tenant directory) ----------------------------
  // The school-scope therapist DIRECTORY (Round 3 / rebalance-caseload
  // follow-up). Therapists serve at TENANT level in this codebase (the
  // caseload drilldown verifies users.tenantId, not users.schoolId), so
  // the directory is tenant-scoped — every therapist a caseload could be
  // rebalanced to. StaffRead-gated like the teacher list; deactivated
  // rows are included WITH their deactivatedAt so consumers can filter
  // honestly instead of silently hiding history.
  app.get(
    "/api/school/therapists",
    { preHandler: requireSchoolAdmin },
    async (req: any, reply: any) => {
      if (!(await ensureSchoolPermission(req, reply, Permission.StaffRead))) return;
      const therapists = await db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          schoolId: users.schoolId,
          deactivatedAt: users.deactivatedAt,
          lastLoginAt: users.lastLoginAt,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(and(eq(users.tenantId, req.tenantId), eq(users.role, "THERAPIST")))
        .orderBy(users.name);
      return { therapists };
    },
  );

  // --- MY school assignments (campus scope switcher) -----------------
  // The caller's OWN durable school assignments with real school names —
  // the read model behind the in-tenant campus switcher (Round 3). Same
  // resolver the token minter uses (school_admin_assignments + the legacy
  // users.schoolId pin), so what the switcher offers is exactly what
  // `hasSchoolAssignment` will authorize on the school-scoped routes.
  // No extra permission gate: this is the caller's own assignment list,
  // already implied by passing the requireSchoolAdmin role gate.
  app.get(
    "/api/school/assignments",
    { preHandler: requireSchoolAdmin },
    async (req: any) => {
      const sub = req.user?.sub as string;
      const assignments = await loadSchoolAssignments(db, sub, req.tenantId);
      const ids = assignments.map((a) => a.schoolId);
      const nameById = new Map<string, string>();
      if (ids.length > 0) {
        const rows = await db
          .select({ id: schools.id, name: schools.name })
          .from(schools)
          .where(and(inArray(schools.id, ids), eq(schools.tenantId, req.tenantId)));
        for (const r of rows) nameById.set(r.id, r.name);
      }
      return {
        assignments: assignments.map((a) => ({
          schoolId: a.schoolId,
          schoolName: nameById.get(a.schoolId) ?? null,
          role: a.role,
        })),
        primarySchoolId: (req.user?.schoolId as string | undefined) ?? null,
      };
    },
  );
}

import type { FastifyInstance } from "fastify";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import {
  appendAudit,
  auditEvents,
  emailOutbox,
  facilitatorSessionCheckins,
  learners,
  sponsorCohortAssignments,
  sponsorCohortLearners,
  sponsorCohorts,
  tenants,
  users,
} from "@aivo/db";
import { authenticateRequest, isUuid } from "../auth.js";

const SPONSOR_ADMIN_ROLES = new Set([
  "NONPROFIT_ADMIN",
  "FOUNDATION_ADMIN",
  "DISTRICT_ADMIN",
]);
const FACILITATOR_ROLES = new Set(["COMMUNITY_FACILITATOR"]);
const CHECKIN_MODES = new Set(["in_person_lab", "assisted_homework", "device_handoff"]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ANY_OBJECT_RESPONSE = {
  200: { type: "object", additionalProperties: true },
  201: { type: "object", additionalProperties: true },
  400: { type: "object", additionalProperties: true },
  401: { type: "object", additionalProperties: true },
  403: { type: "object", additionalProperties: true },
  404: { type: "object", additionalProperties: true },
  410: { type: "object", additionalProperties: true },
};

function firstNameOnly(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Learner";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1][0].toUpperCase()}.`;
}

function gradeBandFor(gradeLevel: string | null | undefined): string {
  const raw = String(gradeLevel ?? "").trim().toUpperCase();
  if (!raw || raw === "PK" || raw === "PRE-K" || raw === "PREK" || raw === "K") {
    return "K–5";
  }
  const num = Number.parseInt(raw.replace(/^G/i, ""), 10);
  if (!Number.isFinite(num)) return "K–5";
  if (num <= 5) return "K–5";
  if (num <= 8) return "6–8";
  return "9–12";
}

/**
 * CMP10: Sponsor Community Facilitator workspace & Sponsor Admin assignment APIs.
 *
 * Least-privilege invariants enforced server-side:
 *   - COMMUNITY_FACILITATOR can ONLY read cohorts in their own active
 *     `sponsor_cohort_assignments` rows and non-clinical summaries of learners
 *     actively enrolled in `sponsor_cohort_learners` for those cohorts.
 *   - COMMUNITY_FACILITATOR can NEVER read billing, IEP legal records, COPPA
 *     consent controls, or manage other facilitators (403 fail-closed).
 *   - Only NONPROFIT_ADMIN / FOUNDATION_ADMIN / DISTRICT_ADMIN on the same
 *     tenant can invite, scope, or revoke facilitators.
 */
export async function registerCommunityFacilitatorRoutes(app: FastifyInstance): Promise<void> {
  const db = (app as any).db;

  // ── 1. Facilitator Workspace (cohort-scoped, read-only summary + check-ins) ──
  app.get(
    "/api/family/facilitator/workspace",
    { schema: { response: ANY_OBJECT_RESPONSE } },
    async (req, reply) => {
      const claims = await authenticateRequest(req, reply);
      if (!claims) return;

      const isFacilitator = FACILITATOR_ROLES.has(claims.role);
      const isSponsorAdmin = SPONSOR_ADMIN_ROLES.has(claims.role);
      if (!isFacilitator && !isSponsorAdmin) {
        return reply.status(403).send({
          error: "forbidden",
          message: "Community facilitator workspace requires a facilitator or sponsor admin role.",
        });
      }

      const [tenantRow] = await db
        .select({ id: tenants.id, name: tenants.name })
        .from(tenants)
        .where(eq(tenants.id, claims.tenantId));

      const [userRow] = await db
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(eq(users.id, claims.sub));

      // Facilitators see strictly their own active cohort assignments; sponsor
      // admins previewing /facilitator see active cohorts in their own tenant.
      let cohorts: Array<{ id: string; name: string; siteLabel: string; status: string }> = [];
      if (isFacilitator) {
        const assigned = await db
          .select({
            id: sponsorCohorts.id,
            name: sponsorCohorts.name,
            siteLabel: sponsorCohorts.siteLabel,
            status: sponsorCohorts.status,
          })
          .from(sponsorCohortAssignments)
          .innerJoin(sponsorCohorts, eq(sponsorCohortAssignments.cohortId, sponsorCohorts.id))
          .where(
            and(
              eq(sponsorCohortAssignments.tenantId, claims.tenantId),
              eq(sponsorCohortAssignments.facilitatorUserId, claims.sub),
              eq(sponsorCohortAssignments.status, "active"),
              eq(sponsorCohorts.status, "active"),
            ),
          );
        cohorts = assigned;
      } else {
        cohorts = await db
          .select({
            id: sponsorCohorts.id,
            name: sponsorCohorts.name,
            siteLabel: sponsorCohorts.siteLabel,
            status: sponsorCohorts.status,
          })
          .from(sponsorCohorts)
          .where(and(eq(sponsorCohorts.tenantId, claims.tenantId), eq(sponsorCohorts.status, "active")));
      }

      const cohortIds = cohorts.map((c) => c.id);
      if (cohortIds.length === 0) {
        return reply.send({
          orgName: tenantRow?.name ?? "Sponsor Organization",
          facilitatorName: userRow?.name ?? claims.name ?? "Facilitator",
          cohorts: [],
          summary: {
            assignedLearners: 0,
            checkinsThisWeek: 0,
            learnersNeedingCalmSupport: 0,
          },
          roster: [],
          recentCheckins: [],
        });
      }

      const cohortById = new Map(cohorts.map((c) => [c.id, c]));
      const rosterRows = await db
        .select({
          learnerId: sponsorCohortLearners.learnerId,
          cohortId: sponsorCohortLearners.cohortId,
          approvedSupportCue: sponsorCohortLearners.approvedSupportCue,
          learnerName: learners.name,
          gradeLevel: learners.gradeLevel,
        })
        .from(sponsorCohortLearners)
        .innerJoin(learners, eq(sponsorCohortLearners.learnerId, learners.id))
        .where(
          and(
            eq(sponsorCohortLearners.tenantId, claims.tenantId),
            inArray(sponsorCohortLearners.cohortId, cohortIds),
            eq(sponsorCohortLearners.status, "active"),
          ),
        );

      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const recentCheckinsRows = await db
        .select({
          id: facilitatorSessionCheckins.id,
          cohortId: facilitatorSessionCheckins.cohortId,
          learnerId: facilitatorSessionCheckins.learnerId,
          mode: facilitatorSessionCheckins.mode,
          note: facilitatorSessionCheckins.note,
          needsCalmSupport: facilitatorSessionCheckins.needsCalmSupport,
          createdAt: facilitatorSessionCheckins.createdAt,
        })
        .from(facilitatorSessionCheckins)
        .where(
          and(
            eq(facilitatorSessionCheckins.tenantId, claims.tenantId),
            inArray(facilitatorSessionCheckins.cohortId, cohortIds),
            gte(facilitatorSessionCheckins.createdAt, sevenDaysAgo),
          ),
        )
        .orderBy(desc(facilitatorSessionCheckins.createdAt))
        .limit(50);

      const checkinsByLearner = new Map<
        string,
        { count: number; needsCalm: boolean; lastAt: string | null }
      >();
      for (const c of recentCheckinsRows) {
        const cur = checkinsByLearner.get(c.learnerId) ?? {
          count: 0,
          needsCalm: false,
          lastAt: null,
        };
        cur.count += 1;
        if (c.needsCalmSupport) cur.needsCalm = true;
        const iso = c.createdAt instanceof Date ? c.createdAt.toISOString() : String(c.createdAt);
        if (!cur.lastAt || iso > cur.lastAt) cur.lastAt = iso;
        checkinsByLearner.set(c.learnerId, cur);
      }

      const roster = rosterRows.map((r: any) => {
        const stats = checkinsByLearner.get(r.learnerId) ?? {
          count: 0,
          needsCalm: false,
          lastAt: null,
        };
        const cohort = cohortById.get(r.cohortId);
        return {
          learnerId: r.learnerId,
          displayName: firstNameOnly(r.learnerName),
          gradeBand: gradeBandFor(r.gradeLevel),
          gradeLevel: r.gradeLevel ?? null,
          cohortId: r.cohortId,
          cohortName: cohort?.name ?? "Cohort",
          approvedSupportCue: r.approvedSupportCue || "Standard encouragement",
          weeklyCheckins: stats.count,
          needsCalmSupport: stats.needsCalm,
          lastCheckinAt: stats.lastAt,
        };
      });

      const learnerNameMap = new Map(roster.map((r: any) => [r.learnerId, r.displayName]));
      const recentCheckins = recentCheckinsRows.slice(0, 15).map((c: any) => ({
        id: c.id,
        cohortId: c.cohortId,
        learnerId: c.learnerId,
        learnerDisplayName: learnerNameMap.get(c.learnerId) ?? "Learner",
        mode: c.mode,
        note: c.note,
        needsCalmSupport: c.needsCalmSupport,
        createdAt: c.createdAt instanceof Date ? c.createdAt.toISOString() : String(c.createdAt),
      }));

      return reply.send({
        orgName: tenantRow?.name ?? "Sponsor Organization",
        facilitatorName: userRow?.name ?? claims.name ?? "Facilitator",
        cohorts,
        summary: {
          assignedLearners: roster.length,
          checkinsThisWeek: recentCheckinsRows.length,
          learnersNeedingCalmSupport: roster.filter((r: any) => r.needsCalmSupport).length,
        },
        roster,
        recentCheckins,
      });
    },
  );

  // ── 2. Record Audited Community Session Check-In ─────────────────────────
  app.post(
    "/api/family/facilitator/checkins",
    { schema: { response: ANY_OBJECT_RESPONSE } },
    async (req, reply) => {
      const claims = await authenticateRequest(req, reply);
      if (!claims) return;

      const isFacilitator = FACILITATOR_ROLES.has(claims.role);
      const isSponsorAdmin = SPONSOR_ADMIN_ROLES.has(claims.role);
      if (!isFacilitator && !isSponsorAdmin) {
        return reply.status(403).send({
          error: "forbidden",
          message: "Only assigned community facilitators or sponsor admins can record check-ins.",
        });
      }

      const body = (req.body ?? {}) as {
        learnerId?: string;
        cohortId?: string;
        mode?: string;
        note?: string;
        needsCalmSupport?: boolean;
      };
      const learnerId = String(body.learnerId ?? "").trim();
      const cohortId = String(body.cohortId ?? "").trim();
      const mode = String(body.mode ?? "in_person_lab").trim();
      const note = String(body.note ?? "").trim().slice(0, 1000);
      const needsCalmSupport = Boolean(body.needsCalmSupport);

      if (!isUuid(learnerId) || !isUuid(cohortId)) {
        return reply.status(400).send({ error: "valid learnerId and cohortId are required" });
      }
      if (!CHECKIN_MODES.has(mode)) {
        return reply.status(400).send({
          error: "mode must be in_person_lab, assisted_homework, or device_handoff",
        });
      }

      // Fail-closed: verify active cohort assignment for facilitators, and active cohort tenant ownership for admins.
      if (isFacilitator) {
        const [assignment] = await db
          .select({ id: sponsorCohortAssignments.id })
          .from(sponsorCohortAssignments)
          .where(
            and(
              eq(sponsorCohortAssignments.tenantId, claims.tenantId),
              eq(sponsorCohortAssignments.cohortId, cohortId),
              eq(sponsorCohortAssignments.facilitatorUserId, claims.sub),
              eq(sponsorCohortAssignments.status, "active"),
            ),
          );
        if (!assignment) {
          return reply.status(403).send({
            error: "cohort_not_assigned",
            message: "You do not have an active assignment for this sponsor cohort.",
          });
        }
      } else {
        const [cohort] = await db
          .select({ id: sponsorCohorts.id })
          .from(sponsorCohorts)
          .where(
            and(
              eq(sponsorCohorts.id, cohortId),
              eq(sponsorCohorts.tenantId, claims.tenantId),
              eq(sponsorCohorts.status, "active"),
            ),
          );
        if (!cohort) {
          return reply.status(403).send({
            error: "cohort_not_found",
            message: "Cohort does not belong to your sponsor organization.",
          });
        }
      }

      // Fail-closed: learner MUST be actively enrolled in this cohort.
      const [enrolled] = await db
        .select({ id: sponsorCohortLearners.id })
        .from(sponsorCohortLearners)
        .where(
          and(
            eq(sponsorCohortLearners.tenantId, claims.tenantId),
            eq(sponsorCohortLearners.cohortId, cohortId),
            eq(sponsorCohortLearners.learnerId, learnerId),
            eq(sponsorCohortLearners.status, "active"),
          ),
        );
      if (!enrolled) {
        return reply.status(403).send({
          error: "learner_not_in_cohort",
          message: "Learner is not actively enrolled in this sponsor cohort.",
        });
      }

      const [created] = await db
        .insert(facilitatorSessionCheckins)
        .values({
          tenantId: claims.tenantId,
          cohortId,
          learnerId,
          facilitatorUserId: claims.sub,
          mode,
          note,
          needsCalmSupport,
        } as any)
        .returning();

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: claims.tenantId,
        userId: claims.sub,
        onBehalfOfId: null,
        eventType: "FACILITATOR_CHECKIN_RECORDED",
        resourceType: "facilitator_session_checkin",
        resourceId: created.id,
        details: { cohortId, learnerId, mode, needsCalmSupport },
      });

      return reply.status(201).send({
        checkin: {
          id: created.id,
          cohortId: created.cohortId,
          learnerId: created.learnerId,
          mode: created.mode,
          note: created.note,
          needsCalmSupport: created.needsCalmSupport,
          createdAt:
            created.createdAt instanceof Date
              ? created.createdAt.toISOString()
              : String(created.createdAt),
        },
      });
    },
  );

  // ── 3. Sponsor Admin Console: List Cohorts & Facilitator Assignments ─────
  app.get(
    "/api/family/sponsor/facilitators",
    { schema: { response: ANY_OBJECT_RESPONSE } },
    async (req, reply) => {
      const claims = await authenticateRequest(req, reply);
      if (!claims) return;
      if (!SPONSOR_ADMIN_ROLES.has(claims.role)) {
        return reply.status(403).send({
          error: "forbidden",
          message: "Only sponsor or organization admins can manage community facilitators.",
        });
      }

      const [tenantRow] = await db
        .select({ id: tenants.id, name: tenants.name })
        .from(tenants)
        .where(eq(tenants.id, claims.tenantId));

      const cohorts = await db
        .select({
          id: sponsorCohorts.id,
          name: sponsorCohorts.name,
          siteLabel: sponsorCohorts.siteLabel,
          status: sponsorCohorts.status,
        })
        .from(sponsorCohorts)
        .where(and(eq(sponsorCohorts.tenantId, claims.tenantId), eq(sponsorCohorts.status, "active")));

      const assignments = await db
        .select({
          assignmentId: sponsorCohortAssignments.id,
          cohortId: sponsorCohortAssignments.cohortId,
          cohortName: sponsorCohorts.name,
          siteLabel: sponsorCohorts.siteLabel,
          facilitatorUserId: sponsorCohortAssignments.facilitatorUserId,
          facilitatorName: users.name,
          facilitatorEmail: users.email,
          status: sponsorCohortAssignments.status,
          createdAt: sponsorCohortAssignments.createdAt,
          revokedAt: sponsorCohortAssignments.revokedAt,
        })
        .from(sponsorCohortAssignments)
        .innerJoin(sponsorCohorts, eq(sponsorCohortAssignments.cohortId, sponsorCohorts.id))
        .innerJoin(users, eq(sponsorCohortAssignments.facilitatorUserId, users.id))
        .where(eq(sponsorCohortAssignments.tenantId, claims.tenantId))
        .orderBy(desc(sponsorCohortAssignments.createdAt));

      return reply.send({
        orgName: tenantRow?.name ?? "Sponsor Organization",
        cohorts,
        facilitators: assignments.map((a: any) => ({
          ...a,
          createdAt: a.createdAt instanceof Date ? a.createdAt.toISOString() : String(a.createdAt),
          revokedAt:
            a.revokedAt instanceof Date
              ? a.revokedAt.toISOString()
              : a.revokedAt
                ? String(a.revokedAt)
                : null,
        })),
      });
    },
  );

  // ── 4. Sponsor Admin Console: Invite / Assign Community Facilitator ──────
  app.post(
    "/api/family/sponsor/facilitators",
    { schema: { response: ANY_OBJECT_RESPONSE } },
    async (req, reply) => {
      const claims = await authenticateRequest(req, reply);
      if (!claims) return;
      if (!SPONSOR_ADMIN_ROLES.has(claims.role)) {
        return reply.status(403).send({
          error: "forbidden",
          message: "Only sponsor or organization admins can invite community facilitators.",
        });
      }

      const body = (req.body ?? {}) as {
        email?: string;
        name?: string;
        cohortId?: string;
        cohortName?: string;
        siteLabel?: string;
      };
      const email = String(body.email ?? "").trim().toLowerCase();
      if (!EMAIL_RE.test(email)) {
        return reply.status(400).send({ error: "A valid work email address is required." });
      }
      const displayName =
        String(body.name ?? "").trim() ||
        email
          .split("@")[0]
          .replace(/[._-]+/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase());

      // Resolve or create cohort in caller's tenant.
      let cohortId = body.cohortId && isUuid(body.cohortId) ? body.cohortId : null;
      let cohortName = String(body.cohortName ?? "").trim();
      if (cohortId) {
        const [found] = await db
          .select({ id: sponsorCohorts.id, name: sponsorCohorts.name })
          .from(sponsorCohorts)
          .where(and(eq(sponsorCohorts.id, cohortId), eq(sponsorCohorts.tenantId, claims.tenantId)));
        if (!found) {
          return reply.status(404).send({ error: "Cohort not found in your organization." });
        }
        cohortName = found.name;
      } else {
        const fallbackName = cohortName || "Community Learning Cohort";
        const [existing] = await db
          .select({ id: sponsorCohorts.id, name: sponsorCohorts.name })
          .from(sponsorCohorts)
          .where(
            and(
              eq(sponsorCohorts.tenantId, claims.tenantId),
              eq(sponsorCohorts.name, fallbackName),
              eq(sponsorCohorts.status, "active"),
            ),
          );
        if (existing) {
          cohortId = existing.id;
          cohortName = existing.name;
        } else {
          const [createdCohort] = await db
            .insert(sponsorCohorts)
            .values({
              tenantId: claims.tenantId,
              name: fallbackName,
              siteLabel: String(body.siteLabel ?? "").trim(),
              createdBy: claims.sub,
            } as any)
            .returning();
          cohortId = createdCohort.id;
          cohortName = createdCohort.name;
        }
      }

      // Find or create COMMUNITY_FACILITATOR user scoped to this tenant.
      const [existingUser] = await db
        .select({ id: users.id, name: users.name, email: users.email, role: users.role })
        .from(users)
        .where(and(eq(users.tenantId, claims.tenantId), sql`lower(${users.email}) = ${email}`));

      let facilitatorUser = existingUser;
      if (!facilitatorUser) {
        const [createdUser] = await db
          .insert(users)
          .values({
            tenantId: claims.tenantId,
            email,
            name: displayName,
            role: "COMMUNITY_FACILITATOR",
            emailVerified: false,
          } as any)
          .returning({ id: users.id, name: users.name, email: users.email, role: users.role });
        facilitatorUser = createdUser;
      }

      // Check for existing active assignment (idempotent).
      const [existingAssign] = await db
        .select()
        .from(sponsorCohortAssignments)
        .where(
          and(
            eq(sponsorCohortAssignments.tenantId, claims.tenantId),
            eq(sponsorCohortAssignments.cohortId, cohortId!),
            eq(sponsorCohortAssignments.facilitatorUserId, facilitatorUser.id),
            eq(sponsorCohortAssignments.status, "active"),
          ),
        );

      const assignment =
        existingAssign ??
        (
          await db
            .insert(sponsorCohortAssignments)
            .values({
              tenantId: claims.tenantId,
              cohortId: cohortId!,
              facilitatorUserId: facilitatorUser.id,
              status: "active",
              assignedBy: claims.sub,
            } as any)
            .returning()
        )[0];

      // J1.6: Mint a real hashed single-use activation token in
      // `district_admin_invites` (role = COMMUNITY_FACILITATOR) so the invited
      // facilitator can actually activate their account and sign in.
      const cryptoMod = await import("node:crypto");
      const { districtAdminInvites } = await import("@aivo/db");
      const rawActivationToken = cryptoMod.randomBytes(32).toString("base64url");
      const activationTokenHash = cryptoMod
        .createHash("sha256")
        .update(rawActivationToken)
        .digest("hex");
      const inviteExpiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
      await db.insert(districtAdminInvites).values({
        tenantId: claims.tenantId,
        email,
        name: facilitatorUser.name,
        role: "COMMUNITY_FACILITATOR",
        invitedBy: claims.sub,
        tokenHash: activationTokenHash,
        expiresAt: inviteExpiresAt,
      });
      const webBase = (
        process.env.WEB_BASE_URL ??
        process.env.WEB_APP_URL ??
        "https://app.aivolearning.com"
      ).replace(/\/$/, "");
      const activationUrl = `${webBase}/accept-invite?token=${encodeURIComponent(rawActivationToken)}&role=COMMUNITY_FACILITATOR`;

      // Enqueue durable invitation email in email_outbox with the real activation link.
      await db
        .insert(emailOutbox)
        .values({
          dedupeKey: `sponsor-facilitator-invite:${assignment.id}`,
          sendKind: "template",
          toEmail: email,
          tenantId: claims.tenantId,
          templateAlias: "sponsor_community_facilitator_invite",
          subject: `You have been invited as a Community Facilitator for ${cohortName}`,
          templateModel: {
            assignmentId: assignment.id,
            cohortId,
            cohortName,
            facilitatorName: facilitatorUser.name,
            invitedBy: claims.sub,
            activationUrl,
            signInPath: `/accept-invite?token=${encodeURIComponent(rawActivationToken)}`,
          },
          tag: "community_facilitator_invite",
          status: "pending",
        } as any)
        .onConflictDoNothing();

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: claims.tenantId,
        userId: claims.sub,
        onBehalfOfId: null,
        eventType: "FACILITATOR_ASSIGNMENT_CREATED",
        resourceType: "sponsor_cohort_assignment",
        resourceId: assignment.id,
        details: { cohortId, facilitatorUserId: facilitatorUser.id },
      });

      return reply.status(201).send({
        assignment: {
          assignmentId: assignment.id,
          cohortId,
          cohortName,
          facilitatorUserId: facilitatorUser.id,
          facilitatorName: facilitatorUser.name,
          facilitatorEmail: facilitatorUser.email,
          status: assignment.status,
          activationExpiresAt: inviteExpiresAt.toISOString(),
          ...(process.env.NODE_ENV !== "production" ? { activationUrl } : {}),
          createdAt:
            assignment.createdAt instanceof Date
              ? assignment.createdAt.toISOString()
              : String(assignment.createdAt),
          revokedAt: null,
        },
      });
    },
  );

  // ── 5. Sponsor Admin Console: Revoke Facilitator Scope Immediately ───────
  app.post(
    "/api/family/sponsor/facilitators/:assignmentId/revoke",
    { schema: { response: ANY_OBJECT_RESPONSE } },
    async (req, reply) => {
      const claims = await authenticateRequest(req, reply);
      if (!claims) return;
      if (!SPONSOR_ADMIN_ROLES.has(claims.role)) {
        return reply.status(403).send({
          error: "forbidden",
          message: "Only sponsor or organization admins can revoke facilitator scope.",
        });
      }

      const { assignmentId } = (req.params ?? {}) as { assignmentId?: string };
      if (!isUuid(assignmentId)) {
        return reply.status(400).send({ error: "valid assignmentId is required" });
      }

      const now = new Date();
      const [updated] = await db
        .update(sponsorCohortAssignments)
        .set({
          status: "revoked",
          revokedBy: claims.sub,
          revokedAt: now,
          updatedAt: now,
        } as any)
        .where(
          and(
            eq(sponsorCohortAssignments.id, assignmentId),
            eq(sponsorCohortAssignments.tenantId, claims.tenantId),
          ),
        )
        .returning();

      if (!updated) {
        return reply.status(404).send({ error: "Facilitator assignment not found." });
      }

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: claims.tenantId,
        userId: claims.sub,
        onBehalfOfId: null,
        eventType: "FACILITATOR_ASSIGNMENT_REVOKED",
        resourceType: "sponsor_cohort_assignment",
        resourceId: updated.id,
        details: { cohortId: updated.cohortId, facilitatorUserId: updated.facilitatorUserId },
      });

      return reply.send({
        ok: true,
        assignmentId: updated.id,
        status: updated.status,
        revokedAt: updated.revokedAt instanceof Date ? updated.revokedAt.toISOString() : now.toISOString(),
      });
    },
  );

  // ── 6. J1.6: Activate Community Facilitator Invite Token ─────────────────
  app.post(
    "/api/family/facilitator/activate",
    { schema: { response: ANY_OBJECT_RESPONSE } },
    async (req, reply) => {
      const body = (req.body ?? {}) as { token?: string; name?: string };
      const rawToken = String(body.token ?? "").trim();
      if (!rawToken) {
        return reply.status(400).send({ error: "activation token is required" });
      }
      const cryptoMod = await import("node:crypto");
      const { districtAdminInvites } = await import("@aivo/db");
      const { isNull } = await import("drizzle-orm");
      const tokenHash = cryptoMod.createHash("sha256").update(rawToken).digest("hex");
      const now = new Date();

      const [invite] = await db
        .select()
        .from(districtAdminInvites)
        .where(
          and(
            eq(districtAdminInvites.tokenHash, tokenHash),
            eq(districtAdminInvites.role, "COMMUNITY_FACILITATOR"),
            isNull(districtAdminInvites.acceptedAt),
            isNull(districtAdminInvites.revokedAt),
          ),
        )
        .limit(1);

      if (!invite) {
        return reply.status(404).send({ error: "invite_invalid_or_used" });
      }
      if (invite.expiresAt && new Date(invite.expiresAt).getTime() <= now.getTime()) {
        return reply.status(410).send({ error: "invite_expired" });
      }

      const [user] = await db
        .update(users)
        .set({
          emailVerified: true,
          ...(body.name?.trim() ? { name: body.name.trim() } : {}),
          updatedAt: now,
        } as any)
        .where(
          and(
            eq(users.tenantId, invite.tenantId),
            sql`lower(${users.email}) = ${String(invite.email).toLowerCase()}`,
          ),
        )
        .returning({ id: users.id, email: users.email, name: users.name, role: users.role });

      if (!user) {
        return reply.status(404).send({ error: "facilitator_user_not_found" });
      }

      await db
        .update(districtAdminInvites)
        .set({ acceptedAt: now })
        .where(eq(districtAdminInvites.id, invite.id));

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: invite.tenantId,
        userId: user.id,
        onBehalfOfId: null,
        eventType: "FACILITATOR_ACCOUNT_ACTIVATED",
        resourceType: "user",
        resourceId: user.id,
        details: { inviteId: invite.id },
      });

      return reply.send({
        ok: true,
        userId: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        activatedAt: now.toISOString(),
      });
    },
  );

  // ── 7. J1.6: Sponsor Admin Cohort Learner Enrolment & Removal ────────────
  app.post(
    "/api/family/sponsor/cohorts/:cohortId/learners",
    { schema: { response: ANY_OBJECT_RESPONSE } },
    async (req, reply) => {
      const claims = await authenticateRequest(req, reply);
      if (!claims) return;
      if (!SPONSOR_ADMIN_ROLES.has(claims.role)) {
        return reply.status(403).send({
          error: "forbidden",
          message: "Only sponsor or organization admins can enrol learners into cohorts.",
        });
      }
      const { cohortId } = (req.params ?? {}) as { cohortId?: string };
      const body = (req.body ?? {}) as { learnerId?: string; approvedSupportCue?: string };
      if (!isUuid(cohortId) || !isUuid(body.learnerId)) {
        return reply.status(400).send({ error: "valid cohortId and learnerId are required" });
      }

      const [cohort] = await db
        .select({ id: sponsorCohorts.id })
        .from(sponsorCohorts)
        .where(
          and(
            eq(sponsorCohorts.id, cohortId),
            eq(sponsorCohorts.tenantId, claims.tenantId),
            eq(sponsorCohorts.status, "active"),
          ),
        )
        .limit(1);
      if (!cohort) {
        return reply.status(404).send({ error: "Cohort not found in your organization." });
      }

      // Verify learner belongs to this tenant OR holds an active sponsored seat under this tenant.
      const { enterpriseContracts, enterpriseSeatAssignments } = await import("@aivo/db");
      const [directLearner] = await db
        .select({ id: learners.id, tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, body.learnerId))
        .limit(1);
      if (!directLearner) {
        return reply.status(404).send({ error: "Learner not found." });
      }
      let eligible = directLearner.tenantId === claims.tenantId;
      if (!eligible) {
        const [seat] = await db
          .select({ id: enterpriseSeatAssignments.id })
          .from(enterpriseSeatAssignments)
          .innerJoin(enterpriseContracts, eq(enterpriseSeatAssignments.contractId, enterpriseContracts.id))
          .where(
            and(
              eq(enterpriseContracts.tenantId, claims.tenantId),
              eq(enterpriseSeatAssignments.learnerId, body.learnerId),
              eq(enterpriseSeatAssignments.status, "active"),
            ),
          )
          .limit(1);
        eligible = Boolean(seat);
      }
      if (!eligible) {
        return reply.status(403).send({
          error: "learner_not_sponsored",
          message: "Learner must hold an active seat under your organization to join a cohort.",
        });
      }

      const supportCue = String(body.approvedSupportCue ?? "").trim().slice(0, 240);
      const now = new Date();
      const [existing] = await db
        .select()
        .from(sponsorCohortLearners)
        .where(
          and(
            eq(sponsorCohortLearners.tenantId, claims.tenantId),
            eq(sponsorCohortLearners.cohortId, cohortId),
            eq(sponsorCohortLearners.learnerId, body.learnerId),
          ),
        )
        .limit(1);

      let enrollment: any;
      if (existing) {
        [enrollment] = await db
          .update(sponsorCohortLearners)
          .set({
            status: "active",
            ...(supportCue ? { approvedSupportCue: supportCue } : {}),
            updatedAt: now,
          } as any)
          .where(eq(sponsorCohortLearners.id, existing.id))
          .returning();
      } else {
        [enrollment] = await db
          .insert(sponsorCohortLearners)
          .values({
            tenantId: claims.tenantId,
            cohortId,
            learnerId: body.learnerId,
            approvedSupportCue: supportCue || "Standard encouragement",
            status: "active",
          } as any)
          .returning();
      }

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: claims.tenantId,
        userId: claims.sub,
        onBehalfOfId: null,
        eventType: "COHORT_LEARNER_ENROLLED",
        resourceType: "sponsor_cohort_learner",
        resourceId: enrollment.id,
        details: { cohortId, learnerId: body.learnerId },
      });

      return reply.status(existing ? 200 : 201).send({
        ok: true,
        enrollment: {
          id: enrollment.id,
          cohortId: enrollment.cohortId,
          learnerId: enrollment.learnerId,
          status: enrollment.status,
          approvedSupportCue: enrollment.approvedSupportCue,
        },
      });
    },
  );

  app.delete(
    "/api/family/sponsor/cohorts/:cohortId/learners/:learnerId",
    { schema: { response: ANY_OBJECT_RESPONSE } },
    async (req, reply) => {
      const claims = await authenticateRequest(req, reply);
      if (!claims) return;
      if (!SPONSOR_ADMIN_ROLES.has(claims.role)) {
        return reply.status(403).send({ error: "forbidden" });
      }
      const { cohortId, learnerId } = (req.params ?? {}) as { cohortId?: string; learnerId?: string };
      if (!isUuid(cohortId) || !isUuid(learnerId)) {
        return reply.status(400).send({ error: "valid cohortId and learnerId are required" });
      }
      const now = new Date();
      const [removed] = await db
        .update(sponsorCohortLearners)
        .set({ status: "removed", updatedAt: now } as any)
        .where(
          and(
            eq(sponsorCohortLearners.tenantId, claims.tenantId),
            eq(sponsorCohortLearners.cohortId, cohortId),
            eq(sponsorCohortLearners.learnerId, learnerId),
          ),
        )
        .returning();
      if (!removed) return reply.status(404).send({ error: "Enrollment not found." });

      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: claims.tenantId,
        userId: claims.sub,
        onBehalfOfId: null,
        eventType: "COHORT_LEARNER_REMOVED",
        resourceType: "sponsor_cohort_learner",
        resourceId: removed.id,
        details: { cohortId, learnerId },
      });
      return reply.send({ ok: true, cohortId, learnerId, status: "removed" });
    },
  );
}

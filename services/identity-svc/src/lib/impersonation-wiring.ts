/**
 * Production wiring for the impersonation routes (Sprint 9).
 *
 * Builds the DB-backed resolver set the routes need. Everything is defensive:
 * a missing table or column degrades to a safe default rather than crashing
 * the request, and failed mandatory audit writes deny the operation.
 */
import { createPostgresImpersonationStore } from "./durable-impersonation.js";
import { eq, and, gt, isNull, desc } from "drizzle-orm";
import { users, learners, tenants, auditEvents, appendAudit, consentRecords } from "@aivo/db";
import type {
  ImpersonationAuditEvent,
  ImpersonationDeps,
  StartBody,
} from "../routes/impersonation.js";
import type { Actor, Subject, TenantImpersonationSettings } from "./impersonation.js";
import { decideTenantSessionAccess } from "./released-family.js";
import { ageYearsFromDob } from "./learner-grade.js";

/**
 * Completed years from the stored calendar date (@aivo/grade-placement
 * calendar arithmetic; the old millisecond / 365.25 division made a child
 * 18 a day early or late). Unknown stays undefined: impersonation treats
 * an unknown age as a minor.
 */
function ageFromDob(dob: unknown): number | undefined {
  return ageYearsFromDob(dob) ?? undefined;
}

export function buildImpersonationDeps(db: any): Omit<ImpersonationDeps, "verifyStepUp"> {
  return {
    store: createPostgresImpersonationStore(db),
    async resolveSubject(subjectUserId: string): Promise<Subject | null> {
      try {
        const [u] = await db.select().from(users).where(eq(users.id, subjectUserId)).limit(1);
        if (!u) return null;
        // Age comes from the learner record when the subject is a learner.
        let ageYears: number | undefined;
        try {
          const [l] = await db
            .select({ dob: learners.dateOfBirth, schoolId: learners.schoolId })
            .from(learners)
            .where(eq(learners.userId, subjectUserId))
            .limit(1);
          if (l) ageYears = ageFromDob(l.dob);
        } catch {
          /* learners lookup optional */
        }
        return {
          userId: u.id,
          role: String(u.role).toLowerCase() as Subject["role"],
          tenantId: u.tenantId ?? "",
          districtId: (u as Record<string, unknown>).districtId as string | undefined,
          schoolId: (u as Record<string, unknown>).schoolId as string | undefined,
          ageYears,
        };
      } catch {
        return null;
      }
    },

    async resolveTenantSettings(tenantId: string): Promise<TenantImpersonationSettings> {
      try {
        const [t] = await db
          .select({ settings: tenants.settings })
          .from(tenants)
          .where(eq(tenants.id, tenantId))
          .limit(1);
        const imp = (t?.settings as Record<string, any> | undefined)?.impersonation ?? {};
        return {
          enabled: imp.enabled !== false, // default-on
          maxTtlSeconds: typeof imp.maxTtlSeconds === "number" ? imp.maxTtlSeconds : undefined,
        };
      } catch {
        return { enabled: false };
      }
    },

    // Round 2 suspension enforcement: the shared decision, no try/catch — a
    // failed read refuses (500) rather than minting into an unknown state.
    async resolveTenantAccess(subject: Subject) {
      const decision = await decideTenantSessionAccess(db, {
        id: subject.userId,
        role: String(subject.role ?? "").toUpperCase(),
        tenantId: subject.tenantId || null,
      });
      return decision.allowed
        ? { allowed: true as const }
        : { allowed: false as const, status: decision.status, code: decision.code };
    },

    async resolveConsent(_actor: Actor, subject: Subject, _body: StartBody) {
      const [learner] = await db.select({ parentId: learners.parentId }).from(learners).where(eq(learners.userId, subject.userId)).limit(1);
      const rows = await db.select({ id: consentRecords.id, parentId: consentRecords.parentId, expiresAt: consentRecords.expiresAt }).from(consentRecords).where(and(
        eq(consentRecords.childId, subject.userId),
        eq(consentRecords.consentType, "SUPPORT_IMPERSONATION"),
        isNull(consentRecords.revokedAt), gt(consentRecords.expiresAt, new Date()),
      )).orderBy(desc(consentRecords.grantedAt));
      const adult = subject.role !== "learner" || (subject.ageYears !== undefined && subject.ageYears >= 18);
      const record = rows.find((r: any) => adult ? r.parentId === subject.userId : learner && r.parentId === learner.parentId);
      return {
        consentRecordId: record?.id,
        consentExpiresAt: record?.expiresAt?.toISOString(),
        hasSubjectConsent: rows.some((r: any) => r.parentId === subject.userId),
        hasGuardianConsent: !!learner && rows.some((r: any) => r.parentId === learner.parentId),
        justificationTicketId: null,
        platformOverride: false,
        breakGlassCode: null,
        hasOpenIncident: false,
      };
    },

    async audit(event: ImpersonationAuditEvent) {
      await appendAudit(db,"audit_events",auditEvents, {
        userId:event.actorId,
        eventType:event.action,
        resourceType:"impersonation",
        resourceId:event.details?.sessionId ?? event.subjectId,
        details:{subjectId:event.subjectId,reason:event.reason,basis:event.basis,...event.details},
      });
    },
  };
}

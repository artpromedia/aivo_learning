/**
 * Production wiring for the impersonation routes (Sprint 9).
 *
 * Builds the DB-backed resolver set the routes need. Everything is defensive:
 * a missing table or column degrades to a safe default rather than crashing
 * the request, and audit writes are best-effort (never block the response).
 */
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import {
  users,
  learners,
  tenants,
  auditEvents,
  appendAudit,
  consents,
  securityIncidents,
} from "@aivo/db";
import type {
  ImpersonationAuditEvent,
  ImpersonationDeps,
  StartBody,
} from "../routes/impersonation.js";
import type { Actor, Subject, TenantImpersonationSettings } from "./impersonation.js";
import { createDbImpersonationStore } from "./impersonation-store-db.js";

function ageFromDob(dob: Date | string | null | undefined): number | undefined {
  if (!dob) return undefined;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return undefined;
  const diff = Date.now() - d.getTime();
  return Math.floor(diff / (365.25 * 24 * 3600 * 1000));
}

/** The consent-ledger type a guardian (or an adult subject) records to
 * authorize support "View As" access. Registered (fail-closed, no data
 * purposes) in data-governance-svc consent-store.ts CONSENT_TYPE_PURPOSES;
 * only guardians and platform support may write it (consent/authorize.ts). */
export const SUPPORT_ACCESS_CONSENT_TYPE = "support_access";

/** Guardian-side actor roles on a consent row. */
const GUARDIAN_ACTOR_ROLES = new Set(["parent", "guardian", "caregiver"]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ConsentRow = typeof consents.$inferSelect;

function consentIsActive(row: ConsentRow, now = new Date()): boolean {
  if (!row.granted || row.revokedAt) return false;
  if (row.effectiveFrom && now < new Date(row.effectiveFrom)) return false;
  if (row.effectiveUntil && now >= new Date(row.effectiveUntil)) return false;
  return true;
}

/**
 * B11 (G-021): read `support_access` consent for the subject from the durable
 * ledger (the same `consents` table data-governance-svc writes — one shared
 * database). Learner subjects are keyed by their learners.id in the ledger
 * (the convention every other consent type uses), so both the user id and the
 * learner id are checked. Fail closed: any lookup error means "no consent".
 */
async function readSupportAccessConsent(
  db: any,
  subjectUserId: string,
): Promise<{ guardian: boolean; subject: boolean }> {
  try {
    if (!UUID_RE.test(subjectUserId)) return { guardian: false, subject: false };
    const subjectIds = [subjectUserId];
    try {
      const [l] = await db
        .select({ id: learners.id })
        .from(learners)
        .where(eq(learners.userId, subjectUserId))
        .limit(1);
      if (l?.id) subjectIds.push(l.id);
    } catch {
      /* learners lookup optional */
    }
    const rows: ConsentRow[] = await db
      .select()
      .from(consents)
      .where(
        and(
          inArray(consents.subjectId, subjectIds),
          eq(consents.consentType, SUPPORT_ACCESS_CONSENT_TYPE),
          eq(consents.granted, true),
          isNull(consents.revokedAt),
        ),
      )
      .orderBy(desc(consents.createdAt))
      .limit(50);
    const active = rows.filter((r) => consentIsActive(r));
    const guardian = active.some(
      (r) =>
        GUARDIAN_ACTOR_ROLES.has(String(r.actorRole ?? "").toLowerCase()) ||
        (!!r.actorId && r.actorId !== subjectUserId),
    );
    const subject = active.some((r) => r.actorId === subjectUserId);
    return { guardian, subject };
  } catch {
    return { guardian: false, subject: false };
  }
}

/**
 * B11 (G-021): an "open incident" basis must name a verifiable record. The
 * security_incidents register has no per-subject linkage, so the caller's
 * justification_ticket_id must be the id of an incident that is still open
 * (open / investigating / mitigating). Fail closed on any error.
 */
async function hasOpenIncidentById(db: any, incidentId: string | null | undefined): Promise<boolean> {
  try {
    if (!incidentId || !UUID_RE.test(incidentId)) return false;
    const [row] = await db
      .select({ status: securityIncidents.status })
      .from(securityIncidents)
      .where(eq(securityIncidents.id, incidentId))
      .limit(1);
    if (!row) return false;
    return ["open", "investigating", "mitigating"].includes(String(row.status));
  } catch {
    return false;
  }
}

export function buildImpersonationDeps(db: any): Omit<ImpersonationDeps, "verifyStepUp"> {
  return {
    // B11 (G-057): sessions live in impersonation_sessions, so every replica
    // sees (and can stop) every session, and stop durably revokes the token.
    store: createDbImpersonationStore(db),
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
        return { enabled: true };
      }
    },

    async resolveConsent(_actor: Actor, subject: Subject, body: StartBody) {
      // B11 (G-021): subject/guardian consent and the open-incident basis are
      // RESOLVED FACTS — the consent ledger and the incident register — never
      // the caller's own booleans. The body flags survive only under
      // NODE_ENV=test so route-level suites can exercise the consent matrix
      // without a database; production and every other environment ignore
      // them. platform_override and break_glass_code remain caller
      // declarations by design: they are audited actor assertions, and the
      // consent evaluator already refuses both for minors.
      const bodyFlagsHonored = process.env.NODE_ENV === "test";
      const ledger = await readSupportAccessConsent(db, subject.userId);
      const openIncident = await hasOpenIncidentById(db, body.justification_ticket_id);
      return {
        hasSubjectConsent: ledger.subject || (bodyFlagsHonored && !!body.subject_consent),
        hasGuardianConsent: ledger.guardian || (bodyFlagsHonored && !!body.guardian_consent),
        justificationTicketId: body.justification_ticket_id ?? null,
        platformOverride: !!body.platform_override,
        breakGlassCode: body.break_glass_code ?? null,
        hasOpenIncident: openIncident || (bodyFlagsHonored && !!body.open_incident),
      };
    },

    audit(event: ImpersonationAuditEvent) {
      // Best-effort hash-chained audit write.
      void appendAudit(
        db,
        "audit_events",
        auditEvents as any,
        {
          action: event.action,
          resourceType: "impersonation",
          resourceId: event.details?.sessionId ?? event.subjectId ?? null,
          actorUserId: event.actorId,
          actorRole: "admin",
          details: {
            subjectId: event.subjectId,
            reason: event.reason,
            basis: event.basis,
            justificationTicketId: event.justificationTicketId,
            ip: event.ip,
            ua: event.ua,
            ...event.details,
          },
        } as any,
      ).catch(() => {
        /* audit best-effort */
      });
    },
  };
}

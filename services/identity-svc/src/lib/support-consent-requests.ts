/**
 * Support view session: pre-session consent requests (migration 0452).
 *
 * Before a support view session starts, the assigned support agent of an
 * open workforce support case can ask the person the case is about for
 * consent. Who answers follows the rule the support consent grant
 * (routes/support-consents.ts) and the durable session check
 * (lib/durable-impersonation.ts) already apply:
 *
 *   - a minor learner (no stored date of birth counts as a minor): the
 *     learner's CURRENT guardian (`learners.parent_id`);
 *   - anyone else (an adult learner, a parent, a teacher, ...): the subject.
 *
 * The consenter is fixed when the request is made and re-checked when they
 * answer: a request whose relationship changed in between can no longer be
 * granted. A request grants nothing by itself. Granting writes an ordinary
 * SUPPORT_IMPERSONATION `consent_records` row (support-read/v1, read only,
 * the requested window) in the same transaction, and that row is what the
 * view-session start requires and re-checks on every read.
 *
 * Status is derived from the stored decision, the request's expiry and the
 * consent row, on every read; nothing stores a status flag:
 *   pending  | expired (no answer by the deadline, or the granted consent
 *   ran out) | declined | granted (consent still live) | revoked (the granted
 *   consent was revoked, or no longer exists).
 */
import { sql } from "drizzle-orm";
import { isMinorLearner } from "./learner-grade.js";

export const SUPPORT_CONSENT_POLICY_VERSION = "support-read/v1" as const;
export type SupportConsentRequestStatus = "pending" | "granted" | "declined" | "expired" | "revoked";
export type ConsenterRelationship = "subject" | "guardian";

/** The consent window a grant opens, in seconds (the grant route's bounds). */
export const CONSENT_DURATION = { min: 60, max: 86_400, default: 3_600 } as const;
/** How long an unanswered request stays open, in seconds. */
export const REQUEST_EXPIRY = { min: 300, max: 259_200, default: 86_400 } as const;

const resultRows = (value: any): any[] => (Array.isArray(value) ? value : value.rows);
const iso = (v: unknown): string | null => (v ? new Date(v as string).toISOString() : null);

/** A request row joined with its consent and the first session that consent backed. */
export interface ConsentRequestRecord {
  id: string;
  case_id: string;
  tenant_id: string;
  subject_user_id: string;
  consenter_user_id: string;
  consenter_relationship: ConsenterRelationship;
  requested_by_staff_id: string;
  reason_code: string;
  duration_seconds: number;
  expires_at: string | Date;
  decision: "granted" | "declined" | null;
  decided_at: string | Date | null;
  consent_id: string | null;
  created_at: string | Date;
  request_digest: string;
  consent_row_id: string | null;
  consent_revoked_at: string | Date | null;
  consent_expires_at: string | Date | null;
  session_id: string | null;
  session_started_at: string | Date | null;
  read_at: string | Date;
}

/** The SELECT every read goes through, so staff and subject see one status. */
export function consentRequestSelect(where: ReturnType<typeof sql>) {
  return sql`SELECT r.id,r.case_id,r.tenant_id,r.subject_user_id,r.consenter_user_id,r.consenter_relationship,
    r.requested_by_staff_id,r.reason_code,r.duration_seconds,r.expires_at,r.decision,r.decided_at,r.consent_id,
    r.created_at,r.request_digest,c.id AS consent_row_id,c.revoked_at AS consent_revoked_at,c.expires_at AS consent_expires_at,
    s.id AS session_id,s.started_at AS session_started_at,clock_timestamp() AS read_at
    FROM support_view_consent_requests r
    LEFT JOIN consent_records c ON c.id=r.consent_id AND c.child_id=r.subject_user_id AND c.consent_type='SUPPORT_IMPERSONATION'
    LEFT JOIN LATERAL (SELECT id,started_at FROM impersonation_sessions WHERE consent_id=r.consent_id ORDER BY started_at LIMIT 1) s ON r.consent_id IS NOT NULL
    WHERE ${where}`;
}

export async function loadConsentRequests(db: any, where: ReturnType<typeof sql>, tail = sql``): Promise<ConsentRequestRecord[]> {
  return resultRows(await db.execute(sql`${consentRequestSelect(where)} ${tail}`)) as ConsentRequestRecord[];
}

/** The status of one request at the database's read time. */
export function consentRequestStatus(r: ConsentRequestRecord): SupportConsentRequestStatus {
  const now = new Date(r.read_at).getTime();
  if (r.decision === "declined") return "declined";
  if (r.decision === "granted") {
    if (!r.consent_row_id || r.consent_revoked_at) return "revoked";
    return r.consent_expires_at && new Date(r.consent_expires_at).getTime() > now ? "granted" : "expired";
  }
  return new Date(r.expires_at).getTime() > now ? "pending" : "expired";
}

/** What the support console sees (aivo.staff.support-consent-request/1). */
export function staffConsentRequestView(r: ConsentRequestRecord) {
  return {
    contract: "aivo.staff.support-consent-request/1" as const,
    requestRef: r.id,
    caseRef: r.case_id,
    subjectRef: r.subject_user_id,
    consenter: r.consenter_relationship,
    status: consentRequestStatus(r),
    reasonCode: r.reason_code,
    scope: "read_only" as const,
    policyVersion: SUPPORT_CONSENT_POLICY_VERSION,
    durationSeconds: Number(r.duration_seconds),
    requestedAt: iso(r.created_at)!,
    expiresAt: iso(r.expires_at)!,
    decidedAt: iso(r.decided_at),
    consentRef: r.consent_id,
    consentExpiresAt: r.decision === "granted" ? iso(r.consent_expires_at) : null,
    viewSessionRef: r.session_id ?? null,
    viewSessionStartedAt: iso(r.session_started_at),
    readAt: iso(r.read_at)!,
  };
}

/** What the consenter sees (support-consent-request/v1). No staff identity, case title or note. */
export function subjectConsentRequestView(r: ConsentRequestRecord & { subject_name?: string | null }) {
  return {
    contract: "support-consent-request/v1" as const,
    id: r.id,
    subjectUserId: r.subject_user_id,
    relationship: r.consenter_relationship === "guardian" ? ("guardian_of_learner" as const) : ("self" as const),
    subjectFirstName: r.consenter_relationship === "guardian" ? firstName(r.subject_name ?? null) : null,
    requestedBy: "aivo_support" as const,
    scope: "read_only" as const,
    policyVersion: SUPPORT_CONSENT_POLICY_VERSION,
    status: consentRequestStatus(r),
    durationSeconds: Number(r.duration_seconds),
    requestedAt: iso(r.created_at)!,
    expiresAt: iso(r.expires_at)!,
    decidedAt: iso(r.decided_at),
    consentId: r.consent_id,
    consentExpiresAt: r.decision === "granted" ? iso(r.consent_expires_at) : null,
  };
}

export function firstName(name: string | null): string | null {
  const first = typeof name === "string" ? name.trim().split(/\s+/)[0] : "";
  return first ? first.slice(0, 60) : null;
}

export interface SubjectConsenter {
  subjectUserId: string;
  tenantId: string | null;
  role: string;
  subjectName: string | null;
  learnerRowId: string | null;
  consenterUserId: string | null;
  relationship: ConsenterRelationship;
}

/**
 * Who answers for `subjectUserId` right now, or null when the subject is
 * missing or deactivated. `consenterUserId` is null for a minor learner with
 * no guardian on record (nobody can consent).
 */
export async function consenterForSubject(tx: any, subjectUserId: string): Promise<SubjectConsenter | null> {
  const row = resultRows(
    await tx.execute(
      sql`SELECT u.id,u.role,u.tenant_id,u.name,l.id AS learner_row_id,l.parent_id,l.date_of_birth
        FROM users u LEFT JOIN learners l ON l.user_id=u.id
        WHERE u.id=${subjectUserId}::uuid AND u.deactivated_at IS NULL FOR SHARE OF u`,
    ),
  )[0];
  if (!row) return null;
  const minor = row.role === "LEARNER" && isMinorLearner(row.date_of_birth);
  return {
    subjectUserId: row.id,
    tenantId: row.tenant_id ?? null,
    role: row.role,
    subjectName: row.name ?? null,
    learnerRowId: row.learner_row_id ?? null,
    consenterUserId: minor ? (row.parent_id ?? null) : row.id,
    relationship: minor ? "guardian" : "subject",
  };
}

import { currentSchoolTeam } from "./prelearner-school-team.js";
import { eq, and, inArray, sql } from "drizzle-orm";
import {
  learners,
  users,
  learnerParents,
  learnerCaregivers,
  learnerTeachers,
  loadLearnerGrantEntries,
  resolveGuardianSeat,
} from "@aivo/db";
import {
  PrelearnerError,
  type AdultRole,
  type Person,
  type Scope,
  type Source,
} from "@aivo/prelearner/domain";

export interface Actor {
  sub: string;
  tenantId: string;
  role: string;
}
export interface Child {
  id: string;
  tenantId: string;
  parentId: string | null;
  userId: string | null;
  gradeLevel: string | null;
  name: string;
}
export const forbidden = () =>
  new PrelearnerError(
    "forbidden",
    "This request is unavailable for this account.",
  );
export const unavailable = (message: string) =>
  new PrelearnerError("unavailable", message);
export const conflict = (message: string) =>
  new PrelearnerError("conflict", message);
export const invalid = (message: string) =>
  new PrelearnerError("invalid", message);
export const uuid = (x: unknown): x is string =>
  typeof x === "string" &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(x);
export function object(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === "object" && !Array.isArray(x);
}

/** Current school-team port backed by prelearner-school-team.ts (currentSchoolTeam). */
export interface SchoolTeamPort {
  /** This must check a current, assigned school-team seat for this specific child. */
  eligible(db: any, child: Child): Promise<Person[]>;
}
export interface RequestDeliveryPort {
  /** Enqueue the message transactionally. Return only after the outbox write succeeds. */
  enqueue(
    tx: any,
    message: {
      kind: "request" | "reminder";
      recipientId: string;
      token: string;
      requestId: string;
      source: Source;
    },
  ): Promise<void>;
}
/** Requires a real SIS designation when several rostered teachers are eligible; fails closed otherwise. */
export interface DistrictCoordinatorPort {
  designatedTeacher(db: any, child: Child): Promise<string | null>;
}
/** Out-of-app email delivery port enqueuing into comms-svc's durable email_outbox table. */
export interface ExternalAssessmentDeliveryPort extends RequestDeliveryPort {}
export interface PreparationPorts {
  schoolTeam?: SchoolTeamPort;
  delivery?: RequestDeliveryPort;
  externalDelivery?: ExternalAssessmentDeliveryPort;
  districtCoordinator?: DistrictCoordinatorPort;
}
/** Existing in-app inbox authenticates each reader and selects their own parent_id, including professional accounts. */
export const preparationPorts: PreparationPorts = {
  schoolTeam: currentSchoolTeam,
  delivery: {
    async enqueue(tx, message) {
      const link = "/assessment-request/" + encodeURIComponent(message.token);
      const title =
        message.kind === "reminder"
          ? "Your assessment reminder"
          : "You have an assessment request";
      await tx.execute(sql`INSERT INTO parent_in_app_notifications (parent_id,learner_id,category,template,title,body,link,params)
    VALUES (${message.recipientId},NULL,'reminders','prelearner_assessment_request',${title},
    'Open the private request to contribute your observations.',${link},NULL)`);
    },
  },
  externalDelivery: {
    async enqueue(tx, message) {
      const [recipient] = await tx
        .select({
          email: users.email,
          verified: users.emailVerified,
          off: users.deactivatedAt,
        })
        .from(users)
        .where(eq(users.id, message.recipientId))
        .limit(1);
      if (!recipient?.email || !recipient.verified || recipient.off) return;
      const baseUrl = (process.env.WEB_BASE_URL || "https://app.aivolearning.com").replace(/\/$/, "");
      const link = `${baseUrl}/assessment-request/${encodeURIComponent(message.token)}`;
      const subject =
        message.kind === "reminder"
          ? "Reminder: share your learning observations on AIVO"
          : "You have a private learning observation request on AIVO";
      const textBody = `Open your private request on AIVO Learning to share your observations: ${link}`;
      const dedupeKey = `prelearner:${message.kind}:${message.requestId}:${message.recipientId}`;
      await tx.execute(sql`INSERT INTO email_outbox (dedupe_key, send_kind, to_email, subject, text_body, tag)
        VALUES (${dedupeKey}, 'raw', ${recipient.email}, ${subject}, ${textBody}, 'prelearner_assessment_request')
        ON CONFLICT (dedupe_key) DO NOTHING`);
    },
  },
};
export function gradeBand(grade: string | null) {
  if (/pre|early/i.test(grade ?? "")) return "early_childhood" as const;
  const number = Number(String(grade ?? "").match(/\d+/)?.[0]);
  if (number >= 9) return "high" as const;
  if (number >= 6) return "middle" as const;
  return "elementary" as const;
}
export async function childFor(
  db: any,
  id: unknown,
  self?: Actor,
): Promise<Child> {
  if (!uuid(id)) throw forbidden();
  let [child] = await db
    .select()
    .from(learners)
    .where(eq(learners.id, id))
    .limit(1);
  if (!child && self?.role.toUpperCase() === "LEARNER" && self.sub === id) {
    const candidates = await db
      .select()
      .from(learners)
      .where(
        and(
          eq(learners.userId, self.sub),
          eq(learners.tenantId, self.tenantId),
        ),
      )
      .limit(2);
    if (candidates.length !== 1) throw forbidden();
    [child] = candidates;
  }
  if (!child) throw forbidden();
  return child;
}
export function isLearner(actor: Actor, child: Child) {
  return (
    actor.role.toUpperCase() === "LEARNER" &&
    actor.tenantId === child.tenantId &&
    (actor.sub === child.userId || actor.sub === child.id)
  );
}
export async function accountActive(db: any, userId: string, adult: boolean) {
  if (!uuid(userId)) return false;
  const [record] = await db
    .select({ off: users.deactivatedAt, verified: users.emailVerified })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return !!record && !record.off && (!adult || record.verified === true);
}
export async function eligibleFor(
  db: any,
  child: Child,
  personId: string,
  role: AdultRole,
  source: Source,
  ports: PreparationPorts,
): Promise<boolean> {
  if (!(await accountActive(db, personId, true))) return false;
  if (role === "primary")
    return source === "family" && child.parentId === personId;
  if (role === "second") {
    if (source !== "family" || personId === child.parentId) return false;
    return (
      await resolveGuardianSeat(
        db,
        { sub: personId, tenantId: child.tenantId },
        child.id,
      )
    ).allow;
  }
  if (role === "support" || role === "therapist") {
    if (source !== "district" || !ports.schoolTeam) return false;
    return (await ports.schoolTeam.eligible(db, child)).some(p => p.role === role && p.id === personId);
  }
  const kind =
    role === "teacher"
      ? "district_teacher"
      : "caregiver";
  if ((kind === "caregiver") !== (source === "family")) return false;
  const entries = await loadLearnerGrantEntries(
    db,
    { sub: personId, tenantId: child.tenantId },
    child.id,
  );
  if (entries.some((e) => e.status === "ACCEPTED" && e.relationship === kind))
    return true;
  return false;
}
export async function person(
  db: any,
  id: string,
  role: AdultRole,
): Promise<Person> {
  const [u] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  if (!u) throw forbidden();
  return {
    id: u.id,
    role,
    name: u.name || u.email || "Team member",
    ...(u.email ? { email: u.email } : {}),
  };
}
export async function eligiblePeople(
  db: any,
  child: Child,
  source: Source,
  ports: PreparationPorts,
): Promise<Person[]> {
  const candidates: Array<{ id: string; role: AdultRole }> = [];
  if (source === "family") {
    const parents = await db
      .select({ id: learnerParents.userId })
      .from(learnerParents)
      .where(
        and(
          eq(learnerParents.learnerId, child.id),
          inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"]),
        ),
      );
    const caregivers = await db
      .select({ id: learnerCaregivers.caregiverUserId })
      .from(learnerCaregivers)
      .where(
        and(
          eq(learnerCaregivers.learnerId, child.id),
          eq(learnerCaregivers.status, "ACCEPTED"),
        ),
      );
    candidates.push(
      ...parents.map((p: { id: string }) => ({
        ...p,
        role: "second" as const,
      })),
      ...caregivers.map((p: { id: string }) => ({
        ...p,
        role: "caregiver" as const,
      })),
    );
  } else {
    if (ports.schoolTeam)
      candidates.push(
        ...(await ports.schoolTeam.eligible(db, child)).filter(
          (p) => p.role === "support" || p.role === "therapist",
        ),
      );
  }
  const unique = new Map<string, Person>();
  for (const c of candidates)
    if (
      !unique.has(c.id) &&
      (await eligibleFor(db, child, c.id, c.role, source, ports))
    )
      unique.set(c.id, await person(db, c.id, c.role));
  return [...unique.values()];
}
export async function mayCreate(
  db: any,
  child: Child,
  actor: Actor,
  source: Source,
  ports: PreparationPorts,
) {
  if (
    actor.tenantId !== child.tenantId ||
    !(await accountActive(db, actor.sub, true))
  )
    return false;
  if (source === "family") return actor.sub === child.parentId;
  if (actor.role.toUpperCase() !== "TEACHER") return false;
  const rows = await db
    .select({ id: learnerTeachers.teacherUserId })
    .from(learnerTeachers)
    .where(
      and(
        eq(learnerTeachers.learnerId, child.id),
        eq(learnerTeachers.status, "ACCEPTED"),
      ),
    );
  const verified = new Set<string>();
  for (const row of rows)
    if (await eligibleFor(db, child, row.id, "teacher", "district", {}))
      verified.add(row.id);
  if (verified.size > 1 && verified.has(actor.sub) && ports.districtCoordinator)
    return (
      (await ports.districtCoordinator.designatedTeacher(db, child)) ===
      actor.sub
    );
  if (verified.size > 1 && verified.has(actor.sub))
    throw unavailable(
      "The district must designate the coordinating teacher for this learner.",
    );
  return verified.size === 1 && verified.has(actor.sub);
}
export function scopeOf(c: {
  id: string;
  learner_id: string;
  tenant_id: string;
  source: Source;
}): Scope {
  return {
    tenantId: c.tenant_id,
    learnerId: c.learner_id,
    source: c.source,
    cycleId: c.id,
  };
}

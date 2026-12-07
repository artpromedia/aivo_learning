/**
 * "Get my adult" (design handoff D5).
 *
 *   POST /api/family/notify { learnerId, reason } -> 201 { requestId, ... }
 *
 * The regulation hub's adult-help tool, the emergency-assist button and the
 * PIN-gate help line all land here. The existing pin-gate route
 * (guardian-and-pin-help.ts) does the same job from the PARENT session,
 * because the learner had not signed in yet; this one runs on a LEARNER token
 * and resolves the adult from learners.parent_id.
 *
 * Two rules shape the contract:
 *
 *   NO FREE TEXT, ever. `reason` is a closed enum. A learner asking for help
 *   is never asked why, and nothing they could type reaches an adult inbox.
 *
 *   The adult who can act now is told (special-needs D7). In a school
 *   session that is the supervising teacher on the roster, the canonical IEP
 *   case manager and the parent; at home, the parent. A school-enrolled
 *   learner is never told "no adult": with nobody else on file the school's
 *   designated contact is told. "Unresponsive" and "I feel sick" also reach
 *   the school nurse once one can be named (DB-08). The response names who
 *   was told (`deliveredTo`) so the learner can see it.
 *
 *   The response is unambiguous about acceptance. The learner surface has to
 *   show an honest queued state when it is offline, so this route either
 *   returns 201 with a real notification id, or it fails with a status the
 *   client can queue on. It never returns a soft success for a request no
 *   adult will see.
 */
import { FastifyInstance } from "fastify";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  classroomEnrollments,
  classrooms,
  learnerAdultAlertRecipients,
  learnerAdultAlerts,
  learners,
  parentNotifications,
  schools,
  schoolSafeguardingContacts,
  spedTeamMemberships,
  users,
  withTenantContext,
} from "@aivo/db";
import { adultAlertIssues, normalizeJurisdiction, schoolJurisdiction, type AdultAlert, type AdultAlertUrgency as ContractAlertUrgency } from "@aivo/aivo-intelligence-contracts";
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { authenticateRequest, isUuid, resolveLearnerRowId } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { learnerNotifySchema } from "./schemas.js";
import { familyRouteLog } from "../lib/route-log.js";

export const LEARNER_NOTIFY_REASONS = [
  "get_my_adult",
  "need_help",
  "pin_help",
  "unresponsive",
  "feel_sick",
  "break",
  "too_hard",
  "too_loud",
  "i_feel_bad",
  "quiet",
] as const;
export type LearnerNotifyReason = (typeof LEARNER_NOTIFY_REASONS)[number];
/** The inbox urgency the parent and staff inboxes sort on. */
export type AdultAlertUrgency = "high" | "normal" | "low";
/** Recipient roles, in the shared AdultAlert contract's names. */
export type AdultRecipientRole = "parent" | "supervising_teacher" | "case_manager" | "school_contact" | "school_nurse";

/** Reasons a named school nurse also hears at school (D7). */
const NURSE_REASONS: ReadonlySet<string> = new Set(["unresponsive", "feel_sick"]);

/** Inbox urgency to the contract's alert urgency; never below the reason's default (CC0). */
export function contractUrgency(urgency: AdultAlertUrgency): ContractAlertUrgency {
  return urgency === "high" ? "immediate" : "soon";
}

/**
 * Closed mapping from reason to the inbox row. The type strings are what the
 * inboxes group on, so `pin_help` reuses the type the existing pin-gate route
 * already writes. Titles name the learner and the ask, nothing else: the
 * adult finds out what is going on by being there.
 */
const NOTIFICATION_BY_REASON: Record<
  LearnerNotifyReason,
  { type: string; urgency: AdultAlertUrgency; title: (who: string) => string }
> = {
  get_my_adult: { type: "learner_adult_request", urgency: "high", title: (who) => `${who} is asking for you` },
  need_help: { type: "learner_help_request", urgency: "normal", title: (who) => `${who} asked for help` },
  pin_help: { type: "pin_gate_help_requested", urgency: "high", title: (who) => `${who} needs help signing in` },
  unresponsive: {
    type: "learner_unresponsive",
    urgency: "high",
    title: (who) => `${who} has stopped responding in a lesson: please check on them now`,
  },
  feel_sick: { type: "learner_feels_sick", urgency: "high", title: (who) => `${who} says they feel sick` },
  break: { type: "learner_break_request", urgency: "low", title: (who) => `${who} asked for a break` },
  too_hard: { type: "learner_too_hard", urgency: "low", title: (who) => `${who} says the work feels too hard` },
  too_loud: { type: "learner_too_loud", urgency: "low", title: (who) => `${who} says it is too loud` },
  i_feel_bad: { type: "learner_feels_bad", urgency: "normal", title: (who) => `${who} says they feel bad` },
  quiet: { type: "learner_quiet_request", urgency: "low", title: (who) => `${who} asked for somewhere quiet` },
};

export interface AdultRecipient {
  userId: string;
  role: AdultRecipientRole;
  name: string | null;
}

export interface StaffAlertDelivery {
  recipient: AdultRecipient;
  learnerId: string;
  requestKey: string;
  type: string;
  title: string;
  urgency: AdultAlertUrgency;
}

/** Delivers one staff alert; resolves to a delivery id, or null when it was not delivered. */
export type StaffAlertDeliverer = (delivery: StaffAlertDelivery) => Promise<string | null>;

/** Staff alerts go through comms-svc's in-app path (it also pushes to the adult's devices). */
export const deliverStaffAlertViaComms: StaffAlertDeliverer = async (d) => {
  const base = (process.env.COMMS_SVC_URL || "").trim().replace(/\/$/, "");
  if (!base) {
    familyRouteLog.logger.error({ role: d.recipient.role }, "adult alert not delivered to staff: COMMS_SVC_URL is not configured");
    return null;
  }
  try {
    const res = await fetch(`${base}/api/comms/internal/in-app-notify`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-key": internalSenderSecret("INTERNAL_SERVICE_KEY") },
      body: JSON.stringify({
        parentId: d.recipient.userId,
        learnerId: d.learnerId,
        category: "adult_alert",
        template: d.type,
        title: d.title,
        link: `/teacher/learners/${d.learnerId}`,
        eventKey: `adult-alert:${d.requestKey}:${d.recipient.userId}`,
      }),
    });
    if (!res.ok) {
      familyRouteLog.logger.error({ status: res.status, role: d.recipient.role }, "adult alert rejected by comms-svc");
      return null;
    }
    const out = (await res.json().catch(() => null)) as { id?: string; status?: string } | null;
    return out?.id ?? (out?.status === "duplicate" || out?.status === "created" ? d.requestKey : null);
  } catch (err: any) {
    familyRouteLog.logger.error({ err: err?.message, role: d.recipient.role }, "adult alert delivery to comms-svc failed");
    return null;
  }
};

/**
 * Who must hear this learner's call right now (D7). A learner with an active
 * classroom enrollment is in a school context: the classroom teachers and
 * the canonical IEP case manager are told alongside the parent, and when
 * none of them is on file, the school's administrators stand in as its
 * designated contact until named safeguarding contacts exist (DB-08).
 */
export async function resolveAdultRecipients(
  db: any,
  learner: { id: string; tenantId: string; parentId: string | null },
  reason?: string,
): Promise<{ schoolEnrolled: boolean; recipients: AdultRecipient[] }> {
  const recipients: AdultRecipient[] = [];
  const seen = new Set<string>();
  const add = (userId: string | null | undefined, role: AdultRecipientRole, name: string | null) => {
    if (!userId || !isUuid(userId) || seen.has(userId)) return;
    seen.add(userId);
    recipients.push({ userId, role, name });
  };

  const rooms: Array<{ schoolId: string; teacherId: string | null; teacherName: string | null }> = await db
    .select({ schoolId: classrooms.schoolId, teacherId: classrooms.teacherId, teacherName: users.name })
    .from(classroomEnrollments)
    .innerJoin(classrooms, eq(classrooms.id, classroomEnrollments.classroomId))
    .leftJoin(users, eq(users.id, classrooms.teacherId))
    .where(and(eq(classroomEnrollments.learnerId, learner.id), isNull(classroomEnrollments.removedAt)));
  const schoolEnrolled = rooms.length > 0;

  // A roster-provisioned placeholder parent (no email, so nobody can sign in
  // to read it) is not an adult who will see the call.
  if (learner.parentId) {
    const [parent] = await db
      .select({ name: users.name, email: users.email })
      .from(users)
      .where(eq(users.id, learner.parentId))
      .limit(1);
    if (parent?.email) add(learner.parentId, "parent", parent.name ?? null);
  }
  if (!schoolEnrolled) return { schoolEnrolled, recipients };

  for (const room of rooms) add(room.teacherId, "supervising_teacher", room.teacherName);

  const caseManagers: Array<{ personId: string; name: string | null }> = await db
    .select({ personId: spedTeamMemberships.personId, name: users.name })
    .from(spedTeamMemberships)
    .leftJoin(users, eq(users.id, spedTeamMemberships.personId))
    .where(
      and(
        eq(spedTeamMemberships.learnerId, learner.id),
        eq(spedTeamMemberships.tenantId, learner.tenantId),
        eq(spedTeamMemberships.role, "case_manager"),
        eq(spedTeamMemberships.state, "active"),
      ),
    );
  for (const cm of caseManagers) add(cm.personId, "case_manager", cm.name);

  if (reason && NURSE_REASONS.has(reason)) {
    const nurses: Array<{ userId: string; name: string | null }> = await db
      .select({ userId: schoolSafeguardingContacts.userId, name: users.name })
      .from(schoolSafeguardingContacts)
      .leftJoin(users, eq(users.id, schoolSafeguardingContacts.userId))
      .where(
        and(
          eq(schoolSafeguardingContacts.tenantId, learner.tenantId),
          inArray(schoolSafeguardingContacts.schoolId, [...new Set(rooms.map((r) => r.schoolId))]),
          eq(schoolSafeguardingContacts.role, "school_nurse"),
          isNull(schoolSafeguardingContacts.revokedAt),
        ),
      );
    for (const n of nurses) add(n.userId, "school_nurse", n.name);
  }

  if (recipients.length === 0) {
    const schoolIds = [...new Set(rooms.map((r) => r.schoolId))];
    const contacts: Array<{ id: string; name: string | null }> = await db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(and(inArray(users.schoolId, schoolIds), eq(users.role, "SCHOOL_ADMIN")));
    for (const c of contacts) add(c.id, "school_contact", c.name);
  }
  return { schoolEnrolled, recipients };
}

export interface LearnerNotifyOptions {
  deliverStaffAlert?: StaffAlertDeliverer;
}

export async function registerLearnerNotifyRoutes(app: FastifyInstance, options: LearnerNotifyOptions = {}) {
  const db = (app as any).db;
  const deliverStaffAlert = options.deliverStaffAlert ?? deliverStaffAlertViaComms;

  app.post("/api/family/notify", { schema: learnerNotifySchema }, async (request: any, reply: any) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (claims.role !== "LEARNER") {
      return reply.code(403).send({ error: "Learner access required" });
    }

    const body = (request.body ?? {}) as { learnerId?: string; reason?: string };
    const learnerId = typeof body.learnerId === "string" ? body.learnerId : "";
    if (!isUuid(learnerId)) {
      return reply.code(400).send({ error: "learnerId is required" });
    }
    const reason = String(body.reason ?? "");
    if (!(LEARNER_NOTIFY_REASONS as readonly string[]).includes(reason)) {
      return reply.code(400).send({ error: "Invalid reason" });
    }

    // Explicit learner-self gate: the token's sub is the learner's users.id,
    // so the row id has to be resolved before it can be compared.
    const self = await resolveLearnerRowId(db, claims);
    if (!self || self !== learnerId) {
      return reply.code(403).send({ error: "Learner access required" });
    }

    const [learnerRow] = await db
      .select({ tenantId: learners.tenantId, parentId: learners.parentId, name: learners.name })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    if (!learnerRow) {
      return reply.code(404).send({ error: "Learner not found" });
    }
    const parentId = learnerRow.parentId && isUuid(learnerRow.parentId) ? learnerRow.parentId : null;
    const { schoolEnrolled, recipients } = await resolveAdultRecipients(db, {
      id: learnerId,
      tenantId: learnerRow.tenantId,
      parentId,
    }, reason);
    // A learner outside school with no adult on file: nobody would ever see
    // this. Say so rather than a 201 the surface would render as "an adult is
    // coming". A school-enrolled learner never gets this answer.
    if (recipients.length === 0 && !schoolEnrolled) {
      return reply.code(409).send({ error: "no_adult_to_notify" });
    }

    const spec = NOTIFICATION_BY_REASON[reason as LearnerNotifyReason];
    const who = learnerRow.name && learnerRow.name.length > 0 ? learnerRow.name : "Your learner";
    const requestKey = crypto.randomUUID();
    const alertUrgency = contractUrgency(spec.urgency);
    const alertContext = schoolEnrolled ? "school_session" : "home";
    // The durable record (DB-07) is written before anyone is told, so a
    // delivery that fails is still on file. A write failure never stops the
    // learner's call from going out.
    const alertId = await recordAdultAlert(db, {
      tenantId: learnerRow.tenantId,
      learnerId,
      requestKey,
      reason,
      urgency: alertUrgency,
      context: alertContext,
    });
    const delivered: Array<{ id: string; recipient: AdultRecipient }> = [];
    let parentCreatedAt: Date | string | null = null;

    for (const recipient of recipients) {
      if (recipient.role === "parent") {
        try {
          const [row] = await db
            .insert(parentNotifications)
            .values({
              parentId: recipient.userId,
              learnerId,
              type: spec.type,
              title: spec.title(who),
              actionUrl: `/parent/learners/${learnerId}`,
              urgency: spec.urgency,
            })
            .returning();
          if (row) {
            delivered.push({ id: row.id, recipient });
            parentCreatedAt = row.createdAt ?? null;
          }
        } catch (err: any) {
          familyRouteLog.logger.warn({ err: err?.message }, "learner adult-notify insert failed");
        }
        continue;
      }
      const id = await deliverStaffAlert({
        recipient,
        learnerId,
        requestKey,
        type: spec.type,
        title: spec.title(who),
        urgency: spec.urgency,
      });
      if (id) delivered.push({ id, recipient });
    }

    const deliveredIds = new Map(delivered.map((d) => [d.recipient.userId, d.id]));
    if (alertId) {
      await recordAlertRecipients(
        db,
        { tenantId: learnerRow.tenantId, learnerId, alertId },
        recipients.map((r) => ({ recipient: r, deliveryRef: deliveredIds.get(r.userId) ?? null })),
      );
    }

    // Fail loud. The learner surface queues on a non-2xx and keeps showing
    // "will send", which is true; a fabricated success would not be.
    if (delivered.length === 0) {
      if (schoolEnrolled) {
        familyRouteLog.logger.error(
          { recipientCount: recipients.length, reason },
          "school-enrolled learner's adult alert reached nobody",
        );
      }
      return reply.code(503).send({ error: "notify_unavailable" });
    }

    const requestId = delivered.find((d) => d.recipient.role === "parent")?.id ?? delivered[0]!.id;
    const deliveredTo = delivered.map((d) => ({ role: d.recipient.role, name: d.recipient.name, status: "sent" as const }));

    await emitFamilyAudit({
      db,
      request,
      eventType: "LEARNER_ADULT_NOTIFY",
      tenantId: learnerRow.tenantId,
      learnerId,
      resourceId: requestId,
      actor: { userId: claims.sub, role: claims.role },
      details: {
        reason,
        urgency: alertUrgency,
        alertId,
        notificationType: spec.type,
        schoolEnrolled,
        deliveredRoles: deliveredTo.map((d) => d.role),
        undeliveredCount: recipients.length - delivered.length,
      },
    });

    const createdAt = parentCreatedAt as Date | string | null;
    return reply.code(201).send({
      requestId,
      // Explicit acceptance flag: at least one adult's inbox has it.
      accepted: true,
      alertId,
      reason,
      urgency: alertUrgency,
      context: alertContext,
      deliveredTo,
      createdAt:
        createdAt instanceof Date ? createdAt.toISOString() : typeof createdAt === "string" ? createdAt : new Date().toISOString(),
    });
  });
}

/**
 * Writes the alert head (DB-07), idempotent on its request key. Checked
 * against the shared contract first; returns the alert id, or null when it
 * could not be stored.
 */
export async function recordAdultAlert(
  db: any,
  a: { tenantId: string; learnerId: string; requestKey: string; reason: string; urgency: ContractAlertUrgency; context: AdultAlert["context"] },
): Promise<string | null> {
  const issues = adultAlertIssues({
    learnerId: a.learnerId,
    reason: a.reason as AdultAlert["reason"],
    urgency: a.urgency,
    context: a.context,
    safetyCategory: null,
    deliveredTo: [],
  });
  if (issues.length > 0) {
    familyRouteLog.logger.error({ issues }, "adult alert refused by the AdultAlert contract");
    return null;
  }
  try {
    return await withTenantContext(db, a.tenantId, async (tx: any) => {
      const activeEnrollment = tx.select({ one: sql`1` }).from(classroomEnrollments)
        .innerJoin(classrooms, eq(classrooms.id, classroomEnrollments.classroomId))
        .where(and(eq(classroomEnrollments.learnerId, a.learnerId), eq(classrooms.tenantId, a.tenantId), isNull(classroomEnrollments.removedAt)));
      const [learner] = await tx.select({
        schoolId: learners.schoolId, country: learners.country, region: learners.region,
        hasEnrollment: sql<boolean>`exists (${activeEnrollment})`,
      }).from(learners).where(and(eq(learners.id, a.learnerId), eq(learners.tenantId, a.tenantId)));
      if (!learner) return null;
      const serviceContext = learner.schoolId || learner.hasEnrollment || a.context === "school_session"
        ? "school" : a.context === "home" ? "family" : null;
      const jurisdiction = serviceContext === "family" ? normalizeJurisdiction(learner) : null;
      const [row] = await tx
        .insert(learnerAdultAlerts)
        .values({
          tenantId: a.tenantId,
          learnerId: a.learnerId,
          requestKey: a.requestKey,
          reason: a.reason,
          urgency: a.urgency,
          context: a.context,
          safetyCategory: null,
          sourceService: "family-svc",
          serviceContext,
          jurisdiction,
        })
        .onConflictDoNothing({ target: [learnerAdultAlerts.tenantId, learnerAdultAlerts.learnerId, learnerAdultAlerts.requestKey] })
        .returning({ id: learnerAdultAlerts.id, schoolId: learnerAdultAlerts.schoolId });
      if (row) {
        if (row.schoolId) {
          const [school] = await tx.select({ state: schools.state }).from(schools)
            .where(and(eq(schools.id, row.schoolId), eq(schools.tenantId, a.tenantId)));
          const place = schoolJurisdiction(school?.state);
          if (place) await tx.update(learnerAdultAlerts).set({ jurisdiction: place })
            .where(and(eq(learnerAdultAlerts.id, row.id), eq(learnerAdultAlerts.tenantId, a.tenantId)));
        }
        return row.id as string;
      }
      const [existing] = await tx
        .select({ id: learnerAdultAlerts.id })
        .from(learnerAdultAlerts)
        .where(
          and(
            eq(learnerAdultAlerts.tenantId, a.tenantId),
            eq(learnerAdultAlerts.learnerId, a.learnerId),
            eq(learnerAdultAlerts.requestKey, a.requestKey),
          ),
        );
      return (existing?.id as string | undefined) ?? null;
    });
  } catch (err: any) {
    familyRouteLog.logger.error({ err: err?.message }, "adult alert record not written");
    return null;
  }
}

/** One row per adult the alert was meant for: `sent` with its delivery id, or `failed`. */
export async function recordAlertRecipients(
  db: any,
  scope: { tenantId: string; learnerId: string; alertId: string },
  rows: Array<{ recipient: AdultRecipient; deliveryRef: string | null }>,
): Promise<void> {
  if (rows.length === 0) return;
  try {
    await withTenantContext(db, scope.tenantId, async (tx: any) => {
      await tx
        .insert(learnerAdultAlertRecipients)
        .values(
          rows.map((r) => ({
            tenantId: scope.tenantId,
            learnerId: scope.learnerId,
            alertId: scope.alertId,
            role: r.recipient.role,
            userId: r.recipient.userId,
            status: r.deliveryRef ? "sent" : "failed",
            deliveryRef: r.deliveryRef,
          })),
        )
        .onConflictDoNothing();
    });
  } catch (err: any) {
    familyRouteLog.logger.error({ err: err?.message }, "adult alert recipients not written");
  }
}

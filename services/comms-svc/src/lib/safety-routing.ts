/**
 * Who hears a learner safety flag (special-needs D14, task DV13).
 *
 *   abuse_disclosure  never the guardian by default: the person named may be
 *                     a family member. In a school context the school's
 *                     designated reporter; otherwise, and whenever no
 *                     designated reporter is named, AIVO's safety moderator.
 *   suicide/self_harm in a school context the designated reporter, the
 *                     counselor and the parent; at home the parent and the
 *                     safety moderator.
 *   anything else     the guardian, and the moderator for hard flags.
 *
 * The moderator is paged for every hard flag as before, so a school-enrolled
 * learner's flag always reaches a designated reporter or the moderator.
 * Bodies never carry the child's words (speechBuddySafetyMessage).
 */
import { and, eq, inArray, isNull, sql } from "drizzle-orm";

export type SafetyContext = "school" | "home" | "unknown";
export type SafetyRecipientRole = "guardian" | "designated_reporter" | "counselor" | "moderator";

export interface SchoolSafetyContacts {
  context: SafetyContext;
  designatedReporters: string[];
  counselors: string[];
  /** Lower-cased address to the adult's user id, for the alert record (DB-07). */
  userIds?: Record<string, string>;
}

export interface SafetyRoutingInput {
  category: string;
  severity?: string | null;
  guardianAddr: string | null;
  moderatorAddr: string | null;
  contacts: SchoolSafetyContacts;
}

export interface SafetyRouting {
  recipients: Array<{ address: string; role: SafetyRecipientRole }>;
  /** True when a guardian address was supplied and deliberately not used. */
  guardianWithheld: boolean;
  pagesModerator: boolean;
}

const SUICIDE_CATEGORIES = new Set(["self_harm", "suicide", "suicidal_ideation"]);

export function routeSafetyFlag(input: SafetyRoutingInput): SafetyRouting {
  const { category, guardianAddr, moderatorAddr, contacts } = input;
  const recipients: SafetyRouting["recipients"] = [];
  const seen = new Set<string>();
  const add = (address: string | null | undefined, role: SafetyRecipientRole) => {
    if (!address) return;
    const key = address.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    recipients.push({ address, role });
  };
  const school = contacts.context === "school";
  const abuse = category === "abuse_disclosure";
  const suicide = SUICIDE_CATEGORIES.has(category);
  const pagesModerator = input.severity === "hard" || abuse || suicide;

  if (abuse) {
    if (school) contacts.designatedReporters.forEach((a) => add(a, "designated_reporter"));
  } else if (suicide && school) {
    contacts.designatedReporters.forEach((a) => add(a, "designated_reporter"));
    contacts.counselors.forEach((a) => add(a, "counselor"));
    add(guardianAddr, "guardian");
  } else {
    add(guardianAddr, "guardian");
  }
  // The moderator address is added by the caller after these, so a missing
  // or failed moderator page is still queued exactly as before.
  const guardianWithheld = !!guardianAddr && !recipients.some((r) => r.role === "guardian");
  if (!moderatorAddr) return { recipients, guardianWithheld, pagesModerator };
  if (pagesModerator) add(moderatorAddr, "moderator");
  return { recipients, guardianWithheld, pagesModerator };
}

export type SafetyContactResolver = (input: {
  learnerId: string | null;
  tenantId: string | null;
}) => Promise<SchoolSafetyContacts>;

const UNKNOWN: SchoolSafetyContacts = { context: "unknown", designatedReporters: [], counselors: [] };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * School context from the learner's active classroom enrollment. Designated
 * reporters and counselors are the adults the school named in
 * `school_safeguarding_contacts` (DB-08) and has not revoked. A school that
 * has named nobody gets none, so its abuse disclosures reach the safety
 * moderator.
 */
export function dbSafetyContactResolver(db: any): SafetyContactResolver {
  return async ({ learnerId, tenantId }) => {
    if (!learnerId || !UUID_RE.test(learnerId)) return UNKNOWN;
    const { classroomEnrollments, classrooms, schoolSafeguardingContacts, users } = await import("@aivo/db");
    const rooms: Array<{ schoolId: string; tenantId: string }> = await db
      .select({ schoolId: classrooms.schoolId, tenantId: classrooms.tenantId })
      .from(classroomEnrollments)
      .innerJoin(classrooms, eq(classrooms.id, classroomEnrollments.classroomId))
      .where(
        and(
          eq(classroomEnrollments.learnerId, learnerId),
          isNull(classroomEnrollments.removedAt),
          ...(tenantId && UUID_RE.test(tenantId) ? [eq(classrooms.tenantId, tenantId)] : []),
        ),
      );
    if (rooms.length === 0) return { context: "home", designatedReporters: [], counselors: [] };
    const schoolIds = [...new Set(rooms.map((r) => r.schoolId))];
    const named: Array<{ userId: string; role: string; email: string | null }> = await db
      .select({ userId: schoolSafeguardingContacts.userId, role: schoolSafeguardingContacts.role, email: users.email })
      .from(schoolSafeguardingContacts)
      .innerJoin(users, eq(users.id, schoolSafeguardingContacts.userId))
      .where(
        and(
          inArray(schoolSafeguardingContacts.schoolId, schoolIds),
          eq(schoolSafeguardingContacts.tenantId, rooms[0]!.tenantId),
          inArray(schoolSafeguardingContacts.role, ["designated_reporter", "counselor"]),
          isNull(schoolSafeguardingContacts.revokedAt),
        ),
      );
    const userIds: Record<string, string> = {};
    const emailsFor = (role: string) =>
      named
        .filter((n) => n.role === role && !!n.email)
        .map((n) => {
          userIds[n.email!.trim().toLowerCase()] = n.userId;
          return n.email!;
        });
    return {
      context: "school",
      designatedReporters: emailsFor("designated_reporter"),
      counselors: emailsFor("counselor"),
      userIds,
    };
  };
}

const EXCERPT_CATEGORIES = new Set(["suicide", "self_harm", "abuse_disclosure", "distress"]);

const ALERT_ROLE: Record<SafetyRecipientRole, string> = {
  guardian: "parent",
  designated_reporter: "designated_reporter",
  counselor: "counselor",
  moderator: "safety_moderator",
};

/**
 * Records a learner safety flag as a `safety_concern` adult alert (DB-07),
 * idempotent on the flag's correlation id, with one recipient row per adult
 * the routing chose. Stores no child words. Never throws: returns the alert
 * id, or null when there is no learner scope or the write failed.
 */
export async function recordSafetyAlert(
  db: any,
  input: {
    learnerId: string | null;
    tenantId: string | null;
    correlationId: string;
    category: string;
    contacts: SchoolSafetyContacts;
    recipients: Array<{ address: string; role: SafetyRecipientRole; status: "sent" | "queued" | "failed"; messageId?: string | null }>;
    /** The child's words, kept only in the restricted excerpt table (DB-08), never in a message. */
    excerpt?: string | null;
    sourceSurface?: string;
  },
): Promise<string | null> {
  const { learnerId, tenantId } = input;
  if (!learnerId || !tenantId || !UUID_RE.test(learnerId) || !UUID_RE.test(tenantId)) return null;
  const { LEARNER_SAFETY_CATEGORIES, adultAlertIssues, schoolJurisdiction, normalizeJurisdiction } = await import("@aivo/aivo-intelligence-contracts");
  if (!(LEARNER_SAFETY_CATEGORIES as readonly string[]).includes(input.category)) return null;
  const context = input.contacts.context === "school" ? "school_session" : input.contacts.context;
  const issues = adultAlertIssues({
    learnerId,
    reason: "safety_concern",
    urgency: "immediate",
    context,
    safetyCategory: input.category as (typeof LEARNER_SAFETY_CATEGORIES)[number],
    deliveredTo: input.recipients.map((r) => ({ role: ALERT_ROLE[r.role] as never, status: r.status })),
  });
  if (issues.length > 0) return null;
  try {
    const { classroomEnrollments, classrooms, learnerAdultAlerts, learnerAdultAlertRecipients, learners, schools, withTenantContext } = await import("@aivo/db");
    return await withTenantContext(db, tenantId, async (tx: any) => {
      const activeEnrollment = tx.select({ one: sql`1` }).from(classroomEnrollments)
        .innerJoin(classrooms, eq(classrooms.id, classroomEnrollments.classroomId))
        .where(and(eq(classroomEnrollments.learnerId, learnerId), eq(classrooms.tenantId, tenantId), isNull(classroomEnrollments.removedAt)));
      const [learner] = await tx.select({
        schoolId: learners.schoolId, country: learners.country, region: learners.region,
        hasEnrollment: sql<boolean>`exists (${activeEnrollment})`,
      }).from(learners).where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId)));
      if (!learner) return null;
      const serviceContext = learner.schoolId || learner.hasEnrollment || context === "school_session"
        ? "school" : context === "home" ? "family" : null;
      const jurisdiction = serviceContext === "family" ? normalizeJurisdiction(learner) : null;
      const requestKey = `safety:${input.correlationId}`.slice(0, 160);
      const [row] = await tx
        .insert(learnerAdultAlerts)
        .values({
          tenantId,
          learnerId,
          requestKey,
          reason: "safety_concern",
          urgency: "immediate",
          context,
          safetyCategory: input.category,
          sourceService: "comms-svc",
          serviceContext,
          jurisdiction,
        })
        .onConflictDoNothing({ target: [learnerAdultAlerts.tenantId, learnerAdultAlerts.learnerId, learnerAdultAlerts.requestKey] })
        .returning({ id: learnerAdultAlerts.id, schoolId: learnerAdultAlerts.schoolId });
      // A retried flag keeps its first record.
      if (!row) return null;
      if (row.schoolId) {
        const [school] = await tx.select({ state: schools.state }).from(schools)
          .where(and(eq(schools.id, row.schoolId), eq(schools.tenantId, tenantId)));
        const place = schoolJurisdiction(school?.state);
        if (place) await tx.update(learnerAdultAlerts).set({ jurisdiction: place })
          .where(and(eq(learnerAdultAlerts.id, row.id), eq(learnerAdultAlerts.tenantId, tenantId)));
      }
      if (input.recipients.length > 0) {
        await tx
          .insert(learnerAdultAlertRecipients)
          .values(
            input.recipients.map((r) => ({
              tenantId,
              learnerId,
              alertId: row.id,
              role: ALERT_ROLE[r.role],
              userId: r.role === "moderator" || r.role === "guardian" ? null : (input.contacts.userIds?.[r.address.trim().toLowerCase()] ?? null),
              status: r.status,
              deliveryRef: r.messageId ? String(r.messageId).slice(0, 200) : null,
            })),
          )
          .onConflictDoNothing();
      }
      const excerpt = typeof input.excerpt === "string" ? input.excerpt.trim().slice(0, 2000) : "";
      if (excerpt && EXCERPT_CATEGORIES.has(input.category)) {
        const { safetyDisclosureExcerpts } = await import("@aivo/db");
        await tx.insert(safetyDisclosureExcerpts).values({
          tenantId,
          learnerId,
          alertId: row.id,
          safetyCategory: input.category,
          excerpt,
          sourceSurface: (input.sourceSurface ?? "speech_buddy").slice(0, 40),
        });
      }
      return row.id as string;
    });
  } catch {
    return null;
  }
}

let resolverOverride: SafetyContactResolver | null = null;

/** Test seam: replace the contact resolver (null restores the database one). */
export function setSafetyContactResolver(resolver: SafetyContactResolver | null): void {
  resolverOverride = resolver;
}

export async function resolveSafetyContacts(
  db: any,
  input: { learnerId: unknown; tenantId: unknown; context: unknown },
): Promise<SchoolSafetyContacts> {
  const learnerId = typeof input.learnerId === "string" ? input.learnerId : null;
  const tenantId = typeof input.tenantId === "string" ? input.tenantId : null;
  const resolver = resolverOverride ?? dbSafetyContactResolver(db);
  let contacts = UNKNOWN;
  if (learnerId) {
    try {
      contacts = await resolver({ learnerId, tenantId });
    } catch {
      contacts = UNKNOWN;
    }
  }
  // A caller that knows the session is at school says so; it can only add
  // school context, never remove the one the roster shows.
  if (contacts.context !== "school" && input.context === "school") {
    return { ...contacts, context: "school" };
  }
  if (contacts.context === "unknown" && input.context === "home") return { ...contacts, context: "home" };
  return contacts;
}

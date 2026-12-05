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
import { and, eq, inArray, isNull } from "drizzle-orm";

export type SafetyContext = "school" | "home" | "unknown";
export type SafetyRecipientRole = "guardian" | "designated_reporter" | "counselor" | "moderator";

export interface SchoolSafetyContacts {
  context: SafetyContext;
  designatedReporters: string[];
  counselors: string[];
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
 * School context from the learner's active classroom enrollment; counselors
 * are the COUNSELOR-role staff of that school. Named designated reporters
 * need the safeguarding contacts table (DB-08); until it exists none are
 * returned, so school abuse disclosures reach the safety moderator.
 */
export function dbSafetyContactResolver(db: any): SafetyContactResolver {
  return async ({ learnerId, tenantId }) => {
    if (!learnerId || !UUID_RE.test(learnerId)) return UNKNOWN;
    const { classroomEnrollments, classrooms, users } = await import("@aivo/db");
    const rooms: Array<{ schoolId: string }> = await db
      .select({ schoolId: classrooms.schoolId })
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
    const counselorRows: Array<{ email: string | null }> = await db
      .select({ email: users.email })
      .from(users)
      .where(and(inArray(users.schoolId, schoolIds), eq(users.role, "COUNSELOR")));
    return {
      context: "school",
      designatedReporters: [],
      counselors: counselorRows.map((r) => r.email).filter((e): e is string => !!e),
    };
  };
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

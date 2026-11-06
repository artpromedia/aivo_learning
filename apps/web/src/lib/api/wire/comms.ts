/**
 * comms-svc ↔ frontend shape reconciliation (M4).
 * Shapes read from services/comms-svc/src/routes/{messages,notifications}.ts.
 * Display-only fields the service doesn't carry (avatar initials/colour, notification `kind`) are
 * derived here; the fixture fallback covers any runtime mismatch.
 */
import type {
  Conversation,
  ConversationAccess,
  ConversationParticipant,
  ConversationParticipantRole,
  Message,
  Notification,
  NotificationDestination,
} from "@/lib/contracts/types";

const COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];
function initialsOf(s: string): string {
  const parts = s.trim().split(/\s+/).slice(0, 2);
  return (parts.map((p) => p[0]).join("") || "?").toUpperCase();
}
function colorOf(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

/**
 * One thread member as comms-svc returns it (`participants[]` on the threads
 * list and the thread read). `displayName` is `users.name` and `role` is
 * `users.role`, resolved inside the thread's tenant — null when the member's
 * user row is outside it. `self` is the JWT subject. The service never puts
 * an email or phone here.
 */
export interface ThreadParticipantWire {
  id: string;
  displayName: string | null;
  role: string | null;
  self: boolean;
  /**
   * C02 — the member's FROZEN seat as comms-svc stores it: "ended" once the
   * service recorded that their authority over the thread's learner ended,
   * with the reason it proved — presented as it stood at the READER's own
   * boundary when the reader's access is not current. Absent from a service
   * that predates it.
   */
  accessState?: "current" | "ended";
  accessEndedAt?: string | null;
  accessEndedReason?: string | null;
}

/**
 * C02 — the READER's access to a thread, on every thread-scoped response.
 * `state` is current | suspended | pending | ended; `reason` is null while
 * current, `access_suspended` while paused, `access_pending` while the
 * ledger holds an unanswered invitation for the reader's relationship kind,
 * and access_revoked | access_expired | access_absent once ended (absent =
 * no relationship row at all; refused and re-evaluated on every request,
 * never recorded, so `endedAt` is null). `endedAt` is when the reader's
 * AUTHORITY ended (the proven cutoff), never when the service recorded it.
 * `visibleThrough` is the immutable cutoff (nothing
 * created after it is ever returned to this reader); null while current, or
 * — with `historyWithheld` true — when no trustworthy cutoff exists and the
 * service returns no history at all. The list/detail payloads are ALREADY
 * bounded by the service; this object only says so, for the UI states the
 * design slice renders.
 */
export interface ThreadAccessWire {
  state: "current" | "suspended" | "pending" | "ended";
  reason: string | null;
  endedAt: string | null;
  visibleThrough: string | null;
  historyWithheld: boolean;
}

export interface ThreadsWire {
  threads: {
    id: string;
    subject: string;
    /** The learner the thread is about, when it is about one (GL-F07). */
    learnerId: string | null;
    lastMessageAt: string | null;
    unread: number;
    /** D03 §1 — the members, named. Absent only from a service that predates it. */
    participants?: ThreadParticipantWire[];
    lastMessage: { body: string } | null;
    /** C02 — the reader's access to this thread. Absent from a service that predates it. */
    access?: ThreadAccessWire;
  }[];
}

/**
 * `users.role` → the label key the inbox can translate. Anything school- or
 * platform-side (`SCHOOL_ADMIN`, `SPED_LEAD`, `DISTRICT_ADMIN`, …) reads as
 * `staff`; a missing role stays null rather than becoming one.
 */
function participantRole(role: string | null): ConversationParticipantRole | null {
  switch (role) {
    case null:
      return null;
    case "PARENT":
      return "parent";
    case "TEACHER":
      return "teacher";
    case "THERAPIST":
      return "therapist";
    case "CAREGIVER":
      return "caregiver";
    case "LEARNER":
      return "learner";
    default:
      return "staff";
  }
}

function adaptParticipant(p: ThreadParticipantWire): ConversationParticipant {
  return {
    id: p.id,
    displayName: p.displayName ?? null,
    role: participantRole(p.role ?? null),
    self: p.self === true,
  };
}

export function adaptConversations(w: ThreadsWire): Conversation[] {
  return (w.threads ?? []).map((t) => ({
    id: t.id,
    name: t.subject ?? "Conversation",
    initials: initialsOf(t.subject ?? "?"),
    avatarColor: colorOf(t.id),
    preview: t.lastMessage?.body ?? "",
    lastAt: t.lastMessageAt ?? "",
    unread: t.unread ?? 0,
    archived: false,
    // GL-F07: the service sends this; dropping it is what forced callers to
    // guess a destination.
    learnerId: t.learnerId ?? null,
    // D03 §1: the members, as the service named them. A payload without the
    // field yields an empty list — the inbox then shows no participant line
    // rather than a guessed one.
    participants: (t.participants ?? []).map(adaptParticipant),
    // C02: carried verbatim when the service sends it; a payload without it
    // (an older service) yields no access object, and the view treats the
    // thread as it always did.
    ...(t.access ? { access: adaptAccess(t.access) } : {}),
  }));
}

function adaptAccess(a: ThreadAccessWire): ConversationAccess {
  return {
    state: a.state,
    reason: a.reason ?? null,
    endedAt: a.endedAt ?? null,
    visibleThrough: a.visibleThrough ?? null,
    historyWithheld: a.historyWithheld === true,
  };
}

export interface MessagesWire {
  threadId: string;
  messages: { id: string; senderUserId: string; body: string; createdAt: string; mine: boolean }[];
  /** C02 — the reader's access to this thread (see `ThreadAccessWire`). */
  access?: ThreadAccessWire;
}
export function adaptMessages(w: MessagesWire): Message[] {
  return (w.messages ?? []).map((m) => ({
    id: m.id,
    conversationId: w.threadId,
    authorId: m.senderUserId,
    mine: m.mine,
    body: m.body,
    sentAt: m.createdAt,
  }));
}

/**
 * The thread read WITH the reader's access (D01 §2, verifier F2): comms-svc
 * puts `access` on `GET …/:threadId/messages` too (`routes/messages.ts`), and
 * `adaptMessages` — kept as it is for every other caller — drops it. The
 * messaging surfaces read this shape instead, so a seat that ended between
 * the list read and the thread open closes the composer from the thread's
 * own statement rather than from the next refused send. `access` is null for
 * a payload that predates the field (nothing is then claimed).
 */
export interface ThreadRead {
  messages: Message[];
  access: ConversationAccess | null;
}
export function adaptThread(w: MessagesWire): ThreadRead {
  return { messages: adaptMessages(w), access: w.access ? adaptAccess(w.access) : null };
}

export interface NotificationsWire {
  items: {
    id: string;
    title: string;
    body?: string | null;
    readAt: string | null;
    createdAt: string;
    learnerId?: string | null;
    category?: string | null;
    template?: string | null;
    /** Localizable parameters for rows whose template the client recognizes
     *  (grade_rollover: learnerName, fromGrade, toGrade, schoolYear). */
    params?: Record<string, string> | null;
    destination?: NotificationDestination | null;
  }[];
  unreadCount: number;
}

/**
 * `kind` drives the row's icon only, and is derived from the row's stored
 * category/template — never from the title text. An unknown category is
 * "system": an honest generic icon beats a confident wrong one.
 */
const NOTIFICATION_KIND_BY_CATEGORY: Record<string, Notification["kind"]> = {
  messages: "message",
  message: "message",
  reports: "report",
  report: "report",
  digest: "report",
  sessions: "session",
  session: "session",
  recommendations: "recommendation",
  recommendation: "recommendation",
};

/** A destination the client can trust: the right version and a known shape. */
function adaptDestination(d: NotificationDestination | null | undefined): NotificationDestination {
  if (!d || d.v !== 1 || typeof d.kind !== "string") {
    // An absent or future-versioned destination is informational, never a
    // guess — an older client must not invent navigation from metadata it
    // does not understand.
    return { v: 1, kind: "none", path: null, learnerId: null, resourceId: null, reason: "unresolved" };
  }
  if (d.kind === "none" || typeof d.path !== "string" || !d.path.startsWith("/") || d.path.startsWith("//")) {
    return {
      v: 1,
      kind: "none",
      path: null,
      learnerId: d.learnerId ?? null,
      resourceId: null,
      reason: d.reason ?? (d.kind === "none" ? "unresolved" : "foreign"),
    };
  }
  return {
    v: 1,
    kind: d.kind,
    path: d.path,
    learnerId: d.learnerId ?? null,
    resourceId: d.resourceId ?? null,
  };
}

export function adaptNotifications(w: NotificationsWire): Notification[] {
  return (w.items ?? []).map((n) => ({
    id: n.id,
    kind: NOTIFICATION_KIND_BY_CATEGORY[n.category ?? ""] ?? "system",
    text: n.title ?? n.body ?? "",
    at: n.createdAt,
    read: n.readAt != null,
    destination: adaptDestination(n.destination),
    learnerId: n.learnerId ?? null,
    category: n.category ?? null,
    template: n.template ?? null,
    params: n.params && typeof n.params === "object" ? n.params : null,
  }));
}

/**
 * comms-svc ↔ frontend shape reconciliation (M4).
 * Shapes read from services/comms-svc/src/routes/{messages,notifications}.ts.
 * Display-only fields the service doesn't carry (avatar initials/colour, notification `kind`) are
 * derived here; the fixture fallback covers any runtime mismatch.
 */
import type {
  Conversation,
  ConversationParticipant,
  ConversationParticipantRole,
  Message,
  Notification,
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
  }));
}

export interface MessagesWire {
  threadId: string;
  messages: { id: string; senderUserId: string; body: string; createdAt: string; mine: boolean }[];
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

export interface NotificationsWire {
  items: { id: string; title: string; body?: string | null; readAt: string | null; createdAt: string }[];
  unreadCount: number;
}
export function adaptNotifications(w: NotificationsWire): Notification[] {
  return (w.items ?? []).map((n) => ({
    id: n.id,
    kind: "message",
    text: n.title ?? n.body ?? "",
    at: n.createdAt,
    read: n.readAt != null,
  }));
}

/**
 * comms-svc ↔ frontend shape reconciliation (M4).
 * Shapes read from services/comms-svc/src/routes/{messages,notifications}.ts.
 * Display-only fields the service doesn't carry (avatar initials/colour, notification `kind`) are
 * derived here; the fixture fallback covers any runtime mismatch.
 */
import type { Conversation, Message, Notification } from "@/lib/contracts/types";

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

export interface ThreadsWire {
  threads: {
    id: string;
    subject: string;
    /** The learner the thread is about, when it is about one (GL-F07). */
    learnerId: string | null;
    lastMessageAt: string | null;
    unread: number;
    lastMessage: { body: string } | null;
  }[];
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

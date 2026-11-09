/**
 * Live counts behind the navigation badges.
 *
 * The nav registry has always declared a `badgeSource` per destination
 * ("messages.unread", "iep.tasks", …) and the native shells never rendered one:
 * a parent with four unread messages and a pending IEP task saw an ordinary tab
 * bar and only found out by opening each destination. This provider is the
 * missing half.
 *
 * Two rules shape it, both from the registry's own comment — *a badge never
 * renders from a guess*:
 *
 *   1. A count is shown ONLY when the server returned it. A failed read leaves
 *      the badge absent, never zero and never a stale number: "no badge" means
 *      "nothing to tell you", and inventing a 0 from a 500 would say exactly
 *      that when it isn't known.
 *   2. Every count is the SERVER's assertion, never the device's reading of a
 *      list. `attention.count` and `notes.due` were dark for exactly this
 *      reason — the registry declared them and no endpoint returned them, so
 *      the only way to fill them would have been to derive an "overdue" state
 *      on the phone. They are now backed by real family-svc endpoints that
 *      apply rules the service already owns (the roster's `flag`; a session
 *      whose date has passed with an empty notes column), so the app renders
 *      what the service says and nothing more.
 *
 * Counts refresh on mount and on every foreground transition, and are cleared
 * on sign-out / role switch so one session's numbers never outlive it.
 */
import * as React from "react";
import { AppState as RNAppState } from "react-native";
import type { BadgeSource } from "@aivo/nav-registry";
import { api } from "@mobile/shared";
import type { Conversation, Notification } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";

/** Counts we have a real server number for. Absent key = unknown, not zero. */
export type BadgeCounts = Partial<Record<BadgeSource, number>>;

const Ctx = React.createContext<BadgeCounts>({});

/** Sources with no server-side counter. Empty — every source the registry
 *  declares is now backed by an endpoint. Kept (rather than deleted) so a
 *  newly declared source with no counter has an explicit place to be listed
 *  instead of silently rendering nothing. */
export const UNSOURCED_BADGES: readonly BadgeSource[] = [];

export function NavBadgeProvider({ children }: { children: React.ReactNode }) {
  const { authRole, currentUser } = useApp();
  const [counts, setCounts] = React.useState<BadgeCounts>({});
  const userKey = `${currentUser?.userId ?? ""}:${authRole ?? ""}`;

  React.useEffect(() => {
    // New session or role → drop the previous session's numbers immediately.
    setCounts({});
    if (!authRole || !currentUser) return;

    let alive = true;
    const load = async () => {
      // Role-scoped: a parent has no attention count and a teacher has no
      // brain-task inbox. Fetching them anyway would be a guaranteed 403 per
      // foreground and would tell the server the client does not know its own
      // role.
      const wantsTasks = authRole === "parent" || authRole === "caregiver";
      const [threads, notifications, tasks, attention, notesDue] = await Promise.all([
        api.listConversations().catch(() => null),
        api.listNotifications().catch(() => null),
        wantsTasks ? api.listBrainTasks("active").catch(() => null) : Promise.resolve(null),
        authRole === "teacher" ? api.getTeacherAttentionCount().catch(() => null) : Promise.resolve(null),
        authRole === "therapist" ? api.getTherapistNotesDueCount().catch(() => null) : Promise.resolve(null),
      ]);
      if (!alive) return;
      const next: BadgeCounts = {};
      if (threads?.status === "success" && Array.isArray(threads.data)) {
        next["messages.unread"] = (threads.data as Conversation[]).reduce(
          (sum, c) => sum + (Number.isFinite(c.unread) ? c.unread : 0),
          0,
        );
      }
      if (notifications?.status === "success" && Array.isArray(notifications.data)) {
        next["notifications.unread"] = (notifications.data as Notification[]).filter((n) => !n.read).length;
      }
      if (tasks?.status === "success" && tasks.data && typeof tasks.data.unreadCount === "number") {
        next["iep.tasks"] = tasks.data.unreadCount;
      }
      if (attention?.status === "success" && typeof attention.data?.count === "number") {
        next["attention.count"] = attention.data.count;
      }
      if (notesDue?.status === "success" && typeof notesDue.data?.count === "number") {
        next["notes.due"] = notesDue.data.count;
      }
      setCounts(next);
    };

    void load();
    const sub = RNAppState.addEventListener("change", (state) => {
      if (state === "active") void load();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [userKey, authRole, currentUser]);

  return <Ctx.Provider value={counts}>{children}</Ctx.Provider>;
}

/**
 * The count for a destination's badge, or null when there is nothing to show.
 *
 * Null covers all three honest cases — the destination declares no source, the
 * source has no server counter, and the read failed — so callers render a badge
 * only when a real, non-zero number came back.
 */
export function useNavBadge(source: BadgeSource | undefined): number | null {
  const counts = React.useContext(Ctx);
  if (!source) return null;
  const value = counts[source];
  if (typeof value !== "number" || value <= 0) return null;
  return value;
}

"use client";

import * as React from "react";
import { badgeCount } from "@aivo/identity-display";
import { webDestinations, type BadgeSource, type NavRole } from "@aivo/nav-registry";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { Conversation, Notification, Result } from "@/lib/contracts/types";

/**
 * Real unread counts for the navigation badges.
 *
 * Only sources with a live server read are wired: messages come from
 * `listConversations`, notifications from `listNotifications`. A destination
 * whose badge source has no backing read yet (iep.tasks, attention.count,
 * notes.due) renders NO badge — an invented number on a navigation item is a
 * lie the user acts on.
 *
 * The reads are issued only for the roles whose registry entries actually
 * declare that source, so a learner shell (no badges at all) fires none.
 */
export function useNavBadges(role: NavRole): (source: BadgeSource | undefined) => string | null {
  const needed = React.useMemo(() => {
    const sources = new Set<BadgeSource>();
    for (const destination of webDestinations(role)) {
      if (destination.badgeSource) sources.add(destination.badgeSource);
    }
    return sources;
  }, [role]);

  const wantsMessages = needed.has("messages.unread");
  const wantsNotifications = needed.has("notifications.unread");

  const conversations = useResult<Conversation[]>(
    () => (wantsMessages ? api.listConversations() : resolveEmpty<Conversation[]>([])),
    [wantsMessages],
  );
  const notifications = useResult<Notification[]>(
    () => (wantsNotifications ? api.listNotifications() : resolveEmpty<Notification[]>([])),
    [wantsNotifications],
  );

  const unreadMessages = (conversations.data ?? []).reduce((n, c) => n + (c.unread ?? 0), 0);
  const unreadNotifications = (notifications.data ?? []).filter((n) => !n.read).length;

  return React.useCallback(
    (source: BadgeSource | undefined) => {
      switch (source) {
        case "messages.unread":
          return badgeCount(unreadMessages);
        case "notifications.unread":
          return badgeCount(unreadNotifications);
        default:
          return null;
      }
    },
    [unreadMessages, unreadNotifications],
  );
}

const resolveEmpty = <T,>(data: T): Promise<Result<T>> =>
  Promise.resolve({ status: "success" as const, data });

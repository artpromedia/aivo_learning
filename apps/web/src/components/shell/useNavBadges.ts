"use client";

import * as React from "react";
import { badgeCount } from "@aivo/identity-display";
import type { BadgeSource } from "@aivo/nav-registry";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";

/**
 * Real unread counts for the navigation badges.
 *
 * Only sources with a live server read are wired: messages come from
 * `listConversations`, notifications from `listNotifications`. A destination
 * whose badge source has no backing read yet (iep.tasks, attention.count,
 * notes.due) renders NO badge — an invented number on a navigation item is a
 * lie the user acts on.
 */
export function useNavBadges(): (source: BadgeSource | undefined) => string | null {
  const conversations = useResult(() => api.listConversations(), []);
  const notifications = useResult(() => api.listNotifications(), []);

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

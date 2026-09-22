"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { ConversationParticipant } from "@/lib/contracts/types";
import { participantsLine } from "@/lib/messaging/participantsLine";

/**
 * next-intl binding of the shared `participantsLine` (D01 §2): the "With: …"
 * recipients line the parent inbox and the role inboxes render above the
 * composer, so the recipient stays explicit in every access state. Null when
 * there is nobody to name, so no line is rendered at all.
 */
export function useParticipantsLine(): (participants: readonly ConversationParticipant[]) => string | null {
  const t = useTranslations("parent.messages");
  return React.useCallback(
    (participants: readonly ConversationParticipant[]) => participantsLine(participants, t),
    [t],
  );
}

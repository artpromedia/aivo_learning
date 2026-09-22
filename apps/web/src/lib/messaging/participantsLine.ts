/**
 * "With: Ms. Rivera (teacher) · Dr. Okafor (therapist)" — the thread's OTHER
 * members, from `Conversation.participants` (D01 §2: the recipient stays
 * explicit in every state; D03 §1: the members are always visible).
 *
 * One pure function for every messaging surface — the parent inbox, the role
 * inboxes (`shell/RoleMessages`) and the Expo screen — so the recipients are
 * named with the same words on each. Dependency-free on purpose: the mobile
 * app resolves the shared web sources through its own i18n shim, so the
 * translator is passed in rather than imported; both platforms hand in a `t`
 * scoped to the `parent.messages` namespace.
 *
 * Rules (the same ones the parent inbox has always applied):
 *   - the reader (`self`) is not someone they are talking to, so is left out;
 *   - a member the service could not name (`displayName: null`) is left out
 *     rather than shown as an id — never invented;
 *   - a role the service did not send gets no parenthetical;
 *   - null when nobody is left to name, so the caller renders no line at all
 *     rather than a "With:" prefix over nothing.
 */

export interface ParticipantLike {
  displayName: string | null;
  role: string | null;
  self: boolean;
}

/** A translator scoped to `parent.messages`, as next-intl and the mobile shim both provide. */
export type ParticipantsTranslate = (key: string, vals?: Record<string, string>) => string;

export function participantsLine(
  participants: readonly ParticipantLike[] | null | undefined,
  t: ParticipantsTranslate,
): string | null {
  const names = (participants ?? [])
    .filter((p) => !p.self && p.displayName)
    .map((p) =>
      p.role
        ? t("participants.entry", { name: p.displayName as string, role: t(`participants.roles.${p.role}`) })
        : (p.displayName as string),
    );
  return names.length > 0 ? t("participants.list", { list: names.join(" · ") }) : null;
}

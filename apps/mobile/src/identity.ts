import { initialsFrom, shortNameFrom, badgeCount, displayName } from "@aivo/identity-display";
import { ROLE_AVATAR_BG } from "@mobile/theme";
import type { AuthUser } from "@mobile/auth";

export { initialsFrom, shortNameFrom, badgeCount, displayName };

export interface ShellIdentity {
  /** The signed-in person's real name, or null while it is still resolving. */
  name: string | null;
  /** Initials generated from that name — empty when there is no name yet. */
  initials: string;
  /** Avatar background for the role (colour only; the letters are the user's). */
  background: string;
}

/**
 * Who to show in the navigation chrome.
 *
 * theme.ts used to export a ROLE_AVATAR table — "SH" for every parent, "MA"
 * for every teacher, "GL" for every caregiver, "DR" for every therapist — and
 * the tab header, the rail and the More sheet all rendered it. Every user saw
 * the design's sample cast wearing their account. This reads the authenticated
 * user instead, and when the name has not arrived yet it returns null so the
 * caller can render a neutral avatar rather than inventing a person.
 */
export function shellIdentity(user: AuthUser | null, role: string): ShellIdentity {
  const name = displayName(user?.name, user?.firstName);
  return {
    name,
    initials: initialsFrom(name),
    background: ROLE_AVATAR_BG[role] ?? ROLE_AVATAR_BG.parent,
  };
}

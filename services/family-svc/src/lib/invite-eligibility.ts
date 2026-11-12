/**
 * When an invitation may be seated without the invitee doing anything.
 *
 * Shared by every family-svc invitation that looks the invited address up
 * (routes/collaboration.ts, routes/learner-team.ts).
 */

/** An account that already exists for an invited address. */
export interface ExistingInvitee {
  id: string;
  role: string | null;
  emailVerified: boolean | null;
}

/** The account role each invitation is for. */
export const ACCOUNT_ROLE_FOR_INVITE: Readonly<Record<string, string>> = {
  parent: "PARENT",
  caregiver: "CAREGIVER",
  teacher: "TEACHER",
  therapist: "THERAPIST",
};

/**
 * Whether an invitation may be seated ACCEPTED at once — with no accept link
 * and no action by the invitee — because an account already exists for the
 * invited address.
 *
 * It used to be "any account with that email". That silently accepted a
 * teacher invitation for a PARENT (or a LEARNER) account, seated an
 * unverified address, and — for a co-parent invitation — granted a seat on a
 * family to whatever account held the address. Only an account that has
 * VERIFIED the address AND already holds the invited role is seated at once.
 * Every other existing account gets the ordinary invitation: a single-use
 * link with an expiry, accepted (or declined) by the invitee themself.
 */
export function mayAutoAcceptInvite(
  existing: ExistingInvitee | null,
  invitedRole: string,
): existing is ExistingInvitee {
  if (!existing || existing.emailVerified !== true) return false;
  const required = ACCOUNT_ROLE_FOR_INVITE[invitedRole];
  return required != null && String(existing.role ?? "").toUpperCase() === required;
}

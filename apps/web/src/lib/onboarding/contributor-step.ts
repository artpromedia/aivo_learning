/**
 * Onboarding contributor step (board 1c) — pure form model.
 *
 * Policy invariants (design docs 02/06, PRODUCT-SPEC):
 *   • Default is NOTHING extra required — "just you is enough". The continue
 *     button is therefore ALWAYS policy-valid with zero selections.
 *   • Suggestion cards and invite forms are NEVER pre-toggled to required —
 *     requiring another adult's input is an explicit parent decision. The one
 *     exception is the GUARDIAN role ("parent"): a co-parent's own parent
 *     assessment defaults to required, because a guardian is an equal-standing
 *     contributor, not an optional helper.
 *   • Every submission goes through the invite+require saga endpoint
 *     (POST /api/parent/learners/:id/baseline-contributors) with an explicit
 *     required flag and optional due date — the exact wire shape lives here
 *     so it is unit-testable against the BFF contract.
 */

export type ContributorRole = "parent" | "teacher" | "caregiver" | "therapist";

/** Role-card order is fixed by the design: guardian, teacher, caregiver, therapist. */
export const CONTRIBUTOR_ROLES: readonly ContributorRole[] = ["parent", "teacher", "caregiver", "therapist"];

/** Therapy disciplines offered by the role picker (discipline anchors the requirement). */
export const THERAPIST_DISCIPLINES = ["speech", "occupational", "physical", "behavioral"] as const;

/** Guardian relationship sub-types offered by the role picker (family-svc invite metadata). */
export const PARENT_RELATIONSHIPS = ["parent", "legal_guardian", "step_parent", "grandparent"] as const;

export interface ContributorInviteForm {
  role: ContributorRole;
  email: string;
  /** Defaults to true ONLY for the guardian role — every other role requires an explicit choice. */
  required: boolean;
  /** Optional due date (ISO date) — null means no deadline. */
  dueAt: string | null;
  /** Therapist-only. */
  discipline: string | null;
  /** Guardian-only relationship sub-type (parent | legal_guardian | step_parent | grandparent). */
  relationship: string | null;
}

/** The one legal starting state: nothing pre-selected; required only for a guardian. */
export function emptyInviteForm(role: ContributorRole = "teacher"): ContributorInviteForm {
  return { role, email: "", required: role === "parent", dueAt: null, discipline: null, relationship: null };
}

/** A suggestion card for an already-accepted care-team member. */
export interface ContributorSuggestion {
  memberId: string;
  name: string;
  role: ContributorRole;
  email: string | null;
  /** Selection starts false — never pre-toggled. */
  selected: boolean;
  /** Required starts false — never pre-toggled. */
  required: boolean;
  dueAt: string | null;
}

export function suggestionFromMember(member: {
  id: string;
  name: string;
  teamRole: string;
  email?: string | null;
}): ContributorSuggestion | null {
  if (!CONTRIBUTOR_ROLES.includes(member.teamRole as ContributorRole)) return null;
  return {
    memberId: member.id,
    name: member.name,
    role: member.teamRole as ContributorRole,
    email: member.email ?? null,
    selected: false,
    required: false,
    dueAt: null,
  };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidInviteEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

/** Wire payload for POST .../baseline-contributors (the invite+require saga). */
export interface ContributorSagaPayload {
  role: ContributorRole;
  email: string;
  required: boolean;
  dueAt?: string;
  discipline?: string;
  relationship?: string;
}

/**
 * Build the exact saga call body. Absent optionals are OMITTED (not null) so
 * the BFF's schema treats them as unset; `required` is ALWAYS explicit.
 */
export function buildSagaPayload(input: {
  role: ContributorRole;
  email: string;
  required: boolean;
  dueAt?: string | null;
  discipline?: string | null;
  relationship?: string | null;
}): ContributorSagaPayload {
  const payload: ContributorSagaPayload = {
    role: input.role,
    email: input.email.trim(),
    required: input.required === true,
  };
  if (input.dueAt) payload.dueAt = input.dueAt;
  if (input.role === "therapist" && input.discipline) payload.discipline = input.discipline;
  if (input.role === "parent" && input.relationship) payload.relationship = input.relationship;
  return payload;
}

/**
 * Continue gating: the step is policy-valid BY DEFAULT (zero selections =
 * "just you is enough"). It only blocks while a selected suggestion or a
 * partially-filled invite would be silently dropped.
 */
export function canContinue(state: {
  pendingInviteEmail: string;
  selectedSuggestions: number;
  sending: boolean;
}): boolean {
  if (state.sending) return false;
  // A half-typed email would be silently lost — either clear it or send it.
  if (state.pendingInviteEmail.trim().length > 0) return false;
  // Selected-but-unsent suggestions are handled by the page (sent on continue).
  return true;
}

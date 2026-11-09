/**
 * Journey role identity (design_handoff_family_journey — hub "System decisions
 * §1", handoff/02-COMPONENT-INVENTORY.md #1 RoleBadge).
 *
 * SIX roles, each rendered as glyph + label + colour — NEVER colour alone.
 * The point of this module is that "other parent or guardian" is structurally
 * a `parent`, not a caregiver: the server-side contributor role vocabulary is
 * mapped here once, so no surface can quietly file a co-parent under the
 * caregiver wash again.
 *
 * PURE data + pure functions. Shared verbatim by apps/web and apps/mobile
 * (which aliases `@/*` to apps/web/src/*), so web and native cannot disagree
 * about what a role looks like or which server role maps to it.
 */

export const JOURNEY_ROLES = ["parent", "teacher", "caregiver", "therapist", "learner", "school"] as const;
export type JourneyRole = (typeof JOURNEY_ROLES)[number];

/**
 * Role glyph. Decorative: every renderer marks it aria-hidden and puts the
 * localized role word beside it (an assistive-tech user must never have to
 * decode "✚").
 */
export const ROLE_GLYPH: Record<JourneyRole, string> = {
  parent: "⬤",
  teacher: "◆",
  caregiver: "✦",
  therapist: "✚",
  learner: "★",
  school: "▣",
};

/**
 * Tailwind class trio per role, bound to the --journey-role-* custom
 * properties (packages/design-tokens/tokens.json `journey`). Kept as literal
 * strings, never interpolated, so Tailwind's content scanner sees them.
 */
export const ROLE_CHIP_CLASS: Record<JourneyRole, string> = {
  parent: "bg-journey-role-parent-bg text-journey-role-parent-fg border-journey-role-parent-border",
  teacher: "bg-journey-role-teacher-bg text-journey-role-teacher-fg border-journey-role-teacher-border",
  caregiver: "bg-journey-role-caregiver-bg text-journey-role-caregiver-fg border-journey-role-caregiver-border",
  therapist: "bg-journey-role-therapist-bg text-journey-role-therapist-fg border-journey-role-therapist-border",
  learner: "bg-journey-role-learner-bg text-journey-role-learner-fg border-journey-role-learner-border",
  school: "bg-journey-role-school-bg text-journey-role-school-fg border-journey-role-school-border",
};

/** 4px accent rule down the left edge of a ContributorCard (inventory #23). */
export const ROLE_ACCENT_CLASS: Record<JourneyRole, string> = {
  parent: "border-journey-role-parent-accent",
  teacher: "border-journey-role-teacher-accent",
  caregiver: "border-journey-role-caregiver-accent",
  therapist: "border-journey-role-therapist-accent",
  learner: "border-journey-role-learner-accent",
  school: "border-journey-role-school-accent",
};

/**
 * Server contributor/member role → journey role.
 *
 * The left-hand side is the union of every role string the family and
 * assessment services actually emit (family-svc relationship roles,
 * assessment-svc contributor roles, readiness member roles). Anything
 * unrecognised returns null — the caller then renders the member WITHOUT a
 * role chip rather than guessing, because a wrong role chip is a privacy
 * claim ("this person sees the guardian view") that we have no right to make.
 */
const ROLE_ALIASES: Record<string, JourneyRole> = {
  // guardians — every spelling the platform has used for "the other parent"
  parent: "parent",
  primary_parent: "parent",
  co_parent: "parent",
  coparent: "parent",
  guardian: "parent",
  legal_guardian: "parent",
  step_parent: "parent",
  grandparent: "parent",
  // school-side instructional staff
  teacher: "teacher",
  educator: "teacher",
  case_manager: "teacher",
  sped_teacher: "teacher",
  // non-clinical household support
  caregiver: "caregiver",
  babysitter: "caregiver",
  family_friend: "caregiver",
  // clinicians (discipline is a separate axis — see disciplineLabelKey)
  therapist: "therapist",
  clinician: "therapist",
  speech: "therapist",
  slp: "therapist",
  occupational: "therapist",
  ot: "therapist",
  physical: "therapist",
  pt: "therapist",
  behavioral: "therapist",
  counselor: "therapist",
  counsellor: "therapist",
  psychologist: "therapist",
  // the child
  learner: "learner",
  student: "learner",
  child: "learner",
  // people who make school-governed decisions
  school: "school",
  school_admin: "school",
  district_admin: "school",
  sped_admin: "school",
  administrator: "school",
  admin: "school",
};

export function journeyRoleFor(serverRole: string | null | undefined): JourneyRole | null {
  if (!serverRole) return null;
  return ROLE_ALIASES[serverRole.trim().toLowerCase()] ?? null;
}

/**
 * True when the role is a guardian-equivalent. Used by the contributor
 * surfaces to keep guardians in the guardian group and OUT of the caregiver
 * group — the single structural rule Station 1's acceptance criteria call out
 * ("Devon appears as ⬤ guardian, structurally never grouped with caregivers").
 */
export function isGuardianRole(serverRole: string | null | undefined): boolean {
  return journeyRoleFor(serverRole) === "parent";
}

/** Therapy disciplines the invite drawer offers; anchors the requirement. */
export const THERAPY_DISCIPLINES = ["speech", "occupational", "behavioral", "counseling", "other"] as const;
export type TherapyDiscipline = (typeof THERAPY_DISCIPLINES)[number];

/** i18n leaf for a discipline — snake_case never interpolates into catalog keys. */
const DISCIPLINE_KEYS: Record<string, string> = {
  speech: "speech",
  slp: "speech",
  "speech-language": "speech",
  speech_language: "speech",
  occupational: "occupational",
  ot: "occupational",
  physical: "physical",
  pt: "physical",
  behavioral: "behavioral",
  counseling: "counseling",
  counselling: "counseling",
  other: "other",
};

export function disciplineLabelKey(discipline: string | null | undefined): string | null {
  if (!discipline) return null;
  return DISCIPLINE_KEYS[discipline.trim().toLowerCase()] ?? "other";
}

/**
 * Guardian relationship sub-types the invite drawer offers. All four launch
 * the SAME parent instrument and all four are `parent` for role purposes —
 * the sub-type is relationship metadata, never a different permission tier.
 */
export const GUARDIAN_RELATIONSHIPS = ["parent", "legal_guardian", "step_parent", "grandparent"] as const;
export type GuardianRelationship = (typeof GUARDIAN_RELATIONSHIPS)[number];

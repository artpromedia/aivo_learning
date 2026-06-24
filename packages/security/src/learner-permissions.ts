/**
 * Learner-scoped permission catalogue (docs/caregiver-therapist/04-permissions-and-policy.md).
 *
 * These are NOT the same shape as the global `Permission` enum in
 * `./permissions.ts`. Global permissions answer "what can this role do at the
 * platform/tenant level"; learner-scoped permissions answer "what can this
 * user do on this learner's data under this relationship". They compose:
 * the global permission must allow the action class at all, and a
 * learner-scoped grant must include the specific key for this learner.
 *
 * The catalogue is the single source of truth referenced by:
 *  - the policy resolver in family-svc (`src/lib/policy.ts`)
 *  - the preset builder used by the parent invite UI
 *  - the contract types in `apps/web/src/lib/contracts/learner-permissions.ts`
 *  - the test matrix in `docs/caregiver-therapist/14-tests.md`
 */

export type SensitiveCategory =
  | "clinical"
  | "health"
  | "iep_record"
  | "education_record"
  | "legal_consent";

export type RelationshipKind =
  | "caregiver"
  | "district_therapist"
  | "parent_invited_therapist"
  | "district_teacher"
  | "parent_invited_teacher"
  | "guardian";

export interface LearnerPermissionDef {
  key: string;
  /** Which relationship kinds may carry this permission at all. */
  validFor: readonly RelationshipKind[];
  /** Default for an active grant when no explicit choice was made. */
  defaults: Partial<Record<RelationshipKind, "grant" | "deny">>;
  /** When the resource is sensitive, the grant must include the category(ies). */
  sensitive?: SensitiveCategory;
  /** Set of presets this permission is part of. */
  presets?: readonly PresetKey[];
}

export type PresetKey =
  | "caregiver.full_support"
  | "caregiver.academic_only"
  | "caregiver.view_only"
  | "caregiver.schedule_and_transport"
  | "caregiver.custom"
  | "therapist.clinical_full"
  | "therapist.coaching_only"
  | "therapist.observer"
  | "therapist.district_default"
  | "therapist.custom";

const CAREGIVER: readonly RelationshipKind[] = ["caregiver"];
const DT: readonly RelationshipKind[] = ["district_therapist"];
const PIT: readonly RelationshipKind[] = ["parent_invited_therapist"];
const THERAPIST_BOTH: readonly RelationshipKind[] = ["district_therapist", "parent_invited_therapist"];

/**
 * The catalogue. Order is informational; resolution is by key. Any permission
 * not listed here is denied — there is no wildcard.
 */
export const LEARNER_PERMISSIONS: readonly LearnerPermissionDef[] = [
  // ── caregiver ────────────────────────────────────────────────────────────
  { key: "caregiver.dashboard.view", validFor: CAREGIVER, defaults: { caregiver: "grant" },
    presets: ["caregiver.full_support", "caregiver.academic_only", "caregiver.view_only", "caregiver.schedule_and_transport"] },
  { key: "caregiver.profile.view", validFor: CAREGIVER, defaults: { caregiver: "grant" },
    presets: ["caregiver.full_support", "caregiver.view_only"] },
  { key: "caregiver.profile.update", validFor: CAREGIVER, defaults: { caregiver: "deny" },
    presets: ["caregiver.full_support"] },
  { key: "caregiver.progress.view", validFor: CAREGIVER, defaults: { caregiver: "grant" },
    presets: ["caregiver.full_support", "caregiver.academic_only", "caregiver.view_only"] },
  { key: "caregiver.assignments.view", validFor: CAREGIVER, defaults: { caregiver: "grant" },
    presets: ["caregiver.full_support", "caregiver.academic_only", "caregiver.view_only"] },
  { key: "caregiver.assessments.view", validFor: CAREGIVER, defaults: { caregiver: "grant" },
    presets: ["caregiver.full_support", "caregiver.academic_only", "caregiver.view_only"] },
  { key: "caregiver.recommendations.view", validFor: CAREGIVER, defaults: { caregiver: "grant" },
    presets: ["caregiver.full_support", "caregiver.academic_only", "caregiver.view_only"] },
  { key: "caregiver.goals.view", validFor: CAREGIVER, defaults: { caregiver: "grant" },
    presets: ["caregiver.full_support", "caregiver.academic_only", "caregiver.view_only"] },
  { key: "caregiver.interventions.view", validFor: CAREGIVER, defaults: { caregiver: "deny" }, sensitive: "clinical",
    presets: ["caregiver.full_support"] },
  { key: "caregiver.support_plan.view", validFor: CAREGIVER, defaults: { caregiver: "deny" }, sensitive: "clinical",
    presets: ["caregiver.full_support"] },
  { key: "caregiver.schedule.view", validFor: CAREGIVER, defaults: { caregiver: "grant" },
    presets: ["caregiver.full_support", "caregiver.view_only", "caregiver.schedule_and_transport"] },
  { key: "caregiver.schedule.manage", validFor: CAREGIVER, defaults: { caregiver: "deny" },
    presets: ["caregiver.full_support", "caregiver.schedule_and_transport"] },
  { key: "caregiver.reports.view", validFor: CAREGIVER, defaults: { caregiver: "grant" },
    presets: ["caregiver.full_support", "caregiver.academic_only", "caregiver.view_only"] },
  { key: "caregiver.reports.download", validFor: CAREGIVER, defaults: { caregiver: "deny" },
    presets: ["caregiver.full_support"] },
  { key: "caregiver.notifications.receive", validFor: CAREGIVER, defaults: { caregiver: "grant" },
    presets: ["caregiver.full_support", "caregiver.academic_only", "caregiver.view_only", "caregiver.schedule_and_transport"] },
  { key: "caregiver.notifications.manage", validFor: CAREGIVER, defaults: { caregiver: "grant" },
    presets: ["caregiver.full_support"] },
  { key: "caregiver.message.teacher", validFor: CAREGIVER, defaults: { caregiver: "deny" },
    presets: ["caregiver.full_support", "caregiver.academic_only"] },
  { key: "caregiver.message.therapist", validFor: CAREGIVER, defaults: { caregiver: "deny" },
    presets: ["caregiver.full_support"] },
  { key: "caregiver.meetings.view", validFor: CAREGIVER, defaults: { caregiver: "grant" },
    presets: ["caregiver.full_support", "caregiver.schedule_and_transport"] },
  { key: "caregiver.meetings.attend", validFor: CAREGIVER, defaults: { caregiver: "deny" },
    presets: ["caregiver.full_support"] },
  { key: "caregiver.acknowledge", validFor: CAREGIVER, defaults: { caregiver: "deny" },
    presets: ["caregiver.full_support", "caregiver.academic_only"] },
  { key: "caregiver.documents.upload", validFor: CAREGIVER, defaults: { caregiver: "deny" },
    presets: ["caregiver.full_support"] },
  { key: "caregiver.resources.view", validFor: CAREGIVER, defaults: { caregiver: "grant" },
    presets: ["caregiver.full_support", "caregiver.academic_only", "caregiver.view_only"] },

  // ── therapist ────────────────────────────────────────────────────────────
  { key: "therapist.profile.view", validFor: THERAPIST_BOTH,
    defaults: { district_therapist: "grant", parent_invited_therapist: "grant" },
    presets: ["therapist.clinical_full", "therapist.coaching_only", "therapist.observer", "therapist.district_default"] },
  { key: "therapist.progress.view", validFor: THERAPIST_BOTH,
    defaults: { district_therapist: "grant", parent_invited_therapist: "grant" },
    presets: ["therapist.clinical_full", "therapist.coaching_only", "therapist.observer", "therapist.district_default"] },
  { key: "therapist.assignments.view", validFor: THERAPIST_BOTH,
    defaults: { district_therapist: "grant", parent_invited_therapist: "deny" },
    presets: ["therapist.clinical_full", "therapist.district_default"] },
  { key: "therapist.assessments.view", validFor: THERAPIST_BOTH,
    defaults: { district_therapist: "grant", parent_invited_therapist: "deny" },
    presets: ["therapist.clinical_full", "therapist.district_default"] },
  { key: "therapist.recommendations.view", validFor: THERAPIST_BOTH,
    defaults: { district_therapist: "grant", parent_invited_therapist: "grant" },
    presets: ["therapist.clinical_full", "therapist.coaching_only", "therapist.observer", "therapist.district_default"] },
  { key: "therapist.goals.view", validFor: THERAPIST_BOTH,
    defaults: { district_therapist: "grant", parent_invited_therapist: "grant" },
    presets: ["therapist.clinical_full", "therapist.coaching_only", "therapist.observer", "therapist.district_default"] },
  { key: "therapist.goals.write", validFor: THERAPIST_BOTH,
    defaults: { district_therapist: "grant", parent_invited_therapist: "deny" }, sensitive: "clinical",
    presets: ["therapist.clinical_full", "therapist.district_default"] },
  { key: "therapist.support_plan.view", validFor: THERAPIST_BOTH,
    defaults: { district_therapist: "grant", parent_invited_therapist: "deny" }, sensitive: "clinical",
    presets: ["therapist.clinical_full", "therapist.district_default"] },
  { key: "therapist.accommodations.view", validFor: THERAPIST_BOTH,
    defaults: { district_therapist: "grant", parent_invited_therapist: "deny" }, sensitive: "clinical",
    presets: ["therapist.clinical_full", "therapist.district_default"] },
  { key: "therapist.notes.write", validFor: THERAPIST_BOTH,
    defaults: { district_therapist: "grant", parent_invited_therapist: "deny" }, sensitive: "clinical",
    presets: ["therapist.clinical_full", "therapist.district_default"] },
  { key: "therapist.sessions.write", validFor: THERAPIST_BOTH,
    defaults: { district_therapist: "grant", parent_invited_therapist: "deny" }, sensitive: "clinical",
    presets: ["therapist.clinical_full", "therapist.district_default"] },
  { key: "therapist.schedule.view", validFor: THERAPIST_BOTH,
    defaults: { district_therapist: "grant", parent_invited_therapist: "deny" },
    presets: ["therapist.clinical_full", "therapist.district_default"] },
  { key: "therapist.reports.view", validFor: THERAPIST_BOTH,
    defaults: { district_therapist: "grant", parent_invited_therapist: "deny" },
    presets: ["therapist.clinical_full", "therapist.district_default"] },
  { key: "therapist.meetings.attend", validFor: THERAPIST_BOTH,
    defaults: { district_therapist: "grant", parent_invited_therapist: "deny" },
    presets: ["therapist.clinical_full", "therapist.district_default"] },
  { key: "therapist.alerts.receive", validFor: THERAPIST_BOTH,
    defaults: { district_therapist: "grant", parent_invited_therapist: "deny" },
    presets: ["therapist.clinical_full", "therapist.district_default"] },
  { key: "therapist.message.parent", validFor: THERAPIST_BOTH,
    defaults: { district_therapist: "grant", parent_invited_therapist: "grant" },
    presets: ["therapist.clinical_full", "therapist.coaching_only", "therapist.district_default"] },
  { key: "therapist.message.staff", validFor: DT,
    defaults: { district_therapist: "grant" },
    presets: ["therapist.clinical_full", "therapist.district_default"] },
  { key: "therapist.delegate_invite", validFor: THERAPIST_BOTH,
    defaults: { district_therapist: "deny", parent_invited_therapist: "deny" } },

  // ── district scope (district therapist only) ────────────────────────────
  { key: "district.caseload.manage", validFor: DT, defaults: { district_therapist: "grant" } },
  { key: "district.roster.browse", validFor: DT, defaults: { district_therapist: "deny" } },
  { key: "district.classrooms.view", validFor: DT, defaults: { district_therapist: "grant" } },
  { key: "district.resources.view", validFor: DT, defaults: { district_therapist: "grant" } },
];

const BY_KEY = new Map<string, LearnerPermissionDef>(
  LEARNER_PERMISSIONS.map((p) => [p.key, p] as const),
);

export function getLearnerPermission(key: string): LearnerPermissionDef | null {
  return BY_KEY.get(key) ?? null;
}

export function isValidLearnerPermission(
  key: string,
  relationship: RelationshipKind,
): boolean {
  const def = BY_KEY.get(key);
  return !!def && def.validFor.includes(relationship);
}

export function permissionsForPreset(preset: PresetKey): string[] {
  return LEARNER_PERMISSIONS.filter((p) => p.presets?.includes(preset)).map((p) => p.key);
}

export function defaultPermissionsForRelationship(
  relationship: RelationshipKind,
): string[] {
  return LEARNER_PERMISSIONS.filter((p) => p.defaults[relationship] === "grant").map((p) => p.key);
}

/** Categories carried by a permission key, used by the sensitivity gate. */
export function sensitiveCategoriesFor(keys: readonly string[]): SensitiveCategory[] {
  const set = new Set<SensitiveCategory>();
  for (const k of keys) {
    const def = BY_KEY.get(k);
    if (def?.sensitive) set.add(def.sensitive);
  }
  return [...set];
}

export const PRESETS: readonly { key: PresetKey; relationship: RelationshipKind | "any"; label: string }[] = [
  { key: "caregiver.full_support", relationship: "caregiver", label: "Full learner support" },
  { key: "caregiver.academic_only", relationship: "caregiver", label: "Academic support only" },
  { key: "caregiver.view_only", relationship: "caregiver", label: "View only" },
  { key: "caregiver.schedule_and_transport", relationship: "caregiver", label: "Scheduling and transportation" },
  { key: "caregiver.custom", relationship: "caregiver", label: "Custom" },
  { key: "therapist.clinical_full", relationship: "parent_invited_therapist", label: "Clinical (full)" },
  { key: "therapist.coaching_only", relationship: "parent_invited_therapist", label: "Coaching only" },
  { key: "therapist.observer", relationship: "parent_invited_therapist", label: "Observer" },
  { key: "therapist.custom", relationship: "parent_invited_therapist", label: "Custom" },
  { key: "therapist.district_default", relationship: "district_therapist", label: "District default" },
] as const;

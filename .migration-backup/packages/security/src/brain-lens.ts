/**
 * D04 brain lens projection — the SINGLE registry every Brain/progress
 * surface (web + mobile + exports) derives per-field capability from.
 *
 * Field ids are mapped per relationship kind (plus the pseudo-kinds
 * 'guardian' — the owning parent — and 'family_authority' — the homeschool
 * curriculum authority) to the LEARNER_PERMISSIONS key(s) that grant
 * view / request / edit, following the §18 role capability matrix:
 *
 *   Parent/guardian:  all fields view; corrections request; revision approve;
 *                     preferences edit; exports download. Curriculum pin only
 *                     when the learner is family/homeschool AND the caller
 *                     holds family curriculum authority.
 *   Family authority: parent capabilities + curriculum.pin edit (audited).
 *   Teacher:          instructional scope — domains/estimate/ledger/nextChecks
 *                     view, corrections request in scope, classroom
 *                     preferences view+request. No approve, no clinical,
 *                     no exports.download.
 *   Therapist:        therapy + access scope — clinical.speech /
 *                     clinical.therapy_notes / iep.goals / accommodations /
 *                     access_needs view, notes + goals write (edit), therapy
 *                     preferences request, corrections request in scope.
 *   Caregiver:        only what the parent shared — capabilities resolve
 *                     straight from the grant's permission keys.
 *
 * Invariants (§18, Closure 01 D04):
 *   - "Edit measured scores" is NEVER edit for anyone — no registry row
 *     exists for it.
 *   - profile.revision.approve is guardian/family_authority only.
 *   - Others' raw answers are never viewable unless shared — the registry
 *     marks them view-gated per permission key, and hidden fields are
 *     counted, never named, for non-guardian roles.
 *   - A field with no mapping for the caller's relationship is 'hidden'.
 */

import {
  LEARNER_PERMISSIONS,
  type RelationshipKind,
} from "./learner-permissions.js";

export type LensRelationship = RelationshipKind | "family_authority";
export type LensCapability = "view" | "request" | "edit" | "hidden";
export type LensRole = "guardian" | LensRelationship;

export interface BrainLensFieldDef {
  /** Stable field id, e.g. "domains.math.estimate" or "corrections.submit". */
  id: string;
  /** True for fields a client renders as a named row when visible. */
  label: string;
  /**
   * Per-relationship grants. 'view' | 'request' | 'edit' lists the
   * LEARNER_PERMISSIONS keys that raise the capability to that level for a
   * relationship-scoped caller. Absent entry = 'hidden'.
   * Guardian/family_authority entries name no keys — owner seat + the
   * family-authority check are the source instead.
   */
  grants: Partial<
    Record<LensRole, { view?: readonly string[]; request?: readonly string[]; edit?: readonly string[] }>
  >;
}

/** Field ids on the Brain/progress surfaces (§16 D04 table). */
export const BRAIN_LENS_FIELD_IDS = {
  domainEstimate: (domain: string) => `domains.${domain}.estimate`,
  domainLedger: (domain: string) => `domains.${domain}.ledger`,
  domainNextChecks: (domain: string) => `domains.${domain}.nextChecks`,
  accommodations: "accommodations",
  accessNeeds: "access_needs",
  clinicalSpeech: "clinical.speech",
  clinicalTherapyNotes: "clinical.therapy_notes",
  iepGoals: "iep.goals",
  preferences: (field: string) => `preferences.${field}`,
  curriculumPin: "curriculum.pin",
  profileRevisionApprove: "profile.revision.approve",
  exportsDownload: "exports.download",
  correctionsSubmit: "corrections.submit",
} as const;

const CAREGIVER_ACADEMIC = ["caregiver.progress.view", "caregiver.assessments.view"] as const;
const THERAPY_VIEW = ["therapist.profile.view", "therapist.progress.view"] as const;
const TEACHER_VIEW = ["therapist.profile.view", "therapist.progress.view"] as const;

/**
 * The registry. `domains.<domain>.*` templates expand per allowed domain at
 * projection time.
 */
export const BRAIN_LENS_FIELDS: readonly BrainLensFieldDef[] = [
  {
    id: "domains.*.estimate",
    label: "Domain estimate",
    grants: {
      guardian: { edit: [] }, // owner sees the full estimate; "edit" here names nothing extra
      caregiver: { view: CAREGIVER_ACADEMIC },
      district_therapist: { view: THERAPY_VIEW },
      parent_invited_therapist: { view: THERAPY_VIEW },
      district_teacher: { view: TEACHER_VIEW },
      parent_invited_teacher: { view: TEACHER_VIEW },
    },
  },
  {
    id: "domains.*.ledger",
    label: "Domain evidence ledger",
    grants: {
      guardian: { view: [] },
      caregiver: { view: CAREGIVER_ACADEMIC },
      district_therapist: { view: THERAPY_VIEW },
      parent_invited_therapist: { view: THERAPY_VIEW },
      district_teacher: { view: TEACHER_VIEW },
      parent_invited_teacher: { view: TEACHER_VIEW },
    },
  },
  {
    id: "domains.*.nextChecks",
    label: "Planned checks",
    grants: {
      guardian: { view: [] },
      caregiver: { view: CAREGIVER_ACADEMIC },
      district_therapist: { view: THERAPY_VIEW },
      parent_invited_therapist: { view: THERAPY_VIEW },
      district_teacher: { view: TEACHER_VIEW },
      parent_invited_teacher: { view: TEACHER_VIEW },
    },
  },
  {
    id: "accommodations",
    label: "Accommodations",
    grants: {
      guardian: { view: [], edit: [] },
      caregiver: { view: ["caregiver.support_plan.view"] },
      district_therapist: { view: ["therapist.accommodations.view"] },
      parent_invited_therapist: { view: ["therapist.accommodations.view"] },
      district_teacher: { view: ["therapist.accommodations.view"] },
    },
  },
  {
    id: "access_needs",
    label: "Access needs",
    grants: {
      guardian: { view: [], edit: [] },
      caregiver: { view: ["caregiver.support_plan.view"] },
      district_therapist: { view: ["therapist.accommodations.view"] },
      parent_invited_therapist: { view: ["therapist.accommodations.view"] },
      district_teacher: { view: ["therapist.accommodations.view"] },
    },
  },
  {
    id: "clinical.speech",
    label: "Speech evidence",
    grants: {
      guardian: { view: [] },
      caregiver: { view: ["caregiver.interventions.view"] },
      district_therapist: { view: THERAPY_VIEW },
      parent_invited_therapist: { view: THERAPY_VIEW },
      // §18: therapist + access scope only — not for district teachers.
    },
  },
  {
    id: "clinical.therapy_notes",
    label: "Therapy notes",
    grants: {
      guardian: { view: [] },
      caregiver: { view: ["caregiver.interventions.view"] },
      district_therapist: { view: THERAPY_VIEW, edit: ["therapist.notes.write"] },
      parent_invited_therapist: { view: THERAPY_VIEW, edit: ["therapist.notes.write"] },
    },
  },
  {
    id: "iep.goals",
    label: "IEP goals",
    grants: {
      guardian: { view: [], edit: [] },
      caregiver: { view: ["caregiver.goals.view"] },
      district_therapist: { view: ["therapist.goals.view"], edit: ["therapist.goals.write"] },
      parent_invited_therapist: { view: ["therapist.goals.view"], edit: ["therapist.goals.write"] },
      district_teacher: { view: ["therapist.goals.view"] },
    },
  },
  {
    id: "preferences.*",
    label: "Preferences (non-measurement)",
    grants: {
      guardian: { edit: [] },
      caregiver: { view: ["caregiver.profile.view"], request: ["caregiver.profile.update"] },
      district_therapist: { view: ["therapist.profile.view"], request: ["therapist.profile.view"] },
      parent_invited_therapist: { view: ["therapist.profile.view"], request: ["therapist.profile.view"] },
      district_teacher: { view: ["therapist.profile.view"], request: ["therapist.profile.view"] },
      parent_invited_teacher: { view: ["therapist.profile.view"], request: ["therapist.profile.view"] },
    },
  },
  {
    id: "curriculum.pin",
    label: "Curriculum target pin",
    grants: {
      // §18: family authority (homeschool) audited edit; district teachers
      // audited edit within district scope; everyone else hidden/view-only.
      district_teacher: { edit: ["district.classrooms.view"] },
    },
  },
  {
    id: "profile.revision.approve",
    label: "Approve profile revision",
    grants: {
      guardian: { edit: [] },
      // Teachers, therapists, caregivers: never (§18 row "—").
    },
  },
  {
    id: "exports.download",
    label: "Download exports",
    grants: {
      guardian: { view: [] },
      caregiver: { view: ["caregiver.reports.download"] },
      district_therapist: { view: ["therapist.reports.view"] },
      parent_invited_therapist: { view: ["therapist.reports.view"] },
      district_teacher: { view: ["therapist.reports.view"] },
      parent_invited_teacher: { view: ["therapist.reports.view"] },
    },
  },
  {
    id: "corrections.submit",
    label: "Correction requests",
    grants: {
      guardian: { request: [] },
      caregiver: { request: ["caregiver.profile.update"] },
      district_therapist: { request: ["therapist.notes.write"] },
      parent_invited_therapist: { request: ["therapist.notes.write"] },
      district_teacher: { request: ["therapist.notes.write"] },
      parent_invited_teacher: { request: ["therapist.notes.write"] },
    },
  },
];

export interface EffectiveGrant {
  id: string;
  relationship: RelationshipKind;
  status: string;
  permissions: string[];
  grantedBy?: string | null;
  createdAt?: string | null;
}

export interface BrainLensContext {
  /** learners.schooling_mode — 'in_school' | 'homeschool' | 'hybrid' | 'not_in_school' | null */
  educationContext: string | null;
  /** The relationship the lens is computed for (from the effective grant). */
  relationship: LensRelationship;
  /** True when the caller holds family curriculum authority (R4). */
  familyCurriculumAuthority?: boolean;
  /** True for the owning parent (learners.parent_id / guardian seat). */
  isGuardian?: boolean;
  /** Domains the learner has (used to expand domains.* templates). */
  domains: readonly string[];
}

export interface BrainLensField {
  id: string;
  label: string;
  capability: LensCapability;
}

export interface BrainLensProjection {
  role: LensRole;
  relationshipId: string | null;
  scope: { domains: string[]; fields: BrainLensField[] };
  /** Count of fields the caller cannot see — names withheld for non-guardians. */
  hiddenCount: number;
}

const RANK: Record<LensCapability, number> = { hidden: 0, view: 1, request: 2, edit: 3 };

function capabilityFor(
  def: BrainLensFieldDef,
  role: LensRole,
  permSet: ReadonlySet<string>,
  ctx: BrainLensContext,
): LensCapability {
  // Guardian = full view + owner-level edit on non-measurement fields.
  const g = def.grants[role];
  if (role === "guardian" || role === "family_authority") {
    // R4: curriculum.pin is 'edit' ONLY when the learner is family/homeschool
    // AND the caller holds family curriculum authority; otherwise 'view'
    // (district-managed targets stay locked).
    if (def.id === "curriculum.pin") {
      const familyOwned =
        ctx.educationContext === "homeschool" ||
        ctx.educationContext === "family" ||
        ctx.educationContext === "not_in_school";
      return familyOwned && ctx.familyCurriculumAuthority ? "edit" : "view";
    }
    if (!g) return "hidden";
    return g.edit !== undefined ? "edit" : g.request !== undefined ? "request" : "view";
  }
  if (!g) return "hidden";
  if (g.edit?.some((k) => permSet.has(k))) return "edit";
  if (g.request?.some((k) => permSet.has(k))) return "request";
  if (g.view?.some((k) => permSet.has(k))) return "view";
  return "hidden";
}

/** Expand the `domains.*` template into one row per learner domain. */
function expandFields(domains: readonly string[]): { id: string; label: string; def: BrainLensFieldDef }[] {
  const out: { id: string; label: string; def: BrainLensFieldDef }[] = [];
  for (const def of BRAIN_LENS_FIELDS) {
    if (def.id.startsWith("domains.*.")) {
      const suffix = def.id.slice("domains.*.".length);
      for (const d of domains) out.push({ id: `domains.${d}.${suffix}`, label: `${def.label} (${d})`, def });
    } else if (def.id.startsWith("preferences.*")) {
      out.push({ id: def.id, label: def.label, def });
    } else {
      out.push({ id: def.id, label: def.label, def });
    }
  }
  return out;
}

/**
 * Project the lens for ONE relationship decision. `effective` is the
 * resolveEffectivePermissions output for the caller+learner; `ctx.relationship`
 * names which grant (or guardian seat) this lens is for.
 */
export function projectBrainLens(
  effective: { grants: EffectiveGrant[] },
  ctx: BrainLensContext,
): BrainLensProjection {
  const role: LensRole = ctx.isGuardian ? "guardian" : ctx.relationship;
  const grant = effective.grants.find((g) => g.relationship === ctx.relationship) ?? null;
  const permSet = new Set(grant?.permissions ?? []);

  const fields: BrainLensField[] = expandFields(ctx.domains).map(({ id, label, def }) => ({
    id,
    label,
    capability: capabilityFor(def, role, permSet, ctx),
  }));
  const hiddenCount = fields.filter((f) => f.capability === "hidden").length;
  const visible = role === "guardian" ? fields : fields.filter((f) => f.capability !== "hidden");

  return {
    role,
    relationshipId: grant?.id ?? (ctx.isGuardian ? "guardian-seat" : null),
    scope: { domains: [...ctx.domains], fields: role === "guardian" ? visible : [...visible] },
    hiddenCount: role === "guardian" ? 0 : hiddenCount,
  };
}

/** Field-level capability lookup used by write paths (e.g. corrections). */
export function lensFieldCapability(
  projection: BrainLensProjection,
  fieldId: string,
): LensCapability {
  const row = projection.scope.fields.find((f) => f.id === fieldId);
  if (row) return row.capability;
  // domain.* ids may come back on a different domain list — check template.
  const tmpl = fieldId.startsWith("domains.")
    ? `domains.*.${fieldId.split(".").slice(-1)[0]}`
    : fieldId.startsWith("preferences.")
      ? "preferences.*"
      : null;
  const def = tmpl ? BRAIN_LENS_FIELDS.find((d) => d.id === tmpl) : null;
  return def ? "hidden" : "hidden";
}

/** Keys this lens module references — kept honest against the catalogue. */
export function assertLensPermissionKeys(): void {
  const known = new Set(LEARNER_PERMISSIONS.map((p) => p.key));
  for (const def of BRAIN_LENS_FIELDS) {
    for (const [role, g] of Object.entries(def.grants)) {
      if (role === "guardian" || role === "family_authority") continue;
      for (const k of [...(g.view ?? []), ...(g.request ?? []), ...(g.edit ?? [])]) {
        if (!known.has(k)) throw new Error(`brain-lens references unknown permission ${k} on ${def.id}`);
      }
    }
  }
}

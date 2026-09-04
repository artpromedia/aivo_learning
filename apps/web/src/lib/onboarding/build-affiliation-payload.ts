/**
 * School-affiliation confirmation payload — ONE shared, pure builder for the
 * web SchoolAffiliationForm and the mobile onboarding SchoolStep (GEN-ED
 * Curriculum Alignment, ADR 0013).
 *
 * Why this exists: both clients used to send
 *   districtId: pickedCandidate?.districtId ?? null
 * so an external-school-only confirmation (a fully supported product path —
 * out-of-directory schools are captured through `externalSchool`) shipped
 * `districtId: null` / `districtName: null` to identity-svc, whose request
 * schema rejected the nulls before the handler ran. The UI then collapsed
 * the 400 into "Nothing was changed". This builder is the single place the
 * PATCH /api/users/learners/:learnerId/affiliation body is assembled.
 *
 * Contract invariants (unit-tested in build-affiliation-payload.test.ts):
 *   • district fields are OMITTED — not null — when no candidate is picked;
 *   • district fields are nonempty strings when a candidate is picked;
 *   • externalSchool appears only when its trimmed name is nonempty, and the
 *     name is always sent trimmed;
 *   • evidence.dataSource is "nces_database" only for a picked NCES
 *     candidate, "parent_external_school" for external-school-only entries;
 *   • empty gradeLevel / classroomHint / academicYear are omitted;
 *   • confirmation stays an explicit parent action (confirmed: true);
 *   • nothing in the payload is undefined, accidentally null, or untrimmed.
 */

export interface AffiliationPayloadCandidate {
  districtId: string;
  districtName: string;
}

export interface BuildAffiliationPayloadInput {
  schoolingMode: string;
  /** in_school / hybrid — the only modes that may carry school identity. */
  schoolBound: boolean;
  /** The picked district candidate, or null when none is selected. */
  pickedCandidate?: AffiliationPayloadCandidate | null;
  /** Index of the picked candidate in the resolve result (-1 = none). */
  pickedRank?: number;
  /** How many candidates the resolver offered. */
  candidateCount?: number;
  externalSchoolName?: string;
  externalSchoolType?: string;
  /**
   * The external school name the form was PREFILLED with when editing an
   * existing affiliation (hub "Change school or location"). When the parent
   * erases that prefilled name, the payload carries an explicit
   * externalSchool: null so the server CLEARS it — omission would silently
   * keep the old school (PATCH merge semantics). Leave unset in onboarding.
   */
  initialExternalSchoolName?: string | null;
  /**
   * The district the learner is ALREADY bound to when editing (hub modal
   * `initial`). Replacing that district with a NEW external-only school
   * emits explicit districtId/districtName nulls so the server clears the
   * old binding — omission would silently keep it, leaving the header,
   * curriculum resolver, and audit trail on the wrong district. Leave unset
   * in onboarding.
   */
  initialDistrictId?: string | null;
  academicYear?: string;
  gradeLevel?: string;
  classroomHint?: string;
  queryKind?: string | null;
  /**
   * Education-context CTX fields (the hub's full "Update learning context"
   * editor). Closed-vocabulary ids; "" is an EXPLICIT clear (the identity
   * command maps empty → null), undefined leaves the stored value alone.
   */
  curriculumFramework?: string;
  scheduleRhythm?: string;
  /** ISO date a context CHANGE takes effect (end-dates live subject
   *  programs; provenance preserved in history). */
  effectiveFrom?: string;
  /** Hybrid subject→source map (school|home). Sent only when provided. */
  subjectSourcePolicies?: Record<string, string>;
}

export interface ConfirmAffiliationPayload {
  schoolingMode: string;
  confirmed: true;
  /** null is an EXPLICIT clear (district replaced by an external school). */
  districtId?: string | null;
  districtName?: string | null;
  /** null is an EXPLICIT clear (prefilled name erased); omitted = unchanged. */
  externalSchool?: { name: string; type?: string } | null;
  academicYear?: string;
  gradeLevel?: string;
  classroomHint?: string;
  curriculumFramework?: string;
  scheduleRhythm?: string;
  effectiveFrom?: string;
  subjectSourcePolicies?: Record<string, string>;
  evidence?: {
    candidates: number;
    pickedRank: number | null;
    queryKind: string | null;
    dataSource: "nces_database" | "parent_external_school";
  };
}

/** A candidate counts only when it carries a real district id. */
function validCandidate(
  candidate: AffiliationPayloadCandidate | null | undefined,
): AffiliationPayloadCandidate | null {
  if (!candidate) return null;
  const districtId = (candidate.districtId ?? "").trim();
  if (!districtId) return null;
  return { districtId, districtName: (candidate.districtName ?? "").trim() };
}

/**
 * Whether a school-bound confirmation has something to bind to — a picked
 * district, a typed external school, or (when editing an existing
 * affiliation) the district the learner is ALREADY bound to, which a
 * partial PATCH keeps. Shared so the confirm CTA gate and the server's
 * merged-state invariant can never disagree.
 */
export function hasSchoolBinding(input: {
  pickedCandidate?: AffiliationPayloadCandidate | null;
  externalSchoolName?: string;
  /** Existing districtId when editing (hub modal `initial`); unset in onboarding. */
  initialDistrictId?: string | null;
}): boolean {
  return (
    !!validCandidate(input.pickedCandidate) ||
    !!input.externalSchoolName?.trim() ||
    !!input.initialDistrictId?.trim()
  );
}

/** Shared context fields (both bound and non-bound modes carry them). */
function contextFields(input: BuildAffiliationPayloadInput): Partial<ConfirmAffiliationPayload> {
  return {
    // "" rides through as an explicit clear (identity maps empty → null);
    // undefined stays omitted so stored values survive a partial PATCH.
    ...(input.curriculumFramework !== undefined
      ? { curriculumFramework: input.curriculumFramework }
      : {}),
    ...(input.scheduleRhythm !== undefined ? { scheduleRhythm: input.scheduleRhythm } : {}),
    ...(input.effectiveFrom?.trim() ? { effectiveFrom: input.effectiveFrom.trim() } : {}),
    ...(input.subjectSourcePolicies !== undefined
      ? { subjectSourcePolicies: input.subjectSourcePolicies }
      : {}),
  };
}

export function buildAffiliationPayload(
  input: BuildAffiliationPayloadInput,
): ConfirmAffiliationPayload {
  // Non-school-bound modes never carry school identity (invariant 5:
  // homeschool / not_in_school / unknown record only the mode).
  if (!input.schoolBound) {
    return {
      schoolingMode: input.schoolingMode,
      confirmed: true,
      ...(input.academicYear?.trim() ? { academicYear: input.academicYear.trim() } : {}),
      ...contextFields(input),
    };
  }

  const candidate = validCandidate(input.pickedCandidate);
  const externalName = (input.externalSchoolName ?? "").trim();
  const externalType = (input.externalSchoolType ?? "").trim();
  const academicYear = (input.academicYear ?? "").trim();
  const gradeLevel = (input.gradeLevel ?? "").trim();
  const classroomHint = (input.classroomHint ?? "").trim();
  const initialExternalName = (input.initialExternalSchoolName ?? "").trim();
  // An erased prefilled school name is an explicit CLEAR, not "unchanged".
  const clearsExternalSchool = !externalName && !!initialExternalName;
  // Replacing a bound district with a NEW external-only school clears the
  // district explicitly. An UNCHANGED prefilled school name is a partial
  // update (grade/year edits) and keeps the district — the two intents are
  // separated by whether the school name actually changed.
  const clearsDistrict =
    !candidate &&
    !!input.initialDistrictId?.trim() &&
    !!externalName &&
    externalName !== initialExternalName;
  const pickedRank =
    candidate && typeof input.pickedRank === "number" && input.pickedRank >= 0
      ? input.pickedRank
      : null;

  return {
    schoolingMode: input.schoolingMode,
    confirmed: true,
    // District identity is OMITTED (never null) without a picked candidate,
    // EXCEPT the explicit replace-with-external clear above. With a
    // candidate, districtName ALWAYS rides along (even empty — the server
    // maps "" to null) so a new districtId can never pair with a stale
    // previously-stored district name.
    ...(candidate
      ? { districtId: candidate.districtId, districtName: candidate.districtName }
      : clearsDistrict
        ? { districtId: null, districtName: null }
        : {}),
    ...(externalName
      ? { externalSchool: { name: externalName, ...(externalType ? { type: externalType } : {}) } }
      : clearsExternalSchool
        ? { externalSchool: null }
        : {}),
    ...(academicYear ? { academicYear } : {}),
    ...(gradeLevel ? { gradeLevel } : {}),
    ...(classroomHint ? { classroomHint } : {}),
    ...contextFields(input),
    evidence: {
      candidates: input.candidateCount ?? 0,
      pickedRank,
      queryKind: input.queryKind ?? null,
      dataSource: candidate ? "nces_database" : "parent_external_school",
    },
  };
}

/**
 * Typed confirmation-failure mapping. `viaServiceWrite` preserves the HTTP
 * status (code `SVC_<status>`), any structured service code, and the
 * sanitized support ref (`AIVO-SVC-<status>`); the forms keep that instead
 * of flattening every failure into one boolean.
 */
export type ConfirmFailureKind =
  | "validation"
  | "sessionExpired"
  | "notLinked"
  | "notFound"
  | "stateChanged"
  | "unavailable"
  | "generic";

export interface ConfirmFailure {
  kind: ConfirmFailureKind;
  /** Sanitized support reference (e.g. AIVO-SVC-400) — never PII. */
  ref: string | null;
}

export function confirmFailureKindFor(code: string | null | undefined): ConfirmFailureKind {
  switch (code) {
    case "SVC_400":
    case "SVC_422":
      return "validation";
    case "SVC_401":
      return "sessionExpired";
    case "SVC_403":
      return "notLinked";
    case "SVC_404":
      return "notFound";
    case "SVC_409":
    case "STATE_CHANGED":
      return "stateChanged";
    case "SVC_502":
    case "SVC_503":
    case "SERVICE_UNREACHABLE":
    case "SERVICE_UNCONFIGURED":
    case "IDENTITY_SERVICE_UNAVAILABLE":
      return "unavailable";
    default:
      return "generic";
  }
}

/** Build the typed failure from a Result-envelope error (or its absence). */
export function confirmFailureFrom(error?: { code?: string; ref?: string } | null): ConfirmFailure {
  return {
    kind: confirmFailureKindFor(error?.code),
    ref: error?.ref ?? null,
  };
}

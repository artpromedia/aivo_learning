/**
 * The canonical learner policy engine (four-area Discovery implementation
 * contract §3): the action policy (./action-policy.ts) and the read policy
 * (./read-policy.ts), moved verbatim from family-svc so every service can
 * decide learner authority on the same code. family-svc `lib/policy.ts` and
 * `lib/learner-read-access.ts` are re-export shims over this module.
 *
 * Not to be confused with ../learner-access.ts (`resolveLearnerAccess`), the
 * lower-level relationship resolver — it is ACCEPTED-only and not
 * tombstone-, expiry- or permission-key-aware, so it is not a substitute for
 * these decisions.
 *
 * The export list is explicit so the engine's internal id predicate never
 * becomes part of the package surface.
 */
export {
  type PolicyPrincipal,
  verifyParentOwnership,
  runPrincipalScoped,
} from "./principal.js";
export {
  type LearnerActionDecision,
  type PolicyDenyReason,
  type ResolveLearnerActionOptions,
  type AccessibleLearnerGrant,
  resolveTeacherLink,
  listTeacherLearnerIds,
  resolveGuardianSeat,
  resolveLearnerActionAccess,
  resolveEffectivePermissions,
  listAccessibleLearnerGrants,
  loadLearnerGrantEntries,
  listAccessibleLearners,
  LEGACY_CAREGIVER_PERMISSION_MAP,
  LEGACY_CAREGIVER_DEFAULT_PERMISSIONS,
  legacyCaregiverPermissionKeys,
} from "./action-policy.js";
export {
  type RosterLinkSource,
  type ValidatedTeacher,
  type SyncClassroomTeacherLinksInput,
  type SyncClassroomTeacherLinksResult,
  ORGANIZATION_TEAM_LINK_SOURCES,
  validateClassroomTeacher,
  lockClassroomRoster,
  syncClassroomTeacherLinks,
  syncStoredClassroomTeacherLinks,
} from "./roster-teacher-links.js";
export {
  type LearnerReadPolicy,
  type LearnerReadDecision,
  PROGRESS_READ,
  CLINICAL_PROFILE_READ,
  LEARNER_DETAIL_READ,
  REPORTS_READ,
  REPORTS_EXPORT,
  SESSIONS_READ,
  ACTIVITY_READ,
  IEP_GOALS_READ,
  IEP_PROFILE_READ,
  THERAPY_SUMMARY_READ,
  THERAPY_GOALS_READ,
  THERAPIST_CASELOAD_READ,
  THERAPY_SESSIONS_READ,
  CAREGIVER_ASSIGNMENTS_READ,
  HOLIDAY_PLAN_READ,
  RUBRIC_STATE_READ,
  RECOMMENDATIONS_READ,
  GRADEBOOK_READ,
  CURRICULUM_HUB_READ,
  ACCOMMODATION_REQUESTS_READ,
  INTAKE_ASSESSMENT_READ,
  OBSERVATIONS_READ,
  OBSERVATION_CONTRIBUTE,
  BRAIN_CORRECTION_SUBMIT,
  THERAPY_GOAL_CONTRIBUTE,
  THERAPY_SESSION_CONTRIBUTE,
  GOAL_MEASUREMENT_CONTRIBUTE,
  TEACHER_INSIGHT_CONTRIBUTE,
  RUBRIC_ASSESSMENT_CONTRIBUTE,
  IEP_GOAL_CONTRIBUTE,
  INSIGHT_CONTRIBUTE,
  TASK_REQUEST_CONTRIBUTE,
  OBSERVATION_REQUEST_RECEIVE,
  IEP_INPUT_REQUEST_RECEIVE,
  SUGGESTION_CONTRIBUTE,
  SESSION_NOTE_CONTRIBUTE,
  WHOLE_LEARNER_CONSENT_READ,
  WHOLE_LEARNER_CONSENT_WRITE,
  authorizeLearnerRead,
  authorizeLearnerReadTiers,
  canReadLearner,
  listReadableLearnerIds,
  decideFromGrants,
  listCareTeamLearnerIds,
} from "./read-policy.js";

const TRUTHY_VALUES = new Set(["1", "true", "yes", "on"]);
const FALSY_VALUES = new Set(["0", "false", "no", "off", ""]);

export function readBooleanFromSource(
  source: Record<string, string | undefined>,
  name: string,
  defaultValue: boolean,
): boolean {
  const raw = source[name];
  if (raw === undefined || raw === null) {
    return defaultValue;
  }
  const normalized = String(raw).trim().toLowerCase();
  if (TRUTHY_VALUES.has(normalized)) {
    return true;
  }
  if (FALSY_VALUES.has(normalized)) {
    return false;
  }
  return defaultValue;
}

export function booleanFromEnv(name: string, defaultValue: boolean): boolean {
  const env = typeof process !== "undefined" && process?.env ? process.env : {};
  return readBooleanFromSource(env as Record<string, string | undefined>, name, defaultValue);
}

export const ENTERPRISE_FLAG_ENV_VARS = {
  learnerExperienceV2: "AIVO_FEATURE_LEARNER_EXPERIENCE_V2",
  adultExperienceV2: "AIVO_FEATURE_ADULT_EXPERIENCE_V2",
  learnerStageV1: "AIVO_FEATURE_LEARNER_STAGE_V1",
  learnerSubjectsV1: "AIVO_FEATURE_LEARNER_SUBJECTS_V1",
  problemSessionLedger: "AIVO_FEATURE_PROBLEM_SESSION_LEDGER",
  tutorSurfaceProtocol: "AIVO_FEATURE_TUTOR_SURFACE_PROTOCOL",
  profileRecommendationsV2: "AIVO_FEATURE_PROFILE_RECOMMENDATIONS_V2",
  districtEnterpriseMode: "AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE",
  delegatedAdminRbacV2: "ADMIN_ENTERPRISE_DELEGATED_ADMIN_RBAC_V2",
  sisSync: "AIVO_FEATURE_SIS_SYNC",
  lti13: "AIVO_FEATURE_LTI_13",
  dataGovernanceCenter: "AIVO_FEATURE_DATA_GOVERNANCE_CENTER",
  responsibleAiGuardrails: "AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS",
  advancedContentGenerators: "AIVO_FEATURE_ADVANCED_CONTENT_GENERATORS",
  tutorAgenticMode: "AIVO_FEATURE_TUTOR_AGENTIC_MODE",
  monitorAgenticMode: "AIVO_FEATURE_MONITOR_AGENTIC_MODE",
  adaptiveBaselineV2: "AIVO_FEATURE_ADAPTIVE_BASELINE_V2",
  baselineLlmPersonalization: "AIVO_FEATURE_BASELINE_LLM_PERSONALIZATION",
  generatedLessons: "AIVO_FEATURE_GENERATED_LESSONS",
  stageRealSpeechCapture: "AIVO_FEATURE_STAGE_REAL_SPEECH_CAPTURE",
  legacyClientBaseline: "AIVO_FEATURE_LEGACY_CLIENT_BASELINE",
  evidenceProfileSynthesis: "AIVO_FEATURE_EVIDENCE_PROFILE_SYNTHESIS",
  // ── AIVO Focus (Phase 26 rollout controls, see docs/focus/rollout.md) ──
  focusSessions: "AIVO_FEATURE_FOCUS_SESSIONS",
  focusIosShields: "AIVO_FEATURE_FOCUS_IOS_SHIELDS",
  focusAndroidPinning: "AIVO_FEATURE_FOCUS_ANDROID_PINNING",
  focusManagedAndroid: "AIVO_FEATURE_FOCUS_MANAGED_ANDROID",
  focusSessionV2Protocol: "AIVO_FEATURE_FOCUS_SESSION_V2_PROTOCOL",
  // Classroom Sync & Instructional Continuity (ADR 0044). classroomSync is
  // the master gate for external instructional sync + every new surface;
  // the sub-flags stage submissions read, focus influence, and provider
  // change notifications independently per the rollout plan.
  classroomSync: "AIVO_FEATURE_CLASSROOM_SYNC",
  classroomSyncSubmissions: "AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS",
  classroomSyncFocus: "AIVO_FEATURE_CLASSROOM_SYNC_FOCUS",
  classroomSyncNotifications: "AIVO_FEATURE_CLASSROOM_SYNC_NOTIFICATIONS",
  // IX03: LMS term/break calendar import into the mapped classroom's calendar.
  classroomSyncCalendars: "AIVO_FEATURE_CLASSROOM_SYNC_CALENDARS",
  // Syllabus-sync + holiday-learning program (design handoff S0-S6).
  // curriculumTargetV2 is a KILL SWITCH (default ON: the primary Lesson
  // Shell's canonical-resolver integration IS the shipped path); the four
  // surface flags are dark-launch rollout gates.
  curriculumTargetV2: "AIVO_FEATURE_CURRICULUM_TARGET_V2",
  whyLessonPanel: "AIVO_FEATURE_WHY_LESSON_PANEL",
  holidayPlans: "AIVO_FEATURE_HOLIDAY_PLANS",
  orgAdminV2: "AIVO_FEATURE_ORG_ADMIN_V2",
  // D14: the rebuilt district, school and sponsor dashboards (shell, home and
  // shared chart parts). A rollout gate, so it defaults OFF; the kill switch
  // AIVO_KILL_ADMIN_DASHBOARDS_V3 derives automatically. It does not replace
  // orgAdminV2, which still decides who gets the administration workspace.
  adminDashboardsV3: "AIVO_FEATURE_ADMIN_DASHBOARDS_V3",
  // D15 "one product": one rollout gate per area, each default OFF, each with
  // its derived kill switch (AIVO_KILL_ONE_PRODUCT_<AREA>). With a gate off,
  // nothing an adult or visitor sees changes. None of them decides who may
  // open anything, and none switches another on. They do not replace
  // adultExperienceV2, iepCanonicalCutover or AIVO_AUTH_ENTRY_V2.
  oneProductAccess: "AIVO_FEATURE_ONE_PRODUCT_ACCESS",
  oneProductFamily: "AIVO_FEATURE_ONE_PRODUCT_FAMILY",
  oneProductEducator: "AIVO_FEATURE_ONE_PRODUCT_EDUCATOR",
  oneProductIep: "AIVO_FEATURE_ONE_PRODUCT_IEP",
  oneProductPublicSite: "AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE",
  districtReadinessCenter: "AIVO_FEATURE_DISTRICT_READINESS_CENTER",
  teacherWillTeachPreview: "AIVO_FEATURE_TEACHER_WILL_TEACH_PREVIEW",
  teacherTeachingPreview: "AIVO_FEATURE_TEACHER_TEACHING_PREVIEW",
  // Planning Assistant program: platform master + one flag per workflow.
  // Both workflows require planningAssistant AND their own flag; kill
  // switches derive automatically and are honored by this base resolver.
  planningAssistant: "AIVO_FEATURE_PLANNING_ASSISTANT",
  syllabusAssistant: "AIVO_FEATURE_SYLLABUS_ASSISTANT",
  holidayLearningAssistant: "AIVO_FEATURE_HOLIDAY_LEARNING_ASSISTANT",
  // ADR 0024: deterministic dual-model routing in ai-svc (default tutoring
  // pool + advanced reasoning pool). Disabled by default; the staged rollout
  // is a separate ladder env (AIVO_DUAL_MODEL_ROLLOUT_STAGE) and the kill
  // switch AIVO_KILL_DUAL_MODEL_ROUTING derives automatically.
  dualModelRouting: "AIVO_FEATURE_DUAL_MODEL_ROUTING",
  // Personalized Lesson Explainer (ADR 0017): the optional ~90s pre-lesson
  // preview. Kill switch AIVO_KILL_LESSON_EXPLAINERS derives automatically.
  personalizedLessonExplainers: "AIVO_FEATURE_LESSON_EXPLAINERS",
  // Pilot-only: per-session explainer asset rows (deletion/retention
  // isolation). Requires personalizedLessonExplainers; budget-capped via
  // AIVO_EXPLAINER_SESSION_UNIQUE_DAILY_CAP.
  sessionUniqueExplainers: "AIVO_FEATURE_SESSION_UNIQUE_EXPLAINERS",
  // Explicit pilot gate for the deterministic storyboard explainer. It is an
  // OR alongside personalizedLessonExplainers (either flag enables the
  // explainer), so a pilot cohort can be opened without flipping the GA flag.
  // Rollout gate, so it defaults OFF; the AIVO_KILL_LESSON_EXPLAINERS kill
  // switch still beats both flags, and this key derives its own
  // AIVO_KILL_LESSON_EXPLAINER_STORYBOARD_PILOT kill.
  lessonExplainerStoryboardPilot: "AIVO_FEATURE_LESSON_EXPLAINER_STORYBOARD_PILOT",
  // Ed-Fi SEDM 6.1 early-access export adapter (docs/iep-platform/
  // INTEROPERABILITY_PLAN.md). integration-svc EXPORT-only adapter reading
  // iep-svc's canonical HTTP read APIs (never sped_* tables directly).
  // Dark-launch default OFF per tenant: the upstream Ed-Fi data-standard
  // domain is itself early access and unpinned upstream.
  edfiSedm61: "AIVO_FEATURE_EDFI_SEDM_61",
  // Complete Learning Experience E1–E5 (Oct 2026). Rollout gates, default OFF;
  // disabling preserves existing work (reads/export/erasure keep working).
  coLearningCoach: "AIVO_FEATURE_CO_LEARNING_COACH",
  learnerProjectsPortfolio: "AIVO_FEATURE_LEARNER_PROJECTS_PORTFOLIO",
  classroomLiveSessions: "AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS",
  offlineLearningPackages: "AIVO_FEATURE_OFFLINE_LEARNING_PACKAGES",
  learnerVoice: "AIVO_FEATURE_LEARNER_VOICE",
  // District IEP replacement platform cutover (docs/iep-platform/
  // DATA_MIGRATION_PLAN.md §Pipeline step 7). Per-tenant: OFF (default)
  // leaves a tenant on the legacy apps/web Living IEP write paths unchanged;
  // ON retires every legacy IEP WRITE route (apps/web, family-svc, and
  // identity-svc's district IEP writer) as a typed 410 naming the canonical
  // services/iep-svc replacement route, while reads keep serving during the
  // compatibility window. Always resolved per tenant via the
  // district_settings override this package's tenant-flag resolver already
  // serves (Sprint B2), never a global rollout switch.
  iepCanonicalCutover: "AIVO_FEATURE_IEP_CANONICAL_CUTOVER",
  // Household multi-learner billing: the graduated additional-learner
  // discount ladder (policy household-graduated.v3, positions 1/2/3/4/5+ →
  // 0/15/25/35/40%). Enforcement owner: services/billing-svc/src/lib/
  // household-billing.ts (householdDiscountPolicyEnabled — same truthy/falsy
  // vocabulary; ABSENT resolves ON outside production and OFF in production,
  // so dev/test exercise the real ladder while production dark-launches via
  // the configmap). OFF keeps the per-learner subscription model fully in
  // force with every paid position priced at list (0% off, ledger version
  // household-flat-list.v1); entitlements and learner access never read
  // discount state, so the flag can flip either way without touching access.
  householdDiscountPolicy: "AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY",
  // task-support@v1 (word problems, sentence construction, tense/time):
  // binds an APPROVED, objective-aligned item into prepared lessons.
  // Default OFF. Disabling stops new bindings only; already-bound sessions
  // keep scoring, drafts and receipts (work is preserved).
  taskSupportBinding: "AIVO_FEATURE_TASK_SUPPORT_BINDING",
  // teaching-program/v1: target-bound teaching programs (explain → worked
  // model → guided → reteach → fresh independent check) become eligible in
  // lesson selection, realized per learner from the governed interest
  // decision. Rollout gate, default OFF: OFF serves the registered authored
  // rotation exactly as before; sessions already served keep their lesson.
  teachingPrograms: "AIVO_FEATURE_TEACHING_PROGRAMS",
  // scored-lesson/v1: objective-bound scored lessons (worked model, guided
  // item, independent check, transfer, reserve recheck and delayed forms)
  // become eligible in lesson selection for their exact skill. Rollout
  // gate, default OFF: OFF serves the authored rotation and studio practice
  // exactly as before. ON while the lesson's forms are not yet approved by
  // qualified reviewers serves it as practice only (no graph evidence).
  scoredLessons: "AIVO_FEATURE_SCORED_LESSONS",
  // studio-practice/v1: compiled, unscored practice lessons that make a
  // teaching studio reachable for a skill no authored lesson teaches.
  // Selected only when the objective names that exact skill and no authored
  // target or bridge lesson matches; practice-only, so a completion records
  // no skill-graph evidence. Served only in authored_only serving. Where a
  // tutor has no authored lesson for a grade range, its practice lessons
  // for that range are served there (tutor list: practice only). Default ON (product
  // decision 2026-11-11, so the studios can be reached and seen working).
  // The wrapper copy around each studio is generated. The repository owner
  // approved it on 2026-11-14 (owner attestation: practice_copy_review in
  // docs/teaching-studios/studio-kind-checklist.json), except Nova's two
  // pinned-studio lessons (finance_ledger, logic_graph), added later that day
  // and reviewed by no one (practice_copy_review.pending_review); no
  // qualified-educator review is recorded. Turn off per tenant with "false": OFF serves the
  // authored rotation exactly as before.
  studioPracticeLessons: "AIVO_FEATURE_STUDIO_PRACTICE_LESSONS",
  // Cross-domain learning transfer (cross-domain-support-plan/v1): this
  // learner's qualified evidence in OTHER subjects may shape presentation
  // and add reviewed bridges in the target lesson; target-side trials are
  // recorded as transfer hypotheses. Default ON (product decision
  // 2026-11-09, after the three v2 relations were human-reviewed): it still
  // serves only digest-matched reviewed relations and only for learners with
  // personalization consent and no decline. Never credits, blocks or
  // demotes. Turn off per tenant with "false", or everywhere with
  // AIVO_KILL_CROSS_DOMAIN_SUPPORT; OFF serves lessons exactly as before.
  crossDomainSupport: "AIVO_FEATURE_CROSS_DOMAIN_SUPPORT",
  // DV3 parent homeschool curriculum workspace (family-svc /api/parent/
  // curriculum/*): a parent of a learner with no school enrollment uploads,
  // edits and publishes a home curriculum. Default OFF; a tenant turns it on
  // with district_settings.feature_overrides.parentHomeschoolCurriculum, and
  // AIVO_KILL_CURRICULUM_PARENT_HOMESCHOOL stops it everywhere, overrides
  // included.
  parentHomeschoolCurriculum: "AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL",
  // P8 whole-learner HEALTH and SEL content (Harmony HAR-* and Vigor VIG-*
  // families) — the release gate. Default OFF everywhere: learning-svc
  // serves no health/SEL task to any tenant, whatever the district's
  // approval says, and records any answer to one neutrally. ON only after
  // the content is signed off; the sensitive subset (VIG-LIT sensitivity !=
  // general, the feelings check-ins) additionally needs the district's
  // approval in district_settings.feature_overrides.
  wholeLearnerHealthSel: "AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL",
  // Special-needs fix (DV3; decisions D5, D13): family-svc serves an AAC
  // core word set in a language no bilingual speech-language pathologist
  // has reviewed. Default OFF: the learner gets the English set, labelled
  // English, and the parent is told. Stays off until the named bilingual
  // SLP signs the set.
  aacUnreviewedCoreVocabulary: "AIVO_FEATURE_AAC_UNREVIEWED_CORE_VOCABULARY",
} as const;

export type EnterpriseFlagKey = keyof typeof ENTERPRISE_FLAG_ENV_VARS;

export type EnterpriseFeatureFlags = Record<EnterpriseFlagKey, boolean>;

/**
 * Kill-switch env name for a manifest flag: `AIVO_KILL_<NAME>` derives from
 * the flag env by dropping the `AIVO_FEATURE_` prefix (same derivation as
 * tenant-flags' killSwitchEnvVar, kept here so the BASE resolver can apply
 * it; tenant-flags re-exports this one).
 */
export function enterpriseKillSwitchEnvVar(key: EnterpriseFlagKey): string {
  return `AIVO_KILL_${ENTERPRISE_FLAG_ENV_VARS[key].replace(/^AIVO_FEATURE_/, "")}`;
}

/**
 * Kill switches are applied HERE, in the one base resolver, not only in the
 * tenant-override layer: every server gate that calls bare
 * `resolveEnterpriseFlags(process.env)` (holiday routes, WhyLesson
 * assembly, will-teach, readiness rollup) must honor `AIVO_KILL_<NAME>`,
 * or the documented "one env stops the feature everywhere at once"
 * contract silently holds only for tenant-resolved callers. Kill wins over
 * the feature env AND the default; the tenant resolver re-applies it after
 * overrides (idempotent), keeping "kill beats an ON override" intact.
 */
function applyKillSwitches(
  source: Record<string, string | undefined>,
  flags: EnterpriseFeatureFlags,
): EnterpriseFeatureFlags {
  for (const key of Object.keys(ENTERPRISE_FLAG_ENV_VARS) as EnterpriseFlagKey[]) {
    if (readBooleanFromSource(source, enterpriseKillSwitchEnvVar(key), false)) {
      flags[key] = false;
    }
  }
  return flags;
}

export function resolveEnterpriseFlags(
  source: Record<string, string | undefined> = typeof process !== "undefined" && process?.env
    ? (process.env as Record<string, string | undefined>)
    : {},
): EnterpriseFeatureFlags {
  return applyKillSwitches(source, {
    learnerExperienceV2: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.learnerExperienceV2, false),
    adultExperienceV2: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.adultExperienceV2, false),
    learnerStageV1: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.learnerStageV1, false),
    learnerSubjectsV1: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.learnerSubjectsV1, false),
    problemSessionLedger: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.problemSessionLedger,
      false,
    ),
    tutorSurfaceProtocol: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.tutorSurfaceProtocol,
      false,
    ),
    profileRecommendationsV2: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.profileRecommendationsV2,
      false,
    ),
    // ONE authoritative resolution (kill-switch semantics; see
    // resolveDistrictEnterpriseMode). Every reader resolves through the same
    // function: this manifest, districtEnterpriseModeEnabled (admin-svc route
    // gate + web layout), and tenant-svc's 409 gate. The effective state can
    // never fork by call site again (2026-08 outage:
    // this key defaulted false while districtEnterpriseModeEnabled defaulted
    // production-off/dev-on, and the two disagreed with the flag console's
    // documented GA default of true).
    districtEnterpriseMode: resolveDistrictEnterpriseMode(source).enabled,
    // Enforcement owner: packages/security/src/flags.ts
    // (ADMIN_ENTERPRISE.DELEGATED_ADMIN_RBAC_V2 → identity-svc / admin guards).
    // This manifest key is a read-model of the SAME env var with the SAME
    // default semantics (ON in production, OFF elsewhere; see
    // loadAdminEnterpriseFlags) so the admin flag console reports the
    // enforced value instead of a stale duplicate.
    delegatedAdminRbacV2: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.delegatedAdminRbacV2,
      source.NODE_ENV === "production",
    ),
    sisSync: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.sisSync, false),
    lti13: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.lti13, false),
    dataGovernanceCenter: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.dataGovernanceCenter,
      false,
    ),
    responsibleAiGuardrails: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.responsibleAiGuardrails,
      false,
    ),
    advancedContentGenerators: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.advancedContentGenerators,
      false,
    ),
    tutorAgenticMode: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.tutorAgenticMode,
      false,
    ),
    monitorAgenticMode: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.monitorAgenticMode,
      false,
    ),
    // Default TRUE: this IS the shipped production onboarding baseline, so the
    // flag is a KILL-SWITCH, not a rollout gate. Defaulting it off meant any
    // environment that failed to mount the configmap silently locked out a
    // shipped feature (exactly the class of outage AIVO-P0-01 documented).
    adaptiveBaselineV2: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.adaptiveBaselineV2,
      true,
    ),
    // Default TRUE (kill-switch): the baseline pool is LLM-personalized from
    // the parent + care-team assessments whenever ai-svc and a parent
    // assessment exist; the reviewed bank is always the fallback, so the OFF
    // state and every failure mode are the tested bank path.
    baselineLlmPersonalization: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.baselineLlmPersonalization,
      true,
    ),
    generatedLessons: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.generatedLessons,
      false,
    ),
    stageRealSpeechCapture: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.stageRealSpeechCapture,
      false,
    ),
    legacyClientBaseline: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.legacyClientBaseline,
      false,
    ),
    evidenceProfileSynthesis: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.evidenceProfileSynthesis,
      true,
    ),
    // AIVO Focus rollout gates: default OFF (server-entitlement-driven
    // clients see Focus only when the deployment opts a stage in; see
    // docs/focus/rollout.md for the 8-step order these flags gate).
    focusSessions: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.focusSessions, false),
    focusIosShields: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.focusIosShields,
      false,
    ),
    focusAndroidPinning: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.focusAndroidPinning,
      false,
    ),
    focusManagedAndroid: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.focusManagedAndroid,
      false,
    ),
    // Default TRUE (kill-switch, adaptiveBaselineV2 pattern): v2 is THE
    // shipped Focus session protocol; the flag exists so operators can force
    // v1-only acceptance during an incident. In-flight v2 sessions are never
    // stranded by flipping it: they settle through their idempotent
    // terminal path (release verify / lazy max-duration expiry).
    focusSessionV2Protocol: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.focusSessionV2Protocol,
      true,
    ),
    // Classroom Sync (ADR 0044): all default OFF, dark-launch first.
    classroomSync: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.classroomSync, false),
    classroomSyncSubmissions: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.classroomSyncSubmissions,
      false,
    ),
    classroomSyncFocus: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.classroomSyncFocus,
      false,
    ),
    classroomSyncNotifications: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.classroomSyncNotifications,
      false,
    ),
    classroomSyncCalendars: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.classroomSyncCalendars,
      false,
    ),
    // Syllabus-sync program: kill switch defaults ON; surfaces dark-launch.
    curriculumTargetV2: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.curriculumTargetV2,
      true,
    ),
    whyLessonPanel: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.whyLessonPanel, false),
    holidayPlans: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.holidayPlans, false),
    orgAdminV2: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.orgAdminV2, false),
    adminDashboardsV3: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.adminDashboardsV3,
      false,
    ),
    // D15 area gates: all default OFF.
    oneProductAccess: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.oneProductAccess,
      false,
    ),
    oneProductFamily: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.oneProductFamily,
      false,
    ),
    oneProductEducator: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.oneProductEducator,
      false,
    ),
    oneProductIep: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.oneProductIep, false),
    oneProductPublicSite: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.oneProductPublicSite,
      false,
    ),
    districtReadinessCenter: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.districtReadinessCenter,
      false,
    ),
    teacherWillTeachPreview: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.teacherWillTeachPreview,
      false,
    ),
    teacherTeachingPreview: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.teacherTeachingPreview,
      source.NODE_ENV !== "production",
    ),
    planningAssistant: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.planningAssistant,
      false,
    ),
    syllabusAssistant: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.syllabusAssistant,
      false,
    ),
    holidayLearningAssistant: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.holidayLearningAssistant,
      false,
    ),
    dualModelRouting: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.dualModelRouting,
      false,
    ),
    personalizedLessonExplainers: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.personalizedLessonExplainers,
      false,
    ),
    sessionUniqueExplainers: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.sessionUniqueExplainers,
      false,
    ),
    // Rollout gate, not a kill switch: default FALSE so an absent ConfigMap
    // entry keeps the pilot closed rather than opening it silently.
    lessonExplainerStoryboardPilot: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.lessonExplainerStoryboardPilot,
      false,
    ),
    edfiSedm61: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.edfiSedm61, false),
    coLearningCoach: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.coLearningCoach, false),
    learnerProjectsPortfolio: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.learnerProjectsPortfolio, false),
    classroomLiveSessions: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.classroomLiveSessions, false),
    offlineLearningPackages: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.offlineLearningPackages, false),
    learnerVoice: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.learnerVoice, false),
    taskSupportBinding: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.taskSupportBinding, false),
    teachingPrograms: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.teachingPrograms, false),
    scoredLessons: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.scoredLessons, false),
    studioPracticeLessons: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.studioPracticeLessons, true),
    crossDomainSupport: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.crossDomainSupport, true),
    parentHomeschoolCurriculum: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.parentHomeschoolCurriculum, false),
    wholeLearnerHealthSel: readBooleanFromSource(source, ENTERPRISE_FLAG_ENV_VARS.wholeLearnerHealthSel, false),
    aacUnreviewedCoreVocabulary: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.aacUnreviewedCoreVocabulary,
      false,
    ),
    iepCanonicalCutover: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.iepCanonicalCutover,
      false,
    ),
    // Mirrors billing-svc's own parser (householdDiscountPolicyEnabled):
    // absent → ON outside production so dev/test exercise the real ladder,
    // OFF in production until the rollout flips the configmap value.
    householdDiscountPolicy: readBooleanFromSource(
      source,
      ENTERPRISE_FLAG_ENV_VARS.householdDiscountPolicy,
      source.NODE_ENV !== "production",
    ),
  });
}

// ---------------------------------------------------------------------------
// AIVO Focus global kill switch.
// ---------------------------------------------------------------------------

/**
 * The Focus flag family, as one list so the global kill and the rollout
 * tooling can never miss a member when a new Focus flag is added.
 */
export const FOCUS_FLAG_KEYS = [
  "focusSessions",
  "focusIosShields",
  "focusAndroidPinning",
  "focusManagedAndroid",
  "focusSessionV2Protocol",
] as const satisfies readonly EnterpriseFlagKey[];

/**
 * `AIVO_KILL_FOCUS`, the ONE env var that stops the whole Focus feature
 * family at once (on top of the per-flag `AIVO_KILL_FOCUS_*` switches the
 * tenant resolver already derives via {@link killSwitchEnvVar}-style naming).
 *
 * Semantics (design invariant, a kill can never strand a child):
 *   - Blocks NEW Focus session starts everywhere, instantly.
 *   - NEVER strands active sessions: sessions already running keep their
 *     pinned policy and settle through their idempotent terminal path
 *     (completion, verified adult release, or lazy max-duration expiry).
 *     Emergency exit, breaks, and accessibility tools are never flag-gated.
 */
export const FOCUS_GLOBAL_KILL_ENV_VAR = "AIVO_KILL_FOCUS";

/** True when the operator has pulled the global Focus kill switch. */
export function isFocusGloballyKilled(
  source: Record<string, string | undefined> = typeof process !== "undefined" && process?.env
    ? (process.env as Record<string, string | undefined>)
    : {},
): boolean {
  return readBooleanFromSource(source, FOCUS_GLOBAL_KILL_ENV_VAR, false);
}

/**
 * Process-wide snapshot resolved once at import time. Kept as a plain
 * delegation to {@link resolveEnterpriseFlags} so the snapshot and the
 * per-request resolver can never drift (the delegatedAdminRbacV2 default,
 * for example, is env-dependent).
 */
export const enterpriseFeatureFlags: EnterpriseFeatureFlags = resolveEnterpriseFlags();

// ---------------------------------------------------------------------------
// districtEnterpriseMode: ONE authoritative deployment contract.
// ---------------------------------------------------------------------------

/**
 * How the district enterprise capability resolved from the environment.
 * `configError` is the fail-closed signal: the env var was PRESENT but
 * unparseable, so the deployment is misconfigured. Consumers must treat the
 * capability as disabled AND surface the error at boot/readiness (admin-svc
 * /ready reports a failing `district_flag_config` check), never silently
 * fall back to a default.
 */
export interface DistrictEnterpriseModeResolution {
  /** Effective on/off state the deployment must enforce. */
  enabled: boolean;
  /** "default" when the env var is absent; "env" when a value was present. */
  source: "default" | "env";
  /** The raw env value, when one was present. */
  raw?: string;
  /** Set exactly when the present value is invalid (fail closed). */
  configError?: string;
}

/**
 * districtEnterpriseMode gate for the district reporting suite (tenant-svc
 * district / school / class / roster routes, admin-svc district- and
 * school-overview + reports, and the web `/admin/district` console).
 *
 * The district console is GA, so this flag is a KILL SWITCH, not a rollout
 * gate (2026-08 /admin outage repair: the old "OFF in production when
 * unset" default made a missing ConfigMap mount silently 404 a shipped
 * customer capability while the web half stayed on):
 *
 *   - ABSENT         → enabled (shipped default), in EVERY NODE_ENV.
 *   - explicit falsy  → disabled, the one deliberate way to turn it off.
 *   - explicit truthy → enabled.
 *   - INVALID value   → fail closed: `enabled: false` plus `configError`,
 *                       which admin-svc readiness surfaces as a failing
 *                       check so a misconfigured rollout stalls loudly
 *                       instead of shipping a silently-degraded pod.
 */
export function resolveDistrictEnterpriseMode(
  source: Record<string, string | undefined> = typeof process !== "undefined" && process?.env
    ? (process.env as Record<string, string | undefined>)
    : {},
): DistrictEnterpriseModeResolution {
  const envVar = ENTERPRISE_FLAG_ENV_VARS.districtEnterpriseMode;
  const raw = source[envVar];
  if (raw === undefined || raw === null) {
    return { enabled: true, source: "default" };
  }
  const normalized = String(raw).trim().toLowerCase();
  if (TRUTHY_VALUES.has(normalized)) {
    return { enabled: true, source: "env", raw: String(raw) };
  }
  if (FALSY_VALUES.has(normalized)) {
    return { enabled: false, source: "env", raw: String(raw) };
  }
  return {
    enabled: false,
    source: "env",
    raw: String(raw),
    configError:
      `${envVar} has the invalid value ${JSON.stringify(String(raw))}; expected one of ` +
      `1/true/yes/on (enable) or 0/false/no/off (disable). Failing closed: the district ` +
      `enterprise capability is treated as disabled until the value is corrected in the ` +
      `aivo-enterprise-flags ConfigMap (backend) / aivo-web-flags ConfigMap (web).`,
  };
}

/** Effective district-enterprise state (see {@link resolveDistrictEnterpriseMode}). */
export function districtEnterpriseModeEnabled(
  source: Record<string, string | undefined> = typeof process !== "undefined" && process?.env
    ? (process.env as Record<string, string | undefined>)
    : {},
): boolean {
  return resolveDistrictEnterpriseMode(source).enabled;
}

// ---------------------------------------------------------------------------
// Sprint 12: admin surface metadata. Pairs every flag with a human-
// readable label, description, and risk band so the platform-admin
// feature-flag UI can render a calm read-only inventory instead of
// guessing what AIVO_FEATURE_... env vars mean.
// ---------------------------------------------------------------------------

export type FlagRiskBand = "low" | "medium" | "high";

export interface FlagMeta {
  key: EnterpriseFlagKey;
  envVar: string;
  label: string;
  description: string;
  /** Where the flag's reach lives, used as the section heading. */
  surface: "ai" | "enterprise" | "integrations" | "ux";
  riskBand: FlagRiskBand;
  defaultValue: boolean;
}

const adultExperience = "adultExperienceV2" as const;

export const ENTERPRISE_FLAG_META: Record<EnterpriseFlagKey, FlagMeta> = {
  learnerExperienceV2: {
    key: "learnerExperienceV2",
    envVar: ENTERPRISE_FLAG_ENV_VARS.learnerExperienceV2,
    label: "Learner experience v2",
    description: "Use the age-respectful learner experience and grade-free Studio task projection.",
    surface: "ux",
    riskBand: "medium",
    defaultValue: false,
  },
  adultExperienceV2: {
    key: adultExperience,
    envVar: ENTERPRISE_FLAG_ENV_VARS[adultExperience],
    label: "Adult experience v2",
    description: "Use the shared adult experience with the existing server access rules.",
    surface: "ux",
    riskBand: "medium",
    defaultValue: false,
  },
  learnerStageV1: {
    key: "learnerStageV1",
    envVar: ENTERPRISE_FLAG_ENV_VARS.learnerStageV1,
    label: "Learner stage v1",
    description: "Opt-in bounded lesson frame. Kill switch restores the legacy frame without changing session authority.",
    surface: "ux",
    riskBand: "medium",
    defaultValue: false,
  },
  learnerSubjectsV1: {
    key: "learnerSubjectsV1",
    envVar: ENTERPRISE_FLAG_ENV_VARS.learnerSubjectsV1,
    label: "Learner subjects browser v1",
    description: "Opt-in subject-first Learn page (subject, topic area, skill) behind D12. Default off; kill switch restores the existing Learn page.",
    surface: "ux",
    riskBand: "medium",
    defaultValue: false,
  },
  problemSessionLedger: {
    key: "problemSessionLedger",
    envVar: ENTERPRISE_FLAG_ENV_VARS.problemSessionLedger,
    label: "Problem session ledger",
    description:
      "Persists every baseline / tutor / homework attempt into the problem-session ledger so cross-surface analytics can replay them.",
    surface: "enterprise",
    riskBand: "low",
    defaultValue: true,
  },
  tutorSurfaceProtocol: {
    key: "tutorSurfaceProtocol",
    envVar: ENTERPRISE_FLAG_ENV_VARS.tutorSurfaceProtocol,
    label: "Tutor surface protocol",
    description:
      "Enables the structured tutor-response protocol with strict surface validation. Required for geometry / scratchpad workspaces.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: true,
  },
  profileRecommendationsV2: {
    key: "profileRecommendationsV2",
    envVar: ENTERPRISE_FLAG_ENV_VARS.profileRecommendationsV2,
    label: "Profile recommendations v2",
    description:
      "Brain-svc recommendation pipeline that scores accommodations + special interests jointly.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: true,
  },
  districtEnterpriseMode: {
    key: "districtEnterpriseMode",
    envVar: ENTERPRISE_FLAG_ENV_VARS.districtEnterpriseMode,
    label: "District enterprise mode",
    description:
      "Activates district-scoped tenant routing, SSO / SCIM integration tabs, and the district admin reporting suite.",
    surface: "enterprise",
    riskBand: "high",
    defaultValue: true,
  },
  delegatedAdminRbacV2: {
    key: "delegatedAdminRbacV2",
    envVar: ENTERPRISE_FLAG_ENV_VARS.delegatedAdminRbacV2,
    label: "Delegated admin RBAC v2",
    description:
      "identity-svc enforces per-admin capability grants (delegated_admin_grants: normalized, scoped to tenant/district/school, revocable, expirable) unioned with the static role→permission matrix on the district/school admin routes, with capability-based BFF guards and the unified admin shell resolving through packages/security/src/flags.ts (same env var). Grants are managed + audited via /api/admin/grants. Off → legacy coarse role gating only.",
    surface: "enterprise",
    riskBand: "high",
    defaultValue: true,
  },
  sisSync: {
    key: "sisSync",
    envVar: ENTERPRISE_FLAG_ENV_VARS.sisSync,
    label: "SIS sync",
    description: "Two-way roster sync with Clever / Classlink. When off, rostering is CSV-only.",
    surface: "integrations",
    riskBand: "high",
    defaultValue: false,
  },
  lti13: {
    key: "lti13",
    envVar: ENTERPRISE_FLAG_ENV_VARS.lti13,
    label: "LTI 1.3",
    description: "LTI 1.3 launch endpoints for embedding AIVO inside an LMS.",
    surface: "integrations",
    riskBand: "medium",
    defaultValue: false,
  },
  dataGovernanceCenter: {
    key: "dataGovernanceCenter",
    envVar: ENTERPRISE_FLAG_ENV_VARS.dataGovernanceCenter,
    label: "Data governance center",
    description: "DSAR / retention / data-inventory tooling under /admin/platform/compliance.",
    surface: "enterprise",
    riskBand: "low",
    // GA: shipped and enabled in production (feature-flags-configmap.yaml sets
    // AIVO_FEATURE_DATA_GOVERNANCE_CENTER=true). This metadata documents the
    // production default; the runtime resolver stays opt-in per environment.
    defaultValue: true,
  },
  responsibleAiGuardrails: {
    key: "responsibleAiGuardrails",
    envVar: ENTERPRISE_FLAG_ENV_VARS.responsibleAiGuardrails,
    label: "Responsible-AI guardrails",
    description:
      "Sprint 4 baseline safety gate, content-generation evaluator, and tutor warn-mode checks. Off → fail open.",
    surface: "ai",
    riskBand: "medium",
    // GA: shipped and enabled in production (configmap sets
    // AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS=true). Documents the production
    // default; the runtime resolver stays opt-in per environment.
    defaultValue: true,
  },
  advancedContentGenerators: {
    key: "advancedContentGenerators",
    envVar: ENTERPRISE_FLAG_ENV_VARS.advancedContentGenerators,
    label: "Advanced content generators",
    description:
      "Subject-specific generators (math word problems, science investigations, ELA passages). Off → use generic lesson generator.",
    surface: "ai",
    riskBand: "medium",
    // GA: shipped and enabled in production (configmap sets
    // AIVO_FEATURE_ADVANCED_CONTENT_GENERATORS=true). Documents the production
    // default; the runtime resolver stays opt-in per environment.
    defaultValue: true,
  },
  tutorAgenticMode: {
    key: "tutorAgenticMode",
    envVar: ENTERPRISE_FLAG_ENV_VARS.tutorAgenticMode,
    label: "Agentic tutor mode (eval-gated, all subjects)",
    description:
      "In-lesson tutor agent loop: the tutor observes each answer and may insert scaffolds, remediation, or breaks. Implemented for all 14 tutors (services/tutor-svc/src/agent + services/ai-svc/src/ai_svc/agent, session route /api/tutor/agent/session/*); deterministic player when off. Code default stays false (runtime opt-in); enabled in aivo-enterprise-flags after main build run 43884430886 sealed a passing post-image-http scorecard for all 14 tutors. Production/staging boot verification still fails closed without a sealed scorecard bound to the exact deployed image digests (AGENT_SCORECARD_PATH / AGENT_IMAGE_DIGEST) with every enabled tutor passing.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: false,
  },
  monitorAgenticMode: {
    key: "monitorAgenticMode",
    envVar: ENTERPRISE_FLAG_ENV_VARS.monitorAgenticMode,
    label: "Agentic Main Brain monitor (scorecard-gated)",
    description:
      "Bounded LLM annotation layer over the deterministic Main Brain monitor (services/recommendation-svc/src/services/monitor-agent.ts): pre-fetched learner context only, strict output schema, proposal-only. Defaults OFF; with the flag on, shadow mode is the runtime ceiling until a passing production scorecard for monitor-agent@MONITOR_AGENT_VERSION exists in model_scorecards (CI gate scripts/check-model-scorecards.mjs blocks enabling without one). AIVO_MONITOR_AGENT_SHADOW=true forces observe-only canary mode. The deterministic monitor is always the availability floor.",
    surface: "ai",
    riskBand: "high",
    defaultValue: false,
  },
  adaptiveBaselineV2: {
    key: "adaptiveBaselineV2",
    envVar: ENTERPRISE_FLAG_ENV_VARS.adaptiveBaselineV2,
    label: "Adaptive baseline v2 (server-authoritative)",
    description:
      "Routes the learner baseline through the server-authoritative adaptive session (assessment-svc /api/baseline/*): no client-owned item bank, render-safe items, server-side scoring, immutable bank snapshot, item-by-item selection. ON in production (this IS the production onboarding baseline; the k8s configmap sets it). Acts as a kill-switch: OFF makes assessment-svc answer 503 feature_disabled and the web onboarding routes fall back to the legacy local baseline. Requires ASSESSMENT_SVC_URL.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: true,
  },
  baselineLlmPersonalization: {
    key: "baselineLlmPersonalization",
    envVar: ENTERPRISE_FLAG_ENV_VARS.baselineLlmPersonalization,
    label: "Baseline LLM personalization",
    description:
      "Dev/test-only pool generation for the adaptive baseline, governed by the psychometric contract: wholly-generated items have no calibrated blueprint, so they are NEVER served for scored measurement and NEVER move theta in any environment. The flag alone does nothing: pool generation additionally requires AIVO_BASELINE_ALLOW_UNCALIBRATED_POOL=true and is refused outright in production/staging (evaluateScoredPoolPersonalization); when it runs, generated items ride in the session snapshot as held-for-offline-calibration material only, and the reviewed calibrated bank remains the sole scored source. The certified path for AI personalization of SCORED items is the blueprint-preserving presenter under AIVO_BASELINE_ITEM_MODE (sealed-scorecard gated). Kill-switch semantics retained: OFF disables generation everywhere.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: true,
  },
  generatedLessons: {
    key: "generatedLessons",
    envVar: ENTERPRISE_FLAG_ENV_VARS.generatedLessons,
    label: "Generated lesson scripts (kill switch)",
    description:
      "Back-compat KILL SWITCH for the LLM Lesson Shell pipeline: explicitly setting this flag false forces AIVO_LESSON_SCRIPT_MODE to authored_only regardless of the mode value: one env flip stops all generation. It never enables generation by itself: AIVO_LESSON_SCRIPT_MODE (authored_only | llm_preferred | llm_required, default authored_only) is the enablement mechanism, and llm modes are certification-gated: learning-svc refuses to boot in production/staging without a sealed generated-lesson scorecard bound to the exact image digest, prompt version, and model policy (docs/quality/generated-lesson-scorecard.schema.json; pnpm lesson:eval:verify). Quality-gated scripts serve from the generated_lesson_scripts ledger; an authored fallback always persists+events its typed reason (lesson.source_served), never silently.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: false,
  },
  stageRealSpeechCapture: {
    key: "stageRealSpeechCapture",
    envVar: ENTERPRISE_FLAG_ENV_VARS.stageRealSpeechCapture,
    label: "Learner Stage real speech capture",
    description:
      "Speak steps on the Learner Stage record real microphone audio instead of the designed simulated recording (2.2–2.6 s + waveform). Stays OFF until the guardian consent flow ships (docs/stage-implementation/ADR-003-known-gaps.md). The tap-to-continue fallback is permanent and never gated by this flag.",
    surface: "ux",
    riskBand: "high",
    defaultValue: false,
  },
  legacyClientBaseline: {
    key: "legacyClientBaseline",
    envVar: ENTERPRISE_FLAG_ENV_VARS.legacyClientBaseline,
    label: "Legacy client-authoritative baseline",
    description:
      "Re-enables the retired /api/assessments/adaptive-baseline/* routes (client-supplied item bank + client-scored correctness). OFF → the routes return 410 Gone and the server-authoritative /api/baseline/* path is the only baseline (ADR 0009 §5). Exists solely as a migration-window escape hatch.",
    surface: "enterprise",
    riskBand: "high",
    defaultValue: false,
  },
  evidenceProfileSynthesis: {
    key: "evidenceProfileSynthesis",
    envVar: ENTERPRISE_FLAG_ENV_VARS.evidenceProfileSynthesis,
    label: "Evidence-ledger profile synthesis",
    description:
      "assessment-svc materialises the assessment_evidence ledger + bundle snapshots and serves synthesized learner-adaptive-profile revisions with field-level provenance and human review (ADR 0009 §§1–3). Off → submissions still persist, but no synthesis runs.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: true,
  },
  focusSessions: {
    key: "focusSessions",
    envVar: ENTERPRISE_FLAG_ENV_VARS.focusSessions,
    label: "AIVO Focus sessions (master rollout)",
    description:
      "Master rollout gate for the AIVO Focus add-on session engine: with it OFF the server refuses to START new Focus sessions and clients render Focus as not-yet-available (client gating is server-entitlement-driven; mobile has no env flags by design). Rollout order + per-step flag flips: docs/focus/rollout.md. Incident control: AIVO_KILL_FOCUS is the global Focus kill: it blocks NEW session starts across the whole family but NEVER strands active sessions, which settle through their idempotent terminal path (completion, verified adult release, or lazy max-duration expiry); emergency exit, breaks, and accessibility tools are never flag-gated.",
    surface: "ux",
    riskBand: "high",
    defaultValue: false,
  },
  focusIosShields: {
    key: "focusIosShields",
    envVar: ENTERPRISE_FLAG_ENV_VARS.focusIosShields,
    label: "Focus iOS Screen Time shields",
    description:
      "Allows iOS devices to ENGAGE Family Controls / ManagedSettings shields for Focus sessions. OFF → iOS devices run honest Focus Guard only (in_app_focus_only) and readiness never advertises the shield tier. Hard external dependency: Apple's Family Controls DISTRIBUTION entitlement (docs/mobile-app/22-ios-family-controls.md). Readiness reporting stays failed-closed until the grant is recorded, so this flag must stay OFF in production until then. Kill (AIVO_KILL_FOCUS_IOS_SHIELDS or global AIVO_KILL_FOCUS): new sessions start guard-only; active shielded sessions settle normally: shields clear at their DeviceActivity interval end or lazy expiry, never stranding a child.",
    surface: "ux",
    riskBand: "high",
    defaultValue: false,
  },
  focusAndroidPinning: {
    key: "focusAndroidPinning",
    envVar: ENTERPRISE_FLAG_ENV_VARS.focusAndroidPinning,
    label: "Focus Android screen pinning",
    description:
      "Allows standard (unmanaged) Android devices to use OS screen pinning as the Focus protection tier (android_screen_pinning, always labelled as exitable via the device's own gesture, NEVER as a device lock). OFF → standard Android runs Focus Guard only. Kill semantics as the family: blocks new pinned sessions only; a session already pinned finishes and settles via its idempotent terminal path (the OS gesture always remains available to an adult).",
    surface: "ux",
    riskBand: "medium",
    defaultValue: false,
  },
  focusManagedAndroid: {
    key: "focusManagedAndroid",
    envVar: ENTERPRISE_FLAG_ENV_VARS.focusManagedAndroid,
    label: "Focus managed Android (Device Owner lock task)",
    description:
      "Enables the managed-Android Focus path: Android Enterprise QR provisioning into Device Owner, the 6-test lock-task verification suite, and the managed_android_lock_task tier ('Device locked to AIVO' may render ONLY after that verification passes, never from purchase or provisioning alone). OFF → no new managed provisioning or lock-task sessions; enrolled fleets keep policy sync. Kill (per-flag or global AIVO_KILL_FOCUS): blocks NEW lock-task sessions; devices already locked release through the verified release rail or lazy max-duration expiry. A kill never strands a locked device.",
    surface: "enterprise",
    riskBand: "high",
    defaultValue: false,
  },
  focusSessionV2Protocol: {
    key: "focusSessionV2Protocol",
    envVar: ENTERPRISE_FLAG_ENV_VARS.focusSessionV2Protocol,
    label: "Focus session protocol v2 acceptance (kill switch)",
    description:
      "Server acceptance of the Focus session v2 wire protocol (capability-verified session records + release-ack rail). Default TRUE: v2 IS the shipped protocol; this is a KILL SWITCH, not a rollout gate (adaptiveBaselineV2 pattern: a missing configmap must not silently break shipped sessions). Flipping OFF forces v1-only acceptance for NEW sessions; in-flight v2 sessions are never rejected mid-session: they settle through their idempotent terminal path. The global AIVO_KILL_FOCUS also forces this off (v1-only) as part of stopping the family.",
    surface: "ux",
    riskBand: "medium",
    defaultValue: true,
  },
  classroomSync: {
    key: "classroomSync",
    envVar: ENTERPRISE_FLAG_ENV_VARS.classroomSync,
    label: "Classroom Sync (external instructional sync)",
    description:
      "Master gate for LMS instructional-content sync (Google Classroom first): course discovery, classwork/material import, teacher review, learner classwork feed, parent read-only view, and platform health surfaces. OFF → no new instructional sync runs and all Classroom Sync routes answer feature_disabled; imported data is retained untouched.",
    surface: "integrations",
    riskBand: "medium",
    defaultValue: false,
  },
  classroomSyncSubmissions: {
    key: "classroomSyncSubmissions",
    envVar: ENTERPRISE_FLAG_ENV_VARS.classroomSyncSubmissions,
    label: "Classroom Sync submission-state read",
    description:
      "Allows read-only mirroring of eligible learner-submission state (turned in / returned) for connections whose district selected the classwork_submissions mode. OFF → submission chips render as 'Check in Classroom' links; no submission data is pulled.",
    surface: "integrations",
    riskBand: "medium",
    defaultValue: false,
  },
  classroomSyncFocus: {
    key: "classroomSyncFocus",
    envVar: ENTERPRISE_FLAG_ENV_VARS.classroomSyncFocus,
    label: "Classroom Sync instructional-focus influence",
    description:
      "Lets approved external classwork influence the learner's next AIVO instructional focus (teacher pin > due-soon > new material, always below the published-curriculum authority). OFF → the feed still renders but external items never steer lesson/tutor focus.",
    surface: "integrations",
    riskBand: "high",
    defaultValue: false,
  },
  classroomSyncNotifications: {
    key: "classroomSyncNotifications",
    envVar: ENTERPRISE_FLAG_ENV_VARS.classroomSyncNotifications,
    label: "Classroom Sync provider change notifications",
    description:
      "Enables Google Classroom Cloud Pub/Sub change-feed registrations and the push endpoint. OFF → polling reconciliation only (the reliability fallback that always stays on).",
    surface: "integrations",
    riskBand: "medium",
    defaultValue: false,
  },
  classroomSyncCalendars: {
    key: "classroomSyncCalendars",
    envVar: ENTERPRISE_FLAG_ENV_VARS.classroomSyncCalendars,
    label: "Classroom Sync LMS calendar import",
    description:
      "Imports term and break dates from Canvas and Schoology course calendars into the mapped classroom's calendar (Google Classroom exposes none). Requires classroomSync. An LMS calendar never overwrites a hand-entered, school or district calendar and never replaces terms with fewer. OFF → no calendar is read or imported; calendars already imported stay.",
    surface: "integrations",
    riskBand: "high",
    defaultValue: false,
  },
  curriculumTargetV2: {
    key: "curriculumTargetV2",
    envVar: ENTERPRISE_FLAG_ENV_VARS.curriculumTargetV2,
    label: "Canonical instructional target (Lesson Shell)",
    description:
      "KILL SWITCH for the primary Lesson Shell's live curriculum resolution (brain-svc resolver + Classroom Sync focus overlay). Default TRUE: the canonical target IS the shipped path. Flipping OFF stops the resolver/focus calls for new lesson prepares; sessions persist an honest feature_disabled degraded provenance instead of a fabricated school-sync claim.",
    surface: "ai",
    riskBand: "high",
    defaultValue: true,
  },
  whyLessonPanel: {
    key: "whyLessonPanel",
    envVar: ENTERPRISE_FLAG_ENV_VARS.whyLessonPanel,
    label: "Learner Why-This-Lesson panel",
    description:
      "The learner-facing 'Same goal, different path' panel (goal card + adaptation card + provenance) behind the existing WhyLesson chip. OFF → the chip renders its legacy single sentence verbatim; no dead surface.",
    surface: "ux",
    riskBand: "low",
    defaultValue: false,
  },
  holidayPlans: {
    key: "holidayPlans",
    envVar: ENTERPRISE_FLAG_ENV_VARS.holidayPlans,
    label: "Parent holiday learning plans",
    description:
      "Parent-approved break-learning plans: hub eligibility card, creation wizard, active daily plan, replan, and the learner's holiday launch card. OFF → the surfaces are absent (never dead buttons); server-side drafts persist untouched and active plans keep serving until their effective end per rollout notes.",
    surface: "ux",
    riskBand: "medium",
    defaultValue: false,
  },
  orgAdminV2: {
    key: "orgAdminV2",
    envVar: ENTERPRISE_FLAG_ENV_VARS.orgAdminV2,
    label: "District and school administration workspace",
    description: "Use the new customer administration shell, Home and section pages for verified districts and schools. Leave disabled to retain the existing console.",
    surface: "enterprise",
    riskBand: "medium",
    defaultValue: false,
  },
  adminDashboardsV3: {
    key: "adminDashboardsV3",
    envVar: ENTERPRISE_FLAG_ENV_VARS.adminDashboardsV3,
    label: "Rebuilt administration dashboards",
    description:
      "Show the rebuilt shell and Home for district, school and sponsor administrators. OFF → the current shell, Home and sponsor page render exactly as before; no route, read or permission changes with this flag.",
    surface: "enterprise",
    riskBand: "medium",
    defaultValue: false,
  },
  oneProductAccess: {
    key: "oneProductAccess",
    envVar: ENTERPRISE_FLAG_ENV_VARS.oneProductAccess,
    label: "One product: access frame",
    description:
      "Show the rebuilt access frame for sign-in, account entry, recovery, invitations, status pages and onboarding. OFF → every entry screen an adult or learner sees renders exactly as before. It does not decide who may sign in or open anything, and it does not replace AIVO_AUTH_ENTRY_V2: the rebuilt frame is offered only where that entry is already on.",
    surface: "enterprise",
    riskBand: "medium",
    defaultValue: false,
  },
  oneProductFamily: {
    key: "oneProductFamily",
    envVar: ENTERPRISE_FLAG_ENV_VARS.oneProductFamily,
    label: "One product: family workspace",
    description:
      "Show the rebuilt family workspace (one shell and home for parents, caregivers and the family plan pages). OFF → nothing a parent or caregiver sees changes; no route, read or permission changes with this flag. It does not decide who may open a page, and it moves independently of adultExperienceV2.",
    surface: "enterprise",
    riskBand: "medium",
    defaultValue: false,
  },
  oneProductEducator: {
    key: "oneProductEducator",
    envVar: ENTERPRISE_FLAG_ENV_VARS.oneProductEducator,
    label: "One product: educator workspace",
    description:
      "Show the rebuilt educator workspace and the shared learner record for teachers, therapists, school support roles and facilitators. OFF → nothing a staff member sees changes; no route, read or permission changes with this flag. It does not decide which roles are admitted.",
    surface: "enterprise",
    riskBand: "medium",
    defaultValue: false,
  },
  oneProductIep: {
    key: "oneProductIep",
    envVar: ENTERPRISE_FLAG_ENV_VARS.oneProductIep,
    label: "One product: IEP and assessments",
    description:
      "Show the rebuilt IEP interface and the adult assessment screens. OFF → nothing an adult sees changes. It chooses the interface only: iepCanonicalCutover still chooses the data plane, neither flag switches the other on, and it does not decide who may read, propose or approve.",
    surface: "enterprise",
    riskBand: "medium",
    defaultValue: false,
  },
  oneProductPublicSite: {
    key: "oneProductPublicSite",
    envVar: ENTERPRISE_FLAG_ENV_VARS.oneProductPublicSite,
    label: "One product: public site",
    description:
      "Show the rebuilt public site shell and pages to visitors in every locale. OFF → nothing a visitor sees changes; no page, redirect or published claim changes with this flag.",
    surface: "enterprise",
    riskBand: "medium",
    defaultValue: false,
  },
  districtReadinessCenter: {
    key: "districtReadinessCenter",
    envVar: ENTERPRISE_FLAG_ENV_VARS.districtReadinessCenter,
    label: "District readiness + calendar center",
    description:
      "The Readiness/Curriculum/Calendar tabs of the district integrations console (server-computed readiness rollup, LMS convergence review, calendar hierarchy). OFF → the current console renders verbatim; readiness endpoints stay admin-readable.",
    surface: "enterprise",
    riskBand: "low",
    defaultValue: false,
  },
  teacherWillTeachPreview: {
    key: "teacherWillTeachPreview",
    envVar: ENTERPRISE_FLAG_ENV_VARS.teacherWillTeachPreview,
    label: "Teacher will-teach-today preview",
    description:
      "The teacher workspace tab that previews exactly what AIVO will teach each learner today (per-learner delivery/adaptations/source/degradation, team-authorization gated). OFF → the tab is absent.",
    surface: "ux",
    riskBand: "low",
    defaultValue: false,
  },
  teacherTeachingPreview: {
    key: "teacherTeachingPreview",
    envVar: ENTERPRISE_FLAG_ENV_VARS.teacherTeachingPreview,
    label: "Teacher teaching packet preview",
    description:
      "Teacher-only Nova topic browser and generated TeachingStudio preview. Absent → enabled in local/dev/test and disabled in production; an explicit environment value controls the gate.",
    surface: "ux",
    riskBand: "low",
    defaultValue: false,
  },
  planningAssistant: {
    key: "planningAssistant",
    envVar: ENTERPRISE_FLAG_ENV_VARS.planningAssistant,
    label: "Planning Assistant platform",
    description:
      "Master gate for the adult planning-assistant platform (bounded AI, family-svc-orchestrated). Both workflows additionally require their own flag. OFF → assistant routes answer 409 feature_disabled and surfaces render the labeled disabled state; the manual teacher intake and parent holiday workflows are untouched. Kill: AIVO_KILL_PLANNING_ASSISTANT stops new AI turns everywhere at once; persisted drafts, proposals, and active holiday plans stay readable and manually editable.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: false,
  },
  syllabusAssistant: {
    key: "syllabusAssistant",
    envVar: ENTERPRISE_FLAG_ENV_VARS.syllabusAssistant,
    label: "Teacher Syllabus Builder assistant",
    description:
      "The teacher_syllabus assistant workflow (Guide me / Build with AIVO): conversation-driven curriculum drafting into REAL NEEDS_REVIEW versions. The assistant can never publish: PublishSheet stays the only publish path. Requires planningAssistant. OFF → entry points absent; upload/paste/author/review/publish unchanged.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: false,
  },
  holidayLearningAssistant: {
    key: "holidayLearningAssistant",
    envVar: ENTERPRISE_FLAG_ENV_VARS.holidayLearningAssistant,
    label: "Parent Holiday Planner assistant",
    description:
      "The parent_holiday_learning assistant workflow: conversational holiday-plan drafting over the deterministic planner. Approval and activation stay separate authenticated commands, never assistant turns. Requires planningAssistant. OFF → assistant entry absent; the manual break/preferences/preview/approve flow (holidayPlans flag) unchanged; an ACTIVE plan keeps running.",
    surface: "ai",
    riskBand: "medium",
    defaultValue: false,
  },
  dualModelRouting: {
    key: "dualModelRouting",
    envVar: ENTERPRISE_FLAG_ENV_VARS.dualModelRouting,
    label: "Dual-model tutoring routing",
    description:
      "ADR 0024: ai-svc routes each learner task deterministically to the default tutoring pool (aivo-tutor) or the advanced reasoning pool (aivo-reasoner) on the self-hosted plane, with educational validation and bounded escalation. OFF (default) → the legacy hosted-cascade chain serves exactly as before. The rollout ladder (AIVO_DUAL_MODEL_ROLLOUT_STAGE: disabled → internal_eval → shadow → staff_synthetic → pilot_tenants → percentage → ga) and the pools' own approval ladder still gate any real serving; the kill switch AIVO_KILL_DUAL_MODEL_ROUTING returns every request to the legacy chain instantly.",
    surface: "ai",
    riskBand: "high",
    defaultValue: false,
  },
  personalizedLessonExplainers: {
    key: "personalizedLessonExplainers",
    envVar: ENTERPRISE_FLAG_ENV_VARS.personalizedLessonExplainers,
    label: "Personalized Lesson Explainers",
    description:
      "Optional ~90-second pre-lesson preview composed from the validated lesson script (ADR 0017). OFF → the prepare response carries no explainer descriptor and the ready stage renders exactly as before; never blocks lesson access, never affects mastery. Kill switch: AIVO_KILL_LESSON_EXPLAINERS.",
    surface: "ux",
    riskBand: "low",
    defaultValue: false,
  },
  sessionUniqueExplainers: {
    key: "sessionUniqueExplainers",
    envVar: ENTERPRISE_FLAG_ENV_VARS.sessionUniqueExplainers,
    label: "Session-unique explainer assets (pilot)",
    description:
      "Pilot-only: mints one explainer asset row PER LESSON SESSION instead of the shared profile cell, making the session the deletion/retention unit (learner-record deletion removes it without touching anyone else's asset). Content stays deterministic and PII-free; capped by AIVO_EXPLAINER_SESSION_UNIQUE_DAILY_CAP (cap exhaustion degrades to the shared cell, never blocks a lesson). Requires personalizedLessonExplainers.",
    surface: "ux",
    riskBand: "low",
    defaultValue: false,
  },
  lessonExplainerStoryboardPilot: {
    key: "lessonExplainerStoryboardPilot",
    envVar: ENTERPRISE_FLAG_ENV_VARS.lessonExplainerStoryboardPilot,
    label: "Storyboard explainer pilot",
    description:
      "Explicit rollout gate for the deterministic storyboard explainer, so a pilot cohort can be opened without flipping the GA personalizedLessonExplainers flag. Enablement is an OR of the two: either flag ON attaches the descriptor, both OFF keeps the ready stage exactly as before. Content stays the same deterministic storyboard composed from the validated lesson script (ADR 0017): no generation at play time, no effect on mastery, skip always available. Kill switches beat both flags, the family-wide AIVO_KILL_LESSON_EXPLAINERS and this key's own AIVO_KILL_LESSON_EXPLAINER_STORYBOARD_PILOT.",
    surface: "ux",
    riskBand: "low",
    defaultValue: false,
  },
  edfiSedm61: {
    key: "edfiSedm61",
    envVar: ENTERPRISE_FLAG_ENV_VARS.edfiSedm61,
    label: "Ed-Fi SEDM 6.1 export adapter (early access)",
    description:
      "Versioned, pinned EXPORT-only adapter (edfi-sedm/6.1/adapter@1.0.0) mapping the canonical IEP legal record onto Ed-Fi Data Standard 6.1 Special Education Data Model documents (IDEA events, student IEP + goals, service prescriptions/delivery) where the district's Ed-Fi environment implements them. The legal record is read from iep-svc's HTTP APIs only, never sped_* tables directly. The SEDM domain itself is early access upstream and not fully verifiable offline; the adapter marks unverified resource shapes explicitly rather than guessing. OFF → no export surface is registered. A read-back divergence from canonical data is always recorded as a finding, never auto-fixed.",
    surface: "integrations",
    riskBand: "high",
    defaultValue: false,
  },
  iepCanonicalCutover: {
    key: "iepCanonicalCutover",
    envVar: ENTERPRISE_FLAG_ENV_VARS.iepCanonicalCutover,
    label: "IEP canonical cutover (per-tenant retirement)",
    description:
      "Pipeline step 7 of docs/iep-platform/DATA_MIGRATION_PLAN.md. Per-tenant only (set via the district_settings override, not this env default). OFF (default): the tenant's legacy IEP writes (apps/web Living IEP, family-svc's parent-observation contribute route, identity-svc's district IEP writer) behave exactly as before. ON: every one of those legacy write paths answers a typed 410 { error: \"iep-legacy-write-retired\", canonical } naming its services/iep-svc replacement route instead of writing. Reads keep serving from the legacy store during the compatibility window. Flipping OFF reverses cutover immediately (docs/iep-platform/runbooks/rollback.md); it is dual-write prevention, not a rollout gate, so a tenant is either fully legacy or fully retired-write, never both.",
    surface: "enterprise",
    riskBand: "high",
    defaultValue: false,
  },
  householdDiscountPolicy: {
    key: "householdDiscountPolicy",
    envVar: ENTERPRISE_FLAG_ENV_VARS.householdDiscountPolicy,
    label: "Household multi-learner discount ladder",
    description:
      "Graduated additional-learner discount for consumer households (versioned policy household-graduated.v3: paid positions 1/2/3/4/5+ → 0/15/25/35/40% off, ranked by original paid activation). Enforcement owner: billing-svc's householdDiscountPolicyEnabled — same value vocabulary; ABSENT resolves ON outside production and OFF in production, so production dark-launches via the aivo-enterprise-flags ConfigMap. OFF is a safe hold, not a teardown: every learner keeps their individually attributable subscription and every paid position prices at list (0% off) under the auditable household-flat-list.v1 ledger version. Entitlements never read discount state, so flipping either way cannot touch learner access.",
    surface: "enterprise",
    riskBand: "medium",
    defaultValue: false,
  },
  coLearningCoach: {
    key: "coLearningCoach",
    envVar: ENTERPRISE_FLAG_ENV_VARS.coLearningCoach,
    label: "Co-learning coach (E1)",
    description:
      "Complete Learning Experience E1 (learning-svc /api/learning/co-learning/*). ON: a learner can ask for adult help and an authorized adult can join the learner's live lesson by a short-lived single-use code or a learner-accepted request, see adult-only coaching cues, record help/observations and get a debrief. OFF (default): new co-learning sessions are refused with feature_disabled; existing records stay readable, exportable and erasable, and the lesson answer route still honours recorded adult-assistance effects so a disabled feature never re-credits assisted work as independent.",
    surface: "ux",
    riskBand: "medium",
    defaultValue: false,
  },
  learnerProjectsPortfolio: {
    key: "learnerProjectsPortfolio",
    envVar: ENTERPRISE_FLAG_ENV_VARS.learnerProjectsPortfolio,
    label: "Projects and learner portfolio (E2)",
    description:
      "Complete Learning Experience E2 (learning-svc /api/learning/projects/*, /portfolio/*). ON: durable multi-session projects, artifact revisions with conflict preservation, private media, learner-decided suggestions, revision-pinned feedback and portfolio shares. OFF (default): creating projects, revisions, uploads and new shares is refused; reads, revocation, export and erasure of existing work keep working so disabling never strands a child's work.",
    surface: "ux",
    riskBand: "medium",
    defaultValue: false,
  },
  classroomLiveSessions: {
    key: "classroomLiveSessions",
    envVar: ENTERPRISE_FLAG_ENV_VARS.classroomLiveSessions,
    label: "Classroom live sessions (E3)",
    description:
      "Complete Learning Experience E3 (learning-svc /api/learning/classroom-sessions/*). ON: teachers (and co-teachers with canonical scope) start a live session bound to one assignment version, issue ordered expiring class commands, see fresh/stale signals and help requests and review next teaching. OFF (default): no new session or command; learners continue their own assignment lessons through the existing lesson-shell path, and any live session can still be ended.",
    surface: "enterprise",
    riskBand: "medium",
    defaultValue: false,
  },
  offlineLearningPackages: {
    key: "offlineLearningPackages",
    envVar: ENTERPRISE_FLAG_ENV_VARS.offlineLearningPackages,
    label: "Offline learning packages (E4)",
    description:
      "Complete Learning Experience E4 (learning-svc /api/learning/offline/*). ON: approved packages can be granted to a device with a signed manifest and bounded offline validity; reconnection reconciles per operation. OFF (default): no new grants; existing grants still reconcile (work is preserved) and still learn of revocation/recall on contact.",
    surface: "ux",
    riskBand: "high",
    defaultValue: false,
  },
  learnerVoice: {
    key: "learnerVoice",
    envVar: ENTERPRISE_FLAG_ENV_VARS.learnerVoice,
    label: "My learning, my voice (E5)",
    description:
      "Complete Learning Experience E5 (family-svc /api/family/learner/voice/*). ON: learner-owned goals, optional reflections, a learner-editable support card with previewed audience shares and conflict routing to existing adult review owners. OFF (default): new goals/reflections/shares are refused; existing entries stay readable, revocable, exportable and erasable.",
    surface: "ux",
    riskBand: "medium",
    defaultValue: false,
  },
  taskSupportBinding: {
    key: "taskSupportBinding",
    envVar: ENTERPRISE_FLAG_ENV_VARS.taskSupportBinding,
    label: "Task-understanding & expression support binding",
    description:
      "learning-svc lesson-shell prepare (task-support@v1). ON: one APPROVED domain item (NOVA-WP / LANG-SENT / LANG-TENSE) whose alignment matches the lesson's own skill code, subject, grade band and reviewed target language is bound into the lesson, scored per dimension. OFF (default): nothing new is bound; sessions already bound keep their drafts, supports and receipts. Unapproved (in_review) items never bind regardless of this flag.",
    surface: "ux",
    riskBand: "medium",
    defaultValue: false,
  },
  teachingPrograms: {
    key: "teachingPrograms",
    envVar: ENTERPRISE_FLAG_ENV_VARS.teachingPrograms,
    label: "Teaching-first programs (teaching-program/v1)",
    description:
      "learning-svc lesson-shell prepare. ON: a compiled teaching program whose canonical target is the learner's validated objective (e.g. Nova unit fractions, 3.NF.A.1) is selected first and realized for the learner's qualified interest context via tutor-svc's interest constraint engine. OFF (default): teaching-program templates are not eligible and the authored rotation serves unchanged; sessions already served keep their lesson, state and receipts.",
    surface: "ux",
    riskBand: "medium",
    defaultValue: false,
  },
  scoredLessons: {
    key: "scoredLessons",
    envVar: ENTERPRISE_FLAG_ENV_VARS.scoredLessons,
    label: "Objective-bound scored lessons (scored-lesson/v1)",
    description:
      "learning-svc lesson-shell prepare. ON: when the learner's validated objective is the exact skill a scored lesson was written for (Sage ccss-ela.1.RF.4c, Nova ccss-math.3.NF.A.3a), that lesson is selected first: a worked model, a guided item with a misconception reteach, an independent check on a fresh item, a transfer item, and a fresh reserve form for the return after a reteach. Whether it is SCORED depends on the human review record, not on this flag: until qualified reviewers approve the current digest of the lesson's forms (content review kind scored_lesson_forms) it is served as practice only, so a completion records no skill-graph evidence and moves no level; an approved digest serves as graph evidence, and any later edit to the lesson returns it to practice only. OFF (default): scored lessons are not eligible and selection is exactly the authored rotation and studio practice; sessions already served keep their lesson, state and receipts. No qualified-educator review of either lesson is recorded.",
    surface: "ux",
    riskBand: "medium",
    defaultValue: false,
  },
  studioPracticeLessons: {
    key: "studioPracticeLessons",
    envVar: ENTERPRISE_FLAG_ENV_VARS.studioPracticeLessons,
    label: "Studio practice lessons (studio-practice/v1)",
    description:
      "learning-svc lesson-shell prepare. ON: when the learner's objective names a skill that no authored lesson teaches as a target or a bridge, the compiled studio practice lesson for that exact skill is served (the tutor's studio for the skill, wrapped in an unscored six-stage practice lesson) instead of an unbound band pick. It is practice-only: a completion records no skill-graph evidence and moves no level, and it is offered once before selection falls back to the authored rotation. It is served only in authored_only serving (under an llm mode the skill gets a generated, scored lesson instead), and it yields to an authored lesson that carries an approved task-support item. At a grade where the tutor has no authored lesson at all, the tutor's practice lessons for that grade range are what it serves, and the tutor list shows the grade as practice only instead of unavailable. ON by default (product decision 2026-11-11). OFF: these lessons are not eligible and selection is exactly the authored rotation. The lesson wrapper copy is generated; the repository owner approved it on 2026-11-14 (recorded as owner-attested:2026-11-14, with its content digests, in docs/teaching-studios/studio-kind-checklist.json), except Nova's two pinned-studio lessons (finance_ledger for ccss-math.7.RP.A.3, logic_graph for ccss-math.HSF.BF.A.2), which were added later that day and have not been reviewed by the owner or anyone else (practice_copy_review.pending_review). The attestation names no individual reviewer and no qualified-educator content review is recorded; turn the flag off for a tenant that requires one.",
    surface: "ux",
    riskBand: "medium",
    defaultValue: true,
  },
  crossDomainSupport: {
    key: "crossDomainSupport",
    envVar: ENTERPRISE_FLAG_ENV_VARS.crossDomainSupport,
    label: "Cross-domain learning support",
    description:
      "learning-svc lesson-shell prepare/completion. ON: the target lesson is resolved first by its own authority; then this learner's qualified evidence in other subjects may add construct-safe presentation support (e.g. read-aloud for a math item, never for a decoding item) and reviewed bridges, and the target's fresh evidence is recorded as a transfer-hypothesis trial in Main Brain findings. ON is the default; it still serves only relations whose human review matches their current digest, and only for learners with personalization consent and no decline. OFF: no cross-domain evidence is read and lessons serve unchanged. It never credits, blocks or demotes.",
    surface: "ux",
    riskBand: "medium",
    defaultValue: true,
  },
  parentHomeschoolCurriculum: {
    key: "parentHomeschoolCurriculum",
    envVar: ENTERPRISE_FLAG_ENV_VARS.parentHomeschoolCurriculum,
    label: "Parent homeschool curriculum workspace",
    description:
      "family-svc /api/parent/curriculum/learners/:learnerId/*. ON: a PARENT of a learner with no active school enrollment can upload a curriculum document, edit its unit tree, and publish or archive it as the learner's home curriculum (a LEARNER-scope assignment). A school-enrolled learner answers 409 school_enrolled and keeps the school's curriculum. OFF (default): every route answers 404 and the parent hub shows no home-curriculum entry. A tenant enables it with district_settings.feature_overrides.parentHomeschoolCurriculum; AIVO_KILL_CURRICULUM_PARENT_HOMESCHOOL turns it off everywhere, tenant overrides included.",
    surface: "ux",
    riskBand: "medium",
    defaultValue: false,
  },
  wholeLearnerHealthSel: {
    key: "wholeLearnerHealthSel",
    envVar: ENTERPRISE_FLAG_ENV_VARS.wholeLearnerHealthSel,
    label: "P8 whole-learner health & SEL content (release gate)",
    description:
      "learning-svc lesson-shell serve + answer gate for the P8 Harmony (HAR-*) and Vigor (VIG-*) families. OFF (default): no health/SEL task is serialized to any client for any tenant, whatever the district's approval says — a stored step is served as a neutral placeholder and an answer to it is recorded neutrally (never scored, work kept). ON: the families serve; the sensitive subset (VIG-LIT sensitivity != general, the feelings check-ins) still requires the district's approval in district_settings.feature_overrides.wholeLearnerSensitiveContent — content-asserted payload.districtApproved is never trusted. Flip only after the health/SEL content is signed off.",
    surface: "ux",
    riskBand: "high",
    defaultValue: false,
  },
  aacUnreviewedCoreVocabulary: {
    key: "aacUnreviewedCoreVocabulary",
    envVar: ENTERPRISE_FLAG_ENV_VARS.aacUnreviewedCoreVocabulary,
    label: "AAC core words in an unreviewed language (D13 sign-off gate)",
    description:
      "family-svc AAC symbol board (DV3). OFF (default): a learner whose board language has a core word set no bilingual speech-language pathologist has reviewed gets the English core set, stored and labelled as English, and the parent is told the board is in English. ON: that learner is served the unreviewed set, marked unreviewed. Leave OFF in staging and production until the bilingual SLP named under D5 signs the set; this flag never marks a set reviewed. AIVO_KILL_AAC_UNREVIEWED_CORE_VOCABULARY turns it off everywhere.",
    surface: "ux",
    riskBand: "high",
    defaultValue: false,
  },
};

export function listFlagMeta(): FlagMeta[] {
  return Object.values(ENTERPRISE_FLAG_META);
}

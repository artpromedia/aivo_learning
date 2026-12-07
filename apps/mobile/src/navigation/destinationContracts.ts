/**
 * Destination consumption contracts (ADR 0021, phase 3).
 *
 * A route declaration alone proves nothing: mapping "resources/[slug]" to a
 * component that ignores the slug is a dead link wearing a parity badge. Each
 * contract states, PER COMPONENT, which route context the destination actually
 * consumes — and `evidence` lists literal source substrings the strict parity
 * audit greps for in the component (or its named helpers), so "consumes"
 * stays a checked claim, not an annotation.
 *
 *   • consumes      — dynamic params the component renders the record for.
 *                     Every [param] in every route mapped to the component
 *                     must be listed here or the audit fails.
 *   • optionalQuery — query keys the component honors when present.
 *   • fragments     — fragment ids honored (scroll/highlight/tab aliases).
 *   • subviews      — subview ids the component can enter deterministically.
 *   • evidence      — substrings that must appear in the component source
 *                     (consumption proof; kept close to real code, updated
 *                     together with the screen).
 */
export interface DestinationContract {
  component: string;
  consumes: readonly string[];
  optionalQuery: readonly string[];
  fragments: readonly string[];
  subviews: readonly string[];
  evidence: readonly string[];
}

export const DESTINATION_CONTRACTS: readonly DestinationContract[] = [
  {
    component: "ParentSuggestionDetail",
    consumes: ["learnerId"],
    optionalQuery: ["recommendation"],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(\"parent-suggestion-detail\")", "intent?.params.learnerId", "intent?.query.recommendation", "row.id === learnerId"],
  },
  {
    component: "ParentSuggestions",
    consumes: [],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useGuardianLearners(", "PendingSuggestionEntries"],
  },
  {
    component: "CaregiverAccess",
    consumes: [],
    optionalQuery: ["grant"],
    fragments: [],
    subviews: [],
    evidence: ["intent?.params.learnerId", "intent?.query.grant"],
  },
  {
    component: "TherapistAccess",
    consumes: [],
    optionalQuery: ["grant"],
    fragments: [],
    subviews: [],
    evidence: ["intent?.params.learnerId", "intent?.query.grant"],
  },
  {
    component: "WebHandoff",
    consumes: ["id", "quizId", "submissionId", "requestId"],
    optionalQuery: ["learner", "grant", "filter", "status", "pendingOnly"],
    fragments: [],
    subviews: [],
    evidence: ["intent?.params.path", "intent?.params.id", "intent?.params.quizId", "intent?.params.submissionId", "intent?.params.requestId", "intent?.query.learner", "intent?.query.grant", "intent?.query.filter", "intent?.query.status", "intent?.query.pendingOnly"],
  },
  {
    component: "ParentAdaptiveDetail",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: ["memories", "this-week", "plan-changes", "digest"],
    evidence: ["useRouteIntent(\"parent-adaptive\")", "intent?.params.learnerId", "intent?.subview"],
  },
  {
    component: "TherapistAdaptiveCare",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(\"care-adaptive\")", "intent?.params.learnerId", "submitNativeCareEvidence"],
  },
  {
    component: "LearnerProjectWorkspace",
    consumes: ["projectId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["intent?.params.projectId"],
  },
  {
    // Learner voice (web /learner/voice): goal links + reflection target.
    component: "LearnerVoice",
    consumes: [],
    optionalQuery: ["objectiveId", "projectId", "workKind", "workId"],
    fragments: [],
    subviews: [],
    evidence: ["intent?.query.objectiveId", "intent?.query.projectId", "intent?.query.workKind", "intent?.query.workId"],
  },
  {
    // ?code pre-fills the join code (the learner's hand-off stores it); the
    // co-learning contract API joins by code only — there is no invitation-id
    // join any more.
    component: "ParentCoLearningJoin",
    consumes: [],
    optionalQuery: ["code"],
    fragments: [],
    subviews: [],
    evidence: ["intent?.query.code"],
  },
  {
    component: "ParentCoLearningSession",
    consumes: ["coLearningId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["intent?.params.coLearningId"],
  },
  {
    component: "TeacherTeachLive",
    consumes: ["sessionId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["intent?.params.sessionId"],
  },
  {
    component: "TeacherTeachReview",
    consumes: ["sessionId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["intent?.params.sessionId"],
  },
  {
    component: "LearnerDetail",
    consumes: ["learnerId"],
    optionalQuery: ["change", "run"],
    fragments: ["recommendations", "overview", "goals", "progress", "curriculum", "brain", "team", "homework", "gradebook"],
    // "holiday" is an alias subview (web /parent/learners/[id]/holiday):
    // native entry lands on the curriculum tab where the plan card renders.
    // "holiday-assistant" (web …/holiday/assistant) aliases there too — the
    // native assistant is the inline HolidayAssistantSection on that tab.
    subviews: ["overview", "goals", "progress", "curriculum", "brain", "team", "homework", "gradebook", "holiday", "holiday-assistant"],
    evidence: ["useRouteIntent(", "intent?.subview", "SUBVIEW_ALIASES", "detail?.id"],
  },
  {
    component: "EditLearner",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "detail?.id", "api.updateLearner("],
  },
  {
    component: "ResourceDetail",
    consumes: ["slug"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "params.slug"],
  },
  {
    component: "HomeworkSession",
    consumes: ["assignmentId"],
    optionalQuery: ["confirmedItems"],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "params.assignmentId", "intent?.query.confirmedItems"],
  },
  {
    // The capture/intake surface. A confirmation-required refusal in the
    // session sends the learner back here with the assignment open and the
    // question to check highlighted.
    component: "Homework",
    consumes: [],
    optionalQuery: ["assignmentId", "highlightItemIndex"],
    fragments: [],
    subviews: [],
    evidence: ["homeworkIntent?.query.assignmentId", "homeworkIntent?.query.highlightItemIndex"],
  },
  {
    // Classroom Sync item detail (ADR 0044): a link to one classwork item
    // must open THAT item, never the generic feed.
    component: "ClassworkItem",
    consumes: ["itemId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "params.itemId"],
  },
  {
    // Keep-It-Fresh delayed retrieval (MOBILE-PARITY-01, LEARNER-RETENTION-03):
    // a review link must open THAT check, never the generic Today plan.
    component: "ReviewCheck",
    consumes: ["checkId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "params.checkId"],
  },
  {
    // D01 bounded entry check: a session link opens THAT session; the server
    // owns every status transition and the screen renders progress only.
    component: "EntryCheck",
    consumes: ["sessionId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "params?.sessionId", "useLearnerApiId("],
  },
  {
    component: "StudioSequence",
    consumes: ["occurrenceId"],
    optionalQuery: ["assignmentId", "expectedGenerationId"],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "intent?.params.occurrenceId", "intent?.query.assignmentId"],
  },
  {
    // FX02 path map: a tutor link opens THAT tutor's band trail (BX04 levels).
    component: "Path",
    consumes: ["tutorId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "params?.tutorId", "getLearnerLevels("],
  },
  {
    // Parent read-only classwork mirror (ADR 0044) — learner-scoped read.
    component: "ParentClasswork",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "params.learnerId"],
  },
  {
    component: "ParentContinuity",
    consumes: ["learnerId", "transitionId"],
    optionalQuery: ["kind"],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "intent?.params.learnerId", "intent?.params.transitionId", "intent?.query.kind", "api.getContinuityTransition("],
  },
  {
    // Classroom implementation view (design handoff 2026-09, Surface F2): a
    // link to one learner's duties opens THAT learner's active-version view.
    component: "TeacherImplementation",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "params.learnerId"],
  },
  {
    component: "CorrectionNotice",
    consumes: ["learnerId", "incidentId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: [
      'useRouteIntent("correction-notice")',
      "intent?.params.learnerId",
      "intent?.params.incidentId",
    ],
  },
  {
    component: "TutorStage",
    consumes: ["tutorId"],
    // ?holidayItem=<id> (syllabus-sync WS11): a holiday-card launch threads
    // the plan item into the Lesson Shell prepare call. ?coLearningSessionId
    // (a grown-up's co-learning offer) is consumed by the stage's
    // CoLearningLearnerPanel (@mobile/components/learning-experience).
    optionalQuery: ["mode", "resume", "holidayItem", "intakeId", "assignmentId", "assignmentVersion", "graphSkillId", "coLearningSessionId", "lessonId", "objectiveId", "taskOccurrenceId", "commandId"],
    fragments: [],
    subviews: [],
    evidence: ["stageTutor", "intent?.mode", "holidayItem", "intent?.query?.intakeId", "intent?.query?.assignmentId", "intent?.query?.assignmentVersion"],
  },
  {
    // Tutor discovery (Aivo redesign W1 §7.3): ?all=1 opens the full catalog
    // view (collapse bypassed), mirroring web /learner/stages?all=1.
    component: "Tutors",
    consumes: [],
    optionalQuery: ["all"],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "query.all"],
  },
  {
    // Tutor preview / locked-tutor surface (W1 §7.4/§7.5): the tutorId IS the
    // record — a deep link to /learner/stages/nova renders Nova's preview (or
    // the ask-my-grown-up flow when the entitlement read says locked).
    component: "TutorPreview",
    consumes: ["tutorId"],
    optionalQuery: ["objectiveId", "objectiveVersion", "assignmentId"],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "params.tutorId"],
  },
  {
    // Teacher curriculum workspace (ADR 0013) — segmented sections; subview
    // "willteach" (web /teacher/will-teach, syllabus-sync S3) opens the
    // will-teach preview segment deterministically.
    component: "TeacherSyllabus",
    consumes: [],
    optionalQuery: [],
    fragments: [],
    // "assistant" (web /teacher/syllabus/assistant) aliases to the default
    // section — the inline TeacherAssistantSection renders above the tabs.
    subviews: ["requests", "mine", "published", "willteach", "assistant"],
    evidence: ["useRouteIntent(", "requestedSectionOf", "willteach", "assistant"],
  },
  {
    component: "Quizzes",
    consumes: ["id"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "params.id"],
  },
  {
    component: "TeacherQuizzes",
    consumes: ["id"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "params.id"],
  },
  {
    component: "Billing",
    consumes: [],
    optionalQuery: ["learnerId", "plan"],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "query.learnerId", "query.plan"],
  },
  {
    // Parent Focus Center (board 1c) — web /parent/focus?learner= parity;
    // ?learner preselects the learner whose Focus cards render.
    component: "ParentFocus",
    consumes: [],
    optionalQuery: ["learner"],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "query.learner"],
  },
  {
    component: "Settings",
    consumes: [],
    optionalQuery: ["tab"],
    fragments: [],
    subviews: ["billing", "notifications", "team", "account"],
    evidence: ["useRouteIntent(", "query.tab"],
  },
  {
    component: "ParentBrain",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useApp("],
  },
  {
    // Virtual Brain Control Center (design AIVO-TR-004): the learner is the
    // record; ?change highlights the named profile-change row (web parity).
    // WS8 design D: /brain-profile/[domain] lands in the same control center
    // and opens THAT tutor domain's detail in place (params.domain).
    component: "ParentBrainProfile",
    consumes: ["learnerId", "domain"],
    optionalQuery: ["change"],
    fragments: [],
    subviews: ["domain"],
    evidence: ["useRouteIntent(", "params.learnerId", "query.change", "params.domain"],
  },
  {
    // Station J family learning-profile (assessment-svc family-view; D01). The
    // learner is the record; the screen reads the same governing revision the
    // web view does and pins acknowledgement to it.
    component: "LearningProfile",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "params.learnerId", "getFamilyLearningProfile(", "acknowledgeProfileRevision("],
  },
  {
    component: "BrainCloneWatch",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useApp("],
  },
  {
    component: "BaselineReadiness",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useApp("],
  },
  {
    component: "CareTeam",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useApp("],
  },
  {
    // D05/B12: web /caregiver/observations/respond/[requestId]. The screen
    // consumes the request id — the named card renders first, and a request
    // the feed no longer lists gets the safe not-available state.
    component: "CaregiverTasks",
    consumes: ["requestId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "intent?.params.requestId", "focusRequestId"],
  },
  {
    component: "LearnerWork",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["intent.params?.learnerId", "detail", "getScratchPadHistory("],
  },
  {
    component: "LearnerSessionReview",
    consumes: ["sessionId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "params.sessionId", "getLessonShellSummary(sessionId)"],
  },
  {
    // Per-session lesson review (Design: AIVO Parent Educator Review spec §1).
    // sessionId IS the read; learnerId is verified against the summary's own
    // learnerId, so a link addressed to one child cannot paint another's.
    component: "SessionReview",
    consumes: ["learnerId", "sessionId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: [
      "useRouteIntent(",
      "params.sessionId",
      "params.learnerId",
      "getLessonShellSummary(sessionId)",
      "summary.learnerId !== learnerId",
    ],
  },
  {
    component: "GuardianProgress",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useApp("],
  },
  {
    // Parent weekly-digest deep link (PARENT-DIGEST-05) collapses onto the
    // reports surface: the learner scope arrives through the guardian
    // learner picker (active learner), the same way the surface scopes its
    // own top-level /parent/reports route.
    component: "ParentReports",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useGuardianLearners("],
  },
  {
    component: "ParentIepReviewCanonical",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["<CanonicalIepRoute audience=\"family\""],
  },
  {
    component: "BrainInsights",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useApp("],
  },
  {
    component: "Assessment",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useApp("],
  },
  {
    component: "SignedInAdultInvitation",
    consumes: ["token"],
    optionalQuery: ["token"],
    fragments: [],
    subviews: [],
    evidence: ["token"],
  },
  {
    component: "AdultJourneyWorkspace",
    consumes: [],
    optionalQuery: ["screen", "learnerId", "source", "recordId", "subview", "revision"],
    fragments: [],
    subviews: [],
    evidence: [
      "useRouteIntent(\"adult-workspace\")",
      "intent?.query.screen",
      "intent?.query.learnerId",
      "intent?.query.source",
      "intent?.query.recordId",
      "intent?.query.subview",
      "intent?.query.revision",
    ],
  },
  {
    component: "NativePreparation",
    consumes: ["learnerId"],
    optionalQuery: ["source"],
    fragments: [],
    subviews: [],
    evidence: [
      "useRouteIntent(\"discovery-preparation\")",
      "intent?.params.learnerId",
      "intent?.query.source",
    ],
  },
  {
    component: "LinkedAssessment",
    consumes: [],
    optionalQuery: ["learnerId", "preparationSource", "preparationCycle"],
    fragments: [],
    subviews: [],
    evidence: [
      "useRouteIntent(\"linked-discovery\")",
      "intent?.query.learnerId",
      "intent?.query.preparationSource",
      "intent?.query.preparationCycle",
    ],
  },
  {
    component: "NativeDiscoveryReview",
    consumes: ["learnerId"],
    optionalQuery: ["learnerId", "sessionId", "reportId"],
    fragments: [],
    subviews: [],
    evidence: [
      "useRouteIntent(\"discovery-review\")",
      "intent?.params.learnerId",
      "intent?.query.learnerId",
      "intent?.query.sessionId",
      "intent?.query.reportId",
    ],
  },
  {
    component: "ResetPassword",
    consumes: [],
    optionalQuery: ["token"],
    fragments: [],
    subviews: [],
    evidence: ["token"],
  },
  {
    component: "Calm",
    consumes: [],
    // ?tool opens the regulation hub straight into one tool (a deep link from
    // the lesson shell's "need a break?" offer); ?from labels where the visit
    // started for the calm_opened analytics event, never rendered to the
    // learner.
    optionalQuery: ["tool", "from"],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "intent?.query.tool", "intent?.query.from"],
  },
];

const byComponent = new Map(DESTINATION_CONTRACTS.map((c) => [c.component, c]));

export function destinationContract(component: string): DestinationContract | null {
  return byComponent.get(component) ?? null;
}

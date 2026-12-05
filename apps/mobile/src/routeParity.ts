import type { Role } from "@mobile/shared";

type AppRole = Extract<Role, "learner" | "parent" | "caregiver" | "teacher" | "therapist">;

/**
 * One declared web-route ↔ mobile-destination pairing (ADR 0021).
 *
 * Beyond the screen/component pair the audits have always checked, a row now
 * declares the CONTEXT the destination consumes, so the deep-link contract is
 * machine-checkable end-to-end:
 *
 *   • subview   — the tab/pane inside the destination this route MUST open
 *                 (deterministic entry; a hidden tab default never stands in).
 *   • mode      — the interaction mode the route requests ("edit", …).
 *   • queryKeys — query parameters the destination consumes. Undeclared keys
 *                 still travel in the intent; declared ones are audited against
 *                 the destination contract (navigation/destinationContracts.ts).
 *   • fragments — fragment ids the destination honors (scroll/highlight/tab
 *                 aliases). Any other fragment is preserved but unhandled.
 */
export interface MobileRouteParity {
  mobileScreen: string;
  component: string;
  subview?: string;
  mode?: string;
  queryKeys?: readonly string[];
  queryDestinations?: Readonly<Record<string, { mobileScreen: string; component: string }>>;
  fragments?: readonly string[];
}

/**
 * Dynamic web segments are mirrored as literal "[paramName]" strings (e.g.
 * "learners/[learnerId]/edit", "stage/[tutorId]", "resources/[slug]"). The
 * literal brackets are deliberate — the mobile-parity audit uses them to
 * confirm the deep-link contract carries every dynamic web route.
 */
export const WEB_TO_MOBILE_ROUTE_PARITY: Record<AppRole, Record<string, MobileRouteParity>> = {
  learner: {
    "": { mobileScreen: "home", component: "LearnerHome" },
    projects: { mobileScreen: "lx-projects", component: "LearnerProjects" },
    "projects/[projectId]": { mobileScreen: "lx-project-workspace", component: "LearnerProjectWorkspace" },
    portfolio: { mobileScreen: "lx-portfolio", component: "LearnerPortfolio" },
    // Learner voice (web /learner/voice): ?objectiveId / ?projectId link a new
    // goal to the objective or project it came from; ?workKind + ?workId open
    // the reflection form for that piece of work — the same query the web
    // VoiceExperience page reads.
    voice: { mobileScreen: "lx-voice", component: "LearnerVoice", queryKeys: ["objectiveId", "projectId", "workKind", "workId"] },
    downloads: { mobileScreen: "lx-downloads", component: "LearnerDownloads" },
    // Learner-context adaptive warm-up (web /learner/baseline). Hosts the SAME
    // server-authoritative runner the parent onboarding flow uses; only the
    // identity source and the completion landing differ.
    baseline: { mobileScreen: "baseline", component: "LearnerBaseline" },
    calm: { mobileScreen: "calm", component: "Calm", queryKeys: ["tool", "from"] },
    // /learner/homework stays the CAPTURE/intake surface (design handoff D10):
    // the merged "My work" feed links to it, it never replaced it.
    homework: { mobileScreen: "homework", component: "Homework", queryKeys: ["assignmentId", "highlightItemIndex"] },
    // Guided homework-session surface (web /learner/homework/[assignmentId],
    // HomeworkSessionClient). The assignment-SPECIFIC session screen consumes
    // the assignmentId — never the generic intake with the id dropped.
    "homework/[assignmentId]": { mobileScreen: "homework-session", component: "HomeworkSession", queryKeys: ["confirmedItems"] },
    // "My work" (design handoff D10, board 4b): synced classwork, AIVO
    // homework and teacher quizzes merged into ONE feed, the registry's
    // learner tab 3. Same reads as web WorkFeedClient via the shared
    // lib/api/learner-work module.
    work: { mobileScreen: "work", component: "LearnerMyWork" },
    // Classroom Sync (ADR 0044) + D10 merge: web /learner/classwork now
    // REDIRECTS to /learner/work, so the parity row keeps old deep links
    // alive by resolving to the merged feed. The item detail is unchanged:
    // the item screen consumes the itemId — a specific classwork link never
    // lands on the generic feed.
    classwork: { mobileScreen: "work", component: "LearnerMyWork" },
    "classwork/[itemId]": { mobileScreen: "classwork-item", component: "ClassworkItem" },
    // Keep-It-Fresh delayed retrieval (MOBILE-PARITY-01, LEARNER-RETENTION-03,
    // web /learner/review/[checkId]). The check-SPECIFIC screen consumes the
    // checkId — a review link never lands on the generic Today plan.
    "review/[checkId]": { mobileScreen: "review", component: "ReviewCheck" },
    // D05 learner session review: the screen consumes this durable session id
    // and renders only the learner-safe portion of its summary.
    "lessons/[sessionId]": { mobileScreen: "learner-session-review", component: "LearnerSessionReview" },
    // D01 bounded entry check (web /learner/entry-check/[sessionId]) — the
    // session-SPECIFIC runner consumes the sessionId; the server owns every
    // status transition, the screen only renders ✓/– progress.
    "entry-check/[sessionId]": { mobileScreen: "entry-check", component: "EntryCheck" },
    "studio/[occurrenceId]": { mobileScreen: "studio", component: "StudioSequence", queryKeys: ["assignmentId", "expectedGenerationId"] },
    // Studio-slice preview harness (web /learner/studio-preview): a dev-only
    // authoring check (the page 404s unless NODE_ENV=development AND
    // AIVO_STUDIO_PREVIEW=1) with no native twin — same web-only handoff as
    // teacher/teaching-preview. The served learner surface is
    // studio/[occurrenceId] above.
    "studio-preview": { mobileScreen: "web-handoff", component: "WebHandoff" },
    // Enrichment activity (web /learner/enrichment/[id]): the Today launcher
    // links an enrichment offer here. Mobile has no enrichment runner yet, so
    // the link opens the web page instead of a dead native destination.
    "enrichment/[id]": { mobileScreen: "web-handoff", component: "WebHandoff" },
    // Learner quiz list (web /learner/quizzes). The take surface is the GLOBAL
    // /quiz/[id] route (GLOBAL_ROUTE_PARITY below) which the same screen hosts
    // by consuming intent.params.id.
    quizzes: { mobileScreen: "quizzes", component: "Quizzes" },
    rewards: { mobileScreen: "rewards", component: "Rewards" },
    // FX02 path map (web /learner/path/[tutorId]): consumes the tutorId.
    "path/[tutorId]": { mobileScreen: "path", component: "Path" },
    // My Learning Setup (design handoff D4, board 3a): the learner's own
    // preference surface. Web /learner/settings now redirects to
    // /learner/setup, so BOTH rows resolve to the dedicated native screen and
    // old settings deep links survive the move.
    setup: { mobileScreen: "setup", component: "LearnerSetup" },
    settings: { mobileScreen: "setup", component: "LearnerSetup" },
    "special-needs": { mobileScreen: "special-needs", component: "SpecialNeeds" },
    // ?mode=homework re-enters the tutor stage in homework mode; the query is
    // preserved in the intent and consumed by TutorStage. ?coLearningSessionId
    // carries a grown-up's co-learning offer, consumed by the stage's
    // CoLearningLearnerPanel (accept / decline).
    "stage/[tutorId]": { mobileScreen: "stage", component: "TutorStage", queryKeys: ["mode", "resume", "holidayItem", "intakeId", "assignmentId", "assignmentVersion", "graphSkillId", "coLearningSessionId", "lessonId", "objectiveId", "taskOccurrenceId", "commandId"] },
    // Tutor discovery (Aivo redesign W1 §7.3). ?all=1 is the always-open
    // full-catalog view — the query travels in the intent and Tutors uses it
    // to bypass the profile-gated collapse, exactly like the web route.
    stages: { mobileScreen: "tutors", component: "Tutors", queryKeys: ["all"] },
    // Tutor preview / locked-tutor surface (W1 §7.4/§7.5) — a dedicated
    // screen consuming the tutorId, same convention as homework/[assignmentId]
    // → HomeworkSession. A link to one tutor opens THAT tutor's preview (or
    // its ask-my-grown-up flow when locked), never the generic catalog.
    "stages/[tutorId]": { mobileScreen: "tutor-preview", component: "TutorPreview", queryKeys: ["objectiveId", "objectiveVersion", "assignmentId"] },
    surfaces: { mobileScreen: "surfaces", component: "LearnerSurfaces" },
    // Clerk auth migration (ADR 0022): the learner PIN gate and adult-release
    // screens are pre-auth surfaces hosted by the Login screen on mobile
    // (learner mode), mirroring web /learner/pin and /learner/exit.
    pin: { mobileScreen: "login", component: "PinGate" },
    exit: { mobileScreen: "login", component: "Login" },
  },
  parent: {
    "": { mobileScreen: "home", component: "ParentHome" },
    portfolio: { mobileScreen: "parent-lx-portfolio", component: "ParentPortfolio" },
    "support-requests": { mobileScreen: "parent-support-requests", component: "ParentSupportRequests" },
    // ?code pre-fills the join code: the learner's "hand off to a grown-up"
    // action stores parent/co-learning?code=<code> for the adult who signs in
    // next. Joining is by code only (the co-learning contract API).
    "co-learning": { mobileScreen: "parent-co-learning", component: "ParentCoLearningJoin", queryKeys: ["code"] },
    "co-learning/[coLearningId]": { mobileScreen: "parent-co-learning-session", component: "ParentCoLearningSession" },
    // Web's upgrade landing (LearnerPlanManager) = per-learner plan card, Free
    // weekly-usage meter, and the Pro additional-subject picker (server-
    // authoritative getLearnerSubjects/setLearnerSubjects). The mobile Billing
    // screen hosts the SAME per-learner "Manage learning plan" surface (plus the
    // family plan switch). ?learnerId preselects the learner whose plan is
    // managed and ?plan preselects the target plan — both consumed by Billing.
    "billing/upgrade": { mobileScreen: "billing", component: "Billing", queryKeys: ["learnerId", "plan"] },
    // Household billing center (web /parent/billing, design 04): one row per
    // learner subscription with the server-computed positions and the
    // additional learner discount. The mobile Billing screen renders the SAME
    // canonical subscription state (the household summary is server-
    // authoritative for both surfaces); ?learnerId preselects the learner.
    billing: { mobileScreen: "billing", component: "Billing", queryKeys: ["learnerId"] },
    // Add-another-learner journey (web /parent/billing/add-learner, design
    // 03). Mobile lands on the Billing screen: paid-plan purchases on mobile
    // ride the STORE rails (never Stripe checkout), so the web journey's
    // quote/consent steps have no mobile twin by design.
    "billing/add-learner": { mobileScreen: "billing", component: "Billing", queryKeys: ["learnerId"] },
    // Post-checkout Stripe redirect landing — mobile returns to the same billing
    // screen, which reflects the updated plan once the webhook activates it.
    "billing/success": { mobileScreen: "billing", component: "Billing", queryKeys: ["learnerId", "plan"] },
    // Parent Focus Center (AIVO Focus add-on; board 1c). ?learner preselects
    // the learner; mobile purchases ride the STORE rails (never Stripe), so
    // web checkout return states have no mobile equivalent by design.
    focus: { mobileScreen: "parent-focus", component: "ParentFocus", queryKeys: ["learner"] },
    calendar: { mobileScreen: "calendar", component: "ParentCalendar" },
    home: { mobileScreen: "home", component: "ParentHome" },
    learners: { mobileScreen: "learners", component: "ParentHome" },
    // #recommendations (carried by old push payloads) aliases to the Learning
    // Brain tab, whose findings feed IS the recommendations surface.
    "learners/[learnerId]": { mobileScreen: "learner-detail", component: "LearnerDetail", queryDestinations: { recommendation: { mobileScreen: "parent-suggestion-detail", component: "ParentSuggestionDetail" } }, fragments: ["recommendations", "overview", "goals", "progress", "curriculum", "brain", "team", "homework", "gradebook"] },
    // Main Brain parent surface (design handoff MB-11): the durable task
    // center + server-projected findings/evidence — same reads as the web
    // /parent/learners/[id]/brain page via the shared api layer.
    "learners/[learnerId]/brain": { mobileScreen: "brain", component: "ParentBrain" },
    "learners/[learnerId]/corrections/[incidentId]": { mobileScreen: "correction-notice", component: "CorrectionNotice" },
    "learners/[learnerId]/brain-clone-watch": { mobileScreen: "brain-clone-watch", component: "BrainCloneWatch" },
    // Virtual Brain Control Center (design AIVO-TR-004): the dedicated native
    // twin of the web brain-profile page — governed profile rows with
    // provenance, the real state line, revision timeline, and the field-level
    // correction flow (review requests, never edits). ?change highlights the
    // named brain-profile change record (web parity).
    "learners/[learnerId]/brain-profile": { mobileScreen: "brain-profile", component: "ParentBrainProfile", queryKeys: ["change"] },
    // WS8 design D: the per-domain Virtual Brain page. Mobile renders the same
    // learning-svc domain read model inside the brain control center ("by
    // domain" section); [domain] is consumed as intent.params.domain and opens
    // THAT tutor's detail in place, so the param is never decorative.
    "learners/[learnerId]/brain-profile/[domain]": { mobileScreen: "brain-profile", component: "ParentBrainProfile", subview: "domain" },
    // GEN-ED Curriculum hub (ADR 0013): deterministic entry into the
    // Curriculum tab of the learner profile — the same getCurriculumHub +
    // listCurriculumRequests reads as the web page (P-04).
    "learners/[learnerId]/curriculum": { mobileScreen: "learner-detail", component: "LearnerDetail", subview: "curriculum" },
    // Real native edit form (P-05) — name/grade via api.updateLearner, with
    // validation + unsaved-changes guard. Never the read-only profile.
    "learners/[learnerId]/edit": { mobileScreen: "learner-edit", component: "EditLearner", mode: "edit" },
    // Real parent gradebook tab (P-16): teacher-graded assignment rows via the
    // shared gradebook read model — not the lesson-run history.
    "learners/[learnerId]/gradebook": { mobileScreen: "learner-detail", component: "LearnerDetail", subview: "gradebook" },
    // Syllabus-sync S4/S5: the parent holiday plan lives on the curriculum
    // tab natively (the hub card + plan controls render there) — subview
    // "holiday" is the distinct entry LearnerDetail aliases into that tab.
    "learners/[learnerId]/holiday": { mobileScreen: "learner-detail", component: "LearnerDetail", subview: "holiday" },
    // Planning assistant (WS14): the native twin is the inline
    // HolidayAssistantSection on the same curriculum tab — no separate
    // screen, so the assistant route aliases into the holiday subview.
    "learners/[learnerId]/holiday/assistant": { mobileScreen: "learner-detail", component: "LearnerDetail", subview: "holiday-assistant" },
    // Homework history tab; ?run opens the exact lesson-run when supplied.
    "learners/[learnerId]/homework": { mobileScreen: "learner-detail", component: "LearnerDetail", subview: "homework", queryKeys: ["run"] },
    // Classroom Sync (ADR 0044): read-only classwork mirror for the parent.
    // Own screen (not a LearnerDetail subview) — the read is the dedicated
    // parent classwork endpoint, and the surface carries no controls.
    "learners/[learnerId]/classwork": { mobileScreen: "parent-classwork", component: "ParentClasswork" },
    "learners/[learnerId]/continuity": { mobileScreen: "parent-continuity", component: "ParentContinuity" },
    "learners/[learnerId]/continuity/new": { mobileScreen: "parent-continuity-draft", component: "ParentContinuity", queryKeys: ["kind"] },
    "learners/[learnerId]/continuity/[transitionId]": { mobileScreen: "parent-continuity-detail", component: "ParentContinuity" },
    "learners/[learnerId]/iep": { mobileScreen: "iep-review", component: "ParentIepReviewCanonical" },
    // Station J family learning-profile view (assessment-svc family-view; D01
    // four-area Discovery). The dedicated native screen now renders the real
    // record, so the deep link routes to it (no longer collapsed to the learner
    // profile).
    "learners/[learnerId]/learning-profile": { mobileScreen: "learning-profile", component: "LearningProfile" },
    "learners/[learnerId]/memories": { mobileScreen: "parent-adaptive", component: "ParentAdaptiveDetail", subview: "memories" },
    "learners/[learnerId]/this-week": { mobileScreen: "parent-adaptive", component: "ParentAdaptiveDetail", subview: "this-week" },
    "learners/[learnerId]/plan-changes": { mobileScreen: "parent-adaptive", component: "ParentAdaptiveDetail", subview: "plan-changes" },
    "learners/[learnerId]/digest": { mobileScreen: "parent-adaptive", component: "ParentAdaptiveDetail", subview: "digest" },
    "learners/[learnerId]/progress": { mobileScreen: "progress", component: "GuardianProgress" },
    // Per-session review detail (same spec) — a REAL native screen: it reads
    // THAT session's summary (getLessonShellSummary) and verifies the summary
    // belongs to [learnerId] before rendering, so neither param is decorative.
    "learners/[learnerId]/sessions/[sessionId]": { mobileScreen: "session-review", component: "SessionReview" },
    // Baseline Readiness Center (ADR 0014, board 1d) — parent-only surface;
    // contextual (reached from CareTeam / ParentHome), so it has no nav-registry
    // destination and destinations.ts derives it from this row.
    "learners/[learnerId]/readiness": { mobileScreen: "readiness", component: "BaselineReadiness" },
    "learners/[learnerId]/team": { mobileScreen: "care-team", component: "CareTeam" },
    "learners/[learnerId]/work": { mobileScreen: "learner-work", component: "LearnerWork" },
    messages: { mobileScreen: "messages", component: "Messages" },
    notifications: { mobileScreen: "notifications", component: "ParentNotifications" },
    privacy: { mobileScreen: "privacy", component: "Privacy" },
    // Top-level parent Progress (web /parent/progress), scoped to the parent's
    // active learner — the web half of a destination mobile already carried.
    progress: { mobileScreen: "progress", component: "GuardianProgress" },
    "privacy/consent": { mobileScreen: "privacy", component: "Privacy" },
    "privacy/delete": { mobileScreen: "privacy", component: "Privacy" },
    "privacy/export": { mobileScreen: "privacy", component: "Privacy" },
    reports: { mobileScreen: "reports", component: "ParentReports" },
    resources: { mobileScreen: "resources", component: "Resources" },
    // Exact article by slug (P-07) — never the library root with the slug lost.
    "resources/[slug]": { mobileScreen: "resource-detail", component: "ResourceDetail" },
    sessions: { mobileScreen: "sessions", component: "ParentSessions" },
    // ?tab opens the named settings pane (web /parent/settings?tab=billing).
    settings: { mobileScreen: "settings", component: "Settings", queryKeys: ["tab"] },
    team: { mobileScreen: "care-team", component: "CareTeam" },
  },
  caregiver: {
    "": { mobileScreen: "home", component: "CaregiverHome" },
    access: { mobileScreen: "access", component: "CaregiverAccess", queryKeys: ["grant"] },
    // Day-One caregiver adaptive surface (CARE-OVERVIEW-01 / CARE-EVIDENCE-02,
    // web /caregiver/adaptive: scoped overview + contribute evidence). Its
    // reads live on the web-local care-adaptive projection; the native
    // caregiver adaptive surface is the shared Main-Brain screen (findings +
    // task center, server-scoped to the caregiver relationship), where this
    // deep link lands until a dedicated care screen ships.
    adaptive: { mobileScreen: "brain", component: "ParentBrain" },
    assignments: { mobileScreen: "assignments", component: "CaregiverAssignments" },
    // Main Brain caregiver view (design handoff MB-11): same durable task
    // center + server-projected findings screen the parent uses — the server
    // scopes tasks to the caregiver audience and projects findings for the
    // caregiver relationship, so the shared screen stays honest per role.
    brain: { mobileScreen: "brain", component: "ParentBrain" },
    calendar: { mobileScreen: "calendar", component: "ParentCalendar" },
    goals: { mobileScreen: "goals", component: "CaregiverGoals" },
    learners: { mobileScreen: "home", component: "CaregiverHome" },
    messages: { mobileScreen: "messages", component: "Messages" },
    notifications: { mobileScreen: "notifications", component: "ParentNotifications" },
    // D05/B12: an observation request's respond deep link (the role-task
    // feed's exact destination). CaregiverTasks consumes intent.params
    // .requestId — the named request's card renders first (or the safe
    // not-available state when the server no longer lists it).
    "observations/respond/[requestId]": { mobileScreen: "tasks", component: "CaregiverTasks" },
    progress: { mobileScreen: "progress", component: "GuardianProgress" },
    reports: { mobileScreen: "reports", component: "RoleReports" },
    resources: { mobileScreen: "resources", component: "Resources" },
    "resources/[slug]": { mobileScreen: "resource-detail", component: "ResourceDetail" },
    sessions: { mobileScreen: "sessions", component: "ParentSessions" },
    settings: { mobileScreen: "settings", component: "Settings" },
  },
  teacher: {
    "": { mobileScreen: "home", component: "TeacherHome" },
    "quizzes/[id]/submissions/[submissionId]": { mobileScreen: "web-handoff", component: "WebHandoff" },
    access: { mobileScreen: "web-handoff", component: "WebHandoff", queryKeys: ["learner", "grant"] },
    teach: { mobileScreen: "teacher-teach", component: "TeacherTeach" },
    "teach/[sessionId]": { mobileScreen: "teacher-teach-live", component: "TeacherTeachLive" },
    "teach/[sessionId]/review": { mobileScreen: "teacher-teach-review", component: "TeacherTeachReview" },
    assignments: { mobileScreen: "assignments", component: "TeacherAssignments" },
    calendar: { mobileScreen: "calendar", component: "TeacherCalendar" },
    // Weekly Learning (D03/D07, 2026-09-17 handoff): context chips, the
    // planned class-focus card and the typed weekly-plan quick add on the
    // phone; the syllabus-link flow and corrections inbox stay web
    // surfaces, reached by a working handoff carrying the class context.
    "classroom-sync": { mobileScreen: "classroom-sync", component: "TeacherWeekly" },
    // The corrections inbox and syllabus-link flow are web surfaces; their
    // deep links land on the SAME class context natively (TeacherWeekly),
    // which carries the working `?classId=` handoff back to each web flow —
    // never a silent drop, never a dead instruction.
    "classroom-sync/corrections": { mobileScreen: "classroom-sync", component: "TeacherWeekly" },
    "classroom-sync/link": { mobileScreen: "classroom-sync", component: "TeacherWeekly" },
    gradebook: { mobileScreen: "gradebook", component: "TeacherGradebook" },
    iep: { mobileScreen: "iep", component: "TeacherIep" },
    // Classroom implementation (design handoff 2026-09, Surface F): the
    // teacher's priority inbox and the per-learner class-context view, both
    // composed over the canonical teacher projection. The learner view
    // consumes intent.params.learnerId, so a link to one learner opens THAT
    // learner, never the generic inbox.
    implementation: { mobileScreen: "implementation", component: "TeacherImplementation" },
    "implementation/[learnerId]": { mobileScreen: "implementation", component: "TeacherImplementation" },
    "learners/provision": { mobileScreen: "provision", component: "ProvisionLearner" },
    messages: { mobileScreen: "messages", component: "Messages" },
    // Review decisions remain in the web console. Legacy status/filter
    // queries are consumed only to mark the pending-only queue notice.
    "review-queue": { mobileScreen: "web-handoff", component: "WebHandoff", queryKeys: ["learner", "filter", "status", "pendingOnly"] },
    quizzes: { mobileScreen: "quizzes", component: "TeacherQuizzes" },
    // Exact quiz workspace by id (P-09): TeacherQuizzes consumes intent.params
    // .id to open THAT quiz's editor/results — never just the list.
    "quizzes/[id]": { mobileScreen: "quizzes", component: "TeacherQuizzes" },
    reports: { mobileScreen: "reports", component: "RoleReports" },
    settings: { mobileScreen: "settings", component: "Settings" },
    students: { mobileScreen: "students", component: "TeacherHome" },
    // Main Brain professional insights (design handoff MB-11): the same
    // BD-01 findings + BD-02 evidence reads as the web adaptive page.
    "students/[learnerId]/adaptive": { mobileScreen: "adaptive", component: "BrainInsights" },
    "students/[learnerId]/corrections/[incidentId]": { mobileScreen: "correction-notice", component: "CorrectionNotice" },
    "students/[learnerId]/work": { mobileScreen: "learner-work", component: "LearnerWork" },
    syllabus: { mobileScreen: "syllabus", component: "TeacherSyllabus" },
    // Weekly Learning (D07): web /teacher/weekly and the classroom-sync
    // destination are the same native surface — TeacherWeekly renders the
    // context chips, weekly-plan quick add and planned focus for both.
    weekly: { mobileScreen: "classroom-sync", component: "TeacherWeekly" },
    // Planning assistant (WS14): the native twin is the inline
    // TeacherAssistantSection at the top of the syllabus screen.
    "syllabus/assistant": { mobileScreen: "syllabus", component: "TeacherSyllabus", subview: "assistant" },
    // Syllabus-sync S3: the will-teach preview renders as a TeacherSyllabus
    // section natively (same reads, same resolver truth).
    "will-teach": { mobileScreen: "syllabus", component: "TeacherSyllabus", subview: "willteach" },
    // Teaching preview (web /teacher/teaching-preview, flag-gated): a desktop
    // authoring check of generated teaching segments with no native twin, so
    // the link hands off to web. ?topic is not declared: WebHandoff opens the
    // original path and does not read it.
    "teaching-preview": { mobileScreen: "web-handoff", component: "WebHandoff" },
    // District launch teacher setup (T1-T3, web /teacher/launch/[id]): web-only
    // setup workflow that hands off to the browser without native screens.
    "launch/[id]": { mobileScreen: "web-handoff", component: "WebHandoff" },
    // Objective coverage matrix (AG2 / I2, web /teacher/objective-coverage):
    // wide per-class and per-student matrix hands off to the browser.
    "objective-coverage": { mobileScreen: "web-handoff", component: "WebHandoff" },
  },
  therapist: {
    "": { mobileScreen: "home", component: "TherapistHome" },
    "iep-input/[requestId]": { mobileScreen: "web-handoff", component: "WebHandoff", queryKeys: ["learner"] },
    access: { mobileScreen: "access", component: "TherapistAccess", queryKeys: ["grant"] },
    caseload: { mobileScreen: "clients", component: "TherapistHome" },
    clients: { mobileScreen: "clients", component: "TherapistHome" },
    // Main Brain professional insights (design handoff MB-11), same shared
    // screen as the teacher entry — reads are identical for both roles.
    "clients/[learnerId]/adaptive": { mobileScreen: "adaptive", component: "BrainInsights" },
    "clients/[learnerId]/adaptive-care": { mobileScreen: "care-adaptive", component: "TherapistAdaptiveCare" },
    goals: { mobileScreen: "goals", component: "TherapistGoals" },
    messages: { mobileScreen: "messages", component: "Messages" },
    notes: { mobileScreen: "notes", component: "TherapistNotes" },
    reports: { mobileScreen: "reports", component: "RoleReports" },
    sessions: { mobileScreen: "sessions", component: "TherapistSessions" },
    settings: { mobileScreen: "settings", component: "Settings" },
  },
};

export const MOBILE_PARITY_ROLE_ORDER: AppRole[] = ["learner", "parent", "caregiver", "teacher", "therapist"];

// ---------------------------------------------------------------------------
// Global (non-role-prefixed) app routes
// ---------------------------------------------------------------------------

/**
 * Canonical global web routes (no role prefix) that open natively. One table —
 * NOT duplicated into every role map — with a per-role destination where the
 * same URL legitimately lands different roles on different surfaces
 * (/quiz/[id] is the learner take surface AND the teacher's quiz workspace).
 *
 * A role absent from a pattern's map gets the wrong-role recovery intent,
 * never a silent drop and never another role's surface (fail-closed).
 *
 * "accept-invite", "welcome/[token]" and "reset-password" are ALSO intercepted
 * ahead of the router (their tokens go to dedicated pre-auth surfaces); the
 * rows here declare them for the parity audit and for signed-in arrivals.
 */
export const GLOBAL_ROUTE_PARITY: Record<string, Partial<Record<AppRole, MobileRouteParity>>> = {
  "quiz/[id]": {
    learner: { mobileScreen: "quizzes", component: "Quizzes" },
    teacher: { mobileScreen: "quizzes", component: "TeacherQuizzes" },
  },
  "adult-workspace": {
    parent: { mobileScreen: "adult-workspace", component: "AdultJourneyWorkspace", queryKeys: ["screen","learnerId","source","recordId","subview","revision"] },
    caregiver: { mobileScreen: "adult-workspace", component: "AdultJourneyWorkspace", queryKeys: ["screen","learnerId","source","recordId","subview","revision"] },
    teacher: { mobileScreen: "adult-workspace", component: "AdultJourneyWorkspace", queryKeys: ["screen","learnerId","source","recordId","subview","revision"] },
    therapist: { mobileScreen: "adult-workspace", component: "AdultJourneyWorkspace", queryKeys: ["screen","learnerId","source","recordId","subview","revision"] },
  },
  "accept-invite": {
    parent: { mobileScreen: "accept-invite", component: "SignedInAdultInvitation", queryKeys: ["token"] },
    caregiver: { mobileScreen: "accept-invite", component: "SignedInAdultInvitation", queryKeys: ["token"] },
    teacher: { mobileScreen: "accept-invite", component: "SignedInAdultInvitation", queryKeys: ["token"] },
    therapist: { mobileScreen: "accept-invite", component: "SignedInAdultInvitation", queryKeys: ["token"] },
  },
  "welcome/[token]": {
    parent: { mobileScreen: "accept-invite", component: "SignedInAdultInvitation" },
    caregiver: { mobileScreen: "accept-invite", component: "SignedInAdultInvitation" },
    teacher: { mobileScreen: "accept-invite", component: "SignedInAdultInvitation" },
    therapist: { mobileScreen: "accept-invite", component: "SignedInAdultInvitation" },
  },
  // Clerk-era invitation links (ADR 0022): /invite/:token carries the token in
  // the PATH. Intercepted pre-router exactly like accept-invite (linking.ts →
  // pendingInviteToken); declared here for the parity audit + signed-in
  // arrivals, landing on the same acceptance surface.
  "invite/[token]": {
    parent: { mobileScreen: "accept-invite", component: "SignedInAdultInvitation" },
    caregiver: { mobileScreen: "accept-invite", component: "SignedInAdultInvitation" },
    teacher: { mobileScreen: "accept-invite", component: "SignedInAdultInvitation" },
    therapist: { mobileScreen: "accept-invite", component: "SignedInAdultInvitation" },
  },
  "reset-password": {
    learner: { mobileScreen: "reset-password", component: "ResetPassword", queryKeys: ["token"] },
    parent: { mobileScreen: "reset-password", component: "ResetPassword", queryKeys: ["token"] },
    caregiver: { mobileScreen: "reset-password", component: "ResetPassword", queryKeys: ["token"] },
    teacher: { mobileScreen: "reset-password", component: "ResetPassword", queryKeys: ["token"] },
    therapist: { mobileScreen: "reset-password", component: "ResetPassword", queryKeys: ["token"] },
  },
  // Care-team assessment invitation surface (web /assessment/[learnerId]?name=…).
  "discovery-preparation/[learnerId]": {
    parent: { mobileScreen: "discovery-preparation", component: "NativePreparation", queryKeys: ["source"] },
    teacher: { mobileScreen: "discovery-preparation", component: "NativePreparation", queryKeys: ["source"] },
    learner: { mobileScreen: "discovery-preparation", component: "NativePreparation", queryKeys: ["source"] },
  },
  // Request tokens are intercepted by Shell before generic history persistence,
  // so staff with a request-scoped school role need no global teacher privileges.
  "assessment/[learnerId]": {
    parent: { mobileScreen: "assessment", component: "Assessment" },
    caregiver: { mobileScreen: "assessment", component: "Assessment" },
    teacher: { mobileScreen: "assessment", component: "Assessment" },
    therapist: { mobileScreen: "assessment", component: "Assessment" },
  },
  "onboarding/baseline-adaptive": {
    parent: {mobileScreen:"linked-discovery",component:"LinkedAssessment",queryKeys:["learnerId","preparationSource","preparationCycle"]},
    teacher: {mobileScreen:"linked-discovery",component:"LinkedAssessment",queryKeys:["learnerId","preparationSource","preparationCycle"]},
    learner: {mobileScreen:"linked-discovery",component:"LinkedAssessment",queryKeys:["learnerId","preparationSource","preparationCycle"]},
  },
  "onboarding/brain-review": {
    parent: {mobileScreen:"discovery-review",component:"NativeDiscoveryReview",queryKeys:["learnerId","sessionId","reportId"]},
    teacher: {mobileScreen:"discovery-review",component:"NativeDiscoveryReview",queryKeys:["learnerId","sessionId","reportId"]},
  },
  // Identical web and native address. The assessment service authorizes either reviewer.
  "profile-review/[learnerId]": {
    parent: { mobileScreen: "discovery-review", component: "NativeDiscoveryReview", queryKeys: ["sessionId","reportId"] },
    teacher: { mobileScreen: "discovery-review", component: "NativeDiscoveryReview", queryKeys: ["sessionId","reportId"] },
  },
};

// ---------------------------------------------------------------------------
// RouteIntent — the canonical route-intent contract (ADR 0021)
// ---------------------------------------------------------------------------

/** How the link entered the app. */
const REGISTERED_MOBILE_SCREENS: ReadonlySet<string> = new Set([
  ...Object.values(WEB_TO_MOBILE_ROUTE_PARITY).flatMap((table) => Object.values(table).map((r) => r.mobileScreen)),
  ...Object.values(GLOBAL_ROUTE_PARITY).flatMap((byRole) => Object.values(byRole).map((r) => r!.mobileScreen)),
]);

/** True when any role's parity table registers `screen` as a native destination. */
export function isRegisteredMobileScreen(screen: string): boolean {
  return REGISTERED_MOBILE_SCREENS.has(screen);
}

export type RouteIntentSource =
  | "nav"
  | "internal_link"
  | "email"
  | "push"
  | "universal_link"
  | "custom_scheme";

export const ROUTE_INTENT_SOURCES: readonly RouteIntentSource[] = [
  "nav", "internal_link", "email", "push", "universal_link", "custom_scheme",
];

/**
 * Everything a resolved deep link asks the shell to do. Carried on the
 * navigation entry (navState v2), persisted, restored by Back, and consumed by
 * the destination. ALL named parameters are preserved generically in `params`
 * — never as one-off fields.
 */
export interface RouteIntent {
  v: 1;
  /** Web-shaped canonical path, always kept (e.g. "/parent/learners/l-1/edit"). */
  canonicalPath: string;
  /** The role the link is addressed to (null for global routes). */
  role: AppRole | null;
  /** The parity-table mobileScreen this intent opens. */
  screen: string;
  /** EVERY [param] capture from the pattern, by name. */
  params: Record<string, string>;
  /** Query parameters, preserved verbatim (decoded). */
  query: Record<string, string>;
  /** URL fragment without "#", or null. */
  fragment: string | null;
  /** Requested tab/pane inside the destination (deterministic entry). */
  subview: string | null;
  /** Requested interaction mode ("edit", "homework", …). */
  mode: string | null;
  /** The learner this intent is scoped to — the context-safety anchor. */
  learnerContext: string | null;
  /** Back target when the stack is cold (a top-level or prefix destination). */
  parentDestination: string;
  source: RouteIntentSource;
  /** ISO-8601 receipt timestamp. */
  receivedAt: string;
}

/** Why a resolution ended in a recovery surface instead of the destination. */
export type RouteRecoveryReason = "wrong_role" | "unsupported";

export type DeepRouteResolution =
  /** The signed-in role may open this route: navigate to intent.screen. */
  | { status: "match"; intent: RouteIntent }
  /** First-party route addressed to a DIFFERENT role (or one this role has no
   *  mapping for). Fail-closed: the shell shows the wrong-role recovery state
   *  — never the other role's surface, never a silent drop. */
  | { status: "wrong_role"; intent: RouteIntent; reason: RouteRecoveryReason }
  /** First-party path with no declared native destination (admin workspaces,
   *  marketing pages…). The shell offers the web handoff recovery state. */
  | { status: "unsupported"; intent: RouteIntent; reason: RouteRecoveryReason };

/** Extra link context threaded into resolution (query/fragment/source). */
export interface ResolveDeepRouteInput {
  query?: Record<string, string>;
  fragment?: string | null;
  source?: RouteIntentSource;
  /** Injectable clock for tests; defaults to the current time. */
  receivedAt?: string;
}

/**
 * Normalize legacy link dialects still present in OLD notification rows /
 * emails so they land on today's canonical routes instead of dropping:
 *   - "/dashboard/parent/..." — the pre-superapp URL prefix;
 *   - ".../learner/<id>/..." — the singular form of today's "learners/<id>".
 * New emitters write canonical links; this keeps years of stored links live.
 * (Foreign-host absolute URLs — e.g. Stripe invoices — never reach here: the
 * shell opens them with the OS browser, not the in-app router.)
 */
function normalizeSegments(segments: string[]): string[] {
  const out = segments[0]?.toLowerCase() === "dashboard" ? segments.slice(1) : segments;
  return out.map((seg, i) => {
    if (seg !== "learner") return seg;
    // ".../<adult-role>/learner/<id>/..." is always the legacy singular form.
    // A LEADING "learner" is left alone: it is the learner role's own URL
    // prefix (web /learner/...), and rewriting it would let a learner-role
    // link mis-resolve against an adult's roster routes.
    const afterAdultRolePrefix =
      i === 1 && out[0]?.toLowerCase() in WEB_TO_MOBILE_ROUTE_PARITY && out[0]?.toLowerCase() !== "learner";
    return afterAdultRolePrefix ? "learners" : seg;
  });
}

function literalCount(pattern: string): number {
  if (pattern === "") return 0;
  return pattern.split("/").filter((p) => !p.startsWith("[")).length;
}

/** Match `segments` against `pattern`, returning the named captures or null. */
function matchPattern(pattern: string, segments: string[]): Record<string, string> | null {
  const parts = pattern === "" ? [] : pattern.split("/");
  if (parts.length !== segments.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part.startsWith("[") && part.endsWith("]")) {
      params[part.slice(1, -1)] = safeDecode(segments[i]);
    } else if (part !== segments[i]) {
      return null;
    }
  }
  return params;
}

function safeDecode(s: string): string {
  try { return decodeURIComponent(s); } catch { return s; }
}

/** Longest-first pattern order: more literal segments win over captures. */
function orderedPatterns(table: Record<string, MobileRouteParity>): string[] {
  return Object.keys(table).sort((a, b) => literalCount(b) - literalCount(a) || b.length - a.length);
}

/**
 * The Back target when the stack is cold: the nearest PREFIX pattern's screen
 * (e.g. ".../learners/[id]/curriculum" → ".../learners/[id]" → "learners"),
 * falling back to the role home. The shell seeds the stack with it when a deep
 * link lands on a fresh session, so hardware Back has somewhere honest to go.
 */
function deriveParentDestination(table: Record<string, MobileRouteParity>, pattern: string): string {
  const parts = pattern === "" ? [] : pattern.split("/");
  for (let n = parts.length - 1; n > 0; n--) {
    const prefix = parts.slice(0, n).join("/");
    const row = table[prefix];
    if (row) return row.mobileScreen;
  }
  return table[""]?.mobileScreen ?? "home";
}

function buildIntent(args: {
  canonicalPath: string;
  role: AppRole | null;
  row: MobileRouteParity;
  params: Record<string, string>;
  input: ResolveDeepRouteInput;
  parentDestination: string;
}): RouteIntent {
  const { canonicalPath, role, row, params, input, parentDestination } = args;
  const query = input.query ?? {};
  const queryDestination = Object.entries(row.queryDestinations ?? {}).find(([key]) => /^[A-Za-z0-9_-]{1,128}$/.test(query[key] ?? ""))?.[1];
  const fragment = input.fragment ?? null;
  // A fragment naming a declared subview alias is a deterministic-entry
  // request too (e.g. "#recommendations" → the brain tab).
  const fragmentSubview =
    fragment && row.fragments?.includes(fragment) ? aliasFragmentToSubview(fragment) : null;
  return {
    v: 1,
    canonicalPath,
    role,
    screen: queryDestination?.mobileScreen ?? row.mobileScreen,
    params,
    query,
    fragment,
    subview: row.subview ?? fragmentSubview,
    mode: row.mode ?? (typeof query.mode === "string" && query.mode ? query.mode : null),
    learnerContext: params.learnerId ?? (typeof query.learnerId === "string" && query.learnerId ? query.learnerId : null),
    parentDestination,
    source: input.source ?? "internal_link",
    receivedAt: input.receivedAt ?? new Date().toISOString(),
  };
}

/** Fragment aliases that map onto LearnerDetail subviews. */
function aliasFragmentToSubview(fragment: string): string {
  return fragment === "recommendations" ? "brain" : fragment;
}

/** A minimal intent for recovery states (wrong-role / unsupported paths). */
function recoveryIntent(
  canonicalPath: string,
  role: AppRole | null,
  input: ResolveDeepRouteInput,
): RouteIntent {
  return {
    v: 1,
    canonicalPath,
    role,
    screen: "link-recovery",
    params: {},
    query: input.query ?? {},
    fragment: input.fragment ?? null,
    subview: null,
    mode: null,
    learnerContext: null,
    parentDestination: "home",
    source: input.source ?? "internal_link",
    receivedAt: input.receivedAt ?? new Date().toISOString(),
  };
}

/**
 * Resolve a web-shaped path against the declared route tables for the
 * signed-in role — the SAME tables the parity audits check, so every declared
 * route is a real runtime navigation, not just a static mapping.
 *
 * The first segment may name the app role (web URLs are role-prefixed, e.g.
 * /parent/learners/123). Resolution is fail-closed:
 *   • a link addressed to a DIFFERENT role → wrong_role recovery intent —
 *     the app NEVER navigates a session onto another role's surface;
 *   • a global route the signed-in role has no mapping for → wrong_role;
 *   • a first-party path with no native destination at all → unsupported
 *     (web-handoff recovery).
 * Returns null only for unusable input (unknown role, empty path) — those are
 * malformed, not droppable user intent.
 */
export function resolveDeepRoute(
  role: string,
  rawSegments: string[],
  input: ResolveDeepRouteInput = {},
): DeepRouteResolution | null {
  const table = WEB_TO_MOBILE_ROUTE_PARITY[role as AppRole];
  const segments = normalizeSegments(rawSegments);
  if(!table && ["sped_lead","school_admin","district_admin","platform_admin"].includes(role) &&
    segments.length===1 && segments[0]==="adult-workspace"){
    // Admission to the school assignment chooser only. The recipient's authenticated /mine
    // reply must identify a current assignment before any school/learner content can render.
    const intent=navIntent({role:null,screen:"adult-workspace",canonicalPath:"/adult-workspace",query:input.query});
    return {status:"match",intent:{...intent,source:input.source??"internal_link",receivedAt:input.receivedAt??intent.receivedAt}};
  }
  if (!table) return null;

  let rest = segments;
  let addressedRole: AppRole | null = null;
  const maybeRole = segments[0]?.toLowerCase();
  if (maybeRole && maybeRole in WEB_TO_MOBILE_ROUTE_PARITY) {
    addressedRole = maybeRole as AppRole;
    rest = segments.slice(1);
  }

  // A link explicitly addressed to a different role: fail-closed recovery.
  if (addressedRole && addressedRole !== role) {
    const canonicalPath = `/${segments.join("/")}`;
    return { status: "wrong_role", intent: recoveryIntent(canonicalPath, addressedRole, input), reason: "wrong_role" };
  }

  // Role-scoped table (bare or same-role-prefixed paths).
  for (const pattern of orderedPatterns(table)) {
    const params = matchPattern(pattern, rest);
    if (!params) continue;
    const canonicalPath = `/${[role, ...rest].join("/")}`;
    return {
      status: "match",
      intent: buildIntent({
        canonicalPath,
        role: role as AppRole,
        row: table[pattern],
        params,
        input,
        parentDestination: deriveParentDestination(table, pattern),
      }),
    };
  }

  // Global routes (no role prefix on the URL). Only for un-prefixed paths: a
  // same-role-prefixed path that missed the role table is role-scoped-unknown.
  if (!addressedRole) {
    for (const pattern of Object.keys(GLOBAL_ROUTE_PARITY)) {
      const params = matchPattern(pattern, rest);
      if (!params) continue;
      const canonicalPath = `/${rest.join("/")}`;
      const row = GLOBAL_ROUTE_PARITY[pattern][role as AppRole];
      if (!row) {
        // Real route, but not for this role (e.g. a parent opening /quiz/…).
        return { status: "wrong_role", intent: recoveryIntent(canonicalPath, null, input), reason: "wrong_role" };
      }
      return {
        status: "match",
        intent: buildIntent({
          canonicalPath,
          role: null,
          row,
          params,
          input,
          parentDestination: table[""]?.mobileScreen ?? "home",
        }),
      };
    }
  }

  // First-party path with no native destination (admin workspaces, web-only
  // surfaces): named recovery with a web handoff, never a silent drop.
  const canonicalPath = `/${segments.join("/")}`;
  return {
    status: "unsupported",
    intent: recoveryIntent(canonicalPath, addressedRole, input),
    reason: "unsupported",
  };
}

// ---------------------------------------------------------------------------
// Intent validation + equality (used by navState persistence and tests)
// ---------------------------------------------------------------------------

function isStringRecord(v: unknown): v is Record<string, string> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  return Object.entries(v as Record<string, unknown>).every(
    ([k, val]) => typeof k === "string" && typeof val === "string",
  );
}

/**
 * Strict structural validation for a persisted/deserialized intent. Anything
 * that fails is TAMPERED-OR-STALE and the caller must collapse to the role's
 * home rather than render unvalidated context.
 */
export function isValidRouteIntent(v: unknown): v is RouteIntent {
  if (!v || typeof v !== "object") return false;
  const i = v as Record<string, unknown>;
  return (
    i.v === 1 &&
    typeof i.canonicalPath === "string" && i.canonicalPath.startsWith("/") &&
    (i.role === null || (typeof i.role === "string" && i.role in WEB_TO_MOBILE_ROUTE_PARITY)) &&
    typeof i.screen === "string" && i.screen.length > 0 &&
    isStringRecord(i.params) &&
    isStringRecord(i.query) &&
    (i.fragment === null || typeof i.fragment === "string") &&
    (i.subview === null || typeof i.subview === "string") &&
    (i.mode === null || typeof i.mode === "string") &&
    (i.learnerContext === null || typeof i.learnerContext === "string") &&
    typeof i.parentDestination === "string" &&
    typeof i.source === "string" && (ROUTE_INTENT_SOURCES as readonly string[]).includes(i.source) &&
    typeof i.receivedAt === "string"
  );
}

/**
 * Build an intent for an IN-APP navigation to an intent-consuming screen (the
 * same shape a deep link to `canonicalPath` would produce, with source "nav").
 * Keeps CTA targets and deep links on one code path — the screen can't tell
 * (and must not care) whether it was reached by tap or by URL.
 */
export function navIntent(args: {
  canonicalPath: string;
  role: AppRole | null;
  screen: string;
  params?: Record<string, string>;
  query?: Record<string, string>;
  fragment?: string | null;
  subview?: string | null;
  mode?: string | null;
  learnerContext?: string | null;
  parentDestination?: string;
}): RouteIntent {
  return {
    v: 1,
    canonicalPath: args.canonicalPath,
    role: args.role,
    screen: args.screen,
    params: args.params ?? {},
    query: args.query ?? {},
    fragment: args.fragment ?? null,
    subview: args.subview ?? null,
    mode: args.mode ?? null,
    learnerContext: args.learnerContext ?? args.params?.learnerId ?? null,
    parentDestination: args.parentDestination ?? "home",
    source: "nav",
    receivedAt: new Date().toISOString(),
  };
}

/**
 * Identity of the CONTEXT an intent addresses — two intents with the same key
 * open the same record/subview, so re-navigation dedupes; different keys (quiz
 * A vs quiz B) create distinct history entries. Source/receivedAt are delivery
 * metadata, not identity.
 */
export function routeIntentKey(intent: RouteIntent | null): string {
  if (!intent) return "";
  const sortEntries = (r: Record<string, string>) =>
    Object.keys(r).sort().map((k) => `${k}=${r[k]}`).join("&");
  return [
    intent.canonicalPath,
    sortEntries(intent.params),
    sortEntries(intent.query),
    intent.fragment ?? "",
    intent.subview ?? "",
    intent.mode ?? "",
  ].join("|");
}

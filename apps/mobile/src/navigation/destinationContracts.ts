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
    component: "LearnerDetail",
    consumes: ["learnerId"],
    optionalQuery: ["change", "run"],
    fragments: ["recommendations", "overview", "goals", "progress", "curriculum", "brain", "team", "homework", "gradebook"],
    subviews: ["overview", "goals", "progress", "curriculum", "brain", "team", "homework", "gradebook"],
    evidence: ["useRouteIntent(", "intent?.subview", "detail?.id"],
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
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "params.assignmentId"],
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
    // Parent read-only classwork mirror (ADR 0044) — learner-scoped read.
    component: "ParentClasswork",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "params.learnerId"],
  },
  {
    component: "TutorStage",
    consumes: ["tutorId"],
    optionalQuery: ["mode"],
    fragments: [],
    subviews: [],
    evidence: ["stageTutor", "intent?.mode"],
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
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "params.tutorId"],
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
    component: "ParentBrainProfile",
    consumes: ["learnerId"],
    optionalQuery: ["change"],
    fragments: [],
    subviews: [],
    evidence: ["useRouteIntent(", "params.learnerId", "query.change"],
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
    component: "LearnerWork",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useApp("],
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
    component: "ParentIepReview",
    consumes: ["learnerId"],
    optionalQuery: [],
    fragments: [],
    subviews: [],
    evidence: ["useApp("],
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
    component: "AcceptInvite",
    consumes: ["token"],
    optionalQuery: ["token"],
    fragments: [],
    subviews: [],
    evidence: ["token"],
  },
  {
    component: "ResetPassword",
    consumes: [],
    optionalQuery: ["token"],
    fragments: [],
    subviews: [],
    evidence: ["token"],
  },
];

const byComponent = new Map(DESTINATION_CONTRACTS.map((c) => [c.component, c]));

export function destinationContract(component: string): DestinationContract | null {
  return byComponent.get(component) ?? null;
}

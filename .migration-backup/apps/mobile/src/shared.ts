/**
 * Single choke-point for the shared, framework-agnostic data layer.
 * The whole mobile app imports the same lib/api contract, types, and useResult
 * that the web app uses via the @/ alias to apps/web/src. Web and mobile keep
 * endpoint parity by sharing this API surface.
 */
export * as api from "@/lib/api";
export type { TutorLevel } from "@/lib/api";
export { useResult } from "@/lib/api/useResult";
// Teacher syllabus pipeline types live in lib/api (wire-level shapes, not contracts).
export type { SyllabusUpload, SyllabusUploadList, SyllabusAlignmentEntry } from "@/lib/api";
// D05/B12: care-team task requests (the respond flow reads the same record
// the web flow does — note, status, learner binding).
export type { TaskRequestRecord } from "@/lib/api";
// GEN-ED Curriculum Alignment (ADR 0013) wire shapes — parent hub + requests,
// teacher documents/versions/publish targets (same lib/api layer as web).
export type {
  CurriculumHub, CurriculumHubSubject, CurriculumRequest, CurriculumEmailDelivery,
  CurriculumTeacherDocument, CurriculumVersionSummary, CurriculumVersionUnit,
  LearnerAffiliation,
} from "@/lib/api";
export type {
  Result, Role, User, Tutor, TutorId, Kpi, RosterStudent, Invite, ID,
  Learner, Conversation, Message, Report, Session, CalendarEvent, Notification,
  ScratchPadHistory, ScratchPadHistoryEntry,
  LearnerEngagement, LearnerRewards, LessonRun, EngagementState, EngagementBadge, IEP, IEPGoal, MasteryMap, BrainProfile, TeamMember,
  TeamEntitlements, RoleSeatEntitlement, CollaborationSeatRole,
  HomeworkAssignment, QuestWorld, QuestProgress, ShopItem, BreakActivity, XpAwardResult, Challenge, LeaderboardEntry,
  // enterprise reads backed by real /api/** endpoints (shared with the web app)
  LearnerProgress, StandardAlignmentRow, LivingIEP, GoalBankItem,
  BillingState, BillingPlan, PlanId, Invoice, LearnerUsageInfo, LearnerEntitlementSnapshot,
  // per-learner plan + Pro subject selection (web /parent/billing/upgrade parity)
  LearnerPlanInfo, LearnerSubjectsInfo, LearnerSubjectOption,
  // teacher onboarding tracks + instruction depth (shared with the web app)
  TeacherRosterEntry, PendingInvite, TeacherCalendarEvent, TeacherReportData,
  TeacherGradebook, TeacherGradebookLearner, TeacherGradebookEntry,
  PointsGradebook, PointsGradebookLearner, TeacherQuiz, QuizResultRow,
  // learner-facing quizzes (shared with web /learner/quizzes + /quiz/[id])
  LearnerQuizListItem, QuizForTaking, QuizSubmissionResult,
} from "@/lib/contracts/types";

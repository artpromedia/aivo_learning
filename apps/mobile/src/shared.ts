/**
 * Single choke-point for the shared, framework-agnostic data layer.
 * The whole mobile app imports the SAME lib/api contract + types + useResult
 * that the web app uses (via the @/ alias → repo /src). Phase 3 swaps the mock
 * bodies for real fetches and this app changes nothing.
 */
export * as api from "@/lib/api";
export { useResult } from "@/lib/api/useResult";
export type {
  Result, Role, User, Tutor, TutorId, Kpi, RosterStudent, Invite, ID,
  Learner, Conversation, Message, Report, Session, CalendarEvent, Notification,
  LearnerEngagement, LessonRun, EngagementState, EngagementBadge, IEP, IEPGoal, MasteryMap, BrainProfile, TeamMember,
  HomeworkAssignment, QuestWorld, QuestProgress, ShopItem, BreakActivity, XpAwardResult, Challenge, LeaderboardEntry,
  LessonStage, LessonBeat, LessonChoice,
  // enterprise reads backed by real /api/** endpoints (shared with the web app)
  LearnerProgress, StandardAlignmentRow, LivingIEP, GoalBankItem,
  BillingState, BillingPlan, PlanId,
} from "@/lib/contracts/types";

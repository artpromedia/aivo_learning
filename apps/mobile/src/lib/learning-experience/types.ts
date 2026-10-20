import type {
  ContributionKind as ContractContributionKind,
  LearnerExpression,
  LearnerGoalStatus as ContractLearnerGoalStatus,
  MilestoneStatus as ContractMilestoneStatus,
  OfflineManifest as ContractOfflineManifest,
  PortfolioShareAudience,
  ProjectResponseMethod,
  ProjectStatus as ContractProjectStatus,
  SuggestionSource,
  SuggestionStatus,
} from "@aivo/aivo-intelligence-contracts";

export type { LearnerExpression };
export type LearnerGoalStatus = ContractLearnerGoalStatus;
export type ProjectStatus = ContractProjectStatus;
export type CoLearningAdultRelationship = "parent" | "caregiver" | "teacher" | "therapist";
export type ContributionKind = ContractContributionKind;

export interface ArtifactRevision {
  revisionId: string;
  parentRevisionId: string | null;
  createdAt: string;
  deviceLabel?: string;
  content: ArtifactContent;
  contributions: Array<{ kind: ContributionKind; actorLabel: string; span?: [number, number] }>;
}
export type ArtifactContent =
  | { kind: "text"; text: string }
  | { kind: "drawing"; mediaId: string }
  | { kind: "audio"; mediaId: string; transcript?: string }
  | { kind: "photo"; mediaId: string; altText: string };
export interface Feedback {
  feedbackId: string;
  revisionId: string;
  source: "tutor_ai" | "adult";
  text: string;
  currency: "current" | "stale";
  createdAt: string;
}
export interface Project {
  projectId: string;
  learnerId: string;
  version: number;
  question: string;
  objectives: Array<{ objectiveId: string; label: string; subject: string }>;
  state: ProjectStatus;
  milestones: Array<{ milestoneId: string; label: string; state: ContractMilestoneStatus; dueAt?: string | null; version: number }>;
  artifacts: Array<{
    artifactId: string;
    title: string;
    currentRevisionId: string;
    version: number;
    revisions: ArtifactRevision[];
    conflict: null | { theirs: string; yours: string };
  }>;
  feedback: Feedback[];
  suggestions: Array<{ suggestionId: string; revisionId: string; source: SuggestionSource; text: string; state: SuggestionStatus }>;
  workload?: { plannerItemId: string | null };
  evidence?: { state: "not_evaluated" | "pending_review" | "linked"; criteria: string[] };
}
export interface ProjectSummary {
  projectId: string;
  question: string;
  state: Project["state"];
  updatedAt?: string;
}
export interface ProjectTemplate {
  templateId: string; title: string; question: string; objectiveIds?: string[];
  objectives?: Array<{ objectiveId: string; label: string; subject: string }>;
  subjectKeys?: string[]; responseMethods?: ProjectResponseMethod[]; milestones?: unknown[]; objectiveRefs?: unknown[];
}
export interface PortfolioEntry {
  entryId: string;
  projectId: string;
  artifactId: string;
  revisionId: string;
  title: string;
  reflection?: string;
  visibility: "private" | "shared";
  shares: PortfolioShare[];
}
export interface PortfolioShare {
  shareId: string;
  revisionId: string;
  audience: Array<{ kind: PortfolioShareAudience | string; label: string }>;
  audienceNames?: string[];
  state: "active" | "revoked" | "expired" | "acknowledged";
  createdAt: string;
  downloadedCopies?: number;
  copyNotice?: string;
}
export interface LearnerGoal {
  goalId: string;
  version: number;
  text: string;
  mode?: string;
  state: LearnerGoalStatus;
  objective?: { objectiveId: string; label: string };
  projectId?: string;
  nextStep: string | null;
  workloadFit: "fits" | "over_budget" | "unknown";
}
export interface SupportShare {
  shareId: string;
  cardVersion: number;
  audience: Array<{ relationshipId: string; label: string }>;
  state: "sent" | "acknowledged" | "routed_for_review" | "revoked";
  acknowledgedAt: string | null;
  reviewTaskId?: string | null;
}
export interface SupportCard {
  revisionId?: string | null;
  version: number;
  strengths: string[];
  preferences: string[];
  helpfulSupport: string[];
  requests: string[];
  shares: SupportShare[];
}
export interface SupportAudience {
  relationshipId: string;
  kind: string;
  label: string;
  policyRequiredAdult: boolean;
}
export type CoLearningState = "invited" | "active" | "handed_back" | "adult_disconnected" | "ended" | "expired" | "revoked";
export interface CoLearningSession {
  coLearningId: string;
  sessionId: string;
  state: CoLearningState;
  status: CoLearningState;
  version: number;
  learnerId: string;
  lessonSessionId: string;
  learner: { learnerId: string; displayName: string };
  adultRole?: CoLearningAdultRelationship;
  objective: { objectiveId: string; label: string; subject?: string };
}
export interface CoachView {
  asOf: string;
  version: number;
  goalExplanation: string;
  currentStep: { stepId: string; label: string; phase: string };
  cue: { text: string; answerBearing: boolean } | null;
  listenFor: string[];
  options: string[];
  lessonState: "in_step" | "on_break" | "independent_check" | "complete";
}
export interface Debrief {
  demonstrated: string[];
  neededSupport: string[];
  offscreenFollowUp: { text: string; materials: string[]; optional: true } | null;
  nextCheck: { label: string; dueAt: string | null } | null;
  exposure: "none" | "answer_exposed" | "unconfirmed";
}
export interface OfflineSupport { localPractice: boolean; artifactEditing: boolean; speech: "unsupported" | "on_device"; generation: "unsupported" }
export type OfflineManifest = ContractOfflineManifest & { supports?: OfflineSupport };
export interface OfflineOp {
  opId: string;
  kind: "attempt" | "artifact_revision" | "reflection";
  createdAt: string;
  payload: unknown;
}
export interface OfflineOpResult {
  opId: string;
  outcome: "accepted" | "duplicate" | "pending_validation" | "conflict" | "rejected_ineligible";
  reason?: string;
}
export interface ClassroomLive {
  sessionId: string;
  classroomId: string;
  seq: number;
  status: string;
  state: "active" | "paused" | "ended";
  classMode: "individual" | "class_paused" | "group_instruction";
  asOf: string;
  learners: Array<{
    learnerId: string; displayName: string;
    attendance: "joined" | "not_joined" | "absent" | "left";
    connection: "online" | "stale" | "offline"; personalBreak: boolean; accessIssue: boolean;
    helpRequest: { requestedAt: string } | null;
    evidenceSignal: { kind: "progressing" | "insufficient_evidence" | "misconception"; observedAt: string } | null;
    groupId: string | null;
  }>;
}

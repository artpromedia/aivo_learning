export type LxCapabilityState = "enabled" | "disabled" | "unsupported" | "pending_consent";
export type LxExperience = "coLearning" | "projects" | "classroom" | "offlinePackages" | "learnerVoice";

export interface LxCapabilities {
  contractVersion: "lx.v1";
  coLearning: { state: LxCapabilityState; reasonCode?: string };
  projects: { state: LxCapabilityState; reasonCode?: string };
  classroom: { state: LxCapabilityState; reasonCode?: string };
  offlinePackages: { state: LxCapabilityState; platforms: Array<"ios" | "android" | "web">; reasonCode?: string };
  learnerVoice: { state: LxCapabilityState; reasonCode?: string };
}

export interface ArtifactRevision {
  revisionId: string;
  parentRevisionId: string | null;
  createdAt: string;
  deviceLabel?: string;
  content: ArtifactContent;
  contributions: Array<{ by: "learner" | "adult" | "ai_suggestion_accepted"; actorLabel: string; span?: [number, number] }>;
}
export type ArtifactContent =
  | { kind: "text"; text: string }
  | { kind: "drawing"; mediaId: string }
  | { kind: "audio"; mediaId: string; transcript?: string }
  | { kind: "photo"; mediaId: string; altText: string };
export interface Feedback {
  feedbackId: string;
  revisionId: string;
  source: "tutor" | "teacher" | "adult";
  text: string;
  createdAt: string;
}
export interface Project {
  contractVersion: "lx.v1";
  projectId: string;
  learnerId: string;
  version: number;
  question: string;
  objectives: Array<{ objectiveId: string; label: string; subject: string }>;
  state: "draft" | "active" | "completed" | "archived";
  milestones: Array<{ milestoneId: string; label: string; state: "todo" | "done"; dueAt: string | null }>;
  artifacts: Array<{
    artifactId: string;
    title: string;
    currentRevisionId: string;
    revisions: ArtifactRevision[];
    conflict: null | { theirs: string; yours: string };
  }>;
  feedback: Feedback[];
  suggestions: Array<{ suggestionId: string; revisionId: string; source: "tutor"; text: string; state: "open" | "accepted" | "rejected" }>;
  workload: { plannerItemId: string | null };
  evidence: { state: "not_evaluated" | "pending_review" | "linked"; criteria: string[] };
}
export interface ProjectSummary {
  projectId: string;
  question: string;
  state: Project["state"];
  updatedAt?: string;
}
export interface ProjectTemplate { templateId: string; title: string; question: string; objectiveIds?: string[]; objectives?: Array<{ objectiveId: string; label: string; subject: string }> }
export interface PortfolioEntry {
  entryId: string;
  projectId: string;
  revisionId: string;
  title: string;
  reflection?: string;
  visibility: "private" | "shared";
  shares: PortfolioShare[];
}
export interface PortfolioShare {
  shareId: string;
  revisionId: string;
  audience: Array<{ kind: string; label: string }>;
  state: "active" | "revoked";
  createdAt: string;
  downloadedCopies?: number;
}
export interface LearnerGoal {
  goalId: string;
  version: number;
  text: string;
  mode: string;
  state: "active" | "paused" | "done";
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
  reviewTaskId: string | null;
}
export interface SupportCard {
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
  contractVersion: "lx.v1";
  coLearningId: string;
  sessionId: string;
  state: CoLearningState;
  version: number;
  learner: { learnerId: string; displayName: string };
  adultRole: "parent" | "caregiver" | "teacher" | "therapist";
  objective: { objectiveId: string; label: string; subject: string };
  device: "paired" | "shared";
  joinedAt: string | null;
  expiresAt: string | null;
}
export interface CoachView {
  contractVersion: "lx.v1";
  asOf: string;
  version: number;
  goalExplanation: string;
  currentStep: { stepId: string; label: string; phase: string };
  cue: { text: string; answerBearing: boolean } | null;
  listenFor: string[];
  options: Array<"wait" | "ask_question" | "demonstrate_example" | "offer_hint" | "take_break" | "hand_back" | "request_support">;
  lessonState: "in_step" | "on_break" | "independent_check" | "complete";
}
export interface Debrief {
  contractVersion: "lx.v1";
  demonstrated: string[];
  neededSupport: string[];
  offscreenFollowUp: { text: string; materials: string[]; optional: true } | null;
  nextCheck: { label: string; dueAt: string | null } | null;
  exposure: "none" | "answer_exposed" | "unconfirmed";
}
export interface OfflineSupport {
  localPractice: boolean;
  artifactEditing: boolean;
  speech: "unsupported" | "on_device";
  generation: "unsupported";
}
export interface OfflineManifest {
  contractVersion: "lx.v1";
  packageId: string;
  version: string;
  learnerId: string;
  assets: Array<{ assetId: string; url: string; sha256: string; bytes: number; required: boolean; kind: "lesson" | "audio" | "image" | "captions" | "alt_text" }>;
  policy: { validUntil: string; maxOfflineHours: number; serverIssuedAt: string };
  supports: OfflineSupport;
}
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
  contractVersion: "lx.v1";
  sessionId: string;
  classId: string;
  seq: number;
  state: "active" | "paused" | "ended";
  asOf: string;
  learners: Array<{
    learnerId: string;
    displayName: string;
    attendance: "joined" | "not_joined" | "absent" | "left";
    connection: "online" | "stale" | "offline";
    personalBreak: boolean;
    accessIssue: boolean;
    helpRequest: { requestedAt: string } | null;
    evidenceSignal: { kind: "progressing" | "insufficient_evidence" | "misconception"; observedAt: string } | null;
    groupId: string | null;
  }>;
}

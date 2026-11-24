import type { LearnerAgeBand, RoleAssessmentAnswers } from "./constructs.js";

export type RespondentRole =
  | "primary"
  | "second"
  | "caregiver"
  | "teacher"
  | "therapist"
  | "support"
  | "learner";
export type AdultRole = Exclude<RespondentRole, "learner">;
export type Source = "family" | "district";
export type ScreenId =
  | "CO1"
  | "CO2"
  | "CO3"
  | "CO4"
  | "R0"
  | "R1"
  | "R2"
  | "R3"
  | "R4"
  | "R5"
  | "LW1"
  | "LW2"
  | "EX1";
export interface Scope {
  tenantId: string;
  learnerId: string;
  source: Source;
  cycleId: string;
}
/** Present only when the authenticated learner's account was resolved to its own child record. */
export interface ResolvedScope extends Scope {
  requestedLearnerId?: string;
}
export interface RequestScope extends Scope {
  requestId: string;
  respondentId: string;
  role: AdultRole;
  revision: number;
}
export interface Person {
  id: string;
  name: string;
  role: AdultRole;
  email?: string;
}
export type RequestStatus =
  | "requested"
  | "draft"
  | "submitted"
  | "declined"
  | "expired"
  | "revoked";
export interface Receipt extends RequestScope {
  submissionId: string;
  submittedAt: string;
  consentedAt: string;
  instrumentVersion: string;
  canonical: "committed";
  respondentName: string;
  answers: RoleAssessmentAnswers;
}
export type ReceiptRef = Omit<Receipt, "answers" | "respondentName">;
/** No respondent drafts or raw answers in board responses. */
export interface RequestRow extends RequestScope {
  person: Person;
  self: boolean;
  status: RequestStatus;
  linkVersion: number;
  accessLost: boolean;
  receipt: ReceiptRef | null;
  events: { at: string; text: string }[];
}
export interface CorrectionHistory {
  requestId: string;
  priorSubmissions: {
    revision: number;
    submittedAt: string;
    respondentName: string;
  }[];
  followUps: { at: string; body: string; respondentName: string }[];
}
export interface Board extends Scope {
  gradeLabel?: string;
  learnerName: string;
  ageBand: LearnerAgeBand;
  sourceName: string;
  coordinatorId: string;
  collectionAuthorized: boolean;
  started: boolean;
  version: number;
  requests: RequestRow[];
  eligible: Person[];
}
export interface Task extends RequestScope {
  learnerName: string;
  ageBand: LearnerAgeBand;
  sourceName: string;
  respondentName: string;
  coordinatorName: string;
  self: boolean;
  status: RequestStatus;
  collectionAuthorized: boolean;
  started: boolean;
  consentedAt: string | null;
  linkVersion: number;
  receipt: Receipt | null;
  history?: CorrectionHistory;
}
export type LearnerStatus = "waiting" | "ready" | "started";
export interface LearnerView {
  status: LearnerStatus;
}
export interface Activity {
  title: string;
  prompt: string;
  display: string;
  spoken: string;
  options: { id: string; label: string }[];
  supports: { id: string; label: string; text: string }[];
}
export interface DiscoveryPlan extends Scope {
  frozenAt: string | null;
  reports: Receipt[];
  manifest: ReceiptRef[];
  summary: string;
  supports: string[];
  activityTitle: string;
  evidence: Observation[];
  disagreements: Disagreement[];
  histories?: CorrectionHistory[];
}
export interface Observation {
  submissionId: string;
  respondentId: string;
  role: AdultRole;
  key: string;
  answer: RoleAssessmentAnswers[string];
}
export interface Disagreement {
  key: string;
  observations: Observation[];
}
/** Token inspection returns no child identity, role, answer or invitation address before identity binding. */
export type LinkStatus =
  | "sign_in"
  | "verified"
  | "wrong_account"
  | "expired"
  | "revoked"
  | "replaced"
  | "declined"
  | "used"
  | "unavailable";
export interface LinkView {
  status: LinkStatus;
  request?: RequestScope;
}
export type RequestOperation = "remind" | "resend" | "withdraw";
export type Capability =
  | "findScope"
  | "board"
  | "request"
  | "task"
  | "modify"
  | "inspectLink"
  | "consent"
  | "decline"
  | "submit"
  | "reopen"
  | "followUp"
  | "plan"
  | "learner"
  | "start"
  | "respond";
/**
 * Host-supplied message resolver, bound to the `assessmentEcosystem` catalog
 * namespace (apps/web/messages/en.json). Package keys live under
 * `preparation.*` and `instrument.*`, so web (next-intl) and mobile (the i18n
 * shim) localize identical preparation copy.
 */
export type Translate = (
  key: string,
  values?: Record<string, string | number>,
) => string;
export class PrelearnerError extends Error {
  constructor(
    public readonly code:
      | "unavailable"
      | "forbidden"
      | "unauthenticated"
      | "conflict"
      | "invalid"
      | "offline",
    message: string,
    public readonly capability?: Capability,
    /** Catalog key under `assessmentEcosystem.preparation.errors`; the English
     * `message` stays as the fallback for hosts without a translator (server
     * code and tests). */
    public readonly messageKey?: string,
  ) {
    super(message);
    this.name = "PrelearnerError";
  }
}
/** Commands require current service-side identity and scope; mutation keys survive retries. */
export interface PrelearnerApi {
  findScope(learnerId: string, source: Source): Promise<ResolvedScope>;
  board(scope: Scope): Promise<Board>;
  request(
    scope: Scope,
    personIds: string[],
    version: number,
    mutationId: string,
  ): Promise<Board>;
  modify(
    scope: RequestScope,
    operation: RequestOperation,
    boardVersion: number,
    mutationId: string,
  ): Promise<Board>;
  inspectLink(token: string): Promise<LinkView>;
  task(scope: RequestScope): Promise<Task>;
  consent(scope: RequestScope, mutationId: string): Promise<Task>;
  decline(scope: RequestScope, mutationId: string): Promise<void>;
  submit(
    scope: RequestScope,
    draftVersion: number,
    attested: true,
    mutationId: string,
  ): Promise<Receipt>;
  reopen(scope: RequestScope, mutationId: string): Promise<Task>;
  followUp(
    scope: RequestScope,
    note: string,
    mutationId: string,
  ): Promise<void>;
  plan(scope: Scope): Promise<DiscoveryPlan>;
  learner(scope: Scope): Promise<LearnerView>;
  start(scope: Scope, mutationId: string): Promise<Activity>;
  respond(
    scope: Scope,
    optionId: string,
    mutationId: string,
  ): Promise<{ feedback: string }>;
}

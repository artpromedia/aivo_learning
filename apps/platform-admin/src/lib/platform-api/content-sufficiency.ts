import { bffGet, bffMutate } from "./client";
import type { Result } from "./types";

export const CONTENT_KINDS = [
  "teaching",
  "practice",
  "independent_check",
  "delayed_transfer_probe",
] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];

export const CONTENT_SUFFICIENCY_HORIZONS = [30, 60, 90] as const;
export type PlanningHorizon = (typeof CONTENT_SUFFICIENCY_HORIZONS)[number];
export const CONFIDENCE_LEVELS = ["low", "medium", "high"] as const;
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number];
export const SCOPE_STATUSES = ["draft", "active", "archived"] as const;
export type ScopeStatus = (typeof SCOPE_STATUSES)[number];
export const CONTENT_RESPONSE_MODES = [
  "any",
  "verbal",
  "single_word",
  "text",
  "selection",
  "pointing",
  "aac_symbol",
  "eye_gaze",
  "gesture",
  "manipulation",
  "drawing",
] as const;
export type ContentResponseMode = (typeof CONTENT_RESPONSE_MODES)[number];
export const REPLENISHMENT_TASK_STATES = [
  "queued",
  "in_review",
  "approved",
  "rejected",
  "fulfilled",
  "routed_alternative",
  "unavailable",
] as const;
export type ReplenishmentTaskState = (typeof REPLENISHMENT_TASK_STATES)[number];
export const REVIEWABLE_TASK_STATES = [
  "in_review",
  "approved",
  "rejected",
  "fulfilled",
  "routed_alternative",
  "unavailable",
] as const;

export interface ScenarioInput {
  learners: number;
  sessionsPerWeek: number;
  itemsPerSession: Record<ContentKind, number>;
  maxExposuresPerItem: number;
  spacedRepetitionShare: number;
  note?: string;
  confidence?: ConfidenceLevel;
}

export interface TargetSkill {
  skillId: string;
  subject: string;
  gradeBand: string;
}

export interface ContentSufficiencyScope {
  id: string;
  scopeKey: string;
  tenantId: string | null;
  name: string;
  targetSkills: TargetSkill[];
  prerequisiteBand: string | null;
  language: string;
  responseModes: string[];
  requiredAccommodations: string[];
  scenario: ScenarioInput;
  status: ScopeStatus;
  version: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventorySource {
  source: string;
  status: "available" | "unavailable" | "empty";
  asOf: string;
  version: string | null;
  counted?: number;
  reason?: string;
}

export interface ExcludedBucket {
  reason: string;
  count: number;
}

export interface ForecastCell {
  skillId: string;
  kind: ContentKind;
  language: string;
  responseMode: string;
  eligible: number;
  pendingSupply: number;
  demand30: number;
  demand60: number;
  demand90: number;
  sufficient30: boolean;
  sufficient60: boolean;
  sufficient90: boolean;
  firstInsufficientDay: number | null;
  shortfall: number;
  excluded: ExcludedBucket[];
}

export interface FirstShortage {
  skillId: string;
  kind: ContentKind;
  language: string;
  responseMode: string;
  day: number;
  planningWindowDays: PlanningHorizon;
  shortfall: number;
}

export interface ForecastAssumption {
  kind: string;
  detail: string;
  [key: string]: unknown;
}

export interface ForecastUnknown {
  kind: string;
  detail: string;
  [key: string]: unknown;
}

export type ForecastRiskKind = "held_out_leakage" | "accidental_repetition" | "unqualified_generator";
export interface ForecastRisk {
  kind: ForecastRiskKind;
  skillId: string;
  kind_cell: ContentKind;
  language: string;
  responseMode: string;
  detail: string;
  count: number;
}

export interface ContentSufficiencyForecast {
  id: string;
  scopeId: string;
  scopeVersion: number;
  runNo: number;
  asOf: string | null;
  coverage: "complete" | "partial";
  inventorySources: InventorySource[];
  cells: ForecastCell[];
  firstShortage: FirstShortage | null;
  assumptions: ForecastAssumption[];
  unknowns: ForecastUnknown[];
  confidence: ConfidenceLevel;
  risks: ForecastRisk[];
  digest: string;
  computedBy: string;
  engineVersion: string;
  createdAt: string;
}

export interface ReplenishmentTask {
  id: string;
  scopeId: string;
  dedupKey: string;
  skillId: string;
  kind: ContentKind;
  language: string;
  responseMode: string;
  shortfall: number;
  planningWindowDays: PlanningHorizon;
  openedByForecastId: string;
  lastConfirmedForecastId: string;
  ownerId: string | null;
  ownerRole: string | null;
  reviewState: ReplenishmentTaskState;
  alternative: { kind: string; ref: string } | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  approvedSupply: number | null;
  expectedConfidence: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ScopeListResponse {
  scopes: ContentSufficiencyScope[];
  source: string;
  asOf: string;
}
export interface ScopeResponse {
  scope: ContentSufficiencyScope;
  source: string;
  asOf: string;
  replayed?: boolean;
  operation?: unknown;
}
export interface ForecastListResponse {
  scope: ContentSufficiencyScope;
  forecasts: ContentSufficiencyForecast[];
  source: string;
  asOf: string;
}
export interface ForecastResponse {
  forecast: ContentSufficiencyForecast;
  source: string;
  asOf: string;
}
export interface ForecastRunResponse {
  forecast: ContentSufficiencyForecast;
  tasks: { opened: number; confirmed: number };
  source: string;
  asOf: string;
  operation: unknown;
}
export interface TaskListResponse {
  tasks: ReplenishmentTask[];
  source: string;
  asOf: string;
}
export interface TaskReviewResponse {
  task: ReplenishmentTask;
  source: string;
  asOf: string;
  operation: unknown;
}

export interface CreateScopeInput {
  scopeKey: string;
  name: string;
  tenantId?: string | null;
  targetSkills: TargetSkill[];
  prerequisiteBand?: string | null;
  language: string;
  responseModes: string[];
  requiredAccommodations: string[];
  scenario: ScenarioInput;
}

export interface PatchScopeInput {
  expectedVersion: number;
  status?: ScopeStatus;
  name?: string;
  tenantId?: string | null;
  targetSkills?: TargetSkill[];
  prerequisiteBand?: string | null;
  language?: string;
  responseModes?: string[];
  requiredAccommodations?: string[];
  scenario?: ScenarioInput;
}

export interface ForecastCreateInput {
  scopeVersion?: number;
}

export interface TaskReviewInput {
  reviewState: (typeof REVIEWABLE_TASK_STATES)[number];
  ownerId?: string | null;
  approvedSupply?: number | null;
  expectedConfidence?: number | null;
  alternative?: { kind: string; ref: string } | null;
  note: string;
}

const BASE = "admin/api/admin-svc/platform/content-sufficiency";
const emptyMetadata = { source: "fixture", asOf: "1970-01-01T00:00:00.000Z" };
const emptyScopes = (): ScopeListResponse => ({ scopes: [], ...emptyMetadata });
const emptyForecasts = (): ForecastListResponse =>
  ({ scope: null, forecasts: [], ...emptyMetadata }) as unknown as ForecastListResponse;
const emptyTasks = (): TaskListResponse => ({ tasks: [], ...emptyMetadata });
const emptyScope = (): ScopeResponse => ({ scope: null, ...emptyMetadata }) as unknown as ScopeResponse;
const emptyForecast = (): ForecastResponse => ({ forecast: null, ...emptyMetadata }) as unknown as ForecastResponse;

export const listContentSufficiencyScopes = (): Promise<Result<ScopeListResponse>> =>
  bffGet(`${BASE}/scopes`, emptyScopes);

export const getContentSufficiencyScope = (scopeId: string): Promise<Result<ScopeResponse>> =>
  bffGet(`${BASE}/scopes/${encodeURIComponent(scopeId)}`, emptyScope);

export const createContentSufficiencyScope = (input: CreateScopeInput): Promise<Result<ScopeResponse>> =>
  bffMutate("POST", `${BASE}/scopes`, input);

export const patchContentSufficiencyScope = (
  scopeId: string,
  input: PatchScopeInput,
): Promise<Result<ScopeResponse>> =>
  bffMutate("PATCH", `${BASE}/scopes/${encodeURIComponent(scopeId)}`, input);

export const runContentSufficiencyForecast = (
  scopeId: string,
  scopeVersion: number,
): Promise<Result<ForecastRunResponse>> =>
  bffMutate("POST", `${BASE}/scopes/${encodeURIComponent(scopeId)}/forecasts`, { scopeVersion } satisfies ForecastCreateInput);

export const listContentSufficiencyForecasts = (scopeId: string): Promise<Result<ForecastListResponse>> =>
  bffGet(`${BASE}/scopes/${encodeURIComponent(scopeId)}/forecasts`, emptyForecasts);

export const getContentSufficiencyForecast = (
  scopeId: string,
  forecastId: string,
): Promise<Result<ForecastResponse>> =>
  bffGet(
    `${BASE}/scopes/${encodeURIComponent(scopeId)}/forecasts/${encodeURIComponent(forecastId)}`,
    emptyForecast,
  );

export const listContentSufficiencyTasks = (
  scopeId: string,
  reviewState?: ReplenishmentTaskState,
): Promise<Result<TaskListResponse>> => {
  const query = new URLSearchParams({ scopeId });
  if (reviewState) query.set("reviewState", reviewState);
  return bffGet(`${BASE}/tasks?${query.toString()}`, emptyTasks);
};

export const reviewContentSufficiencyTask = (
  taskId: string,
  input: TaskReviewInput,
): Promise<Result<TaskReviewResponse>> =>
  bffMutate("POST", `${BASE}/tasks/${encodeURIComponent(taskId)}/review`, input);

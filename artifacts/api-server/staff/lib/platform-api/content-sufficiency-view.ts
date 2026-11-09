import {
  CONTENT_KINDS,
  REVIEWABLE_TASK_STATES,
  type ContentSufficiencyForecast,
  type ContentSufficiencyScope,
  type ForecastCell,
  type FirstShortage,
  type PlanningHorizon,
  type ScenarioInput,
  type TaskReviewInput,
} from "./content-sufficiency";

export interface ForecastFilters {
  subject: string;
  skill: string;
  prerequisiteBand: string;
  language: string;
  responseMode: string;
}

export function demandForHorizon(cell: ForecastCell, horizon: PlanningHorizon): number {
  return cell[`demand${horizon}`];
}

export function isSufficientForHorizon(cell: ForecastCell, horizon: PlanningHorizon): boolean {
  return cell[`sufficient${horizon}`];
}

export function filterForecastCells(
  cells: readonly ForecastCell[],
  scope: ContentSufficiencyScope,
  filters: ForecastFilters,
): ForecastCell[] {
  const subject = filters.subject.trim().toLocaleLowerCase();
  const skill = filters.skill.trim().toLocaleLowerCase();
  const prerequisiteBand = filters.prerequisiteBand.trim().toLocaleLowerCase();
  const language = filters.language.trim().toLocaleLowerCase();
  const responseMode = filters.responseMode.trim().toLocaleLowerCase();

  return cells.filter((cell) => {
    const target = scope.targetSkills.find((item) => item.skillId === cell.skillId);
    if (subject && !target?.subject.toLocaleLowerCase().includes(subject)) return false;
    if (skill && !cell.skillId.toLocaleLowerCase().includes(skill)) return false;
    if (prerequisiteBand && !String(scope.prerequisiteBand ?? "").toLocaleLowerCase().includes(prerequisiteBand)) return false;
    if (language && !cell.language.toLocaleLowerCase().includes(language)) return false;
    if (responseMode && !cell.responseMode.toLocaleLowerCase().includes(responseMode)) return false;
    return true;
  });
}

export function isFirstShortageCell(cell: ForecastCell, firstShortage: FirstShortage | null): boolean {
  return Boolean(
    firstShortage &&
      cell.skillId === firstShortage.skillId &&
      cell.kind === firstShortage.kind &&
      cell.language === firstShortage.language &&
      cell.responseMode === firstShortage.responseMode,
  );
}

export function eligibleExposureCapacity(cells: readonly ForecastCell[], maxExposuresPerItem: number): number {
  return cells.reduce((total, cell) => total + Math.max(0, cell.eligible), 0) * maxExposuresPerItem;
}

export function excludedStatusCounts(cells: readonly ForecastCell[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const cell of cells) {
    for (const bucket of cell.excluded) {
      if (Number.isFinite(bucket.count) && bucket.count > 0) {
        counts[bucket.reason] = (counts[bucket.reason] ?? 0) + bucket.count;
      }
    }
  }
  return counts;
}

export function unknownCoverageShare(forecast: ContentSufficiencyForecast): number | null {
  if (forecast.inventorySources.length === 0) return null;
  const unavailable = forecast.inventorySources.filter((source) => source.status === "unavailable").length;
  return unavailable / forecast.inventorySources.length;
}

export function isValidScenario(scenario: ScenarioInput): boolean {
  const finiteAtLeast = (value: number, minimum: number) => Number.isFinite(value) && value >= minimum;
  return (
    finiteAtLeast(scenario.learners, 0) &&
    Number.isInteger(scenario.learners) &&
    finiteAtLeast(scenario.sessionsPerWeek, 0) &&
    finiteAtLeast(scenario.maxExposuresPerItem, 1) &&
    Number.isInteger(scenario.maxExposuresPerItem) &&
    Number.isFinite(scenario.spacedRepetitionShare) &&
    scenario.spacedRepetitionShare >= 0 &&
    scenario.spacedRepetitionShare <= 1 &&
    CONTENT_KINDS.every((kind) => finiteAtLeast(scenario.itemsPerSession[kind], 0)) &&
    (scenario.confidence === undefined || ["low", "medium", "high"].includes(scenario.confidence)) &&
    (scenario.note === undefined || (typeof scenario.note === "string" && scenario.note.length <= 2000))
  );
}

export function taskReviewValidation(
  input: Partial<TaskReviewInput>,
  hasExistingAlternative = false,
): "state" | "note" | "alternative" | "approvedSupply" | "confidence" | "ownerId" | null {
  if (!REVIEWABLE_TASK_STATES.includes(input.reviewState as (typeof REVIEWABLE_TASK_STATES)[number])) return "state";
  if (typeof input.note !== "string" || !input.note.trim() || input.note.length > 4000) return "note";
  if (input.ownerId != null && (typeof input.ownerId !== "string" || input.ownerId.length > 128)) return "ownerId";
  if (input.approvedSupply != null && (!Number.isInteger(input.approvedSupply) || input.approvedSupply < 0)) {
    return "approvedSupply";
  }
  if (
    input.expectedConfidence != null &&
    (!Number.isFinite(input.expectedConfidence) || input.expectedConfidence < 0 || input.expectedConfidence > 1)
  ) {
    return "confidence";
  }
  if (
    input.reviewState === "routed_alternative" &&
    !hasExistingAlternative &&
    (!input.alternative?.kind.trim() || !input.alternative?.ref.trim())
  ) {
    return "alternative";
  }
  return null;
}

export async function runOnce(
  lock: { current: boolean },
  operation: () => Promise<void>,
): Promise<boolean> {
  if (lock.current) return false;
  lock.current = true;
  try {
    await operation();
    return true;
  } finally {
    lock.current = false;
  }
}

export function submitScenarioOnce<T>(
  scope: Pick<ContentSufficiencyScope, "id" | "version">,
  scenario: ScenarioInput,
  patch: (id: string, input: { expectedVersion: number; scenario: ScenarioInput }) => Promise<T>,
): Promise<T> {
  return patch(scope.id, { expectedVersion: scope.version, scenario });
}

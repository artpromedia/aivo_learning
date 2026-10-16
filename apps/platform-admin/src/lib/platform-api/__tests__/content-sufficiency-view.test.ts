import { describe, expect, it, vi } from "vitest";
import {
  demandForHorizon,
  eligibleExposureCapacity,
  excludedStatusCounts,
  filterForecastCells,
  isFirstShortageCell,
  isValidScenario,
  runOnce,
  submitScenarioOnce,
  taskReviewValidation,
  unknownCoverageShare,
} from "../content-sufficiency-view";
import type {
  ContentSufficiencyForecast,
  ContentSufficiencyScope,
  ForecastCell,
  ScenarioInput,
  TaskReviewInput,
} from "../content-sufficiency";

const scenario: ScenarioInput = {
  learners: 20,
  sessionsPerWeek: 3,
  itemsPerSession: { teaching: 1, practice: 2, independent_check: 1, delayed_transfer_probe: 0 },
  maxExposuresPerItem: 2,
  spacedRepetitionShare: 0.2,
  confidence: "medium",
};

const scope: ContentSufficiencyScope = {
  id: "scope-1",
  scopeKey: "math-g3",
  tenantId: null,
  name: "Math",
  targetSkills: [{ skillId: "math.fractions", subject: "Mathematics", gradeBand: "3" }],
  prerequisiteBand: "foundational",
  language: "en",
  responseModes: ["selection"],
  requiredAccommodations: [],
  scenario,
  status: "active",
  version: 3,
  createdBy: "operator",
  createdAt: "",
  updatedAt: "",
};

const cell: ForecastCell = {
  skillId: "math.fractions",
  kind: "practice",
  language: "en",
  responseMode: "selection",
  eligible: 4,
  pendingSupply: 3,
  demand30: 20,
  demand60: 40,
  demand90: 60,
  sufficient30: false,
  sufficient60: false,
  sufficient90: false,
  firstInsufficientDay: 8,
  shortfall: 20,
  excluded: [
    { reason: "quarantined", count: 2 },
    { reason: "unreviewed_generation", count: 5 },
  ],
};

describe("content sufficiency forecast presentation helpers", () => {
  it("uses the selected planning window's demand", () => {
    expect(demandForHorizon(cell, 30)).toBe(20);
    expect(demandForHorizon(cell, 60)).toBe(40);
    expect(demandForHorizon(cell, 90)).toBe(60);
  });

  it("filters cells by subject, skill, prerequisite band, language, and response mode", () => {
    expect(filterForecastCells([cell], scope, {
      subject: "math", skill: "fractions", prerequisiteBand: "foundation", language: "en", responseMode: "select",
    })).toEqual([cell]);
    expect(filterForecastCells([cell], scope, {
      subject: "science", skill: "", prerequisiteBand: "", language: "", responseMode: "",
    })).toEqual([]);
  });

  it("counts eligible inventory only, not pending replenishment supply", () => {
    expect(eligibleExposureCapacity([cell], 2)).toBe(8);
  });

  it("highlights only the forecast's first shortage cell", () => {
    const first = { skillId: cell.skillId, kind: cell.kind, language: cell.language, responseMode: cell.responseMode, day: 8, planningWindowDays: 30 as const, shortfall: 20 };
    expect(isFirstShortageCell(cell, first)).toBe(true);
    expect(isFirstShortageCell({ ...cell, kind: "teaching" }, first)).toBe(false);
  });

  it("reports only excluded status counts provided by forecast cells", () => {
    expect(excludedStatusCounts([cell])).toEqual({ quarantined: 2, unreviewed_generation: 5 });
    expect(eligibleExposureCapacity([cell], 1)).toBe(4);
  });

  it("calculates unknown inventory coverage from unavailable sources", () => {
    const forecast = {
      inventorySources: [
        { source: "a", status: "available" },
        { source: "b", status: "unavailable" },
      ],
    } as ContentSufficiencyForecast;
    expect(unknownCoverageShare(forecast)).toBe(0.5);
    expect(unknownCoverageShare({ inventorySources: [] } as unknown as ContentSufficiencyForecast)).toBeNull();
  });

  it("validates scenario values before submission", () => {
    expect(isValidScenario(scenario)).toBe(true);
    expect(isValidScenario({ ...scenario, spacedRepetitionShare: 1.1 })).toBe(false);
    expect(isValidScenario({ ...scenario, learners: -1 })).toBe(false);
  });

  it("requires a note and the schema-required alternative for task review", () => {
    expect(taskReviewValidation({ reviewState: "approved", note: "" })).toBe("note");
    expect(taskReviewValidation({ reviewState: "routed_alternative", note: "Reviewed" })).toBe("alternative");
    expect(taskReviewValidation({ reviewState: "routed_alternative", note: "Reviewed" }, true)).toBeNull();
    const valid: TaskReviewInput = {
      reviewState: "routed_alternative",
      note: "Reviewed",
      alternative: { kind: "pack", ref: "pack-123" },
      ownerId: "owner-1",
      approvedSupply: 3,
      expectedConfidence: 0.7,
    };
    expect(taskReviewValidation(valid)).toBeNull();
    expect(taskReviewValidation({ ...valid, ownerId: "x".repeat(129) })).toBe("ownerId");
  });

  it("runs a forecast once while a request is in flight", async () => {
    const lock = { current: false };
    let finish: (() => void) | undefined;
    const operation = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const first = runOnce(lock, operation);
    await expect(runOnce(lock, operation)).resolves.toBe(false);
    expect(operation).toHaveBeenCalledTimes(1);
    finish?.();
    await expect(first).resolves.toBe(true);
  });

  it("sends one scenario mutation with the latest read version and does not retry stale edits", async () => {
    const patch = vi.fn().mockResolvedValue({ status: "error", code: "STALE_VERSION" });
    const result = await submitScenarioOnce(scope, scenario, patch);
    expect(patch).toHaveBeenCalledTimes(1);
    expect(patch).toHaveBeenCalledWith(scope.id, { expectedVersion: scope.version, scenario });
    expect(result).toMatchObject({ code: "STALE_VERSION" });
  });
});

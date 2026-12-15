// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import en from "../../../../messages/en.json";
import type { GoalSkillRefWire, VersionGoalWire } from "../decide/canonicalWire";
import { StaffIepAuthoring } from "./StaffIepAuthoring";

const api = vi.hoisted(() => ({
  listVersionGoals: vi.fn(),
  createVersionGoal: vi.fn(),
  updateVersionGoal: vi.fn(),
  listGoalObjectives: vi.fn(),
  createGoalObjective: vi.fn(),
  listPlanServingSkills: vi.fn(),
  resolvePlanServingSkillRefs: vi.fn(),
}));

vi.mock("../decide/usePlanVersions", () => ({
  usePlanVersions: () => ({
    state: {
      status: "ready",
      plan: { id: "plan-1", learnerId: "l1", lifecycleState: "drafting" },
      versions: [{ id: "v1", versionNumber: 1, state: "draft" }],
    },
    reload: () => {},
  }),
}));

vi.mock("@/lib/api/iepCanonical", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getVersion: async () => ({ status: "success", data: { id: "v1", versionNumber: 1, state: "draft", content: {} } }),
  listGoalObjectives: api.listGoalObjectives,
  createGoalObjective: api.createGoalObjective,
  listPlanServingSkills: api.listPlanServingSkills,
  resolvePlanServingSkillRefs: api.resolvePlanServingSkillRefs,
}));

vi.mock("../decide/canonicalWire", async (importOriginal) => {
  const empty = async () => ({ status: "success", data: [] });
  return {
    ...(await importOriginal<Record<string, unknown>>()),
    listVersionPresentLevels: empty,
    listVersionAccommodations: empty,
    listVersionServicePrescriptions: empty,
    listVersionPlacements: empty,
    listVersionTransitionPlans: empty,
    listVersionGoals: api.listVersionGoals,
    createVersionGoal: api.createVersionGoal,
    updateVersionGoal: api.updateVersionGoal,
  };
});

const { goals, sections } = en.staffIep.author.edit;
const ref = { skillGraphId: "ccss-math-1-8", skillId: "ccss-math.3.NF.A.1" };
const skill = {
  ...ref, title: "Understand unit fractions", gradeBand: "3", subject: "math",
  standardCodes: ["CCSS-Math:3.NF.A.1"],
};
const legacy = { skillGraphId: "aivo-core", skillId: " fractions " };
const fields = {
  statement: "Compare unit fractions", domain: "Math", baselineStatement: "One of five",
  targetStatement: "Four of five", standardRefs: [], objectivesRequired: false,
};
const goal: VersionGoalWire = {
  ...fields, id: "g1", versionId: "v1", learnerId: "l1", measurementPlanId: null, skillRefs: [],
};
const objective = { statement: "Name a half", criterion: "Three times", targetDate: "2027-03-01" };
const refusal = {
  status: "error",
  error: {
    code: "invalid_skill_refs", status: 400, message: "Internal service detail",
    details: { invalidSkillRefs: [ref] },
  },
};

beforeEach(() => {
  api.listPlanServingSkills.mockResolvedValue({
    status: "success",
    data: { skills: [skill], total: 1, offset: 0, limit: 10, gradeBands: ["3"], subjects: ["math"] },
  });
  api.resolvePlanServingSkillRefs.mockImplementation(async (_planId, refs: GoalSkillRefWire[]) => ({
    status: "success",
    data: {
      resolved: refs.map((r) => r.skillGraphId === ref.skillGraphId && r.skillId === ref.skillId
        ? { ...skill, valid: true }
        : { ...r, valid: false, title: null, gradeBand: null, subject: null, standardCodes: [] }),
    },
  }));
  api.listGoalObjectives.mockResolvedValue({ status: "success", data: [] });
  api.createVersionGoal.mockImplementation(async (_id, input) => ({ status: "success", data: { ...goal, ...input } }));
  api.updateVersionGoal.mockImplementation(async (id, input) => ({ status: "success", data: { ...goal, id, ...input } }));
  api.createGoalObjective.mockImplementation(async (goalId, input) => ({ status: "success", data: { id: "o2", goalId, ...input } }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

function fill(label: string, value: string) {
  fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value } });
}

async function openGoals(rows: VersionGoalWire[] = [goal]) {
  const user = userEvent.setup();
  api.listVersionGoals.mockResolvedValue({ status: "success", data: rows });
  render(
    <NextIntlClientProvider locale="en" messages={{ staffIep: en.staffIep, errors: en.errors }} timeZone="UTC">
      <StaffIepAuthoring learnerId="l1" />
    </NextIntlClientProvider>,
  );
  await user.click(await screen.findByRole("button", { name: sections.goals }));
  const click = (name: string | RegExp) => user.click(screen.getByRole("button", { name }));
  const choose = async () => {
    await user.click(await screen.findByRole("button", { name: `${goals.picker.add} ${skill.title}` }));
  };
  const startObjective = async () => {
    await click(goals.addObjective);
    fill(goals.objectiveStatementLabel, objective.statement);
    fill(goals.objectiveCriterionLabel, objective.criterion);
    fireEvent.change(screen.getByLabelText(goals.objectiveTargetDateLabel), { target: { value: objective.targetDate } });
    const [, linkObjective] = screen.getAllByRole("button", { name: goals.addSkill });
    await user.click(linkObjective);
    await choose();
  };
  return { click, choose, startObjective };
}

async function removeRefusedSkill() {
  // A single row names the refusal even when there are other selected skills.
  const row = (await screen.findByText(goals.picker.refused)).closest("li")!;
  expect(within(row).getByText(skill.title, { selector: "bdi" })).toBeTruthy();
  expect(screen.queryByText(refusal.error.message)).toBeNull();
  fireEvent.click(within(row).getByRole("button", { name: /^Remove\b/ }));
  expect(screen.queryByText(goals.picker.refused)).toBeNull();
}

describe("StaffIepAuthoring lesson skill links", () => {
  it("creates a goal with just the exact pair returned by the plan's list", async () => {
    const { click, choose } = await openGoals([]);
    await click(goals.add);
    fill(goals.statementLabel, fields.statement);
    fill(goals.domainLabel, fields.domain);
    fill(goals.baselineLabel, fields.baselineStatement);
    fill(goals.targetLabel, fields.targetStatement);
    await click(goals.addSkill);
    await choose();
    expect(api.listPlanServingSkills.mock.calls[0][0]).toBe("plan-1");
    await click(goals.create);
    expect(api.createVersionGoal).toHaveBeenCalledWith("v1", { ...fields, skillRefs: [ref] });
    expect(await screen.findByText(skill.title, { selector: "bdi" })).toBeTruthy();
  });

  it("keeps legacy text byte for byte when saving another field, then removes only the chosen link", async () => {
    const { click } = await openGoals([{ ...goal, skillRefs: [ref, legacy] }]);
    expect(await screen.findByText(skill.title, { selector: "bdi" })).toBeTruthy();
    expect(api.resolvePlanServingSkillRefs).toHaveBeenCalledWith("plan-1", [ref, legacy]);
    expect(screen.getByText(goals.picker.legacyHint)).toBeTruthy();
    fill(goals.targetLabel, "Five of five");
    await click(goals.save);
    const changed = { ...fields, targetStatement: "Five of five" };
    expect(api.updateVersionGoal).toHaveBeenCalledWith("g1", { ...changed, skillRefs: [ref, legacy] });
    const known = (await screen.findByText(skill.title, { selector: "bdi" })).closest("li")!;
    fireEvent.click(within(known).getByRole("button", { name: /^Remove\b/ }));
    await click(goals.save);
    expect(api.updateVersionGoal).toHaveBeenLastCalledWith("g1", { ...changed, skillRefs: [legacy] });
  });

  it("replaces an old link only after the author chooses a lesson skill", async () => {
    const { click, choose } = await openGoals([{ ...goal, skillRefs: [legacy] }]);
    await click(/^Replace\b/);
    expect(screen.getByText(goals.picker.legacyHint)).toBeTruthy();
    await choose();
    expect(screen.queryByText(goals.picker.legacyHint)).toBeNull();
    await click(goals.save);
    expect(api.updateVersionGoal).toHaveBeenCalledWith("g1", { ...fields, skillRefs: [ref] });
  });

  it("saves a goal without adding a skill when the list is unavailable", async () => {
    api.listPlanServingSkills.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE" } });
    const { click } = await openGoals();
    await click(goals.addSkill);
    expect(await screen.findByText(goals.picker.unavailable)).toBeTruthy();
    fill(goals.domainLabel, "Number sense");
    await click(goals.save);
    expect(api.updateVersionGoal).toHaveBeenCalledWith("g1", { ...fields, domain: "Number sense", skillRefs: [] });
  });

  it("links an objective to its own goal at the next sequence without editing the parent links", async () => {
    api.listGoalObjectives.mockResolvedValue({
      status: "success", data: [{ ...objective, id: "o1", goalId: "g1", sequence: 4, statement: "Name a whole" }],
    });
    const { click, startObjective } = await openGoals();
    await startObjective();
    await click(goals.createObjective);
    expect(api.createGoalObjective).toHaveBeenCalledWith("g1", { ...objective, sequence: 5, skillRefs: [ref] });
    expect(screen.getByText(`5. ${objective.statement}`)).toBeTruthy();
    expect(api.updateVersionGoal).not.toHaveBeenCalled();
  });

  it("marks just the refused goal link, preserving the other link on retry", async () => {
    api.updateVersionGoal.mockResolvedValueOnce(refusal);
    const { click, choose } = await openGoals([{ ...goal, skillRefs: [legacy] }]);
    await click(goals.addSkill);
    await choose();
    fill(goals.domainLabel, "Number sense");
    await click(goals.save);
    await removeRefusedSkill();
    await click(goals.save);
    expect(api.updateVersionGoal).toHaveBeenLastCalledWith("g1", { ...fields, domain: "Number sense", skillRefs: [legacy] });
    expect(screen.queryByText(goals.picker.saveError)).toBeNull();
  });

  it("isolates an objective refusal from the same link on its parent and keeps the draft for retry", async () => {
    // Exercise the actual client too: the objective POST must keep the pair and the 400 detail.
    const client = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
    const post = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: refusal.error.message, code: refusal.error.code, ...refusal.error.details,
    }), { status: 400 }));
    vi.stubGlobal("fetch", post);
    api.createGoalObjective.mockImplementationOnce(client.createGoalObjective);
    const { click, startObjective } = await openGoals([{ ...goal, skillRefs: [ref] }]);
    await startObjective();
    await click(goals.createObjective);
    await removeRefusedSkill();
    expect(post.mock.calls[0][0]).toContain("/api/iep-canonical/goals/g1/objectives");
    expect(post.mock.calls[0][1].method).toBe("POST");
    expect(JSON.parse(post.mock.calls[0][1].body)).toEqual({ ...objective, sequence: 1, skillRefs: [ref] });
    await click(goals.createObjective);
    expect(api.createGoalObjective).toHaveBeenLastCalledWith("g1", { ...objective, sequence: 1, skillRefs: [] });
    expect(screen.getByText(skill.title, { selector: "bdi" })).toBeTruthy();
    expect(screen.queryByText(goals.picker.saveError)).toBeNull();
  });
});

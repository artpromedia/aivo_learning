// @vitest-environment jsdom
/**
 * AG8 (TM1, TM2, TM3, TM4, D9) — end-to-end component verification:
 *   1. GoalMeasurementPlanBuilder offers ONLY DECISION_RULE_KINDS from
 *      @aivo/iep-contracts, maps legacy aliases, shows Devin's "choose a
 *      canonical rule" status for legacy signed plans, and lets staff create
 *      short-term objectives inline on a draft.
 *   2. GoalProgressDetail & GoalProgressStatusCard show Devin's "choose a
 *      canonical rule" status and refuse to chart invalid legacy plans.
 *   3. StaffIepAuthoring links skills & standards on goal creation, creates
 *      objectives, edits accommodations (flagging unmapped accommodations to
 *      the case manager), adds service prescriptions, edits placement/LRE,
 *      and edits transition plans while keeping learnerVoiceText read-only.
 *   4. D9 plan type (IEP, Section 504, MTSS Tier 2, MTSS Tier 3) is selectable
 *      in CaseManagerAssignDialog for school-enrolled learners (blocked with
 *      support-profile guidance when learnerHasSchool=false) and rendered on
 *      LearnerOverviewCanonical alongside unmapped accommodations.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DECISION_RULE_KINDS } from "@aivo/iep-contracts";
import en from "../../../../messages/en.json";
import { classifyAccommodationMapping } from "@/lib/iep/accommodationMapping";
import {
  authorshipTagLabel,
  disciplineTemplateReviewLabel,
  reviewOriginFromRecord,
} from "@/lib/iep/agentCheckLabels";

const IntlMessagesContext = React.createContext<Record<string, unknown>>(en as Record<string, unknown>);

vi.mock("next-intl", () => ({
  NextIntlClientProvider: ({
    messages,
    children,
  }: {
    locale?: string;
    messages: Record<string, unknown>;
    children: React.ReactNode;
  }) => React.createElement(IntlMessagesContext.Provider, { value: messages }, children),
  useTranslations: (ns?: string) => {
    const messages = React.useContext(IntlMessagesContext);
    return (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = full
        .split(".")
        .reduce<unknown>(
          (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
          messages,
        );
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    };
  },
}));
import { NextIntlClientProvider } from "next-intl";

const getGoal = vi.fn();
const getVersion = vi.fn();
const listGoalObjectives = vi.fn();
const createGoalObjective = vi.fn();
const listPlanServingSkills = vi.fn();
const resolvePlanServingSkillRefs = vi.fn();
const listMeasurementPlans = vi.fn();
const createMeasurementPlan = vi.fn();
const getGoalProgress = vi.fn();
const listGoalObservations = vi.fn();
const getRecommendation = vi.fn();
const assignCaseManager = vi.fn();
const getCanonicalLearnerOverview = vi.fn();
const getLearnerImplementation = vi.fn();
const setAccommodationConfirmation = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    listPlanServingSkills: (...a: unknown[]) => listPlanServingSkills(...a),
    resolvePlanServingSkillRefs: (...a: unknown[]) => resolvePlanServingSkillRefs(...a),
    getGoal: (...a: unknown[]) => getGoal(...a),
    getVersion: (...a: unknown[]) => getVersion(...a),
    listGoalObjectives: (...a: unknown[]) => listGoalObjectives(...a),
    createGoalObjective: (...a: unknown[]) => createGoalObjective(...a),
    listMeasurementPlans: (...a: unknown[]) => listMeasurementPlans(...a),
    createMeasurementPlan: (...a: unknown[]) => createMeasurementPlan(...a),
    getGoalProgress: (...a: unknown[]) => getGoalProgress(...a),
    listGoalObservations: (...a: unknown[]) => listGoalObservations(...a),
    getRecommendation: (...a: unknown[]) => getRecommendation(...a),
    assignCaseManager: (...a: unknown[]) => assignCaseManager(...a),
    getCanonicalLearnerOverview: (...a: unknown[]) => getCanonicalLearnerOverview(...a),
    getLearnerImplementation: (...a: unknown[]) => getLearnerImplementation(...a),
    setAccommodationConfirmation: (...a: unknown[]) => setAccommodationConfirmation(...a),
  };
});

const listVersionPresentLevels = vi.fn();
const listVersionGoals = vi.fn();
const createVersionGoal = vi.fn();
const listVersionAccommodations = vi.fn();
const createVersionAccommodation = vi.fn();
const updateAccommodation = vi.fn();
const deleteAccommodation = vi.fn();
const listVersionServicePrescriptions = vi.fn();
const createVersionServicePrescription = vi.fn();
const listVersionPlacements = vi.fn();
const createVersionPlacement = vi.fn();
const listVersionTransitionPlans = vi.fn();
const createVersionTransitionPlan = vi.fn();

vi.mock("@/components/staff-iep/decide/canonicalWire", async () => {
  const actual = await vi.importActual<typeof import("@/components/staff-iep/decide/canonicalWire")>(
    "@/components/staff-iep/decide/canonicalWire",
  );
  return {
    ...actual,
    listVersionPresentLevels: (...a: unknown[]) => listVersionPresentLevels(...a),
    listVersionGoals: (...a: unknown[]) => listVersionGoals(...a),
    createVersionGoal: (...a: unknown[]) => createVersionGoal(...a),
    listVersionAccommodations: (...a: unknown[]) => listVersionAccommodations(...a),
    createVersionAccommodation: (...a: unknown[]) => createVersionAccommodation(...a),
    updateAccommodation: (...a: unknown[]) => updateAccommodation(...a),
    deleteAccommodation: (...a: unknown[]) => deleteAccommodation(...a),
    listVersionServicePrescriptions: (...a: unknown[]) => listVersionServicePrescriptions(...a),
    createVersionServicePrescription: (...a: unknown[]) => createVersionServicePrescription(...a),
    listVersionPlacements: (...a: unknown[]) => listVersionPlacements(...a),
    createVersionPlacement: (...a: unknown[]) => createVersionPlacement(...a),
    listVersionTransitionPlans: (...a: unknown[]) => listVersionTransitionPlans(...a),
    createVersionTransitionPlan: (...a: unknown[]) => createVersionTransitionPlan(...a),
  };
});

const usePlanVersions = vi.fn();

vi.mock("@/components/staff-iep/decide/usePlanVersions", () => ({
  usePlanVersions: (...a: unknown[]) => usePlanVersions(...a),
}));

import { GoalMeasurementPlanBuilder } from "../GoalMeasurementPlanBuilder";
import { GoalProgressDetail } from "../GoalProgressDetail";
import { CaseManagerAssignDialog } from "../CaseManagerAssignDialog";
import { LearnerOverviewCanonical } from "../LearnerOverviewCanonical";
import { StaffIepAuthoring } from "@/components/staff-iep/author/StaffIepAuthoring";

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  vi.clearAllMocks();
  usePlanVersions.mockReturnValue({
    state: {
      status: "ready",
      plan: { id: "plan-1", learnerId: "l1", lifecycleState: "draft", planType: "mtss_tier2" },
      versions: [{ id: "v1", versionNumber: 1, state: "draft" }],
    },
    reload: () => {},
  });
  getGoal.mockResolvedValue({
    status: "success",
    data: {
      id: "g1",
      versionId: "v1",
      planId: "p1",
      learnerId: "l1",
      statement: "Reads grade-level passages at 95 wcpm.",
      domain: "Reading",
      standardRefs: [{ framework: "CCSS", code: "RF.3.4" }],
      skillRefs: [{ skillGraphId: "aivo-core", skillId: "fluency.oral" }],
      baselineStatement: "55 wcpm",
      targetStatement: "95 wcpm",
      measurementPlanId: "mp1",
      objectivesRequired: true,
      evidence: [],
    },
  });
  getVersion.mockResolvedValue({
    status: "success",
    data: { id: "v1", versionNumber: 1, state: "draft", content: {} },
  });
  listGoalObjectives.mockResolvedValue({ status: "success", data: [] });
  listMeasurementPlans.mockResolvedValue({ status: "success", data: [] });
  listGoalObservations.mockResolvedValue({ status: "success", data: [] });
  getGoalProgress.mockResolvedValue({ status: "error", error: { code: "no_measurement_plan", message: "none" } });
  listVersionPresentLevels.mockResolvedValue({ status: "success", data: [] });
  listVersionGoals.mockResolvedValue({ status: "success", data: [] });
  listVersionAccommodations.mockResolvedValue({ status: "success", data: [] });
  listVersionServicePrescriptions.mockResolvedValue({ status: "success", data: [] });
  listVersionPlacements.mockResolvedValue({ status: "success", data: [] });
  listVersionTransitionPlans.mockResolvedValue({ status: "success", data: [] });
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(el);
    for (let i = 0; i < 12; i++) await Promise.resolve();
  });
}

function setInput(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function setSelect(el: HTMLSelectElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

describe("AG8 — GoalMeasurementPlanBuilder canonical decision rules & objectives", () => {
  it("offers exactly @aivo/iep-contracts DECISION_RULE_KINDS and no legacy rule names", async () => {
    await render(<GoalMeasurementPlanBuilder learnerId="l1" goalId="g1" />);
    const select = container!.querySelector<HTMLSelectElement>("select#drk")!;
    expect(select).toBeTruthy();
    const optionValues = [...select.options].map((o) => o.value).filter(Boolean);
    expect(optionValues).toEqual([...DECISION_RULE_KINDS]);
    expect(select.value).toBe("consecutive_vs_aimline");
    expect(container!.textContent).toContain("CCSS RF.3.4");
    expect(container!.textContent).toContain("aivo-core:fluency.oral");
  });

  it("shows Devin's choose-a-canonical-rule alert when a signed plan uses four_point_trend", async () => {
    listMeasurementPlans.mockResolvedValue({
      status: "success",
      data: [
        {
          id: "mp1",
          goalId: "g1",
          planVersion: 1,
          skillRefs: [],
          standardRefs: [],
          instrument: "CBM",
          metricType: "words_correct_per_minute",
          unit: "wcpm",
          direction: "increase",
          baselineValue: 55,
          baselineAsOf: "2026-01-01",
          targetValue: 95,
          targetBy: "2026-06-01",
          expectedTrajectory: [],
          decisionRuleKind: "four_point_trend",
          decisionRuleParams: {},
          cadencePeriod: "weekly",
          cadencePerPeriod: 1,
          settings: [],
          responsibleCollectorRole: "special_education_teacher",
          minimumObservations: 6,
          channels: ["independent"],
          generalizationSettings: [],
          dataQualityRules: [],
          effectiveStart: "2026-01-01",
          createdAt: "2026-01-01T00:00:00Z",
          source: "human_entry",
        },
      ],
    });
    getGoalProgress.mockResolvedValue({
      status: "success",
      data: {
        goalId: "g1",
        status: "measurement_plan_invalid",
        currentLevel: {},
        trend: {},
        sufficiency:
          'This plan was signed with the decision rule "four_point_trend", which has no exact equivalent the calculator can apply. The case manager needs to choose one of: consecutive_vs_aimline, trend_vs_aimline, mastery_criterion, gas_scale.',
        observationCount: 0,
        dataFreshAsOf: "2026-02-01T00:00:00Z",
        decisionTrace: { rule: "four_point_trend", fired: ["legacy-decision-rule-needs-choice:four_point_trend"] },
        decisionRuleChoiceRequired: { legacyKind: "four_point_trend", options: DECISION_RULE_KINDS },
      },
    });
    await render(<GoalMeasurementPlanBuilder learnerId="l1" goalId="g1" />);
    expect(container!.textContent).toMatch(/Choose a canonical decision rule/i);
    expect(container!.textContent).toContain("four_point_trend");
    const trendBtn = [...container!.querySelectorAll("button")].find((b) => /Use Trend slope vs\. aim line/i.test(b.textContent ?? ""))!;
    expect(trendBtn).toBeTruthy();
    act(() => trendBtn.click());
    expect(container!.querySelector<HTMLSelectElement>("select#drk")!.value).toBe("trend_vs_aimline");
  });

  it("allows creating a short-term objective inline on a draft goal", async () => {
    createGoalObjective.mockResolvedValue({
      status: "success",
      data: { id: "obj-1", goalId: "g1", statement: "Reads 75 wcpm", sequence: 1, criterion: "3 of 4 probes" },
    });
    await render(<GoalMeasurementPlanBuilder learnerId="l1" goalId="g1" />);
    const addBtn = [...container!.querySelectorAll("button")].find((b) => /Add short-term objective/i.test(b.textContent ?? ""))!;
    act(() => addBtn.click());
    act(() => {
      setInput(container!.querySelector('input[aria-label="Objective statement"]')!, "Reads 75 wcpm");
      setInput(container!.querySelector('input[aria-label="Objective mastery criterion"]')!, "3 of 4 probes");
    });
    const saveBtn = [...container!.querySelectorAll("button")].find((b) => /^Save objective$/i.test(b.textContent ?? ""))!;
    await act(async () => {
      saveBtn.click();
      for (let i = 0; i < 6; i++) await Promise.resolve();
    });
    expect(createGoalObjective).toHaveBeenCalledWith("g1", {
      statement: "Reads 75 wcpm",
      sequence: 1,
      criterion: "3 of 4 probes",
      targetDate: undefined,
    });
    expect(container!.textContent).toContain("1. Reads 75 wcpm");
  });
});

describe("AG8 — GoalProgressDetail surfaces legacy decision-rule choice", () => {
  it("shows the case-manager rule choice alert and refuses to chart when decisionRuleChoiceRequired is set", async () => {
    getGoalProgress.mockResolvedValue({
      status: "success",
      data: {
        goalId: "g1",
        status: "measurement_plan_invalid",
        currentLevel: {},
        trend: {},
        sufficiency: 'This plan was signed with the decision rule "custom".',
        observationCount: 0,
        dataFreshAsOf: "2026-02-01T00:00:00Z",
        decisionTrace: { rule: "custom", fired: ["legacy-decision-rule-needs-choice:custom"] },
        decisionRuleChoiceRequired: { legacyKind: "custom", options: DECISION_RULE_KINDS },
      },
    });
    await render(<GoalProgressDetail learnerId="l1" goalId="g1" />);
    expect(container!.textContent).toMatch(/choose a canonical decision rule/i);
    expect(container!.textContent).toContain("custom");
    const chartTab = [...container!.querySelectorAll('[role="tab"]')].find((b) => /chart/i.test(b.textContent ?? "")) as HTMLElement;
    act(() => chartTab.click());
    expect(container!.querySelector('svg[role="img"]')).toBeNull();
    expect(container!.textContent).toMatch(/canonical decision rule/i);
  });
});

describe("AG8 — StaffIepAuthoring links skills/standards, creates objectives, edits accommodations/services/placement/transition", () => {
  it("creates a goal with linked standardRefs and skillRefs", async () => {
    const ref = { skillGraphId: "ccss-writing-k-8", skillId: "ccss-writing.3.W.4" };
    const skill = {
      ...ref, title: "Produce coherent writing for a task and audience",
      subject: "writing", gradeBand: "3", standardCodes: ["CCSS-ELA:3.W.4"],
    };
    listPlanServingSkills.mockResolvedValue({
      status: "success",
      data: { skills: [skill], total: 1, limit: 10, offset: 0, subjects: ["writing"], gradeBands: ["3"] },
    });
    resolvePlanServingSkillRefs.mockResolvedValue({ status: "success", data: { resolved: [{ ...skill, valid: true }] } });
    createVersionGoal.mockResolvedValue({
      status: "success",
      data: {
        id: "g-new",
        versionId: "v1",
        learnerId: "l1",
        statement: "Writes a 3-sentence paragraph.",
        domain: "Writing",
        baselineStatement: "1 sentence",
        targetStatement: "3 sentences",
        measurementPlanId: null,
        objectivesRequired: true,
        standardRefs: [{ framework: "CCSS", code: "W.3.1" }],
        skillRefs: [ref],
      },
    });
    await render(<StaffIepAuthoring learnerId="l1" />);
    expect(container!.textContent).toContain("MTSS Tier 2");
    const goalsNav = [...container!.querySelectorAll<HTMLButtonElement>("nav button")].find((b) => /Goals/i.test(b.textContent ?? ""))!;
    act(() => goalsNav.click());
    const addGoalBtn = [...container!.querySelectorAll("button")].find((b) => b.textContent === en.staffIep.author.edit.goals.add)!;
    act(() => addGoalBtn.click());

    const linkStdBtn = [...container!.querySelectorAll("button")].find((b) => b.textContent === en.staffIep.author.edit.goals.addStandard)!;
    const linkSkillBtn = [...container!.querySelectorAll("button")].find((b) => b.textContent === en.staffIep.author.edit.goals.addSkill)!;
    await act(async () => {
      linkStdBtn.click();
      linkSkillBtn.click();
    });

    const main = container!.querySelector("main")!;
    const textarea = main.querySelector("textarea")!;
    const inputs = [...main.querySelectorAll<HTMLInputElement>('input:not([type="checkbox"])')];
    act(() => {
      setInput(textarea, "Writes a 3-sentence paragraph.");
      setInput(inputs[0]!, "Writing");
      setInput(inputs[1]!, "1 sentence");
      setInput(inputs[2]!, "3 sentences");
      setInput(main.querySelector<HTMLInputElement>('input[aria-label="Standard code"]')!, "W.3.1");
    });
    // The skill is chosen from the lesson skill list: no box takes a typed skill ID.
    expect(main.querySelector('input[aria-label="Skill ID"]')).toBeNull();
    const addSkill = `${en.staffIep.author.edit.goals.picker.add} ${skill.title}`;
    act(() => {
      main.querySelector<HTMLButtonElement>(`button[aria-label="${addSkill}"]`)!.click();
    });

    const createBtn = [...container!.querySelectorAll("button")].find((b) => b.textContent === en.staffIep.author.edit.goals.create)!;
    await act(async () => {
      createBtn.click();
      for (let i = 0; i < 6; i++) await Promise.resolve();
    });
    expect(createVersionGoal).toHaveBeenCalledWith("v1", {
      statement: "Writes a 3-sentence paragraph.",
      domain: "Writing",
      baselineStatement: "1 sentence",
      targetStatement: "3 sentences",
      standardRefs: [{ framework: "CCSS", code: "W.3.1" }],
      skillRefs: [ref],
      objectivesRequired: false,
    });
  });

  it("shows unmapped accommodations, labels unconfirmed previews 'Suggested mapping' (never a green tick), and labels confirmed/agent-checked items honestly", async () => {
    listVersionAccommodations.mockResolvedValue({
      status: "success",
      data: [
        {
          id: "acc-1",
          versionId: "v1",
          learnerId: "l1",
          name: "Check-in with counselor each morning",
          description: "5-minute greeting before homeroom",
        },
        {
          id: "acc-2",
          versionId: "v1",
          learnerId: "l1",
          name: "Extended time (1.5x)",
          description: "Time and a half on timed checks",
        },
        {
          id: "acc-3",
          versionId: "v1",
          learnerId: "l1",
          name: "Read aloud",
          description: "Text to speech on reading checks",
          supportTokens: ["read_aloud"],
          confirmationStatus: "confirmed",
          confirmedAt: "2026-03-01T12:00:00Z",
          agentReviewedAt: "2026-03-01T10:00:00Z",
        },
      ],
    });
    await render(<StaffIepAuthoring learnerId="l1" />);
    const nav = [...container!.querySelectorAll<HTMLButtonElement>("nav button")].find((b) => /Accommodations/i.test(b.textContent ?? ""))!;
    act(() => nav.click());

    expect(container!.textContent).toContain("1 unmapped accommodation(s)");
    expect(container!.textContent).toContain("Check-in with counselor each morning");

    // Unconfirmed preview MUST be labeled "Suggested mapping", NEVER confirmed/applied.
    const suggestedBadges = [...container!.querySelectorAll('[data-mapping-status="suggested"]')];
    expect(suggestedBadges.length).toBe(1);
    expect(suggestedBadges[0]!.textContent).toContain("Suggested mapping: Extended time");
    expect(suggestedBadges[0]!.textContent).not.toContain("✓");

    // Server-confirmed accommodation shows explicit screen-reader text + Agent-checked badge (never "reviewed").
    const confirmedBadges = [...container!.querySelectorAll('[data-mapping-status="confirmed"]')];
    expect(confirmedBadges.length).toBe(1);
    expect(confirmedBadges[0]!.textContent).toContain("Confirmed mapping: Read aloud");
    expect(confirmedBadges[0]!.textContent).not.toContain("Applied in lessons");
    const agentBadge = container!.querySelector('[data-provenance="agent_checked"]');
    expect(agentBadge?.textContent).toContain("Agent-checked");
    expect(agentBadge?.textContent?.toLowerCase()).not.toContain("reviewed");

    // Unit checks on classifier
    expect(classifyAccommodationMapping({ name: "Check-in with counselor each morning" }).status).toBe("unmapped");
    const preview = classifyAccommodationMapping({ name: "Extended time (1.5x)" });
    expect(preview.status).toBe("suggested");
    expect(preview.mappedTokens).toContain("extended_time");
    const serverUnconfirmed = classifyAccommodationMapping({
      name: "Extended time (1.5x)",
      supportTokens: ["extended_time"],
      agentReviewedAt: "2026-03-01T10:00:00Z",
    });
    expect(serverUnconfirmed.status).toBe("suggested");
    expect(serverUnconfirmed.reviewOrigin).toBe("agent_checked");
  });

  it("labels agent-checked discipline templates, person signatures, and served activity tags honestly (lead review follow-up)", () => {
    expect(reviewOriginFromRecord({ agentReviewedAt: "2026-03-01T00:00:00Z", reviewedAt: null })).toBe("agent_checked");
    // reviewedAt/reviewedBy record that a person signed, NOT their role.
    expect(reviewOriginFromRecord({ agentReviewedAt: "2026-03-01T00:00:00Z", reviewedAt: "2026-03-02T00:00:00Z" })).toBe("person_signed");
    expect(reviewOriginFromRecord({ reviewedBy: "user-123" })).toBe("person_signed");
    expect(
      disciplineTemplateReviewLabel({
        publishedAt: "2026-03-01T00:00:00Z",
        reviewedAt: "2026-03-02T00:00:00Z",
        reviewedBy: "user-123",
      }),
    ).toBe("Signed by a person");

    // Only when the server sends the signer's role does it classify as specialist_signed.
    expect(
      reviewOriginFromRecord({
        reviewedAt: "2026-03-02T00:00:00Z",
        reviewedBy: "user-123",
        signerRole: "Speech-Language Pathologist",
      }),
    ).toBe("specialist_signed");
    expect(
      disciplineTemplateReviewLabel({
        reviewedAt: "2026-03-02T00:00:00Z",
        reviewedBy: "user-123",
        signerRole: "Speech-Language Pathologist",
      }),
    ).toBe("Signed by Speech-Language Pathologist");

    const tmplLabel = disciplineTemplateReviewLabel({
      publishedAt: "2026-03-01T00:00:00Z",
      agentReviewedAt: "2026-03-01T00:00:00Z",
      reviewedAt: null,
    });
    expect(tmplLabel).toBe("Agent-checked");
    expect(tmplLabel.toLowerCase()).not.toContain("reviewed");

    expect(authorshipTagLabel(["level:non_verbal", "authorship:agent_checked"])).toBe(
      "Written and checked by agents; not reviewed by a specialist",
    );
    expect(authorshipTagLabel(["authorship:generated_reviewed"])).toBe(
      "Generated, then reviewed by a person",
    );
    expect(authorshipTagLabel(["authorship:generated_reviewed"])).not.toContain("specialist");

    // confirmedAt alone MUST NOT count as confirmed — only confirmationStatus === "confirmed".
    expect(
      classifyAccommodationMapping({
        name: "Read aloud",
        supportTokens: ["read_aloud"],
        confirmedAt: "2026-03-01T00:00:00Z",
      }).status,
    ).toBe("suggested");
    expect(
      classifyAccommodationMapping({
        name: "Read aloud",
        supportTokens: ["read_aloud"],
        confirmationStatus: "pending",
        confirmedAt: "2026-03-01T00:00:00Z",
      }).status,
    ).toBe("suggested");
    expect(
      classifyAccommodationMapping({
        name: "Read aloud",
        supportTokens: ["read_aloud"],
        confirmationStatus: "declined",
        confirmedAt: "2026-03-01T00:00:00Z",
      }).status,
    ).toBe("declined");
    expect(
      classifyAccommodationMapping({
        name: "Read aloud",
        supportTokens: ["read_aloud"],
        confirmationStatus: "confirmed",
      }).status,
    ).toBe("confirmed");
  });

  it("localizes LearnerOverviewCanonical accommodation badges, support names, and AgentCheckedBadge without English literals", async () => {
    const esMessages = (await import("../../../../messages/es.json")).default;
    const { AgentCheckedBadge } = await import("../AgentCheckedBadge");

    getCanonicalLearnerOverview.mockResolvedValue({
      status: "success",
      data: {
        learnerId: "l1",
        plan: {
          id: "p1",
          learnerId: "l1",
          lifecycleState: "active",
          planType: "iep",
          activeVersionId: "v1",
          effectiveStart: "2026-01-01",
          effectiveEnd: "2027-01-01",
          annualReviewDue: "2027-01-01",
          reevaluationDue: null,
          rightsTransferredAt: null,
        },
        versions: [
          {
            id: "v1",
            planId: "p1",
            versionNumber: 1,
            state: "active",
            reason: "initial",
            effectiveStart: "2026-01-01",
            effectiveEnd: "2027-01-01",
            activatedAt: "2026-01-01T00:00:00Z",
            supersededAt: null,
            amendmentOfVersionId: null,
            contentHash: "h1",
          },
        ],
        renderedVersion: {
          id: "v1",
          versionNumber: 1,
          state: "active",
          reason: "initial",
          goals: [],
          servicePrescriptions: [],
        },
        signatureStatus: null,
        consents: [],
        meetings: [],
        openRecommendations: [],
        recentNotices: [],
        assembledAt: "2026-03-01T00:00:00Z",
      },
    });
    getLearnerImplementation.mockResolvedValue({
      status: "success",
      data: {
        learnerId: "l1",
        planStatus: "in_force",
        version: { id: "v1", versionNumber: 1, effectiveStart: "2026-01-01", effectiveEnd: "2027-01-01", activatedAt: "2026-01-01T00:00:00Z", contentHash8: "h1" },
        responsibilities: [],
        goals: [],
        accommodations: [
          {
            id: "acc-es-1",
            name: "Read aloud",
            description: "Read aloud directions",
            supportTokens: ["read_aloud"],
            confirmationStatus: "confirmed",
            agentReviewedAt: "2026-03-01T00:00:00Z",
          },
          {
            id: "acc-es-2",
            name: "Extended time",
            description: "1.5x time",
            supportTokens: ["extended_time"],
            confirmationStatus: "pending",
            confirmedAt: "2026-03-01T00:00:00Z",
          },
        ],
      },
    });

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root!.render(
        <NextIntlClientProvider locale="es" messages={esMessages as unknown as React.ComponentProps<typeof NextIntlClientProvider>["messages"]}>
          <LearnerOverviewCanonical learnerId="l1" />
          <AgentCheckedBadge activityTags={["authorship:generated_reviewed"]} />
        </NextIntlClientProvider>,
      );
      for (let i = 0; i < 15; i++) await Promise.resolve();
    });

    const confirmed = container.querySelector('[data-mapping-status="confirmed"]')?.textContent ?? "";
    expect(confirmed).toContain("Correspondencia confirmada: Lectura en voz alta");
    expect(confirmed).not.toContain("Confirmed mapping");
    expect(confirmed).not.toContain("Applied in lessons");
    expect(confirmed).not.toContain("Aplicado en lecciones");
    expect(confirmed).not.toContain("Read aloud");

    const suggested = container.querySelector('[data-mapping-status="suggested"]')?.textContent ?? "";
    expect(suggested).toContain("Correspondencia sugerida: Tiempo adicional");
    expect(suggested).not.toContain("Suggested mapping");
    expect(suggested).not.toContain("Suggested: confirm to apply");
    expect(suggested).not.toContain("Extended time");

    const agentBadge = container.querySelector('[data-provenance="agent_checked"]')?.textContent ?? "";
    expect(agentBadge).toContain("Verificado por agente");
    expect(agentBadge).not.toContain("Agent-checked");

    const authoredBadge = container.querySelector('[data-provenance="authored"]')?.textContent ?? "";
    expect(authoredBadge).toContain("Generado y luego revisado por una persona");
    expect(authoredBadge).not.toContain("Generated, then reviewed by a person");
  });

  it("renders editable controls for services, placement, and transition (preserving verbatim learner voice)", async () => {
    listVersionTransitionPlans.mockResolvedValue({
      status: "success",
      data: [
        {
          id: "tp-1",
          versionId: "v1",
          learnerId: "l1",
          postsecondaryGoals: [{ area: "education", goal: "Attend community college" }],
          transitionServices: [],
          coursesOfStudy: ["Algebra II"],
          learnerVoiceText: "I want to build robots after graduation.",
        },
      ],
    });
    await render(<StaffIepAuthoring learnerId="l1" />);

    const servicesNav = [...container!.querySelectorAll<HTMLButtonElement>("nav button")].find((b) => /Services/i.test(b.textContent ?? ""))!;
    act(() => servicesNav.click());
    expect(container!.textContent).toContain(en.staffIep.author.edit.services.add);

    const placementNav = [...container!.querySelectorAll<HTMLButtonElement>("nav button")].find((b) => /Placement/i.test(b.textContent ?? ""))!;
    act(() => placementNav.click());
    expect(container!.textContent).toContain(en.staffIep.author.edit.placement.add);

    const transNav = [...container!.querySelectorAll<HTMLButtonElement>("nav button")].find((b) => /Transition/i.test(b.textContent ?? ""))!;
    act(() => transNav.click());
    expect(container!.textContent).toContain("I want to build robots after graduation.");
    expect(container!.textContent).toContain(en.staffIep.author.edit.transition.save);
  });
});

describe("AG8 — D9 plan type selection & overview unmapped accommodations", () => {
  it("lets school admins choose IEP, Section 504, MTSS Tier 2, or MTSS Tier 3 and passes non-default planType", async () => {
    assignCaseManager.mockResolvedValue({
      status: "success",
      data: {
        createdPlan: true,
        planId: "p-504",
        receipt: { id: "r1", at: "2026-03-01T00:00:00Z", authorityBasis: "school_admin" },
      },
    });
    await render(
      <CaseManagerAssignDialog
        learnerId="l1"
        learnerName="Jordan"
        candidates={[{ id: "u1", name: "Ms. Rivera", role: "TEACHER" }]}
        onClose={() => {}}
        onAssigned={() => {}}
      />,
    );
    const selects = [...container!.querySelectorAll<HTMLSelectElement>("select")];
    expect(selects.length).toBe(2);
    const [personSelect, planTypeSelect] = selects;
    expect([...planTypeSelect!.options].map((o) => o.value)).toEqual(["iep", "section_504", "mtss_tier2", "mtss_tier3"]);
    act(() => {
      setSelect(personSelect!, "u1");
      setSelect(planTypeSelect!, "section_504");
    });
    const form = container!.querySelector("form")!;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      for (let i = 0; i < 6; i++) await Promise.resolve();
    });
    expect(assignCaseManager).toHaveBeenCalledWith(
      "l1",
      expect.objectContaining({ personId: "u1", planType: "section_504" }),
    );
  });

  it("blocks canonical plan creation when learnerHasSchool is false per D9", async () => {
    await render(
      <CaseManagerAssignDialog
        learnerId="l1"
        learnerName="Jordan"
        candidates={[{ id: "u1", name: "Ms. Rivera", role: "TEACHER" }]}
        learnerHasSchool={false}
        onClose={() => {}}
        onAssigned={() => {}}
      />,
    );
    expect(container!.textContent).toMatch(/not assigned to a school/i);
    expect(container!.textContent).toMatch(/support profile/i);
    const submitBtn = container!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(submitBtn.disabled).toBe(true);
  });

  it("renders D9 planType pill, unmapped accommodations banner, and 'Suggested mapping' vs 'Confirmed mapping' on LearnerOverviewCanonical", async () => {
    getCanonicalLearnerOverview.mockResolvedValue({
      status: "success",
      data: {
        learnerId: "l1",
        plan: {
          id: "p1",
          learnerId: "l1",
          lifecycleState: "active",
          planType: "section_504",
          activeVersionId: "v1",
          effectiveStart: "2026-03-01",
          effectiveEnd: null,
          annualReviewDue: null,
          reevaluationDue: null,
          rightsTransferredAt: null,
        },
        versions: [
          {
            id: "v1",
            planId: "p1",
            versionNumber: 1,
            state: "active",
            reason: "initial",
            effectiveStart: "2026-03-01",
            effectiveEnd: null,
            activatedAt: "2026-03-01T00:00:00Z",
            supersededAt: null,
            amendmentOfVersionId: null,
            contentHash: "h1",
          },
        ],
        renderedVersion: {
          id: "v1",
          versionNumber: 1,
          state: "active",
          reason: "initial",
          goals: [],
          servicePrescriptions: [],
        },
        signatureStatus: null,
        consents: [],
        meetings: [],
        openRecommendations: [],
        recentNotices: [],
        assembledAt: "2026-03-01T00:00:00Z",
      },
    });
    getLearnerImplementation.mockResolvedValue({
      status: "success",
      data: {
        learnerId: "l1",
        planStatus: "in_force",
        version: { id: "v1", versionNumber: 1, effectiveStart: "2026-03-01", effectiveEnd: null, activatedAt: "2026-03-01T00:00:00Z", contentHash8: "h1000000" },
        scheduledVersion: null,
        responsibilities: [],
        goals: [],
        accommodations: [
          { id: "a1", name: "Preferential seating near door", description: "Seat near front exit" },
          { id: "a2", name: "Read aloud", description: "Text to speech on tests", supportTokens: ["read_aloud"], agentReviewedAt: "2026-03-01T00:00:00Z" },
          { id: "a3", name: "Extended time", description: "1.5x time", supportTokens: ["extended_time"], confirmationStatus: "confirmed", confirmedAt: "2026-03-01T01:00:00Z" },
        ],
      },
    });
    await render(<LearnerOverviewCanonical learnerId="l1" />);
    expect(container!.textContent).toContain("Section 504");
    expect(container!.textContent).toContain("1 unmapped accommodation");
    expect(container!.textContent).toContain("Preferential seating near door");
    expect(container!.textContent).toContain("Suggested mapping: Read aloud");
    expect(container!.textContent).toContain("Agent-checked");
    expect(container!.textContent).toContain("Confirmed mapping: Extended time");
  });

  it("wires Confirm and Decline buttons in LearnerOverviewCanonical to setAccommodationConfirmation and shows 'Confirmed mapping' only when confirmationStatus is 'confirmed'", async () => {
    getCanonicalLearnerOverview.mockResolvedValue({
      status: "success",
      data: {
        learnerId: "l1",
        plan: {
          id: "p-504",
          learnerId: "l1",
          lifecycleState: "active",
          planType: "section_504",
          activeVersionId: "v1",
          effectiveStart: "2026-03-01",
          effectiveEnd: null,
          annualReviewDue: null,
          reevaluationDue: null,
          rightsTransferredAt: null,
        },
        versions: [
          {
            id: "v1",
            planId: "p-504",
            versionNumber: 1,
            state: "active",
            reason: "initial",
            effectiveStart: "2026-03-01",
            effectiveEnd: null,
            activatedAt: "2026-03-01T00:00:00Z",
            supersededAt: null,
            amendmentOfVersionId: null,
            contentHash: "h1",
          },
        ],
        renderedVersion: {
          id: "v1",
          versionNumber: 1,
          state: "active",
          reason: "initial",
          goals: [],
          servicePrescriptions: [],
        },
        signatureStatus: null,
        consents: [],
        meetings: [],
        openRecommendations: [],
        recentNotices: [],
        assembledAt: "2026-03-01T00:00:00Z",
      },
    });
    getLearnerImplementation.mockResolvedValue({
      status: "success",
      data: {
        learnerId: "l1",
        planStatus: "in_force",
        version: { id: "v1", versionNumber: 1, effectiveStart: "2026-03-01", effectiveEnd: null, activatedAt: "2026-03-01T00:00:00Z", contentHash8: "h1000000" },
        scheduledVersion: null,
        responsibilities: [],
        goals: [],
        accommodations: [
          { id: "a-confirm", name: "Read aloud", description: "TTS on checks", supportTokens: ["read_aloud"], confirmationStatus: "pending" },
          { id: "a-decline", name: "Extended time", description: "1.5x time", supportTokens: ["extended_time"], confirmationStatus: "pending" },
          { id: "a-stale", name: "Calm space", description: "Quiet room", supportTokens: ["low_stimulation"], confirmationStatus: "pending" },
        ],
      },
    });

    await render(<LearnerOverviewCanonical learnerId="l1" />);

    // 1. Confirm Read aloud -> server returns confirmationStatus: "confirmed"
    setAccommodationConfirmation.mockResolvedValueOnce({
      status: "success",
      data: {
        confirmationStatus: "confirmed",
        confirmedAt: "2026-03-02T10:00:00Z",
        reviewedAt: "2026-03-02T10:00:00Z",
        agentReviewedAt: null,
      },
    });
    const confirmReadAloud = container!.querySelector<HTMLButtonElement>('[data-testid="confirm-accommodation-a-confirm-read_aloud"]')!;
    expect(confirmReadAloud).toBeTruthy();
    await act(async () => {
      confirmReadAloud.click();
      for (let i = 0; i < 6; i++) await Promise.resolve();
    });
    expect(setAccommodationConfirmation).toHaveBeenCalledWith("l1", {
      source: "section_504",
      planId: "p-504",
      accommodationText: "Read aloud",
      supportToken: "read_aloud",
      decision: "confirmed",
    });
    expect(container!.querySelector('[data-mapping-status="confirmed"]')?.textContent).toContain("Confirmed mapping: Read aloud");

    // 2. Decline Extended time -> server returns confirmationStatus: "declined"
    setAccommodationConfirmation.mockResolvedValueOnce({
      status: "success",
      data: {
        confirmationStatus: "declined",
        confirmedAt: null,
        reviewedAt: "2026-03-02T10:05:00Z",
        agentReviewedAt: null,
      },
    });
    const declineExt = container!.querySelector<HTMLButtonElement>('[data-testid="decline-accommodation-a-decline-extended_time"]')!;
    expect(declineExt).toBeTruthy();
    await act(async () => {
      declineExt.click();
      for (let i = 0; i < 6; i++) await Promise.resolve();
    });
    expect(setAccommodationConfirmation).toHaveBeenCalledWith("l1", {
      source: "section_504",
      planId: "p-504",
      accommodationText: "Extended time",
      supportToken: "extended_time",
      decision: "declined",
    });
    expect(container!.querySelector('[data-mapping-status="declined"]')?.textContent).toContain("Declined — manual classroom support");

    // 3. Server returns confirmationStatus: "pending" even with confirmedAt populated -> MUST NOT show "Confirmed mapping"
    setAccommodationConfirmation.mockResolvedValueOnce({
      status: "success",
      data: {
        confirmationStatus: "pending",
        confirmedAt: "2026-03-02T10:10:00Z",
        reviewedAt: null,
        agentReviewedAt: null,
      },
    });
    const confirmCalm = container!.querySelector<HTMLButtonElement>('[data-testid="confirm-accommodation-a-stale-low_stimulation"]')!;
    await act(async () => {
      confirmCalm.click();
      for (let i = 0; i < 6; i++) await Promise.resolve();
    });
    expect(container!.querySelectorAll('[data-mapping-status="confirmed"]').length).toBe(1);
    expect(container!.textContent).toContain("Suggested mapping: Low stimulation");

    // 4. Server error surfaces localized alert and does not flip badge to confirmed
    setAccommodationConfirmation.mockResolvedValueOnce({
      status: "error",
      error: { code: "FORBIDDEN", message: "Only the assigned case manager can confirm.", retryable: false },
    });
    await act(async () => {
      container!.querySelector<HTMLButtonElement>('[data-testid="confirm-accommodation-a-stale-low_stimulation"]')!.click();
      for (let i = 0; i < 6; i++) await Promise.resolve();
    });
    expect(container!.querySelector('[role="alert"]')?.textContent).toContain(en.staffIep.author.edit.accommodations.confirmError);
    expect(container!.querySelectorAll('[data-mapping-status="confirmed"]').length).toBe(1);
  });

  it("wires Confirm and Decline buttons in StaffIepAuthoring for IEP plans", async () => {
    usePlanVersions.mockReturnValue({
      state: {
        status: "ready",
        plan: { id: "p-iep", learnerId: "l1", lifecycleState: "draft", planType: "iep" },
        versions: [{ id: "v1", versionNumber: 1, state: "draft" }],
      },
      reload: () => {},
    });
    listVersionAccommodations.mockResolvedValue({
      status: "success",
      data: [
        {
          id: "acc-draft-1",
          versionId: "v1",
          learnerId: "l1",
          name: "Extended time (1.5x)",
          description: "Time and a half on timed checks",
        },
      ],
    });
    setAccommodationConfirmation.mockResolvedValueOnce({
      status: "success",
      data: {
        confirmationStatus: "confirmed",
        confirmedAt: "2026-03-02T12:00:00Z",
        reviewedAt: "2026-03-02T12:00:00Z",
        agentReviewedAt: null,
      },
    });

    await render(<StaffIepAuthoring learnerId="l1" />);
    const nav = [...container!.querySelectorAll<HTMLButtonElement>("nav button")].find((b) => /Accommodations/i.test(b.textContent ?? ""))!;
    act(() => nav.click());

    const confirmBtn = container!.querySelector<HTMLButtonElement>('[data-testid="confirm-accommodation-acc-draft-1-extended_time"]')!;
    expect(confirmBtn).toBeTruthy();
    await act(async () => {
      confirmBtn.click();
      for (let i = 0; i < 6; i++) await Promise.resolve();
    });
    expect(setAccommodationConfirmation).toHaveBeenCalledWith("l1", {
      source: "iep",
      planId: "p-iep",
      accommodationText: "Extended time (1.5x)",
      supportToken: "extended_time",
      decision: "confirmed",
    });
    expect(container!.querySelector('[data-mapping-status="confirmed"]')?.textContent).toContain("Confirmed mapping: Extended time");
  });
});


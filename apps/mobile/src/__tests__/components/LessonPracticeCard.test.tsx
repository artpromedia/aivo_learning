import * as React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import type {
  CanonicalFamilyOverview,
  CanonicalLearnerOverview,
  GoalLessonContextSkillWire,
  GoalLessonContextWire,
} from "@mobile/lib/api/iepCanonical";

const mockGetGoalLessonContext = jest.fn();
const mockListConsents = jest.fn(async () => ({ status: "success", data: [] }));

jest.mock("@mobile/auth", () => ({
  signIn: jest.fn(async () => ({ ok: false })),
  verifyMfa: jest.fn(async () => ({ ok: false })),
  pinLogin: jest.fn(async () => ({ ok: false })),
  signOut: jest.fn(async () => undefined),
  acceptInviteWithPassword: jest.fn(async () => ({ ok: false })),
  setActiveRole: jest.fn(),
  currentActiveRole: jest.fn(() => "teacher"),
  accessTokenExpiresAt: () => null,
  ensureFreshToken: jest.fn(async () => "ok"),
  restoreSession: jest.fn(async () => ({
    userId: "teacher-1",
    role: "teacher",
    tenantId: "tenant-1",
    firstName: "Alma",
    availableRoles: ["teacher"],
  })),
}));

jest.mock("@mobile/AppContext", () => {
  const actual = jest.requireActual("@mobile/AppContext");
  return { ...actual, useSessionUserId: () => "parent-1" };
});

jest.mock("@mobile/lib/secureStorage", () => ({
  secureKeyValueStore: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
  },
}));

jest.mock("@mobile/lib/api/iepCanonical", () => ({
  getGoalLessonContext: (goalId: string) => mockGetGoalLessonContext(goalId),
  listConsents: (learnerId: string) => mockListConsents(learnerId),
  decideConsent: jest.fn(),
  revokeConsent: jest.fn(),
  createAgentSession: jest.fn(),
  createAgentTurn: jest.fn(),
  listFamilySignatures: jest.fn(async () => ({ status: "success", data: [] })),
  listFamilyRequests: jest.fn(async () => ({ status: "success", data: [] })),
  listFamilyProgressReports: jest.fn(async () => ({ status: "success", data: [] })),
  isReleasedFamilyNotice: (n: { deliveryState: string; issuedAt: string | null }) =>
    Boolean(n.issuedAt) && n.deliveryState !== "draft",
  onCanonicalAccessDenied: () => () => {},
}));

import { AppProvider } from "@mobile/AppContext";
import { LocaleProvider } from "@mobile/i18n";
import { LessonPracticeCard } from "@mobile/components/iep/LessonPracticeCard";
import { IepLivingCanonical } from "@mobile/screens/IepLivingCanonical";
import { ParentIepReviewCanonical } from "@mobile/screens/ParentIepReviewCanonical";

const en = JSON.parse(
  readFileSync(resolve(__dirname, "../../../../web/messages/en.json"), "utf8"),
);
const de = JSON.parse(
  readFileSync(resolve(__dirname, "../../../../web/messages/de.json"), "utf8"),
);
const copy = en.goalLessonPractice;

const SKILL: GoalLessonContextSkillWire = {
  skillGraphId: "graph",
  skillId: "skill-1",
  title: "Read a number line",
  estimate: 0.678,
  computedAt: "2026-12-10T14:00:00Z",
  independentCompletions30d: 4,
  lastPracticedAt: "2026-12-08T12:00:00Z",
};

const ok = (data: GoalLessonContextWire) => ({ status: "success" as const, data });

function renderCard(goalId = "g-1", locale = "en") {
  return render(
    <LocaleProvider initialLocale={locale}>
      <LessonPracticeCard goalId={goalId} />
    </LocaleProvider>,
  );
}

const STAFF_OVERVIEW: CanonicalLearnerOverview = {
  learnerId: "l-1",
  plan: {
    id: "p-1",
    learnerId: "l-1",
    lifecycleState: "active",
    activeVersionId: "v-3",
    effectiveStart: "2026-01-05",
    effectiveEnd: null,
    annualReviewDue: null,
    reevaluationDue: null,
    rightsTransferredAt: null,
  },
  versions: [
    {
      id: "v-3",
      planId: "p-1",
      versionNumber: 3,
      state: "active",
      reason: "annual",
      effectiveStart: "2026-01-05",
      effectiveEnd: null,
      activatedAt: "2026-01-05",
      supersededAt: null,
      amendmentOfVersionId: null,
      contentHash: "h3",
    },
  ],
  renderedVersion: {
    id: "v-3",
    versionNumber: 3,
    state: "active",
    reason: "annual",
    goals: [
      {
        id: "g-1",
        statement: "Read 90 wcpm on grade-level text.",
        domain: "Reading",
        progress: {
          goalId: "g-1",
          status: "on_track",
          currentLevel: {
            independent: { value: 72, asOf: "2026-07-01" },
            supported: { value: 80, asOf: "2026-07-01" },
          },
          trend: {},
          sufficiency: "6 observations over 8 weeks.",
          observationCount: 6,
          dataFreshAsOf: "2026-07-01",
        },
      },
    ],
    servicePrescriptions: [],
  },
  signatureStatus: null,
  consents: [],
  meetings: [],
  assembledAt: "2026-08-01T00:00:00Z",
};

const FAMILY_OVERVIEW_IN_FORCE: CanonicalFamilyOverview = {
  planStatus: "in_force",
  version: { id: "v-3", versionNumber: 3, effectiveStart: "2026-01-05", effectiveEnd: null },
  goals: [
    {
      id: "g-1",
      statement: "Read 90 wcpm on grade-level text.",
      domain: "Reading",
      progress: "Making steady progress toward the target.",
      snapshotAsOf: "2026-07-01",
      latestObservationAt: "2026-07-01",
      snapshotStale: false,
    },
  ],
  consentsPending: [],
  notices: [],
  meetings: [],
};

function textFromTree(node: unknown): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textFromTree).join(" ");
  if (node && typeof node === "object" && "children" in node) {
    return textFromTree((node as { children?: unknown }).children);
  }
  return "";
}

afterEach(() => {
  mockGetGoalLessonContext.mockReset();
  mockListConsents.mockClear();
});

describe("LessonPracticeCard (mobile)", () => {
  it("renders ready state with four figures and keeps missing data distinct from a genuine zero", async () => {
    mockGetGoalLessonContext.mockResolvedValueOnce(
      ok({
        status: "ready",
        skills: [
          SKILL,
          { ...SKILL, skillId: "skill-zero", title: "Divide a line", estimate: 0, independentCompletions30d: 0 },
          {
            ...SKILL,
            skillId: "skill-missing",
            title: "Mark halves",
            estimate: null,
            lastPracticedAt: null,
            independentCompletions30d: 0,
          },
        ],
      }),
    );

    const view = renderCard();
    const card = await screen.findByTestId("goal-lesson-practice-g-1");
    expect(within(card).getByText(copy.title)).toBeTruthy();
    expect(within(card).getByText(copy.description)).toBeTruthy();

    const firstRow = within(card).getByTestId("goal-lesson-practice-skill-skill-1");
    expect(within(firstRow).getByText("Read a number line")).toBeTruthy();
    expect(within(firstRow).getByTestId("lesson-practice-estimate-skill-1").props.children).toBe("68%");
    expect(within(firstRow).getByTestId("lesson-practice-completions-skill-1").props.children).toBe("4");
    expect(within(firstRow).getByTestId("lesson-practice-last-practice-skill-1").props.children).toBe("Dec 8, 2026");

    const zeroRow = within(card).getByTestId("goal-lesson-practice-skill-skill-zero");
    expect(within(zeroRow).getByTestId("lesson-practice-estimate-skill-zero").props.children).toBe("0%");

    const missingRow = within(card).getByTestId("goal-lesson-practice-skill-skill-missing");
    expect(within(missingRow).getByTestId("lesson-practice-estimate-skill-missing").props.children).toBe(copy.noEstimate);
    expect(within(missingRow).getByTestId("lesson-practice-last-practice-skill-missing").props.children).toBe(copy.noDate);
    expect(textFromTree(view.toJSON())).not.toMatch(/on track|below expected|target/i);
  });

  it("formats percentages and dates in the active locale", async () => {
    mockGetGoalLessonContext.mockResolvedValueOnce(ok({ status: "ready", skills: [SKILL] }));
    renderCard("g-1", "de");
    const card = await screen.findByTestId("goal-lesson-practice-g-1");
    expect(within(card).getByText(de.goalLessonPractice.title)).toBeTruthy();
    expect(within(card).getByTestId("lesson-practice-estimate-skill-1").props.children).toMatch(/68\s%/);
    expect(within(card).getByTestId("lesson-practice-last-practice-skill-1").props.children).toBe("08.12.2026");
  });

  it("shows only the empty-state line for no_lesson_data", async () => {
    mockGetGoalLessonContext.mockResolvedValueOnce(
      ok({ status: "no_lesson_data", skills: [SKILL] }),
    );
    renderCard();
    const card = await screen.findByTestId("goal-lesson-practice-g-1");
    expect(within(card).getByText(copy.title)).toBeTruthy();
    expect(within(card).getByText(copy.empty)).toBeTruthy();
    expect(within(card).queryByText(copy.description)).toBeNull();
    expect(within(card).queryByTestId("goal-lesson-practice-skill-skill-1")).toBeNull();
    expect(within(card).queryByRole("button")).toBeNull();
  });

  it.each([
    "no_serving_skill_ref",
    "already_measured_in_mastery_probability",
    "consent_or_hold",
  ] as const)("renders nothing for not_applicable (%s)", async (reason) => {
    mockGetGoalLessonContext.mockResolvedValueOnce(
      ok({ status: "not_applicable", reason, skills: [] }),
    );
    renderCard();
    await waitFor(() => expect(mockGetGoalLessonContext).toHaveBeenCalledWith("g-1"));
    expect(screen.queryByTestId("goal-lesson-practice-g-1")).toBeNull();
    expect(screen.queryByText(copy.title)).toBeNull();
  });

  it("retries only the lesson read on unavailable and never shows internal reason", async () => {
    mockGetGoalLessonContext
      .mockResolvedValueOnce(
        ok({ status: "unavailable", reason: "service_unavailable", skills: [SKILL] }),
      )
      .mockResolvedValueOnce(
        ok({ status: "ready", skills: [{ ...SKILL, estimate: 1 }] }),
      );

    const view = renderCard();
    const retry = await screen.findByTestId("goal-lesson-practice-retry-g-1");
    expect(screen.getByTestId("goal-lesson-practice-unavailable-g-1").props.children).toBe(copy.unavailable);
    expect(textFromTree(view.toJSON())).not.toContain("service_unavailable");
    expect(screen.queryByText(SKILL.title)).toBeNull();

    fireEvent.press(retry);
    await screen.findByText(SKILL.title);
    expect(screen.getByTestId("lesson-practice-estimate-skill-1").props.children).toBe("100%");
    expect(mockGetGoalLessonContext.mock.calls).toEqual([["g-1"], ["g-1"]]);
    expect(screen.queryByTestId("goal-lesson-practice-retry-g-1")).toBeNull();
  });

  it("uses the generic unavailable message for error envelopes and rejected reads without leaking error text", async () => {
    mockGetGoalLessonContext
      .mockResolvedValueOnce({ status: "error", error: { code: "E_500", message: "private_sql_error" } })
      .mockRejectedValueOnce(new Error("private_network_error"));

    const view = renderCard();
    const retry = await screen.findByTestId("goal-lesson-practice-retry-g-1");
    expect(textFromTree(view.toJSON())).not.toContain("private_sql_error");

    fireEvent.press(retry);
    await screen.findByTestId("goal-lesson-practice-unavailable-g-1");
    expect(mockGetGoalLessonContext).toHaveBeenCalledTimes(2);
    expect(textFromTree(view.toJSON())).not.toContain("private_network_error");
  });

  it("ignores a late response after goalId changes", async () => {
    let finishFirst!: (value: unknown) => void;
    mockGetGoalLessonContext
      .mockReturnValueOnce(new Promise((resolvePromise) => { finishFirst = resolvePromise; }))
      .mockResolvedValueOnce(ok({ status: "no_lesson_data", skills: [] }));

    const { rerender } = renderCard("g-1");
    rerender(
      <LocaleProvider initialLocale="en">
        <LessonPracticeCard goalId="g-2" />
      </LocaleProvider>,
    );

    await screen.findByText(copy.empty);
    await act(async () => {
      finishFirst(ok({ status: "ready", skills: [SKILL] }));
    });
    expect(screen.queryByText(SKILL.title)).toBeNull();
    expect(screen.getByText(copy.empty)).toBeTruthy();
  });

  it.each(["ar", "de", "en", "es", "fr", "hi", "ja", "ko", "pt", "zh"])(
    "has all goalLessonPractice keys populated in %s",
    (locale) => {
      const messages = JSON.parse(
        readFileSync(resolve(__dirname, `../../../../web/messages/${locale}.json`), "utf8"),
      );
      for (const key of Object.keys(copy)) {
        expect(messages.goalLessonPractice[key]?.trim().length).toBeGreaterThan(0);
      }
    },
  );
});

describe("LessonPracticeCard placement on mobile IEP screens (AG2-10)", () => {
  it("renders under (not inside) measured goal progress on staff IepLivingCanonical without delaying measured figures", async () => {
    let resolveLesson!: (value: unknown) => void;
    mockGetGoalLessonContext.mockReturnValueOnce(
      new Promise((resolvePromise) => { resolveLesson = resolvePromise; }),
    );

    const view = render(
      <LocaleProvider initialLocale="en">
        <AppProvider>
          <IepLivingCanonical overview={STAFF_OVERVIEW} reload={jest.fn()} />
        </AppProvider>
      </LocaleProvider>,
    );

    // Measured figure renders immediately while lesson context is still pending.
    const measuredCard = screen.getByTestId("goal-measured-progress-g-1");
    expect(within(measuredCard).getByText("Read 90 wcpm on grade-level text.")).toBeTruthy();
    expect(within(measuredCard).getByText("6 observations over 8 weeks.")).toBeTruthy();
    expect(screen.queryByTestId("goal-lesson-practice-g-1")).toBeNull();

    await act(async () => {
      resolveLesson(ok({ status: "ready", skills: [SKILL] }));
    });

    const lessonCard = await screen.findByTestId("goal-lesson-practice-g-1");
    expect(within(lessonCard).getByText(copy.title)).toBeTruthy();
    expect(within(lessonCard).getByText("Read a number line")).toBeTruthy();
    // Lesson practice card must sit UNDER and NEVER inside the measured progress card.
    expect(within(measuredCard).queryByTestId("goal-lesson-practice-g-1")).toBeNull();
    expect(within(measuredCard).queryByText(copy.title)).toBeNull();
    const serialized = JSON.stringify(view.toJSON());
    expect(serialized.indexOf("goal-measured-progress-g-1")).toBeGreaterThan(-1);
    expect(serialized.indexOf("goal-lesson-practice-g-1")).toBeGreaterThan(
      serialized.indexOf("goal-measured-progress-g-1"),
    );
  });

  it("renders under (not inside) measured goal progress on parent ParentIepReviewCanonical for in-force plans", async () => {
    let resolveLesson!: (value: unknown) => void;
    mockGetGoalLessonContext.mockReturnValueOnce(
      new Promise((resolvePromise) => { resolveLesson = resolvePromise; }),
    );

    const view = render(
      <LocaleProvider initialLocale="en">
        <AppProvider>
          <ParentIepReviewCanonical
            learnerId="l-1"
            overview={FAMILY_OVERVIEW_IN_FORCE}
            reload={jest.fn()}
          />
        </AppProvider>
      </LocaleProvider>,
    );

    // Measured figure renders immediately while lesson context is still pending.
    const measuredBlock = screen.getByTestId("parent-goal-measured-g-1");
    expect(within(measuredBlock).getByText("Making steady progress toward the target.")).toBeTruthy();
    expect(screen.queryByTestId("goal-lesson-practice-g-1")).toBeNull();

    await act(async () => {
      resolveLesson(ok({ status: "ready", skills: [SKILL] }));
    });

    const lessonCard = await screen.findByTestId("goal-lesson-practice-g-1");
    expect(within(lessonCard).getByText(copy.title)).toBeTruthy();
    expect(within(lessonCard).getByText("Read a number line")).toBeTruthy();
    // Lesson practice card must sit UNDER and NEVER inside the measured progress block.
    expect(within(measuredBlock).queryByTestId("goal-lesson-practice-g-1")).toBeNull();
    expect(within(measuredBlock).queryByText(copy.title)).toBeNull();
    const serialized = JSON.stringify(view.toJSON());
    expect(serialized.indexOf("parent-goal-measured-g-1")).toBeGreaterThan(-1);
    expect(serialized.indexOf("goal-lesson-practice-g-1")).toBeGreaterThan(
      serialized.indexOf("parent-goal-measured-g-1"),
    );
  });

  it("does not request or render lesson practice context on a lapsed parent plan", async () => {
    render(
      <LocaleProvider initialLocale="en">
        <AppProvider>
          <ParentIepReviewCanonical
            learnerId="l-1"
            overview={{ ...FAMILY_OVERVIEW_IN_FORCE, planStatus: "lapsed" }}
            reload={jest.fn()}
          />
        </AppProvider>
      </LocaleProvider>,
    );

    await act(async () => {});
    expect(mockGetGoalLessonContext).not.toHaveBeenCalled();
    expect(screen.queryByTestId("goal-lesson-practice-g-1")).toBeNull();
  });
});

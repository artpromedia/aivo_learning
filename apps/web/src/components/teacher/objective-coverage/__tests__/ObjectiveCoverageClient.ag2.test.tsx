// @vitest-environment jsdom
/**
 * AG2 (I2) — Teacher Objective Coverage screen tests:
 *   - By-class counts-only view (default, projector-safe: no student rows or delivery bands)
 *   - By-student matrix with taught, building_toward, practice_only, not_started
 *   - DV10 learning evidence (secure / developing / insufficient_evidence) rendered only when present
 *   - Privacy invariant: deliveryBand appears ONLY on a child's own building_toward cell
 *   - No-objective honest empty state and all 10 locales
 */
import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, WEB_LOCALES, type IntlRender } from "@/test/render-with-intl";

const listClasses = vi.fn();
vi.mock("@/lib/api/learning-experience/classroom", () => ({
  listTeacherClasses: (...a: unknown[]) => listClasses(...a),
}));

const getCoverage = vi.fn();
vi.mock("@/lib/api/objective-coverage", async (original) => ({
  ...(await original<typeof import("@/lib/api/objective-coverage")>()),
  getClassroomObjectiveCoverage: (...a: unknown[]) => getCoverage(...a),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

import { parseObjectiveCoverage, visibleDeliveryBand } from "@/lib/api/objective-coverage";
import { ObjectiveCoverageClient } from "../ObjectiveCoverageClient";

let view: IntlRender | null = null;

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
  });
};

function sampleWire(includeStudents: boolean) {
  return {
    classroomId: "cls-4a",
    subject: "math",
    week: { start: "2026-12-01", end: "2026-12-07", timezone: "America/Chicago" },
    objectiveSource: "weekly_plan",
    reason: null,
    objectives: [
      {
        objectiveKey: "plan:obj-1",
        objectiveId: "obj-1",
        text: "Compare fractions with unlike denominators",
        mappingStatus: "confirmed",
        steering: true,
        counts: { taught: 1, building_toward: 1, practice_only: 1, not_started: 1 },
      },
    ],
    studentRowsVisible: includeStudents,
    students: includeStudents
      ? [
          {
            learnerId: "L-1",
            displayName: "Maya Patel",
            cells: [
              {
                objectiveKey: "plan:obj-1",
                state: "taught",
                // Even if an upstream payload leaked deliveryBand on taught, parser + UI must hide it!
                deliveryBand: "grade_4",
                inProgress: false,
                lastSessionAt: "2026-12-03T15:00:00.000Z",
                learning: { gradedAttempts: 5, independentCorrect: 4, learningStatus: "secure" },
              },
            ],
          },
          {
            learnerId: "L-2",
            displayName: "Leo Grant",
            cells: [
              {
                objectiveKey: "plan:obj-1",
                state: "building_toward",
                deliveryBand: "grade_2",
                inProgress: true,
                lastSessionAt: "2026-12-03T16:00:00.000Z",
                learning: { gradedAttempts: 4, independentCorrect: 2, learningStatus: "developing" },
              },
            ],
          },
          {
            learnerId: "L-3",
            displayName: "Samira Okafor",
            cells: [
              {
                objectiveKey: "plan:obj-1",
                state: "practice_only",
                deliveryBand: "grade_3",
                inProgress: false,
                lastSessionAt: "2026-12-02T14:00:00.000Z",
                // No learning evidence recorded -> must omit learning badge
              },
            ],
          },
          {
            learnerId: "L-4",
            displayName: "Noah Kim",
            cells: [
              {
                objectiveKey: "plan:obj-1",
                state: "not_started",
                deliveryBand: "grade_4",
                inProgress: false,
                lastSessionAt: null,
              },
            ],
          },
        ]
      : null,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  listClasses.mockResolvedValue({
    status: "success",
    data: {
      contract: "classroom/v1",
      classes: [
        {
          classroomId: "cls-4a",
          name: "Room 204 Math",
          subject: "math",
          gradeLevel: "4",
          role: "lead",
          rosterCount: 4,
          liveSessionId: null,
        },
      ],
    },
  });
  getCoverage.mockImplementation(async (q: { includeStudents?: boolean }) => ({
    status: "success",
    data: parseObjectiveCoverage(sampleWire(Boolean(q.includeStudents))),
  }));
});

afterEach(() => {
  view?.unmount();
  view = null;
});

describe("AG2 ObjectiveCoverage privacy and parser", () => {
  it("drops deliveryBand on every state except building_toward", () => {
    const parsed = parseObjectiveCoverage(sampleWire(true))!;
    const cells = parsed.students!.map((s) => s.cells[0]!);
    expect(cells[0]!.state).toBe("taught");
    expect(cells[0]!.deliveryBand).toBeNull();
    expect(visibleDeliveryBand({ state: "taught", deliveryBand: "grade_4" })).toBeNull();

    expect(cells[1]!.state).toBe("building_toward");
    expect(cells[1]!.deliveryBand).toBe("grade_2");
    expect(visibleDeliveryBand(cells[1]!)).toBe("grade_2");

    expect(cells[2]!.state).toBe("practice_only");
    expect(cells[2]!.deliveryBand).toBeNull();

    expect(cells[3]!.state).toBe("not_started");
    expect(cells[3]!.deliveryBand).toBeNull();
  });
});

describe("AG2 ObjectiveCoverageClient", () => {
  it("opens in By-class counts-only view and reveals per-student matrix with privacy rules on toggle", async () => {
    view = await renderWithIntl(<ObjectiveCoverageClient />);
    await flush();
    await flush();

    // Default call is counts-only (includeStudents: false)
    expect(getCoverage).toHaveBeenCalledWith(
      expect.objectContaining({ classroomId: "cls-4a", subject: "math", includeStudents: false }),
    );
    expect(document.body.querySelector('[data-testid="coverage-class-summary"]')).not.toBeNull();
    expect(document.body.querySelector('[data-testid="coverage-student-matrix"]')).toBeNull();
    // No student names or delivery bands on class view
    expect(document.body.textContent).not.toContain("Maya Patel");
    expect(document.body.textContent).not.toContain("grade_2");
    expect(document.body.textContent).toContain("Compare fractions with unlike denominators");

    // Switch to By student
    const byStudentBtn = document.body.querySelector('[data-testid="coverage-view-students"]') as HTMLButtonElement;
    await act(async () => byStudentBtn.click());
    await flush();
    await flush();

    expect(getCoverage).toHaveBeenLastCalledWith(
      expect.objectContaining({ classroomId: "cls-4a", subject: "math", includeStudents: true }),
    );
    expect(document.body.querySelector('[data-testid="coverage-student-matrix"]')).not.toBeNull();

    // Privacy invariant: deliveryBand appears ONLY on Leo's building_toward cell
    expect(document.body.querySelector('[data-testid="delivery-band-L-1-plan:obj-1"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="delivery-band-L-2-plan:obj-1"]')?.textContent).toContain("grade_2");
    expect(document.body.querySelector('[data-testid="delivery-band-L-3-plan:obj-1"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="delivery-band-L-4-plan:obj-1"]')).toBeNull();

    // DV10 learning evidence shown when present, omitted when absent
    const mayaLearning = document.body.querySelector('[data-testid="learning-L-1-plan:obj-1"]');
    expect(mayaLearning?.textContent).toContain("Secure");
    expect(mayaLearning?.textContent).toContain("4 of 5 independent");

    const leoLearning = document.body.querySelector('[data-testid="learning-L-2-plan:obj-1"]');
    expect(leoLearning?.textContent).toContain("Developing");
    expect(leoLearning?.textContent).toContain("2 of 4 independent");

    expect(document.body.querySelector('[data-testid="learning-L-3-plan:obj-1"]')).toBeNull();
    expect(document.body.querySelector('[data-testid="learning-L-4-plan:obj-1"]')).toBeNull();
    expect(view.intlErrors).toEqual([]);
  });

  it("renders honest empty state when no class objective is scheduled this week", async () => {
    getCoverage.mockResolvedValue({
      status: "success",
      data: parseObjectiveCoverage({
        classroomId: "cls-4a",
        subject: "math",
        week: { start: "2026-12-01", end: "2026-12-07", timezone: "America/Chicago" },
        objectiveSource: null,
        reason: "no_class_objective_this_week",
        objectives: [],
        studentRowsVisible: false,
        students: null,
      }),
    });

    view = await renderWithIntl(<ObjectiveCoverageClient />);
    await flush();
    await flush();

    expect(document.body.textContent).toContain("No class objective scheduled for this week");
    expect(view.intlErrors).toEqual([]);
  });

  it.each(WEB_LOCALES)("renders with zero missing translation keys in %s", async (locale) => {
    view = await renderWithIntl(<ObjectiveCoverageClient />, { locale });
    await flush();
    await flush();
    expect(view.intlErrors).toEqual([]);
  });
});

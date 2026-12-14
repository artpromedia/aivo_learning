import * as React from "react";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { render } from "@testing-library/react-native";
import type { ClientLesson, ClientStep, RenderProfile } from "@aivo/lesson-shell/client";

let mockProfile = {
  scanning: false,
  audioFirst: false,
  scanDelayMs: 60_000,
  aacInputMethod: "direct" as "direct" | "switch_1" | "switch_2" | "eye_gaze" | "head_pointer",
  dwellMs: 0,
};

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => mockProfile,
}));

jest.mock("@mobile/speak", () => ({
  speak: jest.fn(),
  stopSpeaking: jest.fn(),
}));

import { SwitchScanProvider } from "@mobile/components/SwitchScan";
import { StepActivity, type StepActivityProps } from "@mobile/components/lessonShell";
import { tutor } from "./band-native-test-utils";
import {
  measureMobileRenderMatrixCell,
  type MobileTreeNode,
} from "../../../scripts/render-matrix/measure";

const REPO_ROOT = path.resolve(__dirname, "../../../../..");
const REALIZE_SCRIPT = path.join(
  REPO_ROOT,
  "apps/mobile/scripts/render-matrix/realize-fixtures.mjs",
);

describe("D13-R3: mobile render-matrix runner and measurement rules", () => {
  afterEach(() => {
    mockProfile = {
      scanning: false,
      audioFirst: false,
      scanDelayMs: 60_000,
      aacInputMethod: "direct",
      dwellMs: 0,
    };
  });

  it("realizes all 27 (template, accessClass) pairs from generated-activity-contract.json with zero problems", () => {
    const raw = execFileSync(process.execPath, [REALIZE_SCRIPT], {
      cwd: REPO_ROOT,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    const bundle = JSON.parse(raw) as {
      activities: Array<{ key: string; template: string; accessClass: string; carrier: string }>;
      problems: string[];
    };
    const contract = JSON.parse(
      readFileSync(
        path.join(REPO_ROOT, "packages/lesson-shell/fixtures/generated-activity-contract.json"),
        "utf8",
      ),
    ) as { templates: Array<{ tag: string }> };

    expect(bundle.problems).toEqual([]);
    expect(bundle.activities.length).toBe(27);
    for (const tmpl of contract.templates) {
      expect(
        bundle.activities.some(
          (a) => a.template === tmpl.tag && a.accessClass === "standard",
        ),
      ).toBe(true);
    }
  });

  it("catches renders, target-size, reachable-control (switch & eye-gaze), dwell-area, and overflow failures", () => {
    const base = {
      surface: "studio" as const,
      template: "choose-answer@1",
      carrier: "choice",
      accessClass: "standard",
      presentationId: "standard",
      inputMethod: "touch",
      registerId: "prek2",
      viewportId: "phone-390",
      viewportWidth: 390,
      noHorizontalScroll: true,
      floorPx: 72,
    };

    // 1. Blank / unmounted cell -> renders + reachable-control
    const blankRes = measureMobileRenderMatrixCell({ ...base, tree: null });
    expect(blankRes.failures.map((f) => f.rule)).toContain("renders");
    expect(blankRes.failures.map((f) => f.rule)).toContain("reachable-control");

    // 2. Fallback / unsupported / changed surfaces -> renders
    const fallbackTree: MobileTreeNode = {
      type: "View",
      props: { testID: "lesson-activity-fallback" },
      children: ["fallback"],
    };
    expect(
      measureMobileRenderMatrixCell({ ...base, tree: fallbackTree }).failures.map((f) => f.rule),
    ).toContain("renders");

    // 3. Control under 72px floor -> target-size
    const smallControlTree: MobileTreeNode = {
      type: "View",
      props: { testID: "generated-studio-workspace-native" },
      children: [
        {
          type: "View",
          props: {
            accessibilityRole: "button",
            accessibilityLabel: "Option A",
            onPress: () => {},
            style: { minHeight: 44, minWidth: 100 },
          },
          children: ["Option A"],
        },
      ],
    };
    const smallRes = measureMobileRenderMatrixCell({ ...base, tree: smallControlTree });
    expect(smallRes.failures).toEqual([
      expect.objectContaining({ rule: "target-size" }),
    ]);
    expect(smallRes.smallestSidePx).toBe(44);

    // 4. Switch cell with 0 registered scan targets -> reachable-control (detail: switch)
    const switchRes = measureMobileRenderMatrixCell({
      ...base,
      presentationId: "switch-scanning",
      inputMethod: "switch_1",
      floorPx: 64,
      scanTargetsCount: 0,
      tree: {
        type: "View",
        props: { testID: "generated-studio-workspace-native" },
        children: [
          {
            type: "View",
            props: {
              accessibilityRole: "button",
              accessibilityLabel: "Choice 1",
              onPress: () => {},
              style: { minHeight: 64, minWidth: 120 },
            },
            children: ["Choice 1"],
          },
        ],
      },
    });
    expect(switchRes.failures).toEqual([
      expect.objectContaining({ rule: "reachable-control", detail: "switch" }),
    ]);

    // 5. Eye-gaze cell with 0 dwell handlers -> reachable-control (detail: eye-gaze)
    const noDwellRes = measureMobileRenderMatrixCell({
      ...base,
      presentationId: "eye-gaze",
      inputMethod: "eye_gaze",
      floorPx: 64,
      tree: {
        type: "View",
        props: { testID: "generated-studio-workspace-native" },
        children: [
          {
            type: "View",
            props: {
              accessibilityRole: "button",
              accessibilityLabel: "Choice 1",
              onPress: () => {},
              style: { minHeight: 64, minWidth: 120 },
            },
            children: ["Choice 1"],
          },
        ],
      },
    });
    expect(noDwellRes.failures).toEqual([
      expect.objectContaining({ rule: "reachable-control", detail: "eye-gaze" }),
    ]);
    expect(noDwellRes.dwellReachable).toBe(0);

    // 6. Eye-gaze sub-floor dwell-area smaller than visible control -> target-size (detail: dwell-area)
    const narrowDwellRes = measureMobileRenderMatrixCell({
      ...base,
      presentationId: "eye-gaze",
      inputMethod: "eye_gaze",
      floorPx: 64,
      dwellAreas: [{ index: 0, width: 24, height: 24 }],
      tree: {
        type: "View",
        props: { testID: "generated-studio-workspace-native" },
        children: [
          {
            type: "View",
            props: {
              accessibilityRole: "button",
              accessibilityLabel: "Choice 1",
              onPress: () => {},
              style: { minHeight: 72, minWidth: 120 },
            },
            children: ["Choice 1"],
          },
        ],
      },
    });
    expect(narrowDwellRes.failures).toEqual([
      expect.objectContaining({ rule: "target-size", detail: "dwell-area" }),
    ]);
    expect(narrowDwellRes.smallestDwellSidePx).toBe(24);

    // 7. Horizontal overflow past 390px viewport -> no-horizontal-scroll
    const overflowRes = measureMobileRenderMatrixCell({
      ...base,
      floorPx: 64,
      tree: {
        type: "View",
        props: { testID: "generated-studio-workspace-native", style: { width: 460 } },
        children: [
          {
            type: "View",
            props: {
              accessibilityRole: "button",
              accessibilityLabel: "Choice 1",
              onPress: () => {},
              style: { minHeight: 64, minWidth: 120 },
            },
            children: ["Choice 1"],
          },
        ],
      },
    });
    expect(overflowRes.failures).toEqual([
      expect.objectContaining({ rule: "no-horizontal-scroll" }),
    ]);
  });

  it("D13-R3-1: reports unmeasured widths as not measured (never 0 or failure) and lists controls declaring height under the floor separately", () => {
    const base = {
      surface: "studio" as const,
      template: "put-in-order@1",
      carrier: "order",
      accessClass: "standard",
      presentationId: "standard",
      inputMethod: "touch",
      registerId: "prek2",
      viewportId: "phone-390",
      viewportWidth: 390,
      noHorizontalScroll: true,
      floorPx: 72,
    };

    // Row chip with minHeight: 72 and NO explicit width/minWidth: width cannot be known
    // without layout, so it must be reported as "not measured" and MUST NOT fail target-size.
    const rowWithCompliantHeight: MobileTreeNode = {
      type: "View",
      props: { testID: "generated-studio-workspace-native", style: { flexDirection: "row" } },
      children: [
        {
          type: "View",
          props: {
            testID: "chip-ok",
            accessibilityRole: "button",
            accessibilityLabel: "First",
            onPress: () => {},
            style: { minHeight: 72, paddingHorizontal: 14 },
          },
          children: ["First"],
        },
      ],
    };
    const okRes = measureMobileRenderMatrixCell({ ...base, tree: rowWithCompliantHeight });
    expect(okRes.failures).toEqual([]);
    expect(okRes.smallestSidePx).toBe(72);
    expect(okRes.unmeasuredControls).toEqual([
      { label: "First", testID: "chip-ok", width: "not measured", height: 72 },
    ]);
    expect(okRes.declaredHeightUnderFloor).toEqual([]);

    // Row with one 44pt chip (unmeasured width) and one control with neither width nor height declared:
    // only the 44pt chip fails target-size (via declaredHeightUnderFloor), never reporting "0 by 44" or "0 by 0".
    const mixedRow: MobileTreeNode = {
      type: "View",
      props: { testID: "generated-studio-workspace-native", style: { flexDirection: "row" } },
      children: [
        {
          type: "View",
          props: {
            testID: "chip-44",
            accessibilityRole: "button",
            accessibilityLabel: "Get a hint",
            onPress: () => {},
            style: { minHeight: 44, paddingHorizontal: 12 },
          },
          children: ["Get a hint"],
        },
        {
          type: "View",
          props: {
            testID: "chip-unmeasured",
            accessibilityRole: "button",
            accessibilityLabel: "Highlight words",
            onPress: () => {},
            style: { paddingHorizontal: 8 },
          },
          children: ["Highlight words"],
        },
      ],
    };
    const mixedRes = measureMobileRenderMatrixCell({ ...base, tree: mixedRow });
    expect(mixedRes.failures).toHaveLength(1);
    expect(mixedRes.failures[0]!.rule).toBe("target-size");
    expect(mixedRes.failures[0]!.message).not.toContain("0 by ");
    expect(mixedRes.failures[0]!.message).toContain("44 px");
    expect(mixedRes.failures[0]!.message).toContain("Get a hint");
    expect(mixedRes.smallestSidePx).toBe(44);
    expect(mixedRes.declaredHeightUnderFloor).toEqual([
      { label: "Get a hint", testID: "chip-44", height: 44, floorPx: 72 },
    ]);
    expect(mixedRes.unmeasuredControls).toEqual([
      { label: "Get a hint", testID: "chip-44", width: "not measured", height: 44 },
      { label: "Highlight words", testID: "chip-unmeasured", width: "not measured", height: "not measured" },
    ]);
  });

  it("renders a real realized contract fixture step on mobile StepActivity and records valid judge fields", () => {
    const raw = execFileSync(process.execPath, [REALIZE_SCRIPT], {
      cwd: REPO_ROOT,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });
    const bundle = JSON.parse(raw) as {
      baseRenderProfile: RenderProfile;
      activities: Array<{
        key: string;
        template: string;
        accessClass: string;
        carrier: string;
        step: ClientStep;
        lesson: ClientLesson;
      }>;
    };
    const sample = bundle.activities.find(
      (a) => a.template === "choose-answer@1" && a.accessClass === "standard",
    )!;
    expect(sample).toBeTruthy();

    mockProfile = {
      scanning: true,
      audioFirst: false,
      scanDelayMs: 60_000,
      aacInputMethod: "switch_1",
      dwellMs: 0,
    };

    const view = render(
      <SwitchScanProvider>
        <StepActivity
          {...({
            step: sample.step,
            lesson: sample.lesson,
            learnerAgeBand: "g35",
            renderProfile: { ...bundle.baseRenderProfile, switchScan: true },
            tutor,
            phase: "practice",
            awaitingNext: false,
            onAnswer: jest.fn(async () => null),
            onNext: jest.fn(),
            onExit: jest.fn(),
            onVoiceUnsupported: jest.fn(),
            online: true,
            responseMethod: "switch",
            generatedTask: {
              planVersion: 1,
              revision: 0,
              saveDraft: jest.fn(async () => ({ kind: "saved" as const, revision: 1 })),
            },
          } as unknown as StepActivityProps)}
        />
      </SwitchScanProvider>,
    );

    const scanTargetsCount = view.queryByTestId("switch-scan-bar") ? 1 : 0;
    const cell = measureMobileRenderMatrixCell({
      tree: view.toJSON() as MobileTreeNode,
      surface: "studio",
      template: sample.template,
      carrier: sample.carrier,
      accessClass: sample.accessClass,
      presentationId: "switch-scanning",
      inputMethod: "switch_1",
      registerId: "g35",
      viewportId: "phone-390",
      viewportWidth: 390,
      noHorizontalScroll: true,
      floorPx: 64,
      scanTargetsCount,
    });

    expect(cell.surface).toBe("studio");
    expect(cell.template).toBe("choose-answer@1");
    expect(cell.controls).toBeGreaterThan(0);
    expect(cell.failures.some((f) => f.rule === "renders")).toBe(false);
    expect(cell.failures.some((f) => f.rule === "reachable-control")).toBe(false);
    view.unmount();
  });
});

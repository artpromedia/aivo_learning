import * as React from "react";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import * as RN from "react-native";
import { render } from "@testing-library/react-native";
import type { ClientLesson, ClientStep, RenderProfile, ResponseMethod } from "@aivo/lesson-shell/client";

let mockProfile = {
  scanning: false,
  audioFirst: false,
  scanDelayMs: 60_000,
  aacInputMethod: "direct" as "direct" | "switch_1" | "switch_2" | "eye_gaze" | "head_pointer",
  dwellMs: 0,
};

let currentViewport = { width: 390, height: 844, scale: 2, fontScale: 1 };

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => mockProfile,
}));

jest.mock("@mobile/speak", () => ({
  speak: jest.fn(),
  stopSpeaking: jest.fn(),
}));

import { SwitchScanProvider } from "@mobile/components/SwitchScan";
import { StepActivity, type StepActivityProps } from "@mobile/components/lessonShell";
import { tutor } from "../../src/__tests__/components/band-native-test-utils";
import {
  measureMobileRenderMatrixCell,
  type MobileRenderMatrixCellResult,
  type MobileTreeNode,
} from "./measure";

interface HarnessPresentation {
  id: string;
  accessClasses: string[];
  inputMethod: string;
  responseMethod: ResponseMethod;
  dwellMs?: number;
  confirmBeforeSubmit?: boolean;
  minTargetPx: number | null;
  render: Partial<RenderProfile>;
}

interface HarnessMatrix {
  d11MinTargetPx: number;
  registers: { id: "prek2" | "g35" | "g68" | "g912"; floorPx: number }[];
  viewports: { id: string; width: number; height: number; noHorizontalScroll: boolean }[];
  surfaces: { id: "studio" | "work" }[];
  presentations: HarnessPresentation[];
  harness: { scanDelayMs: number; dwellMs: number };
}

interface RealizedActivity {
  key: string;
  template: string;
  accessClass: string;
  carrier: string;
  source: string;
  step: ClientStep;
  lesson: ClientLesson;
}

interface FixtureBundle {
  matrix: HarnessMatrix;
  baseRenderProfile: RenderProfile;
  activities: RealizedActivity[];
  problems: string[];
}

const REPO_ROOT = path.resolve(__dirname, "../../../..");
const REALIZE_SCRIPT = path.join(__dirname, "realize-fixtures.mjs");

function loadFixtures(): FixtureBundle {
  const prebuilt = process.env.RENDER_MATRIX_FIXTURES;
  if (prebuilt) {
    return JSON.parse(readFileSync(prebuilt, "utf8")) as FixtureBundle;
  }
  const raw = execFileSync(process.execPath, [REALIZE_SCRIPT], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(raw) as FixtureBundle;
}

function mapInputMethod(
  method: string,
): "direct" | "switch_1" | "switch_2" | "eye_gaze" | "head_pointer" {
  if (
    method === "switch_1" ||
    method === "switch_2" ||
    method === "eye_gaze" ||
    method === "head_pointer"
  ) {
    return method;
  }
  return "direct";
}

function hasTestId(node: unknown, targetId: string): boolean {
  if (Array.isArray(node)) return node.some((child) => hasTestId(child, targetId));
  if (!node || typeof node !== "object") return false;
  const rec = node as MobileTreeNode;
  if (rec.props?.testID === targetId) return true;
  return Array.isArray(rec.children) ? rec.children.some((child) => hasTestId(child, targetId)) : false;
}

function countRegisteredScanTargets(tree: MobileTreeNode | MobileTreeNode[] | null): number {
  const hasBar = hasTestId(tree, "switch-scan-bar") || hasTestId(tree, "switch-scan-bar-inline");
  if (!hasBar) return 0;
  return hasTestId(tree, "switch-scan-current") ? 1 : 0;
}

class CellErrorBoundary extends React.Component<
  { onError: (error: Error) => void; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: Error) {
    this.props.onError(error);
  }
  render() {
    return this.state.hasError ? <RN.View testID="cell-render-error" /> : this.props.children;
  }
}

describe("D13-R3: mobile render-matrix runner", () => {
  jest.setTimeout(10 * 60_000);

  let windowDimSpy: jest.SpyInstance;
  let dimsGetSpy: jest.SpyInstance;

  beforeAll(() => {
    windowDimSpy = jest.spyOn(RN, "useWindowDimensions").mockImplementation(() => currentViewport);
    const origGet = RN.Dimensions.get.bind(RN.Dimensions);
    dimsGetSpy = jest.spyOn(RN.Dimensions, "get").mockImplementation((dim) => {
      if (dim === "window" || dim === "screen") return currentViewport;
      return origGet(dim);
    });
  });

  afterAll(() => {
    windowDimSpy?.mockRestore();
    dimsGetSpy?.mockRestore();
  });

  it("measures every mobile cell from generated-activity-contract.json and writes judge-compatible results.json", () => {
    const bundle = loadFixtures();
    expect(bundle.problems).toEqual([]);
    expect(bundle.activities.length).toBeGreaterThan(0);

    const { matrix, baseRenderProfile, activities } = bundle;
    const cells: MobileRenderMatrixCellResult[] = [];
    const saveDraft = jest.fn(async () => ({ kind: "saved" as const, revision: 1 }));
    const onAnswer = jest.fn(async () => null);
    const onNext = jest.fn();
    const onExit = jest.fn();
    const onVoiceUnsupported = jest.fn();
    const onStuck = jest.fn(async () => null);

    const host = render(<RN.View testID="render-matrix-host" />);
    let cellSeq = 0;

    for (const viewport of matrix.viewports) {
      currentViewport = { width: viewport.width, height: viewport.height, scale: 2, fontScale: 1 };
      for (const surface of matrix.surfaces) {
        for (const presentation of matrix.presentations) {
          const mappedMethod = mapInputMethod(presentation.inputMethod);
          const isSwitch = mappedMethod === "switch_1" || mappedMethod === "switch_2";
          const isEyeGaze = mappedMethod === "eye_gaze";
          const renderProfile: RenderProfile = {
            ...baseRenderProfile,
            ...presentation.render,
          };
          const dwellMs = isEyeGaze ? matrix.harness.dwellMs : 0;
          const reducedMotion = Boolean(
            renderProfile.reducedMotion || renderProfile.lowStimulation,
          );

          mockProfile = {
            scanning: isSwitch || Boolean(renderProfile.switchScan),
            audioFirst: Boolean(renderProfile.readAloudAuto),
            scanDelayMs: 60_000,
            aacInputMethod: mappedMethod,
            dwellMs,
          };

          for (const activity of activities) {
            if (!presentation.accessClasses.includes(activity.accessClass)) continue;
            const step =
              surface.id === "work"
                ? ({ ...activity.step, studioTask: undefined } as ClientStep)
                : activity.step;

            for (const register of matrix.registers) {
              cellSeq += 1;
              const floorPx = Math.max(
                register.floorPx,
                matrix.d11MinTargetPx,
                presentation.minTargetPx ?? 0,
              );

              const stepProps: StepActivityProps = {
                step,
                lesson: activity.lesson as unknown as StepActivityProps["lesson"],
                learnerAgeBand: register.id,
                renderProfile,
                tutor,
                phase: "practice",
                awaitingNext: false,
                onAnswer,
                onStuck,
                onNext,
                onExit,
                onVoiceUnsupported,
                online: true,
                responseMethod: presentation.responseMethod,
                reducedMotion,
                confirmBeforeSubmit: Boolean(presentation.confirmBeforeSubmit),
                dwellMs,
                generatedTask: {
                  planVersion: 1,
                  work: undefined,
                  revision: 0,
                  saveDraft,
                },
              } as StepActivityProps;

              let renderError: Error | null = null;
              try {
                host.rerender(
                  <RN.View testID="render-matrix-host">
                    <CellErrorBoundary
                      key={`cell-${cellSeq}`}
                      onError={(err) => { renderError = err; }}
                    >
                      <SwitchScanProvider key={`scan-${cellSeq}`}>
                        <StepActivity key={`step-${cellSeq}`} {...stepProps} />
                      </SwitchScanProvider>
                    </CellErrorBoundary>
                  </RN.View>,
                );
              } catch (err) {
                if (!renderError) {
                  renderError = err instanceof Error ? err : new Error(String(err));
                }
              }

              if (renderError) {
                const msg = renderError.message.slice(0, 200);
                cells.push({
                  surface: surface.id,
                  template: activity.template,
                  carrier: activity.carrier,
                  accessClass: activity.accessClass,
                  presentation: presentation.id,
                  register: register.id,
                  viewport: viewport.id,
                  floorPx,
                  controls: 0,
                  smallestSidePx: null,
                  declaredHeightUnderFloor: [],
                  declaredWidthUnderFloor: [],
                  unmeasuredControls: [],
                  failures: [
                    { rule: "renders", message: `render threw: ${msg}` },
                    { rule: "reachable-control", message: "no enabled control is visible in the activity" },
                  ],
                });
                continue;
              }

              const tree = host.toJSON() as MobileTreeNode | MobileTreeNode[] | null;
              const scanTargetsCount = isSwitch ? countRegisteredScanTargets(tree) : undefined;

              const measured = measureMobileRenderMatrixCell({
                tree,
                surface: surface.id,
                template: activity.template,
                carrier: activity.carrier,
                accessClass: activity.accessClass,
                presentationId: presentation.id,
                inputMethod: presentation.inputMethod,
                registerId: register.id,
                viewportId: viewport.id,
                viewportWidth: viewport.width,
                noHorizontalScroll: viewport.noHorizontalScroll,
                floorPx,
                scanTargetsCount,
              });

              cells.push(measured);
            }
          }
        }
      }
    }

    host.rerender(<RN.View testID="render-matrix-done" />);

    const outPath =
      process.env.RENDER_MATRIX_OUT ??
      path.join(os.tmpdir(), "aivo-mobile-render-matrix-results.json");
    mkdirSync(path.dirname(outPath), { recursive: true });
    writeFileSync(
      outPath,
      JSON.stringify({ schemaVersion: 1, tier: "mobile", cells }, null, 2),
      "utf8",
    );

    expect(cells.length).toBe(1472);
  });
});

import * as React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import {
  ACTIVITY_TEMPLATES,
  ACTIVITY_TEMPLATES_V2,
  activityTemplateTag,
  slotToV2Beat,
  type ClientStep,
} from "@aivo/lesson-shell/client";
import { detectClientCapabilities } from "@/lib/lesson-shell/clientCapabilities";

let mockProfile = {
  scanning: true,
  audioFirst: false,
  scanDelayMs: 60_000,
  aacInputMethod: "switch_1" as "direct" | "switch_1" | "switch_2" | "eye_gaze" | "head_pointer",
  dwellMs: 600,
};

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => mockProfile,
}));

jest.mock("@mobile/speak", () => ({
  speak: jest.fn(),
  stopSpeaking: jest.fn(),
}));

import { SwitchScanProvider } from "@mobile/components/SwitchScan";
import { StagePhaseTrackNative } from "@mobile/components/learner-stage/StagePhaseTrack.native";
import { StepActivity, type StepActivityProps } from "@mobile/components/lessonShell";
import {
  NATIVE_V2_TEMPLATE_RENDERERS,
  missingNativeV2Templates,
  PlaceOnLineNative,
  HighlightInPassageNative,
  FindOnMapNative,
  EchoRhythmNative,
  RunTheStepsNative,
  FixTheBugNative,
  TestAndImproveNative,
  ShareOutNative,
  SplitIntoPartsNative,
  V2PlacementCarrierAdapter,
} from "@mobile/components/lessonShellV2Templates";
import { Text } from "react-native";
import { tutor } from "./band-native-test-utils";

function makeV2Step(overrides: Partial<ClientStep>): ClientStep {
  return {
    id: "s5",
    kind: "manipulate",
    prompt: "Complete the V2 activity.",
    objectiveRole: "target",
    ...overrides,
  } as ClientStep;
}

function baseProps(step: ClientStep, overrides: Partial<StepActivityProps> = {}): StepActivityProps {
  const saveDraft = jest.fn(async () => ({ kind: "saved" as const, revision: 2 }));
  return {
    step,
    lesson: { id: "lesson-v2", steps: [step] } as unknown as StepActivityProps["lesson"],
    renderProfile: null,
    tutor,
    phase: "practice",
    awaitingNext: false,
    onAnswer: jest.fn(async () => ({ status: "accepted" })),
    onNext: jest.fn(),
    onExit: jest.fn(),
    onVoiceUnsupported: jest.fn(),
    generatedTask: { planVersion: 2, revision: 1, saveDraft },
    ...overrides,
  } as StepActivityProps;
}

describe("D7 mobile V2 template coverage and capability declaration", () => {
  it("has a native renderer for every template the V2 planner can serve (15 new @1, 5 @2, 11 V1 @1)", () => {
    const v2Enabled = ACTIVITY_TEMPLATES_V2.filter((t) => t.plannerEnabled);
    expect(v2Enabled.filter((t) => t.version === 1)).toHaveLength(15);
    expect(v2Enabled.filter((t) => t.version === 2)).toHaveLength(5);
    expect(ACTIVITY_TEMPLATES).toHaveLength(11);

    const expectedTags = [
      ...v2Enabled.map((t) => activityTemplateTag(t)),
      ...ACTIVITY_TEMPLATES.map((t) => activityTemplateTag(t)),
    ];
    expect(missingNativeV2Templates(NATIVE_V2_TEMPLATE_RENDERERS)).toEqual([]);
    for (const tag of expectedTags) {
      expect(NATIVE_V2_TEMPLATE_RENDERERS[tag]).toBeDefined();
    }
  });

  it("declares both V2 keys on React Native and fails coverage if a renderer is removed", () => {
    const originalProduct = navigator.product;
    Object.defineProperty(navigator, "product", { value: "ReactNative", configurable: true });
    try {
      const caps = detectClientCapabilities();
      expect(caps.learner_experience_v2).toBe(true);
      expect(caps.supported_activity_contract).toBe("v2");
    } finally {
      Object.defineProperty(navigator, "product", { value: originalProduct, configurable: true });
    }

    const withoutOne = { ...NATIVE_V2_TEMPLATE_RENDERERS };
    delete withoutOne["place-on-a-line@1"];
    expect(missingNativeV2Templates(withoutOne)).toContain("place-on-a-line@1");
  });
});

describe("D7 mobile new native V2 carrier widgets (keyed answer, switch scan, accessibility)", () => {
  const newWidgets = [
    {
      name: "place-on-a-line@1",
      renderWidget: (onChange: jest.Mock) => (
        <PlaceOnLineNative
          markers={[{ id: "m1", label: "Marker A" }]}
          ticks={[{ id: "t0", label: "0" }, { id: "t1", label: "1/2" }, { id: "t2", label: "1" }]}
          placements={{}}
          disabled={false}
          onChange={onChange}
        />
      ),
      pressTestId: "v2-line-m1-t1",
      expectedLabel: /Marker A.*1\/2/i,
    },
    {
      name: "highlight-in-passage@1",
      renderWidget: (onChange: jest.Mock) => (
        <HighlightInPassageNative
          phrases={[
            { id: "p0", label: "The river rises in spring." },
            { id: "p1", label: "Melting snow feeds the valley." },
          ]}
          selectedIds={[]}
          disabled={false}
          onChange={onChange}
        />
      ),
      pressTestId: "v2-highlight-p1",
      expectedLabel: /Melting snow feeds the valley/i,
    },
    {
      name: "find-on-map@1",
      renderWidget: (onChange: jest.Mock) => (
        <FindOnMapNative
          pins={[{ id: "pin1", label: "Library" }]}
          cells={[
            { id: "r0c0", label: "Row 1, Column 1 (North-West)" },
            { id: "r0c1", label: "Row 1, Column 2 (North-East)" },
          ]}
          placements={{}}
          disabled={false}
          onChange={onChange}
        />
      ),
      pressTestId: "v2-map-pin1-r0c1",
      expectedLabel: /Library.*Row 1, Column 2/i,
    },
    {
      name: "echo-the-rhythm@1",
      renderWidget: (onChange: jest.Mock) => (
        <EchoRhythmNative
          pads={[{ id: "clap", label: "Clap (circle)" }, { id: "tap", label: "Tap (triangle)" }]}
          sequence={[]}
          slots={2}
          disabled={false}
          onChange={onChange}
        />
      ),
      pressTestId: "v2-rhythm-pad-clap",
      expectedLabel: /Clap/i,
    },
    {
      name: "run-the-steps@1",
      renderWidget: (onChange: jest.Mock) => (
        <RunTheStepsNative
          blocks={[{ id: "b1", label: "Move right" }, { id: "b2", label: "Move up" }]}
          orderedIds={[]}
          disabled={false}
          onChange={onChange}
        />
      ),
      pressTestId: "v2-steps-block-b1",
      expectedLabel: /Move right/i,
    },
    {
      name: "fix-the-bug@1",
      renderWidget: (onChange: jest.Mock) => (
        <FixTheBugNative
          program={[{ id: "i0", label: "Step 1: Move left" }, { id: "i1", label: "Step 2: Move down" }]}
          replacements={[{ id: "r1", label: "Move right" }]}
          selectedIndex={0}
          replacementId={null}
          disabled={false}
          onChange={onChange}
        />
      ),
      pressTestId: "v2-bug-replace-r1",
      expectedLabel: /Move right/i,
    },
    {
      name: "test-and-improve@1",
      renderWidget: (onChange: jest.Mock) => (
        <TestAndImproveNative
          components={[{ id: "c1", label: "Wood brace (+2)" }]}
          mounts={[{ id: "mt1", label: "Center span" }]}
          fitted={{}}
          disabled={false}
          onChange={onChange}
        />
      ),
      pressTestId: "v2-test-fit-c1-mt1",
      expectedLabel: /Wood brace.*Center span/i,
    },
    {
      name: "share-out@1",
      renderWidget: (onChange: jest.Mock) => (
        <ShareOutNative
          units={[{ id: "u1", label: "Apple 1" }]}
          recipients={[{ id: "rec1", label: "Basket A" }, { id: "rec2", label: "Basket B" }]}
          assignments={{}}
          disabled={false}
          onChange={onChange}
        />
      ),
      pressTestId: "v2-share-u1-rec1",
      expectedLabel: /Apple 1.*Basket A/i,
    },
    {
      name: "split-into-parts@1",
      renderWidget: (onChange: jest.Mock) => (
        <SplitIntoPartsNative
          boundaries={[{ id: "cut1", label: "Cut 1 of 3" }, { id: "cut2", label: "Cut 2 of 3" }]}
          selectedCuts={[]}
          disabled={false}
          onChange={onChange}
        />
      ),
      pressTestId: "v2-split-cut1",
      expectedLabel: /Cut 1 of 3/i,
    },
  ];

  test.each(newWidgets)("$name renders with keyed answer, ScanTarget switch scanning, and VoiceOver/TalkBack labels", ({ renderWidget, pressTestId, expectedLabel }) => {
    const onChange = jest.fn();
    const view = render(
      <SwitchScanProvider>
        {renderWidget(onChange)}
      </SwitchScanProvider>,
    );
    const control = view.getByTestId(pressTestId);
    expect(control.props.accessibilityLabel).toMatch(expectedLabel);
    expect(control.props.accessibilityRole).toBeTruthy();
    fireEvent.press(control);
    expect(onChange).toHaveBeenCalledTimes(1);
    // SwitchScanProvider renders the scanning Next / Select bar when scanning is enabled
    expect(view.getByTestId("switch-scan-next")).toBeTruthy();
    expect(view.getByTestId("switch-scan-select")).toBeTruthy();
    // Activating the highlighted scan target triggers the widget's onChange via ScanTarget
    fireEvent.press(view.getByTestId("switch-scan-select"));
    expect(onChange.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});

describe("D7 mobile fix-the-bug@1 adapter keeps every placement the scene asks for", () => {
  const program = [{ label: "Move left" }, { label: "Move down" }, { label: "Move up" }];
  function fixTheBugStep(sources: { label: string }[]): ClientStep {
    return makeV2Step({
      activity: { template: { id: "fix-the-bug", version: 1 } },
      scene: { primitive: "manipulate", sources, zones: program },
    } as unknown as Partial<ClientStep>);
  }
  const emptyPart = { kind: "placement" as const, id: "p1", surfaceId: "s5:scene", operations: [] };

  it("places the single replacement block (the source) on the chosen instruction (a zone)", () => {
    const onChange = jest.fn();
    const view = render(
      <SwitchScanProvider>
        <V2PlacementCarrierAdapter step={fixTheBugStep([{ label: "Move right" }])} part={emptyPart}
          disabled={false} onChange={onChange} fallback={<Text testID="fallback-picks">picks</Text>} />
      </SwitchScanProvider>,
    );
    expect(view.queryByTestId("fallback-picks")).toBeNull();
    // Instructions are the program steps; the block is the replacement. No instruction is preselected.
    for (const [index, line] of program.entries()) {
      const chip = view.getByTestId(`v2-bug-line-zone:${index}`);
      expect(chip.props.accessibilityLabel).toBe(line.label);
      expect(chip.props.accessibilityState.checked).toBe(false);
    }
    expect(view.getByTestId("v2-bug-replace-source:0").props.accessibilityLabel).toBe("Move right");
    fireEvent.press(view.getByTestId("v2-bug-line-zone:1"));
    expect(onChange).toHaveBeenCalledWith({
      ...emptyPart,
      operations: [{ kind: "place", objectId: "source:0", targetId: "zone:1" }],
    });
  });

  it("shows the placed instruction as selected", () => {
    const view = render(
      <SwitchScanProvider>
        <V2PlacementCarrierAdapter step={fixTheBugStep([{ label: "Move right" }])}
          part={{ ...emptyPart, operations: [{ kind: "place", objectId: "source:0", targetId: "zone:2" }] }}
          disabled={false} onChange={jest.fn()} />
      </SwitchScanProvider>,
    );
    expect(view.getByTestId("v2-bug-line-zone:2").props.accessibilityState.checked).toBe(true);
    expect(view.getByTestId("v2-bug-line-zone:0").props.accessibilityState.checked).toBe(false);
  });

  it("falls back to the per-item picks for a scene with more than one source", () => {
    const view = render(
      <SwitchScanProvider>
        <V2PlacementCarrierAdapter step={fixTheBugStep([{ label: "Move right" }, { label: "Turn" }])} part={emptyPart}
          disabled={false} onChange={jest.fn()} fallback={<Text testID="fallback-picks">picks</Text>} />
      </SwitchScanProvider>,
    );
    expect(view.getByTestId("fallback-picks")).toBeTruthy();
    expect(view.queryByTestId("v2-widget-fix-the-bug")).toBeNull();
  });
});

describe("D7 mobile V2 six-beat chrome, Muse s7 unscored, and V1 unchanged", () => {
  it("renders six beats from server slotToV2Beat for V2 and names extra as Practice", () => {
    const view = render(
      <StagePhaseTrackNative stageIndex={4} experienceVersion="v2" slotId="s6" theme="light" />,
    );
    expect(view.getByTestId("stage-beat-track-v2")).toBeTruthy();
    expect(slotToV2Beat("s6")).toBe("extra");
    expect(view.getByTestId("stage-beat-start")).toBeTruthy();
    expect(view.getByTestId("stage-beat-watch")).toBeTruthy();
    expect(view.getByTestId("stage-beat-together")).toBeTruthy();
    expect(view.getByTestId("stage-beat-my_turn")).toBeTruthy();
    expect(view.getByTestId("stage-beat-extra")).toBeTruthy();
    expect(view.getByTestId("stage-beat-show")).toBeTruthy();
    expect(view.getByText("Practice")).toBeTruthy();
    expect(view.queryByText("Extra")).toBeNull();
  });

  it("renders Muse s7 (make-and-describe@1) as unscored with no score indicator", async () => {
    const step = makeV2Step({
      id: "s7",
      kind: "ink",
      prompt: "Create your pattern and describe what you notice.",
      activity: {
        contractVersion: "generated-activity/v1",
        template: { id: "make-and-describe", version: 1 },
        role: "practice",
        evidenceType: "draw",
        demand: "drawing",
        responseForm: "drawing",
        alternateOf: null,
        task: { goal: "Make and describe", maxParts: 3, maxResponseChars: 500 },
        starter: {
          contractVersion: "learner-work/v1",
          parts: [{ kind: "typed_step", id: "desc-1", text: "" }],
        },
        accessibleEquivalent: {
          form: "describe",
          modes: ["type", "tap"],
          preferredMode: "type",
          prompt: "Describe your artwork.",
        },
        responseBinding: {
          surfaceId: "muse-s7",
          partKinds: ["artifact", "typed_step", "capture_denied"],
          modes: ["type", "tap"],
          preferredMode: "type",
          scoring: "unscored",
          skip: true,
        },
        supportLadder: [],
        independentCheck: null,
      },
    });
    const view = render(
      <SwitchScanProvider>
        <StepActivity {...baseProps(step)} />
      </SwitchScanProvider>,
    );
    await waitFor(() => {
      expect(view.getByTestId("generated-activity-workspace-native")).toBeTruthy();
    });
    expect(view.getByText(/does not change your score/i)).toBeTruthy();
  });

  it("keeps V1 session three-phase track completely unchanged even with V2 capability declared", () => {
    const view = render(<StagePhaseTrackNative stageIndex={2} theme="light" />);
    expect(view.getByTestId("stage-phase-track")).toBeTruthy();
    expect(view.queryByTestId("stage-beat-track-v2")).toBeNull();
  });
});

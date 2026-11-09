import * as React from "react";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import {
  P7_SCENES,
  projectSceneForClient,
  evaluateSceneAnswer,
} from "@aivo/content-pack";
import { LocaleProvider, useTranslations } from "@mobile/i18n";
import { Text } from "react-native";
import { TimelineNative } from "../../components/stage/band/TimelineNative";
import { CasefileNative } from "../../components/stage/band/CasefileNative";
import { ClassifyNative } from "../../components/stage/band/ClassifyNative";
import { MapGridNative } from "../../components/stage/band/MapGridNative";
import { DataChartTaskNative } from "../../components/stage/band/DataChartTaskNative";
import { FlowDiagramNative } from "../../components/stage/band/FlowDiagramNative";
import { PixelProgramNative } from "../../components/stage/band/PixelProgramNative";
import { AlgoVizNative } from "../../components/stage/band/AlgoVizNative";
import type { P7NativeProps } from "../../components/stage/band/p7NativeUi";
import { renderBand, tutor } from "./band-native-test-utils";
const components = {
  timeline: TimelineNative,
  casefile: CasefileNative,
  classify: ClassifyNative,
  mapgrid: MapGridNative,
  datachart: DataChartTaskNative,
  flow: FlowDiagramNative,
  program: PixelProgramNative,
  algoviz: AlgoVizNative,
};
beforeEach(() => {
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(false);
  jest
    .spyOn(AccessibilityInfo, "announceForAccessibility")
    .mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());
function setup(id: string, extra: Partial<P7NativeProps> = {}) {
  const scene = P7_SCENES.find((s) => s.sceneId === `p7-${id}`)!,
    landed = jest.fn().mockResolvedValue("wrong");
  const props: P7NativeProps = {
    scene: projectSceneForClient(scene),
    register: "g68",
    tutor,
    t: (() => "") as P7NativeProps["t"],
    sound: { cue: () => {} },
    awaitingNext: false,
    ladder: {
      landed,
      resolved: false,
      pending: false,
      hostLanding: null,
      serverFeedback: () => null,
      unverifiedMessage: "Waiting",
    } as unknown as P7NativeProps["ladder"],
    ...extra,
  };
  const Component =
    components[scene.bandActivity!.kind as keyof typeof components];
  return { ...render(<Component {...props} />), scene, landed };
}
it.each(P7_SCENES.map((s) => s.sceneId.replace(/^p7-/, "")))(
  "renders %s without any scoring key",
  async (id) => {
    const api = setup(id);
    await act(async () => {});
    expect(api.getByTestId("p7-status").props.accessibilityLiveRegion).toBe(
      "polite",
    );
    expect(JSON.stringify(api.toJSON())).not.toMatch(
      /hiddenTests|accepted|"solution"/,
    );
  },
);
it.each([
  "timeline-thennow",
  "casefile-fairness",
  "classify-land-water",
  "map-neighborhood",
  "data-collection",
  "flow-bill",
  "program-cards",
  "algo-binary",
])("tap-completes %s with the correct raw response", async (id) => {
  const api = setup(id);
  const radio = (name: string | RegExp) =>
    fireEvent.press(api.getByRole("radio", { name }));
  await act(async () => {});
  if (id === "timeline-thennow") {
    radio("Horse cart");
    radio("Then");
    radio("Electric bus");
    radio("Now");
  } else if (id === "casefile-fairness") radio("Take turns for the same time");
  else if (id === "classify-land-water")
    for (const [item, bin] of [
      ["Mountain", "Land"],
      ["Lake", "Water"],
      ["Forest", "Land"],
      ["Ocean", "Water"],
    ]) {
      radio(item);
      radio(bin);
    }
  else if (id === "map-neighborhood") radio(/Row 1, column 3/);
  else if (id === "data-collection") {
    fireEvent.changeText(
      api.getByLabelText("How many responses were recorded?"),
      "18",
    );
    radio("Bus");
  } else if (id === "flow-bill")
    for (const name of [
      "Bill introduced",
      "Committee review",
      "Both chambers approve",
      "President signs",
    ])
      radio(name);
  else if (id === "program-cards") {
    radio("Move forward");
    radio("Move forward");
  } else {
    radio("2: 6");
    fireEvent.changeText(
      api.getByLabelText(/At which index is the target found/),
      "3",
    );
  }
  fireEvent.press(api.getByRole("button", { name: "Send answer" }));
  await waitFor(() => expect(api.landed).toHaveBeenCalledTimes(1));
  const response = api.landed.mock.calls[0][0];
  expect(Object.keys(response)).toEqual([
    api.scene.answer.kind === "path"
      ? "path"
      : api.scene.answer.kind === "program"
        ? "program"
        : "assigned",
  ]);
  expect(evaluateSceneAnswer(api.scene, response)).toBe("correct");
  expect(api.getByTestId("p7-status").props.children).toBe(
    "Keep your work and try another approach.",
  );
});
it.each(Object.keys(components))(
  "uses large prek2 targets and paged choices for %s",
  async (kind) => {
    const scene = P7_SCENES.find((s) => s.bandActivity?.kind === kind)!;
    const api = setup(scene.sceneId.replace(/^p7-/, ""), { register: "prek2" });
    await act(async () => {});
    for (const b of [
      ...api.queryAllByRole("button"),
      ...api.queryAllByRole("radio"),
    ])
      expect(
        StyleSheet.flatten(b.props.style).minHeight,
      ).toBeGreaterThanOrEqual(72);
    expect(api.queryAllByRole("radio").length).toBeLessThanOrEqual(
      kind === "mapgrid" ? 8 : 4,
    );
  },
);
it("supports single-switch tap/place and accessibility activation", () => {
  const api = setup("classify-land-water", { level: "NON_VERBAL" });
  fireEvent.press(api.getByRole("button", { name: "Next choice" }));
  fireEvent.press(api.getByRole("button", { name: "Select choice" }));
  expect(api.getByRole("radio", { name: "Land" })).toBeTruthy();
  fireEvent(api.getByRole("radio", { name: "Land" }), "accessibilityAction", {
    nativeEvent: { actionName: "activate" },
  });
  expect(api.getByTestId("p7-status").props.children).toContain(
    "Mountain placed in Land",
  );
});
it("shows dated source provenance", () => {
  const api = setup("casefile-source");
  expect(api.getAllByText(/Source date:/).length).toBeGreaterThan(0);
});
it("exposes map adjustment, labelled layers, zoom and text alternatives", () => {
  const api = setup("map-gis");
  fireEvent(api.getByRole("adjustable"), "accessibilityAction", {
    nativeEvent: { actionName: "increment" },
  });
  expect(api.getByRole("adjustable").props.accessibilityValue.now).toBe(1);
  fireEvent.press(
    api.getByRole("checkbox", { name: "People per square kilometer" }),
  );
  expect(
    api.getByRole("checkbox", { name: "People per square kilometer" }).props
      .accessibilityState.checked,
  ).toBe(true);
  fireEvent.press(api.getByRole("button", { name: "Zoom in" }));
  fireEvent.press(api.getByRole("button", { name: "Show map as text" }));
  expect(
    api.getAllByText(/People per square kilometer/).length,
  ).toBeGreaterThan(1);
});
it.each(["algo-bubble", "program-debug"])(
  "keeps %s reduced-motion preview step-only",
  async (id) => {
    const api = setup(id, { prefersReducedMotion: true });
    await act(async () => {});
    if (id.startsWith("program"))
      fireEvent.press(api.getByRole("button", { name: "Preview program" }));
    await act(async () => {});
    expect(
      api.getByRole("button", { name: "Play" }).props.accessibilityState
        .disabled,
    ).toBe(true);
    fireEvent.press(api.getByRole("button", { name: "Step" }));
    expect(api.landed).not.toHaveBeenCalled();
  },
);
it("reports parser and runtime errors without submitting previews", async () => {
  const api = setup("program-text", { register: "g912" });
  const editor = api.getByLabelText("Program editor");
  expect(editor.props.placeholder).toBe("say 1");
  expect(StyleSheet.flatten(editor.props.style)).toMatchObject({
    writingDirection: "ltr",
    textAlignVertical: "top",
    minHeight: 176,
  });
  fireEvent.changeText(api.getByLabelText("Program editor"), "nonsense");
  expect(api.getByText("Check the instruction on line 1.")).toBeTruthy();
  fireEvent.changeText(api.getByLabelText("Program editor"), "say 1 / 0");
  fireEvent.press(api.getByRole("button", { name: "Preview program" }));
  await act(async () => {});
  expect(api.getByText("A number cannot be divided by zero.")).toBeTruthy();
  expect(api.landed).not.toHaveBeenCalled();
});
it("indents cards into a repeat block and sends the nested AST", async () => {
  const api = setup("program-pattern");
  fireEvent.press(api.getByRole("radio", { name: "Repeat" }));
  fireEvent.press(api.getByRole("radio", { name: "Say value" }));
  fireEvent.press(api.getByRole("radio", { name: "2: Say value" }));
  fireEvent.press(
    api.getByRole("button", { name: "Move into previous block" }),
  );
  fireEvent.press(api.getByRole("button", { name: "Send answer" }));
  await waitFor(() => expect(api.landed).toHaveBeenCalled());
  expect(api.landed.mock.calls[0][0].program).toEqual([
    { op: "repeat", times: 2, body: [{ op: "say", value: 1 }] },
  ]);
});
it("routes native host responses through the shared support ladder", async () => {
  const scene = P7_SCENES.find((s) => s.sceneId === "p7-program-cards")!;
  const api = renderBand(projectSceneForClient(scene), undefined, {
    level: "STANDARD",
  });
  fireEvent.press(api.getByRole("radio", { name: "Move forward" }));
  fireEvent.press(api.getByRole("radio", { name: "Move forward" }));
  fireEvent.press(api.getByRole("button", { name: "Send answer" }));
  await waitFor(() =>
    expect(api.onAnswer).toHaveBeenCalledWith(
      { sceneResponse: { program: [{ op: "move" }, { op: "move" }] } },
      "tap",
      { hintsUsed: 0 },
    ),
  );
});
it("documents pre-symbolic routing without a scored submit control", () => {
  const api = setup("classify-land-water", { level: "PRE_SYMBOLIC" });
  expect(
    api.getByText("Use the picture-choice activity with a support partner."),
  ).toBeTruthy();
  expect(api.queryByRole("button", { name: "Send answer" })).toBeNull();
});
function Copy() {
  const t = useTranslations("learner.lesson.stage.band.p7");
  return <Text testID="copy">{t("check")}</Text>;
}
it("keeps partial assignments after a wrong answer and permits retry", async () => {
  const api = setup("casefile-fairness");
  fireEvent.press(
    api.getByRole("radio", { name: "Take turns for the same time" }),
  );
  fireEvent.press(api.getByRole("button", { name: "Send answer" }));
  await waitFor(() => expect(api.landed).toHaveBeenCalledTimes(1));
  expect(
    api.getByRole("radio", { name: "Take turns for the same time" }).props
      .accessibilityState.checked,
  ).toBe(true);
  fireEvent.press(api.getByRole("button", { name: "Send answer" }));
  await waitFor(() => expect(api.landed).toHaveBeenCalledTimes(2));
});
it("shows an empty learner preview without treating it as a submission", async () => {
  const api = setup("program-cards");
  fireEvent.press(api.getByRole("button", { name: "Preview program" }));
  await act(async () => {});
  expect(api.getByText("No steps yet.")).toBeTruthy();
  expect(api.landed).not.toHaveBeenCalled();
});
it("honours OS reduced motion independently of host preferences", async () => {
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(true);
  const api = setup("algo-bubble", { prefersReducedMotion: false });
  await act(async () => {});
  expect(
    api.getByRole("button", { name: "Play" }).props.accessibilityState.disabled,
  ).toBe(true);
});
it("advances an unscored preview with Play when motion is allowed", async () => {
  let advance: FrameRequestCallback | undefined;
  jest.spyOn(global, "requestAnimationFrame").mockImplementation((callback) => {
    advance = callback;
    return 1;
  });
  jest.spyOn(global, "cancelAnimationFrame").mockImplementation(() => {});
  const api = setup("algo-bubble", { prefersReducedMotion: false });
  await act(async () => {});
  expect(
    api.getByRole("button", { name: "Play" }).props.accessibilityState.disabled,
  ).toBe(false);
  fireEvent.press(api.getByRole("button", { name: "Play" }));
  act(() => advance?.(1000));
  expect(api.getByText("Frame 1")).toBeTruthy();
  expect(api.landed).not.toHaveBeenCalled();
  fireEvent.press(api.getByRole("button", { name: "Pause" }));
});
it("keeps calm previews step-only even with motion allowed by the OS", async () => {
  const api = setup("algo-bubble", { lowStim: true });
  await act(async () => {});
  expect(
    api.getByRole("button", { name: "Play" }).props.accessibilityState.disabled,
  ).toBe(true);
});
it("chunks supported questions without trimming answer choices", () => {
  const api = setup("data-collection", { level: "SUPPORTED" });
  expect(api.getByLabelText("How many responses were recorded?")).toBeTruthy();
  expect(api.queryByRole("radio", { name: "Bus" })).toBeNull();
  fireEvent.press(api.getByRole("button", { name: "Next" }));
  expect(api.getByRole("radio", { name: "Bus" })).toBeTruthy();
});
it("allows single-switch adjustment of numeric answers", () => {
  const api = setup("data-collection", { level: "NON_VERBAL" });
  fireEvent.press(
    api.getByRole("button", {
      name: "Increase: How many responses were recorded?",
    }),
  );
  expect(
    api.getByLabelText("How many responses were recorded?").props.value,
  ).toBe("1");
});
it.each(["en", "de", "es", "fr", "hi", "ja", "ko", "pt", "zh", "ar"] as const)(
  "resolves shared P7 copy in %s without a mobile learner overlay",
  async (locale) => {
    const api = render(
      <LocaleProvider initialLocale={locale}>
        <Copy />
      </LocaleProvider>,
    );
    await act(async () => {});
    const web = require(`../../../../web/messages/${locale}.json`);
    expect(api.getByTestId("copy").props.children).toBe(
      web.learner.lesson.stage.band.p7.check,
    );
  },
);

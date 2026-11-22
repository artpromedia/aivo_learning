// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { createLearnerStageController } from "@aivo/stage-runtime/learner";
import { LEARNER_SPATIAL_PARITY_SCENES as scenes, learnerSpatialParitySnapshot } from "@aivo/tutor-surface-protocol";
import messages from "../../../../messages/en.json";
import { SpatialWorkspace } from "./SpatialWorkspace";

beforeEach(() => { vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} }); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it.each(Object.keys(scenes) as Array<keyof typeof scenes>)("web renders the identical %s scene and switch placement/undo remain local", async (kind) => {
  const scene = scenes[kind], snapshot = learnerSpatialParitySnapshot(kind), controller = createLearnerStageController();
  controller.dispatch({ type: "SNAPSHOT_RECEIVED", snapshot });
  const submit = vi.fn();
  function Harness() {
    const state = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
    return <NextIntlClientProvider locale="en" messages={{ learnerStageCanvas: messages.learnerStageCanvas, learnerStageRuntime: messages.learnerStageRuntime }}><SpatialWorkspace scene={scene} context={{ state, submit, dispatch: controller.dispatch, updateDraft: (draft) => controller.dispatch({ type: "DRAFT_UPDATED", ref: state.snapshot!.ref, draft }) }} /></NextIntlClientProvider>;
  }
  const result = render(<Harness />);
  const source = result.getByRole("button", { name: new RegExp(`^${scene.objects[0].label}`) });
  fireEvent.click(source);
  await act(async () => { fireEvent.click(result.getByTestId("canvas-switch-place")); });
  expect(controller.getSnapshot().draft).toMatchObject({ kind: "spatial", operations: [{ kind: "place", objectId: scene.objects[0].id, targetId: scene.targets[0].id }] });
  expect(document.activeElement).toBe(source); expect(submit).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(result.getByTestId("canvas-undo")); });
  expect(controller.getSnapshot().draft).toMatchObject({ operations: [] });
});

it("fraction-bar supports Align two equal wholes, keyboard/pointer piece revision, live SR summary, and explain step", async () => {
  const scene = scenes["fraction-bar"], snapshot = learnerSpatialParitySnapshot("fraction-bar"), controller = createLearnerStageController();
  controller.dispatch({ type: "SNAPSHOT_RECEIVED", snapshot });
  const submit = vi.fn();
  function Harness() {
    const state = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
    return <NextIntlClientProvider locale="en" messages={{ learnerStageCanvas: messages.learnerStageCanvas, learnerStageRuntime: messages.learnerStageRuntime }}><SpatialWorkspace scene={scene} context={{ state, submit, dispatch: controller.dispatch, updateDraft: (draft) => controller.dispatch({ type: "DRAFT_UPDATED", ref: state.snapshot!.ref, draft }) }} /></NextIntlClientProvider>;
  }
  const result = render(<Harness />);
  // Toggle aligned equal wholes view
  const alignBtn = result.getByTestId("canvas-align-wholes");
  await act(async () => { fireEvent.click(alignBtn); });
  expect(result.getByTestId("aligned-wholes-panel")).toBeTruthy();

  // Place two fourths on Whole 2 and verify live dynamic screen-reader summary updates
  await act(async () => { fireEvent.click(result.getByTestId("aligned-whole-2-part-0")); });
  await act(async () => { fireEvent.click(result.getByTestId("aligned-whole-2-part-1")); });
  const srSummary = result.getByTestId("fraction-sr-summary");
  expect(srSummary.textContent).toContain("Whole 1: 1 of 2 equal parts placed (1/2)");
  expect(srSummary.textContent).toContain("Whole 2: 2 of 4 equal parts placed (2/4)");
  expect(srSummary.textContent).toContain("Both wholes cover the same amount of the same-size whole");

  // Revise a piece on Whole 2 and confirm live summary updates
  await act(async () => { fireEvent.click(result.getByTestId("aligned-whole-2-part-1")); });
  expect(srSummary.textContent).toContain("Whole 2: 1 of 4 equal parts placed (1/4)");

  // Structured "Explain or show why they are equal" input before submit
  await act(async () => { fireEvent.click(result.getByTestId("fraction-explain-starter-0")); });
  const explainInput = result.getByTestId("fraction-explain-input") as HTMLTextAreaElement;
  expect(explainInput.value).toContain("Both cover the same amount of the same-size whole");
});

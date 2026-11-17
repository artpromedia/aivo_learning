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

import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { generateMuseSegment } from "../../../../../../../../packages/lesson-shell/src/teaching/domains/muse";
import { MuseStudioNative } from "../MuseStudioNative";
import { getTeachingStudioForKind } from "../../registry";
import type { DisplayModel } from "../MuseStateView";

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
for (const kind of ["composition_canvas", "color_lab"] as const) it(`${kind}: models, guides, recovers and creates without scoring`, () => {
  const segment = generateMuseSegment({ kind, focus: kind === "color_lab" ? "mix" : "overlap", scenario: kind === "color_lab" ? "paint-swatches" : "paper-garden", gradeBand: "35" }, { segmentId: `native-${kind}` })!;
  const m = segment.model as unknown as DisplayModel, onDone = jest.fn();
  expect(getTeachingStudioForKind(kind)).toBe(MuseStudioNative);
  const { getByTestId, queryByTestId } = render(<MuseStudioNative segment={segment} tutorName="Muse" tutorColor="#805ad5" interestSlug={null} large={false} awaitingNext={false} onDone={onDone} />);
  expect(getByTestId(kind === "color_lab" ? "muse-swatches" : "muse-canvas")).toBeTruthy();
  fireEvent.press(getByTestId("teaching-skip")); expect(queryByTestId("muse-facts")).toBeNull();
  fireEvent.press(getByTestId(`teaching-choice-${(m.guided.correct + 1) % 3}`)); expect(getByTestId("teaching-hint")).toBeTruthy();
  fireEvent.press(getByTestId(`teaching-choice-${m.guided.correct}`)); fireEvent.press(getByTestId("teaching-guided-next"));
  fireEvent.press(getByTestId("teaching-claim-no")); fireEvent.press(getByTestId("teaching-reteach")); fireEvent.press(getByTestId("teaching-next")); fireEvent.press(getByTestId("teaching-your-turn"));
  fireEvent.press(getByTestId(`teaching-choice-${m.misconception.fresh.correct}`)); fireEvent.press(getByTestId("teaching-guided-next"));
  fireEvent.press(getByTestId("muse-create-first")); fireEvent.press(getByTestId("muse-save")); fireEvent.press(getByTestId("muse-create-next"));
  expect(onDone).not.toHaveBeenCalled(); fireEvent.press(getByTestId("teaching-done")); expect(onDone).toHaveBeenCalledTimes(1);
});

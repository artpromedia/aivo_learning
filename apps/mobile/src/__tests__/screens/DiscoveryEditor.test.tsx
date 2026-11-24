import * as React from "react";
import { render, fireEvent } from "@testing-library/react-native";
import { ActivityEditor } from "@mobile/discovery/ActivityEditor";
import { freshWork, validAnswer } from "@mobile/discovery/work";
import type { DiscoveryActivity } from "@aivo/aivo-intelligence-contracts";

const item = (
  interaction: DiscoveryActivity["interaction"],
): DiscoveryActivity => ({
  schemaVersion: "aivo.discovery.activity/1",
  id: "server-item",
  skillId: "reasoning",
  strand: "Reasoning",
  domain: "Math",
  prompt: "Show your thinking.",
  supports: [],
  interaction,
});
function editable(activity: DiscoveryActivity) {
  const work = freshWork("attempt-one");
  let latest = work;
  function Harness() {
    const [value, setValue] = React.useState(work);
    return (
      <ActivityEditor
        activity={activity}
        work={value}
        change={(patch) =>
          setValue((current) => (latest = { ...current, ...patch }))
        }
      />
    );
  }
  return {
    view: render(<Harness />),
    answer: () => validAnswer(activity, latest),
  };
}
describe("generated discovery work", () => {
  const labels = [
    { id: "x", label: "First idea" },
    { id: "y", label: "Second idea" },
  ];
  it("starts order work empty and supports deliberate reordering without drag", () => {
    const { view, answer } = editable(item({ kind: "order", items: labels }));
    expect(answer()).toBeNull();
    fireEvent.press(view.getByLabelText("Add Second idea"));
    fireEvent.press(view.getByLabelText("Add First idea"));
    expect(answer()).toEqual({ kind: "order", ordered: ["y", "x"] });
    fireEvent.press(view.getByLabelText("Move First idea earlier"));
    expect(answer()).toEqual({ kind: "order", ordered: ["x", "y"] });
  });
  it("keeps number-line work blank until a learner enters a point and rejects off-grid values", () => {
    const { view, answer } = editable(
      item({ kind: "numberLine", min: -4, max: 4, step: 0.5 }),
    );
    expect(answer()).toBeNull();
    fireEvent.changeText(view.getByLabelText("Your number"), "1.2");
    expect(answer()).toBeNull();
    fireEvent.changeText(view.getByLabelText("Your number"), "-1.5");
    expect(answer()).toEqual({ kind: "numberLine", value: -1.5 });
  });
  it("accepts an equivalent drawing description with ink unavailable", () => {
    const { view, answer } = editable(
      item({ kind: "draw", alternativePrompt: "Describe your diagram" }),
    );
    fireEvent.changeText(
      view.getByLabelText("Describe your diagram"),
      "Two paths meet at the station",
    );
    expect(answer()).toEqual({
      kind: "draw",
      strokes: [],
      description: "Two paths meet at the station",
    });
  });
  it("supports reviewed dictation and AAC text without microphone permission", () => {
    const { view, answer } = editable(
      item({ kind: "speech", alternativePrompt: "Explain why." }),
    );
    fireEvent.changeText(
      view.getByLabelText("Your words"),
      "The beam balances",
    );
    fireEvent.press(
      view.getByLabelText("These are words from my communication device"),
    );
    expect(answer()).toEqual({
      kind: "speech",
      inputMode: "aac",
      transcript: "The beam balances",
    });
  });
  it("uses generated segment IDs in a multi-evidence response", () => {
    const { view, answer } = editable(
      item({
        kind: "highlight",
        segments: labels,
        minSelections: 2,
        maxSelections: 2,
      }),
    );
    fireEvent.press(view.getByLabelText("Second idea"));
    expect(answer()).toBeNull();
    fireEvent.press(view.getByLabelText("First idea"));
    expect(answer()).toEqual({ kind: "highlight", selected: ["y", "x"] });
  });
});

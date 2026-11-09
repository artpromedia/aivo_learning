import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NOVA_PROPOSED_TOPICS, proposedTopicTeachingSpec } from "@aivo/lesson-shell";
import { generateTeachingSegment } from "@aivo/lesson-shell/client";
import { FinanceLedgerScene } from "./finance_ledger";
import { LogicGraphScene } from "./logic_graph";

describe("Nova proposed topic workspaces", () => {
  it("renders a dedicated web workspace for every logic and finance focus", () => {
    for (const topic of NOVA_PROPOSED_TOPICS) {
      const segment = generateTeachingSegment(proposedTopicTeachingSpec(topic), { segmentId: `workspace-${topic.id}` });
      expect(segment, topic.id).not.toBeNull();
      if (segment!.model.kind === "fraction_area") throw new Error(`${topic.id} generated a fraction model`);
      const model = segment!.model;
      const scene = topic.kind === "logic_graph"
        ? React.createElement(LogicGraphScene, { state: model.beats[0]!.state })
        : React.createElement(FinanceLedgerScene, { state: model.beats[0]!.state });
      const html = renderToStaticMarkup(scene);
      expect(html, topic.id).toContain("<svg");
      expect(html, topic.id).not.toContain("Batch two");
    }
  });

  it("keeps correct truth-table results out of guided choice pictures", () => {
    const topic = NOVA_PROPOSED_TOPICS.find((item) => item.id === "M19:truth_table")!;
    const segment = generateTeachingSegment(proposedTopicTeachingSpec(topic), { segmentId: "truth-table-mini" })!;
    if (segment.model.kind === "fraction_area") throw new Error("truth table generated a fraction model");
    const html = renderToStaticMarkup(React.createElement(LogicGraphScene, {
      state: segment.model.guided.state,
      mini: true,
    }));
    expect(html).toContain("Implication truth table workspace");
    expect(html).not.toContain(">TRUE<");
    expect(html).not.toContain(">FALSE<");
  });
});

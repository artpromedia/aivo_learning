import * as React from "react";
import { renderToStaticMarkup as renderMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import en from "../../../../../../messages/en.json";
import { describe, expect, it } from "vitest";
import { NOVA_PROPOSED_TOPICS, proposedTopicTeachingSpec } from "@aivo/lesson-shell";
import { generateTeachingSegment } from "@aivo/lesson-shell/client";
import { BATCH_TWO_SCENES } from "./index";

/** Scenes label their SVG through the catalog; render them as the app does, under the en catalog. */
const renderToStaticMarkup = (ui: React.ReactElement) =>
  renderMarkup(React.createElement(NextIntlClientProvider, { locale: "en", timeZone: "UTC", messages: en as never, children: ui }));

describe("Nova proposed topic workspaces", () => {
  it("renders a dedicated web workspace for every logic and finance focus", () => {
    for (const topic of NOVA_PROPOSED_TOPICS) {
      const segment = generateTeachingSegment(proposedTopicTeachingSpec(topic), { segmentId: `workspace-${topic.id}` });
      expect(segment, topic.id).not.toBeNull();
      if (segment!.model.kind === "fraction_area") throw new Error(`${topic.id} generated a fraction model`);
      const model = segment!.model;
      const scene = React.createElement(BATCH_TWO_SCENES[topic.kind], { state: model.beats[0]!.state });
      const html = renderToStaticMarkup(scene);
      expect(html, topic.id).toContain("<svg");
      expect(html, topic.id).not.toContain("Batch two");
    }
  });

  it("keeps correct truth-table results out of guided choice pictures", () => {
    const topic = NOVA_PROPOSED_TOPICS.find((item) => item.id === "M19:truth_table")!;
    const segment = generateTeachingSegment(proposedTopicTeachingSpec(topic), { segmentId: "truth-table-mini" })!;
    if (segment.model.kind === "fraction_area") throw new Error("truth table generated a fraction model");
    const html = renderToStaticMarkup(React.createElement(BATCH_TWO_SCENES.logic_graph, {
      state: segment.model.guided.state,
      mini: true,
    }));
    expect(html).toContain('data-testid="truth-cell-3-2"');
    expect(html).toContain(">T<");
    expect(html).toContain(">F<");
    expect(html).not.toContain("UNRELEASED_SECRET");
  });
});

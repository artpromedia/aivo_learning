import {
  ACTIVITY_TEMPLATES, ACTIVITY_TEMPLATES_V2, activityTemplateTag, type ActivityTemplateRef,
} from "@aivo/lesson-shell/client";

export type PlacementWidget =
  | "place-on-a-line" | "split-into-parts" | "share-out" | "highlight-in-passage"
  | "fix-the-bug" | "find-on-map" | "test-and-improve";
export type SequenceWidget = "echo-the-rhythm" | "run-the-steps" | "plan-a-route";

type Renderer = "selection" | "grouped" | "order" | "sketch" | "compose" | PlacementWidget | SequenceWidget;
type Renderers = Readonly<Record<string, Renderer | undefined>>;

// A new template version needs a web rendering decision, even when the carrier is familiar.
export const webRenderers: Renderers = {
  "choose-answer@1": "selection",
  "work-it-together@1": "selection",
  "find-the-evidence@1": "selection",
  "predict-first@1": "selection",
  "read-the-results@1": "selection",
  "look-back@1": "selection",
  "sort-into-groups@1": "grouped",
  "build-the-model@1": "grouped",
  "put-in-order@1": "order",
  "draw-to-show@1": "sketch",
  "explain-your-thinking@1": "compose",
  "split-into-parts@1": "split-into-parts",
  "share-out@1": "share-out",
  "place-on-a-line@1": "place-on-a-line",
  "highlight-in-passage@1": "highlight-in-passage",
  "act-in-scene@1": "selection",
  "run-the-steps@1": "run-the-steps",
  "fix-the-bug@1": "fix-the-bug",
  "echo-the-rhythm@1": "echo-the-rhythm",
  "find-on-map@1": "find-on-map",
  "plan-a-route@1": "plan-a-route",
  "test-and-improve@1": "test-and-improve",
  "listen-and-say@1": "compose",
  "move-along@1": "selection",
  "make-and-describe@1": "sketch",
  "teach-it-back@1": "compose",
  "sort-into-groups@2": "grouped",
  "put-in-order@2": "order",
  "predict-first@2": "selection",
  "read-the-results@2": "selection",
  "look-back@2": "selection",
};

export function rendererFor(template?: ActivityTemplateRef | null) {
  return template ? webRenderers[activityTemplateTag(template)] : undefined;
}

export function missingWebRenderers(renderers: Renderers): string[] {
  const planned = [...ACTIVITY_TEMPLATES, ...ACTIVITY_TEMPLATES_V2.filter(entry => entry.plannerEnabled)];
  return planned.map(activityTemplateTag).filter(tag => !renderers[tag]);
}

export function sequenceFor(template?: ActivityTemplateRef | null): SequenceWidget | undefined {
  const renderer = rendererFor(template);
  if (renderer === "run-the-steps" || renderer === "echo-the-rhythm" || renderer === "plan-a-route") return renderer;
}

export function placementFor(template?: ActivityTemplateRef | null): PlacementWidget | undefined {
  const renderer = rendererFor(template);
  switch (renderer) {
    case "place-on-a-line":
    case "split-into-parts":
    case "share-out":
    case "highlight-in-passage":
    case "fix-the-bug":
    case "find-on-map":
    case "test-and-improve":
      return renderer;
  }
}

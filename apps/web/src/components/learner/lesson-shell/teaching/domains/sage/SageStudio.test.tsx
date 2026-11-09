// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { getTeachingDomain, getTutorShell } from "@aivo/lesson-shell";
import { generateSageSegment, sageModel } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/sage-generators";
import { SageStudio } from "./SageStudio";
import { SAGE_KINDS } from "./sage-types";
import type { TeachingStudioProps } from "../../TeachingStudio";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
const cases = [
  ["sound_boxes", "READ-01", "phoneme_segment"],
  ["sound_boxes", "READ-03", "digraph"],
  ["sound_boxes", "WRITE-02", "encode_cvc"],
  ["print_tracker", "READ-02", "word_boundaries"],
  ["morpheme_builder", "READ-04", "prefix"],
];
let root: ReturnType<typeof createRoot>;
let host: HTMLElement;
afterEach(() => { act(() => root?.unmount()); host?.remove(); window.sessionStorage.clear(); });
it.each(cases)("renders %s %s through guided, repair and fresh without scoring", (kind, family, mode) => {
  const segment = generateSageSegment({ kind, family, mode }, { segmentId: "web-sage" })!;
  expect(segment).not.toBeNull();
  const model = sageModel(segment);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  const props: TeachingStudioProps = { segment, tutor: getTutorShell("sage")!, interestSlug: null, largeText: false, reducedMotion: true, awaitingNext: false, onDone: vi.fn() };
  act(() => root.render(<SageStudio {...props} />));
  const click = (id: string) => act(() => (host.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement).click());
  expect(host.querySelector('[data-testid="sage-scene-view"]')).not.toBeNull();
  click("teaching-next");
  expect(host.querySelector('[aria-current="step"]')).not.toBeNull();
  if (family === "READ-01") expect(host.querySelector('[data-testid="sage-scene-view"] ol')?.textContent).toBe("●");
  click("teaching-skip");
  click(`teaching-choice-${model.guided.correct}`);
  expect(host.querySelector('[data-testid="teaching-guided-right"]')?.textContent).toContain(model.guided.right);
  click("teaching-guided-next");
  click("teaching-claim-no");
  click("teaching-reteach");
  click("teaching-your-turn");
  click(`teaching-choice-${model.misconception.fresh.correct}`);
  click("teaching-guided-next");
  expect(props.onDone).not.toHaveBeenCalled();
  click("teaching-done");
  click("teaching-done");
  expect(props.onDone).toHaveBeenCalledTimes(1);
});
it("keeps the local renderer kinds equal to the registered package kinds", () => {
  const schemas = getTeachingDomain("sage")!.modelSchemas;
  expect(schemas).toHaveLength(SAGE_KINDS.length);
  for (const kind of SAGE_KINDS) {
    const mode = kind === "sound_boxes" ? "phoneme_segment" : kind === "print_tracker" ? "word_boundaries" : "prefix";
    const family = kind === "sound_boxes" ? "READ-01" : kind === "print_tracker" ? "READ-02" : "READ-04";
    const segment = generateSageSegment({ kind, family, mode }, { segmentId: kind })!;
    expect(schemas.some((schema) => schema.safeParse(segment.model).success)).toBe(true);
  }
});

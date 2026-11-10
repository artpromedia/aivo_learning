// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { getTutorShell } from "@aivo/lesson-shell";
import { generateVigorSegment } from "../../../../../../../../../packages/lesson-shell/src/teaching/domains/vigor";
import { TeachingTelemetryProvider } from "../../TeachingTelemetry";
import { getTeachingStudioForKind } from "../registry";
import { VigorStudio } from "./VigorStudio";
import { vigorTeachingDomain } from "./index";
import type { VigorModel } from "./vigor-types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next-intl", async () => {
  const fs = await import("node:fs"), path = await import("node:path");
  const messages = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages/en.json"), "utf8"));
  return { useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
    let text = [...ns.split("."), ...key.split(".")].reduce((cur, p) => cur?.[p], messages);
    if (typeof text !== "string") throw new Error(`Missing translation: ${ns}.${key}`);
    for (const [k, v] of Object.entries(vals ?? {})) text = text.replaceAll(`{${k}}`, String(v));
    return text;
  } };
});
let root: Root | undefined, host: HTMLDivElement;
const q = (id: string) => host.querySelector(`[data-testid="vigor-${id}"]`) as HTMLButtonElement;
const click = (id: string) => act(() => q(id).click());
afterEach(() => { act(() => root?.unmount()); root = undefined; host?.remove(); window.sessionStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const specs = [
  { kind: "movement_pathway", focus: "pathway", scenario: "open-court" },
  { kind: "rhythm_sequence", focus: "count_move", scenario: "song-cards" },
  { kind: "object_trajectory", focus: "target_change", scenario: "beanbag-target" },
  { kind: "tactics_board", focus: "open_pass", scenario: "passing-lanes" },
  { kind: "balance_base", focus: "most_stable", scenario: "base-diagram" },
  { kind: "effort_planner", focus: "balanced_change", scenario: "goal-sessions" },
  { kind: "label_compare", focus: "per-serving", scenario: "snack-labels" },
  { kind: "decision_scene", focus: "best_option", scenario: "crossing" },
] as const;
function setup(index = 0, provider = false, reducedMotion = false, themed = false, interestSlug: string | null = themed ? "garden" : null) {
  const spec = specs[index]!, segment = generateVigorSegment({ ...spec, gradeBand: "35" }, { segmentId: `web-${spec.kind}` })!;
  expect(segment).not.toBeNull();
  const m = segment.model as unknown as VigorModel;
  if (themed) m.themes = [{ variant: "plain", label: "Plain", nouns: {} }, { variant: "garden", label: "Garden", nouns: { "Open court": "Garden court" } }];
  const onDone = vi.fn(), send = vi.fn();
  host = document.createElement("div"); host.style.width = "390px"; document.body.append(host); root = createRoot(host);
  const element = <VigorStudio segment={segment} tutor={getTutorShell("vigor")!} interestSlug={interestSlug} largeText reducedMotion={reducedMotion} awaitingNext={false} onDone={onDone} />;
  const render = () => act(() => root!.render(provider ? <TeachingTelemetryProvider stepId="teach" onTeachingEvent={send}>{element}</TeachingTelemetryProvider> : element));
  render(); return { m, segment, onDone, send, render };
}
function finishGuided(m: VigorModel) {
  click("skip"); click(`choice-${(m.guided.correct + 1) % 3}`);
  expect(q("task-next").disabled).toBe(true);
  expect(q("feedback").textContent).toContain(m.guided.choices[(m.guided.correct + 1) % 3]!.feedback);
  click(`choice-${m.guided.correct}`); expect(q("task-next").disabled).toBe(false); click("task-next");
}
for (let i = 0; i < specs.length; i++) it(`${specs[i]!.kind}: renders, guides, reteaches and offers an unrecorded apply choice`, () => {
  const { m, onDone } = setup(i);
  expect(vigorTeachingDomain.kinds).toHaveLength(8); expect(getTeachingStudioForKind(m.kind)).toBe(VigorStudio);
  expect(q(`scene-${m.kind}`)).toBeTruthy(); expect(host.textContent).toContain(m.beats[0]!.caption);
  const safety = q("safety").textContent; expect(safety).toContain(m.access.stopNote);
  click("next"); expect(host.textContent).toContain(m.beats[1]!.caption); expect(host.textContent).toContain(m.beats[1]!.why);
  click("next");
  const classes = m.guided.choices.map((_, j) => q(`choice-${j}`).className); expect(new Set(classes).size).toBe(1);
  expect(host.querySelector('[aria-pressed="true"][data-testid^="vigor-choice-"]')).toBeNull();
  click(`choice-${(m.guided.correct + 1) % 3}`); expect(q("task-next").disabled).toBe(true);
  click(`choice-${m.guided.correct}`); click("task-next"); click("no"); click("reteach");
  expect(q("studio").dataset.stage).toBe("reteach");
  click("next"); click("next"); expect(q("studio").dataset.stage).toBe("fresh");
  click(`choice-${m.misconception.fresh.correct}`); click("task-next"); expect(q("studio").dataset.stage).toBe("apply");
  expect(q("apply-next").disabled).toBe(true);
  click(`apply-${m.apply.options[0]!.id}`); expect(q("apply-next").disabled).toBe(false);
  expect(window.sessionStorage.length).toBe(0); expect(q("safety").textContent).toBe(safety);
  click("apply-next"); expect(host.textContent).toContain(m.evidence.performance);
  click("done"); click("done"); expect(onDone).toHaveBeenCalledOnce();
});
it("dispatches exactly one telemetry event per supported action, with stable beat identities", () => {
  const { m, send, render } = setup(0, true);
  const count = (type: string) => send.mock.calls.filter(c => c[0] === type).length;
  expect(count("teaching_beat_viewed")).toBe(1); render(); expect(count("teaching_beat_viewed")).toBe(1);
  click("next"); expect(count("teaching_beat_viewed")).toBe(2); click("back"); expect(count("teaching_beat_viewed")).toBe(2);
  finishGuided(m);
  expect(count("teaching_skipped")).toBe(1);
  const attempts = send.mock.calls.filter(c => c[0] === "teaching_guided_attempt");
  expect(attempts.map(c => c[2])).toEqual([
    { segmentId: "web-movement_pathway", taskId: m.guided.id, pickedCount: 1, correct: false, hintIndex: 1 },
    { segmentId: "web-movement_pathway", taskId: m.guided.id, pickedCount: 1, correct: true, hintIndex: 1 },
  ]);
  click("no"); click("no"); expect(count("teaching_misconception_answered")).toBe(1);
  click("reteach"); expect(count("teaching_reteach_viewed")).toBe(1); expect(count("teaching_beat_viewed")).toBe(3);
  click("next"); expect(count("teaching_beat_viewed")).toBe(4);
  const views = send.mock.calls.filter(c => c[0] === "teaching_beat_viewed");
  expect(views.map(c => c[2].beat)).toEqual([0, 1, 2, 3]); expect(views.every(c => c[1] === "teach")).toBe(true);
});
it("has no external telemetry or storage writes without a provider, including apply", () => {
  const { m, send } = setup(); finishGuided(m); click("no"); click("reteach"); click("next"); click("next");
  click(`choice-${m.misconception.fresh.correct}`); click("task-next"); click(`apply-${m.apply.options[1]!.id}`); click("apply-next");
  expect(send).not.toHaveBeenCalled(); expect(window.sessionStorage.length).toBe(0);
});
it("is keyboard operable and moves focus to the new stage heading", async () => {
  setup(); const user = userEvent.setup();
  act(() => q("skip").focus()); expect(document.activeElement).toBe(q("skip"));
  await act(async () => user.keyboard("{Enter}"));
  expect(q("studio").dataset.stage).toBe("guided"); expect(document.activeElement?.tagName).toBe("H4");
  act(() => q("choice-0").focus()); expect(q("choice-0").className).toContain("focus-visible:outline");
  await act(async () => user.keyboard(" ")); expect(q("choice-0").getAttribute("aria-pressed")).toBe("true");
});
it("honors OS, prop and manual reduced motion with static, replay, back and theme controls", () => {
  const listeners = vi.fn();
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true, addEventListener: listeners, removeEventListener: vi.fn() })));
  const { m } = setup(0, false, true, true);
  expect(q("studio").dataset.reducedMotion).toBe("true"); expect(host.textContent).toContain("Garden court");
  click("theme"); expect(host.textContent).toContain("Open court");
  click("allSteps"); expect(q("static")).toBeTruthy();
  for (const b of [...m.beats, ...m.misconception.reteach]) expect(host.textContent).toContain(b.caption);
  expect(host.querySelector("animate, animateMotion")).toBeNull(); click("player");
  click("next"); click("replay"); expect(host.textContent).toContain(m.beats[0]!.caption);
  click("next"); click("back"); expect(host.textContent).toContain(m.beats[0]!.caption);
  expect(host.querySelector("svg")?.className.baseVal).toContain("max-w-[360px]");
  expect(q("safety")).toBeTruthy();
});
it("can turn reduced motion on and off without starting automatic playback", () => {
  setup(); expect(q("studio").dataset.reducedMotion).toBe("false"); click("motion"); expect(q("studio").dataset.reducedMotion).toBe("true");
  click("motion"); expect(q("studio").dataset.reducedMotion).toBe("false");
});
it("defaults to plain without a matching interest but allows choosing an authored theme", () => {
  setup(0, false, false, true, null);
  expect(host.textContent).toContain("Open court"); expect(q("theme").disabled).toBe(false);
  click("theme"); expect(host.textContent).toContain("Garden court");
  click("theme"); expect(host.textContent).toContain("Open court");
});

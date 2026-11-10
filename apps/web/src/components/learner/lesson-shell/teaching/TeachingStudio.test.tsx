// @vitest-environment jsdom
/**
 * TeachingStudio (teaching-segment/v1) — model before evidence, no score
 * from watching, deterministic geometry, theme realization and exact resume.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { getTutorShell, type Step } from "@aivo/lesson-shell";
import { getTemplateById, MATH_TOPIC_MAP, NOVA_PROPOSED_TOPICS, topicTeachingSpec } from "@aivo/lesson-shell";
import { generateTeachingSegment, slopeLabel } from "@aivo/lesson-shell/client";
import { TeachingStudio, type TeachingStudioProps } from "./TeachingStudio";

vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const found = resolve([...(ns ? ns.split(".") : []), ...key.split(".")]);
        let s = typeof found === "string" ? found : `${ns}.${key}`;
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.raw = (key: string) => key;
      return t;
    },
  };
});

const tutor = getTutorShell("nova")!;
const n4 = getTemplateById("nova.comparing-fractions.v1")!.lesson.steps.find((s: Step) => s.id === "n4")!;
const segment = n4.teaching!;
const TOPIC_KINDS = ["count_compare", "shape_attributes", "measurement", "data_display", "pattern", "open_line", "place_value", "tape_diagram", "fraction_ops", "area_model", "ratio_table", "expression", "function_family", "probability", "transformation", "solid_figure", "circle_measure", "right_triangle", "proof_steps", "unit_circle", "vector_plane", "matrix_grid", "rate_of_change", "logic_graph", "finance_ledger"] as const;

function teachingForKind(kind: (typeof TOPIC_KINDS)[number], segmentId: string) {
  const row = MATH_TOPIC_MAP.find((candidate) => candidate.kind === kind);
  const proposal = row ? null : NOVA_PROPOSED_TOPICS.find((candidate) => candidate.kind === kind);
  const spec = row ? topicTeachingSpec(row) : proposal
    ? { kind: proposal.kind, focus: proposal.focus, ...proposal.spec } as Parameters<typeof generateTeachingSegment>[0]
    : null;
  if (!spec) throw new Error(`Missing teaching spec for ${kind}`);
  const teaching = generateTeachingSegment(spec, { segmentId });
  if (!teaching || teaching.model.kind === "fraction_area") throw new Error(`Could not generate ${kind} teaching segment`);
  return teaching;
}

let root: Root | null = null;
let host: HTMLElement;

function render(props: Partial<TeachingStudioProps> = {}) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  const merged: TeachingStudioProps = {
    segment,
    tutor,
    interestSlug: null,
    largeText: false,
    reducedMotion: true,
    awaitingNext: false,
    onDone: vi.fn(),
    ...props,
  };
  act(() => root!.render(<TeachingStudio {...merged} />));
  return merged;
}
const q = (sel: string) => host.querySelector(sel) as HTMLElement | null;
const button = (text: string) =>
  Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.trim().startsWith(text)) as HTMLButtonElement | undefined;
const click = (el: HTMLElement | null | undefined) => act(() => el!.click());
function generatedSegment(kind: "number_line" | "balance") {
  const segment = kind === "number_line"
    ? generateTeachingSegment({ kind, denominator: 8, scoredNumerator: 3 }, { segmentId: "web-number-line" })
    : generateTeachingSegment({ kind, scored: { leftUnits: 3, rightUnits: 10 } }, { segmentId: "web-balance" });
  if (!segment) throw new Error(`Could not generate ${kind} teaching segment`);
  return segment;
}
function generatedCountBond(total: number, left: number, right: number) {
  const segment = generateTeachingSegment({
    kind: "count_bond", total, left, right, scored: { total, left, right },
  }, { segmentId: `web-count-bond-${total}` });
  if (!segment || segment.model.kind !== "count_bond") throw new Error("Could not generate count-bond teaching segment");
  return segment;
}
function renderSegment(segment: TeachingStudioProps["segment"]) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  const props: TeachingStudioProps = {
    segment,
    tutor,
    interestSlug: null,
    largeText: false,
    reducedMotion: true,
    awaitingNext: false,
    onDone: vi.fn(),
  };
  act(() => root!.render(<TeachingStudio {...props} />));
  return props;
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  window.sessionStorage.clear();
});

describe("TeachingStudio", () => {
  it("tracks the learner's picture choice and labels an interest picture without server metadata", () => {
    render({ interestSlug: "trains", teachingVariantSource: "profile_interest", serverVariant: "train_cargo" });
    expect(q("[data-testid=teaching-theme]")?.textContent).toContain("picked from what you like");
    click(button("Change picture"));
    click(button("Orange"));
    expect(q("[data-testid=teaching-theme]")?.textContent).toMatch(/you picked this/i);

    act(() => root?.unmount());
    host?.remove();
    render({ interestSlug: "trains" });
    expect(q("[data-testid=teaching-theme]")?.textContent).toContain("picked from what you like");
  });

  it("hides picture controls when the server teaching program owns the realization", () => {
    render({ allowPictureChange: false });
    expect(button("Change picture")).toBeUndefined();
    expect(button("Use plain")).toBeUndefined();
  });

  it("renders all ten batch-one topic model kinds in the shared studio", () => {
    for (const kind of TOPIC_KINDS) {
      const teaching = teachingForKind(kind, `web-studio-${kind}`);
      renderSegment(teaching);
      expect(q(`[data-testid="math-scene-view"][data-kind="${kind}"]`)).not.toBeNull();
      expect(host.querySelectorAll("[data-testid^=teaching-choice-]").length).toBe(0);
    }
  });

  it.each(TOPIC_KINDS)("%s advances through an unscored guided turn and acknowledgement", (kind) => {
    const teaching = teachingForKind(kind, `web-guided-${kind}`);
    const model = teaching.model;
    const props = renderSegment(teaching);
    click(q("[data-testid=teaching-next]"));
    expect(q("[data-testid=teaching-studio]")?.dataset.beat).toBe(model.beats[1]!.id);
    click(button("Skip to my turn"));
    expect(q("[data-testid=teaching-studio]")?.dataset.stage).toBe("guided");
    expect(host.querySelectorAll('[data-testid^="teaching-choice-"]')).toHaveLength(3);
    click(q(`[data-testid=teaching-choice-${model.guided.correct}]`));
    expect(q("[data-testid=teaching-guided-right]")).not.toBeNull();
    click(q("[data-testid=teaching-guided-next]"));
    expect(q("[data-testid=teaching-studio]")?.dataset.stage).toBe("misconception");
    click(q("[data-testid=teaching-claim-no]"));
    click(q("[data-testid=teaching-reteach]"));
    while (q("[data-testid=teaching-next]")) click(q("[data-testid=teaching-next]"));
    click(q("[data-testid=teaching-your-turn]"));
    expect(q("[data-testid=teaching-studio]")?.dataset.stage).toBe("fresh");
    click(q(`[data-testid=teaching-choice-${model.misconception!.fresh.correct}]`));
    expect(q("[data-testid=teaching-guided-right]")).not.toBeNull();
    click(q("[data-testid=teaching-guided-next]"));
    expect(q("[data-testid=teaching-studio]")?.dataset.stage).toBe("done");
    expect(props.onDone).not.toHaveBeenCalled();
    click(q("[data-testid=teaching-done]"));
    expect(props.onDone).toHaveBeenCalledTimes(1);
  });

  it("opens in teacher-model mode on one unsplit whole, with a caption and no answer controls", () => {
    render();
    expect(q("[data-testid=teaching-studio]")?.dataset.stage).toBe("model");
    expect(q("[data-testid=fraction-whole-0]")?.dataset.parts).toBe("1");
    expect(q("[data-testid=teaching-caption]")?.textContent).toContain("one whole bar");
    expect(q("[data-testid=teaching-check]")).toBeNull();
  });

  it("reveals 1/4 only on the beat whose model shows one of four equal parts", () => {
    render();
    click(q("[data-testid=teaching-next]"));
    expect(q("[data-testid=fraction-label-0]")?.textContent).toBe("");
    const sizes = Array.from(host.querySelectorAll("[data-part]")).map((el) => el.getAttribute("data-size"));
    expect(sizes).toEqual(["0.2500", "0.2500", "0.2500", "0.2500"]);
    click(q("[data-testid=teaching-next]"));
    expect(q("[data-testid=teaching-studio]")?.dataset.beat).toBe("quarter");
    expect(q("[data-testid=fraction-label-0]")?.textContent).toBe("1/4");
  });

  it("realizes the learner's train interest as ONE cargo panel, with Use plain", () => {
    render({ interestSlug: "trains" });
    expect(q("[data-testid=fraction-model]")?.dataset.variant).toBe("train_cargo");
    expect(q("[data-testid=fraction-whole-0]")?.dataset.shape).toBe("panel");
    expect(host.querySelectorAll("[data-testid^=fraction-whole-]")).toHaveLength(1);
    expect(q("[data-testid=teaching-caption]")?.textContent).toContain("cargo panel");
    click(button("Use plain"));
    expect(q("[data-testid=fraction-model]")?.dataset.variant).toBe("plain");
  });

  it("an unsupported interest falls back to plain, never stalls", () => {
    render({ interestSlug: "dinosaurs" });
    expect(q("[data-testid=fraction-model]")?.dataset.variant).toBe("plain");
  });

  it("guided handover -> misconception -> reteach -> fresh task -> done, and only done acknowledges", () => {
    const props = render();
    click(button("Skip to my turn"));
    expect(q("[data-testid=teaching-studio]")?.dataset.task).toBe("make-third");
    // Two parts is not one third: a hint, never a score.
    click(button("Part 1 of 3"));
    click(button("Part 2 of 3"));
    click(q("[data-testid=teaching-check]"));
    expect(q("[data-testid=teaching-hint]")).not.toBeNull();
    click(button("Part 2 of 3"));
    click(q("[data-testid=teaching-check]"));
    expect(q("[data-testid=teaching-guided-right]")?.textContent).toContain("not a score");
    click(button("Next"));
    expect(q("[data-testid=teaching-studio]")?.dataset.stage).toBe("misconception");
    click(button("Yes, it is"));
    expect(q("[data-testid=teaching-misconception-feedback]")?.textContent).toContain("not the same size");
    click(q("[data-testid=teaching-reteach]"));
    expect(q("[data-testid=teaching-studio]")?.dataset.stage).toBe("reteach");
    click(q("[data-testid=teaching-next]"));
    click(button("Try a new one"));
    expect(q("[data-testid=teaching-studio]")?.dataset.task).toBe("make-quarter");
    expect(props.onDone).not.toHaveBeenCalled();
    click(button("Part 4 of 4"));
    click(q("[data-testid=teaching-check]"));
    click(button("Next"));
    click(q("[data-testid=teaching-done]"));
    expect(props.onDone).toHaveBeenCalledTimes(1);
  });

  it("resumes the exact beat and picture from the saved cursor", () => {
    render({ cursorKey: "k", interestSlug: "orange" });
    click(q("[data-testid=teaching-next]"));
    click(q("[data-testid=teaching-next]"));
    act(() => root?.unmount());
    host.remove();
    render({ cursorKey: "k", interestSlug: null });
    expect(q("[data-testid=teaching-studio]")?.dataset.beat).toBe("quarter");
    expect(q("[data-testid=fraction-model]")?.dataset.variant).toBe("orange");
  });

  it("offers a static all-steps equivalent", () => {
    render();
    click(button("See all steps"));
    expect(q("[data-testid=teaching-static]")?.querySelectorAll("li").length).toBe(
      segment.model.beats.length + (segment.model.misconception?.reteach.length ?? 0),
    );
  });
});

describe("MathSceneStudio", () => {
  it.each(["number_line", "balance"] as const)("%s teaches, guides, reteaches, and finishes without scoring", (kind) => {
    const teaching = generatedSegment(kind);
    if (teaching.model.kind === "fraction_area") throw new Error("Expected a math-scene teaching segment");
    const model = teaching.model;
    const props = renderSegment(teaching);
    expect(q("[data-testid=teaching-studio]")?.dataset.stage).toBe("model");
    expect(q("[data-testid=math-scene-view]")?.getAttribute("data-kind")).toBe(kind);
    expect(q("[data-testid=teaching-choice-picture]")).toBeNull();
    expect(button("Change picture")).toBeUndefined();
    expect(button("Use plain")).toBeUndefined();
    expect(button("Skip to my turn")).toBeDefined();

    if (kind === "number_line") {
      expect(q("[data-testid=math-landing-label]")).toBeNull();
      expect(q("[data-testid=math-scene-view]")?.getAttribute("aria-label")).not.toContain("landing");
      expect(q("[data-testid=math-landing]")?.getAttribute("data-landing")).toBeNull();
      click(q("[data-testid=teaching-next]"));
      click(q("[data-testid=teaching-next]"));
      expect(q("[data-testid=math-landing-label]")).toBeNull();
      click(q("[data-testid=teaching-next]"));
      expect(q("[data-testid=math-landing-label]")?.textContent).toBeTruthy();
      expect(q("[data-testid=math-scene-view]")?.getAttribute("aria-label")).toContain("landing");
      expect(q("[data-testid=math-landing]")?.getAttribute("data-landing")).toBeTruthy();
    } else {
      expect(q("[data-testid=math-scene-view]")?.getAttribute("aria-label")).not.toContain("x =");
      expect(q("[data-testid=math-scene-view]")?.textContent).toContain("x + 2");
      expect(q("[data-testid=math-scene-view]")?.textContent).not.toContain("1x");
      click(q("[data-testid=teaching-next]"));
      expect(q("[data-testid=balance-beam]")?.getAttribute("data-tilt")).toBe("-1");
      expect(q("[data-testid=math-scene-view]")?.getAttribute("aria-label")).not.toContain("x =");
      click(q("[data-testid=teaching-next]"));
      expect(q("[data-testid=math-scene-view]")?.getAttribute("aria-label")).not.toContain("x =");
      click(q("[data-testid=teaching-next]"));
      expect(q("[data-testid=math-scene-view]")?.getAttribute("aria-label")).toContain("x =");
    }

    const wrongChoice = model.guided.correct === 0 ? 1 : 0;
    click(q("[data-testid=teaching-your-turn]"));
    click(q(`[data-testid=teaching-choice-${wrongChoice}]`));
    expect(q("[data-testid=teaching-hint]")).not.toBeNull();
    click(q(`[data-testid=teaching-choice-${model.guided.correct}]`));
    expect(q("[data-testid=teaching-guided-right]")).not.toBeNull();
    click(q("[data-testid=teaching-guided-next]"));
    expect(q("[data-testid=teaching-studio]")?.dataset.stage).toBe("misconception");
    click(q("[data-testid=teaching-claim-no]"));
    expect(q("[data-testid=teaching-misconception-feedback]")).not.toBeNull();
    click(q("[data-testid=teaching-reteach]"));
    expect(q("[data-testid=teaching-studio]")?.dataset.stage).toBe("reteach");
    const reteachNext = q("[data-testid=teaching-next]");
    if (reteachNext) click(reteachNext);
    click(q("[data-testid=teaching-your-turn]"));
    expect(q("[data-testid=teaching-studio]")?.dataset.stage).toBe("fresh");
    click(q(`[data-testid=teaching-choice-${model.misconception!.fresh.correct}]`));
    click(q("[data-testid=teaching-guided-next]"));
    expect(props.onDone).not.toHaveBeenCalled();
    click(q("[data-testid=teaching-done]"));
    click(q("[data-testid=teaching-done]"));
    expect(props.onDone).toHaveBeenCalledTimes(1);
  });

  it("lets a learner skip the math-scene model to a guided turn", () => {
    renderSegment(generatedSegment("number_line"));
    click(button("Skip to my turn"));
    expect(q("[data-testid=teaching-studio]")?.dataset.stage).toBe("guided");
  });

  it.each([
    { total: 5, left: 4, right: 1, frameSize: 5 },
    { total: 8, left: 4, right: 4, frameSize: 10 },
  ])("keeps a $frameSize-frame left of the count-bond diagram", ({ total, left, right, frameSize }) => {
    renderSegment(generatedCountBond(total, left, right));
    const svg = q('svg[data-kind="count_bond"]')!;
    const counters = Array.from(svg.querySelectorAll("[data-counter]"));
    expect(counters).toHaveLength(frameSize);
    expect(counters.every((circle) =>
      Number(circle.getAttribute("cx")) + Number(circle.getAttribute("r")) <= 170,
    )).toBe(true);
    const nodes = ["bond-total-node", "bond-left-node", "bond-right-node"]
      .map((id) => svg.querySelector(`[data-testid="${id}"]`)!);
    expect(nodes.every((circle) =>
      Number(circle.getAttribute("cx")) - Number(circle.getAttribute("r")) >= 190,
    )).toBe(true);

    click(button("Skip to my turn"));
    const views = Array.from(host.querySelectorAll('svg[data-kind="count_bond"]'));
    const miniViews = views.filter((view) => view.classList.contains("max-h-28"));
    expect(miniViews).toHaveLength(3);
    expect(views.filter((view) => !view.classList.contains("max-h-28"))).toHaveLength(1);
    for (const miniView of miniViews) {
      expect(miniView.querySelector('[data-testid="bond-total-label"]')?.getAttribute("font-size")).toBe("26");
    }
  });

  it("does not print coordinate labels beside guided-choice dots", () => {
    const coordinate = generateTeachingSegment({
      kind: "coordinate",
      point: { x: 3, y: 2 },
      scoredPoint: { x: 2, y: 4 },
    }, { segmentId: "web-coordinate-choice" });
    if (!coordinate) throw new Error("Could not generate coordinate teaching segment");
    renderSegment(coordinate);
    click(button("Skip to my turn"));
    const choiceButtons = Array.from(host.querySelectorAll('[data-testid^="teaching-choice-"]'));
    expect(choiceButtons).toHaveLength(3);
    for (const choice of choiceButtons) {
      expect(choice.querySelectorAll("svg text")).toHaveLength(0);
      expect(choice.querySelector('[data-testid^="coordinate-label-"]')).toBeNull();
    }
  });

  it("draws both equal-angle ray pairs in the misconception picture", () => {
    const segment = generateTeachingSegment({ kind: "angle", scoredTarget: 70 }, { segmentId: "web-angle-overlay" });
    if (!segment || segment.model.kind !== "angle") throw new Error("Could not generate angle teaching segment");
    renderSegment(segment);
    click(button("Skip to my turn"));
    for (const choice of Array.from(host.querySelectorAll('[data-testid^="teaching-choice-"]'))) {
      expect(choice.querySelector('[data-testid="angle-right-mark"]')).toBeNull();
      expect(choice.querySelector('[data-testid="angle-measure"]')).not.toBeNull();
    }
    click(q(`[data-testid=teaching-choice-${segment.model.guided.correct}]`));
    click(q("[data-testid=teaching-guided-next]"));
    expect(q("[data-testid=angle-overlay-base]")).not.toBeNull();
    expect(q("[data-testid=angle-overlay-ray]")).not.toBeNull();
  });

  it("shows rise and run separately from the slope value", () => {
    const segment = generateTeachingSegment({
      kind: "linear_function", points: [[0, 0], [2, 3]], scoredPoints: [[0, 1], [2, 2]],
    }, { segmentId: "web-linear-rise-run" });
    if (!segment || segment.model.kind !== "linear_function") throw new Error("Could not generate linear-function teaching segment");
    renderSegment(segment);
    click(q("[data-testid=teaching-next]"));
    expect(q("[data-testid=function-rise-run]")?.textContent).toContain("rise");
    expect(q("[data-testid=function-slope]")).toBeNull();
    click(q("[data-testid=teaching-next]"));
    expect(q("[data-testid=function-slope]")?.textContent).toBe(slopeLabel(segment.model.beats[2]!.state));
    expect(q("[data-testid=function-rise-run]")?.textContent).not.toContain("=");
  });

  it("renders guided and fresh linear-function prompt pictures at full size", () => {
    const segment = generateTeachingSegment({
      kind: "linear_function", points: [[0, 0], [2, 3]], scoredPoints: [[0, 1], [2, 2]],
    }, { segmentId: "web-linear-prompt-size" });
    if (!segment || segment.model.kind !== "linear_function") throw new Error("Could not generate linear-function teaching segment");
    renderSegment(segment);
    const expectFullPromptPicture = () => {
      const view = q('svg[data-kind="linear_function"]');
      expect(view?.classList.contains("max-h-28")).toBe(false);
      expect(view?.classList.contains("max-h-56")).toBe(true);
      expect(q('[data-testid="function-rise-run"]')?.getAttribute("font-size")).toBe("13");
    };

    click(button("Skip to my turn"));
    expectFullPromptPicture();
    click(q(`[data-testid=teaching-choice-${segment.model.guided.correct}]`));
    click(q("[data-testid=teaching-guided-next]"));
    click(q("[data-testid=teaching-claim-no]"));
    click(q("[data-testid=teaching-reteach]"));
    const next = q("[data-testid=teaching-next]");
    if (next) click(next);
    click(q("[data-testid=teaching-your-turn]"));
    expectFullPromptPicture();
  });
});

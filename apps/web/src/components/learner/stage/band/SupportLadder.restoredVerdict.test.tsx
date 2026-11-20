// @vitest-environment jsdom
/**
 * Band support-ladder host-verdict seam — D01 §1 fix 9 (verify-8 F1). The
 * host (`useLessonSession`) lands a verdict for an attempt it rebuilt from
 * the device record after a tab restore and resent itself (`restored: true`).
 * No ladder of this instance holds that response, so the ladder runs such a
 * verdict exactly like a live landing: miss #1 cards the server's
 * `revealHint` and keeps the retry open, support opens solve-together, a
 * right answer is the win — once per attempt key, never after the activity
 * resolved. The fix-1 rule is unchanged: an UNMARKED host verdict is applied
 * only while the ladder holds an unverified response.
 *
 * Exercised through the real host (`BandActivity` → `useSupportLadder` →
 * `FractionLine` + `BandSupportRail`) on the real fourths scene, with the
 * real English catalog.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BAND_SCENES } from "@aivo/content-pack/scenes";
import { projectSceneForClient } from "@aivo/content-pack/scene-client";
import { type SceneSpec } from "@aivo/content-pack/scene-spec";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { BandActivity, type BandActivityProps, type BandSubmitResult } from "./index";

vi.mock("next-intl", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const messages = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages", "en.json"), "utf8"));
  return {
    useTranslations: (namespace: string) => (key: string, values?: Record<string, string | number>) => {
      let node: unknown = messages;
      for (const segment of `${namespace}.${key}`.split(".")) {
        node = node && typeof node === "object" ? (node as Record<string, unknown>)[segment] : undefined;
      }
      if (typeof node !== "string") return key;
      return node.replace(/\{(\w+)\}/g, (_match, name: string) => String(values?.[name] ?? `{${name}}`));
    },
  };
});

const tutor: TutorShellIdentity = {
  slug: "nova",
  name: "Nova",
  emoji: "🚀",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
  promise: "We figure it out together",
  shell: "default",
};

/** The fourths number line: nudge / oops / win all authored on the STORED scene. */
const stored: SceneSpec = BAND_SCENES.find((s) => s.sceneId === "band-fracline")!;
const scene = projectSceneForClient(stored);
const DENOM = (stored.bandActivity as { denominator: number }).denominator;
const RIGHT = (stored.bandActivity as { numerator: number }).numerator;
const WRONG = RIGHT === 1 ? 2 : 1;
const HINT = "Count the hops: 1/4… 2/4… 3/4. Stop there!";
const ANOTHER = "Say it as a walk: 0, then three of the four equal steps toward 1.";
const WIN = "3/4 found! Three hops of one-fourth each.";
const FEEDBACK = "Not quite — count the hops from zero.";

type HostVerdict = NonNullable<BandActivityProps["hostVerdict"]>;
const wrong = (attemptKey: string, restored?: boolean): HostVerdict => ({
  attemptKey,
  verdict: { result: "incorrect", reveal: null, feedback: FEEDBACK, revealHint: HINT, revealAnotherWay: null },
  ...(restored ? { restored: true } : {}),
});
const support = (attemptKey: string, restored?: boolean): HostVerdict => ({
  attemptKey,
  verdict: {
    result: "support",
    reveal: { sceneResponse: { value: RIGHT } },
    feedback: "together",
    revealHint: HINT,
    revealAnotherWay: ANOTHER,
  },
  ...(restored ? { restored: true } : {}),
});
const correct = (attemptKey: string, restored?: boolean): HostVerdict => ({
  attemptKey,
  verdict: { result: "correct", reveal: null, feedback: WIN, revealHint: null, revealAnotherWay: null },
  ...(restored ? { restored: true } : {}),
});

let container: HTMLDivElement;
let root: Root;
let onLearnerEvent: ReturnType<typeof vi.fn>;
let onSubmit: ReturnType<typeof vi.fn>;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  onLearnerEvent = vi.fn();
  onSubmit = vi.fn(async (): Promise<BandSubmitResult> => null);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(hostVerdict: HostVerdict | null, awaitingNext = false) {
  act(() =>
    root.render(
      <BandActivity
        scene={scene}
        tutor={tutor}
        awaitingNext={awaitingNext}
        sound={{ cue: vi.fn(), count: vi.fn(), note: vi.fn() }}
        onSubmit={onSubmit as unknown as BandActivityProps["onSubmit"]}
        onLearnerEvent={onLearnerEvent}
        online
        hostVerdict={hostVerdict}
      />,
    ),
  );
}

const flush = () =>
  act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

const text = () => container.textContent ?? "";
const tick = (i: number) => container.querySelector<HTMLButtonElement>(`button[aria-label="Tick ${i} of ${DENOM}"]`)!;
const buttons = () => [...container.querySelectorAll<HTMLButtonElement>("button")];
const check = () => buttons().find((b) => b.textContent?.includes("Check"))!;
const stuck = () => buttons().find((b) => b.textContent?.includes("I'm stuck"))!;
const submitEvents = () => onLearnerEvent.mock.calls.filter((c) => c[0] === "stage_answer_submit").map((c) => c[1]);
const helpEvents = () => onLearnerEvent.mock.calls.filter((c) => c[0] === "stage_help_request").map((c) => c[1]);

describe("useSupportLadder — a RESTORED host verdict runs through the fresh ladder (fix 9)", () => {
  it("wrong #1: the server's revealHint cards itself, the miss tone shows, the interface's line reads the scene's oops, one event, one auto rung — once per key however often re-published; the retry stays open and the next check reports hint level 1", async () => {
    render(null);
    expect(text()).not.toContain(HINT);
    render(wrong("k-restored", true));
    await flush();

    expect(text(), "the hint the server recorded as level 1 is on the page").toContain(HINT);
    expect(text()).toContain("Hint: ");
    expect(text()).toContain("Keep going: ");
    expect(text(), "the interface's status line: the scene's oops").toContain(stored.oops!);
    expect(submitEvents()).toEqual([expect.objectContaining({ verdict: "incorrect", attempts: 1 })]);
    expect(helpEvents()).toEqual([expect.objectContaining({ rung: 0, served: true, auto: true })]);

    // Re-published (a re-render with the same key): nothing twice.
    render(wrong("k-restored", true));
    await flush();
    expect(submitEvents()).toHaveLength(1);
    expect(helpEvents()).toHaveLength(1);
    expect(text().split(HINT).length - 1, "one hint card").toBe(1);

    // The retry is open: a tap takes, Check opens, and the ladder reports the rung the server is on.
    expect(stuck().disabled).toBe(false);
    act(() => tick(RIGHT).click());
    expect(check().disabled).toBe(false);
    act(() => check().click());
    await flush();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][1], "hintsUsed = the level the server already recorded").toEqual({ hintsUsed: 1 });
  });

  it("support (wrong #2 on the server): solve-together with the another-way card and the SERVER's revealed answer, the activity resolves", async () => {
    render(null);
    render(support("k-support", true));
    await flush();
    expect(text()).toContain(ANOTHER);
    expect(text()).toContain("Together we got it: ");
    expect(container.querySelector('[data-testid="band-revealed-answer"]')?.textContent).toBe(`The answer is ${RIGHT}`);
    expect(submitEvents()).toEqual([expect.objectContaining({ verdict: "support", attempts: 1 })]);
    expect(stuck().disabled, "resolved: the activity locks").toBe(true);
  });

  it("correct: the win line with the verdict's feedback, the activity resolves (tap ignored, Check closed, I'm stuck off), one event", async () => {
    render(null);
    render(correct("k-correct", true));
    await flush();
    expect(text()).toContain(WIN);
    expect(text()).toContain("You got it: ");
    expect(text(), "the interface's status line: the win").toContain(WIN);
    expect(submitEvents()).toEqual([expect.objectContaining({ verdict: "correct", attempts: 0 })]);
    act(() => tick(WRONG).click());
    expect(check().disabled).toBe(true);
    expect(stuck().disabled).toBe(true);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("control (fix-1 rule unchanged): an UNMARKED host verdict on a ladder holding nothing is not applied", async () => {
    render(null);
    render(wrong("k-live"));
    await flush();
    expect(text()).not.toContain(HINT);
    expect(text()).not.toContain(FEEDBACK);
    expect(submitEvents()).toHaveLength(0);
    expect(helpEvents()).toHaveLength(0);
    // And the key is spent: marking it later does not apply it either (once per key).
    render(wrong("k-live", true));
    await flush();
    expect(submitEvents()).toHaveLength(0);
  });

  it("never after the activity resolved: a restored verdict for a later key is dropped once the ladder landed a win", async () => {
    onSubmit.mockResolvedValueOnce({ result: "correct", reveal: null, feedback: WIN, revealHint: null, revealAnotherWay: null });
    render(null);
    act(() => tick(RIGHT).click());
    act(() => check().click());
    await flush();
    expect(text()).toContain(WIN);
    expect(submitEvents()).toHaveLength(1);
    render(wrong("k-late", true));
    await flush();
    expect(text()).not.toContain(HINT);
    expect(submitEvents()).toHaveLength(1);
  });
});

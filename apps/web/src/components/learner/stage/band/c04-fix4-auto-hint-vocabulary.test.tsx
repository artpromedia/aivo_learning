// @vitest-environment jsdom
/**
 * C04 fix 4 (verify-4 F1) — the band ladder's auto-served nudge rides the
 * learner-event stream as CLIENT vocabulary.
 *
 * Fix 4 narrowed the `/event` wire vocabulary to `CLIENT_SHELL_EVENT_TYPES`;
 * `scaffold_applied` is a runtime-owned receipt row (the answer transaction
 * writes `<attemptKey>:scaffold` itself when a verdict reveals a hint), so
 * the three client emits of it (`useSupportLadder.autoHint` ×2,
 * `StageScene.handleRejectedDrop`) drew a guaranteed 400 that nothing
 * queued, rendered or logged. They now emit `stage_help_request` at rung 0
 * flagged `auto` with the reason — the same event the manual rungs use —
 * so the auto-hint telemetry lands and the tutor agent never counts a
 * client copy of the scaffold next to the runtime's own row.
 *
 *   1. Miss #1 whose verdict SERVED the hint: no server round trip, the
 *      nudge is carded, the stream ends with the flagged help request, and
 *      every event on it is a client type the wire schema accepts as the
 *      hook posts it.
 *   2. Miss #1 whose verdict carried no hint: the ladder asks the server
 *      once (`onStuck`), cards what it served, same flagged event.
 *   3. A manual "I'm stuck" afterwards is NOT flagged auto.
 *   4. `scaffold_applied` never appears on the stream.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import fs from "node:fs";
import path from "node:path";
import { BAND_SCENES } from "@aivo/content-pack/scenes";
import { evaluateSceneAnswer, type SceneResponse } from "@aivo/content-pack/scene-answer";
import { projectSceneForClient } from "@aivo/content-pack/scene-client";
import { type SceneSpec } from "@aivo/content-pack/scene-spec";
import { isClientShellEventType, nextStuckSupport, sceneToStep, shellEventRequestSchema, type TutorShellIdentity } from "@aivo/lesson-shell";
import { BandActivity, type BandSubmitResult, type StuckSupport } from "./index";

vi.mock("next-intl", async () => {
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

type Event = { type: string; payload: Record<string, string | number | boolean> };

/** The runtime's verdict for a wrong CHECK, with or without a served hint. */
function fakeBackend(stored: SceneSpec, opts: { serveHintOnVerdict: boolean }) {
  const step = sceneToStep(stored);
  let hintLevel = 0;
  const onSubmit = vi.fn(async ({ sceneResponse }: { sceneResponse: SceneResponse }): Promise<BandSubmitResult> => {
    const verdict = evaluateSceneAnswer(stored, sceneResponse);
    if (verdict !== "incorrect") return { result: verdict, reveal: null, feedback: stored.win ?? "yes", revealHint: null, revealAnotherWay: null };
    if (opts.serveHintOnVerdict) hintLevel = Math.max(hintLevel, 1);
    return {
      result: "incorrect",
      reveal: null,
      feedback: "again",
      revealHint: opts.serveHintOnVerdict ? (step.hints[0] ?? null) : null,
      revealAnotherWay: null,
    };
  });
  const onStuck = vi.fn(async (): Promise<StuckSupport | null> => {
    const support = nextStuckSupport(step, hintLevel);
    hintLevel = Math.max(hintLevel, support.nextHintLevel);
    return { kind: support.kind, text: support.text };
  });
  return { onSubmit, onStuck };
}

const flush = () =>
  act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

let container: HTMLDivElement;
let root: Root;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

function buttonByText(text: string): HTMLButtonElement {
  const btn = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find((b) => b.textContent?.includes(text));
  if (!btn) throw new Error(`no button containing "${text}"`);
  return btn;
}
function buttonByLabel(label: string): HTMLButtonElement {
  const btn = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (!btn) throw new Error(`no button labelled "${label}"`);
  return btn;
}

/** The body `useLessonSession.stageEvent` posts for one learner event. */
function hookBody(e: Event) {
  return { eventType: e.type, stepId: "scene-step", payload: e.payload, clientEventId: "11111111-2222-4333-8444-555555555555" };
}

function expectClientStream(events: Event[]) {
  expect(events.length).toBeGreaterThan(0);
  for (const e of events) {
    expect(isClientShellEventType(e.type), e.type).toBe(true);
    const parsed = shellEventRequestSchema.safeParse(hookBody(e));
    expect(parsed.success, `${e.type}: ${parsed.success ? "" : parsed.error.issues.map((i) => i.message).join("; ")}`).toBe(true);
  }
  expect(events.map((e) => e.type)).not.toContain("scaffold_applied");
}

const scene = BAND_SCENES.find((s) => s.sceneId === "band-fracline-eighths")!;

function mount(backend: ReturnType<typeof fakeBackend>, events: Event[]) {
  act(() =>
    root.render(
      <BandActivity
        scene={projectSceneForClient(scene)}
        tutor={tutor}
        awaitingNext={false}
        sound={{ cue: vi.fn(), count: vi.fn(), note: vi.fn() }}
        onSubmit={backend.onSubmit}
        onLearnerEvent={(type, payload) => events.push({ type, payload })}
        onStuck={backend.onStuck}
      />,
    ),
  );
}

async function missOnce() {
  act(() => buttonByLabel("Tick 5 of 8").click());
  await flush();
  act(() => buttonByText("Check").click());
  await flush();
  await flush();
}

describe("C04 fix 4: the auto hint is a client-vocabulary stage_help_request, never a client-written scaffold_applied", () => {
  it("miss #1 with the hint SERVED on the verdict: no round trip, the nudge is carded, the stream ends with stage_help_request {rung 0, served, auto, reason}", async () => {
    const backend = fakeBackend(scene, { serveHintOnVerdict: true });
    const events: Event[] = [];
    mount(backend, events);
    await missOnce();

    expect(backend.onSubmit).toHaveBeenCalledTimes(1);
    expect(backend.onStuck).not.toHaveBeenCalled();
    expect(container.textContent).toContain(scene.nudge!);
    expect(events.map((e) => e.type)).toEqual(["stage_answer_submit", "stage_help_request"]);
    expect(events[1]!.payload).toEqual({ sceneId: scene.sceneId, rung: 0, served: true, auto: true, reason: "wrong_answer_auto_hint" });
    expectClientStream(events);
  });

  it("miss #1 with NO hint on the verdict: the ladder asks the server once and emits the same flagged help request; a manual I'm stuck afterwards is not flagged auto", async () => {
    const backend = fakeBackend(scene, { serveHintOnVerdict: false });
    const events: Event[] = [];
    mount(backend, events);
    await missOnce();

    expect(backend.onStuck).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain(scene.nudge!);
    expect(events.map((e) => e.type)).toEqual(["stage_answer_submit", "stage_help_request"]);
    expect(events[1]!.payload).toEqual({ sceneId: scene.sceneId, rung: 0, served: true, auto: true, reason: "wrong_answer_auto_hint" });

    act(() => buttonByText("I'm stuck").click());
    await flush();
    expect(backend.onStuck).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain(scene.another!);
    const manual = events[events.length - 1]!;
    expect(manual.type).toBe("stage_help_request");
    expect(manual.payload).toEqual({ sceneId: scene.sceneId, rung: 1, served: true });
    expect("auto" in manual.payload).toBe(false);
    expectClientStream(events);
  });

  it("the auto hint is emitted once per activity even across a second miss", async () => {
    const backend = fakeBackend(scene, { serveHintOnVerdict: true });
    const events: Event[] = [];
    mount(backend, events);
    await missOnce();
    act(() => buttonByLabel("Tick 5 of 8").click());
    await flush();
    act(() => buttonByText("Check").click());
    await flush();
    await flush();

    expect(backend.onSubmit).toHaveBeenCalledTimes(2);
    const autoHints = events.filter((e) => e.type === "stage_help_request" && e.payload.auto === true);
    expect(autoHints).toHaveLength(1);
    expectClientStream(events);
  });
});

// @vitest-environment jsdom
/**
 * C04 verifier probe (round 4) — the shipped web client must never emit a
 * RUNTIME-OWNED shell event type on the learner-event stream.
 *
 * Fix 4 narrowed the `/event` wire vocabulary to `CLIENT_SHELL_EVENT_TYPES`
 * (both runtimes answer 400 `invalid_event` for `scaffold_applied`,
 * `response_submitted`, …) on the claim that "every event the shipped hook /
 * mobile stage posts stays accepted". The learner-event stream is posted
 * verbatim by the hook (`useLessonSession.stageEvent` → `eventType: type as
 * never` → `sendLessonShellEventDurable`, fire-and-forget), so a component
 * that emits a runtime-owned type now draws a guaranteed 400 that nothing
 * queues, renders or logs client-side, and the typecheck cannot see it
 * through the cast.
 *
 *   1. Real `BandActivity` on a real band scene: miss #1 auto-reveals the
 *      nudge — every event on the stream must be a client-postable type and
 *      must parse under the wire schema exactly as the hook posts it.
 *   2. Source pin: `StageScene.tsx` and `useSupportLadder.ts` emit no
 *      runtime-owned type (the wrong-drop nudge path is not reachable from
 *      jsdom without a DnD harness, so the pin stands in for it).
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
import {
  RUNTIME_OWNED_SHELL_EVENT_TYPES,
  isClientShellEventType,
  nextStuckSupport,
  sceneToStep,
  shellEventRequestSchema,
  type TutorShellIdentity,
} from "@aivo/lesson-shell";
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

function fakeBackend(stored: SceneSpec) {
  const step = sceneToStep(stored);
  let misses = 0;
  let hintLevel = 0;
  const onSubmit = vi.fn(async ({ sceneResponse }: { sceneResponse: SceneResponse }): Promise<BandSubmitResult> => {
    const verdict = evaluateSceneAnswer(stored, sceneResponse);
    if (verdict !== "incorrect") return { result: verdict, reveal: null, feedback: stored.win ?? "yes", revealHint: null, revealAnotherWay: null };
    misses += 1;
    hintLevel = Math.max(hintLevel, 1);
    return misses >= 2
      ? { result: "support", reveal: null, feedback: "together", revealHint: step.hints[Math.min(1, step.hints.length - 1)] ?? null, revealAnotherWay: step.anotherWay ?? null }
      : { result: "incorrect", reveal: null, feedback: "again", revealHint: step.hints[0] ?? null, revealAnotherWay: null };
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
function hookBody(type: string, payload: Record<string, string | number | boolean>) {
  return { eventType: type, stepId: "scene-step", payload, clientEventId: "11111111-2222-4333-8444-555555555555" };
}

describe("C04 verify-4 probe: the shipped client never emits a runtime-owned shell event type", () => {
  it("band ladder miss #1 (auto nudge): every learner event is a client-postable type that the wire schema accepts as the hook posts it", async () => {
    const scene = BAND_SCENES.find((s) => s.sceneId === "band-fracline-eighths")!;
    const backend = fakeBackend(scene);
    const events: Array<{ type: string; payload: Record<string, string | number | boolean> }> = [];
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

    act(() => buttonByLabel("Tick 5 of 8").click());
    await flush();
    act(() => buttonByText("Check").click());
    await flush();
    await flush();

    expect(backend.onSubmit).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain(scene.nudge!);
    expect(events.length).toBeGreaterThan(0);

    const refused = events
      .map((e) => ({ ...e, parsed: shellEventRequestSchema.safeParse(hookBody(e.type, e.payload)) }))
      .filter((e) => !isClientShellEventType(e.type) || !e.parsed.success)
      .map((e) => `${e.type} → ${e.parsed.success ? "client type" : e.parsed.error.issues.map((i) => i.message).join("; ")}`);
    expect(
      refused,
      `learner events the hook posts verbatim through /event that BOTH runtimes now answer 400 invalid_event for (stream: ${events.map((e) => e.type).join(", ")})`,
    ).toEqual([]);
  });

  it("StageScene.tsx and useSupportLadder.ts emit no runtime-owned type on the learner-event stream (source pin)", () => {
    const files = [
      path.join(process.cwd(), "src/components/learner/stage/StageScene.tsx"),
      path.join(process.cwd(), "src/components/learner/stage/band/useSupportLadder.ts"),
    ];
    const owned = RUNTIME_OWNED_SHELL_EVENT_TYPES.join("|");
    const pattern = new RegExp(`\\b(?:emit|emitEvent|onLearnerEvent\\??\\.?)\\(\\s*["'\`](${owned})["'\`]`, "g");
    const hits: string[] = [];
    for (const file of files) {
      const src = fs.readFileSync(file, "utf8");
      src.split("\n").forEach((line, i) => {
        if (pattern.test(line)) hits.push(`${path.relative(process.cwd(), file)}:${i + 1}: ${line.trim()}`);
        pattern.lastIndex = 0;
      });
    }
    expect(hits, "shipped emits of a type the /event routes refuse since C04 fix 4").toEqual([]);
  });
});

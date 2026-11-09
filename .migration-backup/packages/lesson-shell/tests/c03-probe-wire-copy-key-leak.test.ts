/**
 * C03 verifier probe (round 0, re-run) — the projection strips the scene
 * SCORING FIELDS, but the scene's own COPY on the same wire object states
 * the value those fields held.
 *
 * `projectSceneForClient` removes `answer.expected` / `answer.correct` /
 * `bandActivity.missing` and keeps `win` / `nudge` / `another` / `oops` /
 * `greet` as "renderable copy". For the authored band scenes the copy IS the
 * key: `win: "x = 4. …"` (balance, expected {x: 4}), `win: "(2, 4) placed —
 * and 4 × 3 = 12 square units"` (coordplot, expected {x: 2, y: 4, area: 12},
 * missing corner [2, 4]), `nudge: "… so m = 2. …"` / `win: "y = 2x − 1"`
 * (funcgraph, expected {m: 2, b: -1}), `win: "5 astronauts — you counted
 * every one!"` (choice, correct 5 of [4, 5, 6]). A learner reading the
 * payload copies the value out of the copy and submits it through the real
 * answer route — exactly the attack the audit described — and, because the
 * band ladder charges hints on the CLIENT (it never posts `hint_requested`),
 * with `hintsUsed: 0` for full independent credit.
 *
 * The assertions are remedy-agnostic: either the copy that states the value
 * is not on the wire (moved to the verdict / the server ladder), or it no
 * longer states the value.
 *
 * The second block is the same class on ORDINARY keyed choice steps
 * (A06-inherited carve-out "a scaffold is not the answer"): `feedbackRight`
 * / `anotherWay` / `hints[]` that name exactly the correct choice text and
 * none of the wrong ones. The server already returns `feedback` on the
 * verdict, so `feedbackRight` need not travel before the answer at all.
 */
import { describe, expect, it } from "vitest";
import { projectSceneForClient, type ClientSceneSpec } from "@aivo/content-pack/scene-client";
import { ALL_TUTORS_SCENES, BAND_SCENES, SEED_SCENES } from "@aivo/content-pack/scenes";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import { projectStepForClient } from "../src/answer-key.js";
import { getAllTemplates, HOMEWORK_TEMPLATE } from "../src/templates/index.js";

const uniqueScenes = (): SceneSpec[] => {
  const seen = new Map<string, SceneSpec>();
  for (const s of [...SEED_SCENES, ...ALL_TUTORS_SCENES, ...BAND_SCENES]) if (!seen.has(s.sceneId)) seen.set(s.sceneId, s);
  return [...seen.values()];
};
const TEMPLATES = [...getAllTemplates(), HOMEWORK_TEMPLATE];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** `val` appears as a whole token (not inside a longer number/word). */
const hasToken = (text: string, val: string) => new RegExp(`(^|[^\\p{L}\\p{N}/])${esc(val)}(?![\\p{L}\\p{N}/])`, "iu").test(text);
/** Unicode minus and hyphen both read as a sign. */
const numTok = (n: number) => (n < 0 ? `[−-]\\s*${esc(String(Math.abs(n)))}` : esc(String(n)));

/**
 * Copy fields a client receives BEFORE answering that are not the problem
 * statement (`prompt` is the stimulus by design and is excluded).
 */
function wireCopy(scene: ClientSceneSpec): Array<[string, string]> {
  return (["win", "nudge", "another", "oops", "greet"] as const).flatMap((f) => (scene[f] ? [[f, scene[f]!] as [string, string]] : []));
}

/** Wire copy that states the server-held value of a keyed scene, in answer form. */
export function sceneCopyKeyLeaks(stored: SceneSpec, wire: ClientSceneSpec): string[] {
  const a = stored.answer;
  const leaks: string[] = [];
  for (const [field, text] of wireCopy(wire)) {
    if (a.kind === "values") {
      for (const [name, value] of Object.entries(a.expected)) {
        // "x = 4", "m = 2", "b = 0"
        if (new RegExp(`(^|[^\\p{L}])${esc(name)}\\s*=\\s*${numTok(value)}(?![\\p{N}])`, "iu").test(text)) leaks.push(`${field}: "${text}" states ${name} = ${value}`);
      }
      // "(2, 4)" — a coordinate pair equal to the expected x/y (coordplot's stripped missing corner)
      if ("x" in a.expected && "y" in a.expected) {
        if (new RegExp(`\\(\\s*${numTok(a.expected.x)}\\s*,\\s*${numTok(a.expected.y)}\\s*\\)`, "u").test(text)) leaks.push(`${field}: "${text}" states the corner (${a.expected.x}, ${a.expected.y})`);
      }
      // "y = 2x − 1" — the whole line for a funcgraph
      if ("m" in a.expected && "b" in a.expected) {
        if (new RegExp(`y\\s*=\\s*${numTok(a.expected.m)}\\s*x\\s*(?:[+−-]\\s*${esc(String(Math.abs(a.expected.b)))})?`, "iu").test(text) && (a.expected.b === 0 || /[+−-]/.test(text))) {
          leaks.push(`${field}: "${text}" states the line y = ${a.expected.m}x ${a.expected.b < 0 ? "−" : "+"} ${Math.abs(a.expected.b)}`);
        }
      }
    } else if (a.kind === "choice") {
      const key = String(a.correct);
      const others = a.options.map(String).filter((o) => o !== key);
      // The key named while NOT every option is named (naming all options is the problem statement).
      if (hasToken(text, key) && others.some((o) => !hasToken(text, o))) leaks.push(`${field}: "${text}" names the keyed option ${key} (options ${a.options.join("/")})`);
    } else if (a.kind === "count") {
      // A count whose target the PROMPT names is a visible instruction ("Do 5
      // frog jumps", "tap the tick where 3/4 lives" — the numerator IS the
      // count, and a fracline's `bandActivity.numerator` travels anyway): not a leak.
      if (hasToken(wire.prompt, String(a.target)) || new RegExp(`(^|\\D)${esc(String(a.target))}/\\d`).test(wire.prompt)) continue;
      if (hasToken(text, String(a.target))) leaks.push(`${field}: "${text}" states the target count ${a.target}`);
    }
  }
  return leaks;
}

describe("C03 probe: keyed scene copy on the wire must not state the server-held value", () => {
  it("no win / nudge / another / oops / greet on a projected keyed scene states its expected value, keyed option or hidden corner", () => {
    const failures: string[] = [];
    let keyed = 0;
    for (const scene of uniqueScenes()) {
      if (scene.answer.kind !== "values" && scene.answer.kind !== "choice" && scene.answer.kind !== "count") continue;
      keyed += 1;
      const wire = projectSceneForClient(scene);
      for (const leak of sceneCopyKeyLeaks(scene, wire)) failures.push(`${scene.sceneId} [${scene.answer.kind}] ${leak}`);
    }
    expect(keyed).toBeGreaterThan(5);
    expect(failures, `${failures.length} copy leak(s) on projected keyed scenes:\n  ${failures.join("\n  ")}`).toEqual([]);
  });

  it("the scene steps every authored template serves carry no such copy either (the wire the learner actually receives)", () => {
    const failures: string[] = [];
    for (const template of TEMPLATES) {
      for (const stored of template.lesson.steps) {
        if (!stored.scene || !["values", "choice", "count"].includes(stored.scene.answer.kind)) continue;
        const wire = projectStepForClient(stored).scene!;
        for (const leak of sceneCopyKeyLeaks(stored.scene, wire)) failures.push(`${template.id}/${stored.id} (masteryDelta ${stored.masteryDelta ?? "default"}) ${leak}`);
      }
    }
    expect(failures, `${failures.length} served template scene(s) leak the key through copy:\n  ${failures.join("\n  ")}`).toEqual([]);
  });
});

describe("C03 probe (A06-inherited class): ordinary keyed choice steps", () => {
  it("feedbackRight / anotherWay / hints on the wire do not name exactly the correct choice and none of the wrong ones", () => {
    const failures: string[] = [];
    let keyedSteps = 0;
    for (const template of TEMPLATES) {
      for (const stored of template.lesson.steps) {
        if (stored.scene) continue;
        if (!["mcq", "guided", "exit"].includes(stored.kind)) continue;
        const choices = stored.choices ?? [];
        const correct = choices.filter((c) => c.correct);
        if (correct.length === 0 || choices.length < 2) continue;
        keyedSteps += 1;
        const wire = projectStepForClient(stored);
        const fields: Array<[string, string | undefined]> = [
          ["feedbackRight", wire.feedbackRight],
          ["anotherWay", wire.anotherWay],
          ...(wire.hints ?? []).map((h, i) => [`hints[${i}]`, h] as [string, string]),
        ];
        const wrong = choices.filter((c) => !c.correct).map((c) => c.t);
        for (const [field, text] of fields) {
          if (!text) continue;
          const namesKey = correct.every((c) => hasToken(text, c.t));
          const namesAnyWrong = wrong.some((w) => hasToken(text, w));
          if (namesKey && !namesAnyWrong) failures.push(`${template.id}/${stored.id} ${field}: "${text}" -> key "${correct.map((c) => c.t).join(" | ")}" (wrong: ${wrong.join(" | ")})`);
        }
      }
    }
    expect(keyedSteps).toBeGreaterThan(100);
    expect(failures, `${failures.length} wire field(s) on ${keyedSteps} keyed choice steps name the key exclusively:\n  ${failures.join("\n  ")}`).toEqual([]);
  });
});

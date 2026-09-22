/**
 * `correctAnswerFor` must actually be correct — against the real scorer.
 *
 * This helper had been copy-pasted into four suites, each carrying a "keep
 * in sync" comment, and each having quietly drifted: the learning-svc
 * integration suites knew nothing about scene-backed steps or `move`, and
 * the golden eval fell through to an empty `{}` for the `range` and
 * `values` scene kinds — which the scorer reads as INCORRECT, not
 * "unscored". Nothing caught it, because every consumer only asserted on
 * what it already expected to happen.
 *
 * So this suite closes the loop the copies never did: feed the helper's
 * answer straight into `scoreAnswer` / `evaluateSceneAnswer` and require a
 * passing verdict, for every authored step and every scene answer kind that
 * exists in the content pack.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { evaluateSceneAnswer } from "@aivo/content-pack/scene-answer";
import { SCENE_SERVER_HELD_ANSWER_FIELDS, SCENE_SERVER_HELD_COPY_FIELDS } from "@aivo/content-pack/scene-client";
import { ALL_TUTORS_SCENES, BAND_SCENES, SEED_SCENES } from "@aivo/content-pack/scenes";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import { correctAnswerFor, correctSceneResponse } from "../src/answer-key.js";
import { scoreAnswer } from "../src/score.js";
import { getTutorShell, HOMEWORK_SHELL, TUTOR_SHELLS } from "../src/registry.js";
import { getAllTemplates, HOMEWORK_TEMPLATE } from "../src/templates/index.js";
import { sceneToStep } from "../src/scene-steps.js";
import { STEP_KINDS, STEP_SERVER_HELD_COPY_FIELDS } from "../src/types.js";

const ALL_SCENES: SceneSpec[] = [...SEED_SCENES, ...ALL_TUTORS_SCENES, ...BAND_SCENES];

describe("correctAnswerFor scores as correct against the real scorer", () => {
  it("every step of every authored template", () => {
    const templates = [...getAllTemplates(), HOMEWORK_TEMPLATE];
    expect(templates.length).toBeGreaterThan(0);
    let checked = 0;

    for (const template of templates) {
      const shell = getTutorShell(template.tutorSlug) ?? HOMEWORK_SHELL;
      for (const step of template.lesson.steps) {
        const outcome = scoreAnswer({
          step,
          shell,
          answer: correctAnswerFor(step),
          priorAttempts: 0,
          hintsUsed: 0,
        });
        expect(
          ["correct", "accepted"],
          `${template.id}/${step.id} (${step.kind}) scored ${outcome.result}`,
        ).toContain(outcome.result);
        expect(outcome.advance, `${template.id}/${step.id} did not advance`).toBe(true);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it("every scene in the content pack, played as a step", () => {
    expect(ALL_SCENES.length).toBeGreaterThan(0);
    for (const scene of ALL_SCENES) {
      const step = sceneToStep(scene);
      const shell = TUTOR_SHELLS[scene.tutor] ?? HOMEWORK_SHELL;
      const outcome = scoreAnswer({
        step,
        shell,
        answer: correctAnswerFor(step),
        priorAttempts: 0,
        hintsUsed: 0,
      });
      expect(
        ["correct", "accepted"],
        `scene ${scene.sceneId} (${scene.primitive}/${scene.answer.kind}) scored ${outcome.result}`,
      ).toContain(outcome.result);
    }
  });

  it("satisfies the deterministic scene rule for EVERY answer kind in the pack", () => {
    const byKind = new Map<string, SceneSpec>();
    for (const scene of ALL_SCENES) byKind.set(scene.answer.kind, scene);
    // The drift that shipped was exactly a missing kind, so assert coverage
    // is broad rather than trusting whichever kinds happen to be first.
    expect(byKind.size).toBeGreaterThanOrEqual(6);

    for (const [kind, scene] of byKind) {
      const verdict = evaluateSceneAnswer(scene, correctSceneResponse(scene));
      expect(verdict, `scene answer kind "${kind}" (${scene.sceneId}) → ${verdict}`).not.toBe(
        "incorrect",
      );
    }
  });

  it("a wrong response is still judged wrong (the helper is not a rubber stamp)", () => {
    const scored = ALL_SCENES.filter((s) => s.answer.kind !== "none");
    expect(scored.length).toBeGreaterThan(0);
    // An empty response is what the drifted copies actually submitted.
    const rubberStamped = scored.filter((s) => evaluateSceneAnswer(s, {}) !== "incorrect");
    expect(
      rubberStamped.map((s) => s.sceneId),
      "an empty response must NOT pass a scored scene",
    ).toEqual([]);
  });
});

describe("the one deliberate copy stays in sync", () => {
  // e2e/ is outside the pnpm workspace and cannot import this package, so it
  // keeps its own `correctResponseFor`. TypeScript's exhaustiveness check
  // guards the canonical version; nothing guards that one — hence this.
  const E2E_STEPS = fileURLToPath(new URL("../../../e2e/utils/steps.ts", import.meta.url));

  it("handles every scene answer kind the canonical helper does", () => {
    const source = readFileSync(E2E_STEPS, "utf8");
    const kinds = new Set(ALL_SCENES.map((s) => s.answer.kind));
    const missing = [...kinds].filter((k) => !source.includes(`case "${k}":`));
    expect(missing, `e2e/utils/steps.ts is missing scene answer kind(s): ${missing.join(", ")}`).toEqual([]);
  });

  it("handles every step kind that needs more than an acknowledgement", () => {
    const source = readFileSync(E2E_STEPS, "utf8");
    // Kinds whose correct answer is a real payload, not `{ acknowledged }`.
    const payloadKinds = STEP_KINDS.filter((k) =>
      ["order", "pads", "move", "speak"].includes(k),
    );
    const missing = payloadKinds.filter((k) => !source.includes(`case "${k}":`));
    expect(missing, `e2e/utils/steps.ts is missing step kind(s): ${missing.join(", ")}`).toEqual([]);
  });

  it("scans scene subtrees for exactly the server-held fields the canonical projection strips (C03)", () => {
    // The e2e black-box scanner (`wireStepKeyLeaks`) is what the deployed
    // API journeys run over every wire step on prepare and on resume. It
    // must carry the SAME per-kind table as `SCENE_SERVER_HELD_ANSWER_FIELDS`
    // — a scene answer kind added with a new key, or a field renamed, has
    // to land in both — and it must name the coordplot's missing corner.
    const source = readFileSync(E2E_STEPS, "utf8");
    for (const [kind, fields] of Object.entries(SCENE_SERVER_HELD_ANSWER_FIELDS)) {
      const row = `${kind}: [${fields.map((f) => JSON.stringify(f)).join(", ")}]`;
      expect(source, `e2e/utils/steps.ts SCENE_SERVER_HELD_ANSWER_FIELDS row "${row}"`).toContain(row);
    }
    expect(source).toContain('leaks.push("scene.bandActivity.missing")');
    // C03 fix-3: the copy channels are scanned too — scene win/nudge/another
    // and the step's feedbackRight/anotherWay/hints never precede the answer.
    for (const field of SCENE_SERVER_HELD_COPY_FIELDS) expect(source).toContain(`leaks.push("scene.${field}")`);
    for (const field of STEP_SERVER_HELD_COPY_FIELDS) expect(source).toContain(`leaks.push("${field}")`);
    // And the pre-C03 exemption is gone for good.
    expect(source).not.toMatch(/documented exception/);
  });
});

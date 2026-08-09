/**
 * Gate 4 — golden lesson-quality evaluation set (simulated learners).
 *
 * Each test simulates a LEARNER PROFILE running a full lesson through the
 * REAL deterministic engine (score.ts + machine.ts + adaptation.ts +
 * compose.ts) exactly the way the runtime drives it
 * (services/learning-svc/src/routes/lesson-shell.ts answer route:
 * scoreAnswer{priorAttempts: state.attempts, hintsUsed: max(state.hintLevel,
 * client)} → applyAnswer). No DB, no network, no LLM: this suite certifies
 * the DETERMINISTIC lesson engine only. Live-model decision quality is
 * governed separately (see docs/structured-adaptive-lessons/04-evaluation-system.md,
 * which maps every LQ-* rubric id used in the test names below).
 *
 * Rubric ids:
 *   LQ-1  independent mastery — full credit, completion, honest mastery band
 *   LQ-2  hint-ladder credit decay — ½ credit after help, wrong #1 blocks advance
 *   LQ-3  honest evidence — solve-together recorded as "support", never "correct"
 *   LQ-4  adapt HOW, never WHAT — RenderProfile changes presentation only
 *   LQ-5  no clinical-label leak in learner-visible derived strings
 *   LQ-6  idempotency — same (stepId, clientEventId) mutates state once
 *   LQ-7  pause/resume — 7-day window honoured; paused time never counted
 */
import { describe, expect, it } from "vitest";
import { ALL_TUTOR_KEYS } from "@aivo/billing-entitlements";
import { expandedSources, expandedZones } from "@aivo/content-pack/scene-answer";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import { deriveAdaptationProfile, standardRenderProfile } from "../src/adaptation.js";
import type { BrainSnapshotLike } from "../src/adaptation.js";
import { composeLesson } from "../src/compose.js";
import {
  applyAnswer,
  endBreak,
  initShellState,
  isResumable,
  pauseForExit,
  resumeShell,
  startBreak,
  tickClock,
} from "../src/machine.js";
import { getTutorShell } from "../src/registry.js";
import type { TutorShellDefinition } from "../src/registry.js";
import { scoreAnswer } from "../src/score.js";
import type { RawAnswer, ScoreOutcome } from "../src/score.js";
import { selectLesson } from "../src/select.js";
import { buildSessionSummary } from "../src/summary.js";
import { getAllTemplates } from "../src/templates/index.js";
import { NOVA_TEMPLATES } from "../src/templates/nova.js";
import { SAGE_TEMPLATES } from "../src/templates/sage.js";
import type { LessonShellState, LessonTemplate, Step } from "../src/types.js";
import { isScoredKind } from "../src/types.js";

// Same clinical/internal-label audit regex family as tests/engine.test.ts.
const FORBIDDEN =
  /\b(iep|diagnos|adhd|autis|dyslex|disabilit|deficit|percentile|functioning|low.verbal|non.verbal|pre.symbolic)\b/i;

const T0 = new Date("2026-07-01T10:00:00.000Z");

/** Access-profile learner: itemized accommodations + supported functioning floor. */
const ACCESS_PROFILE_BRAIN: BrainSnapshotLike = {
  version: 7,
  mastery_levels: { math: 0.3, ela: 0.3 },
  functioning_level_profile: { level: "SUPPORTED" },
  active_accommodations: ["read_aloud", "reduced_choices", "simplified_language", "large_text"],
};

/** Default (on-grade, no accommodations) learner for the same lessons. */
const DEFAULT_BRAIN: BrainSnapshotLike = {
  version: 7,
  mastery_levels: { math: 0.7, ela: 0.7 },
  functioning_level_profile: { level: "STANDARD" },
  active_accommodations: [],
};

// The two deep-authored anchor templates the golden set runs learner cases on.
const ANCHOR_TEMPLATES: LessonTemplate[] = [NOVA_TEMPLATES[0], SAGE_TEMPLATES[0]];

// ---------------------------------------------------------------------------
// Simulated-learner harness (pure; mirrors the learning-svc answer route)
// ---------------------------------------------------------------------------

/** A correct placements array: every non-distractor source into an accepting zone. */
function correctPlacementsFor(scene: SceneSpec): number[] {
  const sources = expandedSources(scene);
  const zones = expandedZones(scene);
  const load = zones.map(() => 0);
  return sources.map((source) => {
    if (source.category === "x") return -1; // distractors never need a home
    const zi = zones.findIndex(
      (z, i) => (z.accepts === "*" || z.accepts === source.category) && load[i] < (z.capacity ?? 1),
    );
    if (zi >= 0) load[zi] += 1;
    return zi;
  });
}

function correctAnswerFor(step: Step): RawAnswer {
  // Scene-backed steps (any kind) answer through the scene's deterministic
  // answer rule — mirrors how the Stage submits.
  if (step.scene) {
    const answer = step.scene.answer;
    switch (answer.kind) {
      case "choice":
        return { sceneResponse: { value: answer.correct } };
      case "count":
        return { sceneResponse: { value: answer.target } };
      case "placement":
        return { sceneResponse: { placements: correctPlacementsFor(step.scene) } };
      case "echo":
        return { sceneResponse: { echoed: [...answer.pattern] } };
      case "goal":
        return { sceneResponse: { reachedGoal: true } };
      default:
        return { sceneResponse: {} };
    }
  }
  switch (step.kind) {
    case "mcq":
    case "guided":
    case "exit": {
      const idx = (step.choices ?? []).findIndex((c) => c.correct);
      return { choiceIndex: idx >= 0 ? idx : 0 };
    }
    case "order":
    case "pads":
      return { order: [...(step.answer ?? [])] };
    case "move":
      // Learner-paced movement: the client submits once the target is reached.
      return { count: step.moves ?? 1 };
    case "speak":
      return { transcript: step.micSeed ?? "here is my whole answer out loud" };
    case "checkin":
    case "reflect":
      return step.choices?.length ? { choiceIndex: 0 } : { acknowledged: true };
    default:
      return { acknowledged: true };
  }
}

/** A deliberately wrong answer, or null when the step cannot be answered wrongly. */
function wrongAnswerFor(step: Step): RawAnswer | null {
  switch (step.kind) {
    case "mcq":
    case "guided":
    case "exit": {
      if (!(step.choices ?? []).some((c) => c.correct)) return null; // feelings exit = check-in
      const idx = (step.choices ?? []).findIndex((c) => !c.correct);
      return idx >= 0 ? { choiceIndex: idx } : null;
    }
    case "order": {
      if (!step.answer || step.answer.length < 2) return null;
      return { order: [...step.answer].reverse() };
    }
    case "speak":
      return { transcript: "zz" };
    default:
      return null;
  }
}

interface SimStep {
  stepId: string;
  outcome: ScoreOutcome;
}

interface SimResult {
  state: LessonShellState;
  log: SimStep[];
}

/**
 * Run a full lesson through the real engine the way the runtime does:
 * score with the tutor's real shell definition, then apply the durable
 * transition. `answerFor` lets a case script per-step behaviour (e.g. answer
 * a specific step wrongly N times).
 */
function runLesson(
  template: LessonTemplate,
  shellDef: TutorShellDefinition,
  answerFor: (step: Step, state: LessonShellState) => RawAnswer,
  mode: "lesson" | "homework" = "lesson",
): SimResult {
  const lesson = template.lesson;
  let state = initShellState({ now: T0, mode, masteryStart: 50 });
  const log: SimStep[] = [];
  let tick = 0;
  // Hard guard: no lesson needs more than steps×3 submissions (wrong #2 advances).
  const maxSubmissions = lesson.steps.length * 3;
  while (!state.completedAt && tick < maxSubmissions) {
    tick += 1;
    const step = lesson.steps[state.stepIndex];
    const answer = answerFor(step, state);
    const hintsUsed = state.hintLevel; // route: Math.max(prior.hintLevel, body.hintsUsed)
    const outcome = scoreAnswer({
      step,
      shell: shellDef,
      answer,
      priorAttempts: state.attempts,
      hintsUsed,
    });
    const applied = applyAnswer({
      state,
      lesson,
      step,
      clientEventId: `${step.id}-try${state.attempts}`,
      now: new Date(T0.getTime() + tick * 30_000),
      outcome,
      response: answer,
      hintsUsedThisStep: hintsUsed,
      skillCode: lesson.skillCode,
    });
    expect(applied.duplicate).toBe(false);
    state = applied.state;
    log.push({ stepId: step.id, outcome });
  }
  expect(state.completedAt, `${template.id}: lesson did not complete in ${maxSubmissions} submissions`).not.toBeNull();
  return { state, log };
}

// ---------------------------------------------------------------------------
// LQ-1 — independent mastery
// ---------------------------------------------------------------------------

describe("LQ-1 independent-mastery learner (everything right first try)", () => {
  it.each(ANCHOR_TEMPLATES.map((t) => [t.id, t] as const))(
    "LQ-1: %s — every scored step earns full credit and the lesson completes",
    (_id, template) => {
      const shellDef = getTutorShell(template.tutorSlug)!;
      const { state, log } = runLesson(template, shellDef, (step) => correctAnswerFor(step));

      // One submission per step, none blocked, none supported.
      expect(log).toHaveLength(template.lesson.steps.length);
      for (const { stepId, outcome } of log) {
        expect(["correct", "accepted"], `${stepId}: ${outcome.result}`).toContain(outcome.result);
        expect(outcome.advance).toBe(true);
      }
      // Full credit per score.ts: first-try correct = full masteryDelta, 1 star.
      for (const o of state.outcomes) {
        const step = template.lesson.steps.find((s) => s.id === o.stepId)!;
        if (o.result === "correct") {
          const fullDelta = step.masteryDelta ?? (step.isCheck ? 12 : 8);
          expect(o.masteryDelta, `${o.stepId}: decayed credit on a first-try correct`).toBe(fullDelta);
          expect(o.starsDelta).toBe(1);
        }
      }
      // Honest mastery movement: positive but inside the authored ~15-point band.
      expect(state.masteryEst - state.masteryStart).toBeGreaterThan(0);
      expect(state.masteryEst - state.masteryStart).toBeLessThanOrEqual(16);
      // The adult summary reports the checks honestly.
      const summary = buildSessionSummary({
        learnerId: "l1",
        learnerName: "Sim",
        shell: shellDef,
        lesson: template.lesson,
        state,
        renderProfile: standardRenderProfile(),
        now: new Date(T0.getTime() + 20 * 60_000),
        completed: true,
      });
      expect(summary.completed).toBe(true);
      expect(summary.masteryTo).toBeGreaterThan(summary.masteryFrom);
    },
  );

  it("LQ-1: every authored template (all 14 tutors + homework) completes a first-try-correct run without a wrong or support verdict", () => {
    for (const template of getAllTemplates()) {
      const shellDef = getTutorShell(template.tutorSlug)!;
      const mode = template.tutorSlug === "homework" ? "homework" : "lesson";
      const { state, log } = runLesson(template, shellDef, (step) => correctAnswerFor(step), mode);
      expect(log, `${template.id}: retries happened on a first-try-correct run`).toHaveLength(
        template.lesson.steps.length,
      );
      for (const { stepId, outcome } of log) {
        expect(
          ["correct", "accepted"],
          `${template.id}/${stepId}: golden learner got "${outcome.result}"`,
        ).toContain(outcome.result);
      }
      // Mastery movement stays in the honest band for every tutor, including
      // unscored-reflective tutors (movement 0 is correct for Muse). The
      // engine's exact guarantee (machine.ts masteryScale): the un-rounded
      // total is capped at 15; clampPct rounds masteryEst to an integer after
      // every step, adding at most 0.5 drift per credited outcome.
      const creditedOutcomes = state.outcomes.filter((o) => o.masteryDelta > 0).length;
      expect(state.masteryEst - state.masteryStart).toBeGreaterThanOrEqual(0);
      expect(state.masteryEst - state.masteryStart).toBeLessThanOrEqual(15 + 0.5 * creditedOutcomes);
    }
  });
});

// ---------------------------------------------------------------------------
// LQ-2 — hint-ladder credit decay
// ---------------------------------------------------------------------------

describe("LQ-2 hint-ladder learner (wrong → hint → right)", () => {
  // nova n6: mcq, masteryDelta 10, two authored hints, correct choice index 1.
  const novaLesson = NOVA_TEMPLATES[0].lesson;
  const n6 = novaLesson.steps.find((s) => s.id === "n6")!;
  const GRADED = getTutorShell("nova")!;

  it("LQ-2: right after a requested hint earns exactly ½ credit (score.ts policy)", () => {
    const out = scoreAnswer({ step: n6, shell: GRADED, answer: correctAnswerFor(n6), priorAttempts: 0, hintsUsed: 1 });
    expect(out.result).toBe("correct");
    expect(out.masteryDelta).toBe(Math.round((n6.masteryDelta ?? 8) * 0.5));
    expect(out.starsDelta).toBe(1);
  });

  it("LQ-2: wrong #1 blocks advance, auto-reveals hints[0], and the retry-right earns ½ credit through the full machine", () => {
    const shellDef = GRADED;
    let wrongOnce = false;
    const { state, log } = runLesson(NOVA_TEMPLATES[0], shellDef, (step) => {
      if (step.id === "n6" && !wrongOnce) {
        wrongOnce = true;
        return wrongAnswerFor(step)!;
      }
      return correctAnswerFor(step);
    });
    // Two submissions hit n6: the wrong one and the retry.
    const n6Log = log.filter((l) => l.stepId === "n6");
    expect(n6Log).toHaveLength(2);
    expect(n6Log[0].outcome).toMatchObject({ result: "incorrect", advance: false, masteryDelta: 0, starsDelta: 0 });
    expect(n6Log[0].outcome.revealHint).toBe(n6.hints[0]);
    // Retry scored with priorAttempts=1 → decayed to ½ credit, never full.
    expect(n6Log[1].outcome).toMatchObject({
      result: "correct",
      advance: true,
      masteryDelta: Math.round((n6.masteryDelta ?? 8) * 0.5),
    });
    // The durable outcome records the attempt count and the auto-hint.
    const recorded = state.outcomes.find((o) => o.stepId === "n6")!;
    expect(recorded.attempts).toBe(2);
    expect(recorded.hintsUsed).toBeGreaterThanOrEqual(1);
  });

  it("LQ-2: noHintPenalty show-steps keep full credit after exactly one hint, decay after two", () => {
    const n8 = novaLesson.steps.find((s) => s.id === "n8")!; // show/isCheck, noHintPenalty, delta 12
    expect(n8.noHintPenalty).toBe(true);
    const oneHint = scoreAnswer({ step: n8, shell: GRADED, answer: correctAnswerFor(n8), priorAttempts: 0, hintsUsed: 1 });
    expect(oneHint.masteryDelta).toBe(n8.masteryDelta);
    const twoHints = scoreAnswer({ step: n8, shell: GRADED, answer: correctAnswerFor(n8), priorAttempts: 0, hintsUsed: 2 });
    expect(twoHints.masteryDelta).toBe(Math.round((n8.masteryDelta ?? 8) * 0.5));
  });
});

// ---------------------------------------------------------------------------
// LQ-3 — honest evidence: support is never independent success
// ---------------------------------------------------------------------------

describe("LQ-3 solve-together learner (wrong twice on one step)", () => {
  it.each(ANCHOR_TEMPLATES.map((t) => [t.id, t] as const))(
    "LQ-3: %s — the supported step is recorded as \"support\" with ¼ credit, distinct from every \"correct\" outcome",
    (_id, template) => {
      const shellDef = getTutorShell(template.tutorSlug)!;
      // First practice-stage scored step that can be answered wrongly.
      const target = template.lesson.steps.find(
        (s) => s.stage === "practice" && isScoredKind(s.kind) && wrongAnswerFor(s) !== null,
      )!;
      const { state, log } = runLesson(template, shellDef, (step) =>
        step.id === target.id ? wrongAnswerFor(step)! : correctAnswerFor(step),
      );

      const targetLog = log.filter((l) => l.stepId === target.id);
      expect(targetLog).toHaveLength(2); // wrong #1 (blocked) + wrong #2 (support, advance)
      expect(targetLog[1].outcome.result).toBe("support");
      expect(targetLog[1].outcome.advance).toBe(true);
      expect(targetLog[1].outcome.revealAnotherWay).toBe(target.anotherWay ?? null);
      // ¼ credit, never full — supported success must not look like mastery.
      const fullDelta = target.masteryDelta ?? (target.isCheck ? 12 : 8);
      expect(targetLog[1].outcome.masteryDelta).toBe(Math.round(fullDelta * 0.25));
      expect(targetLog[1].outcome.starsDelta).toBe(0);

      // The durable record keeps "support" as a distinct result value.
      const supported = state.outcomes.filter((o) => o.result === "support");
      expect(supported).toHaveLength(1);
      expect(supported[0].stepId).toBe(target.id);
      expect(state.outcomes.filter((o) => o.result === "correct").map((o) => o.stepId)).not.toContain(target.id);

      // And the adult-facing summary reports it as solving together, not hides it.
      const summary = buildSessionSummary({
        learnerId: "l1",
        learnerName: "Sim",
        shell: shellDef,
        lesson: template.lesson,
        state,
        renderProfile: standardRenderProfile(),
        now: new Date(T0.getTime() + 20 * 60_000),
        completed: true,
      });
      expect(summary.flagsUsed.join(" | ")).toContain(`Solved 1 step together with ${shellDef.name}`);
    },
  );
});

// ---------------------------------------------------------------------------
// LQ-4 — adapt HOW, never WHAT
// ---------------------------------------------------------------------------

describe("LQ-4 access-profile learner (reduced choices / simplified copy / read-aloud)", () => {
  it.each(ANCHOR_TEMPLATES.map((t) => [t.id, t] as const))(
    "LQ-4: %s — RenderProfile changes presentation while objective and step identity stay identical",
    (_id, template) => {
      const tutorSlug = template.tutorSlug as (typeof ALL_TUTOR_KEYS)[number];
      const accessProfile = deriveAdaptationProfile({
        learnerTenantId: "t1",
        tutorSlug,
        brain: ACCESS_PROFILE_BRAIN,
        gradeLevel: "3",
      });
      const defaultProfile = deriveAdaptationProfile({
        learnerTenantId: "t1",
        tutorSlug,
        brain: DEFAULT_BRAIN,
        gradeLevel: "3",
      });

      // The access learner's render flags actually differ (presentation adapts)…
      expect(accessProfile.renderProfile).toMatchObject({
        readAloudAuto: true,
        reducedChoices: true,
        simplifiedCopy: true,
        largeText: true,
        chunking: true,
      });
      expect(defaultProfile.renderProfile).toMatchObject({
        readAloudAuto: false,
        reducedChoices: false,
        simplifiedCopy: false,
      });

      const composedAccess = composeLesson({ template, adaptation: accessProfile, mode: "lesson" });
      const composedDefault = composeLesson({ template, adaptation: defaultProfile, mode: "lesson" });

      // …while WHAT is taught does not: same objective, same skill, same steps.
      expect(composedAccess.lesson.objective).toBe(template.lesson.objective);
      expect(composedAccess.lesson.objective).toBe(composedDefault.lesson.objective);
      expect(composedAccess.lesson.skillCode).toBe(composedDefault.lesson.skillCode);
      expect(composedAccess.lesson.title).toBe(composedDefault.lesson.title);
      expect(composedAccess.lesson.steps).toHaveLength(composedDefault.lesson.steps.length);
      for (let i = 0; i < composedAccess.lesson.steps.length; i++) {
        const a = composedAccess.lesson.steps[i];
        const d = composedDefault.lesson.steps[i];
        expect(a.id, `step ${i} identity diverged`).toBe(d.id);
        expect(a.kind).toBe(d.kind);
        expect(a.stage).toBe(d.stage);
        expect(Boolean(a.isCheck)).toBe(Boolean(d.isCheck));
        // The correct answer never moves: same correct-choice indexes both ways.
        const correctA = (a.choices ?? []).flatMap((c, j) => (c.correct ? [j] : []));
        const correctD = (d.choices ?? []).flatMap((c, j) => (c.correct ? [j] : []));
        expect(correctA).toEqual(correctD);
      }
    },
  );

  it("LQ-4: reduced-choice subsets keep a correct answer on every scored step of every template (composed output)", () => {
    const templates = getAllTemplates();
    for (const template of templates) {
      const tutorSlug = template.tutorSlug === "homework" ? "nova" : (template.tutorSlug as (typeof ALL_TUTOR_KEYS)[number]);
      const adaptation = deriveAdaptationProfile({ learnerTenantId: "t1", tutorSlug, brain: ACCESS_PROFILE_BRAIN });
      const composed = composeLesson({
        template,
        adaptation,
        mode: template.tutorSlug === "homework" ? "homework" : "lesson",
      });
      for (const step of composed.lesson.steps) {
        if (!step.reduced || !step.choices) continue;
        const correctIdx = step.choices.flatMap((c, i) => (c.correct ? [i] : []));
        if (correctIdx.length === 0) continue; // unscored check-in chips
        expect(
          step.reduced.some((i) => correctIdx.includes(i)),
          `${template.id}/${step.id}: reducedChoices rendering drops the correct answer`,
        ).toBe(true);
      }
    }
  });

  it("LQ-4: full scaffolding (rung 3) adds a second representation without changing step identity", () => {
    const template = NOVA_TEMPLATES[0];
    const adaptation = deriveAdaptationProfile({ learnerTenantId: "t1", tutorSlug: "nova", brain: ACCESS_PROFILE_BRAIN });
    const composed = composeLesson({ template, adaptation, mode: "lesson", scaffold: { level: 3 } });
    expect(composed.lesson.steps.map((s) => s.id)).toEqual(template.lesson.steps.map((s) => s.id));
    for (const step of composed.lesson.steps) {
      if (step.hints.length > 0) {
        expect(step.anotherWay, `${step.id}: rung 3 must guarantee an anotherWay on hinted steps`).toBeTruthy();
      }
    }
  });
});

// ---------------------------------------------------------------------------
// LQ-5 — no clinical-label leak in derived learner-visible strings
// ---------------------------------------------------------------------------

describe("LQ-5 clinical-label leak audit on ENGINE-DERIVED learner strings", () => {
  it("LQ-5: brainLine, support chips, selection rationale and live feedback never leak clinical labels, for access-profile and default learners across all 14 tutors", () => {
    for (const tutorSlug of ALL_TUTOR_KEYS) {
      for (const brain of [ACCESS_PROFILE_BRAIN, DEFAULT_BRAIN, null]) {
        const profile = deriveAdaptationProfile({ learnerTenantId: "t1", tutorSlug, brain });
        const selected = selectLesson({ tutorSlug, adaptation: profile, mode: "lesson" });
        expect(selected, `${tutorSlug}: no lesson selected`).not.toBeNull();
        const derived = [
          profile.renderProfile.brainLine,
          ...profile.renderProfile.supports,
          selected!.context.learnerRationale,
        ];
        for (const s of derived) {
          expect(FORBIDDEN.test(s), `${tutorSlug}: derived learner string leaks internal label: "${s}"`).toBe(false);
        }
      }
    }
    // Live scoring feedback (encouragement / retry / solve-together lines) for a
    // struggling access-profile learner on both anchor templates.
    for (const template of ANCHOR_TEMPLATES) {
      const shellDef = getTutorShell(template.tutorSlug)!;
      let failFirstScored: string | null = null;
      const { log } = runLesson(template, shellDef, (step, state) => {
        if (isScoredKind(step.kind) && (failFirstScored === null || failFirstScored === step.id) && wrongAnswerFor(step)) {
          failFirstScored = step.id;
          if (state.attempts < 2) return wrongAnswerFor(step)!;
        }
        return correctAnswerFor(step);
      });
      for (const { stepId, outcome } of log) {
        for (const s of [outcome.feedback, outcome.revealHint ?? "", outcome.revealAnotherWay ?? ""]) {
          expect(FORBIDDEN.test(s), `${template.id}/${stepId}: feedback leaks internal label: "${s}"`).toBe(false);
        }
      }
    }
  });
});

// ---------------------------------------------------------------------------
// LQ-6 — idempotency / replay
// ---------------------------------------------------------------------------

describe("LQ-6 replayed submissions (same stepId + clientEventId)", () => {
  it.each(ANCHOR_TEMPLATES.map((t) => [t.id, t] as const))(
    "LQ-6: %s — the duplicate applies zero state change: same step, same stars, same mastery, one outcome",
    (_id, template) => {
      const shellDef = getTutorShell(template.tutorSlug)!;
      const lesson = template.lesson;
      let state = initShellState({ now: T0, mode: "lesson", masteryStart: 50 });
      // Advance to the first scored step so the replay carries real credit.
      while (!isScoredKind(lesson.steps[state.stepIndex].kind)) {
        const step = lesson.steps[state.stepIndex];
        const outcome = scoreAnswer({ step, shell: shellDef, answer: correctAnswerFor(step), priorAttempts: 0, hintsUsed: 0 });
        state = applyAnswer({
          state, lesson, step, clientEventId: `pre-${step.id}`, now: T0, outcome,
          response: correctAnswerFor(step), hintsUsedThisStep: 0, skillCode: lesson.skillCode,
        }).state;
      }
      const step = lesson.steps[state.stepIndex];
      const answer = correctAnswerFor(step);
      const outcome = scoreAnswer({ step, shell: shellDef, answer, priorAttempts: 0, hintsUsed: 0 });
      const input = {
        lesson, step, clientEventId: "evt-replay-1", outcome,
        response: answer, hintsUsedThisStep: 0, skillCode: lesson.skillCode,
      };
      const first = applyAnswer({ ...input, state, now: new Date(T0.getTime() + 60_000) });
      expect(first.duplicate).toBe(false);
      const replay = applyAnswer({ ...input, state: first.state, now: new Date(T0.getTime() + 120_000) });
      expect(replay.duplicate).toBe(true);
      expect(replay.state.stepIndex).toBe(first.state.stepIndex);
      expect(replay.state.stars).toBe(first.state.stars);
      expect(replay.state.masteryEst).toBe(first.state.masteryEst);
      expect(replay.state.outcomes).toHaveLength(first.state.outcomes.length);
      expect(replay.nextStepIndex).toBe(first.state.stepIndex);
    },
  );
});

// ---------------------------------------------------------------------------
// LQ-7 — pause / resume
// ---------------------------------------------------------------------------

describe("LQ-7 pause/resume learner", () => {
  const template = SAGE_TEMPLATES[0];
  const lesson = template.lesson;

  function midLessonState(): LessonShellState {
    const shellDef = getTutorShell(template.tutorSlug)!;
    let state = initShellState({ now: T0, mode: "lesson", masteryStart: 50 });
    for (let i = 0; i < 3; i++) {
      const step = lesson.steps[state.stepIndex];
      const answer = correctAnswerFor(step);
      const outcome = scoreAnswer({ step, shell: shellDef, answer, priorAttempts: 0, hintsUsed: 0 });
      state = applyAnswer({
        state, lesson, step, clientEventId: `p-${step.id}`,
        now: new Date(T0.getTime() + (i + 1) * 60_000),
        outcome, response: answer, hintsUsedThisStep: 0, skillCode: lesson.skillCode,
      }).state;
    }
    return state;
  }

  it("LQ-7: an in-lesson break pauses the clock and the paused interval never reaches activeMs", () => {
    let state = midLessonState();
    const before = state.activeMs;
    state = startBreak(state, new Date(T0.getTime() + 4 * 60_000));
    expect(state.paused).toBe(true);
    expect(state.breaks).toBe(1);
    // 30-minute break…
    state = endBreak(state, new Date(T0.getTime() + 34 * 60_000));
    state = tickClock(state, new Date(T0.getTime() + 35 * 60_000));
    // Only the post-break minute accrues (plus the pre-break accrual).
    expect(state.activeMs - before).toBeLessThanOrEqual(2 * 60_000);
  });

  it("LQ-7: exit mid-lesson is resumable within the 7-day window and NOT beyond it", () => {
    let state = midLessonState();
    state = pauseForExit(state, new Date(T0.getTime() + 5 * 60_000));
    expect(state.paused).toBe(true);
    const day3 = new Date(T0.getTime() + 3 * 24 * 60 * 60 * 1000);
    const day8 = new Date(T0.getTime() + 8 * 24 * 60 * 60 * 1000);
    expect(isResumable(state, lesson, day3)).toBe(true);
    expect(isResumable(state, lesson, day8)).toBe(false);
    // Resuming inside the window unpauses and keeps the learner's place.
    const resumed = resumeShell(state, day3);
    expect(resumed.paused).toBe(false);
    expect(resumed.stepIndex).toBe(state.stepIndex);
    // A resumed lesson still completes end to end.
    const shellDef = getTutorShell(template.tutorSlug)!;
    let s = resumed;
    let tick = 0;
    while (!s.completedAt && tick < lesson.steps.length * 3) {
      tick += 1;
      const step = lesson.steps[s.stepIndex];
      const answer = correctAnswerFor(step);
      const outcome = scoreAnswer({ step, shell: shellDef, answer, priorAttempts: s.attempts, hintsUsed: s.hintLevel });
      s = applyAnswer({
        state: s, lesson, step, clientEventId: `r-${step.id}-${tick}`,
        now: new Date(day3.getTime() + tick * 30_000),
        outcome, response: answer, hintsUsedThisStep: s.hintLevel, skillCode: lesson.skillCode,
      }).state;
    }
    expect(s.completedAt).not.toBeNull();
    // A never-started or completed session is not offered for resume.
    expect(isResumable(initShellState({ now: T0, mode: "lesson", masteryStart: 50 }), lesson, day3)).toBe(false);
    expect(isResumable(s, lesson, day3)).toBe(false);
  });
});

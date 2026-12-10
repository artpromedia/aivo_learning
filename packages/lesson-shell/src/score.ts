/**
 * Server-side scoring + hint ladder (design handoff §interaction rules).
 *
 * Rules:
 *  - Scored kinds: mcq / guided / order / speak / exit.
 *  - checkin / reflect / welcome / teach / intake are ACCEPTED unscored
 *    (check-ins feed the confidence signal, never correctness).
 *  - Right on first try → full masteryDelta + 1 star.
 *  - Right after any hint or miss → ½ credit ("show" steps with
 *    noHintPenalty keep full credit after exactly one hint).
 *  - Right after the item's answer was MODELLED to the learner (the stuck
 *    ladder's show-me rung, an adaptive worked example / try-with-me on
 *    this item, a task-support reveal, or an expanded explanation whose
 *    worked-example scene narrates this item — every writer of the durable
 *    `adaptive.exposedItemIds` ledger; the runtime passes `answerExposed`)
 *    → ¼ credit, the same tier as the solve-together reveal, stamped
 *    `creditBasis: "shown"`, whatever the hint count. Tapping an answer that
 *    was already worked on this item is supported practice, never
 *    independent credit (BX07).
 *  - Gentle shells accept a valid miss as tried, with no credit or reveal.
 *  - Graded shells: wrong #1 → reveal hints[0], learner retries (no advance).
 *  - Wrong #2 → "solve together" support mode: correct answer highlighted,
 *    anotherWay opens, ¼ credit, advance enabled.
 *  - Unqualified speech is recorded without correctness or mastery credit.
 *    A modelled utterance and participation are not a semantic rubric.
 *  - A `move` step (the learner-paced movement counter) is PARTICIPATION for
 *    every tutor, shell and lesson shape: whatever was submitted (a full
 *    count, a partial count, no count at all) is accepted, advances, and
 *    earns zero mastery and zero stars. The count is the learner's own tally
 *    of movement nobody observed, so it is never a motor-skill measurement
 *    and nothing is contingent on reaching the target (C7).
 *
 * The functions here are pure; the runtime owns persistence.
 */
import {
  evaluateSceneAnswer,
  deriveBandValues,
  expandedSources,
  expandedZones,
  interpretNumeric,
  type NumericInterpretation,
  type NumeralLocaleContext,
  type SceneResponse,
} from "@aivo/content-pack/scene-answer";
import { checkSubjectResponse } from "@aivo/scoring";
import type { Choice, ResponseMethod, Step, SubjectCheckReceipt } from "./types.js";
import type { TutorShellDefinition } from "./registry.js";

export interface RawAnswer {
  choiceIndex?: number;
  order?: number[];
  transcript?: string;
  text?: string;
  acknowledged?: boolean;
  /** Move steps: how many movements the learner tapped in. */
  count?: number;
  /**
   * Speak steps: the learner attests they said it aloud and tapped instead
   * of recording ("I said it — tap counts too"). Tapping always counts —
   * every voice finds its own road.
   */
  saidAloud?: boolean;
  /** Manipulate steps: the Stage's scene response snapshot. */
  sceneResponse?: SceneResponse;
}

export interface ScoreInput {
  step: Step;
  shell: Pick<TutorShellDefinition, "scoringMode">;
  answer: RawAnswer;
  /** Attempt number for this step BEFORE this answer (0 = first try). */
  priorAttempts: number;
  /** Hints revealed for this step before answering (ladder + I'm-stuck). */
  hintsUsed: number;
  /**
   * BX07: the SERVER's durable ledger says this item's answer was already
   * modelled to the learner (stuck-ladder show-me, an adaptive worked
   * example / try-with-me on the item, a task-support reveal, an expanded
   * explanation's worked example narrating the item) — learning-svc passes
   * `isItemExposed(state, step.id)`. A correct answer is then credited as
   * supported (`creditBasis: "shown"`, ¼ credit), never as independent work.
   * Absent/false keeps the original ladder exactly.
   */
  answerExposed?: boolean;
  /**
   * K-T3: the expected answer's locale (the served lesson's instruction
   * language) and the learner's response language. Typed numbers are read in
   * the answer locale. Absent or English keeps every rule exactly as before.
   */
  numeralLocale?: NumeralLocaleContext;
}

export type ResponseInterpretation =
  | NumericInterpretation
  | { version: "gentle-attempt/v1"; status: "unscored"; reason: "tried" }
  | { version: "gentle-attempt/v1"; status: "needs_clarification"; reason: "incomplete_response" }
  | {
      version: "speech-interpretation/v1";
      raw: string | null;
      status: "unscored";
      reason: "qualified_scorer_required" | "participation_only";
      /**
       * teaching-runtime/v1: how the response was captured. A "I said it"
       * tap is `tap_attestation`: the learner's word, never observed speech.
       */
      capture?: "tap_attestation" | "transcript" | "typed" | "none";
      /** The step's example was revealed before this answer (help, not independent). */
      modelRevealed?: boolean;
    }
  /**
   * B10 (Lingua speaking capture): the verdict reached from a VERIFIED
   * speech-eval-svc attempt receipt. `scored` carries the ordered-token
   * coverage of the expected utterance against the declared tolerance;
   * `inconclusive` names why no verdict was reachable (low confidence, poor
   * audio, evaluation unavailable, no expected utterance) and is never a
   * miss; `recorded` is the typed fallback — never acoustic evidence.
   *
   * Special-needs CC13 (audit SL2): a first speech attempt below the step's
   * tolerance is `inconclusive` with reason `retry_offered`, never
   * `incorrect`. The learner stays on the item and may say it again or
   * answer it without speaking (`offeredResponseMethods`); only that second
   * answer is scored.
   */
  | {
      version: "speech-interpretation/v2";
      raw: string | null;
      status: "scored" | "inconclusive" | "recorded";
      responseMode: "speech" | "typed_fallback";
      reason:
        | "utterance_matched"
        | "utterance_not_matched"
        | "low_confidence"
        | "poor_audio"
        | "evaluation_unavailable"
        | "no_expected_utterance"
        | "typed_fallback"
        | "retry_offered";
      coverage: number | null;
      tolerance: number | null;
      /** `retry_offered` only: the ways the learner may answer the same item without speaking. */
      offeredResponseMethods?: ResponseMethod[];
      /**
       * teaching-runtime/v1 on a typed fallback: how the response was
       * captured ("I said it" tap = `tap_attestation`, the learner's word,
       * never observed speech).
       */
      capture?: "tap_attestation" | "transcript" | "typed" | "none";
      /** The step's example was revealed before this answer (help, not independent). */
      modelRevealed?: boolean;
    }
  /**
   * C7 (PE participation): a `move` step's submission. The count is the
   * learner's own tally of movement nobody observed, so the record says
   * participation and nothing more. `capture` names how it was reported:
   * `self_reported_count` (the tap counter, whatever number it reached),
   * `attestation` (an acknowledgement with no count — rest, a seated or
   * own-way version, a partner entering it), or `none`. No value here means
   * observed or verified movement; that provenance does not exist on this
   * path.
   */
  | {
      version: "movement-interpretation/v1";
      status: "unscored";
      reason: "participation_only";
      capture: "self_reported_count" | "attestation" | "none";
    }
  /**
   * task-support@v1: the response could not be evaluated yet and is NOT a
   * knowledge attempt — unconfirmed handwriting recognition, a scorer or
   * stored key that is unavailable, or a presentation the server never
   * approved. The work is saved; the learner confirms or retries.
   */
  | {
      version: "task-support-interpretation/v1";
      status: "needs_clarification";
      reason: "recognition_unconfirmed" | "scorer_unavailable" | "presentation_not_approved";
    };

export interface ScoreOutcome {
  scoringVersion?: "response-validity/v1";
  responseInterpretation?: ResponseInterpretation;
  result: "correct" | "incorrect" | "support" | "accepted";
  /**
   * BX07, additive: present only on a `correct` result reached after the
   * item's answer was shown (`ScoreInput.answerExposed`). The `result`
   * literal stays `correct` so stored verdict snapshots and replays of
   * attempts scored before this field existed are never re-derived; the
   * credit is the ¼ "shown" tier and the runtime classifies the attempt as
   * guided practice (`answer_exposed_by_support`).
   */
  creditBasis?: "shown" | "guided";
  /** LJ WS4 (C-B2): separates guided/supported practice from independent mastery evidence. */
  evidenceClassification?: "independent" | "supported_guided";
  /** 0, ¼, ½ or full masteryDelta. */
  masteryDelta: number;
  starsDelta: number;
  /** Hint auto-revealed by this outcome (wrong #1). */
  revealHint: string | null;
  /** anotherWay revealed by this outcome (wrong #2 / support). */
  revealAnotherWay: string | null;
  /** May the learner advance to the next step? */
  advance: boolean;
  feedback: string;
  /**
   * scored-lesson/v1, additive: the misconception the picked wrong choice
   * shows, when the stored choice names one. Adult surfaces and the
   * next-action decision read it; it never reaches the learner as a label.
   */
  misconceptionId?: string;
  /** LS2: the subject-native checker's receipt, when one read this answer. */
  subjectCheck?: SubjectCheckReceipt;
}

const DEFAULT_DELTA = 8;

export const ENCOURAGE = [
  "Nice thinking!",
  "You're on a roll!",
  "Brain power! 💪",
  "That's the way!",
  "Look at you go!",
] as const;

export const TRY_AGAIN = [
  "Good try — let's look again.",
  "Almost! One more look.",
  "Mistakes grow brains. Try again!",
] as const;

export const WITH_SUPPORT = "Let's solve it together — watch this…";

/** Deterministic pick so retried requests produce identical feedback. */
function pick<T>(pool: readonly T[], seed: string): T {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return pool[h % pool.length];
}

/** Indexes of the choices flagged correct on the SERVER-HELD step. */
export function correctChoiceIndexes(choices: Choice[] | undefined): number[] {
  return (choices ?? []).flatMap((c, i) => (c.correct ? [i] : []));
}

function isAnswerCorrect(step: Step, answer: RawAnswer, locale?: NumeralLocaleContext): boolean {
  // Scene-backed steps (any kind): the scene's deterministic answer rule
  // wins whenever the renderer submitted a scene response.
  if (step.scene && answer.sceneResponse) {
    return (
      evaluateSceneAnswer(step.scene, answer.sceneResponse, locale) !== "incorrect"
    );
  }
  switch (step.kind) {
    case "mcq":
    case "guided":
    case "exit": {
      if (typeof answer.choiceIndex !== "number") return false;
      return correctChoiceIndexes(step.choices).includes(answer.choiceIndex);
    }
    case "game": {
      if (typeof answer.choiceIndex === "number" && step.choices?.length) {
        return correctChoiceIndexes(step.choices).includes(answer.choiceIndex);
      }
      if (Array.isArray(answer.order) && step.answer?.length) {
        return (
          answer.order.length === step.answer.length &&
          answer.order.every((v, i) => v === step.answer![i])
        );
      }
      return false;
    }
    case "order":
    case "pads": {
      if (!Array.isArray(answer.order) || !step.answer) return false;
      return (
        answer.order.length === step.answer.length &&
        answer.order.every((v, i) => v === step.answer![i])
      );
    }
    case "speak":
      return false; // Speech is handled as unscored below; micSeed is not a qualified rubric.
    case "move":
      // Movement has no failure state and no verdict (C7): this only tells
      // the participation branch which encouraging line to say — the step's
      // own "round done" line when the learner's tally reached the target,
      // a general one otherwise. It never decides credit.
      return (
        typeof answer.count === "number" && answer.count >= (step.moves ?? 1)
      );
    case "manipulate": {
      // Deterministic scene evaluation — the server re-checks what the
      // Stage already checked; a model is never consulted.
      if (!step.scene) return false;
      return (
        evaluateSceneAnswer(step.scene, answer.sceneResponse ?? {}, locale) !==
        "incorrect"
      );
    }
    default:
      return true;
  }
}

/**
 * C7: the step is a learner-paced movement counter. Its submission is
 * self-reported participation in every tutor, shell and lesson shape
 * (authored template, generated scene step, a stored lesson resumed later):
 * never motor mastery, never a mastery star, never independent evidence.
 * Both runtimes and every completion rollup read this one predicate.
 */
export function isMovementParticipationStep(step: Pick<Step, "kind">): boolean {
  return step.kind === "move";
}

/** The stable `reasonCode` a runtime stamps on a movement-participation verdict. */
export const MOVEMENT_PARTICIPATION_REASON = "movement_self_report" as const;

function movementCapture(answer: RawAnswer): "self_reported_count" | "attestation" | "none" {
  if (typeof answer.count === "number" || answer.sceneResponse?.value !== undefined) {
    return "self_reported_count";
  }
  return answer.acknowledged === true ? "attestation" : "none";
}

/** True when the step is graded for THIS tutor (unscored tutors accept everything). */
export function isGradedStep(
  step: Step,
  shell: Pick<TutorShellDefinition, "scoringMode">,
): boolean {
  if (
    step.kind === "welcome" ||
    step.kind === "checkin" ||
    step.kind === "reflect" ||
    step.kind === "teach" ||
    step.kind === "story" ||
    step.kind === "intake"
  ) {
    return false;
  }
  // C7: a movement counter is participation, never a graded item.
  if (isMovementParticipationStep(step)) return false;
  if (shell.scoringMode === "unscored_reflective") return false;
  // Exit tickets without choices (Echo/Harmony feelings exits) are check-ins.
  if (step.kind === "exit" && !(step.choices ?? []).some((c) => c.correct))
    return false;
  if (step.kind === "speak" && shell.scoringMode === "gentle") return true; // encouragement only below
  return true;
}

/**
 * The scaffold copy the SERVER serves for a step (C03 fix-3). Authored
 * template scene steps carry `hints: []` and rely on their scene's
 * `nudge` / `another` / `win` — copy the band ladder used to show
 * client-side. Since that copy no longer travels on the wire, the server's
 * own ladder (`scoreAnswer` reveals, `nextStuckSupport`,
 * `another_way_requested`) falls back to the STORED scene's lines when the
 * step authors none of its own. Steps built by `sceneToStep` already carry
 * them; this makes hand-authored scene steps behave identically.
 */
export function effectiveScaffolds(
  step: Pick<Step, "hints" | "anotherWay" | "feedbackRight" | "scene">,
): {
  hints: string[];
  anotherWay: string | undefined;
  feedbackRight: string | undefined;
} {
  const scene = step.scene;
  return {
    hints:
      step.hints.length > 0 ? step.hints : scene?.nudge ? [scene.nudge] : [],
    anotherWay: step.anotherWay ?? scene?.another,
    feedbackRight: step.feedbackRight ?? scene?.win,
  };
}

/** Only a response to the offered task is a try. A missing selection, partial
 * ordering or an out-of-range zone is not evidence of an attempt. */
function completeGentleResponse(step: Step, answer: RawAnswer): boolean {
  const scene = step.scene;
  const response = answer.sceneResponse;
  if (scene && response) {
    const rule = scene.answer;
    switch (rule.kind) {
      case "choice":
        return response.value !== undefined && rule.options.some((option) => String(option) === String(response.value));
      case "count":
      case "range":
        // Invalid or ambiguous numerals have already returned for clarification.
        return response.value !== undefined;
      case "placement": {
        const sources = expandedSources(scene);
        const zones = expandedZones(scene);
        const placements = response.placements;
        const required = sources.filter((source) => source.category !== "x").length;
        return !!placements && required > 0 && placements.length === sources.length &&
          placements.every((z) => Number.isInteger(z) && z >= -1 && z < zones.length) &&
          placements.filter((z) => z >= 0).length >= required;
      }
      case "echo":
        return !!response.echoed && response.echoed.length === rule.pattern.length &&
          response.echoed.every((pad) => Number.isInteger(pad) && pad >= 0 && pad < (scene.pads?.length ?? 0));
      case "sequence":
        return rule.accept.some((order) => sameItems(order, response.sequence));
      case "values": {
        // Forge simulations are submitted as the raw board configuration. A
        // client-supplied result alone cannot stand in for a submitted model.
        const activity = scene.bandActivity;
        const values = activity && deriveBandValues(activity, response.bandConfig);
        return !!values && (activity?.kind !== "linkdiagram" || (values.count ?? 0) > 0);
      }
      case "assignments": {
        const activity = scene.bandActivity;
        const picks = response.assignments;
        if (activity?.kind !== "converse" || !picks) return false;
        return Object.keys(picks).length === activity.turns.length &&
          activity.turns.every((turn) => turn.options.some((option) => option.id === picks[turn.id]));
      }
      default:
        return false;
    }
  }
  if (step.kind === "order" || step.kind === "pads" || (step.kind === "game" && answer.choiceIndex === undefined)) {
    return sameItems(step.answer, answer.order);
  }
  const index = answer.choiceIndex;
  return (step.kind === "mcq" || step.kind === "guided" || step.kind === "exit" || step.kind === "game") &&
    typeof index === "number" && Number.isInteger(index) && !!step.choices?.[index] && correctChoiceIndexes(step.choices).length > 0;
}

function sameItems<T extends string | number>(expected: readonly T[] | undefined, actual: readonly T[] | undefined): boolean {
  if (!expected?.length || actual?.length !== expected.length) return false;
  const remaining = [...expected];
  for (const item of actual) {
    const i = remaining.indexOf(item);
    if (i < 0) return false;
    remaining.splice(i, 1);
  }
  return true;
}

function gentleAttempt(complete: boolean): ScoreOutcome {
  return {
    result: "accepted", advance: complete, masteryDelta: 0, starsDelta: 0,
    revealHint: null, revealAnotherWay: null,
    feedback: complete ? "Thanks for trying." : "Choose a response to continue.",
    responseInterpretation: complete
      ? { version: "gentle-attempt/v1", status: "unscored", reason: "tried" }
      : { version: "gentle-attempt/v1", status: "needs_clarification", reason: "incomplete_response" },
  };
}

/** Both answer servers persist these fields in the verdict they replay. */
export function gentleAttemptValidity(interpretation: ResponseInterpretation | undefined) {
  return interpretation?.version === "gentle-attempt/v1"
    ? { validity: "unscored" as const, reasonCode: interpretation.reason, countsTowardMastery: false }
    : {};
}

function scoreInterpretedAnswer(input: ScoreInput): ScoreOutcome {
  const { shell, answer, priorAttempts, hintsUsed } = input;
  // The server's scaffold copy: the step's own lines, else its scene's.
  const step: Step = { ...input.step, ...effectiveScaffolds(input.step) };
  const fullDelta =
    step.masteryDelta ?? (step.isCheck ? DEFAULT_DELTA + 4 : DEFAULT_DELTA);

  // LS2: a typed or spoken constructed answer read by its subject-native
  // checker gets a real verdict and feedback about this work (what is right,
  // the first fix, one hint). A wrong answer can be revised; a revision that
  // gets there is credited (half, like any helped answer).
  const constructed = answer.text ?? answer.transcript;
  // A stored checker cannot turn participation into graded work. Preserve
  // the normal movement and speech records in the branches below.
  if (step.subjectCheck && isGradedStep(step, shell) && typeof constructed === "string" && constructed.trim()) {
    const checked = checkSubjectResponse(step.subjectCheck, constructed);
    const said = [checked.feedback.right, checked.feedback.fix].filter(Boolean).join(" ");
    const subjectCheck: SubjectCheckReceipt = {
      checkerVersion: checked.checkerVersion,
      kind: checked.kind,
      outcome: checked.outcome === "met" ? "met" : checked.outcome === "outside_rubric" ? "outside_rubric" : "not_met",
      misconceptionCode: checked.misconception,
      revisionPrompt: checked.revisionPrompt,
      revisable: checked.outcome !== "met" && priorAttempts < 2,
    };
    if (checked.outcome === "met") {
      const credit = input.answerExposed ? 0.25 : hintsUsed > 0 || priorAttempts > 0 ? 0.5 : 1;
      return {
        result: "correct",
        ...(input.answerExposed ? { creditBasis: "shown" as const } : {}),
        masteryDelta: Math.round(fullDelta * credit),
        starsDelta: 1,
        revealHint: null,
        revealAnotherWay: null,
        advance: true,
        feedback: step.feedbackRight ?? checked.feedback.right ?? pick(ENCOURAGE, step.id),
        subjectCheck,
      };
    }
    if (checked.outcome === "outside_rubric") {
      // Unreadable to the checker: a supportive retry, never a verdict.
      return { result: "accepted", masteryDelta: 0, starsDelta: 0, revealHint: checked.feedback.hint, revealAnotherWay: null, advance: false, feedback: said || pick(TRY_AGAIN, step.id), subjectCheck };
    }
    if (shell.scoringMode === "gentle") return gentleAttempt(true);
    return {
      result: "incorrect",
      masteryDelta: 0,
      starsDelta: 0,
      revealHint: checked.feedback.hint ?? step.hints[0] ?? null,
      revealAnotherWay: priorAttempts > 0 ? (step.anotherWay ?? null) : null,
      advance: priorAttempts >= 2,
      feedback: said || pick(TRY_AGAIN, step.id),
      ...(checked.misconception ? { misconceptionId: checked.misconception } : {}),
      subjectCheck,
    };
  }

  // A transcript, a confirmation tap and token overlap cannot establish
  // semantic/pronunciation correctness. Qualified item-bank scoring remains
  // upstream of this fallback. Participation is saved with zero learning credit.
  if (
    step.kind === "speak" &&
    (!step.scene || !answer.sceneResponse || step.scene.answer.kind === "none")
  ) {
    return {
      result: "accepted",
      masteryDelta: 0,
      starsDelta: shell.scoringMode === "gentle" ? 1 : 0,
      revealHint: null,
      revealAnotherWay: null,
      advance: true,
      feedback: "Your response is saved. We can check the idea another way.",
      responseInterpretation: {
        version: "speech-interpretation/v1",
        raw: answer.transcript ?? answer.text ?? null,
        status: "unscored",
        reason: answer.saidAloud
          ? "participation_only"
          : "qualified_scorer_required",
        capture: answer.transcript ? "transcript" : answer.text ? "typed" : answer.saidAloud ? "tap_attestation" : "none",
        ...(input.answerExposed ? { modelRevealed: true } : {}),
      },
    };
  }
  // C7: a movement counter is self-reported participation. The tap count is
  // the learner's own tally of movement nobody observed (and a client can
  // send any number), so it is never a motor-skill measurement: no mastery,
  // no star, no verdict, in any shell — graded (the homework desk) and
  // gentle alike — and for every lesson shape, whatever `masteryDelta` the
  // stored step carries. Nothing depends on reaching the target: a partial
  // count, a zero and a bare acknowledgement (rest, a seated or own-way
  // version, a partner entering it) all advance exactly like a full count.
  // Only the encouraging line differs, so "round done" is never said of a
  // round that was not finished.
  if (isMovementParticipationStep(step)) {
    return {
      result: "accepted",
      masteryDelta: 0,
      starsDelta: 0,
      revealHint: null,
      revealAnotherWay: null,
      advance: true,
      feedback: isAnswerCorrect(step, answer, input.numeralLocale)
        ? (step.feedbackRight ?? pick(ENCOURAGE, step.id))
        : pick(ENCOURAGE, step.id),
      responseInterpretation: {
        version: "movement-interpretation/v1",
        status: "unscored",
        reason: "participation_only",
        capture: movementCapture(answer),
      },
    };
  }
  if (!isGradedStep(step, shell) || step.scene?.answer.kind === "none") {
    return {
      result: "accepted",
      masteryDelta: 0,
      starsDelta: 0,
      revealHint: null,
      revealAnotherWay: null,
      advance: true,
      feedback: step.feedbackRight ?? pick(ENCOURAGE, step.id),
    };
  }

  const rule = step.scene?.answer;
  if (
    (rule?.kind === "count" || rule?.kind === "range") &&
    answer.sceneResponse?.value !== undefined
  ) {
    const parsed = interpretNumeric(
      answer.sceneResponse?.value,
      rule.kind,
      rule.numericGrammar,
      input.numeralLocale,
    );
    if (parsed.status !== "valid") {
      return {
        result: "accepted",
        masteryDelta: 0,
        starsDelta: 0,
        revealHint: null,
        revealAnotherWay: null,
        advance: false,
        feedback:
          "I could not read that number. You can edit it or use another response method.",
        responseInterpretation: parsed,
      };
    }
  }
  const correct = isAnswerCorrect(step, answer, input.numeralLocale);

  // Keep the server's held key and correct-credit ladder. A valid miss closes
  // the step as participation, including a retry from an older saved session.
  if (!correct && shell.scoringMode === "gentle") return gentleAttempt(completeGentleResponse(step, answer));

  // A correct gentle scene-scored speech submission keeps the existing
  // half-weight credit and star, without a correctness label.
  // Movement no longer reaches this branch: a `move` step returned above as
  // participation with no mastery and no star (C7).
  if (shell.scoringMode === "gentle" && step.kind === "speak") {
    return {
      result: "accepted",
      masteryDelta: Math.round(fullDelta * 0.5),
      starsDelta: 1,
      revealHint: null,
      revealAnotherWay: null,
      advance: true,
      feedback: step.feedbackRight ?? pick(ENCOURAGE, step.id),
    };
  }

  if (correct) {
    // BX07: the answer was modelled on this item — tapping it back is
    // supported practice at the solve-together tier, whatever the hint count
    // (no noHintPenalty forgiveness: nothing independent is left to forgive).
    if (input.answerExposed) {
      return {
        result: "correct",
        creditBasis: "shown",
        evidenceClassification: "supported_guided",
        masteryDelta: Math.round(fullDelta * 0.25),
        starsDelta: 1,
        revealHint: null,
        revealAnotherWay: null,
        advance: true,
        feedback: step.feedbackRight ?? pick(ENCOURAGE, step.id),
      };
    }
    // LJ WS4 (C-B2): guided worked-example co-work ("I start, you finish")
    // earns supported_guided credit (0.5x), never full independent mastery.
    if (step.guidedWorkedExample) {
      return {
        result: "correct",
        creditBasis: "guided",
        evidenceClassification: "supported_guided",
        masteryDelta: Math.round(fullDelta * 0.5),
        starsDelta: 1,
        revealHint: null,
        revealAnotherWay: null,
        advance: true,
        feedback: step.feedbackRight ?? pick(ENCOURAGE, step.id),
      };
    }
    const usedHelp = hintsUsed > 0 || priorAttempts > 0;
    const forgiveFirstHint =
      Boolean(step.noHintPenalty) && hintsUsed <= 1 && priorAttempts === 0;
    const credit = usedHelp && !forgiveFirstHint ? 0.5 : 1;
    return {
      result: "correct",
      evidenceClassification: credit === 1 ? "independent" : "supported_guided",
      masteryDelta: Math.round(fullDelta * credit),
      starsDelta: 1,
      revealHint: null,
      revealAnotherWay: null,
      advance: true,
      feedback: step.feedbackRight ?? pick(ENCOURAGE, step.id),
    };
  }

  // scored-lesson/v1: a wrong choice that names the misconception it shows is
  // answered with the reply written for that misconception, in place of the
  // step's generic first hint. Same slot, same charge: the client renders
  // `revealHint` exactly as before.
  const misconception = pickedMisconception(step, answer);

  if (priorAttempts === 0) {
    return {
      result: "incorrect",
      masteryDelta: 0,
      starsDelta: 0,
      revealHint: misconception?.feedback ?? step.hints[0] ?? null,
      revealAnotherWay:
        !misconception && step.hints.length === 0 ? (step.anotherWay ?? null) : null,
      advance: false,
      feedback: pick(TRY_AGAIN, step.id),
      ...(misconception ? { misconceptionId: misconception.id } : {}),
    };
  }

  // Wrong #2+ → solve together with partial credit; learner can proceed.
  return {
    result: "support",
    masteryDelta: Math.round(fullDelta * 0.25),
    starsDelta: 0,
    revealHint:
      step.hints[Math.min(1, Math.max(step.hints.length - 1, 0))] ?? null,
    revealAnotherWay: step.anotherWay ?? null,
    advance: true,
    feedback: WITH_SUPPORT,
    ...(misconception ? { misconceptionId: misconception.id } : {}),
  };
}

/** The misconception the picked choice names on the stored step, or null. */
function pickedMisconception(step: Step, answer: ScoreInput["answer"]): { id: string; feedback: string } | null {
  // A scene response (number line, counter): the stored step lists the wrong
  // values that show a known misconception.
  const value = answer.sceneResponse?.value;
  if (value !== undefined && step.responseMisconceptions?.length) {
    const hit = step.responseMisconceptions.find((m) => String(m.value) === String(value));
    return hit ? { id: hit.id, feedback: hit.feedback } : null;
  }
  const index = (answer as { choiceIndex?: unknown }).choiceIndex;
  if (typeof index !== "number" || !Number.isInteger(index)) return null;
  const choice = step.choices?.[index];
  return choice && !choice.correct && choice.misconception ? choice.misconception : null;
}

/**
 * The correct answer, spoken the way the design's show-me rung does. Null
 * when the step has no determinable answer (nothing honest to show).
 */
function showMeText(step: Step): string | null {
  const correctChoices = (step.choices ?? [])
    .filter((c) => c.correct)
    .map((c) => c.t);
  if (correctChoices.length > 0) {
    return `Watch me — it's “${correctChoices.join("”, “")}”. Now you tap it so your hands learn it too.`;
  }
  if (
    (step.kind === "order" || step.kind === "pads") &&
    step.items?.length &&
    step.answer?.length
  ) {
    const sequence = step.answer.map((i) => step.items![i]?.t).filter(Boolean);
    if (sequence.length === step.answer.length) {
      return `Watch me — the order is ${sequence.join(", ")}. Now you tap it so your hands learn it too.`;
    }
  }
  return null;
}

/**
 * "I'm stuck" ladder (design handoff: nudge → strategy → show me):
 * next hint → anotherWay → show-me (answer modelled, learner still taps it)
 * → courage to guess for steps with nothing to show. Every reveal
 * increments hintsUsed (the runtime records the event). A served show-me
 * EXPOSES the item: the runtime adds it to the adaptive ledger's
 * `exposedItemIds` and passes `answerExposed` to `scoreAnswer`, so the
 * next correct tap is supported practice, not independent credit (BX07).
 */
export function nextStuckSupport(
  stored: Step,
  hintLevel: number,
): {
  kind: "hint" | "another_way" | "show_me" | "encourage";
  text: string;
  nextHintLevel: number;
} {
  // The server's scaffold copy: the step's own lines, else its scene's.
  const step: Step = { ...stored, ...effectiveScaffolds(stored) };
  if (hintLevel < step.hints.length) {
    return {
      kind: "hint",
      text: step.hints[hintLevel],
      nextHintLevel: hintLevel + 1,
    };
  }
  if (step.anotherWay && hintLevel === step.hints.length) {
    return {
      kind: "another_way",
      text: step.anotherWay,
      nextHintLevel: hintLevel + 1,
    };
  }
  const rungsBeforeShowMe = step.hints.length + (step.anotherWay ? 1 : 0);
  const show = showMeText(step);
  if (show && hintLevel <= rungsBeforeShowMe) {
    return {
      kind: "show_me",
      text: show,
      nextHintLevel: rungsBeforeShowMe + 1,
    };
  }
  return {
    kind: "encourage",
    text: "You've seen every clue — trust yourself and pick the one that feels right. Guessing is learning!",
    nextHintLevel: hintLevel,
  };
}

/** Versioned interpretation accompanies persisted verdicts and both client transports. */
export function scoreAnswer(input: ScoreInput): ScoreOutcome {
  const outcome = scoreInterpretedAnswer(input);
  const rule = input.step.scene?.answer;
  // C7: a movement counter's tally is never read as a numeric answer — its
  // participation record stands, however the count was typed.
  const numeric =
    !isMovementParticipationStep(input.step) &&
    (rule?.kind === "count" || rule?.kind === "range") &&
    input.answer.sceneResponse?.value !== undefined
      ? interpretNumeric(
          input.answer.sceneResponse?.value,
          rule.kind,
          rule.numericGrammar,
          input.numeralLocale,
        )
      : undefined;
  return {
    ...outcome,
    scoringVersion: "response-validity/v1",
    ...(numeric && outcome.responseInterpretation?.version !== "gentle-attempt/v1" ? { responseInterpretation: numeric } : {}),
  };
}

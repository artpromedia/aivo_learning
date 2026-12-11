/**
 * Deterministic grounding gates for generated instructional content
 * (Workstream 8 — curriculum-grounded generation with proof).
 *
 * These EXTEND the existing generation gate chain — ai-svc's safety/PII/
 * readability quality gate (content-generator.ts → ai-svc), @aivo/lesson-shell
 * `lessonSchema` structural validation (lesson-script-generator.ts
 * `validateGeneratedTemplate`), and this service's certified-variant gate
 * (content-variant-gate.ts) — with checks none of those run: whether the
 * served artifact's target is EXACTLY the pinned request, whether its
 * answer key is structurally sound (and, where an arithmetic prompt makes
 * it computable, arithmetically correct), whether its measured readability
 * sits near the requested demand band, and whether any curriculum source
 * chunk it cites is one the request actually pinned.
 *
 * Pure, no IO — unit-testable without a database or network, exactly like
 * stageplan-validator.ts and content-variant-gate.ts.
 *
 * HONESTY CONTRACT: a gate that cannot evaluate something (no arithmetic
 * expression to check, no source chunks pinned to a request that cites
 * none) reports "not-run", never a fabricated "pass". Only "exact-target",
 * "answer-key-structure", "answer-key-arithmetic" (when it actually ran and
 * found a mismatch), "source-integrity" and the gates listed in
 * HARD_GATE_KEYS below ("learner-context-disclosure" among them, CR-E) are
 * HARD gates — a "fail" on any of them blocks the serve. "readability-heuristic" is SOFT: it is recorded
 * honestly (including "fail") but never blocks on its own, and it says so
 * in its own note.
 */
import {
  carrierRenderProblem,
  checkGeneratedActivities,
  reflectionInteractionProblem,
  type Lesson,
  type LessonActivityPlan,
} from "@aivo/lesson-shell";
import type {
  GroundingValidatorVerdict,
  GroundingValidatorVerdictValue,
} from "@aivo/aivo-intelligence-contracts";
import { sceneBandActivitySchema } from "@aivo/content-pack";
import { extractProseFromLesson, fleschKincaidGrade, readabilityBandFor } from "@aivo/pedagogy";
import { gradeNumberOf, READING_DEMAND_TOLERANCE_FK } from "./content-variant-gate.js";
import { runObjectiveAlignmentGate } from "./objective-alignment-gate.js";

/**
 * Version pin for this gate chain. Kept as a plain exported literal so it can
 * be read the same way LESSON_PROMPT_VERSION/MODEL_POLICY_VERSION are: a
 * bumpable identity every verdict is stamped with.
 */
// BX03 item 6 bumped /1 → /2: the scaffold-rungs HARD gate joined the set, so
// scripts cached under /1 (no rung requirement) key differently and honestly
// regenerate instead of serving without the support ladder.
// SG13 bumped /2 → /3: the objective-alignment HARD gate joined the set (a
// lesson whose content is a different concept than the requested objective is
// rejected even when it echoes the ids), so scripts cached under /2 key
// differently and regenerate under the new requirement.
// C9 bumped /3 → /4: three HARD gates joined the set (render-capability,
// reflection-interaction, activity-contract) and scaffold-rungs now covers
// keyed manipulate steps. A script cached under /3 was written to the fixed
// multiple-choice sequence; it keys differently, stays stored, and the cell
// regenerates under the template contract.
// CR-E bumped /4 → /5: the learner-context-disclosure HARD gate joined the
// set when IEP goal statements began to reach generation. A lesson that
// quotes a goal statement it was given, repeats its measurement criterion, or
// names an individual education plan is rejected. A script cached under /4
// was never held to it; it keys differently and the cell regenerates.
export const GROUNDING_GATES_VERSION = "grounding-gates/5";

export type GateVerdict = GroundingValidatorVerdictValue;

/** learning-svc validator verdict narrowing `note` to a non-null string. */
export interface ValidatorVerdict extends Omit<GroundingValidatorVerdict, "note"> {
  note: string;
}

/** validatorKeys whose "fail" verdict blocks a serve. */
const HARD_GATE_KEYS: ReadonlySet<string> = new Set([
  "exact-target",
  "answer-key-structure",
  "answer-key-arithmetic",
  "source-integrity",
  // BX03 item 6: a generated script without the scaffold rungs the composer
  // withdraws support through (simplePrompt / reduced / a hint to synthesize
  // anotherWay from) cannot serve a supported learner honestly — reject it.
  "scaffold-rungs",
  // SG13: content of a different concept than the requested objective. Only
  // a positive wrong-concept finding fails; "could not decide" is not-run
  // (unverified) and never blocks.
  "objective-alignment",
  // C9: a step neither client can show as a usable activity.
  "render-capability",
  // C9: a reflection or check-in with nothing to press, or one that keys a
  // choice (a reflection is never scored).
  "reflection-interaction",
  // C9: the lesson is not its plan's templates, realized as this build
  // derives them (wrong template, missing work contract, a carrier with no
  // work surface for the access class, a check that is not fresh).
  "activity-contract",
  // CR-E: the lesson reveals what generation was told about the learner (a
  // goal statement, its measurement criterion) or names an individual plan.
  "learner-context-disclosure",
  // WS2.5: Readability at the learner's delivery level is a HARD gate for
  // generated content — a lesson written at grade-7 prose for a learner
  // delivered at grade 4 is blocked.
  "readability-heuristic",
]);

export function hasHardFailure(verdicts: readonly ValidatorVerdict[]): boolean {
  return verdicts.some((v) => HARD_GATE_KEYS.has(v.validatorKey) && v.verdict === "fail");
}

// ---------------------------------------------------------------------------
// (a) exact-target gate — HARD
// ---------------------------------------------------------------------------

export interface ExactTargetGateInput {
  /** The pinned request target (the LeveledCell coordinates). */
  target: { skillCode: string };
  /** The served artifact's own skillCode, after schema validation. */
  servedSkillCode: string;
  /**
   * Target-identifying field(s) the RAW (pre-normalization) model payload
   * declared about itself, when present. This is a REAL, checkable signal
   * for `skillCode`: ai-svc's own LESSON_SHELL prompt contract explicitly
   * instructs the model to echo it verbatim
   * (services/ai-svc/src/ai_svc/services/prompt_builder.py:773 —
   * `"skillCode": "USE THE SKILL CODE GIVEN ABOVE, VERBATIM"`), so a
   * disagreement here is genuine evidence the model drifted from the
   * pinned target, not disposable boilerplate. `standardCode` carries the
   * same intent when a caller supplies one. `validateGeneratedTemplate`
   * force-overwrites the SERVED template's skillCode to the pin regardless
   * (so a learner is never served the wrong label even on a model slip);
   * this gate is what turns that slip into a blocked serve + an honest
   * verdict instead of a silently "corrected" mismatch.
   */
  declaredByModel?: { skillCode?: unknown; standardCode?: unknown } | null;
}

export function runExactTargetGate(input: ExactTargetGateInput): ValidatorVerdict {
  const validatorKey = "exact-target";
  const version = GROUNDING_GATES_VERSION;
  if (input.servedSkillCode !== input.target.skillCode) {
    return {
      validatorKey,
      version,
      verdict: "fail",
      note: `served skillCode "${input.servedSkillCode}" does not equal the pinned request target "${input.target.skillCode}"`,
    };
  }
  const declared = input.declaredByModel ?? {};
  const declaredSkill = typeof declared.skillCode === "string" && declared.skillCode ? declared.skillCode : null;
  const declaredStandard =
    typeof declared.standardCode === "string" && declared.standardCode ? declared.standardCode : null;
  const mismatch = [declaredSkill, declaredStandard].find(
    (v): v is string => v !== null && v !== input.target.skillCode,
  );
  if (mismatch) {
    return {
      validatorKey,
      version,
      verdict: "fail",
      note: `model-declared target "${mismatch}" disagrees with the pinned request target "${input.target.skillCode}" (the served artifact is force-pinned to the request target regardless — this catches a model that believes it taught something else)`,
    };
  }
  return {
    validatorKey,
    version,
    verdict: "pass",
    note: declaredSkill || declaredStandard
      ? "served skillCode and the model's own declared target both equal the pinned request target"
      : "served skillCode equals the pinned request target; the raw payload declared no independent target id to cross-check",
  };
}

// ---------------------------------------------------------------------------
// (b) answer-key gate — HARD (structure), HARD-when-it-runs (arithmetic)
// ---------------------------------------------------------------------------

const CHOICE_SCORED_KINDS: ReadonlySet<string> = new Set(["mcq", "guided"]);

/** Exactly one correct choice per mcq/guided step; no distractor duplicates
 * the correct choice's text; every non-scene `order` step's answer is a
 * valid permutation of its items. */
export function runAnswerKeyStructureGate(lesson: Pick<Lesson, "steps">): ValidatorVerdict {
  const validatorKey = "answer-key-structure";
  const version = GROUNDING_GATES_VERSION;
  const problems: string[] = [];

  for (const step of lesson.steps) {
    if (CHOICE_SCORED_KINDS.has(step.kind)) {
      const choices = step.choices ?? [];
      const correctChoices = choices.filter((c) => c.correct === true);
      if (correctChoices.length !== 1) {
        problems.push(`step ${step.id}: ${correctChoices.length} correct choice(s) recorded (exactly 1 required)`);
        continue;
      }
      const correctText = correctChoices[0]!.t.trim().toLowerCase();
      const duplicateDistractor = choices.some(
        (c) => c.correct !== true && c.t.trim().toLowerCase() === correctText,
      );
      if (duplicateDistractor) {
        problems.push(`step ${step.id}: a distractor's text duplicates the correct choice's text`);
      }
    }
    if (step.kind === "order" && !step.scene) {
      const items = step.items ?? [];
      const answer = step.answer ?? [];
      const isPermutation =
        answer.length === items.length &&
        items.length > 0 &&
        new Set(answer).size === answer.length &&
        answer.every((i) => Number.isInteger(i) && i >= 0 && i < items.length);
      if (!isPermutation) {
        problems.push(`step ${step.id}: order answer is not a valid permutation of its items`);
      }
    }
  }

  if (problems.length > 0) {
    return { validatorKey, version, verdict: "fail", note: problems.join("; ") };
  }
  return {
    validatorKey,
    version,
    verdict: "pass",
    note:
      "every scored mcq/guided step has exactly one correct choice with no duplicate-text distractor; every non-scene order step's answer is a valid permutation of its items",
  };
}

/**
 * BX03 item 6 — scaffold rungs (HARD). The composer's support ladder
 * (packages/lesson-shell compose.ts) withdraws support rung by rung:
 * `simplePrompt` replaces the prompt at rung ≥ 1-2, `reduced` trims the
 * choice set when the access plan asks for fewer choices, and `anotherWay`
 * is synthesized from the step's LAST HINT when absent. A generated script
 * missing these fields silently serves supported learners the unsupported
 * surface — so every scored step (mcq/guided/order) must carry a
 * `simplePrompt` and at least one hint, and every choice step with more
 * than two choices must carry a valid `reduced` subset. Authored templates
 * are hand-reviewed against the same ladder; this gate holds GENERATED
 * content to it mechanically.
 */
export function runScaffoldRungGate(lesson: Pick<Lesson, "steps">): ValidatorVerdict {
  const validatorKey = "scaffold-rungs";
  const version = GROUNDING_GATES_VERSION;
  const problems: string[] = [];
  // C9: a manipulate step whose scene the server scores is a scored step
  // too, and needs the same two rungs.
  const SCORED_KINDS: ReadonlySet<string> = new Set(["mcq", "guided", "order", "manipulate"]);

  for (const step of lesson.steps) {
    if (!SCORED_KINDS.has(step.kind)) continue;
    if (step.kind === "manipulate" && (!step.scene || step.scene.answer.kind === "none")) continue;
    if (typeof step.simplePrompt !== "string" || step.simplePrompt.trim().length === 0) {
      problems.push(`step ${step.id}: no simplePrompt (rung ≥1 support surface missing)`);
    }
    // Staging #1251: a scene step's first rung is the scene's own nudge. The
    // server serves it on "I'm stuck" (hint_requested) and the client counts
    // it as a rung (lesson-shell-answer-keys C03 fix-3), so a scene that
    // authors a nudge already carries the hint this rule asks for; step
    // hints there would replace the server-owned nudge.
    const sceneNudge = typeof step.scene?.nudge === "string" && step.scene.nudge.trim().length > 0;
    if (!sceneNudge && (!Array.isArray(step.hints) || step.hints.filter((h) => typeof h === "string" && h.trim()).length === 0)) {
      problems.push(`step ${step.id}: no hint (anotherWay has nothing to synthesize from)`);
    }
    const choices = step.choices ?? [];
    if (choices.length > 2) {
      const reduced = step.reduced ?? [];
      const valid =
        Array.isArray(reduced) &&
        reduced.length >= 2 &&
        reduced.length < choices.length &&
        new Set(reduced).size === reduced.length &&
        reduced.every((i) => Number.isInteger(i) && i >= 0 && i < choices.length) &&
        reduced.some((i) => choices[i]?.correct === true);
      if (!valid) {
        problems.push(
          `step ${step.id}: no valid reduced choice subset (reduced_choices access plans get the full set)`,
        );
      }
    }
  }

  if (problems.length > 0) {
    return { validatorKey, version, verdict: "fail", note: problems.join("; ") };
  }
  return {
    validatorKey,
    version,
    verdict: "pass",
    note: "every scored step carries simplePrompt + a hint (a scene's nudge counts); every >2-choice step carries a valid reduced subset containing the correct choice",
  };
}

// ---------------------------------------------------------------------------
// (b2) generated-activity/v1 gates — HARD
// ---------------------------------------------------------------------------

/**
 * C9 — render capability (HARD). Every step is a kind BOTH learner clients
 * render as a usable activity, with what that renderer needs on the step
 * (choices to press, items to place, a scene). The table is
 * ACTIVITY_CARRIER_CAPABILITIES in @aivo/lesson-shell, read from the two
 * client dispatchers. Plan-independent: it also judges a lesson written
 * under an older contract.
 */
export function runRenderCapabilityGate(
  lesson: Pick<Lesson, "steps">,
  opts: { authored?: boolean } = {},
): ValidatorVerdict {
  const validatorKey = "render-capability";
  const version = GROUNDING_GATES_VERSION;
  const bandSteps: string[] = [];
  const problems = lesson.steps.flatMap((step) => {
    const problem = carrierRenderProblem(step);
    if (!problem) return [];
    if (opts.authored && authoredBandSceneRenders(step)) {
      bandSteps.push(step.id);
      return [];
    }
    return [`step ${step.id}: ${problem}`];
  });
  if (problems.length > 0) return { validatorKey, version, verdict: "fail", note: problems.join("; ") };
  const note = "every step is a kind both learner clients render, with the choices, items or scene its renderer needs";
  return {
    validatorKey,
    version,
    verdict: "pass",
    note: bandSteps.length > 0
      ? `${note}; authored band activity step(s) ${bandSteps.join(", ")} render through the per-kind band renderers both clients implement`
      : note,
  };
}

/**
 * Staging #1251: an AUTHORED manipulate step built on a band activity
 * (packages/content-pack scenes/band.ts, for example "band-fracline").
 * ACTIVITY_CARRIER_CAPABILITIES describes the carriers a MODEL may write, and
 * band activities are deliberately not one of them: a generated lesson that
 * carries one still fails. Authored band scenes are a separate renderer per
 * kind, and both clients key that renderer table on every kind
 * sceneBandActivitySchema allows (web WEB_BAND_RENDERERS, mobile
 * NATIVE_BAND_RENDERERS, both typed over ClientBandActivity["kind"]), so a
 * band activity that parses is one both clients render. Science activities
 * and malformed band activities still fail.
 */
function authoredBandSceneRenders(step: Lesson["steps"][number]): boolean {
  const scene = step.scene;
  return (
    step.kind === "manipulate" &&
    !!scene &&
    !scene.scienceActivity &&
    scene.bandActivity != null &&
    sceneBandActivitySchema.safeParse(scene.bandActivity).success
  );
}

/**
 * C9 — reflection interaction (HARD). An acknowledge-only reflection is a
 * step with nothing to press. A generated reflection or check-in carries
 * explicit choices, and keys none of them: it is an unscored interaction.
 */
export function runReflectionInteractionGate(lesson: Pick<Lesson, "steps">): ValidatorVerdict {
  const validatorKey = "reflection-interaction";
  const version = GROUNDING_GATES_VERSION;
  const problems: string[] = [];
  let seen = 0;
  for (const step of lesson.steps) {
    if (step.kind !== "reflect" && step.kind !== "checkin" && step.kind !== "exit") continue;
    seen += 1;
    const problem = reflectionInteractionProblem(step);
    if (problem) problems.push(`step ${step.id}: ${problem}`);
    else if (step.kind !== "exit" && (step.choices ?? []).some((c) => c.correct === true)) {
      problems.push(`step ${step.id}: a ${step.kind} step keys a choice; a reflection is never scored`);
    }
  }
  if (problems.length > 0) return { validatorKey, version, verdict: "fail", note: problems.join("; ") };
  if (seen === 0) return { validatorKey, version, verdict: "not-run", note: "the lesson has no reflection or check-in step" };
  return { validatorKey, version, verdict: "pass", note: `every reflection or check-in step (${seen}) carries explicit unscored choices` };
}

export interface ActivityContractGateInput {
  /** The plan the cell is generated and read under. */
  plan: LessonActivityPlan;
  tutorSlug: string;
  skillCode: string;
  subject: string;
}

/**
 * C9 — activity contract (HARD). The lesson is its plan's templates,
 * realized exactly as this build derives them: the planned template on
 * every slot, the stored work contract and scene equal to the derivation,
 * each template's own content rules, a carrier that has a work surface for
 * the access class, an independent check that repeats nothing the learner
 * already worked with support, and a client projection (`studioTask`) that
 * is the derived one and gives no key away. "not-run" only when no plan was
 * supplied (a direct caller of the gate chain; the generator always
 * supplies one).
 */
export function runActivityContractGate(lesson: Pick<Lesson, "steps" | "title" | "byEnd">, activity: ActivityContractGateInput | null | undefined): ValidatorVerdict {
  const validatorKey = "activity-contract";
  const version = GROUNDING_GATES_VERSION;
  if (!activity) {
    return { validatorKey, version, verdict: "not-run", note: "no activity plan was supplied to check the lesson against" };
  }
  const problems = checkGeneratedActivities(lesson, activity.plan, { tutorSlug: activity.tutorSlug, skillCode: activity.skillCode, subject: activity.subject });
  if (problems.length > 0) return { validatorKey, version, verdict: "fail", note: problems.join("; ") };
  return {
    validatorKey,
    version,
    verdict: "pass",
    note: `every activity slot is its planned template (${activity.plan.version}, band ${activity.plan.band}, access ${activity.plan.accessClass}) with the derived work contract and a fresh independent check`,
  };
}

/** Extract the first arithmetic-looking expression from free text, if any:
 * a maximal run of digits/operators/parens (+, -, *, /, x/×, ÷) containing
 * at least two number tokens (so a lone number in prose, e.g. "Sam is 12
 * years old", is never mistaken for an expression) with BALANCED parens
 * (a run with a stray leading/trailing paren is a truncated capture, not a
 * real expression — skipped rather than mis-evaluated). */
interface PromptArithmetic {
  /** The expression the step asks about, or null. */
  question: string | null;
  /** Equations the prompt states as facts ("5 + 3 = 8"), with their stated value. */
  stated: Array<{ expr: string; value: number }>;
}

/**
 * Staging #1251. Two shapes in a prompt are not the question:
 *   - a stated equation ("Warm-up: 5 + 3 = 8 is true. ..."): the prompt
 *     gives its value, so the gate checks that the equation itself is true
 *     instead of comparing it with the answer;
 *   - a lone fraction written without spaces ("how many hops is 4/4?"): a
 *     fraction numeral, the same reading parseNumericAnswer already gives a
 *     choice such as "1/2". Spaced or symbol division ("16 / 2", "16 ÷ 2")
 *     and any expression with a second operator are still computed.
 */
function extractPromptArithmetic(text: string): PromptArithmetic {
  const out: PromptArithmetic = { question: null, stated: [] };
  for (const match of text.matchAll(/[()xX×÷+\-*/.\s\d]+/g)) {
    const candidate = match[0].trim();
    if (!candidate) continue;
    const numberCount = (candidate.match(/\d+(?:\.\d+)?/g) ?? []).length;
    if (numberCount < 2) continue;
    const opens = (candidate.match(/\(/g) ?? []).length;
    const closes = (candidate.match(/\)/g) ?? []).length;
    if (opens !== closes) continue;
    const after = text.slice((match.index ?? 0) + match[0].length);
    const statedValue = /^\s*=\s*(-?\d+(?:\.\d+)?)(?![\d/])/.exec(after);
    if (statedValue) {
      out.stated.push({ expr: candidate, value: Number(statedValue[1]) });
      continue;
    }
    if (/^\d+\/\d+$/.test(candidate)) continue;
    if (out.question === null) out.question = candidate;
  }
  return out;
}

/** Parse a leading plain numeric answer ("12", "-3.5", "12 cm") from choice
 * text. Returns null when the text is not confidently a single number
 * (e.g. "1/2", "$5 or $10") — those are honestly left non-computable. */
function parseNumericAnswer(text: string): number | null {
  const cleaned = text.trim().replace(/,/g, "");
  const m = cleaned.match(/^-?\d+(?:\.\d+)?/);
  if (!m) return null;
  const rest = cleaned.slice(m[0].length).trim();
  if (rest && /\d/.test(rest)) return null; // trailing digits → not a plain number
  return Number(m[0]);
}

class ArithmeticParseError extends Error {}

/** A small, safe recursive-descent evaluator for +, -, *, / and parens —
 * deliberately NOT `eval`/`Function`. Returns null on anything it cannot
 * parse cleanly (including trailing garbage), never a guess. */
function evaluateArithmeticExpression(raw: string): number | null {
  const src = raw.replace(/×/gi, "*").replace(/÷/g, "/").replace(/\bx\b/gi, "*");
  let i = 0;
  const skipSpace = () => {
    while (src[i] === " " || src[i] === "\t") i++;
  };
  const parseNumber = (): number => {
    skipSpace();
    const start = i;
    if (src[i] === "-" || src[i] === "+") i++;
    while (i < src.length && /[0-9.]/.test(src[i]!)) i++;
    const slice = src.slice(start, i);
    if (!/^[+-]?\d+(\.\d+)?$/.test(slice)) throw new ArithmeticParseError("expected a number");
    return Number(slice);
  };
  const parseFactor = (): number => {
    skipSpace();
    if (src[i] === "(") {
      i++;
      const v = parseExpr();
      skipSpace();
      if (src[i] !== ")") throw new ArithmeticParseError("expected )");
      i++;
      return v;
    }
    return parseNumber();
  };
  const parseTerm = (): number => {
    let v = parseFactor();
    for (;;) {
      skipSpace();
      if (src[i] === "*") {
        i++;
        v *= parseFactor();
      } else if (src[i] === "/") {
        i++;
        const d = parseFactor();
        if (d === 0) throw new ArithmeticParseError("division by zero");
        v /= d;
      } else break;
    }
    return v;
  };
  const parseExpr = (): number => {
    let v = parseTerm();
    for (;;) {
      skipSpace();
      if (src[i] === "+") {
        i++;
        v += parseTerm();
      } else if (src[i] === "-") {
        i++;
        v -= parseTerm();
      } else break;
    }
    return v;
  };
  try {
    const v = parseExpr();
    skipSpace();
    if (i !== src.length) return null; // trailing garbage → not confidently parseable
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/** Where a scored step's prompt encodes a computable arithmetic expression
 * AND its correct choice is a plain number, compute the expression (pure
 * code, no LLM) and compare. Steps that don't meet both conditions are
 * simply not counted — this is a heuristic net, not a claim of full
 * mathematical coverage. */
export function runAnswerKeyArithmeticGate(lesson: Pick<Lesson, "steps">): ValidatorVerdict {
  const validatorKey = "answer-key-arithmetic";
  const version = GROUNDING_GATES_VERSION;
  const checkedStepIds: string[] = [];
  const mismatches: string[] = [];

  for (const step of lesson.steps) {
    if (!CHOICE_SCORED_KINDS.has(step.kind)) continue;
    const choices = step.choices ?? [];
    const correct = choices.find((c) => c.correct === true);
    if (!correct) continue; // runAnswerKeyStructureGate already flags this
    const arithmetic = extractPromptArithmetic(step.prompt ?? "");
    for (const stated of arithmetic.stated) {
      const value = evaluateArithmeticExpression(stated.expr);
      if (value === null) continue;
      if (!checkedStepIds.includes(step.id)) checkedStepIds.push(step.id);
      if (Math.abs(value - stated.value) > 1e-6) {
        mismatches.push(`step ${step.id}: prompt states "${stated.expr} = ${stated.value}", but ${stated.expr} computes to ${value}`);
      }
    }
    const expr = arithmetic.question;
    if (!expr) continue;
    const computed = evaluateArithmeticExpression(expr);
    if (computed === null) continue;
    const declared = parseNumericAnswer(correct.t);
    if (declared === null) continue;
    if (!checkedStepIds.includes(step.id)) checkedStepIds.push(step.id);
    if (Math.abs(computed - declared) > 1e-6) {
      mismatches.push(
        `step ${step.id}: prompt expression "${expr}" computes to ${computed}, but the correct choice states ${declared}`,
      );
    }
  }

  if (mismatches.length > 0) {
    return { validatorKey, version, verdict: "fail", note: mismatches.join("; ") };
  }
  if (checkedStepIds.length === 0) {
    return {
      validatorKey,
      version,
      verdict: "not-run",
      note:
        "no scored step's prompt contained a computable arithmetic expression paired with a plain-numeric correct choice — a heuristic net, not a claim the lesson has no math",
    };
  }
  return {
    validatorKey,
    version,
    verdict: "pass",
    note: `computed and matched the correct choice for ${checkedStepIds.length} step(s): ${checkedStepIds.join(", ")}`,
  };
}

// ---------------------------------------------------------------------------
// (c) readability gate — SOFT
// ---------------------------------------------------------------------------

/**
 * Deterministic Spanish readability grade estimate using the Fernández-Huerta
 * formula (206.84 - 0.60 * P - 1.02 * F, mapped linearly onto US grade scale
 * 0..12) so Spanish lessons can be measured honestly instead of applying
 * English syllable rules.
 */
export function spanishReadabilityGrade(text: string): number {
  const sentences = text
    .split(/[.!?¡¿]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const words = text.match(/[\p{L}\p{N}]+/gu) ?? [];
  if (words.length === 0) return 0;
  const sentenceCount = Math.max(1, sentences.length);
  let syllables = 0;
  for (const w of words) {
    const groups = w.toLowerCase().match(/[aeiouáéíóúü]+/g);
    syllables += Math.max(1, groups ? groups.length : 1);
  }
  const p = (syllables / words.length) * 100; // syllables per 100 words
  const f = (sentenceCount / words.length) * 100; // sentences per 100 words
  const fhScore = 206.84 - 0.6 * p - 1.02 * f;
  // Map Fernández-Huerta ease (100=very easy ~grade 1, 0=graduate ~grade 12).
  const grade = Math.max(0, Math.min(12, ((100 - fhScore) / 100) * 12));
  return Number(grade.toFixed(2));
}

export const READABILITY_SUPPORTED_LOCALES: ReadonlySet<string> = new Set(["en", "es"]);

/**
 * WS2.5: Hard readability gate for generated content using the learner's
 * delivery level as target. Supports English (Flesch-Kincaid) and Spanish
 * (Fernández-Huerta). Unsupported locales return `"not-run"` and MUST NOT be
 * auto-certified.
 */
export function runReadabilityGate(
  lesson: Lesson,
  requestedReadingDemand: string | null | undefined,
  locale: string | null | undefined = "en",
): ValidatorVerdict {
  const validatorKey = "readability-heuristic";
  const version = GROUNDING_GATES_VERSION;
  const demandGrade = gradeNumberOf(requestedReadingDemand ?? undefined);
  if (demandGrade == null) {
    return {
      validatorKey,
      version,
      verdict: "not-run",
      note:
        "no requested reading-demand band was supplied to compare against (deterministic sentence-length/syllable heuristic only, not a linguistic review)",
    };
  }
  const baseLocale = String(locale ?? "en").trim().toLowerCase().split(/[-_]/)[0] || "en";
  if (!READABILITY_SUPPORTED_LOCALES.has(baseLocale)) {
    return {
      validatorKey,
      version,
      verdict: "not-run",
      note: `readability measurement not supported for locale "${locale}"; marked not_run and auto-certification refused (heuristic only, not a linguistic review)`,
    };
  }
  let prose: string;
  try {
    prose = extractProseFromLesson(lesson);
  } catch {
    return {
      validatorKey,
      version,
      verdict: "not-run",
      note: "learner-facing prose could not be extracted for measurement (heuristic sentence-length/syllable check)",
    };
  }
  if (prose.trim().length === 0) {
    return {
      validatorKey,
      version,
      verdict: "not-run",
      note: "no measurable learner-facing prose (heuristic sentence-length/syllable check)",
    };
  }
  const measured =
    baseLocale === "es" ? spanishReadabilityGrade(prose) : fleschKincaidGrade(prose);
  const formula = baseLocale === "es" ? "Fernández-Huerta (es)" : "Flesch-Kincaid (en)";
  const withinTolerance = measured <= demandGrade + READING_DEMAND_TOLERANCE_FK;
  return {
    validatorKey,
    version,
    verdict: withinTolerance ? "pass" : "fail",
    note: `hard/heuristic ${formula} sentence-length/syllable estimate, not a linguistic review: measured grade ${measured.toFixed(2)} (band ${readabilityBandFor(measured)}) vs requested delivery demand band "${requestedReadingDemand}" (grade ${demandGrade}, tolerance ${READING_DEMAND_TOLERANCE_FK})`,
  };
}

// ---------------------------------------------------------------------------
// (d) source-integrity gate — HARD
// ---------------------------------------------------------------------------

export interface PinnedSourceChunk {
  sourceId: string;
  contentHash: string;
}

export interface CitedSourceChunk {
  sourceId: string;
  contentHash?: string | null;
}

export interface SourceIntegrityGateInput {
  /** The generation request's pinned curriculum source chunks (empty when
   * no chunk-level curriculum retrieval was bound to this request). */
  pinnedSources: readonly PinnedSourceChunk[];
  /** Source chunk ids/digests the SERVED artifact itself cites. */
  citedSourceChunkIds: readonly CitedSourceChunk[];
}

/** Every cited sourceChunkId must be in the pinned request's source list
 * with a matching digest. Fails closed on any mismatch; reports "not-run"
 * (never a fabricated pass) when there is nothing to check — no sources
 * were pinned, or the artifact cited none of the ones that were. */
export function runSourceIntegrityGate(input: SourceIntegrityGateInput): ValidatorVerdict {
  const validatorKey = "source-integrity";
  const version = GROUNDING_GATES_VERSION;
  if (input.pinnedSources.length === 0) {
    return {
      validatorKey,
      version,
      verdict: "not-run",
      note: "no curriculum source chunks were pinned to this generation request; nothing to verify citations against",
    };
  }
  if (input.citedSourceChunkIds.length === 0) {
    return {
      validatorKey,
      version,
      verdict: "not-run",
      note: `${input.pinnedSources.length} source chunk(s) were pinned to the request but the served artifact cited none of them; nothing to verify`,
    };
  }
  const pinnedById = new Map(input.pinnedSources.map((s) => [s.sourceId, s.contentHash]));
  const problems: string[] = [];
  for (const cited of input.citedSourceChunkIds) {
    const pinnedDigest = pinnedById.get(cited.sourceId);
    if (pinnedDigest === undefined) {
      problems.push(`cited sourceChunkId "${cited.sourceId}" is not in the pinned request's source list`);
      continue;
    }
    if (cited.contentHash && cited.contentHash !== pinnedDigest) {
      problems.push(
        `cited sourceChunkId "${cited.sourceId}" digest mismatch (cited ${cited.contentHash}, pinned ${pinnedDigest})`,
      );
    }
  }
  if (problems.length > 0) {
    return { validatorKey, version, verdict: "fail", note: problems.join("; ") };
  }
  return {
    validatorKey,
    version,
    verdict: "pass",
    note: `every cited source chunk (${input.citedSourceChunkIds.length}) is present in the pinned request list with a matching digest`,
  };
}

// ---------------------------------------------------------------------------
// (e) learner-context-disclosure gate — HARD (CR-E)
// ---------------------------------------------------------------------------

export interface LearnerContextDisclosureGateInput {
  /**
   * The de-identified IEP goal statements this generation was told
   * (`learner_context.iep.goalSummary.statements`); empty when there were
   * none. Read to compare, never written to the verdict.
   */
  goalStatements: readonly string[];
}

/** A lesson names an individual plan. Checked for EVERY generated lesson, with or without a goal summary. */
const PLAN_REFERENCE = /\bI\.?E\.?P\b/;
const PLAN_REFERENCE_CASELESS = /individuali[sz]ed education|individual education(?:al)? (?:plan|program)|special education|\b504 plan\b|\bannual goals?\b|\bgoal statements?\b/i;

/** Measurement-criterion phrasing of a goal: it has no place in a lesson. */
const CRITERION_PATTERNS: readonly RegExp[] = [
  /\b\d{1,3}\s?(?:%|percent)\s+(?:accuracy|of (?:the )?(?:time|trials|opportunities|attempts))\b/gi,
  /\b\d{1,2}\s+(?:out\s+)?of\s+\d{1,2}\s+(?:trials|opportunities|attempts|sessions|probes|occasions)\b/gi,
  /\bas measured by\b[^.,;]{3,60}/gi,
  /\bwith (?:no more than |fewer than |at most )?\d{1,2}\s+(?:verbal |visual |gestural |physical |adult )?prompts?\b/gi,
  /\b(?:across|over|for) \d{1,2} (?:consecutive )?(?:sessions|days|weeks|trials|data days)\b/gi,
];

const QUOTE_WINDOW_WORDS = 8;
const QUOTE_MIN_STATEMENT_WORDS = 6;

function disclosureWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, "")
    .replace(/[^\p{L}\p{N}%]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

/** Every string a lesson holds, with the step it sits in (or `lesson`). */
function lessonStrings(lesson: Pick<Lesson, "steps"> & Record<string, unknown>): Array<{ where: string; text: string }> {
  const out: Array<{ where: string; text: string }> = [];
  const walk = (value: unknown, where: string, depth: number): void => {
    if (depth > 12) return;
    if (typeof value === "string") {
      if (value.trim()) out.push({ where, text: value });
    } else if (Array.isArray(value)) {
      for (const item of value) walk(item, where, depth + 1);
    } else if (value && typeof value === "object") {
      for (const item of Object.values(value as Record<string, unknown>)) walk(item, where, depth + 1);
    }
  };
  for (const [key, value] of Object.entries(lesson)) {
    if (key === "steps") continue;
    walk(value, "lesson", 0);
  }
  for (const step of lesson.steps ?? []) walk(step, `step ${String((step as { id?: unknown }).id ?? "?")}`, 0);
  return out;
}

/**
 * The generated lesson must not reveal what generation was told about the
 * learner. It fails when any string of the lesson (learner-facing or held
 * server-side: both are stored and one is shown)
 *
 *   - names an individual education plan (checked for every lesson);
 *   - repeats eight consecutive words of a goal statement it was given (a
 *     whole statement, when the statement is six or seven words long);
 *   - repeats a measurement criterion of a goal statement ("with 80 percent
 *     accuracy", "in 4 of 5 trials").
 *
 * It is a pattern check. A close paraphrase of a goal is not detected. The
 * verdict note names the step and the rule, never the text, and reads the
 * same whether or not a goal summary was supplied, so a stored receipt does
 * not say whether a learner has a plan.
 */
export function runLearnerContextDisclosureGate(
  lesson: Pick<Lesson, "steps"> & Record<string, unknown>,
  input: LearnerContextDisclosureGateInput | null | undefined,
): ValidatorVerdict {
  const validatorKey = "learner-context-disclosure";
  const version = GROUNDING_GATES_VERSION;
  const strings = lessonStrings(lesson);
  const problems = new Set<string>();

  const windows = new Set<string>();
  const criteria = new Set<string>();
  for (const statement of input?.goalStatements ?? []) {
    if (typeof statement !== "string") continue;
    const words = disclosureWords(statement);
    if (words.length >= QUOTE_MIN_STATEMENT_WORDS) {
      const size = Math.min(QUOTE_WINDOW_WORDS, words.length);
      for (let i = 0; i + size <= words.length; i += 1) windows.add(words.slice(i, i + size).join(" "));
    }
    for (const pattern of CRITERION_PATTERNS) {
      for (const match of statement.matchAll(pattern)) criteria.add(disclosureWords(match[0]).join(" "));
    }
  }

  for (const { where, text } of strings) {
    if (PLAN_REFERENCE.test(text) || PLAN_REFERENCE_CASELESS.test(text)) problems.add(`${where}: names an individual plan`);
    if (windows.size === 0 && criteria.size === 0) continue;
    const words = disclosureWords(text);
    const joined = ` ${words.join(" ")} `;
    for (const criterion of criteria) {
      if (criterion && joined.includes(` ${criterion} `)) {
        problems.add(`${where}: repeats learner-context text`);
        break;
      }
    }
    if (windows.size > 0) {
      for (const size of new Set([...windows].map((w) => w.split(" ").length))) {
        let hit = false;
        for (let i = 0; i + size <= words.length; i += 1) {
          if (windows.has(words.slice(i, i + size).join(" "))) {
            hit = true;
            break;
          }
        }
        if (hit) {
          problems.add(`${where}: repeats learner-context text`);
          break;
        }
      }
    }
  }

  if (problems.size > 0) {
    return { validatorKey, version, verdict: "fail", note: [...problems].slice(0, 8).join("; ") };
  }
  return { validatorKey, version, verdict: "pass", note: "no string of the lesson names an individual plan or repeats learner-context text" };
}

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------

export interface RunGroundingGatesInput {
  lesson: Lesson;
  target: { skillCode: string };
  servedSkillCode: string;
  declaredByModel?: { skillCode?: unknown; standardCode?: unknown } | null;
  requestedReadingDemand?: string | null;
  pinnedSources: readonly PinnedSourceChunk[];
  citedSourceChunkIds: readonly CitedSourceChunk[];
  /**
   * SG13: the WORDS the request asked the lesson to teach (objective text,
   * target/bridge skill title, topic anchor) and the lesson's language. When
   * omitted the objective-alignment verdict is `not-run` (unverified) — an
   * id match is never promoted to semantic alignment.
   */
  objectiveReference?: {
    boundObjective?: string | null;
    boundSkillId?: string | null;
    texts: readonly (string | null | undefined)[];
    locale?: string | null;
  } | null;
  /**
   * C9: the generated-activity plan the lesson is checked against. When
   * omitted the activity-contract verdict is `not-run`; the generator always
   * supplies it, for a fresh generation and for every cache read.
   */
  activity?: ActivityContractGateInput | null;
  /**
   * CR-E: the goal statements generation was told, for the disclosure gate.
   * The gate runs for every lesson; with none it still rejects a lesson that
   * names an individual plan.
   */
  learnerContextDisclosure?: LearnerContextDisclosureGateInput | null;
  /**
   * Staging #1251: the served lesson is hand-authored (no model wrote it).
   * Only the render-capability gate reads it, to accept authored band
   * activity scenes; every other gate holds authored content to the same
   * rule. Omitted means generated, the strict default.
   */
  authoredContent?: boolean;
}

export interface RunGroundingGatesResult {
  verdicts: ValidatorVerdict[];
  hardFailure: boolean;
}

/** Run every grounding gate over one served artifact and roll the verdicts
 * up into a single pass/fail-blocking decision. Pure — no IO. */
export function runGroundingGates(input: RunGroundingGatesInput): RunGroundingGatesResult {
  const verdicts: ValidatorVerdict[] = [
    runExactTargetGate({
      target: input.target,
      servedSkillCode: input.servedSkillCode,
      declaredByModel: input.declaredByModel ?? null,
    }),
    runAnswerKeyStructureGate(input.lesson),
    runAnswerKeyArithmeticGate(input.lesson),
    runScaffoldRungGate(input.lesson),
    runRenderCapabilityGate(input.lesson, { authored: input.authoredContent === true }),
    runReflectionInteractionGate(input.lesson),
    runActivityContractGate(input.lesson, input.activity ?? null),
    runReadabilityGate(
      input.lesson,
      input.requestedReadingDemand ?? null,
      input.objectiveReference?.locale ?? "en",
    ),
    runSourceIntegrityGate({
      pinnedSources: input.pinnedSources,
      citedSourceChunkIds: input.citedSourceChunkIds,
    }),
    runObjectiveAlignmentGate({
      lesson: input.lesson,
      boundObjective: input.objectiveReference?.boundObjective,
      boundSkillId: input.objectiveReference?.boundSkillId,
      referenceTexts: input.objectiveReference?.texts ?? [],
      locale: input.objectiveReference?.locale ?? null,
      version: GROUNDING_GATES_VERSION,
    }),
    runLearnerContextDisclosureGate(input.lesson as Lesson & Record<string, unknown>, input.learnerContextDisclosure ?? null),
  ];
  return { verdicts, hardFailure: hasHardFailure(verdicts) };
}

/** Best-effort extraction of the target id(s) the RAW model payload
 * declared about itself, before this service overwrites skillCode to the
 * pinned cell target. `skillCode` is a REAL signal here — see
 * ExactTargetGateInput.declaredByModel's doc comment for the exact prompt
 * instruction that asks the model to echo it verbatim. Most generations
 * echo nothing under `standardCode`; that absence is not a failure, just
 * nothing extra to cross-check (see runExactTargetGate). */
export function extractModelDeclaredTarget(
  payload: unknown,
): { skillCode?: unknown; standardCode?: unknown } | null {
  if (!payload || typeof payload !== "object") return null;
  const top = payload as Record<string, unknown>;
  const lesson = top.lesson && typeof top.lesson === "object" ? (top.lesson as Record<string, unknown>) : null;
  const skillCode = lesson?.skillCode ?? top.skillCode;
  const standardCode = lesson?.standardCode ?? top.standardCode;
  if (skillCode === undefined && standardCode === undefined) return null;
  return { skillCode, standardCode };
}

/** Best-effort extraction of curriculum source-chunk citations the model
 * payload declared. No prompt schema asks for this yet (Workstream 8 gap,
 * stated honestly in the audit) — this reads a couple of reasonable shapes
 * and otherwise returns an empty list, never a guess. */
export function extractCitedSourceChunks(payload: unknown): CitedSourceChunk[] {
  if (!payload || typeof payload !== "object") return [];
  const top = payload as Record<string, unknown>;
  const lesson = top.lesson && typeof top.lesson === "object" ? (top.lesson as Record<string, unknown>) : null;
  const raw = top.sourceChunkIds ?? top.citations ?? lesson?.sourceChunkIds ?? lesson?.citations;
  if (!Array.isArray(raw)) return [];
  const out: CitedSourceChunk[] = [];
  for (const entry of raw) {
    if (typeof entry === "string" && entry) {
      out.push({ sourceId: entry });
    } else if (entry && typeof entry === "object") {
      const e = entry as Record<string, unknown>;
      const sourceId = typeof e.sourceId === "string" ? e.sourceId : typeof e.id === "string" ? e.id : null;
      if (!sourceId) continue;
      const contentHash =
        typeof e.contentHash === "string" ? e.contentHash : typeof e.digest === "string" ? e.digest : null;
      out.push({ sourceId, contentHash });
    }
  }
  return out;
}

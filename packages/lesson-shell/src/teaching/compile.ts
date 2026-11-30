/**
 * teaching-program/v1 compiler: program × realization → an ordinary
 * `LessonTemplate` every existing runtime already serves, scores and
 * persists.
 *
 * Node → step mapping (stage = presentation order, purpose = evidence):
 *
 *   prerequisite_check → checkin  · ready    · entry_check     (unscored; I'm-new route)
 *   explain            → teach    · learn    · teaching
 *   model              → teach    · learn    · teaching        (worked-model beats)
 *   guided             → guided   · guided   · practice        (0 mastery; guided evidence)
 *     └ reteach        → teach + guided follow-up, server-held until the branch fires
 *   transfer           → mcq      · practice · practice
 *   rehearsal          → speak    · practice · practice        (participation only, 0 mastery)
 *   independent        → mcq      · show     · independent_check
 *   reflect            → reflect  · reflect  · reflection
 *
 * Every step works the bound target (`objectiveRole: "target"`,
 * `constructId` = the canonical skill id). The legacy `visual` is always a
 * truthful bars drawing of the same state (or omitted where bars cannot draw
 * it honestly, e.g. unequal parts — the chunks carry the text equivalent),
 * so clients without the worked-model renderer still get the instruction.
 */
import type { Lesson, LessonTemplate, Step, StepVisual } from "../types.js";
import { lessonSchema } from "../types.js";
import { barsFallbackOf, type AreaFractionState } from "./area-fraction.js";
import {
  TEACHING_COMPILER_VERSION,
  WORKED_MODEL_SCHEMA,
  type AgeRegister,
  type Beat,
  type BeatCopy,
  type CoreState,
  type ItemCopy,
  type TeachingItem,
  type TeachingProgram,
  type TeachingRealization,
} from "./program.js";
import { validateRealization, validateTeachingProgram, type TeachingIssue } from "./validate.js";
import type { LessonTeaching, WorkedModel } from "./wire.js";

/** Deterministic, dependency-free content digest (FNV-1a 64, hex). Not a security hash. */
export function contentDigest(value: unknown): string {
  const text = typeof value === "string" ? value : stableStringify(value);
  let h1 = 0xcbf29ce4 >>> 0;
  let h2 = 0x84222325 >>> 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c * 31 + i), 0x01000193) >>> 0;
  }
  return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as Record<string, unknown>)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify((value as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

export class TeachingCompileError extends Error {
  constructor(
    message: string,
    readonly issues: TeachingIssue[],
  ) {
    super(message);
    this.name = "TeachingCompileError";
  }
}

export interface CompileOptions {
  register: AgeRegister;
  /**
   * Prerequisite ids the server holds actual evidence for. Only these may
   * appear under "You already know"; everything else is checked, not assumed.
   */
  evidencedPrerequisites?: readonly string[];
  /** Learner-safe label per prerequisite id, for the "You already know" list. */
  prerequisiteLabels?: Record<string, string>;
}

export interface CompiledTeachingLesson {
  template: LessonTemplate;
  teaching: LessonTeaching;
}

const SERIES_A = "#7C3AED";
const SERIES_B = "#0F766E";

function wireState(s: CoreState, shape: AreaFractionState["shape"]): WorkedModel["beats"][number]["state"] {
  return { shape, parts: s.parts ? [...s.parts] : null, shaded: [...s.shaded], label: s.label };
}

function barsVisual(states: Array<{ state: CoreState; label: string; color?: string }>, shape: AreaFractionState["shape"]): StepVisual | undefined {
  const bars = [];
  for (const { state, label, color } of states) {
    const bar = barsFallbackOf({ ...state, shape }, label);
    if (!bar) return undefined;
    bars.push(color ? { ...bar, color } : bar);
  }
  return bars.length ? { type: "bars", bars } : undefined;
}

function demonstration(
  program: TeachingProgram,
  r: TeachingRealization,
  nodeId: string,
  representation: string,
  beats: Beat[],
): WorkedModel {
  return {
    schema: WORKED_MODEL_SCHEMA,
    mode: "demonstration",
    programId: program.id,
    programVersion: program.version,
    nodeId,
    representation,
    skin: { contextId: r.contextId, art: r.skin.art, wholeNoun: r.skin.wholeNoun, partNoun: r.skin.partNoun },
    beats: beats.map((beat) => {
      const copy = r.beats[beat.id] as BeatCopy;
      return {
        id: beat.id,
        action: beat.action,
        state: wireState(beat.post, r.shape),
        narration: copy.narration,
        caption: copy.caption,
        why: copy.why,
        staticEquivalent: copy.staticEquivalent,
        focus: [...beat.focus],
      };
    }),
  };
}

function stimulus(program: TeachingProgram, r: TeachingRealization, nodeId: string, item: TeachingItem, copy: ItemCopy): WorkedModel {
  const tagged = item.stimulus.length > 1;
  return {
    schema: WORKED_MODEL_SCHEMA,
    mode: "stimulus",
    programId: program.id,
    programVersion: program.version,
    nodeId,
    representation: "item_stimulus",
    skin: { contextId: r.contextId, art: r.skin.art, wholeNoun: r.skin.wholeNoun, partNoun: r.skin.partNoun },
    beats: item.stimulus.map((s, i) => ({
      id: `${item.id}.s${i}`,
      action: "show",
      state: wireState(s, r.shape),
      ...(tagged ? { tag: String.fromCharCode(65 + i) } : {}),
      narration: "",
      caption: "",
      why: "",
      staticEquivalent: copy.stimulusText[i]!,
      focus: [],
    })),
  };
}

function beatChunks(beats: Beat[], r: TeachingRealization): string[] {
  // The text form of the worked model, one beat per chunk — what a client
  // without the renderer pages through, and the static/no-motion equivalent.
  return beats.map((b) => {
    const c = r.beats[b.id] as BeatCopy;
    return `${c.narration} (${c.why})`;
  });
}

/**
 * The reduced-choice subset a reduced_choices access plan shows (staging
 * #1251: the scaffold-rungs gate requires one on every choice step with more
 * than two choices). It keeps the correct choice and the first listed
 * distractor, which each program lists first as the misconception the item
 * targets, so a learner on two choices still meets that misconception.
 */
function reducedChoiceSubset(choices: TeachingItem["choices"]): number[] | undefined {
  if (choices.length <= 2) return undefined;
  const correct = choices.findIndex((c) => c.correct === true);
  if (correct < 0) return undefined;
  const tagged = choices.findIndex((c, i) => i !== correct && Boolean(c.misconceptionId));
  const distractor = tagged >= 0 ? tagged : choices.findIndex((_, i) => i !== correct);
  return [correct, distractor].sort((a, b) => a - b);
}

function itemStep(
  program: TeachingProgram,
  r: TeachingRealization,
  nodeId: string,
  item: TeachingItem,
  shape: {
    id: string;
    stage: Step["stage"];
    kind: Step["kind"];
    purpose: NonNullable<Step["purpose"]>;
    masteryDelta: number;
    isCheck?: boolean;
    brainWhy?: string;
  },
): Step {
  const copy = r.items[item.id] as ItemCopy;
  const tagged = item.stimulus.length > 1;
  const visual = barsVisual(
    item.stimulus.map((state, i) => ({
      state,
      label: tagged ? String.fromCharCode(65 + i) : "",
      ...(tagged ? { color: i === 0 ? SERIES_A : SERIES_B } : {}),
    })),
    r.shape,
  );
  return {
    id: shape.id,
    stage: shape.stage,
    kind: shape.kind,
    prompt: copy.prompt,
    simplePrompt: copy.simplePrompt,
    // Legacy clients draw bars; where bars cannot draw the stimulus honestly
    // (unequal parts) they get its text equivalent as a captioned scene —
    // never a missing picture, never a dishonest one.
    visual: visual ?? { type: "scene", emoji: "📏", caption: copy.stimulusText.join(" ") },
    choices: item.choices.map((c) => ({ t: copy.choiceText?.[c.key] ?? c.key, ...(c.correct ? { correct: true } : {}) })),
    ...(reducedChoiceSubset(item.choices) ? { reduced: reducedChoiceSubset(item.choices) } : {}),
    hints: [...copy.hints],
    anotherWay: copy.anotherWay,
    feedbackRight: copy.feedbackRight,
    masteryDelta: shape.masteryDelta,
    ...(shape.isCheck ? { isCheck: true } : {}),
    purpose: shape.purpose,
    objectiveRole: "target",
    constructId: program.objective.targetSkillId,
    readAloud: `${copy.prompt} ${copy.stimulusText.join(" ")}`,
    ...(shape.brainWhy ? { brainWhy: shape.brainWhy } : {}),
    teachingModel: stimulus(program, r, nodeId, item, copy),
  };
}

/**
 * Compile one realization of a program. Throws `TeachingCompileError` with
 * every issue when the program or the realization fails the gate, when the
 * realization is not qualified, or when it does not serve the register.
 */
export function compileTeachingLesson(
  program: TeachingProgram,
  r: TeachingRealization,
  opts: CompileOptions,
): CompiledTeachingLesson {
  const pv = validateTeachingProgram(program);
  if (!pv.ok) throw new TeachingCompileError(`program ${program.id} failed the teaching gate`, pv.issues);
  const rv = validateRealization(program, r);
  if (!rv.ok) throw new TeachingCompileError(`realization ${r.contextId} failed the teaching gate`, rv.issues);
  if (r.status !== "qualified") {
    throw new TeachingCompileError(`realization ${r.contextId} is ${r.status}`, [
      { code: "realization_not_qualified", path: r.contextId, message: `status ${r.status}` },
    ]);
  }
  if (!r.registers.includes(opts.register)) {
    throw new TeachingCompileError(`realization ${r.contextId} does not serve register ${opts.register}`, [
      { code: "register_unavailable", path: r.contextId, message: opts.register },
    ]);
  }

  const evidenced = new Set(opts.evidencedPrerequisites ?? []);
  const already = program.prerequisites
    .filter((p) => evidenced.has(p.id))
    .map((p) => opts.prerequisiteLabels?.[p.id] ?? p.id);

  const steps: Step[] = [{ id: "uf-welcome", stage: "ready", kind: "welcome", prompt: "", hints: [] }];
  for (const node of program.nodes) {
    switch (node.role) {
      case "orient":
        // The orient line is the welcome card's framing — no separate screen
        // of repeated framing before the lesson starts.
        steps[0] = { ...steps[0]!, readAloud: r.orient.prompt };
        break;
      case "prerequisite_check":
        steps.push({
          id: node.id,
          stage: "ready",
          kind: "checkin",
          prompt: r.prerequisiteCheck.prompt,
          choices: r.prerequisiteCheck.choices.map((t) => ({ t })),
          hints: [],
          brainWhy: r.prerequisiteCheck.brainWhy,
          purpose: "entry_check",
          objectiveRole: "target",
          constructId: program.objective.targetSkillId,
        });
        break;
      case "explain":
        steps.push({
          id: node.id,
          stage: "learn",
          kind: "teach",
          title: r.explain.title,
          prompt: r.explain.prompt,
          chunks: [...r.explain.chunks],
          vocab: [...r.explain.vocab],
          readAloud: r.explain.chunks.join(" "),
          hints: [],
          purpose: "teaching",
          objectiveRole: "target",
          constructId: program.objective.targetSkillId,
        });
        // The learner says the idea back before the model: production between
        // two teaching steps, never a check.
        steps.push({
          id: `${node.id}~say`,
          stage: "learn",
          kind: "speak",
          prompt: "Say the big idea back in your own words.",
          micSeed: r.explain.chunks[r.explain.chunks.length - 1] ?? r.explain.prompt,
          masteryDelta: 0,
          hints: [],
          purpose: "practice",
          objectiveRole: "target",
          constructId: program.objective.targetSkillId,
          brainWhy: "Saying it back helps it stick. This one is practice, not a test.",
        });
        break;
      case "model": {
        const last = node.beats[node.beats.length - 1]!;
        const copy = r.models[node.id]!;
        const visual = barsVisual([{ state: last.post, label: last.post.label ?? "" }], r.shape);
        steps.push({
          id: node.id,
          stage: "learn",
          kind: "teach",
          title: copy.title,
          prompt: copy.prompt,
          chunks: beatChunks(node.beats, r),
          readAloud: node.beats.map((b) => (r.beats[b.id] as BeatCopy).narration).join(" "),
          ...(visual ? { visual } : {}),
          hints: [],
          purpose: "teaching",
          objectiveRole: "target",
          constructId: program.objective.targetSkillId,
          teachingModel: demonstration(program, r, node.id, node.representation, node.beats),
        });
        break;
      }
      case "guided": {
        const step = itemStep(program, r, node.id, node.item, {
          id: node.id,
          stage: "guided",
          kind: "guided",
          purpose: "practice",
          masteryDelta: 0,
          brainWhy: "We do this one together before you try one on your own.",
        });
        if (node.reteach) {
          const reteachCopy = r.models[`${node.id}.reteach`]!;
          const last = node.reteach.beats[node.reteach.beats.length - 1]!;
          const visual = barsVisual([{ state: last.post, label: last.post.label ?? "" }], r.shape);
          const reteachTeach: Step = {
            id: `${node.id}~reteach-model`,
            stage: "learn",
            kind: "teach",
            title: reteachCopy.title,
            prompt: reteachCopy.prompt,
            chunks: beatChunks(node.reteach.beats, r),
            readAloud: node.reteach.beats.map((b) => (r.beats[b.id] as BeatCopy).narration).join(" "),
            ...(visual ? { visual } : {}),
            hints: [],
            purpose: "teaching",
            objectiveRole: "target",
            constructId: program.objective.targetSkillId,
            brainWhy: "Let's look at it a different way, then try a new one together.",
            teachingModel: demonstration(program, r, `${node.id}.reteach`, node.reteach.representation, node.reteach.beats),
          };
          const followUp = itemStep(program, r, `${node.id}.reteach`, node.reteach.followUp, {
            id: `${node.id}~reteach-followup`,
            stage: "guided",
            kind: "guided",
            purpose: "practice",
            masteryDelta: 0,
            brainWhy: "A new one, together — the next one is yours.",
          });
          step.misconceptionReteach = { misconceptionId: node.reteach.misconceptionId, steps: [reteachTeach, followUp] };
        }
        steps.push(step);
        break;
      }
      case "transfer":
        steps.push(
          itemStep(program, r, node.id, node.item, { id: node.id, stage: "practice", kind: "mcq", purpose: "practice", masteryDelta: 8 }),
        );
        break;
      case "rehearsal":
        steps.push({
          id: node.id,
          stage: "practice",
          kind: "speak",
          prompt: r.rehearsal.prompt,
          micSeed: r.rehearsal.modeledLine,
          // A modeled line read back is rehearsal: participation, never a check.
          masteryDelta: 0,
          hints: [],
          purpose: "practice",
          objectiveRole: "target",
          constructId: program.objective.targetSkillId,
          brainWhy: "Saying the idea helps it stick. This one is practice, not a test.",
        });
        break;
      case "independent":
        steps.push(
          itemStep(program, r, node.id, node.item, {
            id: node.id,
            stage: "show",
            kind: "mcq",
            purpose: "independent_check",
            masteryDelta: 12,
            isCheck: true,
          }),
        );
        break;
      case "reflect":
        steps.push({
          id: node.id,
          stage: "reflect",
          kind: "reflect",
          prompt: r.reflect.prompt,
          choices: r.reflect.choices.map((t) => ({ t })),
          hints: [],
          purpose: "reflection",
          objectiveRole: "target",
        });
        break;
    }
  }

  const teaching: LessonTeaching = {
    schema: "teaching-program/v1",
    programId: program.id,
    programVersion: program.version,
    programDigest: contentDigest(program),
    compilerVersion: TEACHING_COMPILER_VERSION,
    targetSkillId: program.objective.targetSkillId,
    realization: {
      contextId: r.contextId,
      version: r.version,
      register: opts.register,
      quiet: r.quiet,
      digest: contentDigest(r),
    },
  };

  const lesson: Lesson = lessonSchema.parse({
    title: r.lesson.title,
    objective: "Show and name one equal part of a whole as a unit fraction, like 1/4.",
    why: r.lesson.why,
    already,
    byEnd: already.length ? r.lesson.byEnd : `${r.lesson.byEnd} ${r.lesson.welcomeCheck}`,
    skillCode: `${program.objective.standardCode} — Understand unit fractions`,
    steps,
    nextUp: program.nextObjective.label,
    homeworkTie: null,
    teaching,
  });

  return {
    teaching,
    template: {
      id: `${program.id}.v${program.version}`,
      tutorSlug: program.tutorSlug as LessonTemplate["tutorSlug"],
      version: program.version,
      skillCode: program.objective.standardCode,
      graphSkillIds: [program.objective.targetSkillId],
      difficultyBand: "on_grade",
      gradeBand: program.gradeBand,
      lesson,
      teaching: { programId: program.id, programVersion: program.version },
    },
  };
}

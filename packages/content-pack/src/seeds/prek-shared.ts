/**
 * Shared authoring helpers for the K12-5 PRE_K packs.
 *
 * Every PreK pack is a play routine an adult runs at a table or on a mat
 * while the screen mirrors the real objects. The helpers here keep the
 * contract identical across subjects:
 *
 *   - evidence is recorded on the PreK observation ladder
 *     (`PREK_OBSERVATION_LEVELS` in @aivo/skill-graphs): independent /
 *     prompted / partner-assisted / not observed, where only `independent`
 *     is a demonstrated skill and `not observed` is a state, never a score;
 *   - nothing is timed; pointing, reaching, eye gaze, gesture, sign, AAC and
 *     object exchange are complete answers everywhere;
 *   - PRE_SYMBOLIC variants are facilitator scripts with real, mouth-safe,
 *     age-appropriate objects, recording the response before any modeling,
 *     with a pass always available.
 *
 * `math-prek-fall-2026` predates this module and carries the same contract
 * inline; `k12-5-prek-pack.test.ts` checks both forms.
 */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, Rubric } from "../types.js";

export const PREK_DATE = "2026-11-08T00:00:00Z";
/** Alias kept for the K12-5 pack authoring contract consumers (world-languages inventory, tests). */
export const PREK_K12W5_DATE = PREK_DATE;
/** Tag carried by a pack's orientation probe (first lesson: watch, do not test). */
export const PREK_ORIENTATION_TAG = "prek:orientation-probe";

export type PreKLevel = NonNullable<NonNullable<Activity["adaptations"]>["functioningLevels"]>[number];
export const PREK_ALL_LEVELS: readonly PreKLevel[] = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"];

/** The observation-ladder criterion every PreK formative and summative check carries. */
export function observationCriterion(what: string, independentCue: string, promptedCue: string): Rubric["criteria"][number] {
  return {
    id: "observation",
    description: `How the learner ${what}. Only Independent counts as the skill demonstrated.`,
    levels: [
      { score: 3, label: "Independent", descriptor: `${independentCue} with no added gesture, model, word or physical help.` },
      { score: 2, label: "Prompted", descriptor: promptedCue },
      { score: 1, label: "Partner-assisted", descriptor: "Completed with hand-under-hand guidance or with a partner carrying part of the action." },
      { score: 0, label: "Not observed", descriptor: "No opportunity, no engagement, or the learner declined. Recorded as a state, never as failure." },
    ],
  };
}

export function accuracyCriterion(id: string, description: string, notYet: string, partly: string, yes: string): Rubric["criteria"][number] {
  return {
    id,
    description,
    levels: [
      { score: 0, label: "Not yet", descriptor: notYet },
      { score: 1, label: "Partly", descriptor: partly },
      { score: 2, label: "Yes", descriptor: yes },
    ],
  };
}

export function observationRubric(
  observation: [what: string, independentCue: string, promptedCue: string],
  accuracy: [id: string, description: string, notYet: string, partly: string, yes: string],
): Rubric {
  return { criteria: [observationCriterion(...observation), accuracyCriterion(...accuracy)] };
}

export type PreKCues = [supported: string, lowVerbal: string, nonVerbal: string, preSymbolic: string];

/**
 * Attach the five-level adaptation block to a PreK activity. `cues` are the
 * re-authored prompts for SUPPORTED, LOW_VERBAL, NON_VERBAL and the
 * facilitator script for PRE_SYMBOLIC; the response mode follows the
 * activity type (manipulation for drag/match, pointing otherwise).
 */
export function play(activity: Activity, cues: PreKCues, context: string, levels: readonly PreKLevel[] = PREK_ALL_LEVELS): Activity {
  const [supported, lowVerbal, nonVerbal, preSymbolic] = cues;
  const mode = activity.type === "drag_drop" || activity.type === "match" ? "manipulation" : "pointing";
  const variants: NonNullable<NonNullable<Activity["adaptations"]>["variants"]> = {};
  if (levels.includes("SUPPORTED")) variants.SUPPORTED = { prompt: supported, responseMode: mode, supports: ["adult reads the prompt and waits", "one object or card at a time"] };
  if (levels.includes("LOW_VERBAL")) variants.LOW_VERBAL = { prompt: lowVerbal, responseMode: mode, supports: ["pointing or one word is a complete answer", "adult names the choices before the child answers"] };
  if (levels.includes("NON_VERBAL")) variants.NON_VERBAL = { prompt: nonVerbal, responseMode: mode, supports: ["eye gaze, reaching and AAC count as pointing", "choices stay in fixed positions"] };
  if (levels.includes("PRE_SYMBOLIC")) variants.PRE_SYMBOLIC = { prompt: `Facilitator: ${preSymbolic}`, responseMode: "manipulation", supports: ["real mouth-safe objects on the table; the screen mirrors them", "record the observation level before any modeling; a pass is always available"] };
  return {
    ...activity,
    tags: activity.tags ?? [`context:${context}`],
    adaptations: { functioningLevels: [...levels], variants },
  };
}

export function choices(labels: readonly string[], correctIndex: number): Activity["choices"] {
  return labels.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === correctIndex }));
}

/** A row of labeled, colored cards (objects, feelings, places, tools …). */
export function labeledCards(id: string, cards: ReadonlyArray<{ label: string; fill: string }>, alt: string): Asset {
  const w = 90;
  const width = cards.length * (w + 10) + 10;
  const body = cards
    .map((c, i) => {
      const x = 10 + i * (w + 10);
      return `<rect x="${x}" y="10" width="${w}" height="70" rx="10" fill="${c.fill}" stroke="#365846" stroke-width="2"/><text x="${x + w / 2}" y="52" font-size="13" font-weight="bold" text-anchor="middle" fill="#17322a">${c.label}</text>`;
    })
    .join("");
  return {
    id,
    kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 90"><rect width="${width}" height="90" fill="#fff"/><g font-family="sans-serif">${body}</g></svg>`,
    alt,
  };
}

/** Two groups of the same object with clearly different counts. */
export function twoGroups(id: string, leftCount: number, rightCount: number, fill: string, alt: string): Asset {
  const dots = (count: number, x0: number) => Array.from({ length: count }, (_, i) => `<circle cx="${x0 + 30 + (i % 3) * 40}" cy="${40 + Math.floor(i / 3) * 36}" r="12" fill="${fill}"/>`).join("");
  return {
    id,
    kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120"><rect width="320" height="120" fill="#fff"/><rect x="10" y="12" width="140" height="96" rx="10" fill="#f3efe4" stroke="#8a7a4a" stroke-width="3"/><rect x="170" y="12" width="140" height="96" rx="10" fill="#f3efe4" stroke="#8a7a4a" stroke-width="3"/>${dots(leftCount, 10)}${dots(rightCount, 170)}</svg>`,
    alt,
  };
}

/** A simple scene board with labeled zones (rug, door, sink; water, tree, grass …). */
export function sceneBoard(id: string, title: string, zones: ReadonlyArray<{ label: string; fill: string }>, alt: string): Asset {
  const width = 360;
  const zw = (width - 20) / zones.length;
  const body = zones
    .map((z, i) => `<rect x="${10 + i * zw}" y="40" width="${zw - 6}" height="100" rx="8" fill="${z.fill}" stroke="#365846" stroke-width="2"/><text x="${10 + i * zw + (zw - 6) / 2}" y="95" font-size="13" font-weight="bold" text-anchor="middle" fill="#17322a">${z.label}</text>`)
    .join("");
  return {
    id,
    kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 150"><rect width="${width}" height="150" fill="#fff"/><g font-family="sans-serif"><text x="${width / 2}" y="26" font-size="15" font-weight="bold" text-anchor="middle" fill="#17322a">${title}</text>${body}</g></svg>`,
    alt,
  };
}

/** First-next(-last) picture strip with labeled frames. */
export function sequenceStrip(id: string, frames: readonly string[], alt: string): Asset {
  const w = 100;
  const width = frames.length * (w + 16) + 10;
  const body = frames
    .map((f, i) => {
      const x = 10 + i * (w + 16);
      const arrow = i < frames.length - 1 ? `<text x="${x + w + 4}" y="55" font-size="16" fill="#365846">→</text>` : "";
      return `<rect x="${x}" y="14" width="${w}" height="76" rx="8" fill="#eef4f1" stroke="#365846" stroke-width="2"/><text x="${x + w / 2}" y="40" font-size="11" fill="#555" text-anchor="middle">${["First", "Next", "Last"][i] ?? ""}</text><text x="${x + w / 2}" y="66" font-size="13" font-weight="bold" fill="#17322a" text-anchor="middle">${f}</text>${arrow}`;
    })
    .join("");
  return {
    id,
    kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 100"><rect width="${width}" height="100" fill="#fff"/><g font-family="sans-serif">${body}</g></svg>`,
    alt,
  };
}

/** The five level statements every PreK pack carries; `materials` names the real kit. */
export function prekLevelAdaptations(routine: string, materials: string): NonNullable<ContentPack["levelAdaptations"]> {
  return {
    STANDARD: {
      description: `An adult reads every prompt aloud during ${routine} while the screen mirrors the real ${materials}; the child answers by pointing, tapping, placing, gesturing or saying a word. Evidence is recorded on the observation ladder, and only an independent response counts as the skill shown.`,
      supports: ["adult-read prompts with the real objects beside the screen", "pointing, placing and gesture accepted in place of speech"],
      responseModes: ["pointing", "selection", "manipulation", "verbal", "gesture"],
    },
    SUPPORTED: {
      description: `One object or card at a time, with the adult modeling once before each new kind of task and then waiting; choices never exceed three and a request to see or hear it again is always granted.`,
      supports: ["model-then-wait on every new task type", "one card or object at a time with unlimited repeats"],
      responseModes: ["pointing", "selection", "manipulation", "gesture"],
    },
    LOW_VERBAL: {
      description: "Pointing, a gesture or one word is a complete answer; the adult names the choices before the child responds and never asks for a sentence.",
      supports: ["single-word or pointing answers", "adult names each choice first"],
      responseModes: ["pointing", "single_word", "selection", "manipulation"],
    },
    NON_VERBAL: {
      description: "Every item is answerable by pointing, eye gaze, reaching, placing an object or pressing a symbol on AAC; nothing requires speech, and the choices stay in fixed places on the table and the screen.",
      supports: ["eye gaze and reaching recorded as pointing", "AAC symbol buttons for the routine's choices and 'again'"],
      responseModes: ["pointing", "eye_gaze", "manipulation", "aac_symbol", "selection"],
    },
    PRE_SYMBOLIC: {
      description: `A facilitator runs ${routine} with real, mouth-safe ${materials} and the screen only mirrors the table. The learner's reach, gaze, hand-over or placement is the response; the facilitator records independent, prompted, partner-assisted or not observed before offering any help, and a pass is always available.`,
      supports: ["large mouth-safe objects laid out before each prompt", "observation level recorded before modeling; pass card in reach"],
      responseModes: ["manipulation", "gesture", "eye_gaze"],
    },
  };
}

export function sealPreKPack(draft: Omit<ContentPack, "review">, standards: string[], releaseNotes: string): ContentPack {
  return sealAuthoredPack(draft, {
    reviewerId: "curriculum-review@aivolearning.com",
    reviewerName: "AIVO Curriculum Review Board",
    reviewedAt: PREK_DATE,
    standards,
    releaseNotes,
  });
}

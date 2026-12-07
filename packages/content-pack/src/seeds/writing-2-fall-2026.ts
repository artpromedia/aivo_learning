/**
 * Writing — Grade 2 — Fall 2026 (K12-7).
 *
 * The first grade-2 writing pack, continuing the grade-1 opinion sequence on
 * the reviewed graph `k12w1-writing-k-8`. Two grade-2 skills:
 *
 *   ccss-writing.2.W.1.reasons-closure   Back your opinion and land the ending        (CCSS W.2.1)
 *   ccss-writing.2.L.2a                  Capitalize holidays, products, and places    (CCSS L.2.2a)
 *
 * Unit through-line: "Pen-Pal Mailbag". The class has pen pals, a
 * second-grade class that lives far away. Each letter in the mailbag asks
 * what the class thinks, and the class writes back with an opinion, at least
 * two reasons and an ending sentence (W.2.1 reasons and closure). The letters
 * are full of holidays, favorite things and places, so the class learns the
 * capitals those special names need (L.2.2a).
 *
 * Every taught skill carries the full seven-phase loop in this order:
 * instruction, guided practice, independent practice (two forms), formative
 * check (two forms, each distractor a named misconception), reteach,
 * transfer, summative (rubric with an independence criterion).
 *
 * Prerequisite probes. Both skills have a grade-1 prerequisite in the graph
 * (ccss-writing.1.W.1 and ccss-writing.1.L.2a) that is TAUGHT in
 * `writing-1-fall-2026`. The planner can only probe a prerequisite the same
 * pack carries a formative check for, so this pack carries two formative
 * checks for each of those grade-1 skills, under their true skill ids, as new
 * equivalent forms. They are readiness checks only; this pack does not teach
 * those two skills. The publish floor requires a pack to open with
 * instruction, so the probe block for the first skill sits after its two
 * instruction activities; the planner selects probes by skill id, not by
 * file position.
 *
 * Composition, not selection, is the construct of the opinion skill: its
 * first independent task, its transfer task and its summative all ask the
 * learner to COMPOSE (write, type, or dictate) and are rubric-scored.
 * Transcription is not scored: an adult may write down the learner's exact
 * words, whole sentences or one word or phrase at a time. An adult supplying
 * or rewording a reason or the ending is help and is scored as helped. For
 * the capitalization skill the reverse holds: the learner's own choice is
 * the construct.
 *
 * Product names in this pack (Plembo, Trundlo, Krenzo, Twirlo, Snazzle) are
 * invented for the unit; no real brand is used. Place and holiday names are
 * real.
 *
 * Functioning levels. Every activity declares STANDARD, SUPPORTED and
 * LOW_VERBAL with an authored LOW_VERBAL variant. Every activity except the
 * three composing tasks of the opinion skill also declares NON_VERBAL with
 * an authored speech-free variant. The capitalization skill is claimed at
 * all four of those levels. The opinion skill is claimed at STANDARD,
 * SUPPORTED and LOW_VERBAL only: its evidence statements ask for the
 * learner's own reasons and concluding sentence "by writing, typing, or
 * dictating", and assembling a letter from reason cards an adult wrote is
 * not that (see `composing()` below; decided by the independent red-team
 * pass and recorded in the review notes). No skill is claimed at
 * PRE_SYMBOLIC. The publish floor requires pack-level coverage of all five
 * levels, so facilitator-led real-object routines are authored on three
 * activities only (the two instruction activities and the reteach of the
 * opinion skill); they are shared participation routines, nothing in them is
 * scored or counts as evidence of a grade-2 skill, and no loop exists at
 * that level.
 *
 * NON_VERBAL variants were rewritten for that level on 2026-12-07 (D4: a
 * template variant is no longer served). Each keyed task is a choice between
 * two short cards; the grade-1 readiness composing probe is built from strips
 * and single word cards or the learner's own AAC system. Every variant says
 * in its evidence claim what it shows and what it does not. The opinion
 * skill's three composing tasks still do not declare NON_VERBAL.
 *
 * Agent-authored. See docs/curriculum/k12-7/review/writing-2-fall-2026.md.
 * Review of the original material: owner-attested:2026-11-16.
 * Adapted NON_VERBAL provenance is recorded on each LevelVariant.
 */
import type { AgentReview, ContentPack, LevelVariant, ResponseMode, Rubric, RubricCriterion } from "../types.js";
import { sealSeedPack } from "./seal-seed.js";

type Level = "STANDARD" | "SUPPORTED" | "LOW_VERBAL" | "NON_VERBAL" | "PRE_SYMBOLIC";

/** The four levels every activity of this pack is authored for. */
const core = (): Level[] => ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"];
/** Core levels plus an unscored PRE_SYMBOLIC participation routine. */
const coreWithRoutine = (): Level[] => [...core(), "PRE_SYMBOLIC"];
/**
 * Levels of the three rubric-scored composing tasks of the opinion skill
 * (independent, transfer, summative). NON_VERBAL is NOT declared (red-team
 * decision, 2026-11-16): the evidence statements ask for the learner's own
 * reasons and concluding sentence "by writing, typing, or dictating" and,
 * unlike the grade-1 opinion skill, do not name assembling or a speech
 * device. Building a letter from reason cards an adult wrote is recognition
 * (the same act `w2-rc-ind-02` scores as recognition), and a ready-made
 * ending starter supplies the concluding sentence, so neither is honest
 * evidence of this skill. `ccss-writing.2.W.1.reasons-closure` therefore
 * does not bind at NON_VERBAL.
 */
const composing = (): Level[] => ["STANDARD", "SUPPORTED", "LOW_VERBAL"];

const PLAN_ROWS = `<g fill='#fffbe8' stroke='#c8a05c' stroke-width='2'><rect x='6' y='6' width='328' height='32' rx='6'/><rect x='6' y='42' width='328' height='32' rx='6'/><rect x='6' y='78' width='328' height='32' rx='6'/><rect x='6' y='114' width='328' height='32' rx='6'/></g><rect x='6' y='6' width='74' height='32' rx='6' fill='#e0863b'/><rect x='6' y='42' width='74' height='32' rx='6' fill='#2e9e4f'/><rect x='6' y='78' width='74' height='32' rx='6' fill='#2e9e4f'/><rect x='6' y='114' width='74' height='32' rx='6' fill='#8e44ad'/><g font-family='sans-serif' font-size='12' text-anchor='middle' fill='#fff' font-weight='bold'><text x='43' y='27'>I think</text><text x='43' y='63'>Reason 1</text><text x='43' y='99'>Reason 2</text><text x='43' y='135'>Ending</text></g>`;
const LETTER_PLAN_MODEL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 152'>${PLAN_ROWS}<g font-family='sans-serif' font-size='10.5' fill='#123'><text x='88' y='26'>A blanket fort is the best.</text><text x='88' y='62'>A fort is a cozy place to read.</text><text x='88' y='98'>You can build it a new way every time.</text><text x='88' y='134'>That is why a blanket fort is my favorite.</text></g></svg>`;
const LETTER_PLAN_BLANK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 152'>${PLAN_ROWS}<g stroke='#b9b2a0' stroke-width='2' stroke-linecap='round'><line x1='92' y1='29' x2='322' y2='29'/><line x1='92' y1='65' x2='322' y2='65'/><line x1='92' y1='101' x2='322' y2='101'/><line x1='92' y1='137' x2='322' y2='137'/></g></svg>`;
const letterKitSvg = (cards: readonly string[]): string =>
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 198'><rect x='4' y='4' width='352' height='190' rx='10' fill='#fafbfe' stroke='#9bb7d4' stroke-width='2'/><text x='14' y='22' font-family='sans-serif' font-size='11' fill='#1d4e79' font-weight='bold'>Plan strips (no words supplied for Ending)</text><g fill='#fffbe8' stroke='#c8a05c' stroke-width='1.5'><rect x='12' y='28' width='164' height='24' rx='5'/><rect x='184' y='28' width='164' height='24' rx='5'/><rect x='12' y='56' width='164' height='24' rx='5'/><rect x='184' y='56' width='164' height='24' rx='5'/></g><g font-family='sans-serif' font-size='10.5' fill='#123' font-weight='bold'><text x='20' y='44'>I think ___</text><text x='192' y='44'>One reason is ___</text><text x='20' y='72'>Another reason is ___</text><text x='192' y='72' fill='#8e44ad'>Ending: ___</text></g><text x='14' y='98' font-family='sans-serif' font-size='11' fill='#1d4e79' font-weight='bold'>Topic cards and blank word cards</text>${cards
    .map((w, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = 12 + col * 114;
      const y = 104 + row * 40;
      return `<rect x='${x}' y='${y}' width='106' height='32' rx='6' fill='#fff' stroke='#3399cc' stroke-width='1.8'/><text x='${x + 53}' y='${y + 20}' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#123'>${w}</text>`;
    })
    .join("")}<rect x='126' y='144' width='106' height='32' rx='6' fill='#fff' stroke='#8e44ad' stroke-width='1.8' stroke-dasharray='4 3'/><text x='179' y='164' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#6b4fa3'>your word</text><rect x='240' y='144' width='106' height='32' rx='6' fill='#fff' stroke='#8e44ad' stroke-width='1.8' stroke-dasharray='4 3'/><text x='293' y='164' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#6b4fa3'>your phrase</text></svg>`;
const LETTER_KIT_RECESS_SVG = letterKitSvg(["morning", "afternoon", "recess", "awake"]);
const LETTER_KIT_FIELDDAY_SVG = letterKitSvg(["relay race", "bean-bag toss", "team", "fast"]);
const LETTER_KIT_MAILBAG_SVG = letterKitSvg(["drawing", "riddle", "picture", "laugh"]);
const OPINION_STRIPS_BLANK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 152'><g fill='#fffbe8' stroke='#c8a05c' stroke-width='2'><rect x='6' y='6' width='328' height='32' rx='6'/><rect x='6' y='42' width='328' height='32' rx='6'/><rect x='6' y='78' width='328' height='32' rx='6'/><rect x='6' y='114' width='328' height='32' rx='6'/></g><rect x='6' y='6' width='74' height='32' rx='6' fill='#3399cc'/><rect x='6' y='42' width='74' height='32' rx='6' fill='#e0863b'/><rect x='6' y='78' width='74' height='32' rx='6' fill='#2e9e4f'/><rect x='6' y='114' width='74' height='32' rx='6' fill='#8e44ad'/><g font-family='sans-serif' font-size='12' text-anchor='middle' fill='#fff' font-weight='bold'><text x='43' y='27'>Topic</text><text x='43' y='63'>I think</text><text x='43' y='99'>Why</text><text x='43' y='135'>Closing</text></g><g stroke='#b9b2a0' stroke-width='2' stroke-linecap='round'><line x1='92' y1='29' x2='322' y2='29'/><line x1='92' y1='65' x2='322' y2='65'/><line x1='92' y1='101' x2='322' y2='101'/><line x1='92' y1='137' x2='322' y2='137'/></g></svg>`;
const OPINION_KIT_SPECIALS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 198'><rect x='4' y='4' width='352' height='190' rx='10' fill='#fafbfe' stroke='#9bb7d4' stroke-width='2'/><text x='14' y='22' font-family='sans-serif' font-size='11' fill='#1d4e79' font-weight='bold'>Starter strips</text><g fill='#fffbe8' stroke='#c8a05c' stroke-width='1.5'><rect x='12' y='28' width='164' height='24' rx='5'/><rect x='184' y='28' width='164' height='24' rx='5'/><rect x='12' y='56' width='164' height='24' rx='5'/><rect x='184' y='56' width='164' height='24' rx='5'/></g><g font-family='sans-serif' font-size='10.5' fill='#123' font-weight='bold'><text x='20' y='44'>I am writing about ___</text><text x='192' y='44'>I think ___</text><text x='20' y='72'>because ___</text><text x='192' y='72'>That is why ___</text></g><text x='14' y='98' font-family='sans-serif' font-size='11' fill='#1d4e79' font-weight='bold'>Single picture-word cards and blank cards</text><g fill='#fff' stroke='#3399cc' stroke-width='1.8'><rect x='12' y='104' width='106' height='32' rx='6'/><rect x='126' y='104' width='106' height='32' rx='6'/><rect x='240' y='104' width='106' height='32' rx='6'/><rect x='12' y='144' width='106' height='32' rx='6'/></g><circle cx='28' cy='123' r='4' fill='#1d4e79'/><path d='M32 123 v-11 l7 -2 v10' fill='none' stroke='#1d4e79' stroke-width='2'/><circle cx='141' cy='120' r='7' fill='#f0ad4e' stroke='#8a5a2b' stroke-width='1.5'/><path d='M254 126 q4 -10 8 0 q4 -10 8 0' fill='none' stroke='#2e9e4f' stroke-width='2'/><path d='M22 166 l7 -8 l7 4' fill='none' stroke='#e0863b' stroke-width='2.5' stroke-linecap='round'/><g font-family='sans-serif' font-size='12' text-anchor='middle' fill='#123'><text x='74' y='124'>music</text><text x='188' y='124'>gym</text><text x='302' y='124'>sing</text><text x='74' y='164'>run</text></g><g fill='#fff' stroke='#8e44ad' stroke-width='1.8' stroke-dasharray='4 3'><rect x='126' y='144' width='106' height='32' rx='6'/><rect x='240' y='144' width='106' height='32' rx='6'/></g><g font-family='sans-serif' font-size='11' text-anchor='middle' fill='#6b4fa3'><text x='179' y='164'>your word</text><text x='293' y='164'>your word</text></g></svg>`;
const OPINION_SANDWICH_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 170'><path d='M40 54 Q150 -6 260 54 Z' fill='#e2b06a' stroke='#a8742c' stroke-width='2'/><rect x='34' y='60' width='232' height='28' rx='8' fill='#8fd08f' stroke='#3a8f3e' stroke-width='2'/><rect x='34' y='94' width='232' height='28' rx='8' fill='#f6d55c' stroke='#c9a400' stroke-width='2'/><rect x='40' y='128' width='220' height='32' rx='10' fill='#e2b06a' stroke='#a8742c' stroke-width='2'/><g font-family='sans-serif' font-size='13' text-anchor='middle' fill='#123' font-weight='bold'><text x='150' y='44'>What I think</text><text x='150' y='79'>Reason 1</text><text x='150' y='113'>Reason 2</text><text x='150' y='149'>Ending</text></g></svg>`;
const THREE_SPECIAL_NAMES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 120'><g fill='#fffbe8' stroke='#c8a05c' stroke-width='2'><rect x='8' y='8' width='98' height='104' rx='8'/><rect x='116' y='8' width='98' height='104' rx='8'/><rect x='224' y='8' width='98' height='104' rx='8'/></g><rect x='37' y='18' width='40' height='38' rx='4' fill='#fff' stroke='#555' stroke-width='2'/><rect x='37' y='18' width='40' height='10' rx='4' fill='#3399cc'/><polygon points='57,32 61,40 69,40 63,45 65,53 57,48 49,53 51,45 45,40 53,40' fill='#f0a81e'/><rect x='145' y='28' width='40' height='27' fill='#f4d58d' stroke='#b8892b' stroke-width='2'/><rect x='141' y='20' width='48' height='9' rx='2' fill='#e0b85a' stroke='#b8892b' stroke-width='2'/><path d='M273 18 c-9 0 -15 7 -15 15 c0 10 15 23 15 23 c0 0 15 -13 15 -23 c0 -8 -6 -15 -15 -15 Z' fill='#d63a2f'/><circle cx='273' cy='33' r='5' fill='#fff'/><g font-family='sans-serif' text-anchor='middle' fill='#123'><text x='57' y='79' font-size='17'><tspan fill='#c0392b' font-weight='bold'>E</tspan>arth <tspan fill='#c0392b' font-weight='bold'>D</tspan>ay</text><text x='165' y='79' font-size='20'><tspan fill='#c0392b' font-weight='bold'>P</tspan>lembo</text><text x='273' y='79' font-size='20'><tspan fill='#c0392b' font-weight='bold'>O</tspan>hio</text></g><g font-family='sans-serif' font-size='12' text-anchor='middle' fill='#036'><text x='57' y='102'>a holiday</text><text x='165' y='102'>a product</text><text x='273' y='102'>a place</text></g></svg>`;
const ONE_OR_MANY_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 150'><rect x='6' y='6' width='308' height='138' rx='8' fill='#fff' stroke='#555' stroke-width='2'/><path d='M6 34 v-20 a8 8 0 0 1 8 -8 h292 a8 8 0 0 1 8 8 v20 Z' fill='#eef4ff' stroke='#555' stroke-width='2'/><line x1='160' y1='6' x2='160' y2='144' stroke='#555' stroke-width='2'/><g stroke='#ccc' stroke-width='1.5'><line x1='6' y1='62' x2='314' y2='62'/><line x1='6' y1='89' x2='314' y2='89'/><line x1='6' y1='116' x2='314' y2='116'/></g><g font-family='sans-serif' font-size='11' text-anchor='middle' fill='#1d4e79' font-weight='bold'><text x='83' y='24'>plain word: many</text><text x='237' y='24'>special name: just one</text></g><g font-family='sans-serif' font-size='14' text-anchor='middle' fill='#123'><text x='83' y='53'>holiday</text><text x='83' y='80'>toy</text><text x='83' y='107'>state</text><text x='83' y='134'>lake</text></g><g font-family='sans-serif' font-size='14' text-anchor='middle' fill='#c0392b' font-weight='bold'><text x='237' y='53'>Thanksgiving</text><text x='237' y='80'>Plembo</text><text x='237' y='107'>Texas</text><text x='237' y='134'>Lake Erie</text></g></svg>`;

/** Shared support lists for the keyed variants. */
const LV_CHOICES = ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"];
const LV_PRINT = [
  "the words are read aloud once; the cards differ only in their capital letters, so the learner looks at each card",
  "the prompt is repeated on request",
];
const LV_SORT = ["each card is read aloud before it is placed", "the groups are named aloud before the learner starts"];
/**
 * LOW_VERBAL composing: the learner dictates, one word or phrase at a time,
 * alongside the four topic cards in the composing kit SVG.
 * No reason or ending is supplied; only the opinion and reason starters are.
 */
const COMPOSING_LV_SUPPORTS = [
  "four plan strips: the starters 'I think', 'One reason is' and 'Another reason is', and a strip labeled 'Ending' that supplies no words",
  "four topic cards shown in the kit plus blank cards: an adult writes the learner's own spoken words or phrases exactly as said, and the learner places them on the strips",
  "the question is repeated on request; no ready-made reason card or ending card is offered",
];

// ── NON_VERBAL variants ──
// Each is written for this level, not cut down from the grade-level prompt:
// a prompt of at most 20 words that never repeats the STANDARD prompt, at
// most two cards of at most three words with the key authored on each, and
// a response by touch, pointing, eye gaze, switch or AAC, or (on the grade-1
// readiness composing probe) by building a piece from cards. A sort or tag
// task becomes one keyed choice between two cards and says in its evidence
// claim what it no longer covers. Every one declares `authoredBy:
// "agent_checked"`; the record of the separate review run is added to each
// before it is served (`levelVariantFindings`).
const NV_SELECT_MODES: readonly ResponseMode[] = ["selection", "pointing", "aac_symbol", "eye_gaze", "switch_scan"];
const NV_SHOW_MODES: readonly ResponseMode[] = ["pointing", "eye_gaze", "selection", "switch_scan"];
const NV_COMPOSE_MODES: readonly ResponseMode[] = [
  "manipulation",
  "selection",
  "pointing",
  "aac_symbol",
  "eye_gaze",
  "switch_scan",
  "drawing",
];
const NV_NO_SPEECH = "no spoken response required";
const NV_CARDS = "the two cards are read aloud one at a time; the learner touches, points to, looks at or switch-selects one";
const NV_PRINT_CARDS =
  "the words are read aloud once; the two cards differ only in their capital letters, so the learner compares them and touches, points to, looks at or switch-selects one";

interface NvCard {
  id: string;
  label: string;
  correct: boolean;
}

/** A NON_VERBAL worked example or reteach: shown and read aloud; nothing is scored. */
function nvShow(v: { prompt: string; assetRefs: string[]; supports: string[]; note: string }): LevelVariant {
  return {
    prompt: v.prompt,
    type: "narration",
    choices: [],
    assetRefs: v.assetRefs,
    responseMode: "pointing",
    responseModes: [...NV_SHOW_MODES],
    supports: v.supports,
    scoring: "observational",
    evidenceClaim: { demand: "unscored_expression", note: v.note },
    authoredBy: "agent_checked",
  };
}

/** A NON_VERBAL keyed choice between two cards, exactly one of them correct. */
function nvChoose(v: {
  prompt: string;
  choices: [NvCard, NvCard];
  supports: string[];
  note: string;
  assetRefs?: string[];
}): LevelVariant {
  return {
    prompt: v.prompt,
    type: "tap",
    choices: v.choices.map((c) => ({ ...c })),
    ...(v.assetRefs ? { assetRefs: v.assetRefs } : {}),
    responseMode: "selection",
    responseModes: [...NV_SELECT_MODES],
    supports: v.supports,
    scoring: "accuracy",
    evidenceClaim: { demand: "recognition", note: v.note },
    authoredBy: "agent_checked",
  };
}

/**
 * A NON_VERBAL composing task (the grade-1 readiness probe only): the
 * learner builds the piece by selecting strips and single word cards, or
 * with their own AAC system. No `scoring` is set: the activity's rubric
 * scores it, as at every other level.
 */
function nvCompose(v: { prompt: string; supports: string[]; note: string; assetRefs?: string[] }): LevelVariant {
  return {
    prompt: v.prompt,
    ...(v.assetRefs ? { assetRefs: v.assetRefs } : {}),
    responseMode: "manipulation",
    responseModes: [...NV_COMPOSE_MODES],
    supports: v.supports,
    evidenceClaim: { demand: "cued_formulation", note: v.note },
    authoredBy: "agent_checked",
  };
}

/** Separate review run for this pack's NON_VERBAL variants (D4 as amended 2026-12-06). */
const NV_REVIEW: AgentReview = {
  writer: "claude-code-nv-writer-writing-20261207",
  reviewer: "claude-code-nv-review-writing-20261207",
  reviewedAt: "2026-12-07T14:37:03Z",
  batch: "cc-nv-k12-7-writing-2026-12-07",
};
/** Marks a variant this review passed. */
const reviewed = (v: LevelVariant): LevelVariant => ({ ...v, agentReview: NV_REVIEW });
/** The same review run's re-check of the variants rewritten after its first pass. */
const NV_REVIEW_RECHECK: AgentReview = { ...NV_REVIEW, reviewedAt: "2026-12-07T14:48:01Z" };
const rechecked = (v: LevelVariant): LevelVariant => ({ ...v, agentReview: NV_REVIEW_RECHECK });

/** Capitalization skill: the learner's own choice is the construct. */
const CONVENTIONS_INDEPENDENCE: RubricCriterion = {
  id: "independence",
  description:
    "How much help the learner used with the capitals (reading the words aloud is not help; pointing to, naming or fixing a word or card is help)",
  levels: [
    {
      score: 1,
      label: "With help",
      descriptor: "An adult or the device pointed to a word or card, said which one to change, or placed it before the learner finished.",
    },
    {
      score: 2,
      label: "After one hint",
      descriptor: "The learner finished after one spoken reminder of the question (for example, 'Check each card'), with nothing pointed to, named or placed.",
    },
    {
      score: 3,
      label: "On their own",
      descriptor: "The learner made every choice with no hint, pointing or placing from anyone.",
    },
  ],
};

/** Opinion skill: the ideas are the construct; transcription is not. */
const IDEAS_INDEPENDENCE: RubricCriterion = {
  id: "independence",
  description:
    "How much help the learner used with the IDEAS (an adult writing down the learner's exact words is not help; an adult supplying a reason or the ending, or rewording what the learner said, is help)",
  levels: [
    {
      score: 1,
      label: "With help",
      descriptor: "An adult or the device supplied a reason or the ending: suggested the words, reworded what the learner said into a different sentence, offered a sentence, a ready-made reason card or an ending starter to copy or pick, or chose a card for the learner.",
    },
    {
      score: 2,
      label: "After one hint",
      descriptor: "Every reason and the ending came from the learner after one spoken reminder of a part (for example, 'Is there another reason?'), with no idea, word or card suggested.",
    },
    {
      score: 3,
      label: "On their own",
      descriptor: "The reasons and the ending all came from the learner with no reminder. Dictating to an adult who writes the exact words (whole sentences, or one word or phrase at a time) or typing still counts as on their own.",
    },
  ],
};

/** Grade-1 readiness probe: starter strips, single picture-word cards and AAC are allowed by 1.W.1. */
const PROBE_OPIN_INDEPENDENCE: RubricCriterion = {
  id: "independence",
  description:
    "How much help the learner used with the IDEAS (using the starter strips, single picture-word cards, AAC, or an adult scribe writing exact words is accepted; supplying a ready-made reason or closing sentence is help)",
  levels: [
    {
      score: 1,
      label: "With help",
      descriptor: "An adult or the device supplied a reason or closing, offered a ready-made reason or closing sentence to copy or pick, or chose a card for the learner.",
    },
    {
      score: 2,
      label: "After one hint",
      descriptor: "The opinion and reason came from the learner after one spoken reminder of a part (for example, 'Remember to tell why'), with no idea, word or card suggested.",
    },
    {
      score: 3,
      label: "On their own",
      descriptor: "The opinion and reason came from the learner with no reminder, whether handwritten, typed, dictated to a scribe, or assembled with the starter strips, single picture-word cards or AAC.",
    },
  ],
};

/** The rubric every grade-2 opinion composing task is scored with. */
function reasonsEndingRubric(): Rubric {
  return {
    criteria: [
      {
        id: "two-reasons",
        description:
          "Gives at least two of their own reasons that tell why they hold their opinion (any opinion is accepted; the opinion itself is never graded)",
        levels: [
          {
            score: 1,
            label: "Not yet",
            descriptor: "Gives no reason, only says the opinion again, or states no opinion for a reason to support.",
          },
          {
            score: 2,
            label: "Developing",
            descriptor: "Gives one reason that tells why, or two that say the same thing in different words, or adds a fact that does not tell why.",
          },
          {
            score: 3,
            label: "Secure",
            descriptor: "Gives two or more different reasons, and each one tells why they hold their opinion.",
          },
        ],
      },
      {
        id: "ending",
        description: "Closes the piece with a concluding sentence instead of stopping after the last reason",
        levels: [
          {
            score: 1,
            label: "Not yet",
            descriptor: "The piece stops after the last reason, with no ending sentence.",
          },
          {
            score: 2,
            label: "Developing",
            descriptor: "The last sentence is one more reason, a new subject, or only the words 'The end'.",
          },
          {
            score: 3,
            label: "Secure",
            descriptor: "Ends with a concluding sentence that points back to the opinion and shows the piece is finished (for example, 'That is why it is my choice').",
          },
        ],
      },
      IDEAS_INDEPENDENCE,
    ],
  };
}

const draft: Omit<ContentPack, "review"> = {
  id: "writing-2-fall-2026",
  title: "Writing — Grade 2 — Pen-Pal Mailbag: Reasons, Endings and Special-Name Capitals — Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "writing",
  gradeBand: "2",
  skillGraphRefs: ["k12w1-writing-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-11-16T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 6000,
    forceSubtitles: true,
  },
  unclaimedLevels: {
    PRE_SYMBOLIC:
      "Backing an opinion with two reasons and a concluding sentence and capitalizing special names both require symbolic text; pre-symbolic routines are unscored participation only.",
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Every prompt is read aloud and many are shown with a picture of the letter plan, cards or chart they name. Learners answer by choosing a card, tapping the words that need fixing, sorting cards, placing tags, or composing on their page. Composing tasks (the pen-pal letters and the speech card) may be handwritten, typed or dictated to an adult who writes the learner's exact words; transcription is not scored. Nothing is timed.",
      supports: [
        "read-aloud prompt audio with replay",
        "a picture of the letter plan, cards or chart on the tasks that name one",
        "handwriting, typing or dictation to an adult scribe accepted for every composing task",
      ],
      responseModes: ["selection", "manipulation", "drawing", "verbal", "text"],
    },
    SUPPORTED: {
      description:
        "The same tasks and the same prompts, one step at a time: the adult or device reads each choice or sentence separately, keeps the letter plan in view while the learner composes, and allows extra thinking time. For composing tasks the adult may write down the learner's exact words. Supplying a reason or an ending, pointing to a word, or fixing it is help; it is recorded on the independence criterion and never as independent work.",
      supports: [
        "choices and sentences read aloud one at a time",
        "the letter plan kept in view while composing",
        "extra thinking time",
      ],
      responseModes: ["selection", "pointing", "manipulation", "drawing", "verbal"],
    },
    LOW_VERBAL: {
      description:
        "Every activity has a re-authored prompt in short phrases that still asks the whole question. Keyed tasks stay scorable selections, sorts or placements answered by touching or pointing. Composing tasks are dictated one word or phrase at a time: an adult writes exactly what the learner says on blank cards and the learner places them on plan strips. On the grade-2 composing tasks the strips supply starters for the opinion and the two reasons only; the reasons and the ending are the learner's own words, and no ready-made reason or ending card is offered. On the grade-1 readiness composing probe, four starter strips and four single picture-word cards are paired with blank cards for the learner's own words. The starters are a partial cue, and each such variant says so in its evidence claim.",
      supports: [
        "short-phrase prompt audio",
        "choices, cards and groups read aloud one at a time before answering",
        "plan strips, single topic/picture-word cards and blank cards for composing, with the learner's own spoken words written down exactly",
      ],
      responseModes: ["selection", "pointing", "single_word", "manipulation"],
    },
    NON_VERBAL: {
      description:
        "Of the two grade-2 skills, only the capitalization skill is claimed at this level: special-name capitals are shown by choosing one of two cards by touch, pointing, eye gaze, switch or AAC, and every capitalization activity has its own speech-free variant written for this level, with a short prompt; a sort or tag task becomes one keyed choice, and its evidence claim says what it no longer covers. The skill's instruction and reteach variants are unscored worked examples. The five grade-1 readiness probes also declare this level, each with its own speech-free variant. Three are for the grade-1 opinion skill (ccss-writing.1.W.1): two are two-card choices (a reason, a closing), and w2-probe-opin-form-03 is composed on four starter strips with single picture-word cards and blank cards for the learner's own AAC words or drawings, or with the learner's own AAC system, which the grade-1 opinion evidence statement names as assembling. Two are two-card choices for grade-1 capitals (ccss-writing.1.L.2a). The grade-2 opinion skill (reasons and an ending) is NOT claimed at this level. Its evidence statements ask for the learner's own reasons and concluding sentence 'by writing, typing, or dictating' and, unlike the grade-1 opinion skill, do not name assembling or a speech device; picking reason cards an adult wrote is recognition, not the learner's own reasons. Its three composing tasks (independent, transfer, summative) therefore do not declare this level and no loop binds. Its teaching and recognition activities (instruction, guided practice, the reason sort, both checks and the reteach) keep speech-free variants so a learner who does not speak can take part in them; the keyed ones show recognition only and say so in their evidence claims, and the reteach's two-card try is noted, not scored. Whether composing with a learner's own AAC system should count as dictating is a decision for a human reviewer and the skill graph.",
      supports: [
        "on keyed tasks, two cards at a time, each read aloud; touch, point, look or switch-select to answer",
        "on the grade-1 readiness composing probe, four starter strips, single picture-word cards and blank cards for the learner's own AAC words or drawings, or the learner's own AAC system",
        "no spoken response required",
      ],
      responseModes: ["selection", "pointing", "eye_gaze", "switch_scan", "aac_symbol", "manipulation", "drawing"],
    },
    PRE_SYMBOLIC: {
      description:
        "No skill in this pack is claimed at this level. Backing a written opinion with reasons and an ending, and capitalizing the names of holidays, products and places, are both work with symbolic text, and no evidence statement of these two skills describes a pre-symbolic performance. Facilitator-led real-object routines are authored on three activities only (the two instruction activities and the reteach of the opinion skill): choosing between two real objects while the adult names what the learner does with the chosen one, and a shared 'finished' routine. They are shared participation routines observed by the adult: nothing in them is scored, taking part is all that is noted, they are not evidence of any grade-2 skill, and they do not form a lesson. The capitalization skill has no routine at this level.",
      supports: [
        "two-real-object choice tray with pause-and-wait observation",
        "a consistent 'finished' routine: the word, the sign and a finished box",
      ],
      responseModes: ["gesture", "manipulation"],
    },
  },
  assets: [
    {
      id: "img-letter-plan-model",
      kind: "inline_svg",
      src: LETTER_PLAN_MODEL_SVG,
      alt: "A letter plan with four strips. I think: A blanket fort is the best. Reason 1: A fort is a cozy place to read. Reason 2: You can build it a new way every time. Ending: That is why a blanket fort is my favorite.",
    },
    {
      id: "img-letter-plan-blank",
      kind: "inline_svg",
      src: LETTER_PLAN_BLANK_SVG,
      alt: "An empty letter plan with four strips labeled I think, Reason 1, Reason 2 and Ending. Each strip has a blank line to fill.",
    },
    {
      id: "img-letter-kit-recess",
      kind: "inline_svg",
      src: LETTER_KIT_RECESS_SVG,
      alt: "Recess composing kit with plan strips (I think, One reason is, Another reason is, and Ending with no words supplied), topic cards (morning, afternoon, recess, awake) and blank cards labeled your word and your phrase.",
    },
    {
      id: "img-letter-kit-fieldday",
      kind: "inline_svg",
      src: LETTER_KIT_FIELDDAY_SVG,
      alt: "Field-day composing kit with plan strips (I think, One reason is, Another reason is, and Ending with no words supplied), topic cards (relay race, bean-bag toss, team, fast) and blank cards labeled your word and your phrase.",
    },
    {
      id: "img-letter-kit-mailbag",
      kind: "inline_svg",
      src: LETTER_KIT_MAILBAG_SVG,
      alt: "Pen-pal mailbag composing kit with plan strips (I think, One reason is, Another reason is, and Ending with no words supplied), topic cards (drawing, riddle, picture, laugh) and blank cards labeled your word and your phrase.",
    },
    {
      id: "img-opinion-strips-blank",
      kind: "inline_svg",
      src: OPINION_STRIPS_BLANK_SVG,
      alt: "Four empty strips for planning an opinion piece, labeled Topic, I think, Why and Closing. Each strip has a blank line to fill.",
    },
    {
      id: "img-opinion-kit-specials",
      kind: "inline_svg",
      src: OPINION_KIT_SPECIALS_SVG,
      alt: "Special-classes composing kit with four starter strips (I am writing about, I think, because, That is why), four single picture-word cards (music, gym, sing, run) and two blank cards labeled your word, with no ready-made reason or closing sentences.",
    },
    {
      id: "img-opinion-sandwich",
      kind: "inline_svg",
      src: OPINION_SANDWICH_SVG,
      alt: "An opinion sandwich. The top slice of bread says What I think. Two fillings say Reason 1 and Reason 2. The bottom slice of bread says Ending.",
    },
    {
      id: "img-three-special-names",
      kind: "inline_svg",
      src: THREE_SPECIAL_NAMES_SVG,
      alt: "Three cards. A calendar page with a star and the words Earth Day, a holiday. A box with the word Plembo, a product. A map pin with the word Ohio, a place. The first letter of each word in the names is a red capital.",
    },
    {
      id: "img-one-or-many",
      kind: "inline_svg",
      src: ONE_OR_MANY_SVG,
      alt: "A chart with two columns. The left column, plain word: many, lists holiday, toy, state and lake in small letters. The right column, special name: just one, lists Thanksgiving, Plembo, Texas and Lake Erie, each starting with a capital letter.",
    },
  ],
  activities: [
    // ═══════════ ccss-writing.2.W.1.reasons-closure — Back your opinion and land the ending ═══════════
    // (prerequisite ccss-writing.1.W.1: probed below with two formative checks)
    // ── instruction ──
    {
      id: "w2-rc-inst-01",
      title: "The mailbag: back your opinion with two reasons",
      skillId: "ccss-writing.2.W.1.reasons-closure",
      type: "narration",
      phase: "instruction",
      prompt:
        "The mailbag is here! This year our class has pen pals: a second-grade class that lives far away. This week they ask, 'What is the best thing to build?' In first grade you learned to give an opinion with a reason. Second-grade writers back an opinion with at least TWO reasons, and each reason must tell WHY. Watch me plan my letter. My opinion: 'I think a blanket fort is the best thing to build.' Now I ask myself, 'Why do I think that?' and I count my reasons on two fingers. Reason one: 'A fort is a cozy place to read.' Does it tell why I like forts? Yes. Reason two: 'You can build it a new way every time.' Does it tell why? Yes, and it is a different reason from the first. Here is a sentence I will NOT use: 'Blankets are made of cloth.' It is true, but it does not tell why a fort is the best thing to build, so it is not a reason for my opinion. Two different reasons that tell why: now my opinion has strong backing.",
      difficulty: "intro",
      assetRefs: ["img-letter-plan-model"],
      tags: ["context:pen-pal-letters"],
      adaptations: {
        functioningLevels: coreWithRoutine(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "The pen pals ask: what is the best thing to build? My opinion: a blanket fort is the best. I back it with TWO reasons that tell why. One: a fort is a cozy place to read. Two: you can build it a new way every time. 'Blankets are made of cloth' is true, but it does not tell why. It is not a reason. Point to each reason strip as I read it.",
            responseMode: "pointing",
            supports: ["strips read aloud one at a time with a pause", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: reviewed(nvShow({
            prompt: "Second-grade writers back an opinion with two different reasons that tell why. Look at each strip.",
            assetRefs: ["img-letter-plan-model"],
            supports: [
              "each strip is read aloud with a pause: 'A blanket fort is the best.' 'A fort is a cozy place to read.' 'You can build it a new way every time.'",
              "the adult reads one true sentence that is not a reason, 'Blankets are made of cloth.', and says it does not tell why",
              "the learner looks at, touches or switch-selects each strip; no spoken response required",
            ],
            note: "Worked example of an opinion backed by two different reasons. No response is scored.",
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: this is a shared choosing routine. Nothing is scored and it is not evidence of the grade-2 skill; note only that the learner took part. Offer two real, safe objects the learner enjoys, such as a textured ball and a soft brush, one in each hand at the learner's eye level. Wait for a reach, a held look or a lean, and give the chosen object. Name the choice, then name two things you see the learner do with it: 'You squeeze it. You roll it.' Offer the pair again on swapped sides and name what you see in the same way.",
            responseMode: "gesture",
            supports: ["two familiar real objects offered at eye level", "pause-and-wait, then the adult names the observed choice and two things the learner does with it"],
          },
        },
      },
    },
    {
      id: "w2-rc-inst-02",
      title: "Land the ending",
      skillId: "ccss-writing.2.W.1.reasons-closure",
      type: "narration",
      phase: "instruction",
      prompt:
        "My letter has an opinion and two reasons. If I stop right after the second reason, my reader is left hanging, like a song that stops in the middle. So I land the ending with one more sentence. An ending sentence does two jobs: it reminds the reader what I think, and it shows that I am finished. It does not add a new reason, and it does not change the subject. Watch me test three sentences. 'Also, forts are fun to share.' That is one more reason, not an ending. 'I have a red umbrella.' That changes the subject. 'That is why a blanket fort is my favorite.' That one reminds my reader what I think, and it sounds finished. It is my ending. Here is my whole letter: 'I think a blanket fort is the best thing to build. A fort is a cozy place to read. You can build it a new way every time. That is why a blanket fort is my favorite.' Opinion, two reasons, ending.",
      difficulty: "intro",
      assetRefs: ["img-letter-plan-model"],
      tags: ["context:pen-pal-letters"],
      adaptations: {
        functioningLevels: coreWithRoutine(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Do not stop after the last reason. Land the ending. An ending sentence tells what you think one more time and shows you are done. 'Also, forts are fun to share' is one more reason, not an ending. 'I have a red umbrella' changes the subject. 'That is why a blanket fort is my favorite' is an ending. Point to the ending strip.",
            responseMode: "pointing",
            supports: ["the letter plan stays in view with its four strips", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: reviewed(nvShow({
            prompt: "An ending says what you think one more time and shows you are done. Look at the ending strip.",
            assetRefs: ["img-letter-plan-model"],
            supports: [
              "the ending strip is read aloud: 'That is why a blanket fort is my favorite.'",
              "the adult reads two sentences that are not endings: 'Also, forts are fun to share.' adds a reason, and 'I have a red umbrella.' changes the subject",
              "the learner looks at, touches or switch-selects the strips; no spoken response required",
            ],
            note: "Worked example of an ending sentence. No response is scored.",
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: this is a shared finishing routine. Nothing is scored and it is not evidence of the grade-2 skill; note only that the learner took part. After a short favorite activity, such as rolling a ball back and forth five times, mark the end the same way every time: say 'Finished', make the finished sign, and place the object in a finished box together. On later turns, pause before the last step and wait. Watch for a look at the box, a reach toward it, or the learner's own finished signal.",
            responseMode: "gesture",
            supports: ["a consistent 'finished' routine: the word, the sign and a finished box", "pause-and-wait before the last step"],
          },
        },
      },
    },

    // ═══════ Readiness probe for reasons-closure: ccss-writing.1.W.1 (taught in writing-1-fall-2026) ═══════
    // Formative checks only, under the prerequisite's true skill id; new equivalent forms.
    {
      id: "w2-probe-opin-form-01",
      title: "Warm-up check: a reason for Imani's opinion",
      skillId: "ccss-writing.1.W.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "A short warm-up before we open the mailbag. Imani wrote: 'I think the monkey bars are the best part of the playground.' Which sentence gives a reason for Imani's opinion?",
      difficulty: "core",
      evidenceClaim: {
        demand: "recognition",
        note: "Readiness probe for the grade-1 opinion skill: choosing the reason shows recognition only. It is not evidence of composing.",
      },
      choices: [
        { id: "fact", label: "They are made of metal.", correct: false },
        { id: "opinion-again", label: "The monkey bars are the best.", correct: false },
        { id: "reason", label: "I can swing all the way across.", correct: true },
      ],
      tags: [
        "context:pen-pal-letters",
        "prerequisite-probe",
        "misconception:fact:any-fact-about-the-topic-is-a-reason",
        "misconception:opinion-again:saying-the-opinion-again-is-a-reason",
      ],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "A warm-up. Imani wrote: 'I think the monkey bars are the best part of the playground.' Which sentence gives a reason for her opinion? Listen to each one, then touch it.",
            responseMode: "selection",
            supports: LV_CHOICES,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Warm-up. Imani thinks the monkey bars are the best part of the playground. Which card gives a reason?",
            choices: [
              { id: "fact", label: "Made of metal", correct: false },
              { id: "reason", label: "I swing across", correct: true },
            ],
            supports: [
              "each card is read aloud as the sentence it stands for: 'They are made of metal.' and 'I can swing all the way across.'; the learner touches, points to, looks at or switch-selects one",
              NV_NO_SPEECH,
            ],
            note: "Readiness probe for the grade-1 opinion skill: two cards read aloud, a reason and a plain fact. Recognition only; the restated-opinion misconception is not probed, and this is not evidence of composing.",
          })),
        },
      },
    },
    {
      id: "w2-probe-opin-form-02",
      title: "Warm-up check: a closing for Ravi's piece",
      skillId: "ccss-writing.1.W.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "One more warm-up. Ravi wrote: 'I am writing about fruit. I think grapes are the best fruit because they are sweet.' Which sentence would make a closing for Ravi's piece?",
      difficulty: "core",
      evidenceClaim: {
        demand: "recognition",
        note: "Readiness probe for the grade-1 opinion skill: choosing the closing shows recognition only. It is not evidence of composing.",
      },
      choices: [
        { id: "closing", label: "Now you know why I pick grapes.", correct: true },
        { id: "fact", label: "Grapes grow on vines.", correct: false },
        { id: "new-topic", label: "I also like fast trucks.", correct: false },
      ],
      tags: [
        "context:pen-pal-letters",
        "prerequisite-probe",
        "misconception:fact:a-new-fact-about-the-topic-is-a-closing",
        "misconception:new-topic:any-last-sentence-is-a-closing-even-on-a-new-topic",
      ],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "One more warm-up. Ravi wrote: 'I think grapes are the best fruit because they are sweet.' Which sentence would make a closing for his piece? Listen to each one, then touch it.",
            responseMode: "selection",
            supports: LV_CHOICES,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Ravi thinks grapes are the best fruit because they are sweet. Which card closes his piece?",
            choices: [
              { id: "closing", label: "I pick grapes.", correct: true },
              { id: "fact", label: "Vines grow grapes.", correct: false },
            ],
            supports: [
              "each card is read aloud as the sentence it stands for: 'Now you know why I pick grapes.' and 'Grapes grow on vines.'; the learner touches, points to, looks at or switch-selects one",
              NV_NO_SPEECH,
            ],
            note: "Readiness probe for the grade-1 opinion skill: two cards read aloud, a closing and a new fact about the topic. Recognition only; the new-topic misconception is not probed, and this is not evidence of composing.",
          })),
        },
      },
    },
    {
      id: "w2-probe-opin-form-03",
      title: "Warm-up check: compose a note on music time or gym time",
      skillId: "ccss-writing.1.W.1",
      type: "draw",
      phase: "formative_check",
      prompt:
        "One more warm-up before we open the mailbag. Think about two special classes: music time or gym time. There is no right or wrong answer. Make a short opinion piece with all four parts from first grade: name the topic, say what you think, give a reason why, and add a closing. Write it on your page, type it, or say it to a grown-up who writes down your exact words.",
      difficulty: "core",
      assetRefs: ["img-opinion-strips-blank", "img-opinion-kit-specials"],
      evidenceClaim: {
        demand: "independent_generation",
        note: "Readiness probe for the grade-1 opinion skill: the learner composes their own opinion piece with topic, opinion, reason and closing. Handwriting, typing or dictation to an adult scribe are all accepted and transcription is not scored.",
      },
      rubric: {
        criteria: [
          {
            id: "topic-and-opinion",
            description: "Names the topic and states what they think about it (any opinion is accepted)",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "No opinion is stated yet, or the learner does not respond.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "States what they think, but the topic is not named so a reader cannot tell what the piece is about.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names the topic and states what they think about it, in words that are spoken, written, typed or built with cards.",
              },
            ],
          },
          {
            id: "reason",
            description: "Gives a reason that tells why they hold the opinion",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "Gives no reason, or only says the opinion again.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gives a reason that does not fit the stated opinion, or only names the class again.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Gives at least one reason that tells why they think so.",
              },
            ],
          },
          {
            id: "closing",
            description: "Adds a closing word or sentence",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "The piece stops after the reason, with no closing.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "The last part starts a new idea instead of closing the piece.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Ends with a closing word or sentence that shows the piece is finished.",
              },
            ],
          },
          PROBE_OPIN_INDEPENDENCE,
        ],
      },
      tags: ["context:pen-pal-letters", "prerequisite-probe"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Warm-up: music time or gym time? No right or wrong. Build a short opinion piece with the strips and word cards: the topic, what you think, a reason why in your own words, and a closing. Say a word and a grown-up writes it on a blank card.",
            responseMode: "single_word",
            supports: [
              "four starter strips: 'I am writing about', 'I think', 'because', 'That is why'",
              "four single picture-word cards (music, gym, sing, run) and two blank cards ('your word') for the learner's own words; no ready-made reason or closing card",
              "the prompt is repeated on request",
            ],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Readiness probe for the grade-1 opinion skill built with starter strips, single-word picture cards and the learner's own words on blank cards. The strips are a partial cue; the opinion and reason are the learner's own. Scored on the same rubric.",
            },
          },
          NON_VERBAL: reviewed(nvCompose({
            prompt: "Warm-up: music time or gym time? Build a short opinion piece on the four strips with your own reason.",
            assetRefs: ["img-opinion-strips-blank", "img-opinion-kit-specials"],
            supports: [
              "four starter strips: 'I am writing about', 'I think', 'because', 'That is why'",
              "four single picture-word cards (music, gym, sing, run) or the learner's own AAC system, and two blank cards for the learner's own scribed AAC words or drawings; no ready-made reason or closing card",
              "the learner selects each strip and card by touch, eye gaze or switch; an adult reads the built piece back but never chooses a card; no spoken response required",
            ],
            note: "Readiness probe for the grade-1 opinion skill. Composition by selection: built from starter strips and single picture-word cards or the learner's own AAC vocabulary, which the grade-1 evidence statement names as assembling. It shows the topic, opinion, reason and closing the learner chose, not handwriting or spelling. The strips are a partial cue. Scored on the same rubric.",
          })),
        },
      },
    },

    // ── guided practice (reasons-closure) ──
    {
      id: "w2-rc-guided-01",
      title: "Find Amara's second reason",
      skillId: "ccss-writing.2.W.1.reasons-closure",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's answer a pen-pal letter together. The pen pals asked which class job is the best. Amara wrote: 'I think calendar helper is the best class job. You get to put the new number on the calendar.' She needs a second reason. Here is one hint: a second reason must tell why SHE thinks calendar helper is the best, and it must not say her first reason again. Which card is Amara's second reason?",
      difficulty: "intro",
      evidenceClaim: {
        demand: "recognition",
        note: "Choosing a reason card shows the learner can recognize a second, different reason. It is not evidence of composing reasons.",
      },
      choices: [
        { id: "fact", label: "Our class has ten jobs.", correct: false },
        { id: "same-again", label: "You get to stick the number on the calendar.", correct: false },
        { id: "reason", label: "You get to tell the class what day it is.", correct: true },
      ],
      tags: ["context:pen-pal-letters"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Amara wrote: 'I think calendar helper is the best class job. You get to put the new number on the calendar.' She needs a second reason. Hint: it must tell why, and it must not say the first reason again. Which card is her second reason? Listen to each card, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the one hint is repeated on request"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Amara thinks calendar helper is the best job: you put up the new number. Which card is a different reason?",
            choices: [
              { id: "same-again", label: "Stick the number", correct: false },
              { id: "reason", label: "Tell the day", correct: true },
            ],
            supports: [
              "each card is read aloud as the sentence it stands for: 'You get to stick the number on the calendar.' and 'You get to tell the class what day it is.'; the learner touches, points to, looks at or switch-selects one",
              "the hint 'A second reason tells why and does not say the first one again' is repeated on request",
              NV_NO_SPEECH,
            ],
            note: "Two cards read aloud: the learner tells a second, different reason from the first reason said again. Recognition only; not evidence of composing reasons.",
          })),
        },
      },
    },
    {
      id: "w2-rc-guided-02",
      title: "Land the ending of Amara's letter",
      skillId: "ccss-writing.2.W.1.reasons-closure",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Amara's letter now says: 'I think calendar helper is the best class job. You get to put the new number on the calendar. You get to tell the class what day it is.' It stops right after the last reason. Here is one hint: an ending sentence says what she thinks one more time and adds nothing new. Which card lands the ending?",
      difficulty: "core",
      evidenceClaim: {
        demand: "recognition",
        note: "Choosing an ending card shows the learner can recognize a concluding sentence. It is not evidence of composing one.",
      },
      choices: [
        { id: "ending", label: "That is why calendar helper is the job I like best.", correct: true },
        { id: "new-reason", label: "You also get to change the weather card.", correct: false },
        { id: "new-subject", label: "What is your favorite lunch?", correct: false },
      ],
      tags: ["context:pen-pal-letters"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Amara's letter has her opinion and two reasons. It stops right after the last reason. Hint: an ending sentence says what she thinks one more time and adds nothing new. Which card lands the ending? Listen to each card, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the one hint is repeated on request"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Amara's letter gives her opinion and two reasons, then stops. Which card lands the ending?",
            choices: [
              { id: "ending", label: "My favorite job", correct: true },
              { id: "new-reason", label: "Weather card too", correct: false },
            ],
            supports: [
              "Amara's letter is read aloud first: 'I think calendar helper is the best class job. You get to put the new number on the calendar. You get to tell the class what day it is.'",
              "each card is read aloud as the sentence it stands for: 'That is why calendar helper is the job I like best.' and 'You also get to change the weather card.'; the learner touches, points to, looks at or switch-selects one",
              NV_NO_SPEECH,
            ],
            note: "Two cards read aloud: an ending sentence and one more reason. The learner recognizes the sentence that closes the letter; the new-subject misconception is not probed. Recognition only; not evidence of composing an ending.",
          })),
        },
      },
    },
    // ── independent practice ──
    {
      id: "w2-rc-ind-01",
      title: "Write back: morning recess or afternoon recess?",
      skillId: "ccss-writing.2.W.1.reasons-closure",
      type: "draw",
      phase: "independent_practice",
      prompt:
        "Your turn to answer the mailbag. The pen pals ask: 'Is it better to have recess in the morning or in the afternoon?' There is no right or wrong answer. Start your letter with what YOU think. Then add at least two reasons of your own that tell why, and land the ending with a sentence that closes your letter. Write it on your page, type it, or say it to a grown-up who writes down your exact words.",
      difficulty: "core",
      assetRefs: ["img-letter-plan-blank", "img-letter-kit-recess"],
      evidenceClaim: {
        demand: "independent_generation",
        note: "The learner composes their own reasons and ending; no sentence is supplied. Handwriting, typing or dictation to an adult scribe are all accepted and transcription is not scored.",
      },
      rubric: reasonsEndingRubric(),
      tags: ["context:pen-pal-letters"],
      adaptations: {
        // NON_VERBAL is deliberately not declared: see `composing()`.
        functioningLevels: composing(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "The pen pals ask: is recess better in the morning or in the afternoon? No right or wrong. Build your letter on the plan strips. Start with what you think. Add at least two reasons of your own that tell why. Then land the ending in your own words. Say your words one at a time. A grown-up writes them on cards for you to place.",
            responseMode: "single_word",
            supports: COMPOSING_LV_SUPPORTS,
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Dictated one word or phrase at a time: an adult writes exactly what the learner says and the learner places the cards on the plan strips. The reasons and the ending are the learner's own words. The starters for the opinion and the reasons are a partial cue, so this is not unprompted generation. A reason or ending that an adult supplies or rewords is scored With help. Scored on the same rubric.",
            },
          },
        },
      },
    },
    {
      id: "w2-rc-ind-02",
      title: "Sort Yusuf's cards: reason or not?",
      skillId: "ccss-writing.2.W.1.reasons-closure",
      type: "match",
      phase: "independent_practice",
      prompt:
        "Yusuf is writing back about the best recess toy. His opinion is: 'I think a jump rope is the best recess toy.' Help him sort his cards. Which cards are REASONS that tell why, and which are NOT REASONS?",
      difficulty: "core",
      evidenceClaim: {
        demand: "recognition",
        note: "Sorting cards shows the learner can tell a reason from a fact or a restated opinion. It is not evidence of composing reasons.",
      },
      choices: [
        { id: "is-a-toy", label: "A jump rope is a toy.", value: "Not a reason" },
        { id: "friends", label: "You can jump alone or with friends.", value: "Reason that tells why" },
        { id: "best-again", label: "Jump ropes are the best.", value: "Not a reason" },
        { id: "carry", label: "It is easy to carry outside.", value: "Reason that tells why" },
      ],
      tags: ["context:pen-pal-letters"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Yusuf thinks a jump rope is the best recess toy. Sort his cards. Is the card a reason that tells why, or is it not a reason? Touch a card, then touch its group.",
            responseMode: "selection",
            supports: LV_SORT,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Yusuf thinks a jump rope is the best recess toy. Which card is a reason that tells why?",
            choices: [
              { id: "carry", label: "Easy to carry", correct: true },
              { id: "best-again", label: "They are best", correct: false },
            ],
            supports: [
              "each card is read aloud as the sentence it stands for: 'It is easy to carry outside.' and 'Jump ropes are the best.'; the learner touches, points to, looks at or switch-selects one",
              NV_NO_SPEECH,
            ],
            note: "One choice between two cards instead of sorting four. It shows the learner can tell a reason from the opinion said again; the plain-fact card is not offered. Recognition only; not evidence of composing reasons.",
          })),
        },
      },
    },
    // ── formative checks ──
    {
      id: "w2-rc-form-01",
      title: "Check: a second reason for Lena",
      skillId: "ccss-writing.2.W.1.reasons-closure",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "The pen pals asked about the best lunch. Lena wrote: 'I think soup is the best lunch. Soup warms you up.' She needs one more reason. Which sentence gives Lena a second, different reason that tells why?",
      difficulty: "core",
      evidenceClaim: {
        demand: "recognition",
        note: "Choosing the second reason shows recognition of a different reason that tells why. It is not evidence of composing reasons.",
      },
      choices: [
        { id: "same-again", label: "Soup makes you warm inside.", correct: false },
        { id: "reason", label: "You can dip bread in it.", correct: true },
        { id: "fact", label: "Soup is a kind of lunch.", correct: false },
      ],
      tags: [
        "context:pen-pal-letters",
        "misconception:same-again:the-first-reason-in-new-words-counts-as-a-second-reason",
        "misconception:fact:a-fact-about-the-topic-is-a-reason",
      ],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Lena wrote: 'I think soup is the best lunch. Soup warms you up.' She needs one more reason. Which sentence is a second, different reason that tells why? Listen to each one, then touch it.",
            responseMode: "selection",
            supports: LV_CHOICES,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Lena thinks soup is the best lunch because it warms you up. Which card is a second, different reason?",
            choices: [
              { id: "same-again", label: "Makes you warm", correct: false },
              { id: "reason", label: "You dip bread", correct: true },
            ],
            supports: [
              "each card is read aloud as the sentence it stands for: 'Soup makes you warm inside.' and 'You can dip bread in it.'; the learner touches, points to, looks at or switch-selects one",
              NV_NO_SPEECH,
            ],
            note: "Two cards read aloud; the distractor is the first reason in new words. The plain-fact misconception is not probed in this form. Recognition only; not evidence of composing reasons.",
          })),
        },
      },
    },
    {
      id: "w2-rc-form-02",
      title: "Check: land the ending of Theo's letter",
      skillId: "ccss-writing.2.W.1.reasons-closure",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Theo's letter to his pen pal says: 'I think Saturday is the best day of the week. I can sleep late. I can play outside all day.' Which sentence should Theo add to land the ending?",
      difficulty: "core",
      evidenceClaim: {
        demand: "recognition",
        note: "Choosing the ending shows recognition of a concluding sentence. It is not evidence of composing one.",
      },
      choices: [
        { id: "new-reason", label: "I can also stay up late.", correct: false },
        { id: "the-end", label: "The end.", correct: false },
        { id: "ending", label: "So Saturday is the day I like best.", correct: true },
      ],
      tags: [
        "context:pen-pal-letters",
        "misconception:new-reason:one-more-reason-is-an-ending",
        "misconception:the-end:the-words-the-end-are-a-concluding-sentence",
      ],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Theo wrote: 'I think Saturday is the best day of the week. I can sleep late. I can play outside all day.' Which sentence should he add to land the ending? Listen to each one, then touch it.",
            responseMode: "selection",
            supports: LV_CHOICES,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Theo thinks Saturday is the best day: he sleeps late and plays outside. Which card lands the ending?",
            choices: [
              { id: "the-end", label: "The end.", correct: false },
              { id: "ending", label: "Saturday is best.", correct: true },
            ],
            supports: [
              "each card is read aloud as the sentence it stands for: 'The end.' and 'So Saturday is the day I like best.'; the learner touches, points to, looks at or switch-selects one",
              NV_NO_SPEECH,
            ],
            note: "Two cards read aloud: a concluding sentence that points back to the opinion, and the words 'The end'. The one-more-reason misconception is not probed in this form. Recognition only; not evidence of composing an ending.",
          })),
        },
      },
    },
    // ── reteach ──
    {
      id: "w2-rc-reteach-01",
      title: "Another way in: the opinion sandwich",
      skillId: "ccss-writing.2.W.1.reasons-closure",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's build a letter like a sandwich. The top slice of bread is what you think: 'I think pancakes are the best breakfast.' The fillings are your reasons, and a good sandwich has at least two: 'They are soft and warm.' 'You can put fruit on top.' The bottom slice is the ending. Without a bottom slice, the fillings fall out! The ending holds it all together: 'That is why pancakes are my favorite breakfast.' Check each filling by asking, 'Does it tell WHY?' 'Pancakes are round' is true, but it does not tell why they are the best, so I leave it out. Check the bottom slice by asking, 'Does it say what I think one more time?' Now you try one piece. The top slice says: 'I think the swings are the best part of the playground.' Show me or tell me one filling: one reason that tells why someone might think that.",
      difficulty: "intro",
      assetRefs: ["img-opinion-sandwich"],
      tags: ["context:pen-pal-letters"],
      adaptations: {
        functioningLevels: coreWithRoutine(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "New way: a letter is a sandwich. Top slice: what I think. 'Pancakes are the best breakfast.' Two fillings: two reasons. 'They are soft and warm.' 'You can put fruit on top.' Bottom slice: the ending. 'That is why pancakes are my favorite.' With no bottom slice, the fillings fall out. Your turn: point to the part of the sandwich that holds the reasons.",
            responseMode: "pointing",
            supports: ["the sandwich picture stays in view with its four labeled parts", "each part is named aloud with a pause"],
          },
          NON_VERBAL: rechecked({
            prompt: "Your turn: the top slice says the swings are the best. Which card is a filling that tells why?",
            type: "tap",
            choices: [
              { id: "fact", label: "Hang on chains", correct: false },
              { id: "reason", label: "Fly up high", correct: true },
            ],
            assetRefs: ["img-opinion-sandwich"],
            responseMode: "selection",
            responseModes: [...NV_SELECT_MODES],
            supports: [
              "with the sandwich picture in view, the pancake model is read aloud part by part: 'I think pancakes are the best breakfast.' 'They are soft and warm.' 'You can put fruit on top.' 'That is why pancakes are my favorite breakfast.' Then the check: 'Pancakes are round' is true, but it does not tell why, so it is left out.",
              "the top slice for the try is read aloud: 'I think the swings are the best part of the playground.'",
              "each card is read aloud as the sentence it stands for: 'The swings hang on chains.' and 'You can fly up high.'; the learner touches, points to, looks at or switch-selects one",
              NV_NO_SPEECH,
            ],
            scoring: "observational",
            evidenceClaim: {
              demand: "unscored_expression",
              note: "Reteach of an opinion, two reasons and an ending as a sandwich, then one try: the learner picks the card that tells why the swings are the best over a true fact about swings that does not. The try is noted, not scored; picking a reason an adult wrote is not evidence of giving a reason of one's own.",
            },
            authoredBy: "agent_checked",
          }),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: this is a shared stacking-and-finishing routine with real objects. Nothing is scored and it is not evidence of the grade-2 skill; note only that the learner took part. Build a stack of three or four large soft blocks together, naming each one as it goes on: 'One. Another one.' Hold out the last block and wait for a look, a reach or a touch. Place it together, then mark the end the same way every time: say 'Finished', make the finished sign, and pause before anything new starts.",
            responseMode: "manipulation",
            supports: ["three or four large soft blocks", "pause-and-wait before the last block, then the same 'finished' word and sign every time"],
          },
        },
      },
    },
    // ── transfer ──
    {
      id: "w2-rc-trans-01",
      title: "New place: a speech card for the field-day vote",
      skillId: "ccss-writing.2.W.1.reasons-closure",
      type: "draw",
      phase: "transfer",
      prompt:
        "New place: the gym. The school is planning field day, and every class votes for one game: a relay race or a bean-bag toss. There is no right or wrong answer. Make a speech card to share with your class before the vote. Say which game you think the class should pick, give at least two reasons of your own that tell why, and land the ending with a sentence that closes your speech. Write it, type it, or say it to a grown-up who writes down your exact words.",
      difficulty: "stretch",
      assetRefs: ["img-letter-plan-blank", "img-letter-kit-fieldday"],
      evidenceClaim: {
        demand: "transfer",
        note: "The learner composes reasons and an ending for a new audience and purpose (a speech to classmates before a vote) that was not modeled. Handwriting, typing or dictation are accepted and transcription is not scored.",
      },
      rubric: reasonsEndingRubric(),
      tags: ["context:field-day-vote"],
      adaptations: {
        // NON_VERBAL is deliberately not declared: see `composing()`.
        functioningLevels: composing(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "New place: the gym. The class votes for a field-day game: a relay race or a bean-bag toss. No right or wrong. Build a speech card on the plan strips. Start with the game you think the class should pick. Add at least two reasons of your own that tell why. Then land the ending in your own words. Say your words one at a time. A grown-up writes them on cards for you to place.",
            responseMode: "single_word",
            supports: COMPOSING_LV_SUPPORTS,
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Dictated one word or phrase at a time in a new context: an adult writes exactly what the learner says and the learner places the cards on the plan strips. The reasons and the ending are the learner's own words. The starters for the opinion and the reasons are a partial cue. A reason or ending that an adult supplies or rewords is scored With help. Scored on the same rubric.",
            },
          },
        },
      },
    },
    // ── summative ──
    {
      id: "w2-rc-summ-01",
      title: "Show what you know: a drawing or a riddle?",
      skillId: "ccss-writing.2.W.1.reasons-closure",
      type: "draw",
      phase: "summative",
      prompt:
        "Show what you know. One more letter is in the mailbag. The pen pals ask: 'Which is the better thing to send a pen pal: a drawing or a riddle?' There is no right or wrong answer. Write back. Say what you think, add at least two reasons of your own that tell why, and land the ending with a sentence that closes your letter. Write it, type it, or say it to a grown-up who writes down your exact words.",
      difficulty: "core",
      assetRefs: ["img-letter-plan-blank", "img-letter-kit-mailbag"],
      evidenceClaim: {
        demand: "independent_generation",
        note: "The learner composes their own reasons and ending; no sentence is supplied. Handwriting, typing or dictation to an adult scribe are all accepted and transcription is not scored.",
      },
      rubric: reasonsEndingRubric(),
      tags: ["context:pen-pal-letters"],
      adaptations: {
        // NON_VERBAL is deliberately not declared: see `composing()`.
        functioningLevels: composing(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Show what you know. The pen pals ask: which is better to send a pen pal, a drawing or a riddle? No right or wrong. Build your letter on the plan strips. Start with what you think. Add at least two reasons of your own that tell why. Then land the ending in your own words. Say your words one at a time. A grown-up writes them on cards for you to place.",
            responseMode: "single_word",
            supports: COMPOSING_LV_SUPPORTS,
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Dictated one word or phrase at a time: an adult writes exactly what the learner says and the learner places the cards on the plan strips. The reasons and the ending are the learner's own words. The starters for the opinion and the reasons are a partial cue, so this is not unprompted generation. A reason or ending that an adult supplies or rewords is scored With help. Scored on the same rubric.",
            },
          },
        },
      },
    },

    // ═══════ Readiness probe for 2.L.2a: ccss-writing.1.L.2a (taught in writing-1-fall-2026) ═══════
    // Formative checks only, under the prerequisite's true skill id; new equivalent forms.
    {
      id: "w2-probe-caps-form-01",
      title: "Warm-up check: the chess line",
      skillId: "ccss-writing.1.L.2a",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "A short warm-up before our new capitals. Three cards say the same words, but their capital letters are different. Which card has every capital letter in the right place?",
      difficulty: "core",
      choices: [
        { id: "first-only", label: "Tara and jamal play chess every tuesday.", correct: false },
        { id: "names-day", label: "Tara and Jamal play chess every Tuesday.", correct: true },
        { id: "every-word", label: "Tara And Jamal Play Chess Every Tuesday.", correct: false },
      ],
      tags: [
        "context:pen-pal-letters",
        "prerequisite-probe",
        "misconception:first-only:only-the-first-word-gets-a-capital",
        "misconception:every-word:every-word-gets-a-capital",
      ],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "A warm-up. Three cards say the same words. The capital letters are different. Which card has its capital letters in the right places? Look at each card, then touch one.",
            responseMode: "selection",
            supports: LV_PRINT,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Warm-up. Two cards differ only in capital letters. Which card has every capital in the right place?",
            choices: [
              { id: "names-day", label: "Tara and Jamal", correct: true },
              { id: "first-only", label: "Tara and jamal", correct: false },
            ],
            supports: [NV_PRINT_CARDS, NV_NO_SPEECH],
            note: "Readiness probe for grade-1 capitals: two short cards that differ in one capital; the distractor is the first-only misconception. It covers a person's name only; the day name and the every-word misconception are not probed.",
          })),
        },
      },
    },
    {
      id: "w2-probe-caps-form-02",
      title: "Warm-up check: a date",
      skillId: "ccss-writing.1.L.2a",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "One more warm-up. Three cards show the same date for the top of a letter, but their capital letters are different. Which date is written the right way?",
      difficulty: "core",
      choices: [
        { id: "both-capitals", label: "Wednesday, August 19", correct: true },
        { id: "small-month", label: "Wednesday, august 19", correct: false },
        { id: "small-day", label: "wednesday, August 19", correct: false },
      ],
      tags: [
        "context:pen-pal-letters",
        "prerequisite-probe",
        "misconception:small-month:the-name-of-a-month-does-not-need-a-capital",
        "misconception:small-day:the-name-of-a-day-does-not-need-a-capital",
      ],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "One more warm-up. Three cards show the same date for the top of a letter. The capital letters are different. Which date is written the right way? Look at each card, then touch one.",
            responseMode: "selection",
            supports: LV_PRINT,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "One more warm-up. Which date for the top of a letter is written the right way?",
            choices: [
              { id: "small-day", label: "wednesday, August 19", correct: false },
              { id: "both-capitals", label: "Wednesday, August 19", correct: true },
            ],
            supports: [NV_PRINT_CARDS, NV_NO_SPEECH],
            note: "Readiness probe for grade-1 capitals: two date cards that differ only in the day's capital. The small-month misconception is not probed in this form.",
          })),
        },
      },
    },

    // ═══════════ ccss-writing.2.L.2a — Capitalize holidays, products, and places ═══════════
    // (prerequisite ccss-writing.1.L.2a: probed above with two formative checks)
    // ── instruction ──
    {
      id: "w2-caps-inst-01",
      title: "Three more special names: holidays, products, places",
      skillId: "ccss-writing.2.L.2a",
      type: "narration",
      phase: "instruction",
      prompt:
        "Our pen pals love to hear about our holidays, our favorite things and the places we go. Those letters are full of special names. In first grade you learned to capitalize the names of people, days and months. In second grade we add three more kinds of special names. One: the name of a holiday, like Earth Day or Thanksgiving. Two: the name of a product, the name printed on its box, like Plembo, a pretend building set we made up for this unit. Three: the name of a place on a map, like Ohio, Lake Erie or Maple Street. Watch me fix a line from my letter: 'On earth day we took plembo bricks to a park in ohio.' I check each word and ask: is this the special name of ONE holiday, ONE product or ONE place? 'earth day' is the name of a holiday. It has two words, and both get a capital: Earth Day. 'plembo' is the name on the box, a product name: capital P. 'bricks' is just the kind of thing, so it stays small. 'park' is a kind of place, not the name of one, so it stays small. 'ohio' is the name of a place on the map: capital O. Now it reads: 'On Earth Day we took Plembo bricks to a park in Ohio.' A special name names one special thing. A plain word, like holiday, toy, lake or park, names a kind of thing and stays small.",
      difficulty: "intro",
      assetRefs: ["img-three-special-names"],
      tags: ["context:pen-pal-letters"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Three more kinds of special names get capital letters. A holiday: Earth Day. A product, the name on the box: Plembo. A place on a map: Ohio. Plain words like holiday, toy and park stay small. 'On Earth Day we took Plembo bricks to a park in Ohio.' Point to each card as I name it.",
            responseMode: "pointing",
            supports: ["cards named one at a time with a pause", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: reviewed(nvShow({
            prompt: "Holiday names, product names and place names start with capital letters: Earth Day, Plembo, Ohio.",
            assetRefs: ["img-three-special-names"],
            supports: [
              "each card is named in turn with a pause; the learner looks at, touches or switch-selects it",
              "the adult shows the fixed line 'On Earth Day we took Plembo bricks to a park in Ohio.' and that plain words like bricks and park stay small",
              NV_NO_SPEECH,
            ],
            note: "Worked example: names of holidays, products and places take capital letters. No response is scored.",
          })),
        },
      },
    },
    // ── guided practice ──
    {
      id: "w2-caps-guided-01",
      title: "Find the holiday in Mei's letter",
      skillId: "ccss-writing.2.L.2a",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's fix a line from Mei's letter together: 'We had a picnic by the lake on memorial day.' One special name in this line still needs its capital letters. Here is one hint: look for the name of a holiday. Which words need capitals?",
      difficulty: "intro",
      choices: [
        { id: "picnic", label: "picnic", correct: false },
        { id: "memorial-day", label: "memorial day", correct: true },
        { id: "lake", label: "lake", correct: false },
      ],
      tags: ["context:pen-pal-letters"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Mei's letter says: 'We had a picnic by the lake on memorial day.' One special name needs its capital letters. Hint: look for the name of a holiday. Which words need capitals? Touch them.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the one hint is repeated on request"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "'We had a picnic by the lake on memorial day.' Hint: find the holiday. Which words need capitals?",
            choices: [
              { id: "lake", label: "lake", correct: false },
              { id: "memorial-day", label: "memorial day", correct: true },
            ],
            supports: ["the line is read aloud once and the hint is repeated on request", NV_CARDS, NV_NO_SPEECH],
            note: "With the holiday hint, the learner picks the holiday name over a plain place word from the line. One choice between two cards; it does not show writing the capitals.",
          })),
        },
      },
    },
    {
      id: "w2-caps-guided-02",
      title: "Sort four words from Mei's letter",
      skillId: "ccss-writing.2.L.2a",
      type: "match",
      phase: "guided_practice",
      prompt:
        "Now let's sort four words from Mei's letter. Here is one hint: ask of each word, 'Is this the name of ONE special holiday, product or place, or is it a plain word for a kind of thing?' Sort each word: SPECIAL NAME, so it needs a capital, or PLAIN WORD, so it stays small.",
      difficulty: "core",
      choices: [
        { id: "country", label: "country", value: "Plain word: stays small" },
        { id: "japan", label: "japan", value: "Special name: needs a capital" },
        { id: "trundlo", label: "trundlo, the name on a game box", value: "Special name: needs a capital" },
        { id: "game", label: "game", value: "Plain word: stays small" },
      ],
      tags: ["context:pen-pal-letters"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Sort four words from Mei's letter. Hint: is it the name of ONE special holiday, product or place, or a plain word for a kind of thing? Special names need a capital. Plain words stay small. Touch a word, then touch its group.",
            responseMode: "selection",
            supports: ["each card is read aloud before it is placed", "the one hint is repeated on request"],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Think: is it the name of one special holiday, product or place? Which word needs a capital?",
            choices: [
              { id: "country", label: "country", correct: false },
              { id: "japan", label: "japan", correct: true },
            ],
            supports: ["the hint question is repeated on request", NV_CARDS, NV_NO_SPEECH],
            note: "With the one-special-name hint, the learner picks a place name over the plain word for its kind. One choice instead of sorting four words; the product name is not covered.",
          })),
        },
      },
    },
    // ── independent practice ──
    {
      id: "w2-caps-ind-01",
      title: "Fix a line from Jun's letter",
      skillId: "ccss-writing.2.L.2a",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Your turn. Here is a line from Jun's letter to his pen pal: 'Last thanksgiving we visited a farm in texas.' Tap EVERY word that needs a capital letter.",
      difficulty: "core",
      choices: [
        { id: "thanksgiving", label: "thanksgiving", correct: true },
        { id: "visited", label: "visited", correct: false },
        { id: "farm", label: "farm", correct: false },
        { id: "texas", label: "texas", correct: true },
      ],
      tags: ["context:pen-pal-letters"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Jun's letter says: 'Last thanksgiving we visited a farm in texas.' Touch every word that needs a capital letter. There may be more than one.",
            responseMode: "selection",
            supports: ["the line is read aloud once, then each word card is named", "the prompt is repeated on request"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Jun's letter: 'Last thanksgiving we visited a farm in texas.' Which place word needs a capital?",
            choices: [
              { id: "farm", label: "farm", correct: false },
              { id: "texas", label: "texas", correct: true },
            ],
            supports: ["the line is read aloud once", NV_CARDS, NV_NO_SPEECH],
            note: "One choice between a place name and a plain place word. It does not show finding every capital in the line; the holiday is not asked.",
          })),
        },
      },
    },
    {
      id: "w2-caps-ind-02",
      title: "Sort the mailbag words and show why",
      skillId: "ccss-writing.2.L.2a",
      type: "match",
      phase: "independent_practice",
      prompt:
        "Sort six words from the mailbag. Put each one in the group that shows why: HOLIDAY NAME, PRODUCT NAME or PLACE NAME, which all need capitals, or PLAIN WORD, which does not.",
      difficulty: "core",
      choices: [
        { id: "river", label: "river", value: "Plain word: no capital" },
        { id: "arbor-day", label: "arbor day", value: "Holiday name: capital" },
        { id: "twirlo", label: "twirlo, the name on a toy's box", value: "Product name: capital" },
        { id: "birthday", label: "birthday", value: "Plain word: no capital" },
        { id: "mexico", label: "mexico", value: "Place name: capital" },
        { id: "summer", label: "summer", value: "Plain word: no capital" },
      ],
      tags: ["context:pen-pal-letters"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Sort six words from the mailbag. Each word goes in the group that shows why: holiday name, product name, place name, or plain word. The three kinds of names need capitals. Plain words do not. Touch a word, then touch its group.",
            responseMode: "selection",
            supports: LV_SORT,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Mailbag words: birthday and arbor day. Which one is a holiday name that needs capitals?",
            choices: [
              { id: "arbor-day", label: "arbor day", correct: true },
              { id: "birthday", label: "birthday", correct: false },
            ],
            supports: [NV_CARDS, NV_NO_SPEECH],
            note: "One choice between a holiday name and a plain word for a kind of day. It does not cover sorting six words or naming the kind of every special name.",
          })),
        },
      },
    },
    // ── formative checks ──
    {
      id: "w2-caps-form-01",
      title: "Check: which kite line is right?",
      skillId: "ccss-writing.2.L.2a",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Kofi wrote a line to his pen pal. Three cards say the same words, but their capital letters are different. Which card is written the right way?",
      difficulty: "core",
      choices: [
        { id: "first-word-only", label: "On Flag day we flew kites at Lake erie.", correct: false },
        { id: "all-small", label: "On flag day we flew kites at lake erie.", correct: false },
        { id: "names-capitalized", label: "On Flag Day we flew kites at Lake Erie.", correct: true },
      ],
      tags: [
        "context:pen-pal-letters",
        "misconception:first-word-only:only-the-first-word-of-a-special-name-gets-a-capital",
        "misconception:all-small:special-names-in-the-middle-of-a-sentence-stay-small",
      ],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Kofi wrote a line to his pen pal. Three cards say the same words. The capital letters are different. Which card is written the right way? Look at each card, then touch one.",
            responseMode: "selection",
            supports: LV_PRINT,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Two cards from Kofi's line differ only in capital letters. Which card is written the right way?",
            choices: [
              { id: "first-word-only", label: "at Lake erie", correct: false },
              { id: "names-capitalized", label: "at Lake Erie", correct: true },
            ],
            supports: [NV_PRINT_CARDS, NV_NO_SPEECH],
            note: "Two short cards that differ in one capital: shows the learner capitalizes every word of a two-word place name. The holiday name and the all-small misconception from the full item are not probed in this form.",
          })),
        },
      },
    },
    {
      id: "w2-caps-form-02",
      title: "Check: which word is a special name?",
      skillId: "ccss-writing.2.L.2a",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Three words from the mailbag are written small. Only one of them is a special name that needs a capital letter. Which one?",
      difficulty: "core",
      choices: [
        { id: "holiday", label: "holiday", correct: false },
        { id: "juneteenth", label: "juneteenth", correct: true },
        { id: "winter", label: "winter", correct: false },
      ],
      tags: [
        "context:pen-pal-letters",
        "misconception:holiday:the-plain-word-for-a-kind-of-day-is-a-special-name",
        "misconception:winter:seasons-get-capitals-like-months",
      ],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Three mailbag words are written small: holiday, juneteenth, winter. Only one is a special name that needs a capital letter. Which one? Touch it.",
            responseMode: "selection",
            supports: LV_CHOICES,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Two mailbag words are written small. Which one is a special name that needs a capital?",
            choices: [
              { id: "winter", label: "winter", correct: false },
              { id: "juneteenth", label: "juneteenth", correct: true },
            ],
            supports: [NV_CARDS, NV_NO_SPEECH],
            note: "Two words written small: the learner picks the holiday name over a season word that stays small. The plain-word 'holiday' misconception is not probed in this form.",
          })),
        },
      },
    },
    // ── reteach ──
    {
      id: "w2-caps-reteach-01",
      title: "Another way in: one or many?",
      skillId: "ccss-writing.2.L.2a",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's try it with pairs. Every special name has a plain word that goes with it. Look at the chart. Plain word: holiday. Special name: Thanksgiving. Plain word: toy. Special name: Plembo. Plain word: state. Special name: Texas. Plain word: lake. Special name: Lake Erie. Here is the one-or-many test. Say the word and ask, 'Could this be many different ones, or is it the name of just ONE?' Try 'lake': there are many lakes, so it is a plain word and stays small. Try 'lake erie': there is just one, so it is a special name, and both of its words get capitals. Try 'holiday': many, so small. Try 'thanksgiving': just one, so capital T. Now you try one. The word is 'city'. Show me or tell me: many, or just one?",
      difficulty: "intro",
      assetRefs: ["img-one-or-many"],
      tags: ["context:pen-pal-letters"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "New way: one or many? A plain word can be many things. Many lakes: 'lake' stays small. A special name is just ONE. One Lake Erie: capitals. Many holidays: 'holiday' stays small. One Thanksgiving: capital. Your turn: 'city'. Point to the MANY side or the JUST ONE side of the chart.",
            responseMode: "pointing",
            supports: ["the two-column chart stays in view: plain word, many; special name, just one", "each pair is read aloud with a pause"],
          },
          NON_VERBAL: reviewed(nvShow({
            prompt: "Plain words can be many things and stay small. Special names are just one and get capitals. Your turn: 'city'.",
            assetRefs: ["img-one-or-many"],
            supports: [
              "the adult reads the pairs on the chart: holiday and Thanksgiving, toy and Plembo, state and Texas, lake and Lake Erie",
              "for 'city' the learner touches, looks at or switch-selects the MANY side or the JUST ONE side of the chart",
              NV_NO_SPEECH,
            ],
            note: "Reteach with the one-or-many test. The learner's try is noted, not scored.",
          })),
        },
      },
    },
    // ── transfer ──
    {
      id: "w2-caps-trans-01",
      title: "New place: a caption in a trip scrapbook",
      skillId: "ccss-writing.2.L.2a",
      type: "tap",
      phase: "transfer",
      prompt:
        "New place: a trip scrapbook. Elena is writing a caption under a photo: 'On independence day we rode a bus to denver and saw the rocky mountains.' Five parts of the caption are on cards. Tap EVERY card that needs capital letters.",
      difficulty: "stretch",
      choices: [
        { id: "independence-day", label: "independence day", correct: true },
        { id: "rode", label: "rode", correct: false },
        { id: "bus", label: "bus", correct: false },
        { id: "denver", label: "denver", correct: true },
        { id: "rocky-mountains", label: "rocky mountains", correct: true },
      ],
      tags: ["context:trip-scrapbook"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "New place: a trip scrapbook. The caption says: 'On independence day we rode a bus to denver and saw the rocky mountains.' Five cards. Touch every card that needs capital letters. There is more than one.",
            responseMode: "selection",
            supports: ["the caption is read aloud once, then each card is named", "the prompt is repeated on request"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Elena's scrapbook caption: 'we rode a bus to denver and saw the rocky mountains.' Which card needs capitals?",
            choices: [
              { id: "rocky-mountains", label: "rocky mountains", correct: true },
              { id: "bus", label: "bus", correct: false },
            ],
            supports: [
              "the whole caption is read aloud once: 'On independence day we rode a bus to denver and saw the rocky mountains.'",
              NV_CARDS,
              NV_NO_SPEECH,
            ],
            note: "In a new setting (a scrapbook caption), one choice between a two-word place name and a plain word. It does not show finding every capital in the caption.",
          })),
        },
      },
    },
    // ── summative ──
    {
      id: "w2-caps-summ-01",
      title: "Show what you know: fix the last line of our letter",
      skillId: "ccss-writing.2.L.2a",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know. Here is the last line of our class letter to the pen pals: 'On groundhog day we mailed a krenzo puzzle to our pen pals in canada.' One word in the line is the name printed on the puzzle's box. Six parts of the line are on cards. Give each card a tag: CAPITAL if it is a special name that needs capital letters, or SMALL if it stays small.",
      difficulty: "core",
      choices: [
        { id: "mailed", label: "mailed", value: "SMALL" },
        { id: "groundhog-day", label: "groundhog day", value: "CAPITAL" },
        { id: "puzzle", label: "puzzle", value: "SMALL" },
        { id: "canada", label: "canada", value: "CAPITAL" },
        { id: "pen-pals", label: "pen pals", value: "SMALL" },
        { id: "krenzo", label: "krenzo", value: "CAPITAL" },
      ],
      rubric: {
        criteria: [
          {
            id: "capitalizes-special-names",
            description: "Tags the holiday name, the product name and the place name CAPITAL",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "None or one of the three special names (groundhog day, krenzo, canada) is tagged CAPITAL.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Two of the three special names are tagged CAPITAL.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "All three special names are tagged CAPITAL: groundhog day, krenzo and canada.",
              },
            ],
          },
          {
            id: "leaves-plain-words-small",
            description: "Tags the plain words SMALL",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "None or one of the three plain parts (mailed, puzzle, pen pals) is tagged SMALL.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Two of the three plain parts are tagged SMALL.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "All three plain parts are tagged SMALL: mailed, puzzle and pen pals.",
              },
            ],
          },
          CONVENTIONS_INDEPENDENCE,
        ],
      },
      tags: ["context:pen-pal-letters"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "The last line of our letter says: 'On groundhog day we mailed a krenzo puzzle to our pen pals in canada.' One word is the name on the puzzle's box. Six cards. Give each card a tag: CAPITAL if it is a special name, SMALL if it stays small. Touch a card, then touch its tag.",
            responseMode: "manipulation",
            supports: ["each card is read aloud before it is tagged", "the two tags are named aloud before the learner starts"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "One word is the name on the puzzle's box: 'we mailed a krenzo puzzle.' Which card needs a capital?",
            choices: [
              { id: "puzzle", label: "puzzle", correct: false },
              { id: "krenzo", label: "krenzo", correct: true },
            ],
            supports: [
              "the whole line is read aloud once: 'On groundhog day we mailed a krenzo puzzle to our pen pals in canada.'",
              NV_CARDS,
              NV_NO_SPEECH,
            ],
            note: "A single keyed choice between a product name and the plain word for the product. It does not cover the holiday, the place or the plain words the rubric scores, so it is weaker evidence than the full tag set.",
          })),
        },
      },
    },
    {
      id: "w2-caps-summ-02",
      title: "Show what you know: sort the last mailbag words",
      skillId: "ccss-writing.2.L.2a",
      type: "match",
      phase: "summative",
      prompt:
        "Show what you know. Six more words came out of the mailbag. Sort each one into the group that shows why it does or does not need a capital: HOLIDAY NAME, PRODUCT NAME, PLACE NAME or PLAIN WORD.",
      difficulty: "core",
      choices: [
        { id: "ocean", label: "ocean", value: "Plain word: no capital" },
        { id: "veterans-day", label: "veterans day", value: "Holiday name: capital" },
        { id: "snazzle", label: "snazzle, the name on a marker box", value: "Product name: capital" },
        { id: "party", label: "party", value: "Plain word: no capital" },
        { id: "florida", label: "florida", value: "Place name: capital" },
        { id: "spring", label: "spring", value: "Plain word: no capital" },
      ],
      rubric: {
        criteria: [
          {
            id: "sorts-names-from-plain-words",
            description: "Separates the special names, which need a capital, from the plain words, which do not",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "Three or fewer of the six words are on the correct side (a name in any of the three name groups, a plain word in the plain-word group).",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Four or five of the six words are on the correct side.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "All six words are on the correct side: veterans day, snazzle and florida in name groups; ocean, party and spring in the plain-word group.",
              },
            ],
          },
          {
            id: "shows-why",
            description: "Shows why each special name needs a capital by choosing its kind",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "None or one of the three special names is in its own kind of group.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Two of the three special names are in their own kind of group.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Veterans day is in the holiday group, snazzle is in the product group and florida is in the place group.",
              },
            ],
          },
          CONVENTIONS_INDEPENDENCE,
        ],
      },
      tags: ["context:pen-pal-letters"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Show what you know. Six more mailbag words. Sort each one into the group that shows why: holiday name, product name, place name, or plain word. Touch a word, then touch its group.",
            responseMode: "selection",
            supports: LV_SORT,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Show what you know. Which mailbag word needs capital letters?",
            choices: [
              { id: "spring", label: "spring", correct: false },
              { id: "veterans-day", label: "veterans day", correct: true },
            ],
            supports: [NV_CARDS, NV_NO_SPEECH],
            note: "A single keyed choice between a holiday name and a season word that stays small. It does not cover sorting six words into their kinds, which the rubric scores, so it is weaker evidence than the full sort.",
          })),
        },
      },
    },
  ],
};

export const writing2Fall2026: ContentPack = sealSeedPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-16T00:00:00Z",
  standards: ["W.2.1", "L.2.2a", "W.1.1", "L.1.2a"],
  releaseNotes:
    "Version 1.0.0: first grade-2 writing pack, on the k12w1-writing-k-8 graph — back your opinion and land the ending (W.2.1 reasons and closure) and capitalize holidays, products and places (L.2.2a). 27 activities in the unit 'Pen-Pal Mailbag': a full seven-phase loop per taught skill (instruction, guided practice, two independent forms, two formative checks with named misconceptions, reteach, transfer, summative with an independence criterion), rubric-scored composing tasks for the opinion skill, three prerequisite-probe formative checks for W.1.1 (two recognition checks and one composed check) and two for L.1.2a, an authored LOW_VERBAL variant on every activity, an authored NON_VERBAL variant on every activity except the three composing tasks of the opinion skill, and ten inline-SVG assets. The opinion skill is not claimed at NON_VERBAL: its evidence statements ask for the learner's own reasons and concluding sentence by writing, typing or dictating, and choosing ready-made reason cards is not that. No skill is claimed at PRE_SYMBOLIC; three unscored participation routines are authored there. An independent red-team pass by a second AI agent revised this version before sealing. " +
    "Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The direction was given while this content was being authored, names no individual reviewer and is not an independent subject-specialist read.",
});

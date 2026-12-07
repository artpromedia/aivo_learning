/**
 * ELA — Grade 2 — Reading foundations: Vowel Detectives — Fall 2026 (K12-7).
 *
 * Lessons for two grade-2 skills of the reviewed graph `k12w1-reading-k-8`,
 * plus prerequisite probes that tie them to the grade-1 pack
 * `ela-1-foundations-fall-2026`:
 *
 *   ccss-ela.2.RF.3a  Spot the vowel sound while reading   (RF.2.3a)  needs 1.RF.2a, 1.RF.3c
 *   ccss-ela.2.RF.3b  More vowel teams to read             (RF.2.3b)  needs 1.RF.3c
 *   ccss-ela.1.RF.3c  Silent e and vowel teams             (RF.1.3c)  PROBE ONLY: two formative
 *                     checks, new forms, so the planner can open either grade-2 lesson by
 *                     checking the grade-1 skill it stands on. It is not taught here.
 *
 * Unit through-line: "Vowel Detectives". The learner is a detective who
 * looks for clues in a word's spelling. Case 1: is the vowel short or long?
 * (one closed-in vowel; a silent e; a vowel team). Case 2: the teams that
 * make new sounds — oo, ow, oy and aw — and what to do when a team has two
 * sounds (try one, check for a real word, try the other).
 *
 * THE CONSTRUCT RULE OF THIS PACK (the same as the grade-1 pack). These are
 * reading skills, so reading the target for the learner removes the skill.
 * In every scored step the target words are PRINT inside an inline SVG card
 * (never in the prompt, a choice label or a title). Instructions may be read
 * aloud. The answer is a numbered picture, a tagged card, or a sort of
 * tagged cards into two named bins:
 *
 *   - word card -> numbered pictures: labels are a number plus a meaning
 *     clue, never the picture's name;
 *   - picture or question -> tagged word cards: labels are "Card A" / "Card 1";
 *   - sorts: the items are "Card A" … "Card E"; only the bins are named.
 *
 * Reading a word card aloud for the learner is a fine PRACTICE support but
 * turns the step into a shared model. Each scored activity says so in its
 * prompt, tags and variant supports, and every exit rubric's independence
 * criterion records it as helped, never as independent.
 *
 * Levels. STANDARD, SUPPORTED, LOW_VERBAL and NON_VERBAL carry a complete
 * seven-phase loop for both skills without speech (sorting and selecting are
 * the graph's own evidence). The two read-aloud rubrics are extra and are
 * not declared for NON_VERBAL. PRE_SYMBOLIC is NOT claimed for either
 * skill: facilitator routines are authored on instruction and reteach only
 * and are not scored as the grade-2 skill (see `levelAdaptations`).
 *
 * Agent-authored. See docs/curriculum/k12-7/review/ela-2-foundations-fall-2026.md,
 * which also records an independent agent red-team pass (not a human review).
 *
 * Review of the original material: owner-attested:2026-11-16.
 * Adapted NON_VERBAL provenance is recorded on each LevelVariant.
 */
import type { ActivityType, AgentReview, Asset, ContentPack, LevelVariant, ResponseMode, RubricCriterion, RubricLevel } from "../types.js";
import { sealSeedPack } from "./seal-seed.js";

// ───────────────────────────── pictures (64 × 64) ─────────────────────────────

const PIC = {
  bike: `<circle cx='14' cy='46' r='11' fill='none' stroke='#333' stroke-width='3'/><circle cx='50' cy='46' r='11' fill='none' stroke='#333' stroke-width='3'/><polyline points='14,46 28,26 44,26 50,46 28,46 14,46' fill='none' stroke='#d9534f' stroke-width='3' stroke-linejoin='round'/><line x1='24' y1='21' x2='33' y2='21' stroke='#333' stroke-width='3' stroke-linecap='round'/><polyline points='44,26 42,18 49,16' fill='none' stroke='#333' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/>`,
  cake: `<g fill='#f4c20d'><ellipse cx='20' cy='13' rx='2.5' ry='4'/><ellipse cx='32' cy='13' rx='2.5' ry='4'/><ellipse cx='44' cy='13' rx='2.5' ry='4'/></g><g fill='#5bc0de' stroke='#333' stroke-width='1.5'><rect x='18' y='17' width='4' height='12'/><rect x='30' y='17' width='4' height='12'/><rect x='42' y='17' width='4' height='12'/></g><rect x='9' y='29' width='46' height='25' rx='3' fill='#f7b6cf' stroke='#333' stroke-width='2'/><path d='M9 32 V30 Q9 29 12 29 H52 Q55 29 55 32 V36 Q49 44 43 36 Q37 44 31 36 Q25 44 19 36 Q14 44 9 36 Z' fill='#fff' stroke='#333' stroke-width='2'/><line x1='5' y1='55' x2='59' y2='55' stroke='#333' stroke-width='3' stroke-linecap='round'/>`,
  cloud: `<path d='M16 48 H49 a10 10 0 0 0 2 -19.8 a14 14 0 0 0 -27 -4 a11 11 0 0 0 -14 11.8 a10 10 0 0 0 6 12 Z' fill='#d3d9e0' stroke='#333' stroke-width='2.2' stroke-linejoin='round'/><g stroke='#5bc0de' stroke-width='2.5' stroke-linecap='round'><line x1='22' y1='53' x2='19' y2='60'/><line x1='33' y1='53' x2='30' y2='60'/><line x1='44' y1='53' x2='41' y2='60'/></g>`,
  clown: `<circle cx='12' cy='30' r='9' fill='#f57c00' stroke='#333' stroke-width='1.5'/><circle cx='52' cy='30' r='9' fill='#f57c00' stroke='#333' stroke-width='1.5'/><circle cx='32' cy='36' r='20' fill='#fff5e6' stroke='#333' stroke-width='2'/><polygon points='22,18 42,18 32,3' fill='#2a6fdb' stroke='#333' stroke-width='2' stroke-linejoin='round'/><circle cx='32' cy='4' r='3' fill='#f4c20d' stroke='#333' stroke-width='1'/><circle cx='24' cy='31' r='2.5' fill='#333'/><circle cx='40' cy='31' r='2.5' fill='#333'/><circle cx='32' cy='38' r='5' fill='#d9534f' stroke='#333' stroke-width='1.5'/><path d='M20 44 Q32 56 44 44' fill='none' stroke='#d9534f' stroke-width='4' stroke-linecap='round'/>`,
  coat: `<path d='M24 6 L32 14 L40 6 L52 12 L60 50 L51 52 L47 28 V60 H17 V28 L13 52 L4 50 L12 12 Z' fill='#2a6fdb' stroke='#333' stroke-width='2' stroke-linejoin='round'/><line x1='32' y1='14' x2='32' y2='60' stroke='#333' stroke-width='2'/><path d='M24 6 L28 20 L32 14 L36 20 L40 6' fill='#1b4fa0' stroke='#333' stroke-width='1.5' stroke-linejoin='round'/><g fill='#f4c20d' stroke='#333' stroke-width='1'><circle cx='36' cy='28' r='2'/><circle cx='36' cy='38' r='2'/><circle cx='36' cy='48' r='2'/></g><rect x='20' y='44' width='8' height='7' fill='none' stroke='#333' stroke-width='1.5'/>`,
  cone: `<polygon points='32,6 46,50 18,50' fill='#f57c00'/><polygon points='27.5,20 36.5,20 39.5,30 24.5,30' fill='#fff'/><polygon points='22,38 42,38 44.5,46 19.5,46' fill='#fff'/><polygon points='32,6 46,50 18,50' fill='none' stroke='#333' stroke-width='2' stroke-linejoin='round'/><rect x='8' y='50' width='48' height='7' rx='2' fill='#f57c00' stroke='#333' stroke-width='2'/>`,
  cook: `<circle cx='32' cy='44' r='15' fill='#c68642' stroke='#333' stroke-width='2'/><circle cx='27' cy='43' r='1.8' fill='#333'/><circle cx='37' cy='43' r='1.8' fill='#333'/><path d='M26 49 Q32 55 38 49' fill='none' stroke='#333' stroke-width='2' stroke-linecap='round'/><path d='M18 26 Q8 24 10 14 Q12 6 22 8 Q26 0 36 4 Q46 0 48 10 Q58 12 54 22 Q52 26 46 26 Z' fill='#fff' stroke='#333' stroke-width='2' stroke-linejoin='round'/><rect x='18' y='24' width='28' height='8' fill='#fff' stroke='#333' stroke-width='2'/>`,
  crow: `<polygon points='12,40 2,50 16,46' fill='#222'/><ellipse cx='30' cy='36' rx='20' ry='12' fill='#222' transform='rotate(-12 30 36)'/><circle cx='48' cy='22' r='9' fill='#222'/><polygon points='55,19 64,23 55,26' fill='#f0932b' stroke='#333' stroke-width='1' stroke-linejoin='round'/><circle cx='50' cy='20' r='2' fill='#fff'/><circle cx='50.5' cy='20' r='1' fill='#222'/><g stroke='#333' stroke-width='2' stroke-linecap='round'><line x1='28' y1='46' x2='26' y2='58'/><line x1='36' y1='45' x2='36' y2='58'/><line x1='22' y1='58' x2='30' y2='58'/><line x1='32' y1='58' x2='40' y2='58'/></g><path d='M18 34 Q30 26 42 34 Q30 40 18 34 Z' fill='#555'/>`,
  crown: `<polygon points='8,48 6,18 20,32 32,10 44,32 58,18 56,48' fill='#f4c20d' stroke='#333' stroke-width='2' stroke-linejoin='round'/><rect x='8' y='44' width='48' height='10' rx='2' fill='#e0ac00' stroke='#333' stroke-width='2'/><circle cx='32' cy='10' r='3' fill='#d9534f' stroke='#333' stroke-width='1'/><circle cx='6' cy='18' r='3' fill='#5bc0de' stroke='#333' stroke-width='1'/><circle cx='58' cy='18' r='3' fill='#5bc0de' stroke='#333' stroke-width='1'/><circle cx='20' cy='49' r='2.5' fill='#d9534f'/><circle cx='32' cy='49' r='2.5' fill='#5bc0de'/><circle cx='44' cy='49' r='2.5' fill='#d9534f'/>`,
  cup: `<path d='M14 16 H44 L41 54 H17 Z' fill='#5bc0de' stroke='#333' stroke-width='2' stroke-linejoin='round'/><path d='M44 24 Q58 24 57 34 Q56 44 42 44' fill='none' stroke='#333' stroke-width='4'/><ellipse cx='29' cy='16' rx='15' ry='4' fill='#bfe9f5' stroke='#333' stroke-width='2'/>`,
  drum: `<line x1='14' y1='8' x2='28' y2='22' stroke='#8a5a2b' stroke-width='3' stroke-linecap='round'/><circle cx='29' cy='23' r='3' fill='#f4c20d' stroke='#333' stroke-width='1'/><line x1='50' y1='8' x2='36' y2='22' stroke='#8a5a2b' stroke-width='3' stroke-linecap='round'/><circle cx='35' cy='23' r='3' fill='#f4c20d' stroke='#333' stroke-width='1'/><path d='M10 24 V48 A22 8 0 0 0 54 48 V24 Z' fill='#d9534f' stroke='#333' stroke-width='2'/><polyline points='11,31 20,51 32,31 44,51 53,31' fill='none' stroke='#f4c20d' stroke-width='2.5' stroke-linejoin='round'/><ellipse cx='32' cy='24' rx='22' ry='7' fill='#fffdf5' stroke='#333' stroke-width='2'/>`,
  globe: `<path d='M12 12 A24 24 0 0 0 46 46' fill='none' stroke='#8a5a2b' stroke-width='3' stroke-linecap='round'/><circle cx='32' cy='26' r='19' fill='#5bc0de' stroke='#333' stroke-width='2'/><path d='M22 14 Q30 10 34 16 Q30 24 24 26 Q18 22 22 14 Z' fill='#5cb85c' stroke='#333' stroke-width='1'/><path d='M36 26 Q44 22 46 30 Q44 40 38 40 Q32 34 36 26 Z' fill='#5cb85c' stroke='#333' stroke-width='1'/><rect x='29' y='48' width='6' height='8' fill='#8a5a2b' stroke='#333' stroke-width='1.5'/><rect x='18' y='55' width='28' height='5' rx='2' fill='#8a5a2b' stroke='#333' stroke-width='1.5'/>`,
  hat: `<ellipse cx='32' cy='44' rx='28' ry='8' fill='#d2b48c' stroke='#333' stroke-width='2'/><path d='M16 44 V28 Q16 12 32 12 Q48 12 48 28 V44 Q32 50 16 44 Z' fill='#d2b48c' stroke='#333' stroke-width='2' stroke-linejoin='round'/><path d='M16 36 Q32 42 48 36 V43 Q32 49 16 43 Z' fill='#d9534f' stroke='#333' stroke-width='1.5' stroke-linejoin='round'/>`,
  moon: `<path d='M40 6 A26 26 0 1 0 58 44 A22 22 0 1 1 40 6 Z' fill='#f4d35e' stroke='#333' stroke-width='2' stroke-linejoin='round'/>`,
  net: `<line x1='36' y1='34' x2='58' y2='60' stroke='#333' stroke-width='6' stroke-linecap='round'/><line x1='36' y1='34' x2='58' y2='60' stroke='#8a5a2b' stroke-width='3' stroke-linecap='round'/><path d='M8 20 Q10 48 24 52 Q38 48 40 20 Z' fill='#eef7ff' stroke='#333' stroke-width='1.5'/><g stroke='#7f8c9a' stroke-width='1' fill='none'><path d='M14 22 Q16 42 24 50'/><path d='M24 22 V50'/><path d='M34 22 Q32 42 24 50'/><path d='M9 30 H39'/><path d='M12 40 H36'/></g><ellipse cx='24' cy='20' rx='16' ry='6' fill='#fff' stroke='#333' stroke-width='3'/>`,
  paint: `<path d='M8 30 Q24 2 40 30' fill='none' stroke='#555' stroke-width='2'/><path d='M8 28 V54 A16 5 0 0 0 40 54 V28 Z' fill='#c9ccd1' stroke='#333' stroke-width='2'/><ellipse cx='24' cy='28' rx='16' ry='5' fill='#d9534f' stroke='#333' stroke-width='2'/><path d='M10 30 Q11 46 15 40 Q17 32 20 33 Z' fill='#d9534f' stroke='#333' stroke-width='1.2' stroke-linejoin='round'/><g transform='rotate(30 50 30)'><rect x='47' y='4' width='6' height='26' rx='2' fill='#8a5a2b' stroke='#333' stroke-width='1.5'/><rect x='45' y='29' width='10' height='6' fill='#9aa3ad' stroke='#333' stroke-width='1.5'/><path d='M45 35 H55 V46 Q50 51 45 46 Z' fill='#d9534f' stroke='#333' stroke-width='1.5' stroke-linejoin='round'/></g>`,
  pan: `<rect x='38' y='30' width='24' height='8' rx='4' fill='#333'/><circle cx='24' cy='34' r='20' fill='#555' stroke='#333' stroke-width='2'/><circle cx='24' cy='34' r='14' fill='#8a8f96'/>`,
  pants: `<path d='M16 6 H48 L52 58 H36 L32 26 L28 58 H12 Z' fill='#2a6fdb' stroke='#333' stroke-width='2' stroke-linejoin='round'/><rect x='16' y='6' width='32' height='7' fill='#1b4fa0' stroke='#333' stroke-width='2'/><circle cx='32' cy='9.5' r='1.6' fill='#f4c20d'/>`,
  pin: `<polygon points='30,30 34,30 32,60' fill='#c9ccd1' stroke='#333' stroke-width='1.5' stroke-linejoin='round'/><rect x='23' y='24' width='18' height='6' rx='3' fill='#b52b27' stroke='#333' stroke-width='2'/><circle cx='32' cy='15' r='11' fill='#d9534f' stroke='#333' stroke-width='2'/><circle cx='28' cy='11' r='3' fill='#fff' opacity='0.7'/>`,
  sauce: `<path d='M10 34 Q10 56 32 56 Q54 56 54 34 Z' fill='#fff' stroke='#333' stroke-width='2'/><ellipse cx='32' cy='34' rx='22' ry='8' fill='#d93829' stroke='#333' stroke-width='2'/><path d='M40 31 L56 12' stroke='#8a5a2b' stroke-width='4' stroke-linecap='round'/><circle cx='24' cy='34' r='3' fill='#b52b27'/><circle cx='35' cy='36' r='2.5' fill='#b52b27'/>`,
  saw: `<polygon points='20,26 60,34 60,44 20,40' fill='#c9ccd1' stroke='#333' stroke-width='2' stroke-linejoin='round'/><path d='M20 40 l4 5 l4 -4.6 l4 5 l4 -4.6 l4 5 l4 -4.6 l4 5 l4 -4.6 l4 5 l4 -4.6' fill='#c9ccd1' stroke='#333' stroke-width='1.5' stroke-linejoin='round'/><path d='M4 22 H20 V46 H4 Q0 34 4 22 Z' fill='#8a5a2b' stroke='#333' stroke-width='2' stroke-linejoin='round'/><rect x='8' y='29' width='8' height='10' rx='3' fill='#fffdf5' stroke='#333' stroke-width='1.5'/>`,
  spoon: `<g transform='rotate(-38 32 32)'><path d='M30.5 28 L28 54 Q28 60 32 60 Q36 60 36 54 L33.5 28 Z' fill='#c9ccd1' stroke='#333' stroke-width='2' stroke-linejoin='round'/><ellipse cx='32' cy='17' rx='9.5' ry='14' fill='#c9ccd1' stroke='#333' stroke-width='2'/><path d='M27.5 11 Q25.5 17 28 23' fill='none' stroke='#fff' stroke-width='2.5' stroke-linecap='round'/></g>`,
  star: `<polygon points='32,4 39.6,22.5 59.6,24 44.3,37 49.1,56.5 32,46 14.9,56.5 19.7,37 4.4,24 24.4,22.5' fill='#f4d35e' stroke='#333' stroke-width='2' stroke-linejoin='round'/>`,
  straw: `<path d='M16 24 H44 L40 58 H20 Z' fill='#eaf6ff' stroke='#333' stroke-width='2' stroke-linejoin='round'/><path d='M18.6 38 H41.4 L39.2 57 H20.8 Z' fill='#f7b267'/><path d='M30 52 L36 16 L54 8' fill='none' stroke='#333' stroke-width='8' stroke-linejoin='round' stroke-linecap='round'/><path d='M30 52 L36 16 L54 8' fill='none' stroke='#fff' stroke-width='5' stroke-linejoin='round' stroke-linecap='round'/><path d='M30 52 L36 16 L54 8' fill='none' stroke='#d9534f' stroke-width='5' stroke-dasharray='4 5' stroke-linejoin='round'/>`,
  sun: `<g stroke='#f0932b' stroke-width='4' stroke-linecap='round'><line x1='32' y1='4' x2='32' y2='12'/><line x1='32' y1='52' x2='32' y2='60'/><line x1='4' y1='32' x2='12' y2='32'/><line x1='52' y1='32' x2='60' y2='32'/><line x1='12' y1='12' x2='18' y2='18'/><line x1='46' y1='46' x2='52' y2='52'/><line x1='12' y1='52' x2='18' y2='46'/><line x1='46' y1='18' x2='52' y2='12'/></g><circle cx='32' cy='32' r='15' fill='#ffd54a' stroke='#333' stroke-width='2'/>`,
  toast: `<path d='M12 24 Q12 10 32 10 Q52 10 52 24 L48 54 Q32 58 16 54 Z' fill='#e6b87d' stroke='#8a5a2b' stroke-width='2.5' stroke-linejoin='round'/><rect x='24' y='26' width='16' height='14' rx='2' fill='#ffd54a' stroke='#c89600' stroke-width='1.5'/>`,
  tooth: `<path d='M14 20 Q14 8 24 10 Q32 14 40 10 Q50 8 50 20 Q50 32 44 44 Q42 56 38 56 Q35 56 34 44 Q32 36 30 44 Q29 56 26 56 Q22 56 20 44 Q14 32 14 20 Z' fill='#fff' stroke='#333' stroke-width='2.5' stroke-linejoin='round'/><path d='M22 18 Q24 14 28 16' fill='none' stroke='#9fd3e6' stroke-width='2' stroke-linecap='round'/>`,
  toys: `<circle cx='14' cy='12' r='5' fill='#a9713a' stroke='#333' stroke-width='1.5'/><circle cx='34' cy='12' r='5' fill='#a9713a' stroke='#333' stroke-width='1.5'/><circle cx='24' cy='22' r='13' fill='#a9713a' stroke='#333' stroke-width='2'/><ellipse cx='24' cy='26' rx='5' ry='4' fill='#e2c9a0'/><circle cx='19' cy='20' r='1.6' fill='#333'/><circle cx='29' cy='20' r='1.6' fill='#333'/><circle cx='24' cy='25' r='1.6' fill='#333'/><rect x='6' y='40' width='20' height='20' fill='#f0ad4e' stroke='#333' stroke-width='2'/><polygon points='16,44 21,54 11,54' fill='#fff' opacity='0.7'/><circle cx='47' cy='46' r='13' fill='#d9534f' stroke='#333' stroke-width='2'/><path d='M36 40 Q47 46 58 40' fill='none' stroke='#fff' stroke-width='3'/><path d='M36 52 Q47 46 58 52' fill='none' stroke='#fff' stroke-width='3'/>`,
  two: `<rect x='7' y='12' width='50' height='40' rx='6' fill='#fff' stroke='#333' stroke-width='2'/><text x='32' y='43' font-size='30' font-weight='bold' text-anchor='middle' fill='#1d4e79'>2</text>`,
} as const;

type PicName = keyof typeof PIC;

/** What each picture shows, for alt text (meanings may be named; the printed target never is). */
const PIC_ALT: Record<PicName, string> = {
  bike: "a bicycle",
  cake: "a cake with candles",
  cloud: "a gray rain cloud",
  clown: "a clown's face",
  coat: "a coat",
  cone: "an orange road cone",
  cook: "a cook in a tall white hat",
  crow: "a black crow",
  crown: "a gold crown",
  cup: "a cup",
  drum: "a drum with drumsticks",
  globe: "a globe on a stand",
  hat: "a hat",
  moon: "a crescent moon",
  net: "a net on a handle",
  paint: "a can of red paint and a brush",
  pan: "a frying pan",
  pants: "a pair of pants",
  pin: "a push pin",
  sauce: "a bowl of red tomato sauce",
  saw: "a hand saw",
  spoon: "a spoon",
  star: "a star",
  straw: "a striped drinking straw in a glass",
  sun: "the sun",
  toast: "a slice of buttered toast",
  tooth: "a tooth",
  toys: "a teddy bear, a toy block and a ball",
  two: "the number 2",
};

// ───────────────────────────── card builders ─────────────────────────────

const FRAME = "fill='#fffdf5' stroke='#c8a05c' stroke-width='2'";
const CARD = "fill='#fff' stroke='#1d4e79' stroke-width='3'";

/** A complete, self-contained sheet with its real size, so print renders large. */
const sheet = (w: number, h: number, body: string): string =>
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' width='${w}' height='${h}' font-family='sans-serif'><rect width='${w}' height='${h}' fill='#fff'/>${body}</svg>`;

const badge = (cx: number, cy: number, tag: string): string =>
  `<circle cx='${cx}' cy='${cy}' r='11' fill='#1d4e79'/><text x='${cx}' y='${cy + 5}' font-size='14' font-weight='bold' text-anchor='middle' fill='#fff'>${tag}</text>`;

/** One picture tile, 84 wide; a tag puts a numbered badge in its corner. */
const pictureTile = (x: number, pic: PicName, tag?: string): string =>
  `<rect x='${x}' y='8' width='84' height='96' rx='10' ${FRAME}/><g transform='translate(${x + 10},${tag ? 34 : 24})'>${PIC[pic]}</g>${tag ? badge(x + 16, 23, tag) : ""}`;

/** Letters set one by one at a fixed step, so marks can sit exactly under or around them. */
const spelled = (x0: number, y: number, word: string, size: number, step: number, fill = "#111"): string =>
  [...word].map((ch, i) => `<text x='${x0 + i * step}' y='${y}' font-size='${size}' text-anchor='middle' fill='${fill}'>${ch}</text>`).join("");

const taggedCard = (x: number, word: string, tag: string): string =>
  `${badge(x + 50, 20, tag)}<rect x='${x}' y='36' width='100' height='64' rx='8' ${CARD}/><text x='${x + 50}' y='79' font-size='30' text-anchor='middle' fill='#111'>${word}</text>`;

const spell = (word: string): string => [...word].join(", ");
const LETTER_TAGS = ["A", "B", "C", "D", "E"] as const;
const NUMBER_TAGS = ["1", "2", "3", "4", "5", "6"] as const;
type Tags = readonly string[];

/**
 * One word card to read, then three numbered pictures. The alt text spells
 * the word letter by letter and never says it, so a screen reader does not
 * read the target aloud.
 */
function wordAndPictures(id: string, word: string, pics: readonly [PicName, PicName, PicName]): Asset {
  return {
    id,
    kind: "inline_svg",
    src: sheet(
      430,
      112,
      `<rect x='8' y='8' width='140' height='96' rx='10' ${CARD}/><text x='78' y='70' font-size='40' text-anchor='middle' fill='#111'>${word}</text>` +
        pics.map((p, i) => pictureTile(162 + i * 88, p, NUMBER_TAGS[i])).join(""),
    ),
    alt: `A word card with the letters ${spell(word)}, and three numbered pictures: 1 ${PIC_ALT[pics[0]]}, 2 ${PIC_ALT[pics[1]]}, 3 ${PIC_ALT[pics[2]]}.`,
  };
}

/** One picture, then tagged word cards to choose from. */
function pictureAndCards(id: string, pic: PicName, words: readonly string[], tags: Tags = LETTER_TAGS): Asset {
  return {
    id,
    kind: "inline_svg",
    src: sheet(108 + words.length * 108, 112, pictureTile(8, pic) + words.map((w, i) => taggedCard(108 + i * 108, w, tags[i]!)).join("")),
    alt: `A picture of ${PIC_ALT[pic]} next to ${words.length} word cards. ${words.map((w, i) => `Card ${tags[i]} shows the letters ${spell(w)}.`).join(" ")}`,
  };
}

/** A row of tagged word cards (for a question about the cards, or a sort). */
function wordCards(id: string, words: readonly string[], tags: Tags = LETTER_TAGS): Asset {
  return {
    id,
    kind: "inline_svg",
    src: sheet(8 + words.length * 108, 112, words.map((w, i) => taggedCard(8 + i * 108, w, tags[i]!)).join("")),
    alt: `${words.length} word cards in a row. ${words.map((w, i) => `Card ${tags[i]} shows the letters ${spell(w)}.`).join(" ")}`,
  };
}

/** Numbered words to read aloud to an adult; `first` is the number of the first word. */
function wordList(id: string, words: readonly string[], first = 1): Asset {
  return {
    id,
    kind: "inline_svg",
    src: sheet(8 + words.length * 108, 112, words.map((w, i) => taggedCard(8 + i * 108, w, String(first + i))).join("")),
    alt: `A card with ${words.length} numbered words to read. ${words.map((w, i) => `Word ${first + i} has the letters ${spell(w)}.`).join(" ")}`,
  };
}

/** Numbered pictures with no printed words (oral vowel-sound probes). */
function pictureRow(id: string, pics: readonly PicName[]): Asset {
  return {
    id,
    kind: "inline_svg",
    src: sheet(8 + pics.length * 88, 112, pics.map((p, i) => pictureTile(8 + i * 88, p, NUMBER_TAGS[i])).join("")),
    alt: `${pics.length} numbered pictures: ${pics.map((p, i) => `${NUMBER_TAGS[i]} ${PIC_ALT[p]}`).join(", ")}.`,
  };
}

// ───────────────────────────── teaching diagrams ─────────────────────────────

/** A notebook card: the word, a yellow box round the vowel spelling, a red silent e, and its label. */
const clueCard = (x: number, word: string, boxStart: number, boxLetters: number, label: string, silentE = false): string => {
  const first = x + 67 - ((word.length - 1) * 28) / 2;
  const letters = silentE ? word.slice(0, -1) : word;
  return (
    `<rect x='${x}' y='10' width='134' height='70' rx='10' ${CARD}/>` +
    `<rect x='${first + boxStart * 28 - 12}' y='24' width='${(boxLetters - 1) * 28 + 24}' height='42' rx='8' fill='#ffe58a' stroke='#c0392b' stroke-width='2'/>` +
    spelled(first, 56, letters, 32, 28) +
    (silentE ? `<text x='${first + (word.length - 1) * 28}' y='56' font-size='32' font-weight='bold' text-anchor='middle' fill='#c0392b'>e</text>` : "") +
    `<text x='${x + 67}' y='102' font-size='17' font-weight='bold' text-anchor='middle' fill='#1d4e79'>${label}</text>`
  );
};
const NOTEBOOK_SVG = sheet(430, 112, clueCard(8, "kit", 1, 1, "short") + clueCard(148, "kite", 1, 1, "long", true) + clueCard(288, "mail", 1, 2, "long"));

const dotUnder = (x: number): string => `<circle cx='${x}' cy='82' r='5' fill='#c0392b'/>`;
const DOTS_SVG = sheet(
  430,
  112,
  `<rect x='8' y='14' width='196' height='88' rx='10' ${FRAME}/>${spelled(82, 66, "rob", 40, 26)}${dotUnder(108)}` +
    `<rect x='226' y='14' width='196' height='88' rx='10' ${FRAME}/>${spelled(286, 66, "rob", 40, 26)}<text x='364' y='66' font-size='40' font-weight='bold' text-anchor='middle' fill='#c0392b'>e</text>${dotUnder(312)}${dotUnder(364)}`,
);

const keyTile = (x: number, y: number, team: string, words: readonly string[]): string =>
  `<rect x='${x}' y='${y}' width='134' height='94' rx='10' ${FRAME}/><text x='${x + 67}' y='${y + 34}' font-size='32' font-weight='bold' text-anchor='middle' fill='#c0392b'>${team}</text>` +
  words.map((w, i) => `<text x='${x + 67}' y='${y + 60 + i * 22}' font-size='19' text-anchor='middle' fill='#111'>${w}</text>`).join("");
const KEY_CARD_SVG = sheet(
  430,
  212,
  keyTile(6, 8, "oo", ["zoo", "hook"]) +
    keyTile(148, 8, "ou", ["cloud"]) +
    keyTile(290, 8, "ow", ["town", "grow"]) +
    keyTile(6, 110, "oy", ["joy"]) +
    keyTile(148, 110, "au", ["sauce"]) +
    keyTile(290, 110, "aw", ["paw"]),
);

const keyTag = (x: number, team: string, word: string): string =>
  `<rect x='${x}' y='10' width='100' height='92' rx='16' fill='#ffe58a' stroke='#333' stroke-width='2'/><circle cx='${x + 50}' cy='24' r='6' fill='#fff' stroke='#333' stroke-width='2'/>` +
  `<text x='${x + 50}' y='58' font-size='22' font-weight='bold' text-anchor='middle' fill='#c0392b'>${team}</text><text x='${x + 50}' y='86' font-size='24' text-anchor='middle' fill='#111'>${word}</text>`;
const KEYS_SVG = sheet(430, 112, keyTag(6, "oo", "zoo") + keyTag(112, "oo", "hook") + keyTag(218, "ow", "town") + keyTag(324, "ow", "grow"));

// ───────────────────────────── shared wording ─────────────────────────────

/** Supports that keep the measured skill intact; quoted on the variants that need them. */
const S = {
  cardNotRead: "no one reads a word card aloud or says its sounds for the learner; if that happens the step is a shared model, not the learner's own reading",
  picturesMayBeNamed: "an adult may name the pictures aloud, because pictures are meanings, not the printed word",
  pictureMayBeNamed: "an adult may say the picture's name aloud, because the picture is a meaning, not the printed word",
  touchPicture: "touching, pointing to or looking at a picture is the answer; no spoken answer is needed",
  touchCard: "touching, pointing to or looking at a card is the answer; no spoken answer is needed",
  binsNamed: "the two bin names are read aloud before the learner starts and whenever asked; the word cards never are",
  sortByTouch: "touch a card tag, then touch its bin; no spoken answer is needed",
  hintRepeated: "the one hint in the prompt may be repeated; no other hint is given",
} as const;

/** Practice supports that would change what a scored step measures (recorded as helped). */
const DECODE_TAGS = ["construct:decoding", "support-changes-construct:reading-a-word-card-aloud", "support-changes-construct:sounding-out-or-blending-for-the-learner"];

const levels3 = (notYet: string, developing: string, secure: string): RubricLevel[] => [
  { score: 1, label: "Not yet", descriptor: notYet },
  { score: 2, label: "Developing", descriptor: developing },
  { score: 3, label: "Secure", descriptor: secure },
];

const independence = (withHelp: string, oneHint: string, onOwn: string): RubricCriterion => ({
  id: "independence",
  description: "How much help the learner used (helped work is never recorded as independent)",
  levels: [
    { score: 1, label: "With help", descriptor: withHelp },
    { score: 2, label: "After one hint", descriptor: oneHint },
    { score: 3, label: "On their own", descriptor: onOwn },
  ],
});

const INDEPENDENCE_SORT = independence(
  "Someone read one or more of the word cards aloud, or said a card's vowel sound, before the learner sorted it.",
  "The learner sorted the cards after one reminder to look at the whole spelling of each word; no card was read for them.",
  "The learner read and sorted every card with no reminder; hearing the two bin names read aloud does not count as help.",
);
const INDEPENDENCE_WORD = independence(
  "Someone read the word aloud, said its sounds, or blended any of it for the learner before the learner chose.",
  "The learner chose after one reminder to look at every letter; no sound and no part of the word was said for them.",
  "The learner read the card and chose with no reminder; naming the pictures aloud beforehand does not count as help.",
);
const INDEPENDENCE_ALOUD = independence(
  "Someone read one or more of the words aloud, said any of their sounds, or finished a word the learner had started.",
  "The learner read the words after one reminder to look at every letter; no sound and no word was said for them.",
  "The learner read every word with no reminder and no word or sound said for them.",
);

// ───────────────────────────── NON_VERBAL variants ─────────────────────────────
//
// Each NON_VERBAL variant is written for that level, not copied from the
// STANDARD step: a prompt of at most 20 words, at most two answers of at
// most three words each, the same printed words, sounds, cards and
// pictures, and an evidence claim that says what a speech-free answer can
// and cannot show. They are agent-written (`authoredBy: "agent_checked"`);
// the record of the separate agent run that reviews them is added by that run.

/** Ways to give a keyed NON_VERBAL answer; none needs speech or a timer. */
const NV_CHOICE_MODES: ResponseMode[] = ["selection", "pointing", "eye_gaze", "switch_scan", "aac_symbol"];

type NvChoice = { id: string; label: string; correct: boolean };

/** A keyed NON_VERBAL step: its own two answers, scored right or wrong. */
function nvChoose(v: {
  prompt: string;
  type?: ActivityType;
  choices: [NvChoice, NvChoice];
  assetRefs: string[];
  supports: string[];
  note: string;
}): LevelVariant {
  return {
    prompt: v.prompt,
    ...(v.type ? { type: v.type } : {}),
    choices: v.choices,
    assetRefs: v.assetRefs,
    responseMode: "selection",
    responseModes: NV_CHOICE_MODES,
    supports: v.supports,
    scoring: "accuracy",
    evidenceClaim: { demand: "recognition", note: v.note },
    authoredBy: "agent_checked",
  };
}

/** An unscored NON_VERBAL model or routine, followed by touch, gaze, a switch or the hands. */
function nvFollow(v: {
  prompt: string;
  responseMode: "pointing" | "manipulation";
  assetRefs: string[];
  supports: string[];
  note: string;
}): LevelVariant {
  return {
    prompt: v.prompt,
    assetRefs: v.assetRefs,
    responseMode: v.responseMode,
    responseModes: v.responseMode === "manipulation" ? ["manipulation", "pointing", "eye_gaze"] : ["pointing", "eye_gaze", "switch_scan"],
    supports: v.supports,
    scoring: "observational",
    evidenceClaim: { demand: "unscored_expression", note: v.note },
    authoredBy: "agent_checked",
  };
}

/** Separate review run for this pack's NON_VERBAL variants (D4 as amended 2026-12-06). */
const NV_REVIEW: AgentReview = {
  writer: "claude-code-nv-writer-ela-foundations-20261207",
  reviewer: "claude-code-nv-review-ela-foundations-20261207",
  reviewedAt: "2026-12-07T14:42:16Z",
  batch: "cc-nv-k12-7-ela-foundations-2026-12-07",
};
/** Marks a variant this review passed. */
const reviewed = (v: LevelVariant): LevelVariant => ({ ...v, agentReview: NV_REVIEW });
const NV_REVIEW_RECHECK: AgentReview = { ...NV_REVIEW, reviewedAt: "2026-12-07T15:17:10Z" };
const rechecked = (v: LevelVariant): LevelVariant => ({ ...v, agentReview: NV_REVIEW_RECHECK });
const NV_REVIEW_RECHECK_2: AgentReview = { ...NV_REVIEW, reviewedAt: "2026-12-07T15:29:27Z" };
const rechecked2 = (v: LevelVariant): LevelVariant => ({ ...v, agentReview: NV_REVIEW_RECHECK_2 });

/** Supports quoted on the NON_VERBAL variants. */
const NV_S = {
  followAlong: "touching, pointing, looking or a switch press along with the model is the only response; nothing is scored",
  twoPictures: "only the two pictures named in the prompt can be chosen; any other picture stays on the sheet and is not an answer",
  twoCards: "only the two cards named in the prompt can be chosen; any other card stays on the sheet and is not an answer",
  twoAsked: "only the two cards named in the prompt are asked about; the other cards stay on the sheet and are not answers",
} as const;

/** What a NON_VERBAL answer can and cannot show (the variants' evidence claims). */
const NV_NOTE = {
  model:
    "A modeled step to follow by touch, gaze, a switch or the hands. No response is scored, and following the model does not show the skill on the learner's own.",
  tryStep:
    "A modeled routine with one try for the learner, done by hand, touch or gaze. The try is observed, not scored: it shows taking part in the routine, not the skill on the learner's own.",
  vowelPair:
    "Choosing which of two printed cards has the long or short vowel sound shows the learner read both spellings silently and recognized the vowel sounds. It is one pair, not the full sort, it is not oral reading, and one choice between two can be a guess.",
  pictureCard:
    "Choosing the printed card that names the picture shows the learner recognized which spelling makes its vowel sound. It is not oral reading or spelling, and one choice between two can be a guess.",
  team:
    "Choosing the picture for a printed word with a vowel team shows the learner read the team silently and recognized the word. It is not oral reading or spelling, and one choice between two can be a guess.",
  teamPair:
    "Choosing which of two look-alike printed cards has the named team sound shows the learner read both words silently and recognized the sound. It is one pair, not the full sort, it is not oral reading, and one choice between two can be a guess.",
  spoken:
    "Choosing which of two named pictures has a long vowel sound shows the learner heard the vowel sounds in spoken words. It does not show the learner saying the words, and one choice between two can be a guess.",
} as const;

const ALL_LEVELS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;
const LOOP_LEVELS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"] as const;

const RF3A = "ccss-ela.2.RF.3a";
const RF3B = "ccss-ela.2.RF.3b";
/** Grade-1 prerequisites of 2.RF.3a / 2.RF.3b: probed here with formative checks only, never taught. */
const PROBE_RF2A = "ccss-ela.1.RF.2a";
const PROBE_RF3C = "ccss-ela.1.RF.3c";

const SHORT = "short vowel sound";
const LONG = "long vowel sound";
const OO_ZOO = "oo as in zoo";
const OO_HOOK = "oo as in hook";
const OW_TOWN = "ow as in town";
const OW_GROW = "ow as in grow";

const draft: Omit<ContentPack, "review"> = {
  id: "ela-2-foundations-fall-2026",
  title: "ELA — Grade 2 — Reading Foundations: Vowel Detectives — Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "ela",
  gradeBand: "2",
  skillGraphRefs: ["k12w1-reading-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-11-16T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
  },
  unclaimedLevels: {
    PRE_SYMBOLIC:
      "Reading regular short and long vowel patterns and vowel teams requires treating letters as symbols for sounds; pre-symbolic shared routines are unscored only.",
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Instructions are read aloud by the device or an adult. The learner reads word cards and sorts them by vowel sound, picks the card that fits a picture, or picks the picture that fits a card; where speech is used, the learner also reads a short word list aloud to an adult who scores a rubric. In every scored step the target words are shown as print and are NOT read aloud to the learner. Nothing is timed.",
      supports: [
        "instructions and bin names read aloud with replay; target word cards are never read aloud in a scored step",
        "numbered picture choices or tagged word cards beside every target",
        "the learner's own pace, with no timer",
      ],
      responseModes: ["selection", "verbal"],
    },
    SUPPORTED: {
      description:
        "The same tasks and prompts, one step at a time, with extra thinking time. An adult may repeat the instructions and the bin names, name the pictures, and point to one card at a time without reading it. Reading a word card aloud for the learner, or saying its vowel sound, is welcome as practice but turns the step into a shared model: it is recorded as helped, never as independent.",
      supports: [
        "instructions given one step at a time and repeated on request",
        "an adult may point to one card at a time without reading it",
        "extra thinking time; a word read for the learner is recorded as helped",
      ],
      responseModes: ["selection", "pointing", "verbal"],
    },
    LOW_VERBAL: {
      description:
        "Every activity has a re-authored prompt in short phrases that still asks the whole question. Answers are given by touching or pointing to a picture, a card or a bin. Reading aloud is offered one word at a time on the two word-list tasks and is never required: the sorting and matching tasks carry the same evidence without speech.",
      supports: [
        "short-phrase instructions with replay",
        "touching or pointing accepted for every keyed answer",
        "the learner's usual way of saying sounds is accepted on read-aloud tasks; only the reading is scored",
      ],
      responseModes: ["selection", "pointing", "single_word", "manipulation"],
    },
    NON_VERBAL: {
      description:
        "Both skills have a complete speech-free loop: the vowel sound of a printed word is shown by sorting its card, and decoding is shown by matching print to pictures or pictures to print. The read-aloud tasks and their rubrics are not offered at this level, and no oral-reading claim is made for it.",
      supports: [
        "touch, point or look to answer; no spoken response is ever required",
        "instructions and bin names read aloud; target word cards are never read aloud",
      ],
      responseModes: ["selection", "pointing", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Neither skill in this pack is claimed at this level, and no lesson loop is authored for it. Reading print depends on treating letters as symbols for sounds, so a learner who communicates before symbols cannot honestly be scored on it. Each skill's instruction and reteach carry one facilitator-led shared routine with a soft scarf, a large letter card, soft toys or big card keys; the adult observes looks, reaches and sounds, and nothing is scored as the grade-2 skill.",
      supports: [
        "a soft scarf, a large letter card, soft toys and big card keys named in each facilitator script (nothing small enough to swallow, and the scarf never near the neck)",
        "pause-and-wait observation of looks, reaches and sounds after each single action",
      ],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    // RF.2.3a — is the vowel short or long?
    { id: "img-rf3a-notebook", kind: "inline_svg", src: NOTEBOOK_SVG, alt: "Three notebook cards. The first shows the letters k, i, t with a box around the i and the label short. The second shows k, i, t and a red letter e with a box around the i and the label long. The third shows m, a, i, l with a box around the a and i together and the label long." },
    wordCards("img-rf3a-cards-01", ["rod", "red", "rode"]),
    pictureAndCards("img-rf3a-cards-02", "hat", ["hate", "hat"]),
    wordCards("img-rf3a-cards-03", ["stem", "gate", "soap", "drip"]),
    pictureAndCards("img-rf3a-cards-04", "pan", ["pain", "pan", "pane"]),
    wordCards("img-rf3a-cards-05", ["nest", "neat", "nine"]),
    wordCards("img-rf3a-cards-06", ["cut", "cute", "wait", "mate", "mat"]),
    { id: "img-rf3a-dots", kind: "inline_svg", src: DOTS_SVG, alt: "Two cards. The first shows the letters r, o, b with one red dot under the o. The second shows r, o, b and a red letter e, with one red dot under the o and one under the e." },
    wordCards("img-rf3a-cards-07", ["toast", "jam", "peas", "lime"]),
    wordCards("img-rf3a-cards-08", ["seat", "vine", "pond", "road", "sled"]),
    wordList("img-rf3a-read-aloud", ["drop", "spoke", "trail", "best"]),
    // RF.2.3b — the vowel teams oo, ou, ow, oy, au, aw
    { id: "img-rf3b-key-card", kind: "inline_svg", src: KEY_CARD_SVG, alt: "A key card with six vowel teams and their key words: o, o with the words zoo and hook; o, u with the word cloud; o, w with the words town and grow; o, y with the word joy; a, u with the word sauce; and a, w with the word paw." },
    wordAndPictures("img-rf3b-card-01", "spoon", ["sun", "spoon", "moon"]),
    wordCards("img-rf3b-cards-02", ["wood", "stool", "shook"], NUMBER_TAGS),
    wordAndPictures("img-rf3b-card-03", "crown", ["clown", "crow", "crown"]),
    wordCards("img-rf3b-cards-04", ["hood", "hoot", "loop", "noon", "foot"]),
    wordAndPictures("img-rf3b-card-09", "cloud", ["clown", "cloud", "crow"]),
    wordAndPictures("img-rf3b-card-10", "sauce", ["sun", "sauce", "saw"]),
    wordAndPictures("img-rf3b-card-11", "toys", ["hat", "toys", "two"]),
    wordAndPictures("img-rf3b-card-05", "tooth", ["toast", "two", "tooth"]),
    wordCards("img-rf3b-cards-06", ["bowl", "howl", "frown", "glow"]),
    { id: "img-rf3b-keys", kind: "inline_svg", src: KEYS_SVG, alt: "Four paper key tags. Two are for the team o, o: one with the key word zoo and one with the key word hook. Two are for the team o, w: one with the key word town and one with the key word grow." },
    wordAndPictures("img-rf3b-card-07", "cook", ["cook", "coat", "cone"]),
    wordAndPictures("img-rf3b-card-08", "straw", ["star", "straw", "saw"]),
    wordList("img-rf3b-read-aloud-1", ["soon", "took", "pout", "down"], 1),
    wordList("img-rf3b-read-aloud-2", ["slow", "boy", "haul", "draw"], 5),
    // RF.1.2a and RF.1.3c prerequisite probes
    pictureRow("img-probe-rf2a-01", ["drum", "bike", "net"]),
    pictureRow("img-probe-rf2a-02", ["cup", "cake", "cone", "hat"]),
    pictureAndCards("img-probe-rf3c-01", "globe", ["glob", "gold", "globe"], NUMBER_TAGS),
    wordAndPictures("img-probe-rf3c-02", "paint", ["paint", "pants", "pin"]),
  ],
  activities: [
    // ═══════════ ccss-ela.2.RF.3a — Spot the vowel sound while reading ═══════════
    // (prerequisites ccss-ela.1.RF.2a and ccss-ela.1.RF.3c; the 1.RF.3c probes are at the end of this file)
    // ── instruction ──
    {
      id: "e2f-rf3a-inst-01",
      title: "Case 1: short or long? Three spelling clues",
      skillId: RF3A,
      type: "narration",
      phase: "instruction",
      prompt:
        "Welcome, Vowel Detectives! Our clues are in the spelling. They tell us what the vowel in a word will say. Look at my notebook. Clue one: 'kit' has ONE vowel letter, and a consonant closes it in at the end. A closed-in vowel is usually short: kit. Clue two: 'kite' has a silent e at the end. The silent e makes the vowel long, so it says its name: kite. Clue three: 'mail' has two vowels working as a team. A team like ai, ea or oa is long too: mail. So before I read a word, I ask three things. How many vowel letters? A silent e at the end? A vowel team? Then I say the vowel short or long, and read the word.",
      difficulty: "intro",
      assetRefs: ["img-rf3a-notebook"],
      tags: ["context:vowel-detectives"],
      adaptations: {
        functioningLevels: [...ALL_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Spelling clues tell the vowel sound. One vowel, closed in by a consonant: short. Kit. A silent e at the end: long. Kite. Two vowels in a team: long. Mail. Point to each card as its clue is said.",
            responseMode: "pointing",
            supports: ["one clue shown at a time, with a pause", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: reviewed(nvFollow({
            prompt: "Clues: kit, one closed-in vowel, short. Kite, silent e, long. Mail, a team, long. Touch each clue.",
            responseMode: "pointing",
            assetRefs: ["img-rf3a-notebook"],
            supports: ["one clue shown at a time, with a pause", NV_S.followAlong],
            note: NV_NOTE.model,
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold a soft scarf with the learner, one end each, and keep hold of it yourself throughout; keep it low and away from the learner's neck and face. Say a long, held vowel sound while you both pull the scarf slowly taut, then a short vowel sound with one small shake. Pause and wait for the learner to pull or shake to ask for the next sound. Watch for looks, pulls, shakes and sounds. This shared long-and-short sound play is a first experience of the two kinds of sound; it is not scored as the grade-2 skill.",
            responseMode: "manipulation",
            supports: ["a soft scarf held at one end by the adult and at the other by the learner, kept away from the neck and face", "pause-and-wait after each sound, with the adult noting pulls, shakes, looks and sounds"],
          },
        },
      },
    },
    // ── guided practice ──
    {
      id: "e2f-rf3a-guided-01",
      title: "Which card is long? (one hint)",
      skillId: RF3A,
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's crack one together. Three word cards are on the desk: card A, card B and card C. Here is one hint: look at the END of each word for a silent e. Which card has a LONG vowel sound? I will not read the cards for you.",
      difficulty: "intro",
      assetRefs: ["img-rf3a-cards-01"],
      choices: [
        { id: "rod", label: "Card A", correct: false },
        { id: "red", label: "Card B", correct: false },
        { id: "rode", label: "Card C", correct: true },
      ],
      tags: ["context:vowel-detectives", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Three word cards: A, B and C. Hint: look at the end of each word for a silent e. Which card has a long vowel sound? Touch it.",
            responseMode: "selection",
            supports: [S.hintRepeated, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Hint: look for a silent e at the end. Which card has a long vowel sound, A or C?",
            choices: [
              { id: "rod", label: "Card A", correct: false },
              { id: "rode", label: "Card C", correct: true },
            ],
            assetRefs: ["img-rf3a-cards-01"],
            supports: [S.hintRepeated, S.cardNotRead, S.touchCard, NV_S.twoCards],
            note: "The two cards offered differ only in the final e, so choosing Card C over Card A shows the learner linked the silent e to a long vowel; the hint points to the e, so this is guided evidence. Card B (red), dropped here, has an e that is not at the end; choosing it showed the learner looked for any e rather than a final one, and that can no longer be seen. It is not oral reading. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e2f-rf3a-guided-02",
      title: "Two look-alike cards and one picture (one hint)",
      skillId: RF3A,
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "One more together. Look at the picture and think of its name. Two cards look almost the same. Here is one hint: say the picture's name slowly and listen to its vowel. Is it short, or does it say its name? Which card is the word for the picture? I will not read the cards for you.",
      difficulty: "core",
      assetRefs: ["img-rf3a-cards-02"],
      choices: [
        { id: "hate", label: "Card A", correct: false },
        { id: "hat", label: "Card B", correct: true },
      ],
      tags: ["context:vowel-detectives", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at the picture. Think of its name. Two cards look almost the same. Hint: listen to the vowel in the picture's name. Short, or its own name? Which card is the word for the picture? Touch it.",
            responseMode: "selection",
            supports: [S.hintRepeated, S.pictureMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Name the picture in your head. Hint: is its vowel short or long? Card A or B?",
            choices: [
              { id: "hate", label: "Card A", correct: false },
              { id: "hat", label: "Card B", correct: true },
            ],
            assetRefs: ["img-rf3a-cards-02"],
            supports: [S.hintRepeated, S.pictureMayBeNamed, S.cardNotRead, S.touchCard],
            note: NV_NOTE.pictureCard,
          })),
        },
      },
    },
    // ── independent practice ──
    {
      id: "e2f-rf3a-ind-01",
      title: "Your turn: sort four cards, short or long",
      skillId: RF3A,
      type: "match",
      phase: "independent_practice",
      prompt:
        "Your turn, with no hint. Four word cards are in the case file: card A, card B, card C and card D. Read each one by yourself and sort it: does it have a short vowel sound or a long vowel sound? No one will read the cards for you.",
      difficulty: "core",
      assetRefs: ["img-rf3a-cards-03"],
      choices: [
        { id: "stem", label: "Card A", value: SHORT },
        { id: "gate", label: "Card B", value: LONG },
        { id: "soap", label: "Card C", value: LONG },
        { id: "drip", label: "Card D", value: SHORT },
      ],
      tags: ["context:vowel-detectives", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "No hint this time. Four word cards: A, B, C and D. Read each one by yourself. Short vowel sound, or long vowel sound? Touch a card tag, then touch its bin.",
            responseMode: "selection",
            supports: [S.binsNamed, S.cardNotRead],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "No hint. Read cards A and C in your head. Which has a long vowel sound?",
            type: "multiple_choice",
            choices: [
              { id: "stem", label: "Card A", correct: false },
              { id: "soap", label: "Card C", correct: true },
            ],
            assetRefs: ["img-rf3a-cards-03"],
            supports: [S.cardNotRead, S.touchCard, NV_S.twoAsked],
            note: NV_NOTE.vowelPair,
          })),
        },
      },
    },
    {
      id: "e2f-rf3a-ind-02",
      title: "Your turn: three look-alike cards and one picture",
      skillId: RF3A,
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Another case, still with no hint. Look at the picture and think of its name. Three cards look alike, but only one is spelled with the right vowel sound. Which card is the word for the picture? No one will read the cards for you.",
      difficulty: "core",
      assetRefs: ["img-rf3a-cards-04"],
      choices: [
        { id: "pain", label: "Card A", correct: false },
        { id: "pan", label: "Card B", correct: true },
        { id: "pane", label: "Card C", correct: false },
      ],
      tags: ["context:vowel-detectives", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Another case. No hint. Look at the picture. Think of its name. Three cards look alike. Only one has the right vowel sound. Which card is the word for the picture? Touch it.",
            responseMode: "selection",
            supports: [S.pictureMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "No hint. Name the picture in your head. Which card is its word, B or C?",
            choices: [
              { id: "pan", label: "Card B", correct: true },
              { id: "pane", label: "Card C", correct: false },
            ],
            assetRefs: ["img-rf3a-cards-04"],
            supports: [S.pictureMayBeNamed, S.cardNotRead, S.touchCard, NV_S.twoCards],
            note: "The two cards offered differ only in the final e, so choosing Card B over Card C shows the learner matched the vowel sound in the picture's name to the spelling with no silent e. Card A (pain), dropped here, spells a long a with the team ai; choosing it showed the learner did not read ai as a long vowel, and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── formative checks ──
    {
      id: "e2f-rf3a-form-01",
      title: "Check: which card is short?",
      skillId: RF3A,
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Detective check. Read the three word cards by yourself: card A, card B and card C. Which card has a SHORT vowel sound?",
      difficulty: "core",
      assetRefs: ["img-rf3a-cards-05"],
      choices: [
        { id: "nest", label: "Card A", correct: true },
        { id: "neat", label: "Card B", correct: false },
        { id: "nine", label: "Card C", correct: false },
      ],
      tags: [
        "context:vowel-detectives",
        ...DECODE_TAGS,
        "misconception:neat:treats-a-vowel-team-as-a-short-vowel",
        "misconception:nine:does-not-use-the-final-e",
      ],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Check. Read the three word cards by yourself: A, B and C. Which card has a short vowel sound? Touch it.",
            responseMode: "selection",
            supports: [S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Check. Read cards A and B in your head. Which has a short vowel sound?",
            choices: [
              { id: "nest", label: "Card A", correct: true },
              { id: "neat", label: "Card B", correct: false },
            ],
            assetRefs: ["img-rf3a-cards-05"],
            supports: [S.cardNotRead, S.touchCard, NV_S.twoCards],
            note: "Card B has the team ea, so choosing Card A over Card B shows the learner did not read a vowel team as short (misconception 'treats-a-vowel-team-as-a-short-vowel'). Card C (nine), dropped here, has a silent e, so the misconception 'does-not-use-the-final-e' can no longer be seen. It is not oral reading. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e2f-rf3a-form-02",
      title: "Check: sort two look-alike pairs and one more card",
      skillId: RF3A,
      type: "match",
      phase: "formative_check",
      prompt:
        "One more detective check. Five word cards are mixed up: card A to card E. Four of them are two pairs of look-alike words. Read each card by yourself and sort it: short vowel sound, or long vowel sound?",
      difficulty: "core",
      assetRefs: ["img-rf3a-cards-06"],
      choices: [
        { id: "cut", label: "Card A", value: SHORT },
        { id: "cute", label: "Card B", value: LONG },
        { id: "wait", label: "Card C", value: LONG },
        { id: "mate", label: "Card D", value: LONG },
        { id: "mat", label: "Card E", value: SHORT },
      ],
      tags: [
        "context:vowel-detectives",
        ...DECODE_TAGS,
        "misconception:cute:does-not-use-the-final-e",
        "misconception:mate:does-not-use-the-final-e",
        "misconception:cut:mixes-up-the-names-short-and-long",
        "misconception:mat:mixes-up-the-names-short-and-long",
        "misconception:wait:treats-a-vowel-team-as-a-short-vowel",
      ],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "One more check. Five word cards: A to E. Two pairs look alike. Read each card by yourself. Short vowel sound, or long vowel sound? Touch a card tag, then touch its bin.",
            responseMode: "selection",
            supports: [S.binsNamed, S.cardNotRead],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Check. Cards A and B look alike. Read them in your head. Which has a long vowel sound?",
            type: "multiple_choice",
            choices: [
              { id: "cut", label: "Card A", correct: false },
              { id: "cute", label: "Card B", correct: true },
            ],
            assetRefs: ["img-rf3a-cards-06"],
            supports: [S.cardNotRead, S.touchCard, NV_S.twoAsked],
            note: NV_NOTE.vowelPair,
          })),
        },
      },
    },
    // ── reteach ──
    {
      id: "e2f-rf3a-reteach-01",
      title: "Another way in: dot the vowels",
      skillId: RF3A,
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's check vowels a new way, with a pencil and your voice. Step one: put a dot under every vowel letter in the word. Step two: count the dots. One dot with a consonant after it? The vowel is closed in, so try the short sound. Two dots? Look closer. If the second dot is under an e at the very end, that e is silent. If the two dots are side by side in ai, ea or oa, the vowels are a team. Either way, the first vowel says its name. Try it with me. 'Rob' has one dot: short o. 'Robe' has two dots, and the last one is under a silent e, so the o says its name. Now you try one step: write the word 'bite' and put a dot under each vowel letter.",
      difficulty: "intro",
      assetRefs: ["img-rf3a-dots"],
      tags: ["context:vowel-detectives"],
      adaptations: {
        functioningLevels: [...ALL_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt:
              "New way: dot the vowels. One dot, closed in: short. Rob. Two dots, and the last is a silent e: long. Robe. Two dots side by side in ai, ea or oa: a team, long. Your turn: the word is 'bite'. Put a dot under each vowel letter, or point to each one.",
            responseMode: "pointing",
            supports: ["a pencil for dots, or pointing to each vowel letter", "pointing is accepted; nothing is scored"],
          },
          NON_VERBAL: rechecked(nvFollow({
            prompt: "One dot: short, rob. Silent e, robe, or team ai, ea, oa: the first vowel says its name. Dot 'bite'.",
            responseMode: "manipulation",
            assetRefs: ["img-rf3a-dots"],
            supports: ["a pencil or dot stickers, with the word 'bite' written large", "placing a dot, or touching or looking at each vowel letter, is the response; nothing is scored"],
            note: NV_NOTE.tryStep,
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: write one large vowel letter on a card and give the learner a chunky dot stamper with washable, non-toxic ink, or large round stickers for a learner who does not mouth objects. Help the learner press a dot under the letter, hand-under-hand if that is welcome, and say the vowel's sound each time a dot lands. Pause with the stamper in the learner's hand and wait. This press-and-hear routine is shared participation with print in view; it is not scored as the grade-2 skill.",
            responseMode: "manipulation",
            supports: ["one large vowel-letter card and a chunky dot stamper with washable, non-toxic ink (large stickers only for a learner who does not mouth objects)", "pause-and-wait with the stamper in the learner's hand"],
          },
        },
      },
    },
    // ── transfer ──
    {
      id: "e2f-rf3a-trans-01",
      title: "New place: vowel detectives at the lunch table",
      skillId: RF3A,
      type: "match",
      phase: "transfer",
      prompt:
        "New place: the lunch table. A packing list has four words on it: card A, card B, card C and card D. Be a vowel detective at lunch. Read each word by yourself and sort it: short vowel sound, or long vowel sound?",
      difficulty: "stretch",
      assetRefs: ["img-rf3a-cards-07"],
      choices: [
        { id: "toast", label: "Card A", value: LONG },
        { id: "jam", label: "Card B", value: SHORT },
        { id: "peas", label: "Card C", value: LONG },
        { id: "lime", label: "Card D", value: LONG },
      ],
      tags: ["context:lunch-list", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "New place: the lunch table. Four words on a packing list: cards A, B, C and D. Read each word by yourself. Short vowel sound, or long vowel sound? Touch a card tag, then touch its bin.",
            responseMode: "selection",
            supports: [S.binsNamed, S.cardNotRead],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Lunch list. Read cards A and B in your head. Which has a short vowel sound?",
            type: "multiple_choice",
            choices: [
              { id: "toast", label: "Card A", correct: false },
              { id: "jam", label: "Card B", correct: true },
            ],
            assetRefs: ["img-rf3a-cards-07"],
            supports: [S.cardNotRead, S.touchCard, NV_S.twoAsked],
            note: NV_NOTE.vowelPair,
          })),
        },
      },
    },
    // ── summative ──
    {
      id: "e2f-rf3a-summ-01",
      title: "Show what you know: sort the last case file",
      skillId: RF3A,
      type: "match",
      phase: "summative",
      prompt:
        "Case closed? Show what you know. Five word cards are in the last case file: card A to card E. Read each card by yourself; no one will read them for you. Sort every card: short vowel sound, or long vowel sound?",
      difficulty: "core",
      assetRefs: ["img-rf3a-cards-08"],
      choices: [
        { id: "seat", label: "Card A", value: LONG },
        { id: "vine", label: "Card B", value: LONG },
        { id: "pond", label: "Card C", value: SHORT },
        { id: "road", label: "Card D", value: LONG },
        { id: "sled", label: "Card E", value: SHORT },
      ],
      rubric: {
        criteria: [
          {
            id: "sorts-by-vowel-sound",
            description: "Sorts five printed one-syllable words by short or long vowel sound",
            levels: levels3(
              "Two or fewer of the five cards are in the right bin.",
              "Three or four of the five cards are in the right bin.",
              "All five cards are in the right bin.",
            ),
          },
          {
            id: "reads-the-whole-spelling",
            description: "Uses the whole spelling, not one shortcut, on the three cards a shortcut gets wrong: card E (an e that is not silent) and cards A and D (vowel teams with no final e)",
            levels: levels3(
              "None or one of these three cards is in the right bin.",
              "Two of these three cards are in the right bin.",
              "All three of these cards are in the right bin.",
            ),
          },
          INDEPENDENCE_SORT,
        ],
      },
      tags: ["context:vowel-detectives", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Show what you know. Five word cards: A to E. Read each card by yourself. No one reads them for you. Short vowel sound, or long vowel sound? Touch a card tag, then touch its bin.",
            responseMode: "selection",
            supports: [S.binsNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked({
            prompt: "Read each card in your head as an adult points to it, A to E. Short or long vowel sound?",
            type: "multiple_choice",
            choices: [
              { id: "short", label: "Short vowel sound" },
              { id: "long", label: "Long vowel sound" },
            ],
            assetRefs: ["img-rf3a-cards-08"],
            responseMode: "selection",
            responseModes: NV_CHOICE_MODES,
            supports: [
              "an adult points to the five cards one at a time, from A to E, and never reads a card aloud or says its vowel sound",
              "after each card the learner answers Short or Long, and the adult records that answer before pointing to the next card; the rubric is scored from the five recorded answers",
              S.binsNamed,
              S.cardNotRead,
              "touching, pointing to, looking at or switch-selecting Short or Long is the answer; no spoken answer is needed",
            ],
            scoring: "observational",
            evidenceClaim: {
              demand: "recognition",
              note: "The adult records the learner's Short or Long for each of the five cards and scores the rubric from them, as the sort is scored: cards A, B and D have a long vowel sound and cards C and E a short one, and the shortcut criterion reads cards E, A and D. Every rubric level can occur. It shows sorting printed words by vowel sound after reading them silently; it is not oral reading. Each answer is one of two, so a guess is right one time in two; all five right by guessing alone happens one time in thirty-two.",
            },
            authoredBy: "agent_checked",
          }),
        },
      },
    },
    {
      id: "e2f-rf3a-summ-02",
      title: "Read four words aloud and say short or long",
      skillId: RF3A,
      type: "voice",
      phase: "summative",
      freeForm: true,
      prompt:
        "Reading aloud time, detectives. The card shows four words. Read each word aloud to your adult, then say 'short' or 'long' for its vowel sound. Go at your own speed. No one will read the words for you.",
      difficulty: "core",
      assetRefs: ["img-rf3a-read-aloud"],
      rubric: {
        criteria: [
          {
            id: "words-read",
            description: "Reads four regular one-syllable words aloud (the learner's usual speech sounds are accepted; only the reading is scored)",
            levels: levels3(
              "Reads none or one of the four words correctly.",
              "Reads two or three of the four words correctly.",
              "Reads all four words correctly; sounding out first and self-corrections count as correct.",
            ),
          },
          {
            id: "names-the-vowel-sound",
            description: "Says whether the vowel sound of each word is short or long (words 1 and 4 are short; words 2 and 3 are long; the learner's final answer for each word counts)",
            levels: levels3(
              "Names the vowel sound correctly for none or one of the four words.",
              "Names the vowel sound correctly for two or three of the four words.",
              "Names the vowel sound correctly for all four words.",
            ),
          },
          INDEPENDENCE_ALOUD,
        ],
      },
      tags: ["context:vowel-detectives", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Four words. Point to a word. Say the word. Then say one word for its vowel sound: 'short' or 'long'. Your adult listens. No one reads the words for you.",
            responseMode: "single_word",
            supports: [
              "one word is read at a time, with as long a wait as the learner needs",
              "the learner's usual way of saying sounds is accepted; only the reading is scored",
              "a word that is read aloud for the learner is scored as helped",
            ],
          },
        },
      },
    },

    // ═══════════ ccss-ela.2.RF.3b — More vowel teams to read (oo, ow, oy, aw) ═══════════
    // (prerequisite ccss-ela.1.RF.3c; the probes are at the end of this file)
    // ── instruction ──
    {
      id: "e2f-rf3b-inst-01",
      title: "Case 2: the teams that make new sounds",
      skillId: RF3B,
      type: "narration",
      phase: "instruction",
      prompt:
        "A new case for the Vowel Detectives: the teams that do not say a letter's name. You know the teams ai, ea and oa. Today's six teams make brand-new sounds. Look at the key card. The team oo usually says /oo/, as in zoo; sometimes it says the shorter sound in hook. The team ou says /ow/, as in cloud. The team ow says /ow/, as in town, or it says the long o, as in grow. The team oy says /oy/, as in joy. The team au says /aw/, as in sauce. The team aw says /aw/, as in paw. Six teams, and two of them have two sounds.",
      difficulty: "intro",
      assetRefs: ["img-rf3b-key-card"],
      tags: ["context:vowel-detectives"],
      adaptations: {
        functioningLevels: [...ALL_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Six new teams. oo: zoo, or hook. ou: cloud. ow: town, or grow. oy: joy. au: sauce. aw: paw. Point to each team on the key card as it is named.",
            responseMode: "pointing",
            supports: ["one team named at a time, with a pause", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: reviewed(nvFollow({
            prompt: "Key card: oo, zoo, hook. ou, cloud. ow, town, grow. oy, joy. au, sauce. aw, paw. Touch each team.",
            responseMode: "pointing",
            assetRefs: ["img-rf3b-key-card"],
            supports: ["one team named at a time, with a pause", NV_S.followAlong],
            note: NV_NOTE.model,
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use two soft toys with stitched features and no small parts, whose sounds you can make, such as a cow and an owl. Hold one up, make its sound gently with a long, clear vowel, and pause. Offer both toys and wait for the learner to look at, reach for or touch one, then make that toy's sound again. This shared sound-and-toy routine is a first experience of sounds belonging to things; it is not scored as the grade-2 skill.",
            responseMode: "manipulation",
            supports: ["two soft animal toys with stitched features and no small parts, with sounds the adult can make", "pause-and-wait after each sound, with the adult noting looks, reaches and touches"],
          },
        },
      },
    },
    {
      id: "e2f-rf3b-inst-02",
      title: "Two sounds? Try one, then check for a real word",
      skillId: RF3B,
      type: "narration",
      phase: "instruction",
      prompt:
        "What does a detective do when a team has two sounds? Try one sound, and check for a real word. Watch me. The letters are s, c, oo, p. I try the zoo sound first: scoop. That is a word I know, so I stop. Next: s, t, oo, d. With the zoo sound it does not sound like a word I know. So I try the hook sound: stood. That fits. It works the same way for ow: try the town sound, then the grow sound. Spot the team, try a sound, and check that you get a real word.",
      difficulty: "intro",
      assetRefs: ["img-rf3b-key-card"],
      tags: ["context:vowel-detectives"],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt:
              "A team with two sounds? Try one sound. Is it a real word? If not, try the other. s, c, oo, p: the zoo sound makes scoop. s, t, oo, d: the hook sound makes stood. Point to the key word that worked each time.",
            responseMode: "pointing",
            supports: ["one word worked through at a time, with a pause", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: rechecked(nvFollow({
            prompt: "Try one sound and check for a real word; if not, try the other. Scoop: zoo. Stood: hook. Touch each.",
            responseMode: "pointing",
            assetRefs: ["img-rf3b-key-card"],
            supports: ["one word worked through at a time, with a pause", NV_S.followAlong],
            note: NV_NOTE.model,
          })),
        },
      },
    },
    // ── guided practice ──
    {
      id: "e2f-rf3b-guided-01",
      title: "Read a new-team card together (one hint)",
      skillId: RF3B,
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's crack one together. Look at the word card. Here is one hint: the two o's are a team, so try the zoo sound for them. Read the whole word. Which picture matches? I will not read the word for you.",
      difficulty: "intro",
      assetRefs: ["img-rf3b-card-01"],
      choices: [
        { id: "sun", label: "1: it shines in the sky in the day", correct: false },
        { id: "spoon", label: "2: you eat soup with it", correct: true },
        { id: "moon", label: "3: it shines in the sky at night", correct: false },
      ],
      tags: ["context:vowel-detectives", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at the word card. Hint: the two o's are a team. Try the zoo sound. Read the whole word. Which picture matches? Touch it.",
            responseMode: "selection",
            supports: [S.hintRepeated, S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Read the word card in your head. Hint: the two o's say the zoo sound. Picture 2 or 3?",
            choices: [
              { id: "spoon", label: "2: for soup", correct: true },
              { id: "moon", label: "3: night sky", correct: false },
            ],
            assetRefs: ["img-rf3b-card-01"],
            supports: [S.hintRepeated, S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "Both pictures' names have the zoo sound the hint gives, so the hint does not decide; choosing the for-soup picture over the moon shows the learner read the letters around the oo team, though the first letter alone is enough to tell the two apart. The sun, dropped here, has no oo, so with the hint it could be ruled out without reading; choosing it showed the learner read only the first letter, and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e2f-rf3b-guided-02",
      title: "Which card has the zoo sound? (one hint)",
      skillId: RF3B,
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "One more together. Three word cards all have the team oo, but the team does not sound the same in all three: card 1, card 2 and card 3. Here is one hint: try each word with the zoo sound, then with the hook sound, and keep the one that makes a real word. Which card has the SAME oo sound as 'zoo'?",
      difficulty: "core",
      assetRefs: ["img-rf3b-cards-02"],
      choices: [
        { id: "wood", label: "Card 1", correct: false },
        { id: "stool", label: "Card 2", correct: true },
        { id: "shook", label: "Card 3", correct: false },
      ],
      tags: ["context:vowel-detectives", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Three word cards with oo: cards 1, 2 and 3. Hint: try each word with the zoo sound, then the hook sound. Keep the real word. Which card has the same oo sound as 'zoo'? Touch it.",
            responseMode: "selection",
            supports: [S.hintRepeated, "the key words 'zoo' and 'hook' may be said aloud; the three word cards never are", S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Hint: try the zoo sound, then the hook sound. Which card has the oo of 'zoo', 1 or 2?",
            choices: [
              { id: "wood", label: "Card 1", correct: false },
              { id: "stool", label: "Card 2", correct: true },
            ],
            assetRefs: ["img-rf3b-cards-02"],
            supports: [S.hintRepeated, "the key words 'zoo' and 'hook' may be said aloud; the three word cards never are", S.cardNotRead, S.touchCard, NV_S.twoCards],
            note: "Card 1 has the hook sound of oo, so choosing Card 2 over Card 1 shows the learner tried the team's two sounds and kept the one that makes a real word, with the hint giving both sounds. Card 3 (shook), dropped here, was a second word with the hook sound; with two such words to reject, a right answer was less likely to be a guess, and that can no longer be seen. It is not oral reading. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── independent practice ──
    {
      id: "e2f-rf3b-ind-01",
      title: "Your turn: read a new-team card, no hint",
      skillId: RF3B,
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your turn, with no hint. A new word card is in the case file. Read it by yourself and find the picture that matches. No one will read it for you.",
      difficulty: "core",
      assetRefs: ["img-rf3b-card-03"],
      choices: [
        { id: "clown", label: "1: a funny person at a circus", correct: false },
        { id: "crow", label: "2: a black bird", correct: false },
        { id: "crown", label: "3: a king or queen wears it", correct: true },
      ],
      tags: ["context:vowel-detectives", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "No hint this time. A new word card. Read it by yourself. Which picture matches the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "No hint. Read the new word card in your head. Which picture matches, 2 or 3?",
            choices: [
              { id: "crow", label: "2: black bird", correct: false },
              { id: "crown", label: "3: royal hat", correct: true },
            ],
            assetRefs: ["img-rf3b-card-03"],
            supports: [S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The crow has every letter of the word card but the last, and its ow has the other sound, so choosing the royal-hat picture over the crow shows the learner read to the end of the word and gave ow the sound that makes a word. The clown, dropped here, shares the team, its sound and the ending; choosing it showed the learner read the team but not the second letter, and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e2f-rf3b-ind-02",
      title: "Your turn: sort the two sounds of oo",
      skillId: RF3B,
      type: "match",
      phase: "independent_practice",
      prompt:
        "Another case with no hint: the two sounds of oo. Five word cards are mixed up: card A to card E. Read each one by yourself and sort it by its oo sound: the sound in 'zoo', or the sound in 'hook'.",
      difficulty: "core",
      assetRefs: ["img-rf3b-cards-04"],
      choices: [
        { id: "hood", label: "Card A", value: OO_HOOK },
        { id: "hoot", label: "Card B", value: OO_ZOO },
        { id: "loop", label: "Card C", value: OO_ZOO },
        { id: "noon", label: "Card D", value: OO_ZOO },
        { id: "foot", label: "Card E", value: OO_HOOK },
      ],
      tags: ["context:vowel-detectives", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "The two sounds of oo. No hint. Five word cards: A to E. Read each one by yourself. Is its oo the sound in 'zoo', or the sound in 'hook'? Touch a card tag, then touch its bin.",
            responseMode: "selection",
            supports: [S.binsNamed, S.cardNotRead],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "No hint. Read cards A and B in your head. Which has the oo sound of 'zoo'?",
            type: "multiple_choice",
            choices: [
              { id: "hood", label: "Card A", correct: false },
              { id: "hoot", label: "Card B", correct: true },
            ],
            assetRefs: ["img-rf3b-cards-04"],
            supports: [S.cardNotRead, S.touchCard, NV_S.twoAsked],
            note: NV_NOTE.teamPair,
          })),
        },
      },
    },
    {
      id: "e2f-rf3b-ind-03",
      title: "Your turn: read an ou word card, no hint",
      skillId: RF3B,
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "No hint this time. Look at the new word card with the team ou. Read it by yourself and find the picture that matches. No one will read the card for you.",
      difficulty: "core",
      assetRefs: ["img-rf3b-card-09"],
      choices: [
        { id: "clown", label: "1: a funny person at a circus", correct: false },
        { id: "cloud", label: "2: a gray puff in the sky when it rains", correct: true },
        { id: "crow", label: "3: a black bird", correct: false },
      ],
      tags: ["context:vowel-detectives", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "No hint this time. Read the word card by yourself. Which picture matches? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "No hint. Read this word card in your head. Which picture matches, 1 or 2?",
            choices: [
              { id: "clown", label: "1: funny person", correct: false },
              { id: "cloud", label: "2: brings rain", correct: true },
            ],
            assetRefs: ["img-rf3b-card-09"],
            supports: [S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The clown shares the first two letters and the same vowel sound, spelled ow, so choosing the brings-rain picture over the clown shows the learner read the team ou and the letter after it. The prompt no longer names the team, so knowing how the other picture's name is spelled does not decide. The crow, dropped here, could be ruled out from the second letter; choosing it showed the learner read only the first letter, and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e2f-rf3b-ind-04",
      title: "Your turn: read an au word card, no hint",
      skillId: RF3B,
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "One more with no hint. Read the new word card with the team au by yourself and find the picture that matches. No one will read the card for you.",
      difficulty: "core",
      assetRefs: ["img-rf3b-card-10"],
      choices: [
        { id: "sun", label: "1: it shines in the sky in the day", correct: false },
        { id: "sauce", label: "2: warm red topping in a bowl", correct: true },
        { id: "saw", label: "3: a tool for cutting a board", correct: false },
      ],
      tags: ["context:vowel-detectives", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "No hint this time. Read the word card by yourself. Which picture matches? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "One more, no hint. Read the word card in your head. Picture 2 or 3?",
            choices: [
              { id: "sauce", label: "2: red topping", correct: true },
              { id: "saw", label: "3: cuts boards", correct: false },
            ],
            assetRefs: ["img-rf3b-card-10"],
            supports: [S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The saw has the same first two letters and the same vowel sound, spelled aw, so choosing the red-topping picture over the saw shows the learner read the team au and the letters after it. The prompt no longer names the team, so knowing how the other picture's name is spelled does not decide. The sun, dropped here, could be ruled out from the second letter; choosing it showed the learner read only the first letter, and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e2f-rf3b-ind-05",
      title: "Your turn: read an oy word card, no hint",
      skillId: RF3B,
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "One more with no hint. Read the new word card with the team oy by yourself and find the picture that matches. No one will read the card for you.",
      difficulty: "core",
      assetRefs: ["img-rf3b-card-11"],
      choices: [
        { id: "hat", label: "1: you wear it on your head", correct: false },
        { id: "toys", label: "2: things you play with", correct: true },
        { id: "two", label: "3: the number after one", correct: false },
      ],
      tags: ["context:vowel-detectives", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "No hint this time. Read the word card by yourself. Which picture matches? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "One more, no hint. Read the card in your head. Which picture matches, 2 or 3?",
            choices: [
              { id: "toys", label: "2: for playing", correct: true },
              { id: "two", label: "3: after one", correct: false },
            ],
            assetRefs: ["img-rf3b-card-11"],
            supports: [S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "Both names start with t, so choosing the for-playing picture over the after-one picture shows the learner read past the first letter to the team oy. The prompt no longer names the team, so knowing how the other picture's name is spelled does not decide. The hat, dropped here, could be ruled out from the first letter; choosing it showed the learner did not use even the first letter, and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── formative checks ──
    {
      id: "e2f-rf3b-form-01",
      title: "Check: read a card with a new team",
      skillId: RF3B,
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Detective check on the new teams. Read the word on the card by yourself. Which picture matches the word?",
      difficulty: "core",
      assetRefs: ["img-rf3b-card-05"],
      choices: [
        { id: "toast", label: "1: warm brown bread for breakfast", correct: false },
        { id: "two", label: "2: the number after one", correct: false },
        { id: "tooth", label: "3: it is in your mouth and you brush it", correct: true },
      ],
      tags: [
        "context:vowel-detectives",
        ...DECODE_TAGS,
        "misconception:toast:guesses-from-the-first-two-letters-without-reading-the-team",
        "misconception:two:reads-the-team-but-not-the-two-letters-after-it",
      ],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Check on the new teams. Read the word card by yourself. Which picture matches the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Check. Read the word card in your head. Which picture matches, 1 or 3?",
            choices: [
              { id: "toast", label: "1: breakfast bread", correct: false },
              { id: "tooth", label: "3: needs brushing", correct: true },
            ],
            assetRefs: ["img-rf3b-card-05"],
            supports: [S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The toast shares the first two letters, so choosing the needs-brushing picture over the toast shows the learner read the team rather than guessing from the first two letters (misconception 'guesses-from-the-first-two-letters-without-reading-the-team'). The number two, dropped here, would have shown the misconception 'reads-the-team-but-not-the-two-letters-after-it', and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e2f-rf3b-form-02",
      title: "Check: sort the two sounds of ow",
      skillId: RF3B,
      type: "match",
      phase: "formative_check",
      prompt:
        "One more check: the two sounds of ow. Four word cards are mixed up: card A, card B, card C and card D. Read each card by yourself and sort it: ow as in 'town', or ow as in 'grow'?",
      difficulty: "core",
      assetRefs: ["img-rf3b-cards-06"],
      choices: [
        { id: "bowl", label: "Card A", value: OW_GROW },
        { id: "howl", label: "Card B", value: OW_TOWN },
        { id: "frown", label: "Card C", value: OW_TOWN },
        { id: "glow", label: "Card D", value: OW_GROW },
      ],
      tags: [
        "context:vowel-detectives",
        ...DECODE_TAGS,
        "misconception:bowl:sorts-by-look-alike-endings-instead-of-reading-the-word",
        "misconception:howl:sorts-by-look-alike-endings-instead-of-reading-the-word",
        "misconception:glow:uses-one-sound-for-every-ow",
        "misconception:frown:uses-one-sound-for-every-ow",
      ],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "One more check: the two sounds of ow. Four word cards: A, B, C and D. Read each card by yourself. ow as in 'town', or ow as in 'grow'? Touch a card tag, then touch its bin.",
            responseMode: "selection",
            supports: [S.binsNamed, S.cardNotRead],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Check. Read cards A and B in your head. Which has ow as in 'town'?",
            type: "multiple_choice",
            choices: [
              { id: "bowl", label: "Card A", correct: false },
              { id: "howl", label: "Card B", correct: true },
            ],
            assetRefs: ["img-rf3b-cards-06"],
            supports: [S.cardNotRead, S.touchCard, NV_S.twoAsked],
            note: NV_NOTE.teamPair,
          })),
        },
      },
    },
    // ── reteach ──
    {
      id: "e2f-rf3b-reteach-01",
      title: "Another way in: two paper keys for a two-sound team",
      skillId: RF3B,
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's use paper keys for the teams with two sounds. Make two keys for oo: write 'zoo' on one and 'hook' on the other. Make two keys for ow: 'town' and 'grow'. When you meet oo or ow in a word, hold up the first key and try its sound. Ask: is that a word I know? If not, flip to the second key. Try it with me. The letters are b, l, ow. Town key first: it rhymes with 'now', and that is not a word I know. Grow key: blow. Yes, like blowing out a candle. Now you try one step. The letters are t, oo, l. Hold up the zoo key and say the word with that sound. Is it a word you know?",
      difficulty: "intro",
      assetRefs: ["img-rf3b-keys"],
      tags: ["context:vowel-detectives"],
      adaptations: {
        functioningLevels: [...ALL_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Paper keys for two-sound teams. oo has two keys: zoo and hook. ow has two keys: town and grow. Try the first key. Not a real word? Flip to the second. b, l, ow: the grow key makes blow. Your turn: the letters are t, oo, l. Hold up the key that makes a real word, or point to that key.",
            responseMode: "pointing",
            supports: ["four paper keys with the key words on them", "pointing to or holding up a key is accepted; nothing is scored"],
          },
          NON_VERBAL: rechecked(nvFollow({
            prompt: "Keys: zoo, hook; town, grow. B, l, ow: town key, no word; grow key, blow. T, oo, l: which key?",
            responseMode: "manipulation",
            assetRefs: ["img-rf3b-keys"],
            supports: ["four paper keys with the key words on them", "holding up, touching or looking at a key is the response; nothing is scored"],
            note: NV_NOTE.tryStep,
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: cut two big keys from stiff card with rounded corners, in different bright colors. Hold one out in each hand and wait for the learner to reach for or touch a key. Each time, make that key's own sound, one long sound for one color and one short sound for the other, and keep the pairing the same. This choose-and-hear routine is shared participation; it is not scored as the grade-2 skill.",
            responseMode: "manipulation",
            supports: ["two big card keys with rounded corners in different bright colors, one held in each of the adult's hands", "pause-and-wait with the keys held out, with the adult noting reaches and touches"],
          },
        },
      },
    },
    // ── transfer ──
    {
      id: "e2f-rf3b-trans-01",
      title: "New place: a page of a picture dictionary",
      skillId: RF3B,
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: a page of a picture dictionary. One word is printed under an empty box. Read the word by yourself; no one will read it for you. Which picture belongs in the box?",
      difficulty: "stretch",
      assetRefs: ["img-rf3b-card-07"],
      choices: [
        { id: "cook", label: "1: a person who makes meals in a kitchen", correct: true },
        { id: "coat", label: "2: you wear it when it is cold", correct: false },
        { id: "cone", label: "3: an orange warning marker", correct: false },
      ],
      tags: ["context:picture-dictionary", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "New place: a picture dictionary. One word is under an empty box. Read the word by yourself. Which picture belongs in the box? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Picture dictionary: one word under an empty box. Read it in your head. Which picture belongs, 1 or 2?",
            choices: [
              { id: "cook", label: "1: makes meals", correct: true },
              { id: "coat", label: "2: winter wear", correct: false },
            ],
            assetRefs: ["img-rf3b-card-07"],
            supports: [S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The coat shares the first two letters and has another vowel team, oa, so choosing the makes-meals picture over the coat shows the learner read the team oo. The cone, dropped here, also shared the first two letters but has a silent e; choosing it showed the learner did not read the team, and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── summative ──
    {
      id: "e2f-rf3b-summ-01",
      title: "Show what you know: a new-team word on your own",
      skillId: RF3B,
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Case closed? Show what you know about the new teams. Read the word on the card by yourself; no one will read it or sound it out for you. Then choose its picture.",
      difficulty: "core",
      assetRefs: ["img-rf3b-card-08"],
      choices: [
        { id: "star", label: "1: it twinkles in the night sky", correct: false },
        { id: "straw", label: "2: you drink through it", correct: true },
        { id: "saw", label: "3: a tool for cutting a board", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "reads-new-team-word",
            description: "Reads a word with one of the new vowel teams and matches it to its picture (the learner's final choice is scored)",
            levels: levels3(
              "Chooses the night-sky picture, or does not choose: the last two letters were not read as a team.",
              "Chooses the cutting-tool picture: the team was read with its sound, but the consonants before it were not all read.",
              "Chooses the picture of what you drink through; changing to it from another picture without anyone prompting counts.",
            ),
          },
          INDEPENDENCE_WORD,
        ],
      },
      tags: ["context:vowel-detectives", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Show what you know. Read the word card by yourself. No one reads it or sounds it out for you. Which picture matches the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked2({
            prompt: "Read the word card in your head. An adult points to each picture, 1 to 3. Is it the word?",
            type: "multiple_choice",
            choices: [
              { id: "yes", label: "Yes" },
              { id: "no", label: "No" },
            ],
            assetRefs: ["img-rf3b-card-08"],
            responseMode: "selection",
            responseModes: NV_CHOICE_MODES,
            supports: [
              "the adult names the three pictures once, as the base allows, then points to pictures 1, 2 and 3 in that order, saying only the number, and records the learner's Yes or No for each before moving on",
              S.cardNotRead,
              "a single Yes is the learner's choice and is scored as the base rubric scores that picture",
              "if more than one picture gets a Yes, the adult points once more to only those pictures, in the same order; if no picture gets a Yes, or more than one still does, the learner did not choose, which is Not yet",
              "touching, pointing to, looking at or switch-selecting Yes or No is the answer; no spoken answer is needed",
            ],
            scoring: "observational",
            evidenceClaim: {
              demand: "recognition",
              note: "For the adult; not read to the learner. Scoring follows the base rubric: a single Yes to the picture of what you drink through (2) is Secure, to the cutting-tool picture (3) Developing, and to the night-sky picture (1), or no single Yes, Not yet. Every rubric level can occur. By chance, a Yes to the key alone on the first pass happens 1 time in 8; counting the one extra pass after more than one Yes, a learner answering at random ends on the key 13 times in 64, about 1 in 5. It shows matching a word card read silently to its picture; it is not oral reading or spelling.",
            },
            authoredBy: "agent_checked",
          }),
        },
      },
    },
    {
      id: "e2f-rf3b-summ-02",
      title: "Read eight new-team words aloud to your adult",
      skillId: RF3B,
      type: "voice",
      phase: "summative",
      freeForm: true,
      prompt:
        "Reading aloud time for the new teams. The two cards show eight words. Read each word aloud to your adult, one at a time, at your own speed. You may try a word again to fix it. No one will read the words for you.",
      difficulty: "core",
      assetRefs: ["img-rf3b-read-aloud-1", "img-rf3b-read-aloud-2"],
      rubric: {
        criteria: [
          {
            id: "words-read",
            description: "Reads eight words with the teams oo, ou, ow, oy, au and aw aloud (the learner's usual speech sounds are accepted; only the reading is scored)",
            levels: levels3(
              "Reads three or fewer of the eight words correctly.",
              "Reads four to seven of the eight words correctly.",
              "Reads all eight words correctly; a first try with a team's other sound that the learner then fixes counts as correct.",
            ),
          },
          {
            id: "picks-the-right-team-sound",
            description: "On the four words whose team has two sounds (words 1, 2, 4 and 5), settles on the sound that makes the real word",
            levels: levels3(
              "Settles on the right team sound in none or one of these four words.",
              "Settles on the right team sound in two or three of these four words.",
              "Settles on the right team sound in all four of these words.",
            ),
          },
          INDEPENDENCE_ALOUD,
        ],
      },
      tags: ["context:vowel-detectives", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Eight words on two cards. Read one word at a time. Point to a word. Say it. You may try a word again. Your adult listens. No one reads the words for you.",
            responseMode: "single_word",
            supports: [
              "one word is read at a time, with as long a wait as the learner needs",
              "the learner's usual way of saying sounds is accepted; only the reading is scored",
              "a word that is read aloud for the learner is scored as helped",
            ],
          },
        },
      },
    },

    // ═══════════ ccss-ela.1.RF.2a — PREREQUISITE PROBES (formative checks only) ═══════════
    // Grade-2 RF.3a lists ccss-ela.1.RF.2a (distinguish long from short vowel sounds in spoken
    // single-syllable words) as a prerequisite. These two checks use picture cards only (no print
    // target words) so the learner listens to spoken vowel sounds without reading print.
    {
      id: "e2f-probe-rf2a-form-01",
      title: "Detective warm-up: which picture name has a long vowel sound?",
      skillId: PROBE_RF2A,
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Detective warm-up with pictures only. Say the name of each numbered picture and listen to its vowel sound: 1, drum; 2, bike; 3, net. Which picture's name has a LONG vowel sound?",
      difficulty: "core",
      assetRefs: ["img-probe-rf2a-01"],
      choices: [
        { id: "drum", label: "1: drum", correct: false },
        { id: "bike", label: "2: bike", correct: true },
        { id: "net", label: "3: net", correct: false },
      ],
      tags: [
        "context:vowel-detectives",
        "prerequisite-probe",
        "misconception:drum:picks-a-word-with-a-short-u-sound",
        "misconception:net:picks-a-word-with-a-short-e-sound",
      ],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Warm-up. Listen to each picture's name: 1, drum; 2, bike; 3, net. Which picture's name has a long vowel sound? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Warm-up. Pictures 1 and 2: drum, bike. Which name has a long vowel sound?",
            choices: [
              { id: "drum", label: "1: drum", correct: false },
              { id: "bike", label: "2: bike", correct: true },
            ],
            assetRefs: ["img-probe-rf2a-01"],
            supports: [S.picturesMayBeNamed, S.touchPicture, NV_S.twoPictures],
            note: "Both names are said aloud, so choosing the bike over the drum shows the learner heard the long vowel in a spoken word; it is a listening check, not reading (misconception 'picks-a-word-with-a-short-u-sound'). The net, dropped here, would have shown the misconception 'picks-a-word-with-a-short-e-sound', and that can no longer be seen. It does not show the learner saying the words. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e2f-probe-rf2a-form-02",
      title: "Detective warm-up: sort four picture names by short or long vowel sound",
      skillId: PROBE_RF2A,
      type: "match",
      phase: "formative_check",
      prompt:
        "One more detective warm-up with pictures only. Say the name of each numbered picture and listen to its vowel sound: 1, cup; 2, cake; 3, cone; 4, hat. Sort each picture: does its name have a SHORT vowel sound, or a LONG vowel sound?",
      difficulty: "core",
      assetRefs: ["img-probe-rf2a-02"],
      choices: [
        { id: "cup", label: "1: cup", value: SHORT },
        { id: "cake", label: "2: cake", value: LONG },
        { id: "cone", label: "3: cone", value: LONG },
        { id: "hat", label: "4: hat", value: SHORT },
      ],
      tags: [
        "context:vowel-detectives",
        "prerequisite-probe",
        "misconception:cup:sorts-short-u-as-long",
        "misconception:cake:misses-long-a-in-a-spoken-word",
        "misconception:cone:misses-long-o-in-a-spoken-word",
        "misconception:hat:sorts-short-a-as-long",
      ],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "One more warm-up. Four pictures: 1, cup; 2, cake; 3, cone; 4, hat. Sort each picture by its vowel sound: short vowel sound, or long vowel sound. Touch a picture tag, then touch its bin.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Warm-up. Pictures 2 and 4: cake, hat. Which name has a long vowel sound?",
            type: "multiple_choice",
            choices: [
              { id: "cake", label: "2: cake", correct: true },
              { id: "hat", label: "4: hat", correct: false },
            ],
            assetRefs: ["img-probe-rf2a-02"],
            supports: [S.picturesMayBeNamed, S.touchPicture, "only pictures 2 and 4 are asked about; the other pictures stay on the sheet and are not answers"],
            note: `${NV_NOTE.spoken} It is one pair, not the four-picture sort.`,
          })),
        },
      },
    },

    // ═══════════ ccss-ela.1.RF.3c — PREREQUISITE PROBES (formative checks only) ═══════════
    // Both grade-2 skills above list ccss-ela.1.RF.3c as a graph prerequisite. These two checks are
    // new forms (not used in ela-1-foundations-fall-2026 or in the v3 bank) and carry the true
    // grade-1 skill id, so the planner can open a grade-2 lesson by probing it. Nothing here teaches
    // the grade-1 skill: its lesson loop lives in the grade-1 pack.
    {
      id: "e2f-probe-rf3c-form-01",
      title: "Detective warm-up: which card is the word for the picture?",
      skillId: PROBE_RF3C,
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Detective warm-up. Look at the picture and think of its name. Three word cards are next to it: card 1, card 2 and card 3. Which card is the word for the picture? No one will read the cards for you.",
      difficulty: "core",
      assetRefs: ["img-probe-rf3c-01"],
      choices: [
        { id: "glob", label: "Card 1", correct: false },
        { id: "gold", label: "Card 2", correct: false },
        { id: "globe", label: "Card 3", correct: true },
      ],
      tags: [
        "context:vowel-detectives",
        "prerequisite-probe",
        ...DECODE_TAGS,
        "misconception:glob:does-not-use-the-final-e",
        "misconception:gold:mixes-up-the-order-of-the-letters",
      ],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Warm-up. Look at the picture. Think of its name. Three word cards: 1, 2 and 3. Which card is the word for the picture? Touch it.",
            responseMode: "selection",
            supports: [S.pictureMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Warm-up. Name the picture in your head. Which card is its word, 1 or 3?",
            choices: [
              { id: "glob", label: "Card 1", correct: false },
              { id: "globe", label: "Card 3", correct: true },
            ],
            assetRefs: ["img-probe-rf3c-01"],
            supports: [S.pictureMayBeNamed, S.cardNotRead, S.touchCard, NV_S.twoCards],
            note: "The two cards offered differ only in the final e, so choosing Card 3 over Card 1 shows the learner used the silent e for the long o in the picture's name (misconception 'does-not-use-the-final-e'). Card 2 (gold), dropped here, has the g, l and o in another order, so the misconception 'mixes-up-the-order-of-the-letters' can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e2f-probe-rf3c-form-02",
      title: "Detective warm-up: read a card with two vowels together",
      skillId: PROBE_RF3C,
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "One more detective warm-up. Read the word on the card by yourself. Which picture matches the word? No one will read the word for you.",
      difficulty: "core",
      assetRefs: ["img-probe-rf3c-02"],
      choices: [
        { id: "paint", label: "1: you brush it on to add color", correct: true },
        { id: "pants", label: "2: you wear them on your legs", correct: false },
        { id: "pin", label: "3: it holds paper on a board", correct: false },
      ],
      tags: [
        "context:vowel-detectives",
        "prerequisite-probe",
        ...DECODE_TAGS,
        "misconception:pants:says-a-short-a-and-skips-the-second-vowel-letter",
        "misconception:pin:reads-only-the-second-vowel-letter",
      ],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "One more warm-up. Read the word card by yourself. Which picture matches the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Warm-up. Read the word card in your head. Which picture matches, 1 or 2?",
            choices: [
              { id: "paint", label: "1: adds color", correct: true },
              { id: "pants", label: "2: for legs", correct: false },
            ],
            assetRefs: ["img-probe-rf3c-02"],
            supports: [S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The pants share the first two letters, so choosing the adds-color picture over the for-legs picture shows the learner read the second vowel letter of the team ai (misconception 'says-a-short-a-and-skips-the-second-vowel-letter'). The pin, dropped here, would have shown the misconception 'reads-only-the-second-vowel-letter', and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
  ],
};

export const ela2FoundationsFall2026: ContentPack = sealSeedPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-16T00:00:00Z",
  standards: ["RF.2.3a", "RF.2.3b", "RF.1.2a", "RF.1.3c"],
  releaseNotes:
    "Version 1.0.0: first lesson pack for two grade-2 reading-foundations skills of the k12w1-reading-k-8 graph — spot the vowel sound while reading (RF.2.3a) and more vowel teams: oo, ou, ow, oy, au and aw (RF.2.3b) — plus four prerequisite probes (formative checks only, new forms) for the grade-1 skills they stand on, spoken long vs. short vowel sounds (RF.1.2a) and silent e and vowel teams (RF.1.3c), which are taught in grade-1 packs and not here. 30 activities in the unit 'Vowel Detectives': a full seven-phase loop per grade-2 skill (instruction, two guided steps, four RF.2.3a independent forms and five RF.2.3b independent forms covering oo, ou, ow, oy, au and aw, two formative checks with named misconceptions, reteach, transfer, summative with an independence criterion). Target words are print inside inline-SVG cards and are never read aloud in a scored step; answers are pictures, tagged cards or sorts, with authored LOW_VERBAL and NON_VERBAL variants on every keyed activity. PRE_SYMBOLIC is declared unclaimed in unclaimedLevels. " +
    "Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The direction was given while this content was being authored, names no individual reviewer and is not an independent subject-specialist read.",
});

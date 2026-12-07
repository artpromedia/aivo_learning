/**
 * ELA — Grade 1 — Reading foundations: The Sound Train — Fall 2026 (K12-7).
 *
 * Lessons for four grade-1 skills of the reviewed graph `k12w1-reading-k-8`,
 * in teaching order. Each skill is a graph prerequisite of the next one it
 * feeds, so this pack is one connected path from blending to a story card:
 *
 *   ccss-ela.1.RF.2b  Blend sounds into a whole word        (RF.1.2b)
 *   ccss-ela.1.RF.3b  Sound out regular short words         (RF.1.3b)  needs 1.RF.2b
 *   ccss-ela.1.RF.3c  Silent e and vowel teams              (RF.1.3c)  needs 1.RF.3b
 *   ccss-ela.1.RF.4a  Read a grade 1 book and get it        (RF.1.4a)  needs 1.RF.3b
 *
 * Unit through-line: "The Sound Train". Every train car carries one sound.
 * Hooking the cars together makes a word (RF.2b), the cars then carry
 * letters and the learner is the driver who reads them (RF.3b), two new
 * cars join — the silent e and the vowel teams ai, ea and oa (RF.3c) — and
 * the train stops at short story cards that are read for meaning (RF.4a).
 *
 * THE CONSTRUCT RULE OF THIS PACK. These are blending and reading skills,
 * so reading the target for the learner removes the skill. In every scored
 * step the target word or story is PRINT inside an inline SVG card (never
 * in the prompt, a choice label or a title), the instructions may be read
 * aloud, and the answer is a picture, a tagged card or a sort:
 *
 *   - word card -> numbered pictures: choice labels are a number plus a
 *     meaning clue, never the picture's name, so a label cannot be matched
 *     letter-for-letter with the word card;
 *   - picture -> tagged word cards: choice labels are "Card A", "Card B";
 *   - RF.2b is oral: the sounds are written between slashes for an adult or
 *     the device voice to say one at a time, and pictures are named.
 *
 * Reading a target aloud, or blending for the learner, is a fine PRACTICE
 * support but turns the step into a shared model. Each scored activity says
 * so in its prompt, tags and variant supports, and every exit rubric's
 * independence criterion records it as helped, never as independent.
 *
 * Levels. STANDARD, SUPPORTED, LOW_VERBAL and NON_VERBAL carry a complete
 * seven-phase loop for every skill (speech is never required: picture and
 * card selection carry the evidence; the read-aloud rubrics are extra and
 * are not declared for NON_VERBAL). PRE_SYMBOLIC is NOT claimed for any
 * skill: facilitator routines are authored on instruction and reteach only
 * and are not scored as the grade-1 skill (see `levelAdaptations`).
 *
 * Pictures are drawn once in `PIC` and placed by the small card builders
 * below, so one drawing is checked once and a word card always shows
 * exactly the word passed to its builder.
 *
 * Agent-authored. See docs/curriculum/k12-7/review/ela-1-foundations-fall-2026.md,
 * which also records an independent agent red-team pass (not a human review).
 *
 * Review of the original material: owner-attested:2026-11-16.
 * Adapted NON_VERBAL provenance is recorded on each LevelVariant.
 */
import type { ActivityType, AgentReview, Asset, ContentPack, LevelVariant, ResponseMode, RubricCriterion, RubricLevel } from "../types.js";
import { sealSeedPack } from "./seal-seed.js";

// ───────────────────────────── pictures (64 × 64) ─────────────────────────────

const LOCK_PIC = `<path d='M20 30 V21 a12 12 0 0 1 24 0 V30' fill='none' stroke='#333' stroke-width='7'/><path d='M20 30 V21 a12 12 0 0 1 24 0 V30' fill='none' stroke='#aab2bd' stroke-width='3.5'/><rect x='13' y='29' width='38' height='28' rx='4' fill='#f0ad4e' stroke='#333' stroke-width='2'/><circle cx='32' cy='40' r='4' fill='#333'/><rect x='30.5' y='41' width='3' height='9' fill='#333'/>`;
const ONE_BEAN = `<ellipse rx='14' ry='9' fill='#8d3b2b' stroke='#333' stroke-width='2'/><path d='M-6 9 Q0 3 6 9 Z' fill='#fffdf5' stroke='#333' stroke-width='1.5'/>`;

const PIC = {
  ant: `<g stroke='#333' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' fill='none'><polyline points='25,38 16,44 8,55'/><polyline points='26,40 20,48 16,57'/><polyline points='28,41 26,49 24,58'/><polyline points='30,41 32,49 34,58'/><polyline points='32,40 38,48 42,57'/><polyline points='33,38 42,45 50,55'/><line x1='12' y1='29' x2='6' y2='18'/><line x1='16' y1='28' x2='15' y2='16'/></g><circle cx='14' cy='35' r='7' fill='#333'/><circle cx='29' cy='35' r='6' fill='#333'/><ellipse cx='47' cy='35' rx='12' ry='9' fill='#333'/><circle cx='11' cy='33' r='1.5' fill='#fff'/>`,
  bag: `<path d='M19 24 C19 6 33 6 33 24' fill='none' stroke='#333' stroke-width='2.5'/><path d='M31 24 C31 6 45 6 45 24' fill='none' stroke='#333' stroke-width='2.5'/><path d='M12 24 H52 L57 58 H7 Z' fill='#8e6bbf' stroke='#333' stroke-width='2' stroke-linejoin='round'/><line x1='11' y1='33' x2='53' y2='33' stroke='#6f4fa3' stroke-width='3'/><polygon points='32,37 34.6,43 41,43.4 36,47.4 37.6,53.6 32,50.2 26.4,53.6 28,47.4 23,43.4 29.4,43' fill='#f4c20d' stroke='#333' stroke-width='1' stroke-linejoin='round'/>`,
  bean: `<g transform='translate(21 20) rotate(-20)'>${ONE_BEAN}</g><g transform='translate(45 28) rotate(25)'>${ONE_BEAN}</g><g transform='translate(27 47) rotate(5)'>${ONE_BEAN}</g>`,
  bed: `<rect x='6' y='16' width='6' height='40' fill='#8a5a2b' stroke='#333' stroke-width='2'/><rect x='52' y='30' width='6' height='26' fill='#8a5a2b' stroke='#333' stroke-width='2'/><rect x='12' y='36' width='40' height='12' fill='#fff' stroke='#333' stroke-width='2'/><rect x='26' y='32' width='26' height='16' rx='3' fill='#5bc0de' stroke='#333' stroke-width='2'/><ellipse cx='19' cy='33' rx='7' ry='4' fill='#fff' stroke='#333' stroke-width='2'/>`,
  bell: `<path d='M32 9 C19 11 18 30 13 45 H51 C46 30 45 11 32 9 Z' fill='#f4c20d' stroke='#333' stroke-width='2'/><rect x='10' y='44' width='44' height='6' rx='3' fill='#d9a400' stroke='#333' stroke-width='2'/><circle cx='32' cy='55' r='5' fill='#8a5a2b' stroke='#333' stroke-width='2'/><circle cx='32' cy='7' r='3' fill='#d9a400' stroke='#333' stroke-width='2'/>`,
  belt: `<ellipse cx='32' cy='30' rx='25' ry='15' fill='none' stroke='#333' stroke-width='11'/><ellipse cx='32' cy='30' rx='25' ry='15' fill='none' stroke='#8a5a2b' stroke-width='7'/><g fill='#333'><circle cx='46.3' cy='42.3' r='1.5'/><circle cx='51.2' cy='39.6' r='1.5'/><circle cx='54.7' cy='36.3' r='1.5'/></g><rect x='23' y='37' width='18' height='16' rx='2' fill='#fffdf5' stroke='#333' stroke-width='5'/><rect x='23' y='37' width='18' height='16' rx='2' fill='none' stroke='#d4af37' stroke-width='3'/><line x1='32' y1='40' x2='32' y2='50' stroke='#d4af37' stroke-width='3'/>`,
  blocks: `<rect x='7' y='34' width='24' height='24' fill='#d9534f' stroke='#333' stroke-width='2'/><rect x='33' y='34' width='24' height='24' fill='#5bc0de' stroke='#333' stroke-width='2'/><rect x='20' y='10' width='24' height='24' fill='#f0ad4e' stroke='#333' stroke-width='2'/><circle cx='19' cy='46' r='6' fill='#fff' opacity='0.7'/><rect x='39' y='40' width='12' height='12' fill='#fff' opacity='0.7'/><polygon points='32,15 39,28 25,28' fill='#fff' opacity='0.7'/>`,
  bone: `<g fill='#f5f0e1' stroke='#333' stroke-width='2'><circle cx='15' cy='25' r='7'/><circle cx='15' cy='39' r='7'/><circle cx='49' cy='25' r='7'/><circle cx='49' cy='39' r='7'/><rect x='17' y='26' width='30' height='12'/></g><rect x='14' y='27.2' width='36' height='9.6' fill='#f5f0e1'/>`,
  box: `<polygon points='10,24 18,12 58,12 52,24' fill='#e0c08a' stroke='#333' stroke-width='2' stroke-linejoin='round'/><rect x='10' y='24' width='42' height='32' fill='#c9a66b' stroke='#333' stroke-width='2'/><polygon points='52,24 58,12 58,44 52,56' fill='#b08d55' stroke='#333' stroke-width='2' stroke-linejoin='round'/><rect x='27' y='24' width='8' height='10' fill='#f1e3c4' stroke='#333' stroke-width='1'/>`,
  bug: `<g stroke='#333' stroke-width='2' stroke-linecap='round'><line x1='16' y1='28' x2='6' y2='22'/><line x1='14' y1='38' x2='4' y2='38'/><line x1='16' y1='48' x2='6' y2='54'/><line x1='48' y1='28' x2='58' y2='22'/><line x1='50' y1='38' x2='60' y2='38'/><line x1='48' y1='48' x2='58' y2='54'/><line x1='28' y1='10' x2='24' y2='3'/><line x1='36' y1='10' x2='40' y2='3'/></g><circle cx='32' cy='16' r='8' fill='#333'/><ellipse cx='32' cy='38' rx='18' ry='20' fill='#d9534f' stroke='#333' stroke-width='2'/><line x1='32' y1='18' x2='32' y2='58' stroke='#333' stroke-width='2'/><g fill='#333'><circle cx='24' cy='30' r='3.5'/><circle cx='40' cy='30' r='3.5'/><circle cx='22' cy='44' r='3.5'/><circle cx='42' cy='44' r='3.5'/></g>`,
  bun: `<path d='M8 36 Q8 12 32 12 Q56 12 56 36 Z' fill='#e0a458' stroke='#333' stroke-width='2'/><rect x='8' y='40' width='48' height='12' rx='6' fill='#e0a458' stroke='#333' stroke-width='2'/><g fill='#fff3d6'><ellipse cx='22' cy='24' rx='3' ry='1.5'/><ellipse cx='34' cy='19' rx='3' ry='1.5'/><ellipse cx='44' cy='27' rx='3' ry='1.5'/><ellipse cx='30' cy='29' rx='3' ry='1.5'/></g>`,
  bus: `<rect x='4' y='14' width='56' height='32' rx='7' fill='#f5b301' stroke='#333' stroke-width='2'/><g fill='#cfe9ff' stroke='#333' stroke-width='1.5'><rect x='9' y='20' width='10' height='11'/><rect x='22' y='20' width='10' height='11'/><rect x='35' y='20' width='10' height='11'/><rect x='48' y='20' width='8' height='11'/></g><line x1='4' y1='37' x2='60' y2='37' stroke='#333' stroke-width='2'/><circle cx='18' cy='48' r='7' fill='#333'/><circle cx='46' cy='48' r='7' fill='#333'/><circle cx='18' cy='48' r='2.5' fill='#bbb'/><circle cx='46' cy='48' r='2.5' fill='#bbb'/>`,
  cake: `<g fill='#f4c20d'><ellipse cx='20' cy='13' rx='2.5' ry='4'/><ellipse cx='32' cy='13' rx='2.5' ry='4'/><ellipse cx='44' cy='13' rx='2.5' ry='4'/></g><g fill='#5bc0de' stroke='#333' stroke-width='1.5'><rect x='18' y='17' width='4' height='12'/><rect x='30' y='17' width='4' height='12'/><rect x='42' y='17' width='4' height='12'/></g><rect x='9' y='29' width='46' height='25' rx='3' fill='#f7b6cf' stroke='#333' stroke-width='2'/><path d='M9 32 V30 Q9 29 12 29 H52 Q55 29 55 32 V36 Q49 44 43 36 Q37 44 31 36 Q25 44 19 36 Q14 44 9 36 Z' fill='#fff' stroke='#333' stroke-width='2'/><line x1='5' y1='55' x2='59' y2='55' stroke='#333' stroke-width='3' stroke-linecap='round'/>`,
  can: `<path d='M15 14 V54 A17 5 0 0 0 49 54 V14 Z' fill='#c9ccd1' stroke='#333' stroke-width='2'/><path d='M16 24 H48 V44 H16 Z' fill='#d9534f'/><circle cx='32' cy='34' r='6' fill='#fff' opacity='0.8'/><ellipse cx='32' cy='14' rx='17' ry='5' fill='#e6e8eb' stroke='#333' stroke-width='2'/>`,
  cane: `<path d='M24 57 V22 a10 10 0 0 1 20 0 V27' fill='none' stroke='#333' stroke-width='12' stroke-linecap='round'/><path d='M24 57 V22 a10 10 0 0 1 20 0 V27' fill='none' stroke='#fff' stroke-width='8' stroke-linecap='round'/><path d='M24 57 V22 a10 10 0 0 1 20 0 V27' fill='none' stroke='#d9534f' stroke-width='8' stroke-dasharray='5 7'/>`,
  cat: `<polygon points='13,26 15,6 30,18' fill='#f0ad4e' stroke='#333' stroke-width='2' stroke-linejoin='round'/><polygon points='51,26 49,6 34,18' fill='#f0ad4e' stroke='#333' stroke-width='2' stroke-linejoin='round'/><circle cx='32' cy='36' r='21' fill='#f0ad4e' stroke='#333' stroke-width='2'/><ellipse cx='24' cy='32' rx='3' ry='5' fill='#333'/><ellipse cx='40' cy='32' rx='3' ry='5' fill='#333'/><polygon points='29,40 35,40 32,44' fill='#e0566b' stroke='#333' stroke-width='1'/><path d='M32 44 Q28 50 24 46 M32 44 Q36 50 40 46' fill='none' stroke='#333' stroke-width='1.5'/><g stroke='#333' stroke-width='1.2'><line x1='20' y1='42' x2='6' y2='39'/><line x1='20' y1='45' x2='6' y2='47'/><line x1='44' y1='42' x2='58' y2='39'/><line x1='44' y1='45' x2='58' y2='47'/></g>`,
  clip: `<g transform='rotate(35 32 32)'><path d='M24 12 V46 a8 8 0 0 0 16 0 V20 a5.5 5.5 0 0 0 -11 0 V44 a3 3 0 0 0 6 0 V24' fill='none' stroke='#5b6b80' stroke-width='3.5' stroke-linecap='round'/></g>`,
  clock: `<circle cx='32' cy='32' r='25' fill='#fff' stroke='#333' stroke-width='3'/><g stroke='#333' stroke-width='2'><line x1='32' y1='10' x2='32' y2='15'/><line x1='32' y1='49' x2='32' y2='54'/><line x1='10' y1='32' x2='15' y2='32'/><line x1='49' y1='32' x2='54' y2='32'/></g><line x1='32' y1='32' x2='32' y2='17' stroke='#333' stroke-width='3' stroke-linecap='round'/><line x1='32' y1='32' x2='43' y2='38' stroke='#333' stroke-width='3' stroke-linecap='round'/><circle cx='32' cy='32' r='2.5' fill='#d9534f'/>`,
  coat: `<path d='M24 6 L32 14 L40 6 L52 12 L60 50 L51 52 L47 28 V60 H17 V28 L13 52 L4 50 L12 12 Z' fill='#2a6fdb' stroke='#333' stroke-width='2' stroke-linejoin='round'/><line x1='32' y1='14' x2='32' y2='60' stroke='#333' stroke-width='2'/><path d='M24 6 L28 20 L32 14 L36 20 L40 6' fill='#1b4fa0' stroke='#333' stroke-width='1.5' stroke-linejoin='round'/><g fill='#f4c20d' stroke='#333' stroke-width='1'><circle cx='36' cy='28' r='2'/><circle cx='36' cy='38' r='2'/><circle cx='36' cy='48' r='2'/></g><rect x='20' y='44' width='8' height='7' fill='none' stroke='#333' stroke-width='1.5'/>`,
  cone: `<polygon points='32,6 46,50 18,50' fill='#f57c00'/><polygon points='27.5,20 36.5,20 39.5,30 24.5,30' fill='#fff'/><polygon points='22,38 42,38 44.5,46 19.5,46' fill='#fff'/><polygon points='32,6 46,50 18,50' fill='none' stroke='#333' stroke-width='2' stroke-linejoin='round'/><rect x='8' y='50' width='48' height='7' rx='2' fill='#f57c00' stroke='#333' stroke-width='2'/>`,
  cup: `<path d='M14 16 H44 L41 54 H17 Z' fill='#5bc0de' stroke='#333' stroke-width='2' stroke-linejoin='round'/><path d='M44 24 Q58 24 57 34 Q56 44 42 44' fill='none' stroke='#333' stroke-width='4'/><ellipse cx='29' cy='16' rx='15' ry='4' fill='#bfe9f5' stroke='#333' stroke-width='2'/>`,
  duck: `<ellipse cx='28' cy='42' rx='21' ry='13' fill='#ffd54a' stroke='#333' stroke-width='2'/><circle cx='45' cy='22' r='11' fill='#ffd54a' stroke='#333' stroke-width='2'/><polygon points='54,19 63,24 54,28' fill='#f0932b' stroke='#333' stroke-width='1.5' stroke-linejoin='round'/><circle cx='47' cy='19' r='2' fill='#333'/><path d='M14 40 Q26 32 36 42 Q26 50 14 40 Z' fill='#f4b400' stroke='#333' stroke-width='1.5'/><path d='M2 58 q6 -5 12 0 t12 0 t12 0 t12 0 t12 0' fill='none' stroke='#5bc0de' stroke-width='2.5'/>`,
  frog: `<ellipse cx='13' cy='55' rx='10' ry='4' fill='#5cb85c' stroke='#333' stroke-width='2'/><ellipse cx='51' cy='55' rx='10' ry='4' fill='#5cb85c' stroke='#333' stroke-width='2'/><ellipse cx='32' cy='40' rx='23' ry='16' fill='#5cb85c' stroke='#333' stroke-width='2'/><circle cx='20' cy='22' r='9' fill='#5cb85c' stroke='#333' stroke-width='2'/><circle cx='44' cy='22' r='9' fill='#5cb85c' stroke='#333' stroke-width='2'/><circle cx='20' cy='21' r='4' fill='#fff' stroke='#333' stroke-width='1'/><circle cx='44' cy='21' r='4' fill='#fff' stroke='#333' stroke-width='1'/><circle cx='20' cy='21' r='2' fill='#333'/><circle cx='44' cy='21' r='2' fill='#333'/><path d='M16 42 Q32 54 48 42' fill='none' stroke='#333' stroke-width='2' stroke-linecap='round'/>`,
  lamp: `<rect x='30' y='30' width='4' height='22' fill='#777'/><polygon points='21,8 43,8 52,32 12,32' fill='#f4c20d' stroke='#333' stroke-width='2' stroke-linejoin='round'/><ellipse cx='32' cy='54' rx='14' ry='4' fill='#777' stroke='#333' stroke-width='2'/>`,
  leaf: `<path d='M32 6 C54 16 54 42 32 54 C10 42 10 16 32 6 Z' fill='#4caf50' stroke='#333' stroke-width='2'/><line x1='32' y1='10' x2='32' y2='61' stroke='#1b5e20' stroke-width='2'/><g stroke='#1b5e20' stroke-width='1.5'><line x1='32' y1='22' x2='22' y2='16'/><line x1='32' y1='22' x2='42' y2='16'/><line x1='32' y1='32' x2='19' y2='26'/><line x1='32' y1='32' x2='45' y2='26'/><line x1='32' y1='42' x2='22' y2='37'/><line x1='32' y1='42' x2='42' y2='37'/></g>`,
  leg: `<path d='M22 14 H43 L41 32 Q42 42 37 50 L52 53 Q57 54 56 58 H26 Q25 52 27 48 Q22 40 24 32 Z' fill='#c68642' stroke='#333' stroke-width='2' stroke-linejoin='round'/><path d='M19 4 H46 L44 18 H21 Z' fill='#2a6fdb' stroke='#333' stroke-width='2' stroke-linejoin='round'/><path d='M28 33 q4 3 8 0' fill='none' stroke='#8d5a2b' stroke-width='1.5' stroke-linecap='round'/><path d='M47 54.5 v3 M51 55 v3' fill='none' stroke='#8d5a2b' stroke-width='1.2' stroke-linecap='round'/>`,
  lip: `<path d='M6 32 Q18 16 32 26 Q46 16 58 32 Q46 52 32 52 Q18 52 6 32 Z' fill='#e0566b' stroke='#333' stroke-width='2' stroke-linejoin='round'/><path d='M6 32 Q32 40 58 32' fill='none' stroke='#333' stroke-width='2'/>`,
  loaf: `<path d='M6 32 Q6 14 20 14 H44 Q58 14 58 32 V52 H6 Z' fill='#d9a05b' stroke='#333' stroke-width='2' stroke-linejoin='round'/><g stroke='#f6dfb5' stroke-width='3' stroke-linecap='round'><line x1='18' y1='20' x2='24' y2='30'/><line x1='29' y1='20' x2='35' y2='30'/><line x1='40' y1='20' x2='46' y2='30'/></g>`,
  lock: LOCK_PIC,
  locks: `<g transform='translate(-2,14) scale(0.56)'>${LOCK_PIC}</g><g transform='translate(30,14) scale(0.56)'>${LOCK_PIC}</g>`,
  nail: `<g transform='rotate(25 32 32)'><rect x='21' y='6' width='22' height='6' rx='2' fill='#9aa3ad' stroke='#333' stroke-width='2'/><polygon points='28.5,12 35.5,12 32,58' fill='#c9ccd1' stroke='#333' stroke-width='2' stroke-linejoin='round'/></g>`,
  nest: `<g fill='#e8f6ff' stroke='#333' stroke-width='2'><ellipse cx='22' cy='28' rx='7' ry='9'/><ellipse cx='34' cy='26' rx='7' ry='9'/><ellipse cx='45' cy='29' rx='7' ry='9'/></g><path d='M5 32 Q32 44 59 32 Q54 58 32 58 Q10 58 5 32 Z' fill='#a9713a' stroke='#333' stroke-width='2' stroke-linejoin='round'/><g stroke='#6b4423' stroke-width='1.5' fill='none'><path d='M10 40 Q30 50 54 40'/><path d='M14 48 Q32 56 50 48'/><path d='M20 36 L30 54 M44 36 L36 54'/></g>`,
  net: `<line x1='36' y1='34' x2='58' y2='60' stroke='#333' stroke-width='6' stroke-linecap='round'/><line x1='36' y1='34' x2='58' y2='60' stroke='#8a5a2b' stroke-width='3' stroke-linecap='round'/><path d='M8 20 Q10 48 24 52 Q38 48 40 20 Z' fill='#eef7ff' stroke='#333' stroke-width='1.5'/><g stroke='#7f8c9a' stroke-width='1' fill='none'><path d='M14 22 Q16 42 24 50'/><path d='M24 22 V50'/><path d='M34 22 Q32 42 24 50'/><path d='M9 30 H39'/><path d='M12 40 H36'/></g><ellipse cx='24' cy='20' rx='16' ry='6' fill='#fff' stroke='#333' stroke-width='3'/>`,
  nut: `<path d='M32 8 C52 18 54 44 32 58 C10 44 12 18 32 8 Z' fill='#a9713a' stroke='#333' stroke-width='2'/><path d='M22 50 Q32 44 42 50 Q38 56 32 58 Q26 56 22 50 Z' fill='#e2c9a0' stroke='#333' stroke-width='1.5'/><path d='M26 18 Q22 28 24 38' fill='none' stroke='#c9925a' stroke-width='2' stroke-linecap='round'/>`,
  pan: `<rect x='38' y='30' width='24' height='8' rx='4' fill='#333'/><circle cx='24' cy='34' r='20' fill='#555' stroke='#333' stroke-width='2'/><circle cx='24' cy='34' r='14' fill='#8a8f96'/>`,
  pen: `<g transform='rotate(40 32 32)'><rect x='27' y='4' width='10' height='42' rx='2' fill='#2a6fdb' stroke='#333' stroke-width='2'/><rect x='27' y='4' width='10' height='9' rx='2' fill='#1b4fa0' stroke='#333' stroke-width='2'/><rect x='37' y='6' width='3' height='16' fill='#1b4fa0' stroke='#333' stroke-width='1'/><polygon points='27,46 37,46 32,58' fill='#d8dde3' stroke='#333' stroke-width='2' stroke-linejoin='round'/><polygon points='30.5,54 33.5,54 32,58' fill='#333'/></g><path d='M4 59 q4 -7 8 0 t8 0' fill='none' stroke='#2a6fdb' stroke-width='2' stroke-linecap='round'/>`,
  pig: `<polygon points='12,22 14,6 28,16' fill='#f08fb0' stroke='#333' stroke-width='2' stroke-linejoin='round'/><polygon points='52,22 50,6 36,16' fill='#f08fb0' stroke='#333' stroke-width='2' stroke-linejoin='round'/><circle cx='32' cy='36' r='22' fill='#f7b6cf' stroke='#333' stroke-width='2'/><circle cx='23' cy='29' r='2.6' fill='#333'/><circle cx='41' cy='29' r='2.6' fill='#333'/><ellipse cx='32' cy='42' rx='11' ry='8' fill='#f08fb0' stroke='#333' stroke-width='2'/><ellipse cx='28' cy='42' rx='2' ry='3' fill='#333'/><ellipse cx='36' cy='42' rx='2' ry='3' fill='#333'/><path d='M26 53 Q32 57 38 53' fill='none' stroke='#333' stroke-width='1.5' stroke-linecap='round'/>`,
  plane: `<polygon points='27,30 39,30 30,8 22,8' fill='#5bc0de' stroke='#333' stroke-width='2' stroke-linejoin='round'/><polygon points='27,34 39,34 30,56 22,56' fill='#5bc0de' stroke='#333' stroke-width='2' stroke-linejoin='round'/><polygon points='8,30 4,18 13,22 16,30' fill='#5bc0de' stroke='#333' stroke-width='2' stroke-linejoin='round'/><path d='M8 32 Q8 26 16 26 H46 Q60 27 60 32 Q60 37 46 38 H16 Q8 38 8 32 Z' fill='#eef2f6' stroke='#333' stroke-width='2'/><g fill='#333'><circle cx='24' cy='32' r='1.6'/><circle cx='31' cy='32' r='1.6'/><circle cx='38' cy='32' r='1.6'/><circle cx='45' cy='32' r='1.6'/></g><path d='M50 28.5 Q56 29 58 32 H50 Z' fill='#cfe9ff' stroke='#333' stroke-width='1'/>`,
  plant: `<line x1='32' y1='42' x2='32' y2='14' stroke='#2e7d32' stroke-width='3'/><ellipse cx='22' cy='26' rx='10' ry='5' fill='#4caf50' stroke='#333' stroke-width='1.5' transform='rotate(25 22 26)'/><ellipse cx='42' cy='20' rx='10' ry='5' fill='#4caf50' stroke='#333' stroke-width='1.5' transform='rotate(-25 42 20)'/><ellipse cx='32' cy='11' rx='5' ry='8' fill='#4caf50' stroke='#333' stroke-width='1.5'/><polygon points='18,40 46,40 42,58 22,58' fill='#c1693c' stroke='#333' stroke-width='2' stroke-linejoin='round'/><rect x='16' y='36' width='32' height='6' rx='2' fill='#d27d4e' stroke='#333' stroke-width='2'/>`,
  plug: `<rect x='24' y='6' width='5' height='16' fill='#d4af37' stroke='#333' stroke-width='1.5'/><rect x='35' y='6' width='5' height='16' fill='#d4af37' stroke='#333' stroke-width='1.5'/><rect x='17' y='20' width='30' height='22' rx='6' fill='#555' stroke='#333' stroke-width='2'/><path d='M32 42 V50 Q32 58 42 58 H62' fill='none' stroke='#333' stroke-width='4' stroke-linecap='round'/>`,
  plum: `<path d='M33 16 q1 -8 8 -11' fill='none' stroke='#5a3a22' stroke-width='3' stroke-linecap='round'/><ellipse cx='48' cy='9' rx='8' ry='4' fill='#4caf50' stroke='#333' stroke-width='1.5' transform='rotate(-15 48 9)'/><ellipse cx='32' cy='37' rx='20' ry='21' fill='#7b3fa0' stroke='#333' stroke-width='2'/><path d='M32 17 Q26 37 32 57' fill='none' stroke='#5c2d7a' stroke-width='2'/><ellipse cx='22' cy='28' rx='4' ry='6' fill='#fff' opacity='0.35'/>`,
  road: `<rect x='2' y='2' width='60' height='60' rx='6' fill='#bfe3a3'/><polygon points='24,4 40,4 60,60 4,60' fill='#6b6f76' stroke='#333' stroke-width='2' stroke-linejoin='round'/><line x1='32' y1='7' x2='32' y2='58' stroke='#fff' stroke-width='3' stroke-dasharray='8 7'/>`,
  rod: `<line x1='8' y1='58' x2='50' y2='8' stroke='#333' stroke-width='5' stroke-linecap='round'/><line x1='8' y1='58' x2='50' y2='8' stroke='#8a5a2b' stroke-width='2.5' stroke-linecap='round'/><circle cx='17' cy='48' r='5' fill='#c9ccd1' stroke='#333' stroke-width='2'/><path d='M50 8 V40' fill='none' stroke='#333' stroke-width='1.2'/><path d='M50 40 q0 6 -4 6' fill='none' stroke='#333' stroke-width='1.5'/><ellipse cx='50' cy='53' rx='8' ry='4.5' fill='#5bc0de' stroke='#333' stroke-width='1.5'/><polygon points='58,53 63,49 63,57' fill='#5bc0de' stroke='#333' stroke-width='1.5' stroke-linejoin='round'/><circle cx='46' cy='52' r='1' fill='#333'/>`,
  rope: `<ellipse cx='30' cy='34' rx='22' ry='14' fill='none' stroke='#333' stroke-width='9'/><ellipse cx='30' cy='34' rx='22' ry='14' fill='none' stroke='#d2b48c' stroke-width='6'/><ellipse cx='30' cy='34' rx='22' ry='14' fill='none' stroke='#a07f4f' stroke-width='6' stroke-dasharray='3 5'/><ellipse cx='30' cy='32' rx='11' ry='6' fill='none' stroke='#333' stroke-width='9'/><ellipse cx='30' cy='32' rx='11' ry='6' fill='none' stroke='#d2b48c' stroke-width='6'/><ellipse cx='30' cy='32' rx='11' ry='6' fill='none' stroke='#a07f4f' stroke-width='6' stroke-dasharray='3 5'/><path d='M50 42 Q60 48 56 60' fill='none' stroke='#333' stroke-width='9' stroke-linecap='round'/><path d='M50 42 Q60 48 56 60' fill='none' stroke='#d2b48c' stroke-width='6' stroke-linecap='round'/><path d='M50 42 Q60 48 56 60' fill='none' stroke='#a07f4f' stroke-width='6' stroke-dasharray='3 5'/>`,
  sail: `<path d='M8 46 H56 L48 58 H16 Z' fill='#8a5a2b' stroke='#333' stroke-width='2' stroke-linejoin='round'/><line x1='30' y1='6' x2='30' y2='46' stroke='#333' stroke-width='3'/><polygon points='33,8 33,42 56,42' fill='#d9534f' stroke='#333' stroke-width='2' stroke-linejoin='round'/><polygon points='27,16 27,42 10,42' fill='#fdf3c0' stroke='#333' stroke-width='2' stroke-linejoin='round'/>`,
  sled: `<path d='M2 59 Q32 53 62 59' fill='none' stroke='#9fd3e6' stroke-width='2'/><path d='M8 50 H48 Q58 50 57 38' fill='none' stroke='#555' stroke-width='3.5' stroke-linecap='round'/><line x1='16' y1='40' x2='16' y2='50' stroke='#555' stroke-width='3'/><line x1='40' y1='40' x2='40' y2='50' stroke='#555' stroke-width='3'/><rect x='8' y='32' width='40' height='8' rx='2' fill='#d9534f' stroke='#333' stroke-width='2'/><path d='M48 36 Q56 30 57 38' fill='none' stroke='#8a5a2b' stroke-width='1.5'/>`,
  slide: `<line x1='12' y1='58' x2='18' y2='12' stroke='#555' stroke-width='3' stroke-linecap='round'/><line x1='24' y1='58' x2='24' y2='12' stroke='#555' stroke-width='3' stroke-linecap='round'/><g stroke='#555' stroke-width='2'><line x1='14' y1='46' x2='24' y2='46'/><line x1='15' y1='36' x2='24' y2='36'/><line x1='16.5' y1='26' x2='24' y2='26'/></g><path d='M20 14 H30 Q44 18 54 52 H60' fill='none' stroke='#333' stroke-width='10' stroke-linecap='round' stroke-linejoin='round'/><path d='M20 14 H30 Q44 18 54 52 H60' fill='none' stroke='#d9534f' stroke-width='6' stroke-linecap='round' stroke-linejoin='round'/>`,
  smile: `<circle cx='32' cy='32' r='25' fill='#ffd54a' stroke='#333' stroke-width='2'/><circle cx='23' cy='25' r='3' fill='#333'/><circle cx='41' cy='25' r='3' fill='#333'/><path d='M17 36 Q32 54 47 36' fill='none' stroke='#c0392b' stroke-width='4' stroke-linecap='round'/>`,
  snail: `<path d='M6 50 Q4 42 12 40 H44 Q58 42 58 50 Q58 54 52 54 H12 Q6 54 6 50 Z' fill='#c8d98a' stroke='#333' stroke-width='2'/><g stroke='#333' stroke-width='2' stroke-linecap='round'><line x1='10' y1='41' x2='6' y2='28'/><line x1='15' y1='40' x2='16' y2='27'/></g><circle cx='6' cy='27' r='2' fill='#333'/><circle cx='16' cy='26' r='2' fill='#333'/><circle cx='38' cy='30' r='17' fill='#e0a458' stroke='#333' stroke-width='2'/><path d='M38 19 a11 11 0 1 1 -11 11 a7 7 0 1 1 7 7 a4 4 0 1 1 4 -4' fill='none' stroke='#8a5a2b' stroke-width='2'/>`,
  sock: `<path d='M22 6 H40 V32 Q56 40 56 50 Q56 58 46 58 H30 Q22 58 22 48 Z' fill='#5bc0de' stroke='#333' stroke-width='2' stroke-linejoin='round'/><rect x='22' y='6' width='18' height='9' fill='#fff' stroke='#333' stroke-width='2'/><path d='M22 44 Q28 48 26 56' fill='none' stroke='#2a8fb0' stroke-width='2'/>`,
  stamp: `<circle cx='32' cy='11' r='8' fill='#8a5a2b' stroke='#333' stroke-width='2'/><rect x='28' y='17' width='8' height='12' fill='#8a5a2b' stroke='#333' stroke-width='2'/><rect x='14' y='28' width='36' height='10' rx='2' fill='#5a3a22' stroke='#333' stroke-width='2'/><rect x='16' y='38' width='32' height='4' fill='#c0392b' stroke='#333' stroke-width='1'/><polygon points='12,46 52,46 58,63 6,63' fill='#fff' stroke='#333' stroke-width='1.5' stroke-linejoin='round'/><g transform='translate(32 54.8) scale(0.72) translate(-32 -54.8)'><polygon points='32,46 34.4,52.4 41,52.6 35.8,56.8 37.6,63 32,59.4 26.4,63 28.2,56.8 23,52.6 29.6,52.4' fill='#c0392b'/></g>`,
  stump: `<path d='M14 28 V50 Q10 54 6 56 H58 Q54 54 50 50 V28 Z' fill='#8a5a2b' stroke='#333' stroke-width='2' stroke-linejoin='round'/><ellipse cx='32' cy='28' rx='18' ry='8' fill='#e2c9a0' stroke='#333' stroke-width='2'/><ellipse cx='32' cy='28' rx='11' ry='4.5' fill='none' stroke='#a9713a' stroke-width='1.5'/><ellipse cx='32' cy='28' rx='5' ry='2' fill='none' stroke='#a9713a' stroke-width='1.5'/><g stroke='#4caf50' stroke-width='2' stroke-linecap='round'><line x1='8' y1='60' x2='6' y2='53'/><line x1='12' y1='60' x2='13' y2='54'/><line x1='54' y1='60' x2='56' y2='53'/></g>`,
  ten: `<rect x='7' y='12' width='50' height='40' rx='6' fill='#fff' stroke='#333' stroke-width='2'/><text x='32' y='43' font-size='30' font-weight='bold' text-anchor='middle' fill='#1d4e79'>10</text>`,
  tent: `<polygon points='32,8 60,54 4,54' fill='#f0ad4e' stroke='#333' stroke-width='2' stroke-linejoin='round'/><polygon points='32,24 43,54 21,54' fill='#7a4a1e' stroke='#333' stroke-width='1.5' stroke-linejoin='round'/><line x1='2' y1='55' x2='62' y2='55' stroke='#4caf50' stroke-width='3'/>`,
  track: `<polygon points='20,4 44,4 62,60 2,60' fill='#d9d2c5'/><g stroke='#8a5a2b' stroke-width='5'><line x1='4' y1='52' x2='60' y2='52'/><line x1='9' y1='39' x2='55' y2='39'/><line x1='14' y1='27' x2='50' y2='27'/><line x1='18' y1='16' x2='46' y2='16'/><line x1='21' y1='8' x2='43' y2='8'/></g><line x1='14' y1='60' x2='27' y2='4' stroke='#444' stroke-width='3.5'/><line x1='50' y1='60' x2='37' y2='4' stroke='#444' stroke-width='3.5'/>`,
  truck: `<rect x='3' y='16' width='36' height='28' fill='#d9534f' stroke='#333' stroke-width='2'/><path d='M39 24 H51 L60 35 V44 H39 Z' fill='#5bc0de' stroke='#333' stroke-width='2' stroke-linejoin='round'/><polygon points='43,27 50,27 56,35 43,35' fill='#eaf6ff' stroke='#333' stroke-width='1.5' stroke-linejoin='round'/><circle cx='15' cy='47' r='7' fill='#333'/><circle cx='47' cy='47' r='7' fill='#333'/><circle cx='15' cy='47' r='2.5' fill='#bbb'/><circle cx='47' cy='47' r='2.5' fill='#bbb'/>`,
  vest: `<path d='M20 8 H28 L32 22 L36 8 H44 Q44 22 52 28 V58 H12 V28 Q20 22 20 8 Z' fill='#2e9e4f' stroke='#333' stroke-width='2' stroke-linejoin='round'/><line x1='32' y1='22' x2='32' y2='58' stroke='#333' stroke-width='1.5'/><g fill='#f4c20d' stroke='#333' stroke-width='1'><circle cx='36' cy='32' r='2'/><circle cx='36' cy='41' r='2'/><circle cx='36' cy='50' r='2'/></g>`,
} as const;

type PicName = keyof typeof PIC;

/** What each picture shows, for alt text (meanings may be named; the printed target never is). */
const PIC_ALT: Record<PicName, string> = {
  ant: "an ant",
  bag: "a bag",
  bean: "three beans",
  bed: "a bed",
  bell: "a bell",
  belt: "a belt",
  blocks: "a stack of toy blocks",
  bone: "a bone",
  box: "a cardboard box",
  bug: "a ladybug",
  bun: "a bread bun",
  bus: "a bus",
  cake: "a cake with candles",
  can: "a tin can",
  cane: "a candy cane",
  cat: "a cat's face",
  clip: "a paper clip",
  clock: "a clock",
  coat: "a coat",
  cone: "an orange road cone",
  cup: "a cup",
  duck: "a duck",
  frog: "a frog",
  lamp: "a lamp",
  leaf: "a leaf",
  leg: "a leg",
  lip: "a pair of lips",
  loaf: "a loaf of bread",
  lock: "a padlock",
  locks: "two padlocks",
  nail: "a nail",
  nest: "a bird's nest with eggs",
  net: "a net on a handle",
  nut: "a nut",
  pan: "a frying pan",
  pen: "a pen",
  pig: "a pig's face",
  plane: "a plane",
  plant: "a plant in a pot",
  plug: "an electric plug",
  plum: "a plum",
  road: "a road",
  rod: "a fishing rod",
  rope: "a coil of rope",
  sail: "a boat with a red sail",
  sled: "a sled",
  slide: "a playground slide",
  smile: "a smiling face",
  snail: "a snail",
  sock: "a sock",
  stamp: "a rubber stamp printing a red star on paper",
  stump: "a tree stump",
  ten: "the number 10",
  tent: "a tent",
  track: "a train track",
  truck: "a truck",
  vest: "a vest",
};

// ───────────────────────────── card builders ─────────────────────────────

const FRAME = "fill='#fffdf5' stroke='#c8a05c' stroke-width='2'";
const CARD = "fill='#fff' stroke='#1d4e79' stroke-width='3'";
const CAR_COLORS = ["#d9534f", "#f0ad4e", "#5cb85c", "#5bc0de"] as const;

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

const arrow = (x1: number, y: number, x2: number): string =>
  `<line x1='${x1}' y1='${y}' x2='${x2 - 8}' y2='${y}' stroke='#333' stroke-width='3'/><polygon points='${x2 - 8},${y - 6} ${x2},${y} ${x2 - 8},${y + 6}' fill='#333'/>`;

const taggedCard = (x: number, word: string, tag: string): string =>
  `${badge(x + 50, 20, tag)}<rect x='${x}' y='36' width='100' height='64' rx='8' ${CARD}/><text x='${x + 50}' y='79' font-size='30' text-anchor='middle' fill='#111'>${word}</text>`;

const spell = (word: string): string => [...word].join(", ");
const LETTER_TAGS = ["A", "B", "C", "D", "E"] as const;
const NUMBER_TAGS = ["1", "2", "3", "4", "5"] as const;

/** Three numbered pictures and no print (oral blending). */
function pictureRow(id: string, pics: readonly [PicName, PicName, PicName]): Asset {
  return {
    id,
    kind: "inline_svg",
    src: sheet(280, 112, pics.map((p, i) => pictureTile(8 + i * 88, p, NUMBER_TAGS[i])).join("")),
    alt: `Three numbered pictures: 1 ${PIC_ALT[pics[0]]}, 2 ${PIC_ALT[pics[1]]}, 3 ${PIC_ALT[pics[2]]}.`,
  };
}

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

/** One picture, then lettered word cards to choose from. */
function pictureAndCards(id: string, pic: PicName, words: readonly string[]): Asset {
  return {
    id,
    kind: "inline_svg",
    src: sheet(108 + words.length * 108, 112, pictureTile(8, pic) + words.map((w, i) => taggedCard(108 + i * 108, w, LETTER_TAGS[i])).join("")),
    alt: `A picture of ${PIC_ALT[pic]} next to ${words.length} word cards. ${words.map((w, i) => `Card ${LETTER_TAGS[i]} shows the letters ${spell(w)}.`).join(" ")}`,
  };
}

/** A numbered list of words to read aloud to an adult. */
function wordList(id: string, words: readonly string[]): Asset {
  return {
    id,
    kind: "inline_svg",
    src: sheet(8 + words.length * 108, 112, words.map((w, i) => taggedCard(8 + i * 108, w, NUMBER_TAGS[i])).join("")),
    alt: `A card with ${words.length} numbered words to read. ${words.map((w, i) => `Word ${NUMBER_TAGS[i]} has the letters ${spell(w)}.`).join(" ")}`,
  };
}

/**
 * A reading card in large print, split into pages of up to three rows (the
 * title is the first row of page 1). One alt text is given per page: a page
 * the learner must read is described without its words, so that a screen
 * reader does not read the target text aloud.
 */
function textPages(idBase: string, title: string, lines: readonly string[], alts: readonly string[], extraOnPage1 = ""): Asset[] {
  const rows = [title, ...lines];
  const pages: string[][] = [];
  for (let i = 0; i < rows.length; i += 3) pages.push(rows.slice(i, i + 3));
  if (alts.length !== pages.length) throw new Error(`${idBase}: ${pages.length} pages need ${pages.length} alt texts, got ${alts.length}`);
  return pages.map((pageRows, p) => {
    const h = 32 + 30 * (pageRows.length - 1) + 14;
    const body =
      `<rect x='4' y='4' width='432' height='${h - 8}' rx='10' ${FRAME}/>` +
      pageRows.map((t, i) => `<text x='18' y='${32 + 30 * i}' font-size='24'${p === 0 && i === 0 ? " font-weight='bold' fill='#1d4e79'" : " fill='#111'"}>${t}</text>`).join("") +
      (pages.length > 1 ? badge(418, 20, String(p + 1)) : "") +
      (p === 0 ? extraOnPage1 : "");
    return { id: pages.length > 1 ? `${idBase}-${p + 1}` : idBase, kind: "inline_svg" as const, src: sheet(440, h, body), alt: alts[p]! };
  });
}

/** Alt text for a page the learner must read: what it is, never what it says. */
const unread = (kind: string, page: number, rows: string): string =>
  `Page ${page} of 2 of a ${kind} card: ${rows} of print for the learner to read. The words are not given here so that they are not read aloud.`;

// ───────────────────────────── teaching diagrams ─────────────────────────────

const car = (x: number, fill: string): string =>
  `<rect x='${x}' y='34' width='60' height='38' rx='6' fill='${fill}' stroke='#333' stroke-width='2'/><circle cx='${x + 30}' cy='53' r='9' fill='#fff' stroke='#333' stroke-width='2'/><circle cx='${x + 14}' cy='78' r='7' fill='#333'/><circle cx='${x + 46}' cy='78' r='7' fill='#333'/>`;

const TRAIN_FROG_SVG = sheet(
  430,
  112,
  `<line x1='4' y1='86' x2='300' y2='86' stroke='#777' stroke-width='3'/>` +
    CAR_COLORS.map((c, i) => (i < 3 ? `<line x1='${70 + i * 76}' y1='60' x2='${86 + i * 76}' y2='60' stroke='#333' stroke-width='4'/>` : "") + car(10 + i * 76, c)).join("") +
    arrow(304, 56, 334) +
    pictureTile(338, "frog"),
);

const buildUpPanel = (x0: number, step: number): string => {
  let x = x0 + 16;
  let out = `${badge(x0 + 50, 14, String(step))}<rect x='${x0}' y='30' width='100' height='64' rx='8' ${FRAME}/>`;
  for (let i = 0; i < 4; i++) {
    out += `<circle cx='${x}' cy='62' r='8' fill='${CAR_COLORS[i]}' stroke='#333' stroke-width='2'/>`;
    x += i + 1 < step ? 16 : 24;
  }
  return out;
};
const BUILD_UP_SVG = sheet(430, 104, [1, 2, 3, 4].map((step) => buildUpPanel(6 + (step - 1) * 106, step)).join(""));

const soundDots = (x0: number, y: number, count: number, step: number): string =>
  Array.from({ length: count }, (_, i) => `<circle cx='${x0 + i * step}' cy='${y}' r='4' fill='#d9534f'/>`).join("");

const SOUND_OUT_SVG = sheet(
  430,
  112,
  `<rect x='8' y='8' width='150' height='96' rx='10' ${CARD}/>${spelled(47, 60, "pig", 40, 36)}${soundDots(47, 74, 3, 36)}${arrow(30, 90, 138)}` +
    `<rect x='166' y='8' width='164' height='96' rx='10' ${CARD}/>${spelled(194, 60, "frog", 40, 36)}${soundDots(194, 74, 4, 36)}${arrow(178, 90, 320)}` +
    pictureTile(338, "frog"),
);

const uncoverPanel = (x0: number, shown: number): string => {
  const hidden = shown < 4 ? `<rect x='${x0 + 10 + shown * 20}' y='36' width='${86 - shown * 20}' height='52' rx='4' fill='#b0b7c3' stroke='#333' stroke-width='1.5'/>` : "";
  return `${badge(x0 + 50, 14, String(shown))}<rect x='${x0}' y='30' width='100' height='64' rx='8' ${CARD}/>${spelled(x0 + 20, 72, "step".slice(0, shown), 30, 20)}${hidden}`;
};
const UNCOVER_SVG = sheet(430, 104, [1, 2, 3, 4].map((shown) => uncoverPanel(6 + (shown - 1) * 106, shown)).join(""));

const CAN_CANE_SVG = sheet(
  430,
  112,
  pictureTile(8, "can") +
    `<rect x='98' y='24' width='92' height='64' rx='8' ${CARD}/>${spelled(122, 68, "can", 36, 22)}` +
    arrow(196, 56, 224) +
    `<rect x='230' y='24' width='104' height='64' rx='8' ${CARD}/>${spelled(250, 68, "can", 36, 22)}<text x='316' y='68' font-size='36' font-weight='bold' text-anchor='middle' fill='#c0392b'>e</text>` +
    `<path d='M316 38 Q294 6 275 34' fill='none' stroke='#c0392b' stroke-width='2.5'/><polygon points='270,28 282,31 274,39' fill='#c0392b'/>` +
    pictureTile(338, "cane"),
);

const teamCard = (x: number, word: string, teamStart: number): string => {
  const first = x + 67 - ((word.length - 1) * 20) / 2;
  return (
    `<rect x='${x}' y='20' width='134' height='72' rx='10' ${CARD}/>` +
    `<rect x='${first + teamStart * 20 - 11}' y='34' width='42' height='46' rx='8' fill='#ffe58a' stroke='#c0392b' stroke-width='2'/>` +
    spelled(first, 70, word, 36, 20)
  );
};
const VOWEL_TEAMS_SVG = sheet(430, 112, teamCard(8, "train", 2) + teamCard(148, "seat", 1) + teamCard(288, "toast", 1));

const E_NOTE_SVG = sheet(
  430,
  112,
  `<rect x='8' y='16' width='196' height='84' rx='10' ${FRAME}/>${spelled(44, 72, "hid", 36, 24)}` +
    `<rect x='110' y='42' width='40' height='42' fill='#ffe58a' stroke='#333' stroke-width='2'/><text x='130' y='72' font-size='36' font-weight='bold' text-anchor='middle' fill='#c0392b'>e</text>` +
    `<path d='M130 40 Q100 10 72 38' fill='none' stroke='#c0392b' stroke-width='2.5'/><polygon points='66,33 78,35 71,44' fill='#c0392b'/>` +
    `<rect x='226' y='16' width='196' height='84' rx='10' ${FRAME}/><text x='262' y='72' font-size='36' text-anchor='middle' fill='#111'>s</text>` +
    `<rect x='282' y='42' width='62' height='42' fill='#ffe58a' stroke='#333' stroke-width='2'/><text x='313' y='72' font-size='36' font-weight='bold' text-anchor='middle' fill='#c0392b'>oa</text>` +
    `<text x='366' y='72' font-size='36' text-anchor='middle' fill='#111'>p</text>`,
);

/** A line marker drawn under the first line of a reading card. */
const LINE_MARKER = `<rect x='12' y='66' width='396' height='4' rx='2' fill='#e0a458' stroke='#8a5a2b' stroke-width='1'/>`;

// ───────────────────────────── shared wording ─────────────────────────────

/** Supports that keep the measured skill intact; quoted on the variants that need them. */
const S = {
  soundsApart: "an adult or the device voice says the sounds one at a time, about a second apart, and may repeat them the same way",
  noWholeWord: "no one says the whole word or pushes sounds together before the learner answers; if that happens the step is a shared model, not the learner's own blending",
  picturesNamed: "the three pictures are named aloud before the sounds are given",
  touchPicture: "touching, pointing to or looking at a picture is the answer; no spoken answer is needed",
  cardNotRead: "no one reads the word card aloud or says its sounds for the learner; if that happens the step is a shared model, not the learner's own reading",
  picturesMayBeNamed: "an adult may name the pictures aloud, because pictures are meanings, not the printed word",
  touchCard: "touching, pointing to or looking at a card is the answer; no spoken answer is needed",
  storyNotRead: "the story card is not read aloud to the learner; if it is, the step is shared reading, not the learner's own reading",
  questionReadAloud: "the question and the answer choices are read aloud as often as the learner asks",
  ownPace: "the learner reads at their own speed, aloud or silently, with no timer",
  hintRepeated: "the one hint in the prompt may be repeated; no other hint is given",
} as const;

/** Practice supports that would change what a scored step measures (recorded as helped). */
const BLEND_TAGS = ["support-changes-construct:saying-the-whole-word", "support-changes-construct:blending-the-sounds-for-the-learner"];
const DECODE_TAGS = ["construct:decoding", "support-changes-construct:reading-the-word-card-aloud", "support-changes-construct:sounding-out-or-blending-for-the-learner"];
const TEXT_TAGS = ["support-changes-construct:reading-the-story-card-aloud-to-the-learner"];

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

const INDEPENDENCE_BLEND = independence(
  "After the sounds were given, someone said the whole word, stretched it, or pushed two or more of the sounds together before the learner chose. Naming the three pictures beforehand is not help.",
  "The learner chose after one reminder to count the sounds or to start with the first sound; the sounds were only ever said one at a time.",
  "The learner chose after hearing the separate sounds, once or repeated the same way, with nothing else said.",
);
const INDEPENDENCE_WORD = independence(
  "Someone read the word aloud, said its sounds, or blended any of it for the learner before the learner chose.",
  "The learner chose after one reminder to touch under each letter; no sound and no part of the word was said for them.",
  "The learner read the card and chose with no reminder; naming the pictures aloud beforehand does not count as help.",
);
const INDEPENDENCE_ALOUD = independence(
  "Someone read one or more of the words aloud, said any of their sounds, or finished a word the learner had started.",
  "The learner read the words after one reminder to touch under each letter; no sound and no word was said for them.",
  "The learner read every word with no reminder and no word or sound said for them.",
);
const INDEPENDENCE_TEXT = independence(
  "Someone read all or part of the story card aloud to the learner, told the learner a word on it, or sounded a word out for them.",
  "The learner read the card after one reminder to read every line or to look back at the card; no word on the card was read for them.",
  "The learner read the card with no reminder and no word read for them; having the question and choices read aloud does not count as help.",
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
  twoPicturesNamed: "the two pictures offered are named aloud before the sounds are given",
  twoPictures: "only the two pictures named in the prompt can be chosen; any other picture stays on the sheet and is not an answer",
  twoCards: "only the two cards named in the prompt can be chosen; any other card stays on the sheet and is not an answer",
  pictureNamed: "an adult may say the picture's name aloud, because the picture is a meaning, not the printed word",
  ay: "/ay/ is the long a sound, as at the end of 'day'",
  touchAnswer: "touching, pointing to, looking at or switch-selecting an answer is the response; no spoken answer is needed",
} as const;

/** What a NON_VERBAL answer can and cannot show (the variants' evidence claims). */
const NV_NOTE = {
  model:
    "A modeled step to follow by touch, gaze, a switch or the hands. No response is scored, and following the model does not show the skill on the learner's own.",
  tryStep:
    "A modeled routine with one try for the learner, done by hand, touch or gaze. The try is observed, not scored: it shows taking part in the routine, not the skill on the learner's own.",
  pattern:
    "Choosing the picture for a printed word with a silent e or a vowel team shows the learner read the pattern silently and recognized the word. It is not oral reading or spelling, and one choice between two can be a guess.",
} as const;

const ALL_LEVELS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;
const LOOP_LEVELS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"] as const;

const RF2B = "ccss-ela.1.RF.2b";
const RF3B = "ccss-ela.1.RF.3b";
const RF3C = "ccss-ela.1.RF.3c";
const RF4A = "ccss-ela.1.RF.4a";

const draft: Omit<ContentPack, "review"> = {
  id: "ela-1-foundations-fall-2026",
  title: "ELA — Grade 1 — Reading Foundations: The Sound Train — Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "ela",
  gradeBand: "1",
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
      "Blending speech sounds into a whole word and reading printed words both require treating sounds, letters and story print as symbols; pre-symbolic shared routines are unscored only.",
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Instructions are read aloud by the device or an adult. The learner blends spoken sounds and picks a picture, reads a word card and picks its picture or card, and reads a short story card and answers by choosing; where speech is used, the learner also reads aloud to an adult who scores a rubric. In every scored step the target word or story is shown as print and is NOT read aloud to the learner. Nothing is timed.",
      supports: [
        "instructions, questions and answer choices read aloud with replay; the target word card or story card is never read aloud in a scored step",
        "sounds written between slashes are said as single speech sounds, never letter names: short vowels, and /ay/ for the long a; an adult says them unless the device voice has been checked to say single speech sounds correctly",
        "numbered picture choices or lettered word cards beside every target, at the learner's own pace with no timer",
      ],
      responseModes: ["selection", "verbal"],
    },
    SUPPORTED: {
      description:
        "The same tasks and prompts, one step at a time, with extra thinking time. An adult may repeat the instructions, repeat separate sounds the same way, name the pictures, and point under letters in order without saying their sounds. Reading a target word or story aloud for the learner, or blending sounds for the learner, is welcome as practice but turns the step into a shared model: it is recorded as helped, never as independent.",
      supports: [
        "instructions given one step at a time and repeated on request",
        "an adult may point under each letter in order without saying its sound",
        "extra thinking time; a word or story read for the learner is recorded as helped",
      ],
      responseModes: ["selection", "pointing", "verbal"],
    },
    LOW_VERBAL: {
      description:
        "Every activity has a re-authored prompt in short phrases that still asks the whole question. Answers are given by touching or pointing to a picture, a card or a bin. Reading aloud is offered one word at a time on the two word-list tasks and is never required: the picture-match and card-match tasks carry the same decoding evidence without speech.",
      supports: [
        "short-phrase instructions with replay",
        "touching or pointing accepted for every keyed answer",
        "the learner's usual way of saying sounds is accepted on read-aloud tasks; only the reading is scored",
      ],
      responseModes: ["selection", "pointing", "single_word", "manipulation"],
    },
    NON_VERBAL: {
      description:
        "Every skill has a complete speech-free loop. Blending is shown by choosing the picture of the blended word, decoding by matching print to pictures or pictures to print, and understanding of a story card by reading it silently and then choosing. The read-aloud tasks and their oral-reading rubrics are not offered at this level, and no oral-reading claim is made for it.",
      supports: [
        "touch, point or look to answer; no spoken response is ever required",
        "instructions, questions and answer choices read aloud; target word cards and story cards are never read aloud",
      ],
      responseModes: ["selection", "pointing", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "No skill in this pack is claimed at this level, and no lesson loop is authored for it. Blending separate speech sounds into a word and reading print both depend on treating sounds, letters and pictures as symbols, so a learner who communicates before symbols cannot honestly be scored on them. Each skill's instruction and reteach carry one facilitator-led shared routine with real objects, toy train cars, large letter tiles or a story card; the adult observes looks, reaches and sounds, and nothing is scored as the grade-1 skill.",
      supports: [
        "real objects, toy train cars or blocks and large letter tiles named in each facilitator script (nothing small enough to swallow)",
        "pause-and-wait observation of looks, reaches and sounds after each single action",
      ],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    // RF.2b — oral blending (no print)
    { id: "img-rf2b-train-frog", kind: "inline_svg", src: TRAIN_FROG_SVG, alt: "Four train cars hooked together on a track, each carrying one dot for one sound, with an arrow pointing to a picture of a frog." },
    pictureRow("img-rf2b-cup-cat-can", ["cup", "cat", "can"]),
    pictureRow("img-rf2b-net-vest-nest", ["net", "vest", "nest"]),
    pictureRow("img-rf2b-clock-sock-lock", ["clock", "sock", "lock"]),
    pictureRow("img-rf2b-pan-plant-ant", ["pan", "plant", "ant"]),
    pictureRow("img-rf2b-net-ten-tent", ["net", "ten", "tent"]),
    pictureRow("img-rf2b-snail-nail-sail", ["snail", "nail", "sail"]),
    { id: "img-rf2b-build-up", kind: "inline_svg", src: BUILD_UP_SVG, alt: "Four numbered steps of pushing four buttons together: in step 1 all four are apart, in step 2 the first two touch, in step 3 the first three touch, and in step 4 all four touch." },
    pictureRow("img-rf2b-box-blocks-locks", ["box", "blocks", "locks"]),
    pictureRow("img-rf2b-track-duck-truck", ["track", "duck", "truck"]),
    // RF.3b — regular short words in print
    { id: "img-rf3b-sound-out", kind: "inline_svg", src: SOUND_OUT_SVG, alt: "Two word cards. The first shows the letters p, i, g with a dot under each letter and an arrow sweeping under the whole word. The second shows the letters f, r, o, g with four dots and an arrow, next to a picture of a frog." },
    wordAndPictures("img-rf3b-card-01", "bug", ["bag", "bug", "bus"]),
    wordAndPictures("img-rf3b-card-02", "belt", ["belt", "bed", "bell"]),
    wordAndPictures("img-rf3b-card-03", "pen", ["pig", "pan", "pen"]),
    wordAndPictures("img-rf3b-card-04", "plum", ["plant", "plum", "plug"]),
    wordAndPictures("img-rf3b-card-05", "net", ["ten", "nut", "net"]),
    wordAndPictures("img-rf3b-card-06", "clip", ["clip", "lip", "cup"]),
    { id: "img-rf3b-uncover", kind: "inline_svg", src: UNCOVER_SVG, alt: "Four numbered steps of uncovering a word one letter at a time behind a gray cover card: first the letter s, then s and t, then s, t and e, then all four letters s, t, e, p." },
    wordAndPictures("img-rf3b-card-07", "stamp", ["stump", "stamp", "lamp"]),
    wordAndPictures("img-rf3b-card-08", "sled", ["sled", "slide", "bed"]),
    wordList("img-rf3b-read-aloud", ["jet", "hut", "mask", "twig"]),
    // RF.3c — silent e and the vowel teams ai, ea, oa
    { id: "img-rf3c-can-cane", kind: "inline_svg", src: CAN_CANE_SVG, alt: "A tin can beside a card with the letters c, a, n. An arrow leads to a second card with the letters c, a, n and a red letter e, with a curved arrow from the e back to the a, beside a candy cane." },
    { id: "img-rf3c-vowel-teams", kind: "inline_svg", src: VOWEL_TEAMS_SVG, alt: "Three word cards with a yellow box around two vowels that work as a team: the letters a and i in t, r, a, i, n; the letters e and a in s, e, a, t; and the letters o and a in t, o, a, s, t." },
    pictureAndCards("img-rf3c-card-01", "plane", ["plane", "plan"]),
    wordAndPictures("img-rf3c-card-02", "nail", ["net", "nail", "sail"]),
    wordAndPictures("img-rf3c-card-03", "cake", ["cake", "cat", "cup"]),
    wordAndPictures("img-rf3c-card-04", "coat", ["cat", "cone", "coat"]),
    pictureAndCards("img-rf3c-card-05", "cone", ["con", "cane", "cone"]),
    wordAndPictures("img-rf3c-card-06", "leaf", ["loaf", "leaf", "leg"]),
    { id: "img-rf3c-e-note", kind: "inline_svg", src: E_NOTE_SVG, alt: "On the left, the letters h, i, d with a yellow sticky note holding a red letter e at the end and a curved arrow from the e back to the i. On the right, the letter s, one yellow sticky note holding the letters o and a together, and the letter p." },
    wordAndPictures("img-rf3c-card-07", "slide", ["sled", "smile", "slide"]),
    wordAndPictures("img-rf3c-card-08", "bone", ["bun", "bone", "bean"]),
    wordAndPictures("img-rf3c-card-09", "road", ["road", "rod", "rope"]),
    wordList("img-rf3c-read-aloud", ["lake", "bike", "tail", "toad", "team"]),
    // RF.4a — story cards
    ...textPages("img-rf4a-story-stop", "The Stop", ["The tram is at the stop.", "Raj gets on.", "He has a red bag.", "The tram can run!"], [
      "Page 1 of 2 of a story card that is read aloud in the lesson as the worked model. Title: The Stop. It says: The tram is at the stop. Raj gets on.",
      "Page 2 of 2 of the same story card. It says: He has a red bag. The tram can run!",
    ]),
    ...textPages("img-rf4a-title-only", "Lin and the Cat", [], [
      "A story card that shows only its title, in print for the learner to read. The title is not given here so that it is not read aloud.",
    ]),
    ...textPages("img-rf4a-story-cat", "Lin and the Cat", ["Lin has a tan cat.", "The cat jumps on the bed.", "Lin pats it.", "At last, the cat naps on a mat."], [
      unread("story", 1, "a title and two lines"),
      unread("story", 2, "two lines"),
    ]),
    ...textPages("img-rf4a-story-cap", "The Cap", ["Dev has a red cap and a tan bag.", "He drops the cap in the mud.", "Dev gets a rag.", "He rubs the mud.", "The cap is red at last."], [
      unread("story", 1, "a title and two lines"),
      unread("story", 2, "three lines"),
    ]),
    ...textPages("img-rf4a-story-dog", "Tam and the Dog", ["Tam has a big dog.", "The dog can run and jump.", "It sits on a rug in the sun.", "It is a fun pet."], [
      unread("story", 1, "a title and two lines"),
      unread("story", 2, "two lines"),
    ]),
    ...textPages("img-rf4a-story-tent", "The Tent", ["Ben and Dot set up a tent.", "A big gust tips a cup.", "Dot sets a flat pan on the mat.", "At last, the tent is up."], [
      unread("story", 1, "a title and two lines"),
      unread("story", 2, "two lines"),
    ]),
    ...textPages("img-rf4a-story-can", "The Tin Can", ["Min has a tin can.", "Zak drops a nut in it.", "Min taps the can.", "Tap, tap! Zak grins."], [
      unread("story", 1, "a title and two lines"),
      unread("story", 2, "two lines"),
    ]),
    ...textPages("img-rf4a-story-frog", "The Frog", ["A frog is wet and plump.", "It can hop on a log.", "A frog grabs a bug.", "It rests in a pond."], [
      unread("fact", 1, "a title and two lines"),
      unread("fact", 2, "two lines"),
    ]),
    ...textPages(
      "img-rf4a-story-drum",
      "The Drum",
      ["Gus has a drum.", "The drum sits on a mat.", "Ned taps the big drum.", "Tap, tap! Gus grins."],
      [
        "Page 1 of 2 of a story card, read aloud in the lesson, with a paper strip marking the first line. Title: The Drum. It says: Gus has a drum. The drum sits on a mat.",
        "Page 2 of 2 of the same story card: two lines of print left for the learner to read. The words are not given here so that they are not read aloud.",
      ],
      LINE_MARKER,
    ),
    ...textPages("img-rf4a-how-to", "The Trip Bag", ["1. Get a big bag.", "2. Drop in a mat.", "3. Drop in a pan.", "4. Drop in a net.", "5. Zip the bag."], [
      unread("how-to", 1, "a title and two numbered steps"),
      unread("how-to", 2, "three numbered steps"),
    ]),
    ...textPages("img-rf4a-story-trip", "The Trip", ["Raj and Lin get in a van.", "Raj has a plum in his bag.", "Lin has a map.", "The van stops at a camp.", "Raj sits on a log."], [
      unread("story", 1, "a title and two lines"),
      unread("story", 2, "three lines"),
    ]),
    ...textPages("img-rf4a-story-flag", "The Flag", ["Meg has a flag.", "A gust lifts the flag.", "It lands in a pond.", "Meg gets a net.", "At last, Meg has the wet flag."], [
      unread("story", 1, "a title and two lines"),
      unread("story", 2, "three lines"),
    ]),
  ],
  activities: [
    // ═══════════ ccss-ela.1.RF.2b — Blend sounds into a whole word (oral) ═══════════
    // ── instruction ──
    {
      id: "e1f-rf2b-inst-01",
      title: "All aboard the Sound Train",
      skillId: RF2B,
      type: "narration",
      phase: "instruction",
      prompt:
        "All aboard the Sound Train! Each train car carries ONE sound. When the cars hook together, the sounds make a word. Listen to three cars: /b/ … /u/ … /s/. I say the sounds again, closer and closer together, until they touch: bus! Now a longer train with four cars: /f/ … /r/ … /o/ … /g/. Two sounds sit close together at the start, /f/ and /r/. I must keep them both, because every car counts. I say them in order and slide them together: frog! I check: did I use all four sounds? /f/, /r/, /o/, /g/. Yes. The word is frog, so the train stops at the frog picture.",
      targetPhonemes: ["/f/", "/r/", "/o/", "/g/"],
      difficulty: "intro",
      assetRefs: ["img-rf2b-train-frog"],
      tags: ["context:sound-train"],
      adaptations: {
        functioningLevels: [...ALL_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Each train car has one sound. Hook the cars and the sounds make a word. Listen: /b/ … /u/ … /s/. Bus. Four cars now: /f/ … /r/ … /o/ … /g/. Keep every sound. Frog. Point to each of the four cars as you hear each sound of frog.",
            responseMode: "pointing",
            supports: ["one sound said for each car, with a pause", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: reviewed(nvFollow({
            prompt: "Watch: one car, one sound. /f/ … /r/ … /o/ … /g/ hook together: frog. Touch each car, then the frog.",
            responseMode: "pointing",
            assetRefs: ["img-rf2b-train-frog"],
            supports: ["one sound said for each car, with a pause", NV_S.followAlong],
            note: NV_NOTE.model,
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use two or three toy train cars or large blocks that push together, each too big to swallow and with no loose wheels or small parts, and a real object the learner knows well, such as an unbreakable cup. Say the object's name slowly while you push the cars together, then say it at normal speed and offer the object. Pause and wait. Watch for a look, a reach, a smile or a sound. Repeat with one more familiar object. This shared sound-play routine is a first experience of sounds joining into a word; it is not scored as the grade-1 skill.",
            responseMode: "manipulation",
            supports: ["toy train cars or large blocks that push together and are too big to swallow, and two familiar real objects that cannot break", "pause-and-wait after each word, with the adult noting looks, reaches and sounds"],
          },
        },
      },
    },
    // ── guided practice ──
    {
      id: "e1f-rf2b-guided-01",
      title: "Hook three sound cars together (one hint)",
      skillId: RF2B,
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's blend one together. The pictures are a cup, a cat and a can. Listen to the three sound cars: /k/ … /a/ … /t/. Here is one hint: say the sounds again, a little closer together each time, until they touch. Which picture is the word? I will not say the whole word.",
      targetPhonemes: ["/k/", "/a/", "/t/"],
      difficulty: "intro",
      assetRefs: ["img-rf2b-cup-cat-can"],
      choices: [
        { id: "cup", label: "1: a cup", correct: false },
        { id: "cat", label: "2: a cat", correct: true },
        { id: "can", label: "3: a can", correct: false },
      ],
      tags: ["context:sound-train", ...BLEND_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Pictures: a cup, a cat, a can. Listen: /k/ … /a/ … /t/. Hint: say the sounds closer and closer until they touch. Which picture is the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesNamed, S.soundsApart, S.hintRepeated, S.noWholeWord],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Pictures 2 and 3: a cat, a can. Listen: /k/ … /a/ … /t/. Hint: slide the sounds together. Which one?",
            choices: [
              { id: "cat", label: "2: a cat", correct: true },
              { id: "can", label: "3: a can", correct: false },
            ],
            assetRefs: ["img-rf2b-cup-cat-can"],
            supports: [NV_S.twoPicturesNamed, S.soundsApart, S.hintRepeated, S.noWholeWord, S.touchPicture, NV_S.twoPictures],
            note: "The two names differ only in the last sound, so choosing the cat over the can shows the learner kept the sounds in order through to the last one, /t/; it does not show more of the blend than that. The cup, dropped here, shared only the first sound, and choosing it showed the learner went on the first sound alone; that can no longer be seen. It does not show the learner saying the word. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e1f-rf2b-guided-02",
      title: "Hook four sound cars together (one hint)",
      skillId: RF2B,
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "One more together, with a longer train. The pictures are a net, a vest and a nest. Listen to the sound cars: /n/ … /e/ … /s/ … /t/. Here is one hint: there are FOUR sounds, so hold up a finger for each one and keep them all. Which picture is the word?",
      targetPhonemes: ["/n/", "/e/", "/s/", "/t/"],
      difficulty: "core",
      assetRefs: ["img-rf2b-net-vest-nest"],
      choices: [
        { id: "net", label: "1: a net", correct: false },
        { id: "vest", label: "2: a vest", correct: false },
        { id: "nest", label: "3: a nest", correct: true },
      ],
      tags: ["context:sound-train", ...BLEND_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Pictures: a net, a vest, a nest. Listen: /n/ … /e/ … /s/ … /t/. Hint: four sounds. One finger for each. Which picture is the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesNamed, S.soundsApart, S.hintRepeated, S.noWholeWord],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Pictures 1 and 3: a net, a nest. Listen: /n/ … /e/ … /s/ … /t/. Hint: keep all four sounds. Which one?",
            choices: [
              { id: "net", label: "1: a net", correct: false },
              { id: "nest", label: "3: a nest", correct: true },
            ],
            assetRefs: ["img-rf2b-net-vest-nest"],
            supports: [NV_S.twoPicturesNamed, S.soundsApart, S.hintRepeated, S.noWholeWord, S.touchPicture, NV_S.twoPictures],
            note: "The net has every sound of the nest except /s/, so choosing the nest over the net shows the learner kept the third of the four sounds, as the hint asks. The vest, dropped here, differed only in the first sound, and choosing it showed the learner let go of the first sound; that can no longer be seen. It does not show the learner saying the word. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── independent practice ──
    {
      id: "e1f-rf2b-ind-01",
      title: "Your turn: four sound cars, no hint",
      skillId: RF2B,
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your turn, with no hint. The pictures are a clock, a sock and a lock. Listen to the sound cars: /k/ … /l/ … /o/ … /k/. Push the sounds together in your head. I will not say the whole word. Which picture is it?",
      targetPhonemes: ["/k/", "/l/", "/o/", "/k/"],
      difficulty: "core",
      assetRefs: ["img-rf2b-clock-sock-lock"],
      choices: [
        { id: "clock", label: "1: a clock", correct: true },
        { id: "sock", label: "2: a sock", correct: false },
        { id: "lock", label: "3: a lock", correct: false },
      ],
      tags: ["context:sound-train", ...BLEND_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "No hint this time. Pictures: a clock, a sock, a lock. Listen: /k/ … /l/ … /o/ … /k/. Push the sounds together in your head. Which picture is it? Touch it.",
            responseMode: "selection",
            supports: [S.picturesNamed, S.soundsApart, S.noWholeWord],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "No hint. Pictures 1 and 3: a clock, a lock. Listen: /k/ … /l/ … /o/ … /k/. Which one?",
            choices: [
              { id: "clock", label: "1: a clock", correct: true },
              { id: "lock", label: "3: a lock", correct: false },
            ],
            assetRefs: ["img-rf2b-clock-sock-lock"],
            supports: [NV_S.twoPicturesNamed, S.soundsApart, S.noWholeWord, S.touchPicture, NV_S.twoPictures],
            note: "The lock has every sound of the clock except the first /k/, so choosing the clock over the lock shows the learner kept the first of the two starting sounds. The sock, dropped here, shared only the ending, and choosing it showed the learner went on the ending alone and missed both starting sounds; that can no longer be seen. It does not show the learner saying the word. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e1f-rf2b-ind-02",
      title: "Your turn: a train of five sound cars",
      skillId: RF2B,
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "A longer train this time: five sound cars. The pictures are a pan, a plant and an ant. Listen: /p/ … /l/ … /a/ … /n/ … /t/. Hook all five sounds together by yourself. Which picture is the word?",
      targetPhonemes: ["/p/", "/l/", "/a/", "/n/", "/t/"],
      difficulty: "stretch",
      assetRefs: ["img-rf2b-pan-plant-ant"],
      choices: [
        { id: "pan", label: "1: a pan", correct: false },
        { id: "plant", label: "2: a plant", correct: true },
        { id: "ant", label: "3: an ant", correct: false },
      ],
      tags: ["context:sound-train", ...BLEND_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Five sound cars. Pictures: a pan, a plant, an ant. Listen: /p/ … /l/ … /a/ … /n/ … /t/. Hook all five together. Which picture is the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesNamed, S.soundsApart, S.noWholeWord],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Five sounds. Pictures 1 and 2: a pan, a plant. Listen: /p/ … /l/ … /a/ … /n/ … /t/. Which one?",
            choices: [
              { id: "pan", label: "1: a pan", correct: false },
              { id: "plant", label: "2: a plant", correct: true },
            ],
            assetRefs: ["img-rf2b-pan-plant-ant"],
            supports: [NV_S.twoPicturesNamed, S.soundsApart, S.noWholeWord, S.touchPicture, NV_S.twoPictures],
            note: "The pan has the first sound and the middle of the plant but not /l/ or the last /t/, so choosing the plant over the pan shows the learner kept those two sounds. The ant, dropped here, had the last three sounds but not the first two, and choosing it showed the learner missed the starting blend; that can no longer be seen. It does not show the learner saying the word. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── formative checks (also the prerequisite probe for ccss-ela.1.RF.3b) ──
    {
      id: "e1f-rf2b-form-01",
      title: "Check: a word that ends with two sounds together",
      skillId: RF2B,
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Sound Train check. The pictures are a net, the number ten and a tent. Listen: /t/ … /e/ … /n/ … /t/. Which picture is the word the sounds make?",
      targetPhonemes: ["/t/", "/e/", "/n/", "/t/"],
      difficulty: "core",
      assetRefs: ["img-rf2b-net-ten-tent"],
      choices: [
        { id: "net", label: "1: a net", correct: false },
        { id: "ten", label: "2: the number ten", correct: false },
        { id: "tent", label: "3: a tent", correct: true },
      ],
      tags: [
        "context:sound-train",
        ...BLEND_TAGS,
        "misconception:ten:drops-the-last-sound-of-an-ending-blend",
        "misconception:net:mixes-up-the-order-of-the-sounds",
      ],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Check. Pictures: a net, the number ten, a tent. Listen: /t/ … /e/ … /n/ … /t/. Which picture is the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesNamed, S.soundsApart, S.noWholeWord],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Check. Pictures 2 and 3: the number ten, a tent. Listen: /t/ … /e/ … /n/ … /t/. Which one?",
            choices: [
              { id: "ten", label: "2: number ten", correct: false },
              { id: "tent", label: "3: a tent", correct: true },
            ],
            assetRefs: ["img-rf2b-net-ten-tent"],
            supports: [NV_S.twoPicturesNamed, S.soundsApart, S.noWholeWord, S.touchPicture, NV_S.twoPictures],
            note: "The number ten has every sound of the tent except the last /t/, so choosing the tent over the ten shows the learner kept the last sound of the ending blend (misconception 'drops-the-last-sound-of-an-ending-blend'). The net, dropped here, has three of the sounds in a different order, so the misconception 'mixes-up-the-order-of-the-sounds' can no longer be seen. It does not show the learner saying the word. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e1f-rf2b-form-02",
      title: "Check: a word that starts with two sounds together",
      skillId: RF2B,
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "One more Sound Train check. The pictures are a snail, a nail and a sail on a boat. Listen: /s/ … /n/ … /ay/ … /l/. Which picture is the word the sounds make?",
      targetPhonemes: ["/s/", "/n/", "/ay/", "/l/"],
      difficulty: "core",
      assetRefs: ["img-rf2b-snail-nail-sail"],
      choices: [
        { id: "snail", label: "1: a snail", correct: true },
        { id: "nail", label: "2: a nail", correct: false },
        { id: "sail", label: "3: a sail on a boat", correct: false },
      ],
      tags: [
        "context:sound-train",
        ...BLEND_TAGS,
        "misconception:nail:drops-the-first-sound-of-a-starting-blend",
        "misconception:sail:drops-the-second-sound-of-a-starting-blend",
      ],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "One more check. Pictures: a snail, a nail, a sail on a boat. Listen: /s/ … /n/ … /ay/ … /l/. Which picture is the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesNamed, S.soundsApart, "/ay/ is the long a sound, as at the end of 'day'", S.noWholeWord],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Check. Pictures 1 and 2: a snail, a nail. Listen: /s/ … /n/ … /ay/ … /l/. Which one?",
            choices: [
              { id: "snail", label: "1: a snail", correct: true },
              { id: "nail", label: "2: a nail", correct: false },
            ],
            assetRefs: ["img-rf2b-snail-nail-sail"],
            supports: [NV_S.twoPicturesNamed, S.soundsApart, S.noWholeWord, S.touchPicture, NV_S.twoPictures, NV_S.ay],
            note: "The nail has every sound of the snail except the first /s/, so choosing the snail over the nail shows the learner kept the first sound of the starting blend (misconception 'drops-the-first-sound-of-a-starting-blend'). The sail, dropped here, kept /s/ but not /n/, so the misconception 'drops-the-second-sound-of-a-starting-blend' can no longer be seen. It does not show the learner saying the word. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── reteach ──
    {
      id: "e1f-rf2b-reteach-01",
      title: "Another way in: build the word up with buttons",
      skillId: RF2B,
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's try blending a new way, with your hands. Put four big buttons or blocks in a row, each too big to swallow, one for each sound: /s/ … /w/ … /i/ … /m/. We will not jump to the whole word. We build it up. Push the first two buttons together and say just those two sounds as one: sw. Push the next button in: swi. Push the last one in: swim. Swim! Building up a bit at a time keeps every sound in its place, even when two sounds sit side by side. Now you try one step. Here are two buttons: /d/ … /r/. Push them together. What do they say together?",
      targetPhonemes: ["/s/", "/w/", "/i/", "/m/"],
      difficulty: "intro",
      assetRefs: ["img-rf2b-build-up"],
      tags: ["context:sound-train"],
      adaptations: {
        functioningLevels: [...ALL_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt:
              "New way. Four buttons, four sounds: /s/ … /w/ … /i/ … /m/. Push two together: sw. Push one more: swi. Push the last: swim. Your turn: two buttons, /d/ … /r/. Push them together. Say them together, or just push.",
            responseMode: "manipulation",
            supports: ["four big buttons or blocks, too big to swallow, to push together", "pushing the buttons is the response; saying the joined sounds is welcome and nothing is scored"],
          },
          NON_VERBAL: reviewed(nvFollow({
            prompt: "Push the buttons together as the sounds join: /s/ … /w/ … /i/ … /m/, swim. Now push /d/ … /r/ together.",
            responseMode: "manipulation",
            assetRefs: ["img-rf2b-build-up"],
            supports: ["four big buttons or blocks, too big to swallow, to push together", "an adult or the device says the joined sounds; pushing a button, or looking at the one to push, is the response and nothing is scored"],
            note: NV_NOTE.tryStep,
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: put two large blocks on the table a hand apart. Say one sound as you touch each block, then slide them together with the learner, hand-under-hand if that is welcome, and say the two sounds joined. Pause before each slide and wait for the learner to start the push. Let the blocks meet gently and enjoy the soft bump together; for a learner who dislikes sudden sounds, stop just before they touch. This cause-and-effect routine is shared participation; it is not scored as the grade-1 skill.",
            responseMode: "manipulation",
            supports: ["two large blocks, too big to swallow, that meet with a soft bump", "pause-and-wait before each slide, with the adult noting any start of the push"],
          },
        },
      },
    },
    // ── transfer ──
    {
      id: "e1f-rf2b-trans-01",
      title: "New place: sounds at the toy shelf",
      skillId: RF2B,
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: the toy shelf in the classroom. It is tidy-up time. The pictures are a box, some blocks and two locks. Listen to what goes back on the shelf: /b/ … /l/ … /o/ … /k/ … /s/. Which picture is it?",
      targetPhonemes: ["/b/", "/l/", "/o/", "/k/", "/s/"],
      difficulty: "stretch",
      assetRefs: ["img-rf2b-box-blocks-locks"],
      choices: [
        { id: "box", label: "1: a box", correct: false },
        { id: "blocks", label: "2: some blocks", correct: true },
        { id: "locks", label: "3: two locks", correct: false },
      ],
      tags: ["context:toy-shelf", ...BLEND_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "New place: the toy shelf. Pictures: a box, some blocks, two locks. Listen: /b/ … /l/ … /o/ … /k/ … /s/. Which picture goes back on the shelf? Touch it.",
            responseMode: "selection",
            supports: [S.picturesNamed, S.soundsApart, S.noWholeWord],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Toy shelf. Pictures 1 and 2: a box, some blocks. Listen: /b/ … /l/ … /o/ … /k/ … /s/. Which goes back?",
            choices: [
              { id: "box", label: "1: a box", correct: false },
              { id: "blocks", label: "2: some blocks", correct: true },
            ],
            assetRefs: ["img-rf2b-box-blocks-locks"],
            supports: [NV_S.twoPicturesNamed, S.soundsApart, S.noWholeWord, S.touchPicture, NV_S.twoPictures],
            note: "The box has every sound of the blocks except /l/, so choosing the blocks over the box shows the learner kept the second sound of the starting blend. The locks, dropped here, had every sound except the first /b/, and choosing them showed the learner dropped the first sound; that can no longer be seen. It does not show the learner saying the word. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── summative ──
    {
      id: "e1f-rf2b-summ-01",
      title: "Show what you know: the last sound stop",
      skillId: RF2B,
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Last stop for the Sound Train. Show what you know. The pictures are a train track, a duck and a truck. Listen: /t/ … /r/ … /u/ … /k/. Blend the sounds by yourself and choose the picture.",
      targetPhonemes: ["/t/", "/r/", "/u/", "/k/"],
      difficulty: "core",
      assetRefs: ["img-rf2b-track-duck-truck"],
      choices: [
        { id: "track", label: "1: a train track", correct: false },
        { id: "duck", label: "2: a duck", correct: false },
        { id: "truck", label: "3: a truck", correct: true },
      ],
      rubric: {
        criteria: [
          {
            id: "blends-all-sounds",
            description: "Blends the four spoken sounds into the whole word and chooses its picture",
            levels: levels3(
              "Chooses the duck, or does not choose: the two sounds at the start were not both kept.",
              "Chooses the train track: both starting sounds are kept, but the middle sound is not.",
              "Chooses the truck: all four sounds are kept, in order.",
            ),
          },
          INDEPENDENCE_BLEND,
        ],
      },
      tags: ["context:sound-train", ...BLEND_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Last stop. Pictures: a train track, a duck, a truck. Listen: /t/ … /r/ … /u/ … /k/. Blend the sounds by yourself. Which picture is the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesNamed, S.soundsApart, S.noWholeWord],
          },
          NON_VERBAL: rechecked2({
            prompt: "Listen: /t/ … /r/ … /u/ … /k/. Blend. An adult points to each picture, 1 to 3. Is it the word?",
            type: "multiple_choice",
            choices: [
              { id: "yes", label: "Yes" },
              { id: "no", label: "No" },
            ],
            assetRefs: ["img-rf2b-track-duck-truck"],
            responseMode: "selection",
            responseModes: NV_CHOICE_MODES,
            supports: [
              "the adult names the three pictures before the sounds are given, as the base does, then points to pictures 1, 2 and 3 in that order, saying only the number, and records the learner's Yes or No for each before moving on",
              S.soundsApart,
              S.noWholeWord,
              "a single Yes is the learner's choice and is scored as the base rubric scores that picture",
              "if more than one picture gets a Yes, the adult points once more to only those pictures, in the same order; if no picture gets a Yes, or more than one still does, the learner did not choose, which is Not yet",
              NV_S.touchAnswer,
            ],
            scoring: "observational",
            evidenceClaim: {
              demand: "recognition",
              note: "For the adult; not read to the learner. Scoring follows the base rubric: a single Yes to the truck (picture 3) is Secure, to the train track (picture 1) Developing, and to the duck (picture 2), or no single Yes, Not yet. Every rubric level can occur. By chance, a Yes to the key alone on the first pass happens 1 time in 8; counting the one extra pass after more than one Yes, a learner answering at random ends on the key 13 times in 64, about 1 in 5. It shows blending sounds heard one at a time and matching the word to its picture; it is not oral reading, and it does not show the learner saying the word.",
            },
            authoredBy: "agent_checked",
          }),
        },
      },
    },

    // ═══════════ ccss-ela.1.RF.3b — Sound out regular short words (print) ═══════════
    // (prerequisite ccss-ela.1.RF.2b: the sounds the learner blended by ear are now shown as letters)
    // ── instruction ──
    {
      id: "e1f-rf3b-inst-01",
      title: "The train carries letters now",
      skillId: RF3B,
      type: "narration",
      phase: "instruction",
      prompt:
        "The Sound Train now carries letters. Each letter car shows one sound, and you are the driver who reads them. Look at the first card. I touch under each letter and say its sound: p says /p/, i says /i/, g says /g/. I slide my finger under the whole word and hook the sounds together: pig. The second card has four letters, so it has four sounds. Two consonants sit side by side at the start, f and r. Each one keeps its own sound, so I do not skip either: /f/ … /r/ … /o/ … /g/, frog. I check that the word makes sense: a frog is an animal I know. Touch each letter, say each sound, slide them together, and check.",
      difficulty: "intro",
      assetRefs: ["img-rf3b-sound-out"],
      tags: ["context:sound-train"],
      adaptations: {
        functioningLevels: [...ALL_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Letters show sounds. Touch under each letter: /p/ … /i/ … /g/. Slide: pig. Four letters, four sounds: /f/ … /r/ … /o/ … /g/. Keep both sounds at the start. Frog. Point under each letter as its sound is said.",
            responseMode: "pointing",
            supports: ["one letter and one sound at a time, with a pause", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: reviewed(nvFollow({
            prompt: "Watch: one letter, one sound. /p/ … /i/ … /g/, pig. /f/ … /r/ … /o/ … /g/, frog. Touch under each letter.",
            responseMode: "pointing",
            assetRefs: ["img-rf3b-sound-out"],
            supports: ["one letter and one sound at a time, with a pause", NV_S.followAlong],
            note: NV_NOTE.model,
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use three large raised or textured letter cards and a real object or toy the learner likes. Guide the learner's finger across the cards from left to right, hand-under-hand if that is welcome, while you say each sound, then say the whole word and offer the object. Pause and watch for a look, a reach or a sound. This shared letters-and-sounds routine is a first experience of print; it is not scored as the grade-1 skill.",
            responseMode: "manipulation",
            supports: ["three large raised or textured letter cards and one familiar object", "pause-and-wait after the word, with the adult noting looks, reaches and sounds"],
          },
        },
      },
    },
    // ── guided practice ──
    {
      id: "e1f-rf3b-guided-01",
      title: "Read a three-letter card together (one hint)",
      skillId: RF3B,
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's read one together. Look at the word card. Touch under each letter and say its sound. Here is one hint: the middle letter is u, and u says /u/, like the start of 'up'. Slide the sounds together. Which picture matches the word? I will not read the word for you.",
      difficulty: "intro",
      assetRefs: ["img-rf3b-card-01"],
      choices: [
        { id: "bag", label: "1: you carry things in it", correct: false },
        { id: "bug", label: "2: a small crawling insect", correct: true },
        { id: "bus", label: "3: it takes children to school", correct: false },
      ],
      tags: ["context:sound-train", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Read the card with me. Touch under each letter. Say or think each sound. Hint: the middle letter says /u/. Slide the sounds together. Which picture matches the word? Touch it.",
            responseMode: "selection",
            supports: [S.hintRepeated, S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Read the word card in your head. Hint: the middle letter says /u/. Which picture matches, 2 or 3?",
            choices: [
              { id: "bug", label: "2: crawling insect", correct: true },
              { id: "bus", label: "3: school ride", correct: false },
            ],
            assetRefs: ["img-rf3b-card-01"],
            supports: [S.hintRepeated, S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The bus has the same first two letters and the /u/ the hint gives, so the hint does not decide; choosing the crawling-insect picture over the bus shows the learner read the last letter. The bag, dropped here, has a different middle sound, so with the hint it could be ruled out without reading; choosing it showed the middle letter was not read, and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e1f-rf3b-guided-02",
      title: "Read a four-letter card together (one hint)",
      skillId: RF3B,
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "One more together, with a longer word. Look at the word card. Here is one hint: it has four letters, so it has four sounds. Touch under every letter and keep all four. Which picture matches the word? I will not read it for you.",
      difficulty: "core",
      assetRefs: ["img-rf3b-card-02"],
      choices: [
        { id: "belt", label: "1: it goes around your waist", correct: true },
        { id: "bed", label: "2: you sleep in it", correct: false },
        { id: "bell", label: "3: it rings", correct: false },
      ],
      tags: ["context:sound-train", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "A longer word. Hint: four letters, four sounds. Touch under every letter and keep all four. Which picture matches the word? Touch it.",
            responseMode: "selection",
            supports: [S.hintRepeated, S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Read the word card in your head. Hint: four letters, four sounds. Which picture matches, 1 or 3?",
            choices: [
              { id: "belt", label: "1: holds pants", correct: true },
              { id: "bell", label: "3: it rings", correct: false },
            ],
            assetRefs: ["img-rf3b-card-02"],
            supports: [S.hintRepeated, S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The bell has the same first three letters, so choosing the holds-pants picture over the bell shows the learner read the fourth letter, as the hint asks. The bed, dropped here, had only the first two letters in common; choosing it showed the learner stopped after two letters, and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── independent practice ──
    {
      id: "e1f-rf3b-ind-01",
      title: "Your turn: read a word card, no hint",
      skillId: RF3B,
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your turn, with no hint. The letter train has stopped at a word card. Read the word by yourself; no one will say it for you. Which picture matches the word?",
      difficulty: "core",
      assetRefs: ["img-rf3b-card-03"],
      choices: [
        { id: "pig", label: "1: a pink farm animal", correct: false },
        { id: "pan", label: "2: you fry an egg in it", correct: false },
        { id: "pen", label: "3: you write with it", correct: true },
      ],
      tags: ["context:sound-train", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "No hint this time. Read the word card by yourself. Touch under each letter. Which picture matches the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "No hint. Read the word card in your head. Which picture matches, 2 or 3?",
            choices: [
              { id: "pan", label: "2: for frying", correct: false },
              { id: "pen", label: "3: for writing", correct: true },
            ],
            assetRefs: ["img-rf3b-card-03"],
            supports: [S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The pan differs from the word card only in the middle letter, so choosing the for-writing picture over the pan shows the learner read the vowel. The pig, dropped here, shared only the first letter; choosing it showed the learner read only the first letter, and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e1f-rf3b-ind-02",
      title: "Your turn: a card with two consonants side by side",
      skillId: RF3B,
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Another word card for the driver. This word starts with two consonants side by side. Read every letter by yourself, then find the picture that matches. No one will sound it out for you.",
      difficulty: "core",
      assetRefs: ["img-rf3b-card-04"],
      choices: [
        { id: "plant", label: "1: it grows in a pot", correct: false },
        { id: "plum", label: "2: a purple fruit", correct: true },
        { id: "plug", label: "3: it goes into the wall for power", correct: false },
      ],
      tags: ["context:sound-train", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Another word card. It starts with two consonants side by side. Read every letter by yourself. Which picture matches the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Read the word card in your head. It starts with two consonants. Which picture matches, 2 or 3?",
            choices: [
              { id: "plum", label: "2: purple fruit", correct: true },
              { id: "plug", label: "3: wall power", correct: false },
            ],
            assetRefs: ["img-rf3b-card-04"],
            supports: [S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The plug differs from the word card only in the last letter, so choosing the purple-fruit picture over the plug shows the learner read the word to its end. Both labels hold a word that starts with p, so a label's first letter does not point to the answer. The plant, dropped here, has the same starting blend with a different vowel and ending; choosing it showed the learner read the blend and guessed the rest, and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── formative checks (also the prerequisite probe for ccss-ela.1.RF.3c and ccss-ela.1.RF.4a) ──
    {
      id: "e1f-rf3b-form-01",
      title: "Check: read a three-letter card",
      skillId: RF3B,
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Letter train check. Read the word on the card by yourself. Which picture matches the word?",
      difficulty: "core",
      assetRefs: ["img-rf3b-card-05"],
      choices: [
        { id: "ten", label: "1: the number after nine", correct: false },
        { id: "nut", label: "2: a squirrel eats it", correct: false },
        { id: "net", label: "3: you catch a fish in it", correct: true },
      ],
      tags: [
        "context:sound-train",
        ...DECODE_TAGS,
        "misconception:ten:reads-the-letters-in-the-wrong-order",
        "misconception:nut:says-the-wrong-vowel-sound-for-the-middle-letter",
      ],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Check. Read the word card by yourself. Which picture matches the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Check. Read the word card in your head. Which picture matches, 2 or 3?",
            choices: [
              { id: "nut", label: "2: squirrel food", correct: false },
              { id: "net", label: "3: catches fish", correct: true },
            ],
            assetRefs: ["img-rf3b-card-05"],
            supports: [S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The nut differs from the word card only in the middle letter, so choosing the catches-fish picture over the nut shows the learner read the vowel (misconception 'says-the-wrong-vowel-sound-for-the-middle-letter'). The number ten, dropped here, has the word card's letters in reverse order, so the misconception 'reads-the-letters-in-the-wrong-order' can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e1f-rf3b-form-02",
      title: "Check: read a card with a starting blend",
      skillId: RF3B,
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "One more letter train check, with a four-letter word. Read the card by yourself. Which picture matches it?",
      difficulty: "core",
      assetRefs: ["img-rf3b-card-06"],
      choices: [
        { id: "clip", label: "1: it holds papers together", correct: true },
        { id: "lip", label: "2: part of your mouth", correct: false },
        { id: "cup", label: "3: you drink from it", correct: false },
      ],
      tags: [
        "context:sound-train",
        ...DECODE_TAGS,
        "misconception:lip:skips-the-first-letter-of-a-starting-blend",
        "misconception:cup:looks-only-at-the-first-and-last-letters",
      ],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "One more check. A four-letter word. Read the card by yourself. Which picture matches it? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Check. Read the word card in your head. Which picture matches, 1 or 3?",
            choices: [
              { id: "clip", label: "1: holds papers", correct: true },
              { id: "cup", label: "3: for drinking", correct: false },
            ],
            assetRefs: ["img-rf3b-card-06"],
            supports: [S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The cup has the same first and last letters as the word card, so choosing the holds-papers picture over the cup shows the learner read the letters in between (misconception 'looks-only-at-the-first-and-last-letters'). The lip, dropped here, has every letter but the first, so the misconception 'skips-the-first-letter-of-a-starting-blend' can no longer be seen; it was not kept because a learner who read only the first letter could rule it out. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── reteach ──
    {
      id: "e1f-rf3b-reteach-01",
      title: "Another way in: uncover one letter at a time",
      skillId: RF3B,
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's read a word a new way: one letter at a time, with a cover card. Slide a card over the word so only the first letter shows. Say its sound: /s/. Slide the card to show one more letter and say the two sounds together: st. One more letter: ste. The last letter: step. Step! Uncovering one letter at a time means no letter gets skipped, even when two consonants sit side by side. Now you try one step. Write the word 'hat', cover it so only the first letter shows, and say just that first sound.",
      difficulty: "intro",
      assetRefs: ["img-rf3b-uncover"],
      tags: ["context:sound-train"],
      adaptations: {
        functioningLevels: [...ALL_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt:
              "New way: a cover card. Show one letter: /s/. Show two: st. Show three: ste. Show all four: step. No letter gets skipped. Your turn: cover the word 'hat' so only the first letter shows. Say its sound, or point to it.",
            responseMode: "pointing",
            supports: ["a cover card or a hand to slide across the word", "pointing to the uncovered letter is accepted; saying its sound is welcome and nothing is scored"],
          },
          NON_VERBAL: reviewed(nvFollow({
            prompt: "A cover slides along one letter at a time: s, st, ste, step. Now uncover 'hat' the same way.",
            responseMode: "manipulation",
            assetRefs: ["img-rf3b-uncover"],
            supports: ["a cover card, and the word 'hat' written large by an adult", "sliding the cover, or looking at where it goes next, is the response; nothing is scored"],
            note: NV_NOTE.tryStep,
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hide a large letter card and a favorite toy that is too big to swallow under a light cloth or a card flap on the table, never over the learner's face or head. Help the learner lift the flap, then name the letter's sound and the toy with delight. Hide them again and wait for the learner to reach for the flap. This lift-and-find routine is shared participation with print in view; it is not scored as the grade-1 skill.",
            responseMode: "manipulation",
            supports: ["a light cloth or card flap on the table, one large letter card and one favorite toy too big to swallow", "pause-and-wait before each lift, with the adult noting any reach for the flap"],
          },
        },
      },
    },
    // ── transfer ──
    {
      id: "e1f-rf3b-trans-01",
      title: "New place: a longer word at the craft table",
      skillId: RF3B,
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: the craft table. A word card is taped to the wall, and it is a longer word with five letters. Read the card by yourself; no one will read it for you. Which picture matches the word?",
      difficulty: "stretch",
      assetRefs: ["img-rf3b-card-07"],
      choices: [
        { id: "stump", label: "1: what is left when a tree is cut down", correct: false },
        { id: "stamp", label: "2: you press it down to print a shape", correct: true },
        { id: "lamp", label: "3: it gives light", correct: false },
      ],
      tags: ["context:craft-table", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "New place: the craft table. A longer word, five letters. Read the card by yourself. Which picture matches the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Craft table: a five-letter word card. Read it in your head. Which picture matches, 1 or 2?",
            choices: [
              { id: "stump", label: "1: tree base", correct: false },
              { id: "stamp", label: "2: for printing", correct: true },
            ],
            assetRefs: ["img-rf3b-card-07"],
            supports: [S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The stump differs from the word card only in the vowel, so choosing the for-printing picture over the stump shows the learner read the vowel inside a five-letter word. Neither label holds a word that starts with s. The lamp, dropped here, had the word's ending but not its starting blend; choosing it showed the learner skipped the first two letters, and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── summative ──
    {
      id: "e1f-rf3b-summ-01",
      title: "Show what you know: the driver reads alone",
      skillId: RF3B,
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Last stop for the letter train. Show what you know. Read the word on the card by yourself; no one will read it or sound it out for you. Then choose its picture.",
      difficulty: "core",
      assetRefs: ["img-rf3b-card-08"],
      choices: [
        { id: "sled", label: "1: you ride it down a snowy hill", correct: true },
        { id: "slide", label: "2: you go down it at the playground", correct: false },
        { id: "bed", label: "3: you sleep in it", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "reads-the-word",
            description: "Reads a regular four-letter word with a starting blend and matches it to its picture (the learner's final choice is scored)",
            levels: levels3(
              "Chooses the sleeping picture, or does not choose: the two letters at the start were not both read.",
              "Chooses the playground picture: the two starting letters were read, but the rest of the word was not read letter by letter.",
              "Chooses the snowy-hill picture; changing to it from another picture without anyone prompting counts.",
            ),
          },
          INDEPENDENCE_WORD,
        ],
      },
      tags: ["context:sound-train", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Last stop. Read the word card by yourself. No one reads it for you. Which picture matches the word? Touch it.",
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
              NV_S.touchAnswer,
            ],
            scoring: "observational",
            evidenceClaim: {
              demand: "recognition",
              note: "For the adult; not read to the learner. Scoring follows the base rubric: a single Yes to the snowy-hill picture (1) is Secure, to the playground picture (2) Developing, and to the sleeping picture (3), or no single Yes, Not yet. Every rubric level can occur. By chance, a Yes to the key alone on the first pass happens 1 time in 8; counting the one extra pass after more than one Yes, a learner answering at random ends on the key 13 times in 64, about 1 in 5. It shows matching a word card read silently to its picture; it is not oral reading or spelling.",
            },
            authoredBy: "agent_checked",
          }),
        },
      },
    },
    {
      id: "e1f-rf3b-summ-02",
      title: "Read four word cards aloud to your adult",
      skillId: RF3B,
      type: "voice",
      phase: "summative",
      freeForm: true,
      prompt:
        "Reading aloud time. The card shows four words. Read each word aloud to your adult, one at a time, at your own speed. You may sound a word out first. No one will read the words for you.",
      difficulty: "core",
      assetRefs: ["img-rf3b-read-aloud"],
      rubric: {
        criteria: [
          {
            id: "words-read",
            description: "Reads four regular one-syllable words aloud (the learner's usual speech sounds are accepted; only the reading is scored)",
            levels: levels3(
              "Reads none or one of the four words as a whole word.",
              "Reads two or three of the four words as whole words, sounding out first or not.",
              "Reads all four words as whole words; sounding out first and self-corrections count as correct.",
            ),
          },
          {
            id: "blends-kept",
            description: "Keeps every sound in the two words that have consonants side by side (words 3 and 4); a sound the learner also leaves out or changes in everyday speech, because of an accent or a speech difference, is scored as kept",
            levels: levels3(
              "Leaves out a consonant in both of these words, or does not try them.",
              "Keeps every sound in one of the two words.",
              "Keeps every sound in both words.",
            ),
          },
          INDEPENDENCE_ALOUD,
        ],
      },
      tags: ["context:sound-train", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Read one word at a time. Point to a word. Say it. Sounding it out first is fine. Your adult listens. No one reads the words for you.",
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

    // ═══════════ ccss-ela.1.RF.3c — Silent e and vowel teams (print) ═══════════
    // (prerequisite ccss-ela.1.RF.3b: the learner already sounds out short-vowel words)
    // ── instruction ──
    {
      id: "e1f-rf3c-inst-01",
      title: "A new car: the silent e",
      skillId: RF3C,
      type: "narration",
      phase: "instruction",
      prompt:
        "A new car joins the train today: the silent e. Read this word with me: c, a, n … can. Now a letter e hooks on at the end. This e is a quiet car. It makes no sound. Its job is to tell the vowel before it to say its own name. So the a says /ay/, and the word is cane, like a candy cane. Short a in can, long a in cane. When you read a word, look right to the end. If a silent e is waiting there, the vowel before it says its name.",
      difficulty: "intro",
      assetRefs: ["img-rf3c-can-cane"],
      tags: ["context:sound-train"],
      adaptations: {
        functioningLevels: [...ALL_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt:
              "A silent e at the end makes no sound. It makes the vowel say its name. Can … cane. Short a in can. Long a in cane. Point to the silent e, then to the vowel it changes.",
            responseMode: "pointing",
            supports: ["the two words shown side by side, with a pause", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: reviewed(nvFollow({
            prompt: "Watch: can. Add a silent e: cane. The a now says its name. Touch the e, then the a.",
            responseMode: "pointing",
            assetRefs: ["img-rf3c-can-cane"],
            supports: ["the two words shown side by side, with a pause", NV_S.followAlong],
            note: NV_NOTE.model,
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use large letter tiles for c, a and n, a separate bright e tile, and a toy can or a small unopened food can. Never use an opened can: a cut rim can be sharp. Build c-a-n, say 'can' and hold the can together with the learner. Then guide the learner's hand to slide the e tile onto the end, and say 'cane'. Pause before each slide and watch for a reach toward the e tile. This shared tile routine is a first experience of a word changing; it is not scored as the grade-1 skill.",
            responseMode: "manipulation",
            supports: ["large letter tiles with one bright e tile, and a toy can or a small unopened can (never an opened can)", "pause-and-wait before each slide, with the adult noting any reach for the e tile"],
          },
        },
      },
    },
    {
      id: "e1f-rf3c-inst-02",
      title: "Another new car: two vowels riding together",
      skillId: RF3C,
      type: "narration",
      phase: "instruction",
      prompt:
        "One more new car: the vowel team. Sometimes two vowels ride in one car and make ONE sound. In the teams ai, ea and oa, you most often hear the name of the first letter. Look at the cards. t, r, ai, n: the ai says /ay/, so the word is train. In seat, the ea says /ee/. In toast, the oa says /oh/. So now you have two things to look for when you read a word: a silent e at the end, or two vowels riding together. Either one is a clue that the vowel says its name.",
      difficulty: "intro",
      assetRefs: ["img-rf3c-vowel-teams"],
      tags: ["context:sound-train"],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Two vowels in one car make one sound. Most often you hear the name of the first one. ai in train. ea in seat. oa in toast. Point to each vowel team as it is named.",
            responseMode: "pointing",
            supports: ["one vowel team shown at a time, with a pause", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: rechecked(nvFollow({
            prompt: "Two vowels, one sound, most often the first letter's name: ai, train; ea, seat; oa, toast. Touch each team.",
            responseMode: "pointing",
            assetRefs: ["img-rf3c-vowel-teams"],
            supports: ["one vowel team shown at a time, with a pause", NV_S.followAlong],
            note: NV_NOTE.model,
          })),
        },
      },
    },
    // ── guided practice ──
    {
      id: "e1f-rf3c-guided-01",
      title: "Which card has the silent e? (one hint)",
      skillId: RF3C,
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's do one together. Look at the picture and think of its name. Now look at the two word cards. Here is one hint: one card has a silent e at the end, and the picture's name has a long a, the a that says its name. Which card is the word for the picture? I will not read the cards for you.",
      difficulty: "intro",
      assetRefs: ["img-rf3c-card-01"],
      choices: [
        { id: "plane", label: "Card A", correct: true },
        { id: "plan", label: "Card B", correct: false },
      ],
      tags: ["context:sound-train", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at the picture. Think of its name. Two word cards. Hint: one card has a silent e, and the picture's name has a long a. Which card is the word for the picture? Touch it.",
            responseMode: "selection",
            supports: [S.hintRepeated, "an adult may say the picture's name aloud, because the picture is a meaning, not the printed word", S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Name the picture in your head. Hint: listen for its vowel sound. Card A or B?",
            choices: [
              { id: "plane", label: "Card A", correct: true },
              { id: "plan", label: "Card B", correct: false },
            ],
            assetRefs: ["img-rf3c-card-01"],
            supports: [S.hintRepeated, NV_S.pictureNamed, S.cardNotRead, S.touchCard],
            note: "The two cards differ only in the final e, so choosing Card A over Card B shows the learner linked the long a in the picture's name to the spelling with a silent e; the hint asks only for the vowel sound, not which spelling makes it. The base offers these two cards, so nothing is dropped. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e1f-rf3c-guided-02",
      title: "Read a vowel-team card together (one hint)",
      skillId: RF3C,
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "One more together. Look at the word card. Here is one hint: two vowels ride side by side in the middle of this word, so they make ONE sound, the name of the first one. Read the word. Which picture matches? I will not read the word for you.",
      difficulty: "core",
      assetRefs: ["img-rf3c-card-02"],
      choices: [
        { id: "net", label: "1: you catch a fish in it", correct: false },
        { id: "nail", label: "2: you hit it with a hammer", correct: true },
        { id: "sail", label: "3: the cloth that catches the wind on a boat", correct: false },
      ],
      tags: ["context:sound-train", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at the word card. Hint: two vowels ride together in the middle. They make one sound, the name of the first one. Read the word. Which picture matches? Touch it.",
            responseMode: "selection",
            supports: [S.hintRepeated, S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Read the word card in your head. Hint: the two middle vowels make one sound. Picture 1 or 2?",
            choices: [
              { id: "net", label: "1: catches fish", correct: false },
              { id: "nail", label: "2: for hammering", correct: true },
            ],
            assetRefs: ["img-rf3c-card-02"],
            supports: [S.hintRepeated, S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The net shares the first letter, so choosing the for-hammering picture over the net shows the learner read the two middle vowels as one team, with the hint saying they make one sound. The sail, dropped here, shared the team and the ending; choosing it showed the learner read the team but not the first letter, and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── independent practice ──
    {
      id: "e1f-rf3c-ind-01",
      title: "Your turn: a new word card, no hint",
      skillId: RF3C,
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your turn, with no hint. The train has stopped at a new word card. Read the word by yourself, then find the picture that matches it. No one will read it for you.",
      difficulty: "core",
      assetRefs: ["img-rf3c-card-03"],
      choices: [
        { id: "cake", label: "1: a sweet baked treat with candles on top", correct: true },
        { id: "cat", label: "2: a pet that says meow", correct: false },
        { id: "cup", label: "3: you drink from it", correct: false },
      ],
      tags: ["context:sound-train", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "No hint this time. The train stops at a new word card. Read it by yourself. Which picture matches the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "No hint. A new word card. Read it in your head. Which picture matches, 1 or 2?",
            choices: [
              { id: "cake", label: "1: birthday treat", correct: true },
              { id: "cat", label: "2: says meow", correct: false },
            ],
            assetRefs: ["img-rf3c-card-03"],
            supports: [S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The cat shares the first two letters, so choosing the birthday-treat picture over the cat shows the learner read on to the silent e and its long vowel. The cup, dropped here, shared only the first letter; choosing it showed the learner read only the first letter, and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e1f-rf3c-ind-02",
      title: "Your turn: another new word card",
      skillId: RF3C,
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Another word card, still with no hint. Look at every letter and read the word by yourself. Which picture matches it? No one will say the word for you.",
      difficulty: "core",
      assetRefs: ["img-rf3c-card-04"],
      choices: [
        { id: "cat", label: "1: a pet that says meow", correct: false },
        { id: "cone", label: "2: an orange warning marker", correct: false },
        { id: "coat", label: "3: you wear it when it is cold", correct: true },
      ],
      tags: ["context:sound-train", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Another word card. No hint. Look at every letter. Read the word by yourself. Which picture matches it? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "No hint. Look at every letter and read the word in your head. Picture 2 or 3?",
            choices: [
              { id: "cone", label: "2: orange marker", correct: false },
              { id: "coat", label: "3: winter wear", correct: true },
            ],
            assetRefs: ["img-rf3c-card-04"],
            supports: [S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The cone shares the first two letters and the long o, so choosing the winter-wear picture over the cone shows the learner read the vowel team, not a silent e. The cat, dropped here, had every letter of the word but one vowel; choosing it showed the learner skipped a vowel letter and read a short a, and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── formative checks ──
    {
      id: "e1f-rf3c-form-01",
      title: "Check: which card is the word for the picture?",
      skillId: RF3C,
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Vowel check. Look at the picture and think of its name. Three word cards are next to it. Which card is the word for the picture?",
      difficulty: "core",
      assetRefs: ["img-rf3c-card-05"],
      choices: [
        { id: "con", label: "Card A", correct: false },
        { id: "cane", label: "Card B", correct: false },
        { id: "cone", label: "Card C", correct: true },
      ],
      tags: [
        "context:sound-train",
        ...DECODE_TAGS,
        "misconception:con:does-not-use-the-final-e",
        "misconception:cane:uses-the-final-e-but-reads-the-wrong-vowel-letter",
      ],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Vowel check. Look at the picture. Think of its name. Three word cards. Which card is the word for the picture? Touch it.",
            responseMode: "selection",
            supports: ["an adult may say the picture's name aloud, because the picture is a meaning, not the printed word", S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Vowel check. Name the picture in your head. Which card is its word, A or C?",
            choices: [
              { id: "con", label: "Card A", correct: false },
              { id: "cone", label: "Card C", correct: true },
            ],
            assetRefs: ["img-rf3c-card-05"],
            supports: [NV_S.pictureNamed, S.cardNotRead, S.touchCard, NV_S.twoCards],
            note: "The two cards offered differ only in the final e, so choosing Card C over Card A shows the learner used the silent e for the long o in the picture's name (misconception 'does-not-use-the-final-e'). Card B (cane), dropped here, has a final e with the wrong vowel letter, so the misconception 'uses-the-final-e-but-reads-the-wrong-vowel-letter' can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e1f-rf3c-form-02",
      title: "Check: read a word with two vowels together",
      skillId: RF3C,
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "One more vowel check. Read the word on the card by yourself. Which picture matches the word?",
      difficulty: "core",
      assetRefs: ["img-rf3c-card-06"],
      choices: [
        { id: "loaf", label: "1: bread before it is cut", correct: false },
        { id: "leaf", label: "2: it grows on a tree", correct: true },
        { id: "leg", label: "3: the part of you between your hip and your foot", correct: false },
      ],
      tags: [
        "context:sound-train",
        ...DECODE_TAGS,
        "misconception:loaf:mixes-up-the-vowel-teams-ea-and-oa",
        "misconception:leg:says-a-short-vowel-and-guesses-the-ending",
      ],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "One more vowel check. Read the word card by yourself. Which picture matches the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "One more vowel check. Read the word card in your head. Which picture matches, 2 or 3?",
            choices: [
              { id: "leaf", label: "2: tree part", correct: true },
              { id: "leg", label: "3: for walking", correct: false },
            ],
            assetRefs: ["img-rf3c-card-06"],
            supports: [S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The leg shares the first two letters, so choosing the tree-part picture over the leg shows the learner read the vowel team, not a short vowel and a guessed ending (misconception 'says-a-short-vowel-and-guesses-the-ending'). The loaf, dropped here, would have shown the misconception 'mixes-up-the-vowel-teams-ea-and-oa', and that can no longer be seen; it was not kept because a learner could rule it out from the second letter alone. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── reteach ──
    {
      id: "e1f-rf3c-reteach-01",
      title: "Another way in: a sticky-note e you can move",
      skillId: RF3C,
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's make the silent e something you can move. Write the word 'hid' on paper, and write a letter e on a small sticky note. Read the word: h, i, d … hid. Now stick the e on the end. The e is silent, but it reaches back over one letter and tells the i to say its name: hide. Take the e off: hid. Put it on: hide. For vowel teams, use ONE note for two letters: write o and a together on a note, because they stay stuck together and say one sound, /oh/. Put the note between s and p: soap. Now you try one step. Here is the word 'rip'. Put the e note on the end and tell or show what the i says now.",
      difficulty: "intro",
      assetRefs: ["img-rf3c-e-note"],
      tags: ["context:sound-train"],
      adaptations: {
        functioningLevels: [...ALL_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt:
              "A sticky-note e you can move. Hid. Stick the e on the end: hide. The e is silent and the i says its name. Take it off: hid. Two vowels on one note stay together: s, oa, p … soap. Your turn: put the e note on the end of 'rip'. Say the new word, or point to the letter that changed its sound.",
            responseMode: "pointing",
            supports: ["a sticky note with the letter e to put on and take off", "pointing to the vowel that changed is accepted; saying the new word is welcome and nothing is scored"],
          },
          NON_VERBAL: rechecked(nvFollow({
            prompt: "The e note turns hid into hide. One oa note says /oh/: soap. Put e on 'rip'; touch its vowel.",
            responseMode: "manipulation",
            assetRefs: ["img-rf3c-e-note"],
            supports: ["a sticky note with the letter e, one with the letters oa between the letters s and p, and the word 'rip' written large", "placing the note, or looking at where it goes, then touching the vowel is the response; nothing is scored"],
            note: NV_NOTE.tryStep,
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: fix three large letter cards to a board and give the learner one bright e card, too big to mouth, with a hook-and-loop dot that is stuck on firmly; check that the dot cannot be picked off. Help the learner press the e onto the end and pull it off again, saying the word each way with a clear change in your voice. If the ripping sound bothers the learner, rest the e card on a ledge instead. Pause with the e in the learner's hand and wait. This press-and-pull routine is shared participation with print in view; it is not scored as the grade-1 skill.",
            responseMode: "manipulation",
            supports: ["large letter cards on a board and one bright e card, too big to mouth, with a firmly fixed hook-and-loop dot or a ledge to rest it on", "pause-and-wait with the e card in the learner's hand"],
          },
        },
      },
    },
    // ── transfer ──
    {
      id: "e1f-rf3c-trans-01",
      title: "New place: a one-word book cover",
      skillId: RF3C,
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: the book corner. A picture book has a title that is just one word. Read the title by yourself; no one will read it for you. Which picture should go on the cover to match the title?",
      difficulty: "stretch",
      assetRefs: ["img-rf3c-card-07"],
      choices: [
        { id: "sled", label: "1: you ride it down a snowy hill", correct: false },
        { id: "smile", label: "2: a happy mouth", correct: false },
        { id: "slide", label: "3: you go down it at the playground", correct: true },
      ],
      tags: ["context:book-cover", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "New place: the book corner. A book title with one word. Read the title by yourself. Which picture matches the title? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Book corner: a one-word book title. Read it in your head. Which picture matches, 1 or 3?",
            choices: [
              { id: "sled", label: "1: winter ride", correct: false },
              { id: "slide", label: "3: playground ride", correct: true },
            ],
            assetRefs: ["img-rf3c-card-07"],
            supports: [S.picturesMayBeNamed, S.cardNotRead, S.touchPicture, NV_S.twoPictures],
            note: "The sled shares the first two letters, so choosing the playground-ride picture over the sled shows the learner read the i and the silent e after the blend. Neither label holds a word that starts with s. The smile, dropped here, shared the silent-e pattern but not the second letter; choosing it showed the learner read the vowel pattern but not the whole blend, and that can no longer be seen. It is not oral reading or spelling. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── summative ──
    {
      id: "e1f-rf3c-summ-01",
      title: "Show what you know: the first new car",
      skillId: RF3C,
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Last stops for the two new cars. Show what you know. Read the word on the card by yourself; no one will read it or sound it out for you. Then choose its picture.",
      difficulty: "core",
      assetRefs: ["img-rf3c-card-08"],
      choices: [
        { id: "bun", label: "1: a soft round bread roll", correct: false },
        { id: "bone", label: "2: a dog chews it", correct: true },
        { id: "bean", label: "3: a small seed you can cook and eat", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "reads-silent-e-word",
            description: "Reads a word with a silent e and matches it to its picture (the learner's final choice is scored)",
            levels: levels3(
              "Chooses the bread-roll picture, or does not choose: the vowel was read as a short sound, so the silent e was not used.",
              "Chooses the seed picture: the first and last sounds were read and the vowel was made long, but not with the sound of the vowel letter that is printed.",
              "Chooses the picture of what a dog chews; changing to it from another picture without anyone prompting counts.",
            ),
          },
          INDEPENDENCE_WORD,
        ],
      },
      tags: ["context:sound-train", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Show what you know. Read the word card by yourself. No one reads it or sounds it out for you. Which picture matches the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked2({
            prompt: "Read this word card in your head. An adult points to each picture, 1 to 3. Is it the word?",
            type: "multiple_choice",
            choices: [
              { id: "yes", label: "Yes" },
              { id: "no", label: "No" },
            ],
            assetRefs: ["img-rf3c-card-08"],
            responseMode: "selection",
            responseModes: NV_CHOICE_MODES,
            supports: [
              "the adult names the three pictures once, as the base allows, then points to pictures 1, 2 and 3 in that order, saying only the number, and records the learner's Yes or No for each before moving on",
              S.cardNotRead,
              "a single Yes is the learner's choice and is scored as the base rubric scores that picture",
              "if more than one picture gets a Yes, the adult points once more to only those pictures, in the same order; if no picture gets a Yes, or more than one still does, the learner did not choose, which is Not yet",
              NV_S.touchAnswer,
            ],
            scoring: "observational",
            evidenceClaim: {
              demand: "recognition",
              note: "For the adult; not read to the learner. Scoring follows the base rubric: a single Yes to the picture of what a dog chews (2) is Secure, to the seed picture (3) Developing, and to the bread-roll picture (1), or no single Yes, Not yet. Every rubric level can occur. By chance, a Yes to the key alone on the first pass happens 1 time in 8; counting the one extra pass after more than one Yes, a learner answering at random ends on the key 13 times in 64, about 1 in 5. It shows matching a word card read silently to its picture; it is not oral reading or spelling.",
            },
            authoredBy: "agent_checked",
          }),
        },
      },
    },
    {
      id: "e1f-rf3c-summ-02",
      title: "Show what you know: the second new car",
      skillId: RF3C,
      type: "multiple_choice",
      phase: "summative",
      prompt: "One more show-what-you-know card. This word is new. Read it by yourself, then choose its picture. No one will read it for you.",
      difficulty: "core",
      assetRefs: ["img-rf3c-card-09"],
      choices: [
        { id: "road", label: "1: cars drive on it", correct: true },
        { id: "rod", label: "2: you catch fish with it", correct: false },
        { id: "rope", label: "3: you tie things with it", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "reads-vowel-team-word",
            description: "Reads a word with a taught vowel team and matches it to its picture (the learner's final choice is scored)",
            levels: levels3(
              "Chooses the fishing picture, or does not choose: the two vowels were not read as a team, so the vowel was read as a short sound.",
              "Chooses the tying picture: the vowel team was read as one long sound, but the last letter was not read.",
              "Chooses the picture of what cars drive on; changing to it from another picture without anyone prompting counts.",
            ),
          },
          INDEPENDENCE_WORD,
        ],
      },
      tags: ["context:sound-train", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "One more card. A new word. Read it by yourself. No one reads it for you. Which picture matches the word? Touch it.",
            responseMode: "selection",
            supports: [S.picturesMayBeNamed, S.cardNotRead],
          },
          NON_VERBAL: rechecked2({
            prompt: "Read the new card in your head. An adult points to each picture, 1 to 3. Is it the word?",
            type: "multiple_choice",
            choices: [
              { id: "yes", label: "Yes" },
              { id: "no", label: "No" },
            ],
            assetRefs: ["img-rf3c-card-09"],
            responseMode: "selection",
            responseModes: NV_CHOICE_MODES,
            supports: [
              "the adult names the three pictures once, as the base allows, then points to pictures 1, 2 and 3 in that order, saying only the number, and records the learner's Yes or No for each before moving on",
              S.cardNotRead,
              "a single Yes is the learner's choice and is scored as the base rubric scores that picture",
              "if more than one picture gets a Yes, the adult points once more to only those pictures, in the same order; if no picture gets a Yes, or more than one still does, the learner did not choose, which is Not yet",
              NV_S.touchAnswer,
            ],
            scoring: "observational",
            evidenceClaim: {
              demand: "recognition",
              note: "For the adult; not read to the learner. Scoring follows the base rubric: a single Yes to the picture of what cars drive on (1) is Secure, to the tying picture (3) Developing, and to the fishing picture (2), or no single Yes, Not yet. Every rubric level can occur. By chance, a Yes to the key alone on the first pass happens 1 time in 8; counting the one extra pass after more than one Yes, a learner answering at random ends on the key 13 times in 64, about 1 in 5. It shows matching a word card read silently to its picture; it is not oral reading or spelling.",
            },
            authoredBy: "agent_checked",
          }),
        },
      },
    },
    {
      id: "e1f-rf3c-summ-03",
      title: "Read five word cards aloud to your adult",
      skillId: RF3C,
      type: "voice",
      phase: "summative",
      freeForm: true,
      prompt:
        "Reading aloud time for the two new cars. The card shows five words. Read each word aloud to your adult, one at a time, at your own speed. You may sound a word out first. No one will read the words for you.",
      difficulty: "core",
      assetRefs: ["img-rf3c-read-aloud"],
      rubric: {
        criteria: [
          {
            id: "silent-e-words",
            description: "Reads the two silent e words (words 1 and 2) with a long vowel (the learner's usual speech sounds are accepted; only the reading is scored)",
            levels: levels3(
              "Reads both words with a short vowel, sounds the final e, or does not try them.",
              "Reads one of the two words with its long vowel.",
              "Reads both words with their long vowels; sounding out first and self-corrections count as correct.",
            ),
          },
          {
            id: "vowel-team-words",
            description: "Reads the three vowel-team words (words 3, 4 and 5), giving each team one long sound (the learner's usual speech sounds are accepted)",
            levels: levels3(
              "Reads none or one of the three words correctly.",
              "Reads two of the three words correctly.",
              "Reads all three words correctly; sounding out first and self-corrections count as correct.",
            ),
          },
          INDEPENDENCE_ALOUD,
        ],
      },
      tags: ["context:sound-train", ...DECODE_TAGS],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Five words. Read one word at a time. Point to a word. Say it. Sounding it out first is fine. Your adult listens. No one reads the words for you.",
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

    // ═══════════ ccss-ela.1.RF.4a — Read a grade 1 text and understand it ═══════════
    // (prerequisite ccss-ela.1.RF.3b: every story card is built from words the learner can sound out,
    //  plus a short list of everyday words named in the review notes)
    // ── instruction ──
    {
      id: "e1f-rf4a-inst-01",
      title: "The train stops at a story card: pick, read, check",
      skillId: RF4A,
      type: "narration",
      phase: "instruction",
      prompt:
        "The Sound Train stops at a story card. Reading a whole card is more than saying the words: I read to find something out. Here is how. First, I pick what I want to find out. Next, I read every line on both pages at my own speed, and if a word is new, I sound it out. Last, I check: did the card tell me what I wanted to know? I look back at the lines to be sure. Pick, read, check.",
      difficulty: "intro",
      assetRefs: ["img-rf4a-story-stop-1", "img-rf4a-story-stop-2"],
      tags: ["context:sound-train"],
      adaptations: {
        functioningLevels: [...ALL_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Read to find something out. One: pick what you want to know. Two: read every line on both pages, at your own speed. Three: check by looking back at the lines. Point to the card each time a step is said.",
            responseMode: "pointing",
            supports: ["the three steps are given one at a time", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: reviewed(nvFollow({
            prompt: "Three steps: pick what to find out, read every line, check back. Touch the card at each step.",
            responseMode: "pointing",
            assetRefs: ["img-rf4a-story-stop-1", "img-rf4a-story-stop-2"],
            supports: ["the three steps are given one at a time", NV_S.followAlong],
            note: NV_NOTE.model,
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: share the story card with a toy tram that is too big to swallow and a small red cloth bag (never a plastic bag). Read one line, then pause and let the learner hold or move the object the line is about: the tram, then the bag. Wait before each line and watch for a look at the card, a reach for the object or a sound. This shared-reading routine is a first experience of a story having parts; it is not scored as the grade-1 skill.",
            responseMode: "manipulation",
            supports: ["the printed story card, a toy tram too big to swallow and a small red cloth bag", "pause-and-wait before each line, with the adult noting looks, reaches and sounds"],
          },
        },
      },
    },
    {
      id: "e1f-rf4a-inst-02",
      title: "Watch me pick, read and check",
      skillId: RF4A,
      type: "narration",
      phase: "instruction",
      prompt:
        "Watch me do it with this card. The title is 'The Stop', so I wonder: who gets on the tram? That is what I want to find out. Now I read. 'The tram is at the stop. Raj gets on. He has a red bag. The tram can run!' Did the card tell me? Yes. Line two says Raj gets on. I can find more, too. What does Raj have with him? I look back at the card: a red bag. I picked, I read, and I checked.",
      difficulty: "intro",
      assetRefs: ["img-rf4a-story-stop-1", "img-rf4a-story-stop-2"],
      tags: ["context:sound-train"],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Watch me. I want to know: who gets on the tram? I read every line. 'The tram is at the stop. Raj gets on. He has a red bag. The tram can run!' I check. Line two says Raj gets on. Point to each line as it is read.",
            responseMode: "pointing",
            supports: ["one line read at a time, with a pause", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: reviewed(nvFollow({
            prompt: "Who gets on the tram? Watch each line being read, then touch the line that tells.",
            responseMode: "pointing",
            assetRefs: ["img-rf4a-story-stop-1", "img-rf4a-story-stop-2"],
            supports: ["one line read at a time, with a pause", NV_S.followAlong],
            note: NV_NOTE.model,
          })),
        },
      },
    },
    // ── guided practice ──
    {
      id: "e1f-rf4a-guided-01",
      title: "Pick what to find out before reading (one hint)",
      skillId: RF4A,
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's get ready to read a new card together. So far the card shows only its title. Read the title by yourself. Here is one hint: a good thing to find out is something the title makes you wonder about. Listen to the three ideas: where Lin goes on the tram, what the cat does, or how to plant a bean. Which is a good thing to find out by reading THIS card?",
      difficulty: "intro",
      assetRefs: ["img-rf4a-title-only"],
      choices: [
        { id: "train", label: "Where Lin goes on the tram", correct: false },
        { id: "cat", label: "What the cat does", correct: true },
        { id: "bean", label: "How to plant a bean", correct: false },
      ],
      tags: ["context:sound-train", ...TEXT_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "The card shows only its title. Read the title by yourself. Hint: pick something the title makes you wonder about. Three ideas: where Lin goes on the tram, what the cat does, how to plant a bean. Which is a good thing to find out from this card? Touch one.",
            responseMode: "selection",
            supports: [S.hintRepeated, S.questionReadAloud, "the title on the card is not read aloud to the learner"],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Read the title in your head. Hint: what does it make you wonder? Pick what to find out about.",
            choices: [
              { id: "cat", label: "The cat", correct: true },
              { id: "train", label: "Lin's tram", correct: false },
            ],
            assetRefs: ["img-rf4a-title-only"],
            supports: [S.hintRepeated, S.questionReadAloud, "the title on the card is not read aloud to the learner", NV_S.touchAnswer],
            note: "Lin's tram shares the title's first word, Lin, and only the cat comes from the rest of the title, so choosing the cat shows the learner read the whole title and picked a goal it supports. How to plant a bean, dropped here, had nothing to do with the title; choosing it showed the title was not used at all, and that can no longer be seen. It is not oral reading. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e1f-rf4a-guided-02",
      title: "Read the whole card, then answer (one hint)",
      skillId: RF4A,
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Now the whole card is here, on two pages. Read every line of both pages by yourself, at your own speed. Then answer this: where does the cat nap at the end? Here is one hint: look back at the last line of page 2. I will not read the card for you, but here are the three answers: on the bed, on Lin's lap, or on a mat.",
      difficulty: "core",
      assetRefs: ["img-rf4a-story-cat-1", "img-rf4a-story-cat-2"],
      choices: [
        { id: "bed", label: "On the bed", correct: false },
        { id: "lap", label: "On Lin's lap", correct: false },
        { id: "mat", label: "On a mat", correct: true },
      ],
      tags: ["context:sound-train", ...TEXT_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Read every line of both pages by yourself. Take your time. Where does the cat nap at the end? Hint: look back at the last line of page 2. On the bed, on Lin's lap, or on a mat? Touch one.",
            responseMode: "selection",
            supports: [S.hintRepeated, S.questionReadAloud, S.ownPace, S.storyNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Read both pages in your head. Where does the cat nap at the end? Hint: see the last line.",
            choices: [
              { id: "bed", label: "On the bed", correct: false },
              { id: "mat", label: "On a mat", correct: true },
            ],
            assetRefs: ["img-rf4a-story-cat-1", "img-rf4a-story-cat-2"],
            supports: [S.hintRepeated, S.questionReadAloud, S.ownPace, S.storyNotRead, NV_S.touchAnswer],
            note: "The bed is on the card too, in the second line, so choosing the mat over the bed shows the learner read to the last line, as the hint says. On Lin's lap, dropped here, is not on the card; choosing it showed an answer made up from the line where Lin pats the cat, and that can no longer be seen. It does not show oral reading or a retell in the learner's own words. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── independent practice ──
    {
      id: "e1f-rf4a-ind-01",
      title: "Your turn: read a story card and answer",
      skillId: RF4A,
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your turn, with no hint. Here is a new story card with two pages. Read both pages by yourself, at your own speed; no one will read them to you. Then answer: what does Dev drop in the mud? The three answers are: his cap, his bag, or a rag.",
      difficulty: "core",
      assetRefs: ["img-rf4a-story-cap-1", "img-rf4a-story-cap-2"],
      choices: [
        { id: "cap", label: "His cap", correct: true },
        { id: "bag", label: "His bag", correct: false },
        { id: "rag", label: "A rag", correct: false },
      ],
      tags: ["context:sound-train", ...TEXT_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "A new story card. No hint. Read both pages by yourself. Take your time. What does Dev drop in the mud? His cap, his bag, or a rag? Touch one.",
            responseMode: "selection",
            supports: [S.questionReadAloud, S.ownPace, S.storyNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "No hint. Read both pages in your head. What does Dev drop in the mud?",
            choices: [
              { id: "cap", label: "His cap", correct: true },
              { id: "bag", label: "His bag", correct: false },
            ],
            assetRefs: ["img-rf4a-story-cap-1", "img-rf4a-story-cap-2"],
            supports: [S.questionReadAloud, S.ownPace, S.storyNotRead, NV_S.touchAnswer],
            note: "The bag is on the card too, in the first line next to the cap, so choosing the cap over the bag shows the learner read the line that says what drops in the mud. A rag, dropped here, is also on the card, just before Dev rubs the mud; choosing it showed the learner joined the rag to the mud without reading that line, and that can no longer be seen. It does not show oral reading or a retell in the learner's own words. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e1f-rf4a-ind-02",
      title: "Your turn: did the card tell what Jade wanted to know?",
      skillId: RF4A,
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Before reading, Jade picks what she wants to find out: what does Tam's dog eat? Read both pages of the card by yourself, at your own speed. Then decide: did the card tell Jade what the dog eats? The three answers are: yes, it says the dog eats a bone; yes, it says the dog eats on a rug; or no, it tells what the dog can do, but not what it eats.",
      difficulty: "core",
      assetRefs: ["img-rf4a-story-dog-1", "img-rf4a-story-dog-2"],
      choices: [
        { id: "yes-bone", label: "Yes. It says the dog eats a bone.", correct: false },
        { id: "yes-rug", label: "Yes. It says the dog eats on a rug.", correct: false },
        { id: "no", label: "No. It tells what the dog can do, but not what it eats.", correct: true },
      ],
      tags: ["context:sound-train", ...TEXT_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Jade wants to find out: what does Tam's dog eat? Read both pages of the card by yourself. Take your time. Did the card tell Jade what the dog eats? Yes, a bone. Yes, it eats on a rug. Or no, it does not say. Touch one.",
            responseMode: "selection",
            supports: [S.questionReadAloud, S.ownPace, S.storyNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Jade wants to know what Tam's dog eats. Read both pages in your head. Does the card say?",
            choices: [
              { id: "yes-bone", label: "Yes, a bone", correct: false },
              { id: "no", label: "No", correct: true },
            ],
            assetRefs: ["img-rf4a-story-dog-1", "img-rf4a-story-dog-2"],
            supports: [S.questionReadAloud, S.ownPace, S.storyNotRead, NV_S.touchAnswer],
            note: "A bone is not on the card, so choosing No over Yes, a bone shows the learner checked the card instead of answering from what dogs often eat. Yes, it says the dog eats on a rug, dropped here, came from misreading the line where the dog sits on a rug; that misreading can no longer be seen. It does not show oral reading or a retell in the learner's own words. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e1f-rf4a-ind-03",
      title: "Your turn: pick your own reading goal, read the card and tell what you found",
      skillId: RF4A,
      type: "draw",
      phase: "independent_practice",
      prompt:
        "This card is 'The Tent'. Before you read page 1, pick your own reading goal: tell or point to what you want to find out about the tent. Next, read every line of both pages by yourself, at your own speed. Last, check the card and tell or show what you found out from the lines.",
      difficulty: "core",
      assetRefs: ["img-rf4a-story-tent-1", "img-rf4a-story-tent-2"],
      rubric: {
        criteria: [
          {
            id: "picks-reading-purpose",
            description: "Names or picks a clear reading goal before reading page 1 (for example, who puts up the tent, or what tips over)",
            levels: levels3(
              "Starts reading without naming or picking what they want to find out.",
              "Picks a reading goal only after an adult suggests one.",
              "Names or picks their own reading goal about the card before reading page 1.",
            ),
          },
          {
            id: "uses-card-evidence",
            description: "Reads both pages themselves and checks the lines to answer their goal",
            levels: levels3(
              "Answers from guesswork or does not check the lines on the card.",
              "Answers their goal after an adult points to the page or line to check.",
              "Checks the lines on the card and tells or points to what the card says for their goal.",
            ),
          },
          INDEPENDENCE_TEXT,
        ],
      },
      tags: ["context:sound-train", ...TEXT_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Title: 'The Tent'. First: tell or point to one thing you want to find out. Next: read every line of both pages by yourself. Last: point to the line that tells what you found out.",
            responseMode: "pointing",
            supports: [S.questionReadAloud, S.ownPace, S.storyNotRead],
          },
          NON_VERBAL: rechecked({
            prompt: "The Tent. First show your question with symbols. Read both pages, then point to the line that answers it.",
            assetRefs: ["img-rf4a-story-tent-1", "img-rf4a-story-tent-2"],
            responseMode: "pointing",
            responseModes: ["pointing", "aac_symbol", "eye_gaze", "drawing"],
            supports: [
              S.ownPace,
              S.storyNotRead,
              "before page 1 the learner shows a question with AAC symbols, for example who and tent, for who puts up the tent; pointing to a word in the title is not taken as a goal, because every line of the card is about the tent; a goal picked from ideas an adult offers is recorded as suggested, as the rubric says",
              "pointing to, looking at or marking the line on the card is the answer; no spoken or written answer is needed",
            ],
            scoring: "observational",
            evidenceClaim: {
              demand: "recognition",
              note: "The learner shows a question with AAC symbols before reading, reads the card silently and points to the line that answers it; an adult records both against the rubric. What is lost: a goal made of symbols can be less exact than a spoken one, and a question word alone (what?) fits more than one line, so a line counts as checking the card only when it answers the question the learner showed. It shows finding an answer in the text, not oral reading or a retell in the learner's own words.",
            },
            authoredBy: "agent_checked",
          }),
        },
      },
    },
    // ── formative checks ──
    {
      id: "e1f-rf4a-form-01",
      title: "Check: who did it?",
      skillId: RF4A,
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Story card check. Read both pages of the card by yourself, at your own speed. Then answer: who put the nut in the can? The three answers are: Zak, Min, or Min and Zak together.",
      difficulty: "core",
      assetRefs: ["img-rf4a-story-can-1", "img-rf4a-story-can-2"],
      choices: [
        { id: "zak", label: "Zak", correct: true },
        { id: "min", label: "Min", correct: false },
        { id: "both", label: "Min and Zak together", correct: false },
      ],
      tags: [
        "context:sound-train",
        ...TEXT_TAGS,
        "misconception:min:answers-with-the-first-name-in-the-story",
        "misconception:both:does-not-track-who-does-each-action",
      ],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Check. Read both pages of the card by yourself. Take your time. Who put the nut in the can? Zak, Min, or Min and Zak together? Touch one.",
            responseMode: "selection",
            supports: [S.questionReadAloud, S.ownPace, S.storyNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Check. Read both pages in your head. Who put the nut in the can?",
            choices: [
              { id: "zak", label: "Zak", correct: true },
              { id: "min", label: "Min", correct: false },
            ],
            assetRefs: ["img-rf4a-story-can-1", "img-rf4a-story-can-2"],
            supports: [S.questionReadAloud, S.ownPace, S.storyNotRead, NV_S.touchAnswer],
            note: "Min is the first name on the card, so choosing Zak over Min shows the learner read who put the nut in the can (misconception 'answers-with-the-first-name-in-the-story'). Min and Zak together, dropped here, would have shown the misconception 'does-not-track-who-does-each-action', and that can no longer be seen. It does not show oral reading or a retell in the learner's own words. A guess is right one time in two.",
          })),
        },
      },
    },
    {
      id: "e1f-rf4a-form-02",
      title: "Check: did the card tell what Raj wanted to know?",
      skillId: RF4A,
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "One more story card check. Before reading, Raj picks what he wants to find out: what does a frog grab? Read both pages of the card by yourself. Then decide: did the card tell Raj what a frog grabs? The three answers are: no, it does not say what a frog grabs; yes, it says a frog grabs an ant; or yes, it says a frog grabs a bug.",
      difficulty: "core",
      assetRefs: ["img-rf4a-story-frog-1", "img-rf4a-story-frog-2"],
      choices: [
        { id: "no", label: "No. It does not say what a frog grabs.", correct: false },
        { id: "yes-ant", label: "Yes. It says a frog grabs an ant.", correct: false },
        { id: "yes-bug", label: "Yes. It says a frog grabs a bug.", correct: true },
      ],
      tags: [
        "context:sound-train",
        ...TEXT_TAGS,
        "misconception:no:stops-reading-before-the-line-with-the-answer",
        "misconception:yes-ant:answers-from-own-ideas-instead-of-the-card",
      ],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "One more check. Raj wants to find out: what does a frog grab? Read both pages of the card by yourself. Did the card tell Raj what a frog grabs? No, it does not say. Yes, an ant. Or yes, a bug. Touch one.",
            responseMode: "selection",
            supports: [S.questionReadAloud, S.ownPace, S.storyNotRead],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Check. Raj wants to know what a frog grabs. Read both pages in your head. Does the card say?",
            choices: [
              { id: "no", label: "No", correct: false },
              { id: "yes-bug", label: "Yes, a bug", correct: true },
            ],
            assetRefs: ["img-rf4a-story-frog-1", "img-rf4a-story-frog-2"],
            supports: [S.questionReadAloud, S.ownPace, S.storyNotRead, NV_S.touchAnswer],
            note: "Choosing Yes, a bug over No shows the learner read on to the line that says what a frog grabs (misconception 'stops-reading-before-the-line-with-the-answer'). Yes, it says a frog grabs an ant, dropped here, would have shown the misconception 'answers-from-own-ideas-instead-of-the-card', and that can no longer be seen. It does not show oral reading or a retell in the learner's own words. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── reteach ──
    {
      id: "e1f-rf4a-reteach-01",
      title: "Another way in: one line at a time with a paper strip",
      skillId: RF4A,
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's read a new way: one line at a time. Put a strip of paper, or your finger, under the first line. Read that line, then stop and ask two things: who is it about, and what happened? Line one: 'Gus has a drum.' Who? Gus. What? He has a drum. Slide the strip down one line: 'The drum sits on a mat.' Where? On a mat. Reading a line and then stopping to think keeps the story in your head. If a line does not make sense, read it one more time before you go on. Readers do that all the time. Now you try one step. Slide the strip to line three, the first line on page 2, read it by yourself, and tell or show who taps the drum.",
      difficulty: "intro",
      assetRefs: ["img-rf4a-story-drum-1", "img-rf4a-story-drum-2"],
      tags: ["context:sound-train"],
      adaptations: {
        functioningLevels: [...ALL_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt:
              "One line at a time. Put a strip under line one. Read it. Stop. Who? What happened? 'Gus has a drum.' Slide down. 'The drum sits on a mat.' If a line does not make sense, read it again. Your turn: slide to line three, at the top of page 2, and read it by yourself. Who taps the drum? Say the name, or point to it on the card.",
            responseMode: "pointing",
            supports: ["a paper strip or a finger under one line at a time", "pointing to the name on the card is accepted; saying it is welcome and nothing is scored"],
          },
          NON_VERBAL: reviewed(nvFollow({
            prompt: "Slide a strip under one line at a time. At line three, point to who taps the drum.",
            responseMode: "pointing",
            assetRefs: ["img-rf4a-story-drum-1", "img-rf4a-story-drum-2"],
            supports: ["a paper strip or a finger under one line at a time; the first two lines are read aloud as the model", "pointing to the name on the card is the response; nothing is scored"],
            note: NV_NOTE.tryStep,
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay a bright card strip under the first line of a large-print story card. Read the line, then pause and wait for the learner to slide or push the strip down before you read the next line, hand-under-hand at first if that is welcome. This slide-then-listen routine is shared participation in reading; it is not scored as the grade-1 skill.",
            responseMode: "manipulation",
            supports: ["a large-print story card and a bright card strip", "pause-and-wait before each line, with the adult noting any push of the strip"],
          },
        },
      },
    },
    // ── transfer ──
    {
      id: "e1f-rf4a-trans-01",
      title: "New kind of reading: a how-to card",
      skillId: RF4A,
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New kind of reading: a how-to card. It is not a story; it tells you what to do, one step at a time. Read both pages of the card by yourself, at your own speed. What goes into the bag right after the mat? The three answers are: a net, a pan, or a map.",
      difficulty: "stretch",
      assetRefs: ["img-rf4a-how-to-1", "img-rf4a-how-to-2"],
      choices: [
        { id: "net", label: "A net", correct: false },
        { id: "pan", label: "A pan", correct: true },
        { id: "map", label: "A map", correct: false },
      ],
      tags: ["context:how-to-card", ...TEXT_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "A new kind of card: a how-to card. It tells you what to do, step by step. Read both pages by yourself. Take your time. What goes into the bag right after the mat? A net, a pan, or a map? Touch one.",
            responseMode: "selection",
            supports: [S.questionReadAloud, S.ownPace, "the how-to card is not read aloud to the learner; if it is, the step is shared reading, not the learner's own reading"],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "A how-to card. Read both pages in your head. What goes in the bag right after the mat?",
            choices: [
              { id: "net", label: "A net", correct: false },
              { id: "pan", label: "A pan", correct: true },
            ],
            assetRefs: ["img-rf4a-how-to-1", "img-rf4a-how-to-2"],
            supports: [S.questionReadAloud, S.ownPace, "the how-to card is not read aloud to the learner; if it is, the step is shared reading, not the learner's own reading", NV_S.touchAnswer],
            note: "The net is on the card too, as step 4, so choosing the pan over the net shows the learner read the steps in order and found the one right after the mat. A map, dropped here, is not on this card at all; choosing it showed an answer not taken from the card, and that can no longer be seen. It does not show oral reading or a retell in the learner's own words. A guess is right one time in two.",
          })),
        },
      },
    },
    // ── summative ──
    {
      id: "e1f-rf4a-summ-01",
      title: "Show what you know: read the trip story and sort four sentences",
      skillId: RF4A,
      type: "match",
      phase: "summative",
      prompt:
        "Last stop: the story card. Show what you know. Read both pages of the story card by yourself, at your own speed; no one will read them to you. Then sort four sentences, one at a time. Does the story card say this, or does it not say this? Sentence one: Raj has a plum. Sentence two: The van stops at a pond. Sentence three: Lin has the plum. Sentence four: Lin has the map.",
      difficulty: "core",
      assetRefs: ["img-rf4a-story-trip-1", "img-rf4a-story-trip-2"],
      choices: [
        { id: "plum", label: "Raj has a plum.", value: "The card says this" },
        { id: "pond", label: "The van stops at a pond.", value: "The card does not say this" },
        { id: "lin-plum", label: "Lin has the plum.", value: "The card does not say this" },
        { id: "map", label: "Lin has the map.", value: "The card says this" },
      ],
      rubric: {
        criteria: [
          {
            id: "understands-the-story",
            description: "Sorts four sentences by whether the story card says them",
            levels: levels3(
              "Two or fewer of the four sentences are in the right bin.",
              "Three of the four sentences are in the right bin.",
              "All four sentences are in the right bin.",
            ),
          },
          INDEPENDENCE_TEXT,
        ],
      },
      tags: ["context:sound-train", ...TEXT_TAGS],
      adaptations: {
        functioningLevels: [...LOOP_LEVELS],
        variants: {
          LOW_VERBAL: {
            prompt: "Last stop. Read both pages of the story card by yourself. Take your time. Then sort four sentences. Does the card say this, or not? One: Raj has a plum. Two: The van stops at a pond. Three: Lin has the plum. Four: Lin has the map. Touch a sentence, then touch its bin.",
            responseMode: "selection",
            supports: ["the four sentences and the two bin names are read aloud as often as the learner asks", S.ownPace, S.storyNotRead],
          },
          NON_VERBAL: rechecked({
            prompt: "Read both pages in your head. An adult reads four sentences, one at a time. Does the card say it?",
            type: "multiple_choice",
            choices: [
              { id: "yes", label: "Yes" },
              { id: "no", label: "No" },
            ],
            assetRefs: ["img-rf4a-story-trip-1", "img-rf4a-story-trip-2"],
            responseMode: "selection",
            responseModes: NV_CHOICE_MODES,
            supports: [
              "an adult reads the four sentences aloud one at a time, in this order: 'Raj has a plum.', 'The van stops at a pond.', 'Lin has the plum.', 'Lin has the map.'",
              "after each sentence the learner answers Yes or No, and the adult records that answer before reading the next sentence; the rubric is scored from the four recorded answers",
              "a sentence and the two answers may be read aloud again as often as the learner asks; that is not help, as the rubric says",
              S.ownPace,
              S.storyNotRead,
              NV_S.touchAnswer,
            ],
            scoring: "observational",
            evidenceClaim: {
              demand: "recognition",
              note: "The adult records the learner's Yes or No for each of the four sentences and scores the rubric from them, as the sort is scored: the card says 'Raj has a plum' and 'Lin has the map', and does not say 'The van stops at a pond' or 'Lin has the plum'. Every rubric level can occur. It shows checking sentences heard aloud against a story card read silently; it does not show oral reading or a retell. Each answer is one of two, so a guess is right one time in two; all four right by guessing alone happens one time in sixteen.",
            },
            authoredBy: "agent_checked",
          }),
        },
      },
    },
    {
      id: "e1f-rf4a-summ-02",
      title: "Read a story card aloud and tell what happened",
      skillId: RF4A,
      type: "voice",
      phase: "summative",
      freeForm: true,
      prompt:
        "Reading aloud time. Read both pages of this story card aloud to your adult, at your own speed. You may sound out any word, and you may go back and fix a word. Then tell your adult two things: where the flag landed, and how Meg got it back.",
      difficulty: "stretch",
      assetRefs: ["img-rf4a-story-flag-1", "img-rf4a-story-flag-2"],
      rubric: {
        criteria: [
          {
            id: "reads-the-words",
            description: "Reads the 25 words of the story aloud, not counting the title (speed is not scored; the learner's usual speech sounds are accepted; a word the learner fixes without help counts as read)",
            levels: levels3(
              "Stops before the end, or more than half of the words are left wrong or are told to the learner.",
              "Reads to the end, but three or more words are left wrong or are told to the learner.",
              "Reads to the end with no more than two words left wrong or told to the learner; sounding out and self-corrections count as correct.",
            ),
          },
          {
            id: "tells-what-happened",
            description: "Tells where the flag landed and how Meg got it back (in any words; hearing the question again does not lower the score)",
            levels: levels3(
              "Tells neither detail, or tells something the card does not say.",
              "Tells one of the two details.",
              "Tells both details: the flag landed in a pond, and Meg got it with a net.",
            ),
          },
          INDEPENDENCE_TEXT,
        ],
      },
      tags: ["context:sound-train", ...TEXT_TAGS],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
  ],
};

export const ela1FoundationsFall2026: ContentPack = sealSeedPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-16T00:00:00Z",
  standards: ["RF.1.2b", "RF.1.3b", "RF.1.3c", "RF.1.4a"],
  releaseNotes:
    "Version 1.0.0: first lesson pack for four connected grade-1 reading-foundations skills of the k12w1-reading-k-8 graph — blend sounds into a whole word (RF.1.2b), sound out regular short words (RF.1.3b), silent e and the vowel teams ai, ea and oa (RF.1.3c), and read a grade-1 text with understanding (RF.1.4a). 47 activities in the unit 'The Sound Train': a full seven-phase loop per skill (instruction, two guided steps, three independent forms including scoring the learner's own reading goal, two formative checks with named misconceptions, reteach, transfer, summative with an independence criterion). Oral-blending items include machine-readable targetPhonemes, and all RF.1.4a story cards stay decodable within RF.1.3b short vowels plus everyday words without relying on RF.1.3c patterns. Target words and story cards are print inside inline-SVG cards and are never read aloud in a scored step; answers are pictures, tagged cards or sorts, with authored LOW_VERBAL and NON_VERBAL variants on every keyed activity. PRE_SYMBOLIC is declared unclaimed in unclaimedLevels. " +
    "Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The direction was given while this content was being authored, names no individual reviewer and is not an independent subject-specialist read.",
});

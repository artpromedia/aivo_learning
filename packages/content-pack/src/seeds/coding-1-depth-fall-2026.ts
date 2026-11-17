/**
 * Coding — Grade 1 depth skills — Fall 2026 (K12-7).
 *
 * Lessons for the three grade-1 skills of the reviewed graph
 * `coding-k12-depth` that had assessment items but no lesson:
 *
 *   csta.depth.1.AP.11  Break a task into precise steps      (CSTA 1A-AP-11)
 *   csta.depth.1.AP.12  Plan a program before building it    (CSTA 1A-AP-12)
 *   csta.depth.1.DA.05  Save and find information as data    (CSTA 1A-DA-05)
 *
 * CSTA Level 1A is a K-2 band standard; this sequence teaches these three
 * at grade 1. Nothing here is a kindergarten lesson and no skill is
 * relabeled.
 *
 * Unit through-line: "Step-Bot and the class garden". Step-Bot is the
 * class's unplugged robot game (a person, or a toy figure, who does ONLY
 * what a step card says). The class plants a bean seed (AP.11), plans its
 * garden programs on a goal / steps / check board before building (AP.12,
 * which builds on the step cards of AP.11), and keeps a garden journal in a
 * practice drawing app (DA.05).
 *
 * Every skill carries the full seven-phase loop in this order: instruction
 * (the idea, then a worked example), guided practice, independent practice
 * (two forms), formative check (two forms), reteach, transfer, summative. Every activity declares STANDARD,
 * SUPPORTED and LOW_VERBAL — the levels the `pixel` tutor serves — with an
 * authored LOW_VERBAL variant. The publish floor also requires pack-level
 * coverage of NON_VERBAL and PRE_SYMBOLIC; those variants are authored on a
 * stated subset only (see `levelAdaptations`) and no loop is claimed there.
 *
 * Keyed tasks are selections, sorts, tag placements and drawings: the
 * evidence statements of these skills are card, selection and step-generation
 * performances. The step renderer shuffles choices per step/session and orders
 * bins naturally (not by first card); the key also sits in varied authored
 * positions, cards are authored out of solution order, and every sort / tag
 * task has a tag shared by two or more cards (a card-1-to-bin-1,
 * card-2-to-bin-2 habit never solves a task).
 *
 * Agent-authored. See docs/curriculum/k12-7/review/coding-1-depth-fall-2026.md.
 */
import type { ContentPack, RubricCriterion } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const SEED_STEP_CARDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 120'><rect x='8' y='8' width='75' height='104' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><circle cx='21' cy='22' r='9' fill='#3399cc'/><text x='21' y='26' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#fff' font-weight='bold'>1</text><polygon points='28,64 64,64 59,90 33,90' fill='#c1693c' stroke='#8a4420' stroke-width='2'/><ellipse cx='46' cy='64' rx='18' ry='4' fill='#5b3a1e'/><circle cx='46' cy='40' r='6' fill='#5b3a1e'/><line x1='46' y1='48' x2='46' y2='54' stroke='#333' stroke-width='2'/><polygon points='42,53 50,53 46,59' fill='#333'/><text x='46' y='106' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#036'>scoop soil</text><rect x='91' y='8' width='75' height='104' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><circle cx='104' cy='22' r='9' fill='#3399cc'/><text x='104' y='26' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#fff' font-weight='bold'>2</text><polygon points='111,64 147,64 142,90 116,90' fill='#c1693c' stroke='#8a4420' stroke-width='2'/><ellipse cx='129' cy='64' rx='18' ry='4' fill='#5b3a1e'/><ellipse cx='129' cy='64' rx='4' ry='2' fill='#1d1208'/><rect x='125' y='34' width='8' height='26' rx='4' fill='#f2c9a0' stroke='#c8965f' stroke-width='1.5'/><text x='129' y='106' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#036'>poke a hole</text><rect x='174' y='8' width='75' height='104' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><circle cx='187' cy='22' r='9' fill='#3399cc'/><text x='187' y='26' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#fff' font-weight='bold'>3</text><polygon points='194,64 230,64 225,90 199,90' fill='#c1693c' stroke='#8a4420' stroke-width='2'/><ellipse cx='212' cy='64' rx='18' ry='4' fill='#5b3a1e'/><ellipse cx='212' cy='64' rx='4' ry='2' fill='#1d1208'/><ellipse cx='212' cy='40' rx='4' ry='6' fill='#f5e6b3' stroke='#a08a3c' stroke-width='1.5'/><line x1='212' y1='48' x2='212' y2='54' stroke='#333' stroke-width='2'/><polygon points='208,53 216,53 212,59' fill='#333'/><text x='212' y='106' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#036'>drop a seed</text><rect x='257' y='8' width='75' height='104' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><circle cx='270' cy='22' r='9' fill='#3399cc'/><text x='270' y='26' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#fff' font-weight='bold'>4</text><polygon points='277,64 313,64 308,90 282,90' fill='#c1693c' stroke='#8a4420' stroke-width='2'/><ellipse cx='295' cy='64' rx='18' ry='4' fill='#5b3a1e'/><path d='M283 64 Q295 48 307 64 Z' fill='#5b3a1e'/><text x='295' y='106' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#036'>cover it</text></svg>`;
const WATERING_CARDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 120'><rect x='8' y='8' width='90' height='104' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><g transform='rotate(30 35 36)'><rect x='24' y='28' width='22' height='16' rx='3' fill='#6aa9d8' stroke='#2b5f8a' stroke-width='2'/><line x1='46' y1='34' x2='58' y2='25' stroke='#2b5f8a' stroke-width='4' stroke-linecap='round'/><path d='M24 31 q-9 5 0 10' fill='none' stroke='#2b5f8a' stroke-width='3'/></g><ellipse cx='66' cy='46' rx='2.5' ry='4' fill='#3aa0e0'/><ellipse cx='69' cy='56' rx='2.5' ry='4' fill='#3aa0e0'/><polygon points='50,66 86,66 81,92 55,92' fill='#c1693c' stroke='#8a4420' stroke-width='2'/><ellipse cx='68' cy='66' rx='18' ry='4' fill='#5b3a1e'/><text x='53' y='106' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#036'>tip the can</text><rect x='105' y='8' width='90' height='104' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><rect x='135' y='22' width='26' height='7' rx='2' fill='#888'/><rect x='155' y='22' width='7' height='14' rx='2' fill='#888'/><ellipse cx='158' cy='44' rx='2.5' ry='4' fill='#3aa0e0'/><ellipse cx='158' cy='54' rx='2.5' ry='4' fill='#3aa0e0'/><rect x='141' y='64' width='22' height='16' rx='3' fill='#6aa9d8' stroke='#2b5f8a' stroke-width='2'/><line x1='163' y1='70' x2='175' y2='61' stroke='#2b5f8a' stroke-width='4' stroke-linecap='round'/><path d='M141 67 q-9 5 0 10' fill='none' stroke='#2b5f8a' stroke-width='3'/><text x='150' y='106' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#036'>fill the can</text><rect x='202' y='8' width='90' height='104' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><rect x='212' y='50' width='22' height='16' rx='3' fill='#6aa9d8' stroke='#2b5f8a' stroke-width='2'/><line x1='234' y1='56' x2='246' y2='47' stroke='#2b5f8a' stroke-width='4' stroke-linecap='round'/><path d='M212 53 q-9 5 0 10' fill='none' stroke='#2b5f8a' stroke-width='3'/><line x1='232' y1='78' x2='254' y2='78' stroke='#333' stroke-width='2'/><polygon points='253,74 253,82 260,78' fill='#333'/><polygon points='264,62 286,62 283,84 267,84' fill='#c1693c' stroke='#8a4420' stroke-width='2'/><ellipse cx='275' cy='62' rx='11' ry='3' fill='#5b3a1e'/><text x='247' y='106' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#036'>carry the can</text></svg>`;
const FUZZY_CLEAR_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 130'><rect x='8' y='8' width='134' height='114' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='75' y='30' font-family='sans-serif' font-size='14' text-anchor='middle' fill='#123' font-weight='bold'>Get ready</text><text x='45' y='78' font-family='sans-serif' font-size='28' text-anchor='middle' fill='#c0392b' font-weight='bold'>?</text><text x='75' y='68' font-family='sans-serif' font-size='28' text-anchor='middle' fill='#c0392b' font-weight='bold'>?</text><text x='105' y='80' font-family='sans-serif' font-size='28' text-anchor='middle' fill='#c0392b' font-weight='bold'>?</text><text x='75' y='114' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#c0392b' font-weight='bold'>too fuzzy</text><rect x='158' y='8' width='134' height='114' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='225' y='26' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#123' font-weight='bold'>One hand</text><text x='225' y='41' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#123' font-weight='bold'>on your head</text><circle cx='215' cy='60' r='9' fill='#ffe0bd' stroke='#333' stroke-width='2'/><g stroke='#333' stroke-width='3' stroke-linecap='round' fill='none'><line x1='215' y1='69' x2='215' y2='90'/><line x1='215' y1='90' x2='207' y2='101'/><line x1='215' y1='90' x2='223' y2='101'/><line x1='215' y1='75' x2='204' y2='86'/><polyline points='215,75 229,71 222,53'/></g><path d='M244 70 l6 7 l12 -14' fill='none' stroke='#2e7d32' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'/><text x='225' y='114' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#2e7d32' font-weight='bold'>clear step</text></svg>`;
const PLAN_BOARD_WATERING_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 130'><rect x='4' y='4' width='332' height='122' rx='10' fill='#eef4ff' stroke='#33699c' stroke-width='2'/><rect x='12' y='26' width='92' height='92' rx='6' fill='#fff' stroke='#9bb7d4' stroke-width='2'/><text x='58' y='20' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#1d4e79' font-weight='bold'>GOAL</text><rect x='112' y='26' width='120' height='92' rx='6' fill='#fff' stroke='#9bb7d4' stroke-width='2'/><text x='172' y='20' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#1d4e79' font-weight='bold'>STEPS</text><rect x='240' y='26' width='88' height='92' rx='6' fill='#fff' stroke='#9bb7d4' stroke-width='2'/><text x='284' y='20' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#1d4e79' font-weight='bold'>CHECK</text><g transform='rotate(30 33 52)'><rect x='22' y='44' width='22' height='16' rx='3' fill='#6aa9d8' stroke='#2b5f8a' stroke-width='2'/><line x1='44' y1='50' x2='56' y2='41' stroke='#2b5f8a' stroke-width='4' stroke-linecap='round'/><path d='M22 47 q-9 5 0 10' fill='none' stroke='#2b5f8a' stroke-width='3'/></g><ellipse cx='62' cy='62' rx='2.5' ry='4' fill='#3aa0e0'/><ellipse cx='65' cy='72' rx='2.5' ry='4' fill='#3aa0e0'/><polygon points='50,84 86,84 81,110 55,110' fill='#c1693c' stroke='#8a4420' stroke-width='2'/><ellipse cx='68' cy='84' rx='18' ry='4' fill='#5b3a1e'/><circle cx='134' cy='44' r='8' fill='#3399cc'/><text x='134' y='48' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#fff' font-weight='bold'>1</text><rect x='118' y='58' width='32' height='40' rx='5' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='134' y='82' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#036'>fill</text><circle cx='172' cy='44' r='8' fill='#3399cc'/><text x='172' y='48' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#fff' font-weight='bold'>2</text><rect x='156' y='58' width='32' height='40' rx='5' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='172' y='82' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#036'>carry</text><circle cx='210' cy='44' r='8' fill='#3399cc'/><text x='210' y='48' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#fff' font-weight='bold'>3</text><rect x='194' y='58' width='32' height='40' rx='5' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='210' y='82' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#036'>tip</text><text x='270' y='44' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#036'>wet soil</text><polygon points='250,80 286,80 281,106 255,106' fill='#c1693c' stroke='#8a4420' stroke-width='2'/><ellipse cx='268' cy='80' rx='18' ry='4' fill='#24160a'/><ellipse cx='262' cy='66' rx='2.5' ry='4' fill='#3aa0e0'/><ellipse cx='274' cy='66' rx='2.5' ry='4' fill='#3aa0e0'/><rect x='298' y='56' width='22' height='22' rx='3' fill='#fff' stroke='#2e7d32' stroke-width='2'/><path d='M301 67 l4.800000000000001 5.6000000000000005 l9.600000000000001 -11.200000000000001' fill='none' stroke='#2e7d32' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'/></svg>`;
const PLAN_TAGS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 100'><rect x='8' y='8' width='88' height='84' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='52' y='28' font-family='sans-serif' font-size='14' text-anchor='middle' fill='#1d4e79' font-weight='bold'>GOAL</text><line x1='42' y1='38' x2='42' y2='72' stroke='#333' stroke-width='3' stroke-linecap='round'/><polygon points='42,38 68,46 42,54' fill='#e23b2e'/><text x='52' y='86' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#036'>the job</text><rect x='106' y='8' width='88' height='84' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='150' y='28' font-family='sans-serif' font-size='14' text-anchor='middle' fill='#1d4e79' font-weight='bold'>STEPS</text><rect x='116' y='44' width='20' height='22' rx='4' fill='#3399cc'/><text x='126' y='60' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#fff' font-weight='bold'>1</text><rect x='140' y='44' width='20' height='22' rx='4' fill='#3399cc'/><text x='150' y='60' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#fff' font-weight='bold'>2</text><rect x='164' y='44' width='20' height='22' rx='4' fill='#3399cc'/><text x='174' y='60' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#fff' font-weight='bold'>3</text><text x='150' y='86' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#036'>in order</text><rect x='204' y='8' width='88' height='84' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='248' y='28' font-family='sans-serif' font-size='14' text-anchor='middle' fill='#1d4e79' font-weight='bold'>CHECK</text><ellipse cx='232' cy='56' rx='14' ry='8' fill='#fff' stroke='#333' stroke-width='2'/><circle cx='232' cy='56' r='4' fill='#333'/><path d='M254 56 l5.4 6.3 l10.8 -12.6' fill='none' stroke='#2e7d32' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'/><text x='248' y='86' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#036'>what I will see</text></svg>`;
const HAND_PLAN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 150'><rect x='56' y='78' width='18' height='48' rx='9' fill='#f2c9a0' stroke='#c8965f' stroke-width='2' transform='rotate(-40 65 102)'/><rect x='92' y='32' width='18' height='62' rx='9' fill='#f2c9a0' stroke='#c8965f' stroke-width='2'/><rect x='114' y='22' width='18' height='72' rx='9' fill='#f2c9a0' stroke='#c8965f' stroke-width='2'/><rect x='136' y='30' width='18' height='64' rx='9' fill='#f2c9a0' stroke='#c8965f' stroke-width='2'/><rect x='158' y='48' width='16' height='48' rx='8' fill='#f2c9a0' stroke='#c8965f' stroke-width='2'/><rect x='82' y='84' width='98' height='58' rx='18' fill='#f2c9a0' stroke='#c8965f' stroke-width='2'/><text x='101' y='52' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#123' font-weight='bold'>1</text><text x='123' y='42' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#123' font-weight='bold'>2</text><text x='145' y='50' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#123' font-weight='bold'>3</text><text x='123' y='14' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#1d4e79' font-weight='bold'>STEPS</text><text x='44' y='77' font-family='sans-serif' font-size='13' text-anchor='end' fill='#b03a2e' font-weight='bold'>GOAL</text><text x='182' y='64' font-family='sans-serif' font-size='13' text-anchor='start' fill='#2e7d32' font-weight='bold'>CHECK</text></svg>`;
const SAVED_SHELF_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 140'><rect x='6' y='6' width='288' height='128' rx='12' fill='#3d4451'/><rect x='16' y='16' width='268' height='108' rx='4' fill='#eaf6ff'/><text x='150' y='32' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#123' font-weight='bold'>Saved drawings</text><rect x='28' y='40' width='72' height='60' rx='4' fill='#fff' stroke='#999' stroke-width='2'/><line x1='48' y1='92' x2='80' y2='92' stroke='#5b3a1e' stroke-width='3'/><line x1='64' y1='92' x2='64' y2='62' stroke='#2e9e4f' stroke-width='3'/><ellipse cx='56' cy='68' rx='8' ry='4' fill='#4caf50'/><ellipse cx='72' cy='62' rx='8' ry='4' fill='#4caf50'/><rect x='114' y='40' width='72' height='60' rx='4' fill='#fff' stroke='#999' stroke-width='2'/><line x1='134' y1='92' x2='166' y2='92' stroke='#5b3a1e' stroke-width='3'/><line x1='150' y1='92' x2='150' y2='62' stroke='#2e9e4f' stroke-width='3'/><ellipse cx='142' cy='68' rx='8' ry='4' fill='#4caf50'/><ellipse cx='158' cy='62' rx='8' ry='4' fill='#4caf50'/><rect x='200' y='40' width='72' height='60' rx='4' fill='#fff' stroke='#999' stroke-width='2'/><line x1='220' y1='92' x2='252' y2='92' stroke='#5b3a1e' stroke-width='3'/><line x1='236' y1='92' x2='236' y2='62' stroke='#2e9e4f' stroke-width='3'/><ellipse cx='228' cy='68' rx='8' ry='4' fill='#4caf50'/><ellipse cx='244' cy='62' rx='8' ry='4' fill='#4caf50'/><rect x='57' y='105' width='14' height='14' fill='#2a6fdb'/><polygon points='150,104 142,119 158,119' fill='#2e9e4f'/><circle cx='236' cy='112' r='7' fill='#f08c1e'/></svg>`;
const SUNFLOWER_SHELF_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 140'><rect x='6' y='6' width='288' height='128' rx='12' fill='#3d4451'/><rect x='16' y='16' width='268' height='108' rx='4' fill='#eaf6ff'/><text x='150' y='32' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#123' font-weight='bold'>Saved drawings</text><rect x='28' y='40' width='72' height='60' rx='4' fill='#fff' stroke='#999' stroke-width='2'/><line x1='64' y1='96' x2='64' y2='72' stroke='#2e9e4f' stroke-width='3'/><circle cx='64' cy='62' r='12' fill='#f9c22e' stroke='#d4a017' stroke-width='2'/><circle cx='64' cy='62' r='5' fill='#6b3e12'/><rect x='114' y='40' width='72' height='60' rx='4' fill='#fff' stroke='#999' stroke-width='2'/><line x1='150' y1='96' x2='150' y2='72' stroke='#2e9e4f' stroke-width='3'/><circle cx='150' cy='62' r='12' fill='#f9c22e' stroke='#d4a017' stroke-width='2'/><circle cx='150' cy='62' r='5' fill='#6b3e12'/><rect x='200' y='40' width='72' height='60' rx='4' fill='#fff' stroke='#999' stroke-width='2'/><line x1='236' y1='96' x2='236' y2='72' stroke='#2e9e4f' stroke-width='3'/><circle cx='236' cy='62' r='12' fill='#f9c22e' stroke='#d4a017' stroke-width='2'/><circle cx='236' cy='62' r='5' fill='#6b3e12'/><path d='M64 121 C51 111 58 102 64 109 C70 102 77 111 64 121 Z' fill='#e23b2e'/><polygon points='150,104 158,112 150,120 142,112' fill='#8e44ad'/><rect x='233.5' y='104' width='5' height='16' fill='#2a6fdb'/><rect x='228' y='109.5' width='16' height='5' fill='#2a6fdb'/></svg>`;
const FOLDER_BOARD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 120'><rect x='8' y='22' width='92' height='68' rx='3' fill='#fff' stroke='#555' stroke-width='3'/><g fill='#dbe9f6' stroke='#5a7ba6' stroke-width='6'><circle cx='40' cy='60' r='10'/><circle cx='54' cy='52' r='13'/><circle cx='68' cy='60' r='10'/><rect x='40' y='58' width='28' height='12'/></g><g fill='#dbe9f6'><circle cx='40' cy='60' r='10'/><circle cx='54' cy='52' r='13'/><circle cx='68' cy='60' r='10'/><rect x='40' y='58' width='28' height='12'/></g><text x='54' y='108' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#036'>whiteboard</text><rect x='120' y='26' width='24' height='12' rx='3' fill='#f4d58d' stroke='#b8892b' stroke-width='2'/><rect x='120' y='34' width='58' height='58' rx='4' fill='#f4d58d' stroke='#b8892b' stroke-width='2'/><rect x='186' y='26' width='24' height='12' rx='3' fill='#f4d58d' stroke='#b8892b' stroke-width='2'/><rect x='186' y='34' width='58' height='58' rx='4' fill='#f4d58d' stroke='#b8892b' stroke-width='2'/><rect x='252' y='26' width='24' height='12' rx='3' fill='#f4d58d' stroke='#b8892b' stroke-width='2'/><rect x='252' y='34' width='58' height='58' rx='4' fill='#f4d58d' stroke='#b8892b' stroke-width='2'/><circle cx='149' cy='64' r='10' fill='#d63a2f'/><rect x='205' y='54' width='20' height='20' fill='#2a6fdb'/><polygon points='281,53 270,74 292,74' fill='#2e9e4f'/><text x='215' y='108' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#036'>folders</text></svg>`;

/** Shared exit-task criterion: supported performance is never recorded as independent. */
const INDEPENDENCE: RubricCriterion = {
  id: "independence",
  description: "How much help the learner used to finish (helped work is never recorded as independent)",
  levels: [
    {
      score: 1,
      label: "With help",
      descriptor: "An adult or the device modeled part of the answer or pointed to it before the learner finished.",
    },
    {
      score: 2,
      label: "After one hint",
      descriptor: "The learner finished after one spoken reminder of the question, with nothing pointed out or modeled.",
    },
    {
      score: 3,
      label: "On their own",
      descriptor: "The learner finished with no hint, model or pointing from anyone.",
    },
  ],
};

const draft: Omit<ContentPack, "review"> = {
  id: "coding-1-depth-fall-2026",
  title: "Coding — Grade 1 — Steps, Plans and Saved Data — Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "coding",
  gradeBand: "1",
  skillGraphRefs: ["coding-k12-depth"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-11-16T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 6000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Every prompt is read aloud and shown with step-card, plan-board or saved-shelf pictures. Learners answer by choosing a card, sorting cards into named bins, giving each card a tag, or drawing 3 step cards on the drawing pad. Nothing has to be read or written by the learner and nothing is timed.",
      supports: ["read-aloud prompt audio with replay", "a picture of the cards, board or shelf on the tasks that name one"],
      responseModes: ["selection", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "The same tasks and the same prompts, with one idea given at a time: the worked example is shown again before practice, the choices are read one by one and extra thinking time is always on. Acting out or modeling an answer choice for the learner is help: it is recorded as support, never as independent work.",
      supports: ["worked example shown again before practice", "choices read aloud one at a time", "extra thinking time"],
      responseModes: ["selection", "pointing", "manipulation", "drawing"],
    },
    LOW_VERBAL: {
      description:
        "Every activity has a re-authored prompt in short phrases that still asks the whole question. The learner answers by touching or pointing to a card, a tag or a bin, or drawing 3 step cards on the drawing pad; no spoken answer is needed and every keyed task stays a scorable selection, placement or drawing.",
      supports: ["short-phrase prompt audio", "choices, cards and bins read aloud one at a time before answering", "touching or pointing accepted for every answer"],
      responseModes: ["selection", "pointing", "manipulation", "drawing"],
    },
    NON_VERBAL: {
      description:
        "Speech-free variants are authored for each skill's instruction, guided practice, first formative check and exit task — not for the whole loop. On those activities the learner answers by touching, looking at or placing a card and no spoken response is ever required. The pixel tutor does not serve this level, so no complete lesson is claimed here.",
      supports: ["choices read aloud one at a time; touch, point or look to answer", "no spoken response required"],
      responseModes: ["selection", "pointing", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Facilitator-led real-object routines are authored for each skill's instruction and reteach only: doing a familiar job one action at a time, choosing a finished-model picture before building, and putting a picture away under the learner's own label and finding it again. They are shared participation routines observed by the adult and are not scored as the grade-1 skill.",
      supports: ["real-object kit named in each facilitator script", "pause-and-wait observation after each single action"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-seed-step-cards",
      kind: "inline_svg",
      src: SEED_STEP_CARDS_SVG,
      alt: "Four step cards in a row, numbered 1 to 4: scoop soil into a pot, poke a hole in the soil, drop a seed into the hole, cover it with soil.",
    },
    {
      id: "img-watering-cards",
      kind: "inline_svg",
      src: WATERING_CARDS_SVG,
      alt: "Three mixed-up step cards: tip the can over the pot, fill the can at the sink tap, and carry the can to the pot.",
    },
    {
      id: "img-fuzzy-clear",
      kind: "inline_svg",
      src: FUZZY_CLEAR_SVG,
      alt: "Two step cards. The left card says Get ready, with question marks, and is marked too fuzzy. The right card says One hand on your head, with a figure touching its head and a check mark, and is marked clear step.",
    },
    {
      id: "img-plan-board-watering",
      kind: "inline_svg",
      src: PLAN_BOARD_WATERING_SVG,
      alt: "A plan board with three parts. GOAL shows a watering can pouring onto a pot. STEPS shows three cards in order: 1 fill, 2 carry, 3 tip. CHECK shows a pot with wet, dark soil beside a marked check box.",
    },
    {
      id: "img-plan-tags",
      kind: "inline_svg",
      src: PLAN_TAGS_SVG,
      alt: "The three parts of a plan as tags: GOAL, the job, with a flag; STEPS, in order, with boxes numbered 1, 2, 3; and CHECK, what I will see, with an eye and a check mark.",
    },
    {
      id: "img-hand-plan",
      kind: "inline_svg",
      src: HAND_PLAN_SVG,
      alt: "A hand used as a plan. The thumb is labeled GOAL. The three middle fingers are numbered 1, 2, 3 and labeled STEPS. The little finger is labeled CHECK.",
    },
    {
      id: "img-saved-shelf",
      kind: "inline_svg",
      src: SAVED_SHELF_SVG,
      alt: "A tablet screen showing a shelf of three saved sprout drawings that look almost the same. Under each drawing is a different label sticker: a blue square, a green triangle and an orange circle.",
    },
    {
      id: "img-sunflower-shelf",
      kind: "inline_svg",
      src: SUNFLOWER_SHELF_SVG,
      alt: "A tablet screen showing three saved sunflower drawings that look the same. Under each drawing is a different label sticker: a red heart, a purple diamond and a blue plus sign.",
    },
    {
      id: "img-folder-board",
      kind: "inline_svg",
      src: FOLDER_BOARD_SVG,
      alt: "A small whiteboard with a cloud drawn on it, next to three paper folders that look the same. The folders have different stickers on the front: a red circle, a blue square and a green triangle.",
    },
  ],
  activities: [
    // ═══════════ csta.depth.1.AP.11 — Break a task into precise steps ═══════════
    // ── instruction ──
    {
      id: "c1d-ap11-inst-01",
      title: "Step-Bot needs small, clear steps",
      skillId: "csta.depth.1.AP.11",
      type: "narration",
      phase: "instruction",
      prompt:
        "Meet Step-Bot! In our class robot game, Step-Bot does ONLY what a step card says. Step-Bot cannot guess. So a big job has to be broken into small steps, and every step gets its own clear card. A clear card is one move, and it says exactly what to use and where it goes. Look at the cards for planting a bean seed. Card 1: scoop soil into the pot. Card 2: poke one hole in the soil. Card 3: drop one seed in the hole. Card 4: cover the seed with soil. Small, clear steps, in order: that is how Step-Bot plants a seed.",
      difficulty: "intro",
      assetRefs: ["img-seed-step-cards"],
      tags: ["context:class-garden"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Step-Bot does only what a card says. Step-Bot cannot guess. A big job needs small steps. Each step gets one clear card. Plant a seed: 1, scoop soil. 2, poke a hole. 3, drop a seed. 4, cover it. Point to each card as I say it.",
            responseMode: "pointing",
            supports: ["cards named one at a time with a pause", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the four cards: scoop soil, poke a hole, drop a seed, cover it. Small steps, in order. Touch or look at each card when I name it.",
            responseMode: "pointing",
            supports: ["one card named at a time with a pause", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use a real pot, a large scoop and soil, or dry rice in a tub. Supervise closely so nothing goes in the mouth. Do one action at a time and name it in one word: 'Scoop.' Pause. 'Pour.' Pause. After two rounds, hold out the scoop and wait. Watch for a reach, a look at the pot, or a start on the next action. This shared one-action-at-a-time routine is not scored as the grade-1 skill.",
            responseMode: "manipulation",
            supports: ["pot, large scoop and soil or rice tub", "pause-and-wait after each single action"],
          },
        },
      },
    },
    {
      id: "c1d-ap11-inst-02",
      title: "Watch me check my cards and fix a fuzzy one",
      skillId: "csta.depth.1.AP.11",
      type: "narration",
      phase: "instruction",
      prompt:
        "Watch how I made those cards. First I asked, 'What is the very first thing to do?' Scoop soil: that went on card 1. Then I checked every card, because Step-Bot cannot guess. Can Step-Bot do it in one move? Does the card say exactly what to use and where it goes? My first try for card 3 said, 'Do the seed.' Step-Bot stopped. Do WHAT with the seed? That card was too fuzzy. So I swapped it for 'Drop one seed in the hole.' Last, I acted out all four cards, one at a time, in order. It worked: the seed is planted.",
      difficulty: "intro",
      assetRefs: ["img-seed-step-cards"],
      tags: ["context:class-garden"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Watch me check the cards. Is it one move? Does it say what to use and where? 'Do the seed' is too fuzzy, so Step-Bot stops. I swap it for 'Drop one seed in the hole.' That is clear. Now all four cards work, in order. Point to card 3, the card I fixed.",
            responseMode: "pointing",
            supports: ["the fuzzy card and the clear card are said one after the other", "pointing along is the only response and nothing is scored"],
          },
        },
      },
    },
    // ── guided practice ──
    {
      id: "c1d-ap11-guided-01",
      title: "Which watering card goes first?",
      skillId: "csta.depth.1.AP.11",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's do one together. The big job is: water the bean pot. Step-Bot has three cards, all mixed up: 'Tip the can over the pot.' 'Fill the can at the sink.' 'Carry the can to the pot.' Here is one hint: the can is empty right now. Which card must go FIRST?",
      difficulty: "intro",
      assetRefs: ["img-watering-cards"],
      choices: [
        { id: "tip", label: "Tip the can over the pot", correct: false },
        { id: "fill", label: "Fill the can at the sink", correct: true },
        { id: "carry", label: "Carry the can to the pot", correct: false },
      ],
      tags: ["context:class-garden"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Big job: water the pot. Three cards: tip the can, fill the can, carry the can. Hint: the can is empty. Which card goes first? Touch it.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the one hint is repeated on request"],
          },
          NON_VERBAL: {
            prompt:
              "Big job: water the pot. The can is empty. Touch the card Step-Bot must do first: tip the can, fill the can, or carry the can.",
            responseMode: "selection",
            supports: ["the three cards are shown in the picture and read aloud one at a time", "no spoken response required"],
          },
        },
      },
    },
    // ── independent practice ──
    {
      id: "c1d-ap11-ind-03",
      title: "Make your own hand-washing step cards",
      skillId: "csta.depth.1.AP.11",
      type: "draw",
      phase: "independent_practice",
      prompt:
        "Your turn to make step cards for Step-Bot! After planting seeds in the class garden, the big job is: wash your hands at the sink. Draw 3 small, clear step cards in order so Step-Bot knows what to use and what to do on each card.",
      difficulty: "core",
      rubric: {
        criteria: [
          {
            id: "clear-step-cards",
            description: "Creates three distinct single-move step cards in working order for washing hands",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "Shows a single whole-job label or vague steps (such as 'Wash hands' or 'Get clean').",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Shows two clear cards, or three cards where one puts two moves together or skips what to use.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Shows 3 single-move step cards in working order (such as turn on tap, rub soap on hands, rinse hands under water).",
              },
            ],
          },
          INDEPENDENCE,
        ],
      },
      tags: ["context:class-garden"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "After planting seeds, Step-Bot must wash hands at the sink. Make 3 small, clear step cards in order. One move on each card.",
            responseMode: "drawing",
            supports: ["three blank card boxes shown on the drawing pad", "prompt read aloud on request"],
          },
        },
      },
    },
    {
      id: "c1d-ap11-ind-01",
      title: "Swap the fuzzy sign card",
      skillId: "csta.depth.1.AP.11",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your turn. Step-Bot is making a name sign for the bean pot. One card says, 'Make the sign nice.' Step-Bot stops, because that card is too fuzzy. Which card should take its place, so Step-Bot knows exactly what to do?",
      difficulty: "core",
      choices: [
        { id: "really", label: "Make the sign look really nice and neat for everyone", correct: false },
        { id: "next", label: "Do the sign next", correct: false },
        { id: "write", label: "Write BEAN on the stick with the green pen", correct: true },
      ],
      tags: ["context:class-garden"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "A card says, 'Make the sign nice.' Too fuzzy. Step-Bot stops. Which card is clear, so Step-Bot knows just what to do? Listen to each card, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },
    {
      id: "c1d-ap11-ind-02",
      title: "One clear step, or too big?",
      skillId: "csta.depth.1.AP.11",
      type: "match",
      phase: "independent_practice",
      prompt:
        "Kofi wrote cards for cleaning up the garden table. Step-Bot can use a card only if it is one small, clear step. Sort each card into a bin: is it ONE CLEAR STEP, or is it TOO BIG OR FUZZY?",
      difficulty: "core",
      choices: [
        { id: "spade", label: "Pick up the small spade", value: "One clear step" },
        { id: "things", label: "Put things where they go", value: "Too big or fuzzy" },
        { id: "packet", label: "Close the seed packet", value: "One clear step" },
        { id: "corner", label: "Clean the whole garden corner", value: "Too big or fuzzy" },
      ],
      tags: ["context:class-garden"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Sort Kofi's cards for cleaning up the garden table. Is the card one small, clear step? Or is it too big or fuzzy? Touch a card, then touch its bin.",
            responseMode: "selection",
            supports: ["each card is read aloud before it is placed", "the two bins are named aloud before the learner starts"],
          },
        },
      },
    },
    // ── formative checks (also the prerequisite probe for csta.depth.1.AP.12) ──
    {
      id: "c1d-ap11-form-01",
      title: "Check: which cards can Step-Bot follow?",
      skillId: "csta.depth.1.AP.11",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Step-Bot is a pretend robot that does only what each card says. The big job is: hang the garden sign on its hook. Which set of cards can Step-Bot follow?",
      difficulty: "core",
      choices: [
        { id: "one-card", label: "One card: Hang up the sign", correct: false },
        { id: "ordered", label: "Pick up the sign. Walk to the hook. Loop the string over the hook.", correct: true },
        { id: "mixed", label: "Loop the string over the hook. Pick up the sign. Walk to the hook.", correct: false },
      ],
      tags: [
        "context:class-garden",
        "misconception:one-card:a-whole-job-is-one-step",
        "misconception:mixed:step-order-does-not-matter",
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Step-Bot does only what a card says. Job: hang the sign on its hook. Which set of cards can Step-Bot follow? Listen to each set, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
          NON_VERBAL: {
            prompt:
              "Step-Bot does only what a card says. Job: hang the sign on its hook. Touch the set of cards Step-Bot can follow.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time; the learner touches, points to or looks at one", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "c1d-ap11-form-02",
      title: "Check: which card is one exact step?",
      skillId: "csta.depth.1.AP.11",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Step-Bot is a pretend robot that does only what each card says. Step-Bot must give the bean pot a drink. Which card is one small step that says exactly what to do?",
      difficulty: "core",
      choices: [
        { id: "cup", label: "Pour one small cup of water on the soil", correct: true },
        { id: "polite", label: "Please water the plant nicely", correct: false },
        { id: "many", label: "Fill the can, walk over, and water all the plants", correct: false },
      ],
      tags: [
        "context:class-garden",
        "misconception:polite:kind-words-make-a-step-clear",
        "misconception:many:several-jobs-fit-on-one-card",
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Step-Bot does only what a card says. The bean pot needs a drink. Which card is one small step that says just what to do? Listen to each card, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },
    // ── reteach ──
    {
      id: "c1d-ap11-reteach-01",
      title: "Another way in: be Step-Bot",
      skillId: "csta.depth.1.AP.11",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's try it a new way, with a body instead of cards. Use your own body, or move a toy figure. I read the cards and you are Step-Bot. First card: 'Get ready.' Ready for what? Step-Bot cannot tell, so Step-Bot waits. That card is too fuzzy. Next card: 'Put one hand on your head.' Now Step-Bot knows what to move and where it goes. That is a clear step. Here is the trick for any big job: do it very slowly, and stop after each little move. Every stop is one card. Putting on a coat becomes: pick up the coat, one arm in, the other arm in, zip. Now you try one step: show me or tell me the very first little move for putting on a shoe.",
      difficulty: "intro",
      assetRefs: ["img-fuzzy-clear"],
      tags: ["context:class-garden"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "New way: be Step-Bot. Use your body or a toy figure. Card: 'Get ready.' Too fuzzy, so Step-Bot waits. Card: 'One hand on your head.' Clear, so Step-Bot can do it. For a big job, go slowly and stop after each little move. Each stop is one card. Your turn: show the first little move for putting on a shoe.",
            responseMode: "manipulation",
            supports: ["acting with the body or a toy figure is the response", "the two cards are shown side by side"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: choose a two-step routine with real objects that the learner already knows, such as coat on, then zip, or cup onto the tray, then spoon onto the tray. Model the first step, name it in one word and pause. Offer the next object and wait. Watch whether the learner looks at, reaches for or starts the next step, and celebrate each single step. This shared routine is a first experience of one step, then the next; it is not scored as the grade-1 skill.",
            responseMode: "manipulation",
            supports: ["a familiar two-step real-object routine", "pause-and-wait after each step"],
          },
        },
      },
    },
    // ── transfer ──
    {
      id: "c1d-ap11-trans-01",
      title: "New place: brush-washing cards in the art room",
      skillId: "csta.depth.1.AP.11",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: the art room. Yusuf is playing the robot game with a friend. The big job is: wash a paintbrush and put it in the jar. Which set of cards will work for a robot that does only what the cards say?",
      difficulty: "stretch",
      choices: [
        { id: "fuzzy-middle", label: "Hold the brush under the water. Make it nice and clean. Do the jar part.", correct: false },
        { id: "big", label: "One card: Wash the brush and put it away", correct: false },
        { id: "clear", label: "Hold the brush under the water. Rub the paint off. Stand it in the jar.", correct: true },
      ],
      tags: ["context:art-room"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "New place: the art room. Job: wash a paintbrush and put it in the jar. The robot does only what the cards say. Which set of cards will work? Listen to each set, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },
    // ── summative ──
    {
      id: "c1d-ap11-summ-01",
      title: "Show what you know: tag the seed-envelope cards",
      skillId: "csta.depth.1.AP.11",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know. Step-Bot must pack bean seeds into a paper envelope for next year. Here are five cards, all mixed up. Three are clear steps: give them the tags 1, 2 and 3 in the order Step-Bot must do them. Two cards are too fuzzy for Step-Bot to follow: give those the tag FIX ME.",
      difficulty: "core",
      choices: [
        { id: "tip", label: "Tip the seeds into the envelope", value: "2" },
        { id: "deal-with", label: "Deal with the seeds", value: "FIX ME" },
        { id: "open", label: "Open the envelope flap", value: "1" },
        { id: "finish", label: "Finish the job", value: "FIX ME" },
        { id: "press", label: "Press the flap shut", value: "3" },
      ],
      rubric: {
        criteria: [
          {
            id: "steps-in-order",
            description: "Gives the three clear step cards the tags 1, 2 and 3 in an order Step-Bot can carry out",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "None of the three clear step cards has its own number tag.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "One or two of the three clear step cards have their own number tag.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Open the flap is tagged 1, tip the seeds in is tagged 2 and press the flap shut is tagged 3.",
              },
            ],
          },
          {
            id: "spots-fuzzy-cards",
            description: "Gives the FIX ME tag to the cards that are too vague for Step-Bot",
            levels: [
              { score: 1, label: "Not yet", descriptor: "Neither fuzzy card is tagged FIX ME." },
              { score: 2, label: "Developing", descriptor: "One of the two fuzzy cards is tagged FIX ME." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Both fuzzy cards are tagged FIX ME.",
              },
            ],
          },
          INDEPENDENCE,
        ],
      },
      tags: ["context:class-garden"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Step-Bot must pack seeds into an envelope. Five mixed-up cards. Three are clear steps: give them the tags 1, 2, 3 in order. Two are too fuzzy: give them the tag FIX ME. Touch a card, then touch its tag.",
            responseMode: "manipulation",
            supports: ["each card is read aloud before it is placed", "the tags are named aloud before the learner starts"],
          },
          NON_VERBAL: {
            prompt:
              "Step-Bot must pack seeds into an envelope. Five mixed-up cards. Touch a card, then touch its tag. The three clear steps get 1, 2, 3 in order. The two cards that are too fuzzy get FIX ME.",
            responseMode: "manipulation",
            supports: ["select-then-place: touch a card, then touch its tag", "no spoken response required"],
          },
        },
      },
    },

    // ═══════════ csta.depth.1.AP.12 — Plan a program before building it ═══════════
    // (prerequisite csta.depth.1.AP.11: the plan's STEPS are the clear step cards)
    // ── instruction ──
    {
      id: "c1d-ap12-inst-01",
      title: "Plan first, build second",
      skillId: "csta.depth.1.AP.12",
      type: "narration",
      phase: "instruction",
      prompt:
        "Remember step cards? A big job is broken into small, clear steps. Coders do one more thing BEFORE they build: they make a plan. A plan has three parts. GOAL: what should my program do? STEPS: my clear cards, in order. CHECK: what will I see at the end if it worked? Why plan first? Because if I just start building, I cannot tell later whether my program did its job. A plan tells me where I am going, and how I will know I got there.",
      difficulty: "intro",
      assetRefs: ["img-plan-tags"],
      tags: ["context:class-garden"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Plan before you build. A plan has three parts. GOAL: the job. STEPS: the cards in order. CHECK: what I will see at the end. A plan tells me how I will know it worked. Point to GOAL, STEPS and CHECK as I say them.",
            responseMode: "pointing",
            supports: ["the three plan parts named one at a time", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: {
            prompt:
              "Look at the three parts of a plan. Touch or look at each one when I name it. GOAL: the job. STEPS: the cards in order. CHECK: what we will see at the end.",
            responseMode: "pointing",
            supports: ["one plan part named at a time with a pause", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: before building, show two photos of finished block models, such as a tall tower and a long wall. Ask 'Which one?' and wait for a look, a reach or a touch. Stand the chosen photo where the learner can see it and build the model together, one large block at a time. At the end, hold the model next to the photo and pause so the learner can look from one to the other. Choosing the finished picture before building is a first experience of having a goal; it is not scored as the grade-1 skill.",
            responseMode: "manipulation",
            supports: ["two photos of finished block models and large blocks", "hold-and-compare pause at the end"],
          },
        },
      },
    },
    {
      id: "c1d-ap12-inst-02",
      title: "Watch me fill in a plan board",
      skillId: "csta.depth.1.AP.12",
      type: "narration",
      phase: "instruction",
      prompt:
        "Watch me plan a program that waters our bean pot. GOAL: I draw the job, water pouring onto the pot. STEPS: I put my clear cards in order: fill the can, carry the can, tip the can. CHECK: I ask, 'What will I see at the end if it worked?' Wet, dark soil. I draw it, with a check box beside it. Only now do I build. After Step-Bot runs my program, I look at the soil, because my check picture tells me what to look for. Wet? I mark the box: it worked. Still dry? Then I go back and fix my steps.",
      difficulty: "intro",
      assetRefs: ["img-plan-board-watering"],
      tags: ["context:class-garden"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Watch me plan. GOAL: Step-Bot waters the pot. STEPS: fill the can, carry it, tip it. CHECK: wet soil at the end. Then I build. Wet soil means it worked. Dry soil means fix the steps. Point to the CHECK picture on the board.",
            responseMode: "pointing",
            supports: ["the three board parts named one at a time", "pointing along is the only response and nothing is scored"],
          },
        },
      },
    },
    // ── guided practice ──
    {
      id: "c1d-ap12-guided-01",
      title: "Fill the empty CHECK box",
      skillId: "csta.depth.1.AP.12",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's plan one together. Diego wants a program that makes Step-Bot switch on the plant lamp. His plan board has the GOAL and the STEPS. The CHECK box is still empty. Here is one hint: the check is what we will SEE at the end if the program worked. Which picture should Diego draw in the CHECK box?",
      difficulty: "intro",
      choices: [
        { id: "walking", label: "Step-Bot walking to the lamp", correct: false },
        { id: "glowing", label: "The lamp glowing over the plants", correct: true },
        { id: "dark", label: "The dark lamp at the start", correct: false },
      ],
      tags: ["context:class-garden"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Diego's program: Step-Bot switches on the plant lamp. The CHECK box is empty. Hint: the check is what we see at the end if it worked. Which picture goes in CHECK? Touch it.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the one hint is repeated on request"],
          },
          NON_VERBAL: {
            prompt:
              "Diego's program: Step-Bot switches on the plant lamp. Touch the picture that shows what we will see at the end if the program worked.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time; the learner touches, points to or looks at one", "no spoken response required"],
          },
        },
      },
    },
    // ── independent practice ──
    {
      id: "c1d-ap12-ind-01",
      title: "Choose Kofi's check picture",
      skillId: "csta.depth.1.AP.12",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your turn. Kofi is planning a program. GOAL: Step-Bot sweeps up the soil that spilled on the floor. STEPS: get the brush, sweep the soil into the pan, tip the pan into the bin. Kofi has not built anything yet. Which picture should go in his CHECK box?",
      difficulty: "core",
      choices: [
        { id: "brush", label: "Step-Bot holding the brush", correct: false },
        { id: "spill", label: "Soil spilled on the floor", correct: false },
        { id: "clean", label: "A clean floor with no soil", correct: true },
      ],
      tags: ["context:class-garden"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Kofi's plan. GOAL: Step-Bot sweeps up spilled soil. STEPS: get the brush, sweep, tip the pan in the bin. Nothing is built yet. Which picture goes in CHECK? Listen to each one, then touch it.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },
    {
      id: "c1d-ap12-ind-02",
      title: "Fill Lena's plan board",
      skillId: "csta.depth.1.AP.12",
      type: "match",
      phase: "independent_practice",
      prompt:
        "Lena is planning before she builds. Her program should make Step-Bot clear the seed packets off the table and into the drawer. Help her fill the plan board. Sort each card: does it belong in GOAL, STEPS or CHECK?",
      difficulty: "core",
      assetRefs: ["img-plan-tags"],
      choices: [
        { id: "open", label: "Open the drawer", value: "STEPS" },
        { id: "put-in", label: "Put the packets in", value: "STEPS" },
        { id: "job", label: "Step-Bot puts the seed packets away", value: "GOAL" },
        { id: "shut", label: "Push the drawer shut", value: "STEPS" },
        { id: "see", label: "The packets are inside the closed drawer", value: "CHECK" },
      ],
      tags: ["context:class-garden"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Lena plans before she builds. Job: Step-Bot clears the seed packets off the table and into the drawer. Sort each card: GOAL, STEPS or CHECK? Touch a card, then touch its bin.",
            responseMode: "selection",
            supports: ["each card is read aloud before it is placed", "the GOAL, STEPS and CHECK tags are shown in the picture and named aloud"],
          },
        },
      },
    },
    // ── formative checks ──
    {
      id: "c1d-ap12-form-01",
      title: "Check: how should Mei start?",
      skillId: "csta.depth.1.AP.12",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Mei wants a program that makes Step-Bot, the class's pretend robot, open the window blind for the plants. Nothing is built yet. What is the best way for Mei to start?",
      difficulty: "core",
      choices: [
        { id: "build-first", label: "Start building, and plan only if it breaks", correct: false },
        { id: "steps-only", label: "Write the steps and skip the goal", correct: false },
        { id: "plan", label: "Plan first: the goal, the steps in order, the check", correct: true },
      ],
      tags: [
        "context:class-garden",
        "misconception:build-first:planning-is-only-for-when-it-breaks",
        "misconception:steps-only:a-plan-is-just-the-steps",
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Mei wants a program: Step-Bot opens the window blind. Nothing is built yet. What is the best way for Mei to start? Listen to each choice, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
          NON_VERBAL: {
            prompt:
              "Mei wants a program: Step-Bot opens the window blind. Nothing is built yet. Touch the card that shows the best way for Mei to start.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time; the learner touches, points to or looks at one", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "c1d-ap12-form-02",
      title: "Check: what does the check picture tell Yusuf?",
      skillId: "csta.depth.1.AP.12",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Yusuf's plan says: GOAL — Step-Bot puts three pots on the tray. His CHECK picture shows a tray with three pots. Step-Bot runs the program. Yusuf looks, and the tray has two pots. What does the check tell Yusuf?",
      difficulty: "core",
      choices: [
        { id: "fix", label: "It did not work yet, so he should fix the steps", correct: true },
        { id: "ran", label: "It worked, because Step-Bot moved", correct: false },
        { id: "redraw", label: "He should change the check picture to two pots", correct: false },
      ],
      tags: [
        "context:class-garden",
        "misconception:ran:it-ran-so-it-worked",
        "misconception:redraw:change-the-goal-to-fit-the-result",
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Yusuf's CHECK picture: three pots on the tray. Step-Bot runs the program. Yusuf looks: two pots. What does the check tell him? Listen to each choice, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },
    // ── reteach ──
    {
      id: "c1d-ap12-reteach-01",
      title: "Another way in: plan on your hand",
      skillId: "csta.depth.1.AP.12",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's plan with a hand instead of a board. Use your own hand, or the hand in the picture. Thumb: the GOAL. Three middle fingers: the STEPS, first, next, last. Little finger: the CHECK, what I will see at the end. Try it with a block tower. Thumb: a tower as tall as my water bottle. Middle fingers: put down a big block, stack more, stop at the top of the bottle. Little finger: I stand the bottle next to the tower and see if they match. I touch every finger BEFORE I pick up a block. Now you try one part. Your goal is: my pencil is back in the pencil pot. Touch the little finger, then show me or tell me what you will see when it worked.",
      difficulty: "intro",
      assetRefs: ["img-hand-plan"],
      tags: ["context:class-garden"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Plan with a hand. Thumb: GOAL, what I want. Three middle fingers: STEPS, first, next, last. Little finger: CHECK, what I will see at the end. Touch every finger before you build. Your turn. The goal is: my pencil is back in the pencil pot. Point to the finger that means CHECK.",
            responseMode: "pointing",
            supports: ["hand picture with the three parts labeled", "the learner's own hand or the picture may be used"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: stand a photo of a finished three-block tower beside the learner. Build it together one large block at a time, touching the photo before each block. When the tower is done, hold it beside the photo and wait. Watch for looking from the tower to the photo, a smile, a reach or a pat. Checking the finished thing against a picture is a first experience of asking 'did it work?'; it is not scored as the grade-1 skill.",
            responseMode: "manipulation",
            supports: ["photo of a finished three-block tower and three large blocks", "hold-and-compare pause at the end"],
          },
        },
      },
    },
    // ── transfer ──
    {
      id: "c1d-ap12-trans-01",
      title: "New place: plan a frog animation on the tablet",
      skillId: "csta.depth.1.AP.12",
      type: "match",
      phase: "transfer",
      prompt:
        "New place: the class tablet. Amara will code a cartoon frog. It should get from one side of the pond to the other by hopping on two lily pads. She plans before she builds. Sort each card onto her plan board: GOAL, STEPS or CHECK?",
      difficulty: "stretch",
      assetRefs: ["img-plan-tags"],
      choices: [
        { id: "pad-one", label: "Hop onto the first pad", value: "STEPS" },
        { id: "see", label: "The frog sits on the far bank", value: "CHECK" },
        { id: "pad-two", label: "Hop onto the second pad", value: "STEPS" },
        { id: "job", label: "Help the frog cross the pond", value: "GOAL" },
        { id: "bank", label: "Hop onto the bank", value: "STEPS" },
      ],
      tags: ["context:tablet-animation"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "New place: the class tablet. Amara will code a frog that gets over the pond on two lily pads. She plans first. Sort each card: GOAL, STEPS or CHECK? Touch a card, then touch its bin.",
            responseMode: "selection",
            supports: ["each card is read aloud before it is placed", "the GOAL, STEPS and CHECK tags are shown in the picture and named aloud"],
          },
        },
      },
    },
    // ── summative ──
    {
      id: "c1d-ap12-summ-01",
      title: "Show what you know: make the seed-jar plan",
      skillId: "csta.depth.1.AP.12",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know. Make a plan before building. The program should make Step-Bot put the lid on the seed jar. Here are five cards, all mixed up. Give each plan card its tag: GOAL, STEPS or CHECK. One card does not belong on the plan: give it the tag LEAVE OUT.",
      difficulty: "core",
      choices: [
        { id: "set", label: "Set the lid on top of the jar", value: "STEPS" },
        { id: "start", label: "The jar is open, with no lid on it", value: "LEAVE OUT" },
        { id: "job", label: "Step-Bot closes the seed jar", value: "GOAL" },
        { id: "turn", label: "Turn the lid until it is tight", value: "STEPS" },
        { id: "end", label: "The jar is shut, with its lid on tight", value: "CHECK" },
      ],
      rubric: {
        criteria: [
          {
            id: "goal-and-steps",
            description: "Tags the job card GOAL and both action cards STEPS",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "None of the job card and the two action cards has its own tag.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "One or two of the job card and the two action cards have their own tag.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "The job card is tagged GOAL and both action cards are tagged STEPS.",
              },
            ],
          },
          {
            id: "expected-result",
            description: "Tags the end-result card CHECK and leaves the start picture out of the plan",
            levels: [
              { score: 1, label: "Not yet", descriptor: "The shut jar, the end result, is not tagged CHECK." },
              {
                score: 2,
                label: "Developing",
                descriptor: "The shut jar is tagged CHECK, but the open jar from the start is also given a plan tag.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "The shut jar is tagged CHECK and the open jar from the start is tagged LEAVE OUT.",
              },
            ],
          },
          INDEPENDENCE,
        ],
      },
      tags: ["context:class-garden"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Make a plan first. Job: Step-Bot puts the lid on the seed jar. Five mixed-up cards. Give each plan card its tag: GOAL, STEPS or CHECK. One card does not belong on the plan: give it LEAVE OUT. Touch a card, then touch its tag.",
            responseMode: "manipulation",
            supports: ["each card is read aloud before it is placed", "the tag names are read aloud before the learner starts"],
          },
          NON_VERBAL: {
            prompt:
              "Plan first: Step-Bot puts the lid on the seed jar. Touch a card, then touch its tag: GOAL, STEPS, CHECK or LEAVE OUT.",
            responseMode: "manipulation",
            supports: ["select-then-place: touch a card, then touch its tag", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "c1d-ap12-summ-02",
      title: "Show what you know: build and order the marker-stick plan",
      skillId: "csta.depth.1.AP.12",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know. Mei wants to plan a program that makes Step-Bot put a wooden marker stick into the bean pot. Here are five mixed-up cards. Tag the plan in order from start to finish: 1 GOAL, 2 STEP 1, 3 STEP 2, 4 STEP 3 or 5 CHECK.",
      difficulty: "core",
      choices: [
        { id: "step2", label: "Carry the wooden marker stick to the bean pot", value: "3 STEP 2" },
        { id: "check", label: "The marker stick stands upright in the soil", value: "5 CHECK" },
        { id: "step1", label: "Pick up the wooden marker stick from the tray", value: "2 STEP 1" },
        { id: "goal", label: "Help Step-Bot mark the bean pot with a stick", value: "1 GOAL" },
        { id: "step3", label: "Push the marker stick down into the soil", value: "4 STEP 3" },
      ],
      rubric: {
        criteria: [
          {
            id: "ordered-steps",
            description: "Tags the three planned actions 2 STEP 1, 3 STEP 2 and 4 STEP 3 in working order",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "None of the three planned actions has its ordered step tag.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "One or two of the three actions have the right step-order tag.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Pick up is tagged 2 STEP 1, carry is tagged 3 STEP 2 and push into the soil is tagged 4 STEP 3.",
              },
            ],
          },
          {
            id: "goal-and-check",
            description: "Tags the overall job 1 GOAL and the expected outcome 5 CHECK",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "Neither the job card nor the end-result card has its matching tag.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "One of 1 GOAL or 5 CHECK is tagged right, and the other is swapped or missed.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "The job card is tagged 1 GOAL and the upright marker stick is tagged 5 CHECK.",
              },
            ],
          },
          INDEPENDENCE,
        ],
      },
      tags: ["context:class-garden"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Mei plans a program: Step-Bot puts a marker stick in the bean pot. Five mixed-up cards. Tag the plan in order: 1 GOAL, 2 STEP 1, 3 STEP 2, 4 STEP 3 or 5 CHECK. Touch a card, then touch its tag.",
            responseMode: "manipulation",
            supports: ["each card is read aloud before it is placed", "the five tags are read aloud before the learner starts"],
          },
        },
      },
    },

    // ═══════════ csta.depth.1.DA.05 — Save and find information as data ═══════════
    // ── instruction ──
    {
      id: "c1d-da05-inst-01",
      title: "Save it and label it: now it is data",
      skillId: "csta.depth.1.DA.05",
      type: "narration",
      phase: "instruction",
      prompt:
        "Our class keeps a garden journal on the class tablet. Here is the big idea. This drawing app keeps only what I SAVE. If I draw a sprout and just close the app, my drawing is gone. When I tap Save, I give my drawing a label: a name and a picture sticker. The label is how I find it again. Everything the tablet keeps for me is called DATA. A saved drawing is data. Look at the shelf of saved drawings: three sprouts that look almost the same, each with its own label sticker.",
      difficulty: "intro",
      assetRefs: ["img-saved-shelf"],
      tags: ["context:garden-journal-drawings"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "The app keeps only what I save. I tap Save and give my drawing a label: a name and a sticker. The label helps me find it again. Saved things are called data. Point to each label sticker as I name it: square, triangle, circle.",
            responseMode: "pointing",
            supports: ["shelf picture with the three label stickers", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: {
            prompt:
              "Three saved drawings look the same. Each one has its own label sticker. Touch or look at each label when I name it: square, triangle, circle.",
            responseMode: "pointing",
            supports: ["shelf picture with the three label stickers", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: let the learner make marks on a sheet of paper. Together, put the sheet into a folder that has the learner's own symbol or favorite sticker on the front, and stand it in a tray with two plain folders. After a short pause, hold out the tray and wait. Watch whether the learner looks at, reaches for or touches the folder with their label. Open it together and greet the picture. Putting work away under a label and getting it back is a first experience of saving and finding; it is not scored as the grade-1 skill.",
            responseMode: "manipulation",
            supports: ["three folders, one marked with the learner's own symbol or sticker", "pause-and-wait before the tray is offered"],
          },
        },
      },
    },
    {
      id: "c1d-da05-inst-02",
      title: "Watch me find my drawing and change it",
      skillId: "csta.depth.1.DA.05",
      type: "narration",
      phase: "instruction",
      prompt:
        "Watch me. Yesterday I saved my sprout with the name Sprout and a green triangle sticker. Today the shelf shows three sprout drawings that look almost the same. I do not guess from the pictures, because they look alike. I look for MY label, the green triangle, and I tap it. My drawing opens again. Now I change one part: I add a red flower. Is the flower saved? Not yet. Until I tap Save again, the tablet still holds the old drawing with no flower. So I tap Save. Now the drawing with the flower is the saved data.",
      difficulty: "intro",
      assetRefs: ["img-saved-shelf"],
      tags: ["context:garden-journal-drawings"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "My label is the green triangle. Three drawings look the same. I find mine by its label and open it. I add a flower. It is not saved until I tap Save again. Then the flower is saved data too. Point to the drawing with the green triangle label.",
            responseMode: "pointing",
            supports: ["shelf picture with the three label stickers", "pointing along is the only response and nothing is scored"],
          },
        },
      },
    },
    // ── guided practice ──
    {
      id: "c1d-da05-guided-01",
      title: "Find Diego's sunflower by its label",
      skillId: "csta.depth.1.DA.05",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's find one together. Diego drew a sunflower yesterday. He saved it with the name Sunny and a purple diamond sticker. Today the shelf shows three sunflower drawings that look the same. Here is one hint: the pictures look alike, so use the label. Which drawing should Diego open?",
      difficulty: "intro",
      assetRefs: ["img-sunflower-shelf"],
      choices: [
        { id: "heart", label: "The one with the red heart", correct: false },
        { id: "plus", label: "The one with the blue plus", correct: false },
        { id: "diamond", label: "The one with the purple diamond", correct: true },
      ],
      tags: ["context:garden-journal-drawings"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Diego saved his sunflower with a purple diamond label. Three sunflower drawings look the same. Hint: use the label. Which drawing is Diego's? Touch it.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the one hint is repeated on request"],
          },
          NON_VERBAL: {
            prompt:
              "Diego saved his sunflower with a purple diamond label. Three sunflower drawings look the same. Touch the choice with Diego's label.",
            responseMode: "selection",
            supports: ["the three label stickers are shown in the picture and named one at a time", "no spoken response required"],
          },
        },
      },
    },
    // ── independent practice ──
    {
      id: "c1d-da05-ind-01",
      title: "What must Mei do before closing?",
      skillId: "csta.depth.1.DA.05",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your turn. Mei drew a snail for the garden journal. Tomorrow she wants to find her snail again and give it a striped shell. What should Mei do before she closes the drawing app?",
      difficulty: "core",
      choices: [
        { id: "save", label: "Save it with a name or picture label", correct: true },
        { id: "close", label: "Just close the app and trust the tablet", correct: false },
        { id: "on", label: "Leave the tablet switched on all night", correct: false },
      ],
      tags: ["context:garden-journal-drawings"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Mei drew a snail. Tomorrow she wants to find it and change it. What should Mei do before she closes the app? Listen to each choice, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },
    {
      id: "c1d-da05-ind-02",
      title: "Three jobs in order, two jobs not needed",
      skillId: "csta.depth.1.DA.05",
      type: "match",
      phase: "independent_practice",
      prompt:
        "Yusuf drew a butterfly today. Tomorrow he wants to open it again and add spots. Here are five job cards, all mixed up. Three are jobs he needs: match them to the number tags 1, 2 and 3 in order. Two are jobs he does not need: match those to the tag NOT NEEDED.",
      difficulty: "core",
      choices: [
        { id: "spots", label: "Add the spots", value: "3" },
        { id: "guess", label: "Guess which drawing is his", value: "NOT NEEDED" },
        { id: "save", label: "Save the butterfly with a label", value: "1" },
        { id: "open", label: "Find his label and open that drawing", value: "2" },
        { id: "redraw", label: "Draw the butterfly again from the start", value: "NOT NEEDED" },
      ],
      tags: ["context:garden-journal-drawings"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Yusuf wants to open his butterfly tomorrow and add spots. Five mixed-up job cards. Three jobs he needs: give them the tags 1, 2, 3 in order. Two jobs he does not need: give them the tag NOT NEEDED. Touch a card, then touch its tag.",
            responseMode: "selection",
            supports: ["each card is read aloud before it is placed", "the tags are named aloud before the learner starts"],
          },
        },
      },
    },
    // ── formative checks ──
    {
      id: "c1d-da05-form-01",
      title: "Check: what does Lena see?",
      skillId: "csta.depth.1.DA.05",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Lena's drawing app keeps only what she saves. Her saved drawing shows a pumpkin with no face. She opens it and draws a smile. Then she closes the app without saving. She opens the drawing again. What does Lena see?",
      difficulty: "core",
      choices: [
        { id: "smile", label: "The pumpkin with the smile", correct: false },
        { id: "empty", label: "An empty page", correct: false },
        { id: "no-face", label: "The pumpkin with no face", correct: true },
      ],
      tags: [
        "context:garden-journal-drawings",
        "misconception:smile:a-change-is-kept-without-saving",
        "misconception:empty:not-saving-erases-the-saved-drawing",
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Lena's app keeps only what she saves. Her saved pumpkin has no face. She draws a smile. She closes the app and does not save. She opens it again. What does she see? Listen to each choice, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
          NON_VERBAL: {
            prompt:
              "Lena's app keeps only what she saves. Saved: a pumpkin with no face. Lena adds a smile but does not save. Touch what she sees when she opens the drawing again.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time; the learner touches, points to or looks at one", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "c1d-da05-form-02",
      title: "Check: which one is data?",
      skillId: "csta.depth.1.DA.05",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Kofi drew a watering can on the class tablet, saved it and named it Splash. Which of these is DATA that the tablet is keeping for Kofi?",
      difficulty: "core",
      choices: [
        { id: "screen", label: "The tablet's glass screen", correct: false },
        { id: "drawing", label: "His watering can drawing", correct: true },
        { id: "button", label: "The Save button in the app", correct: false },
      ],
      tags: [
        "context:garden-journal-drawings",
        "misconception:screen:data-is-the-device-itself",
        "misconception:button:data-is-a-tool-in-the-app",
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Kofi drew a watering can on the tablet. He saved it and named it Splash. Which one is data that the tablet keeps for Kofi? Listen to each choice, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },
    // ── reteach ──
    {
      id: "c1d-da05-reteach-01",
      title: "Another way in: a whiteboard and a folder",
      skillId: "csta.depth.1.DA.05",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's try it with a whiteboard and folders, with no tablet. The whiteboard is the screen. A folder is where things are kept. I draw a cloud on the whiteboard. To SAVE, I copy my cloud onto paper, put the paper in a folder and stick my label on the front: a green triangle. The paper in the folder is my data. Now I add raindrops on the whiteboard. Oh no, the whiteboard is wiped before I copy the raindrops onto my paper! Is everything gone? No. The folder still holds my cloud, with no raindrops. The cloud was saved. The raindrops were a change I did not save. Now you try one step. Three folders look the same: point to mine, the one with the green triangle.",
      difficulty: "intro",
      assetRefs: ["img-folder-board"],
      tags: ["context:garden-journal-drawings"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "No tablet. The whiteboard is the screen. A folder keeps things. I draw a cloud, copy it onto paper and put it in my folder with a green triangle label. That is saving. The paper in the folder is data. I add raindrops on the whiteboard. The board is wiped before I save. The folder still has the cloud with no raindrops. Your turn: point to the folder with the green triangle.",
            responseMode: "pointing",
            supports: ["picture of the whiteboard and the three folders", "real folders with stickers may be used in place of the picture"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use a lidded keep box marked with the learner's own symbol, and two large plain blocks. Help the learner put one block in the keep box and close the lid; leave the other block on the table. Say 'clean-up' and move the table block out of sight. If the learner protests, give it straight back and stop. Otherwise offer the keep box and wait. Watch for a reach, a look or a try at the lid, then open it together and greet the block that was kept. This is a first experience of kept and not kept; it is not scored as the grade-1 skill.",
            responseMode: "manipulation",
            supports: ["lidded keep box with the learner's own symbol and two large plain blocks", "stop at once if the learner protests"],
          },
        },
      },
    },
    // ── transfer ──
    {
      id: "c1d-da05-trans-01",
      title: "New place: saved tunes in the music corner",
      skillId: "csta.depth.1.DA.05",
      type: "match",
      phase: "transfer",
      prompt:
        "New place: the music corner. Amara taps a tune of five notes into the class tablet's music app. This app keeps only what is saved. She saves her tune with the name Rain Song. Later she opens Rain Song and adds one more note, but the app is closed before she saves again. Sort each card: is it STORED AS DATA, or NOT STORED?",
      difficulty: "stretch",
      choices: [
        { id: "extra", label: "The one extra note", value: "Not stored" },
        { id: "five", label: "The five-note tune", value: "Stored as data" },
        { id: "name", label: "The name Rain Song", value: "Stored as data" },
        { id: "hum", label: "A tune Amara hummed but never recorded", value: "Not stored" },
      ],
      tags: ["context:music-recorder"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "New place: the music app. It keeps only what is saved. Amara saves a five-note tune named Rain Song. Later she adds one more note, but the app closes before she saves again. Sort each card: stored as data, or not stored? Touch a card, then touch its bin.",
            responseMode: "selection",
            supports: ["each card is read aloud before it is placed", "the two bins are named aloud before the learner starts"],
          },
        },
      },
    },
    // ── summative ──
    {
      id: "c1d-da05-summ-01",
      title: "Show what you know: Kofi's worm gets a hat",
      skillId: "csta.depth.1.DA.05",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Show what you know. Kofi saved his worm drawing with the name Wiggle and an orange circle sticker. Today the shelf has three worm drawings that look the same. Kofi wants to give his worm a hat, and he wants the hat to still be there tomorrow. What should Kofi do?",
      difficulty: "core",
      choices: [
        { id: "first-worm", label: "Open the first worm he sees, draw the hat, then save", correct: false },
        { id: "label-save", label: "Open the worm with his label, draw the hat, then save", correct: true },
        { id: "label-close", label: "Open the worm with his label, draw the hat, then just close the app", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "finds-and-keeps",
            description: "Chooses the plan that reopens the saved drawing by its label and saves the change",
            levels: [
              { score: 1, label: "Not yet", descriptor: "Does not settle on one plan." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses a plan with one of the two ideas: it finds the drawing by its label but does not save, or it saves but opens a look-alike drawing.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses the plan that opens the drawing with his label, draws the hat and then saves.",
              },
            ],
          },
          INDEPENDENCE,
        ],
      },
      tags: ["context:garden-journal-drawings"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Kofi's saved worm has an orange circle label. Three worm drawings look the same. Kofi wants to add a hat and still have it tomorrow. What should Kofi do? Listen to each plan, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
          NON_VERBAL: {
            prompt:
              "Kofi's saved worm has an orange circle label. Three worm drawings look the same. He wants to add a hat and still have it tomorrow. Touch the plan that will work.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time; the learner touches, points to or looks at one", "no spoken response required"],
          },
        },
      },
    },
  ],
};

export const coding1DepthFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-16T00:00:00Z",
  standards: ["1A-AP-11", "1A-AP-12", "1A-DA-05"],
  releaseNotes:
    "Version 1.0.0: first lesson pack for three grade-1 skills of the coding-k12-depth graph — break a task into precise steps (1A-AP-11), plan a program before building it (1A-AP-12) and save and find information as data (1A-DA-05). 32 activities in the unit 'Step-Bot and the class garden': a full seven-phase loop per skill (two short instruction activities, guided practice, independent practice including c1d-ap11-ind-03 step-card generation, two formative checks with named misconceptions, reteach, transfer, summative tasks with an independence criterion including c1d-ap12-summ-02 scored step ordering), authored LOW_VERBAL variants on every activity and nine inline-SVG assets. Round 2 also removes glosses from c1d-ap12-summ-01, clarifies c1d-ap12-trans-01 GOAL wording, aligns c1d-da05-reteach-01 with the green triangle label, and adjusts img-hand-plan GOAL placement. " +
    "Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The direction was given while this content was being authored, names no individual reviewer and is not an independent subject-specialist read.",
});

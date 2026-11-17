/**
 * Coding — Grade 2 depth skills — Fall 2026 (K12-7).
 *
 * Lessons for the three grade-2 skills of the reviewed graph
 * `coding-k12-depth` that had assessment items but no lesson:
 *
 *   csta.depth.2.AP.13  Give credit for ideas I borrow                    (CSTA 1A-AP-13)
 *   csta.depth.2.AP.15  Describe how I built and improved my program      (CSTA 1A-AP-15)
 *   csta.depth.2.NI.04  Use passwords to protect information              (CSTA 1A-NI-04)
 *
 * CSTA Level 1A is a K-2 band standard; this sequence teaches these three
 * at grade 2. Nothing here is a kindergarten lesson and no skill is
 * relabeled.
 *
 * Unit through-line: "The Robot Dance Show". Each child builds a short
 * program that makes Zip, a cartoon robot, dance. Some parts are borrowed
 * from classmates and shared shelves and are credited honestly (AP.13); the
 * children tell how a show was planned, built, tested and fixed, using the
 * words sequence, repeat and error (AP.15, which builds on the grade-1 plan
 * board); and each show is kept in its maker's own pretend account, Show
 * Locker, protected by a practice secret (NI.04, which builds on grade-1
 * saved data).
 *
 * Password safety (NI.04): every secret in this pack is a made-up practice
 * secret for a pretend account. No activity asks for, hints at or accepts a
 * real password; every NI.04 response is a selection or a sort, never typed
 * or spoken text. Private handling is taught as: not shared with peers, not
 * posted; a trusted adult may help.
 *
 * Every taught skill carries the full seven-phase loop in this order:
 * instruction (the idea, then a worked example), guided practice, independent
 * practice (two forms), formative check (two forms), reteach, transfer,
 * summative.
 *
 * Prerequisite probes: AP.15 and NI.04 have grade-1 prerequisites
 * (csta.depth.1.AP.12 and csta.depth.1.DA.05) that are TAUGHT in
 * `coding-1-depth-fall-2026`. The planner can only probe a prerequisite the
 * same pack carries a formative check for, so this pack carries two short
 * formative checks for each of those grade-1 skills, under their true skill
 * ids, as new equivalent forms. They are readiness checks only; this pack
 * does not teach those two skills.
 *
 * Keyed tasks are selections, sorts and tag placements. The step renderer
 * shuffles choices per step/session and orders bins naturally (not by first
 * card); the key sits in varied authored positions too, cards are authored
 * out of solution order, and every sort / tag task has a tag shared by two or
 * more cards (a card-1-to-bin-1, card-2-to-bin-2 habit never solves a task).
 *
 * Every activity declares STANDARD, SUPPORTED and LOW_VERBAL — the levels
 * the `pixel` tutor serves — with an authored LOW_VERBAL variant. The
 * publish floor also requires pack-level coverage of NON_VERBAL and
 * PRE_SYMBOLIC; those variants are authored on a stated subset only (see
 * `levelAdaptations`) and no loop is claimed there.
 *
 * Agent-authored. See docs/curriculum/k12-7/review/coding-2-depth-fall-2026.md.
 */
import type { ContentPack, RubricCriterion } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const CREDITS_BOARD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 130'><rect x='6' y='6' width='288' height='118' rx='10' fill='#fdf6e3' stroke='#8a6400' stroke-width='2'/><text x='150' y='27' font-family='sans-serif' font-size='15' text-anchor='middle' fill='#402f00' font-weight='bold'>CREDITS</text><rect x='22' y='40' width='22' height='16' rx='3' fill='#3399cc'/><circle cx='29' cy='47' r='2' fill='#fff'/><circle cx='37' cy='47' r='2' fill='#fff'/><rect x='26' y='58' width='14' height='12' rx='2' fill='#3399cc'/><text x='56' y='60' font-family='sans-serif' font-size='12' text-anchor='start' fill='#123'>robot picture</text><text x='166' y='60' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#555'>by</text><rect x='186' y='42' width='96' height='28' rx='6' fill='#fff' stroke='#33699c' stroke-width='2'/><text x='234' y='61' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#123' font-weight='bold'>Zainab</text><rect x='20' y='92' width='8' height='12' rx='2' fill='#e67e22'/><rect x='30' y='86' width='8' height='12' rx='2' fill='#e67e22'/><rect x='40' y='92' width='8' height='12' rx='2' fill='#e67e22'/><text x='56' y='102' font-family='sans-serif' font-size='12' text-anchor='start' fill='#123'>dance steps</text><text x='166' y='102' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#555'>by</text><rect x='186' y='84' width='96' height='28' rx='6' fill='#fff' stroke='#33699c' stroke-width='2'/><text x='234' y='103' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#123' font-weight='bold'>Me</text></svg>`;
const MADE_OR_SHARED_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 110'><rect x='8' y='8' width='134' height='94' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='75' y='30' font-family='sans-serif' font-size='14' text-anchor='middle' fill='#123' font-weight='bold'>I made it</text><line x1='54' y1='82' x2='96' y2='48' stroke='#f9c22e' stroke-width='9' stroke-linecap='round'/><line x1='54' y1='82' x2='50' y2='85' stroke='#333' stroke-width='5' stroke-linecap='round'/><rect x='158' y='8' width='134' height='94' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='225' y='30' font-family='sans-serif' font-size='14' text-anchor='middle' fill='#123' font-weight='bold'>Shared with me</text><circle cx='186' cy='56' r='8' fill='#ffe0bd' stroke='#333' stroke-width='2'/><circle cx='264' cy='56' r='8' fill='#ffe0bd' stroke='#333' stroke-width='2'/><rect x='216' y='44' width='18' height='18' rx='3' fill='#e86a92' stroke='#9b2c50' stroke-width='2'/><line x1='200' y1='74' x2='246' y2='74' stroke='#333' stroke-width='2'/><polygon points='245,70 245,78 252,74' fill='#333'/><text x='186' y='92' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#036'>friend</text><text x='264' y='92' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#036'>me</text></svg>`;
const POSTER_NAME_TAGS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 140'><rect x='8' y='8' width='212' height='124' fill='#fff' stroke='#888' stroke-width='2'/><polygon points='28,62 70,62 62,76 36,76' fill='#4a90d9'/><polygon points='48,30 48,58 66,58' fill='#fff' stroke='#4a90d9' stroke-width='2'/><rect x='26' y='94' width='46' height='22' rx='4' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='49' y='110' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#123' font-weight='bold'>Me</text><polygon points='114.0,37.0 118.1,48.3 130.2,48.7 120.7,56.2 124.0,67.8 114.0,61.0 104.0,67.8 107.3,56.2 97.8,48.7 109.9,48.3' fill='#f9c22e' stroke='#d4a017' stroke-width='2'/><rect x='91' y='94' width='46' height='22' rx='4' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='114' y='110' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#123' font-weight='bold'>Jun</text><circle cx='180' cy='42' r='7' fill='#e86a92'/><circle cx='191' cy='50' r='7' fill='#e86a92'/><circle cx='187' cy='63' r='7' fill='#e86a92'/><circle cx='173' cy='63' r='7' fill='#e86a92'/><circle cx='169' cy='50' r='7' fill='#e86a92'/><circle cx='180' cy='54' r='6' fill='#f9c22e'/><rect x='157' y='94' width='46' height='22' rx='4' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='180' y='110' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#123' font-weight='bold'>?</text><rect x='236' y='30' width='74' height='22' rx='4' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='273' y='46' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#123' font-weight='bold'>Priya</text><rect x='236' y='66' width='74' height='22' rx='4' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='273' y='82' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#123' font-weight='bold'>Me</text><text x='273' y='112' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#036'>name tags</text></svg>`;
const PROJECT_SNAPSHOTS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 348 130'><rect x='6' y='8' width='80' height='114' rx='8' fill='#fff' stroke='#666' stroke-width='2'/><text x='46' y='26' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#1d4e79' font-weight='bold'>1 PLAN</text><text x='46' y='46' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#555'>goal:</text><text x='46' y='62' font-family='sans-serif' font-size='9' text-anchor='middle' fill='#123'>spin, spin, spin,</text><text x='46' y='76' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#123'>then bow</text><line x1='38' y1='88' x2='38' y2='112' stroke='#333' stroke-width='3' stroke-linecap='round'/><polygon points='38,88 58,94 38,100' fill='#e23b2e'/><rect x='92' y='8' width='80' height='114' rx='8' fill='#fff' stroke='#666' stroke-width='2'/><text x='132' y='26' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#1d4e79' font-weight='bold'>2 BUILD</text><rect x='100' y='44' width='30' height='24' rx='4' fill='#3399cc'/><text x='115' y='60' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#fff'>spin</text><rect x='134' y='44' width='30' height='24' rx='4' fill='#3399cc'/><text x='149' y='60' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#fff'>bow</text><text x='132' y='100' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#1d4e79' font-weight='bold'>sequence</text><rect x='178' y='8' width='80' height='114' rx='8' fill='#fff' stroke='#666' stroke-width='2'/><text x='218' y='26' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#1d4e79' font-weight='bold'>3 TEST</text><text x='218' y='48' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#123'>one spin only</text><g stroke='#c0392b' stroke-width='4' stroke-linecap='round'><line x1='209' y1='61' x2='227' y2='79'/><line x1='227' y1='61' x2='209' y2='79'/></g><text x='218' y='104' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#c0392b' font-weight='bold'>error</text><rect x='264' y='8' width='80' height='114' rx='8' fill='#fff' stroke='#666' stroke-width='2'/><text x='304' y='26' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#1d4e79' font-weight='bold'>4 FIX</text><rect x='274' y='38' width='60' height='44' rx='6' fill='#e67e22' stroke='#a65210' stroke-width='2'/><text x='304' y='53' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#fff' font-weight='bold'>repeat 3</text><rect x='286' y='58' width='36' height='18' rx='4' fill='#3399cc'/><text x='304' y='71' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#fff'>spin</text><text x='304' y='104' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#a65210' font-weight='bold'>repeat</text></svg>`;
const CODING_WORDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 110'><rect x='8' y='8' width='88' height='94' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='52' y='28' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#1d4e79' font-weight='bold'>sequence</text><rect x='16' y='44' width='20' height='20' rx='4' fill='#3399cc'/><text x='26' y='59' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#fff' font-weight='bold'>1</text><rect x='42' y='44' width='20' height='20' rx='4' fill='#3399cc'/><text x='52' y='59' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#fff' font-weight='bold'>2</text><rect x='68' y='44' width='20' height='20' rx='4' fill='#3399cc'/><text x='78' y='59' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#fff' font-weight='bold'>3</text><text x='52' y='90' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#036'>steps in order</text><rect x='106' y='8' width='88' height='94' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='150' y='28' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#a65210' font-weight='bold'>repeat</text><path d='M150 43 A13 13 0 1 1 137.8 51.6' fill='none' stroke='#e67e22' stroke-width='4' stroke-linecap='round'/><polygon points='139.8,44.5 132.6,50 142.9,53.4' fill='#e67e22'/><text x='150' y='90' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#036'>do it again</text><rect x='204' y='8' width='88' height='94' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='248' y='28' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#c0392b' font-weight='bold'>error</text><g stroke='#c0392b' stroke-width='4' stroke-linecap='round'><line x1='238' y1='46' x2='258' y2='66'/><line x1='258' y1='46' x2='238' y2='66'/></g><text x='248' y='90' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#036'>does not match</text></svg>`;
const BRIDGE_STORY_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 128'><rect x='8' y='8' width='100' height='112' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='58' y='26' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#1d4e79' font-weight='bold'>FIRST</text><rect x='18' y='72' width='16' height='26' fill='#b0c4de' stroke='#5a7ba6' stroke-width='2'/><rect x='82' y='72' width='16' height='26' fill='#b0c4de' stroke='#5a7ba6' stroke-width='2'/><line x1='34' y1='72' x2='82' y2='72' stroke='#555' stroke-width='3' stroke-dasharray='5,4'/><rect x='48' y='46' width='20' height='9' rx='3' fill='#e23b2e'/><circle cx='53' cy='57' r='3' fill='#333'/><circle cx='63' cy='57' r='3' fill='#333'/><text x='58' y='113' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#036'>plan</text><rect x='115' y='8' width='100' height='112' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='165' y='26' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#1d4e79' font-weight='bold'>NEXT</text><rect x='125' y='72' width='16' height='26' fill='#b0c4de' stroke='#5a7ba6' stroke-width='2'/><rect x='189' y='72' width='16' height='26' fill='#b0c4de' stroke='#5a7ba6' stroke-width='2'/><path d='M141 72 Q165 104 189 72' fill='none' stroke='#555' stroke-width='3'/><rect x='155' y='72' width='20' height='9' rx='3' fill='#e23b2e'/><circle cx='160' cy='83' r='3' fill='#333'/><circle cx='170' cy='83' r='3' fill='#333'/><g stroke='#c0392b' stroke-width='4' stroke-linecap='round'><line x1='157' y1='40' x2='173' y2='56'/><line x1='173' y1='40' x2='157' y2='56'/></g><text x='165' y='113' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#036'>test: it sagged</text><rect x='222' y='8' width='100' height='112' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='272' y='26' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#1d4e79' font-weight='bold'>LAST</text><rect x='232' y='72' width='16' height='26' fill='#b0c4de' stroke='#5a7ba6' stroke-width='2'/><rect x='296' y='72' width='16' height='26' fill='#b0c4de' stroke='#5a7ba6' stroke-width='2'/><polyline points='248,72 254,66 260,72 266,66 272,72 278,66 284,72 290,66 296,72' fill='none' stroke='#555' stroke-width='3'/><rect x='262' y='52' width='20' height='9' rx='3' fill='#e23b2e'/><circle cx='267' cy='63' r='3' fill='#333'/><circle cx='277' cy='63' r='3' fill='#333'/><path d='M264 40 l4.800000000000001 5.6000000000000005 l9.600000000000001 -11.200000000000001' fill='none' stroke='#2e7d32' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'/><text x='272' y='113' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#036'>fix: folded paper</text></svg>`;
const PRACTICE_SECRETS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 130'><rect x='8' y='14' width='98' height='102' rx='10' fill='#eef4ff' stroke='#33699c' stroke-width='2'/><text x='57' y='36' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#1d4e79' font-weight='bold'>Show Locker</text><path d='M47 66 v-8 a10 10 0 0 1 20 0 v8' fill='none' stroke='#8a6400' stroke-width='4'/><rect x='41' y='66' width='32' height='26' rx='4' fill='#f5b301' stroke='#8a6400' stroke-width='2'/><circle cx='57' cy='77' r='3' fill='#402f00'/><text x='57' y='108' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#036'>pretend account</text><rect x='118' y='14' width='194' height='46' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='130' y='36' font-family='sans-serif' font-size='16' text-anchor='start' fill='#123' font-weight='bold'>fun</text><text x='130' y='53' font-family='sans-serif' font-size='10' text-anchor='start' fill='#c0392b'>short, easy to guess</text><g stroke='#c0392b' stroke-width='4' stroke-linecap='round'><line x1='282' y1='29' x2='298' y2='45'/><line x1='298' y1='29' x2='282' y2='45'/></g><rect x='118' y='70' width='194' height='46' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='130' y='91' font-family='sans-serif' font-size='13' text-anchor='start' fill='#123' font-weight='bold'>jelly-rocket-snail-drum</text><text x='130' y='108' font-family='sans-serif' font-size='10' text-anchor='start' fill='#2e7d32'>long, hard to guess</text><path d='M280 100 l4.800000000000001 5.6000000000000005 l9.600000000000001 -11.200000000000001' fill='none' stroke='#2e7d32' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'/></svg>`;
const PRACTICE_SIGNIN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 130'><rect x='8' y='8' width='304' height='114' rx='10' fill='#eef4ff' stroke='#33699c' stroke-width='2'/><text x='160' y='28' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#1d4e79' font-weight='bold'>Mateo's Show Locker (pretend sign-in)</text><rect x='24' y='40' width='176' height='30' rx='6' fill='#fff' stroke='#9bb7d4' stroke-width='2'/><text x='30' y='59' font-family='sans-serif' font-size='10' fill='#555'>Practice secret:</text><rect x='118' y='46' width='76' height='18' rx='4' fill='#fffbe8' stroke='#c8a05c' stroke-width='1.5' stroke-dasharray='4,2'/><text x='156' y='59' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#8a6400' font-weight='bold'>?</text><rect x='212' y='40' width='84' height='30' rx='6' fill='#2e7d32'/><text x='254' y='59' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#fff' font-weight='bold'>Sign in</text><rect x='24' y='82' width='152' height='26' rx='6' fill='#fffbe8' stroke='#c8a05c' stroke-width='1.5'/><text x='100' y='99' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#036'>Sign out when done</text><text x='242' y='99' font-family='sans-serif' font-size='10' text-anchor='middle' fill='#555'>Never a real password</text></svg>`;
const LOCKED_OPEN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 120'><rect x='8' y='8' width='134' height='104' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><path d='M63 52 v-10 a12 12 0 0 1 24 0 v10' fill='none' stroke='#8a6400' stroke-width='5'/><rect x='55' y='52' width='40' height='32' rx='5' fill='#f5b301' stroke='#8a6400' stroke-width='2'/><circle cx='75' cy='66' r='4' fill='#402f00'/><text x='75' y='102' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#2e7d32' font-weight='bold'>stays safe</text><rect x='158' y='8' width='134' height='104' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><path d='M213 52 v-16 a12 12 0 0 1 24 0' fill='none' stroke='#8a6400' stroke-width='5' stroke-linecap='round'/><rect x='205' y='52' width='40' height='32' rx='5' fill='#f5b301' stroke='#8a6400' stroke-width='2'/><circle cx='225' cy='66' r='4' fill='#402f00'/><text x='225' y='102' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#c0392b' font-weight='bold'>others could get in</text></svg>`;
const KNOCK_PATTERNS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 322 90'><rect x='8' y='8' width='90' height='74' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='53' y='28' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#1d4e79' font-weight='bold'>Knock 1</text><rect x='35' y='44' width='36' height='24' rx='12' fill='#cfe3f5' stroke='#33699c' stroke-width='2'/><text x='53' y='60' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#123'>tap</text><rect x='106' y='8' width='208' height='74' rx='8' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='210' y='28' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#1d4e79' font-weight='bold'>Knock 2</text><rect x='112' y='44' width='36' height='24' rx='12' fill='#cfe3f5' stroke='#33699c' stroke-width='2'/><text x='130' y='60' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#123'>tap</text><rect x='152' y='44' width='36' height='24' rx='12' fill='#cfe3f5' stroke='#33699c' stroke-width='2'/><text x='170' y='60' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#123'>tap</text><rect x='192' y='44' width='36' height='24' rx='12' fill='#cfe3f5' stroke='#33699c' stroke-width='2'/><text x='210' y='60' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#123'>clap</text><rect x='232' y='44' width='36' height='24' rx='12' fill='#cfe3f5' stroke='#33699c' stroke-width='2'/><text x='250' y='60' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#123'>stomp</text><rect x='272' y='44' width='36' height='24' rx='12' fill='#cfe3f5' stroke='#33699c' stroke-width='2'/><text x='290' y='60' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#123'>tap</text></svg>`;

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
  id: "coding-2-depth-fall-2026",
  title: "Coding — Grade 2 — Credit, Build Stories and Passwords — Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "coding",
  gradeBand: "2",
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
        "Every prompt is read aloud and shown with credits-board, snapshot or practice-secret pictures. Learners answer by choosing a card, sorting cards into named bins or giving each card a tag. Nothing has to be read, typed or written by the learner and nothing is timed. No real password is ever asked for.",
      supports: ["read-aloud prompt audio with replay", "a picture of the board, snapshots or cards on the tasks that name one"],
      responseModes: ["selection", "manipulation"],
    },
    SUPPORTED: {
      description:
        "The same tasks and the same prompts, with one idea given at a time: the worked example is shown again before practice, the choices are read one by one and extra thinking time is always on. Modeling or pointing to an answer choice for the learner is help: it is recorded as support, never as independent work.",
      supports: ["worked example shown again before practice", "choices read aloud one at a time", "extra thinking time"],
      responseModes: ["selection", "pointing", "manipulation"],
    },
    LOW_VERBAL: {
      description:
        "Every activity has a re-authored prompt in short phrases that still asks the whole question. The learner answers by touching or pointing to a card, a tag or a bin; no spoken answer is needed and every keyed task stays a scorable selection or placement.",
      supports: ["short-phrase prompt audio", "choices, cards and bins read aloud one at a time before answering", "touching or pointing accepted for every answer"],
      responseModes: ["selection", "pointing", "manipulation"],
    },
    NON_VERBAL: {
      description:
        "Speech-free variants are authored for each taught skill's instruction, guided practice, first formative check and exit task — not for the whole loop. On those activities the learner answers by touching, looking at or placing a card and no spoken response is ever required. The pixel tutor does not serve this level, so no complete lesson is claimed here.",
      supports: ["choices read aloud one at a time; touch, point or look to answer", "no spoken response required"],
      responseModes: ["selection", "pointing", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Facilitator-led real-object routines are authored for each taught skill's instruction and reteach only: linking a made thing to the person who made it, trying a build, seeing it fall and changing one thing, and opening a box with the learner's own key card. They are shared participation routines observed by the adult and are not scored as the grade-2 skill. No real password is involved.",
      supports: ["real-object kit named in each facilitator script", "pause-and-wait observation after each single action"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-credits-board",
      kind: "inline_svg",
      src: CREDITS_BOARD_SVG,
      alt: "A credits board with two rows. Robot picture: the name card says Zainab. Dance steps: the name card says Me.",
    },
    {
      id: "img-made-or-shared",
      kind: "inline_svg",
      src: MADE_OR_SHARED_SVG,
      alt: "Two cards. The left card says I made it and shows a pencil. The right card says Shared with me and shows a picture passing from a friend to me.",
    },
    {
      id: "img-poster-name-tags",
      kind: "inline_svg",
      src: POSTER_NAME_TAGS_SVG,
      alt: "A paper poster with three pieces. A boat has a name tag that says Me. A star has a name tag that says Jun. A flower has a blank tag with a question mark. Two loose name tags lie beside the poster: Priya and Me.",
    },
    {
      id: "img-project-snapshots",
      kind: "inline_svg",
      src: PROJECT_SNAPSHOTS_SVG,
      alt: "Four project snapshots in order. 1 Plan: the goal is spin, spin, spin, then bow. 2 Build: two cards in a row, spin then bow, labeled sequence. 3 Test: one spin only, marked with a red cross and labeled error. 4 Fix: a repeat 3 card wrapped around the spin card, labeled repeat.",
    },
    {
      id: "img-coding-words",
      kind: "inline_svg",
      src: CODING_WORDS_SVG,
      alt: "Three coding word cards. Sequence: boxes numbered 1, 2, 3, meaning steps in order. Repeat: a loop arrow, meaning do it again. Error: a red cross, meaning the result does not match.",
    },
    {
      id: "img-bridge-story",
      kind: "inline_svg",
      src: BRIDGE_STORY_SVG,
      alt: "Three story cards. First: a plan drawing of a paper bridge between two books, with a toy car. Next: the test, where the paper bridge sags under the car, marked with a red cross. Last: the fix, a folded zigzag paper bridge that holds the car, marked with a green check.",
    },
    {
      id: "img-practice-secrets",
      kind: "inline_svg",
      src: PRACTICE_SECRETS_SVG,
      alt: "A pretend account called Show Locker with a padlock, next to two practice secret cards. The card fun is marked with a red cross: short, easy to guess. The card jelly-rocket-snail-drum is marked with a green check: long, hard to guess.",
    },
    {
      id: "img-practice-signin",
      kind: "inline_svg",
      src: PRACTICE_SIGNIN_SVG,
      alt: "A pretend sign-in card for Mateo's Show Locker with a dotted practice secret box showing a question mark, a green Sign in button, a Sign out when done reminder, and a note saying Never a real password.",
    },
    {
      id: "img-locked-open",
      kind: "inline_svg",
      src: LOCKED_OPEN_SVG,
      alt: "Two pictures. On the left, a closed padlock labeled stays safe. On the right, an open padlock labeled others could get in.",
    },
    {
      id: "img-knock-patterns",
      kind: "inline_svg",
      src: KNOCK_PATTERNS_SVG,
      alt: "Two knock cards. Knock 1 is a single tap. Knock 2 is a pattern of five sounds: tap, tap, clap, stomp, tap.",
    },
  ],
  activities: [
    // ═══════════ csta.depth.2.AP.13 — Give credit for ideas I borrow ═══════════
    // ── instruction ──
    {
      id: "c2d-ap13-inst-01",
      title: "Borrowing is fine — say whose it is",
      skillId: "csta.depth.2.AP.13",
      type: "narration",
      phase: "instruction",
      prompt:
        "Our class is making Robot Dance Show programs. Here is something every coder does: borrow. A friend draws a picture and says you can use it. A classmate shares a great idea. Borrowing is a good way to build. The fair thing is to say whose it is. That is called giving CREDIT. A credits board is like the list of names at the end of a show: beside each part, it shows who made it. If I made a part, my card goes there. If someone shared it with me, their card goes there. A credit is a thank-you that tells the truth.",
      difficulty: "intro",
      assetRefs: ["img-made-or-shared"],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Coders borrow. A friend shares a picture or an idea. Borrowing is fine. The fair thing is to say whose it is. That is giving credit. My part gets my card. A shared part gets its maker's card. Point to 'I made it'. Point to 'Shared with me'.",
            responseMode: "pointing",
            supports: ["the two cards named one at a time", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: {
            prompt:
              "Look at the two cards. One means: I made it. One means: someone shared it with me. Touch or look at each card when I name it.",
            responseMode: "pointing",
            supports: ["one card named at a time with a pause", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: with a familiar helper beside you, put two just-made things in front of the learner: a block stack the helper built and a picture the learner marked. Touch each one and gesture to its maker: 'Yours. Theirs.' Then hold up the helper's block stack and wait. Watch whether the learner looks toward, turns to or reaches toward the person who made it. Hand the stack back to its maker with a thank-you. Linking a thing to the person who made it is a first experience of credit; it is not scored as the grade-2 skill.",
            responseMode: "gesture",
            supports: ["one thing made by a helper and one made by the learner", "pause-and-wait after the object is held up"],
          },
        },
      },
    },
    {
      id: "c2d-ap13-inst-02",
      title: "Watch me fill in my credits board",
      skillId: "csta.depth.2.AP.13",
      type: "narration",
      phase: "instruction",
      prompt:
        "Watch me. I built the dance steps for Zip the robot myself. But the picture of Zip? Zainab drew it, and she said I could use it. I go through my program one part at a time and ask, 'Did I make this, or did someone share it with me?' Robot picture: Zainab made it, so I put Zainab's card beside it. Dance steps: I made them, so I put my own card there. I check every part, because if the board showed only my name, people would think I drew Zip too, and that would not be true.",
      difficulty: "intro",
      assetRefs: ["img-credits-board"],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "I made the dance steps. Zainab drew the robot picture and let me use it. On the credits board: robot picture, Zainab's card. Dance steps, my card. Now the board tells the truth. Point to the card beside the robot picture.",
            responseMode: "pointing",
            supports: ["credits board rows named one at a time", "pointing along is the only response and nothing is scored"],
          },
        },
      },
    },
    // ── guided practice ──
    {
      id: "c2d-ap13-guided-01",
      title: "Whose card goes beside the curtain?",
      skillId: "csta.depth.2.AP.13",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's do one together. Mateo's show has a starry curtain picture that Jun painted. Mateo made up the spinning move himself. Now he is filling in his credits board. Here is one hint: for each part, ask 'Who made this?' Whose card goes beside the curtain picture?",
      difficulty: "intro",
      assetRefs: ["img-made-or-shared"],
      choices: [
        { id: "mateo", label: "Mateo's card", correct: false },
        { id: "jun", label: "Jun's card", correct: true },
        { id: "none", label: "No card at all", correct: false },
      ],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Jun painted the curtain picture. Mateo made the spinning move. Mateo fills in his credits board. Hint: ask, who made this part? Whose card goes beside the curtain picture? Touch it.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the one hint is repeated on request"],
          },
          NON_VERBAL: {
            prompt:
              "Jun painted the curtain picture for Mateo's show. Mateo made the spinning move. Touch the card that goes beside the curtain picture on the credits board.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time; the learner touches, points to or looks at one", "no spoken response required"],
          },
        },
      },
    },
    // ── independent practice ──
    {
      id: "c2d-ap13-ind-01",
      title: "Credit for the rainbow floor",
      skillId: "csta.depth.2.AP.13",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your turn. Priya coded all the jumps in her dance show herself. The rainbow floor picture came from the school's shared picture shelf, where pictures are put for classes to use. Which card belongs beside the rainbow floor on Priya's credits board?",
      difficulty: "core",
      choices: [
        { id: "priya", label: "Priya's own card", correct: false },
        { id: "friend", label: "Her best friend's card", correct: false },
        { id: "shelf", label: "The picture shelf card", correct: true },
      ],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Priya coded the jumps herself. The rainbow floor picture came from the school's shared picture shelf. Which card goes beside the rainbow floor on the credits board? Listen to each card, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },
    {
      id: "c2d-ap13-ind-02",
      title: "Made by Theo, or shared with him?",
      skillId: "csta.depth.2.AP.13",
      type: "match",
      phase: "independent_practice",
      prompt:
        "Theo is checking his dance show one part at a time. Sort each part into a bin: did THEO MAKE IT, or was it SHARED WITH HIM?",
      difficulty: "core",
      assetRefs: ["img-made-or-shared"],
      choices: [
        { id: "hat", label: "The robot's hat, which Theo drew", value: "Theo made it" },
        { id: "wiggle", label: "The wiggle move idea from Aiyana", value: "Shared with him" },
        { id: "sky", label: "The sky picture from the picture shelf", value: "Shared with him" },
        { id: "order", label: "The order of the moves, which Theo chose", value: "Theo made it" },
      ],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Theo checks each part of his show. Sort each part: did Theo make it, or was it shared with him? Touch a part, then touch its bin.",
            responseMode: "selection",
            supports: ["each part is read aloud before it is placed", "the two bins match the two cards in the picture and are named aloud"],
          },
        },
      },
    },
    // ── formative checks ──
    {
      id: "c2d-ap13-form-01",
      title: "Check: which credits board tells the truth?",
      skillId: "csta.depth.2.AP.13",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Zainab made a dance program. She built the steps herself, and she used a moon picture that her classmate Jun drew for her. A credits board shows who made each part. Which credits board tells the truth?",
      difficulty: "core",
      choices: [
        { id: "all-me", label: "Steps: Zainab. Moon picture: Zainab.", correct: false },
        { id: "all-jun", label: "Steps: Jun. Moon picture: Jun.", correct: false },
        { id: "split", label: "Steps: Zainab. Moon picture: Jun.", correct: true },
      ],
      tags: [
        "context:robot-dance-show",
        "misconception:all-me:everything-in-my-program-is-mine",
        "misconception:all-jun:borrowing-one-part-means-none-of-it-is-mine",
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Zainab built the steps herself. Jun drew the moon picture for her. A credits board shows who made each part. Which credits board tells the truth? Listen to each board, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
          NON_VERBAL: {
            prompt:
              "Zainab built the steps herself. Jun drew the moon picture for her. A credits board shows who made each part. Touch the credits board that tells the truth.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time; the learner touches, points to or looks at one", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "c2d-ap13-form-02",
      title: "Check: the borrowed freeze move",
      skillId: "csta.depth.2.AP.13",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Aiyana's show has a freeze move. The idea for the move came from Mateo, and Aiyana built it into her program herself. What should Aiyana do about the freeze move?",
      difficulty: "core",
      choices: [
        { id: "credit", label: "Add a credit: freeze idea by Mateo", correct: true },
        { id: "only-idea", label: "Add nothing, because it was only an idea", correct: false },
        { id: "remove", label: "Take the move out, because borrowing is not allowed", correct: false },
      ],
      tags: [
        "context:robot-dance-show",
        "misconception:only-idea:ideas-do-not-need-credit",
        "misconception:remove:borrowing-is-not-allowed",
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "The freeze move idea came from Mateo. Aiyana built it into her own show. What should Aiyana do about the freeze move? Listen to each choice, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },
    // ── reteach ──
    {
      id: "c2d-ap13-reteach-01",
      title: "Another way in: name tags on a poster",
      skillId: "csta.depth.2.AP.13",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's try it with paper and glue instead of a program. We are making a small poster. I folded this paper boat myself, so I put a tag with my name under it. Jun cut out this paper star and said we could use it. Is it a problem to use Jun's star? No, it makes the poster better. I just put a tag under it that says Jun. If I put my own name there, the tag would say something that is not true. It is the same in a program: every borrowed piece gets a tag with its maker's name. Now you try one step. Here is a paper flower that Priya made. Point to, or pick up, the name tag that goes under it.",
      difficulty: "intro",
      assetRefs: ["img-poster-name-tags"],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "A paper poster. I folded the boat, so my name tag goes under it. Jun cut out the star and let us use it, so Jun's tag goes under it. Using it is fine. The tag tells who made it. Priya made the flower. Point to the name tag that goes under the flower.",
            responseMode: "pointing",
            supports: ["poster picture with the loose name tags", "real paper pieces and tags may be used in place of the picture"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: make a simple shared picture. A helper adds one large sticker; the learner adds a mark or a sticker with support. Touch each piece in turn and gesture to the person who added it. Then touch the helper's sticker and wait. Watch for a look, a reach or a turn toward that person, and thank the helper together. Linking each piece to the person who added it is a first experience of credit; it is not scored as the grade-2 skill.",
            responseMode: "gesture",
            supports: ["one sheet of paper and large stickers", "pause-and-wait after a piece is touched"],
          },
        },
      },
    },
    // ── transfer ──
    {
      id: "c2d-ap13-trans-01",
      title: "New project: credits for a talking story",
      skillId: "csta.depth.2.AP.13",
      type: "match",
      phase: "transfer",
      prompt:
        "New project: a talking story for the kindergarten class. Aiyana wrote the story words and coded the page turns herself. The owl picture was drawn by Theo. The page-turn sound came from the tablet's built-in sound list. Match each part of the program to the credit card that belongs beside it.",
      difficulty: "stretch",
      choices: [
        { id: "owl", label: "Owl picture", value: "Theo" },
        { id: "words", label: "Story words", value: "Aiyana" },
        { id: "sound", label: "Page-turn sound", value: "Tablet sound list" },
        { id: "turns", label: "Code for the page turns", value: "Aiyana" },
      ],
      tags: ["context:talking-storybook"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "New project: a talking story. Aiyana wrote the words and coded the page turns. Theo drew the owl picture. The page-turn sound came from the tablet's sound list. Match each part to its credit card. Touch a part, then touch its card.",
            responseMode: "selection",
            supports: ["each part is read aloud before it is placed", "the credit cards are named aloud before the learner starts"],
          },
        },
      },
    },
    // ── summative ──
    {
      id: "c2d-ap13-summ-01",
      title: "Show what you know: fill in your credits board",
      skillId: "csta.depth.2.AP.13",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know. Pretend this dance show is yours. You made the zigzag move, and you drew the confetti picture. Priya made up the star jump and let you use it. The cheer sound came from the school sound shelf. Fill in your credits board: give each part the tag that says whose it is.",
      difficulty: "core",
      choices: [
        { id: "zigzag", label: "Zigzag move", value: "Me" },
        { id: "star-jump", label: "Star jump", value: "Priya" },
        { id: "confetti", label: "Confetti picture", value: "Me" },
        { id: "cheer", label: "Cheer sound", value: "School sound shelf" },
      ],
      rubric: {
        criteria: [
          {
            id: "credits-borrowed-parts",
            description: "Gives each borrowed part the tag of its maker or source",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "Neither borrowed part has the tag of its maker or source.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "One of the two borrowed parts has the tag of its maker or source.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "The star jump is tagged Priya and the cheer sound is tagged School sound shelf.",
              },
            ],
          },
          {
            id: "keeps-own-work",
            description: "Keeps the Me tag on the parts the learner made",
            levels: [
              { score: 1, label: "Not yet", descriptor: "Neither of the learner's own parts is tagged Me." },
              { score: 2, label: "Developing", descriptor: "One of the learner's two own parts is tagged Me." },
              {
                score: 3,
                label: "Secure",
                descriptor: "The zigzag move and the confetti picture are both tagged Me.",
              },
            ],
          },
          INDEPENDENCE,
        ],
      },
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Pretend this show is yours. You made the zigzag move and drew the confetti picture. Priya made up the star jump and let you use it. The cheer sound came from the school sound shelf. Give each part the tag that says whose it is. Touch a part, then touch its tag.",
            responseMode: "manipulation",
            supports: ["each part is read aloud before it is placed", "the tags are named aloud before the learner starts"],
          },
          NON_VERBAL: {
            prompt:
              "Pretend this show is yours. You made the zigzag move and drew the confetti picture. Priya made up the star jump and let you use it. The cheer sound is from the school sound shelf. Touch a part, then touch the tag that says whose it is.",
            responseMode: "manipulation",
            supports: ["select-then-place: touch a part, then touch its tag", "no spoken response required"],
          },
        },
      },
    },

    // ═══════ Readiness probe for AP.15: csta.depth.1.AP.12 (taught in coding-1-depth-fall-2026) ═══════
    // Formative checks only, under the prerequisite's true skill id; new equivalent forms.
    {
      id: "c2d-ap12-form-01",
      title: "Ready check: which plan board is ready?",
      skillId: "csta.depth.1.AP.12",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Jun is going to build a program that makes Zip the robot wave. He has not built anything yet. Which plan board is ready to build from?",
      difficulty: "core",
      choices: [
        { id: "picture-only", label: "A drawing of Zip, with no goal or steps", correct: false },
        { id: "full-plan", label: "A goal, steps in order and a check picture", correct: true },
        { id: "any-order", label: "A goal, and step cards in any order", correct: false },
      ],
      tags: [
        "context:robot-dance-show",
        "role:prerequisite-probe",
        "misconception:picture-only:a-plan-is-a-picture-of-the-character",
        "misconception:any-order:the-order-of-planned-steps-does-not-matter",
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Jun will build a program that makes Zip the robot wave. Nothing is built yet. Which plan board is ready to build from? Listen to each board, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },
    {
      id: "c2d-ap12-form-02",
      title: "Ready check: what is the check picture for?",
      skillId: "csta.depth.1.AP.12",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Priya's plan has a check picture: Zip with both arms up. She builds her program and runs it. What should Priya do with the check picture now?",
      difficulty: "core",
      choices: [
        { id: "put-away", label: "Put it away, because the program already ran", correct: false },
        { id: "color", label: "Color it in to finish the plan", correct: false },
        { id: "compare", label: "Look at Zip and see if it matches the picture", correct: true },
      ],
      tags: [
        "context:robot-dance-show",
        "role:prerequisite-probe",
        "misconception:put-away:it-ran-so-it-worked",
        "misconception:color:the-check-picture-is-decoration",
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Priya's plan has a check picture: Zip with both arms up. She builds her program and runs it. What should Priya do with the check picture now? Listen to each choice, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },

    // ═══════════ csta.depth.2.AP.15 — Describe how I built and improved my program ═══════════
    // (prerequisite csta.depth.1.AP.12: the story starts from the plan board)
    // ── instruction ──
    {
      id: "c2d-ap15-inst-01",
      title: "Coding words for a build story",
      skillId: "csta.depth.2.AP.15",
      type: "narration",
      phase: "instruction",
      prompt:
        "Remember the plan board: a goal, steps and a check? Today you learn to tell what happened AFTER the plan. Coders tell the story of a build in order: first the plan, next the build, then the test, last the fix. Three coding words help. SEQUENCE means steps in order. REPEAT means do it again. ERROR means the result did not match the goal. When you tell your story, say what you chose, what you changed and why. Then anyone can see how your program got better.",
      difficulty: "intro",
      assetRefs: ["img-coding-words"],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "A build story goes in order: plan, build, test, fix. Three coding words help. Sequence: steps in order. Repeat: do it again. Error: the result does not match the goal. Point to each word card as I say it.",
            responseMode: "pointing",
            supports: ["word cards named one at a time with a pause", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: {
            prompt:
              "Look at the three coding word cards. Touch or look at each one when I name it. Sequence: steps in order. Repeat: do it again. Error: the result does not match the goal.",
            responseMode: "pointing",
            supports: ["one word card named at a time with a pause", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use large, light blocks, such as foam or cardboard ones. Build a three-block tower with the learner, then add a block placed far off-center so the tower tips over, away from the learner. Pause and say, 'Oh! It fell.' If the fall upsets the learner, stop and comfort them first. Rebuild slowly, place that block straight and say, 'Changed it. Now it stays.' Offer the last block and wait. Watch whether the learner places it, pushes a crooked block straight, or looks to you to try again. Trying, seeing what happens and changing one thing is a first experience of improving a build; it is not scored as the grade-2 skill.",
            responseMode: "manipulation",
            supports: ["four large, light blocks (foam or cardboard)", "pause-and-wait after the tower falls and after it stays"],
          },
        },
      },
    },
    {
      id: "c2d-ap15-inst-02",
      title: "Watch me tell the story of my build",
      skillId: "csta.depth.2.AP.15",
      type: "narration",
      phase: "instruction",
      prompt:
        "Here are four snapshots of my Robot Dance Show. Snapshot 1, my plan: Zip spins three times, then bows. Snapshot 2, my first build: I put the cards in order, spin then bow. That is a sequence. Snapshot 3, my test: I ran it and watched. Zip spun once and bowed. That did not match my goal, so it is an error. Snapshot 4, my fix: I put a repeat 3 card around the spin card, and I tested again. Three spins, then a bow! Now I tell the story: 'I chose a sequence, spin then bow. My test showed an error, only one spin. So I changed it to repeat 3, to match my goal.'",
      difficulty: "intro",
      assetRefs: ["img-project-snapshots"],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Four snapshots of my show. 1, plan: Zip spins three times, then bows. 2, build: spin, then bow, a sequence. 3, test: only one spin, an error. 4, fix: a repeat 3 card. Now three spins. I tell what I chose, what I changed and why. Point to each snapshot as I say it.",
            responseMode: "pointing",
            supports: ["snapshots named one at a time with a pause", "pointing along is the only response and nothing is scored"],
          },
        },
      },
    },
    // ── guided practice ──
    {
      id: "c2d-ap15-guided-01",
      title: "Name what Jun saw in his test",
      skillId: "csta.depth.2.AP.15",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's do one together. Jun ran his dance program. His goal said: clap after the music starts. But in the test, Zip clapped before the music. Here is one hint: the result did not match the goal. Which coding word fits what Jun saw in his test?",
      difficulty: "intro",
      assetRefs: ["img-coding-words"],
      choices: [
        { id: "repeat", label: "repeat", correct: false },
        { id: "sequence", label: "sequence", correct: false },
        { id: "error", label: "error", correct: true },
      ],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Jun's goal: clap after the music starts. In the test, Zip clapped before the music. Hint: the result did not match the goal. Which coding word fits: repeat, sequence or error? Touch it.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the one hint is repeated on request"],
          },
          NON_VERBAL: {
            prompt:
              "Jun's goal: clap after the music starts. In the test, Zip clapped before the music. The result did not match the goal. Touch the word card that names this: repeat, sequence or error.",
            responseMode: "selection",
            supports: ["the three word cards are shown in the picture and named one at a time", "no spoken response required"],
          },
        },
      },
    },
    // ── independent practice ──
    {
      id: "c2d-ap15-ind-01",
      title: "Match Priya's actions to coding words",
      skillId: "csta.depth.2.AP.15",
      type: "match",
      phase: "independent_practice",
      prompt:
        "Your turn. Priya is telling how she built her show. Match each thing she did to the coding word that names it.",
      difficulty: "core",
      choices: [
        { id: "again", label: "Made Zip wave again and again, 4 times, with one card", value: "repeat" },
        { id: "order", label: "Put the cards in order: step, turn, step", value: "sequence" },
        { id: "early", label: "Saw in her test that Zip stopped too early", value: "error" },
        { id: "taps", label: "Used a 'do 3 times' card for the toe taps", value: "repeat" },
      ],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Priya tells how she built her show. Match each thing she did to its coding word: repeat, sequence or error. Touch a card, then touch its word.",
            responseMode: "selection",
            supports: ["each card is read aloud before it is placed", "the three coding words are named aloud, without their meanings, before the learner starts"],
          },
        },
      },
    },
    {
      id: "c2d-ap15-ind-02",
      title: "Why did Mateo change his program?",
      skillId: "csta.depth.2.AP.15",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Mateo's goal card shows three moves: stomp, clap, jump. His first build had a stomp card and a clap card. In his test, Zip stomped, clapped and then stood still. Then Mateo added a jump card at the end. Why did Mateo make that change?",
      difficulty: "core",
      choices: [
        { id: "match", label: "To make the dance match his goal card", correct: true },
        { id: "longer", label: "To make his program look longer", correct: false },
        { id: "restart", label: "To start the whole test over", correct: false },
      ],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Mateo's goal card shows stomp, clap, jump. In his test, Zip stomped, clapped and then stood still. Mateo added a jump card at the end. Why did he make that change? Listen to each choice, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },
    // ── formative checks ──
    {
      id: "c2d-ap15-form-01",
      title: "Check: put Zainab's snapshots in order",
      skillId: "csta.depth.2.AP.15",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Zainab has three snapshots of her dance project, all mixed up. One shows her fix, where she took out an extra kick card. One shows her plan. One shows her test, where Zip kicked one time too many. Which order tells how she really built it?",
      difficulty: "core",
      choices: [
        { id: "test-first", label: "Test, plan, fix", correct: false },
        { id: "plan-test-fix", label: "Plan, test, fix", correct: true },
        { id: "fix-before-test", label: "Plan, fix, test", correct: false },
      ],
      tags: [
        "context:robot-dance-show",
        "misconception:test-first:testing-comes-before-planning",
        "misconception:fix-before-test:a-fix-comes-before-the-test-that-shows-the-error",
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Zainab has three mixed-up snapshots: her fix, her plan, and her test, where Zip kicked one time too many. Which order tells how she really built it? Listen to each order, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
          NON_VERBAL: {
            prompt:
              "Zainab has three mixed-up snapshots: her fix, her plan, and her test, where Zip kicked one time too many. Touch the order that tells how she really built it.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time; the learner touches, points to or looks at one", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "c2d-ap15-form-02",
      title: "Check: which part is the change after the test?",
      skillId: "csta.depth.2.AP.15",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Aiyana tells about her project: 'I picked a repeat card so Zip would clap three times. Then I ran my program, and Zip waved at the end where I wanted a spin. So I swapped the wave card for a spin card.' Which part tells about a CHANGE she made after a test?",
      difficulty: "core",
      choices: [
        { id: "swap", label: "She swapped one card for another", correct: true },
        { id: "picked", label: "She picked a repeat card", correct: false },
        { id: "wanted", label: "Zip would clap three times", correct: false },
      ],
      tags: [
        "context:robot-dance-show",
        "misconception:picked:a-first-choice-is-the-same-as-a-change-after-testing",
        "misconception:wanted:the-wanted-result-is-the-change",
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Aiyana says: I picked a repeat card so Zip would clap three times. Then I ran my program, and Zip waved where I wanted a spin. So I swapped the wave card for a spin card. Which part is a change she made after a test? Listen to each choice, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },
    // ── reteach ──
    {
      id: "c2d-ap15-reteach-01",
      title: "Another way in: the paper bridge story",
      skillId: "csta.depth.2.AP.15",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's tell a build story about something that is not a program. Look at the three picture cards. FIRST: I planned a paper bridge for a toy car. NEXT: I built it and tested it. The car rolled on, and the bridge sagged. The result did not match my plan. That is the error. LAST: I changed one thing. I folded the paper to make it stiff, and I tested again. The car crossed. Telling it is easy when you hold up one card at a time: first I planned, next I tested and found an error, last I changed something and tested again. A program story goes the very same way. Now you try one step: point to the card where the test showed an error.",
      difficulty: "intro",
      assetRefs: ["img-bridge-story"],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "A build story with three cards. First: I planned a paper bridge for a toy car. Next: I tested it. The bridge sagged. That is the error. Last: I folded the paper to make it stiff and tested again. The car crossed. Your turn: point to the card where the test showed an error.",
            responseMode: "pointing",
            supports: ["the three story cards shown in order", "real paper, books and a toy car may be used in place of the picture"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay a strip of thin paper across a gap between two books and roll a large toy car onto it so it sags. Pause and say, 'Oh! It fell.' Swap in a strip of thick card, roll the car across and say, 'Changed it. It works.' Offer both strips and wait. Watch which strip the learner reaches for or places, and whether they look to see the car cross. Trying two ways and noticing which one works is a first experience of improving a build; it is not scored as the grade-2 skill.",
            responseMode: "manipulation",
            supports: ["two books, a thin paper strip, a thick card strip and a large toy car", "pause-and-wait after each crossing"],
          },
        },
      },
    },
    // ── transfer ──
    {
      id: "c2d-ap15-trans-01",
      title: "New project: tell the pen robot's build story",
      skillId: "csta.depth.2.AP.15",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New project: a pen robot that draws. Priya's snapshots show this. Her plan: a flower with five petals. Her first build: a petal card inside a 'repeat 2' card. Her test: the robot drew two petals. Her fix: she changed the card to 'repeat 5'. Which telling matches her snapshots?",
      difficulty: "stretch",
      choices: [
        { id: "order-swapped", label: "I changed the repeat to 5 first. After that, my test showed two petals.", correct: false },
        { id: "matches", label: "My test showed an error: two petals. So I changed the repeat to 5 to match my plan.", correct: true },
        { id: "wrong-word", label: "My test showed a sequence: two petals. So I made my plan after that.", correct: false },
      ],
      tags: ["context:pen-robot-drawing"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "New project: a pen robot that draws. Plan: a flower with five petals. First build: a petal card in a repeat 2 card. Test: two petals. Fix: repeat 5. Which telling matches the snapshots? Listen to each telling, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },
    // ── summative ──
    {
      id: "c2d-ap15-summ-01",
      title: "Show what you know: first, next, last for Theo's snapshots",
      skillId: "csta.depth.2.AP.15",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know. Theo's five project snapshots are mixed up. Tell how his project was built: give each snapshot the tag FIRST, NEXT or LAST. One snapshot is FIRST. Two are NEXT. Two are LAST.",
      difficulty: "core",
      choices: [
        { id: "goal", label: "Goal card: two claps, then a bow", value: "FIRST" },
        { id: "cards", label: "Put the cards in a sequence: bow, clap, clap", value: "NEXT" },
        { id: "moved", label: "Moved the bow card to the end of the sequence", value: "LAST" },
        { id: "again", label: "Ran it again: clap, clap, bow. It matches the goal!", value: "LAST" },
        { id: "ran", label: "Ran it: Zip bowed before the claps. An error!", value: "NEXT" },
      ],
      rubric: {
        criteria: [
          {
            id: "development-order",
            description: "Tags the five snapshots in the order the project was really built: plan, then build and test, then fix and test again",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "Fewer than three of the five snapshots have their own tag.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Three or four of the five snapshots have their own tag.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "The goal card is tagged FIRST; the first sequence and the test with the error are tagged NEXT; the moved bow card and the second test are tagged LAST.",
              },
            ],
          },
          INDEPENDENCE,
        ],
      },
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Theo's five snapshots are mixed up. Tell how his project was built. Give each snapshot the tag FIRST, NEXT or LAST. One is FIRST. Two are NEXT. Two are LAST. Touch a snapshot, then touch its tag.",
            responseMode: "manipulation",
            supports: ["each snapshot is read aloud before it is placed", "the three tags are named aloud before the learner starts"],
          },
          NON_VERBAL: {
            prompt:
              "Theo's five snapshots are mixed up. Put them in the order they really happened. Touch a snapshot, then touch its tag: FIRST, NEXT or LAST. One is FIRST, two are NEXT, two are LAST.",
            responseMode: "manipulation",
            supports: ["select-then-place: touch a snapshot, then touch its tag", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "c2d-ap15-summ-02",
      title: "Show what you know: tell the error and the change",
      skillId: "csta.depth.2.AP.15",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Show what you know. Nadia's goal card shows: clap twice, turn around, wave. On her first test, Zip clapped twice, walked forward and waved. Then Nadia swapped the walk card for a turn card, and Zip matched her goal. Which report tells what the error was, what she changed and why?",
      difficulty: "core",
      choices: [
        {
          id: "only-change",
          label: "I swapped in a turn card so Zip could try a new dance move.",
          correct: false,
        },
        {
          id: "error-and-fix",
          label: "Error: Zip walked instead of turning. Change: I swapped walk for turn to match the goal.",
          correct: true,
        },
        {
          id: "wrong-word",
          label: "Repeat: Zip clapped twice. Sequence: Zip walked, so I left the walk card in.",
          correct: false,
        },
      ],
      rubric: {
        criteria: [
          {
            id: "names-error-and-change",
            description: "Identifies the test error, names the card swap and links the change to the goal",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "Picks a statement that misuses coding terms or skips the error.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks a statement naming a card choice without linking the fix to the test error and goal.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Picks the report naming the error (walked instead of turning), the change (swapped walk for turn) and the goal link.",
              },
            ],
          },
          INDEPENDENCE,
        ],
      },
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Nadia's goal: clap twice, turn around, wave. First test: Zip walked instead of turning. Nadia swapped walk for turn to match her goal. Which report tells the error, the change and why? Listen to each report, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },

    // ═══════ Readiness probe for NI.04: csta.depth.1.DA.05 (taught in coding-1-depth-fall-2026) ═══════
    // Formative checks only, under the prerequisite's true skill id; new equivalent forms.
    {
      id: "c2d-da05-form-01",
      title: "Ready check: find the saved show",
      skillId: "csta.depth.1.DA.05",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Three saved dance shows on the class tablet look the same. Theo saved his with a zigzag label. How does Theo find his own show?",
      difficulty: "core",
      choices: [
        { id: "top", label: "Open the one at the top", correct: false },
        { id: "again", label: "Make the show again from the start", correct: false },
        { id: "label", label: "Find the one with his label", correct: true },
      ],
      tags: [
        "context:robot-dance-show",
        "role:prerequisite-probe",
        "misconception:top:position-tells-which-one-is-mine",
        "misconception:again:saved-work-cannot-be-found-again",
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Three saved dance shows look the same. Theo saved his with a zigzag label. How does Theo find his own show? Listen to each choice, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },
    {
      id: "c2d-da05-form-02",
      title: "Ready check: what is the tablet keeping?",
      skillId: "csta.depth.1.DA.05",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Jun put his dance show on the class tablet and saved it. Later he thinks of a new move, but he has not added it yet. Which of these is data the tablet is keeping?",
      difficulty: "core",
      choices: [
        { id: "idea", label: "The new move he is thinking of", correct: false },
        { id: "show", label: "Jun's dance show", correct: true },
        { id: "charger", label: "The tablet's charger", correct: false },
      ],
      tags: [
        "context:robot-dance-show",
        "role:prerequisite-probe",
        "misconception:idea:something-not-yet-added-is-already-stored",
        "misconception:charger:data-is-a-part-of-the-device",
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Jun saved his dance show on the class tablet. Later he thinks of a new move, but he has not added it yet. Which one is data the tablet is keeping? Listen to each choice, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },

    // ═══════════ csta.depth.2.NI.04 — Use passwords to protect information ═══════════
    // (prerequisite csta.depth.1.DA.05: a password decides who may open saved data)
    // Practice secrets and a pretend account only. No real password is ever requested.
    // ── instruction ──
    {
      id: "c2d-ni04-inst-01",
      title: "A password is a private key",
      skillId: "csta.depth.2.NI.04",
      type: "narration",
      phase: "instruction",
      prompt:
        "Remember: what a tablet saves for you is called data. My Robot Dance Show is saved in my pretend account, called Show Locker. Who should be able to open it? Only me, and a trusted adult who helps me. That is the job of a PASSWORD: a secret that works like a key. The account opens only for someone who types the secret. Look at the two locks. With a strong secret that I keep private, my account stays safe. If the secret is easy to guess, or I give it away, others could get in. Today we use practice secrets only: made-up ones, just for learning. Never type or tell a real password in a lesson.",
      difficulty: "intro",
      assetRefs: ["img-locked-open"],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "A password is a secret key. My pretend account, Show Locker, opens only with the secret. A strong secret, kept private: the account stays safe. A secret that is easy to guess, or given away: others could get in. We use practice secrets only, never a real one. Point to the closed lock. Point to the open lock.",
            responseMode: "pointing",
            supports: ["the two locks named one at a time", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: {
            prompt:
              "Look at the two locks. A secret key keeps the pretend account closed. Touch or look at the closed lock, then the open lock, when I name them. No real password is ever used here.",
            responseMode: "pointing",
            supports: ["one lock named at a time with a pause", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use a lidded box that holds a picture or object the learner enjoys, and one large key card showing the learner's own symbol. Show that the box opens only after the key card is laid on the lid: lay the card, then open the box together. Close it, hand the key card to the learner and wait. Watch for laying or holding out the card, or looking from the card to the box. Keep the key card with the learner or their trusted adult, not out on the table. 'My key opens my box' is a first experience of protected access; it is not scored as the grade-2 skill, and no real password is involved.",
            responseMode: "manipulation",
            supports: ["lidded box and one large key card with the learner's own symbol", "pause-and-wait after the key card is handed over"],
          },
        },
      },
    },
    {
      id: "c2d-ni04-inst-02",
      title: "Watch me choose a practice secret and keep it private",
      skillId: "csta.depth.2.NI.04",
      type: "narration",
      phase: "instruction",
      prompt:
        "Watch me choose a practice secret for my pretend Show Locker account. First one: fun. It is short, and it is an everyday word anyone might try, so anyone could guess it. No. Second one: jelly-rocket-snail-drum. I check two things. Is it long? Yes, four words. Is it hard to guess? Yes, the words do not go together. I pick it, because a long, surprising secret keeps guessers out. Then I keep it private: I do not tell friends, and I do not stick it on the wall. A trusted adult, like a teacher or a grown-up who looks after me, may help me keep it safe. One more thing: this practice secret is only for our lesson. Everyone here has seen it, so it must never be anyone's real password.",
      difficulty: "intro",
      assetRefs: ["img-practice-secrets"],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Watch me choose a practice secret. 'fun' is short and easy to guess: no. 'jelly-rocket-snail-drum' is long and hard to guess: yes. I keep it private. A trusted adult may help me keep it safe. It is only for our lesson. Everyone here has seen it, so it is never a real password. Point to the long practice secret.",
            responseMode: "pointing",
            supports: ["the two practice secret cards named one at a time", "pointing along is the only response and nothing is scored"],
          },
        },
      },
    },
    // ── guided practice ──
    {
      id: "c2d-ni04-guided-01",
      title: "Choose the strongest practice secret",
      skillId: "csta.depth.2.NI.04",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's choose one together. I need a practice secret to lock my pretend Show Locker account. Here is one hint: look for the secret that is long AND that nobody could guess. Which practice secret is the strongest?",
      difficulty: "intro",
      choices: [
        { id: "words", label: "window-pickle-tiger-boat", correct: true },
        { id: "abc", label: "abc", correct: false },
        { id: "name", label: "showlocker", correct: false },
      ],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "I need a practice secret to lock my pretend Show Locker account. Hint: pick the one that is long and that nobody could guess. Which practice secret is the strongest? Touch it.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the one hint is repeated on request"],
          },
          NON_VERBAL: {
            prompt:
              "I need a practice secret to lock my pretend Show Locker account. Touch the one that is long and that nobody could guess.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time; the learner touches, points to or looks at one", "no spoken response required"],
          },
        },
      },
    },
    // ── independent practice ──
    {
      id: "c2d-ni04-ind-01",
      title: "Which practice secret is hardest to guess?",
      skillId: "csta.depth.2.NI.04",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your turn. Jun must choose a practice secret for his pretend Show Locker account. Which one would be the hardest for another person to guess?",
      difficulty: "core",
      choices: [
        { id: "repeated-name", label: "show-locker-show-locker", correct: false },
        { id: "words", label: "sock-thunder-melon-lamp", correct: true },
        { id: "short-name", label: "jun7", correct: false },
      ],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Jun must choose a practice secret for his pretend Show Locker account. Which one is the hardest for another person to guess? Listen to each one, then touch it.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },
    {
      id: "c2d-ni04-ind-02",
      title: "Stays safe, or could others get in?",
      skillId: "csta.depth.2.NI.04",
      type: "match",
      phase: "independent_practice",
      prompt:
        "Your pretend Show Locker account is locked with a practice secret. Sort each card into a bin: does the ACCOUNT STAY SAFE, or COULD OTHERS GET IN?",
      difficulty: "core",
      assetRefs: ["img-locked-open"],
      choices: [
        { id: "look-away", label: "You type the secret while friends look away", value: "Account stays safe" },
        { id: "tape", label: "You tape the secret to the tablet", value: "Others could get in" },
        { id: "other-guess", label: "Someone types a guess that is not the secret", value: "Account stays safe" },
        { id: "tell", label: "You tell the secret to a classmate", value: "Others could get in" },
      ],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Your pretend Show Locker account is locked with a practice secret. Sort each card: does the account stay safe, or could others get in? Touch a card, then touch its bin.",
            responseMode: "selection",
            supports: ["each card is read aloud before it is placed", "the two bins match the closed lock and the open lock in the picture"],
          },
        },
      },
    },
    // ── formative checks ──
    {
      id: "c2d-ni04-form-01",
      title: "Check: which practice secret protects best?",
      skillId: "csta.depth.2.NI.04",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "A pretend account needs a practice secret to keep other people out. Which of these practice secrets protects the account best?",
      difficulty: "core",
      choices: [
        { id: "pattern", label: "abcabcabcabcabcabcabcabcabc", correct: false },
        { id: "short-odd", label: "Qx7", correct: false },
        { id: "words", label: "mango-scooter-cloud-fork", correct: true },
      ],
      tags: [
        "context:robot-dance-show",
        "misconception:pattern:long-is-enough-even-when-it-is-an-easy-pattern",
        "misconception:short-odd:odd-letters-make-a-short-secret-strong",
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "A pretend account needs a practice secret to keep other people out. Which one protects the account best? Listen to each one, then touch it.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
          NON_VERBAL: {
            prompt:
              "A pretend account needs a practice secret to keep other people out. Touch the practice secret that protects the account best.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time; the learner touches, points to or looks at one", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "c2d-ni04-form-02",
      title: "Check: a classmate offers a swap",
      skillId: "csta.depth.2.NI.04",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "You opened your pretend Show Locker account with your practice secret. A classmate says, 'Tell me your secret and I will tell you mine.' What is the safe thing to do?",
      difficulty: "core",
      choices: [
        { id: "swap", label: "Swap secrets, because that is fair", correct: false },
        { id: "keep", label: "Keep it private and say no thank you", correct: true },
        { id: "whisper", label: "Whisper it so nobody else hears", correct: false },
      ],
      tags: [
        "context:robot-dance-show",
        "misconception:swap:sharing-is-fine-when-it-is-a-fair-trade",
        "misconception:whisper:telling-one-friend-quietly-keeps-it-private",
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "You opened your pretend Show Locker account with your practice secret. A classmate says: tell me your secret and I will tell you mine. What is the safe thing to do? Listen to each choice, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
        },
      },
    },
    // ── reteach ──
    {
      id: "c2d-ni04-reteach-01",
      title: "Another way in: the secret knock",
      skillId: "csta.depth.2.NI.04",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's try it with sounds instead of typing. Pretend you have a treasure box that opens only for your secret knock. You can knock on the table, or point to the cards. Knock 1 is a single tap. Anyone would try that first, so it is easy to guess. Knock 2 is tap, tap, clap, stomp, tap. It is long, and nobody would guess the pattern. That is the strong one. Now think about keeping it. If I show my knock to my friends, anyone who saw it can open my box. So my knock stays private, and a trusted adult may help me remember it. A password works the same way: long, hard to guess, and private. Now you try one step: show me or point to the knock that is harder to guess.",
      difficulty: "intro",
      assetRefs: ["img-knock-patterns"],
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "A treasure box opens only for your secret knock. Knock 1: a single tap. Easy to guess. Knock 2: tap, tap, clap, stomp, tap. Long and hard to guess. Keep your knock private. A trusted adult may help you remember it. A password works the same way. Your turn: point to the knock that is harder to guess.",
            responseMode: "pointing",
            supports: ["the two knock cards are shown side by side", "the adult knocks each pattern on the table as its card is named"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: return to the lidded box and the learner's key card, and add one plain card of the same size. Lay the plain card on the lid: the box stays shut. Lay the key card on the lid: open the box together. Offer both cards and wait. Watch which card the learner reaches for, lays on the lid or looks at. Afterwards keep the key card with the learner or their trusted adult. 'Only my key opens it' is a first experience of protected access; it is not scored as the grade-2 skill, and no real password is involved.",
            responseMode: "manipulation",
            supports: ["lidded box, the learner's key card and one plain card", "pause-and-wait after both cards are offered"],
          },
        },
      },
    },
    // ── transfer ──
    {
      id: "c2d-ni04-trans-01",
      title: "New place: the Story Shelf practice account",
      skillId: "csta.depth.2.NI.04",
      type: "match",
      phase: "transfer",
      prompt:
        "New place: the library corner. You have a pretend reading account there called Story Shelf, with a practice sign-in. Sort each card into a bin: does it KEEP STORY SHELF SAFE, or does it LET OTHERS IN?",
      difficulty: "stretch",
      assetRefs: ["img-locked-open"],
      choices: [
        { id: "long", label: "Pick the practice secret pepper-violin-harbor-nine", value: "Keeps Story Shelf safe" },
        { id: "short", label: "Pick the practice secret book", value: "Lets others in" },
        { id: "board", label: "Write the secret on the library board", value: "Lets others in" },
        { id: "group", label: "Tell your whole reading group", value: "Lets others in" },
        { id: "adult", label: "Ask the librarian, a trusted adult, to help you remember it", value: "Keeps Story Shelf safe" },
      ],
      tags: ["context:library-reading-account"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "New place: the library corner. Your pretend reading account, Story Shelf, has a practice sign-in. Sort each card: does it keep Story Shelf safe, or does it let others in? Touch a card, then touch its bin.",
            responseMode: "selection",
            supports: ["each card is read aloud before it is placed", "the two bins match the closed lock and the open lock in the picture"],
          },
        },
      },
    },
    // ── summative ──
    {
      id: "c2d-ni04-summ-01",
      title: "Show what you know: the safest sign-in plan",
      skillId: "csta.depth.2.NI.04",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Show what you know. Zainab is setting up the practice sign-in for her pretend Show Locker account. Which plan protects her account best?",
      difficulty: "core",
      choices: [
        { id: "weak-private", label: "Use the practice secret dance, and keep it private", correct: false },
        { id: "strong-posted", label: "Use the practice secret candle-otter-swing-plum, and write it on the class board", correct: false },
        { id: "strong-private", label: "Use the practice secret candle-otter-swing-plum, and keep it private", correct: true },
      ],
      rubric: {
        criteria: [
          {
            id: "protects-the-account",
            description: "Chooses the plan that pairs a long, hard-to-guess practice secret with private handling",
            levels: [
              { score: 1, label: "Not yet", descriptor: "Does not settle on one plan." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses a plan with one of the two protections: a long practice secret that is posted on the board, or a private but short, guessable practice secret.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses the plan with the long practice secret that is kept private.",
              },
            ],
          },
          INDEPENDENCE,
        ],
      },
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Zainab is setting up the practice sign-in for her pretend Show Locker account. Which plan protects her account best? Listen to each plan, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"],
          },
          NON_VERBAL: {
            prompt:
              "Zainab is setting up the practice sign-in for her pretend Show Locker account. Touch the plan that protects her account best.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time; the learner touches, points to or looks at one", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "c2d-ni04-summ-02",
      title: "Show what you know: use a practice secret to sign in safely",
      skillId: "csta.depth.2.NI.04",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know. You are testing Mateo's pretend Show Locker sign-in screen. Remember: never type or tell a real password. Mateo's fictional practice secret card is cloud-pickle-robin-star. Sort each card into the right bin: 1 Sign-in Secret, 2 Sign-in Action or 3 Leave Out.",
      difficulty: "core",
      assetRefs: ["img-practice-signin"],
      choices: [
        {
          id: "private-action",
          label: "Enter cloud-pickle-robin-star while classmates look away, then sign out",
          value: "2 Sign-in Action",
        },
        {
          id: "read-aloud",
          label: "Read cloud-pickle-robin-star aloud to your table",
          value: "3 Leave Out",
        },
        {
          id: "fictional-secret",
          label: "Use the fictional secret cloud-pickle-robin-star in the secret box",
          value: "1 Sign-in Secret",
        },
        {
          id: "weak-name",
          label: "Type mateo123 because it is shorter",
          value: "3 Leave Out",
        },
      ],
      rubric: {
        criteria: [
          {
            id: "selects-practice-secret",
            description: "Places the strong fictional secret into the sign-in box and rejects the guessable name secret",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "Places the guessable secret in the sign-in box or omits the fictional passphrase.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Places the fictional secret in 1 Sign-in Secret but fails to reject the weak option into 3 Leave Out.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Places cloud-pickle-robin-star in 1 Sign-in Secret and mateo123 in 3 Leave Out.",
              },
            ],
          },
          {
            id: "chooses-safe-signin-action",
            description: "Chooses private entry and signing out while leaving public sharing out",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "Selects reading the secret aloud as a sign-in action.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Places the safe action in 2 Sign-in Action or rejects reading aloud, but not both.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Places private entry and sign-out in 2 Sign-in Action and reading aloud in 3 Leave Out.",
              },
            ],
          },
          INDEPENDENCE,
        ],
      },
      tags: ["context:robot-dance-show"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Pretend sign-in for Mateo's Show Locker. Fictional secret: cloud-pickle-robin-star. Never use a real password. Put each card in a bin: 1 Sign-in Secret, 2 Sign-in Action or 3 Leave Out. Touch a card, then touch its bin.",
            responseMode: "manipulation",
            supports: ["each card is read aloud before it is placed", "the three bins are named aloud before the learner starts"],
          },
        },
      },
    },
  ],
};

export const coding2DepthFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-16T00:00:00Z",
  standards: ["1A-AP-13", "1A-AP-15", "1A-NI-04", "1A-AP-12", "1A-DA-05"],
  releaseNotes:
    "Version 1.0.0: first lesson pack for three grade-2 skills of the coding-k12-depth graph — give credit for ideas I borrow (1A-AP-13), describe how I built and improved my program (1A-AP-15) and use passwords to protect information (1A-NI-04). 36 activities in the unit 'The Robot Dance Show': a full seven-phase loop per taught skill (two short instruction activities, guided practice, two independent forms, two formative checks with named misconceptions, reteach, transfer, summative tasks with an independence criterion including c2d-ap15-summ-02 for bug-and-change reporting and c2d-ni04-summ-02 for pretend practice sign-in), plus four short formative checks that serve only as prerequisite probes for the grade-1 skills 1A-AP-12 and 1A-DA-05 (taught in coding-1-depth-fall-2026). Authored LOW_VERBAL variants on every activity and ten inline-SVG assets; weak secret example 'zip' replaced with 'fun'. All secrets are practice secrets for a pretend account; no real password is requested. " +
    "Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The direction was given while this content was being authored, names no individual reviewer and is not an independent subject-specialist read.",
});

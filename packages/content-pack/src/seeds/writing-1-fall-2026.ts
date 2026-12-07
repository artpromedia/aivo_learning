/**
 * Writing — Grade 1 — Fall 2026 (K12-7).
 *
 * The first grade-1 writing pack: a connected opinion-writing sequence with
 * the sentence conventions it needs, on the reviewed graph
 * `k12w1-writing-k-8`. Four grade-1 skills, in teaching order:
 *
 *   ccss-writing.1.L.2a              Capitalize names and dates          (CCSS L.1.2a)
 *   ccss-writing.1.L.2b              Choose the right stop mark          (CCSS L.1.2b)
 *   ccss-writing.1.W.1               Give your opinion with a reason     (CCSS W.1.1)
 *   ccss-writing.1.W.5.topic-focus   Keep your piece about one topic     (CCSS W.1.5)
 *
 * Unit through-line: "Our Class News". The class makes a newspaper. The
 * front page needs reporters' names and a date line (L.2a); every line needs
 * its stop mark (L.2b); the "What We Think" column carries opinion pieces
 * with a topic, an opinion, a reason and a closing (W.1); and the editor
 * checks that each story stays about one topic (W.5 topic focus).
 *
 * Every skill carries the full seven-phase loop in this order: instruction,
 * guided practice, independent practice (two forms), formative check (two
 * forms, each distractor a named misconception), reteach, transfer,
 * summative (rubric with an independence criterion).
 *
 * Composition, not selection, is the construct of the opinion skill: its
 * first independent task, its transfer task and its summative all ask the
 * learner to COMPOSE a piece (write, type, dictate, or assemble from strips
 * and cards) and are rubric-scored. Transcription is not scored: an adult may
 * write down the learner's exact words. An adult supplying the opinion, the
 * reason or the closing is help and is scored as helped. For the two
 * convention skills the reverse holds: the learner's own capital or stop-mark
 * choice is the construct, so an adult pointing to or fixing a word is help.
 *
 * Functioning levels. Every activity declares STANDARD, SUPPORTED,
 * LOW_VERBAL and NON_VERBAL with authored LOW_VERBAL and NON_VERBAL
 * variants; all four skills are claimed at those four levels. No skill is
 * claimed at PRE_SYMBOLIC: these are skills of symbolic text and no evidence
 * statement describes a pre-symbolic performance. The publish floor requires
 * pack-level coverage of all five levels, so facilitator-led real-object
 * routines are authored on four activities only (instruction and reteach of
 * the opinion and topic skills); they are shared participation routines,
 * nothing in them is scored or counts as evidence of a grade-1 skill, and no
 * loop exists at that level.
 *
 * LOW_VERBAL and NON_VERBAL composing is built from starter strips and
 * SINGLE picture-word cards (or the learner's own words or AAC system),
 * never from ready-made reason or closing sentences: the opinion and the
 * reason must stay the learner's own (independent red-team pass, 2026-11-16).
 *
 * Kindergarten prerequisites (ccss-writing.K.L.2a, K.L.2b, K.W.5) live in
 * the kindergarten packs and are not probed here; ccss-writing.1.W.1 is a
 * graph entry point.
 *
 * Choice order is authored with the key in varied positions, and cards in
 * sort and tag tasks are authored out of solution order.
 *
 * NON_VERBAL variants were rewritten for that level on 2026-12-07 (D4: a
 * template variant is no longer served). Each keyed task is a choice between
 * two short cards; each composing task is built from strips and single word
 * cards or the learner's own AAC system. Every variant says in its evidence
 * claim what it shows and what it does not.
 *
 * Agent-authored. See docs/curriculum/k12-7/review/writing-1-fall-2026.md.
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

const CARD_FRAME = `<g fill='#fffbe8' stroke='#c8a05c' stroke-width='2'><rect x='8' y='8' width='98' height='104' rx='8'/><rect x='116' y='8' width='98' height='104' rx='8'/><rect x='224' y='8' width='98' height='104' rx='8'/></g>`;

const CAPS_THREE_KINDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 120'>${CARD_FRAME}<circle cx='57' cy='36' r='15' fill='#ffe0bd' stroke='#8a5a2b' stroke-width='2'/><circle cx='52' cy='33' r='2' fill='#333'/><circle cx='62' cy='33' r='2' fill='#333'/><path d='M50 41 q7 6 14 0' fill='none' stroke='#333' stroke-width='2'/><rect x='145' y='18' width='40' height='36' rx='4' fill='#fff' stroke='#555' stroke-width='2'/><rect x='145' y='18' width='40' height='10' rx='4' fill='#3399cc'/><g fill='#999'><rect x='151' y='33' width='6' height='5'/><rect x='162' y='33' width='6' height='5'/><rect x='173' y='33' width='6' height='5'/><rect x='151' y='43' width='6' height='5'/><rect x='173' y='43' width='6' height='5'/></g><rect x='162' y='43' width='6' height='5' fill='#e23b2e'/><rect x='253' y='18' width='40' height='36' rx='4' fill='#fff' stroke='#555' stroke-width='2'/><rect x='253' y='18' width='40' height='10' rx='4' fill='#e0863b'/><text x='273' y='47' font-family='sans-serif' font-size='14' text-anchor='middle' fill='#555' font-weight='bold'>31</text><g font-family='sans-serif' font-size='20' text-anchor='middle' fill='#123'><text x='57' y='78'><tspan fill='#c0392b' font-weight='bold'>A</tspan>mina</text><text x='165' y='78'><tspan fill='#c0392b' font-weight='bold'>F</tspan>riday</text><text x='273' y='78'><tspan fill='#c0392b' font-weight='bold'>O</tspan>ctober</text></g><g font-family='sans-serif' font-size='12' text-anchor='middle' fill='#036'><text x='57' y='102'>a person</text><text x='165' y='102'>a day</text><text x='273' y='102'>a month</text></g></svg>`;
const DATE_LINE_FRAME_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 84'><rect x='4' y='4' width='322' height='76' rx='10' fill='#eef4ff' stroke='#33699c' stroke-width='2'/><text x='16' y='24' font-family='sans-serif' font-size='13' fill='#1d4e79' font-weight='bold'>Date line</text><g fill='#fff' stroke='#9bb7d4' stroke-width='2' stroke-dasharray='5 3'><rect x='14' y='34' width='112' height='36' rx='6'/><rect x='150' y='34' width='100' height='36' rx='6'/><rect x='260' y='34' width='54' height='36' rx='6'/></g><text x='138' y='66' font-family='serif' font-size='30' text-anchor='middle' fill='#123' font-weight='bold'>,</text><g font-family='sans-serif' font-size='12' text-anchor='middle' fill='#7a8ea0'><text x='70' y='57'>day spot</text><text x='200' y='57'>month spot</text><text x='287' y='57'>number</text></g></svg>`;
const NAME_TAG_CALENDAR_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 130'><rect x='8' y='22' width='130' height='86' rx='10' fill='#fff' stroke='#c0392b' stroke-width='3'/><path d='M8 46 v-14 a10 10 0 0 1 10 -10 h110 a10 10 0 0 1 10 10 v14 Z' fill='#c0392b'/><text x='73' y='39' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#fff' font-weight='bold'>name tag</text><text x='73' y='86' font-family='sans-serif' font-size='26' text-anchor='middle' fill='#123' font-weight='bold'>Mateo</text><rect x='160' y='8' width='162' height='114' rx='8' fill='#fff' stroke='#555' stroke-width='2'/><path d='M160 34 v-18 a8 8 0 0 1 8 -8 h146 a8 8 0 0 1 8 8 v18 Z' fill='#3399cc'/><text x='241' y='27' font-family='sans-serif' font-size='16' text-anchor='middle' fill='#fff' font-weight='bold'>April</text><g stroke='#999' stroke-width='1.5'><line x1='214' y1='34' x2='214' y2='122'/><line x1='268' y1='34' x2='268' y2='122'/><line x1='160' y1='62' x2='322' y2='62'/></g><g font-family='sans-serif' font-size='10' text-anchor='middle' fill='#123' font-weight='bold'><text x='187' y='52'>Sunday</text><text x='241' y='52'>Monday</text><text x='295' y='52'>Tuesday</text></g><g font-family='sans-serif' font-size='22' text-anchor='middle' fill='#555'><text x='187' y='100'>5</text><text x='241' y='100'>6</text><text x='295' y='100'>7</text></g></svg>`;
const STOP_MARKS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 120'>${CARD_FRAME}<circle cx='57' cy='55' r='7' fill='#123'/><g font-family='sans-serif' font-size='52' text-anchor='middle' fill='#123' font-weight='bold'><text x='165' y='62'>?</text><text x='273' y='62'>!</text></g><g font-family='sans-serif' font-size='11' text-anchor='middle' fill='#123' font-weight='bold'><text x='57' y='84'>period</text><text x='165' y='84'>question mark</text><text x='273' y='78'>exclamation</text><text x='273' y='90'>point</text></g><g font-family='sans-serif' font-size='11' text-anchor='middle' fill='#036'><text x='57' y='104'>telling</text><text x='165' y='104'>asking</text><text x='273' y='104'>big feeling</text></g></svg>`;
const VOICE_SIGNS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 120'>${CARD_FRAME}<g fill='none' stroke='#2a6fdb' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'><line x1='24' y1='48' x2='76' y2='48'/><path d='M130 58 L168 58 Q188 58 194 32'/><path d='M238 60 L266 60 L284 26'/></g><circle cx='88' cy='48' r='6' fill='#123'/><polygon points='187,34 201,34 194,21' fill='#2a6fdb'/><polygon points='288,19 289,29 279,23' fill='#2a6fdb'/><g font-family='sans-serif' font-size='11' text-anchor='middle' fill='#123' font-weight='bold'><text x='57' y='84'>period</text><text x='165' y='84'>question mark</text><text x='273' y='78'>exclamation</text><text x='273' y='90'>point</text></g><g font-family='sans-serif' font-size='10' text-anchor='middle' fill='#036'><text x='57' y='104'>calm voice stops</text><text x='165' y='104'>voice climbs up</text><text x='273' y='104'>voice jumps</text></g></svg>`;
const COMIC_STRIP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 366 156'><g fill='#fff' stroke='#555' stroke-width='2'><rect x='6' y='6' width='114' height='144' rx='6'/><rect x='126' y='6' width='114' height='144' rx='6'/><rect x='246' y='6' width='114' height='144' rx='6'/></g><g fill='#3399cc'><circle cx='18' cy='18' r='9'/><circle cx='138' cy='18' r='9'/><circle cx='258' cy='18' r='9'/></g><g font-family='sans-serif' font-size='11' text-anchor='middle' fill='#fff' font-weight='bold'><text x='18' y='22'>1</text><text x='138' y='22'>2</text><text x='258' y='22'>3</text></g><g fill='#fff' stroke='#333' stroke-width='1.5'><rect x='30' y='10' width='84' height='36' rx='10'/><polygon points='56,46 66,46 55,60'/><rect x='150' y='10' width='84' height='36' rx='10'/><polygon points='170,46 180,46 169,60'/><rect x='270' y='10' width='84' height='36' rx='10'/><polygon points='296,46 306,46 295,60'/></g><g font-family='sans-serif' font-size='11' text-anchor='middle' fill='#123'><text x='72' y='25'>Where is</text><text x='72' y='39'>my shoe</text><text x='192' y='25'>It is by</text><text x='192' y='39'>the door</text><text x='312' y='25'>Thank you,</text><text x='312' y='39'>I found it</text></g><circle cx='51' cy='74' r='9' fill='#ffe0bd' stroke='#333' stroke-width='2'/><g stroke='#333' stroke-width='3' stroke-linecap='round' fill='none'><line x1='51' y1='83' x2='51' y2='112'/><line x1='51' y1='112' x2='43' y2='134'/><line x1='51' y1='112' x2='59' y2='134'/><polyline points='51,92 63,88 58,77'/><line x1='51' y1='92' x2='42' y2='104'/></g><ellipse cx='41' cy='136' rx='7' ry='3.5' fill='#d63a2f'/><rect x='78' y='104' width='34' height='4' fill='#8b5a2b'/><g stroke='#8b5a2b' stroke-width='3'><line x1='82' y1='108' x2='82' y2='136'/><line x1='108' y1='108' x2='108' y2='136'/></g><circle cx='165' cy='74' r='9' fill='#c58c5a' stroke='#333' stroke-width='2'/><g stroke='#333' stroke-width='3' stroke-linecap='round' fill='none'><line x1='165' y1='83' x2='165' y2='112'/><line x1='165' y1='112' x2='157' y2='134'/><line x1='165' y1='112' x2='173' y2='134'/><line x1='165' y1='92' x2='188' y2='90'/><line x1='165' y1='92' x2='156' y2='104'/></g><rect x='206' y='68' width='28' height='68' fill='#c89b5f' stroke='#8b5a2b' stroke-width='2'/><circle cx='212' cy='104' r='2.5' fill='#5b3a1e'/><ellipse cx='195' cy='136' rx='7' ry='3.5' fill='#d63a2f'/><circle cx='291' cy='76' r='9' fill='#ffe0bd' stroke='#333' stroke-width='2'/><path d='M286 77 q5 5 10 0' fill='none' stroke='#333' stroke-width='1.5'/><g stroke='#333' stroke-width='3' stroke-linecap='round' fill='none'><line x1='291' y1='85' x2='291' y2='112'/><line x1='291' y1='112' x2='283' y2='134'/><line x1='291' y1='112' x2='299' y2='134'/><line x1='291' y1='92' x2='277' y2='72'/><line x1='291' y1='92' x2='306' y2='72'/></g><ellipse cx='281' cy='136' rx='7' ry='3.5' fill='#d63a2f'/><ellipse cx='310' cy='68' rx='7' ry='3.5' fill='#d63a2f'/><g stroke='#f0a81e' stroke-width='2' stroke-linecap='round'><line x1='322' y1='62' x2='330' y2='58'/><line x1='320' y1='72' x2='329' y2='74'/><line x1='266' y1='66' x2='258' y2='62'/></g></svg>`;

const STRIP_ROWS = `<g fill='#fffbe8' stroke='#c8a05c' stroke-width='2'><rect x='6' y='6' width='328' height='32' rx='6'/><rect x='6' y='42' width='328' height='32' rx='6'/><rect x='6' y='78' width='328' height='32' rx='6'/><rect x='6' y='114' width='328' height='32' rx='6'/></g><rect x='6' y='6' width='74' height='32' rx='6' fill='#3399cc'/><rect x='6' y='42' width='74' height='32' rx='6' fill='#e0863b'/><rect x='6' y='78' width='74' height='32' rx='6' fill='#2e9e4f'/><rect x='6' y='114' width='74' height='32' rx='6' fill='#8e44ad'/><g font-family='sans-serif' font-size='12' text-anchor='middle' fill='#fff' font-weight='bold'><text x='43' y='27'>Topic</text><text x='43' y='63'>I think</text><text x='43' y='99'>Why</text><text x='43' y='135'>Closing</text></g>`;
const OPINION_STRIPS_MODEL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 152'>${STRIP_ROWS}<g font-family='sans-serif' font-size='12' fill='#123'><text x='88' y='27'>I am writing about recess games.</text><text x='88' y='63'>I think tag is the best game</text><text x='88' y='99'>because everyone can play at once.</text><text x='88' y='135'>That is why I pick tag.</text></g></svg>`;
const OPINION_STRIPS_BLANK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 152'>${STRIP_ROWS}<g stroke='#b9b2a0' stroke-width='2' stroke-linecap='round'><line x1='92' y1='29' x2='322' y2='29'/><line x1='92' y1='65' x2='322' y2='65'/><line x1='92' y1='101' x2='322' y2='101'/><line x1='92' y1='137' x2='322' y2='137'/></g></svg>`;
const opinionKitSvg = (cards: readonly [string, string, string, string]): string =>
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 198'><rect x='4' y='4' width='352' height='190' rx='10' fill='#fafbfe' stroke='#9bb7d4' stroke-width='2'/><text x='14' y='22' font-family='sans-serif' font-size='11' fill='#1d4e79' font-weight='bold'>Starter strips</text><g fill='#fffbe8' stroke='#c8a05c' stroke-width='1.5' font-family='sans-serif' font-size='10.5' fill-opacity='1'><rect x='12' y='28' width='164' height='24' rx='5'/><rect x='184' y='28' width='164' height='24' rx='5'/><rect x='12' y='56' width='164' height='24' rx='5'/><rect x='184' y='56' width='164' height='24' rx='5'/></g><g font-family='sans-serif' font-size='10.5' fill='#123' font-weight='bold'><text x='20' y='44'>I am writing about ___</text><text x='192' y='44'>I think ___</text><text x='20' y='72'>because ___</text><text x='192' y='72'>That is why ___</text></g><text x='14' y='98' font-family='sans-serif' font-size='11' fill='#1d4e79' font-weight='bold'>Single picture-word cards and blank cards</text>${cards
    .map((w, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = 12 + col * 114;
      const y = 104 + row * 40;
      const icons = [
        `<rect x='${x + 8}' y='${y + 9}' width='12' height='12' rx='2' fill='#3399cc'/>`,
        `<circle cx='${x + 14}' cy='${y + 15}' r='6' fill='#f0ad4e'/>`,
        `<polygon points='${x + 14},${y + 8} ${x + 21},${y + 21} ${x + 7},${y + 21}' fill='#2e9e4f'/>`,
        `<circle cx='${x + 14}' cy='${y + 15}' r='6' fill='#e0863b'/>`,
      ];
      return `<rect x='${x}' y='${y}' width='106' height='32' rx='6' fill='#fff' stroke='#3399cc' stroke-width='1.8'/>${icons[i]}<text x='${x + 62}' y='${y + 20}' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#123'>${w}</text>`;
    })
    .join("")}<rect x='126' y='144' width='106' height='32' rx='6' fill='#fff' stroke='#8e44ad' stroke-width='1.8' stroke-dasharray='4 3'/><text x='179' y='164' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#6b4fa3'>your word</text><rect x='240' y='144' width='106' height='32' rx='6' fill='#fff' stroke='#8e44ad' stroke-width='1.8' stroke-dasharray='4 3'/><text x='293' y='164' font-family='sans-serif' font-size='11' text-anchor='middle' fill='#6b4fa3'>your word</text></svg>`;
const OPINION_KIT_CHOICE_SVG = opinionKitSvg(["blocks", "drawing", "build", "fun"]);
const OPINION_KIT_LIBRARY_SVG = opinionKitSvg(["animals", "space", "books", "read"]);
const OPINION_KIT_DAY_SVG = opinionKitSvg(["recess", "story", "lunch", "art"]);
const FOUR_FINGER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 150'><g fill='#f2c9a0' stroke='#c8965f' stroke-width='2'><rect x='30' y='96' width='24' height='44' rx='12' transform='rotate(-40 42 118)'/><rect x='70' y='40' width='26' height='70' rx='13'/><rect x='110' y='28' width='26' height='82' rx='13'/><rect x='150' y='34' width='26' height='76' rx='13'/><rect x='190' y='50' width='24' height='60' rx='12'/><rect x='64' y='94' width='156' height='50' rx='18'/></g><g font-family='sans-serif' font-size='13' text-anchor='middle' fill='#123' font-weight='bold'><text x='83' y='62'>1</text><text x='123' y='50'>2</text><text x='163' y='56'>3</text><text x='202' y='72'>4</text></g><g font-family='sans-serif' font-size='11' text-anchor='middle' fill='#036' font-weight='bold'><text x='83' y='34'>topic</text><text x='123' y='22'>I think</text><text x='163' y='28'>why</text><text x='206' y='44'>closing</text></g></svg>`;
const TOPIC_CHECK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 140'><rect x='6' y='6' width='328' height='128' rx='10' fill='#fffbe8' stroke='#c8a05c' stroke-width='2'/><text x='20' y='32' font-family='sans-serif' font-size='15' fill='#1d4e79' font-weight='bold'>Topic: Our Bake Sale</text><g font-family='sans-serif' font-size='13' fill='#123'><text x='20' y='62'>We sold muffins.</text><text x='20' y='88'>My bike is blue.</text><text x='20' y='114'>We made ten dollars.</text></g><g fill='none' stroke='#2e7d32' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'><path d='M196 56 l5 6 l10 -12'/><path d='M196 108 l5 6 l10 -12'/></g><g stroke='#c0392b' stroke-width='4' stroke-linecap='round'><line x1='196' y1='77' x2='208' y2='89'/><line x1='208' y1='77' x2='196' y2='89'/></g><text x='218' y='88' font-family='sans-serif' font-size='12' fill='#c0392b' font-weight='bold'>wandered off</text></svg>`;
const PICNIC_BASKET_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 40 320 116'><path d='M72 84 Q120 22 168 84' fill='none' stroke='#8b5a2b' stroke-width='5'/><polygon points='84,80 122,80 103,54' fill='#f4d59a' stroke='#a07a3c' stroke-width='2'/><line x1='89' y1='75' x2='117' y2='75' stroke='#3a9d4f' stroke-width='3'/><polygon points='136,54 158,54 155,82 139,82' fill='#6aa9d8' stroke='#2b5f8a' stroke-width='2'/><polygon points='56,84 184,84 170,138 70,138' fill='#d9a05b' stroke='#8b5a2b' stroke-width='2'/><text x='120' y='116' font-family='sans-serif' font-size='13' text-anchor='middle' fill='#5b3a1e' font-weight='bold'>Our Picnic</text><text x='120' y='152' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#2e7d32' font-weight='bold'>in</text><rect x='236' y='60' width='24' height='48' rx='4' fill='#3d6fb5'/><rect x='236' y='96' width='46' height='18' rx='8' fill='#3d6fb5'/><rect x='234' y='112' width='50' height='5' fill='#1d3557'/><g stroke='#d63a2f' stroke-width='5' stroke-linecap='round'><line x1='226' y1='52' x2='294' y2='124'/><line x1='294' y1='52' x2='226' y2='124'/></g><text x='260' y='146' font-family='sans-serif' font-size='12' text-anchor='middle' fill='#c0392b' font-weight='bold'>out</text></svg>`;
const READING_POSTER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 180'><rect x='6' y='6' width='318' height='168' rx='6' fill='#fffdf5' stroke='#555' stroke-width='2'/><text x='165' y='30' font-family='sans-serif' font-size='15' text-anchor='middle' fill='#1d4e79' font-weight='bold'>Rules for the Reading Corner</text><g font-family='sans-serif' font-size='12' fill='#123'><text x='18' y='62'>Use a quiet voice.</text><text x='18' y='88'>Pizza is yummy.</text><text x='18' y='114'>Put books back on the shelf.</text><text x='18' y='140'>Sit on a cushion.</text></g><g fill='#fff' stroke='#999' stroke-width='1.5' stroke-dasharray='4 3'><rect x='214' y='42' width='98' height='58'/><rect x='214' y='108' width='98' height='60'/></g><g fill='#fff' stroke='#2a6fdb' stroke-width='2' stroke-linejoin='round'><polygon points='240,58 263,52 263,86 240,92'/><polygon points='286,58 263,52 263,86 286,92'/></g><g stroke='#9bb7d4' stroke-width='1.5'><line x1='245' y1='66' x2='258' y2='63'/><line x1='245' y1='74' x2='258' y2='71'/><line x1='268' y1='63' x2='281' y2='66'/><line x1='268' y1='71' x2='281' y2='74'/></g><polygon points='263,114 254,130 272,130' fill='#d63a2f'/><rect x='254' y='130' width='18' height='22' fill='#ccd3de' stroke='#555' stroke-width='1.5'/><circle cx='263' cy='139' r='4' fill='#6aa9d8' stroke='#555' stroke-width='1'/><polygon points='254,144 246,156 254,152' fill='#d63a2f'/><polygon points='272,144 280,156 272,152' fill='#d63a2f'/><polygon points='258,152 268,152 263,163' fill='#f9c22e'/></svg>`;

/** Shared support lists for the keyed variants. */
const LV_CHOICES = ["each choice is read aloud one at a time before answering", "the prompt is repeated on request"];
const LV_PRINT = [
  "the words are read aloud once; the cards differ only in their print, so the learner looks at each card",
  "the prompt is repeated on request",
];
const LV_SORT = ["each card is read aloud before it is placed", "the groups are named aloud before the learner starts"];

// ── NON_VERBAL variants ──
// Each is written for this level, not cut down from the grade-level prompt:
// a prompt of at most 20 words that never repeats the STANDARD prompt, at
// most two cards of at most three words with the key authored on each, and
// a response by touch, pointing, eye gaze, switch or AAC, or by building a
// piece from cards. A sort or tag task becomes one keyed choice between two
// cards and says in its evidence claim what it no longer covers. Every one
// declares `authoredBy: "agent_checked"`; the record of the separate review
// run is added to each before it is served (`levelVariantFindings`).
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
  "the words are read aloud once; the two cards differ only in their print, so the learner compares them and touches, points to, looks at or switch-selects one";

interface NvCard {
  id: string;
  label: string;
  correct: boolean;
}

/** A NON_VERBAL worked example or reteach: shown and read aloud; nothing is scored. */
function nvShow(v: {
  prompt: string;
  assetRefs: string[];
  supports: string[];
  note: string;
  responseModes?: readonly ResponseMode[];
}): LevelVariant {
  return {
    prompt: v.prompt,
    type: "narration",
    choices: [],
    assetRefs: v.assetRefs,
    responseMode: "pointing",
    responseModes: [...(v.responseModes ?? NV_SHOW_MODES)],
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
 * A NON_VERBAL composing task: the learner builds the piece by selecting
 * strips and single word cards, or with their own AAC system. No `scoring`
 * is set: the activity's rubric scores it, as at every other level.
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

/** Convention skills: the learner's own capital or stop-mark choice is the construct. */
const CONVENTIONS_INDEPENDENCE: RubricCriterion = {
  id: "independence",
  description:
    "How much help the learner used with the capitals or stop marks (reading the words aloud is not help; pointing to, naming or fixing a word, tile or mark is help)",
  levels: [
    {
      score: 1,
      label: "With help",
      descriptor: "An adult or the device pointed to a word, tile or mark, said which one to change, or fixed it before the learner finished.",
    },
    {
      score: 2,
      label: "After one hint",
      descriptor: "The learner finished after one spoken reminder of the question (for example, 'Check each word'), with nothing pointed to, named or fixed.",
    },
    {
      score: 3,
      label: "On their own",
      descriptor: "The learner made every choice with no hint, pointing or fixing from anyone.",
    },
  ],
};

/** Opinion skill: the ideas are the construct; transcription is not. */
const IDEAS_INDEPENDENCE: RubricCriterion = {
  id: "independence",
  description:
    "How much help the learner used with the IDEAS (an adult writing down the learner's exact words is not help; an adult supplying the opinion, the reason or the closing, or rewording what the learner said, is help)",
  levels: [
    {
      score: 1,
      label: "With help",
      descriptor: "An adult or the device supplied the opinion, the reason or the closing: suggested the words, reworded what the learner said into a different sentence, offered a sentence or a ready-made reason or closing card to copy or pick, or chose a card for the learner.",
    },
    {
      score: 2,
      label: "After one hint",
      descriptor: "Every idea came from the learner after one spoken reminder of a part (for example, 'Now tell why'), with no idea, word or card suggested.",
    },
    {
      score: 3,
      label: "On their own",
      descriptor: "The opinion, the reason and the closing all came from the learner with no reminder. Dictating to an adult who writes the exact words, typing, or building the piece from single-word cards or the learner's own AAC words still counts as on their own.",
    },
  ],
};

/** Topic skill: its evidence statements are "with support", so the allowed support is named. */
const TOPIC_INDEPENDENCE: RubricCriterion = {
  id: "independence",
  description:
    "How much help the learner used to judge the parts (this skill is done with support: reading the piece aloud one part at a time and asking 'Is this about the topic?' is the allowed support; pointing to or naming the part that wandered is help)",
  levels: [
    {
      score: 1,
      label: "With help",
      descriptor: "An adult, a classmate or the device pointed to, named or tagged a part for the learner.",
    },
    {
      score: 2,
      label: "After one hint",
      descriptor: "The learner finished after one extra reminder (for example, 'Think about the title again'), with no part pointed to, named or tagged.",
    },
    {
      score: 3,
      label: "On their own",
      descriptor: "The learner judged every part with only the allowed support: the piece read aloud one part at a time and the topic question asked.",
    },
  ],
};

/** The rubric every grade-1 opinion composing task is scored with. */
function opinionRubric(): Rubric {
  return {
    criteria: [
      {
        id: "topic-and-opinion",
        description:
          "Names the topic and states what they think about it (any opinion is accepted; the opinion itself is never graded)",
        levels: [
          {
            score: 1,
            label: "Not yet",
            descriptor: "No opinion is stated yet: the learner names things without saying what they think, or does not respond.",
          },
          {
            score: 2,
            label: "Developing",
            descriptor: "States what they think, but the topic is not named, so a reader cannot tell what the piece is about (for example, only 'It is the best').",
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
            descriptor: "Gives no reason, or only says the opinion again (for example, 'because it is the best').",
          },
          {
            score: 2,
            label: "Developing",
            descriptor: "Gives a reason that does not fit the stated opinion, or one that only names the thing again (for example, 'because it is that one').",
          },
          {
            score: 3,
            label: "Secure",
            descriptor: "Gives at least one reason that tells why they think so (for example, what they can do with it or how it makes them feel).",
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
            descriptor: "The piece stops after the reason; nothing shows that it is finished.",
          },
          {
            score: 2,
            label: "Developing",
            descriptor: "The last part starts a new idea or a different opinion instead of closing the piece (for example, 'and I like slides too').",
          },
          {
            score: 3,
            label: "Secure",
            descriptor: "Ends with a closing word or sentence that shows the piece is finished (for example, 'That is why it is my pick', 'That is what I think', or simply 'The end').",
          },
        ],
      },
      IDEAS_INDEPENDENCE,
    ],
  };
}

const draft: Omit<ContentPack, "review"> = {
  id: "writing-1-fall-2026",
  title: "Writing — Grade 1 — Our Class News: Capitals, Stop Marks and Opinions — Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "writing",
  gradeBand: "1",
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
      "Capitalizing special names, choosing stop marks, composing opinions and checking topic focus all require symbolic text; pre-symbolic routines are unscored participation only.",
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Every prompt is read aloud and most are shown with a picture of the newspaper page, cards or frame they name. Learners answer by choosing a card, tapping the words that need fixing, sorting cards, placing tiles and tags, or composing on their page. Composing tasks (the opinion pieces and the learner's own sentences) may be handwritten, typed or dictated to an adult who writes the learner's exact words; transcription is not scored. Nothing is timed.",
      supports: [
        "read-aloud prompt audio with replay",
        "a picture of the page, cards or frame on the tasks that name one",
        "handwriting, typing or dictation to an adult scribe accepted for every composing task",
      ],
      responseModes: ["selection", "manipulation", "drawing", "verbal", "text"],
    },
    SUPPORTED: {
      description:
        "The same tasks and the same prompts, one step at a time: the adult or device reads each choice or sentence separately, keeps the four opinion strips or the date frame in view, and allows extra thinking time. For composing tasks the adult may write down the learner's exact words. Supplying an idea, pointing to a word or mark, or fixing it is help; it is recorded on the independence criterion and never as independent work.",
      supports: [
        "choices and sentences read aloud one at a time",
        "the opinion strips or date frame kept in view while composing or building",
        "extra thinking time",
      ],
      responseModes: ["selection", "pointing", "manipulation", "drawing", "verbal"],
    },
    LOW_VERBAL: {
      description:
        "Every activity has a re-authored prompt in short phrases that still asks the whole question. Keyed tasks stay scorable selections, sorts or placements answered by touching or pointing. Composing tasks are built with sentence-starter strips, single picture-word cards, blank cards for the learner's own single words, and stop-mark cards. No card is a ready-made reason or closing sentence: the learner puts the opinion and the reason together one word at a time, and a reason picked from a ready-made sentence card is scored as helped. The starter strips are a partial cue, and each such variant says so in its evidence claim.",
      supports: [
        "short-phrase prompt audio",
        "choices, cards and groups read aloud one at a time before answering",
        "sentence-starter strips, single picture-word cards and blank cards for composing",
      ],
      responseModes: ["selection", "pointing", "manipulation"],
    },
    NON_VERBAL: {
      description:
        "All four skills are claimed at this level and every activity has its own speech-free variant, written for this level, with a short prompt. Keyed tasks offer two cards at a time, each read aloud, and the learner chooses one by touch, pointing, eye gaze, switch or AAC. Capitals, stop marks and topic focus are shown this way, and the opinion skill also has two-card recognition tasks: picking the opinion, a reason or the closing of another writer's piece, or the part it is missing. A sort or tag task becomes one keyed choice, and its evidence claim says what it no longer covers. The instruction and reteach variants are unscored worked examples: the adult shows a model, which can put three cards, the four opinion strips or the parts of a short story in view at once, nothing the learner selects in them is scored, and a reteach try is noted, not scored. Composing tasks put more cards in play. The two stop-mark sentence tasks have no strips: the learner builds each sentence from picture-word, question-word and blank cards (feeling-word cards too on the summative), or with their own AAC system, and ends it with one of three stop-mark cards. The three opinion composing tasks are built on four starter strips with four picture-word cards and two blank cards for the learner's own scribed AAC words or drawings, or with the learner's own AAC system, which the grade-1 opinion evidence statement names as assembling. Composing shows writing by selection, not handwriting or spelling. No card is a ready-made sentence, reason or closing, so the opinion and the reason stay the learner's own. An adult may read a built piece back but never chooses a card for the learner.",
      supports: [
        "on keyed tasks, two cards at a time, each read aloud; touch, point, look or switch-select to answer",
        "worked examples read aloud part by part; a reteach try is noted, not scored",
        "for opinion pieces, four starter strips, single picture-word cards and blank cards for the learner's own AAC words or drawings; for stop-mark sentences, picture-word, question-word, feeling-word and blank cards with three stop-mark cards; or the learner's own AAC system",
        "no spoken response required",
      ],
      responseModes: ["selection", "pointing", "eye_gaze", "switch_scan", "aac_symbol", "manipulation", "gesture", "drawing"],
    },
    PRE_SYMBOLIC: {
      description:
        "No skill in this pack is claimed at this level. Writing an opinion piece, marking capitals and stop marks, and checking a piece for its topic are all work with symbolic text, and no evidence statement of these four skills describes a pre-symbolic performance. Facilitator-led real-object routines are authored on four activities only (the instruction and the reteach of the opinion skill and of the topic skill): choosing between two real objects, and taking out an object that does not belong with a set. They are shared participation routines observed by the adult: nothing in them is scored, taking part is all that is noted, they are not evidence of any grade-1 skill, and they do not form a lesson. The two convention skills have no routine at this level.",
      supports: [
        "two-real-object choice tray with pause-and-wait observation",
        "a real-object set for one familiar routine plus one object that does not belong",
      ],
      responseModes: ["gesture", "manipulation"],
    },
  },
  assets: [
    {
      id: "img-caps-three-kinds",
      kind: "inline_svg",
      src: CAPS_THREE_KINDS_SVG,
      alt: "Three cards. A smiling face with the name Amina, a calendar page with one day marked and the word Friday, and a calendar page showing 31 with the word October. The first letter of each word is a red capital. The captions say a person, a day, a month.",
    },
    {
      id: "img-date-line-frame",
      kind: "inline_svg",
      src: DATE_LINE_FRAME_SVG,
      alt: "A date-line frame with three empty spots in a row: a day spot, then a printed comma, then a month spot and a number spot.",
    },
    {
      id: "img-name-tag-calendar",
      kind: "inline_svg",
      src: NAME_TAG_CALENDAR_SVG,
      alt: "A name tag that says Mateo, next to a calendar page. The top of the calendar says April. Three day columns say Sunday, Monday and Tuesday, with the numbers 5, 6 and 7.",
    },
    {
      id: "img-stop-marks",
      kind: "inline_svg",
      src: STOP_MARKS_SVG,
      alt: "Three cards. A period, for telling. A question mark, for asking. An exclamation point, for a big feeling.",
    },
    {
      id: "img-voice-signs",
      kind: "inline_svg",
      src: VOICE_SIGNS_SVG,
      alt: "Three cards that show how a voice moves. A flat line that ends in a dot: calm voice stops, period. A line that curves upward: voice climbs up, question mark. A line that shoots sharply up: voice jumps, exclamation point.",
    },
    {
      id: "img-comic-strip",
      kind: "inline_svg",
      src: COMIC_STRIP_SVG,
      alt: "A three-panel comic strip. In panel 1 a child wearing only one shoe looks around near a table, and the speech bubble says: Where is my shoe. In panel 2 another child points at a shoe on the floor beside a door, and the bubble says: It is by the door. In panel 3 the first child smiles with both arms in the air, holding the shoe up high, and the bubble says: Thank you, I found it. None of the bubbles has a stop mark.",
    },
    {
      id: "img-opinion-strips-model",
      kind: "inline_svg",
      src: OPINION_STRIPS_MODEL_SVG,
      alt: "Four strips of an opinion piece. Topic: I am writing about recess games. I think: I think tag is the best game. Why: because everyone can play at once. Closing: That is why I pick tag.",
    },
    {
      id: "img-opinion-strips-blank",
      kind: "inline_svg",
      src: OPINION_STRIPS_BLANK_SVG,
      alt: "Four empty strips for planning an opinion piece, labeled Topic, I think, Why and Closing. Each strip has a blank line to fill.",
    },
    {
      id: "img-opinion-kit-choice",
      kind: "inline_svg",
      src: OPINION_KIT_CHOICE_SVG,
      alt: "Choice-time composing kit with four starter strips (I am writing about, I think, because, That is why), four single picture-word cards (blocks, drawing, build, fun) and two blank cards labeled your word, with no ready-made reason or closing sentences.",
    },
    {
      id: "img-opinion-kit-library",
      kind: "inline_svg",
      src: OPINION_KIT_LIBRARY_SVG,
      alt: "Library-box composing kit with four starter strips (I am writing about, I think, because, That is why), four single picture-word cards (animals, space, books, read) and two blank cards labeled your word, with no ready-made reason or closing sentences.",
    },
    {
      id: "img-opinion-kit-day",
      kind: "inline_svg",
      src: OPINION_KIT_DAY_SVG,
      alt: "School-day composing kit with four starter strips (I am writing about, I think, because, That is why), four single picture-word cards (recess, story, lunch, art) and two blank cards labeled your word, with no ready-made reason or closing sentences.",
    },
    {
      id: "img-four-finger-opinion",
      kind: "inline_svg",
      src: FOUR_FINGER_SVG,
      alt: "A hand with four fingers held up and numbered 1 to 4. The fingers are labeled topic, I think, why and closing.",
    },
    {
      id: "img-topic-check",
      kind: "inline_svg",
      src: TOPIC_CHECK_SVG,
      alt: "A story card. The topic is Our Bake Sale. The line We sold muffins has a green check. The line My bike is blue has a red X and the words wandered off. The line We made ten dollars has a green check.",
    },
    {
      id: "img-picnic-basket",
      kind: "inline_svg",
      src: PICNIC_BASKET_SVG,
      alt: "A picnic basket labeled Our Picnic with a sandwich and a cup going in, marked in. Beside it is a snow boot with a red X over it, marked out.",
    },
    {
      id: "img-reading-corner-poster",
      kind: "inline_svg",
      src: READING_POSTER_SVG,
      alt: "A poster titled Rules for the Reading Corner. It has four lines: Use a quiet voice. Pizza is yummy. Put books back on the shelf. Sit on a cushion. It also has two drawings: an open book and a rocket.",
    },
  ],
  activities: [
    // ═══════════ ccss-writing.1.L.2a — Capitalize names and dates ═══════════
    // (prerequisite ccss-writing.K.L.2a lives in the kindergarten packs; not probed here)
    // ── instruction ──
    {
      id: "w1-caps-inst-01",
      title: "Special names start with a capital",
      skillId: "ccss-writing.1.L.2a",
      type: "narration",
      phase: "instruction",
      prompt:
        "Welcome to Our Class News, the newspaper we are making together! Every page needs reporters' names and a date, so first we learn which words always start with a capital letter. Three kinds of words are special names: the name of a person, the name of a day of the week, and the name of a month. Watch me fix a line for the front page: 'Our reporters amina and leo sold muffins on friday in october.' The first word, 'Our', already has its capital. You know that rule. Now I check each word and ask: is this the name of a person, a day or a month? 'reporters' tells what they are, but it is not anyone's name, so it stays small. 'amina' is a person's name, so it gets a capital A. 'leo' is a person's name: capital L. 'muffins' is not a name: small. 'friday' is the name of a day: capital F. 'october' is the name of a month: capital O. Now it reads: 'Our reporters Amina and Leo sold muffins on Friday in October.' Names of people, days and months always start with a capital letter, wherever they are in the sentence.",
      difficulty: "intro",
      assetRefs: ["img-caps-three-kinds"],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Three kinds of words start with a capital letter: a person's name, a day, a month. Look: Amina. Friday. October. Words like 'reporters' and 'muffins' are not names. They stay small. Point to each card as I name it.",
            responseMode: "pointing",
            supports: ["cards named one at a time with a pause", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: reviewed(nvShow({
            prompt: "Names of people, days and months start with a capital letter: Amina, Friday, October.",
            assetRefs: ["img-caps-three-kinds"],
            supports: [
              "each card is named in turn with a pause; the learner looks at, touches or switch-selects it",
              "the adult then shows the front-page line with amina, leo, friday and october fixed, and that words like reporters and muffins stay small",
              NV_NO_SPEECH,
            ],
            note: "Worked example: names of people, days and months take a capital letter. No response is scored.",
          })),
        },
      },
    },
    // ── guided practice ──
    {
      id: "w1-caps-guided-01",
      title: "Find the day that needs a capital",
      skillId: "ccss-writing.1.L.2a",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's fix one together for the sports page. The line says: 'Our class ran a race on wednesday.' One word in this line is a special name that still needs its capital letter. Here is one hint: look for the name of a day of the week. Which word needs a capital?",
      difficulty: "intro",
      choices: [
        { id: "class", label: "class", correct: false },
        { id: "race", label: "race", correct: false },
        { id: "wednesday", label: "wednesday", correct: true },
      ],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "The line says: 'Our class ran a race on wednesday.' One word is a special name with no capital yet. Hint: look for the name of a day. Which word needs a capital? Touch it.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the one hint is repeated on request"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "'Our class ran a race on wednesday.' Hint: find the day. Which word needs a capital?",
            choices: [
              { id: "class", label: "class", correct: false },
              { id: "wednesday", label: "wednesday", correct: true },
            ],
            supports: ["the line is read aloud once and the hint is repeated on request", NV_CARDS, NV_NO_SPEECH],
            note: "With the day hint, the learner picks the day name that needs a capital over a plain word from the same line. One choice between two words; it does not show writing the capital.",
          })),
        },
      },
    },
    // ── independent practice ──
    {
      id: "w1-caps-ind-01",
      title: "Fix the pet-page line",
      skillId: "ccss-writing.1.L.2a",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Your turn, editor. This line is going on the pet page: 'Yesterday priya and tunde fed the class hamster.' Tap EVERY word that needs a capital letter.",
      difficulty: "core",
      choices: [
        { id: "priya", label: "priya", correct: true },
        { id: "tunde", label: "tunde", correct: true },
        { id: "fed", label: "fed", correct: false },
        { id: "class", label: "class", correct: false },
        { id: "hamster", label: "hamster", correct: false },
      ],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "The pet-page line says: 'Yesterday priya and tunde fed the class hamster.' Touch every word that needs a capital letter. There may be more than one.",
            responseMode: "selection",
            supports: ["the line is read aloud once, then each word card is named", "the prompt is repeated on request"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "'Yesterday priya and tunde fed the class hamster.' Which word card needs a capital letter?",
            choices: [
              { id: "tunde", label: "tunde", correct: true },
              { id: "class", label: "class", correct: false },
            ],
            supports: ["the line is read aloud once", NV_CARDS, NV_NO_SPEECH],
            note: "One choice between a person's name and a plain word from the line: shows the learner picks a name that needs a capital. It does not show finding every capital in the line or writing them.",
          })),
        },
      },
    },
    {
      id: "w1-caps-ind-02",
      title: "Build the date line",
      skillId: "ccss-writing.1.L.2a",
      type: "match",
      phase: "independent_practice",
      prompt:
        "Every front page needs a date line. Look at the frame: a day spot, a comma, a month spot and a number spot. Here are five tiles. Some start with a capital letter and some do not. Sort each tile: put the tiles a date line needs into their spots, and put the tiles it does not need in the tray.",
      difficulty: "core",
      assetRefs: ["img-date-line-frame"],
      choices: [
        { id: "tuesday-small", label: "tuesday", value: "Tray: not needed" },
        { id: "november-cap", label: "November", value: "Month spot" },
        { id: "ten", label: "10", value: "Number spot" },
        { id: "tuesday-cap", label: "Tuesday", value: "Day spot" },
        { id: "november-small", label: "november", value: "Tray: not needed" },
      ],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Build the date line: day spot, comma, month spot, number spot. Five tiles. Some start with a capital letter and some do not. Put the tiles a date needs in their spots. Put the others in the tray. Touch a tile, then touch where it goes.",
            responseMode: "selection",
            supports: ["the spots and the tray are named aloud before the learner starts", "tiles are named aloud on touch; their print shows which has a capital"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Build the date line. Which tile goes in the day spot?",
            assetRefs: ["img-date-line-frame"],
            choices: [
              { id: "tuesday-small", label: "tuesday", correct: false },
              { id: "tuesday-cap", label: "Tuesday", correct: true },
            ],
            supports: ["the date-line frame stays in view and its spots are named", NV_PRINT_CARDS, NV_NO_SPEECH],
            note: "One choice between the same day written with and without its capital: shows the learner picks the capitalized day name. It does not cover the month tile or placing every tile.",
          })),
        },
      },
    },
    // ── formative checks ──
    {
      id: "w1-caps-form-01",
      title: "Check: which lunch-page line is right?",
      skillId: "ccss-writing.1.L.2a",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "The lunch page needs one more line. Three cards say the same words, but their capital letters are different. Which card is written the right way?",
      difficulty: "core",
      choices: [
        { id: "names-month", label: "Hana and Omar made soup in January.", correct: true },
        { id: "every-word", label: "Hana And Omar Made Soup In January.", correct: false },
        { id: "first-only", label: "Hana and omar made soup in january.", correct: false },
      ],
      tags: [
        "context:class-newspaper",
        "misconception:every-word:every-word-gets-a-capital",
        "misconception:first-only:only-the-first-word-gets-a-capital",
      ],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "A line for the lunch page. Three cards say the same words. The capital letters are different. Which card is written the right way? Look at each card, then touch one.",
            responseMode: "selection",
            supports: LV_PRINT,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Two cards for the lunch page differ only in their capital letters. Which card is written the right way?",
            choices: [
              { id: "first-only", label: "Hana and omar", correct: false },
              { id: "names-month", label: "Hana and Omar", correct: true },
            ],
            supports: [NV_PRINT_CARDS, NV_NO_SPEECH],
            note: "Two short cards that differ in one capital; the distractor is the first-only misconception. It shows the learner sees that a person's name needs a capital. The every-word misconception and the month from the full item are not probed in this form.",
          })),
        },
      },
    },
    {
      id: "w1-caps-form-02",
      title: "Check: which date line is right?",
      skillId: "ccss-writing.1.L.2a",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "The weather page needs a date line. Three cards show the same date, but their capital letters are different. Which date line is written the right way?",
      difficulty: "core",
      choices: [
        { id: "small-day", label: "thursday, March 12", correct: false },
        { id: "small-month", label: "Thursday, march 12", correct: false },
        { id: "both-capitals", label: "Thursday, March 12", correct: true },
      ],
      tags: [
        "context:class-newspaper",
        "misconception:small-day:the-name-of-a-day-does-not-need-a-capital",
        "misconception:small-month:the-name-of-a-month-does-not-need-a-capital",
      ],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "A date line for the weather page. Three cards show the same date. The capital letters are different. Which date line is written the right way? Look at each card, then touch one.",
            responseMode: "selection",
            supports: LV_PRINT,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Weather page date line: which card has every capital letter where it belongs?",
            choices: [
              { id: "both-capitals", label: "Thursday, March 12", correct: true },
              { id: "small-month", label: "Thursday, march 12", correct: false },
            ],
            supports: [NV_PRINT_CARDS, NV_NO_SPEECH],
            note: "Two date cards that differ only in the month's capital: shows the learner capitalizes the month name. The small-day misconception from the full item is not probed in this form.",
          })),
        },
      },
    },
    // ── reteach ──
    {
      id: "w1-caps-reteach-01",
      title: "Another way in: the name tag and the calendar",
      skillId: "ccss-writing.1.L.2a",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's try it a different way, with a name tag and a calendar. Look at the name tag. It shows one special person: Mateo. A word that could go on a person's name tag starts with a capital letter. Now look at the calendar. The word at the top is the month: April. The words over the columns are the days: Sunday, Monday, Tuesday. The calendar's words for days and months start with a capital letter too. So here are two quick checks for any word. Could it go on a person's name tag? Is it a day or a month from the calendar? If the answer is yes, it starts with a capital. If the answer is no, it stays small. Try 'girl': it is not a name on a name tag and it is not on the calendar, so it stays small. Try 'sunday': it is on the calendar, so capital S. Now you try one. The word is 'zara'. It is the name of a girl in our class. Show me or tell me: capital or small?",
      difficulty: "intro",
      assetRefs: ["img-name-tag-calendar"],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "New way. Two checks. Could the word go on a person's name tag? Is it a day or a month on the calendar? Yes means capital. No means small. 'girl': small. 'sunday': capital S. Your turn: 'zara'. It is a girl's name. Point to the big-letter card for capital, or the small-letter card for small.",
            responseMode: "pointing",
            supports: ["two answer cards: a big A for capital and a small a for small", "the name tag and the calendar stay in view"],
          },
          NON_VERBAL: reviewed(nvShow({
            prompt: "Name-tag words and calendar words get capitals. Your turn: 'zara' is a girl's name. Capital or small?",
            assetRefs: ["img-name-tag-calendar"],
            supports: [
              "the name tag and the calendar stay in view; the adult models 'girl' (small) and 'sunday' (capital S)",
              "two answer cards for the try, a big A for capital and a small a for small; the learner touches, looks at or switch-selects one",
              NV_NO_SPEECH,
            ],
            note: "Reteach with the name-tag and calendar checks. The learner's try on 'zara' is noted, not scored.",
          })),
        },
      },
    },
    // ── transfer ──
    {
      id: "w1-caps-trans-01",
      title: "New place: the library's story-time poster",
      skillId: "ccss-writing.1.L.2a",
      type: "tap",
      phase: "transfer",
      prompt:
        "New place: the town library. The helpers made a poster, but its capital letters are missing. It says: 'Come and hear kenji and sofia read stories on saturday, february 7, in the library.' Tap EVERY word that needs a capital letter.",
      difficulty: "stretch",
      choices: [
        { id: "kenji", label: "kenji", correct: true },
        { id: "sofia", label: "sofia", correct: true },
        { id: "stories", label: "stories", correct: false },
        { id: "saturday", label: "saturday", correct: true },
        { id: "february", label: "february", correct: true },
        { id: "library", label: "library", correct: false },
      ],
      tags: ["context:library-poster"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "New place: the library. The poster says: 'Come and hear kenji and sofia read stories on saturday, february 7, in the library.' Touch every word that needs a capital letter. There is more than one.",
            responseMode: "selection",
            supports: ["the poster line is read aloud once, then each word card is named", "the prompt is repeated on request"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Library poster: 'read stories on saturday, february 7, in the library.' Which word needs a capital?",
            choices: [
              { id: "library", label: "library", correct: false },
              { id: "february", label: "february", correct: true },
            ],
            supports: [
              "the whole poster line is read aloud once: 'Come and hear kenji and sofia read stories on saturday, february 7, in the library.'",
              NV_CARDS,
              NV_NO_SPEECH,
            ],
            note: "In a new setting, the learner picks the month name over the plain word for a place, which stays small. One choice between two words; it does not show finding every capital on the poster.",
          })),
        },
      },
    },
    // ── summative ──
    {
      id: "w1-caps-summ-01",
      title: "Show what you know: tag the thank-you line",
      skillId: "ccss-writing.1.L.2a",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know. Here is the thank-you line for the back page: 'Thank you, ibrahim and lucy, for the photos you took on monday morning in september.' Six of its words are on cards. Give each card a tag: CAPITAL if the word must start with a capital letter, or SMALL if it stays small.",
      difficulty: "core",
      choices: [
        { id: "photos", label: "photos", value: "SMALL" },
        { id: "ibrahim", label: "ibrahim", value: "CAPITAL" },
        { id: "monday", label: "monday", value: "CAPITAL" },
        { id: "morning", label: "morning", value: "SMALL" },
        { id: "lucy", label: "lucy", value: "CAPITAL" },
        { id: "september", label: "september", value: "CAPITAL" },
      ],
      rubric: {
        criteria: [
          {
            id: "capitalizes-names-day-month",
            description: "Tags the two people's names, the day and the month CAPITAL",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "None or one of the four special names (ibrahim, lucy, monday, september) is tagged CAPITAL.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Two or three of the four special names are tagged CAPITAL.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "All four special names are tagged CAPITAL: ibrahim, lucy, monday and september.",
              },
            ],
          },
          {
            id: "leaves-other-words-small",
            description: "Tags the words that are not names SMALL",
            levels: [
              { score: 1, label: "Not yet", descriptor: "Neither photos nor morning is tagged SMALL." },
              { score: 2, label: "Developing", descriptor: "One of the two words, photos or morning, is tagged SMALL." },
              { score: 3, label: "Secure", descriptor: "Both photos and morning are tagged SMALL." },
            ],
          },
          CONVENTIONS_INDEPENDENCE,
        ],
      },
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "The thank-you line says: 'Thank you, ibrahim and lucy, for the photos you took on monday morning in september.' Six words are on cards. Give each card a tag: CAPITAL if it must start with a capital letter, SMALL if it stays small. Touch a card, then touch its tag.",
            responseMode: "manipulation",
            supports: ["each card is read aloud before it is placed", "the two tags are named aloud before the learner starts"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Back-page line: 'photos you took on monday morning.' Which word must start with a capital?",
            choices: [
              { id: "monday", label: "monday", correct: true },
              { id: "morning", label: "morning", correct: false },
            ],
            supports: [
              "the whole thank-you line is read aloud once: 'Thank you, ibrahim and lucy, for the photos you took on monday morning in september.'",
              NV_CARDS,
              NV_NO_SPEECH,
            ],
            note: "A single keyed choice between a day name and a time word that stays small. It does not cover the two people's names, the month or the other plain words the rubric scores, so it is weaker evidence than the full tag set.",
          })),
        },
      },
    },
    {
      id: "w1-caps-summ-02",
      title: "Show what you know: build the last date line",
      skillId: "ccss-writing.1.L.2a",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know. Build the date line for the last page of Our Class News. Put one tile in the day spot, one in the month spot and one in the number spot. Some tiles start with a capital letter and some do not. Leave the tiles a date line does not need in the tray.",
      difficulty: "core",
      assetRefs: ["img-date-line-frame"],
      choices: [
        { id: "december-small", label: "december", value: "Tray: not needed" },
        { id: "friday-cap", label: "Friday", value: "Day spot" },
        { id: "eighteen", label: "18", value: "Number spot" },
        { id: "friday-small", label: "friday", value: "Tray: not needed" },
        { id: "december-cap", label: "December", value: "Month spot" },
      ],
      rubric: {
        criteria: [
          {
            id: "date-capitals",
            description: "Chooses the day tile and the month tile that start with a capital letter",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "Neither the day spot nor the month spot holds a tile that starts with a capital letter.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "One of the two spots, the day spot or the month spot, holds a tile that starts with a capital letter.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "The day spot holds Friday and the month spot holds December, both starting with a capital letter.",
              },
            ],
          },
          {
            id: "date-order",
            description: "Assembles the date in order: day, month, number",
            levels: [
              { score: 1, label: "Not yet", descriptor: "No spot holds a tile of its own kind." },
              {
                score: 2,
                label: "Developing",
                descriptor: "One or two of the three spots hold a tile of their own kind (a day in the day spot, a month in the month spot, the number in the number spot).",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "A day tile is in the day spot, a month tile is in the month spot and the number is in the number spot.",
              },
            ],
          },
          CONVENTIONS_INDEPENDENCE,
        ],
      },
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Build the last date line: day spot, comma, month spot, number spot. Some tiles start with a capital letter and some do not. Put the tiles a date needs in their spots. Leave the others in the tray. Touch a tile, then touch where it goes.",
            responseMode: "manipulation",
            supports: ["the spots and the tray are named aloud before the learner starts", "tiles are named aloud on touch; their print shows which has a capital"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Last date line: which tile goes in the month spot?",
            assetRefs: ["img-date-line-frame"],
            choices: [
              { id: "december-cap", label: "December", correct: true },
              { id: "december-small", label: "december", correct: false },
            ],
            supports: ["the date-line frame stays in view and its spots are named", NV_PRINT_CARDS, NV_NO_SPEECH],
            note: "A single keyed choice between the month with and without its capital. It does not cover the day tile or putting the date in order, which the rubric also scores, so it is weaker evidence than the full task.",
          })),
        },
      },
    },

    // ═══════════ ccss-writing.1.L.2b — Choose the right stop mark ═══════════
    // (prerequisite ccss-writing.K.L.2b lives in the kindergarten packs; not probed here)
    // ── instruction ──
    {
      id: "w1-marks-inst-01",
      title: "Three stop marks: telling, asking, big feeling",
      skillId: "ccss-writing.1.L.2b",
      type: "narration",
      phase: "instruction",
      prompt:
        "Every sentence in Our Class News needs a stop mark at the end. A stop mark tells readers that the sentence is done and how to say it. There are three stop marks, and you already know their names. A period ends a telling sentence. A question mark ends an asking sentence. An exclamation point ends a sentence said with a big feeling, like a cheer or a surprise. Watch me choose the marks for the pet page. First line: 'Our hamster sleeps all day' I ask myself: am I telling, asking, or showing a big feeling? I am telling a fact in a calm voice, so I put a period. Second line: 'Where does he hide his seeds' I want to find something out, and my voice goes up at the end. That is asking, so I put a question mark. Third line: 'Hooray, he learned a new trick' I say that one like a cheer. That is a big feeling, so I put an exclamation point. Now the pet page reads: 'Our hamster sleeps all day. Where does he hide his seeds? Hooray, he learned a new trick!' Telling: period. Asking: question mark. Big feeling: exclamation point.",
      difficulty: "intro",
      assetRefs: ["img-stop-marks"],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Three stop marks. Telling: period. Asking: question mark. Big feeling: exclamation point. 'Our hamster sleeps all day' is telling, so it gets a period. 'Where does he hide his seeds' is asking, so it gets a question mark. 'Hooray, he learned a new trick' is a big feeling, so it gets an exclamation point. Point to each mark as I name it.",
            responseMode: "pointing",
            supports: ["marks named one at a time with a pause", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: reviewed(nvShow({
            prompt: "Period for telling. Question mark for asking. Exclamation point for a big feeling.",
            assetRefs: ["img-stop-marks"],
            supports: [
              "each mark is named in turn with one pet-page line said in its voice: 'Our hamster sleeps all day.' 'Where does he hide his seeds?' 'Hooray, he learned a new trick!'",
              "the learner looks at, touches or switch-selects each mark as it is named",
              NV_NO_SPEECH,
            ],
            note: "Worked example: telling, asking and big-feeling sentences and their stop marks. No response is scored.",
          })),
        },
      },
    },
    // ── guided practice ──
    {
      id: "w1-marks-guided-01",
      title: "Stop mark for the Question of the Week",
      skillId: "ccss-writing.1.L.2b",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's choose one together for the Question of the Week box. Listen to the line: 'What is your favorite fruit' Here is one hint: think about whether the writer is telling us something or trying to find something out. Which stop mark goes at the end?",
      difficulty: "intro",
      assetRefs: ["img-stop-marks"],
      choices: [
        { id: "period", label: "A period ( . )", correct: false },
        { id: "question", label: "A question mark ( ? )", correct: true },
        { id: "exclaim", label: "An exclamation point ( ! )", correct: false },
      ],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Listen: 'What is your favorite fruit' Hint: is the writer telling, or trying to find something out? Which stop mark goes at the end? Touch it.",
            responseMode: "selection",
            supports: ["the line is read aloud in the voice it is said in", "the one hint is repeated on request"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Question of the Week: 'What is your favorite fruit' Telling or asking? Which stop mark ends it?",
            assetRefs: ["img-stop-marks"],
            choices: [
              { id: "question", label: "A question mark ( ? )", correct: true },
              { id: "period", label: "A period ( . )", correct: false },
            ],
            supports: ["the line is read aloud and the telling-or-asking hint is repeated on request", NV_CARDS, NV_NO_SPEECH],
            note: "With the telling-or-asking hint, the learner picks the question mark over a period. One choice between two marks; the exclamation point is not offered.",
          })),
        },
      },
    },
    // ── independent practice ──
    {
      id: "w1-marks-ind-01",
      title: "Your own playground sentences",
      skillId: "ccss-writing.1.L.2b",
      type: "draw",
      phase: "independent_practice",
      prompt:
        "Your turn to be the reporter. Think about the playground. Make two sentences of your own for the playground page: one that TELLS something about the playground, and one that ASKS something about the playground. Write them on your page, or say them to a grown-up who writes your words. Then put the stop mark at the end of each sentence yourself.",
      difficulty: "core",
      evidenceClaim: {
        demand: "independent_generation",
        note: "The learner produces two sentences of their own and chooses each end mark. An adult may write the words; the stop marks must be the learner's own.",
      },
      rubric: {
        criteria: [
          {
            id: "own-sentences",
            description: "Makes one telling sentence and one asking sentence of their own about the playground",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "Makes no sentence, or only repeats a sentence someone else said.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Makes one sentence of their own, or two sentences of the same kind (both telling or both asking).",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Makes one telling sentence and one asking sentence in their own words.",
              },
            ],
          },
          {
            id: "marks-match",
            description: "Ends each of their sentences with the stop mark that matches it",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "Puts no stop mark, or neither mark matches its sentence.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "One sentence ends with its matching mark; the other mark is missing or does not match.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "The telling sentence ends with a period (an exclamation point also matches if the learner said that sentence with a big feeling) and the asking sentence ends with a question mark, each mark chosen and placed by the learner.",
              },
            ],
          },
          CONVENTIONS_INDEPENDENCE,
        ],
      },
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Be the reporter. Topic: the playground. Build one sentence that tells about the playground. Build one sentence that asks about the playground. Use your word cards or your own words. Then put a stop-mark card at the end of each sentence yourself.",
            responseMode: "manipulation",
            supports: [
              "playground picture-word cards, question-word cards and blank cards for the learner's own words",
              "three stop-mark cards: period, question mark and exclamation point",
              "an adult may read each built sentence back in a flat voice, without naming a mark",
            ],
          },
          NON_VERBAL: reviewed(nvCompose({
            prompt: "Playground page: build one telling sentence and one asking sentence from cards. End each with a stop-mark card.",
            supports: [
              "playground picture-word cards, question-word cards and blank cards, or the learner's own AAC system; no card is a ready-made sentence",
              "three stop-mark cards: period, question mark and exclamation point",
              "an adult may read each built sentence back in a flat voice without naming a mark, and never chooses a card; no spoken response required",
            ],
            note: "Composition by selection: the learner builds each sentence from single word cards or their own AAC system and picks each stop-mark card. It shows sentence building and the learner's own stop-mark choices, not handwriting or spelling. The word cards are a partial cue, so this is not unprompted generation. Scored on the same rubric.",
          })),
        },
      },
    },
    {
      id: "w1-marks-ind-02",
      title: "Sort the sports-page lines",
      skillId: "ccss-writing.1.L.2b",
      type: "match",
      phase: "independent_practice",
      prompt:
        "Four lines are going on the sports page, and none has a stop mark yet. Listen to how each line is said. Sort each line onto the stop mark it needs.",
      difficulty: "core",
      choices: [
        { id: "field", label: "The race was on the field", value: "Period ( . )" },
        { id: "who", label: "Who won the race", value: "Question mark ( ? )" },
        { id: "finished", label: "Hooray, we all finished", value: "Exclamation point ( ! )" },
        { id: "lap", label: "Did you see the last lap", value: "Question mark ( ? )" },
      ],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Four lines for the sports page. No stop marks yet. Listen to how each line is said. Sort each line onto its stop mark: period, question mark or exclamation point. Touch a line, then touch its mark.",
            responseMode: "selection",
            supports: ["each line is read aloud in the voice it is said in before it is placed", "the three marks are named aloud before the learner starts"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Sports page: 'Did you see the last lap' Which stop mark does this line need?",
            choices: [
              { id: "period", label: "A period ( . )", correct: false },
              { id: "question", label: "A question mark ( ? )", correct: true },
            ],
            supports: ["the line is read aloud in the voice it is said in", NV_CARDS, NV_NO_SPEECH],
            note: "One line and two stop-mark cards: shows the learner matches an asking line with no question word at the start to a question mark. It does not cover sorting all four lines or the exclamation point.",
          })),
        },
      },
    },
    // ── formative checks ──
    {
      id: "w1-marks-form-01",
      title: "Check: the huge pumpkin",
      skillId: "ccss-writing.1.L.2b",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Here is a line for the garden page. Priya says it with a big, amazed voice: 'What a huge pumpkin' Which stop mark goes at the end?",
      difficulty: "core",
      choices: [
        { id: "period", label: "A period ( . )", correct: false },
        { id: "question", label: "A question mark ( ? )", correct: false },
        { id: "exclaim", label: "An exclamation point ( ! )", correct: true },
      ],
      tags: [
        "context:class-newspaper",
        "misconception:period:a-period-ends-every-sentence",
        "misconception:question:a-sentence-that-starts-with-a-question-word-is-always-asking",
      ],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Priya says this with a big, amazed voice: 'What a huge pumpkin' Which stop mark goes at the end? Listen to each mark's name, then touch one.",
            responseMode: "selection",
            supports: ["the line is read aloud in a big, amazed voice", "each mark is named aloud one at a time before answering"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Garden page. Priya says it amazed: 'What a huge pumpkin' Which stop mark ends it?",
            choices: [
              { id: "question", label: "A question mark ( ? )", correct: false },
              { id: "exclaim", label: "An exclamation point ( ! )", correct: true },
            ],
            supports: ["the line is read aloud in a big, amazed voice", NV_CARDS, NV_NO_SPEECH],
            note: "Two stop-mark cards; the distractor is the question mark that a 'What' opening invites. The period misconception from the full item is not probed in this form.",
          })),
        },
      },
    },
    {
      id: "w1-marks-form-02",
      title: "Check: Tunde's pizza line",
      skillId: "ccss-writing.1.L.2b",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Here is a line for the lunch page. Tunde says it to his friend: 'Do you like pizza' Three cards show the line with different stop marks. Which card is written the right way?",
      difficulty: "core",
      choices: [
        { id: "exclaim-card", label: "Do you like pizza!", correct: false },
        { id: "question-card", label: "Do you like pizza?", correct: true },
        { id: "period-card", label: "Do you like pizza.", correct: false },
      ],
      tags: [
        "context:class-newspaper",
        "misconception:exclaim-card:an-exclamation-point-fits-any-eager-sentence",
        "misconception:period-card:a-period-is-used-even-when-asking",
      ],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Tunde says this to his friend: 'Do you like pizza' Three cards show the line. The stop marks are different. Which card is written the right way? Look at each card, then touch one.",
            responseMode: "selection",
            supports: LV_PRINT,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Lunch page: Tunde says to his friend, 'Do you like pizza' Which stop mark ends it?",
            choices: [
              { id: "question", label: "A question mark ( ? )", correct: true },
              { id: "period", label: "A period ( . )", correct: false },
            ],
            supports: ["the line is read aloud the way Tunde says it to his friend", NV_CARDS, NV_NO_SPEECH],
            note: "The learner picks the end mark from two mark cards instead of comparing three written lines. It shows matching an asking line to a question mark over a period; the exclamation-point misconception is not probed in this form.",
          })),
        },
      },
    },
    // ── reteach ──
    {
      id: "w1-marks-reteach-01",
      title: "Another way in: hear it, then sign it",
      skillId: "ccss-writing.1.L.2b",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's try it with voices and hands instead of looking at marks. Listen to this in a flat, calm voice: 'I have a red hat.' The voice walks along and stops. Hold your fist out like a dot: that is a period. Now listen to it as asking: 'Do you have a red hat?' Hear the voice climb up at the end? Draw a hook in the air: that is a question mark. Now listen to a cheer: 'I found my red hat!' The voice jumps. Shoot one arm straight up: that is an exclamation point. A calm voice stops: period. A voice climbs up to ask: question mark. A voice jumps with a big feeling: exclamation point. You can point to the mark cards if hand signs are not for you. Now you try one. Listen: 'Where is my hat' Show me the sign for its stop mark, or tell me its name.",
      difficulty: "intro",
      assetRefs: ["img-voice-signs"],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "New way: listen to the voice. A calm voice stops: fist out, period. A voice climbs up to ask: hook in the air, question mark. A voice jumps with a big feeling: arm up, exclamation point. Your turn. Listen: 'Where is my hat' Point to the card for its stop mark.",
            responseMode: "pointing",
            supports: ["the three voice cards stay in view", "each example is said aloud in its own voice"],
          },
          NON_VERBAL: reviewed(nvShow({
            prompt: "Calm voice stops: period. Voice climbs: question mark. Voice jumps: exclamation point. Your turn: 'Where is my hat'",
            assetRefs: ["img-voice-signs"],
            responseModes: ["pointing", "gesture", "eye_gaze", "selection", "switch_scan"],
            supports: [
              "each example is said aloud in its own voice and its hand sign is modeled: fist out, a hook in the air, an arm up",
              "the learner shows the mark for 'Where is my hat' with a hand sign, or by touching, looking at or switch-selecting a voice card",
              NV_NO_SPEECH,
            ],
            note: "Reteach through voices and hand signs. The learner's try is noted, not scored.",
          })),
        },
      },
    },
    // ── transfer ──
    {
      id: "w1-marks-trans-01",
      title: "New place: speech bubbles in a comic strip",
      skillId: "ccss-writing.1.L.2b",
      type: "drag_drop",
      phase: "transfer",
      prompt:
        "New place: a comic strip for the back page. The three speech bubbles have no stop marks. Look at the pictures to see how each one is said. In panel 1, a child with one shoe missing looks all around: 'Where is my shoe' In panel 2, a friend calmly points to the door: 'It is by the door' In panel 3, the child holds the shoe up high and jumps for joy: 'Thank you, I found it' Give each bubble the stop mark it needs.",
      difficulty: "stretch",
      assetRefs: ["img-comic-strip"],
      choices: [
        { id: "bubble-2", label: "Bubble 2: It is by the door", value: "Period ( . )" },
        { id: "bubble-3", label: "Bubble 3: Thank you, I found it", value: "Exclamation point ( ! )" },
        { id: "bubble-1", label: "Bubble 1: Where is my shoe", value: "Question mark ( ? )" },
      ],
      tags: ["context:comic-strip"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "New place: a comic strip. Three speech bubbles. No stop marks. Panel 1: a child looks all around. 'Where is my shoe' Panel 2: a friend calmly points. 'It is by the door' Panel 3: the child jumps for joy. 'Thank you, I found it' Give each bubble its stop mark. Touch a bubble, then touch its mark.",
            responseMode: "manipulation",
            supports: ["each bubble is read aloud in the voice its picture shows", "the three marks are named aloud before the learner starts"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Look at comic panel 3. Which stop mark ends 'Thank you, I found it'?",
            assetRefs: ["img-comic-strip"],
            choices: [
              { id: "period", label: "A period ( . )", correct: false },
              { id: "exclaim", label: "An exclamation point ( ! )", correct: true },
            ],
            supports: ["the bubble's words are read aloud once in a plain voice; the picture shows how they are said", NV_CARDS, NV_NO_SPEECH],
            note: "In a new setting, the learner uses the picture to pick the end mark for one speech bubble. One choice between two marks; it does not cover the other two bubbles.",
          })),
        },
      },
    },
    // ── summative ──
    {
      id: "w1-marks-summ-01",
      title: "Show what you know: stop marks for the front page",
      skillId: "ccss-writing.1.L.2b",
      type: "match",
      phase: "summative",
      prompt:
        "Show what you know. Four lines are ready for the front page of Our Class News, but their stop marks are missing. Listen to how each line is said. Give each line the stop mark it needs.",
      difficulty: "core",
      choices: [
        { id: "read", label: "Have you read it yet", value: "Question mark ( ? )" },
        { id: "pages", label: "It has four pages", value: "Period ( . )" },
        { id: "wow", label: "Wow, everyone loves it", value: "Exclamation point ( ! )" },
        { id: "made", label: "Our class made a newspaper", value: "Period ( . )" },
      ],
      rubric: {
        criteria: [
          {
            id: "marks-match",
            description: "Gives each line read aloud the stop mark that matches how it is said",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "None or one of the four lines has the stop mark that matches it.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Two or three of the four lines have the matching stop mark.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "All four lines have the matching stop mark: a period on each of the two telling lines, a question mark on the asking line and an exclamation point on the excited line.",
              },
            ],
          },
          CONVENTIONS_INDEPENDENCE,
        ],
      },
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Four lines for the front page. The stop marks are missing. Listen to how each line is said. Give each line its stop mark: period, question mark or exclamation point. Touch a line, then touch its mark.",
            responseMode: "selection",
            supports: ["each line is read aloud in the voice it is said in before it is placed", "the three marks are named aloud before the learner starts"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Front-page line: 'Wow, everyone loves it' Listen to how it is said. Which stop mark ends it?",
            choices: [
              { id: "exclaim", label: "An exclamation point ( ! )", correct: true },
              { id: "period", label: "A period ( . )", correct: false },
            ],
            supports: ["the line is read aloud in the voice it is said in", NV_CARDS, NV_NO_SPEECH],
            note: "A single keyed choice between two stop marks for one line. It does not cover the four lines the rubric scores, so it is weaker evidence than the full sort.",
          })),
        },
      },
    },
    {
      id: "w1-marks-summ-02",
      title: "Show what you know: your own rainy-day sentences",
      skillId: "ccss-writing.1.L.2b",
      type: "draw",
      phase: "summative",
      prompt:
        "Show what you know, reporter. Think about a rainy day. Make three sentences of your own about a rainy day: one that tells, one that asks, and one that shows a big feeling. Write them on your page, or say them to a grown-up who writes your words. Then put the stop mark at the end of each sentence yourself.",
      difficulty: "core",
      evidenceClaim: {
        demand: "independent_generation",
        note: "The learner produces a telling, an asking and an exclaiming sentence of their own and chooses each end mark. An adult may write the words; the stop marks must be the learner's own.",
      },
      rubric: {
        criteria: [
          {
            id: "three-kinds",
            description: "Makes a telling sentence, an asking sentence and a big-feeling sentence of their own about a rainy day",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "Makes no sentence of their own, or sentences of only one kind.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Makes sentences of two of the three kinds (telling, asking, big feeling).",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Makes all three kinds in their own words: one that tells, one that asks and one that shows a big feeling.",
              },
            ],
          },
          {
            id: "marks-match",
            description: "Ends each of their sentences with the stop mark that matches it",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "Puts no stop marks, or none of the marks matches its sentence.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "One or two of the learner's sentences end with the matching stop mark.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Every sentence the learner made ends with its matching mark (period for telling, question mark for asking, exclamation point for a big feeling), each chosen and placed by the learner.",
              },
            ],
          },
          CONVENTIONS_INDEPENDENCE,
        ],
      },
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Show what you know. Topic: a rainy day. Build three sentences of your own: one that tells, one that asks, one that shows a big feeling. Use your word cards or your own words. Then put a stop-mark card at the end of each sentence yourself.",
            responseMode: "manipulation",
            supports: [
              "rainy-day picture-word cards, question-word cards, feeling-word cards and blank cards for the learner's own words",
              "three stop-mark cards: period, question mark and exclamation point",
              "an adult may read each built sentence back in a flat voice, without naming a mark",
            ],
          },
          NON_VERBAL: reviewed(nvCompose({
            prompt: "Rainy day: build three sentences from cards that tell, ask and show a big feeling. Add each stop mark.",
            supports: [
              "rainy-day picture-word cards, question-word cards, feeling-word cards and blank cards, or the learner's own AAC system; no card is a ready-made sentence",
              "three stop-mark cards: period, question mark and exclamation point",
              "an adult may read each built sentence back in a flat voice without naming a mark, and never chooses a card; no spoken response required",
            ],
            note: "Composition by selection: the learner builds a telling, an asking and a big-feeling sentence from single word cards or their own AAC system and picks each stop-mark card. It shows sentence building and the learner's own stop-mark choices, not handwriting or spelling. The word cards are a partial cue, so this is not unprompted generation. Scored on the same rubric.",
          })),
        },
      },
    },

    // ═══════════ ccss-writing.1.W.1 — Give your opinion with a reason ═══════════
    // (graph entry point: no prerequisite inside this graph)
    // ── instruction ──
    {
      id: "w1-opin-inst-01",
      title: "The What We Think column: four parts of an opinion",
      skillId: "ccss-writing.1.W.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "The best-loved part of Our Class News is the What We Think column. In it, reporters write opinions. An opinion is what YOU think or like. It is not right or wrong, and two friends can have different opinions. A good opinion piece has four parts. One: name your topic, so readers know what you are writing about. Two: say what you think. Three: give a reason that tells why. Four: wrap it up with a closing. Watch me write one. First I name my topic: 'I am writing about recess games.' Next I say what I think: 'I think tag is the best game.' Now I ask myself: why do I think that? Here is my reason: 'because everyone can play at once.' Last, I wrap it up so my reader knows I am done: 'That is why I pick tag.' Listen to the whole piece: 'I am writing about recess games. I think tag is the best game because everyone can play at once. That is why I pick tag.' Topic, what I think, why, closing. You might pick a different game, and that is fine. Your opinion is yours.",
      difficulty: "intro",
      assetRefs: ["img-opinion-strips-model"],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: coreWithRoutine(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "An opinion is what YOU think. It is not right or wrong. An opinion piece has four parts. One: name the topic. 'Recess games.' Two: say what you think. 'Tag is the best game.' Three: tell why. 'Everyone can play at once.' Four: wrap it up. 'That is why I pick tag.' Point to each strip as I read it.",
            responseMode: "pointing",
            supports: ["strips read aloud one at a time with a pause", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: reviewed(nvShow({
            prompt: "An opinion piece has four parts: the topic, what I think, why, and a closing.",
            assetRefs: ["img-opinion-strips-model"],
            supports: [
              "each strip is read aloud with a pause: 'I am writing about recess games.' 'I think tag is the best game' 'because everyone can play at once.' 'That is why I pick tag.'",
              "the adult says that an opinion is what the writer thinks and is not right or wrong; the learner looks at, touches or switch-selects each strip",
              NV_NO_SPEECH,
            ],
            note: "Worked example of the four parts of an opinion piece. No response is scored.",
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: this is a shared choosing routine. Nothing is scored and it is not evidence of the grade-1 skill; note only that the learner took part. Offer two real, safe play objects the learner knows, such as a soft ball and a shaker, one in each hand at the learner's eye level. Wait. Watch for a reach, a look held on one object, or a lean toward it, and give that object. Name the choice: 'You picked the shaker.' Then watch what the learner does with it and name that too: 'You shake it. It makes a sound.' Swap hands and offer the pair again.",
            responseMode: "gesture",
            supports: ["two familiar real objects offered at eye level", "pause-and-wait, then the adult names the observed choice"],
          },
        },
      },
    },
    // ── guided practice ──
    {
      id: "w1-opin-guided-01",
      title: "Find a reason for Zara's opinion",
      skillId: "ccss-writing.1.W.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's write one together for the What We Think column. Zara's topic is class snacks. She wrote: 'I think apple slices are the best class snack.' Now she needs a reason. Here is one hint: a reason answers the question 'Why do you think that?' Which card is a reason for Zara's opinion?",
      difficulty: "intro",
      evidenceClaim: {
        demand: "recognition",
        note: "Choosing a reason card shows the learner can recognize a reason. It is not evidence of composing an opinion piece.",
      },
      choices: [
        { id: "topic-again", label: "Apple slices are a snack.", correct: false },
        { id: "opinion-again", label: "I like apple slices best.", correct: false },
        { id: "reason", label: "They are sweet and crunchy.", correct: true },
      ],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Zara wrote: 'I think apple slices are the best class snack.' She needs a reason. Hint: a reason tells why. Which card tells why? Listen to each card, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the one hint is repeated on request"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Zara thinks apple slices are the best class snack. Which card tells why she thinks so?",
            choices: [
              { id: "opinion-again", label: "The best snack", correct: false },
              { id: "reason", label: "Sweet and crunchy", correct: true },
            ],
            supports: [
              "each card is read aloud as the sentence it stands for: 'Apple slices are the best snack.' and 'They are sweet and crunchy.'; the hint 'A reason tells why' is repeated on request",
              "the learner touches, points to, looks at or switch-selects one card",
              NV_NO_SPEECH,
            ],
            note: "Two short cards read aloud: the learner tells a reason from the opinion said again. Recognition only; not evidence of composing an opinion piece.",
          })),
        },
      },
    },
    {
      id: "w1-opin-guided-02",
      title: "Wrap up Zara's piece",
      skillId: "ccss-writing.1.W.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Zara's piece is almost done: 'I am writing about class snacks. I think apple slices are the best because they are sweet and crunchy.' It stops too soon. Here is one hint: a closing lets the reader know you are finished, and it can say what you think one more time. Which card is a closing for Zara's piece?",
      difficulty: "core",
      evidenceClaim: {
        demand: "recognition",
        note: "Choosing a closing card shows the learner can recognize a closing. It is not evidence of composing an opinion piece.",
      },
      choices: [
        { id: "closing", label: "That is why apple slices are my pick.", correct: true },
        { id: "new-idea", label: "Popcorn is a snack too.", correct: false },
        { id: "reason-again", label: "They are sweet and crunchy.", correct: false },
      ],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Zara's piece: 'I think apple slices are the best because they are sweet and crunchy.' It needs a closing. Hint: a closing shows you are finished. It can say what you think one more time. Which card is a closing? Listen to each card, then touch one.",
            responseMode: "selection",
            supports: ["each choice is read aloud one at a time before answering", "the one hint is repeated on request"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Zara thinks apple slices are best because they are sweet and crunchy. Which card closes her piece?",
            choices: [
              { id: "closing", label: "So apples win.", correct: true },
              { id: "reason-again", label: "They taste sweet.", correct: false },
            ],
            supports: [
              "Zara's piece is read aloud first: 'I am writing about class snacks. I think apple slices are the best because they are sweet and crunchy.'",
              NV_CARDS,
              NV_NO_SPEECH,
            ],
            note: "Two cards: a closing and the reason said again. The learner recognizes the card that finishes the piece; the new-idea misconception is not probed. Recognition only; not evidence of composing a closing.",
          })),
        },
      },
    },
    // ── independent practice ──
    {
      id: "w1-opin-ind-01",
      title: "Your opinion piece: choice time",
      skillId: "ccss-writing.1.W.1",
      type: "draw",
      phase: "independent_practice",
      prompt:
        "Your turn to write for the What We Think column. The topic is choice time. Which do you think is better at choice time: building with blocks, or drawing? You may pick another choice-time activity if you like it more. There is no right or wrong answer. Make your opinion piece with all four parts: name the topic, say what you think, give a reason why, and add a closing. Write it on your page, type it, or say it to a grown-up who writes down your exact words.",
      difficulty: "core",
      assetRefs: ["img-opinion-strips-blank", "img-opinion-kit-choice"],
      evidenceClaim: {
        demand: "independent_generation",
        note: "The learner composes their own opinion piece; no sentence is supplied. Handwriting, typing or dictation to an adult scribe are all accepted and transcription is not scored.",
      },
      rubric: opinionRubric(),
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Topic: choice time. Blocks or drawing: which do you think is better? You may pick something else. No right or wrong. Build your opinion piece with the strips and word cards: the topic, what you think, a reason why in your own words, and a closing. Say a word and a grown-up writes it on a blank card.",
            responseMode: "manipulation",
            supports: [
              "four starter strips: 'I am writing about', 'I think', 'because', 'That is why'",
              "four single picture-word cards (blocks, drawing, build, fun); no card is a ready-made reason or closing sentence",
              "two blank cards ('your word'): an adult writes the learner's own single words exactly as said",
            ],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Built with sentence-starter strips, single-word picture cards and the learner's own words on blank cards: the opinion and the reason are the learner's own, put together one word at a time. The strips are a partial cue, so this is not unprompted generation. A reason picked from a ready-made sentence card is recognition and is scored With help. Scored on the same rubric.",
            },
          },
          NON_VERBAL: reviewed(nvCompose({
            prompt: "Choice time: blocks or drawing? Use the four strips and word cards to build your opinion, reason and closing.",
            assetRefs: ["img-opinion-strips-blank", "img-opinion-kit-choice"],
            supports: [
              "four starter strips: 'I am writing about', 'I think', 'because', 'That is why'",
              "four single picture-word cards (blocks, drawing, build, fun) or the learner's own AAC system, and two blank cards for the learner's own scribed AAC words or drawings; any choice-time activity is accepted, and no card is a ready-made reason or closing sentence",
              "the learner selects each strip and card by touch, eye gaze or switch; an adult reads the built piece back but never chooses a card; no spoken response required",
            ],
            note: "Composition by selection: the learner builds the piece from starter strips and single picture-word cards or their own AAC vocabulary, which the grade-1 opinion evidence statement names as assembling. It shows the topic, opinion, reason and closing the learner chose, not handwriting or spelling. The strips are a partial cue. A reason or closing an adult supplies, or a card an adult chooses, is scored With help. Scored on the same rubric.",
          })),
        },
      },
    },
    {
      id: "w1-opin-ind-02",
      title: "What is Leo's piece missing?",
      skillId: "ccss-writing.1.W.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Leo wrote for the What We Think column: 'I am writing about lunch. I think noodles are the best lunch. That is what I think.' One of the four parts of an opinion piece is missing. Which part does Leo still need to add?",
      difficulty: "core",
      evidenceClaim: {
        demand: "recognition",
        note: "Naming the missing part shows the learner knows the parts of an opinion piece. It is not evidence of composing one.",
      },
      choices: [
        { id: "topic", label: "The topic", correct: false },
        { id: "closing", label: "A closing", correct: false },
        { id: "reason", label: "A reason that tells why", correct: true },
      ],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Leo wrote: 'I am writing about lunch. I think noodles are the best lunch. That is what I think.' One part is missing. Which part does Leo still need: the topic, a closing, or a reason that tells why? Touch it.",
            responseMode: "selection",
            supports: LV_CHOICES,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Leo wrote: 'I am writing about lunch. I think noodles are best. That is what I think.' What is missing?",
            choices: [
              { id: "closing", label: "A closing", correct: false },
              { id: "reason", label: "A reason why", correct: true },
            ],
            supports: ["Leo's piece is read aloud one sentence at a time", NV_CARDS, NV_NO_SPEECH],
            note: "Choosing between two part cards shows the learner can find the missing reason in a piece that has a closing; the topic card is not offered. Recognition only; not evidence of composing.",
          })),
        },
      },
    },
    // ── formative checks ──
    {
      id: "w1-opin-form-01",
      title: "Check: a reason for Hana's opinion",
      skillId: "ccss-writing.1.W.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Hana wrote for the What We Think column: 'I think the slide is the best thing on the playground.' Which sentence gives a reason for Hana's opinion?",
      difficulty: "core",
      evidenceClaim: {
        demand: "recognition",
        note: "Choosing the reason shows the learner can tell a reason from a restated opinion or a plain fact. It is not evidence of composing.",
      },
      choices: [
        { id: "fact", label: "The slide is next to the swings.", correct: false },
        { id: "reason", label: "It is fast and fun to zoom down.", correct: true },
        { id: "opinion-again", label: "The slide is the best.", correct: false },
      ],
      tags: [
        "context:class-newspaper",
        "misconception:fact:any-fact-about-the-topic-is-a-reason",
        "misconception:opinion-again:saying-the-opinion-again-is-a-reason",
      ],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Hana wrote: 'I think the slide is the best thing on the playground.' Which sentence gives a reason for her opinion? Listen to each one, then touch it.",
            responseMode: "selection",
            supports: LV_CHOICES,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Hana thinks the slide is the best thing on the playground. Which card gives a reason?",
            choices: [
              { id: "fact", label: "Next to swings", correct: false },
              { id: "reason", label: "Fast and fun", correct: true },
            ],
            supports: [
              "each card is read aloud as the sentence it stands for: 'The slide is next to the swings.' and 'It is fast and fun to zoom down.'",
              "the learner touches, points to, looks at or switch-selects one card",
              NV_NO_SPEECH,
            ],
            note: "Two cards read aloud: the learner tells a reason from a plain fact about the slide. The restated-opinion misconception is not probed in this form. Recognition only; not evidence of composing.",
          })),
        },
      },
    },
    {
      id: "w1-opin-form-02",
      title: "Check: which sentence tells what Mateo thinks?",
      skillId: "ccss-writing.1.W.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Mateo is starting a piece about bugs for the What We Think column. Which sentence tells what Mateo THINKS?",
      difficulty: "core",
      evidenceClaim: {
        demand: "recognition",
        note: "Choosing the opinion sentence shows the learner can tell an opinion from a fact or a topic label. It is not evidence of composing.",
      },
      choices: [
        { id: "opinion", label: "Ladybugs are the prettiest bugs.", correct: true },
        { id: "fact", label: "A ladybug has six legs.", correct: false },
        { id: "topic-only", label: "This is about bugs.", correct: false },
      ],
      tags: [
        "context:class-newspaper",
        "misconception:fact:a-fact-about-the-topic-is-an-opinion",
        "misconception:topic-only:naming-the-topic-is-the-same-as-giving-an-opinion",
      ],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Mateo is writing about bugs. Which sentence tells what Mateo THINKS? Listen to each one, then touch it.",
            responseMode: "selection",
            supports: LV_CHOICES,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Mateo is writing about bugs. Which card tells what Mateo thinks?",
            choices: [
              { id: "opinion", label: "Ladybugs are prettiest", correct: true },
              { id: "fact", label: "Ladybugs have spots", correct: false },
            ],
            supports: [
              "each card is read aloud as the sentence it stands for: 'Ladybugs are the prettiest bugs.' and 'Ladybugs have spots.'",
              "the learner touches, points to, looks at or switch-selects one card",
              NV_NO_SPEECH,
            ],
            note: "Two parallel cards: the learner tells an opinion from a fact. The topic-label misconception is not probed in this form. Recognition only; not evidence of composing.",
          })),
        },
      },
    },
    // ── reteach ──
    {
      id: "w1-opin-reteach-01",
      title: "Another way in: an opinion on four fingers",
      skillId: "ccss-writing.1.W.1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's build an opinion on our fingers instead of on paper. Use your own hand, or the hand in the picture. Finger one is the topic: 'Zoo animals.' Finger two is what I think: 'Elephants are the best zoo animal.' Finger three is why. Before this finger I say the bridge word BECAUSE: 'because they spray water with their trunks.' Finger four is the closing: 'So I pick elephants.' Touch each finger with me: zoo animals; elephants are the best; because they spray water with their trunks; so I pick elephants. If finger three has nothing to say, ask yourself, 'Why do I think that?' If finger four has nothing to say, tell what you think one more time. Now you try one part. Touch finger two, then show me or tell me which zoo animal YOU think is best. Any animal is a fine answer.",
      difficulty: "intro",
      assetRefs: ["img-four-finger-opinion"],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: coreWithRoutine(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "New way: four fingers. One: the topic. 'Zoo animals.' Two: what I think. 'Elephants are the best.' Three: why. 'Because they spray water with their trunks.' Four: the closing. 'So I pick elephants.' Your turn. Which zoo animal do YOU think is best? Point to an animal card. Any animal is fine.",
            responseMode: "pointing",
            supports: ["a set of zoo-animal picture cards to point to", "the hand picture stays in view"],
          },
          NON_VERBAL: reviewed(nvShow({
            prompt: "Four fingers: topic, what I think, why, closing. Your turn: which zoo animal do you think is best?",
            assetRefs: ["img-four-finger-opinion"],
            supports: [
              "the model is said on the fingers: 'Zoo animals. Elephants are the best zoo animal because they spray water with their trunks. So I pick elephants.'",
              "zoo-animal picture cards to touch, look at or switch-select for finger two; any animal is accepted",
              NV_NO_SPEECH,
            ],
            note: "Reteach of the four parts on four fingers. The learner's pick for finger two is noted, never scored or corrected.",
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: this is a shared choosing routine. Nothing is scored and it is not evidence of the grade-1 skill; note only that the learner took part. Offer two large, safe objects in clearly different colors, such as a blue beanbag and a yellow beanbag, and present the pair three times, swapping sides each time. Watch whether the learner reaches for or looks at the same one each time. Name it warmly: 'The blue one again. You like the blue one.' If the choice changes, name the new choice the same way. A changed choice is never corrected.",
            responseMode: "gesture",
            supports: ["two large, safe objects in clearly different colors, offered three times on swapped sides", "pause-and-wait, then the adult names the observed choice"],
          },
        },
      },
    },
    // ── transfer ──
    {
      id: "w1-opin-trans-01",
      title: "New place: a card for the library suggestion box",
      skillId: "ccss-writing.1.W.1",
      type: "draw",
      phase: "transfer",
      prompt:
        "New place: the school library has a suggestion box. The librarian wants to know which kind of book the library should get more of: books about animals or books about space. There is no right or wrong answer. Make a suggestion card with all four parts: name the topic, say what you think, give a reason why, and add a closing. Write it, type it, or say it to a grown-up who writes down your exact words.",
      difficulty: "stretch",
      assetRefs: ["img-opinion-strips-blank", "img-opinion-kit-library"],
      evidenceClaim: {
        demand: "transfer",
        note: "The learner composes an opinion piece for a new reader and purpose (a suggestion to the librarian) that was not modeled. Handwriting, typing or dictation are accepted and transcription is not scored.",
      },
      rubric: opinionRubric(),
      tags: ["context:library-suggestion-box"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "New place: the library suggestion box. Which kind of book should the library get more of: books about animals or books about space? No right or wrong. Build a suggestion card with the strips and word cards: the topic, what you think, a reason why in your own words, and a closing. Say a word and a grown-up writes it on a blank card.",
            responseMode: "manipulation",
            supports: [
              "four starter strips: 'I am writing about', 'I think', 'because', 'That is why'",
              "four single picture-word cards (animals, space, books, read); no card is a ready-made reason or closing sentence",
              "two blank cards ('your word'): an adult writes the learner's own single words exactly as said",
            ],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Built with sentence-starter strips, single-word picture cards and the learner's own words on blank cards in a new context: the opinion and the reason are the learner's own, put together one word at a time. The strips are a partial cue. A reason picked from a ready-made sentence card is recognition and is scored With help. Scored on the same rubric.",
            },
          },
          NON_VERBAL: reviewed(nvCompose({
            prompt: "Library suggestion box: more animal books or space books? Build your card with strips and cards: opinion, reason, closing.",
            assetRefs: ["img-opinion-strips-blank", "img-opinion-kit-library"],
            supports: [
              "four starter strips: 'I am writing about', 'I think', 'because', 'That is why'",
              "four single picture-word cards (animals, space, books, read) or the learner's own AAC system, and two blank cards for the learner's own scribed AAC words or drawings; no card is a ready-made reason or closing sentence",
              "the learner selects each strip and card by touch, eye gaze or switch; an adult reads the built piece back but never chooses a card; no spoken response required",
            ],
            note: "Composition by selection in a new context (a suggestion to the librarian): built from starter strips and single picture-word cards or the learner's own AAC vocabulary, which the grade-1 opinion evidence statement names as assembling. It shows the opinion, reason and closing the learner chose, not handwriting or spelling. The strips are a partial cue. A reason or closing an adult supplies, or a card an adult chooses, is scored With help. Scored on the same rubric.",
          })),
        },
      },
    },
    // ── summative ──
    {
      id: "w1-opin-summ-01",
      title: "Show what you know: the best time of the school day",
      skillId: "ccss-writing.1.W.1",
      type: "draw",
      phase: "summative",
      prompt:
        "Show what you know. Write your own piece for the What We Think column. The topic is the best time of the school day. It could be story time, recess, lunch, art, or another time you choose. There is no right or wrong answer. Use all four parts: name the topic, say what you think, give a reason why, and add a closing. Write it, type it, or say it to a grown-up who writes down your exact words.",
      difficulty: "core",
      assetRefs: ["img-opinion-strips-blank", "img-opinion-kit-day"],
      evidenceClaim: {
        demand: "independent_generation",
        note: "The learner composes their own opinion piece; no sentence is supplied. Handwriting, typing or dictation to an adult scribe are all accepted and transcription is not scored.",
      },
      rubric: opinionRubric(),
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Show what you know. Topic: the best time of the school day. Story time, recess, lunch, art, or another time: which do you think is best? No right or wrong. Build your opinion piece with the strips and word cards: the topic, what you think, a reason why in your own words, and a closing. Say a word and a grown-up writes it on a blank card.",
            responseMode: "manipulation",
            supports: [
              "four starter strips: 'I am writing about', 'I think', 'because', 'That is why'",
              "four single picture-word cards (recess, story, lunch, art); no card is a ready-made reason or closing sentence",
              "two blank cards ('your word'): an adult writes the learner's own single words exactly as said",
            ],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Built with sentence-starter strips, single-word picture cards and the learner's own words on blank cards: the opinion and the reason are the learner's own, put together one word at a time. The strips are a partial cue, so this is not unprompted generation. A reason picked from a ready-made sentence card is recognition and is scored With help. Scored on the same rubric.",
            },
          },
          NON_VERBAL: reviewed(nvCompose({
            prompt: "Which school-day time is best? Build your piece on the four strips, with your own reason and closing.",
            assetRefs: ["img-opinion-strips-blank", "img-opinion-kit-day"],
            supports: [
              "four starter strips: 'I am writing about', 'I think', 'because', 'That is why'",
              "four single picture-word cards (recess, story, lunch, art) or the learner's own AAC system, and two blank cards for the learner's own scribed AAC words or drawings; any time of the school day is accepted, and no card is a ready-made reason or closing sentence",
              "the learner selects each strip and card by touch, eye gaze or switch; an adult reads the built piece back but never chooses a card; no spoken response required",
            ],
            note: "Composition by selection: the learner builds the piece from starter strips and single picture-word cards or their own AAC vocabulary, which the grade-1 opinion evidence statement names as assembling. It shows the topic, opinion, reason and closing the learner chose, not handwriting or spelling. The strips are a partial cue. A reason or closing an adult supplies, or a card an adult chooses, is scored With help. Scored on the same rubric.",
          })),
        },
      },
    },

    // ═══════════ ccss-writing.1.W.5.topic-focus — Keep your piece about one topic ═══════════
    // (prerequisite ccss-writing.K.W.5 lives in the kindergarten packs; not probed here)
    // ── instruction ──
    {
      id: "w1-topic-inst-01",
      title: "The editor's check: is every part about the topic?",
      skillId: "ccss-writing.1.W.5.topic-focus",
      type: "narration",
      phase: "instruction",
      prompt:
        "Before Our Class News is printed, the editor checks every story. A story should stay about ONE topic. Sometimes a sentence wanders off and talks about something else. Watch me check a story. Its topic is in the title: 'Our Bake Sale.' I read one part at a time, and for each part I ask: is this about the bake sale? Part one: 'We sold muffins.' Yes, that is about the bake sale. Part two: 'My bike is blue.' Hmm. A bike is not part of the bake sale. This sentence wandered off. Part three: 'We made ten dollars.' Yes, that is about the bake sale. Now I fix the part that wandered off. I can take it out. Or I can change it into something that IS about the topic, like 'We sold cookies too.' Now every part is about the bake sale. Good writers check with a friend or a grown-up: one reads, and together they ask the topic question for each part.",
      difficulty: "intro",
      assetRefs: ["img-topic-check"],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: coreWithRoutine(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "A story stays about ONE topic. Topic: our bake sale. 'We sold muffins.' About the bake sale? Yes. 'My bike is blue.' About the bake sale? No. It wandered off. 'We made ten dollars.' Yes. Fix it: take the bike part out, or change it to 'We sold cookies too.' Point to each part as I read it.",
            responseMode: "pointing",
            supports: ["parts read aloud one at a time with a pause", "pointing along is the only response and nothing is scored"],
          },
          NON_VERBAL: reviewed(nvShow({
            prompt: "A story stays about one topic. Look at each part of 'Our Bake Sale'. The bike part wandered off.",
            assetRefs: ["img-topic-check"],
            supports: [
              "each part is read aloud with the question 'Is this about the bake sale?' while its check or X is shown",
              "the adult shows the fix: take the bike part out, or change it to 'We sold cookies too.'",
              "the learner looks at, touches or switch-selects each part; no spoken response required",
            ],
            note: "Worked example of checking each part of a story against its topic. No response is scored.",
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: this is a shared sorting routine with real objects. Nothing is scored and it is not evidence of the grade-1 skill; note only that the learner took part. Put a snack tray in front of the learner with clean things that go together, such as a cup, a plate and a napkin, plus one thing that does not belong, such as a large toy car. Touch each thing and name it. At the car, pause and show surprise: 'Car? Not for snack.' Move the car to a basket at the side. Set the tray up again and wait at the car. Watch for a look toward the basket, a push, or a reach to move it.",
            responseMode: "manipulation",
            supports: ["a snack tray with three things that go together and one that does not belong", "pause-and-wait at the object that does not belong"],
          },
        },
      },
    },
    // ── guided practice ──
    {
      id: "w1-topic-guided-01",
      title: "Check Dev's Picture Day story",
      skillId: "ccss-writing.1.W.5.topic-focus",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's check one together. Dev wrote a story called 'Picture Day.' It says: 'We wore our best shirts. My dog likes to dig. The photographer took our photo.' Here is one hint: the title tells you the topic, so ask of each part, 'Is this about picture day?' Which part wandered off the topic?",
      difficulty: "intro",
      choices: [
        { id: "shirts", label: "We wore our best shirts.", correct: false },
        { id: "dog", label: "My dog likes to dig.", correct: true },
        { id: "photo", label: "The photographer took our photo.", correct: false },
      ],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Dev's story is called 'Picture Day.' 'We wore our best shirts. My dog likes to dig. The photographer took our photo.' Hint: ask of each part, is this about picture day? Which part wandered off? Touch it.",
            responseMode: "selection",
            supports: ["each part is read aloud one at a time before answering", "the one hint is repeated on request"],
          },
          NON_VERBAL: rechecked(nvChoose({
            prompt: "Dev's story is about picture day. Think: is this about picture day? Which part wandered off?",
            choices: [
              { id: "shirts", label: "Our best shirts", correct: false },
              { id: "dog", label: "My dog digs", correct: true },
            ],
            supports: [
              "the story is read aloud one part at a time: 'We wore our best shirts. My dog likes to dig. The photographer took our photo.'",
              "each card is read aloud as the part it stands for; the learner touches, points to, looks at or switch-selects one",
              NV_NO_SPEECH,
            ],
            note: "With the topic question as a hint, the learner picks the wandering part over a part that fits the topic without saying its words. Recognition only; not evidence of revising a piece.",
          })),
        },
      },
    },
    // ── independent practice ──
    {
      id: "w1-topic-ind-01",
      title: "Check every part of Nia's library story",
      skillId: "ccss-writing.1.W.5.topic-focus",
      type: "match",
      phase: "independent_practice",
      prompt:
        "Your turn, editor. Nia's story is called 'Our Library Visit.' Check each part. Sort each sentence: is it ABOUT THE LIBRARY VISIT, or did it WANDER OFF?",
      difficulty: "core",
      choices: [
        { id: "walked", label: "We walked to the library.", value: "About the library visit" },
        { id: "shoes", label: "My shoes are new.", value: "Wandered off" },
        { id: "trucks", label: "I picked a book about trucks.", value: "About the library visit" },
        { id: "frogs", label: "Frogs can jump far.", value: "Wandered off" },
        { id: "read", label: "The librarian read us a story.", value: "About the library visit" },
      ],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Nia's story is called 'Our Library Visit.' Check each part. Is it about the library visit, or did it wander off? Touch a sentence, then touch its group.",
            responseMode: "selection",
            supports: LV_SORT,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Nia's story is about our library visit. Which part wandered off the topic?",
            choices: [
              { id: "trucks", label: "Book about trucks", correct: false },
              { id: "frogs", label: "Frogs jump far", correct: true },
            ],
            supports: [
              "the story is read aloud one part at a time: 'We walked to the library. My shoes are new. I picked a book about trucks. Frogs can jump far. The librarian read us a story.'",
              "each card is read aloud as the sentence it stands for: 'I picked a book about trucks.' and 'Frogs can jump far.'; the learner touches, points to, looks at or switch-selects one",
              NV_NO_SPEECH,
            ],
            note: "One choice between two parts instead of sorting all five. It shows the learner can judge a part against the topic, including a part whose words seem far from it; it does not show checking every part.",
          })),
        },
      },
    },
    {
      id: "w1-topic-ind-02",
      title: "Fix the part that wandered off the puddle",
      skillId: "ccss-writing.1.W.5.topic-focus",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Omar is fixing his story, 'The Big Puddle.' It says: 'It rained all night. There was a big puddle by the door. I got a new backpack. We jumped over the puddle.' Omar and his reading buddy found the sentence that wandered off: 'I got a new backpack.' Omar wants to change it so it IS about the puddle. Which sentence should he put in its place?",
      difficulty: "core",
      choices: [
        { id: "splash", label: "The puddle splashed our boots.", correct: true },
        { id: "green", label: "My backpack is green.", correct: false },
        { id: "lunch-box", label: "I got a new lunch box too.", correct: false },
      ],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Omar's story is 'The Big Puddle.' One sentence wandered off: 'I got a new backpack.' Omar wants to change it so it is about the puddle. Which sentence should go in its place? Listen to each one, then touch it.",
            responseMode: "selection",
            supports: LV_CHOICES,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Omar's story is about a big puddle. Which part should replace 'I got a new backpack'?",
            choices: [
              { id: "splash", label: "Splashed our boots", correct: true },
              { id: "green", label: "Backpack is green", correct: false },
            ],
            supports: [
              "the story is read aloud first: 'It rained all night. There was a big puddle by the door. I got a new backpack. We jumped over the puddle.'",
              "each card is read aloud as the sentence it stands for: 'The puddle splashed our boots.' and 'My backpack is green.'; the learner touches, points to, looks at or switch-selects one",
              NV_NO_SPEECH,
            ],
            note: "Picking one of two replacement cards shows the learner can choose a part about the topic over one that keeps the wandering idea. Recognition only; not evidence of writing the new part.",
          })),
        },
      },
    },
    // ── formative checks ──
    {
      id: "w1-topic-form-01",
      title: "Check: The Lost Mitten",
      skillId: "ccss-writing.1.W.5.topic-focus",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Rosa wrote a story called 'The Lost Mitten' for Our Class News: 'I lost my red mitten at recess. I looked under the bench. Whales live in the sea. A friend found it by the gate.' Which part wandered off the topic?",
      difficulty: "core",
      choices: [
        { id: "bench", label: "I looked under the bench.", correct: false },
        { id: "friend", label: "A friend found it by the gate.", correct: false },
        { id: "whales", label: "Whales live in the sea.", correct: true },
      ],
      tags: [
        "context:class-newspaper",
        "misconception:bench:a-part-must-say-the-topic-word-to-be-on-topic",
        "misconception:friend:a-new-person-or-place-means-a-new-topic",
      ],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Rosa's story is 'The Lost Mitten.' 'I lost my red mitten at recess. I looked under the bench. Whales live in the sea. A friend found it by the gate.' Which part wandered off the topic? Listen to each one, then touch it.",
            responseMode: "selection",
            supports: LV_CHOICES,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Rosa's story is about her lost mitten. Which part wandered off the topic?",
            choices: [
              { id: "friend", label: "The friend part", correct: false },
              { id: "whales", label: "The whale part", correct: true },
            ],
            supports: [
              "the story is read aloud one part at a time: 'I lost my red mitten at recess. I looked under the bench. Whales live in the sea. A friend found it by the gate.'",
              "the cards stand for 'A friend found it by the gate.' and 'Whales live in the sea.' and are read aloud that way; the learner touches, points to, looks at or switch-selects one",
              NV_NO_SPEECH,
            ],
            note: "The learner picks the wandering part over a part that brings in a new person and place. The bench misconception is not probed in this form.",
          })),
        },
      },
    },
    {
      id: "w1-topic-form-02",
      title: "Check: how to fix Lucy's party story",
      skillId: "ccss-writing.1.W.5.topic-focus",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Lucy's story is called 'Our Class Party.' She and her reading buddy found one part that wandered off: 'Sharks have many teeth.' What is the best way to fix Lucy's story?",
      difficulty: "core",
      choices: [
        { id: "more-sharks", label: "Add two more sentences about sharks.", correct: false },
        { id: "take-out", label: "Take the shark sentence out.", correct: true },
        { id: "recopy", label: "Copy the whole story again in neater writing.", correct: false },
      ],
      tags: [
        "context:class-newspaper",
        "misconception:more-sharks:adding-more-about-the-wandering-part-fixes-it",
        "misconception:recopy:revising-means-copying-it-again-neatly",
      ],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "Lucy's story is 'Our Class Party.' One part wandered off: 'Sharks have many teeth.' What is the best way to fix the story? Listen to each choice, then touch one.",
            responseMode: "selection",
            supports: LV_CHOICES,
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Lucy's class party story has a part that wandered off: 'Sharks have many teeth.' How should she fix it?",
            choices: [
              { id: "more-sharks", label: "Add more sharks", correct: false },
              { id: "take-out", label: "Take it out", correct: true },
            ],
            supports: [
              "each card is read aloud as the fix it stands for: 'Add two more sentences about sharks.' and 'Take the shark sentence out.'; the learner touches, points to, looks at or switch-selects one",
              NV_NO_SPEECH,
            ],
            note: "Two fix cards: the learner chooses taking the wandering part out over adding more about it. The recopy misconception is not probed. Recognition only; not evidence of revising a piece.",
          })),
        },
      },
    },
    // ── reteach ──
    {
      id: "w1-topic-reteach-01",
      title: "Another way in: pack the picnic basket",
      skillId: "ccss-writing.1.W.5.topic-focus",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's try it with a basket instead of sentences. Pretend we are packing a basket for a picnic. The picnic is our topic. I hold up one thing at a time and ask, 'Does this go in the picnic basket?' A sandwich: yes, in it goes. A cup: yes. A snow boot: no! A snow boot is not for a picnic, so it stays out. Sentences work the same way. The topic is the basket. Each sentence is one thing. If the sentence is about the topic, it goes in. If it is about something else, it stays out. Try two with me. The topic is 'Our Picnic.' The sentence is 'We ate sandwiches on a blanket.' In the basket! The next sentence is 'My tooth is loose.' That is not about the picnic, so it stays out. Now you try one. The topic is 'Our Picnic.' The sentence is 'We drank cold lemonade.' Show me or tell me: in the basket, or out?",
      difficulty: "intro",
      assetRefs: ["img-picnic-basket"],
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: coreWithRoutine(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "New way: a picnic basket. The picnic is the topic. Sandwich: in. Cup: in. Snow boot: out. Sentences work the same. Topic: 'Our Picnic.' 'We ate sandwiches on a blanket': in. 'My tooth is loose': out. Your turn: 'We drank cold lemonade.' Point to the basket for in, or to the boot side for out.",
            responseMode: "pointing",
            supports: ["the basket picture stays in view: the basket side means in, the boot side means out", "each sentence is read aloud with a pause"],
          },
          NON_VERBAL: reviewed(nvShow({
            prompt: "Picnic things go in the basket; the snow boot stays out. Your turn: 'We drank cold lemonade.' In or out?",
            assetRefs: ["img-picnic-basket"],
            supports: [
              "the adult models two sentences for 'Our Picnic': 'We ate sandwiches on a blanket' goes in; 'My tooth is loose' stays out",
              "the basket picture stays in view, the basket side for in and the boot side for out; the learner touches, looks at or switch-selects a side",
              NV_NO_SPEECH,
            ],
            note: "Reteach with the picnic basket. The learner's try is noted, not scored.",
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: this is a shared packing routine with real objects. Nothing is scored and it is not evidence of the grade-1 skill; note only that the learner took part. Pack a real bag for one familiar activity, such as a swim bag with a towel and a water bottle. Hand the learner one object at a time and guide it into the bag hand-under-hand if that is welcome. Then offer something that does not belong, such as a large wooden block. Pause, and set it aside with 'Not for swimming.' Offer it again and wait. Watch for a push away, a look to the side pile, or a reach past it for the next thing.",
            responseMode: "manipulation",
            supports: ["a real bag and objects for one familiar activity, plus one large object that does not belong", "pause-and-wait when the object that does not belong is offered"],
          },
        },
      },
    },
    // ── transfer ──
    {
      id: "w1-topic-trans-01",
      title: "New place: a poster for the reading corner",
      skillId: "ccss-writing.1.W.5.topic-focus",
      type: "match",
      phase: "transfer",
      prompt:
        "New place: the hallway wall. Kenji made a poster called 'Rules for the Reading Corner.' A poster has to stay about one topic too, and so do its drawings. A reading buddy or a grown-up can read each part to you and ask the topic question, and you decide. Sort each part: is it ABOUT THE READING CORNER RULES, or did it WANDER OFF?",
      difficulty: "stretch",
      assetRefs: ["img-reading-corner-poster"],
      choices: [
        { id: "quiet", label: "Use a quiet voice.", value: "About the reading corner rules" },
        { id: "pizza", label: "Pizza is yummy.", value: "Wandered off" },
        { id: "shelf", label: "Put books back on the shelf.", value: "About the reading corner rules" },
        { id: "rocket", label: "The drawing of a rocket", value: "Wandered off" },
        { id: "cushion", label: "Sit on a cushion.", value: "About the reading corner rules" },
        { id: "book", label: "The drawing of an open book", value: "About the reading corner rules" },
      ],
      tags: ["context:hallway-poster"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "New place: a poster. It is called 'Rules for the Reading Corner.' Check each line and each drawing. Is it about the reading corner rules, or did it wander off? Touch a part, then touch its group.",
            responseMode: "selection",
            supports: ["each line is read aloud and each drawing is named before it is placed", "the two groups are named aloud before the learner starts"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "Kenji's poster is about rules for the reading corner. Which drawing wandered off the topic?",
            assetRefs: ["img-reading-corner-poster"],
            choices: [
              { id: "book", label: "The book drawing", correct: false },
              { id: "rocket", label: "The rocket drawing", correct: true },
            ],
            supports: ["the poster's lines are read aloud and both drawings are named: an open book and a rocket", NV_CARDS, NV_NO_SPEECH],
            note: "In a new setting (a poster), one choice between two drawings shows the learner judges a picture against the topic. It does not cover sorting every line and drawing on the poster.",
          })),
        },
      },
    },
    // ── summative ──
    {
      id: "w1-topic-summ-01",
      title: "Show what you know: check the last story",
      skillId: "ccss-writing.1.W.5.topic-focus",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know, editor. The last story is called 'How We Made Our Newspaper.' Check every part. Give each part a tag: KEEP if it is about how we made our newspaper, or TAKE OUT if it wandered off the topic.",
      difficulty: "core",
      choices: [
        { id: "stories", label: "We wrote the stories.", value: "KEEP" },
        { id: "giraffe", label: "A giraffe has a long neck.", value: "TAKE OUT" },
        { id: "pictures", label: "We drew the pictures.", value: "KEEP" },
        { id: "copies", label: "We printed a copy for every class.", value: "KEEP" },
        { id: "count", label: "I can count to one hundred.", value: "TAKE OUT" },
      ],
      rubric: {
        criteria: [
          {
            id: "keeps-on-topic-parts",
            description: "Shows that each part about the topic belongs (tags it KEEP)",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "None or one of the three parts about making the newspaper is tagged KEEP.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Two of the three parts about making the newspaper are tagged KEEP.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "All three parts about making the newspaper are tagged KEEP.",
              },
            ],
          },
          {
            id: "removes-wandering-parts",
            description: "Removes the parts that wandered off the topic (tags them TAKE OUT)",
            levels: [
              {
                score: 1,
                label: "Not yet",
                descriptor: "Neither the giraffe sentence nor the counting sentence is tagged TAKE OUT.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "One of the two wandering sentences is tagged TAKE OUT.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Both wandering sentences, the giraffe one and the counting one, are tagged TAKE OUT.",
              },
            ],
          },
          TOPIC_INDEPENDENCE,
        ],
      },
      tags: ["context:class-newspaper"],
      adaptations: {
        functioningLevels: core(),
        variants: {
          LOW_VERBAL: {
            prompt:
              "The last story is called 'How We Made Our Newspaper.' Check every part. Give each part a tag: KEEP if it is about how we made our newspaper, TAKE OUT if it wandered off. Touch a part, then touch its tag.",
            responseMode: "manipulation",
            supports: ["each part is read aloud before it is tagged", "the two tags are named aloud before the learner starts"],
          },
          NON_VERBAL: reviewed(nvChoose({
            prompt: "The story is about how we made our newspaper. Which part should be taken out?",
            choices: [
              { id: "copies", label: "The printing part", correct: false },
              { id: "count", label: "The counting part", correct: true },
            ],
            supports: [
              "the story is read aloud one part at a time, each with the question 'Is this about how we made our newspaper?': 'We wrote the stories. A giraffe has a long neck. We drew the pictures. We printed a copy for every class. I can count to one hundred.'",
              "the cards stand for 'We printed a copy for every class.' and 'I can count to one hundred.' and are read aloud that way; the learner touches, points to, looks at or switch-selects one",
              NV_NO_SPEECH,
            ],
            note: "A single keyed choice between two parts read aloud. It does not cover tagging all five parts, which the rubric scores, so it is weaker evidence than the full task.",
          })),
        },
      },
    },
  ],
};

export const writing1Fall2026: ContentPack = sealSeedPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-16T00:00:00Z",
  standards: ["L.1.2a", "L.1.2b", "W.1.1", "W.1.5"],
  releaseNotes:
    "Version 1.0.0: first grade-1 writing pack, on the k12w1-writing-k-8 graph — capitalize names and dates (L.1.2a), choose the right stop mark (L.1.2b), give your opinion with a reason (W.1.1) and keep your piece about one topic (W.1.5 topic focus). 39 activities in the unit 'Our Class News': a full seven-phase loop per skill (instruction, guided practice, two independent forms, two formative checks with named misconceptions, reteach, transfer, summative with an independence criterion), rubric-scored composing tasks for the opinion skill and for the learner's own sentences, authored LOW_VERBAL and NON_VERBAL variants on every activity and fifteen inline-SVG assets. No skill is claimed at PRE_SYMBOLIC; four unscored participation routines are authored there. An independent red-team pass by a second AI agent revised this version before sealing. " +
    "Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The direction was given while this content was being authored, names no individual reviewer and is not an independent subject-specialist read.",
});

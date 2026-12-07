/**
 * Math, Grade 2 — Fall 2026.
 *
 * Complete authored instructional sequence anchored on CCSS-Math grade-2
 * skills from `@aivo/skill-graphs/seeds/ccss-math-1-8`. The arc teaches
 * make-a-ten fluency within 20, place value to 1000 with base-ten blocks,
 * two-digit addition and subtraction with regrouping, measuring lengths
 * with rulers, and naming shapes from their attributes: direct
 * instruction → guided practice → formative checks → reteaching →
 * independent practice → transfer → summative evidence.
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 *
 * Version 2.1.0 (K12-7) completes the seven-phase loop for all five skills at
 * the four levels the math tutor declares (STANDARD, SUPPORTED, LOW_VERBAL,
 * NON_VERBAL), fixes the recorded 2.0.0 defects (speed wording, off-construct
 * math-2-trans-01, spoken LOW_VERBAL on keyed items, unasked rubric criteria,
 * and 5x5 flats in img-blocks-247), and closes the Section D evidence gaps
 * (cube & faces, sorting every shape with 5 angles, producing a jotting and
 * subtraction story, building H/T/O with zero, and placing a ruler at 0).
 * Two additions were promoted from the nova draft supplement, and four
 * (`math-2-prereq-*`) are prerequisite probes for ccss-math.1.OA.A.1 and
 * ccss-math.1.NBT.B.2. See docs/curriculum/k12-7/review/math-2-fall-2026.md.
 *
 * Review of the original material: owner-attested:2026-11-16.
 * Adapted NON_VERBAL provenance is recorded on each LevelVariant.
 */
import type { AgentReview, ContentPack, LevelVariant, ResponseMode } from "../types.js";
import { sealSeedPack } from "./seal-seed.js";

const MAKE_TEN_9_PLUS_6_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 335 100'><g stroke='#333' fill='none'><rect x='5' y='5' width='150' height='60'/><path d='M35 5v60M65 5v60M95 5v60M125 5v60M5 35h150'/><rect x='180' y='5' width='150' height='60'/><path d='M210 5v60M240 5v60M270 5v60M300 5v60M180 35h150'/></g><g fill='#63c'><circle cx='20' cy='20' r='10'/><circle cx='50' cy='20' r='10'/><circle cx='80' cy='20' r='10'/><circle cx='110' cy='20' r='10'/><circle cx='140' cy='20' r='10'/><circle cx='20' cy='50' r='10'/><circle cx='50' cy='50' r='10'/><circle cx='80' cy='50' r='10'/><circle cx='110' cy='50' r='10'/></g><g fill='#e73'><circle cx='195' cy='20' r='10'/><circle cx='225' cy='20' r='10'/><circle cx='255' cy='20' r='10'/><circle cx='285' cy='20' r='10'/><circle cx='315' cy='20' r='10'/><circle cx='195' cy='50' r='10'/></g><path d='M195 62q-25 28-50 0' stroke='#c22' stroke-width='3' fill='none'/><polygon points='145,68 156,62 152,74' fill='#c22'/></svg>`;
const BLOCKS_247_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 110'><g fill='#fc6' stroke='#963'><rect x='5' y='30' width='50' height='50'/><rect x='65' y='30' width='50' height='50'/></g><path stroke='#963' stroke-width='.5' d='M10 30v50M15 30v50M20 30v50M25 30v50M30 30v50M35 30v50M40 30v50M45 30v50M50 30v50M5 35h50M5 40h50M5 45h50M5 50h50M5 55h50M5 60h50M5 65h50M5 70h50M5 75h50M70 30v50M75 30v50M80 30v50M85 30v50M90 30v50M95 30v50M100 30v50M105 30v50M110 30v50M65 35h50M65 40h50M65 45h50M65 50h50M65 55h50M65 60h50M65 65h50M65 70h50M65 75h50'/><g fill='#f90' stroke='#963'><rect x='130' y='30' width='12' height='50'/><rect x='150' y='30' width='12' height='50'/><rect x='170' y='30' width='12' height='50'/><rect x='190' y='30' width='12' height='50'/></g><g fill='#3a7' stroke='#153'><rect x='215' y='36' width='13' height='13'/><rect x='235' y='36' width='13' height='13'/><rect x='255' y='36' width='13' height='13'/><rect x='275' y='36' width='13' height='13'/><rect x='215' y='58' width='13' height='13'/><rect x='235' y='58' width='13' height='13'/><rect x='255' y='58' width='13' height='13'/></g></svg>`;
const RULER_PENCIL_11_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 95'><rect x='20' y='15' width='250' height='16' fill='#fd5' stroke='#a80'/><polygon points='270,15 288,23 270,31' fill='#eab'/><rect x='10' y='45' width='320' height='34' fill='#dfe' stroke='#333'/><path stroke='#333' d='M15 45v12M40 45v12M65 45v12M90 45v12M115 45v12M140 45v12M165 45v12M190 45v12M215 45v12M240 45v12M265 45v12M290 45v12M315 45v12'/><g font-size='9' fill='#333' text-anchor='middle'><text x='15' y='72'>0</text><text x='40' y='72'>1</text><text x='65' y='72'>2</text><text x='90' y='72'>3</text><text x='115' y='72'>4</text><text x='140' y='72'>5</text><text x='165' y='72'>6</text><text x='190' y='72'>7</text><text x='215' y='72'>8</text><text x='240' y='72'>9</text><text x='265' y='72'>10</text><text x='290' y='72'>11</text><text x='315' y='72'>12</text></g><line x1='15' y1='38' x2='15' y2='45' stroke='#c22' stroke-width='2'/><line x1='290' y1='38' x2='290' y2='45' stroke='#c22' stroke-width='2'/></svg>`;
const RULER_CRAYON_2_TO_9_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 95'><rect x='65' y='17' width='163' height='14' fill='#e55' stroke='#922'/><polygon points='228,17 240,24 228,31' fill='#e55' stroke='#922'/><rect x='10' y='45' width='320' height='34' fill='#eef' stroke='#333'/><path stroke='#333' d='M15 45v12M40 45v12M65 45v12M90 45v12M115 45v12M140 45v12M165 45v12M190 45v12M215 45v12M240 45v12M265 45v12M290 45v12M315 45v12'/><g font-size='9' fill='#333' text-anchor='middle'><text x='15' y='72'>0</text><text x='40' y='72'>1</text><text x='65' y='72'>2</text><text x='90' y='72'>3</text><text x='115' y='72'>4</text><text x='140' y='72'>5</text><text x='165' y='72'>6</text><text x='190' y='72'>7</text><text x='215' y='72'>8</text><text x='240' y='72'>9</text><text x='265' y='72'>10</text><text x='290' y='72'>11</text><text x='315' y='72'>12</text></g><line x1='65' y1='38' x2='65' y2='45' stroke='#22c' stroke-width='2'/><line x1='240' y1='38' x2='240' y2='45' stroke='#22c' stroke-width='2'/></svg>`;
const SHAPE_SET_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 85'><polygon points='40,8 68,29 58,63 22,63 12,29' fill='#f93' stroke='#840' stroke-width='2'/><polygon points='120,8 146,23 146,53 120,68 94,53 94,23' fill='#39c' stroke='#036' stroke-width='2'/><rect x='170' y='13' width='50' height='50' fill='#9c3' stroke='#360' stroke-width='2'/></svg>`;
const REGROUP_38_PLUS_25_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 230 90'><g fill='#f90' stroke='#963'><rect x='5' y='10' width='12' height='60'/><rect x='22' y='10' width='12' height='60'/><rect x='39' y='10' width='12' height='60'/></g><g fill='#3a7' stroke='#153'><rect x='60' y='10' width='12' height='12'/><rect x='60' y='26' width='12' height='12'/><rect x='60' y='42' width='12' height='12'/><rect x='60' y='58' width='12' height='12'/><rect x='76' y='10' width='12' height='12'/><rect x='76' y='26' width='12' height='12'/><rect x='76' y='42' width='12' height='12'/><rect x='76' y='58' width='12' height='12'/></g><text x='100' y='47' font-size='26' fill='#333'>+</text><g fill='#f90' stroke='#963'><rect x='125' y='10' width='12' height='60'/><rect x='142' y='10' width='12' height='60'/></g><g fill='#3a7' stroke='#153'><rect x='163' y='10' width='12' height='12'/><rect x='163' y='26' width='12' height='12'/><rect x='163' y='42' width='12' height='12'/><rect x='163' y='58' width='12' height='12'/><rect x='179' y='10' width='12' height='12'/></g></svg>`;
const TEN_FRAMES_7_PLUS_5_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 335 100'><g stroke='#333' fill='none'><rect x='5' y='5' width='150' height='60'/><path d='M35 5v60M65 5v60M95 5v60M125 5v60M5 35h150'/><rect x='180' y='5' width='150' height='60'/><path d='M210 5v60M240 5v60M270 5v60M300 5v60M180 35h150'/></g><g fill='#63c'><circle cx='20' cy='20' r='10'/><circle cx='50' cy='20' r='10'/><circle cx='80' cy='20' r='10'/><circle cx='110' cy='20' r='10'/><circle cx='140' cy='20' r='10'/><circle cx='20' cy='50' r='10'/><circle cx='50' cy='50' r='10'/></g><g fill='#e73'><circle cx='195' cy='20' r='10'/><circle cx='225' cy='20' r='10'/><circle cx='255' cy='20' r='10'/><circle cx='285' cy='20' r='10'/><circle cx='315' cy='20' r='10'/></g><path d='M225 34q-45 62-108 22' stroke='#c22' stroke-width='3' fill='none'/><polygon points='112,48 127,52 118,63' fill='#c22'/></svg>`;
const TEN_FRAMES_8_PLUS_5_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 335 72'><g stroke='#333' fill='none'><rect x='5' y='5' width='150' height='60'/><path d='M35 5v60M65 5v60M95 5v60M125 5v60M5 35h150'/><rect x='180' y='5' width='150' height='60'/><path d='M210 5v60M240 5v60M270 5v60M300 5v60M180 35h150'/></g><g fill='#63c'><circle cx='20' cy='20' r='10'/><circle cx='50' cy='20' r='10'/><circle cx='80' cy='20' r='10'/><circle cx='110' cy='20' r='10'/><circle cx='140' cy='20' r='10'/><circle cx='20' cy='50' r='10'/><circle cx='50' cy='50' r='10'/><circle cx='80' cy='50' r='10'/></g><g fill='#e73'><circle cx='195' cy='20' r='10'/><circle cx='225' cy='20' r='10'/><circle cx='255' cy='20' r='10'/><circle cx='285' cy='20' r='10'/><circle cx='315' cy='20' r='10'/></g></svg>`;
const NUMBER_LINE_8_PLUS_6_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 325 82'><path d='M6 52h313' stroke='#333' stroke-width='2'/><path stroke='#333' d='M12 46v12M27 46v12M42 46v12M57 46v12M72 46v12M87 46v12M102 46v12M117 46v12M132 46v12M147 46v12M162 46v12M177 46v12M192 46v12M207 46v12M222 46v12M237 46v12M252 46v12M267 46v12M282 46v12M297 46v12M312 46v12'/><g font-size='9' fill='#333' text-anchor='middle'><text x='12' y='72'>0</text><text x='27' y='72'>1</text><text x='42' y='72'>2</text><text x='57' y='72'>3</text><text x='72' y='72'>4</text><text x='87' y='72'>5</text><text x='102' y='72'>6</text><text x='117' y='72'>7</text><text x='132' y='72'>8</text><text x='147' y='72'>9</text><text x='162' y='72'>10</text><text x='177' y='72'>11</text><text x='192' y='72'>12</text><text x='207' y='72'>13</text><text x='222' y='72'>14</text><text x='237' y='72'>15</text><text x='252' y='72'>16</text><text x='267' y='72'>17</text><text x='282' y='72'>18</text><text x='297' y='72'>19</text><text x='312' y='72'>20</text></g><path d='M132 44Q147 18 162 44M162 44Q192 4 222 44' fill='none' stroke='#36c' stroke-width='3'/><g font-size='11' fill='#36c' text-anchor='middle' font-weight='bold'><text x='147' y='22'>+2</text><text x='192' y='14'>+4</text></g><g fill='#c22'><circle cx='132' cy='52' r='4'/><circle cx='162' cy='52' r='4'/><circle cx='222' cy='52' r='4'/></g></svg>`;
const BLOCKS_305_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 110'><g fill='#fc6' stroke='#963'><rect x='5' y='30' width='50' height='50'/><rect x='62' y='30' width='50' height='50'/><rect x='119' y='30' width='50' height='50'/></g><path stroke='#963' stroke-width='.5' d='M10 30v50M15 30v50M20 30v50M25 30v50M30 30v50M35 30v50M40 30v50M45 30v50M50 30v50M5 35h50M5 40h50M5 45h50M5 50h50M5 55h50M5 60h50M5 65h50M5 70h50M5 75h50M67 30v50M72 30v50M77 30v50M82 30v50M87 30v50M92 30v50M97 30v50M102 30v50M107 30v50M62 35h50M62 40h50M62 45h50M62 50h50M62 55h50M62 60h50M62 65h50M62 70h50M62 75h50M124 30v50M129 30v50M134 30v50M139 30v50M144 30v50M149 30v50M154 30v50M159 30v50M164 30v50M119 35h50M119 40h50M119 45h50M119 50h50M119 55h50M119 60h50M119 65h50M119 70h50M119 75h50'/><g fill='#3a7' stroke='#153'><rect x='195' y='36' width='13' height='13'/><rect x='215' y='36' width='13' height='13'/><rect x='235' y='36' width='13' height='13'/><rect x='195' y='58' width='13' height='13'/><rect x='215' y='58' width='13' height='13'/></g></svg>`;
const BLOCKS_420_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 275 110'><g fill='#fc6' stroke='#963'><rect x='5' y='30' width='50' height='50'/><rect x='62' y='30' width='50' height='50'/><rect x='119' y='30' width='50' height='50'/><rect x='176' y='30' width='50' height='50'/></g><path stroke='#963' stroke-width='.5' d='M10 30v50M15 30v50M20 30v50M25 30v50M30 30v50M35 30v50M40 30v50M45 30v50M50 30v50M5 35h50M5 40h50M5 45h50M5 50h50M5 55h50M5 60h50M5 65h50M5 70h50M5 75h50M67 30v50M72 30v50M77 30v50M82 30v50M87 30v50M92 30v50M97 30v50M102 30v50M107 30v50M62 35h50M62 40h50M62 45h50M62 50h50M62 55h50M62 60h50M62 65h50M62 70h50M62 75h50M124 30v50M129 30v50M134 30v50M139 30v50M144 30v50M149 30v50M154 30v50M159 30v50M164 30v50M119 35h50M119 40h50M119 45h50M119 50h50M119 55h50M119 60h50M119 65h50M119 70h50M119 75h50M181 30v50M186 30v50M191 30v50M196 30v50M201 30v50M206 30v50M211 30v50M216 30v50M221 30v50M176 35h50M176 40h50M176 45h50M176 50h50M176 55h50M176 60h50M176 65h50M176 70h50M176 75h50'/><g fill='#f90' stroke='#963'><rect x='240' y='30' width='12' height='50'/><rect x='258' y='30' width='12' height='50'/></g></svg>`;
const PLACE_VALUE_CHART_134_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 290 128'><rect x='5' y='5' width='280' height='118' fill='#fff' stroke='#333'/><path stroke='#333' d='M105 5v118M195 5v118M5 27h280M5 97h280'/><g font-size='11' fill='#333' text-anchor='middle'><text x='55' y='20'>hundreds</text><text x='150' y='20'>tens</text><text x='240' y='20'>ones</text></g><g fill='#fc6' stroke='#963'><rect x='30' y='37' width='50' height='50'/></g><path stroke='#963' stroke-width='.5' d='M35 37v50M40 37v50M45 37v50M50 37v50M55 37v50M60 37v50M65 37v50M70 37v50M75 37v50M30 42h50M30 47h50M30 52h50M30 57h50M30 62h50M30 67h50M30 72h50M30 77h50M30 82h50'/><g fill='#f90' stroke='#963'><rect x='127' y='37' width='12' height='50'/><rect x='144' y='37' width='12' height='50'/><rect x='161' y='37' width='12' height='50'/></g><g fill='#3a7' stroke='#153'><rect x='222' y='44' width='13' height='13'/><rect x='242' y='44' width='13' height='13'/><rect x='222' y='66' width='13' height='13'/><rect x='242' y='66' width='13' height='13'/></g><g font-size='18' font-weight='bold' fill='#333' text-anchor='middle'><text x='55' y='117'>1</text><text x='150' y='117'>3</text><text x='240' y='117'>4</text></g></svg>`;
const JOTTING_26_PLUS_17_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 230 118'><rect x='4' y='4' width='222' height='110' rx='6' fill='#fffbe8' stroke='#ba6'/><g font-family='monospace' font-size='15'><text x='16' y='28' fill='#333' font-weight='bold'>26 + 17</text><text x='16' y='54' fill='#b50'>tens: 20 + 10 = 30</text><text x='16' y='78' fill='#273'>ones:  6 +  7 = 13</text><text x='16' y='104' fill='#333' font-weight='bold'>30 + 13 = 43</text></g></svg>`;
const TRADE_52_MINUS_17_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 82'><g fill='#f90' stroke='#963'><rect x='5' y='10' width='12' height='60'/><rect x='22' y='10' width='12' height='60'/><rect x='39' y='10' width='12' height='60'/><rect x='56' y='10' width='12' height='60'/><rect x='73' y='10' width='12' height='60'/></g><g fill='#3a7' stroke='#153'><rect x='95' y='58' width='12' height='12'/><rect x='111' y='58' width='12' height='12'/></g><path d='M134 40h20' stroke='#333' stroke-width='3'/><polygon points='154,34 166,40 154,46' fill='#333'/><g fill='#f90' stroke='#963'><rect x='178' y='10' width='12' height='60'/><rect x='195' y='10' width='12' height='60'/><rect x='212' y='10' width='12' height='60'/><rect x='229' y='10' width='12' height='60'/></g><g fill='#9d6' stroke='#472'><rect x='250' y='10' width='12' height='12'/><rect x='250' y='26' width='12' height='12'/><rect x='250' y='42' width='12' height='12'/><rect x='250' y='58' width='12' height='12'/><rect x='266' y='10' width='12' height='12'/><rect x='266' y='26' width='12' height='12'/><rect x='266' y='42' width='12' height='12'/><rect x='266' y='58' width='12' height='12'/><rect x='282' y='10' width='12' height='12'/><rect x='282' y='26' width='12' height='12'/></g><g fill='#3a7' stroke='#153'><rect x='282' y='42' width='12' height='12'/><rect x='282' y='58' width='12' height='12'/></g></svg>`;
const REGROUP_45_PLUS_28_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 245 82'><g fill='#f90' stroke='#963'><rect x='5' y='10' width='12' height='60'/><rect x='22' y='10' width='12' height='60'/><rect x='39' y='10' width='12' height='60'/><rect x='56' y='10' width='12' height='60'/></g><g fill='#3a7' stroke='#153'><rect x='77' y='10' width='12' height='12'/><rect x='77' y='26' width='12' height='12'/><rect x='77' y='42' width='12' height='12'/><rect x='77' y='58' width='12' height='12'/><rect x='93' y='10' width='12' height='12'/></g><text x='122' y='49' font-size='26' fill='#333' text-anchor='middle'>+</text><g fill='#f90' stroke='#963'><rect x='140' y='10' width='12' height='60'/><rect x='157' y='10' width='12' height='60'/></g><g fill='#3a7' stroke='#153'><rect x='178' y='10' width='12' height='12'/><rect x='178' y='26' width='12' height='12'/><rect x='178' y='42' width='12' height='12'/><rect x='178' y='58' width='12' height='12'/><rect x='194' y='10' width='12' height='12'/><rect x='194' y='26' width='12' height='12'/><rect x='194' y='42' width='12' height='12'/><rect x='194' y='58' width='12' height='12'/></g></svg>`;
const TRADE_54_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 165 82'><g fill='#f90' stroke='#963'><rect x='5' y='10' width='12' height='60'/><rect x='22' y='10' width='12' height='60'/><rect x='39' y='10' width='12' height='60'/><rect x='56' y='10' width='12' height='60'/></g><g fill='#9d6' stroke='#472'><rect x='80' y='10' width='12' height='12'/><rect x='80' y='26' width='12' height='12'/><rect x='80' y='42' width='12' height='12'/><rect x='80' y='58' width='12' height='12'/><rect x='96' y='10' width='12' height='12'/><rect x='96' y='26' width='12' height='12'/><rect x='96' y='42' width='12' height='12'/><rect x='96' y='58' width='12' height='12'/><rect x='112' y='10' width='12' height='12'/><rect x='112' y='26' width='12' height='12'/></g><g fill='#3a7' stroke='#153'><rect x='112' y='42' width='12' height='12'/><rect x='112' y='58' width='12' height='12'/><rect x='128' y='42' width='12' height='12'/><rect x='128' y='58' width='12' height='12'/></g></svg>`;
const BLOCKS_83_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 82'><g fill='#f90' stroke='#963'><rect x='5' y='10' width='12' height='60'/><rect x='22' y='10' width='12' height='60'/><rect x='39' y='10' width='12' height='60'/><rect x='56' y='10' width='12' height='60'/><rect x='73' y='10' width='12' height='60'/><rect x='90' y='10' width='12' height='60'/><rect x='107' y='10' width='12' height='60'/><rect x='124' y='10' width='12' height='60'/></g><g fill='#3a7' stroke='#153'><rect x='148' y='58' width='12' height='12'/><rect x='164' y='58' width='12' height='12'/><rect x='180' y='58' width='12' height='12'/></g></svg>`;
const COUNT_UP_18_TO_43_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 92'><path d='M12 60h316' stroke='#333' stroke-width='2'/><path stroke='#333' stroke-width='2' d='M30 53v14M80 53v14M250 53v14M310 53v14'/><path d='M30 54Q55 22 80 54M80 54Q165 4 250 54M250 54Q280 22 310 54' fill='none' stroke='#36c' stroke-width='3'/><g font-size='12' fill='#36c' text-anchor='middle' font-weight='bold'><text x='55' y='28'>+2</text><text x='165' y='22'>+20</text><text x='280' y='28'>+3</text></g><g font-size='14' fill='#333' text-anchor='middle'><text x='30' y='84'>18</text><text x='80' y='84'>20</text><text x='250' y='84'>40</text><text x='310' y='84'>43</text></g></svg>`;
const RULER_ERASER_5_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 95'><rect x='15' y='13' width='125' height='20' rx='3' fill='#f9b' stroke='#b57'/><rect x='15' y='13' width='40' height='20' rx='3' fill='#7ad' stroke='#b57'/><rect x='10' y='45' width='320' height='34' fill='#dfe' stroke='#333'/><path stroke='#333' d='M15 45v12M40 45v12M65 45v12M90 45v12M115 45v12M140 45v12M165 45v12M190 45v12M215 45v12M240 45v12M265 45v12M290 45v12M315 45v12'/><g font-size='9' fill='#333' text-anchor='middle'><text x='15' y='72'>0</text><text x='40' y='72'>1</text><text x='65' y='72'>2</text><text x='90' y='72'>3</text><text x='115' y='72'>4</text><text x='140' y='72'>5</text><text x='165' y='72'>6</text><text x='190' y='72'>7</text><text x='215' y='72'>8</text><text x='240' y='72'>9</text><text x='265' y='72'>10</text><text x='290' y='72'>11</text><text x='315' y='72'>12</text></g><text x='302.5' y='55' font-size='8' fill='#555' text-anchor='middle'>cm</text><line x1='15' y1='37' x2='15' y2='45' stroke='#c22' stroke-width='2'/><line x1='140' y1='37' x2='140' y2='45' stroke='#c22' stroke-width='2'/></svg>`;
const RULER_LEAF_NEAR_7_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 95'><path d='M15 24Q100 2 185 24Q100 46 15 24Z' fill='#6b4' stroke='#362'/><path d='M15 24H185' stroke='#362'/><rect x='10' y='45' width='320' height='34' fill='#dfe' stroke='#333'/><path stroke='#333' d='M15 45v12M40 45v12M65 45v12M90 45v12M115 45v12M140 45v12M165 45v12M190 45v12M215 45v12M240 45v12M265 45v12M290 45v12M315 45v12'/><g font-size='9' fill='#333' text-anchor='middle'><text x='15' y='72'>0</text><text x='40' y='72'>1</text><text x='65' y='72'>2</text><text x='90' y='72'>3</text><text x='115' y='72'>4</text><text x='140' y='72'>5</text><text x='165' y='72'>6</text><text x='190' y='72'>7</text><text x='215' y='72'>8</text><text x='240' y='72'>9</text><text x='265' y='72'>10</text><text x='290' y='72'>11</text><text x='315' y='72'>12</text></g><text x='302.5' y='55' font-size='8' fill='#555' text-anchor='middle'>cm</text><line x1='15' y1='38' x2='15' y2='45' stroke='#c22' stroke-width='2'/><line x1='185' y1='30' x2='185' y2='45' stroke='#c22' stroke-width='2'/></svg>`;
const RULER_MARKER_NEAR_8_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 95'><rect x='15' y='15' width='173' height='16' rx='3' fill='#36c' stroke='#124'/><rect x='188' y='18' width='12' height='10' fill='#ccd' stroke='#124'/><polygon points='200,18 210,23 200,28' fill='#124'/><rect x='10' y='45' width='320' height='34' fill='#eef' stroke='#333'/><path stroke='#333' d='M15 45v12M40 45v12M65 45v12M90 45v12M115 45v12M140 45v12M165 45v12M190 45v12M215 45v12M240 45v12M265 45v12M290 45v12M315 45v12'/><g font-size='9' fill='#333' text-anchor='middle'><text x='15' y='72'>0</text><text x='40' y='72'>1</text><text x='65' y='72'>2</text><text x='90' y='72'>3</text><text x='115' y='72'>4</text><text x='140' y='72'>5</text><text x='165' y='72'>6</text><text x='190' y='72'>7</text><text x='215' y='72'>8</text><text x='240' y='72'>9</text><text x='265' y='72'>10</text><text x='290' y='72'>11</text><text x='315' y='72'>12</text></g><text x='302.5' y='55' font-size='8' fill='#555' text-anchor='middle'>cm</text><line x1='15' y1='37' x2='15' y2='45' stroke='#c22' stroke-width='2'/><line x1='210' y1='30' x2='210' y2='45' stroke='#c22' stroke-width='2'/></svg>`;
const RULER_COMB_NEAR_10_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 95'><rect x='15' y='12' width='245' height='9' fill='#a63' stroke='#531'/><path stroke='#531' stroke-width='2' d='M19 21v12M26.9 21v12M34.8 21v12M42.7 21v12M50.6 21v12M58.5 21v12M66.4 21v12M74.3 21v12M82.2 21v12M90.1 21v12M98 21v12M105.9 21v12M113.8 21v12M121.7 21v12M129.6 21v12M137.5 21v12M145.4 21v12M153.3 21v12M161.2 21v12M169.1 21v12M177 21v12M184.9 21v12M192.8 21v12M200.7 21v12M208.6 21v12M216.5 21v12M224.4 21v12M232.3 21v12M240.2 21v12M248.1 21v12M256 21v12'/><rect x='10' y='45' width='320' height='34' fill='#dfe' stroke='#333'/><path stroke='#333' d='M15 45v12M40 45v12M65 45v12M90 45v12M115 45v12M140 45v12M165 45v12M190 45v12M215 45v12M240 45v12M265 45v12M290 45v12M315 45v12'/><g font-size='9' fill='#333' text-anchor='middle'><text x='15' y='72'>0</text><text x='40' y='72'>1</text><text x='65' y='72'>2</text><text x='90' y='72'>3</text><text x='115' y='72'>4</text><text x='140' y='72'>5</text><text x='165' y='72'>6</text><text x='190' y='72'>7</text><text x='215' y='72'>8</text><text x='240' y='72'>9</text><text x='265' y='72'>10</text><text x='290' y='72'>11</text><text x='315' y='72'>12</text></g><text x='302.5' y='55' font-size='8' fill='#555' text-anchor='middle'>cm</text><line x1='15' y1='37' x2='15' y2='45' stroke='#c22' stroke-width='2'/><line x1='260' y1='36' x2='260' y2='45' stroke='#c22' stroke-width='2'/></svg>`;
const RULER_THREE_THINGS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 128'><g font-size='13' font-weight='bold' fill='#333' text-anchor='middle'><text x='12' y='21'>A</text><text x='12' y='43'>B</text><text x='12' y='65'>C</text></g><g fill='#c5e' stroke='#727'><circle cx='38.25' cy='16' r='6.25'/><circle cx='50.75' cy='16' r='6.25'/><circle cx='63.25' cy='16' r='6.25'/><circle cx='75.75' cy='16' r='6.25'/><circle cx='88.25' cy='16' r='6.25'/><circle cx='100.75' cy='16' r='6.25'/><circle cx='113.25' cy='16' r='6.25'/><circle cx='125.75' cy='16' r='6.25'/></g><rect x='32' y='33' width='175' height='11' fill='#fff' stroke='#c33' stroke-width='2'/><path stroke='#c33' stroke-width='3' d='M52 33l8 11M80 33l8 11M108 33l8 11M136 33l8 11M164 33l8 11M192 33l8 11'/><rect x='32' y='54' width='250' height='12' fill='#fb3' stroke='#a60'/><rect x='27' y='80' width='320' height='34' fill='#dfe' stroke='#333'/><path stroke='#333' d='M32 80v12M57 80v12M82 80v12M107 80v12M132 80v12M157 80v12M182 80v12M207 80v12M232 80v12M257 80v12M282 80v12M307 80v12M332 80v12'/><g font-size='9' fill='#333' text-anchor='middle'><text x='32' y='107'>0</text><text x='57' y='107'>1</text><text x='82' y='107'>2</text><text x='107' y='107'>3</text><text x='132' y='107'>4</text><text x='157' y='107'>5</text><text x='182' y='107'>6</text><text x='207' y='107'>7</text><text x='232' y='107'>8</text><text x='257' y='107'>9</text><text x='282' y='107'>10</text><text x='307' y='107'>11</text><text x='332' y='107'>12</text></g><text x='319.5' y='90' font-size='8' fill='#555' text-anchor='middle'>cm</text><g stroke='#555' stroke-dasharray='3 3'><path d='M132 16v64M207 38v42M282 60v20'/></g><line x1='32' y1='6' x2='32' y2='80' stroke='#555' stroke-width='2'/></svg>`;
const RULER_FEATHER_7_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 95'><path d='M15 24Q60 6 160 12Q184 16 190 24Q184 32 160 36Q60 42 15 24Z' fill='#9cf' stroke='#369'/><path d='M15 24H190' stroke='#369' stroke-width='2'/><rect x='10' y='45' width='320' height='34' fill='#eef' stroke='#333'/><path stroke='#333' d='M15 45v12M40 45v12M65 45v12M90 45v12M115 45v12M140 45v12M165 45v12M190 45v12M215 45v12M240 45v12M265 45v12M290 45v12M315 45v12'/><g font-size='9' fill='#333' text-anchor='middle'><text x='15' y='72'>0</text><text x='40' y='72'>1</text><text x='65' y='72'>2</text><text x='90' y='72'>3</text><text x='115' y='72'>4</text><text x='140' y='72'>5</text><text x='165' y='72'>6</text><text x='190' y='72'>7</text><text x='215' y='72'>8</text><text x='240' y='72'>9</text><text x='265' y='72'>10</text><text x='290' y='72'>11</text><text x='315' y='72'>12</text></g><text x='302.5' y='55' font-size='8' fill='#555' text-anchor='middle'>cm</text><line x1='15' y1='38' x2='15' y2='45' stroke='#c22' stroke-width='2'/><line x1='190' y1='34' x2='190' y2='45' stroke='#c22' stroke-width='2'/></svg>`;
const RULER_CUBES_PAPERCLIP_4_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 112'><rect x='15' y='4' width='100' height='14' rx='7' fill='none' stroke='#778' stroke-width='3'/><rect x='27' y='8' width='76' height='6' rx='3' fill='none' stroke='#778' stroke-width='2'/><g stroke='#333'><rect x='15' y='26' width='25' height='25' fill='#6cf'/><rect x='40' y='26' width='25' height='25' fill='#fc6'/><rect x='65' y='26' width='25' height='25' fill='#6cf'/><rect x='90' y='26' width='25' height='25' fill='#fc6'/></g><g font-size='12' fill='#333' text-anchor='middle' font-weight='bold'><text x='27.5' y='43'>1</text><text x='52.5' y='43'>2</text><text x='77.5' y='43'>3</text><text x='102.5' y='43'>4</text></g><rect x='10' y='60' width='320' height='34' fill='#dfe' stroke='#333'/><path stroke='#333' d='M15 60v12M40 60v12M65 60v12M90 60v12M115 60v12M140 60v12M165 60v12M190 60v12M215 60v12M240 60v12M265 60v12M290 60v12M315 60v12'/><g font-size='9' fill='#333' text-anchor='middle'><text x='15' y='87'>0</text><text x='40' y='87'>1</text><text x='65' y='87'>2</text><text x='90' y='87'>3</text><text x='115' y='87'>4</text><text x='140' y='87'>5</text><text x='165' y='87'>6</text><text x='190' y='87'>7</text><text x='215' y='87'>8</text><text x='240' y='87'>9</text><text x='265' y='87'>10</text><text x='290' y='87'>11</text><text x='315' y='87'>12</text></g><text x='302.5' y='70' font-size='8' fill='#555' text-anchor='middle'>cm</text><line x1='15' y1='51' x2='15' y2='60' stroke='#c22' stroke-width='2'/><line x1='115' y1='51' x2='115' y2='60' stroke='#c22' stroke-width='2'/></svg>`;
const RULER_RIBBON_9_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 95'><rect x='15' y='15' width='225' height='16' fill='#a6d' stroke='#539'/><path d='M15 23H240' stroke='#d9f' stroke-width='3'/><rect x='10' y='45' width='320' height='34' fill='#dfe' stroke='#333'/><path stroke='#333' d='M15 45v12M40 45v12M65 45v12M90 45v12M115 45v12M140 45v12M165 45v12M190 45v12M215 45v12M240 45v12M265 45v12M290 45v12M315 45v12'/><g font-size='9' fill='#333' text-anchor='middle'><text x='15' y='72'>0</text><text x='40' y='72'>1</text><text x='65' y='72'>2</text><text x='90' y='72'>3</text><text x='115' y='72'>4</text><text x='140' y='72'>5</text><text x='165' y='72'>6</text><text x='190' y='72'>7</text><text x='215' y='72'>8</text><text x='240' y='72'>9</text><text x='265' y='72'>10</text><text x='290' y='72'>11</text><text x='315' y='72'>12</text></g><text x='302.5' y='55' font-size='8' fill='#555' text-anchor='middle'>cm</text><line x1='15' y1='37' x2='15' y2='45' stroke='#c22' stroke-width='2'/><line x1='240' y1='37' x2='240' y2='45' stroke='#c22' stroke-width='2'/></svg>`;
const TAPE_BEAN_PLANT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 170 250'><rect x='20' y='26' width='36' height='212' fill='#fe9' stroke='#333'/><path stroke='#333' d='M20 232h14M20 212h14M20 192h14M20 172h14M20 152h14M20 132h14M20 112h14M20 92h14M20 72h14M20 52h14M20 32h14'/><g font-size='10' fill='#333' text-anchor='middle'><text x='45' y='235.5'>0</text><text x='45' y='215.5'>1</text><text x='45' y='195.5'>2</text><text x='45' y='175.5'>3</text><text x='45' y='155.5'>4</text><text x='45' y='135.5'>5</text><text x='45' y='115.5'>6</text><text x='45' y='95.5'>7</text><text x='45' y='75.5'>8</text><text x='45' y='55.5'>9</text><text x='45' y='35.5'>10</text></g><text x='38' y='16' font-size='10' fill='#555' text-anchor='middle'>inches</text><rect x='60' y='232' width='105' height='14' fill='#964' stroke='#532'/><path d='M110 232V72' stroke='#2a5' stroke-width='5'/><g fill='#4b6' stroke='#274'><ellipse cx='95' cy='182' rx='16' ry='7'/><ellipse cx='126' cy='142' rx='16' ry='7'/><ellipse cx='95' cy='106' rx='15' ry='6.5'/></g><path d='M60 72H112' stroke='#c22' stroke-width='2' stroke-dasharray='4 3'/></svg>`;
const HOUSE_PENTAGON_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 110'><polygon points='28,98 28,52 60,16 92,52 92,98' fill='#c9f' stroke='#639' stroke-width='3'/></svg>`;
const HONEYCOMB_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 168 100'><polygon points='19,50 32,27.47 58,27.47 71,50 58,72.53 32,72.53' fill='#fc3' stroke='#a60' stroke-width='3'/><polygon points='58,72.5 71,49.97 97,49.97 110,72.5 97,95.03 71,95.03' fill='#fc3' stroke='#a60' stroke-width='3'/><polygon points='58,27.5 71,4.97 97,4.97 110,27.5 97,50.03 71,50.03' fill='#fc3' stroke='#a60' stroke-width='3'/><polygon points='97,50 110,27.47 136,27.47 149,50 136,72.53 110,72.53' fill='#fc3' stroke='#a60' stroke-width='3'/></svg>`;
const SIDE_COUNT_SHAPES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 245 118'><polygon points='22,18 52,18 52,68 92,68 92,100 22,100' fill='#fc6' stroke='#a60' stroke-width='3'/><circle cx='22' cy='18' r='5' fill='#c22'/><g font-size='12' font-weight='bold' fill='#333' text-anchor='middle'><text x='37' y='13'>1</text><text x='61' y='47'>2</text><text x='72' y='63'>3</text><text x='101' y='88'>4</text><text x='57' y='114'>5</text><text x='12' y='63'>6</text></g><polygon points='140,30 205,18 228,86 152,102' fill='#8d8' stroke='#274' stroke-width='3'/><circle cx='140' cy='30' r='5' fill='#c22'/></svg>`;
const SHAPES_BY_SIDE_COUNT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 100'><polygon points='14,72 62,64 34,14' fill='#e66' stroke='#922' stroke-width='2'/><polygon points='84,22 130,30 124,74 78,60' fill='#5bb' stroke='#166' stroke-width='2'/><polygon points='156,38 182,12 212,30 204,72 162,74' fill='#f93' stroke='#840' stroke-width='2'/><polygon points='232,40 250,14 280,18 292,46 274,74 240,70' fill='#a8e' stroke='#539' stroke-width='2'/><g font-size='14' font-weight='bold' fill='#333' text-anchor='middle'><text x='37' y='94'>3</text><text x='104' y='94'>4</text><text x='183' y='94'>5</text><text x='262' y='94'>6</text></g></svg>`;
const LOPSIDED_HEXAGON_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 100'><polygon points='18,58 40,18 96,10 142,36 128,82 60,90' fill='#fc3' stroke='#a60' stroke-width='3'/></svg>`;
const CUBE_FACES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 115'><polygon points='28,42 74,42 74,88 28,88' fill='#7bf' stroke='#259' stroke-width='2'/><polygon points='28,42 50,24 96,24 74,42' fill='#9df' stroke='#259' stroke-width='2'/><polygon points='74,42 96,24 96,70 74,88' fill='#59d' stroke='#259' stroke-width='2'/><path d='M116 58h24' stroke='#333' stroke-width='3'/><polygon points='140,52 152,58 140,64' fill='#333'/><g fill='#cdf' stroke='#259' stroke-width='2'><rect x='194' y='10' width='26' height='26'/><rect x='168' y='36' width='26' height='26'/><rect x='194' y='36' width='26' height='26'/><rect x='220' y='36' width='26' height='26'/><rect x='246' y='36' width='26' height='26'/><rect x='194' y='62' width='26' height='26'/></g></svg>`;
const CUBE_VS_FLAT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 315 110'><g font-size='14' font-weight='bold' fill='#333' text-anchor='middle'><text x='52' y='16'>A</text><text x='158' y='16'>B</text><text x='262' y='16'>C</text></g><rect x='27' y='35' width='50' height='50' fill='#9c3' stroke='#360' stroke-width='2'/><polygon points='124,42 164,42 164,82 124,82' fill='#7bf' stroke='#259' stroke-width='2'/><polygon points='124,42 142,26 182,26 164,42' fill='#9df' stroke='#259' stroke-width='2'/><polygon points='164,42 182,26 182,66 164,82' fill='#59d' stroke='#259' stroke-width='2'/><polygon points='232,85 292,85 262,32' fill='#f86' stroke='#932' stroke-width='2'/></svg>`;
const PICK_FIVE_ANGLES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 112'><g font-size='14' font-weight='bold' fill='#333' text-anchor='middle'><text x='46' y='16'>A</text><text x='136' y='16'>B</text><text x='226' y='16'>C</text><text x='314' y='16'>D</text></g><polygon points='18,86 74,86 64,38 28,38' fill='#6bd' stroke='#258' stroke-width='2'/><polygon points='110,88 162,88 168,52 136,28 104,52' fill='#fb4' stroke='#950' stroke-width='2'/><polygon points='196,60 211,34 241,34 256,60 241,86 211,86' fill='#8d8' stroke='#273' stroke-width='2'/><polygon points='288,88 338,88 346,56 320,28 286,48' fill='#e8a' stroke='#825' stroke-width='2'/></svg>`;
const RULER_BOOKMARK_6_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 95'><rect x='15' y='15' width='150' height='18' rx='3' fill='#d96' stroke='#742'/><circle cx='28' cy='24' r='3' fill='#fff'/><rect x='10' y='45' width='320' height='34' fill='#dfe' stroke='#333'/><path stroke='#333' d='M15 45v12M40 45v12M65 45v12M90 45v12M115 45v12M140 45v12M165 45v12M190 45v12M215 45v12M240 45v12M265 45v12M290 45v12M315 45v12'/><g font-size='9' fill='#333' text-anchor='middle'><text x='15' y='72'>0</text><text x='40' y='72'>1</text><text x='65' y='72'>2</text><text x='90' y='72'>3</text><text x='115' y='72'>4</text><text x='140' y='72'>5</text><text x='165' y='72'>6</text><text x='190' y='72'>7</text><text x='215' y='72'>8</text><text x='240' y='72'>9</text><text x='265' y='72'>10</text><text x='290' y='72'>11</text><text x='315' y='72'>12</text></g><text x='302.5' y='55' font-size='8' fill='#555' text-anchor='middle'>cm</text><line x1='15' y1='37' x2='15' y2='45' stroke='#c22' stroke-width='2'/><line x1='165' y1='37' x2='165' y2='45' stroke='#c22' stroke-width='2'/></svg>`;
const RULER_PLACE_CARDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 150'><rect x='6' y='6' width='168' height='64' rx='6' fill='#faf8f2' stroke='#bbb'/><rect x='22' y='16' width='90' height='10' fill='#fd6' stroke='#860'/><rect x='18' y='34' width='142' height='18' fill='#dfe' stroke='#333'/><path stroke='#333' d='M22 34v7M52 34v7M82 34v7M112 34v7M142 34v7'/><text x='22' y='50' font-size='7' text-anchor='middle'>0</text><text x='52' y='50' font-size='7' text-anchor='middle'>1</text><text x='90' y='63' font-size='9' fill='#333' text-anchor='middle'>0 mark at left end</text><rect x='186' y='6' width='168' height='64' rx='6' fill='#faf8f2' stroke='#bbb'/><rect x='222' y='16' width='90' height='10' fill='#fd6' stroke='#860'/><rect x='194' y='34' width='142' height='18' fill='#dfe' stroke='#333'/><path stroke='#333' d='M198 34v7M222 34v7M252 34v7M282 34v7'/><text x='198' y='50' font-size='7' text-anchor='middle'>0</text><text x='222' y='50' font-size='7' text-anchor='middle'>1</text><text x='270' y='63' font-size='9' fill='#333' text-anchor='middle'>1 cm mark at left end</text><rect x='6' y='78' width='168' height='64' rx='6' fill='#faf8f2' stroke='#bbb'/><rect x='22' y='92' width='110' height='10' fill='#fd6' stroke='#860'/><rect x='18' y='105' width='142' height='18' fill='#dfe' stroke='#333'/><text x='90' y='135' font-size='9' fill='#333' text-anchor='middle'>Straight edge flat along strip</text><rect x='186' y='78' width='168' height='64' rx='6' fill='#faf8f2' stroke='#bbb'/><rect x='210' y='96' width='110' height='10' fill='#fd6' stroke='#860'/><g transform='rotate(-16 265 110)'><rect x='198' y='103' width='134' height='16' fill='#dfe' stroke='#333'/></g><text x='270' y='135' font-size='9' fill='#333' text-anchor='middle'>Slanted across the strip</text></svg>`;

// ─────────────────────── NON_VERBAL variants (agent_checked) ───────────────────────
// Each NON_VERBAL variant is written for that level: a prompt of at most 20
// words, at most two answers with labels of at most three words, non-speech
// response modes, and an evidence claim that says what the narrower task does
// and does not show. A separate agent run reviews each variant and adds its
// `agentReview` record; until then the planner does not serve it.

type NvChoice = NonNullable<LevelVariant["choices"]>[number];

/** Ways to choose one of two answers without speech. */
const NV_CHOOSE_MODES: ResponseMode[] = ["selection", "pointing", "aac_symbol", "eye_gaze", "switch_scan"];
/** Ways to place a card without dragging it by hand. */
const NV_PLACE_MODES: ResponseMode[] = ["manipulation", "pointing", "eye_gaze", "switch_scan"];
/** Ways to follow a worked example without speech. */
const NV_WATCH_MODES: ResponseMode[] = ["pointing", "eye_gaze", "switch_scan"];

const correct = (id: string, label: string): NvChoice => ({ id, label, correct: true });
const distractor = (id: string, label: string): NvChoice => ({ id, label, correct: false });

function nonVerbal(variant: Omit<LevelVariant, "authoredBy" | "agentReview">): LevelVariant {
  return { ...variant, authoredBy: "agent_checked" };
}

/** An unscored worked example: the learner watches and may tap along. */
function nvWatch(prompt: string, note: string): LevelVariant {
  return nonVerbal({
    prompt,
    responseMode: "pointing",
    responseModes: [...NV_WATCH_MODES],
    supports: ["each step lights up as it is shown", "tapping along is optional; no answer is asked"],
    scoring: "observational",
    evidenceClaim: { demand: "unscored_expression", note },
  });
}

/** A keyed choice between two answers; exactly one is correct. */
function nvChoose(prompt: string, choices: NvChoice[], note: string, extraSupports: string[] = []): LevelVariant {
  return nonVerbal({
    prompt,
    responseMode: "selection",
    responseModes: [...NV_CHOOSE_MODES],
    choices,
    supports: [
      ...extraSupports,
      "two large answer cards, chosen by touch, eye gaze or switch scan",
      "extra thinking time; no spoken answer",
    ],
    scoring: "accuracy",
    evidenceClaim: { demand: "recognition", note },
  });
}

/**
 * A keyed choice between two answers served as a two-cell `tap`, in place of a
 * drag-and-drop: a single switch can step through two cells but cannot drag.
 */
function nvTap(prompt: string, choices: NvChoice[], note: string, extraSupports: string[] = []): LevelVariant {
  return { ...nvChoose(prompt, choices, note, extraSupports), type: "tap" };
}

/** What a two-answer NON_VERBAL item shows, by kind of item. */
const NV_NOTE = {
  story:
    "Choosing between two answers shows solving this story; the wrong answer comes from using the other operation. Saying or writing the answer is not asked, and a guess is right one time in two.",
  tensOnes:
    "Choosing between two answers shows reading tens and ones; the wrong answer swaps the tens and the ones. Building or writing the number is not asked, and a guess is right one time in two.",
  fact:
    "Choosing between two answers shows finding this fact within 20; the wrong answer is one off or uses the other operation. It does not show quick recall, and a guess is right one time in two.",
  makeTen:
    "Choosing between two totals shows making a ten to add; the wrong total adds every counter after the ten is full. Recall without the ten frames is not asked, and a guess is right one time in two.",
  placeValue:
    "Choosing between two answers shows reading hundreds, tens and ones; the wrong answer drops a zero or puts a digit in the wrong place. Building or writing the number is not asked, and a guess is right one time in two.",
  addSub:
    "Choosing between two answers shows adding or subtracting within 100; the wrong answer skips or misuses the trade between tens and ones. Writing the steps is not asked, and a guess is right one time in two.",
  ruler:
    "Choosing between two lengths in the same unit shows reading a ruler or tape from 0; the wrong length counts the marks instead of the spaces. Choosing the unit is not asked, and a guess is right one time in two.",
  nearest:
    "Choosing between two lengths shows measuring to the nearest centimetre; the wrong length is the mark just before the end. Saying the length is not asked, and a guess is right one time in two.",
  shapeName:
    "Choosing between two answers shows naming a shape by counting its sides; the wrong answer is one side off. Drawing or building the shape is not asked, and a guess is right one time in two.",
};

/** Separate review run for this pack's NON_VERBAL variants (D4 as amended 2026-12-06). */
const NV_REVIEW: AgentReview = {
  writer: "claude-code-nv-writer-math-20261207",
  reviewer: "claude-code-nv-review-math-20261207",
  reviewedAt: "2026-12-07T14:38:26Z",
  batch: "cc-nv-k12-7-math-2026-12-07",
};
/** Marks a variant this review passed. */
const reviewed = (v: LevelVariant): LevelVariant => ({ ...v, agentReview: NV_REVIEW });
/** The same review run's re-check of the variants rewritten after its first pass. */
const NV_REVIEW_RECHECK: AgentReview = { ...NV_REVIEW, reviewedAt: "2026-12-07T14:49:29Z" };
const rechecked = (v: LevelVariant): LevelVariant => ({ ...v, agentReview: NV_REVIEW_RECHECK });

const draft: Omit<ContentPack, "review"> = {
  id: "math-2-fall-2026",
  title: "Math — Grade 2 — Fall 2026",
  version: "2.1.0",
  schemaVersion: 1,
  subject: "math",
  gradeBand: "2",
  skillGraphRefs: ["ccss-math-1-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 5000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Full spoken and written prompts with ten frames, base-ten blocks, rulers, and shape visuals beside every problem; learners respond by selecting, speaking, dragging, or drawing without additional scaffolds.",
      supports: ["read-aloud prompt audio", "interactive base-ten and ruler visuals"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Multi-step problems are chunked into one step at a time with the current step highlighted; a worked example precedes each practice item, choice sets stay at three or fewer, and extra thinking time is always on.",
      supports: [
        "step-by-step problem chunking",
        "worked example before each item",
        "reduced choice sets",
      ],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Fluency and measurement items accept a single number word or a touch; prompts are re-authored to ask for one word, and shape reasoning is shown by tapping the matching shape instead of explaining.",
      supports: ["single-number answer stems", "tap-the-shape response boards"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by tapping, dragging, or pointing: block counts by tapping each block, regrouping by dragging ten ones onto a rod, measurement by tapping the ruler mark — never by speech.",
      supports: ["tap-each-block counting overlay", "drag-to-trade regrouping board"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to real-object routines with a facilitator: filling ten frames with counters, trading ten loose cubes for a rod, laying a ribbon along objects to compare length, and sorting chunky shapes by feeling their corners; evidence is observed from the learner's reaching, placing, and trading actions.",
      supports: [
        "physical counter, base-ten, ribbon, and shape kits mirrored on screen",
        "facilitator co-engagement script with observable-response checklist",
      ],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-make-ten-9-plus-6",
      kind: "inline_svg",
      src: MAKE_TEN_9_PLUS_6_SVG,
      alt: "Two ten frames: the first holds nine purple counters with one empty space, the second holds six orange counters; a red arrow shows one orange counter moving over to fill the empty space and make ten.",
    },
    {
      id: "img-blocks-247",
      kind: "inline_svg",
      src: BLOCKS_247_SVG,
      alt: "Base-ten blocks showing 247: two yellow hundred flats divided into 100 small squares, four orange ten-rods, and seven green ones cubes.",
    },
    {
      id: "img-ruler-pencil-11",
      kind: "inline_svg",
      src: RULER_PENCIL_11_SVG,
      alt: "A centimetre ruler numbered 0 to 12 with a yellow pencil lying above it; the pencil starts exactly at the 0 mark and its tip ends at the 11 mark.",
    },
    {
      id: "img-ruler-crayon-2-to-9",
      kind: "inline_svg",
      src: RULER_CRAYON_2_TO_9_SVG,
      alt: "A centimetre ruler numbered 0 to 12 with a red crayon lying above it; the crayon starts at the 2 mark and its tip ends at the 9 mark.",
    },
    {
      id: "img-shape-set",
      kind: "inline_svg",
      src: SHAPE_SET_SVG,
      alt: "Three shapes in a row: an orange pentagon with five sides, a blue hexagon with six sides, and a green square.",
    },
    {
      id: "img-regroup-38-plus-25",
      kind: "inline_svg",
      src: REGROUP_38_PLUS_25_SVG,
      alt: "Base-ten blocks for 38 plus 25: three ten-rods with eight ones cubes, a plus sign, then two ten-rods with five ones cubes.",
    },
    {
      id: "img-ten-frames-7-plus-5",
      kind: "inline_svg",
      src: TEN_FRAMES_7_PLUS_5_SVG,
      alt: "Two ten frames: the first holds seven purple counters with three empty spaces, the second holds five orange counters; a red arrow shows counters moving from the second frame toward the empty spaces to make ten.",
    },
    {
      id: "img-ten-frames-8-plus-5",
      kind: "inline_svg",
      src: TEN_FRAMES_8_PLUS_5_SVG,
      alt: "Two ten frames: the first holds eight purple counters with two empty spaces, the second holds five orange counters.",
    },
    {
      id: "img-number-line-8-plus-6",
      kind: "inline_svg",
      src: NUMBER_LINE_8_PLUS_6_SVG,
      alt: "A number line from 0 to 20 with two blue hops: a hop labeled plus 2 from 8 to 10, then a hop labeled plus 4 from 10 to 14. Red dots mark 8, 10 and 14.",
    },
    {
      id: "img-blocks-305",
      kind: "inline_svg",
      src: BLOCKS_305_SVG,
      alt: "Base-ten blocks showing 305: three yellow hundred flats with grid lines, no ten-rods, and five green ones cubes.",
    },
    {
      id: "img-blocks-420",
      kind: "inline_svg",
      src: BLOCKS_420_SVG,
      alt: "Base-ten blocks showing 420: four yellow hundred flats with grid lines, two orange ten-rods, and no ones cubes.",
    },
    {
      id: "img-place-value-chart-134",
      kind: "inline_svg",
      src: PLACE_VALUE_CHART_134_SVG,
      alt: "A place-value chart with three columns headed hundreds, tens and ones. The hundreds column holds one hundred flat, the tens column holds three ten-rods and the ones column holds four ones cubes; the digits 1, 3 and 4 are written underneath.",
    },
    {
      id: "img-jotting-26-plus-17",
      kind: "inline_svg",
      src: JOTTING_26_PLUS_17_SVG,
      alt: "A jotting for 26 plus 17 on a note card. First line: tens, 20 plus 10 equals 30. Second line: ones, 6 plus 7 equals 13. Last line: 30 plus 13 equals 43.",
    },
    {
      id: "img-trade-52-minus-17",
      kind: "inline_svg",
      src: TRADE_52_MINUS_17_SVG,
      alt: "On the left, 52 shown as five ten-rods and two ones cubes. An arrow points to the same amount after a trade: four ten-rods and twelve ones cubes, ten of them light green to show they came from the traded rod.",
    },
    {
      id: "img-regroup-45-plus-28",
      kind: "inline_svg",
      src: REGROUP_45_PLUS_28_SVG,
      alt: "Base-ten blocks for 45 plus 28: four ten-rods with five ones cubes, a plus sign, then two ten-rods with eight ones cubes.",
    },
    {
      id: "img-trade-54",
      kind: "inline_svg",
      src: TRADE_54_SVG,
      alt: "The number 54 after trading one ten for ten ones: four ten-rods and fourteen ones cubes, ten of them light green to show they came from the traded rod.",
    },
    {
      id: "img-blocks-83",
      kind: "inline_svg",
      src: BLOCKS_83_SVG,
      alt: "Base-ten blocks showing 83: eight orange ten-rods and three green ones cubes.",
    },
    {
      id: "img-count-up-18-to-43",
      kind: "inline_svg",
      src: COUNT_UP_18_TO_43_SVG,
      alt: "An open number line with three blue hops: plus 2 from 18 to 20, plus 20 from 20 to 40, and plus 3 from 40 to 43.",
    },
    {
      id: "img-ruler-eraser-5",
      kind: "inline_svg",
      src: RULER_ERASER_5_SVG,
      alt: "A centimetre ruler labeled cm and numbered 0 to 12, with a pink and blue eraser lying above it; the eraser starts exactly at the 0 mark and ends at the 5 mark.",
    },
    {
      id: "img-ruler-leaf-near-7",
      kind: "inline_svg",
      src: RULER_LEAF_NEAR_7_SVG,
      alt: "A centimetre ruler labeled cm and numbered 0 to 12, with a green leaf lying above it; the leaf starts at the 0 mark and its tip ends between the 6 and 7 marks, much closer to 7.",
    },
    {
      id: "img-ruler-marker-near-8",
      kind: "inline_svg",
      src: RULER_MARKER_NEAR_8_SVG,
      alt: "A centimetre ruler labeled cm and numbered 0 to 12, with a blue marker pen lying above it; the marker starts at the 0 mark and its tip ends between the 7 and 8 marks, much closer to 8.",
    },
    {
      id: "img-ruler-comb-near-10",
      kind: "inline_svg",
      src: RULER_COMB_NEAR_10_SVG,
      alt: "A centimetre ruler labeled cm and numbered 0 to 12, with a brown comb lying above it; the comb starts at the 0 mark and ends between the 9 and 10 marks, much closer to 10.",
    },
    {
      id: "img-ruler-three-things",
      kind: "inline_svg",
      src: RULER_THREE_THINGS_SVG,
      alt: "Three things lined up with the 0 mark of one centimetre ruler: A, a string of purple beads ending at the 4 mark; B, a red-striped straw ending at the 7 mark; C, an orange ribbon ending at the 10 mark. Dashed lines drop from the end of each thing to the ruler.",
    },
    {
      id: "img-ruler-feather-7",
      kind: "inline_svg",
      src: RULER_FEATHER_7_SVG,
      alt: "A centimetre ruler labeled cm and numbered 0 to 12, with a blue feather lying above it; the feather starts exactly at the 0 mark and ends at the 7 mark.",
    },
    {
      id: "img-ruler-cubes-paper-clip-4",
      kind: "inline_svg",
      src: RULER_CUBES_PAPERCLIP_4_SVG,
      alt: "A paper clip with four centimetre cubes numbered 1 to 4 laid end to end beneath it, above a centimetre ruler; the cubes start at the 0 mark and the fourth cube ends at the 4 mark.",
    },
    {
      id: "img-ruler-ribbon-9",
      kind: "inline_svg",
      src: RULER_RIBBON_9_SVG,
      alt: "A centimetre ruler labeled cm and numbered 0 to 12, with a purple ribbon lying above it; the ribbon starts exactly at the 0 mark and ends at the 9 mark.",
    },
    {
      id: "img-tape-bean-plant",
      kind: "inline_svg",
      src: TAPE_BEAN_PLANT_SVG,
      alt: "A bean plant growing from the soil beside an upright measuring tape marked in inches from 0 to 10; the 0 mark is level with the soil and a dashed line shows the top of the plant level with the 8 mark.",
    },
    {
      id: "img-house-pentagon",
      kind: "inline_svg",
      src: HOUSE_PENTAGON_SVG,
      alt: "A purple five-sided shape that looks like a house: a flat bottom, two upright sides and two slanted sides that meet in a point at the top.",
    },
    {
      id: "img-honeycomb-cells",
      kind: "inline_svg",
      src: HONEYCOMB_SVG,
      alt: "A piece of honeycomb: four golden six-sided cells fitted together so that neighboring cells share a side.",
    },
    {
      id: "img-side-count-shapes",
      kind: "inline_svg",
      src: SIDE_COUNT_SHAPES_SVG,
      alt: "Two shapes, each with a red start dot on one corner. The orange shape looks like the letter L and has its six sides numbered 1 to 6. The green shape is a tilted four-sided shape with no numbers.",
    },
    {
      id: "img-shapes-by-side-count",
      kind: "inline_svg",
      src: SHAPES_BY_SIDE_COUNT_SVG,
      alt: "Four lopsided shapes in a row, each with its number of sides printed underneath: a red triangle with 3, a teal four-sided shape with 4, an orange pentagon with 5 and a purple hexagon with 6.",
    },
    {
      id: "img-lopsided-hexagon",
      kind: "inline_svg",
      src: LOPSIDED_HEXAGON_SVG,
      alt: "One yellow shape with six straight sides of different lengths — a lopsided hexagon.",
    },
    {
      id: "img-cube-faces",
      kind: "inline_svg",
      src: CUBE_FACES_SVG,
      alt: "A blue three-dimensional cube with an arrow pointing to its six flat square faces laid out flat.",
    },
    {
      id: "img-cube-vs-flat",
      kind: "inline_svg",
      src: CUBE_VS_FLAT_SVG,
      alt: "Three labeled shapes: A is a flat green shape, B is a blue three-dimensional box shape, and C is a flat coral shape.",
    },
    {
      id: "img-pick-five-angles",
      kind: "inline_svg",
      src: PICK_FIVE_ANGLES_SVG,
      alt: "Four closed straight-sided shapes labeled A through D in blue, gold, green, and pink.",
    },
    {
      id: "img-ruler-bookmark-6",
      kind: "inline_svg",
      src: RULER_BOOKMARK_6_SVG,
      alt: "A brown wooden bookmark lying above a centimetre ruler numbered 0 to 12; the bookmark starts at 0 and ends at 6.",
    },
    {
      id: "img-ruler-place-cards",
      kind: "inline_svg",
      src: RULER_PLACE_CARDS_SVG,
      alt: "Four picture cards showing ruler placements against a strip: 0 mark at left end, 1 cm mark at left end, straight edge flat along strip, and slanted across the strip.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "math-2-inst-01",
      title: "The make-a-ten trick",
      skillId: "ccss-math.2.OA.B.2",
      type: "narration",
      phase: "instruction",
      prompt:
        "Making a ten is a helpful strategy for adding. For 9 + 6, look at the ten frame with 9 — it has exactly one empty space. Slide 1 counter over from the 6 to fill it. Now you have a full ten and 5 left over: 10 + 5 = 15. So 9 + 6 = 15, without having to count on one by one.",
      difficulty: "intro",
      assetRefs: ["img-make-ten-9-plus-6"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Watch. One counter slides over. Ten is full. Ten and five: fifteen.",
            responseMode: "pointing",
            supports: ["animated counter slide", "single-word count-along"],
          },
          NON_VERBAL: reviewed(nvWatch(
            "9 + 6: move 1 counter to fill the ten. 10 + 5 = 15, so 9 + 6 = 15.",
            "A worked example of making a ten to add 9 + 6. No response is scored.",
          )),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay out a real ten frame with nine counters and a cup of six counters; guide the learner's hand to move one counter into the empty space, then sweep the full frame together.",
            responseMode: "manipulation",
            supports: ["physical ten-frame kit", "facilitator co-engagement script"],
          },
        },
      },
    },
    {
      id: "math-2-inst-02",
      title: "Hundreds, tens, and ones",
      skillId: "ccss-math.2.NBT.A.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Numbers up to 1000 are built from three kinds of blocks. Each big flat square is one HUNDRED, each rod is one TEN, each small cube is ONE. Count these blocks with me: 100, 200... then 210, 220, 230, 240... then 241, 242, up to 247. These blocks show 247 — that is 2 hundreds, 4 tens, and 7 ones.",
      difficulty: "intro",
      assetRefs: ["img-blocks-247"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Look. Flats are hundreds: one hundred, two hundred. Rods are tens. Cubes are ones. All together: two hundred forty-seven.",
            responseMode: "pointing",
            supports: ["one block type highlights at a time", "number word spoken and printed"],
          },
          NON_VERBAL: reviewed(nvWatch(
            "2 flats: 100, 200. 4 rods: 210 to 240. 7 cubes: 241 to 247. That makes 247.",
            "A worked example showing 247 as 2 hundreds, 4 tens and 7 ones. No response is scored.",
          )),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hand the learner a hundred flat, a ten rod, and a ones cube one at a time to hold and stack; guide them to place each block on its matching mat while the screen names it.",
            responseMode: "manipulation",
            supports: ["physical base-ten block kit", "sorting mats with raised outlines"],
          },
        },
      },
    },
    // ── instruction added in 2.1.0 (K12-7, agent-authored) ──
    {
      id: "math-2-addsub-inst-01",
      title: "Add two-digit numbers: tens, then ones",
      skillId: "ccss-math.2.NBT.B.5",
      type: "narration",
      phase: "instruction",
      prompt:
        "You already know that numbers are built from tens and ones, and you know your facts to 20. Put those two ideas together to add bigger numbers! To add 26 + 17, I add the tens first: 20 + 10 = 30. Then I add the ones: 6 + 7 = 13. I check the ones — 13 is more than 9, so it holds a ten of its own: 13 is 1 ten and 3 ones. Last, I join the parts: 30 + 13 = 43. So 26 + 17 = 43. Jotting each step down keeps every ten and every one in its place.",
      difficulty: "intro",
      assetRefs: ["img-jotting-26-plus-17"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "26 plus 17. Tens: twenty and ten make thirty. Ones: six and seven make thirteen. Thirty and thirteen: forty-three.",
            responseMode: "pointing",
            supports: ["one jotting line highlights at a time", "numbers spoken and printed"],
          },
          NON_VERBAL: reviewed(nvWatch(
            "26 + 17. Tens: 20 + 10 = 30. Ones: 6 + 7 = 13. Then 30 + 13 = 43.",
            "A worked example of adding the tens, then the ones, for 26 + 17. No response is scored.",
          )),
        },
      },
    },
    {
      id: "math-2-addsub-inst-02",
      title: "Subtract by trading a ten for ten ones",
      skillId: "ccss-math.2.NBT.B.5",
      type: "narration",
      phase: "instruction",
      prompt:
        "Sometimes there are not enough ones to take away. Watch how a trade fixes that. To find 52 − 17, I look at the ones first: 52 has only 2 ones, and I need to take away 7. So I trade 1 rod of ten for 10 ones cubes. Now 52 is 4 tens and 12 ones — the same amount, just in different blocks. Take away 7 ones: 12 − 7 = 5 ones. Take away 1 ten: 4 tens − 1 ten = 3 tens. 3 tens and 5 ones is 35. So 52 − 17 = 35.",
      difficulty: "intro",
      assetRefs: ["img-trade-52-minus-17"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "52 take away 17. Not enough ones. Trade one rod for ten cubes: four rods, twelve cubes. Take seven cubes: five left. Take one rod: three left. Thirty-five.",
            responseMode: "pointing",
            supports: ["slowed trade animation", "one step highlighted at a time"],
          },
          NON_VERBAL: reviewed(nvWatch(
            "52 − 17. Trade 1 ten for 10 ones: 4 tens, 12 ones. Take away 7 ones and 1 ten: 35.",
            "A worked example of trading a ten to subtract 52 − 17. No response is scored.",
          )),
        },
      },
    },
    {
      id: "math-2-meas-inst-01",
      title: "Measure with a ruler: start at zero",
      skillId: "ccss-math.2.MD.A.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "A ruler tells us how long something is. Watch how I measure this eraser. First I line up one end of the eraser with the 0 mark — 0 is where measuring starts. Then I look at the other end and read the number at that mark: 5. Last, I say the unit, because this ruler is marked in centimetres. The eraser is 5 centimetres long.",
      difficulty: "intro",
      assetRefs: ["img-ruler-eraser-5"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Start at zero. Look at the other end. Read the number: five. Then the unit: five centimetres.",
            responseMode: "pointing",
            supports: ["the two ends of the eraser flash on the ruler", "number and unit spoken and printed"],
          },
          NON_VERBAL: reviewed(nvWatch(
            "The eraser starts at 0 and ends at 5. It is 5 centimetres long.",
            "A worked example of measuring from the 0 mark. No response is scored.",
          )),
        },
      },
    },
    {
      id: "math-2-meas-inst-02",
      title: "When the end falls between two marks",
      skillId: "ccss-math.2.MD.A.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Real things do not always stop exactly on a mark. This leaf starts at 0, but its tip lands between the 6 mark and the 7 mark. I check which mark the tip is closer to: it is almost touching the 7 and far from the 6. So I measure to the nearest centimetre and say the leaf is about 7 centimetres long.",
      difficulty: "intro",
      assetRefs: ["img-ruler-leaf-near-7"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The tip is between 6 and 7. It is closer to 7. About seven centimetres.",
            responseMode: "pointing",
            supports: ["the two nearby marks flash in turn", "number and unit spoken and printed"],
          },
          NON_VERBAL: reviewed(nvWatch(
            "The leaf tip is between 6 and 7, closer to 7. It is about 7 centimetres long.",
            "A worked example of measuring to the nearest centimetre. No response is scored.",
          )),
        },
      },
    },
    // Promoted from the nova draft supplement (was draft-math-2-geo-inst-01); see the review notes
    // for the fix made on promotion. The independent red-team pass gave it its own picture: the
    // draft showed img-shape-set, the picture the independent item math-2-ind-03 asks about.
    {
      id: "math-2-geo-inst-01",
      title: "Shapes are named by sides and angles",
      skillId: "ccss-math.2.G.A.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Mathematicians name a shape by its attributes — how many straight sides and how many angles (corners) it has — never by its color or size. A triangle has 3 sides and 3 angles. A quadrilateral has 4 sides and 4 angles; a square is a special quadrilateral. A pentagon has 5 sides and a hexagon has 6. Watch: I trace the orange shape and count its sides — one, two, three, four, five. Five sides means it is a pentagon, even if it is tiny, huge, or turned upside down.",
      difficulty: "intro",
      assetRefs: ["img-shapes-by-side-count"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Count the sides. Three sides: triangle. Four sides: quadrilateral. Five sides: pentagon. Six sides: hexagon.",
            responseMode: "pointing",
            supports: ["each side flashes as it is counted", "shape name spoken on touch"],
          },
          NON_VERBAL: reviewed(nvWatch(
            "Count the sides of the orange shape: 1, 2, 3, 4, 5. Five sides make a pentagon.",
            "A worked example of naming a shape by counting its sides. No response is scored.",
          )),
        },
      },
    },
    {
      id: "math-2-geo-inst-02",
      title: "A cube is a solid shape with six square faces",
      skillId: "ccss-math.2.G.A.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Flat shapes sit on a page. A cube is a solid 3D shape, like a wooden block. Every flat outside part of a cube is called a face. A cube has 6 flat faces, and every face is a square of the same size: 1 on top, 1 on the bottom, and 4 around the sides — 6 equal square faces in all.",
      difficulty: "intro",
      assetRefs: ["img-cube-faces"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "A cube is a solid shape. Count the square faces: one, two, three, four, five, six.",
            responseMode: "pointing",
            supports: ["each square face highlights in order", "face label spoken on touch"],
          },
          NON_VERBAL: reviewed(nvWatch(
            "A cube has 6 square faces: 1 on top, 1 on the bottom, 4 around the sides.",
            "A worked example counting the 6 square faces of a cube. No response is scored.",
          )),
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "math-2-guided-01",
      title: "Make a ten together: 8 + 7",
      skillId: "ccss-math.2.OA.B.2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's make a ten together for 8 + 7. The 8 needs 2 more to become 10, so take 2 from the 7. Now it is 10 + 5. What is 8 + 7?",
      difficulty: "intro",
      choices: [
        { id: "c14", label: "14", correct: false },
        { id: "c15", label: "15", correct: true },
        { id: "c16", label: "16", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "8 plus 7. Make ten first. Tap the answer.",
            responseMode: "pointing",
            supports: ["ten-frame hint on request", "number choices also tappable"],
          },
        },
      },
    },
    {
      id: "math-2-guided-02",
      title: "Count the blocks together",
      skillId: "ccss-math.2.NBT.A.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Count these base-ten blocks with me: two flats — 100, 200; four rods — 210, 220, 230, 240; seven cubes — 241 up to 247. Which number do the blocks show?",
      difficulty: "core",
      assetRefs: ["img-blocks-247"],
      choices: [
        { id: "c247", label: "247", correct: true },
        { id: "c427", label: "427", correct: false },
        { id: "c13", label: "13", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: reviewed(nvChoose(
            "2 flats, 4 rods, 7 cubes. Count hundreds, tens and ones. What number is it?",
            [correct("c247", "247"), distractor("c427", "427")],
            NV_NOTE.placeValue,
          )),
        },
      },
    },
    {
      id: "math-2-guided-03",
      title: "Measure the pencil together",
      skillId: "ccss-math.2.MD.A.1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's measure together. Line up the pencil with the ruler: it starts exactly at 0 and its tip ends at the 11 mark. Tap the pencil's length.",
      difficulty: "core",
      assetRefs: ["img-ruler-pencil-11"],
      choices: [
        { id: "c11", label: "11 centimetres", correct: true },
        { id: "c10", label: "10 centimetres", correct: false },
        { id: "c12", label: "12 centimetres", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: reviewed(nvChoose(
            "The pencil starts at 0. Its tip ends at the 11 mark. How long is the pencil?",
            [distractor("c12", "12 centimetres"), correct("c11", "11 centimetres")],
            NV_NOTE.ruler,
          )),
        },
      },
    },
    // ── guided practice added in 2.1.0 (K12-7, agent-authored) ──
    {
      id: "math-2-facts-guided-01",
      title: "Fill the ten frame: 7 + 5",
      skillId: "ccss-math.2.OA.B.2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's make a ten together for 7 + 5. The ten frame with 7 has 3 empty spaces. Move 3 counters over from the 5 to fill them. Now one frame is a full ten, and some counters are left over in the other frame. What is 7 + 5?",
      difficulty: "intro",
      assetRefs: ["img-ten-frames-7-plus-5"],
      choices: [
        { id: "c11", label: "11", correct: false },
        { id: "c12", label: "12", correct: true },
        { id: "c15", label: "15", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "7 plus 5. Fill the ten: move three over. Ten and the ones left. Tap the answer.",
            responseMode: "pointing",
            supports: ["counters slide when touched", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "7 + 5. Move 3 counters to make a full ten. What is 7 + 5?",
            [distractor("c15", "15"), correct("c12", "12")],
            NV_NOTE.makeTen,
          )),
        },
      },
    },
    {
      id: "math-2-pv-guided-01",
      title: "A zero holds the tens place",
      skillId: "ccss-math.2.NBT.A.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's read these blocks together. Three flats: 100, 200, 300. Look closely — there are NO rods, so the tens place gets a 0 to hold its spot. Now you count the cubes. Which number do the blocks show?",
      difficulty: "core",
      assetRefs: ["img-blocks-305"],
      choices: [
        { id: "c35", label: "35", correct: false },
        { id: "c350", label: "350", correct: false },
        { id: "c305", label: "305", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Three flats: three hundred. No rods: zero tens. Count the cubes. Tap the number.",
            responseMode: "pointing",
            supports: ["empty tens space outlined on screen", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "3 flats, no rods, 5 cubes. No rods means 0 tens. What number is it?",
            [distractor("c35", "35"), correct("c305", "305")],
            NV_NOTE.placeValue,
          )),
        },
      },
    },
    {
      id: "math-2-addsub-guided-01",
      title: "Add together: 45 + 28",
      skillId: "ccss-math.2.NBT.B.5",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's add 45 + 28 together. Tens first: 4 tens and 2 tens make 6 tens — that is 60. Now the ones: 5 + 8 = 13. Thirteen ones is 1 ten and 3 ones, so one more ten joins the 60. What is 45 + 28?",
      difficulty: "intro",
      assetRefs: ["img-regroup-45-plus-28"],
      choices: [
        { id: "c63", label: "63", correct: false },
        { id: "c73", label: "73", correct: true },
        { id: "c613", label: "613", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "45 plus 28. Tens make sixty. Ones make thirteen. Sixty and thirteen. Tap the answer.",
            responseMode: "pointing",
            supports: ["one step highlighted at a time", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "45 + 28. Tens: 60. Ones: 5 + 8 = 13, which is 1 ten and 3 ones. What is 45 + 28?",
            [correct("c73", "73"), distractor("c63", "63")],
            NV_NOTE.addSub,
          )),
        },
      },
    },
    {
      id: "math-2-addsub-guided-02",
      title: "Subtract together: 54 − 26",
      skillId: "ccss-math.2.NBT.B.5",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's subtract 54 − 26 together. Look at the ones: 4 ones is not enough to take away 6, so we trade 1 ten for 10 ones. The picture shows 54 after the trade: 4 tens and 14 ones. Now take away 6 ones and 2 tens. What is 54 − 26?",
      difficulty: "core",
      assetRefs: ["img-trade-54"],
      choices: [
        { id: "c32", label: "32", correct: false },
        { id: "c38", label: "38", correct: false },
        { id: "c28", label: "28", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "54 take away 26. After the trade: four tens, fourteen ones. Take six ones and two tens. Tap the answer.",
            responseMode: "pointing",
            supports: ["one step highlighted at a time", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "54 − 26. After the trade: 4 tens and 14 ones. Take away 6 ones and 2 tens. What is left?",
            [distractor("c32", "32"), correct("c28", "28")],
            NV_NOTE.addSub,
          )),
        },
      },
    },
    {
      id: "math-2-meas-guided-01",
      title: "Measure together: which mark is closer?",
      skillId: "ccss-math.2.MD.A.1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's measure the marker together. Check the start: it is lined up with 0. Now look at the tip — it lands between two marks. Find the mark that is closest to the tip. About how long is the marker?",
      difficulty: "core",
      assetRefs: ["img-ruler-marker-near-8"],
      choices: [
        { id: "c7", label: "About 7 centimetres", correct: false },
        { id: "c8", label: "About 8 centimetres", correct: true },
        { id: "c12", label: "About 12 centimetres", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Starts at zero. The tip is between two marks. Tap the closer length.",
            responseMode: "pointing",
            supports: ["tip position flashes on the ruler", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "The marker starts at 0. Its tip is between two marks. Which mark is closer? About how long?",
            [distractor("c7", "About 7 centimetres"), correct("c8", "About 8 centimetres")],
            NV_NOTE.nearest,
          )),
        },
      },
    },
    // Promoted from the nova draft supplement (was draft-math-2-geo-guided-01). The independent
    // red-team pass gave it its own hexagon picture (yellow, lopsided), because the draft counted
    // the blue hexagon of img-shape-set, which is the answer to the independent item math-2-ind-03.
    {
      id: "math-2-geo-guided-01",
      title: "Count the hexagon together",
      skillId: "ccss-math.2.G.A.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's count together. I'll trace each side of the yellow hexagon while you count: one, two, three, four, five, six. Now count the corners where two sides meet. Which card describes a hexagon?",
      difficulty: "intro",
      assetRefs: ["img-lopsided-hexagon"],
      choices: [
        { id: "six-six", label: "6 sides and 6 angles", correct: true },
        { id: "five-five", label: "5 sides and 5 angles", correct: false },
        { id: "six-four", label: "6 sides and 4 angles", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Count the hexagon's sides with me. Tap the card that matches.",
            responseMode: "pointing",
            supports: ["sides flash one at a time", "cards show side and corner pictures"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "The yellow hexagon has 6 sides. Count the corners where two sides meet. How many angles?",
            [distractor("six-four", "4 angles"), correct("six-six", "6 angles")],
            "Choosing between 6 and 4 angles shows counting the angles of a lopsided hexagon. The side count is given, naming the shape is not asked, and a guess is right one time in two.",
          )),
        },
      },
    },
    {
      id: "math-2-geo-guided-02",
      title: "Count the cube's faces together",
      skillId: "ccss-math.2.G.A.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Look at the unfolded cube. A cube is a solid box shape made of flat square faces. Start with the four square faces in the middle strip and count the rest together. How many square faces does a cube have in all?",
      difficulty: "intro",
      assetRefs: ["img-cube-faces"],
      choices: [
        { id: "six-faces", label: "6 square faces", correct: true },
        { id: "four-faces", label: "4 square faces", correct: false },
        { id: "three-faces", label: "3 square faces", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Count all the flat square faces on the unfolded cube. Tap how many in all.",
            responseMode: "pointing",
            supports: ["two halves highlight together", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "The cube is unfolded. Count the 4 middle faces, then the rest. How many square faces?",
            [correct("six-faces", "6 square faces"), distractor("four-faces", "4 square faces")],
            "Choosing between 6 and 4 faces shows counting every face of a cube, not only the middle strip. A guess is right one time in two.",
          )),
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "math-2-form-01",
      title: "Check: subtract within 20",
      skillId: "ccss-math.2.OA.B.2",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Check — take your time. What is 13 − 6?",
      difficulty: "core",
      choices: [
        { id: "c6", label: "6", correct: false },
        { id: "c7", label: "7", correct: true },
        { id: "c8", label: "8", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "13 take away 6. Tap the answer.",
            responseMode: "pointing",
            supports: ["number choices read aloud on touch", "repeat-prompt button"],
          },
        },
      },
    },
    {
      id: "math-2-form-02",
      title: "Check: what the digit stands for",
      skillId: "ccss-math.2.NBT.A.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "In the number 536, what does the digit 3 stand for?",
      difficulty: "core",
      choices: [
        { id: "ct", label: "3 tens, which is 30", correct: true },
        { id: "co", label: "3 ones, which is 3", correct: false },
        { id: "ch", label: "3 hundreds, which is 300", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "math-2-form-03",
      title: "Check: 9 + 8",
      skillId: "ccss-math.2.OA.B.2",
      type: "voice",
      phase: "formative_check",
      prompt: "At your own pace, say the answer to 9 + 8.",
      expectedAnswer: "17|seventeen",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "9 plus 8. Say the number.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    // ── prerequisite probes added in 2.1.0 (K12-7, agent-authored) ──
    // The graph makes ccss-math.1.OA.A.1 the direct prerequisite of 2.OA.B.2 and
    // ccss-math.1.NBT.B.2 the direct prerequisite of 2.NBT.A.1. Both are grade-1 skills taught in
    // math-1-fall-2026, and the planner only probes a prerequisite that has a formative check in
    // the SAME pack. These four items carry the true grade-1 skill ids and exist only as
    // formative checks here: this pack does not teach those skills.
    {
      id: "math-2-prereq-oa-form-01",
      title: "Ready check: children on the bus",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Ready check. There are 8 children on the bus. At the next stop, 3 more children get on. How many children are on the bus now?",
      difficulty: "core",
      tags: [
        "prerequisite-probe:ccss-math.2.OA.B.2",
        "misconception:c10:count-on-slip-one-too-few",
        "misconception:c5:subtracts-instead-of-adding",
      ],
      choices: [
        { id: "c10", label: "10", correct: false },
        { id: "c11", label: "11", correct: true },
        { id: "c5", label: "5", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "8 children. 3 more get on. Tap how many now.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "8 children are on the bus. 3 more get on. How many children are on the bus now?",
            [distractor("c5", "5"), correct("c11", "11")],
            NV_NOTE.story,
          )),
        },
      },
    },
    {
      id: "math-2-prereq-oa-form-02",
      title: "Ready check: muffins at the bakery",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Ready check. A baker has 12 muffins on a tray. She sells 4 of them. How many muffins are left on the tray?",
      difficulty: "core",
      tags: [
        "prerequisite-probe:ccss-math.2.OA.B.2",
        "misconception:c16:adds-instead-of-subtracting",
        "misconception:c9:counts-back-from-the-start-number",
      ],
      choices: [
        { id: "c16", label: "16", correct: false },
        { id: "c9", label: "9", correct: false },
        { id: "c8", label: "8", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "12 muffins. 4 are sold. Tap how many are left.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "A baker has 12 muffins. She sells 4. How many muffins are left?",
            [correct("c8", "8"), distractor("c16", "16")],
            NV_NOTE.story,
          )),
        },
      },
    },
    {
      id: "math-2-prereq-tens-form-01",
      title: "Ready check: tens and ones",
      skillId: "ccss-math.1.NBT.B.2",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Ready check. Which number has 9 tens and 3 ones?",
      difficulty: "core",
      tags: [
        "prerequisite-probe:ccss-math.2.NBT.A.1",
        "misconception:c39:reverses-tens-and-ones",
        "misconception:c12:adds-tens-and-ones-as-if-all-were-ones",
      ],
      choices: [
        { id: "c39", label: "39", correct: false },
        { id: "c93", label: "93", correct: true },
        { id: "c12", label: "12", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "9 tens. 3 ones. Tap the number.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Which number is 9 tens and 3 ones?",
            [distractor("c39", "39"), correct("c93", "93")],
            NV_NOTE.tensOnes,
          )),
        },
      },
    },
    {
      id: "math-2-prereq-tens-form-02",
      title: "Ready check: how many tens in 56?",
      skillId: "ccss-math.1.NBT.B.2",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Ready check. How many tens are in the number 56?",
      difficulty: "core",
      tags: [
        "prerequisite-probe:ccss-math.2.NBT.A.1",
        "misconception:t6:reads-the-ones-digit-as-the-tens",
        "misconception:t56:treats-the-whole-number-as-tens",
      ],
      choices: [
        { id: "t5", label: "5 tens", correct: true },
        { id: "t6", label: "6 tens", correct: false },
        { id: "t56", label: "56 tens", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The number 56. Tap how many tens.",
            responseMode: "pointing",
            supports: ["each choice read aloud on touch", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Look at the number 56. How many tens does it have?",
            [correct("t5", "5 tens"), distractor("t6", "6 tens")],
            NV_NOTE.tensOnes,
          )),
        },
      },
    },
    // ── formative checks added in 2.1.0 (K12-7, agent-authored); each tag names the
    //    misconception a distractor signals ──
    {
      id: "math-2-facts-form-01",
      title: "Check: 11 − 7 at your own pace",
      skillId: "ccss-math.2.OA.B.2",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Check — take the time you need. What is 11 − 7?",
      difficulty: "core",
      tags: [
        "misconception:c16:subtracts-the-smaller-digit-from-the-larger",
        "misconception:c18:adds-instead-of-subtracting",
      ],
      choices: [
        { id: "c16", label: "16", correct: false },
        { id: "c4", label: "4", correct: true },
        { id: "c18", label: "18", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "11 take away 7. Tap the answer.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Find 11 − 7. Take the time you need.",
            [distractor("c18", "18"), correct("c4", "4")],
            NV_NOTE.fact,
          )),
        },
      },
    },
    {
      id: "math-2-pv-form-01",
      title: "Check: a number with no tens",
      skillId: "ccss-math.2.NBT.A.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Check. Which number has 6 hundreds, 0 tens and 3 ones?",
      difficulty: "core",
      tags: [
        "misconception:c63:leaves-out-the-zero-that-holds-the-tens-place",
        "misconception:c630:puts-the-zero-in-the-ones-place",
      ],
      choices: [
        { id: "c63", label: "63", correct: false },
        { id: "c630", label: "630", correct: false },
        { id: "c603", label: "603", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "6 hundreds. 0 tens. 3 ones. Tap the number.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Which number is 6 hundreds, 0 tens and 3 ones?",
            [correct("c603", "603"), distractor("c63", "63")],
            NV_NOTE.placeValue,
          )),
        },
      },
    },
    {
      id: "math-2-addsub-form-01",
      title: "Check: 28 + 34",
      skillId: "ccss-math.2.NBT.B.5",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Check — work at your own pace. What is 28 + 34?",
      difficulty: "core",
      tags: [
        "misconception:c52:drops-the-new-ten-made-from-the-ones",
        "misconception:c512:writes-the-tens-total-and-the-ones-total-side-by-side",
      ],
      choices: [
        { id: "c52", label: "52", correct: false },
        { id: "c62", label: "62", correct: true },
        { id: "c512", label: "512", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "28 plus 34. Tap the answer.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Find 28 + 34. Work at your own pace.",
            [distractor("c52", "52"), correct("c62", "62")],
            NV_NOTE.addSub,
          )),
        },
      },
    },
    {
      id: "math-2-addsub-form-02",
      title: "Check: 64 − 27",
      skillId: "ccss-math.2.NBT.B.5",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Check — work at your own pace. What is 64 − 27?",
      difficulty: "core",
      tags: [
        "misconception:c43:subtracts-the-smaller-digit-from-the-larger",
        "misconception:c47:trades-for-ones-but-keeps-all-the-tens",
      ],
      choices: [
        { id: "c43", label: "43", correct: false },
        { id: "c47", label: "47", correct: false },
        { id: "c37", label: "37", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "64 take away 27. Tap the answer.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Find 64 − 27. Work at your own pace.",
            [correct("c37", "37"), distractor("c43", "43")],
            NV_NOTE.addSub,
          )),
        },
      },
    },
    {
      id: "math-2-meas-form-01",
      title: "Check: how long is the feather?",
      skillId: "ccss-math.2.MD.A.1",
      type: "tap",
      phase: "formative_check",
      prompt: "Check. The feather is lined up with 0 on a centimetre ruler. How long is the feather?",
      difficulty: "core",
      assetRefs: ["img-ruler-feather-7"],
      tags: [
        "misconception:c8cm:counts-the-marks-instead-of-the-spaces",
        "misconception:c7in:names-inches-on-a-centimetre-ruler",
      ],
      choices: [
        { id: "c8cm", label: "8 centimetres", correct: false },
        { id: "c7cm", label: "7 centimetres", correct: true },
        { id: "c7in", label: "7 inches", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at the feather and the ruler. Tap how long the feather is.",
            responseMode: "pointing",
            supports: ["length cards read aloud on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "The feather starts at 0 on a centimetre ruler. How long is the feather?",
            [distractor("c8cm", "8 centimetres"), correct("c7cm", "7 centimetres")],
            NV_NOTE.ruler,
          )),
        },
      },
    },
    {
      id: "math-2-geo-form-01",
      title: "Check: name the house-shaped figure",
      skillId: "ccss-math.2.G.A.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Check. Count the sides of this purple shape. What is it called?",
      difficulty: "core",
      assetRefs: ["img-house-pentagon"],
      tags: [
        "misconception:tri:names-the-shape-by-its-pointed-top",
        "misconception:hex:mixes-up-the-five-sided-and-six-sided-names",
      ],
      choices: [
        { id: "tri", label: "A triangle", correct: false },
        { id: "pent", label: "A pentagon", correct: true },
        { id: "hex", label: "A hexagon", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Count the sides. Tap the name of the shape.",
            responseMode: "pointing",
            supports: ["sides mark silently when touched", "shape names spoken on touch"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Count the sides of the purple shape. What is its name?",
            [correct("pent", "A pentagon"), distractor("hex", "A hexagon")],
            NV_NOTE.shapeName,
          )),
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "math-2-reteach-01",
      title: "Reteach: trade ten ones for a rod",
      skillId: "ccss-math.2.NBT.B.5",
      type: "narration",
      phase: "reteach",
      prompt:
        "When ones pile up past 9, we trade! Let's add 38 + 25 slowly with blocks. Join the ones first: 8 + 5 = 13 ones. Thirteen ones is too many for the ones place, so trade 10 of them for one new rod. Now count the rods: 3 + 2 + 1 traded = 6 rods, with 3 ones left over. So 38 + 25 = 63. Trading is all regrouping means.",
      difficulty: "intro",
      assetRefs: ["img-regroup-38-plus-25"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Join the ones: thirteen. Trade ten for a rod. Six rods, three ones: sixty-three.",
            responseMode: "pointing",
            supports: ["slowed trade animation", "one step highlighted at a time"],
          },
          NON_VERBAL: reviewed(nvWatch(
            "38 + 25. 8 + 5 = 13 ones. Trade 10 ones for a rod: 6 rods and 3 ones. 63.",
            "A worked example of trading 10 ones for a ten to add 38 + 25. No response is scored.",
          )),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner ten loose cubes and one ten rod; guide them to sweep the ten cubes into your hand and receive the rod in trade, repeating the swap until the learner reaches for the rod on their own.",
            responseMode: "manipulation",
            supports: ["physical trade-up kit", "repeated exchange routine with observation checklist"],
          },
        },
      },
    },
    {
      id: "math-2-reteach-02",
      title: "Reteach: when the object does not start at 0",
      skillId: "ccss-math.2.MD.A.1",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Careful — this crayon does NOT start at 0! It starts at the 2 mark and ends at the 9 mark. Length is the number of spaces it covers, so count up from 2 to 9: that is 7 spaces. How long is the crayon?",
      difficulty: "core",
      assetRefs: ["img-ruler-crayon-2-to-9"],
      choices: [
        { id: "c7", label: "7 centimetres", correct: true },
        { id: "c9", label: "9 centimetres", correct: false },
        { id: "c2", label: "2 centimetres", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: reviewed(nvChoose(
            "The crayon starts at 2 and ends at 9. Count the spaces it covers. How long is it?",
            [distractor("c9", "9 centimetres"), correct("c7", "7 centimetres")],
            "Choosing between 7 and 9 centimetres shows counting the spaces when a thing does not start at 0; 9 is the end mark. A guess is right one time in two.",
          )),
        },
      },
    },
    // ── reteach added in 2.1.0 (K12-7, agent-authored): a different representation, ending
    //    with the learner trying one step ──
    {
      id: "math-2-facts-reteach-01",
      title: "Reteach: hop through ten on a number line",
      skillId: "ccss-math.2.OA.B.2",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Let's try it another way, one hop at a time on a number line. For 8 + 6, start at 8. First hop to the friendly number 10 — that uses 2 of the 6. There are 4 left, so hop 4 more: 10 and 4 lands on 14. So 8 + 6 = 14. Now you try the first hop for 9 + 4. Start at 9. How many do you hop to land on 10?",
      difficulty: "intro",
      assetRefs: ["img-number-line-8-plus-6"],
      choices: [
        { id: "c4", label: "4", correct: false },
        { id: "c1", label: "1", correct: true },
        { id: "c10", label: "10", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Start at 8. Hop 2 to ten. Hop 4 more: fourteen. Now start at 9. Tap how many you hop to reach ten.",
            responseMode: "pointing",
            supports: ["each hop lights up in turn", "numbers spoken and printed"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "The line shows 8 + 6 = 14. Now 9 + 4: how far is it from 9 to 10?",
            [correct("c1", "1"), distractor("c4", "4")],
            "Choosing between 1 and 4 shows the first hop to 10 when making a ten for 9 + 4; 4 is hopping the whole number at once. The rest of the fact is not asked, and a guess is right one time in two.",
          )),
        },
      },
    },
    {
      id: "math-2-pv-reteach-01",
      title: "Reteach: every block has its own box",
      skillId: "ccss-math.2.NBT.A.1",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Let's slow down and build on what you already know about tens and ones. Ten ones snap into 1 ten. In the same way, ten tens snap into 1 hundred flat. This chart has a box for each kind of block. The number 134 puts 1 flat in the hundreds box, 3 rods in the tens box and 4 cubes in the ones box — each digit tells how many blocks go in its box. Now you try with a new number, 215. Which box gets exactly 1 block?",
      difficulty: "intro",
      assetRefs: ["img-place-value-chart-134"],
      choices: [
        { id: "box-hundreds", label: "The hundreds box", correct: false },
        { id: "box-tens", label: "The tens box", correct: true },
        { id: "box-ones", label: "The ones box", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "In 134: one flat, three rods, four cubes, each in its box. New number: 215. Tap the box that gets one block.",
            responseMode: "pointing",
            supports: ["one chart column highlights at a time", "box names spoken on touch"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "134 has 1 flat, 3 rods and 4 cubes. For 215, which box gets exactly 1 block?",
            [distractor("box-hundreds", "The hundreds box"), correct("box-tens", "The tens box")],
            "Choosing between the tens box and the hundreds box shows reading the place of the 1 in 215; the wrong box copies the 134 example. A guess is right one time in two.",
          )),
        },
      },
    },
    {
      id: "math-2-addsub-reteach-01",
      title: "Reteach: count up to subtract",
      skillId: "ccss-math.2.NBT.B.5",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "If trading feels tricky, here is another way to subtract: count up on a number line. For 43 − 18, start at 18 and hop up to 43. Hop 2 to reach 20. Hop 20 more to reach 40. Hop 3 more to reach 43. Now add the hops: 2 + 20 + 3 = 25. So 43 − 18 = 25. Now you try the first hop for 61 − 27. Start at 27. How many do you hop to reach the next ten, 30?",
      difficulty: "intro",
      assetRefs: ["img-count-up-18-to-43"],
      choices: [
        { id: "c7", label: "7", correct: false },
        { id: "c30", label: "30", correct: false },
        { id: "c3", label: "3", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "43 take away 18. Hop up from 18: two, twenty, three. That makes twenty-five. Now start at 27. Tap how many you hop to reach 30.",
            responseMode: "pointing",
            supports: ["each hop lights up in turn", "numbers spoken and printed"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "The line shows 43 − 18 by counting up. Now 61 − 27: how far is it from 27 to 30?",
            [distractor("c7", "7"), correct("c3", "3")],
            "Choosing between 3 and 7 shows the first count-up hop from 27 to the next ten; 7 is the ones digit of 27. The rest of 61 − 27 is not asked, and a guess is right one time in two.",
          )),
        },
      },
    },
    {
      id: "math-2-meas-reteach-01",
      title: "Reteach: cubes show what the ruler counts",
      skillId: "ccss-math.2.MD.A.1",
      type: "tap",
      phase: "reteach",
      prompt:
        "Let's see what the numbers on a ruler really count. Centimetre cubes are laid along this paper clip, end to end with no gaps. Each cube covers exactly one space on the ruler underneath. The ruler's numbers count the SPACES, just like the cubes — that is why we start at 0, before the first space. Now you try: count the cubes. How long is the paper clip?",
      difficulty: "intro",
      assetRefs: ["img-ruler-cubes-paper-clip-4"],
      choices: [
        { id: "c5", label: "5 centimetres", correct: false },
        { id: "c4", label: "4 centimetres", correct: true },
        { id: "c3", label: "3 centimetres", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Cubes sit along the paper clip. Each cube is one space. Count the cubes. Tap how long.",
            responseMode: "pointing",
            supports: ["cubes mark silently when touched", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Each cube covers one space on the ruler. Count the cubes. How long is the paper clip?",
            [correct("c4", "4 centimetres"), distractor("c5", "5 centimetres")],
            NV_NOTE.ruler,
          )),
        },
      },
    },
    {
      id: "math-2-geo-reteach-01",
      title: "Reteach: walk around the shape",
      skillId: "ccss-math.2.G.A.1",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Let's count sides a slower way. Put a finger on the red dot of the orange shape. Walk along one straight side to the next corner and say one. Keep going, corner to corner, until you are back at the dot: one, two, three, four, five, six. This shape looks like the letter L, but we do not name a shape by its look. Six sides means it is a hexagon. Now you try with the green shape: start at its red dot and walk all the way around. Which card fits the green shape?",
      difficulty: "intro",
      assetRefs: ["img-side-count-shapes"],
      choices: [
        { id: "three-sides", label: "3 sides, so it is a triangle", correct: false },
        { id: "four-sides", label: "4 sides, so it is a quadrilateral", correct: true },
        { id: "five-sides", label: "5 sides, so it is a pentagon", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Start at the dot. Walk around the green shape. Count each side. Tap the card that fits.",
            responseMode: "pointing",
            supports: ["each side lights up as a finger passes it", "cards read aloud on touch"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Start at the red dot on the green shape. Count each side as you go around. Which card fits?",
            [distractor("five-sides", "5 sides: pentagon"), correct("four-sides", "4 sides: quadrilateral")],
            NV_NOTE.shapeName,
          )),
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "math-2-ind-01",
      title: "Add with regrouping: 47 + 36",
      skillId: "ccss-math.2.NBT.B.5",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Solve on your own. What is 47 + 36?",
      difficulty: "core",
      choices: [
        { id: "c83", label: "83", correct: true },
        { id: "c73", label: "73", correct: false },
        { id: "c84", label: "84", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "math-2-ind-02",
      title: "Subtract with regrouping: 62 − 28",
      skillId: "ccss-math.2.NBT.B.5",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Watch the ones place carefully. What is 62 − 28?",
      difficulty: "stretch",
      choices: [
        { id: "c34", label: "34", correct: true },
        { id: "c46", label: "46", correct: false },
        { id: "c44", label: "44", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "math-2-ind-03",
      title: "Find the six-sided shape",
      skillId: "ccss-math.2.G.A.1",
      type: "tap",
      phase: "independent_practice",
      prompt: "Shapes are named by their attributes. Count the sides. Tap the shape with exactly six sides.",
      difficulty: "core",
      assetRefs: ["img-shape-set"],
      choices: [
        { id: "hex", label: "The hexagon", correct: true },
        { id: "pent", label: "The pentagon", correct: false },
        { id: "sq", label: "The square", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Count sides. Tap the six-sided shape.",
            responseMode: "pointing",
            supports: ["sides flash one at a time on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Count the sides of each shape. Which shape has exactly 6 sides?",
            [distractor("pent", "The pentagon"), correct("hex", "The hexagon")],
            NV_NOTE.shapeName,
          )),
        },
      },
    },
    {
      id: "math-2-ind-04",
      title: "Match expanded form to the number",
      skillId: "ccss-math.2.NBT.A.1",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Drag each expanded form to the number it builds: match 600 + 20 + 5, 400 + 8, and 900 + 10 to their numbers.",
      difficulty: "stretch",
      choices: [
        { id: "e625", label: "600 + 20 + 5", value: "zone-625" },
        { id: "e408", label: "400 + 8", value: "zone-408" },
        { id: "e910", label: "900 + 10", value: "zone-910" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: rechecked(nvTap(
            "Which number does 400 + 8 make?",
            [correct("e408", "408"), distractor("n48", "48")],
            "Choosing 408 over 48 shows that 400 + 8 keeps a 0 in the tens place; 48 drops it. Matching the 625 and 910 cards and placing cards are not asked, and a guess is right one time in two.",
          )),
        },
      },
    },
    {
      id: "math-2-ind-05",
      title: "Fact practice: 14 − 9",
      skillId: "ccss-math.2.OA.B.2",
      type: "voice",
      phase: "independent_practice",
      prompt: "Your turn, at your own pace: say the answer to 14 − 9.",
      expectedAnswer: "5|five",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "14 take away 9. Say the number.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    // ── independent practice added in 2.1.0 (K12-7, agent-authored) ──
    {
      id: "math-2-facts-ind-01",
      title: "On your own: 9 + 9",
      skillId: "ccss-math.2.OA.B.2",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "On your own, at your own pace: what is 9 + 9?",
      difficulty: "core",
      choices: [
        { id: "c17", label: "17", correct: false },
        { id: "c18", label: "18", correct: true },
        { id: "c19", label: "19", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "9 plus 9. Tap the answer.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Find 9 + 9. Take your time.",
            [correct("c18", "18"), distractor("c17", "17")],
            NV_NOTE.fact,
          )),
        },
      },
    },
    {
      id: "math-2-facts-ind-02",
      title: "On your own: two ten frames",
      skillId: "ccss-math.2.OA.B.2",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "On your own: the ten frames show 8 and 5. Picture making a ten in your head. How many counters are there in all?",
      difficulty: "core",
      assetRefs: ["img-ten-frames-8-plus-5"],
      choices: [
        { id: "c15", label: "15", correct: false },
        { id: "c12", label: "12", correct: false },
        { id: "c13", label: "13", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ten frames: 8 and 5. Tap how many in all.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "The ten frames show 8 and 5. Make a ten in your head. How many in all?",
            [distractor("c15", "15"), correct("c13", "13")],
            NV_NOTE.makeTen,
          )),
        },
      },
    },
    {
      id: "math-2-pv-ind-01",
      title: "On your own: read the blocks",
      skillId: "ccss-math.2.NBT.A.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "On your own. Look at the flats, the rods and the cubes — check every place. Which number do these blocks show?",
      difficulty: "core",
      assetRefs: ["img-blocks-420"],
      choices: [
        { id: "c42", label: "42", correct: false },
        { id: "c420", label: "420", correct: true },
        { id: "c402", label: "402", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at the blocks. Check every place. Tap the number.",
            responseMode: "pointing",
            supports: ["blocks mark silently when touched", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Count the flats, rods and cubes. Check every place. What number is it?",
            [correct("c420", "420"), distractor("c42", "42")],
            NV_NOTE.placeValue,
          )),
        },
      },
    },
    {
      id: "math-2-addsub-ind-01",
      title: "On your own: 48 + 26",
      skillId: "ccss-math.2.NBT.B.5",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Your turn — at your own pace. What is 48 + 26?",
      difficulty: "core",
      choices: [
        { id: "c64", label: "64", correct: false },
        { id: "c74", label: "74", correct: true },
        { id: "c84", label: "84", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "48 plus 26. Tap the answer.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Find 48 + 26. Take your time.",
            [distractor("c64", "64"), correct("c74", "74")],
            NV_NOTE.addSub,
          )),
        },
      },
    },
    {
      id: "math-2-addsub-ind-02",
      title: "On your own: 83 − 45",
      skillId: "ccss-math.2.NBT.B.5",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Your turn — at your own pace. The blocks show 83. What is 83 − 45?",
      difficulty: "stretch",
      assetRefs: ["img-blocks-83"],
      choices: [
        { id: "c42", label: "42", correct: false },
        { id: "c38", label: "38", correct: true },
        { id: "c48", label: "48", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "83 take away 45. Tap the answer.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "The blocks show 83. Take away 45. What is left?",
            [correct("c38", "38"), distractor("c42", "42")],
            NV_NOTE.addSub,
          )),
        },
      },
    },
    {
      id: "math-2-meas-ind-01",
      title: "On your own: measure the comb",
      skillId: "ccss-math.2.MD.A.1",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "On your own. The comb starts at 0, and its end lands between two marks. Use the ruler in the picture to measure it to the nearest centimetre. About how long is the comb?",
      difficulty: "core",
      assetRefs: ["img-ruler-comb-near-10"],
      choices: [
        { id: "c9", label: "About 9 centimetres", correct: false },
        { id: "c11", label: "About 11 centimetres", correct: false },
        { id: "c10", label: "About 10 centimetres", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Starts at zero. Ends between two marks. Tap the nearest length.",
            responseMode: "pointing",
            supports: ["length cards read aloud on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "The comb starts at 0 and ends between two marks. About how long is it, to the nearest centimetre?",
            [distractor("c9", "About 9 centimetres"), correct("c10", "About 10 centimetres")],
            NV_NOTE.nearest,
          )),
        },
      },
    },
    {
      id: "math-2-meas-ind-02",
      title: "On your own: measure the ribbon",
      skillId: "ccss-math.2.MD.A.1",
      type: "tap",
      phase: "independent_practice",
      prompt: "On your own. Use the centimetre ruler in the picture. How long is the purple ribbon?",
      difficulty: "core",
      assetRefs: ["img-ruler-ribbon-9"],
      choices: [
        { id: "c10cm", label: "10 centimetres", correct: false },
        { id: "c9in", label: "9 inches", correct: false },
        { id: "c9cm", label: "9 centimetres", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at the ribbon and the ruler. Tap how long the ribbon is.",
            responseMode: "pointing",
            supports: ["length cards read aloud on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "The ribbon starts at 0 on a centimetre ruler. How long is the ribbon?",
            [correct("c9cm", "9 centimetres"), distractor("c10cm", "10 centimetres")],
            NV_NOTE.ruler,
          )),
        },
      },
    },
    {
      id: "math-2-geo-ind-02",
      title: "On your own: find the cube",
      skillId: "ccss-math.2.G.A.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Flat shapes sit on a page, and a cube is a solid 3D shape with six equal square faces. Look at shapes A, B, and C. Which shape is a cube?",
      difficulty: "core",
      assetRefs: ["img-cube-vs-flat"],
      choices: [
        { id: "shape-a", label: "Shape A", correct: false },
        { id: "shape-b", label: "Shape B", correct: true },
        { id: "shape-c", label: "Shape C", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Find the solid cube with six square faces. Tap A, B, or C.",
            responseMode: "pointing",
            supports: ["shape cards read aloud on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Which is a solid cube with 6 square faces: Shape A or Shape B?",
            [distractor("shape-a", "Shape A"), correct("shape-b", "Shape B")],
            "Choosing between Shape B (a cube) and Shape A (a flat square) shows telling a solid cube from a flat shape. Shape C is not offered, and a guess is right one time in two.",
          )),
        },
      },
    },
    {
      id: "math-2-geo-ind-03",
      title: "On your own: pick every shape with 5 angles",
      skillId: "ccss-math.2.G.A.1",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Count the angles of each shape. Sort all four shapes into the two bins: 5 angles or Not 5 angles.",
      difficulty: "core",
      assetRefs: ["img-pick-five-angles"],
      choices: [
        { id: "shape-a", label: "Shape A", value: "Not 5 angles" },
        { id: "shape-b", label: "Shape B", value: "5 angles" },
        { id: "shape-c", label: "Shape C", value: "Not 5 angles" },
        { id: "shape-d", label: "Shape D", value: "5 angles" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Count the corners of each shape. Sort into 5 angles or Not 5 angles.",
            responseMode: "manipulation",
            supports: ["corners mark silently when touched", "bin names read aloud"],
          },
          NON_VERBAL: rechecked(nvTap(
            "Count the angles. Which shape has 5 angles: Shape C or Shape D?",
            [distractor("shape-c", "Shape C"), correct("shape-d", "Shape D")],
            "Choosing between Shape D (5 angles, uneven sides) and Shape C (6 angles) shows counting angles. Sorting the cards and Shapes A and B are not asked, and a guess is right one time in two.",
            ["corners can be tapped to mark them, with no spoken count"],
          )),
        },
      },
    },
    {
      id: "math-2-addsub-ind-03",
      title: "On your own: write a jotting for 39 + 25",
      skillId: "ccss-math.2.NBT.B.5",
      type: "draw",
      phase: "independent_practice",
      prompt:
        "Write or draw a jotting to solve 39 + 25. Show how you split or regroup the tens and ones, and show your final sum.",
      difficulty: "core",
      rubric: {
        criteria: [
          {
            id: "solution-path-jotting",
            description: "Shows a valid tens-and-ones or regrouping jotting for 39 + 25",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Jotting is missing, leaves out a place, or drops the regrouped ten.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Shows partial tens-and-ones steps with a minor slip in combining parts.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Shows a clear split or make-a-ten jotting (such as 30 + 20 = 50, 9 + 5 = 14, or 40 + 24).",
              },
            ],
          },
          {
            id: "sum-accuracy",
            description: "Reaches the correct final sum of 64",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Writes a sum other than 64 (such as 54 or 514).",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Reaches 64 after revising the jotting.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Reaches 64 clearly from the jotting on the first try.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "39 plus 25. Draw or write your tens and ones steps and the total.",
            responseMode: "drawing",
            supports: ["tens-and-ones jotting lines on canvas", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nonVerbal({
            prompt: "Show 39 + 25 with rod and cube stamps, then show the total.",
            responseMode: "manipulation",
            responseModes: ["manipulation", "drawing", "pointing", "eye_gaze", "switch_scan"],
            supports: [
              "rod and cube stamps on a tens-and-ones grid, in place of writing",
              "number cards to point to for the total",
              "an adult places each stamp where the learner points or looks",
            ],
            scoring: "observational",
            evidenceClaim: {
              demand: "cued_formulation",
              note: "The learner models 39 + 25 with rod and cube stamps and points to the total; an adult records what was shown against the rubric. The stamps cue a tens-and-ones split, and a written jotting is not asked.",
            },
          })),
        },
      },
    },
    {
      id: "math-2-pv-ind-02",
      title: "On your own: build 504 on the chart",
      skillId: "ccss-math.2.NBT.A.1",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Build 504 on the place-value chart. Drag each group of blocks to Hundreds, Tens, Ones, or Leave in tray.",
      difficulty: "core",
      choices: [
        { id: "five-flats", label: "5 hundred flats (500)", value: "Hundreds" },
        { id: "zero-rods", label: "0 ten-rods (0)", value: "Tens" },
        { id: "four-rods", label: "4 ten-rods (40)", value: "Leave in tray" },
        { id: "four-cubes", label: "4 ones cubes (4)", value: "Ones" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Build 504. Put each block card in Hundreds, Tens, Ones, or Leave in tray.",
            responseMode: "manipulation",
            supports: ["chart column labels read aloud on touch", "snap-to-zone assistance"],
          },
          NON_VERBAL: rechecked(nvTap(
            "To build 504, which rod card goes in Tens?",
            [correct("zero-rods", "0 ten-rods"), distractor("four-rods", "4 ten-rods")],
            "Choosing 0 ten-rods over 4 shows knowing 504 has 0 tens. Building the hundreds and ones and placing the cards are not asked, and a guess is right one time in two.",
            ["the number 504 stays on screen"],
          )),
        },
      },
    },
    {
      id: "math-2-meas-ind-03",
      title: "On your own: place the ruler the right way",
      skillId: "ccss-math.2.MD.A.1",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "You have a centimetre ruler to measure a paper strip. Sort each placement move into Right way to place the ruler or Common mistake to avoid.",
      difficulty: "core",
      assetRefs: ["img-ruler-place-cards"],
      choices: [
        { id: "mark-zero", label: "Line up the 0 mark with the left end of the strip", value: "Right way to place the ruler" },
        { id: "start-one", label: "Line up the 1 cm mark with the left end of the strip", value: "Common mistake to avoid" },
        { id: "edge-flat", label: "Lay the straight edge flat along the strip to the far end", value: "Right way to place the ruler" },
        { id: "slant-ruler", label: "Hold the ruler slanted across the middle of the strip", value: "Common mistake to avoid" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "How do you place a ruler? Sort each card into Right way or Mistake.",
            responseMode: "manipulation",
            supports: ["cards read aloud on touch", "snap-to-zone assistance"],
          },
          NON_VERBAL: rechecked(nvTap(
            "To measure the strip, which is the right way to place the ruler?",
            [correct("mark-zero", "Start at 0"), distractor("start-one", "Start at 1")],
            "Choosing 'start at 0' over 'start at 1' shows where a ruler starts. Sorting the cards and laying the ruler flat rather than slanted are not asked, and a guess is right one time in two.",
            ["each answer card shows its ruler picture"],
          )),
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "math-2-trans-01",
      title: "Measure a bookmark by the book shelf",
      skillId: "ccss-math.2.MD.A.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "At the classroom book shelf, Sam lines a wooden bookmark up with the 0 mark of a centimetre ruler. Read the mark where the right end stops. How long is the bookmark?",
      difficulty: "stretch",
      assetRefs: ["img-ruler-bookmark-6"],
      tags: ["context:book-shelf"],
      choices: [
        { id: "c7cm", label: "7 centimetres", correct: false },
        { id: "c6cm", label: "6 centimetres", correct: true },
        { id: "c6in", label: "6 inches", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Bookmark on a centimetre ruler. Starts at zero. Tap how long it is.",
            responseMode: "pointing",
            supports: ["length cards read aloud on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Sam lines up a bookmark with 0 on a centimetre ruler. Where does its end stop? How long?",
            [correct("c6cm", "6 centimetres"), distractor("c7cm", "7 centimetres")],
            NV_NOTE.ruler,
          )),
        },
      },
    },
    {
      id: "math-2-trans-02",
      title: "Shape hunt in the kitchen",
      skillId: "ccss-math.2.G.A.1",
      type: "voice",
      phase: "transfer",
      prompt:
        "Go on a shape hunt in your kitchen. Find one thing with exactly four corners and one thing with no corners at all. Name each object and its shape, and tell how counting corners helped you decide.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "attribute-identification",
            description: "Finds real objects matching the stated corner attributes",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names objects whose corner counts do not match what was asked.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor:
                  "Finds one correct object; the other needs adult prompting or a corner recount.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor:
                  "Independently finds a four-cornered object and a no-corner object that both check out.",
              },
            ],
          },
          {
            id: "attribute-language",
            description: "Uses side and corner vocabulary to justify the shape names",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names the objects only, with no shape or corner words.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses a shape name or corner count when prompted.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor:
                  "Spontaneously names each shape and cites its corner count as the reason.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Find a shape with four corners. Say its name — one word is great.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "example photos of household shapes"],
          },
          NON_VERBAL: rechecked(nonVerbal({
            prompt: "Find one thing with 4 corners and one with no corners. Show each one, and point to the 4 corners.",
            type: "narration",
            responseMode: "gesture",
            responseModes: ["gesture", "pointing", "manipulation", "aac_symbol"],
            supports: [
              "shape symbols on paper or an AAC board to point to for each thing, if the learner wants",
              "an adult records the two things shown and the corners pointed to",
            ],
            scoring: "observational",
            evidenceClaim: {
              demand: "transfer",
              note: "An adult records the two things the learner shows and the corners pointed to on the four-cornered one. Naming the shapes and explaining are not asked, and nothing is scored.",
            },
          })),
        },
      },
    },
    // ── transfer added in 2.1.0 (K12-7, agent-authored); each is tagged with its context ──
    {
      id: "math-2-facts-trans-01",
      title: "Beanbag toss at the school fair",
      skillId: "ccss-math.2.OA.B.2",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "At the school fair, Kai tosses two beanbags at a number mat. One lands on the 7 and the other lands on the 9. Kai's score is the two numbers added together. What is Kai's score?",
      difficulty: "stretch",
      tags: ["context:school-fair"],
      choices: [
        { id: "c15", label: "15", correct: false },
        { id: "c2", label: "2", correct: false },
        { id: "c16", label: "16", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Beanbags land on 7 and 9. Add them. Tap the score.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Kai's beanbags land on 7 and 9. His score is the two numbers added. What is his score?",
            [correct("c16", "16"), distractor("c15", "15")],
            NV_NOTE.fact,
          )),
        },
      },
    },
    {
      id: "math-2-pv-trans-01",
      title: "Pencils in the supply room",
      skillId: "ccss-math.2.NBT.A.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "In the school supply room, pencils come in crates of 100, boxes of 10 and loose single pencils. On the shelf there are 4 loose pencils, 6 boxes and 2 crates. How many pencils are on the shelf?",
      difficulty: "stretch",
      tags: ["context:supply-room"],
      choices: [
        { id: "c462", label: "462 pencils", correct: false },
        { id: "c264", label: "264 pencils", correct: true },
        { id: "c12", label: "12 pencils", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "4 loose pencils. 6 boxes of ten. 2 crates of one hundred. Tap how many pencils.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "On the shelf: 4 loose pencils, 6 boxes of 10, 2 crates of 100. How many pencils?",
            [distractor("c462", "462 pencils"), correct("c264", "264 pencils")],
            NV_NOTE.placeValue,
          )),
        },
      },
    },
    {
      id: "math-2-addsub-trans-01",
      title: "Cans for the recycling drive",
      skillId: "ccss-math.2.NBT.B.5",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "A class is collecting cans for a recycling drive. On Monday they bring 27 cans. On Tuesday they bring 48 cans. How many cans did the class bring on the two days?",
      difficulty: "stretch",
      tags: ["context:recycling-drive"],
      choices: [
        { id: "c65", label: "65 cans", correct: false },
        { id: "c75", label: "75 cans", correct: true },
        { id: "c21", label: "21 cans", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "27 cans on Monday. 48 cans on Tuesday. Tap how many cans in all.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "The class brings 27 cans on Monday and 48 on Tuesday. How many cans in all?",
            [correct("c75", "75 cans"), distractor("c65", "65 cans")],
            NV_NOTE.addSub,
          )),
        },
      },
    },
    {
      id: "math-2-meas-trans-01",
      title: "How tall is the bean plant?",
      skillId: "ccss-math.2.MD.A.1",
      type: "tap",
      phase: "transfer",
      prompt:
        "In the school garden, Leila wants to know how tall her bean plant is. She holds a measuring tape beside it with the 0 at the soil. This tape is marked in inches. Read the tape at the top of the plant. How tall is the bean plant?",
      difficulty: "stretch",
      assetRefs: ["img-tape-bean-plant"],
      tags: ["context:school-garden"],
      choices: [
        { id: "c8cm", label: "8 centimetres", correct: false },
        { id: "c9in", label: "9 inches", correct: false },
        { id: "c8in", label: "8 inches", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The tape is in inches. Zero is at the soil. Tap how tall the plant is.",
            responseMode: "pointing",
            supports: ["height cards read aloud on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "The tape is marked in inches, with 0 at the soil. How tall is the bean plant?",
            [distractor("c9in", "9 inches"), correct("c8in", "8 inches")],
            NV_NOTE.ruler,
          )),
        },
      },
    },
    {
      id: "math-2-geo-trans-01",
      title: "The shape of a honeycomb cell",
      skillId: "ccss-math.2.G.A.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "On a nature walk, Priya looks closely at a piece of honeycomb. Every cell has the same shape. Count the sides of one cell. What shape is a honeycomb cell?",
      difficulty: "stretch",
      assetRefs: ["img-honeycomb-cells"],
      tags: ["context:nature-walk"],
      choices: [
        { id: "pent", label: "A pentagon", correct: false },
        { id: "hex", label: "A hexagon", correct: true },
        { id: "quad", label: "A quadrilateral", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at one honeycomb cell. Count its sides. Tap the name of the shape.",
            responseMode: "pointing",
            supports: ["sides mark silently when touched", "shape names spoken on touch"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Count the sides of one honeycomb cell. What shape is it?",
            [correct("hex", "A hexagon"), distractor("pent", "A pentagon")],
            NV_NOTE.shapeName,
          )),
        },
      },
    },
    {
      id: "math-2-addsub-trans-02",
      title: "Rolls at the neighborhood bakery",
      skillId: "ccss-math.2.NBT.B.5",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "At the neighborhood bakery, Nora makes 94 bread rolls in the morning. By noon, customers buy 36 rolls. How many bread rolls are left?",
      difficulty: "stretch",
      tags: ["context:bakery"],
      choices: [
        { id: "c62", label: "62 rolls", correct: false },
        { id: "c58", label: "58 rolls", correct: true },
        { id: "c68", label: "68 rolls", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "94 bread rolls. 36 bought. Tap how many are left.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Nora makes 94 bread rolls. Customers buy 36. How many rolls are left?",
            [distractor("c62", "62 rolls"), correct("c58", "58 rolls")],
            NV_NOTE.addSub,
          )),
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "math-2-summ-01",
      title: "Show what you know: 53 + 29",
      skillId: "ccss-math.2.NBT.B.5",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Final challenge — remember your trades. What is 53 + 29?",
      difficulty: "core",
      choices: [
        { id: "c82", label: "82", correct: true },
        { id: "c72", label: "72", correct: false },
        { id: "c24", label: "24", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "regrouping",
            description: "Carries the regrouped ten into the tens place",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Drops the regrouped ten (answers 72) or subtracts instead (answers 24).",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Regroups correctly using blocks or a written carry mark for support.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Regroups mentally and lands on 82 on the first attempt.",
              },
            ],
          },
          {
            id: "independence",
            description: "How much help the learner needed to find the sum",
            levels: [
              {
                score: 1,
                label: "With help",
                descriptor: "An adult or the tutor modeled or did part of the task; the learner finished with that help.",
              },
              {
                score: 2,
                label: "After one hint",
                descriptor: "Answered after one repeat of the question or one pointed hint, with no model shown.",
              },
              {
                score: 3,
                label: "On their own",
                descriptor: "Answered from the question alone, with no hint, repeat or model.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "math-2-summ-02",
      title: "Name the mystery shape",
      skillId: "ccss-math.2.G.A.1",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "A mystery shape has 4 sides that are all the same length and 4 square corners. What shape must it be?",
      difficulty: "stretch",
      choices: [
        { id: "sq", label: "A square", correct: true },
        {
          id: "rect",
          label: "A rectangle — it has 4 square corners, but its sides are not all equal",
          correct: false,
        },
        {
          id: "rhom",
          label: "A rhombus — its sides are equal, but its corners are not square",
          correct: false,
        },
      ],
      rubric: {
        criteria: [
          {
            id: "attribute-reasoning",
            description: "Uses BOTH given attributes to identify the shape",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Picks a shape matching only one attribute or neither.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks the square after checking each attribute with a drawn example.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Picks the square directly, noting both equal sides and square corners.",
              },
            ],
          },
          {
            id: "independence",
            description: "How much help the learner needed to identify the mystery shape",
            levels: [
              {
                score: 1,
                label: "With help",
                descriptor: "An adult or the tutor modeled or did part of the task; the learner finished with that help.",
              },
              {
                score: 2,
                label: "After one hint",
                descriptor: "Answered after one repeat of the question or one pointed hint, with no model shown.",
              },
              {
                score: 3,
                label: "On their own",
                descriptor: "Answered from the question alone, with no hint, repeat or model.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Four equal sides. Four square corners. Tap the shape.",
            responseMode: "pointing",
            supports: ["shape pictures beside each choice", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "A shape has 4 equal sides and 4 square corners. What shape must it be?",
            [distractor("rect", "A rectangle"), correct("sq", "A square")],
            "Choosing between a square and a rectangle shows using both attributes, equal sides and square corners. The rhombus is not offered, and a guess is right one time in two.",
          )),
        },
      },
    },
    {
      id: "math-2-summ-03",
      title: "Draw a pentagon and a hexagon",
      skillId: "ccss-math.2.G.A.1",
      type: "draw",
      phase: "summative",
      prompt:
        "Draw two shapes side by side: a pentagon with exactly 5 sides and a hexagon with exactly 6 sides. Make your sides easy to count!",
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "side-count-accuracy",
            description: "Drawn shapes have the required numbers of sides",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Neither drawn shape has the requested side count.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "One shape has the correct side count; the other is off by one side.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "The pentagon has exactly 5 sides and the hexagon exactly 6.",
              },
            ],
          },
          {
            id: "figure-quality",
            description: "Shapes are closed figures with countable straight sides",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Figures are open or sides are too wobbly to count.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Both figures close, but some sides blur together when counting.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Both figures are closed with clearly countable straight sides.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: reviewed(nonVerbal({
            prompt: "Build a shape with 5 sides and a shape with 6 sides from stick pieces.",
            responseMode: "manipulation",
            responseModes: [...NV_PLACE_MODES],
            supports: [
              "straight stick pieces that join at the corners, in place of drawing",
              "an adult places each stick where the learner points or looks",
            ],
            scoring: "observational",
            evidenceClaim: {
              demand: "independent_generation",
              note: "The learner builds a pentagon and a hexagon from stick pieces; an adult records the side counts against the rubric. Drawing by hand is not asked.",
            },
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a chunky foam pentagon and hexagon and a two-well sorting tray; invite the learner to feel each shape's corners and place each one into its matching well, photographing the result.",
            responseMode: "manipulation",
            supports: ["textured shape and tray kit", "photographed work sample for the portfolio"],
          },
        },
      },
    },
    // ── summative evidence added in 2.1.0 (K12-7, agent-authored): each rubric scores the
    //    answer the prompt asks for plus how much help was needed ──
    {
      id: "math-2-facts-summ-01",
      title: "Show what you know: 12 − 9",
      skillId: "ccss-math.2.OA.B.2",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Show what you know — take the time you need. What is 12 − 9?",
      difficulty: "core",
      choices: [
        { id: "c4", label: "4", correct: false },
        { id: "c3", label: "3", correct: true },
        { id: "c21", label: "21", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "fact-accuracy",
            description: "Finds the difference 12 − 9",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor:
                  "Chooses 4 or 21; does not yet find the difference (counts back from the starting number, or adds).",
              },
              { score: 2, label: "Developing", descriptor: "Chooses 3 after changing a first choice." },
              { score: 3, label: "Secure", descriptor: "Chooses 3 on the first attempt." },
            ],
          },
          {
            id: "independence",
            description: "How much help the learner needed to find the difference",
            levels: [
              {
                score: 1,
                label: "With help",
                descriptor: "An adult or the tutor modeled or did part of the task; the learner finished with that help.",
              },
              {
                score: 2,
                label: "After one hint",
                descriptor: "Answered after one repeat of the question or one pointed hint, with no model shown.",
              },
              {
                score: 3,
                label: "On their own",
                descriptor: "Answered from the question alone, with no hint, repeat or model.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "12 take away 9. Tap the answer.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Find 12 − 9. Take the time you need.",
            [correct("c3", "3"), distractor("c4", "4")],
            NV_NOTE.fact,
          )),
        },
      },
    },
    {
      id: "math-2-pv-summ-01",
      title: "Show what you know: the value of a digit",
      skillId: "ccss-math.2.NBT.A.1",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Show what you know. In the number 905, what does the digit 9 stand for?",
      difficulty: "core",
      choices: [
        { id: "nine-tens", label: "9 tens, which is 90", correct: false },
        { id: "nine-hundreds", label: "9 hundreds, which is 900", correct: true },
        { id: "nine-ones", label: "9 ones, which is 9", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "digit-value",
            description: "States what the digit 9 stands for in 905",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor:
                  "Chooses 9 tens (reads 905 as if the 0 were not there) or 9 ones; does not yet read a digit's value from its place.",
              },
              { score: 2, label: "Developing", descriptor: "Chooses 9 hundreds after changing a first choice." },
              { score: 3, label: "Secure", descriptor: "Chooses 9 hundreds, which is 900, on the first attempt." },
            ],
          },
          {
            id: "independence",
            description: "How much help the learner needed to name the digit's value",
            levels: [
              {
                score: 1,
                label: "With help",
                descriptor: "An adult or the tutor modeled or did part of the task; the learner finished with that help.",
              },
              {
                score: 2,
                label: "After one hint",
                descriptor: "Answered after one repeat of the question or one pointed hint, with no model shown.",
              },
              {
                score: 3,
                label: "On their own",
                descriptor: "Answered from the question alone, with no hint, repeat or model.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at 905. What does the 9 stand for? Tap the answer.",
            responseMode: "pointing",
            supports: ["each choice read aloud on touch", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "In the number 905, what does the 9 stand for?",
            [distractor("nine-tens", "9 tens"), correct("nine-hundreds", "9 hundreds")],
            NV_NOTE.placeValue,
          )),
        },
      },
    },
    {
      id: "math-2-addsub-summ-01",
      title: "Show what you know: 84 − 57",
      skillId: "ccss-math.2.NBT.B.5",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Show what you know — work at your own pace. What is 84 − 57?",
      difficulty: "stretch",
      choices: [
        { id: "c33", label: "33", correct: false },
        { id: "c27", label: "27", correct: true },
        { id: "c37", label: "37", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "subtraction-with-regrouping",
            description: "Subtracts 57 from 84, trading a ten for ten ones",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor:
                  "Chooses 33 or 37; does not yet trade a ten for ten ones and then take that ten away from the tens.",
              },
              { score: 2, label: "Developing", descriptor: "Chooses 27 after changing a first choice." },
              { score: 3, label: "Secure", descriptor: "Chooses 27 on the first attempt." },
            ],
          },
          {
            id: "independence",
            description: "How much help the learner needed to find the difference",
            levels: [
              {
                score: 1,
                label: "With help",
                descriptor: "An adult or the tutor modeled or did part of the task; the learner finished with that help.",
              },
              {
                score: 2,
                label: "After one hint",
                descriptor: "Answered after one repeat of the question or one pointed hint, with no model shown.",
              },
              {
                score: 3,
                label: "On their own",
                descriptor: "Answered from the question alone, with no hint, repeat or model.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "84 take away 57. Tap the answer.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Find 84 − 57. Work at your own pace.",
            [correct("c27", "27"), distractor("c33", "33")],
            NV_NOTE.addSub,
          )),
        },
      },
    },
    {
      id: "math-2-meas-summ-01",
      title: "Show what you know: measure three things",
      skillId: "ccss-math.2.MD.A.1",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know. Three things are lined up with 0 on one centimetre ruler: A is a string of beads, B is a straw and C is a ribbon. Drag each length card to the thing it measures.",
      difficulty: "core",
      assetRefs: ["img-ruler-three-things"],
      choices: [
        { id: "len-7", label: "7 centimetres", value: "zone-b-straw" },
        { id: "len-10", label: "10 centimetres", value: "zone-c-ribbon" },
        { id: "len-4", label: "4 centimetres", value: "zone-a-beads" },
      ],
      rubric: {
        criteria: [
          {
            id: "measurement",
            description: "Reads the length of each of the three things from the 0 mark of the ruler",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor:
                  "Places one card or none on the thing it measures; does not yet read where each thing ends against the ruler.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Places all three cards after moving at least one card to a different thing.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Places all three cards on the things they measure on the first try.",
              },
            ],
          },
          {
            id: "independence",
            description: "How much help the learner needed to measure the three things",
            levels: [
              {
                score: 1,
                label: "With help",
                descriptor: "An adult or the tutor modeled or did part of the task; the learner finished with that help.",
              },
              {
                score: 2,
                label: "After one hint",
                descriptor: "Answered after one repeat of the question or one pointed hint, with no model shown.",
              },
              {
                score: 3,
                label: "On their own",
                descriptor: "Answered from the question alone, with no hint, repeat or model.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Three things on one ruler. Put each length card on the thing it measures.",
            responseMode: "manipulation",
            supports: ["length cards read aloud on touch", "snap-to-zone assistance"],
          },
          NON_VERBAL: rechecked(nvTap(
            "The beads, straw and ribbon all start at 0. How long is the straw?",
            [distractor("len-4", "4 centimetres"), correct("len-7", "7 centimetres")],
            "Choosing 7 centimetres for the straw shows reading a length from 0 on a ruler. Placing the cards and the beads and ribbon lengths are not asked, and a guess is right one time in two.",
          )),
        },
      },
    },
  ],
};

export const math2Fall2026: ContentPack = sealSeedPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-16T00:00:00Z",
  standards: [
    "ccss-math.2.OA.B.2",
    "ccss-math.2.NBT.A.1",
    "ccss-math.2.NBT.B.5",
    "ccss-math.2.MD.A.1",
    "ccss-math.2.G.A.1",
    // Grade-1 prerequisites carried only as prerequisite-probe formative checks (2.1.0).
    "ccss-math.1.OA.A.1",
    "ccss-math.1.NBT.B.2",
  ],
  releaseNotes:
    "Version 2.1.0 (K12-7): completes the planner loop for ccss-math.2.OA.B.2, ccss-math.2.NBT.A.1, ccss-math.2.NBT.B.5, ccss-math.2.MD.A.1 and ccss-math.2.G.A.1 (with four prerequisite-probe formative checks for the grade-1 skills ccss-math.1.OA.A.1 and ccss-math.1.NBT.B.2, which this pack does not teach), fixes the recorded 2.0.0 defects (speed wording, off-construct math-2-trans-01, spoken-number LOW_VERBAL variants on math-2-guided-01 and math-2-form-01, unasked follow-up rubric criterion on math-2-summ-02, and 5x5 hundred flats in img-blocks-247), and closes the Section D evidence gaps (cubes and six faces, picking every shape with an attribute, learner addition jotting, subtraction story transfer, building three-digit numbers on a place-value chart, and placing a ruler). Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The direction was given while this content was being authored, names no individual reviewer and is not an independent subject-specialist read. " +
    "Version 2.0.0: replaces the 6-item seed with a complete grade-2 instructional sequence (instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) covering make-a-ten fluency within 20, place value to 1000, two-digit addition and subtraction with regrouping, ruler measurement including non-zero starts, and shape identification by attributes — with explicit five-level adaptations, authored low-communication variants, rubrics for constructed-response evidence, and checksum-verified inline-SVG math models.",
});

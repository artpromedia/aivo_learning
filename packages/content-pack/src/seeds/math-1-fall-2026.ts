/**
 * Math, Grade 1 — Fall 2026.
 *
 * Complete authored instructional sequence anchored on CCSS-Math grade-1
 * skills from `@aivo/skill-graphs/seeds/ccss-math-1-8`. The arc teaches
 * counting on for addition/subtraction word problems within 20, tens-and-
 * ones place value, adding multiples of ten within 100, telling time to
 * the hour and half-hour, and composing 2D shapes: direct instruction →
 * guided practice → formative checks → reteaching → independent practice
 * → transfer → summative evidence.
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 *
 * Version 2.1.0 (K12-7) completes the seven-phase loop for all five skills at
 * the four levels the math tutor declares (STANDARD, SUPPORTED, LOW_VERBAL,
 * NON_VERBAL), fixes recorded 2.0.0 defects, and closes the Section D evidence
 * gaps (unknown-symbol equations, compare/put-together/take-apart stories,
 * setting a clock, building two-digit models, bundling 10 ones = 1 ten, and
 * telling which place changed). See docs/curriculum/k12-7/review/math-1-fall-2026.md.
 *
 * Review of the original material: owner-attested:2026-11-16.
 * Adapted NON_VERBAL provenance is recorded on each LevelVariant.
 */
import type { AgentReview, ContentPack, LevelVariant, ResponseMode } from "../types.js";
import { sealSeedPack } from "./seal-seed.js";

const COUNTERS_8_PLUS_5_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 95'><g fill='#d33'><circle cx='20' cy='25' r='11'/><circle cx='50' cy='25' r='11'/><circle cx='80' cy='25' r='11'/><circle cx='110' cy='25' r='11'/><circle cx='140' cy='25' r='11'/><circle cx='170' cy='25' r='11'/><circle cx='200' cy='25' r='11'/><circle cx='230' cy='25' r='11'/></g><g fill='#36c'><circle cx='20' cy='65' r='11'/><circle cx='50' cy='65' r='11'/><circle cx='80' cy='65' r='11'/><circle cx='110' cy='65' r='11'/><circle cx='140' cy='65' r='11'/></g></svg>`;
const RODS_34_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 100'><g fill='#f90' stroke='#963'><rect x='10' y='10' width='20' height='80'/><rect x='40' y='10' width='20' height='80'/><rect x='70' y='10' width='20' height='80'/></g><path stroke='#963' d='M10 18h20M10 26h20M10 34h20M10 42h20M10 50h20M10 58h20M10 66h20M10 74h20M10 82h20M40 18h20M40 26h20M40 34h20M40 42h20M40 50h20M40 58h20M40 66h20M40 74h20M40 82h20M70 18h20M70 26h20M70 34h20M70 42h20M70 50h20M70 58h20M70 66h20M70 74h20M70 82h20'/><g fill='#3a7' stroke='#153'><rect x='110' y='74' width='16' height='16'/><rect x='132' y='74' width='16' height='16'/><rect x='154' y='74' width='16' height='16'/><rect x='176' y='74' width='16' height='16'/></g></svg>`;
const RODS_52_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 230 100'><g fill='#f90' stroke='#963'><rect x='10' y='10' width='20' height='80'/><rect x='40' y='10' width='20' height='80'/><rect x='70' y='10' width='20' height='80'/><rect x='100' y='10' width='20' height='80'/><rect x='130' y='10' width='20' height='80'/></g><path stroke='#963' d='M10 18h20M10 26h20M10 34h20M10 42h20M10 50h20M10 58h20M10 66h20M10 74h20M10 82h20M40 18h20M40 26h20M40 34h20M40 42h20M40 50h20M40 58h20M40 66h20M40 74h20M40 82h20M70 18h20M70 26h20M70 34h20M70 42h20M70 50h20M70 58h20M70 66h20M70 74h20M70 82h20M100 18h20M100 26h20M100 34h20M100 42h20M100 50h20M100 58h20M100 66h20M100 74h20M100 82h20M130 18h20M130 26h20M130 34h20M130 42h20M130 50h20M130 58h20M130 66h20M130 74h20M130 82h20'/><g fill='#3a7' stroke='#153'><rect x='168' y='74' width='16' height='16'/><rect x='190' y='74' width='16' height='16'/></g></svg>`;
const CLOCK_3_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='45' fill='#fff' stroke='#333' stroke-width='3'/><g font-size='11' fill='#333' text-anchor='middle'><text x='50' y='17'>12</text><text x='87' y='54'>3</text><text x='50' y='92'>6</text><text x='13' y='54'>9</text></g><line x1='50' y1='50' x2='74' y2='50' stroke='#c33' stroke-width='5'/><line x1='50' y1='50' x2='50' y2='16' stroke='#333' stroke-width='3'/><circle cx='50' cy='50' r='3' fill='#333'/></svg>`;
const CLOCK_830_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='45' fill='#fff' stroke='#333' stroke-width='3'/><g font-size='11' fill='#333' text-anchor='middle'><text x='50' y='17'>12</text><text x='87' y='54'>3</text><text x='50' y='92'>6</text><text x='13' y='54'>9</text></g><line x1='50' y1='50' x2='27' y2='56' stroke='#c33' stroke-width='5'/><line x1='50' y1='50' x2='50' y2='86' stroke='#333' stroke-width='3'/><circle cx='50' cy='50' r='3' fill='#333'/></svg>`;
const SQUARE_FROM_TRIANGLES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 230 95'><polygon points='10,10 70,10 10,70' fill='#3aa' stroke='#166'/><polygon points='95,25 95,85 35,85' fill='#a6c' stroke='#527'/><path d='M110 48h32' stroke='#333' stroke-width='3'/><polygon points='142,42 154,48 142,54' fill='#333'/><rect x='165' y='15' width='60' height='60' fill='none' stroke='#666' stroke-width='2' stroke-dasharray='6 4'/><line x1='165' y1='75' x2='225' y2='15' stroke='#666' stroke-width='2' stroke-dasharray='6 4'/></svg>`;
const CUBES_13_MINUS_5_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 85'><g fill='#7b5' stroke='#352'><rect x='5' y='5' width='24' height='24'/><rect x='36' y='5' width='24' height='24'/><rect x='67' y='5' width='24' height='24'/><rect x='98' y='5' width='24' height='24'/><rect x='129' y='5' width='24' height='24'/><rect x='160' y='5' width='24' height='24'/><rect x='191' y='5' width='24' height='24'/><rect x='222' y='5' width='24' height='24'/><rect x='253' y='5' width='24' height='24'/><rect x='284' y='5' width='24' height='24'/><rect x='5' y='45' width='24' height='24'/><rect x='36' y='45' width='24' height='24'/><rect x='67' y='45' width='24' height='24'/></g><g stroke='#c22' stroke-width='4'><path d='M253 5l24 24M277 5l-24 24'/><path d='M284 5l24 24M308 5l-24 24'/><path d='M5 45l24 24M29 45l-24 24'/><path d='M36 45l24 24M60 45l-24 24'/><path d='M67 45l24 24M91 45l-24 24'/></g></svg>`;
const FROG_COUNTERS_7_PLUS_4_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 270 95'><rect x='6' y='56' width='178' height='16' rx='7' fill='#a74' stroke='#742'/><g fill='#3a3' stroke='#151'><circle cx='20' cy='45' r='10'/><circle cx='45' cy='45' r='10'/><circle cx='70' cy='45' r='10'/><circle cx='95' cy='45' r='10'/><circle cx='120' cy='45' r='10'/><circle cx='145' cy='45' r='10'/><circle cx='170' cy='45' r='10'/></g><g fill='#9d4' stroke='#472'><circle cx='215' cy='28' r='10'/><circle cx='245' cy='28' r='10'/><circle cx='215' cy='62' r='10'/><circle cx='245' cy='62' r='10'/></g></svg>`;
const RODS_47_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 225 100'><g fill='#f90' stroke='#963'><rect x='10' y='10' width='20' height='80'/><rect x='40' y='10' width='20' height='80'/><rect x='70' y='10' width='20' height='80'/><rect x='100' y='10' width='20' height='80'/></g><path stroke='#963' d='M10 18h20M10 26h20M10 34h20M10 42h20M10 50h20M10 58h20M10 66h20M10 74h20M10 82h20M40 18h20M40 26h20M40 34h20M40 42h20M40 50h20M40 58h20M40 66h20M40 74h20M40 82h20M70 18h20M70 26h20M70 34h20M70 42h20M70 50h20M70 58h20M70 66h20M70 74h20M70 82h20M100 18h20M100 26h20M100 34h20M100 42h20M100 50h20M100 58h20M100 66h20M100 74h20M100 82h20'/><g fill='#3a7' stroke='#153'><rect x='130' y='74' width='16' height='16'/><rect x='152' y='74' width='16' height='16'/><rect x='174' y='74' width='16' height='16'/><rect x='196' y='74' width='16' height='16'/><rect x='130' y='52' width='16' height='16'/><rect x='152' y='52' width='16' height='16'/><rect x='174' y='52' width='16' height='16'/></g></svg>`;
const RODS_58_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 255 100'><g fill='#f90' stroke='#963'><rect x='10' y='10' width='20' height='80'/><rect x='40' y='10' width='20' height='80'/><rect x='70' y='10' width='20' height='80'/><rect x='100' y='10' width='20' height='80'/><rect x='130' y='10' width='20' height='80'/></g><path stroke='#963' d='M10 18h20M10 26h20M10 34h20M10 42h20M10 50h20M10 58h20M10 66h20M10 74h20M10 82h20M40 18h20M40 26h20M40 34h20M40 42h20M40 50h20M40 58h20M40 66h20M40 74h20M40 82h20M70 18h20M70 26h20M70 34h20M70 42h20M70 50h20M70 58h20M70 66h20M70 74h20M70 82h20M100 18h20M100 26h20M100 34h20M100 42h20M100 50h20M100 58h20M100 66h20M100 74h20M100 82h20M130 18h20M130 26h20M130 34h20M130 42h20M130 50h20M130 58h20M130 66h20M130 74h20M130 82h20'/><g fill='#3a7' stroke='#153'><rect x='160' y='74' width='16' height='16'/><rect x='182' y='74' width='16' height='16'/><rect x='204' y='74' width='16' height='16'/><rect x='226' y='74' width='16' height='16'/><rect x='160' y='52' width='16' height='16'/><rect x='182' y='52' width='16' height='16'/><rect x='204' y='52' width='16' height='16'/><rect x='226' y='52' width='16' height='16'/></g></svg>`;
const BUNDLE_13_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 345 100'><g fill='#3a7' stroke='#153'><rect x='8' y='20' width='14' height='14'/><rect x='26' y='20' width='14' height='14'/><rect x='44' y='20' width='14' height='14'/><rect x='62' y='20' width='14' height='14'/><rect x='80' y='20' width='14' height='14'/><rect x='98' y='20' width='14' height='14'/><rect x='116' y='20' width='14' height='14'/><rect x='134' y='20' width='14' height='14'/><rect x='152' y='20' width='14' height='14'/><rect x='170' y='20' width='14' height='14'/><rect x='8' y='62' width='14' height='14'/><rect x='26' y='62' width='14' height='14'/><rect x='44' y='62' width='14' height='14'/></g><rect x='3' y='14' width='188' height='26' rx='6' fill='none' stroke='#c22' stroke-width='2' stroke-dasharray='6 4'/><path d='M202 50h30' stroke='#333' stroke-width='3'/><polygon points='232,44 244,50 232,56' fill='#333'/><g fill='#f90' stroke='#963'><rect x='255' y='10' width='20' height='80'/></g><path stroke='#963' d='M255 18h20M255 26h20M255 34h20M255 42h20M255 50h20M255 58h20M255 66h20M255 74h20M255 82h20'/><g fill='#3a7' stroke='#153'><rect x='285' y='74' width='16' height='16'/><rect x='305' y='74' width='16' height='16'/><rect x='325' y='74' width='16' height='16'/></g></svg>`;
const TRAYS_42_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 122'><g fill='#f7f3e8' stroke='#998'><rect x='5' y='22' width='100' height='95' rx='4'/><rect x='115' y='22' width='100' height='95' rx='4'/><rect x='225' y='22' width='100' height='95' rx='4'/></g><g font-size='14' font-weight='bold' fill='#333' text-anchor='middle'><text x='55' y='16'>A</text><text x='165' y='16'>B</text><text x='275' y='16'>C</text></g><g fill='#f90' stroke='#963'><rect x='20' y='32' width='10' height='60'/><rect x='36' y='32' width='10' height='60'/></g><path stroke='#963' d='M20 38h10M20 44h10M20 50h10M20 56h10M20 62h10M20 68h10M20 74h10M20 80h10M20 86h10M36 38h10M36 44h10M36 50h10M36 56h10M36 62h10M36 68h10M36 74h10M36 80h10M36 86h10'/><g fill='#3a7' stroke='#153'><rect x='62' y='82' width='10' height='10'/><rect x='76' y='82' width='10' height='10'/><rect x='62' y='68' width='10' height='10'/><rect x='76' y='68' width='10' height='10'/></g><g fill='#f90' stroke='#963'><rect x='125' y='32' width='10' height='60'/><rect x='139' y='32' width='10' height='60'/><rect x='153' y='32' width='10' height='60'/><rect x='167' y='32' width='10' height='60'/></g><path stroke='#963' d='M125 38h10M125 44h10M125 50h10M125 56h10M125 62h10M125 68h10M125 74h10M125 80h10M125 86h10M139 38h10M139 44h10M139 50h10M139 56h10M139 62h10M139 68h10M139 74h10M139 80h10M139 86h10M153 38h10M153 44h10M153 50h10M153 56h10M153 62h10M153 68h10M153 74h10M153 80h10M153 86h10M167 38h10M167 44h10M167 50h10M167 56h10M167 62h10M167 68h10M167 74h10M167 80h10M167 86h10'/><g fill='#3a7' stroke='#153'><rect x='186' y='82' width='10' height='10'/><rect x='200' y='82' width='10' height='10'/></g><g fill='#3a7' stroke='#153'><rect x='250' y='82' width='10' height='10'/><rect x='264' y='82' width='10' height='10'/><rect x='278' y='82' width='10' height='10'/><rect x='292' y='82' width='10' height='10'/><rect x='250' y='68' width='10' height='10'/><rect x='264' y='68' width='10' height='10'/></g></svg>`;
const RODS_34_PLUS_20_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 295 100'><g fill='#f90' stroke='#963'><rect x='10' y='10' width='20' height='80'/><rect x='40' y='10' width='20' height='80'/><rect x='70' y='10' width='20' height='80'/></g><path stroke='#963' d='M10 18h20M10 26h20M10 34h20M10 42h20M10 50h20M10 58h20M10 66h20M10 74h20M10 82h20M40 18h20M40 26h20M40 34h20M40 42h20M40 50h20M40 58h20M40 66h20M40 74h20M40 82h20M70 18h20M70 26h20M70 34h20M70 42h20M70 50h20M70 58h20M70 66h20M70 74h20M70 82h20'/><g fill='#3a7' stroke='#153'><rect x='105' y='74' width='16' height='16'/><rect x='127' y='74' width='16' height='16'/><rect x='149' y='74' width='16' height='16'/><rect x='171' y='74' width='16' height='16'/></g><text x='212' y='62' font-size='30' fill='#333' text-anchor='middle'>+</text><g fill='#fd5' stroke='#a80'><rect x='235' y='10' width='20' height='80'/><rect x='265' y='10' width='20' height='80'/></g><path stroke='#a80' d='M235 18h20M235 26h20M235 34h20M235 42h20M235 50h20M235 58h20M235 66h20M235 74h20M235 82h20M265 18h20M265 26h20M265 34h20M265 42h20M265 50h20M265 58h20M265 66h20M265 74h20M265 82h20'/></svg>`;
const RODS_43_PLUS_30_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 100'><g fill='#f90' stroke='#963'><rect x='10' y='10' width='20' height='80'/><rect x='40' y='10' width='20' height='80'/><rect x='70' y='10' width='20' height='80'/><rect x='100' y='10' width='20' height='80'/></g><path stroke='#963' d='M10 18h20M10 26h20M10 34h20M10 42h20M10 50h20M10 58h20M10 66h20M10 74h20M10 82h20M40 18h20M40 26h20M40 34h20M40 42h20M40 50h20M40 58h20M40 66h20M40 74h20M40 82h20M70 18h20M70 26h20M70 34h20M70 42h20M70 50h20M70 58h20M70 66h20M70 74h20M70 82h20M100 18h20M100 26h20M100 34h20M100 42h20M100 50h20M100 58h20M100 66h20M100 74h20M100 82h20'/><g fill='#3a7' stroke='#153'><rect x='135' y='74' width='16' height='16'/><rect x='157' y='74' width='16' height='16'/><rect x='179' y='74' width='16' height='16'/></g><text x='218' y='62' font-size='30' fill='#333' text-anchor='middle'>+</text><g fill='#fd5' stroke='#a80'><rect x='240' y='10' width='20' height='80'/><rect x='270' y='10' width='20' height='80'/><rect x='300' y='10' width='20' height='80'/></g><path stroke='#a80' d='M240 18h20M240 26h20M240 34h20M240 42h20M240 50h20M240 58h20M240 66h20M240 74h20M240 82h20M270 18h20M270 26h20M270 34h20M270 42h20M270 50h20M270 58h20M270 66h20M270 74h20M270 82h20M300 18h20M300 26h20M300 34h20M300 42h20M300 50h20M300 58h20M300 66h20M300 74h20M300 82h20'/></svg>`;
const RODS_36_PLUS_40_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 100'><g fill='#f90' stroke='#963'><rect x='10' y='10' width='20' height='80'/><rect x='40' y='10' width='20' height='80'/><rect x='70' y='10' width='20' height='80'/></g><path stroke='#963' d='M10 18h20M10 26h20M10 34h20M10 42h20M10 50h20M10 58h20M10 66h20M10 74h20M10 82h20M40 18h20M40 26h20M40 34h20M40 42h20M40 50h20M40 58h20M40 66h20M40 74h20M40 82h20M70 18h20M70 26h20M70 34h20M70 42h20M70 50h20M70 58h20M70 66h20M70 74h20M70 82h20'/><g fill='#3a7' stroke='#153'><rect x='105' y='74' width='16' height='16'/><rect x='127' y='74' width='16' height='16'/><rect x='149' y='74' width='16' height='16'/><rect x='105' y='52' width='16' height='16'/><rect x='127' y='52' width='16' height='16'/><rect x='149' y='52' width='16' height='16'/></g><text x='188' y='62' font-size='30' fill='#333' text-anchor='middle'>+</text><g fill='#fd5' stroke='#a80'><rect x='210' y='10' width='20' height='80'/><rect x='240' y='10' width='20' height='80'/><rect x='270' y='10' width='20' height='80'/><rect x='300' y='10' width='20' height='80'/></g><path stroke='#a80' d='M210 18h20M210 26h20M210 34h20M210 42h20M210 50h20M210 58h20M210 66h20M210 74h20M210 82h20M240 18h20M240 26h20M240 34h20M240 42h20M240 50h20M240 58h20M240 66h20M240 74h20M240 82h20M270 18h20M270 26h20M270 34h20M270 42h20M270 50h20M270 58h20M270 66h20M270 74h20M270 82h20M300 18h20M300 26h20M300 34h20M300 42h20M300 50h20M300 58h20M300 66h20M300 74h20M300 82h20'/></svg>`;
const HOPS_24_PLUS_30_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 92'><path d='M12 60h336' stroke='#333' stroke-width='2'/><path stroke='#333' stroke-width='2' d='M30 53v14M105 53v14M180 53v14M255 53v14M330 53v14'/><path d='M30 54Q67.5 14 105 54M105 54Q142.5 14 180 54M180 54Q217.5 14 255 54' fill='none' stroke='#36c' stroke-width='3'/><path d='M255 54Q292.5 14 330 54' fill='none' stroke='#c22' stroke-width='3' stroke-dasharray='6 4'/><g font-size='11' fill='#333' text-anchor='middle'><text x='67.5' y='24'>+10</text><text x='142.5' y='24'>+10</text><text x='217.5' y='24'>+10</text><text x='292.5' y='24'>+10</text></g><g font-size='14' fill='#333' text-anchor='middle'><text x='30' y='84'>24</text><text x='105' y='84'>34</text><text x='180' y='84'>44</text><text x='255' y='84'>54</text><text x='330' y='84' fill='#c22' font-weight='bold'>?</text></g></svg>`;
const CLOCKS_10_AND_1030_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 100'><circle cx='50' cy='50' r='45' fill='#fff' stroke='#333' stroke-width='3'/><g font-size='9' fill='#333' text-anchor='middle'><text x='68.5' y='21.16'>1</text><text x='82.04' y='34.7'>2</text><text x='87' y='53.2'>3</text><text x='82.04' y='71.7'>4</text><text x='68.5' y='85.24'>5</text><text x='50' y='90.2'>6</text><text x='31.5' y='85.24'>7</text><text x='17.96' y='71.7'>8</text><text x='13' y='53.2'>9</text><text x='17.96' y='34.7'>10</text><text x='31.5' y='21.16'>11</text><text x='50' y='16.2'>12</text></g><line x1='50' y1='50' x2='34.41' y2='41' stroke='#c33' stroke-width='5'/><line x1='50' y1='50' x2='50' y2='22' stroke='#333' stroke-width='3'/><circle cx='50' cy='50' r='3' fill='#333'/><g transform='translate(120 0)'><circle cx='50' cy='50' r='45' fill='#fff' stroke='#333' stroke-width='3'/><g font-size='9' fill='#333' text-anchor='middle'><text x='68.5' y='21.16'>1</text><text x='82.04' y='34.7'>2</text><text x='87' y='53.2'>3</text><text x='82.04' y='71.7'>4</text><text x='68.5' y='85.24'>5</text><text x='50' y='90.2'>6</text><text x='31.5' y='85.24'>7</text><text x='17.96' y='71.7'>8</text><text x='13' y='53.2'>9</text><text x='17.96' y='34.7'>10</text><text x='31.5' y='21.16'>11</text><text x='50' y='16.2'>12</text></g><line x1='50' y1='50' x2='37.27' y2='37.27' stroke='#c33' stroke-width='5'/><line x1='50' y1='50' x2='50' y2='78' stroke='#333' stroke-width='3'/><circle cx='50' cy='50' r='3' fill='#333'/></g></svg>`;
const CLOCK_1130_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='45' fill='#fff' stroke='#333' stroke-width='3'/><g font-size='9' fill='#333' text-anchor='middle'><text x='68.5' y='21.16'>1</text><text x='82.04' y='34.7'>2</text><text x='87' y='53.2'>3</text><text x='82.04' y='71.7'>4</text><text x='68.5' y='85.24'>5</text><text x='50' y='90.2'>6</text><text x='31.5' y='85.24'>7</text><text x='17.96' y='71.7'>8</text><text x='13' y='53.2'>9</text><text x='17.96' y='34.7'>10</text><text x='31.5' y='21.16'>11</text><text x='50' y='16.2'>12</text></g><line x1='50' y1='50' x2='45.34' y2='32.61' stroke='#c33' stroke-width='5'/><line x1='50' y1='50' x2='50' y2='78' stroke='#333' stroke-width='3'/><circle cx='50' cy='50' r='3' fill='#333'/></svg>`;
const CLOCK_130_ZONE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='45' fill='#fff' stroke='#333' stroke-width='3'/><path d='M50 50L72 11.89A44 44 0 0 1 88.11 28Z' fill='#fd6'/><g font-size='9' fill='#333' text-anchor='middle'><text x='68.5' y='21.16'>1</text><text x='82.04' y='34.7'>2</text><text x='87' y='53.2'>3</text><text x='82.04' y='71.7'>4</text><text x='68.5' y='85.24'>5</text><text x='50' y='90.2'>6</text><text x='31.5' y='85.24'>7</text><text x='17.96' y='71.7'>8</text><text x='13' y='53.2'>9</text><text x='17.96' y='34.7'>10</text><text x='31.5' y='21.16'>11</text><text x='50' y='16.2'>12</text></g><line x1='50' y1='50' x2='62.73' y2='37.27' stroke='#c33' stroke-width='5'/><line x1='50' y1='50' x2='50' y2='78' stroke='#333' stroke-width='3'/><circle cx='50' cy='50' r='3' fill='#333'/></svg>`;
const CLOCK_5_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='45' fill='#fff' stroke='#333' stroke-width='3'/><g font-size='9' fill='#333' text-anchor='middle'><text x='68.5' y='21.16'>1</text><text x='82.04' y='34.7'>2</text><text x='87' y='53.2'>3</text><text x='82.04' y='71.7'>4</text><text x='68.5' y='85.24'>5</text><text x='50' y='90.2'>6</text><text x='31.5' y='85.24'>7</text><text x='17.96' y='71.7'>8</text><text x='13' y='53.2'>9</text><text x='17.96' y='34.7'>10</text><text x='31.5' y='21.16'>11</text><text x='50' y='16.2'>12</text></g><line x1='50' y1='50' x2='59' y2='65.59' stroke='#c33' stroke-width='5'/><line x1='50' y1='50' x2='50' y2='22' stroke='#333' stroke-width='3'/><circle cx='50' cy='50' r='3' fill='#333'/></svg>`;
const CLOCKS_ABC_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 120'><g font-size='14' font-weight='bold' fill='#333' text-anchor='middle'><text x='55' y='14'>A</text><text x='165' y='14'>B</text><text x='275' y='14'>C</text></g><g transform='translate(5 19)'><circle cx='50' cy='50' r='45' fill='#fff' stroke='#333' stroke-width='3'/><g font-size='9' fill='#333' text-anchor='middle'><text x='68.5' y='21.16'>1</text><text x='82.04' y='34.7'>2</text><text x='87' y='53.2'>3</text><text x='82.04' y='71.7'>4</text><text x='68.5' y='85.24'>5</text><text x='50' y='90.2'>6</text><text x='31.5' y='85.24'>7</text><text x='17.96' y='71.7'>8</text><text x='13' y='53.2'>9</text><text x='17.96' y='34.7'>10</text><text x='31.5' y='21.16'>11</text><text x='50' y='16.2'>12</text></g><line x1='50' y1='50' x2='32' y2='50' stroke='#c33' stroke-width='5'/><line x1='50' y1='50' x2='50' y2='22' stroke='#333' stroke-width='3'/><circle cx='50' cy='50' r='3' fill='#333'/></g><g transform='translate(115 19)'><circle cx='50' cy='50' r='45' fill='#fff' stroke='#333' stroke-width='3'/><g font-size='9' fill='#333' text-anchor='middle'><text x='68.5' y='21.16'>1</text><text x='82.04' y='34.7'>2</text><text x='87' y='53.2'>3</text><text x='82.04' y='71.7'>4</text><text x='68.5' y='85.24'>5</text><text x='50' y='90.2'>6</text><text x='31.5' y='85.24'>7</text><text x='17.96' y='71.7'>8</text><text x='13' y='53.2'>9</text><text x='17.96' y='34.7'>10</text><text x='31.5' y='21.16'>11</text><text x='50' y='16.2'>12</text></g><line x1='50' y1='50' x2='54.66' y2='32.61' stroke='#c33' stroke-width='5'/><line x1='50' y1='50' x2='50' y2='78' stroke='#333' stroke-width='3'/><circle cx='50' cy='50' r='3' fill='#333'/></g><g transform='translate(225 19)'><circle cx='50' cy='50' r='45' fill='#fff' stroke='#333' stroke-width='3'/><g font-size='9' fill='#333' text-anchor='middle'><text x='68.5' y='21.16'>1</text><text x='82.04' y='34.7'>2</text><text x='87' y='53.2'>3</text><text x='82.04' y='71.7'>4</text><text x='68.5' y='85.24'>5</text><text x='50' y='90.2'>6</text><text x='31.5' y='85.24'>7</text><text x='17.96' y='71.7'>8</text><text x='13' y='53.2'>9</text><text x='17.96' y='34.7'>10</text><text x='31.5' y='21.16'>11</text><text x='50' y='16.2'>12</text></g><line x1='50' y1='50' x2='67.39' y2='45.34' stroke='#c33' stroke-width='5'/><line x1='50' y1='50' x2='50' y2='78' stroke='#333' stroke-width='3'/><circle cx='50' cy='50' r='3' fill='#333'/></g></svg>`;
const POOL_CLOCKS_330_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 152'><rect x='120' y='3' width='90' height='28' rx='5' fill='#222'/><text x='165' y='24' font-size='20' fill='#7f7' text-anchor='middle' font-family='monospace'>3:30</text><g font-size='14' font-weight='bold' fill='#333' text-anchor='middle'><text x='55' y='46'>A</text><text x='165' y='46'>B</text><text x='275' y='46'>C</text></g><g transform='translate(5 50)'><circle cx='50' cy='50' r='45' fill='#fff' stroke='#333' stroke-width='3'/><g font-size='9' fill='#333' text-anchor='middle'><text x='68.5' y='21.16'>1</text><text x='82.04' y='34.7'>2</text><text x='87' y='53.2'>3</text><text x='82.04' y='71.7'>4</text><text x='68.5' y='85.24'>5</text><text x='50' y='90.2'>6</text><text x='31.5' y='85.24'>7</text><text x='17.96' y='71.7'>8</text><text x='13' y='53.2'>9</text><text x='17.96' y='34.7'>10</text><text x='31.5' y='21.16'>11</text><text x='50' y='16.2'>12</text></g><line x1='50' y1='50' x2='68' y2='50' stroke='#c33' stroke-width='5'/><line x1='50' y1='50' x2='50' y2='22' stroke='#333' stroke-width='3'/><circle cx='50' cy='50' r='3' fill='#333'/></g><g transform='translate(115 50)'><circle cx='50' cy='50' r='45' fill='#fff' stroke='#333' stroke-width='3'/><g font-size='9' fill='#333' text-anchor='middle'><text x='68.5' y='21.16'>1</text><text x='82.04' y='34.7'>2</text><text x='87' y='53.2'>3</text><text x='82.04' y='71.7'>4</text><text x='68.5' y='85.24'>5</text><text x='50' y='90.2'>6</text><text x='31.5' y='85.24'>7</text><text x='17.96' y='71.7'>8</text><text x='13' y='53.2'>9</text><text x='17.96' y='34.7'>10</text><text x='31.5' y='21.16'>11</text><text x='50' y='16.2'>12</text></g><line x1='50' y1='50' x2='67.39' y2='54.66' stroke='#c33' stroke-width='5'/><line x1='50' y1='50' x2='50' y2='78' stroke='#333' stroke-width='3'/><circle cx='50' cy='50' r='3' fill='#333'/></g><g transform='translate(225 50)'><circle cx='50' cy='50' r='45' fill='#fff' stroke='#333' stroke-width='3'/><g font-size='9' fill='#333' text-anchor='middle'><text x='68.5' y='21.16'>1</text><text x='82.04' y='34.7'>2</text><text x='87' y='53.2'>3</text><text x='82.04' y='71.7'>4</text><text x='68.5' y='85.24'>5</text><text x='50' y='90.2'>6</text><text x='31.5' y='85.24'>7</text><text x='17.96' y='71.7'>8</text><text x='13' y='53.2'>9</text><text x='17.96' y='34.7'>10</text><text x='31.5' y='21.16'>11</text><text x='50' y='16.2'>12</text></g><line x1='50' y1='50' x2='50' y2='68' stroke='#c33' stroke-width='5'/><line x1='50' y1='50' x2='78' y2='50' stroke='#333' stroke-width='3'/><circle cx='50' cy='50' r='3' fill='#333'/></g></svg>`;
const HEXAGON_FROM_TRAPEZOIDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 250 100'><polygon points='15,40 30,14 60,14 75,40' fill='#d55' stroke='#822' stroke-width='2'/><polygon points='15,58 75,58 60,84 30,84' fill='#d55' stroke='#822' stroke-width='2'/><path d='M95 49h38' stroke='#333' stroke-width='3'/><polygon points='133,43 145,49 133,55' fill='#333'/><polygon points='165,49 180,23 210,23 225,49' fill='#d55' stroke='#822' stroke-width='2'/><polygon points='165,49 225,49 210,75 180,75' fill='#d55' stroke='#822' stroke-width='2'/></svg>`;
const TRIANGLES_JOIN_CHOICES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 345 110'><polygon points='8,68 38,68 23,42' fill='#4b6' stroke='#274' stroke-width='2'/><polygon points='36,42 66,42 51,68' fill='#4b6' stroke='#274' stroke-width='2'/><path d='M80 55h20' stroke='#333' stroke-width='3'/><polygon points='100,49 112,55 100,61' fill='#333'/><g font-size='14' font-weight='bold' fill='#333' text-anchor='middle'><text x='150' y='16'>A</text><text x='225' y='16'>B</text><text x='298' y='16'>C</text></g><polygon points='124,86 176,86 150,41' fill='#fff' stroke='#333' stroke-width='2'/><polygon points='199,62 212,39.47 238,39.47 251,62 238,84.53 212,84.53' fill='#fff' stroke='#333' stroke-width='2'/><polygon points='275,75 305,75 320,49 290,49' fill='#fff' stroke='#333' stroke-width='2'/></svg>`;
const HEXAGON_FILL_PIECES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 245 112'><polygon points='15,32 30,6 60,6 75,32' fill='#d55' stroke='#822' stroke-width='2'/><polygon points='22,42 52,42 67,68 37,68' fill='#59d' stroke='#247' stroke-width='2'/><polygon points='30,80 60,80 45,106' fill='#4b6' stroke='#274' stroke-width='2'/><polygon points='160,56 175,30 205,30 220,56 205,82 175,82' fill='none' stroke='#666' stroke-width='2' stroke-dasharray='6 4'/><path d='M160 56h60M190 56l15 26' fill='none' stroke='#666' stroke-width='2' stroke-dasharray='6 4'/></svg>`;
const HOUSE_JOIN_CHOICES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 115'><g font-size='14' font-weight='bold' fill='#333' text-anchor='middle'><text x='50' y='15'>A</text><text x='160' y='15'>B</text><text x='270' y='15'>C</text></g><rect x='30' y='66' width='40' height='40' fill='#f93' stroke='#840' stroke-width='2'/><polygon points='30,54 70,54 50,24' fill='#4b6' stroke='#274' stroke-width='2'/><rect x='140' y='66' width='40' height='40' fill='#f93' stroke='#840' stroke-width='2'/><polygon points='140,82 180,82 160,52' fill='#4b6' stroke='#274' stroke-width='2' fill-opacity='.75'/><rect x='250' y='66' width='40' height='40' fill='#f93' stroke='#840' stroke-width='2'/><polygon points='250,66 290,66 270,36' fill='#4b6' stroke='#274' stroke-width='2'/></svg>`;
const HEXAGON_FIVE_TRIANGLES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 290 112'><polygon points='30,56 45,30 75,30 90,56 75,82 45,82' fill='none' stroke='#666' stroke-width='2' stroke-dasharray='6 4'/><polygon points='60,56 30,56 45,30' fill='#4b6' stroke='#274' stroke-width='2'/><polygon points='60,56 45,30 75,30' fill='#4b6' stroke='#274' stroke-width='2'/><polygon points='60,56 75,30 90,56' fill='#4b6' stroke='#274' stroke-width='2'/><polygon points='60,56 90,56 75,82' fill='#4b6' stroke='#274' stroke-width='2'/><polygon points='60,56 75,82 45,82' fill='#4b6' stroke='#274' stroke-width='2'/><polygon points='125,69 155,69 140,43' fill='#4b6' stroke='#274' stroke-width='2'/><rect x='172' y='41' width='30' height='30' fill='#f93' stroke='#840' stroke-width='2'/><polygon points='220,69 235,43 265,43 280,69' fill='#d55' stroke='#822' stroke-width='2'/></svg>`;
const QUILT_DIAMONDS_CHOICES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 370 125'><polygon points='54.5,55.93 24.5,55.93 39.5,29.93 69.5,29.93' fill='#e9a' stroke='#935' stroke-width='2'/><path d='M54.5 55.93L39.5 29.93' stroke='#555' stroke-width='1' stroke-dasharray='3 2'/><polygon points='65,62 80,36 95,62 80,88' fill='#7cc' stroke='#277' stroke-width='2'/><path d='M65 62L95 62' stroke='#555' stroke-width='1' stroke-dasharray='3 2'/><polygon points='54.5,68.07 69.5,94.07 39.5,94.07 24.5,68.07' fill='#fd6' stroke='#a80' stroke-width='2'/><path d='M54.5 68.07L39.5 94.07' stroke='#555' stroke-width='1' stroke-dasharray='3 2'/><path d='M108 62h20' stroke='#333' stroke-width='3'/><polygon points='128,56 140,62 128,68' fill='#333'/><g font-size='14' font-weight='bold' fill='#333' text-anchor='middle'><text x='178' y='20'>A</text><text x='259' y='20'>B</text><text x='333' y='20'>C</text></g><polygon points='152,88 204,88 178,43' fill='#fff' stroke='#333' stroke-width='2'/><polygon points='220,88 272,88 298,43 246,43' fill='#fff' stroke='#333' stroke-width='2'/><polygon points='307,66 320,43.47 346,43.47 359,66 346,88.53 320,88.53' fill='#fff' stroke='#333' stroke-width='2'/></svg>`;
const TRAPEZOID_FILL_CHOICES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 335 125'><polygon points='137,34 152,8 182,8 197,34' fill='none' stroke='#666' stroke-width='2' stroke-dasharray='6 4'/><g font-size='14' font-weight='bold' fill='#333' text-anchor='middle'><text x='55' y='62'>A</text><text x='165' y='62'>B</text><text x='278' y='62'>C</text></g><polygon points='20,104 50,104 35,78' fill='#4b6' stroke='#274' stroke-width='2'/><polygon points='60,104 90,104 75,78' fill='#4b6' stroke='#274' stroke-width='2'/><polygon points='122,104 152,104 167,78 137,78' fill='#59d' stroke='#247' stroke-width='2'/><polygon points='178,104 208,104 193,78' fill='#4b6' stroke='#274' stroke-width='2'/><polygon points='230,104 260,104 275,78 245,78' fill='#59d' stroke='#247' stroke-width='2'/><polygon points='282,104 312,104 327,78 297,78' fill='#59d' stroke='#247' stroke-width='2'/></svg>`;
const OA_PARTS_COMPARE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 380 120'><rect x='4' y='4' width='178' height='112' rx='6' fill='#faf8f2' stroke='#bbb'/><text x='93' y='20' font-size='11' font-weight='bold' fill='#333' text-anchor='middle'>5 + □ = 12 (whole is 12)</text><g fill='#36c'><circle cx='22' cy='46' r='8'/><circle cx='44' cy='46' r='8'/><circle cx='66' cy='46' r='8'/><circle cx='88' cy='46' r='8'/><circle cx='110' cy='46' r='8'/></g><g fill='#fa3' stroke='#950' stroke-width='1.5'><circle cx='22' cy='76' r='8'/><circle cx='44' cy='76' r='8'/><circle cx='66' cy='76' r='8'/><circle cx='88' cy='76' r='8'/><circle cx='110' cy='76' r='8'/><circle cx='132' cy='76' r='8'/><circle cx='154' cy='76' r='8'/></g><text x='93' y='105' font-size='11' fill='#333' text-anchor='middle'>5 blue + 7 yellow = 12</text><rect x='194' y='4' width='182' height='112' rx='6' fill='#faf8f2' stroke='#bbb'/><text x='285' y='20' font-size='11' font-weight='bold' fill='#333' text-anchor='middle'>Compare: 11 and 7</text><g fill='#4a6'><circle cx='208' cy='44' r='6'/><circle cx='223' cy='44' r='6'/><circle cx='238' cy='44' r='6'/><circle cx='253' cy='44' r='6'/><circle cx='268' cy='44' r='6'/><circle cx='283' cy='44' r='6'/><circle cx='298' cy='44' r='6'/><circle cx='316' cy='44' r='6'/><circle cx='332' cy='44' r='6'/><circle cx='348' cy='44' r='6'/><circle cx='364' cy='44' r='6'/></g><g stroke='#888' stroke-dasharray='2 2'><line x1='208' y1='51' x2='208' y2='69'/><line x1='223' y1='51' x2='223' y2='69'/><line x1='238' y1='51' x2='238' y2='69'/><line x1='253' y1='51' x2='253' y2='69'/><line x1='268' y1='51' x2='268' y2='69'/><line x1='283' y1='51' x2='283' y2='69'/><line x1='298' y1='51' x2='298' y2='69'/></g><g fill='#e94'><circle cx='208' cy='76' r='6'/><circle cx='223' cy='76' r='6'/><circle cx='238' cy='76' r='6'/><circle cx='253' cy='76' r='6'/><circle cx='268' cy='76' r='6'/><circle cx='283' cy='76' r='6'/><circle cx='298' cy='76' r='6'/></g><rect x='308' y='34' width='64' height='20' rx='4' fill='none' stroke='#c33' stroke-width='1.5' stroke-dasharray='4 2'/><text x='285' y='105' font-size='11' fill='#333' text-anchor='middle'>11 − 7 = 4 extra</text></svg>`;
const OA_COMPARE_STARS_10_VS_4_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 190 182'><g fill='#fb2' stroke='#960' stroke-width='1.5'><rect x='46' y='28' width='24' height='13'/><rect x='46' y='41' width='24' height='13'/><rect x='46' y='54' width='24' height='13'/><rect x='46' y='67' width='24' height='13'/><rect x='46' y='80' width='24' height='13'/><rect x='46' y='93' width='24' height='13'/><rect x='46' y='106' width='24' height='13'/><rect x='46' y='119' width='24' height='13'/><rect x='46' y='132' width='24' height='13'/><rect x='46' y='145' width='24' height='13'/></g><g fill='#48d' stroke='#248' stroke-width='1.5'><rect x='118' y='106' width='24' height='13'/><rect x='118' y='119' width='24' height='13'/><rect x='118' y='132' width='24' height='13'/><rect x='118' y='145' width='24' height='13'/></g><line x1='38' y1='106' x2='152' y2='106' stroke='#888' stroke-width='1.5' stroke-dasharray='4 3'/><g font-size='12' font-weight='bold' fill='#333' text-anchor='middle'><text x='58' y='174'>Ava</text><text x='130' y='174'>Sam</text></g></svg>`;
const MARBLES_12_VS_7_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 95'><text x='8' y='32' font-size='11' font-weight='bold' fill='#333'>Noah</text><g fill='#3a7' stroke='#153'><circle cx='55' cy='28' r='8'/><circle cx='78' cy='28' r='8'/><circle cx='101' cy='28' r='8'/><circle cx='124' cy='28' r='8'/><circle cx='147' cy='28' r='8'/><circle cx='170' cy='28' r='8'/><circle cx='193' cy='28' r='8'/><circle cx='216' cy='28' r='8'/><circle cx='239' cy='28' r='8'/><circle cx='262' cy='28' r='8'/><circle cx='285' cy='28' r='8'/><circle cx='308' cy='28' r='8'/></g><g stroke='#888' stroke-dasharray='3 2'><line x1='55' y1='38' x2='55' y2='58'/><line x1='78' y1='38' x2='78' y2='58'/><line x1='101' y1='38' x2='101' y2='58'/><line x1='124' y1='38' x2='124' y2='58'/><line x1='147' y1='38' x2='147' y2='58'/><line x1='170' y1='38' x2='170' y2='58'/><line x1='193' y1='38' x2='193' y2='58'/></g><text x='8' y='72' font-size='11' font-weight='bold' fill='#333'>Talia</text><g fill='#e94' stroke='#840'><circle cx='55' cy='68' r='8'/><circle cx='78' cy='68' r='8'/><circle cx='101' cy='68' r='8'/><circle cx='124' cy='68' r='8'/><circle cx='147' cy='68' r='8'/><circle cx='170' cy='68' r='8'/><circle cx='193' cy='68' r='8'/></g></svg>`;
const CLOCK_LIBRARY_230_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='45' fill='#fff' stroke='#333' stroke-width='3'/><g font-size='9' fill='#333' text-anchor='middle'><text x='68.5' y='21.16'>1</text><text x='82.04' y='34.7'>2</text><text x='87' y='53.2'>3</text><text x='82.04' y='71.7'>4</text><text x='68.5' y='85.24'>5</text><text x='50' y='90.2'>6</text><text x='31.5' y='85.24'>7</text><text x='17.96' y='71.7'>8</text><text x='13' y='53.2'>9</text><text x='17.96' y='34.7'>10</text><text x='31.5' y='21.16'>11</text><text x='50' y='16.2'>12</text></g><line x1='50' y1='50' x2='67.39' y2='45.34' stroke='#c33' stroke-width='5'/><line x1='50' y1='50' x2='50' y2='78' stroke='#333' stroke-width='3'/><circle cx='50' cy='50' r='3' fill='#333'/></svg>`;
const CLOCK_SET_430_ZONES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 210 110'><rect x='5' y='38' width='64' height='30' rx='5' fill='#222'/><text x='37' y='59' font-size='18' fill='#7f7' text-anchor='middle' font-family='monospace'>4:30</text><g transform='translate(95 5)'><circle cx='50' cy='50' r='45' fill='#fff' stroke='#333' stroke-width='3'/><g font-size='9' fill='#333' text-anchor='middle'><text x='68.5' y='21.16'>1</text><text x='82.04' y='34.7'>2</text><text x='87' y='53.2'>3</text><text x='82.04' y='71.7'>4</text><text x='68.5' y='85.24'>5</text><text x='50' y='90.2'>6</text><text x='31.5' y='85.24'>7</text><text x='17.96' y='71.7'>8</text><text x='13' y='53.2'>9</text><text x='17.96' y='34.7'>10</text><text x='31.5' y='21.16'>11</text><text x='50' y='16.2'>12</text></g><circle cx='50' cy='50' r='3' fill='#333'/></g></svg>`;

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
  countOn:
    "Choosing between two totals shows counting on to add; the wrong total is what counting the first number twice gives. Saying the count is not asked, and a guess is right one time in two.",
  story:
    "Choosing between two answers shows solving this story; the wrong answer comes from using the other operation. Saying or writing the answer is not asked, and a guess is right one time in two.",
  boxEquation:
    "Choosing between two box equations shows telling which one matches the story; the wrong one adds the two numbers given. Writing an equation is not asked, and a guess is right one time in two.",
  tensOnes:
    "Choosing between two answers shows reading tens and ones; the wrong answer swaps the tens and the ones. Building or writing the number is not asked, and a guess is right one time in two.",
  addTens:
    "Choosing between two sums shows adding tens to a two-digit number; the wrong sum adds the tens as ones. Writing the sum is not asked, and a guess is right one time in two.",
  clock:
    "Choosing between two times shows reading the hour and minute hands; the wrong time is a common misreading. Saying, writing or setting the time is not asked, and a guess is right one time in two.",
  shapes:
    "Choosing between two answers shows telling how shapes fit together with no gap or overlap. Moving the pieces by hand is not asked, and a guess is right one time in two.",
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
  id: "math-1-fall-2026",
  title: "Math — Grade 1 — Fall 2026",
  version: "2.1.0",
  schemaVersion: 1,
  subject: "math",
  gradeBand: "1",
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
        "Full spoken and written prompts with base-ten blocks, counters, and clock visuals beside every problem; learners respond by selecting, speaking, dragging, or drawing without additional scaffolds.",
      supports: ["read-aloud prompt audio", "visual math models beside every problem"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Word problems are read one sentence at a time with the key numbers highlighted; a modeled example precedes each practice item, choice sets stay at three or fewer, and extra thinking time is always on.",
      supports: [
        "one-sentence-at-a-time problem reading",
        "key numbers highlighted in prompts",
        "modeled example before each item",
      ],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Every assessed item accepts a single number word or a touch; prompts are re-authored to ask for one word instead of an explanation, and counting evidence comes from touch-counting.",
      supports: ["single-number answer stems", "touch-to-count highlighting on counters and rods"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by tapping, dragging, or pointing; sums come from tapping each counter, place value from dragging rods and cubes, and clock reading from tapping answer cards — never from speech.",
      supports: ["tap-each-object counting overlay", "drag-to-build block and shape boards"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to real-object routines with a facilitator: joining and separating counters, loading ten-trains of linking cubes, and fitting foam shapes into trays; evidence is observed from the learner's reaching, placing, and handing actions rather than symbol selection.",
      supports: [
        "physical counter, linking-cube, and foam-shape kits mirrored on screen",
        "facilitator co-engagement script with observable-response checklist",
      ],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-counters-8-plus-5",
      kind: "inline_svg",
      src: COUNTERS_8_PLUS_5_SVG,
      alt: "A row of eight red counters above a row of five blue counters.",
    },
    {
      id: "img-rods-34",
      kind: "inline_svg",
      src: RODS_34_SVG,
      alt: "Three orange ten-rods, each split into ten segments, next to four green ones cubes — base-ten blocks showing 34.",
    },
    {
      id: "img-rods-52",
      kind: "inline_svg",
      src: RODS_52_SVG,
      alt: "Five orange ten-rods, each split into ten segments, next to two green ones cubes — base-ten blocks showing 52.",
    },
    {
      id: "img-clock-3",
      kind: "inline_svg",
      src: CLOCK_3_SVG,
      alt: "An analog clock with the short red hour hand pointing at 3 and the long minute hand pointing straight up at 12.",
    },
    {
      id: "img-clock-830",
      kind: "inline_svg",
      src: CLOCK_830_SVG,
      alt: "An analog clock with the long minute hand pointing down at 6 and the short red hour hand partway between 8 and 9.",
    },
    {
      id: "img-square-from-triangles",
      kind: "inline_svg",
      src: SQUARE_FROM_TRIANGLES_SVG,
      alt: "Two right triangles, an arrow, and a dashed square outline with a dashed diagonal showing where the two triangles fit together to make the square.",
    },
    {
      id: "img-cubes-13-minus-5",
      kind: "inline_svg",
      src: CUBES_13_MINUS_5_SVG,
      alt: "Thirteen green squares in two rows; five of them are crossed out with red X marks, leaving eight plain squares.",
    },
    {
      id: "img-frog-counters-7-plus-4",
      kind: "inline_svg",
      src: FROG_COUNTERS_7_PLUS_4_SVG,
      alt: "Seven dark-green frog counters in a row on a brown log, and four light-green frog counters in two rows of two beside the log.",
    },
    {
      id: "img-rods-47",
      kind: "inline_svg",
      src: RODS_47_SVG,
      alt: "Four orange ten-rods, each split into ten segments, next to seven green ones cubes — base-ten blocks showing 47.",
    },
    {
      id: "img-rods-58",
      kind: "inline_svg",
      src: RODS_58_SVG,
      alt: "Five orange ten-rods, each split into ten segments, next to eight green ones cubes — base-ten blocks showing 58.",
    },
    {
      id: "img-bundle-13",
      kind: "inline_svg",
      src: BUNDLE_13_SVG,
      alt: "Thirteen loose green cubes: ten in a row inside a dashed red ring and three more below. An arrow points to one orange ten-rod next to three loose green cubes.",
    },
    {
      id: "img-trays-42",
      kind: "inline_svg",
      src: TRAYS_42_SVG,
      alt: "Three trays of base-ten blocks labeled A, B and C. Tray A holds two ten-rods and four ones cubes. Tray B holds four ten-rods and two ones cubes. Tray C holds six ones cubes and no rods.",
    },
    {
      id: "img-rods-34-plus-20",
      kind: "inline_svg",
      src: RODS_34_PLUS_20_SVG,
      alt: "Base-ten blocks for 34 plus 20: three orange ten-rods and four green ones cubes, a plus sign, then two yellow ten-rods.",
    },
    {
      id: "img-rods-43-plus-30",
      kind: "inline_svg",
      src: RODS_43_PLUS_30_SVG,
      alt: "Base-ten blocks for 43 plus 30: four orange ten-rods and three green ones cubes, a plus sign, then three yellow ten-rods.",
    },
    {
      id: "img-rods-36-plus-40",
      kind: "inline_svg",
      src: RODS_36_PLUS_40_SVG,
      alt: "Base-ten blocks for 36 plus 40: three orange ten-rods and six green ones cubes, a plus sign, then four yellow ten-rods.",
    },
    {
      id: "img-hops-24-plus-30",
      kind: "inline_svg",
      src: HOPS_24_PLUS_30_SVG,
      alt: "A number line with three blue hops of ten, from 24 to 34 to 44 to 54, each labeled plus 10, and then one more dashed red hop of ten from 54 to a question mark.",
    },
    {
      id: "img-clocks-10-and-half-past-10",
      kind: "inline_svg",
      src: CLOCKS_10_AND_1030_SVG,
      alt: "Two analog clocks with all twelve numbers. On the first, the long hand points straight up at 12 and the short red hand points at 10. On the second, the long hand points down at 6 and the short red hand is halfway between 10 and 11.",
    },
    {
      id: "img-clock-half-past-11",
      kind: "inline_svg",
      src: CLOCK_1130_SVG,
      alt: "An analog clock with all twelve numbers: the long hand points down at 6 and the short red hand is halfway between 11 and 12.",
    },
    {
      id: "img-clock-half-past-1-zone",
      kind: "inline_svg",
      src: CLOCK_130_ZONE_SVG,
      alt: "An analog clock with all twelve numbers and the space between 1 and 2 colored yellow. The short red hand is inside the yellow space, halfway between 1 and 2, and the long hand points down at 6.",
    },
    {
      id: "img-clock-5",
      kind: "inline_svg",
      src: CLOCK_5_SVG,
      alt: "An analog clock with all twelve numbers: the long hand points straight up at 12 and the short red hand points at 5.",
    },
    {
      id: "img-clocks-abc",
      kind: "inline_svg",
      src: CLOCKS_ABC_SVG,
      alt: "Three analog clocks labeled A, B and C. Clock A: the long hand points at 12 and the short red hand points at 9. Clock B: the long hand points at 6 and the short red hand is just past 12, halfway to 1. Clock C: the long hand points at 6 and the short red hand is halfway between 2 and 3.",
    },
    {
      id: "img-pool-clocks-330",
      kind: "inline_svg",
      src: POOL_CLOCKS_330_SVG,
      alt: "A digital sign showing 3:30 above three analog clocks labeled A, B and C. Clock A: the long hand points at 12 and the short red hand points at 3. Clock B: the long hand points at 6 and the short red hand is halfway between 3 and 4. Clock C: the short red hand points at 6 and the long hand points at 3.",
    },
    {
      id: "img-hexagon-from-trapezoids",
      kind: "inline_svg",
      src: HEXAGON_FROM_TRAPEZOIDS_SVG,
      alt: "Two red trapezoids, one above the other with a gap between them, then an arrow pointing to the same two trapezoids pushed together along their long sides to make one hexagon.",
    },
    {
      id: "img-triangles-join-choices",
      kind: "inline_svg",
      src: TRIANGLES_JOIN_CHOICES_SVG,
      alt: "Two green triangles side by side, one pointing up and one pointing down, then an arrow and three outlines: A is a large triangle, B is a hexagon and C is a four-sided diamond (a rhombus).",
    },
    {
      id: "img-hexagon-fill-pieces",
      kind: "inline_svg",
      src: HEXAGON_FILL_PIECES_SVG,
      alt: "On the left, three pattern blocks: a red trapezoid, a blue rhombus and a green triangle. On the right, a dashed hexagon outline split by dashed lines into a trapezoid space across the top, a rhombus space at the bottom left and a triangle space at the bottom right.",
    },
    {
      id: "img-house-join-choices",
      kind: "inline_svg",
      src: HOUSE_JOIN_CHOICES_SVG,
      alt: "Three pictures of an orange square and a green triangle, labeled A, B and C. In A the triangle floats above the square with a gap between them. In B the triangle is pushed down so it overlaps the top of the square. In C the triangle sits exactly on the top side of the square, making one house shape.",
    },
    {
      id: "img-hexagon-five-triangles",
      kind: "inline_svg",
      src: HEXAGON_FIVE_TRIANGLES_SVG,
      alt: "A dashed hexagon outline with five green triangles fitted inside and one triangle-shaped space still empty. Beside it are three loose pieces: a green triangle, an orange square and a red trapezoid.",
    },
    {
      id: "img-quilt-diamonds-choices",
      kind: "inline_svg",
      src: QUILT_DIAMONDS_CHOICES_SVG,
      alt: "Three diamond-shaped quilt patches — pink, teal and yellow — each with a dashed seam showing it is made of two triangles, sitting close together around one point. An arrow points to three outlines: A is a triangle, B is a larger slanted diamond and C is a hexagon.",
    },
    {
      id: "img-trapezoid-fill-choices",
      kind: "inline_svg",
      src: TRAPEZOID_FILL_CHOICES_SVG,
      alt: "A dashed trapezoid outline at the top. Below it are three sets of pattern blocks: set A is two green triangles, set B is one blue rhombus and one green triangle, and set C is two blue rhombuses.",
    },
    {
      id: "img-oa-parts-compare-models",
      kind: "inline_svg",
      src: OA_PARTS_COMPARE_SVG,
      alt: "Two panels side by side. Left panel shows 5 blue dots and 7 yellow dots making 12 total, labeled 5 + box = 12. Right panel shows 11 green dots lined up above 7 orange dots with matching lines on the first 7 and 4 extra dots inside a dashed box.",
    },
    {
      id: "img-oa-compare-stars-10-vs-4",
      kind: "inline_svg",
      src: OA_COMPARE_STARS_10_VS_4_SVG,
      alt: "Two vertical cube towers side by side: Ava has a tower of ten yellow cubes and Sam has a tower of four blue cubes, with a dashed line across at the height of Sam's four cubes.",
    },
    {
      id: "img-marbles-12-vs-7",
      kind: "inline_svg",
      src: MARBLES_12_VS_7_SVG,
      alt: "Twelve green marbles lined up in a top row labeled Noah above seven orange marbles in a bottom row labeled Talia, with dashed lines matching the first seven marbles in each row.",
    },
    {
      id: "img-clock-library-230",
      kind: "inline_svg",
      src: CLOCK_LIBRARY_230_SVG,
      alt: "An analog clock with all twelve numbers: the long minute hand points down at 6 and the short red hour hand sits halfway between 2 and 3.",
    },
    {
      id: "img-clock-set-430-zones",
      kind: "inline_svg",
      src: CLOCK_SET_430_ZONES_SVG,
      alt: "A digital sign showing 4:30 next to an analog clock face with all twelve numbers and no hands yet.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "math-1-inst-01",
      title: "Counting on to add",
      skillId: "ccss-math.1.OA.A.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Today we learn an adding strategy called counting on. Maya has 8 red counters and finds 5 blue ones. Instead of counting everything from one, we hold the bigger number in our head — EIGHT — and count on the blue counters: nine, ten, eleven, twelve, thirteen. So 8 plus 5 is 13!",
      difficulty: "intro",
      assetRefs: ["img-counters-8-plus-5"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Watch. Big number first: eight. Now count on: nine, ten, eleven, twelve, thirteen.",
            responseMode: "pointing",
            supports: ["each blue counter highlights as it is counted", "single-word count-along"],
          },
          NON_VERBAL: reviewed(nvWatch(
            "8 red counters. Start at 8 and count on the 5 blue ones: 9, 10, 11, 12, 13.",
            "A worked example of counting on from 8 to find 8 + 5 = 13. No response is scored.",
          )),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set eight red counters in a fixed row and hand the learner five blue counters one at a time; guide the learner to drop each blue counter into a bowl as the screen counts on from eight.",
            responseMode: "manipulation",
            supports: ["physical counter kit", "facilitator co-engagement script"],
          },
        },
      },
    },
    {
      id: "math-1-inst-02",
      title: "Tens and ones inside a number",
      skillId: "ccss-math.1.NBT.B.2",
      type: "narration",
      phase: "instruction",
      prompt:
        "Two-digit numbers hide bundles of ten inside! The number 34 is made of 3 tens and 4 ones. Look at the blocks: each long rod is one bundle of ten, so we count 10, 20, 30 — then the little cubes: 31, 32, 33, 34. Always count the tens first, then the ones.",
      difficulty: "intro",
      assetRefs: ["img-rods-34"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Look. Rods are tens: ten, twenty, thirty. Cubes are ones: thirty-one, thirty-two, thirty-three, thirty-four.",
            responseMode: "pointing",
            supports: ["one block highlights at a time", "number word spoken and printed"],
          },
          NON_VERBAL: reviewed(nvWatch(
            "3 rods: 10, 20, 30. 4 cubes: 31, 32, 33, 34. 3 tens and 4 ones make 34.",
            "A worked example showing 34 as 3 tens and 4 ones. No response is scored.",
          )),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner three linking-cube trains of ten and four loose cubes; guide them to place each train on the tens mat and each loose cube on the ones mat as the screen counts.",
            responseMode: "manipulation",
            supports: ["linking-cube trains and sorting mats", "hand-over-hand fading prompts"],
          },
        },
      },
    },
    // ── instruction added in 2.1.0 (K12-7, agent-authored) ──
    {
      id: "math-1-add-inst-01",
      title: "Add tens with place value: 34 + 20",
      skillId: "ccss-math.1.NBT.C.4",
      type: "narration",
      phase: "instruction",
      prompt:
        "You already know that 34 is 3 tens and 4 ones. Now we use that to add! To find 34 + 20, think of 20 as 2 more rods of ten. Slide the 2 new rods next to the 3 rods: 3 tens and 2 tens make 5 tens. I check the ones cubes: no new cubes came, so the ones stay at 4. 5 tens and 4 ones is 54. So 34 + 20 = 54 — only the tens place changed, because we only added tens.",
      difficulty: "intro",
      assetRefs: ["img-rods-34-plus-20"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Look. 34 is three rods and four cubes. Two more rods come: thirty-four, forty-four, fifty-four. The cubes stay four.",
            responseMode: "pointing",
            supports: ["each new rod highlights as it is counted", "number word spoken and printed"],
          },
          NON_VERBAL: reviewed(nvWatch(
            "34 is 3 tens and 4 ones. Add 2 tens: 5 tens and 4 ones. 34 + 20 = 54.",
            "A worked example: adding 2 tens to 34 changes only the tens. No response is scored.",
          )),
        },
      },
    },
    {
      id: "math-1-time-inst-01",
      title: "Two hands tell the time",
      skillId: "ccss-math.1.MD.B.3",
      type: "narration",
      phase: "instruction",
      prompt:
        "A clock has two hands. The SHORT hand tells the hour. The LONG hand tells us if it is o'clock or half past. Look at the first clock: the long hand points straight up at 12, so it is an o'clock time, and the short hand points at 10 — it is 10 o'clock. Now look at the second clock: the long hand has gone halfway around, down to the 6. That means half past. The short hand has moved too — it sits between 10 and 11. I check which number the short hand has already passed: it passed 10, so the time is half past 10. On a digital clock these two times look like 10:00 and 10:30.",
      difficulty: "intro",
      assetRefs: ["img-clocks-10-and-half-past-10"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Short hand: the hour. Long hand on 12: o'clock. Ten o'clock. Long hand on 6: half past. Short hand just past 10: half past ten.",
            responseMode: "pointing",
            supports: ["one hand pulses at a time", "time words spoken and printed"],
          },
          NON_VERBAL: reviewed(nvWatch(
            "The short hand shows the hour. Long hand at 12: 10 o'clock. Long hand at 6: half past 10.",
            "A worked example of reading 10 o'clock and half past 10 from the two hands. No response is scored.",
          )),
        },
      },
    },
    {
      id: "math-1-geo-inst-01",
      title: "Shapes join to make new shapes",
      skillId: "ccss-math.1.G.A.2",
      type: "narration",
      phase: "instruction",
      prompt:
        "Shapes can be put together to make a brand-new shape. Watch: here are two red trapezoids. I slide them together so their long sides touch all the way along. I check two things. Is there a gap between them? No. Does one piece sit on top of the other? No. So the two trapezoids now make ONE new shape. I count its sides: one, two, three, four, five, six. Six sides — the two trapezoids made a hexagon.",
      difficulty: "intro",
      assetRefs: ["img-hexagon-from-trapezoids"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Two trapezoids. Slide together. No gap. No overlap. One new shape: a hexagon.",
            responseMode: "pointing",
            supports: ["pieces slide together slowly on screen", "shape name spoken and printed"],
          },
          NON_VERBAL: reviewed(nvWatch(
            "Two trapezoids slide together. No gap, no overlap. Count the sides: 6. They make a hexagon.",
            "A worked example of joining two trapezoids into a hexagon. No response is scored.",
          )),
        },
      },
    },
    {
      id: "math-1-oa-inst-02",
      title: "Find a missing part, compare two groups, and write the box equation",
      skillId: "ccss-math.1.OA.A.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "We can also use a box □ to show a missing number in a story. Look at the first picture: 12 dots are in a box — 5 are blue and the rest are yellow. We write 5 + □ = 12, then count on from 5 to 12: seven yellow dots! Now look at the second picture to compare two groups: 11 green dots and 7 orange dots. Match each orange dot to a green partner — 7 match, and 4 extra green dots have no partner. So 11 − 7 = 4: there are 4 more green dots than orange dots.",
      difficulty: "intro",
      assetRefs: ["img-oa-parts-compare-models"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "5 blue and □ yellow make 12: box is 7. Compare 11 and 7: 4 extra.",
            responseMode: "pointing",
            supports: ["partner lines highlight one at a time", "box equation shown and read aloud"],
          },
          NON_VERBAL: reviewed(nvWatch(
            "5 + □ = 12. Count on from 5 to 12: □ is 7. Then 11 green, 7 orange: 4 extra green.",
            "A worked example of finding a missing part (5 + □ = 12) and comparing 11 with 7. No response is scored.",
          )),
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "math-1-guided-01",
      title: "Count on together: 8 + 5",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's use counting on together. Put 8 in your head, then touch each blue counter as we say: nine, ten, eleven, twelve, thirteen. How many counters are there in all?",
      difficulty: "intro",
      assetRefs: ["img-counters-8-plus-5"],
      choices: [
        { id: "c12", label: "12", correct: false },
        { id: "c13", label: "13", correct: true },
        { id: "c14", label: "14", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Count on from eight. Tap the total.",
            responseMode: "pointing",
            supports: ["counters highlight one at a time", "number choices read aloud on touch"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "8 in your head. Count on the 5 blue counters. How many in all?",
            [distractor("c12", "12"), correct("c13", "13")],
            NV_NOTE.countOn,
            ["each blue counter can be tapped to mark it, with no spoken count"],
          )),
        },
      },
    },
    {
      id: "math-1-guided-02",
      title: "Read the base-ten blocks",
      skillId: "ccss-math.1.NBT.B.2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Count the blocks with me: 10, 20, 30 for the rods, then 31, 32, 33, 34 for the cubes. Which number do these blocks show?",
      difficulty: "core",
      assetRefs: ["img-rods-34"],
      choices: [
        { id: "c34", label: "34", correct: true },
        { id: "c43", label: "43", correct: false },
        { id: "c7", label: "7", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "math-1-guided-03",
      title: "Read the o'clock time together",
      skillId: "ccss-math.1.MD.B.3",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's read this clock together. The SHORT hand tells the hour — it points to 3. The LONG hand points straight up to 12, so it is exactly an o'clock time. Tap the time this clock shows.",
      difficulty: "core",
      assetRefs: ["img-clock-3"],
      choices: [
        { id: "t3", label: "3 o'clock", correct: true },
        { id: "t12", label: "12 o'clock", correct: false },
        { id: "t330", label: "Half past 3", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Short hand on 3. Tap the time.",
            responseMode: "pointing",
            supports: ["hour hand pulses red", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "The short hand points to 3. The long hand points to 12. What time is it?",
            [correct("t3", "3 o'clock"), distractor("t12", "12 o'clock")],
            NV_NOTE.clock,
            ["the hour hand is shown in red"],
          )),
        },
      },
    },
    // ── guided practice added in 2.1.0 (K12-7, agent-authored) ──
    {
      id: "math-1-tens-guided-01",
      title: "Read the blocks together: tens, then ones",
      skillId: "ccss-math.1.NBT.B.2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's read these blocks together. I'll count the rods by tens: 10, 20, 30, 40. Now you count on with the loose cubes, one at a time, starting after 40. Which number do the blocks show?",
      difficulty: "core",
      assetRefs: ["img-rods-47"],
      choices: [
        { id: "c74", label: "74", correct: false },
        { id: "c47", label: "47", correct: true },
        { id: "c11", label: "11", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Rods are tens: ten, twenty, thirty, forty. Count on the cubes. Tap the number.",
            responseMode: "pointing",
            supports: ["rods highlight during the tens count", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "4 rods: 10, 20, 30, 40. Now count on the cubes. What number do the blocks show?",
            [distractor("c74", "74"), correct("c47", "47")],
            NV_NOTE.tensOnes,
          )),
        },
      },
    },
    {
      id: "math-1-add-guided-01",
      title: "Add tens together: 43 + 30",
      skillId: "ccss-math.1.NBT.C.4",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's add 43 + 30 together. 43 is 4 tens and 3 ones, and 30 is 3 more rods of ten. Count all the rods with me: 4 tens and 3 tens make 7 tens. Now you look at the ones cubes. What is 43 + 30?",
      difficulty: "core",
      assetRefs: ["img-rods-43-plus-30"],
      choices: [
        { id: "c46", label: "46", correct: false },
        { id: "c73", label: "73", correct: true },
        { id: "c76", label: "76", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "43 plus 30. Tens: four and three make seven tens. Now look at the ones cubes. Tap the answer.",
            responseMode: "pointing",
            supports: ["rods highlight as they are counted", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "43 + 30. 4 tens and 3 tens make 7 tens. Look at the ones. What is 43 + 30?",
            [distractor("c46", "46"), correct("c73", "73")],
            NV_NOTE.addTens,
          )),
        },
      },
    },
    {
      id: "math-1-geo-guided-01",
      title: "Slide two triangles together",
      skillId: "ccss-math.1.G.A.2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's build a new shape together. Slide the two green triangles together so one whole side of each is touching — no gap and no overlap. Trace around the outside of the new shape with me and count its sides: one, two, three, four. Which outline shows the shape the two triangles make?",
      difficulty: "core",
      assetRefs: ["img-triangles-join-choices"],
      choices: [
        { id: "shape-a", label: "Shape A, the big triangle", correct: false },
        { id: "shape-b", label: "Shape B, the hexagon", correct: false },
        { id: "shape-c", label: "Shape C, the diamond — also called a rhombus", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Two triangles slide together. The new shape has four sides. Tap the shape they make.",
            responseMode: "pointing",
            supports: ["learner drags the triangles together before choosing", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Slide the two triangles together, a whole side touching. The new shape has 4 sides. Which outline?",
            [distractor("shape-a", "Shape A, triangle"), correct("shape-c", "Shape C, rhombus")],
            NV_NOTE.shapes,
            ["the triangles can be moved together on screen before choosing"],
          )),
        },
      },
    },
    {
      id: "math-1-oa-guided-02",
      title: "Compare together: Noah and Talia's marbles",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's compare two groups together. Noah has 12 marbles and Talia has 7 marbles. Match 7 of Noah's marbles one-to-one with Talia's 7 marbles, or count up from 7 to 12. How many more marbles does Noah have?",
      difficulty: "core",
      assetRefs: ["img-marbles-12-vs-7"],
      choices: [
        { id: "c5", label: "5 more", correct: true },
        { id: "c19", label: "19 more", correct: false },
        { id: "c6", label: "6 more", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Noah has 12. Talia has 7. Match 7 and tap how many more.",
            responseMode: "pointing",
            supports: ["one-to-one match bar shown", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Noah has 12 marbles. Talia has 7. Match them up. How many more does Noah have?",
            [distractor("c19", "19 more"), correct("c5", "5 more")],
            NV_NOTE.story,
            ["dashed lines match the first 7 marbles in each row"],
          )),
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "math-1-form-01",
      title: "Check: crayons roll away",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Your turn! There are 14 crayons in the box. 6 crayons roll away under the desk. How many crayons are still in the box?",
      difficulty: "core",
      choices: [
        { id: "c7", label: "7", correct: false },
        { id: "c8", label: "8", correct: true },
        { id: "c9", label: "9", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "14 crayons. 6 roll away. Tap how many are left.",
            responseMode: "pointing",
            supports: ["number choices read aloud on touch", "repeat-prompt button"],
          },
        },
      },
    },
    {
      id: "math-1-form-02",
      title: "Check: build the number from tens and ones",
      skillId: "ccss-math.1.NBT.B.2",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Which number is made of 6 tens and 2 ones?",
      difficulty: "core",
      choices: [
        { id: "c62", label: "62", correct: true },
        { id: "c26", label: "26", correct: false },
        { id: "c8", label: "8", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "math-1-form-03",
      title: "Check: add tens in your head",
      skillId: "ccss-math.1.NBT.C.4",
      type: "voice",
      phase: "formative_check",
      prompt: "Think in tens: 4 tens plus 2 tens. Say the answer to 40 + 20.",
      expectedAnswer: "60|sixty",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "40 plus 20. Say the number.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    // ── formative checks added in 2.1.0 (K12-7, agent-authored); each tag names the
    //    misconception a distractor signals ──
    {
      id: "math-1-oa-form-01",
      title: "Check: balloons float away",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Check time. 15 balloons are tied to the gate. 8 balloons float away. How many balloons are still tied to the gate?",
      difficulty: "core",
      tags: [
        "misconception:c23:adds-instead-of-subtracting",
        "misconception:c8:counts-back-from-the-start-number",
      ],
      choices: [
        { id: "c8", label: "8", correct: false },
        { id: "c23", label: "23", correct: false },
        { id: "c7", label: "7", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "15 balloons. 8 float away. Tap how many are left.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "15 balloons are on the gate. 8 float away. How many are still on the gate?",
            [distractor("c23", "23"), correct("c7", "7")],
            NV_NOTE.story,
          )),
        },
      },
    },
    {
      id: "math-1-tens-form-01",
      title: "Check: tens and ones make a number",
      skillId: "ccss-math.1.NBT.B.2",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Check: a number has 7 tens and 5 ones. Which number is it?",
      difficulty: "core",
      tags: [
        "misconception:c57:reverses-tens-and-ones",
        "misconception:c12:adds-tens-and-ones-as-if-all-were-ones",
      ],
      choices: [
        { id: "c57", label: "57", correct: false },
        { id: "c75", label: "75", correct: true },
        { id: "c12", label: "12", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "7 tens. 5 ones. Tap the number.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Which number is 7 tens and 5 ones?",
            [correct("c75", "75"), distractor("c57", "57")],
            NV_NOTE.tensOnes,
          )),
        },
      },
    },
    {
      id: "math-1-add-form-01",
      title: "Check: which place changes?",
      skillId: "ccss-math.1.NBT.C.4",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Check: think about which place changes. What is 32 + 40?",
      difficulty: "core",
      tags: [
        "misconception:c36:adds-the-tens-to-the-ones-place",
        "misconception:c76:changes-both-places",
      ],
      choices: [
        { id: "c36", label: "36", correct: false },
        { id: "c76", label: "76", correct: false },
        { id: "c72", label: "72", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "32 plus 40. Tap the answer.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Find 32 + 40. Think about which place changes.",
            [distractor("c36", "36"), correct("c72", "72")],
            NV_NOTE.addTens,
          )),
        },
      },
    },
    {
      id: "math-1-time-form-01",
      title: "Check: read the half-past clock",
      skillId: "ccss-math.1.MD.B.3",
      type: "tap",
      phase: "formative_check",
      prompt: "Check: look at where both hands point. What time does this clock show?",
      difficulty: "core",
      assetRefs: ["img-clock-half-past-11"],
      tags: [
        "misconception:t1230:names-the-hour-the-short-hand-has-not-reached",
        "misconception:t6:reads-the-long-hand-as-the-hour",
      ],
      choices: [
        { id: "t1230", label: "Half past 12", correct: false },
        { id: "t1130", label: "Half past 11", correct: true },
        { id: "t6", label: "6 o'clock", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at both hands. Tap the time.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "time cards read aloud on touch"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Look at both hands. What time does this clock show?",
            [distractor("t1230", "Half past 12"), correct("t1130", "Half past 11")],
            NV_NOTE.clock,
          )),
        },
      },
    },
    {
      id: "math-1-geo-form-01",
      title: "Check: which join makes one shape?",
      skillId: "ccss-math.1.G.A.2",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Check: a square and a triangle are put together to make a house shape. Look at the three pictures. Which picture shows the two pieces joined the right way, with no gap and no overlap?",
      difficulty: "core",
      assetRefs: ["img-house-join-choices"],
      tags: [
        "misconception:picture-a:accepts-a-gap-between-the-pieces",
        "misconception:picture-b:accepts-pieces-that-overlap",
      ],
      choices: [
        { id: "picture-a", label: "Picture A", correct: false },
        { id: "picture-b", label: "Picture B", correct: false },
        { id: "picture-c", label: "Picture C", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Square and triangle make a house. No gap. No overlap. Tap the picture.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "pictures enlarge on touch"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "A square and a triangle make a house. Which picture joins them with no gap and no overlap?",
            [distractor("picture-b", "Picture B"), correct("picture-c", "Picture C")],
            "Choosing between Picture C and Picture B (the triangle overlaps the square) shows telling a join with no overlap. Picture A (a gap) is not offered, and a guess is right one time in two.",
          )),
        },
      },
    },
    {
      id: "math-1-oa-form-02",
      title: "Check: pick the equation with a box",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Check: □ birds sat in a tree. 3 more birds flew in. Now 12 birds are in the tree. Which equation matches the story?",
      difficulty: "core",
      tags: [
        "misconception:eq-add-all:adds-the-two-given-numbers-for-total",
        "misconception:eq-wrong-sign:uses-subtraction-when-more-joined",
      ],
      choices: [
        { id: "eq-ok", label: "□ + 3 = 12", correct: true },
        { id: "eq-add-all", label: "3 + 12 = □", correct: false },
        { id: "eq-wrong-sign", label: "□ − 3 = 12", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Some birds. 3 join. 12 now. Tap the box equation.",
            responseMode: "pointing",
            supports: ["each equation read aloud on touch", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Some birds sat in a tree. 3 more flew in. Now there are 12. Which equation matches?",
            [distractor("eq-add-all", "3 + 12 = □"), correct("eq-ok", "□ + 3 = 12")],
            NV_NOTE.boxEquation,
          )),
        },
      },
    },
    {
      id: "math-1-tens-form-02",
      title: "Check: ten loose cubes and one ten-rod",
      skillId: "ccss-math.1.NBT.B.2",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Check: Sara has 10 loose ones cubes. She snaps all 10 cubes together into one ten-rod. How does the amount of cubes change?",
      difficulty: "core",
      tags: [
        "misconception:c-less:treats-one-ten-as-one-cube",
        "misconception:c-more:thinks-grouping-changes-the-total",
      ],
      choices: [
        { id: "c-same", label: "It stays the same: 1 ten-rod equals 10 loose ones", correct: true },
        { id: "c-less", label: "It becomes 1 cube, which is less than 10", correct: false },
        { id: "c-more", label: "It becomes more because a rod is bigger", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "10 loose cubes snap into 1 ten-rod. Tap what stays true.",
            responseMode: "pointing",
            supports: ["each choice read aloud on touch", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Sara snaps 10 loose cubes into 1 ten-rod. How many cubes are in the rod?",
            [correct("c-same", "10 cubes"), distractor("c-less", "1 cube")],
            "Choosing between 10 cubes and 1 cube shows knowing that a ten-rod is still 10 ones. The 'more' answer is not offered, explaining why is not asked, and a guess is right one time in two.",
          )),
        },
      },
    },
    {
      id: "math-1-add-form-02",
      title: "Check: tell which place changed and why",
      skillId: "ccss-math.1.NBT.C.4",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Check: 48 + 30 = 78. Which place changed, and why?",
      difficulty: "core",
      tags: [
        "misconception:c-ones-only:confuses-tens-and-ones-place",
        "misconception:c-both:thinks-both-digits-must-change",
      ],
      choices: [
        {
          id: "c-tens-only",
          label: "Only the tens digit changed from 4 to 7, because we added 3 tens and 0 ones",
          correct: true,
        },
        {
          id: "c-ones-only",
          label: "Only the ones digit changed, because we added to the 8",
          correct: false,
        },
        {
          id: "c-both",
          label: "Both digits changed because 30 has two digits",
          correct: false,
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "48 + 30 = 78. Tap which place changed and why.",
            responseMode: "pointing",
            supports: ["each choice read aloud on touch", "tens digits highlighted"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "48 + 30 = 78. Look at each place. Which place changed?",
            [correct("c-tens-only", "Only the tens"), distractor("c-both", "Tens and ones")],
            "Choosing between 'only the tens' and 'tens and ones' shows seeing which place changed. Explaining why (3 tens and 0 ones were added) is not asked, and a guess is right one time in two.",
          )),
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "math-1-reteach-01",
      title: "Reteach: cross out to subtract",
      skillId: "ccss-math.1.OA.A.1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Subtracting got tricky? Let's see it a brand-new way — with a picture. Here are 13 squares. To take away 5, we cross them out one at a time: one, two, three, four, five crossed out. Now count only the squares with no X: there are 8 left. Crossing out shows exactly what taking away means.",
      difficulty: "intro",
      assetRefs: ["img-cubes-13-minus-5"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Cross out five. Count what is left: eight.",
            responseMode: "pointing",
            supports: ["slowed highlight pacing", "crossed squares dim automatically"],
          },
          NON_VERBAL: reviewed(nvWatch(
            "13 squares. Cross out 5. Count the squares with no X: 8 are left. 13 − 5 = 8.",
            "A worked example of taking 5 away from 13 by crossing out. No response is scored.",
          )),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: line up thirteen blocks, then guide the learner to drop five of them into a take-away basket one at a time; together touch each block that stays on the table.",
            responseMode: "manipulation",
            supports: ["block-and-basket kit", "hand-over-hand fading prompts"],
          },
        },
      },
    },
    {
      id: "math-1-reteach-02",
      title: "Reteach: a rod is a ten-train",
      skillId: "ccss-math.1.NBT.B.2",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Here is a slower way to see tens. One rod is a train of exactly 10 cubes stuck together. Touch each rod and count by tens: 10... 20... 30. Now, how many TENS are inside the number 34?",
      difficulty: "intro",
      assetRefs: ["img-rods-34"],
      choices: [
        { id: "c3t", label: "3 tens", correct: true },
        { id: "c4t", label: "4 tens", correct: false },
        { id: "c34t", label: "34 tens", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: reviewed(nvChoose(
            "Each rod is 10 cubes. Count the rods by tens. How many tens are in 34?",
            [distractor("c4t", "4 tens"), correct("c3t", "3 tens")],
            NV_NOTE.tensOnes,
          )),
        },
      },
    },
    // ── reteach added in 2.1.0 (K12-7, agent-authored): a different representation, ending
    //    with the learner trying one step ──
    {
      id: "math-1-tens-reteach-01",
      title: "Reteach: snap ten cubes into a rod",
      skillId: "ccss-math.1.NBT.B.2",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Let's go slower, with loose cubes this time. Here are 13 cubes. Count ten of them and snap them together into one rod — that rod is 1 ten. It is still the same ten cubes, just stuck together. Now look at the cubes that did not fit in the rod. How many ones are left over?",
      difficulty: "intro",
      assetRefs: ["img-bundle-13"],
      choices: [
        { id: "c13", label: "13 ones", correct: false },
        { id: "c3", label: "3 ones", correct: true },
        { id: "c1", label: "1 one", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ten cubes snap into one rod. Count the cubes left over. Tap how many.",
            responseMode: "pointing",
            supports: ["snap animation plays slowly", "left-over cubes pulse"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "13 cubes. Ten of them snap into 1 rod. How many ones are left over?",
            [correct("c3", "3 ones"), distractor("c13", "13 ones")],
            "Choosing between 3 ones and 13 ones shows seeing that the 10 cubes in the rod are no longer loose ones. Saying the number is not asked, and a guess is right one time in two.",
          )),
        },
      },
    },
    {
      id: "math-1-add-reteach-01",
      title: "Reteach: hop by tens on a number line",
      skillId: "ccss-math.1.NBT.C.4",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Let's try adding tens a different way — with hops on a number line. To add 24 + 30, start at 24 and make 3 hops of ten: 34... 44... 54. Look at the stops: the tens go up by one on every hop, and the ones stay 4 every time. So 24 + 30 = 54. Now you try one hop: start at 54 and hop one more ten. Where do you land?",
      difficulty: "intro",
      assetRefs: ["img-hops-24-plus-30"],
      choices: [
        { id: "c55", label: "55", correct: false },
        { id: "c64", label: "64", correct: true },
        { id: "c65", label: "65", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Hop by tens: twenty-four, thirty-four, forty-four, fifty-four. One more hop of ten. Tap where you land.",
            responseMode: "pointing",
            supports: ["each hop lights up in turn", "stops spoken and printed"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "24, 34, 44, 54: each hop adds 1 ten. Hop one more ten from 54. Where do you land?",
            [distractor("c55", "55"), correct("c64", "64")],
            NV_NOTE.addTens,
          )),
        },
      },
    },
    {
      id: "math-1-time-reteach-01",
      title: "Reteach: which hour space is the short hand in?",
      skillId: "ccss-math.1.MD.B.3",
      type: "tap",
      phase: "reteach",
      prompt:
        "Half-past times can be tricky, so let's look at the short hand all by itself first. On this clock the space between 1 and 2 is colored yellow — that whole space belongs to 1. The short hand is inside the yellow space: it has passed 1 but has not reached 2 yet, so the hour is still 1. Now you do the last step. The long hand points down at the 6. What time is it?",
      difficulty: "intro",
      assetRefs: ["img-clock-half-past-1-zone"],
      choices: [
        { id: "t1", label: "1 o'clock", correct: false },
        { id: "t230", label: "Half past 2", correct: false },
        { id: "t130", label: "Half past 1", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Short hand is in the 1 space. Long hand is on 6. Tap the time.",
            responseMode: "pointing",
            supports: ["yellow hour space pulses", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "The short hand sits in the yellow space after 1. The long hand points to 6. What time is it?",
            [correct("t130", "Half past 1"), distractor("t230", "Half past 2")],
            NV_NOTE.clock,
          )),
        },
      },
    },
    {
      id: "math-1-geo-reteach-01",
      title: "Reteach: fill the hexagon one piece at a time",
      skillId: "ccss-math.1.G.A.2",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Let's build slowly, one piece at a time. This hexagon outline is being filled with small green triangles. Each time, we turn the triangle until its sides line up with the space — one, two, three, four, five triangles are in. One space is still empty. Look at the empty space: it has three sides. Which loose piece fits it with no gap?",
      difficulty: "intro",
      assetRefs: ["img-hexagon-five-triangles"],
      choices: [
        { id: "piece-triangle", label: "The triangle", correct: true },
        { id: "piece-square", label: "The square", correct: false },
        { id: "piece-trapezoid", label: "The trapezoid", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Five triangles are in. One space is empty. Tap the piece that fits.",
            responseMode: "pointing",
            supports: ["empty space pulses", "piece names spoken on touch"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Five triangles fill the hexagon. One space is left. It has 3 sides. Which piece fits it?",
            [distractor("piece-trapezoid", "The trapezoid"), correct("piece-triangle", "The triangle")],
            NV_NOTE.shapes,
          )),
        },
      },
    },
    {
      id: "math-1-oa-reteach-02",
      title: "Reteach: compare two cube towers",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Let's see comparing a different way with two standing cube towers. Ava builds a tower of 10 yellow cubes and Sam builds a tower of 4 blue cubes. The dashed line matches the height of Sam's 4 cubes. Count Ava's yellow cubes above the dashed line: how many more cubes does Ava have?",
      difficulty: "intro",
      assetRefs: ["img-oa-compare-stars-10-vs-4"],
      choices: [
        { id: "c6", label: "6 more", correct: true },
        { id: "c14", label: "14 more", correct: false },
        { id: "c4", label: "4 more", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ava has 10 cubes. Sam has 4 cubes. Tap how many extra yellow cubes.",
            responseMode: "pointing",
            supports: ["matching-height line highlights slowly", "extra cubes pulse"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Ava has 10 cubes. Sam has 4. Count Ava's cubes above the line. How many more?",
            [distractor("c14", "14 more"), correct("c6", "6 more")],
            NV_NOTE.story,
          )),
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "math-1-ind-01",
      title: "Acorns on the trail",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Liam collects 9 acorns on the trail. Then he finds 6 more near an oak tree. How many acorns does Liam have now?",
      difficulty: "core",
      choices: [
        { id: "c14", label: "14", correct: false },
        { id: "c15", label: "15", correct: true },
        { id: "c16", label: "16", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "9 acorns plus 6 acorns. Tap how many.",
            responseMode: "pointing",
            supports: ["number choices read aloud on touch", "counters shown on request"],
          },
        },
      },
    },
    {
      id: "math-1-ind-02",
      title: "Add rods of ten to 52",
      skillId: "ccss-math.1.NBT.C.4",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Start at 52 and add 3 more rods of ten. What is 52 + 30?",
      difficulty: "core",
      assetRefs: ["img-rods-52"],
      choices: [
        { id: "c82", label: "82", correct: true },
        { id: "c55", label: "55", correct: false },
        { id: "c85", label: "85", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "math-1-ind-03",
      title: "Read the half-past clock",
      skillId: "ccss-math.1.MD.B.3",
      type: "tap",
      phase: "independent_practice",
      prompt: "Read this clock on your own. Look at both hands and tap the time it shows.",
      difficulty: "stretch",
      assetRefs: ["img-clock-830"],
      choices: [
        { id: "t830", label: "Half past 8", correct: true },
        { id: "t8", label: "8 o'clock", correct: false },
        { id: "t6", label: "6 o'clock", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: reviewed(nvChoose(
            "Look at both clock hands. What time is it?",
            [correct("t830", "Half past 8"), distractor("t8", "8 o'clock")],
            NV_NOTE.clock,
          )),
        },
      },
    },
    {
      id: "math-1-ind-04",
      title: "Build a square from two triangles",
      skillId: "ccss-math.1.G.A.2",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Two right triangles can hide inside one square! Drag the first triangle onto the left half of the dashed square and the second triangle onto the right half to build the whole square.",
      difficulty: "core",
      assetRefs: ["img-square-from-triangles"],
      choices: [
        { id: "tri-a", label: "First triangle", value: "zone-left-half" },
        { id: "tri-b", label: "Second triangle", value: "zone-right-half" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: rechecked(nonVerbal({
            prompt: "Fill the dashed square with the two triangles. Point or look to show where each one goes.",
            type: "narration",
            choices: [],
            responseMode: "pointing",
            responseModes: ["pointing", "eye_gaze", "switch_scan", "manipulation"],
            supports: [
              "two cut-out right triangles the size of the square's halves, for the adult to move",
              "an adult moves each triangle where the learner points, looks, or picks by partner-assisted scanning",
              "the adult turns a triangle only when the learner asks for a turn (pointing to or looking at a turn-arrow card, or picking it with a switch) and otherwise places each piece exactly as the learner shows",
            ],
            scoring: "observational",
            evidenceClaim: {
              demand: "reconstruction",
              note: "An adult records whether the learner's directions put the two triangles into the square with no gap or overlap; a turned triangle that fits counts. No accuracy figure is produced, and placing by hand is not asked.",
            },
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner two foam right triangles and a square tray; invite them to fit both triangles into the tray so no gaps remain, guiding hand-under-hand if needed.",
            responseMode: "manipulation",
            supports: ["foam triangle and tray kit", "hand-under-hand guidance"],
          },
        },
      },
    },
    {
      id: "math-1-ind-05",
      title: "Grapes at snack time",
      skillId: "ccss-math.1.OA.A.1",
      type: "voice",
      phase: "independent_practice",
      prompt: "Nina picks 16 grapes. She eats 7 of them. Say how many grapes are left.",
      expectedAnswer: "9|nine",
      difficulty: "stretch",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "16 grapes. Eat 7. Say the number left.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    // ── independent practice added in 2.1.0 (K12-7, agent-authored) ──
    // Promoted from the nova draft supplement (was draft-math-1-oa-ind-01); see the review notes
    // for the fixes made on promotion and in the independent red-team pass (the sum is now
    // 7 + 4 = 11, so its key is no longer the worked example's 13).
    {
      id: "math-1-oa-ind-01",
      title: "Frogs on the log",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "There are 7 frogs on a log. Then 4 more frogs hop over to join them. How many frogs are there in all now?",
      difficulty: "core",
      assetRefs: ["img-frog-counters-7-plus-4"],
      choices: [
        { id: "eleven", label: "11", correct: true },
        { id: "ten", label: "10", correct: false },
        { id: "three", label: "3", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "7 frogs. 4 more hop over. Tap how many frogs now.",
            responseMode: "pointing",
            supports: ["frog counters highlight when touched", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "7 frogs are on a log. 4 more hop on. How many frogs are there now?",
            [distractor("three", "3"), correct("eleven", "11")],
            NV_NOTE.story,
          )),
        },
      },
    },
    {
      id: "math-1-tens-ind-01",
      title: "Which number do the blocks show?",
      skillId: "ccss-math.1.NBT.B.2",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your turn, on your own. Look at the rods and the loose cubes. Which number do these blocks show?",
      difficulty: "core",
      assetRefs: ["img-rods-58"],
      choices: [
        { id: "c85", label: "85", correct: false },
        { id: "c508", label: "508", correct: false },
        { id: "c58", label: "58", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at the rods and the cubes. Tap the number they show.",
            responseMode: "pointing",
            supports: ["blocks mark silently when touched", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Count the rods by tens and the cubes by ones. What number do the blocks show?",
            [correct("c58", "58"), distractor("c85", "85")],
            NV_NOTE.tensOnes,
          )),
        },
      },
    },
    {
      id: "math-1-tens-ind-02",
      title: "Tens and ones inside 71",
      skillId: "ccss-math.1.NBT.B.2",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Think about the number 71. How many tens and how many ones is it made of?",
      difficulty: "core",
      choices: [
        { id: "t1o7", label: "1 ten and 7 ones", correct: false },
        { id: "t7o1", label: "7 tens and 1 one", correct: true },
        { id: "t70o1", label: "70 tens and 1 one", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The number 71. Tap its tens and ones.",
            responseMode: "pointing",
            supports: ["each choice read aloud on touch", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "How many tens are in the number 71?",
            [distractor("t1o7", "1 ten"), correct("t7o1", "7 tens")],
            "Choosing between 7 tens and 1 ten shows reading the tens digit of 71; the wrong answer swaps the digits. Naming the ones is not asked, and a guess is right one time in two.",
          )),
        },
      },
    },
    {
      id: "math-1-add-ind-01",
      title: "Add tens on your own: 36 + 40",
      skillId: "ccss-math.1.NBT.C.4",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Solve this one on your own. The blocks show 36 and 40. What is 36 + 40?",
      difficulty: "core",
      assetRefs: ["img-rods-36-plus-40"],
      choices: [
        { id: "c40", label: "40", correct: false },
        { id: "c76", label: "76", correct: true },
        { id: "c66", label: "66", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "36 plus 40. Tap the answer.",
            responseMode: "pointing",
            supports: ["blocks mark silently when touched", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Add 36 and 40. Use the blocks. What is the total?",
            [correct("c76", "76"), distractor("c40", "40")],
            NV_NOTE.addTens,
          )),
        },
      },
    },
    {
      id: "math-1-time-ind-01",
      title: "Read the o'clock time on your own",
      skillId: "ccss-math.1.MD.B.3",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Your turn, with no hints. Look at both hands on this clock. Which digital time does the clock show?",
      difficulty: "core",
      assetRefs: ["img-clock-5"],
      choices: [
        { id: "t1200", label: "12:00", correct: false },
        { id: "t530", label: "5:30", correct: false },
        { id: "t500", label: "5:00", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Read the clock. Tap the time it shows.",
            responseMode: "pointing",
            supports: ["time cards read aloud on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Look at both hands. Which digital time matches this clock?",
            [distractor("t530", "5:30"), correct("t500", "5:00")],
            NV_NOTE.clock,
          )),
        },
      },
    },
    {
      id: "math-1-geo-ind-01",
      title: "Fill the hexagon with three different pieces",
      skillId: "ccss-math.1.G.A.2",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Build it on your own. Fill the dashed hexagon outline with no gaps and no overlaps: drag the red trapezoid, the blue rhombus — the diamond shape — and the green triangle to the spaces where they fit.",
      difficulty: "core",
      assetRefs: ["img-hexagon-fill-pieces"],
      choices: [
        { id: "piece-rhombus", label: "Blue rhombus", value: "zone-bottom-left" },
        { id: "piece-trapezoid", label: "Red trapezoid", value: "zone-top" },
        { id: "piece-triangle", label: "Green triangle", value: "zone-bottom-right" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Three pieces. One hexagon. Drag each piece to the space where it fits.",
            responseMode: "manipulation",
            supports: ["piece names spoken on touch", "outline flashes when a piece fits"],
          },
          NON_VERBAL: rechecked(nvTap(
            "The trapezoid fills the top of the hexagon. Which piece fits the bottom-left space?",
            [correct("piece-rhombus", "Blue rhombus"), distractor("piece-triangle", "Green triangle")],
            "Choosing the piece for the bottom-left space shows fitting the rhombus into the hexagon. Placing the pieces and filling the other spaces are not asked, and a guess is right one time in two.",
          )),
        },
      },
    },
    {
      id: "math-1-oa-ind-02",
      title: "Basket of apples: equation with a box",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "A basket holds 12 apples. 4 apples are green, and the rest are red. Which equation with □ shows how many red apples are in the basket?",
      difficulty: "core",
      choices: [
        { id: "eq-ok", label: "4 + □ = 12", correct: true },
        { id: "eq-add", label: "12 + 4 = □", correct: false },
        { id: "eq-sub-flip", label: "□ − 4 = 12", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "12 apples in all. 4 green. Rest are red. Tap the box equation.",
            responseMode: "pointing",
            supports: ["each equation read aloud on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "12 apples: 4 green, the rest red. Which box equation finds the red apples?",
            [correct("eq-ok", "4 + □ = 12"), distractor("eq-add", "12 + 4 = □")],
            NV_NOTE.boxEquation,
          )),
        },
      },
    },
    {
      id: "math-1-oa-ind-03",
      title: "Compare on your own: Ben and Priya's cards",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Ben has 13 cards and Priya has 6 cards. How many fewer cards does Priya have than Ben?",
      difficulty: "core",
      choices: [
        { id: "c7", label: "7 fewer", correct: true },
        { id: "c19", label: "19 fewer", correct: false },
        { id: "c6", label: "6 fewer", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ben has 13. Priya has 6. Tap how many fewer Priya has.",
            responseMode: "pointing",
            supports: ["card bars available on request", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Ben has 13 cards. Priya has 6. How many fewer cards does Priya have?",
            [distractor("c19", "19 fewer"), correct("c7", "7 fewer")],
            NV_NOTE.story,
          )),
        },
      },
    },
    {
      id: "math-1-tens-ind-03",
      title: "Build 29 with tens and ones",
      skillId: "ccss-math.1.NBT.B.2",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Build the number 29 on the mat. Drag the block cards you need for 29 onto Tens mat and Ones mat, and put any unused block cards in Leave in tray.",
      difficulty: "core",
      choices: [
        { id: "rod-1", label: "2 ten-rods (20)", value: "Tens mat" },
        { id: "cubes-4", label: "4 ones cubes (4)", value: "Ones mat" },
        { id: "cubes-5", label: "5 ones cubes (5)", value: "Ones mat" },
        { id: "rod-extra", label: "1 ten-rod (10)", value: "Leave in tray" },
        { id: "rod-2", label: "3 ones cubes (3)", value: "Leave in tray" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Build 29. Put needed rods on Tens mat, cubes on Ones mat, and unused blocks in Leave in tray.",
            responseMode: "manipulation",
            supports: ["numeral 29 stays visible", "snap-to-mat assistance"],
          },
          NON_VERBAL: rechecked(nvTap(
            "To build 29, how many ten-rods go on the Tens mat?",
            [correct("rod-1", "2 ten-rods"), distractor("rods-swapped", "9 ten-rods")],
            "Choosing 2 ten-rods over 9 shows knowing the 2 in 29 means 2 tens; 9 ten-rods swaps the tens and the ones. Choosing the ones and placing the cards are not asked, and a guess is right one time in two.",
            ["the number 29 stays on screen"],
          )),
        },
      },
    },
    {
      id: "math-1-add-ind-02",
      title: "Build and join 25 + 40",
      skillId: "ccss-math.1.NBT.C.4",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Build 25 + 40 on the tens-and-ones mat. Drag the blocks that show 25 + 40 onto Tens mat and Ones mat, and drag any unused blocks to Leave in tray.",
      difficulty: "core",
      choices: [
        { id: "tens-25", label: "2 orange ten-rods (20)", value: "Tens mat" },
        { id: "ones-25", label: "5 green ones cubes (5)", value: "Ones mat" },
        { id: "tens-40", label: "4 yellow ten-rods (40)", value: "Tens mat" },
        { id: "ones-extra", label: "4 blue ones cubes (4)", value: "Leave in tray" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Build 25 + 40. Put needed blocks on Tens mat or Ones mat, and unused blocks in Leave in tray.",
            responseMode: "manipulation",
            supports: ["expression 25 + 40 stays visible", "snap-to-mat assistance"],
          },
          NON_VERBAL: rechecked(nvTap(
            "25 is on the mat. To add 40, which blocks do you add?",
            [correct("tens-40", "4 ten-rods"), distractor("ones-extra", "4 ones cubes")],
            "Choosing 4 ten-rods over 4 ones cubes shows adding 40 as 4 tens; 4 ones cubes is the error of reading 40 as 4. Building 25 and placing the blocks are not asked, and a guess is right one time in two.",
            ["25 + 40 stays on screen"],
          )),
        },
      },
    },
    {
      id: "math-1-time-ind-02",
      title: "Set the clock to 4:30",
      skillId: "ccss-math.1.MD.B.3",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Set the clock to match the 4:30 sign. Drag the short hour hand, the long minute hand, and the o'clock marker to their right spots, or to Leave in tray if a piece is not used.",
      difficulty: "core",
      assetRefs: ["img-clock-set-430-zones"],
      choices: [
        { id: "hand-short", label: "Short hour hand", value: "Between 4 and 5" },
        { id: "hand-long", label: "Long minute hand", value: "At 6" },
        { id: "marker-12", label: "O'clock marker", value: "Leave in tray" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Set 4:30. Place each piece on the clock or in Leave in tray.",
            responseMode: "manipulation",
            supports: ["4:30 sign stays visible", "snap-to-clock assistance"],
          },
          NON_VERBAL: rechecked(nvTap(
            "The clock must show 4:30. Which hand points straight down at 6?",
            [correct("hand-long", "Long minute hand"), distractor("hand-short", "Short hour hand")],
            "Choosing the long hand for the 6 shows knowing the long hand shows half past. Placing the hour hand between 4 and 5 is not asked, and a guess is right one time in two.",
            ["the 4:30 sign stays on screen"],
          )),
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "math-1-trans-01",
      title: "Reading time at the library",
      skillId: "ccss-math.1.MD.B.3",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Story hour at the library starts at the time shown on the library wall clock. What time does story hour start?",
      difficulty: "stretch",
      assetRefs: ["img-clock-library-230"],
      tags: ["context:library"],
      choices: [
        { id: "c230", label: "Half past 2", correct: true },
        { id: "c330", label: "Half past 3", correct: false },
        { id: "c2", label: "2 o'clock", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "math-1-trans-02",
      title: "Tens detective at home",
      skillId: "ccss-math.1.NBT.B.2",
      type: "voice",
      phase: "transfer",
      prompt:
        "Be a tens detective at home! Grab a pile of small things — blocks, crayons, or cereal pieces. Make bundles of ten, then tell me how many bundles of ten and how many extras you made, and what number that is.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "bundling",
            description: "Groups real objects into complete bundles of ten",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Counts objects one by one without forming any group of ten.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor:
                  "Forms bundles of ten with adult help, or one bundle has a miscount of one or two objects.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently forms accurate bundles of exactly ten with leftovers set apart.",
              },
            ],
          },
          {
            id: "naming-the-number",
            description: "States the tens, the ones, and the two-digit total",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names only a raw count or an unrelated number.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names how many tens and ones but needs prompting to say the total.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States tens, ones, and the correct two-digit total without prompting.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Make piles of ten. Say how many piles.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "example photo of a ten-pile"],
          },
          NON_VERBAL: rechecked(nonVerbal({
            prompt: "Make bundles of ten from small things. Show an adult your bundles and the extras.",
            type: "narration",
            responseMode: "manipulation",
            responseModes: ["manipulation", "gesture", "pointing", "aac_symbol"],
            supports: [
              "number cards 0 to 9 on paper or an AAC board to point to, if the learner wants",
              "an adult records the bundles and extras the learner makes and shows",
            ],
            scoring: "observational",
            evidenceClaim: {
              demand: "transfer",
              note: "An adult records how many bundles of ten and how many extras the learner makes and shows. Saying the number is not asked, and nothing is scored.",
            },
          })),
        },
      },
    },
    // ── transfer added in 2.1.0 (K12-7, agent-authored); each is tagged with its context ──
    // Promoted from the nova draft supplement (was draft-math-1-oa-trans-01). The draft was a
    // "how many more" compare story, a story type nothing in this pack teaches; the independent
    // red-team pass replaced it with an add-to story (the taught type) in the same board-game
    // context. See the review notes.
    {
      id: "math-1-oa-trans-01",
      title: "Board-game points: nine more",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "In a board game, Zoe has 5 points. On her next turn she scores 9 more points. How many points does Zoe have now?",
      difficulty: "stretch",
      tags: ["context:board-game"],
      choices: [
        { id: "fourteen", label: "14 points", correct: true },
        { id: "four", label: "4 points", correct: false },
        { id: "thirteen", label: "13 points", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Zoe has 5 points. She scores 9 more. Tap how many points now.",
            responseMode: "pointing",
            supports: ["point counters can be set out on request", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Zoe has 5 points. She scores 9 more. How many points does she have now?",
            [distractor("four", "4 points"), correct("fourteen", "14 points")],
            NV_NOTE.story,
          )),
        },
      },
    },
    {
      id: "math-1-tens-trans-01",
      title: "Strips of ten tickets",
      skillId: "ccss-math.1.NBT.B.2",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "At the ticket booth, ride tickets come in strips of 10. Dani has 6 full strips and 4 single tickets. How many tickets does Dani have?",
      difficulty: "stretch",
      tags: ["context:ticket-booth"],
      choices: [
        { id: "c46", label: "46 tickets", correct: false },
        { id: "c10", label: "10 tickets", correct: false },
        { id: "c64", label: "64 tickets", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "6 strips of ten tickets. 4 single tickets. Tap how many tickets.",
            responseMode: "pointing",
            supports: ["each strip pictured as ten joined tickets", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Tickets come in strips of 10. Dani has 6 strips and 4 single tickets. How many tickets?",
            [correct("c64", "64 tickets"), distractor("c46", "46 tickets")],
            NV_NOTE.tensOnes,
          )),
        },
      },
    },
    {
      id: "math-1-add-trans-01",
      title: "Seed rows in the school garden",
      skillId: "ccss-math.1.NBT.C.4",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "In the school garden, Omar has planted 27 seeds. Then he plants 5 more rows, with 10 seeds in each row. How many seeds has Omar planted now?",
      difficulty: "stretch",
      tags: ["context:school-garden"],
      choices: [
        { id: "c32", label: "32 seeds", correct: false },
        { id: "c77", label: "77 seeds", correct: true },
        { id: "c37", label: "37 seeds", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "27 seeds. 5 more rows of ten. Tap how many seeds now.",
            responseMode: "pointing",
            supports: ["each new row pictured as a strip of ten seeds", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Omar planted 27 seeds. Then he plants 5 rows of 10 seeds. How many seeds now?",
            [distractor("c32", "32 seeds"), correct("c77", "77 seeds")],
            NV_NOTE.addTens,
          )),
        },
      },
    },
    {
      id: "math-1-time-trans-01",
      title: "The swimming-pool sign",
      skillId: "ccss-math.1.MD.B.3",
      type: "tap",
      phase: "transfer",
      prompt:
        "At the swimming pool, a digital sign says lessons start at 3:30. Three wall clocks hang in the hall. Which clock shows the same time as the sign?",
      difficulty: "stretch",
      assetRefs: ["img-pool-clocks-330"],
      tags: ["context:swimming-pool"],
      choices: [
        { id: "clock-a", label: "Clock A", correct: false },
        { id: "clock-b", label: "Clock B", correct: true },
        { id: "clock-c", label: "Clock C", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The sign says 3:30. Tap the clock that shows 3:30.",
            responseMode: "pointing",
            supports: ["sign time read aloud on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "The sign says lessons start at 3:30. Which wall clock shows 3:30?",
            [correct("clock-b", "Clock B"), distractor("clock-c", "Clock C")],
            "Choosing between Clock B and Clock C (the hands swapped) shows matching 3:30 to the right hands. Clock A (3 o'clock) is not offered, and a guess is right one time in two.",
          )),
        },
      },
    },
    {
      id: "math-1-geo-trans-01",
      title: "Quilt patches make a new block",
      skillId: "ccss-math.1.G.A.2",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "At the quilt table, Rosa sews 2 triangle patches together to make one diamond patch. She makes 3 diamond patches like that. Now she slides the 3 diamonds together around one point, with no gaps. Which outline shows her finished quilt block?",
      difficulty: "stretch",
      assetRefs: ["img-quilt-diamonds-choices"],
      tags: ["context:quilt-making"],
      choices: [
        { id: "outline-a", label: "Outline A, a triangle", correct: false },
        { id: "outline-b", label: "Outline B, a bigger diamond", correct: false },
        { id: "outline-c", label: "Outline C, a hexagon", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Three diamond patches slide together around one point. Tap the shape they make.",
            responseMode: "pointing",
            supports: ["patches can be dragged by the learner", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Rosa slides 3 diamond patches together around one point, with no gaps. Which outline does she make?",
            [distractor("outline-b", "Outline B, diamond"), correct("outline-c", "Outline C, hexagon")],
            NV_NOTE.shapes,
          )),
        },
      },
    },
    {
      id: "math-1-oa-trans-02",
      title: "Craft sticks in a cup: box equation",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "At the craft table, Hana needs 14 craft sticks to build a cabin. She already has 5 sticks in her cup. Which equation with □ shows how many more sticks Hana needs?",
      difficulty: "stretch",
      tags: ["context:craft-table"],
      choices: [
        { id: "eq-ok", label: "5 + □ = 14", correct: true },
        { id: "eq-sum", label: "14 + 5 = □", correct: false },
        { id: "eq-sub", label: "□ − 5 = 14", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Needs 14 sticks. Has 5. Tap the box equation.",
            responseMode: "pointing",
            supports: ["each equation read aloud on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Hana needs 14 sticks. She has 5. Which box equation finds how many more she needs?",
            [distractor("eq-sum", "14 + 5 = □"), correct("eq-ok", "5 + □ = 14")],
            NV_NOTE.boxEquation,
          )),
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "math-1-summ-01",
      title: "Show what you know: sticker problem",
      skillId: "ccss-math.1.OA.A.1",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Show what you know! Ava has 17 stickers. She gives 8 stickers to her brother. How many stickers does Ava keep?",
      difficulty: "core",
      choices: [
        { id: "c9", label: "9 stickers", correct: true },
        { id: "c10", label: "10 stickers", correct: false },
        { id: "c25", label: "25 stickers", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "operation-choice",
            description: "Recognizes that giving away means subtracting",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Adds the two numbers or picks the joined total (25).",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses subtraction after a prompt to re-read what happened to the stickers.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses subtraction on the first read without prompting.",
              },
            ],
          },
          {
            id: "difference-accuracy",
            description: "Computes the difference within 20 accurately",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Answer is off by more than one from the true difference.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Makes a single off-by-one counting slip (answers 10).",
              },
              { score: 3, label: "Secure", descriptor: "States the exact difference, 9, on the first attempt." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ava has 17. Gives away 8. Tap how many are left.",
            responseMode: "pointing",
            supports: ["answer cards read aloud on touch", "counters shown on request"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Ava has 17 stickers. She gives 8 to her brother. How many does she keep?",
            [correct("c9", "9 stickers"), distractor("c25", "25 stickers")],
            NV_NOTE.story,
          )),
        },
      },
    },
    {
      id: "math-1-summ-02",
      title: "Show what you know: add tens to 67",
      skillId: "ccss-math.1.NBT.C.4",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Solve using tens: what is 67 + 20?",
      difficulty: "stretch",
      choices: [
        { id: "c87", label: "87", correct: true },
        { id: "c69", label: "69", correct: false },
        { id: "c47", label: "47", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "place-value-use",
            description: "Adds the tens without disturbing the ones digit",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Changes the ones digit (answers 69) or subtracts (answers 47).",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Reaches 87 using rods or a hundred chart for support.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Reaches 87 mentally, keeping the 7 ones unchanged.",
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
      id: "math-1-summ-03",
      title: "Design a shape rocket",
      skillId: "ccss-math.1.G.A.2",
      type: "draw",
      phase: "summative",
      prompt:
        "Design a rocket picture made from shapes: use one rectangle for the body, one triangle for the nose, and two smaller triangles for fins. Join them so your rocket looks ready to fly!",
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "composition",
            description: "Composes a larger figure by joining component shapes",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Draws shapes scattered separately; no composed figure emerges.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Joins the rectangle and nose triangle, but fins are missing or detached.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Joins all four shapes into one coherent rocket figure.",
              },
            ],
          },
          {
            id: "shape-accuracy",
            description: "Component shapes are identifiable as their names",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Rectangle and triangles are not distinguishable from one another.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "The rectangle and at least one triangle are clearly identifiable.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "The rectangle and all three triangles are clearly identifiable.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: reviewed(nonVerbal({
            prompt: "Build a rocket: a rectangle body, a triangle nose and two small triangle fins. Join the shapes.",
            responseMode: "manipulation",
            responseModes: [...NV_PLACE_MODES],
            supports: [
              "shape pieces to place, in place of drawing",
              "an adult places each piece where the learner points or looks",
            ],
            scoring: "observational",
            evidenceClaim: {
              demand: "reconstruction",
              note: "Placing given shape pieces shows joining shapes into a rocket. Drawing the shapes is not asked; an adult records the build against the rubric.",
            },
          })),
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a felt rectangle and three felt triangles on a board; invite the learner to press the pieces together into a rocket shape and photograph the arrangement as the work sample.",
            responseMode: "manipulation",
            supports: ["felt board and shape kit", "photographed work sample for the portfolio"],
          },
        },
      },
    },
    // ── summative evidence added in 2.1.0 (K12-7, agent-authored): each rubric scores the
    //    answer the prompt asks for plus how much help was needed ──
    {
      id: "math-1-tens-summ-01",
      title: "Show what you know: find the tray for 42",
      skillId: "ccss-math.1.NBT.B.2",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Show what you know. Three trays hold rods of ten and loose ones cubes. Which tray shows the number 42?",
      difficulty: "core",
      assetRefs: ["img-trays-42"],
      choices: [
        { id: "tray-a", label: "Tray A", correct: false },
        { id: "tray-b", label: "Tray B", correct: true },
        { id: "tray-c", label: "Tray C", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "numeral-to-model",
            description: "Matches the numeral 42 to the tray that holds 4 tens and 2 ones",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor:
                  "Picks Tray A (2 rods and 4 cubes) or Tray C (6 loose cubes); does not yet link the 4 in 42 to four rods of ten.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks Tray B after first choosing another tray and counting the rods and cubes again.",
              },
              { score: 3, label: "Secure", descriptor: "Picks Tray B on the first choice." },
            ],
          },
          {
            id: "independence",
            description: "How much help the learner needed to choose the tray",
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
            prompt: "Find 42. Tap the tray that shows 42.",
            responseMode: "pointing",
            supports: ["tray letters spoken on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Look at Tray A and Tray B. Which one shows 42?",
            [distractor("tray-a", "Tray A"), correct("tray-b", "Tray B")],
            "Choosing between Tray B (42) and Tray A (24) shows reading tens and ones; the wrong tray swaps them. Tray C is not offered, and a guess is right one time in two.",
          )),
        },
      },
    },
    {
      id: "math-1-add-summ-01",
      title: "Show what you know: 56 + 30",
      skillId: "ccss-math.1.NBT.C.4",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Show what you know. What is 56 + 30?",
      difficulty: "core",
      choices: [
        { id: "c59", label: "59", correct: false },
        { id: "c86", label: "86", correct: true },
        { id: "c89", label: "89", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "place-value-addition",
            description: "Adds 3 tens to 56 and keeps the 6 ones unchanged",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses 59 or 89; does not yet add the tens to the tens place only.",
              },
              { score: 2, label: "Developing", descriptor: "Chooses 86 after changing a first choice." },
              { score: 3, label: "Secure", descriptor: "Chooses 86 on the first attempt." },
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
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "56 plus 30. Tap the answer.",
            responseMode: "pointing",
            supports: ["one-phrase prompt audio", "repeat-prompt button"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Add 30 to 56. What is the sum?",
            [correct("c86", "86"), distractor("c59", "59")],
            NV_NOTE.addTens,
          )),
        },
      },
    },
    {
      id: "math-1-time-summ-01",
      title: "Show what you know: match the time cards",
      skillId: "ccss-math.1.MD.B.3",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know. Three clocks show three different times. Drag each time card onto the clock that shows that time.",
      difficulty: "core",
      assetRefs: ["img-clocks-abc"],
      choices: [
        { id: "card-230", label: "Half past 2", value: "zone-clock-c" },
        { id: "card-9", label: "9 o'clock", value: "zone-clock-a" },
        { id: "card-1230", label: "Half past 12", value: "zone-clock-b" },
      ],
      rubric: {
        criteria: [
          {
            id: "clock-reading",
            description: "Matches each time card to the clock that shows that hour or half-hour time",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor:
                  "Places one card or none on its clock; does not yet read the hour from the short hand together with o'clock or half past from the long hand.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Places all three cards on their clocks after moving at least one card to a different clock.",
              },
              { score: 3, label: "Secure", descriptor: "Places all three cards on their clocks on the first try." },
            ],
          },
          {
            id: "independence",
            description: "How much help the learner needed to match the time cards",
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
            prompt: "Three clocks. Three time cards. Put each card on its clock.",
            responseMode: "manipulation",
            supports: ["time cards read aloud on touch", "snap-to-clock assistance"],
          },
          NON_VERBAL: rechecked(nvTap(
            "Clock A shows 9 o'clock. What time does Clock C show?",
            [correct("card-230", "Half past 2"), distractor("card-1230", "Half past 12")],
            "Choosing the time for Clock C shows telling half past 2 from half past 12 by the short hand. Matching all three clocks and placing cards are not asked, and a guess is right one time in two.",
          )),
        },
      },
    },
    {
      id: "math-1-geo-summ-01",
      title: "Show what you know: fill the trapezoid",
      skillId: "ccss-math.1.G.A.2",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Show what you know. Look at the dashed trapezoid outline at the top. Which set of pieces fills it exactly, with no gaps and nothing sticking out?",
      difficulty: "core",
      assetRefs: ["img-trapezoid-fill-choices"],
      choices: [
        { id: "set-a", label: "Set A", correct: false },
        { id: "set-b", label: "Set B", correct: true },
        { id: "set-c", label: "Set C", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "composition",
            description: "Chooses the pieces that compose the trapezoid exactly",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor:
                  "Chooses Set A (two triangles leave a gap) or Set C (two rhombuses stick out); does not yet match the pieces to the whole outline.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses Set B after first choosing another set.",
              },
              { score: 3, label: "Secure", descriptor: "Chooses Set B on the first choice." },
            ],
          },
          {
            id: "independence",
            description: "How much help the learner needed to choose the pieces",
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
            prompt: "Fill the trapezoid. No gaps. Nothing sticking out. Tap the set that fits.",
            responseMode: "pointing",
            supports: ["each set enlarges on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: reviewed(nvChoose(
            "Which set, A or B, fills the dashed trapezoid with no gaps and nothing sticking out?",
            [distractor("set-a", "Set A"), correct("set-b", "Set B")],
            "Choosing between Set B and Set A (two triangles, which leave a gap) shows telling which pieces fill the trapezoid exactly. Set C is not offered, and a guess is right one time in two.",
          )),
        },
      },
    },
  ],
};

export const math1Fall2026: ContentPack = sealSeedPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-16T00:00:00Z",
  standards: [
    "ccss-math.1.OA.A.1",
    "ccss-math.1.NBT.B.2",
    "ccss-math.1.NBT.C.4",
    "ccss-math.1.MD.B.3",
    "ccss-math.1.G.A.2",
  ],
  releaseNotes:
    "Version 2.1.0 (K12-7): completes the planner loop for ccss-math.1.OA.A.1, ccss-math.1.NBT.B.2, ccss-math.1.NBT.C.4, ccss-math.1.MD.B.3 and ccss-math.1.G.A.2, fixes the recorded 2.0.0 defects (speed wording, repeated reteach numbers on math-1-summ-01, off-construct math-1-trans-01, bank scenario overlap on math-1-ind-01, worked steps printed in independent items, spoken-number LOW_VERBAL variants on keyed choice items, unasked follow-up rubric criterion on math-1-summ-02, and ten-segment rods in img-rods-52), and closes the Section D evidence gaps (unknown-box equations, compare and put-together/take-apart stories, build tasks, bundling 10 ones = 1 ten, telling which place changed, and setting a clock). Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The direction was given while this content was being authored, names no individual reviewer and is not an independent subject-specialist read. " +
    "Version 2.0.0: replaces the 6-item seed with a complete grade-1 instructional sequence (instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) covering counting on, tens-and-ones place value, adding multiples of ten, clock reading to the hour and half-hour, and shape composition — with explicit five-level adaptations, authored low-communication variants, rubrics for constructed-response evidence, and checksum-verified inline-SVG math models.",
});

/**
 * Music, grades 6-8 — Fall 2026 (Cadence).
 *
 * Complete authored instructional sequence anchored on the reviewed
 * `k12w2-music-k-8` graph (grade 6-8 skills). The unit runs one
 * through-line project: the class scores a 30-second hype video for
 * Westbrook Middle School's robotics team, the Gearheads (plus a 7/8
 * social-media teaser). Skills, in arc order:
 *   1. aivo.music.6.subdivide-for-entries (g6): count 1 e & a to place a
 *      drum-hook entrance that begins after silence or between beats;
 *   2. aivo.music.6.ties-across-beat (g6): hold a tied synth-riff note
 *      through beat 3 without re-attacking;
 *   3. aivo.music.7.asymmetric-meters (g7): group 7/8 as 2+2+3 vs 3+2+2
 *      and place the accents;
 *   4. aivo.music.6.theme-and-variation (g6): vary the E-G-A-G motif by
 *      changing one feature (sequence, rhythm, inversion) while keeping its
 *      identity, then judge new variations of a second motif;
 *   5. aivo.music.8.analyze-melodic-design (g8): find the theme's high
 *      point (bar 6) and contrast its resting places (bar 4 on D vs bar 8
 *      on home C);
 *   6. aivo.music.7.show-expression-terms (g7): turn pp / cresc. / ff /
 *      rit. / legato / staccato into sound and mood, and perform the motif
 *      twice with audibly contrasting markings;
 *   7. aivo.music.8.score-video-clip (g8): convert seconds to bars (120 BPM
 *      4/4 = 2 s per bar, bar 1 at 0:00) to land hits on the robot's
 *      actions, then transfer to an 80 BPM food-drive PSA;
 *   8. aivo.music.8.design-an-interpretation (g8): judge a modeled,
 *      justified choice, then pitch a justified performance plan for the
 *      8-bar theme.
 *
 * No audio assets (they would need captions): every rhythm/pitch item is
 * carried by inline-SVG notation, a sixteenth-note grid, 7/8 pulse rows, a
 * pitch-over-time graph, or a cue sheet, and learners clap, tap, count, or
 * notate. Every measure in the notation sums to its time signature.
 *
 * Levels: STANDARD/SUPPORTED work from the notation with chunked,
 * modeled counting; LOW_VERBAL answers with one count word or a tap;
 * NON_VERBAL answers entirely by pointing, tapping the item's own answer
 * cards, dragging, or tapping a rhythm; PRE_SYMBOLIC variants are
 * facilitator scripts using age-respectful, choke-safe real instruments
 * (hand drum, cajón, chime bars, rainstick, large floor drum)
 * and printed video stills, each naming what to observe as evidence.
 * Every LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC claim carries an authored
 * variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const HOOK_GRID_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 112'><g font-family='sans-serif' text-anchor='middle'><text x='165' y='14' font-size='11' fill='#222' font-weight='bold'>Gearheads drum hook · 4/4 · one measure</text><g font-size='10' fill='#666'><text x='48' y='34'>e</text><text x='66' y='34'>&amp;</text><text x='84' y='34'>a</text><text x='120' y='34'>e</text><text x='138' y='34'>&amp;</text><text x='156' y='34'>a</text><text x='192' y='34'>e</text><text x='210' y='34'>&amp;</text><text x='228' y='34'>a</text><text x='264' y='34'>e</text><text x='282' y='34'>&amp;</text><text x='300' y='34'>a</text></g><g font-size='11' fill='#000' font-weight='bold'><text x='30' y='34'>1</text><text x='102' y='34'>2</text><text x='174' y='34'>3</text><text x='246' y='34'>4</text></g></g><g stroke='#999'><rect x='21' y='42' width='18' height='30' fill='#e8710a'/><rect x='39' y='42' width='18' height='30' fill='#fff'/><rect x='57' y='42' width='18' height='30' fill='#e8710a'/><rect x='75' y='42' width='18' height='30' fill='#fff'/><rect x='93' y='42' width='18' height='30' fill='#fff'/><rect x='111' y='42' width='18' height='30' fill='#e8710a'/><rect x='129' y='42' width='18' height='30' fill='#e8710a'/><rect x='147' y='42' width='18' height='30' fill='#fff'/><rect x='165' y='42' width='18' height='30' fill='#e8710a'/><rect x='183' y='42' width='18' height='30' fill='#fff'/><rect x='201' y='42' width='18' height='30' fill='#fff'/><rect x='219' y='42' width='18' height='30' fill='#e8710a'/><rect x='237' y='42' width='18' height='30' fill='#e8710a'/><rect x='255' y='42' width='18' height='30' fill='#fff'/><rect x='273' y='42' width='18' height='30' fill='#fff'/><rect x='291' y='42' width='18' height='30' fill='#fff'/></g><g stroke='#222' stroke-width='2.5'><line x1='21' y1='38' x2='21' y2='76'/><line x1='93' y1='38' x2='93' y2='76'/><line x1='165' y1='38' x2='165' y2='76'/><line x1='237' y1='38' x2='237' y2='76'/><line x1='309' y1='38' x2='309' y2='76'/></g><g font-size='9' fill='#333' font-family='sans-serif'><rect x='21' y='88' width='12' height='12' fill='#e8710a' stroke='#999'/><text x='38' y='98'>= hit (clap)</text><rect x='120' y='88' width='12' height='12' fill='#fff' stroke='#999'/><text x='137' y='98'>= silence</text><text x='309' y='98' text-anchor='end'>thick line = start of a beat</text></g></svg>`;
const TIES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 120'><g font-family='sans-serif' text-anchor='middle'><text x='170' y='14' font-size='11' fill='#222' font-weight='bold'>Gearheads synth riff · ties</text><g font-size='15' font-weight='bold' fill='#111'><text x='24' y='59'>4</text><text x='24' y='77'>4</text></g><g font-size='10' fill='#555'><text x='110' y='26'>m. 1</text><text x='258' y='26'>m. 2</text></g><g font-size='11' fill='#333'><text x='55' y='96'>1</text><text x='87' y='96'>2</text><text x='103' y='96'>&amp;</text><text x='119' y='96'>(3)</text><text x='135' y='96'>&amp;</text><text x='151' y='96'>4</text><text x='204' y='96'>1</text><text x='234' y='96'>2</text><text x='250' y='96'>&amp;</text><text x='274' y='96'>(3 &amp;)</text><text x='308' y='96'>4</text></g><text x='170' y='114' font-size='9' fill='#666'>curved line = tie: hold the note, do not play it again · ( ) = held count</text></g><g fill='#111'><ellipse cx='55' cy='62' rx='6' ry='4.5' transform='rotate(-20 55 62)'/><ellipse cx='87' cy='62' rx='6' ry='4.5' transform='rotate(-20 87 62)'/><ellipse cx='103' cy='62' rx='6' ry='4.5' transform='rotate(-20 103 62)'/><ellipse cx='119' cy='62' rx='6' ry='4.5' transform='rotate(-20 119 62)'/><ellipse cx='135' cy='62' rx='6' ry='4.5' transform='rotate(-20 135 62)'/><ellipse cx='151' cy='62' rx='6' ry='4.5' transform='rotate(-20 151 62)'/><ellipse cx='204' cy='62' rx='6' ry='4.5' transform='rotate(-20 204 62)'/><ellipse cx='234' cy='62' rx='6' ry='4.5' transform='rotate(-20 234 62)'/><ellipse cx='250' cy='62' rx='6' ry='4.5' transform='rotate(-20 250 62)'/><ellipse cx='274' cy='62' rx='6' ry='4.5' transform='rotate(-20 274 62)'/><ellipse cx='308' cy='62' rx='6' ry='4.5' transform='rotate(-20 308 62)'/><rect x='92' y='29' width='17.5' height='4.5'/><rect x='124' y='29' width='17.5' height='4.5'/><rect x='239' y='29' width='17.5' height='4.5'/></g><g stroke='#111' stroke-width='1.5' fill='none'><path d='M10 62H332M186 48V76M327 48V76'/><path d='M331 48V76' stroke-width='3'/><path d='M60.5 61V30'/><path d='M92.5 61V30'/><path d='M108.5 61V30'/><path d='M124.5 61V30'/><path d='M140.5 61V30'/><path d='M156.5 61V30'/><path d='M209.5 61V30'/><path d='M239.5 61V30'/><path d='M255.5 61V30'/><path d='M279.5 61V30'/><path d='M313.5 61V30'/><path d='M105 69Q111 79 117 69'/><path d='M252 69Q262 79 272 69'/></g></svg>`;
const SEVEN_EIGHT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 150'><g stroke='#fff' stroke-width='1.5'><rect x='64' y='46' width='32' height='26' fill='#1d558f'/><rect x='96' y='46' width='32' height='26' fill='#cfe3f7'/><rect x='128' y='46' width='32' height='26' fill='#1d558f'/><rect x='160' y='46' width='32' height='26' fill='#cfe3f7'/><rect x='192' y='46' width='32' height='26' fill='#1d558f'/><rect x='224' y='46' width='32' height='26' fill='#cfe3f7'/><rect x='256' y='46' width='32' height='26' fill='#cfe3f7'/><rect x='64' y='100' width='32' height='26' fill='#1d558f'/><rect x='96' y='100' width='32' height='26' fill='#cfe3f7'/><rect x='128' y='100' width='32' height='26' fill='#cfe3f7'/><rect x='160' y='100' width='32' height='26' fill='#1d558f'/><rect x='192' y='100' width='32' height='26' fill='#cfe3f7'/><rect x='224' y='100' width='32' height='26' fill='#1d558f'/><rect x='256' y='100' width='32' height='26' fill='#cfe3f7'/></g><path d='M64 44V74M128 44V74M192 44V74M288 44V74M64 98V128M160 98V128M224 98V128M288 98V128' stroke='#222' stroke-width='2.5'/><g font-family='sans-serif' text-anchor='middle'><text x='165' y='13' font-size='11' fill='#222' font-weight='bold'>Teaser 'gear grind' · 7/8 · seven eighth-note pulses</text><g font-size='9' fill='#666'><text x='34' y='30'>pulse</text><text x='80' y='30'>1</text><text x='112' y='30'>2</text><text x='144' y='30'>3</text><text x='176' y='30'>4</text><text x='208' y='30'>5</text><text x='240' y='30'>6</text><text x='272' y='30'>7</text></g><text x='30' y='64' font-size='14' font-weight='bold' fill='#222'>Row A</text><text x='310' y='64' font-size='10' fill='#555'>2+2+3</text><text x='30' y='118' font-size='14' font-weight='bold' fill='#222'>Row B</text><text x='310' y='118' font-size='10' fill='#555'>3+2+2</text><g font-size='12'><g fill='#fff' font-weight='bold'><text x='80' y='64'>1</text><text x='144' y='64'>1</text><text x='208' y='64'>1</text><text x='80' y='118'>1</text><text x='176' y='118'>1</text><text x='240' y='118'>1</text></g><g fill='#1d3f61'><text x='112' y='64'>2</text><text x='176' y='64'>2</text><text x='240' y='64'>2</text><text x='272' y='64'>3</text><text x='112' y='118'>2</text><text x='144' y='118'>3</text><text x='208' y='118'>2</text><text x='272' y='118'>2</text></g></g><g font-size='12' fill='#c0392b' font-weight='bold'><text x='80' y='42'>&gt;</text><text x='144' y='42'>&gt;</text><text x='208' y='42'>&gt;</text><text x='80' y='96'>&gt;</text><text x='176' y='96'>&gt;</text><text x='240' y='96'>&gt;</text></g><text x='165' y='146' font-size='9' fill='#666'>dark cell with &gt; = accented first pulse of a group · thick line = group boundary</text></g></svg>`;
const MOTIF_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 126'><path d='M8 50H392M8 60H392M8 70H392M8 80H392M8 90H392' stroke='#555'/><path d='M140 50V90M225 50V90M310 50V90M392 50V90' stroke='#111' stroke-width='1.5'/><path d='M22 104C16 104 16 96 22 96C27 96 27 103 24 104M24 104L19 44C18 36 26 34 25 44C24 54 10 62 10 76C10 88 30 90 31 78C32 68 18 66 17 76C16 82 22 84 24 82' fill='none' stroke='#111' stroke-width='2'/><g font-family='sans-serif' text-anchor='middle'><g font-size='17' font-weight='bold' fill='#111'><text x='42' y='66'>4</text><text x='42' y='86'>4</text></g><g font-size='10' font-weight='bold' fill='#1d558f'><text x='97.5' y='26'>Original motif</text><text x='182.5' y='26'>Version A</text><text x='267.5' y='26'>Version B</text><text x='351' y='26'>Version C</text></g><g font-size='10' fill='#333'><text x='68' y='118'>E</text><text x='88' y='118'>G</text><text x='108' y='118'>A</text><text x='128' y='118'>G</text><text x='153' y='118'>F</text><text x='173' y='118'>A</text><text x='193' y='118'>B</text><text x='213' y='118'>A</text><text x='236' y='118'>E</text><text x='264' y='118'>G</text><text x='282' y='118'>A</text><text x='300' y='118'>G</text><text x='325' y='118'>D</text><text x='358' y='118'>B</text><text x='378' y='118'>F</text></g></g><g fill='#111'><ellipse cx='68' cy='90' rx='5.5' ry='4' transform='rotate(-20 68 90)'/><ellipse cx='88' cy='80' rx='5.5' ry='4' transform='rotate(-20 88 80)'/><ellipse cx='108' cy='75' rx='5.5' ry='4' transform='rotate(-20 108 75)'/><ellipse cx='128' cy='80' rx='5.5' ry='4' transform='rotate(-20 128 80)'/><ellipse cx='153' cy='85' rx='5.5' ry='4' transform='rotate(-20 153 85)'/><ellipse cx='173' cy='75' rx='5.5' ry='4' transform='rotate(-20 173 75)'/><ellipse cx='193' cy='70' rx='5.5' ry='4' transform='rotate(-20 193 70)'/><ellipse cx='213' cy='75' rx='5.5' ry='4' transform='rotate(-20 213 75)'/><ellipse cx='236' cy='90' rx='5.5' ry='4' transform='rotate(-20 236 90)'/><ellipse cx='264' cy='80' rx='5.5' ry='4' transform='rotate(-20 264 80)'/><ellipse cx='282' cy='75' rx='5.5' ry='4' transform='rotate(-20 282 75)'/><ellipse cx='300' cy='80' rx='5.5' ry='4' transform='rotate(-20 300 80)'/><ellipse cx='358' cy='70' rx='5.5' ry='4' transform='rotate(-20 358 70)'/><ellipse cx='378' cy='85' rx='5.5' ry='4' transform='rotate(-20 378 85)'/></g><g fill='#fff' stroke='#111' stroke-width='1.4'><ellipse cx='325' cy='60' rx='5.5' ry='4' transform='rotate(-20 325 60)'/></g><path d='M73 90V60M93 80V50M113 75V45M133 80V50M158 85V55M178 75V45M188 70V100M218 75V45M241 90V60M269 80V50M287 75V45M305 80V50M320 60V90M353 70V100M383 85V55' stroke='#111' stroke-width='1.3'/><circle cx='246' cy='87' r='1.6' fill='#111'/><path d='M269 50q7 6 7 14' fill='none' stroke='#111' stroke-width='1.6'/></svg>`;
const THEME_CONTOUR_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 150'><g fill='#eef3f9'><rect x='52' y='101' width='264' height='11'/><rect x='52' y='79' width='264' height='11'/><rect x='52' y='57' width='264' height='11'/><rect x='52' y='35' width='264' height='11'/></g><path d='M85 24V112M118 24V112M151 24V112M217 24V112M250 24V112M283 24V112' stroke='#bbb'/><path d='M52 24V112M184 24V112M316 24V112' stroke='#222' stroke-width='2'/><g fill='#2a7de1'><rect x='53' y='80.5' width='6.2' height='8' rx='2'/><rect x='61.2' y='58.5' width='6.2' height='8' rx='2'/><rect x='69.5' y='47.5' width='6.2' height='8' rx='2'/><rect x='77.8' y='58.5' width='6.2' height='8' rx='2'/><rect x='86' y='69.5' width='6.2' height='8' rx='2'/><rect x='94.2' y='47.5' width='6.2' height='8' rx='2'/><rect x='102.5' y='36.5' width='6.2' height='8' rx='2'/><rect x='110.8' y='47.5' width='6.2' height='8' rx='2'/><rect x='119' y='58.5' width='6.2' height='8' rx='2'/><rect x='127.2' y='69.5' width='6.2' height='8' rx='2'/><rect x='135.5' y='80.5' width='14.5' height='8' rx='2'/><rect x='152' y='91.5' width='31' height='8' rx='2'/><rect x='185' y='80.5' width='6.2' height='8' rx='2'/><rect x='193.2' y='58.5' width='6.2' height='8' rx='2'/><rect x='201.5' y='47.5' width='6.2' height='8' rx='2'/><rect x='209.8' y='58.5' width='6.2' height='8' rx='2'/><rect x='218' y='47.5' width='6.2' height='8' rx='2'/><rect x='226.2' y='36.5' width='6.2' height='8' rx='2'/><rect x='234.5' y='25.5' width='14.5' height='8' rx='2'/><rect x='251' y='58.5' width='6.2' height='8' rx='2'/><rect x='259.2' y='69.5' width='6.2' height='8' rx='2'/><rect x='267.5' y='80.5' width='6.2' height='8' rx='2'/><rect x='275.8' y='91.5' width='6.2' height='8' rx='2'/><rect x='284' y='102.5' width='31' height='8' rx='2'/></g><g font-family='sans-serif' font-size='9' fill='#333'><text x='165' y='13' font-size='11' text-anchor='middle' fill='#222' font-weight='bold'>Gearheads theme · 8 bars · C major · pitch over time</text><g text-anchor='end'><text x='46' y='110'>1 C</text><text x='46' y='99'>2 D</text><text x='46' y='88'>3 E</text><text x='46' y='77'>4 F</text><text x='46' y='66'>5 G</text><text x='46' y='55'>6 A</text><text x='46' y='44'>7 B</text><text x='46' y='33'>8 C'</text></g><g text-anchor='middle'><text x='68.5' y='124'>1</text><text x='101.5' y='124'>2</text><text x='134.5' y='124'>3</text><text x='167.5' y='124'>4</text><text x='200.5' y='124'>5</text><text x='233.5' y='124'>6</text><text x='266.5' y='124'>7</text><text x='299.5' y='124'>8</text><text x='182' y='137' fill='#555'>bar number · phrase 1 = bars 1-4 · phrase 2 = bars 5-8</text><text x='182' y='148' fill='#555'>left: scale degree and note name · block length = how long the note lasts</text></g></g></svg>`;
const CUE_SHEET_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 150'><g stroke='#3d6ea5'><rect x='20' y='62' width='57.6' height='30' rx='3' fill='#9db8ce'/><rect x='96.8' y='62' width='115.2' height='30' rx='3' fill='#cfe3f7'/><rect x='217.8' y='62' width='46.1' height='30' rx='3' fill='#cfe3f7'/><rect x='269.6' y='62' width='38.4' height='30' rx='3' fill='#9db8ce'/></g><path d='M20 110H308' stroke='#333' stroke-width='2'/><path d='M20 103V114M39.2 106V114M58.4 106V114M77.6 106V114M96.8 106V114M116 103V114M135.2 106V114M154.4 106V114M173.6 106V114M192.8 106V114M212 103V114M231.2 106V114M250.4 106V114M269.6 106V114M288.8 106V114M308 103V114' stroke='#333'/><path d='M77.6 44V110M212 44V110' stroke='#c0392b' stroke-width='2' stroke-dasharray='4 2'/><g font-family='sans-serif' text-anchor='middle'><text x='165' y='13' font-size='11' fill='#222' font-weight='bold'>Gearheads hype video · cue sheet · 0:00-0:30</text><text x='165' y='27' font-size='9' fill='#555'>music: 4/4 at 120 BPM (quarter note gets the beat)</text><g font-size='8' fill='#c0392b' font-weight='bold'><text x='77.6' y='40'>0:06 robot powers on</text><text x='212' y='40'>0:20 robot lifts cube</text></g><g font-size='8' fill='#1d3f61'><text x='48.8' y='74'>logo</text><text x='48.8' y='85'>fades in</text><text x='154.4' y='74'>build montage</text><text x='154.4' y='85'>(0:08-0:20)</text><text x='240.8' y='74'>cube</text><text x='240.8' y='85'>held up</text><text x='288.8' y='74'>team</text><text x='288.8' y='85'>cheers</text></g><g font-size='8' fill='#333'><text x='20' y='126'>0:00</text><text x='77.6' y='126'>0:06</text><text x='96.8' y='126'>0:08</text><text x='116' y='126'>0:10</text><text x='212' y='126'>0:20</text><text x='269.6' y='126'>0:26</text><text x='308' y='126'>0:30</text></g><text x='165' y='142' font-size='8' fill='#666'>tick marks every 2 seconds · red dashed line = hit point</text></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "music-6-8-fall-2026",
  title: "Music · Grades 6-8 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "music",
  gradeBand: "6",
  skillGraphRefs: ["k12w2-music-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-11-07T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Full prompts with the drum-hook grid, tie notation, 7/8 grouping rows, motif staff, theme contour graph, or video cue sheet beside every item. Learners clap and count rhythms aloud, select, match, drag cue cards, speak performance plans, and notate their own variation.",
      supports: ["notation or grid beside every rhythm and pitch question", "count syllables printed under rhythms"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Rhythms are taken one beat or one measure at a time, with a modeled count-aloud before each practice item. Choice sets stay at three or fewer, note names are printed under staff notation, the seconds-to-bars shortcut is kept on screen, and extra thinking time is always on.",
      supports: ["modeled count-aloud before each item", "reduced choice sets", "one beat or bar highlighted at a time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Prompts are cut to one short line. Answer-keyed items are answered by tapping the item's own answer cards (read aloud on touch); narrations are followed by pointing to a grid cell, note, or tick; open spoken or performed tasks accept one word, a hum, or a tapped rhythm.",
      supports: ["answer cards read aloud on touch", "one-line prompts with the key notation feature highlighted"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item can be answered without speech: point to grid cells, notes, and ticks on the static notation, tap the item's own answer cards, drag marking and cue cards onto their matches, tap a rhythm on a table or drum, or stamp notes onto a staff on the drawing canvas.",
      supports: ["enlarged answer cards and notation regions", "drag-and-drop marking and cue boards"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items become facilitator-led music making with real, age-appropriate instruments: hand drum, frame drum, cajón, large floor drum, single chime bars with large-headed mallets, a sealed rainstick, and printed stills from the team's video. All of these are too large to choke on, and volume stays moderate; any learner who covers their ears, turns away, or pushes an instrument away is offered a quieter option or a break straight away. Evidence is what the facilitator sees: when the learner strikes, holds, stops, sways, anticipates a pause, or chooses an instrument by reaching or looking.",
      supports: [
        "large, choke-safe instruments only (no small shakers or beads)",
        "facilitator script with an explicit observation target for each item",
        "hand-under-hand support faded across repetitions",
      ],
      responseModes: ["manipulation", "gesture", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-hook-grid",
      kind: "inline_svg",
      src: HOOK_GRID_SVG,
      alt: "A one-measure 4/4 rhythm grid titled 'Gearheads drum hook', with 16 cells counted 1 e & a, 2 e & a, 3 e & a, 4 e & a and thick lines at the start of each beat. Orange hit cells are on 1, the & of 1, the e of 2, the & of 2, 3, the a of 3, and 4. All other cells, including beat 2 itself, are empty (silence).",
    },
    {
      id: "img-ties",
      kind: "inline_svg",
      src: TIES_SVG,
      alt: "Two measures of 4/4 rhythm on a one-line staff, titled 'Gearheads synth riff · ties'. Measure 1: quarter note on 1, eighth notes on 2 and the & of 2, a tie from the & of 2 to an eighth note on beat 3, an eighth on the & of 3, and a quarter on 4. The counts underneath read 1, 2, &, (3), &, 4. Measure 2: quarter on 1, eighths on 2 and the & of 2, a tie from the & of 2 to a quarter note on beat 3, and a quarter on 4. The counts read 1, 2, &, (3 &), 4. A note explains that a tie means hold the note and do not play it again, and that brackets mark held counts.",
    },
    {
      id: "img-seven-eight",
      kind: "inline_svg",
      src: SEVEN_EIGHT_SVG,
      alt: "Two rows of seven eighth-note pulse cells in 7/8, titled 'Teaser gear grind'. Pulse numbers 1 to 7 run across the top. Row A is grouped 2+2+3, counted 1 2, 1 2, 1 2 3, with accented dark cells on pulses 1, 3 and 5. Row B is grouped 3+2+2, counted 1 2 3, 1 2, 1 2, with accented dark cells on pulses 1, 4 and 6. Thick lines mark the group boundaries.",
    },
    {
      id: "img-motif",
      kind: "inline_svg",
      src: MOTIF_SVG,
      alt: "Four measures of 4/4 on a treble staff, each labeled, with note names printed underneath. Original motif: quarter notes E, G, A, G. Version A: quarter notes F, A, B, A (the same shape one step higher). Version B: a dotted-quarter E, an eighth-note G, then quarter notes A and G (same pitches, new long-short rhythm). Version C: a half note D, then quarter notes B and F (different pitches, rhythm and direction).",
    },
    {
      id: "img-theme-contour",
      kind: "inline_svg",
      src: THEME_CONTOUR_SVG,
      alt: "A pitch-over-time graph of the 8-bar Gearheads theme in C major. The vertical axis shows scale degrees 1 C up to 8 high C, and the horizontal axis shows bars 1 to 8, split into phrase 1 (bars 1-4) and phrase 2 (bars 5-8). Bar 1 is E G A G. Bar 2 is F A B A. Bar 3 is G, F, then a longer E. Bar 4 is one long D held for the whole bar. Bar 5 is E G A G. Bar 6 is A, B, then a longer high C, the highest note in the theme. Bar 7 is G F E D. Bar 8 is one long low C held for the whole bar.",
    },
    {
      id: "img-cue-sheet",
      kind: "inline_svg",
      src: CUE_SHEET_SVG,
      alt: "A cue sheet for the 30-second Gearheads hype video, with music in 4/4 at 120 BPM. A timeline from 0:00 to 0:30 has a tick mark every 2 seconds. Video events: the logo fades in from 0:00 to 0:06, the build montage runs from 0:08 to 0:20, the cube is held up from about 0:20 to 0:26, and the team cheers from 0:26 to 0:30. Red dashed hit-point lines mark 0:06 (robot powers on) and 0:20 (robot lifts cube).",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "mus-68-inst-01",
      title: "The Gearheads commission: counting inside the beat",
      skillId: "aivo.music.6.subdivide-for-entries",
      type: "narration",
      phase: "instruction",
      prompt:
        "Here's this unit's project. Westbrook Middle School's robotics team, the Gearheads, needs a 30-second theme for the hype video they will play before regionals, and our class is writing it. Every soundtrack starts with a groove, so we start with their drum hook. A measure of 4/4 has four beats, and each beat splits into four sixteenth-note slots counted '1 e & a, 2 e & a, 3 e & a, 4 e & a'. That makes the 16 cells on the grid, and the orange cells are hits. Look at beat 2: the cell on '2' is empty, so the next hit, on '2 e', starts just after a silence. Drummers count the small slots out loud so they can land a note that starts between beats instead of guessing.",
      difficulty: "intro",
      assetRefs: ["img-hook-grid"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drum hook: 16 small cells. Count '1 e & a' with the grid. Point to each orange cell as the count reaches it.",
            responseMode: "pointing",
            supports: ["count syllables light up cell by cell", "orange hit cells are enlarged tap targets"],
          },
          NON_VERBAL: {
            prompt:
              "Run your finger along the grid from left to right, pausing at each thick beat line. Point to each orange cell in turn. Then point to the first orange cell after the empty cell at the start of beat 2.",
            responseMode: "pointing",
            supports: ["grid cells enlarged as pointing targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: rest a hand drum on the learner's lap and hold a frame drum yourself. Play a steady four-beat pulse, saying 'one, two, three, four'. On beat 2, skip your stroke and lightly touch the learner's forearm to cue a strike just after the gap. Repeat for several cycles, using the touch cue less each time. Observe whether the learner strikes in the gap after the silence, and whether that strike lands closer to the cued spot as the touch fades.",
            responseMode: "manipulation",
            supports: ["learner's own hand drum, played with an open hand", "forearm touch cue faded across cycles"],
          },
        },
      },
    },
    {
      id: "mus-68-inst-02",
      title: "Ties: one sound across the beat",
      skillId: "aivo.music.6.ties-across-beat",
      type: "narration",
      phase: "instruction",
      prompt:
        "The theme's synth riff uses ties. A tie is a curved line joining two notes of the same pitch. You play the first note and keep it sounding through the second one; you do not play it again. In measure 1, the riff plays on 1, on 2, and on the '&' of 2. That '&' note is tied to the note on beat 3, so nothing new is played on beat 3. You feel beat 3 go by while the sound is still ringing, then play again on the '&' of 3 and on 4. Holding the note this way puts the push off the beat, and it's what makes the riff drive. Count it as '1, 2 &, (3) &, 4'. The count in brackets is held, not played.",
      difficulty: "intro",
      assetRefs: ["img-ties"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "In measure 1, point to the curved tie line. Then point to the two notes it joins, the '&' of 2 and beat 3: together they are one sound, played once. Last, point to the next note that starts a new sound.",
            responseMode: "pointing",
            supports: ["notes and tie enlarged as pointing targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place one large chime bar on a stable base, with a large-headed mallet. Strike it and let it ring while you slowly sweep your open hand beside it, saying 'hold… hold'. Then strike it and damp it straight away with your palm, saying 'short'. Alternate a few times, then give the learner the mallet and model the ringing version again. Observe whether the learner lets a struck note ring (lifting the mallet away) or strikes again, and any look, smile, or stillness while the sound carries.",
            responseMode: "manipulation",
            supports: ["single chime bar with a large-headed mallet", "ring-versus-damp contrast modeled before the learner's turn"],
          },
        },
      },
    },
    {
      id: "mus-68-inst-03",
      title: "Uneven groups: the 7/8 gear grind",
      skillId: "aivo.music.7.asymmetric-meters",
      type: "narration",
      phase: "instruction",
      prompt:
        "The Gearheads also want a 10-second teaser for social media that sounds like grinding gears, a groove that feels a little lopsided. That's a job for 7/8: seven quick eighth-note pulses in each measure. Seven doesn't split evenly, so musicians group the pulses into 2s and 3s and accent the first pulse of each group. Row A groups them 2+2+3, so the accents fall on pulses 1, 3 and 5 and you count '1 2, 1 2, 1 2 3'. Row B uses the same seven pulses in a different order, 3+2+2, so the accents fall on pulses 1, 4 and 6. Both measures are the same length but feel different, and the group of three is where the gear seems to catch.",
      difficulty: "intro",
      assetRefs: ["img-seven-eight"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Seven pulses, in groups of 2 and 3. Point to Row A's group of 3, the long group.",
            responseMode: "pointing",
            supports: ["group boundaries drawn as thick lines", "one-line prompt read aloud"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: seat the learner at a cajón or large floor drum, and sit beside them. Play Row A as strong-light, strong-light, strong-light-light, swaying side to side with each group so the group of three feels like a longer sway. Invite the learner to join the sway or the strong strokes. Observe whether the learner's movement or strike starts to anticipate the beginning of each group, especially the group that comes after the long one.",
            responseMode: "gesture",
            supports: ["cajón or floor drum played with open hands", "body sway that matches each group length"],
          },
        },
      },
    },
    {
      id: "mus-68-inst-04",
      title: "A motif and how to vary it",
      skillId: "aivo.music.6.theme-and-variation",
      type: "narration",
      phase: "instruction",
      prompt:
        "A theme people remember grows from a motif: a short idea you can recognise in a second. The Gearheads motif is four quarter notes, E, G, A, G, which go up, up, then back down. To develop a motif, change ONE thing and keep the rest. Version A keeps the rhythm and the up-up-down shape but moves every note up one step (F, A, B, A). This is called a sequence, and the full theme uses it in bar 2. Version B keeps the pitches E, G, A, G but swaps in a dotted, long-short rhythm at the start, which gives it more drive. A third move is to flip the direction and keep everything else. This is called an inversion: E-G-A-G goes up, up, down, so its inversion E-C-B-C goes down, down, up, in the same four-quarter-note rhythm and starting on the same note. Version C changes the pitches, the rhythm and the direction all at once, so the listener can no longer hear the link. A variation has to keep enough of the original to sound related.",
      difficulty: "intro",
      assetRefs: ["img-motif"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Original motif: E G A G. Version A: same shape, one step higher. Point to Version A.",
            responseMode: "pointing",
            supports: ["one measure highlighted at a time", "note names printed under every note"],
          },
          NON_VERBAL: {
            prompt:
              "Point to the first note of the original motif, then to the first note of Version A. Do the same for the other three notes: each Version A note sits one step higher. Point to Version C, the version that changes everything.",
            responseMode: "pointing",
            supports: ["note names printed under every note", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "mus-68-inst-05",
      title: "Scoring to picture: hit points and markings",
      skillId: "aivo.music.8.score-video-clip",
      type: "narration",
      phase: "instruction",
      prompt:
        "Film composers line music up with the picture using hit points: exact moments where a sound has to land on an action. Our cue sheet has two of them. The robot powers on at 0:06, and it lifts the cube at 0:20. To place a hit, convert seconds into bars. At 120 beats per minute, each beat lasts half a second, so a four-beat bar lasts 2 seconds. Bar 1 starts at 0:00, bar 2 starts at 0:02, and each later bar starts 2 seconds after the one before. Composers also shape the mood of a cue with markings. pp (pianissimo, very soft) suits a quiet opening. cresc. (crescendo, gradually louder) builds tension. ff (fortissimo, very loud) is for the climax. rit. (ritardando, gradually slower) winds the music down.",
      difficulty: "intro",
      assetRefs: ["img-cue-sheet"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Point to 0:00, where bar 1 starts. Move your finger one tick mark at a time; each tick is the start of a new bar. Point to each red hit line when you reach it.",
            responseMode: "pointing",
            supports: ["tick marks enlarged as pointing targets", "no spoken response required"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "mus-68-guided-01",
      title: "Find the entrance after the silence",
      skillId: "aivo.music.6.subdivide-for-entries",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's count the hook together, slowly: '1 e & a, 2 e & a…'. The cell on beat 2 itself is empty. Keep counting through that silence. On which count does the next hit come in?",
      difficulty: "core",
      assetRefs: ["img-hook-grid"],
      choices: [
        { id: "two-e", label: "The 'e' of beat 2", correct: true },
        { id: "beat-two", label: "Beat 2 itself", correct: false },
        { id: "one-and", label: "The '&' of beat 1", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Find the empty '2' cell. Find the next orange cell. Tap the answer card with its count.",
            responseMode: "selection",
            supports: ["count syllable printed in each cell", "answer cards read aloud on touch"],
          },
        },
      },
    },
    {
      id: "mus-68-guided-02",
      title: "Clap the tie with me",
      skillId: "aivo.music.6.ties-across-beat",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Clap measure 1 of the synth riff with me while we count '1, 2 &, 3 &, 4' out loud. Keep in mind that the tie joins the '&' of 2 to beat 3. Which list shows only the counts where you clap a NEW sound?",
      difficulty: "core",
      assetRefs: ["img-ties"],
      choices: [
        { id: "hold-three", label: "1, 2, &, &, 4 (beat 3 is held, not clapped)", correct: true },
        { id: "every-note", label: "1, 2, &, 3, &, 4 (every printed note gets a clap)", correct: false },
        { id: "beats-only", label: "1, 2, 3, 4 (clap only the beat numbers)", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Point along measure 1 note by note, skipping the note the tie curve runs into. Then tap the answer card that lists only the counts you pointed to.",
            responseMode: "selection",
            supports: ["answer cards read aloud on touch", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: with the learner at the chime bar, count measure 1 aloud slowly. Guide hand-under-hand strikes on 1, on 2, and on the '&' of 2. After the '&' of 2, let the bar ring and hold the mallet up together through '3' while you say 'hold'. Then strike together on the '&' of 3 and on 4. Repeat, giving less hand support each time. Observe whether the learner keeps the mallet up through the held count instead of striking, and whether they strike again on the next '&'.",
            responseMode: "manipulation",
            supports: ["hand-under-hand support faded across repetitions", "spoken 'hold' paired with a raised mallet"],
          },
        },
      },
    },
    {
      id: "mus-68-guided-03",
      title: "Locate Row A's accents",
      skillId: "aivo.music.7.asymmetric-meters",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Count Row A with me using the group numbers, '1 2, 1 2, 1 2 3', and stress every '1'. Now give their positions using the pulse numbers 1 to 7. Which pulses carry the accents?",
      difficulty: "core",
      assetRefs: ["img-seven-eight"],
      choices: [
        { id: "one-three-five", label: "Pulses 1, 3 and 5", correct: true },
        { id: "one-four-six", label: "Pulses 1, 4 and 6", correct: false },
        { id: "odd-pulses", label: "Pulses 1, 3, 5 and 7", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Row A. Read the pulse numbers above its dark cells. Tap the matching card.",
            responseMode: "selection",
            supports: ["pulse numbers enlarged above each cell", "answer cards read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Point to each of Row A's three dark accented cells and the pulse number above it. Then tap the answer card that lists those pulse numbers.",
            responseMode: "selection",
            supports: ["pulse-number row enlarged", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "mus-68-guided-04",
      title: "Decode the score's markings",
      skillId: "aivo.music.7.show-expression-terms",
      type: "match",
      phase: "guided_practice",
      prompt:
        "The draft score for our cue uses six expressive markings, and a player has to turn each one into sound. Let's decode them together. Say each term aloud, picture what your hands would do, then match each marking to the sound it asks for.",
      difficulty: "core",
      choices: [
        { id: "pp", label: "pp (pianissimo)", value: "very soft" },
        { id: "cresc", label: "cresc. (crescendo)", value: "gradually louder" },
        { id: "ff", label: "ff (fortissimo)", value: "very loud" },
        { id: "rit", label: "rit. (ritardando)", value: "gradually slower" },
        { id: "legato", label: "legato", value: "smooth and connected" },
        { id: "staccato", label: "staccato", value: "short and detached" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag each marking card onto its meaning card. Touch any card to hear it read aloud before you drag.",
            responseMode: "manipulation",
            supports: ["marking and meaning cards read aloud on touch", "snap-to-card drop zones"],
          },
        },
      },
    },
    {
      id: "mus-68-guided-05",
      title: "Trace the theme to its high point",
      skillId: "aivo.music.8.analyze-melodic-design",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Here is the whole 8-bar Gearheads theme as a pitch-over-time graph: higher blocks are higher notes, and longer blocks are longer notes. Let's trace it together from bar 1. Phrase 1 climbs, then sinks to a long note. Phrase 2 starts with the motif again and climbs. In which bar does the theme reach its single highest note, its high point?",
      difficulty: "core",
      assetRefs: ["img-theme-contour"],
      choices: [
        { id: "bar-six", label: "Bar 6, on high C (degree 8)", correct: true },
        { id: "bar-two", label: "Bar 2, on B (degree 7)", correct: false },
        { id: "bar-eight", label: "Bar 8, the final bar", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Find the highest block on the graph. Tap the answer card with its bar.",
            responseMode: "selection",
            supports: ["answer cards read aloud on touch", "pitch rows labeled with note names"],
          },
        },
      },
    },
    {
      id: "mus-68-guided-06",
      title: "Model: a performance choice with a reason",
      skillId: "aivo.music.8.design-an-interpretation",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Performers don't just decide how loud or fast to play; they give reasons that come from the music. Here's a model: 'I'll make bar 4 a little softer and hold its D slightly, because it's a pause, not the ending.' That choice names a bar, says what changes in the sound, and gives a melodic reason. Use the same test on the plans below. Which one is a performance choice backed by evidence from the theme?",
      difficulty: "core",
      assetRefs: ["img-theme-contour"],
      choices: [
        {
          id: "build-to-peak",
          label: "Crescendo through bar 5 into bar 6, because the high C there is the theme's peak",
          correct: true,
        },
        { id: "halfway-loud", label: "Play bar 4 loudest, because it's halfway through the theme", correct: false },
        { id: "all-ff", label: "Play every bar ff, because the video is meant to be hype", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Good plans give a reason from the music. Tap the plan that points to the theme's highest note.",
            responseMode: "selection",
            supports: ["answer cards read aloud on touch", "contour graph beside the cards"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "mus-68-indep-01",
      title: "Every between-beat hit",
      skillId: "aivo.music.6.subdivide-for-entries",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "On your own, clap the whole drum hook while counting aloud. Then tap EVERY count where a hit starts between beats, meaning on an 'e', '&' or 'a' rather than on a beat number.",
      difficulty: "core",
      assetRefs: ["img-hook-grid"],
      choices: [
        { id: "c1", label: "1", correct: false },
        { id: "c1and", label: "& of 1", correct: true },
        { id: "c2", label: "2", correct: false },
        { id: "c2e", label: "e of 2", correct: true },
        { id: "c2and", label: "& of 2", correct: true },
        { id: "c3", label: "3", correct: false },
        { id: "c3a", label: "a of 3", correct: true },
        { id: "c4", label: "4", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Each answer card names a count. Find that count's cell on the grid. Tap every card whose cell is orange and does NOT sit right after a thick beat line.",
            responseMode: "selection",
            supports: ["count labels printed above every grid cell", "answer cards read aloud on touch"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: play only the hook's on-beat hits (1, 3 and 4) on a frame drum while the learner holds a hand drum. Leave the spaces between beats open. With an expectant look and a slight lean toward the learner, invite them to fill a gap, starting with the gap right after your beat-1 stroke. Observe, over three or four cycles, whether the learner's strikes land in the gaps between your strokes rather than on top of them.",
            responseMode: "manipulation",
            supports: ["call-and-fill turn-taking on two drums", "expectant pause and lean as the only cue"],
          },
        },
      },
    },
    {
      id: "mus-68-indep-02",
      title: "Match the grouping to the gear clunks",
      skillId: "aivo.music.7.asymmetric-meters",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "The video editor recut the teaser, and now a gear clunks on pulses 1, 3 and 6 of every 7/8 measure. Neither Row A nor Row B fits anymore, so you need a new grouping. Your groove's accents have to line up with the clunks. Which grouping puts the accents exactly there?",
      difficulty: "core",
      assetRefs: ["img-seven-eight"],
      choices: [
        { id: "two-three-two", label: "2+3+2", correct: true },
        { id: "two-two-three", label: "2+2+3", correct: false },
        { id: "three-two-two", label: "3+2+2", correct: false },
        { id: "three-four", label: "3+4", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Clunks on pulses 1, 3, 6. Tap the grouping card that matches.",
            responseMode: "selection",
            supports: ["each grouping card shows its groups as blocks over pulses 1-7", "answer cards read aloud on touch"],
          },
        },
      },
    },
    {
      id: "mus-68-indep-03",
      title: "Which versions still sound related?",
      skillId: "aivo.music.6.theme-and-variation",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "The student council heard about the Gearheads theme and wants a jingle for its food drive. Its motif is C-D-E-C in four quarter notes: up, up, then down a leap. Four students sent in versions, written as note names and rhythms. Use the moves from the Gearheads motif to judge them. Tap EVERY version that changes only one thing and keeps enough of the original to still sound related.",
      difficulty: "core",
      choices: [
        { id: "sequence", label: "D-E-F-D, four quarter notes", correct: true },
        { id: "rhythm", label: "C-D-E-C as dotted quarter, eighth, quarter, quarter", correct: true },
        { id: "inversion", label: "C-B-A-C, four quarter notes", correct: true },
        { id: "unrelated", label: "A half-note G, then quarter notes F and B", correct: false },
        { id: "reordered", label: "E-C-D-C as eighth, eighth, half, quarter", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Each answer card shows its version as note names with a small up/down arrow above each move. The original C-D-E-C goes up, up, down in four even notes. Compare each card's arrows and rhythm with that, then tap every card that changes only one thing.",
            responseMode: "selection",
            supports: ["contour arrows printed on every answer card", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out three chime bars, C, D and E, in a row. Play the food-drive motif C-D-E-C on them a few times. Next, play the same bars in the long-short rhythm (dotted quarter, eighth, quarter, quarter). Last, play a contrasting idea on bars from another set. After each one, pause and offer the mallet. Observe whether the learner reaches for or plays the C-D-E bars after the related version, and whether their response changes after the unrelated one (stillness, looking away, choosing a different bar).",
            responseMode: "manipulation",
            supports: ["chime bars on a stable stand with a large-headed mallet", "pause-and-offer turn after each version, with any reach or look honored"],
          },
        },
      },
    },
    {
      id: "mus-68-indep-04",
      title: "Place the power-on hit",
      skillId: "aivo.music.8.score-video-clip",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "The robot powers on at 0:06. At 120 BPM in 4/4, every bar lasts 2 seconds and bar 1 starts at 0:00. On the downbeat of which bar should the power-on hit land?",
      difficulty: "core",
      assetRefs: ["img-cue-sheet"],
      choices: [
        { id: "bar-4", label: "Bar 4", correct: true },
        { id: "bar-3", label: "Bar 3", correct: false },
        { id: "bar-6", label: "Bar 6", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "mus-68-indep-05",
      title: "Perform two markings",
      skillId: "aivo.music.7.show-expression-terms",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Now turn markings into sound yourself. Perform the Gearheads motif E-G-A-G twice. You can sing it on 'doo', hum it, or play it on any instrument. Take 1 is marked pp and legato. Take 2 is marked ff and staccato. Keep the same notes and tempo in both takes, so the only differences a listener hears are the ones the markings ask for.",
      freeForm: true,
      difficulty: "core",
      assetRefs: ["img-motif"],
      rubric: {
        criteria: [
          {
            id: "dynamic-contrast",
            description: "Take 1 is audibly very soft and Take 2 is audibly very loud (pp vs ff)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "The two takes are at about the same volume." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Take 2 is louder than Take 1, but the gap is small, or the volume drifts within a take.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Take 1 stays clearly very soft and Take 2 stays clearly very loud from first note to last.",
              },
            ],
          },
          {
            id: "articulation-contrast",
            description: "Take 1 notes are connected (legato) and Take 2 notes are separated (staccato)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Both takes join (or separate) the notes the same way." },
              {
                score: 2,
                label: "Developing",
                descriptor: "One take shows its articulation clearly, but the other doesn't.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Take 1's notes flow into each other with no gaps, and Take 2's notes are short with audible gaps between them.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hum or tap the motif twice: first soft and smooth, then loud and short.",
            responseMode: "gesture",
            supports: ["two cards shown in turn: 'pp legato' and 'ff staccato'", "humming or tapping accepted instead of words"],
          },
          NON_VERBAL: {
            prompt:
              "Tap the motif's four notes on a table or drum, twice. Take 1: soft taps with your fingertips, sliding from one tap to the next. Take 2: firm, short taps that bounce straight off.",
            responseMode: "gesture",
            supports: ["marking cards 'pp legato' and 'ff staccato' shown in turn", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner a hand drum. Play four soft, smooth strokes, letting your hand glide between them, then four firm, short strokes at a moderate (not startling) volume. Offer the drum after each pair and copy back whatever the learner plays. Observe whether the learner's strikes change in force or length between your soft and firm models.",
            responseMode: "manipulation",
            supports: ["hand drum played with an open hand at moderate volume", "facilitator copies the learner's playing back as a turn-taking reply"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "mus-68-form-01",
      title: "Check: Jordan's clap plan",
      skillId: "aivo.music.6.ties-across-beat",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Jordan claps measure 2 of the synth riff as '1, 2, &, 3, 4', which is five claps. Check it against the notation. What did Jordan get wrong?",
      difficulty: "core",
      assetRefs: ["img-ties"],
      choices: [
        {
          id: "reclapped-tie",
          label: "Jordan clapped beat 3 again, but the tie carries the '&' note through it",
          correct: true,
        },
        { id: "missing-and", label: "Jordan also needed a clap on the '&' of beat 3", correct: false },
        { id: "nothing", label: "Nothing: ties only change pitch, so every note gets a clap", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Measure 2. The tie runs into beat 3. What did Jordan do on beat 3? Tap the card.",
            responseMode: "selection",
            supports: ["tie curve highlighted", "answer cards read aloud on touch"],
          },
        },
      },
    },
    {
      id: "mus-68-form-02",
      title: "Check: the big lift",
      skillId: "aivo.music.8.score-video-clip",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "The biggest hit in the cue belongs on the moment the robot lifts the cube, at 0:20. The tempo hasn't changed: 120 BPM in 4/4, 2 seconds per bar, with bar 1 starting at 0:00. On which bar's downbeat does the hit land?",
      difficulty: "core",
      assetRefs: ["img-cue-sheet"],
      choices: [
        { id: "bar-11", label: "Bar 11", correct: true },
        { id: "bar-10", label: "Bar 10", correct: false },
        { id: "bar-20", label: "Bar 20", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Point to 0:00: that's bar 1. Point to each tick mark in turn, counting bars on your fingers, until you reach the 0:20 hit line. Then tap the answer card for the bar you landed on.",
            responseMode: "selection",
            supports: ["tick marks enlarged as pointing targets", "three large answer cards"],
          },
        },
      },
    },
    {
      id: "mus-68-form-03",
      title: "Check: two resting places",
      skillId: "aivo.music.8.analyze-melodic-design",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "The theme rests on a long note twice, in bar 4 and in bar 8, and players often treat both of them as endings. Look at which note each one rests on. Why does bar 4 feel like a pause that wants to keep going, while bar 8 feels finished?",
      difficulty: "core",
      assetRefs: ["img-theme-contour"],
      choices: [
        {
          id: "home-note",
          label: "Bar 4 rests on D, one step away from home, but bar 8 lands on C, the home note (degree 1)",
          correct: true,
        },
        { id: "shorter", label: "The long note in bar 4 is shorter than the one in bar 8", correct: false },
        { id: "high-point", label: "Bar 4 is the theme's high point, so it can't be an ending", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Point to the long block in bar 4 and read its note name at the left. Do the same for bar 8. Then tap the answer card that explains why only one of them sounds finished.",
            responseMode: "selection",
            supports: ["scale-degree labels enlarged", "answer cards read aloud on touch"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: play or sing the 8-bar theme at a steady tempo on a keyboard. Pause after the long D in bar 4, and again after the long C in bar 8. During each pause, stay still and watch the learner for about five seconds. Observe whether the learner shows anticipation after bar 4 (looking at you or the keyboard, vocalizing, reaching) and settles or looks away after bar 8. Repeat on another day before drawing a conclusion.",
            responseMode: "eye_gaze",
            supports: ["live keyboard or voice performance at a steady tempo", "five-second observation window after each pause"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "mus-68-reteach-01",
      title: "Reteach: sing the hold",
      skillId: "aivo.music.6.ties-across-beat",
      type: "narration",
      phase: "reteach",
      prompt:
        "If you clapped beat 3 in the tie checks, try singing the riff instead of clapping it. A clap is always short, so a tied note feels like 'nothing happens'. When you sing, you can hear the note keep going. Sing 'doo' on each new note and stretch it through any held counts. Measure 1 becomes 'doo, doo-doo——, doo, doo': the long 'doo——' starts on the '&' of 2 and is still sounding on beat 3. Measure 2 becomes 'doo, doo-doo————, doo': the stretched 'doo' carries through 3 and the '&' of 3, and you sing again only on 4. Tap your foot on every beat, and change your voice only when a new note starts.",
      difficulty: "intro",
      assetRefs: ["img-ties"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Point to the note where the long 'doo' starts. Slide your finger along the tie to beat 3. One sound.",
            responseMode: "pointing",
            supports: ["tie curve highlighted", "one-line prompt read aloud"],
          },
          NON_VERBAL: {
            prompt:
              "Use your finger as the 'doo'. In measure 2, touch the note on the '&' of 2 and slide along the tie through beat 3 and its '&' without lifting. Lift, then touch the note on 4. Your finger shows one long sound, then one new sound.",
            responseMode: "pointing",
            supports: ["notes and tie enlarged as pointing targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use a sealed rainstick for the held sound. Tip it over on the '&' of 2 and let the rain run through beat 3, tapping beat 3 lightly on the learner's shoulder. Then strike a hand drum on the next '&' and on 4. Offer the rainstick to the learner for the held note. Observe whether the learner tips it and lets the sound run (instead of shaking it briefly), and whether they pause before the next drum stroke.",
            responseMode: "manipulation",
            supports: ["sealed full-size rainstick for the sustained sound", "shoulder tap marks the beat that is felt but not played"],
          },
        },
      },
    },
    {
      id: "mus-68-reteach-02",
      title: "Reteach: bar 1 starts at zero",
      skillId: "aivo.music.8.score-video-clip",
      type: "narration",
      phase: "reteach",
      prompt:
        "If your hit-point answer was one bar early (bar 3 instead of 4, or bar 10 instead of 11), you divided correctly but started counting in the wrong place. Think of a race: lap 1 begins at the start line, not after the first lap. On the cue sheet, the tick marks are 2 seconds apart, so each tick is where a new bar begins. Put your finger on 0:00 and say 'bar 1'. Move one tick at a time: 0:02 is bar 2, 0:04 is bar 3, 0:06 is bar 4. The shortcut is seconds ÷ 2, then add 1. For the cube lift, 20 ÷ 2 = 10, and 10 + 1 = bar 11.",
      difficulty: "intro",
      assetRefs: ["img-cue-sheet"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Finger on 0:00: that's bar 1. Move one tick: bar 2. Keep going, one bar per tick, until you point to the 0:06 line.",
            responseMode: "pointing",
            supports: ["tick marks enlarged as pointing targets", "one-line steps read aloud"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "mus-68-trans-01",
      title: "New clip: the food-drive PSA",
      skillId: "aivo.music.8.score-video-clip",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "People noticed the Gearheads music, and now the student council wants your class to score its 24-second public service announcement for the community food drive. This music is slower: 80 BPM in 4/4. At 0:18 a volunteer hands a full box to a neighbor, and that moment needs a warm, full chord. Work it out: how long does one bar last at this tempo, and on which bar's downbeat does the chord land?",
      difficulty: "stretch",
      choices: [
        { id: "bar-7", label: "Each bar lasts 3 seconds, so the chord lands on bar 7", correct: true },
        { id: "bar-6", label: "Each bar lasts 3 seconds, so the chord lands on bar 6", correct: false },
        { id: "bar-10", label: "Each bar still lasts 2 seconds, so the chord lands on bar 10", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "80 BPM, 4 beats per bar. Bar 1 starts at 0:00. Which bar starts at 0:18? Tap the answer card.",
            responseMode: "selection",
            supports: ["answer cards read aloud on touch", "a blank timeline to mark bar starts on"],
          },
        },
      },
    },
    {
      id: "mus-68-trans-02",
      title: "New mood: the book-club promo",
      skillId: "aivo.music.7.show-expression-terms",
      type: "voice",
      phase: "transfer",
      prompt:
        "This one's a different video with a different mood. The library's book club wants to use the Gearheads motif (E-G-A-G) in its calm, cozy promo. Choose at least two expressive markings that would make the same four notes sound calm instead of hyped. They can be dynamics, tempo terms or articulations. For each marking, say what it tells the player to do and how it changes the mood.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-motif"],
      rubric: {
        criteria: [
          {
            id: "term-meaning",
            description: "Names expressive markings and states accurately what each tells the player to do",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names no marking, or defines every marking named wrongly (for example, says 'staccato means smooth').",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Accurately defines exactly one marking, whether one or more markings are named.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names two or more markings (for example p, legato, adagio, rit.) and defines each one accurately.",
              },
            ],
          },
          {
            id: "mood-link",
            description: "Explains how each marking moves the motif from hyped toward calm",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no link between the markings and the calm mood." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says the markings make it 'calmer' without saying what changes in the sound.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains a specific sound change for each marking (softer, smoother, or slower) and why it suits a cozy scene.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Calm version of the motif. Say one loudness word and one speed word: soft or loud, then slow or fast.",
            responseMode: "single_word",
            supports: ["four word cards: soft, loud, slow, fast", "marking symbol shown beside each word (p, f, adagio, allegro)"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: show a printed still from the book-club video (readers on a couch). Play the motif on chime bars twice: once gently with a soft yarn mallet, and once firmly with a hard rubber mallet. Then hold both mallets out, the same distance from the learner. Observe which mallet the learner reaches for or looks at, and how hard they strike with it. Repeat with a still of the robot to see whether the choice changes with the picture.",
            responseMode: "manipulation",
            supports: ["two mallets of different hardness held at equal distance", "printed video stills (book club and robot) for comparison"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "mus-68-summ-01",
      title: "Compose Version D",
      skillId: "aivo.music.6.theme-and-variation",
      type: "draw",
      phase: "summative",
      prompt:
        "For your end-of-unit composition, the cheer at 0:26 needs Version D of the motif. On a blank 4/4 staff (or using letter names with rhythm symbols), write ONE measure that changes exactly one feature of E-G-A-G and keeps the others. You can change its starting pitch, its rhythm, or its direction. Check that your note values add up to exactly 4 beats, then label what you changed and what you kept.",
      difficulty: "stretch",
      assetRefs: ["img-motif"],
      rubric: {
        criteria: [
          {
            id: "related-variation",
            description: "Changes one feature of the motif while keeping it recognisable",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Copies the motif unchanged, or changes pitch, rhythm and direction together so the link is lost.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Changes two features, or makes a change that only partly keeps the original's shape or rhythm.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Changes exactly one feature (pitch level, rhythm, or direction) and clearly keeps the others.",
              },
            ],
          },
          {
            id: "notation-accuracy",
            description: "Writes a readable measure whose note values total exactly four beats",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Note values are missing, or the measure is clearly over or under 4 beats." },
              {
                score: 2,
                label: "Developing",
                descriptor: "The measure totals 4 beats, but some pitches or rhythm symbols are unclear.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "The measure totals exactly 4 beats, with every pitch and rhythm readable by another player.",
              },
            ],
          },
          {
            id: "change-label",
            description: "Labels the feature changed and the features kept",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No label, or the label does not match what was written." },
              { score: 2, label: "Developing", descriptor: "Labels the change but not what was kept." },
              { score: 3, label: "Secure", descriptor: "Labels both the change and what was kept, and both match the notation." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "On the drawing canvas, use the note stamps (quarter, eighth, dotted quarter, half) to place one 4-beat measure of Version D on the blank staff, with the note-name strip under it as a guide. Then circle one of the printed words under the staff: pitch level, rhythm, or direction.",
            responseMode: "drawing",
            supports: ["note-shape stamps and a note-name strip replace freehand notation", "printed change words to circle"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out the E, G and A chime bars and play the original motif E-G-A-G twice, keeping the same four even beats. Then swap in the F, A and B bars (the same layout, one step higher), play E-G-A-G's rhythm once on the hand drum, and offer the mallet with an expectant pause. Observe and record: whether the learner plays four strikes in the motif's even rhythm (rhythm kept), whether they use the new bars (pitch changed), and whether their strikes move up and then back down like the original (shape kept). On another turn, keep the E-G-A bars and tap a long-short rhythm on the learner's shoulder to see whether they keep the bars but change the rhythm. Write down the bars struck in order as the composition sample.",
            responseMode: "manipulation",
            supports: ["chime bars E, F, G, A, B on a stand with a large-headed mallet", "keep-versus-change observation record for each turn"],
          },
        },
      },
    },
    {
      id: "mus-68-summ-02",
      title: "Cue the whole video",
      skillId: "aivo.music.8.score-video-clip",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Final scoring task: drag each music cue card onto the moment on the cue sheet that it should accompany, so the soundtrack follows the action from the logo to the cheers. Think about which moment deserves the biggest hit, and how the music should start and end.",
      difficulty: "stretch",
      assetRefs: ["img-cue-sheet"],
      choices: [
        { id: "pad", label: "Very soft, smooth pad (pp, legato)", value: "0:00 logo fades in" },
        { id: "small-hit", label: "Single accented hit (mf)", value: "0:06 robot powers on" },
        { id: "build", label: "Hook rhythm, growing louder (cresc.)", value: "0:08-0:20 build montage" },
        { id: "big-hit", label: "Biggest hit of the cue (ff)", value: "0:20 robot lifts cube" },
        { id: "return", label: "Motif returns, slowing down (rit.)", value: "0:26 team cheers" },
      ],
      rubric: {
        criteria: [
          {
            id: "hit-points",
            description: "Puts the two hit cards on the two hit points, with the bigger hit on the bigger moment",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Neither hit card is on a red hit-point moment." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Both hit cards are on hit points but swapped (the ff hit is on the power-on), or only one hit card is on a hit point.",
              },
              { score: 3, label: "Secure", descriptor: "The mf hit is on 0:06 (power-on) and the ff hit is on 0:20 (cube lift)." },
            ],
          },
          {
            id: "mood-arc",
            description: "Shapes the cue's mood around the hits: soft opening, building montage, slowing ending",
            levels: [
              { score: 1, label: "Emerging", descriptor: "None of the three non-hit cards (pad, crescendo, ritardando) is on its moment." },
              {
                score: 2,
                label: "Developing",
                descriptor: "One or two of the pad, crescendo and ritardando cards are on their moments.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "The pp pad opens at 0:00, the crescendo covers the 0:08-0:20 montage, and the ritardando ends on the 0:26 cheers.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Touch each cue card to hear it read aloud. Then drag each card onto the video moment it fits.",
            responseMode: "manipulation",
            supports: ["cue and moment cards read aloud on touch", "snap-to-moment drop zones"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay out five printed stills from the Gearheads video, in order: logo, robot powering on, building, cube lift, cheering. Set a large floor drum on the floor in front of the learner and give them a soft, padded beater. (Use a cymbal only if the learner already enjoys loud sounds, and then only on a weighted stand set below ear level and an arm's length away, played with a yarn mallet. Skip it entirely for sound-sensitive learners.) Flip through the stills one at a time at a steady pace, humming softly under the first one. Observe whether the learner strikes when the power-on and cube-lift stills appear, and whether their strongest strike comes on the cube lift. Note when each strike happens compared with each flip, and stop at once if the learner covers their ears or pulls away.",
            responseMode: "manipulation",
            supports: ["printed video stills flipped at a steady pace", "large floor drum with a padded beater as the default instrument"],
          },
        },
      },
    },
    {
      id: "mus-68-summ-03",
      title: "Pitch your interpretation",
      skillId: "aivo.music.8.design-an-interpretation",
      type: "voice",
      phase: "summative",
      prompt:
        "Last step: the Gearheads captain wants to know how your ensemble will perform the 8-bar theme. Using the contour graph, give a performance plan with at least three choices. For example, say where you will build toward the high point, how you will shape the resting place in bar 4 compared with bar 8, and which dynamic, tempo, or articulation marking you will use. Give a reason for each choice that connects to the melody (its shape, high point, or home note) or to the hype mood of the video.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-theme-contour"],
      rubric: {
        criteria: [
          {
            id: "landmark-choices",
            description: "Makes performance choices tied to the theme's melodic landmarks (high point in bar 6, resting places in bars 4 and 8)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Gives general choices ('play it well', 'loud') that are not tied to any bar or landmark.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Ties one or two choices to a landmark, or places the high point in the wrong bar.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Ties at least three choices to correct landmarks, for example building into bar 6 and shaping bar 4 as a pause and bar 8 as an ending.",
              },
            ],
          },
          {
            id: "justification",
            description: "Gives a reason for each choice, based on the melody or the video",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no reasons, or only 'because it sounds good'." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gives a reason for some choices, but the reasons don't refer to the melody or the video.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Justifies each choice with melodic evidence (contour, home note) or the video (hype, cube lift).",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Your plan in short answers. Which bar is the loudest? Say its number. Then say 'pause' or 'end' for bar 4.",
            responseMode: "single_word",
            supports: ["bar-number cards 1-8", "two word cards: pause / end"],
          },
        },
      },
    },
  ],
};

export const music68Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-07T00:00:00Z",
  standards: [
    "aivo.music.6.subdivide-for-entries",
    "aivo.music.6.ties-across-beat",
    "aivo.music.6.theme-and-variation",
    "aivo.music.7.asymmetric-meters",
    "aivo.music.7.show-expression-terms",
    "aivo.music.8.analyze-melodic-design",
    "aivo.music.8.score-video-clip",
    "aivo.music.8.design-an-interpretation",
  ],
  releaseNotes:
    "Version 1.0.0: first grades 6-8 pack for the Cadence music tutor (K12-4 Wave 4). Students score a 30-second hype video for a middle-school robotics team, the Gearheads. Along the way they count sixteenth-note entrances, hold ties across the beat, group 7/8 pulses, develop a motif (sequence, rhythm change, inversion), trace the theme's high point and resting places, decode and perform expressive markings, place hit points by converting seconds to bars, and plan a justified interpretation. The pack runs from instruction through summative evidence, with five-level adaptations, facilitator-led real-instrument routines for PRE_SYMBOLIC learners (moderate volume, choke-safe, stop on any sign of distress), rubrics on all constructed responses, and six checksum-verified inline-SVG notation, grid and cue-sheet assets. There are no audio assets; learners clap, tap, and read notation instead. AI-authored; this sealed attestation is self-asserted — the curriculum owner's approval of the pack PR is the review of record.",
});

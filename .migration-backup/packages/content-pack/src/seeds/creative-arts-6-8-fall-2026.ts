/**
 * Creative Arts (visual art), grades 6-8 — Fall 2026.
 *
 * Complete authored instructional sequence anchored on the reviewed
 * `k12w2-art-k-8` graph (grade 6-8 skills). The unit runs one real design
 * brief from start to finish: the school art club designs a recruiting
 * poster for "Clean Creek Day", a neighborhood creek cleanup run by the
 * Millbrook Creek Watershed volunteers, to hang in the school hallway, the
 * public library, and the Fifth Street bus shelter. Skills, in arc order:
 *
 *   1. aivo.art.6.reserve-negative-space  (g6) — purposeful open space
 *   2. aivo.art.7.plan-structure-armature (g7) — triangle / L / S skeletons
 *   3. aivo.art.7.extend-value-range      (g7) — deep darks, protected highlights
 *   4. aivo.art.6.iterate-three-stages    (g6) — one idea, three versions, three problems
 *   5. aivo.art.7.design-for-use          (g7) — the shrink test for display size
 *   6. aivo.art.7.flag-taste-judgment     (g7) — preference vs. purpose-based evaluation
 *   7. aivo.art.7.score-against-criteria  (g7) — respectful, evidence-backed scoring
 *   8. aivo.art.8.recrop-shift-meaning    (g8) — the frame decides the story (taught on V3,
 *                                               transferred to cleanup-day photos)
 *   9. aivo.art.8.annotate-elements-mood  (g8) — artist statement linking choices to feeling
 *                                               (modeled on V3, then written for own poster)
 *
 * Sequence: instruction → guided practice → independent practice →
 * formative checks → reteach (the "foggy middle grays" and "empty space is
 * unfinished" misconceptions) → transfer (photo crops for the campaign's
 * social post; critiquing a library mural) → summative evidence (scoring a
 * thumbnail against the critique card, the final poster, and an artist
 * statement), with rubrics on every draw / free-form / summative item.
 *
 * Levels: STANDARD and SUPPORTED work from the same studio visuals with
 * chunking and modeled think-alouds for SUPPORTED; LOW_VERBAL items ask
 * for one word, number, or tap; NON_VERBAL items are fully answerable by
 * tap, drag, design-tool tiles, or AAC cards; PRE_SYMBOLIC items are
 * facilitator scripts with real, age-respectful design materials (A3
 * boards, large gray value cards under a lamp, foam/cord armature cards —
 * no small loose parts) and name what to observe as evidence.
 *
 * Inline-SVG assets are real teaching visuals (value scale, armature
 * guides, a three-stage thumbnail series, a shrink test, crop frames, a
 * critique card); every one is used by the prompts that reference it.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const VALUE_SCALE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 100'><rect x='0' y='0' width='300' height='100' fill='#fafafa'/><g font-family='sans-serif' text-anchor='middle'><text x='150' y='12' font-size='10' font-weight='bold' fill='#222'>VALUE SCALE</text><g stroke='#333' stroke-width='1'><rect x='10' y='34' width='40' height='36' fill='#ffffff'/><rect x='50' y='34' width='40' height='36' fill='#d9d9d9'/><rect x='90' y='34' width='40' height='36' fill='#b3b3b3'/><rect x='130' y='34' width='40' height='36' fill='#8c8c8c'/><rect x='170' y='34' width='40' height='36' fill='#666666'/><rect x='210' y='34' width='40' height='36' fill='#404040'/><rect x='250' y='34' width='40' height='36' fill='#141414'/></g><g stroke='#555' stroke-width='1.5'><line x1='12' y1='29' x2='48' y2='29'/><line x1='212' y1='29' x2='288' y2='29'/></g><text x='30' y='25' font-size='8' fill='#333'>highlights</text><text x='250' y='25' font-size='8' fill='#333'>deep darks (6-7)</text><g font-size='10' fill='#222'><text x='30' y='83'>1</text><text x='70' y='83'>2</text><text x='110' y='83'>3</text><text x='150' y='83'>4</text><text x='190' y='83'>5</text><text x='230' y='83'>6</text><text x='270' y='83'>7</text></g><g font-size='8' fill='#555'><text x='30' y='95'>lightest</text><text x='150' y='95'>middle</text><text x='270' y='95'>darkest</text></g></g></svg>`;

const ARMATURES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 122'><g fill='#f7f4ee' stroke='#555' stroke-width='1.5'><rect x='10' y='8' width='80' height='92'/><rect x='110' y='8' width='80' height='92'/><rect x='210' y='8' width='80' height='92'/></g><g fill='#6d6d6d'><circle cx='50' cy='30' r='6'/><rect x='44' y='37' width='12' height='32'/><circle cx='28' cy='66' r='5'/><rect x='23' y='72' width='10' height='18'/><circle cx='72' cy='66' r='5'/><rect x='67' y='72' width='10' height='18'/></g><polygon points='50,18 16,94 84,94' fill='none' stroke='#e8710a' stroke-width='2' stroke-dasharray='4 3'/><rect x='117' y='18' width='12' height='66' fill='#8a5a2b'/><circle cx='123' cy='22' r='12' fill='#4f8a3c'/><rect x='110' y='82' width='80' height='14' fill='#5b8fc7'/><polyline points='123,14 123,89 186,89' fill='none' stroke='#e8710a' stroke-width='2' stroke-dasharray='4 3'/><path d='M216 96 C 292 92, 292 70, 252 66 S 214 44, 272 20' fill='none' stroke='#5b8fc7' stroke-width='9' stroke-linecap='round'/><path d='M216 96 C 292 92, 292 70, 252 66 S 214 44, 272 20' fill='none' stroke='#e8710a' stroke-width='2' stroke-dasharray='4 3'/><g font-family='sans-serif' font-size='9' font-weight='bold' text-anchor='middle' fill='#333'><text x='50' y='114'>TRIANGLE</text><text x='150' y='114'>L</text><text x='250' y='114'>S-CURVE</text></g></svg>`;

const THUMBNAILS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 138'><g fill='#f2f2f2' stroke='#444' stroke-width='1.5'><rect x='6' y='6' width='88' height='112'/><rect x='106' y='6' width='88' height='112'/><rect x='206' y='6' width='88' height='112'/></g><rect x='6' y='70' width='88' height='12' fill='#999'/><circle cx='82' cy='18' r='7' fill='#aaa'/><text x='50' y='52' font-size='6' text-anchor='middle' fill='#888' font-family='sans-serif'>clean creek day</text><text x='50' y='59' font-size='4' text-anchor='middle' fill='#888' font-family='sans-serif'>sat 9 am · park</text><g fill='#777'><rect x='12' y='18' width='5' height='4'/><rect x='28' y='30' width='5' height='4'/><rect x='58' y='20' width='5' height='4'/><rect x='18' y='92' width='5' height='4'/><rect x='38' y='100' width='5' height='4'/><rect x='68' y='94' width='5' height='4'/><rect x='84' y='58' width='5' height='4'/><rect x='10' y='58' width='5' height='4'/><rect x='50' y='88' width='5' height='4'/><rect x='78' y='106' width='5' height='4'/><rect x='26' y='108' width='5' height='4'/><rect x='62' y='38' width='5' height='4'/><circle cx='18' cy='38' r='2.5'/><rect x='16' y='41' width='4' height='7'/><circle cx='30' cy='88' r='2.5'/><rect x='28' y='91' width='4' height='7'/><circle cx='72' cy='56' r='2.5'/><rect x='70' y='59' width='4' height='7'/><circle cx='88' cy='88' r='2.5'/><rect x='86' y='91' width='4' height='7'/></g><path d='M114 116 C 190 112, 190 90, 150 86 S 112 70, 170 60' fill='none' stroke='#8c8c8c' stroke-width='9' stroke-linecap='round'/><text x='150' y='26' font-size='8' font-weight='bold' text-anchor='middle' fill='#8c8c8c' font-family='sans-serif'>CLEAN CREEK DAY</text><text x='150' y='35' font-size='5' text-anchor='middle' fill='#8c8c8c' font-family='sans-serif'>SAT 9 AM · PARK</text><g fill='#8c8c8c'><circle cx='187' cy='92' r='4'/><rect x='183' y='96' width='8' height='14'/><circle cx='180' cy='112' r='3.5'/></g><path d='M214 116 C 290 112, 290 90, 250 86 S 212 70, 270 60' fill='none' stroke='#262626' stroke-width='9' stroke-linecap='round'/><g fill='#ffffff'><ellipse cx='275.5' cy='101' rx='2.5' ry='1.2'/><ellipse cx='223' cy='75' rx='2.5' ry='1.2'/></g><g font-family='sans-serif' font-weight='bold' text-anchor='middle' fill='#141414'><text x='250' y='24' font-size='11'>CLEAN CREEK</text><text x='250' y='37' font-size='11'>DAY</text><text x='250' y='49' font-size='8'>SAT 9 AM · PARK</text></g><g fill='#404040'><circle cx='287' cy='92' r='4'/><rect x='283' y='96' width='8' height='14'/><circle cx='280' cy='112' r='3.5'/></g><g font-family='sans-serif' font-size='10' font-weight='bold' text-anchor='middle' fill='#222'><text x='50' y='132'>V1</text><text x='150' y='132'>V2</text><text x='250' y='132'>V3</text></g></svg>`;

const SHRINK_TEST_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 136'><rect x='0' y='0' width='300' height='136' fill='#e9e4da'/><text x='150' y='12' font-size='8' text-anchor='middle' fill='#333' font-family='sans-serif'>SHRINK TEST: both posters at 25% (about how they look from 3 m)</text><rect x='40' y='20' width='80' height='100' fill='#f5f5f5' stroke='#333'/><g font-family='sans-serif' font-weight='bold' text-anchor='middle' fill='#111'><text x='80' y='40' font-size='14'>CLEAN</text><text x='80' y='56' font-size='12'>CREEK DAY</text><text x='80' y='114' font-size='8'>SAT 9 AM · PARK</text></g><path d='M40 78 q20 -12 40 0 q20 12 40 0 v22 h-80 z' fill='#1d3557'/><rect x='180' y='20' width='80' height='100' fill='#f5f5f5' stroke='#333'/><text x='220' y='30' font-size='5' text-anchor='middle' fill='#aaa' font-family='sans-serif'>clean creek day</text><g stroke='#bbb' stroke-width='0.6'><line x1='188' y1='36' x2='252' y2='36'/><line x1='188' y1='39' x2='252' y2='39'/><line x1='188' y1='42' x2='252' y2='42'/><line x1='188' y1='45' x2='252' y2='45'/><line x1='188' y1='48' x2='236' y2='48'/></g><g fill='none' stroke='#999' stroke-width='0.4'><ellipse cx='200' cy='66' rx='7' ry='3'/><ellipse cx='222' cy='74' rx='7' ry='3'/><ellipse cx='244' cy='64' rx='7' ry='3'/><ellipse cx='206' cy='88' rx='7' ry='3'/><ellipse cx='236' cy='92' rx='7' ry='3'/><path d='M188 100 q16 -4 32 0 q16 4 32 0'/></g><text x='220' y='114' font-size='3.5' text-anchor='middle' fill='#bbb' font-family='sans-serif'>sat 9 am millbrook park</text><g font-family='sans-serif' font-size='9' font-weight='bold' text-anchor='middle' fill='#222'><text x='80' y='131'>Poster A</text><text x='220' y='131'>Poster B</text></g></svg>`;

const CROP_FRAMES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 150'><rect x='0' y='0' width='300' height='150' fill='#eaf2f8'/><rect x='0' y='60' width='300' height='32' fill='#9cc28a'/><rect x='0' y='90' width='300' height='60' fill='#3d6e8f'/><circle cx='120' cy='42' r='5' fill='#f1c27d'/><circle cx='150' cy='42' r='5' fill='#8d5524'/><circle cx='180' cy='42' r='5' fill='#e0ac69'/><circle cx='210' cy='42' r='5' fill='#5c3a21'/><circle cx='240' cy='42' r='5' fill='#c68642'/><rect x='115' y='48' width='10' height='18' fill='#c0392b'/><rect x='145' y='48' width='10' height='18' fill='#2e86c1'/><rect x='175' y='48' width='10' height='18' fill='#27ae60'/><rect x='205' y='48' width='10' height='18' fill='#8e44ad'/><rect x='235' y='48' width='10' height='18' fill='#d68910'/><g fill='#333'><circle cx='132' cy='62' r='6'/><circle cx='162' cy='62' r='6'/><circle cx='192' cy='62' r='6'/><circle cx='222' cy='62' r='6'/><circle cx='252' cy='62' r='6'/></g><rect x='34' y='116' width='16' height='34' fill='#e67e22'/><ellipse cx='50' cy='114' rx='11' ry='8' fill='#e67e22'/><rect x='56' y='92' width='9' height='22' rx='2' fill='#cfe8f3' stroke='#7fb3d5'/><rect x='57.5' y='88' width='6' height='5' fill='#2e86c1'/><g fill='none' stroke='#9fc3db' stroke-width='1.2'><path d='M40 132 q8 -3 16 0 q8 3 16 0'/><path d='M150 120 q10 -3 20 0 q10 3 20 0'/></g><rect x='20' y='80' width='70' height='68' fill='none' stroke='#c0392b' stroke-width='2.5' stroke-dasharray='5 3'/><rect x='4' y='4' width='292' height='142' fill='none' stroke='#1f618d' stroke-width='2.5' stroke-dasharray='5 3'/><g font-family='sans-serif' font-size='11' font-weight='bold'><text x='26' y='94' fill='#c0392b'>A</text><text x='280' y='20' fill='#1f618d'>B</text></g></svg>`;

const CRITIQUE_CARD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 150'><rect x='2' y='2' width='296' height='146' rx='6' fill='#fffdf6' stroke='#7a5c2e' stroke-width='2'/><g font-family='sans-serif' fill='#222'><text x='150' y='17' font-size='10' font-weight='bold' text-anchor='middle'>CRITIQUE CARD · Clean Creek poster</text><g font-size='8' font-weight='bold'><text x='12' y='34'>Criterion</text><text x='190' y='34' text-anchor='middle'>1 Not yet</text><text x='232' y='34' text-anchor='middle'>2 Partly</text><text x='274' y='34' text-anchor='middle'>3 Yes</text></g><g font-size='8'><text x='12' y='53'>Readable at 3 m</text><text x='12' y='73'>Clear focal point</text><text x='12' y='93'>Value range: darks + highlights</text><text x='12' y='113'>Purposeful open space</text></g><text x='150' y='137' font-size='8' font-style='italic' text-anchor='middle'>Every score needs evidence: point to something IN the work.</text></g><g stroke='#b9a37a' stroke-width='1'><line x1='8' y1='40' x2='292' y2='40'/><line x1='8' y1='60' x2='292' y2='60'/><line x1='8' y1='80' x2='292' y2='80'/><line x1='8' y1='100' x2='292' y2='100'/><line x1='8' y1='120' x2='292' y2='120'/><line x1='168' y1='24' x2='168' y2='120'/></g><g fill='none' stroke='#7a5c2e' stroke-width='1'><circle cx='190' cy='50' r='4'/><circle cx='232' cy='50' r='4'/><circle cx='274' cy='50' r='4'/><circle cx='190' cy='70' r='4'/><circle cx='232' cy='70' r='4'/><circle cx='274' cy='70' r='4'/><circle cx='190' cy='90' r='4'/><circle cx='232' cy='90' r='4'/><circle cx='274' cy='90' r='4'/><circle cx='190' cy='110' r='4'/><circle cx='232' cy='110' r='4'/><circle cx='274' cy='110' r='4'/></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "creative-arts-6-8-fall-2026",
  title: "Creative Arts · Grades 6-8 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "creative_arts",
  gradeBand: "6",
  skillGraphRefs: ["k12w2-art-k-8"],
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
        "Full spoken and written studio prompts built around one real design brief (the Clean Creek Day poster), with the value scale, armature guides, thumbnail series, shrink-test posters, crop frames, or critique card beside every item; learners respond by selecting, dragging plan cards, sketching thumbnails and a final poster, and recording critiques and an artist statement.",
      supports: ["read-aloud prompt audio", "teaching visual pinned beside every item"],
      responseModes: ["selection", "manipulation", "drawing", "verbal"],
    },
    SUPPORTED: {
      description:
        "Each design decision is chunked into one question at a time with a modeled think-aloud (diagnose the problem, then choose a fix) before each new task type; choice sets stay small, the relevant visual stays on screen, and the sentence frame '[criterion]: [score] — because [evidence]' scaffolds critiques and the artist statement.",
      supports: [
        "modeled think-aloud before each new task type",
        "critique and artist-statement sentence frames",
        "extra thinking time",
      ],
      responseModes: ["selection", "pointing", "drawing", "verbal"],
    },
    LOW_VERBAL: {
      description:
        "Prompts are re-authored as one short line asking for a single word or number — a value step, an armature letter, a poster letter, a feeling word — or a tap; critiques are given by naming one criterion and pointing to the evidence on the work.",
      supports: ["single-word and number answers accepted", "one-line prompts with the visual enlarged"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable without speech: armatures are matched by dragging skeleton cards, value steps are tapped on the scale, the shrink test is passed by tapping what stays readable, thumbnails and posters are built with design-tool tiles, and the artist statement is composed from feeling and decision symbol cards.",
      supports: ["tap and drag targets on every visual", "AAC feeling and design-decision symbol cards"],
      responseModes: ["pointing", "selection", "manipulation", "aac_symbol"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items become facilitator-mediated studio exploration with real, age-respectful design materials — A3 poster boards (one crowded, one with open space), large gray value cards under a desk lamp, foam-board and cord armature cards, and a heavy title strip. Every piece is palm-sized or larger (no small loose parts). Facilitators observe gaze, reach, tracing, choosing, and placing as evidence and photograph each board for the learner's portfolio.",
      supports: [
        "studio kit: A3 boards, large value cards, desk lamp, foam and cord armature cards",
        "facilitator script naming what to observe",
        "photographed boards kept as portfolio evidence",
      ],
      responseModes: ["manipulation", "eye_gaze", "gesture"],
    },
  },
  assets: [
    {
      id: "img-value-scale",
      kind: "inline_svg",
      src: VALUE_SCALE_SVG,
      alt: "A seven-step value scale from step 1 (paper white, labeled lightest) through step 4 (middle gray) to step 7 (near black, labeled darkest); a bracket over step 1 reads 'highlights' and a bracket over steps 6 and 7 reads 'deep darks (6-7)'.",
    },
    {
      id: "img-armatures",
      kind: "inline_svg",
      src: ARMATURES_SVG,
      alt: "Three composition guides with orange dashed skeleton lines: TRIANGLE shows one standing figure with two kneeling figures forming a pyramid; L shows a tall tree up the left edge with a creek along the bottom; S-CURVE shows a blue creek winding from the bottom-left foreground back to the upper right.",
    },
    {
      id: "img-thumbnails",
      kind: "inline_svg",
      src: THUMBNAILS_SVG,
      alt: "Mateo's three poster thumbnails. V1: a small gray title and tiny date, a straight creek band, a sun, twelve bits of trash and four tiny volunteers, all small and the same gray, scattered to every edge. V2: an S-shaped middle-gray creek winding up from the bottom, an empty light sky holding a small gray title 'CLEAN CREEK DAY' and a tiny gray date line 'SAT 9 AM · PARK', and one volunteer with a bag. V3: the same layout and the same words, but the creek is near-black with two small white sparkles, the title is larger and near-black on two lines, the date line 'SAT 9 AM · PARK' is larger and near-black, and the volunteer is darker.",
    },
    {
      id: "img-shrink-test",
      kind: "inline_svg",
      src: SHRINK_TEST_SVG,
      alt: "Shrink test: two posters shown at 25 percent size. Poster A has a thick black headline 'CLEAN CREEK DAY', a large dark-blue creek shape, and a bold date 'SAT 9 AM · PARK'. Poster B has a tiny pale-gray title, a paragraph of hairline gray text lines, faint thin-outlined fish, and a nearly invisible tiny date line.",
    },
    {
      id: "img-crop-frames",
      kind: "inline_svg",
      src: CROP_FRAMES_SVG,
      alt: "A cleanup-day photo scene with two dashed crop frames: red frame A is tight around one orange-gloved hand lifting a plastic bottle out of the dark creek water; blue frame B is the wide view showing five volunteers with a range of skin tones, in different colored shirts, standing on the bank, each with a full trash bag, above the creek.",
    },
    {
      id: "img-critique-card",
      kind: "inline_svg",
      src: CRITIQUE_CARD_SVG,
      alt: "A critique card for the Clean Creek poster: four criteria rows — Readable at 3 m, Clear focal point, Value range: darks + highlights, Purposeful open space — each with score columns 1 Not yet, 2 Partly, 3 Yes; the footer reads 'Every score needs evidence: point to something IN the work.'",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "art-68-inst-01",
      title: "The brief: a poster with breathing room",
      skillId: "aivo.art.6.reserve-negative-space",
      type: "narration",
      phase: "instruction",
      prompt:
        "Your art club has a real client this month. The Millbrook Creek Watershed volunteers need a poster recruiting people for Clean Creek Day — Saturday, 9 AM, Millbrook Park — to hang in the school hallway, the public library, and the Fifth Street bus shelter. Across this unit, you design it. Start by comparing Mateo's first two thumbnails. In V1, a tiny title competes with a sun, trash and volunteers that are all small, all the same gray, and scattered into every corner, so the eye has nowhere to rest. In V2 he left the sky empty on purpose. That open area is NEGATIVE SPACE, and it is not wasted: it gives the title a calm field to sit in, so a viewer finds the message first. Designers protect negative space the way an editor protects the margins of a page.",
      difficulty: "intro",
      assetRefs: ["img-thumbnails"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "V1 is crowded. V2 has empty sky around the title. Tap the version where the title is easier to find.",
            responseMode: "selection",
            supports: ["V1 and V2 enlarged side by side", "one-line prompt audio"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold two A3 boards side by side at the learner's eye level — one covered edge to edge with a dozen magazine cutouts around the bold word CREEK, the other showing only the bold word CREEK and one large blue shape on a plain white field. Say 'Find the word,' and pause about five seconds on each board. Observe where the learner's gaze settles, how quickly, and which board they reach toward or hold attention on.",
            responseMode: "eye_gaze",
            supports: ["crowded and open A3 comparison boards", "timed pause on each board"],
          },
        },
      },
    },
    {
      id: "art-68-inst-02",
      title: "Composition skeletons: triangle, L, S",
      skillId: "aivo.art.7.plan-structure-armature",
      type: "narration",
      phase: "instruction",
      prompt:
        "Under most strong compositions is a simple skeleton called an ARMATURE. Look at the three guides. A TRIANGLE groups figures into a stable pyramid — a wide base and one peak — so a team of volunteers looks solid and united. An L puts a strong vertical, like a tall tree or a standing person, along one edge and runs a horizontal, like the creek, along the bottom, leaving open space in the corner. An S-CURVE sends the eye on a winding route from the foreground back into the distance, the way a real creek travels. Choose the skeleton before the details: it decides where the eye goes first and how long it stays.",
      difficulty: "intro",
      assetRefs: ["img-armatures"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The dashed skeleton in each frame lights up in turn. Trace each one with your finger — triangle, L, S. Then tap the frame whose skeleton winds like a creek.",
            responseMode: "pointing",
            supports: ["skeleton lines highlight one at a time", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set a table-sized board on the table with thick cotton cord glued flat to it in a slow S shape running away from the learner (no loose cord). Guide the learner's hand along the cord hand-under-hand once, then release and wait. Next, arrange three large foam-board blocks in a triangle and repeat. Observe whether the learner follows the cord or block edges independently, pauses at the turns, or returns to one of the structures.",
            responseMode: "manipulation",
            supports: ["S-curve board with cord glued flat, plus large foam-board blocks", "hand-under-hand once, then wait time"],
          },
        },
      },
    },
    {
      id: "art-68-inst-03",
      title: "Value: use the whole scale",
      skillId: "aivo.art.7.extend-value-range",
      type: "narration",
      phase: "instruction",
      prompt:
        "VALUE means how light or dark something is, and it does more for readability than color does. This scale runs from step 1, the white of the paper, to step 7, the darkest dark you can make. Many artists stay in the middle, steps 3 to 5, which makes work look foggy and flat. Strong work reaches the deep darks — steps 6 and 7 for the deepest shadows and deep water — while PROTECTING a few small areas of step 1 for highlights, like light sparkling on a creek. The hard part: once graphite or paint covers the paper white, you cannot get it back cleanly. Plan your highlights before you shade.",
      difficulty: "intro",
      assetRefs: ["img-value-scale"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Value means light or dark. Step 1 is lightest; step 7 is darkest. Which step is saved for highlights? Say the number.",
            responseMode: "single_word",
            supports: ["scale steps numbered large", "number answer accepted"],
          },
          NON_VERBAL: {
            prompt:
              "The scale lights up one step at a time from 1 to 7. Tap the step saved for highlights, then tap any step in the deep-dark range.",
            responseMode: "pointing",
            supports: ["steps are large tap targets", "highlight and deep-dark brackets glow on request"],
          },
        },
      },
    },
    {
      id: "art-68-inst-04",
      title: "Three versions, three problems",
      skillId: "aivo.art.6.iterate-three-stages",
      type: "narration",
      phase: "instruction",
      prompt:
        "Designers rarely keep their first idea as it is. They ITERATE: they carry ONE idea through several versions, and each version solves a different problem. Mateo kept the same idea all three times — volunteers at a creek, recruiting for Clean Creek Day. V1 got the content down. V2 attacked clutter: he chose a skeleton for the creek and opened up the sky. V3 attacked a third problem — you will diagnose which one later. Iteration is not recopying more neatly; if a new version doesn't fix a problem you can name, it isn't a new stage. Keep every version, too: the path of your thinking is evidence of your process.",
      difficulty: "intro",
      assetRefs: ["img-thumbnails"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "One idea, three versions. Each version fixes one problem. Point to V1, then V2, then V3, in order.",
            responseMode: "pointing",
            supports: ["thumbnails highlight in order", "one-line prompt audio"],
          },
        },
      },
    },
    {
      id: "art-68-inst-05",
      title: "Preference or evaluation?",
      skillId: "aivo.art.7.flag-taste-judgment",
      type: "narration",
      phase: "instruction",
      prompt:
        "Before you critique, notice which kind of comment you are making. A PREFERENCE tells about the viewer: 'I like it,' 'I would never use blue.' An EVALUATION tests whether a choice serves the artist's PURPOSE — here, getting people at a bus shelter to show up on Saturday. Compare 'I don't like the blue' with 'The blue title nearly matches the blue creek behind it, so from the bus stop the words blur — that works against recruiting people.' The second checks a choice against the poster's job and gives the artist something to act on. Our club agreed on the four criteria on this critique card, each tied to that purpose, so everyone's evaluations aim at the same target. Preferences aren't banned — just label them as yours and never score with them. And stay respectful: you critique choices, never the person who made them.",
      difficulty: "intro",
      assetRefs: ["img-critique-card"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The critique card has four criteria and three scores. Tap each criterion row as it is read aloud, then tap the reminder at the bottom: every score needs evidence.",
            responseMode: "pointing",
            supports: ["rows read aloud on touch", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "art-68-inst-06",
      title: "The frame decides the story",
      skillId: "aivo.art.8.recrop-shift-meaning",
      type: "narration",
      phase: "instruction",
      prompt:
        "One more tool before the campaign goes live: the FRAME. Whatever sits inside the edges is what the viewer is told to care about. Try it on V3 in your mind. Crop to just the volunteer and the bag, and the story becomes one person's effort. Crop to just the dark creek and its two sparkles, and it becomes a quiet nature picture with no call to action. Keep the full frame with the headline, and it is a recruiting poster again. In general, a TIGHT crop makes one detail matter — it feels close, personal, or urgent — while a WIDE crop shows context and scale: a place, a crowd, a whole community. Before you print or post anything, ask: what story does this frame tell?",
      difficulty: "intro",
      assetRefs: ["img-thumbnails"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "A frame picks what matters. Point to the part of V3 you would keep for a tight crop about one person's effort.",
            responseMode: "pointing",
            supports: ["V3 enlarged", "a movable crop frame follows the learner's finger"],
          },
          NON_VERBAL: {
            prompt:
              "A crop frame slides over V3: first around the volunteer, then around the creek, then around the whole poster. Tap the frame that still works as a call to action.",
            responseMode: "pointing",
            supports: ["each crop shown one at a time", "no spoken response required"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "art-68-guided-01",
      title: "Diagnose V1 together",
      skillId: "aivo.art.6.reserve-negative-space",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's diagnose V1 together. First count what's competing: a tiny title, a creek, a sun, twelve bits of trash and four tiny volunteers, all the same gray and spread to every edge. Now ask where the eye lands first. Nowhere — that's the problem. Which revision would best help the title and creek stay readable?",
      difficulty: "core",
      assetRefs: ["img-thumbnails"],
      choices: [
        {
          id: "open-space",
          label: "Group or remove the small items so a calm open area surrounds the title and creek",
          correct: true,
        },
        { id: "border", label: "Add a patterned border so the empty edges get filled too", correct: false },
        { id: "brighter", label: "Make every item a brighter color so each one stands out", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Two fix cards: 'clear space around the title' and 'fill the edges with a border.' Tap the card that makes V1's title easier to find.",
            responseMode: "selection",
            supports: ["two-card choice", "each card shows a before/after preview"],
          },
        },
      },
    },
    {
      id: "art-68-guided-02",
      title: "Match the skeleton to its job",
      skillId: "aivo.art.7.plan-structure-armature",
      type: "match",
      phase: "guided_practice",
      prompt:
        "Let's match each armature to the job it does best on our poster. I'll model the first: a triangle has a wide base and one peak, so it feels balanced and solid — it fits a group of volunteers who should look united. Now you finish: match the L and the S-curve to their jobs, using the guides.",
      difficulty: "core",
      assetRefs: ["img-armatures"],
      choices: [
        { id: "triangle", label: "Triangle", value: "a stable, united group of three volunteers" },
        { id: "l-shape", label: "L", value: "a tall tree anchoring one edge while the creek runs along the bottom" },
        { id: "s-curve", label: "S-curve", value: "a winding creek that pulls the eye from the foreground into the distance" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag each skeleton card — triangle, L, S — onto the poster plan picture it fits. The triangle is already placed as a model.",
            responseMode: "manipulation",
            supports: ["snap-to-target assistance", "plan pictures instead of text"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place three large tactile cards on the table — a foam-board triangle, an L of two craft sticks glued flat to card, and an S of thick cord glued to card — next to a large photo print of a winding creek. Guide the learner's hand over each card, then along the creek in the photo. Offer the S card and the triangle card side by side near the photo. Observe which card the learner touches, slides toward the photo, or looks at longer, and whether they trace the photo's path after touching the S.",
            responseMode: "manipulation",
            supports: ["glued-down tactile armature cards", "large creek photo print"],
          },
        },
      },
    },
    {
      id: "art-68-guided-03",
      title: "Plan the darks and the sparkle",
      skillId: "aivo.art.7.extend-value-range",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Aisha is shading the creek at dusk for her version. She wants the water to feel deep, with sparkle where the streetlight hits it. Let's reason with the scale: which steps make deep water, and which step is the only one bright enough to read as sparkle? Which plan uses the full range?",
      difficulty: "core",
      assetRefs: ["img-value-scale"],
      choices: [
        {
          id: "full-range",
          label: "Shade the water in steps 6-7 and leave tiny spots of untouched paper (step 1) for the sparkle",
          correct: true,
        },
        { id: "safe-middle", label: "Keep all the water in steps 3-5 so nothing looks too harsh", correct: false },
        { id: "gray-sparkle", label: "Shade the water in steps 6-7, then mark the sparkle with step-4 gray", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Deep water at dusk, with sparkle. Tap the plan: dark water + white-paper sparkle, all middle grays, or dark water + gray sparkle.",
            responseMode: "selection",
            supports: ["three short plan cards, each with a shaded swatch", "plans read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Two plan cards: 'dark water with white sparkle spots' and 'all middle grays.' Tap the plan that uses the whole scale.",
            responseMode: "selection",
            supports: ["each plan card shows a shaded swatch", "two-card choice"],
          },
        },
      },
    },
    {
      id: "art-68-guided-04",
      title: "Run the shrink test together",
      skillId: "aivo.art.7.design-for-use",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Now prepare the poster for its real destination. People pass the Fifth Street bus shelter at walking speed and see the poster from about 3 meters away. Designers run a SHRINK TEST: view the design at about one-quarter size, or step back across the room, and see what survives. Both posters here are shown at shrink-test size. Look with me: in Poster A, can you still read the headline and date? In Poster B, can you read anything? Which poster is ready for the bus shelter, and why?",
      difficulty: "core",
      assetRefs: ["img-shrink-test"],
      choices: [
        {
          id: "poster-a",
          label: "Poster A — its large, thick headline and big dark shapes still read when small",
          correct: true,
        },
        { id: "poster-b", label: "Poster B — its fine, detailed fish drawings reward people who look closely", correct: false },
        { id: "both", label: "Both — any poster works as long as the information is on it somewhere", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Shrink test. Tap the poster that is ready for the bus shelter: A or B.",
            responseMode: "selection",
            supports: ["posters shown at true shrink-test size", "short reason read aloud with each poster"],
          },
          NON_VERBAL: {
            prompt: "Drag the bus-stop sign onto the poster whose words you can still read at this small size.",
            responseMode: "manipulation",
            supports: ["posters are large drop targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "art-68-guided-05",
      title: "Sort the critique comments",
      skillId: "aivo.art.7.score-against-criteria",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Practice scoring with me. The club scored Jun's heron poster with the critique card. A score only counts if its evidence points to something you can SEE in the work. Model: 'Clear focal point: 3 — the dark heron is the only big shape, so my eye goes there first.' It has a criterion, a number, and visible evidence. Careful: a criterion and a number are not enough if the reason is vague or just taste. Tap EVERY comment below whose score is backed by visible evidence.",
      difficulty: "core",
      assetRefs: ["img-critique-card"],
      choices: [
        {
          id: "value-evidence",
          label: "Value range: 2 — the darks are strong, but no white is left for the water's shine",
          correct: true,
        },
        {
          id: "space-evidence",
          label: "Purposeful open space: 3 — the empty sky keeps the title separate from the busy shoreline",
          correct: true,
        },
        { id: "vague-focal", label: "Clear focal point: 3 — it's really eye-catching", correct: false },
        { id: "vague-space", label: "Purposeful open space: 2 — it needs a bit more work", correct: false },
        { id: "font-taste", label: "Readable at 3 m: 1 — I just don't like that font", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Score cards appear two at a time and are read aloud. Tap the score whose reason points to something you can see in the poster.",
            responseMode: "selection",
            supports: ["comments read aloud", "two cards on screen at a time"],
          },
        },
      },
    },
    {
      id: "art-68-guided-06",
      title: "Build an artist statement together",
      skillId: "aivo.art.8.annotate-elements-mood",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's draft an artist statement for Mateo's V3 together. The recipe: name the feeling, name a visual decision, then use 'because' to show how that decision creates the feeling. I'll write the first sentence: 'I wanted Clean Creek Day to feel urgent but hopeful.' Which next sentence follows the recipe?",
      difficulty: "core",
      assetRefs: ["img-thumbnails"],
      choices: [
        {
          id: "because-link",
          label: "Because the creek is in the deepest darks, it feels serious, and the light, empty sky above it makes the title feel like a way forward",
          correct: true,
        },
        { id: "list-only", label: "My poster uses an S-curve, a value scale, and negative space", correct: false },
        { id: "taste", label: "It turned out really well, and I like how it looks", correct: false },
        { id: "content-only", label: "Clean Creek Day is Saturday at 9 AM at Millbrook Park", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The sentences are read aloud one at a time while V3 stays on screen. Tap the sentence that explains how a choice in V3 creates the feeling.",
            responseMode: "selection",
            supports: ["sentences read aloud on touch", "V3 pinned beside the choices"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "art-68-indep-01",
      title: "Sort the poster plans by skeleton",
      skillId: "aivo.art.7.plan-structure-armature",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "On your own: the club brainstormed four poster plans. Drag each plan onto the armature that organizes it — triangle, L, or S-curve. Use the guides only as a reference.",
      difficulty: "core",
      assetRefs: ["img-armatures"],
      choices: [
        {
          id: "plan-team",
          label: "Three volunteers: one standing in the center holding a full bag high, two kneeling at either side",
          value: "triangle",
        },
        {
          id: "plan-sycamore",
          label: "A tall sycamore rises up the left edge; the creek stretches across the bottom",
          value: "l-shape",
        },
        {
          id: "plan-bridge",
          label: "The creek winds from the bottom-left corner back to a tiny footbridge in the upper right",
          value: "s-curve",
        },
        {
          id: "plan-bags",
          label: "Filled trash bags spread wide along the bottom and narrow up to one volunteer's raised glove at top center",
          value: "triangle",
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Each plan is shown as a simple picture tile. Drag each tile onto its skeleton: triangle, L, or S.",
            responseMode: "manipulation",
            supports: ["picture tiles replace written plans", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set the three glued tactile skeleton cards (foam triangle, craft-stick L, cord S) on a large tray. Hand the learner one large photo print at a time — a river winding into the distance, then three people posed in a pyramid. Place each print near the learner and observe whether they move it toward, touch, or look between the print and one skeleton card. Model once if needed, then fade your support.",
            responseMode: "manipulation",
            supports: ["large photo prints", "model once, then fade"],
          },
        },
      },
    },
    {
      id: "art-68-indep-02",
      title: "What did V3 fix?",
      skillId: "aivo.art.6.iterate-three-stages",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Diagnose the iteration yourself. Mateo kept one idea through V1, V2 and V3, and each stage should fix a different problem. V2 already fixed the clutter. Compare V2 and V3 closely. What problem did V3 solve?",
      difficulty: "core",
      assetRefs: ["img-thumbnails"],
      choices: [
        {
          id: "contrast",
          label: "Weak contrast — the creek moved into the deepest darks and the title and date got bigger and darker",
          correct: true,
        },
        { id: "clutter", label: "Clutter — V3 removed extra objects to open up empty space", correct: false },
        { id: "neater", label: "Nothing new — V3 is just a neater copy of V2", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Compare V2 and V3. Tap the card for what V3 fixed: stronger contrast, less clutter, or nothing new.",
            responseMode: "selection",
            supports: ["V2 and V3 enlarged side by side", "three short cards read aloud on touch"],
          },
        },
      },
    },
    {
      id: "art-68-indep-03",
      title: "What won't survive the bus shelter?",
      skillId: "aivo.art.7.design-for-use",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Priya is revising Poster B for the bus shelter and made a list of details to keep or add. Using the shrink test, tap EVERY detail on her list that will NOT survive being seen from 3 meters away.",
      difficulty: "core",
      assetRefs: ["img-shrink-test"],
      choices: [
        { id: "paragraph", label: "The paragraph of small gray text about the watershed's history", correct: true },
        { id: "fish", label: "The fish outlined with hairline-thin strokes", correct: true },
        { id: "pale-date", label: "The date printed in tiny pale letters at the bottom", correct: true },
        { id: "headline", label: "A headline in thick dark letters as wide as the poster", correct: false },
        { id: "creek-shape", label: "One large, simple creek shape in deep blue", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Each detail card is shown at shrink-test size. Tap every card you cannot read or see clearly.",
            responseMode: "selection",
            supports: ["detail cards rendered at true 25% size", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "art-68-indep-04",
      title: "Your three thumbnails",
      skillId: "aivo.art.6.iterate-three-stages",
      type: "draw",
      phase: "independent_practice",
      prompt:
        "Your turn to iterate. Draw THREE thumbnail sketches, each about the size of a playing card, for your own Clean Creek Day poster — or for a community cause you care about, such as a food drive or a crosswalk-safety campaign. Keep ONE core idea across all three. Under each thumbnail, write the problem that version solves; for example: V1 'get the content down,' V2 'choose an armature and open up negative space,' V3 'push the value range and enlarge the title.' Use Mateo's series as a model of the process, not of the picture.",
      difficulty: "stretch",
      assetRefs: ["img-thumbnails"],
      rubric: {
        criteria: [
          {
            id: "idea-continuity",
            description: "Carries one recognizable core idea through all three versions",
            levels: [
              { score: 1, label: "Emerging", descriptor: "The three sketches show unrelated ideas, or fewer than three sketches are made." },
              { score: 2, label: "Developing", descriptor: "Two versions share an idea, but one drifts to a different subject or message." },
              { score: 3, label: "Secure", descriptor: "All three versions keep the same subject and message while the design changes." },
            ],
          },
          {
            id: "distinct-problems",
            description: "Each later version visibly solves a different, named design problem",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Later versions are recopies with no visible design change, or no problems are labeled." },
              { score: 2, label: "Developing", descriptor: "One later version visibly solves its labeled problem; the other repeats a fix or shows no matching change." },
              { score: 3, label: "Secure", descriptor: "V2 and V3 each show a visible change that matches a different labeled problem (e.g., clutter, then contrast)." },
            ],
          },
          {
            id: "design-vocabulary",
            description: "Labels use unit vocabulary accurately (negative space, armature, value range, shrink test)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Labels are missing or use only general words such as 'better' or 'neater'." },
              { score: 2, label: "Developing", descriptor: "At least one label uses a unit term, but it does not match what the sketch shows." },
              { score: 3, label: "Secure", descriptor: "Labels use unit terms that accurately describe each sketch's change." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Build three thumbnails with the tile tool: drag a creek shape, a title bar and volunteer figures into three small frames. Change ONE thing in each new frame — first clear the clutter, then darken the creek — and tap the problem label for each frame.",
            responseMode: "manipulation",
            supports: ["design-tool tiles replace freehand drawing", "problem-label cards to tap"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set three A5 boards in a row and a tray of palm-sized foam pieces: a pale creek strip, a dark creek strip, a white title card, and three volunteer silhouettes. Board 1: place all the pieces together with the learner. Board 2: invite the learner to lift pieces away until the title has space around it. Board 3: offer the dark creek strip to swap in. Photograph each board. Observe which pieces the learner removes, keeps, or swaps, and whether they look between the boards.",
            responseMode: "manipulation",
            supports: ["three-board sequence with palm-sized foam pieces", "photographed boards as the thumbnail series"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "art-68-form-01",
      title: "Check: name V2's skeleton",
      skillId: "aivo.art.7.plan-structure-armature",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Quick check, no hints. Which armature organizes Mateo's V2 thumbnail?",
      difficulty: "core",
      assetRefs: ["img-thumbnails"],
      choices: [
        { id: "s", label: "S-curve — the creek winds from the bottom foreground back into the distance", correct: true },
        { id: "triangle", label: "Triangle — the volunteers are stacked into a pyramid", correct: false },
        { id: "l", label: "L — a tall vertical runs up one edge with the creek along the bottom", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at V2's creek. Tap its skeleton: triangle, L, or S.",
            responseMode: "selection",
            supports: ["V2 enlarged", "three skeleton cards"],
          },
          NON_VERBAL: {
            prompt: "Trace V2's creek with your finger, then drag the matching skeleton card — triangle, L, or S — onto it.",
            responseMode: "manipulation",
            supports: ["skeleton cards beside the enlarged V2", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "art-68-form-02",
      title: "Check: fix the foggy stone",
      skillId: "aivo.art.7.extend-value-range",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Check: Keanu shaded a creek stone using only steps 3, 4 and 5 on the value scale. Ms. Okafor says it looks 'foggy.' What is the most useful fix?",
      difficulty: "core",
      assetRefs: ["img-value-scale"],
      choices: [
        {
          id: "extend",
          label: "Push the shadow side into steps 6 and 7 and keep a small step-1 highlight where the light hits",
          correct: true,
        },
        { id: "blend", label: "Blend steps 3-5 more smoothly so the stone looks softer", correct: false },
        { id: "all-dark", label: "Darken the whole stone to step 7, highlight included, for drama", correct: false },
        { id: "outline", label: "Outline the stone in black marker so it stands out", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "The foggy stone uses only steps 3 to 5. Tap the best fix card: deeper shadows plus a white highlight, smoother blending, all step 7, or a black outline.",
            responseMode: "selection",
            supports: ["scale shown with steps 3-5 shaded in", "fix cards read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Two stones: one shaded only in middle grays, one with deep darks and a white highlight. Tap the stone that is NOT foggy.",
            responseMode: "pointing",
            supports: ["stones are large tap targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: on a dark tabletop under a cool LED desk lamp angled away from the learner's eyes, set out large gray value cards (each at least palm-sized): white, middle gray, and near-black. Lay the white card on the near-black card, then swap in the middle-gray card, a few seconds each, twice. Observe which pairing the learner looks at longer, reaches for, or holds — evidence that they notice strong light-dark contrast.",
            responseMode: "eye_gaze",
            supports: ["large value cards and cool LED desk lamp", "paired-contrast presentation repeated twice"],
          },
        },
      },
    },
    {
      id: "art-68-form-03",
      title: "Check: why the empty sky matters",
      skillId: "aivo.art.6.reserve-negative-space",
      type: "voice",
      phase: "formative_check",
      prompt:
        "Check in your own words: in one or two sentences, explain why the empty sky in V2 is doing a job and isn't wasted space.",
      freeForm: true,
      difficulty: "core",
      assetRefs: ["img-thumbnails"],
      rubric: {
        criteria: [
          {
            id: "names-the-job",
            description: "Names the job the open sky does for the title (frames it, separates it, keeps it uncrowded)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Says the space is empty or unfinished, or suggests filling it." },
              { score: 2, label: "Developing", descriptor: "Says the space is good or calm without naming what it does for the title." },
              { score: 3, label: "Secure", descriptor: "Says the open sky surrounds or separates the title so nothing competes with it." },
            ],
          },
          {
            id: "viewer-effect",
            description: "Connects the open space to what the viewer does (finds the message first, reads it at a glance)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Mentions no effect on the viewer." },
              { score: 2, label: "Developing", descriptor: "Mentions the viewer in general terms ('people will like it')." },
              { score: 3, label: "Secure", descriptor: "Explains that the viewer's eye goes to the title first or can read it quickly, as at a bus shelter." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at V2's empty sky. What job does it do for the title? Say one word.",
            responseMode: "single_word",
            supports: ["V2 enlarged with the sky outlined", "cover-test preview: tap to see the sky filled with clutter"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "art-68-reteach-01",
      title: "Reteach: the number check",
      skillId: "aivo.art.7.extend-value-range",
      type: "narration",
      phase: "reteach",
      prompt:
        "If 'foggy' showed up in your check, try a different route: the NUMBER CHECK. Lay the value scale beside your drawing and give every area a number. Then ask two questions. Does at least one area reach 6 or 7? Does at least one small area stay at 1? If either answer is no, your drawing lives in the middle of the scale — like a song played only on the middle keys of a piano. Fix it in this order: first protect your step-1 highlights by marking them very lightly so you don't shade over them, then build the shadows down to 6 and 7. Squinting helps, too: it blurs the details so only big value shapes remain, and a foggy drawing turns into one gray blob.",
      difficulty: "intro",
      assetRefs: ["img-value-scale"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Number check. Does your drawing have a 6 or 7? Does it have a 1? Say yes or no for each.",
            responseMode: "single_word",
            supports: ["scale placed beside the learner's drawing", "yes/no answers accepted"],
          },
          NON_VERBAL: {
            prompt: "Tap each scale step your drawing uses. Any of steps 1, 6 or 7 still unlit? Tap it to add it to your fix plan.",
            responseMode: "pointing",
            supports: ["scale steps light up as tapped", "fix-plan checklist builds automatically"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: under the cool LED lamp (angled away from the learner's eyes), place the white and near-black value cards side by side and slide the middle-gray card between them. Guide the learner's hand from white to gray to black, naming 'light… middle… dark.' Then remove the gray card. Observe whether the learner's gaze or touch moves between the two extremes, reaches for the black card, or pushes the two cards together.",
            responseMode: "manipulation",
            supports: ["three large value cards and desk lamp", "hand-under-hand sweep, then wait time"],
          },
        },
      },
    },
    {
      id: "art-68-reteach-02",
      title: "Reteach: the cover test",
      skillId: "aivo.art.6.reserve-negative-space",
      type: "narration",
      phase: "reteach",
      prompt:
        "Many of us learned that a finished picture fills the page, so empty space feels unfinished. Try the COVER TEST instead. Imagine pasting a sticky note full of extra trash drawings over V2's empty sky. Where does the title go? It drowns, exactly as it did in V1. Now peel the note off: the title is the only thing in that calm area, so it wins the viewer's attention in a glance. Negative space is a choice with a job. When you plan open space, name its job — framing the title, separating the date, or letting the creek's curve breathe.",
      difficulty: "intro",
      assetRefs: ["img-thumbnails"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Watch the cover test: a busy note slides over V2's sky, then slides off. Tap the version where the title is easier to find — covered or uncovered.",
            responseMode: "pointing",
            supports: ["animated cover/uncover (reduced-motion fade available)", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: show the open A3 board with only the word CREEK and the blue shape. While the learner watches, lay a sheet covered in magazine cutouts over its empty area, pause, then lift it away. Repeat twice, slowly. Observe whether the learner's gaze returns to the word faster when the field is clear, or whether they push the busy sheet away.",
            responseMode: "eye_gaze",
            supports: ["open A3 board and a busy cover sheet", "slow repeated cover and reveal"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "art-68-trans-01",
      title: "Same photo, two stories",
      skillId: "aivo.art.8.recrop-shift-meaning",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New medium, same campaign. On Clean Creek Day, Jun photographs the cleanup for the watershed group's social media post. One photo can tell different stories depending on its CROP. Crop A is tight on one gloved hand lifting a plastic bottle out of the dark water. Crop B is the wide view: a line of volunteers with full bags along the bank. Which caption fits Crop A's story best?",
      difficulty: "stretch",
      assetRefs: ["img-crop-frames"],
      choices: [
        { id: "problem-close", label: "One bottle at a time: up close, the problem is real", correct: true },
        { id: "crowd", label: "Look what a whole neighborhood can do together", correct: false },
        { id: "bring-bottle", label: "Stay hydrated: bring your own water bottle on Saturday", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Crop A: one hand, one bottle. Tap its story card: the problem up close, or the whole crowd.",
            responseMode: "selection",
            supports: ["Crop A shown alone, enlarged", "two story cards with picture icons"],
          },
          NON_VERBAL: {
            prompt: "Tap the caption card that matches Crop A, the tight close-up.",
            responseMode: "selection",
            supports: ["Crop A shown beside the caption cards", "captions read aloud on touch"],
          },
        },
      },
    },
    {
      id: "art-68-trans-02",
      title: "Turn a preference into an evaluation",
      skillId: "aivo.art.7.flag-taste-judgment",
      type: "voice",
      phase: "transfer",
      prompt:
        "New setting: on a field trip to the city library's teen art wall, you see a mural about the Route 9 bus. It fills the wall behind a bus bench: a wide orange sunrise, a line of riders of many ages waiting, a bright blue bus pulling in, and the words WELCOME ABOARD in tall white letters across the orange. The artist's posted goal: 'Make riders feel welcome.' A classmate says, 'I don't like the orange.' Turn that preference into a respectful evaluation: name a criterion connected to the artist's goal, give your judgment, point to specific details in the mural as evidence, and suggest what the artist might keep or change.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "criterion-purpose",
            description: "Names a criterion tied to the artist's stated goal rather than personal taste",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Restates a preference ('I still don't like it') with no criterion." },
              { score: 2, label: "Developing", descriptor: "Names a general art criterion (color, contrast) without linking it to 'feel welcome'." },
              { score: 3, label: "Secure", descriptor: "Names a criterion explicitly tied to making riders feel welcome." },
            ],
          },
          {
            id: "evidence",
            description: "Points to specific, observable evidence in the work to support the judgment",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no evidence, or evidence that is not about the mural." },
              { score: 2, label: "Developing", descriptor: "Refers to the work generally ('the colors') without a specific area or quality." },
              { score: 3, label: "Secure", descriptor: "Names a specific detail (e.g., the white WELCOME ABOARD letters on the orange, or the sunrise behind the bench) and connects it to the judgment." },
            ],
          },
          {
            id: "respectful-framing",
            description: "Frames the critique about choices, in language the artist could use",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Comment targets the artist personally or is dismissive." },
              { score: 2, label: "Developing", descriptor: "Comment is polite but gives the artist nothing to act on." },
              { score: 3, label: "Secure", descriptor: "Comment is about a choice and suggests what the artist might keep or change." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The goal: riders feel welcome. Does the orange sunrise make the bench feel welcoming? Say one word for your judgment.",
            responseMode: "single_word",
            supports: ["artist's goal and the mural details shown in large type", "any one-word judgment accepted, then a follow-up 'why?' picture prompt"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "art-68-summ-01",
      title: "Score V3 with evidence",
      skillId: "aivo.art.7.score-against-criteria",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Final critique check. Priya is scoring Mateo's V3 on the critique card's first criterion, 'Readable at 3 m.' Choose the scoring note that follows the card's rule. Then say why ONE of the notes you rejected breaks that rule.",
      difficulty: "stretch",
      assetRefs: ["img-critique-card", "img-thumbnails"],
      choices: [
        {
          id: "evidence-note",
          label: "3 — the headline and date are large and near-black against the light, empty sky, so they still read when I shrink V3",
          correct: true,
        },
        { id: "likes-colors", label: "3 — I really like the colors he picked", correct: false },
        { id: "vague", label: "2 — it's good, but it could be better", correct: false },
        { id: "not-mine", label: "1 — it's not how I would have designed it", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "evidence-selection",
            description: "Selects the score note that cites observable evidence for the named criterion",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Selects a taste-based or vague note." },
              { score: 2, label: "Developing", descriptor: "Selects the evidence-based note after a reminder of the card's footer rule." },
              { score: 3, label: "Secure", descriptor: "Selects the evidence-based note on the first attempt." },
            ],
          },
          {
            id: "distractor-reasoning",
            description: "Explains (or, at NON_VERBAL, shows by tapping) why a rejected note fails the card's rule",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot say or show what is wrong with any rejected note." },
              { score: 2, label: "Developing", descriptor: "Says a rejected note is 'just opinion' without naming what is missing." },
              { score: 3, label: "Secure", descriptor: "States (or taps the 'no evidence from the work' card for) the missing piece: the note points to nothing in V3 about readability." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Four score notes are read aloud one at a time. Tap the note that points to something you can see in V3. Then tap one note you did not pick and tap the reason card that shows what it is missing.",
            responseMode: "selection",
            supports: ["V3 enlarged beside the notes", "reason cards: 'no evidence from the work', 'taste, not the criterion'"],
          },
        },
      },
    },
    {
      id: "art-68-summ-02",
      title: "Final poster: ready for the bus shelter",
      skillId: "aivo.art.7.design-for-use",
      type: "draw",
      phase: "summative",
      prompt:
        "Make your final poster: a full design on at least letter-size paper (or a digital canvas of 8.5 × 11 inches) for Clean Creek Day or a community cause you choose. It must work at the bus shelter: a headline readable from 3 meters, an armature you can name, purposeful negative space, and a value range from protected step-1 highlights to step 6-7 darks. Before you finish, run the shrink test — photograph it at 25% or step back across the room — fix anything that disappears, and write one line on the back noting a fix you made. It will be scored with the critique card's four criteria.",
      difficulty: "stretch",
      assetRefs: ["img-critique-card"],
      rubric: {
        criteria: [
          {
            id: "display-readability",
            description: "Headline and key information survive the shrink test at intended display size",
            levels: [
              { score: 1, label: "Beginning", descriptor: "Headline is unreadable at 25% or 3 m; key information is lost." },
              { score: 2, label: "Developing", descriptor: "Headline reads at 25%, but the date or place is lost." },
              { score: 3, label: "Proficient", descriptor: "Headline, date and place all read at 25%." },
              { score: 4, label: "Advanced", descriptor: "All information reads at 25% and the learner documents a fix made after running the shrink test." },
            ],
          },
          {
            id: "composition",
            description: "Uses a nameable armature and purposeful negative space to create one clear focal point",
            levels: [
              { score: 1, label: "Beginning", descriptor: "No identifiable armature; elements compete evenly across the page." },
              { score: 2, label: "Developing", descriptor: "An armature is visible, but clutter crowds the focal point." },
              { score: 3, label: "Proficient", descriptor: "A clear armature leads to one focal point framed by open space." },
              { score: 4, label: "Advanced", descriptor: "Armature and negative space work together so the eye travels straight to the focal point and nothing competes with it." },
            ],
          },
          {
            id: "value-range",
            description: "Uses a broad value range with protected highlights",
            levels: [
              { score: 1, label: "Beginning", descriptor: "Values stay in a narrow middle band (roughly steps 3-5)." },
              { score: 2, label: "Developing", descriptor: "Reaches deep darks or keeps highlights, but not both." },
              { score: 3, label: "Proficient", descriptor: "Includes step 6-7 darks and small step-1 highlights." },
              { score: 4, label: "Advanced", descriptor: "Full range is used deliberately, with the strongest contrast placed at the focal point." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Build your final poster with the design tool: choose a background, place the headline bar, drag the creek shape along an armature guide, and pick values from the scale. Then tap 'shrink test', fix anything you can't read, and tap the card for the fix you made.",
            responseMode: "manipulation",
            supports: ["design-tool tiles and armature guides", "one-tap shrink-test preview"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: on a large poster board, offer two backgrounds — a crowded patterned sheet and a plain light sheet — and observe which the learner chooses. Then offer a large dark-blue creek cutout and a pale one, and a heavy title strip reading CLEAN CREEK DAY. Support placement hand-under-hand only as needed. Carry the finished board across the room together, hold it up, and photograph it from that distance. Observe each choice the learner makes and whether they look at or point to the title from across the room.",
            responseMode: "manipulation",
            supports: ["large poster board with palm-sized-or-larger cutouts", "across-the-room viewing and photo record"],
          },
        },
      },
    },
    {
      id: "art-68-summ-03",
      title: "Artist statement: how my choices create the feeling",
      skillId: "aivo.art.8.annotate-elements-mood",
      type: "voice",
      phase: "summative",
      prompt:
        "Artist statement. Record 4 to 6 sentences for your final poster's display card. Name the feeling and message you intended — for example urgent, hopeful, or welcoming. Then explain how at least THREE visual decisions work together toward that feeling — your armature, your value range, your negative space, your crop, or the size and weight of your lettering — with a 'because' for each one, and say how two of them work together.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "intended-effect",
            description: "States a specific intended feeling and message",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No feeling or message is stated, or only 'it looks good'." },
              { score: 2, label: "Developing", descriptor: "States a feeling or a message, but not both." },
              { score: 3, label: "Secure", descriptor: "States a specific feeling and the message it serves (e.g., hopeful: neighbors can fix this together)." },
            ],
          },
          {
            id: "decision-links",
            description: "Links visual decisions to the intended feeling with reasons",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Lists elements without explaining their effect." },
              { score: 2, label: "Developing", descriptor: "Explains one or two decisions with a 'because' that connects to the feeling." },
              { score: 3, label: "Secure", descriptor: "Explains three or more decisions, each with a 'because' that connects to the feeling." },
            ],
          },
          {
            id: "coherence",
            description: "Shows how the decisions work together rather than separately",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Decisions are described as unrelated, or some contradict the stated feeling." },
              { score: 2, label: "Developing", descriptor: "Decisions all fit the feeling, but are not connected to each other." },
              { score: 3, label: "Secure", descriptor: "Explains how at least two decisions reinforce each other (e.g., the S-curve leads the eye to the darkest contrast at the title)." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Say your poster's feeling in one word. Then point to the part of your poster that creates that feeling most.",
            responseMode: "single_word",
            supports: ["feeling word bank", "the learner's own poster shown enlarged for pointing"],
          },
          NON_VERBAL: {
            prompt:
              "Build your statement with cards: tap one feeling card (urgent, hopeful, welcoming, calm), then tap three decision cards (armature, value, open space, title size) and, for each, tap the place on your poster where it appears.",
            responseMode: "aac_symbol",
            supports: ["AAC feeling and design-decision symbol cards", "learner's poster photo with tap-to-mark"],
          },
        },
      },
    },
  ],
};

export const creativeArts68Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-07T00:00:00Z",
  standards: [
    "aivo.art.6.reserve-negative-space",
    "aivo.art.6.iterate-three-stages",
    "aivo.art.7.plan-structure-armature",
    "aivo.art.7.extend-value-range",
    "aivo.art.7.design-for-use",
    "aivo.art.7.score-against-criteria",
    "aivo.art.7.flag-taste-judgment",
    "aivo.art.8.recrop-shift-meaning",
    "aivo.art.8.annotate-elements-mood",
  ],
  releaseNotes:
    "Version 1.0.0: first grades 6-8 pack for muse (K12-4 Wave 4), anchored on the reviewed k12w2-art-k-8 graph. AI-authored; this sealed attestation is self-asserted — the curriculum owner's approval of the pack PR is the review of record. Content: one design brief carried across the unit — a recruiting poster for a neighborhood creek cleanup — teaching negative space, triangle/L/S armatures, full value range with protected highlights, three-stage thumbnail iteration, designing for display size with a shrink test, telling preference from purpose-based evaluation, evidence-backed scoring against a critique card, cropping to shift meaning, and an artist statement, with five-level adaptations, rubrics on every drawn, free-form, and summative item, and six inline-SVG teaching visuals.",
});

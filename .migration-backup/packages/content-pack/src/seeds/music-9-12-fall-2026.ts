/** Cadence Grades 9–12. Original notation and sequencer records for review. */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, Rubric } from "../types.js";

const SIGNATURES = "aivo.music.9.circle-of-fifths";
const HARMONY = "aivo.music.10.roman-numeral-analysis";
const MOTIVE = "aivo.music.11.motivic-transformations";
const TIMING = "aivo.music.12.evaluate-rhythmic-precision";
const DATE = "2026-11-07T00:00:00Z";
const LEVELS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

type Criterion = [id: string, description: string, emerging: string, developing: string, secure: string];
type Cues = [supported: string, lowVerbal: string, nonVerbal: string, preSymbolic: string];
type Item = Pick<Activity, "title" | "skillId" | "type" | "phase" | "difficulty" | "assetRefs" | "rubric" | "evidenceClaim">;

function rubric(...rows: [Criterion, Criterion]): Rubric {
  return {
    criteria: rows.map(([id, description, emerging, developing, secure]) => ({
      id, description,
      levels: [
        { score: 0, label: "Emerging", descriptor: emerging },
        { score: 1, label: "Developing", descriptor: developing },
        { score: 2, label: "Secure", descriptor: secure },
      ],
    })),
  };
}

function lesson(
  id: string, family: string, item: Item, source: string, instruction: string,
  cues: Cues, answer?: { labels: [string, string, string]; key: 0 | 1 | 2 },
): Activity {
  const [supported, lowVerbal, nonVerbal, preSymbolic] = cues;
  const prompt = (cue: string) => item.type === "narration"
    ? `${source}\n\n${instruction}\n\n${cue}`
    : `${source}\n\n${cue}`;
  const builds = item.type === "draw";
  return {
    ...item,
    id: `music-hs-${id}`,
    tags: [`context:${family}`],
    prompt: `${source}\n\n${instruction}`,
    ...(answer && {
      choices: answer.labels.map((label, i) => ({ id: `choice-${i + 1}`, label, correct: i === answer.key })),
      evidenceClaim: { demand: "recognition", note: "Selection identifies a musical relationship in supplied notation or timing data. Score independent construction separately." },
    }),
    adaptations: {
      functioningLevels: [...LEVELS],
      variants: {
        SUPPORTED: { prompt: prompt(supported), responseMode: builds ? "drawing" : "selection", supports: ["keep the full score or record visible", "work one musical relation at a time"] },
        LOW_VERBAL: { prompt: prompt(lowVerbal), responseMode: builds ? "manipulation" : "selection", supports: ["short action cue with the full source", "accept ordered pitch, accidental, or event cards without speech"] },
        NON_VERBAL: { prompt: prompt(nonVerbal), responseMode: builds ? "manipulation" : "selection", supports: ["stable card and source locations", "record the learner's established pointing, gaze, or switch signal"] },
        PRE_SYMBOLIC: { prompt: prompt(`Facilitator: ${preSymbolic}`), responseMode: builds ? "manipulation" : "selection", supports: ["large tactile score or event boards with no small loose parts", "read labels neutrally and pause for each intentional response"] },
      },
    },
  };
}

function table(id: string, title: string, headers: readonly string[], rows: readonly (readonly string[])[], alt: string): Asset {
  const width = 420;
  const cell = 396 / headers.length;
  const height = 70 + 28 * rows.length;
  const grid = [headers, ...rows].map((row, r) => {
    const y = 36 + r * 28;
    const text = row.map((value, c) => `<text x="${12 + cell * (c + 0.5)}" y="${y + 19}">${value}</text>`).join("");
    return `<rect x="12" y="${y}" width="396" height="28" fill="${r === 0 ? "#dceaf4" : "#f7f9fa"}" stroke="#5a7184"/>${text}`;
  }).join("");
  const columns = headers.slice(1).map((_, i) => `<path d="M${12 + cell * (i + 1)} 36V${height - 6}" stroke="#5a7184"/>`).join("");
  return {
    id, kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><g font-family="sans-serif" fill="#1b3449" text-anchor="middle" font-size="14"><text x="210" y="23" font-size="17" font-weight="bold">${title}</text>${grid}${columns}</g></svg>`,
    alt,
  };
}

const SHARPS = "Sharp order is F, C, G, D, A, E, B. Moving up one perfect fifth from C adds the next sharp. The major-key tonic spellings are C, G, D, A, E, B, F-sharp, C-sharp.";
const FLATS = "Flat order is B, E, A, D, G, C, F. Moving down one perfect fifth from C adds the next flat. The major-key tonic spellings are C, F, B-flat, E-flat, A-flat, D-flat, G-flat, C-flat.";
const HARMONY_SOURCE = "In this original C-major progression, one chord fills each bar. Bar 1: C3 E3 G3. Bar 2: A2 C3 E3. Bar 3: F3 A3 D4. Bar 4: G2 B2 D3. Bar 5: C3 E3 G3. The lowest written pitch is the bass. In this passage ii prepares V, while vi is a tonic substitute. Spell each chord in thirds to identify its root.";
const PITCH_KEY = "Pitch numbers rise by one per semitone: B3=59, C4=60, D4=62, E4=64, F4=65, G4=67, A4=69, B-flat4=70. A sequence moves every source pitch by the same signed interval. Intervallic inversion reverses each successive interval's direction while preserving its semitone size.";
const TIMING_SOURCE = "An original two-part 4/4 sequencer excerpt has a reference part marking quarter-note beats 600 ms apart. The analyzed part's intended onsets are beat 1 at 0 ms, beat 2 at 600, beat 3a at 1200, beat 3b at 1500, and beat 4 at 1800. The final note should release at 2400. A captured event log records onsets 0, 600, 1200, 1650, 1800 and release 2250. The log reports event timing only.";

const assets: Asset[] = [
  table("sharp-fifths", "Major signatures on the sharp branch", ["Fifths from C", "Major key", "New sharp"], [
    ["0", "C", "None"], ["1", "G", "F-sharp"], ["2", "D", "C-sharp"], ["3", "A", "G-sharp"], ["4", "E", "D-sharp"], ["5", "B", "A-sharp"], ["6", "F-sharp", "E-sharp"], ["7", "C-sharp", "B-sharp"],
  ], "From C, the sharp branch adds F, C, G, D, A, E and B sharps in order, reaching G, D, A, E, B, F-sharp and C-sharp major."),
  table("flat-fifths", "Major signatures on the flat branch", ["Fifths from C", "Major key", "New flat"], [
    ["0", "C", "None"], ["1", "F", "B-flat"], ["2", "B-flat", "E-flat"], ["3", "E-flat", "A-flat"], ["4", "A-flat", "D-flat"], ["5", "D-flat", "G-flat"], ["6", "G-flat", "C-flat"], ["7", "C-flat", "F-flat"],
  ], "From C, the flat branch adds B, E, A, D, G, C and F flats in order, reaching F, B-flat, E-flat, A-flat, D-flat, G-flat and C-flat major."),
  table("signature-blank", "Build both fifths branches from C", ["Steps from C", "Sharp-branch key", "Flat-branch key"], [
    ["0", "", ""], ["1", "", ""], ["2", "", ""], ["3", "", ""], ["4", "", ""], ["5", "", ""], ["6", "", ""], ["7", "", ""],
  ], "An empty two-branch diagram with step positions 0 through 7 for major keys on the sharp and flat branches."),
  table("chord-record", "Five-bar C-major chord record", ["Bar", "Pitches", "Bass"], [
    ["1", "C3 E3 G3", "C3"], ["2", "A2 C3 E3", "A2"], ["3", "F3 A3 D4", "F3"], ["4", "G2 B2 D3", "G2"], ["5", "C3 E3 G3", "C3"],
  ], "Five successive bars in C major. Pitches are C3 E3 G3, A2 C3 E3, F3 A3 D4, G2 B2 D3, and C3 E3 G3. Each row states its lowest pitch as bass."),
  table("motif-score", "Original three-event study", ["Version", "Pitches", "Durations"], [
    ["Source", "D4 F4 E4", "1, 1, 2 beats"], ["Sequence", "G4 B-flat4 A4", "1, 1, 2 beats"], ["Inversion", "D4 B3 C4", "1, 1, 2 beats"],
  ], "Three versions with durations 1, 1 and 2 beats. Source pitches D4 F4 E4, sequence G4 B-flat4 A4, inversion D4 B3 C4."),
  table("timing-record", "Compare intended and captured event times", ["Event", "Intended ms", "Captured ms"], [
    ["Beat 1 onset", "0", "0"], ["Beat 2 onset", "600", "600"], ["Beat 3a onset", "1200", "1200"], ["Beat 3b onset", "1500", "1650"], ["Beat 4 onset", "1800", "1800"], ["Final release", "2400", "2250"],
  ], "Event rows give intended and captured times in milliseconds. Beat 1 is 0 and 0. Beat 2 is 600 and 600. Beat 3a is 1200 and 1200. Beat 3b is 1500 and 1650. Beat 4 is 1800 and 1800. Final release is 2400 and 2250."),
  table("evidence-blank", "Link musical evidence to a decision", ["Score location", "Relationship", "Check or decision"], [
    ["", "", ""], ["", "", ""], ["", "", ""],
  ], "A blank musical evidence board with columns Score location, Relationship, and Check or decision."),
];

const draft: Omit<ContentPack, "review"> = {
  id: "music-9-12-fall-2026", title: "Music · Grades 9–12 · Fall 2026",
  version: "1.0.0", schemaVersion: 1, subject: "music", gradeBand: "9",
  skillGraphRefs: ["k12w2-music-9-12"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0", publishedAt: DATE,
  defaultAdaptations: { forceSubtitles: true, reducedMotion: true, extraThinkingTimeMs: 6000 },
  levelAdaptations: {
    STANDARD: { description: "Construct signature, harmonic and interval maps and use event records to plan a targeted rehearsal check.", supports: ["original scores and labeled timing records", "blank diagrams for independent work"], responseModes: ["drawing", "selection"] },
    SUPPORTED: { description: "Keep the complete score available while comparing one key, chord, interval or event at a time.", supports: ["one relation per comparison", "source and work board side by side"], responseModes: ["drawing", "selection"] },
    LOW_VERBAL: { description: "Use short prompts with full source notation. Arrange labeled musical cards or select a relation without explaining it aloud.", supports: ["full musical givens beside short cues", "pitch, accidental and time cards"], responseModes: ["manipulation", "selection"] },
    NON_VERBAL: { description: "Build a score map or indicate a response through stable pointing, gaze or partner scanning.", supports: ["fixed source and response positions", "partner records only learner-directed changes"], responseModes: ["manipulation", "selection", "eye_gaze"] },
    PRE_SYMBOLIC: { description: "Explore broad tactile score and timing boards with consistently labeled symbols. The facilitator preserves the musical relationships and follows the learner's signals.", supports: ["large fixed tactile marks and one-piece cards", "neutral read-aloud, wait time and optional resets"], responseModes: ["manipulation", "selection"] },
  },
  assets,
  activities: [
    // Grade 9: generate major-key signatures and verify spelling.
    lesson("signature-model", "fifths-branches", {
      title: "Build signatures by fifths", skillId: SIGNATURES, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["sharp-fifths", "flat-fifths"],
    }, `${SHARPS} ${FLATS}`,
    "Begin at C with no accidentals. Up three fifths gives G, D, then A. A major therefore uses the first three sharps: F, C and G. Down two fifths gives F, then B-flat. B-flat major uses B-flat and E-flat. Keep the tonic's spelling as well as its accidental count.", [
      "Follow the sharp branch from C to A, then the flat branch from C to B-flat. Match each step to the next accidental in its own order.",
      "Up fifths add sharps. Down fifths add flats. Count each branch from C.",
      "Trace the two branches separately. Compare the tonic spelling and accidental count at each step.",
      "Use two broad branching strips from a C starting point, with labeled key and accidental cards. Model three steps on the sharp branch and two on the flat branch. Pause or retrace on request.",
    ]),
    lesson("signature-worked", "analogous-signature-pair", {
      title: "Work through one sharp and one flat signature", skillId: SIGNATURES, type: "narration", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["signature-blank"],
    }, "Use C major as step zero. Each ascending perfect fifth adds the next sharp in F C G D A E B order. Each descending perfect fifth adds the next flat in B E A D G C F order. Work out D major and E-flat major.",
    "Upward from C, the first tonic is G and the second is D. D major therefore takes the first two sharps, F-sharp and C-sharp. Downward from C, the first tonic is F, then B-flat, then E-flat. E-flat major takes B-flat, E-flat and A-flat. The tonic and accidental set both follow from the chosen branch and step count.", [
      "Track the two-step sharp branch and three-step flat branch. Write the accidental order beside each completed key.",
      "D is two sharp steps. E-flat is three flat steps. Trace each full signature.",
      "Follow the two modeled branch paths and their accidental placements on separate rows.",
      "Model both paths on broad branch boards from C. Name the tonic and every added accidental at each step, then offer a replay.",
    ]),
    lesson("signature-guided", "sharp-signature-check", {
      title: "Check a sharp-key signature with its order", skillId: SIGNATURES, type: "match", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["sharp-fifths"],
    }, "The sharp branch goes C, G, D, A, E. Each step adds one sharp. Sharp order is F, C, G, D, A, E, B.",
    "Which signature belongs to E major?", [
      "Count the steps from C to E. Take that many names from the sharp order and compare the answer cards.",
      "Count to E. Take the first sharps in order. Pick its signature.",
      "Track the branch steps and the added accidental cards. Indicate the signature at E.",
      "Offer the C-to-E branch and the full accidental order on a broad board. Let the learner direct the count. Scan the three signature cards without selecting one.",
    ], { labels: ["F C G sharps", "F C G D sharps", "B E A D flats"], key: 1 }),
    lesson("signature-design", "full-fifths-map", {
      title: "Construct both signature branches", skillId: SIGNATURES, type: "draw", phase: "independent_practice", difficulty: "core",
      assetRefs: ["signature-blank"],
      evidenceClaim: { demand: "independent_generation", note: "Score the learner's generated key and signature map. A learner-directed arrangement on the blank branch board is equivalent notation evidence." },
      rubric: rubric(
        ["branches", "Generate major-key spellings from C through seven sharps and seven flats.", "Does not establish both branches from C.", "Builds one complete branch or makes isolated key-spelling errors.", "Builds C–G–D–A–E–B–F-sharp–C-sharp and C–F–B-flat–E-flat–A-flat–D-flat–G-flat–C-flat with the correct counts."],
        ["signature-check", "Use accidental order to verify one sharp key and one flat key.", "Shows no check against accidental order.", "Checks one key or gives the right count without the matching accidental names.", "Lists F C G D sharps for E major and B E A D G flats for D-flat major, linking each to its step count."],
      ),
    }, "Start with C major and no accidentals. Move up perfect fifths to add sharps and down perfect fifths to add flats. Sharp order is F C G D A E B. Flat order is B E A D G C F. Use standard major-key spellings.",
    "Fill the blank two-branch diagram from zero through seven accidentals on each side. Label every key and count. Then list all accidentals in E major and D-flat major as two checks on your map.", [
      "Generate the key at each fifth step from C. Write its count. Use the accidental orders to check E major and D-flat major by naming their accidentals.",
      "Build both branches to seven. Mark key and count. Check the full signatures of E and D-flat.",
      "Choose key and count cards for each empty step. Then arrange the accidentals for the two check keys and link them to the map.",
      "Offer broad blank branches, labeled key cards, count cards, and accidental cards in a neutral pool. Record each learner-directed placement. Leave both check signatures empty until the learner builds them.",
    ]),
    lesson("signature-practice", "flat-signature-check", {
      title: "Keep flats in their signature order", skillId: SIGNATURES, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["evidence-blank"],
    }, "From C, go down four perfect fifths, spelling each new major tonic on the flat branch. Flat order is B, E, A, D, G, C, F.",
    "Which key and signature result?", [
      "Build four flat-branch steps and take the first four flat names. Match both the key and signature.",
      "Four steps down. Four flats in order. Pick the key and signature.",
      "Track the tonic steps and accidental slots separately. Indicate the matching pair.",
      "Use a C starting point and four empty branch positions. Let the learner direct key and accidental placements. Scan the three paired answer cards in order.",
    ], { labels: ["E-flat: B E A", "A-flat: B E A D", "E: F C G D"], key: 1 }),
    lesson("signature-check", "enharmonic-signature-spelling", {
      title: "Check the spelling of the seventh sharp key", skillId: SIGNATURES, type: "tap", phase: "formative_check", difficulty: "core",
    }, "A major-key signature contains all seven sharps in order: F, C, G, D, A, E, B. The tonic should use the conventional sharp-branch spelling.",
    "Which tonic spelling fits this signature?", [
      "Continue the sharp branch from C through seven fifths. Keep the spelling belonging to that branch.",
      "Seven sharps. Keep the sharp-branch tonic spelling. Pick it.",
      "Track all seven sharp marks and the branch endpoint. Indicate the key spelling that fits.",
      "Present the seven labeled sharp cards and the three tonic labels in screen order. Allow a branch trace before recording the learner's choice.",
    ], { labels: ["C-sharp major", "D-flat major", "C major"], key: 0 }),
    lesson("signature-reteach", "signature-order-repair", {
      title: "Repair a missing accidental without changing the key", skillId: SIGNATURES, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["flat-fifths"],
    }, "A draft labels D-flat major with five flats but lists B, E, A, D and C. Flat order is B, E, A, D, G, C, F.",
    "Compare the draft against the first five positions of the flat order. The fifth is G, not C. Replacing C-flat with G-flat restores B-flat, E-flat, A-flat, D-flat and G-flat. Both the count and the accidental spellings must fit.", [
      "Line up the draft with the flat order. Keep the count at five and replace the mismatched fifth accidental.",
      "Five flats use the first five names. Compare G and C in that order.",
      "Use paired slots for the draft and reference order. Trace the fifth position and the replacement.",
      "Model the five draft cards over the seven-position reference strip. Replace only the mismatching card. Invite the learner to signal a position to compare again.",
    ]),
    lesson("signature-transfer", "new-part-key-check", {
      title: "Check a transposed part's written key", skillId: SIGNATURES, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
    }, "A newly prepared part is marked B major. This task checks the written key signature only. The sharp branch reaches B after five upward fifths from C. Sharp order is F C G D A E B.",
    "Which signature belongs on the part?", [
      "Use the five-step count and accidental order to check the written signature.",
      "B major. Five sharp-branch steps. Pick its signature.",
      "Track five positions in the sharp order. Indicate the complete set on the correct card.",
      "Use a broad written-part marker, a B-major label, and the accidental-order strip. Read all signature cards in order without choosing a set for the learner.",
    ], { labels: ["F C G D sharps", "B E A D G flats", "F C G D A sharps"], key: 2 }),
    lesson("signature-summative", "two-signature-audit", {
      title: "Approve two major-key signature checks", skillId: SIGNATURES, type: "tap", phase: "summative", difficulty: "core",
      rubric: rubric(
        ["sharp-key", "Match F-sharp major to its conventional signature.", "No sharp-key signature is selected.", "Selects five sharps for F-sharp major.", "Selects six sharps, F C G D A E, for F-sharp major."],
        ["flat-key", "Match G-flat major to its conventional signature.", "No flat-key signature is selected.", "Selects five flats for G-flat major.", "Selects six flats, B E A D G C, for G-flat major."],
      ),
    }, "Audit two written parts, one in F-sharp major and one in G-flat major. Sharp order is F C G D A E B. Flat order is B E A D G C F. The reports give the accidental count and type for F-sharp first and G-flat second.",
    "Which report matches both keys?", [
      "Count the fifth steps on each branch. Check that each count uses the corresponding accidental order.",
      "Check F-sharp, then G-flat. Pick both signatures.",
      "Use separate branch and signature slots. Indicate the report that matches both parts.",
      "Offer both written-key labels and blank branch strips. Let the learner explore the counts, then scan the reports in screen order.",
    ], { labels: ["5 sharps, 6 flats", "6 sharps, 6 flats", "6 sharps, 5 flats"], key: 1 }),
    // Grade 10: identify chord roots, functions, and first inversions.
    lesson("harmony-model", "c-major-function-map", {
      title: "Read the bass without mistaking it for the root", skillId: HARMONY, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["chord-record"],
    }, HARMONY_SOURCE,
    "The bar roots are C, A, D, G and C, so the functions are I, vi, ii, V and I. In Bar 3, reorder F A D as D F A to see a D-minor triad. Its third F is the bass, below the root D4, so label it ii6. The complete map is I–vi–ii6–V–I. Bar 3 prepares the dominant at Bar 4.", [
      "Spell each chord in thirds, then compare its root with C major. Check Bar 3's bass against its root before writing the inversion.",
      "Find roots first. In Bar 3, F is the third of D minor. Mark ii6.",
      "Track the written bass and a root-position spelling on separate rows. Compare Bar 3 with Bars 2 and 4.",
      "Use broad chord boards with pitches in register. Model arranging each chord in thirds while leaving the original bass visible. Pause on the third-below-root relation in Bar 3.",
    ]),
    lesson("harmony-worked", "analogous-bass-and-root", {
      title: "Work through a new first-inversion chord", skillId: HARMONY, type: "narration", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["evidence-blank"],
    }, "An analogous C-major phrase has E3 G3 C4, then D3 F3 A3, then G2 B2 D3. The lowest written pitch is the bass. A first-inversion triad has its third in the bass.",
    "Reorder the first chord as C E G to find root C and function I. Its original bass E3 is the third below C4, so write I6. The next chord spells D F A from its bass, giving root-position ii. The last spells G B D, giving root-position V. The map I6–ii–V separates bass position from root and shows ii preparing the dominant.", [
      "Make a thirds spelling beside each original voicing. Compare the first root with its original bass, then trace ii into V.",
      "First chord root C, bass E: I6. Then D minor ii to G major V. Trace each reason.",
      "Follow original bass, reordered chord members and Roman numeral in separate slots.",
      "Model all three chords with broad fixed-register pitch cards and a separate thirds row. Keep the original E bass visible when labeling I6, then trace the approach to V.",
    ]),
    lesson("harmony-guided", "c-major-function-map", {
      title: "Match the predominant chord to its inversion", skillId: HARMONY, type: "match", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["chord-record"],
    }, HARMONY_SOURCE,
    "Which label describes Bar 3, including its bass?", [
      "Keep F3 as the lowest sounding pitch. Reorder the letter names in thirds to find the root, then choose the matching numeral and inversion.",
      "Bar 3 is F3 A3 D4. Find the root and the bass role. Pick its label.",
      "Compare each Roman numeral card with the chord's root spelling and lowest pitch.",
      "Offer the three broad pitch cards in their original register. Let the learner direct a root-position comparison without moving the original bass marker. Scan all labels in order.",
    ], { labels: ["vi in root position", "ii6, third in bass", "ii, root in bass"], key: 1 }),
    lesson("harmony-design", "new-six-bar-study", {
      title: "Build a harmonic map for an original study", skillId: HARMONY, type: "draw", phase: "independent_practice", difficulty: "core",
      assetRefs: ["evidence-blank"],
      evidenceClaim: { demand: "independent_generation", note: "Score a learner-generated map based on the supplied tonic, pitch spellings, and bass. The task demonstrates harmonic analysis through notation or arranged pitch cards." },
      rubric: rubric(
        ["function-map", "Identify roots and diatonic triads across the whole C-major passage.", "Gives no usable map or uses the bass as every chord root.", "Identifies most triads but confuses ii and vi or misses an inversion.", "Maps the six bars as I, vi6, IV, ii, V6, I, with roots C, A, F, D, G, C."],
        ["bass-and-motion", "Use pitch evidence to locate a third in the bass and the predominant-to-dominant motion.", "Shows neither a third-in-bass example nor the approach to V.", "Shows one of the two relationships with the correct bar location.", "Marks E3 below A3 at Bar 2 or B2 below G3 at Bar 5 as a chord third in the bass, and links ii at Bar 4 to V6 at Bar 5."],
      ),
    }, "An original C-major study uses one sustained chord per 4/4 bar. Bars 1–6 sound C3 E3 G3; E3 A3 C4; F3 A3 C4; D3 F3 A3; B2 D3 G3; C3 E3 G3. The lowest listed pitch is the bass. Use I, ii, IV, V and vi as the available diatonic triads. Superscript 6 means a triad with its third in the bass.",
    "Map the root and Roman numeral of every chord, including any first inversion. Mark one third that sounds below its chord's root. Then identify the predominant-to-dominant change and its two bar numbers.", [
      "Write a row for each bar. Reorder the chord in thirds, name its root, and compare the bass with that root. Mark the approach to V and one first-inversion example.",
      "Map six roots and chords. Mark a third in the bass. Link the predominant to V.",
      "Arrange root and function labels beside all six original chord stacks. Indicate an inverted chord and the two bars forming the predominant-to-dominant move.",
      "Offer six fixed-register chord boards and a neutral pool of root, numeral and inversion cards. Follow the learner's labels and connections. Leave the map empty before their choices.",
    ]),
    lesson("harmony-practice", "ii-versus-vi", {
      title: "Distinguish two minor triads in C major", skillId: HARMONY, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
    }, "The tonic is C major. Chord A has D3 F3 A3. Chord B has A2 C3 E3. In the supplied passage, Chord A leads into G major, while Chord B substitutes for tonic before the next phrase. Both are in root position.",
    "Which pair labels Chord A then Chord B?", [
      "Find each root in the C-major scale. Check the stated role in the phrase, then read the pair in A–B order.",
      "D-minor root, then A-minor root. Pick A then B.",
      "Track both root spellings and chord roles. Indicate the correctly ordered numeral pair.",
      "Place two broad root-position chord stacks in A–B order. Read their positions in the passage. Scan all numeral pairs without labeling either chord in advance.",
    ], { labels: ["vi then ii", "IV then vi", "ii then vi"], key: 2 }),
    lesson("harmony-check", "bass-role-check", {
      title: "Check when the bass is a chord third", skillId: HARMONY, type: "tap", phase: "formative_check", difficulty: "core",
    }, "In C major, a chord sounds B2 D3 G3. B2 is the lowest pitch. Its root-position spelling is G B D.",
    "Which description matches the original voicing?", [
      "Compare the lowest pitch with the root-position spelling. Select its chord-member role and inversion.",
      "Lowest is B. Root is G. Pick the bass role.",
      "Track the original B2 and the ordered G B D chord members. Indicate the matching description.",
      "Keep a broad original voicing beside a root-position member row. Let the learner compare B with the chord roles, then scan the options.",
    ], { labels: ["Third bass, V6", "Root bass, V", "Fifth bass, V6"], key: 0 }),
    lesson("harmony-reteach", "inverted-predominant-repair", {
      title: "Repair a bass-as-root analysis", skillId: HARMONY, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["chord-record"],
    }, "In C major, the chord F3 A3 D4 is followed by G2 B2 D3. A draft labels the first chord IV because it sees F in the bass.",
    "Spell the first chord in thirds as D F A. The root is D, so it is ii. Its third F is the bass, making ii6. The next chord is V. Correcting the label reveals the predominant-to-dominant move ii6–V without changing a note.", [
      "Compare the original stack with its third-based spelling. Keep the bass visible while correcting the root and numeral.",
      "F is the bass, D is the root. Follow the change from IV to ii6.",
      "Use separate root and bass labels. Trace the corrected chord function into the following dominant.",
      "Model sorting a copy of the pitch cards into D F A while keeping the original F bass fixed. Replace the analysis card, then trace the move to the G chord.",
    ]),
    lesson("harmony-transfer", "f-major-media-cue", {
      title: "Transfer root-based analysis to a new tonic", skillId: HARMONY, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
    }, "An original media cue is in F major, whose scale is F G A B-flat C D E. Chord A is G2 B-flat2 D3 and leads into the dominant C major. Chord B is D3 F3 A3 and acts as a tonic substitute. Both are in root position.",
    "Which analysis gives A then B in this key?", [
      "Find each chord's root degree relative to F. Check the supplied predominant and tonic-substitute roles.",
      "New tonic F. Find G's degree, then D's. Pick A then B.",
      "Compare the roots with the F-major scale row. Indicate the correct function pair.",
      "Provide the full F-major scale and two fixed chord stacks. Let the learner direct the root-degree matching, then scan all paired labels.",
    ], { labels: ["ii then vi", "vi then ii", "IV then V"], key: 0 }),
    lesson("harmony-summative", "first-inversion-harmonic-audit", {
      title: "Approve a chord-function report", skillId: HARMONY, type: "tap", phase: "summative", difficulty: "core",
      rubric: rubric(
        ["root-and-function", "Identify the D-minor predominant in the C-major passage.", "Selects no chord function.", "Selects vi despite the D F A chord spelling.", "Selects ii as the function of D F A."],
        ["bass-and-inversion", "Identify the original F bass as the chord third.", "Selects no bass role.", "Selects root position despite the F bass.", "Selects F as the third in the bass and labels ii6."],
      ),
    }, "A C-major passage has the chord F3 A3 D4 before G2 B2 D3. The first chord's lowest pitch is F3. A report must name the first chord's function and inversion. The key has scale degrees C D E F G A B.",
    "Which report fits the first chord?", [
      "Reorder the chord in thirds to find the root. Then compare the original bass to that root.",
      "Find the root. Keep F as bass. Pick the full label.",
      "Track root and lowest pitch in separate spaces. Indicate the report that matches both.",
      "Offer the original chord and a blank thirds row. Allow learner-directed matching before scanning all reports without emphasis.",
    ], { labels: ["vi6, E in bass", "ii, D in bass", "ii6, F in bass"], key: 2 }),
    // Grade 11: demonstrate motivic transformations through interval mapping.
    lesson("motive-model", "original-three-event-study", {
      title: "Track a motive by its signed intervals", skillId: MOTIVE, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["motif-score"],
    }, `${PITCH_KEY} The original source is D4 F4 E4, lasting 1, 1 and 2 quarter-note beats. The sequence is G4 B-flat4 A4 with the same durations. The inversion is D4 B3 C4 with the same durations.`,
    "The source moves up 3 semitones, then down 1. Every sequence pitch is 5 semitones higher, so its successive moves remain +3 and −1. The inversion keeps D4 as its start but uses −3 and +1. Map those intervals to verify the transformations without depending on a live pitch-analysis tool.", [
      "Write the three source pitch numbers. Compare each sequence pitch with its source partner. Then compare the successive intervals in the inversion.",
      "Source steps +3, −1. Sequence keeps them. Inversion uses −3, +1. Track each move.",
      "Use separate source, sequence and inversion rows. Trace corresponding pitches and interval directions.",
      "Offer broad pitch-number rows and duration slots. Model the constant +5 shift, then the reversed successive steps, preserving the 1, 1, 2 durations.",
    ]),
    lesson("motive-worked", "analogous-interval-mapping", {
      title: "Work through corresponding and successive intervals", skillId: MOTIVE, type: "narration", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["evidence-blank"],
    }, "An analogous motive uses pitch numbers 60, 63, 61 with durations 2, 1, 1 beats. Make a sequence 2 semitones higher and an intervallic inversion starting at 60, keeping those durations.",
    "The sequence adds 2 to each corresponding pitch, producing 62, 65, 63. The source's successive steps are +3 and −2. Inverting those directions gives −3 and +2, so the inversion is 60, 57, 59. Each row keeps durations 2, 1, 1. Corresponding-pitch differences check the sequence, while successive signed differences check the inversion.", [
      "Write the three +2 pitch pairs, then the two reversed successive steps. Verify the durations separately.",
      "Sequence adds 2 each time. Inversion changes +3, −2 to −3, +2. Trace both new rows.",
      "Follow the modeled pitch-pair checks and the separate interval-direction checks.",
      "Model the source and two new rows on broad pitch-number boards. Read each calculation and keep duration slots unchanged. Offer either check to replay.",
    ]),
    lesson("motive-guided", "original-three-event-study", {
      title: "Match the inverted interval pattern", skillId: MOTIVE, type: "match", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["motif-score"],
    }, "The source pitch numbers are 62, 65, 64, with durations 1, 1, 2 beats. Its successive intervals are +3 and −1 semitones. An inversion starts at 62 and reverses those directions while preserving each size.",
    "Which signed interval pattern belongs to the inversion?", [
      "Reverse the sign of each source interval without exchanging their order or changing their sizes.",
      "Reverse +3, then −1. Pick both steps in order.",
      "Track the first and second interval separately. Indicate the matching inverted pair.",
      "Present two broad source interval slots and a neutral pool of signed interval cards. Allow the learner to compare the three answer pairs before selecting.",
    ], { labels: ["+3 then −1", "−3 then +1", "−1 then +3"], key: 1 }),
    lesson("motive-design", "new-interval-study", {
      title: "Construct a sequence and an intervallic inversion", skillId: MOTIVE, type: "draw", phase: "independent_practice", difficulty: "core",
      assetRefs: ["evidence-blank"],
      evidenceClaim: { demand: "independent_generation", note: "Assess the learner's generated pitch and interval maps. The graph allows interval mapping to demonstrate the transformations. No automatic claim about sung pitch is made." },
      rubric: rubric(
        ["sequence", "Move every source pitch by the requested constant interval and retain durations.", "Does not produce a recognizable sequence.", "Applies the −2 shift to some pitches or leaves a duration mismatch.", "Maps 64, 67, 65 to 62, 65, 63, labels the −2 shift, and retains durations 1, 2, 1."],
        ["inversion", "Reverse the source's successive interval directions around its starting pitch.", "Repeats the source or transposes every pitch instead of inverting its intervals.", "Reverses one interval correctly or leaves the starting point or durations unclear.", "Starts at 64 and maps +3, −2 to −3, +2, giving 64, 61, 63 with durations 1, 2, 1."],
      ),
    }, "An original source has pitch numbers 64, 67, 65 and durations 1, 2, 1 quarter-note beats. Pitch numbers count semitones, so adding 1 raises pitch by one semitone. Make a sequence 2 semitones lower. Make an intervallic inversion beginning on the source's first pitch. Keep the source durations in both versions.",
    "Draw, notate, program, or arrange all three versions. Label the source and both transformations. Map every sequence pitch to its source partner, and label the two successive intervals of the source and inversion as a check.", [
      "Keep the source row visible. Build a sequence row using one constant shift. Build an inversion row by reversing each successive source interval. Mark durations in all rows.",
      "Build lower sequence and inversion. Keep durations. Mark pitch shifts and interval directions.",
      "Arrange pitch-number and duration cards in three blank rows. Indicate the constant sequence shift and each inverted step.",
      "Offer three broad blank rows with separate pitch and duration slots. Keep source cards available as givens. Follow the learner's construction of both new rows and their interval labels without supplying pitches.",
    ]),
    lesson("motive-practice", "sequence-check", {
      title: "Verify a sequence by corresponding pitches", skillId: MOTIVE, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
    }, "Source pitches are 60, 62, 65 with durations 1, 1, 2 beats. A sequence must be 4 semitones higher at every corresponding pitch and retain the same durations.",
    "Which pitch row is the sequence?", [
      "Subtract each source pitch from its proposed partner. Keep a row only if the shift is +4 for all three.",
      "Add 4 to every source pitch. Pick the new row.",
      "Compare the three source-to-candidate pairs on each row. Indicate the constant-shift result.",
      "Keep the three source cards in fixed slots and offer each candidate row in order. Let the learner direct pitch-pair comparisons before choosing.",
    ], { labels: ["64, 66, 69", "64, 62, 65", "60, 58, 55"], key: 0 }),
    lesson("motive-check", "inversion-versus-reversal", {
      title: "Distinguish inversion from reversing note order", skillId: MOTIVE, type: "tap", phase: "formative_check", difficulty: "core",
    }, "Source pitch numbers are 60, 64, 62. An intervallic inversion must start at 60 and reverse the directions of the successive +4 and −2 semitone steps. Reversing the order of notes is a different operation.",
    "Which pitch row is the requested inversion?", [
      "Keep the first pitch at 60. Apply the reversed successive intervals in their original order.",
      "Start 60. Down 4, then up 2. Pick the row.",
      "Trace the first pitch and two interval directions. Indicate a row meeting all three constraints.",
      "Offer a broad starting-pitch marker and two interval slots. Read the three complete candidate rows and let the learner compare their paths before selecting.",
    ], { labels: ["62, 64, 60", "60, 64, 62", "60, 56, 58"], key: 2 }),
    lesson("motive-reteach", "two-transformation-checks", {
      title: "Use a different check for each device", skillId: MOTIVE, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["motif-score"],
    }, "The source 62, 65, 64 moves by +3, then −1. Candidate A is 67, 70, 69. Candidate B is 62, 59, 60. All three use durations 1, 1, 2 beats.",
    "For a sequence, compare each pitch with its source partner. Candidate A adds 5 every time. For an inversion, compare successive steps instead. Candidate B moves −3, then +1. Writing notes backward would give 64, 65, 62, which fails the requested starting-pitch and interval checks.", [
      "Use one source-to-partner row to check the sequence and one interval-direction row to check the inversion.",
      "Sequence check is same shift. Inversion check is reversed steps. Trace each separately.",
      "Keep corresponding-pitch and successive-interval checks on different boards. Compare the evidence for A and B.",
      "Model the two checks with large pitch cards and signed step markers. Preserve the durations and source row, and offer a reset before repeating a check.",
    ]),
    lesson("motive-transfer", "game-menu-motive", {
      title: "Recognize a transformed menu cue", skillId: MOTIVE, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
    }, "An original menu cue has pitch numbers 65, 67, 64 and durations 1, 1, 2 beats. A new scene uses 65, 63, 66 with the same durations. Pitch differences are measured in semitones.",
    "Which relationship connects the new scene to the source?", [
      "Find the source's two successive intervals and compare them with the new scene's intervals.",
      "Compare the two steps. Keep their sizes and check directions. Pick the device.",
      "Track the source and new row from the same starting pitch. Indicate the transformation demonstrated by the interval map.",
      "Offer two broad pitch rows and blank signed interval slots. Let the learner direct both comparisons. Scan the three device labels in order.",
    ], { labels: ["Upward sequence", "Interval inversion", "Unchanged repeat"], key: 1 }),
    lesson("motive-summative", "short-study-analysis", {
      title: "Approve two transformation labels in a study", skillId: MOTIVE, type: "tap", phase: "summative", difficulty: "core",
      rubric: rubric(
        ["sequence-label", "Recognize the same signed shift at every source-to-S pitch pair.", "Selects no label for S.", "Selects inversion for S despite its constant +5 shift.", "Selects sequence for S and preserves its source interval pattern."],
        ["inversion-label", "Recognize the reversed successive intervals in I.", "Selects no label for I.", "Selects unchanged repeat for I despite its reversed steps.", "Selects interval inversion for I, whose −4, +2 steps reverse the source's +4, −2."],
      ),
    }, "A study contains source 60, 64, 62; row S 65, 69, 67; and row I 60, 56, 58. Every row has durations 1, 1, 2 beats. Sequence means one constant shift from each source pitch. Interval inversion reverses each successive source interval's direction while preserving its semitone size.",
    "Which labels match S then I?", [
      "Check the corresponding pitches for S, then the successive interval signs for I. Choose the pair in that order.",
      "Check S shift. Check I steps. Pick both labels.",
      "Use separate relation slots for S and I. Indicate the label pair supported by both maps.",
      "Present all three pitch rows and their durations in fixed positions. Read each label pair in screen order and record the learner's choice after they direct any comparisons.",
    ], { labels: ["S inv / I seq", "S seq / I inv", "S seq / I repeat"], key: 1 }),
    // Grade 12: locate timing discrepancies and design observable rehearsal checks.
    lesson("timing-model", "original-sequencer-timing", {
      title: "Separate onset and release evidence", skillId: TIMING, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["timing-record"],
    }, TIMING_SOURCE,
    "Compare each captured event with the intended time at the same score location. Beat 3b starts 1650 − 1500 = 150 ms late. The final note releases 2250 − 2400 = −150 ms, so it ends 150 ms early. Rehearse the two eighth-note onsets with an even subdivision cue, then use a separate final release cue. Recheck those two locations in a new event record. The other listed onsets already match.", [
      "Use separate rows for start and release events. Subtract intended time from captured time at the two mismatched locations.",
      "Compare each event time. Beat 3b is late. Final release is early. Plan separate checks.",
      "Track corresponding onset and release slots. Compare the signed time differences without inferring pitch accuracy.",
      "Use broad intended and captured event strips. Model the onset and release comparisons separately, then point to the event locations a new rehearsal should check.",
    ]),
    lesson("timing-worked", "analogous-ensemble-event-log", {
      title: "Work through two local timing repairs", skillId: TIMING, type: "narration", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["evidence-blank"],
    }, "An analogous ensemble log uses an 800-ms quarter beat. A second eighth-note onset targets 2000 ms but occurs at 2200. The final release targets 3200 but occurs at 3000. The reference part and all other listed events match their targets.",
    "The onset offset is 2200−2000=+200 ms, so this attack is late. The release offset is 3000−3200=−200 ms, so the note ends early. Rehearse equal eighth-note starts around the late attack and recheck the 2000-ms event. Use a sustain and cut-off cue for the other location and recheck release at 3200. Keep the reference pulse rather than shifting every event.", [
      "Calculate the onset and release differences in separate rows. Connect each local action to the exact recheck time.",
      "Late attack +200. Early release −200. Trace a separate action and check for each.",
      "Follow each event from target to captured time, then to its modeled cue and recheck.",
      "Model the two signed differences on broad event strips. Keep the reference part fixed and show each targeted cue at its own score location. Invite a replay.",
    ]),
    lesson("timing-guided", "original-sequencer-timing", {
      title: "Match a late eighth-note onset to its size", skillId: TIMING, type: "match", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["timing-record"],
    }, TIMING_SOURCE,
    "What discrepancy is recorded at beat 3b?", [
      "Read the intended and captured columns for beat 3b. Subtract intended from captured and interpret the sign.",
      "Beat 3b. Compare 1500 and 1650. Pick the difference.",
      "Align beat 3b in the two event rows. Indicate the amount and direction of the offset.",
      "Preserve the full event table on a broad board. Let the learner direct the comparison at beat 3b, then scan all offset cards in order.",
    ], { labels: ["150 ms early", "150 ms late", "No timing offset"], key: 1 }),
    lesson("timing-design", "new-rehearsal-event-log", {
      title: "Make a targeted two-location rehearsal plan", skillId: TIMING, type: "draw", phase: "independent_practice", difficulty: "core",
      assetRefs: ["evidence-blank"],
      evidenceClaim: { demand: "independent_generation", note: "Score the learner's timing analysis and targeted plan from an original sequencer event record. Record a performed follow-up only if it occurs, using actual observation or new event data." },
      rubric: rubric(
        ["locate-and-compare", "Identify and quantify the two mismatched musical events.", "Does not locate either mismatch in the event record.", "Locates both but omits or misstates one time difference or event type.", "Identifies beat 3b onset 125 ms late and the final release 125 ms early, with their intended and captured times."],
        ["action-and-check", "Design a targeted rehearsal action and an observable recheck for each location.", "Gives only a global direction unrelated to either discrepancy.", "Gives one useful action and check or leaves one location's check vague.", "Pairs a subdivision or entry action with rechecking the 1250-ms onset, and a sustain or cut-off cue with rechecking the 2000-ms release, preserving the reference pulse."],
      ),
    }, "An original two-part 4/4 excerpt has a reference part marking a 500-ms quarter beat correctly. The analyzed part's intended onsets at beats 1, 2, 3a, 3b and 4 are 0, 500, 1000, 1250 and 1500 ms. Release is intended at 2000. The captured onsets are 0, 500, 1000, 1375 and 1500, with release at 1875. The pitches and all other listed event locations are unchanged.",
    "Locate two timing discrepancies. For each, label the event and signed difference, propose a targeted rehearsal action, and state an observable follow-up check. You may direct a rehearsal at a comfortable pace. Keep planned checks separate from any result you actually observe.", [
      "Make a row for each mismatch. Connect intended and captured times to a musical event. Add one action and a specific time or score-location check for each.",
      "Find two mismatches. Mark onset or release, size, and direction. Plan one action and check for each.",
      "Arrange event, offset, rehearsal-action and recheck cards in two blank rows. Indicate each connection. Mark any actual follow-up observation separately.",
      "Provide the complete event strips and two broad blank evidence rows. Let the learner direct event and offset markers, actions and checks. Record only learner-specified plans and any follow-up that is actually observed.",
    ]),
    lesson("timing-practice", "timing-tolerance-check", {
      title: "Apply the stated check tolerance consistently", skillId: TIMING, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
    }, "A rehearsal check accepts event times within 40 ms of their target, including the endpoints. Beat 2 onset targets 500 ms and is captured at 530. The final release targets 2000 and is captured at 1980. Only those two events are being checked.",
    "Which report applies the agreed tolerance to both events?", [
      "Compute each absolute timing difference and compare it with 40 ms. Keep exact equality separate from being within the agreed range.",
      "Differences from 500 and 2000. Compare each with 40. Pick both results.",
      "Track the onset and release differences in separate slots. Indicate whether each meets the stated check.",
      "Offer two broad target-and-capture pairs and a 40-ms reference strip. Let the learner compare both, then scan the full reports in order.",
    ], { labels: ["Both within 40", "Only onset within", "Neither within 40"], key: 0 }),
    lesson("timing-check", "release-offset-location", {
      title: "Name the event before recommending a repair", skillId: TIMING, type: "tap", phase: "formative_check", difficulty: "core",
    }, "The score's final note starts at 2400 ms and should release at 3000. Its captured onset is 2400 and its captured release is 3120. The event record contains no pitch measurements.",
    "Which discrepancy does the record establish?", [
      "Compare starts with starts and releases with releases. Select only what the event data show.",
      "Start matches. Compare release times. Pick the result.",
      "Track each pair of event times. Indicate the discrepancy supported by the release record.",
      "Use broad onset and release pairs. Read the data and each choice evenly. Let the learner select without adding an interpretation of pitch or effort.",
    ], { labels: ["Release 120 late", "Onset 120 late", "Pitch is too high"], key: 0 }),
    lesson("timing-reteach", "local-versus-global-repair", {
      title: "Keep an accurate pulse while fixing local events", skillId: TIMING, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["timing-record"],
    }, TIMING_SOURCE,
    "Changing the whole tempo would move onsets that already match. Keep the reference pulse for the check. Practice the two equal subdivisions of beat 3 with a cue at 1200 and 1500 ms, then hold the last note to the release cue at 2400. If you rehearse more slowly, record the new pulse and recompute its targets before comparing a new log.", [
      "Separate accurate events from the two mismatches. Link each mismatch to its own cue rather than changing every event.",
      "Keep matching onsets. Cue beat 3b and the final release. Recheck each.",
      "Track all unchanged events on one strip. Add a targeted cue at each mismatched location on a separate practice strip.",
      "Model two event strips with only the selected cue locations changed. Preserve the reference strip. Read the difference between a slower practice pulse and the original check pulse.",
    ]),
    lesson("timing-transfer", "ensemble-trigger-log", {
      title: "Transfer the check to a different pulse", skillId: TIMING, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
    }, "An original ensemble trigger cue has a 1000-ms quarter beat and eighth-note onsets at 0, 500, 1000 and 1500 ms. The final release should be at 2000. Captured onsets are 0, 625, 1000 and 1500, with release at 1875. Choose a targeted plan for the two mismatches while preserving the other events.",
    "Which plan fits both event discrepancies?", [
      "Find the late onset and early release, then compare what each plan would change.",
      "Check the second onset and final release. Pick a plan that targets both.",
      "Map the two mismatches to the proposed actions. Indicate a plan that leaves the matching events alone.",
      "Offer broad reference and captured strips plus all three plan cards. Let the learner direct both mismatch checks before scanning the plans.",
    ], { labels: ["Slow every event", "Cue 500 and 2000", "Raise every pitch"], key: 1 }),
    lesson("timing-summative", "ensemble-cutoff-review", {
      title: "Approve a focused rehearsal and recheck", skillId: TIMING, type: "tap", phase: "summative", difficulty: "core",
      rubric: rubric(
        ["located-evidence", "Select the two locations actually mismatched in the event log.", "Selects no evidence-based location.", "Selects a plan that changes all onsets or pitch rather than the two mismatched event locations.", "Selects the plan that locates the late second eighth onset and early final release."],
        ["targeted-recheck", "Select a rehearsal action with a concrete follow-up check for each location.", "Selects no observable check.", "Selects a global change with no check of the original score locations.", "Selects even subdivision cues with a 1000-ms onset recheck and a cut-off cue with a 1600-ms release recheck."],
      ),
    }, "An original two-part 4/4 cue has a reference part marking a 400-ms quarter beat correctly. The analyzed part's intended onsets at beats 1, 2, 3a, 3b and 4 are 0, 400, 800, 1000 and 1200 ms. Its final release is 1600. Captured onsets are 0, 400, 800, 1100 and 1200, with release at 1500. Plan A makes every onset earlier and changes the reference pulse. Plan B changes the pitches without a time check. Plan C rehearses the two eighth-note starts evenly, rechecks beat 3b at 1000 ms, then uses a final cut-off cue and rechecks release at 1600.",
    "Which plan targets both recorded discrepancies and provides a check for each?", [
      "Compare the two mismatched score locations with the actions and checks in each plan.",
      "Find late onset and early release. Pick a plan with both checks.",
      "Track each mismatch into the three candidate plans. Indicate the one with two specific rechecks.",
      "Use broad event strips and the three complete plan cards. Let the learner inspect both mismatches, then scan every plan neutrally before recording a choice.",
    ], { labels: ["A: change pulse", "B: change pitches", "C: local rechecks"], key: 2 }),
  ],
};

export const music912Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [SIGNATURES, HARMONY, MOTIVE, TIMING],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Original notation and event records support major signatures, harmonic function, motivic interval mapping, and targeted rhythm-rehearsal checks.",
});

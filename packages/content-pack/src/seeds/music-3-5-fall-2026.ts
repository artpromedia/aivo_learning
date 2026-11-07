/** Cadence Grades 3–5. Original exercises; candidate for curriculum owner review. */
import type { Activity, ContentPack, Rubric } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const BARS = "aivo.music.3.write-barred-rhythms";
const COMPARE = "aivo.music.4.compare-interpretations";
const REVISE = "aivo.music.5.revise-after-feedback";
const DATE = "2026-11-07T00:00:00Z";

type Phase = NonNullable<Activity["phase"]>;
type Directions = [standard: string, supported: string, lowVerbal: string, nonVerbal: string, preSymbolic: string];
type Criterion = [id: string, description: string, emerging: string, developing: string, secure: string];

function rubric(...criteria: Criterion[]): Rubric {
  return { criteria: criteria.map(([id, description, emerging, developing, secure]) => ({
    id, description, levels: [
      { score: 0, label: "Emerging", descriptor: emerging },
      { score: 1, label: "Developing", descriptor: developing },
      { score: 2, label: "Secure", descriptor: secure },
    ],
  })) };
}

function difficulty(phase: Phase): Activity["difficulty"] {
  if (phase === "instruction" || phase === "guided_practice" || phase === "reteach") return "intro";
  return phase === "transfer" || phase === "summative" ? "stretch" : "core";
}

function lesson(
  id: string, title: string, skillId: string, phase: Phase,
  context: string, directions: Directions, assetRefs: string[] = [],
  assessment?: { type: "tap" | "multiple_choice"; options: [string, string, string]; correct: number; rubric?: Rubric },
): Activity {
  const [standard, supported, lowVerbal, nonVerbal, preSymbolic] = directions;
  const prompt = (instruction: string) => `${context} ${instruction}`;
  return {
    id: `music-35-${id}`, title, skillId, phase, difficulty: difficulty(phase),
    type: assessment?.type ?? "narration", prompt: prompt(standard), assetRefs,
    ...(assessment && {
      choices: assessment.options.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === assessment.correct })),
      evidenceClaim: { demand: "recognition" as const, note: "Score the selected interpretation or notation. It is not evidence of unaided construction, live timing, or auditory discrimination." },
      ...(assessment.rubric && { rubric: assessment.rubric }),
    }),
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
      variants: {
        SUPPORTED: { prompt: prompt(supported), responseMode: "selection", supports: ["show one clause at a time", "keep source and response cards visible together"] },
        LOW_VERBAL: { prompt: prompt(lowVerbal), responseMode: "selection", supports: ["point or select instead of speaking", "replay short cues at the learner's pace"] },
        NON_VERBAL: { prompt: prompt(nonVerbal), responseMode: "selection", supports: ["scan choices in fixed screen order", "use an established gaze, reach, or switch signal"] },
        PRE_SYMBOLIC: { prompt: prompt(`Facilitator: ${preSymbolic}`), responseMode: "selection", supports: ["use large tactile strips or familiar objects", "record only the learner's intentional selection"] },
      },
    },
  };
}

function draw(
  id: string, title: string, skillId: string, context: string, task: string,
  supported: string, score: Rubric, assetRefs: string[] = [],
): Activity {
  return {
    id: `music-35-${id}`, title, skillId, type: "draw", phase: "independent_practice", difficulty: "core",
    prompt: `${context} ${task}`, assetRefs, rubric: score,
    evidenceClaim: { demand: "independent_generation", note: "A human can assess the learner's notation, annotation, or revision. This task does not measure actual loudness, pitch accuracy, or timing." },
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED"],
      variants: { SUPPORTED: { prompt: `${context} ${supported}`, responseMode: "drawing", supports: ["source stays visible", "start with an unfilled organizer", "a partner may record learner-directed marks"] } },
    },
  };
}

const svgStart = (width: number, height: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" rx="10" fill="#f5f8fb"/><g font-family="sans-serif" fill="#172d45">`;
const svgEnd = "</g></svg>";
const label = (x: number, y: number, text: string, size = 15) =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle">${text}</text>`;

type Note = "Q" | "E" | "H" | "R";
const duration: Record<Note, number> = { Q: 1, E: 1, H: 2, R: 1 };
function rhythmCard(title: string, notes: Note[], barAfter: number[] = []): string {
  const x0 = 25;
  const step = 54;
  const total = notes.reduce((sum, note) => sum + duration[note], 0);
  const width = 2 * x0 + total * step;
  const slots = Array.from({ length: total }, (_, i) => {
    const x = x0 + i * step;
    return `<rect x="${x}" y="33" width="${step}" height="55" fill="#e7f0f7" stroke="#627d94" stroke-dasharray="4 3"/>${label(x + step / 2, 108, String(i + 1), 13)}`;
  }).join("");
  let used = 0;
  const notesDrawn = notes.map((note) => {
    const x = x0 + used * step + step / 2;
    used += duration[note];
    if (note === "R") return `<path d="M${x - 4} 43l8 9-8 8q13 2 6 9" fill="none" stroke="#172d45" stroke-width="3"/>${label(x, 80, "R", 12)}`;
    const head = (cx: number, fill: string) => `<ellipse cx="${cx}" cy="62" rx="6" ry="4" fill="${fill}" stroke="#172d45" stroke-width="2"/><path d="M${cx + 5} 61v-18" stroke="#172d45" stroke-width="2"/>`;
    if (note === "E") return `${head(x - 9, "#172d45")}${head(x + 8, "#172d45")}<path d="M${x - 4} 43h17" stroke="#172d45" stroke-width="4"/>${label(x, 80, "E", 12)}`;
    const hold = note === "H" ? `<path d="M${x + 10} 62h40" stroke="#277467" stroke-width="4" stroke-linecap="round"/>` : "";
    return `${head(x, note === "H" ? "white" : "#172d45")}${hold}${label(x, 80, note, 12)}`;
  }).join("");
  const bars = barAfter.map((beat) => `<path d="M${x0 + beat * step} 31v59" stroke="#172d45" stroke-width="3"/>`).join("");
  return `${svgStart(width, 121)}${label(width / 2, 22, title)}${slots}${notesDrawn}${bars}${svgEnd}`;
}

function comparisonCard(): string {
  const row = (y: number, name: string, leftStep: number, rightHeight: number) => {
    const peaks = (start: number, spacing: number, height: number) => Array.from({ length: 4 }, (_, i) => {
      const x = start + spacing * i;
      return `<rect x="${x}" y="${y - height}" width="9" height="${height}" rx="2" fill="#266767"/>`;
    }).join("");
    return `${label(52, y - 5, name)}<path d="M94 ${y}h144m25 0h144" stroke="#627d94" stroke-width="1.5"/>${peaks(99, leftStep, 17)}${peaks(273, 32, rightHeight)}`;
  };
  return `${svgStart(428, 185)}${label(167, 25, "Opening")}${label(334, 25, "Ending")}${row(70, "Take A", 37, 33)}${row(124, "Take B", 23, 12)}${label(214, 151, "Narrower gaps = quicker beats", 13)}${label(214, 170, "Taller bars = stronger sounds", 13)}${svgEnd}`;
}

function scoreCard(title: string, first: string[], second: string[], dynamics: [string, string]): string {
  const notes = [...first, ...second];
  const cells = notes.map((note, i) => {
    const x = 20 + i * 46;
    return `<rect x="${x}" y="58" width="46" height="40" fill="#e7f0f7" stroke="#627d94"/>${label(x + 23, 82, note)}`;
  }).join("");
  return `${svgStart(408, 133)}${label(204, 22, title)}${label(112, 47, "Bar 1")}${label(296, 47, "Bar 2")}${cells}<path d="M204 53v49" stroke="#172d45" stroke-width="3"/>${label(112, 119, dynamics[0], 13)}${label(296, 119, dynamics[1], 13)}${svgEnd}`;
}

const RHYTHM_KEY = "Q = one quarter-note beat; E = two eighth notes sharing one beat; H = a half note held for two beats; R = a one-beat quarter rest.";
const TAKE_MODEL = "Two takes of the same tune use the same notes. In the opening, Take A has wider gaps between beats than Take B, with the same sound strength. At the ending, the gaps match but A's sounds are stronger than B's. The still map uses spacing for beat gaps and height for sound strength.";
const activities: Activity[] = [
  lesson("bars-model", "Mark a bar when the beat group ends", BARS, "instruction",
    `${RHYTHM_KEY} The band plays H E R Q E. Use 2/4: each bar has two quarter-note beats.`, [
      "Follow the six equally spaced beat positions. H fills beats 1 and 2, E and R fill beats 3 and 4, and Q and E fill beats 5 and 6. Put bars after each pair: H | E R | Q E. Keep the pulse through the rest.",
      "Count six beats with a finger. Put a divider after beats 2, 4 and 6. One held note or two short notes may occupy time differently; the beat boxes stay equal.",
      "Two beats per bar. Feel or trace 1–2 three times: H | E R | Q E. Keep counting through the quiet beat.",
      "Follow six evenly spaced slots. Watch where a divider lands after every pair. Keep the same slot width for the silent beat.",
      "Lay six equal spaces. Set a long tile across spaces 1–2, two bumps in space 3, a smooth tile in 4, a single bump in 5 and two in 6. Show the learner the three end dividers. Offer a replay with comfortable sound or in silence.",
    ], ["rhythm-model"]),
  lesson("bars-guided", "Check the halfway bar line", BARS, "guided_practice",
    `${RHYTHM_KEY} Read E H Q R E H. You are grouping the eight beats into 4/4, four quarter-note beats per bar. A final bar line is already in place.`, [
      "Count across the strip. After which note does the middle bar line belong?",
      "Trace one space at a time. Count the two spaces under each H. Stop at four and choose the note just before that boundary.",
      "Count four beats. Choose the note just before the divider.",
      "Track four equal spaces. Indicate which of the three notes ends in space four.",
      "Set eight equal spaces with tiles for E H Q R E H in that order. Let the learner trace or direct a marker through four spaces. Present the note choices in screen order and wait for a selection.",
    ], ["rhythm-guided"], { type: "multiple_choice", options: ["After the first H", "After Q", "After R"], correct: 1 }),
  draw("bars-draw", "Write the percussion parts in two meters", BARS,
    `${RHYTHM_KEY} Short part: H E R Q E H. Long part: E Q H R E H Q Q E R H E Q.`,
    "Copy the short part and mark four bars in 2/4. Copy the long part and mark four bars in 4/4. Write the beat total below each bar. If a bar line cuts a note or falls too early, revise it.",
    "Make two rows. Write 2/4 by the short part and 4/4 by the long part. Keep the notes in order and draw bars when each group reaches two or four beats, respectively. Mark the total in every bar.",
    rubric(
      ["pulse", "The beat totals include paired eighth notes, held notes, and rests.", "Most of the beat totals are missing or incorrect.", "Totals are correct in one part or are inconsistent between the two parts.", "All four totals are 2 in the short part and all four totals are 4 in the long part."],
      ["grouping", "Bar lines preserve the note order and never cut a note.", "The bars cannot be reconstructed from the marks.", "One part is fully correct or there is one misplaced line.", "The parts read H | E R | Q E | H and E Q H | R E H | Q Q E R | H E Q."],
    )),
  lesson("bars-independent", "Inspect the percussion copy", BARS, "independent_practice",
    `${RHYTHM_KEY} The strip reads R Q H E Q E R. In 4/4, each bar has four quarter-note beats.`, [
      "The middle line on a draft falls between the first Q and the H. Which edit gives four beats to each bar without changing the rhythm?",
      "Count each tile's beat spaces. Test the three edits against a four-space tray. Keep the printed rhythm.",
      "Need four beats per bar. Keep the notes and rest. Choose the edit that fits.",
      "Check the boundary with a marker. Choose a repair that does not change how long any sound lasts.",
      "Set eight spaces. Lay R Q H E Q E R across them. Set a movable divider after the first Q. Present the three edit cards in screen order and let the learner test each edit, returning to the same layout before each trial.",
    ], [], { type: "multiple_choice", options: ["Move bar after E", "Move bar after H", "Drop the rest"], correct: 1 }),
  lesson("bars-check", "Keep counting on the quiet beat", BARS, "formative_check",
    `${RHYTHM_KEY} The part is Q R H E R Q E. Use 4/4: four quarter-note beats per bar.`, [
      "A copyist put a bar after E because that made four symbols. Which note actually ends bar one?",
      "Track the first four beat spaces. Leave a space for R and use two for H. Choose the note before the true boundary.",
      "Count beats. Quiet R counts. Which note ends bar one?",
      "Place one marker per beat, even for the quiet tile. Choose what finishes in slot four.",
      "Present Q R H E R Q E in raised tiles. Let the learner track the first four spaces with a pointer or direct a marker. Scan the three choices in screen order without indicating the correct tile.",
    ], ["rhythm-check"], { type: "tap", options: ["E ends bar one", "R ends bar one", "H ends bar one"], correct: 2 }),
  lesson("bars-reteach", "Rebuild a bar with beat tiles", BARS, "reteach",
    `${RHYTHM_KEY} The strip is Q E R Q H E R, with eight beat spaces.`, [
      "Lay one equal space for every beat. E fits inside one space, even though it has two sounds. Touch the quiet R space without sounding it. The first four spaces read Q E R Q, so place the middle line after the second Q. The last four spaces hold H E R.",
      "Use four spaces for each tray. Fill the first with Q E R Q. Slide a divider into place, then fit H E R into the second tray.",
      "Fill four spaces: Q E R Q. Put a line. Fill four more: H E R.",
      "Compare one space with two short bumps and two spaces under one long tile. Show the divider where the first four spaces end.",
      "Make two trays of four equally spaced places, or use a flat mat with raised borders. Give a smooth rest tile its own place. Place Q E R Q in tray one and H E R in tray two at the learner's pace; let them indicate the divider between trays.",
    ]),
  lesson("bars-transfer", "Relabel an eight-beat theater cue", BARS, "transfer",
    `${RHYTHM_KEY} A theater cue was copied as four bars of 2/4: E Q | H | Q R | E Q. A director needs two 4/4 bars without changing sound order or durations.`, [
      "Where should the single internal divider go in the new part?",
      "Cover the old bar lines. Mark every group of four beats on a blank row. Then choose the tile immediately before the new middle line.",
      "Same sounds. Four beats per bar. Pick where the middle line goes.",
      "Track four beat spaces. Indicate the note that the new divider follows.",
      "Arrange the given tiles in four trays of two. Join the trays into an eight-space row without rearranging the tiles. Let the learner direct a divider to the center and select the matching card in screen order.",
    ], [], { type: "multiple_choice", options: ["After the rest", "After the half note", "After the first Q"], correct: 1 }),
  lesson("bars-summative", "Approve a drum part for rehearsal", BARS, "summative",
    `${RHYTHM_KEY} The drum part is Q R E Q H R E. It must have two 4/4 bars, four quarter-note beats in each. Leave all notes and rests in the original order.`, [
      "Select the copy with the correct middle line. The vertical line in each choice shows the divider.",
      "Trace the eight positions without changing the order. Check the two beat totals and then compare the sounds and rests with the original.",
      "Two bars. Four beats each. Choose the line that fits.",
      "Check each card with four-slot rows. Select the card that preserves the rhythm and fills both rows.",
      "Prepare the three tactile choices in screen order as written: an early divider, a middle divider with the last two tiles swapped, and a middle divider with the given order. Keep the rest a smooth one-space tile. Let the learner test the count and compare the sequence before choosing.",
    ], [], { type: "multiple_choice", options: ["Q R E | Q H R E", "Q R E Q | H E R", "Q R E Q | H R E"], correct: 2, rubric: rubric(
      ["boundary", "The divider follows the second Q, after four counted beats.", "No divider is identified.", "A divider is indicated, but it is early or late.", "The choice places the divider immediately after the second Q."],
      ["rhythm-fidelity", "The copy preserves every note and rest in the given order.", "No sequence is identified.", "All events remain but the rest and paired eighth notes at the ending are reversed.", "The sequence of notes and rests matches the given rhythm from beginning to end."],
    ) }),

  lesson("takes-model", "Hear or trace what a performer changes", COMPARE, "instruction",
    TAKE_MODEL, [
      "Tempo means how quickly the beats pass. Dynamics are how strong or soft the sounds are. The wider opening gaps make A slower there. The taller ending bars make A louder there. A slower start might feel unhurried; the stronger ending can draw attention to the finish. The tune itself is the same.",
      "Compare spacing at the opening first. A is slower there. Then compare height at the ending. A is stronger there. Point to the evidence for each statement.",
      "At the start: wider gaps, slower A. At the end: taller bars, stronger A. Trace each place.",
      "Scan the opening rows side by side, then the ending rows. Indicate the two places where the performance changes and trace the feature that changes at each.",
      "Place two rows of four posts for each passage. For the opening vary only spacing; for the ending vary only post height. Demonstrate the opening at two comfortable pulse speeds and the ending at two comfortable strengths if sound is welcome; the still rows carry the same evidence.",
    ], ["takes-map"]),
  lesson("takes-guided", "Match the observation to its place", COMPARE, "guided_practice",
    TAKE_MODEL, [
      "Which note to a performer names the opening difference and a possible effect?",
      "Compare opening gaps only. What might those different beat speeds do to the feel of the opening?",
      "Opening only. Check beat gaps. Pick what fits.",
      "Trace A's opening gaps and B's opening gaps. Match that evidence with a description in the choice row.",
      "Recreate only the opening with two sets of equally tall posts. Set A wider apart than B. Pair the options in screen order with a wide-gap trace, a height comparison, and a pitch contour, respectively. Let the learner choose what the opening evidence supports.",
    ], ["takes-map"], { type: "multiple_choice", options: ["A slower, unhurried", "A louder, bolder", "A higher in pitch"], correct: 0 }),
  draw("takes-draw", "Annotate two takes for a performer", COMPARE,
    "Two takes play the same notes C D E G in the opening and G E D C at the ending. Each note lasts one beat. The opening sounds are equally strong; A has one-second beat gaps, B has half-second gaps. The endings have equal beat gaps; A ends soft and B ends strong.",
    "Draw a two-part comparison map. Mark where tempo differs and where dynamics differ. For each, mark which take is faster or stronger, and add a possible expressive effect. Connect each effect to the moment that supports it.",
    "Make one box labeled Opening and one labeled Ending. In each, show the changed feature with bars, beat spacing, or words. Mark the take that is faster or stronger at that point. Add an arrow or short phrase linking each change to a possible effect.",
    rubric(
      ["localization", "Identifies which take differs, where, and on which musical feature.", "Neither difference is accurately located.", "One difference is correctly located or the take labels are incomplete.", "B is faster in the opening, and B is stronger at the ending; the map identifies tempo and dynamics separately."],
      ["effect", "Links each changed feature to a plausible expressive effect.", "No effect is linked to a source feature.", "One plausible effect is anchored to a source feature.", "Two plausible effects are anchored separately, for example a more urgent opening and a more emphatic ending."],
    )),
  lesson("takes-independent", "Read rehearsal notes about two takes", COMPARE, "independent_practice",
    "Two takes use the same notes. In the opening, A has half-second gaps between beats and B has one-second gaps; the strengths match. The ending gaps match, but A plays the ending softly and B plays it strongly.", [
      "Which rehearsal note correctly identifies both differences?",
      "Compare the beat gaps first. Then compare the sound strengths at the finish. Check both claims on each answer card before selecting.",
      "Opening: gaps. Ending: strength. Pick the card with both right.",
      "Track two things separately: the beat spacing at the opening and the bar height at the ending. Choose the card that matches both.",
      "Build two opening rows with equal-height posts and A's gaps half as wide as B's. For the ending use equal gaps but make B's posts taller. Translate the three choices into tactile cues in screen order and wait for a selection.",
    ], [], { type: "multiple_choice", options: ["A slower; B softer", "A faster; B louder", "Same pace; A louder"], correct: 1 }),
  lesson("takes-check", "Check a claim about a bolder ending", COMPARE, "formative_check",
    "In a performance, four ending beats stay evenly spaced at the same speed as the opening. The ending sounds are stronger than the opening sounds. The instrument stays the same.", [
      "What changed at the ending?",
      "Check the distance between beats. Then check how strong the sounds are. Select the feature that changes.",
      "Gaps stay. Strength changes. Pick the music term.",
      "Compare the gap and the height of the start and end rows. Select the label for the changed feature.",
      "Lay four low posts at even gaps for the opening and four taller posts at the same gaps for the ending. Present choices as gap, height and instrument cues in screen order. Let the learner signal the cue that matches the change.",
    ], [], { type: "tap", options: ["Tempo changed", "Dynamics changed", "Instrument changed"], correct: 1 }),
  lesson("takes-reteach", "Change spacing, then change height", COMPARE, "reteach",
    "Use four event markers per row. Across Rows 1 and 2, all posts have equal height, but Row 2 has narrower gaps. Across Rows 2 and 3, the gaps match but Row 3 has taller posts.", [
      "Trace Rows 1 and 2. Same strength, faster pulse in Row 2. Now trace Rows 2 and 3. Same speed, stronger sound in Row 3. Move one kind of feature at a time to model each difference.",
      "Hide Row 3. Compare gaps in Rows 1 and 2. Then hide Row 1. Compare height in Rows 2 and 3. Name each change separately.",
      "Closer gaps: faster. Taller posts: stronger. Trace each change once.",
      "Show the first pair of rows and let the learner track the gaps. Show the second pair and let the learner compare heights. Keep the unchanging feature still.",
      "Give the learner time to trace the two equal-height rows, then the two equal-spacing rows. Keep the post shape fixed. Invite them to direct which row to replay or trace again. Use sound only if the learner opts in.",
    ]),
  lesson("takes-transfer", "Compare two sound cues for a play", COMPARE, "transfer",
    "The same four-pulse cue introduces a character in two performances. Both cues use the same notes and spacing. Version A starts and stays soft. Version B starts soft but ends with much stronger sounds.", [
      "Which note would help a director decide which version gives the entrance a more emphatic finish?",
      "Locate the strongest difference. The director will keep the same pulse. Select the note that distinguishes the versions at the finish.",
      "Same speed. Which note points to the stronger finish?",
      "Trace the first and last beats in each version. Choose the note that names the feature and points to its location.",
      "Build both cue rows at identical gaps. Leave A low throughout. Make B's final posts taller. Let the learner trace the ends before scanning all choices in screen order.",
    ], [], { type: "multiple_choice", options: ["A speeds up at end", "A starts louder", "B grows louder"], correct: 2 }),
  lesson("takes-summative", "Mark the two differences in a puppet cue", COMPARE, "summative",
    "Two performers use the same tune. Opening: both start softly, but A plays at 120 beats per minute and B at 80. Ending: both use 80 beats per minute, but B plays stronger than A. The director is looking for an urgent entrance and an emphatic finish.", [
      "Which note correctly marks the location and effect of both changes? The first part of each choice describes the opening; the second part describes the ending.",
      "Compare opening speeds, then ending strengths. Each answer card puts opening first and ending second; check both halves.",
      "Opening first: quicker. Ending second: stronger. Pick both takes.",
      "Compare the opening rows for beat spacing and the ending rows for strength. Select a card with the right order: opening, then ending.",
      "Make opening posts for A closer together than B's at equal height. Make the ending gaps identical and B's posts taller. Present each card as two ordered parts, the quicker opening then the stronger ending, in screen order.",
    ], [], { type: "multiple_choice", options: ["B urgent; A bold", "A urgent; B bold", "A urgent; A bold"], correct: 1, rubric: rubric(
      ["opening", "The chosen note links A's quicker opening to an urgent effect.", "No opening comparison is indicated.", "An urgent opening is indicated but assigned to B.", "A's faster opening is identified as the possible source of urgency."],
      ["ending", "The chosen note links B's stronger ending to a bolder finish.", "No ending comparison is indicated.", "A bolder ending is indicated but assigned to A.", "B's stronger finish is identified as the possible source of emphasis."],
    ) }),

  lesson("revise-model", "Keep a first draft beside the revision", REVISE, "instruction",
    "In an original two-bar tune, each pitch lasts one beat. Bar 1 is C D E G. Bar 2 is A G E C. The first draft is strong in both bars. The composer wants a clear arrival at Bar 2. A peer suggests starting softly and keeping Bar 2 strong.", [
      "Compare the two cards. The first draft stays as written. The revision marks p (soft) in Bar 1 and f (strong) in Bar 2, with the notes and pulse unchanged. Starting softly gives the arrival a contrast. Point to the new mark and the peer suggestion it follows.",
      "Read the first draft. Now check the separate revision. In Bar 1, p means soft; in Bar 2, f means strong. Keep both versions to show what you changed and why.",
      "Draft: strong, strong. Revision: soft, strong. Same notes. Trace where the change starts.",
      "Trace the first bar of each version. A changed dynamic mark changes the sound strength, while the pitch boxes and beat slots stay the same.",
      "Use two two-bar strips of four evenly spaced notes per bar. Give the draft tall strength markers on both bars; put a low marker on the revision's first bar and a tall marker on its second. Let the learner compare the two strips before pointing or signaling to replay or trace them.",
    ], ["draft-score", "revision-score"]),
  lesson("revise-guided", "Choose the edit that follows the feedback", REVISE, "guided_practice",
    "A two-bar welcome tune uses C E G E | D F A F, one beat per note, played strongly throughout. The composer wants Bar 2 to feel like an echo. A peer says: Try making Bar 2 soft; keep Bar 1 strong, and keep the notes and pulse.", [
      "Which revision follows the feedback and supports the echo?",
      "Keep the draft visible. Find the bar the peer named. Check whether each proposed edit keeps the rest of the tune.",
      "Need a soft echo in Bar 2. Pick the edit that leaves the rest.",
      "Hold the pitches and pulse in view. Select the edit to the sound strength at the requested bar.",
      "Set up the two strong bars as two rows of note tiles. Present the options in screen order: spacing change at the end, soft second bar, then soft first bar. Let the learner compare each edit with the peer's goal and confirm a choice.",
    ], [], { type: "multiple_choice", options: ["Slow down Bar 2", "Soften Bar 2", "Soften Bar 1"], correct: 1 }),
  draw("revise-draw", "Make a documented change to your score", REVISE,
    "A short tune for a shadow play has C E G E | D E G C, one beat per note. The draft plays at medium strength throughout. The goal is to make the final two notes stand out. One peer suggests making the last two notes stronger than the rest. Another suggests slowing the whole piece but keeping all notes equally strong. The pulse must stay the same. You can use soft, medium, and strong marks in your new copy.",
    "Keep the draft and draw a revised copy. Identify the feedback you used and mark where the sound strength changes. Add an arrow or note that links this change to the goal. Compare the two scores by tracing them, or try them with comfortable sound if available.",
    "Make one row for the draft and one for the revision. Copy eight note boxes in each. Show the strength above each group. Mark the peer suggestion you used. Add an arrow or label connecting the changed sound strength to the final two notes.",
    rubric(
      ["adopted-change", "The two copies preserve the notes and pulse and show the specific change from the usable peer suggestion.", "No comparison between versions is possible.", "A change is shown, but the draft is missing or the pitch, pulse, or dynamic placement is incorrect.", "Both scores preserve pitch and pulse. The draft is all medium; in the revision the last two notes are stronger than the preceding notes."],
      ["intent", "Identifies the peer suggestion and links the revision to the intended finish.", "Neither the suggestion nor the purpose is identified.", "The suggestion or the finish is identified without a link between them.", "The sound-strength suggestion is marked and the contrast is connected to making the final two notes stand out."],
    )),
  lesson("revise-independent", "Track exactly what changed", REVISE, "independent_practice",
    "An original tune plays D F G A | A G F D, one beat per note. The first draft is soft in both bars. A peer says: Start Bar 1 strong so the soft Bar 2 feels like a reply. Keep the notes and pulse. S means soft and L means stronger. In each record, the first letter is Bar 1 and the second is Bar 2.", [
      "Which pair of records preserves the draft and shows the intended revision? In each pair, the first record is the draft and the second is the revision.",
      "Compare draft and revision in each choice. Make sure the draft is kept. Then check both bars of the new copy against the peer suggestion.",
      "First copy stays. Second copy changes. Pick the right pair.",
      "Compare one draft bar at a time with the new copy. Choose the record pair that preserves the original and shows the requested sound contrast.",
      "For each option lay two copies of the two-bar strip, with a low or tall marker per bar. Set up the pairs in displayed order. The notes and pulse stay the same in all choices. Read each pair as draft then revision and await an intentional response.",
    ], [], { type: "multiple_choice", options: ["SS to SL", "LL to LS", "SS to LS"], correct: 2 }),
  lesson("revise-check", "Keep the revision tied to its goal", REVISE, "formative_check",
    "In a two-bar tune, both bars were originally soft. The goal is a more noticeable finish. A peer recommends keeping the first bar soft and playing the second bar strongly. The revision instead plays the first bar strongly and the second softly. The notes and pulse are unchanged.", [
      "Which review comment identifies why the revision does not follow the suggestion?",
      "Compare the suggestion with the new strength in each bar. Ignore notes and pulse, which already match. Choose the mismatch.",
      "Check Bar 2. Which comment matches what went wrong?",
      "Use one marker for each bar's strength. Compare the target markers to the revised markers and select the comment that fits.",
      "Give the learner a pair of low-then-tall markers for the suggestion and tall-then-low for the revision. The pitches and beat spaces match. Read the three comments in screen order while keeping both strips available to check.",
    ], [], { type: "tap", options: ["Bar 2 stays soft", "Beat spacing shifted", "The notes changed"], correct: 0 }),
  lesson("revise-reteach", "Line up draft, feedback, and result", REVISE, "reteach",
    "A draft has two strong bars. The composer wants the ending to feel like it is receding. A peer suggests softening only Bar 2. The notes and pulse should stay the same.", [
      "Put the original on the left. Copy it on the right, then replace just the strong mark over Bar 2 with a soft mark. Trace the two Bar 2 marks and connect the softer ending to the sense of moving away.",
      "Use two strips. Leave the draft alone. Change just the right-hand strip's second bar. Mark the comparison with an arrow.",
      "Keep strong, strong. Copy it. Change the copy to strong, soft. Point to the quieter finish.",
      "Track equal pitches and spaces on each strip. Point out the changed strength marker on the second strip. Trace the arrow to the receding finish cue.",
      "Use two parallel rows with a low or tall strength marker over each bar. Keep both tall markers on the draft row. Demonstrate changing only the last marker in the revision row and invite the learner to locate that change and link it to the quiet exit.",
    ]),
  lesson("revise-transfer", "Use a sound editor's feedback", REVISE, "transfer",
    "A two-bar sound cue accompanies an on-screen sign. Bar 1 is D E G E, and Bar 2 is A G F D. All notes last one beat. The draft is strong in both bars. The sign appears at the start of Bar 2. The editor wants the cue to leave more room for the sign. They suggest softening only the first two beats of Bar 2. Keep the notes and pulse.", [
      "Which change puts the feedback at the sign's entrance?",
      "Locate the first two beats after the divider. Compare the proposed changes against that place and the sound strength requested.",
      "Sign starts Bar 2. Check the beat positions in the answer cards. Pick the edit that fits.",
      "Track Bar 2's four slots. Choose the card that changes strength in the requested slots without moving any note.",
      "Lay two four-space rows, tall markers on all beats. Put a separate sign marker at the first slot of Bar 2. Use removable low markers for the edits. Test each choice in screen order on a copy, resetting it before the next choice.",
    ], [], { type: "multiple_choice", options: ["Soften Bar 2, 3–4", "Soften Bar 1, 1–2", "Soften Bar 2, 1–2"], correct: 2 }),
  lesson("revise-summative", "Approve a record of the revised bridge cue", REVISE, "summative",
    "A bridge cue uses E G A G | E F E D, one beat per note. The draft plays softly in both bars. The composer wants Bar 2 to stand out as the scene changes. A peer suggests strengthening only Bar 2, with no change to the notes or the pulse. In the choices S means soft and L means stronger. A pair shows Bar 1 then Bar 2.", [
      "Choose the record that preserves the draft and shows the adopted edit. Each choice lists draft first, then revision.",
      "Check the draft pair first. Then check where the new copy grows stronger. Every card keeps the pitches and pulse.",
      "Draft first, revision second. Find the card that keeps the original and changes only the arrival.",
      "Compare the two draft marks and then the two revision marks. Choose the record where the only change is the right one for the scene.",
      "For each option place one pair of markers for the draft and one for the revision; use low for S and tall for L. Keep the pitch tiles and beat spaces fixed. Present the three records in screen order and wait for the learner to choose.",
    ], [], { type: "multiple_choice", options: ["SS to LS", "SL to SL", "SS to SL"], correct: 2, rubric: rubric(
      ["draft", "The saved draft records two soft bars.", "No draft is identified.", "The chosen draft preserves a soft Bar 1 but changes Bar 2.", "The chosen record preserves SS as the original."],
      ["revision", "The selected revision strengthens Bar 2 only to mark the scene change.", "No usable revision is identified.", "The revision changes the sound strength but places the emphasis in Bar 1.", "The selected revision is SL, keeping Bar 1 soft and strengthening the scene change at Bar 2."],
    ) }),
];

const draft: Omit<ContentPack, "review"> = {
  id: "music-3-5-fall-2026",
  title: "Music · Grades 3–5 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "music",
  gradeBand: "3",
  skillGraphRefs: ["k12w2-music-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: DATE,
  defaultAdaptations: { forceSubtitles: true, reducedMotion: true, extraThinkingTimeMs: 7000 },
  levelAdaptations: {
    STANDARD: {
      description: "Trace beat groups, annotate performance choices, and record changes to a musical draft. Every listening comparison has a still or tactile representation with the same source information.",
      supports: ["self-paced rhythm strips and comparative listening maps", "optional facilitator performance with no autoplay"], responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Compare one beat group, performance feature, or draft change at a time. Complete original marks on a blank organizer while the givens stay in view.",
      supports: ["empty four-beat frames", "separate draft and revision strips"], responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Follow short cues with beat or sound-strength markers, then point to or select the matching response without having to explain it aloud.",
      supports: ["short cues with the source retained", "sound-free visual or tactile source"], responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "Compare positions with a pointer, a switch, or directed partner scanning. The sound-strength and timing evidence is available without hearing a clip or speaking.",
      supports: ["fixed order for partner scanning", "static rows for note, gap, and strength comparisons"], responseModes: ["selection", "pointing", "eye_gaze"],
    },
    PRE_SYMBOLIC: {
      description: "Use facilitator-led comparisons with equal beat spaces, whole-piece raised tiles, and large markers. A chosen card carries recognition evidence only.",
      supports: ["large tactile tiles and dividers with no small parts", "the learner's established intentional signal with an unhurried scan"], responseModes: ["selection", "pointing", "eye_gaze"],
    },
  },
  assets: [
    { id: "rhythm-check", kind: "inline_svg", src: rhythmCard("Where does the middle line go?", ["Q", "R", "H", "E", "R", "Q", "E"], [8]), alt: "Eight evenly spaced beats with only a final line. Q on beat 1, R on beat 2, H spanning 3–4, E on 5, R on 6, Q on 7, E on 8." },
    { id: "rhythm-model", kind: "inline_svg", src: rhythmCard("Six beats in 2/4", ["H", "E", "R", "Q", "E"], [2, 4, 6]), alt: "Six equal beat boxes. H spans beats 1–2, E is on beat 3, R is on 4, Q is on 5, and E is on 6. Dividers follow beats 2, 4, and 6." },
    { id: "rhythm-guided", kind: "inline_svg", src: rhythmCard("Eight beats in 4/4", ["E", "H", "Q", "R", "E", "H"], [8]), alt: "Eight equal beat boxes with only the final bar line. E takes one box, H takes two, Q takes one, R takes one, E takes one, then H takes two. The middle line is blank." },
    { id: "takes-map", kind: "inline_svg", src: comparisonCard(), alt: "Two rows show the same tune as Take A and Take B. At the opening, A has wider gaps between posts at the same height as B. At the ending, both have the same gaps, but A's posts are taller." },
    { id: "draft-score", kind: "inline_svg", src: scoreCard("First draft", ["C", "D", "E", "G"], ["A", "G", "E", "C"], ["f (strong)", "f (strong)"]), alt: "Two bars with four one-beat pitch boxes each. Bar 1 is C D E G, marked f (strong). Bar 2 is A G E C, also marked f (strong)." },
    { id: "revision-score", kind: "inline_svg", src: scoreCard("Revised copy", ["C", "D", "E", "G"], ["A", "G", "E", "C"], ["p (soft)", "f (strong)"]), alt: "The same two bars as the draft. Bar 1 is C D E G, now marked p (soft). Bar 2 is A G E C, still marked f (strong)." },
  ],
  activities,
};

export const music35Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [BARS, COMPARE, REVISE],
  releaseNotes: "Grades 3–5 lessons on bar lines, performance comparisons, and composition revision. Original AI-authored candidate for curriculum owner review; no human review is represented by this seal.",
});

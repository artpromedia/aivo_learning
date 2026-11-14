/**
 * Math, PreK — Fall 2026 (K12-5 PreK repair, Nova).
 *
 * The first content pack labelled PRE_K for Nova. Until now a PreK learner
 * resolved the kindergarten packs through band-group fallback and the
 * ledger counted that as PreK coverage. This pack teaches three
 * counting-and-cardinality skills from the PreK repair graph
 * (`k12w5-prek-math`, draft, early-childhood review pending) through one
 * play routine, the Toy Picnic: three toy animals, three cups, dot cards
 * and a tray of snacks.
 *
 *   1. aivo.math.prek.subitize-to-three — see 1, 2 or 3 at a glance and
 *      show the amount on fingers, a dot card or AAC without counting;
 *   2. aivo.math.prek.give-one-each — give each animal exactly one cup,
 *      none left over (one-to-one correspondence);
 *   3. aivo.math.prek.count-three-by-touch — touch each object once while
 *      the count is said, signed or played, and stop at the last one.
 *
 * How PreK evidence works here. Every learner-facing prompt is read aloud
 * by an adult and paired with real objects; the screen mirrors the table.
 * Checks are OBSERVATIONS recorded against the PreK observation ladder
 * (`PREK_OBSERVATION_LEVELS` in @aivo/skill-graphs): the summative and
 * formative rubrics carry the four states — independent, prompted,
 * partner-assisted, not observed — with unique scores, and only
 * `independent` is a demonstrated skill. "Not observed" (no engagement,
 * declined, no opportunity) is never scored as failure and never counted
 * as evidence. Nothing is timed; a flash card is shown for about two
 * seconds only so the amount is seen rather than counted, and the learner
 * can ask for it again.
 *
 * The pack opens with a short orientation probe (what the learner already
 * shows in play) so the first lesson checks only what is needed to begin.
 *
 * Levels: Nova serves STANDARD, SUPPORTED, LOW_VERBAL and NON_VERBAL;
 * PRE_SYMBOLIC variants are authored as the floor requires and describe the
 * facilitator-mediated real-object routine, which is the primary PreK form
 * anyway. Provenance: AI-authored on a draft graph; the seal below is
 * self-asserted and the curriculum owner's approval of the PR is the
 * review of record, with early-childhood specialist review still pending.
 */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, Rubric } from "../types.js";
import { PREK_ORIENTATION_TAG } from "./prek-shared.js";

const subitize = "aivo.math.prek.subitize-to-three";
const oneEach = "aivo.math.prek.give-one-each";
const touchCount = "aivo.math.prek.count-three-by-touch";
const date = "2026-11-08T00:00:00Z";

function dotCard(id: string, dots: number): Asset {
  const positions: Record<number, Array<[number, number]>> = {
    1: [[40, 40]],
    2: [[26, 40], [54, 40]],
    3: [[22, 52], [40, 26], [58, 52]],
  };
  const circles = positions[dots]!.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="9" fill="#1f3a68"/>`).join("");
  return {
    id,
    kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect x="2" y="2" width="76" height="76" rx="10" fill="#fff" stroke="#365846" stroke-width="3"/>${circles}</svg>`,
    alt: `A white card with ${dots === 1 ? "one large blue dot" : dots === 2 ? "two large blue dots side by side" : "three large blue dots in a triangle"}.`,
  };
}

const ANIMALS_ROW_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 110"><rect width="300" height="110" fill="#fff"/><g stroke="#333" stroke-width="2"><ellipse cx="50" cy="60" rx="34" ry="26" fill="#c98b4a"/><circle cx="50" cy="32" r="16" fill="#c98b4a"/><circle cx="44" cy="30" r="2.5" fill="#222"/><circle cx="56" cy="30" r="2.5" fill="#222"/><ellipse cx="150" cy="60" rx="34" ry="26" fill="#8fa3bf"/><circle cx="150" cy="32" r="16" fill="#8fa3bf"/><circle cx="144" cy="30" r="2.5" fill="#222"/><circle cx="156" cy="30" r="2.5" fill="#222"/><ellipse cx="250" cy="60" rx="34" ry="26" fill="#d9a441"/><circle cx="250" cy="32" r="16" fill="#d9a441"/><circle cx="244" cy="30" r="2.5" fill="#222"/><circle cx="256" cy="30" r="2.5" fill="#222"/></g><g font-family="sans-serif" font-size="11" text-anchor="middle" fill="#222"><text x="50" y="102">Bear</text><text x="150" y="102">Rabbit</text><text x="250" y="102">Duck</text></g></svg>`;

const CUPS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 90"><rect width="300" height="90" fill="#fff"/><g fill="#e56b6f" stroke="#7a2e30" stroke-width="2"><path d="M22 20 h56 l-8 54 h-40 z"/><path d="M122 20 h56 l-8 54 h-40 z"/><path d="M222 20 h56 l-8 54 h-40 z"/></g></svg>`;

const TWO_TRAYS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120"><rect width="320" height="120" fill="#fff"/><rect x="10" y="20" width="140" height="80" rx="10" fill="#f3efe4" stroke="#8a7a4a" stroke-width="3"/><rect x="170" y="20" width="140" height="80" rx="10" fill="#f3efe4" stroke="#8a7a4a" stroke-width="3"/><g fill="#d9534f"><circle cx="40" cy="45" r="11"/><circle cx="80" cy="45" r="11"/><circle cx="120" cy="45" r="11"/><circle cx="60" cy="78" r="11"/></g><g fill="#d9534f"><circle cx="240" cy="60" r="11"/></g></svg>`;

const PICNIC_SET_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 140"><rect width="300" height="140" fill="#fff"/><rect x="10" y="90" width="280" height="40" rx="8" fill="#bfe3c0" stroke="#3a7a3c" stroke-width="2"/><g stroke="#333" stroke-width="2"><circle cx="60" cy="40" r="16" fill="#c98b4a"/><circle cx="150" cy="40" r="16" fill="#8fa3bf"/><circle cx="240" cy="40" r="16" fill="#d9a441"/></g><g fill="#e56b6f" stroke="#7a2e30" stroke-width="2"><path d="M44 70 h32 l-5 28 h-22 z"/><path d="M134 70 h32 l-5 28 h-22 z"/><path d="M224 70 h32 l-5 28 h-22 z"/></g></svg>`;

const assets: Asset[] = [
  dotCard("dots-1", 1),
  dotCard("dots-2", 2),
  dotCard("dots-3", 3),
  { id: "animals-row", kind: "inline_svg", src: ANIMALS_ROW_SVG, alt: "Three toy animals in a row: a brown bear, a grey rabbit and a yellow duck." },
  { id: "cups-row", kind: "inline_svg", src: CUPS_SVG, alt: "Three red paper cups in a row." },
  { id: "two-trays", kind: "inline_svg", src: TWO_TRAYS_SVG, alt: "Two snack trays: the left tray has four red berries, the right tray has one red berry." },
  { id: "picnic-set", kind: "inline_svg", src: PICNIC_SET_SVG, alt: "A picnic blanket with the bear, rabbit and duck each sitting behind one red cup." },
];

/** Shared rubric criterion: the PreK observation ladder, highest score first. */
function observationCriterion(what: string, independentCue: string, promptedCue: string): Rubric["criteria"][number] {
  return {
    id: "observation",
    description: `How the learner ${what}. Only Independent counts as the skill demonstrated.`,
    levels: [
      { score: 3, label: "Independent", descriptor: `${independentCue} with no added gesture, model, word or physical help.` },
      { score: 2, label: "Prompted", descriptor: `${promptedCue}` },
      { score: 1, label: "Partner-assisted", descriptor: "Completed with hand-under-hand guidance or with a partner carrying part of the action." },
      { score: 0, label: "Not observed", descriptor: "No opportunity, no engagement, or the learner declined. Recorded as a state, never as failure." },
    ],
  };
}

function accuracyCriterion(id: string, description: string, emerging: string, developing: string, secure: string): Rubric["criteria"][number] {
  return {
    id,
    description,
    levels: [
      { score: 0, label: "Not yet", descriptor: emerging },
      { score: 1, label: "Partly", descriptor: developing },
      { score: 2, label: "Yes", descriptor: secure },
    ],
  };
}

type Cues = [supported: string, lowVerbal: string, nonVerbal: string, preSymbolic: string];
type Level = NonNullable<NonNullable<Activity["adaptations"]>["functioningLevels"]>[number];
const ALL_LEVELS: readonly Level[] = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"];

function play(activity: Activity, cues: Cues, levels: readonly Level[] = ALL_LEVELS): Activity {
  const [supported, lowVerbal, nonVerbal, preSymbolic] = cues;
  const mode = activity.type === "drag_drop" || activity.type === "match" ? "manipulation" : "pointing";
  const declared = [...levels];
  const variants: NonNullable<NonNullable<Activity["adaptations"]>["variants"]> = {};
  if (declared.includes("SUPPORTED")) variants.SUPPORTED = { prompt: supported, responseMode: mode, supports: ["adult reads the prompt and waits", "one object or card at a time"] };
  if (declared.includes("LOW_VERBAL")) variants.LOW_VERBAL = { prompt: lowVerbal, responseMode: mode, supports: ["pointing or one word is a complete answer", "adult names the choices before the child answers"] };
  if (declared.includes("NON_VERBAL")) variants.NON_VERBAL = { prompt: nonVerbal, responseMode: mode, supports: ["eye gaze, reaching and AAC count as pointing", "choices stay in fixed positions"] };
  if (declared.includes("PRE_SYMBOLIC")) variants.PRE_SYMBOLIC = { prompt: `Facilitator: ${preSymbolic}`, responseMode: "manipulation", supports: ["real toy animals, cups and counters on the table, screen mirrors them", "record the observation level before any modeling; a pass is always available"] };
  return {
    ...activity,
    tags: activity.tags ?? ["context:toy-picnic"],
    adaptations: { functioningLevels: declared, variants },
  };
}

function choices(labels: readonly string[], correctIndex: number): Activity["choices"] {
  return labels.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === correctIndex }));
}

const draft: Omit<ContentPack, "review"> = {
  id: "math-prek-fall-2026",
  title: "Math · PreK · Fall 2026",
  version: "1.0.1",
  schemaVersion: 1,
  subject: "math",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-math"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: date,
  defaultAdaptations: { maxOnScreenChoices: 3, extraThinkingTimeMs: 12000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: {
    STANDARD: {
      description:
        "An adult reads every prompt aloud at the picnic table while the screen mirrors the real animals, cups and dot cards; the child answers by pointing, tapping, holding up fingers, placing cups or saying a number. Evidence is recorded on the observation ladder, and only an independent response counts as the skill shown.",
      supports: ["adult-read prompts with real objects beside the screen", "dot cards and finger-showing accepted in place of spoken numbers"],
      responseModes: ["pointing", "selection", "manipulation", "verbal", "gesture"],
    },
    SUPPORTED: {
      description:
        "One object or card at a time, with the adult modeling once before each new kind of task and then waiting; choices never exceed three and a request to see the card again is always granted.",
      supports: ["model-then-wait on every new task type", "one card or object at a time with unlimited repeats"],
      responseModes: ["pointing", "selection", "manipulation", "gesture"],
    },
    LOW_VERBAL: {
      description:
        "Pointing, holding up fingers or one word (a number, 'more', 'same') is a complete answer; the adult names the choices before the child responds and never asks for a sentence.",
      supports: ["single-word or finger answers", "adult names each choice first"],
      responseModes: ["pointing", "single_word", "selection", "manipulation"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable by pointing, eye gaze, reaching, placing an object or pressing a number on AAC; nothing requires speech, and the choices stay in fixed places on the table and the screen.",
      supports: ["eye gaze and reaching recorded as pointing", "AAC number buttons 1, 2, 3 and 'again'"],
      responseModes: ["pointing", "eye_gaze", "manipulation", "aac_symbol", "selection"],
    },
    PRE_SYMBOLIC: {
      description:
        "A facilitator runs the picnic with real, mouth-safe objects (large wooden animals, paper cups, foam counters too big to swallow) and the screen only mirrors the table. The learner's reach, gaze, hand-over or placement is the response; the facilitator records independent, prompted, partner-assisted or not observed before offering any help, and a pass is always available.",
      supports: ["large mouth-safe animals, cups and counters laid out before each prompt", "observation level recorded before modeling; pass card in reach"],
      responseModes: ["manipulation", "gesture", "eye_gaze"],
    },
  },
  assets,
  activities: [
    // ── Orientation: what the picnic is, and what we are watching for ──
    play({
      id: "math-prek-orient", title: "Welcome to the toy picnic",
      skillId: subitize, type: "narration", phase: "instruction", difficulty: "intro",
      tags: [PREK_ORIENTATION_TAG, "context:toy-picnic"],
      assetRefs: ["picnic-set"],
      prompt: "Bear, Rabbit and Duck are having a picnic. We will look at dot cards, give out cups and count snacks. Adult: this first lesson only checks what the child already shows in play. Watch for three things today: does the child show a small amount without counting, give one cup to each animal, and touch things one at a time while counting? Record what you see as independent, prompted, partner-assisted or not observed. Not observed is a fact about today, not about the child.",
    }, [
      "Adult: say 'Picnic time with Bear, Rabbit and Duck.' Show the three animals and the three cups. Today we only watch what the child already does.",
      "Adult: 'Bear, Rabbit, Duck. Picnic!' Show the animals.",
      "Adult: place the three animals in front of the child and let them look or reach. Nothing to answer yet.",
      "Set out the three large animals and three cups on the mat. Say the animals' names slowly and let the learner explore them. Record engagement as observed or not observed; nothing else is recorded here.",
    ]),

    // ── Skill 1 · see 1, 2, 3 at a glance ──
    play({
      id: "math-prek-subitize-instruction", title: "See how many, quick as a wink",
      skillId: subitize, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["dots-2", "dots-3"],
      prompt: "Adult: hold up the two-dot card for about two seconds, then turn it over and say 'Two! I saw two without counting.' Hold up two fingers. Do it again with the three-dot card: 'Three! I just saw it.' Hold up three fingers. Tell the child: 'Your eyes can see little amounts all at once. You can show me with fingers, with a dot card, or with your number buttons.'",
    }, [
      "Adult: show the two-dot card briefly, flip it, hold up two fingers and say 'two'. Then the three-dot card. Say 'you can show me with fingers or a card'.",
      "Adult: flash the card. Say the number. Show fingers. 'Two.' 'Three.'",
      "Adult: flash the card, then hold up fingers and point to the matching dot card on the table. No words needed from the child.",
      "Lay the 1, 2 and 3 dot cards on the mat. Lift one, show it for a breath, lay it face down, then tap the matching finger count on your own hand and the matching foam counters. Repeat twice. The learner watches, reaches or passes.",
    ]),
    play({
      id: "math-prek-subitize-guided", title: "Which card did you see?",
      skillId: subitize, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["dots-1", "dots-2", "dots-3"],
      prompt: "Adult: flash the two-dot card for about two seconds, then hide it. Ask: 'How many did you see? Tap the card that matches, or show me on your fingers.'",
      choices: choices(["One dot", "Two dots", "Three dots"], 1),
    }, [
      "Adult: flash the two-dot card once, hide it, and point to the three cards on the table. 'Which one did you see?'",
      "Adult: flash. Hide. 'Which one?' Point to the three cards.",
      "Adult: flash the card, hide it, then hold the three cards in fixed places. Reach, look or AAC '2' all count.",
      "Flash the two-dot card for a breath, turn it over, and slide the three cards within reach. Record the learner's reach, gaze or hand-over before naming any card. Offer again on request.",
    ]),
    play({
      id: "math-prek-subitize-independent", title: "Show me three",
      skillId: subitize, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["dots-1", "dots-2", "dots-3"],
      prompt: "Adult: flash the three-dot card for about two seconds and hide it. Say only: 'Show me.' Record whether the child shows three with no cue (independent), after you ask again (prompted), with your hand guiding (partner-assisted), or not at all today (not observed).",
      choices: choices(["One dot", "Two dots", "Three dots"], 2),
    }, [
      "Adult: flash the three-dot card once, hide it, then wait. If needed, say 'show me' a second time and record prompted.",
      "Adult: flash. Hide. Wait. 'Show me.'",
      "Adult: flash the card, hide it, wait with the three cards in their fixed places. Reach, gaze or AAC '3' count.",
      "Flash the three-dot card, turn it over, and wait with the three cards in reach. Record the response level first; model only afterward if the learner wants to see it again.",
    ]),
    play({
      id: "math-prek-subitize-formative", title: "Flash and show, one more time",
      skillId: subitize, type: "tap", phase: "formative_check", difficulty: "core",
      assetRefs: ["dots-1", "dots-2", "dots-3"],
      prompt: "Adult: flash the one-dot card, then hide it and wait. If the child shows one (fingers, card or button), the next step is counting with touches. If the child counts the dots or needs the card shown longer, more play with quick flashes comes next. Record the observation level.",
      choices: choices(["One dot", "Two dots", "Three dots"], 0),
      rubric: {
        criteria: [
          observationCriterion("shows the amount seen on a flashed card", "Shows the amount on fingers, card or AAC after a single two-second flash and 'show me'", "Shows the amount after the card is flashed a second time or after the adult says the number choices aloud."),
          accuracyCriterion("glance-not-count", "Shows the amount from a glance rather than by counting each dot.", "Counts the dots one by one or cannot show the amount.", "Shows the right amount but only after counting the dots aloud or with a finger.", "Shows the right amount after a flash with no counting."),
        ],
      },
    }, [
      "Adult: flash the one-dot card once and hide it. Wait. Then show the cards and say 'which one?'",
      "Adult: flash. Hide. 'Which one?'",
      "Adult: flash the card, hide it, hold the three cards steady and wait for a reach, gaze or button press.",
      "Flash the one-dot card, turn it over and wait with the three cards in reach. Record the level before any help. Not observed is a valid record.",
    ]),
    play({
      id: "math-prek-subitize-reteach", title: "Dots on the plate",
      skillId: subitize, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["dots-2", "two-trays"],
      prompt: "Adult: if quick flashes are hard, make the amount bigger and realer. Put two foam counters on a plate and cover it with a cloth. Lift the cloth, say 'peek!', drop it again. 'Two! I saw two snacks.' Hold up two fingers and let the child feel the two counters under the cloth. Big real objects under a cloth make the glance easier than small dots on a card. Then try the dot card again.",
    }, [
      "Adult: two counters on a plate, cloth over, quick peek, 'two!'. Let the child feel the counters. Then try the dot card.",
      "Adult: peek! 'Two.' Feel them. Then the card.",
      "Adult: peek under the cloth, then tap two fingers and point to the two-dot card. The child watches, reaches or feels.",
      "Use two large foam counters on a plate under a cloth. Lift and drop the cloth once, tap two fingers, then guide the learner's hand to feel both counters if they reach. Record watching and reaching; nothing is scored.",
    ]),
    play({
      id: "math-prek-subitize-transfer", title: "How many ducks in the pond?",
      skillId: subitize, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:bath-or-water-play"],
      assetRefs: ["dots-1", "dots-2", "dots-3"],
      prompt: "Adult, at the water table or bath: drop two rubber ducks in, let the child glance, then cover them with your hands and ask 'how many ducks?'. The child shows with fingers, points to a dot card or presses a number.",
      choices: choices(["One", "Two", "Three"], 1),
    }, [
      "Adult: two ducks in the water, quick look, cover them. 'How many ducks? Show me.'",
      "Adult: ducks in. Cover. 'How many?'",
      "Adult: two ducks in the water, cover them, hold the three dot cards steady. Reach, gaze or AAC count.",
      "Float two large ducks, let the learner look, cover them with your hands, then slide the three dot cards within reach. Record the reach or gaze before saying a number.",
    ]),
    play({
      id: "math-prek-subitize-summative", title: "Picnic plates: how many at a glance?",
      skillId: subitize, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["dots-1", "dots-2", "dots-3"],
      prompt: "Adult: over the picnic, flash four plates in turn (3, 1, 2, 3 snacks) for about two seconds each and hide each one. After each, wait and let the child show the amount. Record the observation level for the set; three of four shown independently is the skill demonstrated.",
      choices: choices(["One", "Two", "Three"], 2),
      rubric: {
        criteria: [
          observationCriterion("shows how many were on each flashed plate", "Shows the amount for at least three of four plates after one flash each", "Shows the amounts after a second flash or after the adult names the choices."),
          accuracyCriterion("matches", "The amount shown matches the plate.", "Fewer than two of four plates matched.", "Two of four matched.", "Three or four of four matched."),
        ],
      },
    }, [
      "Adult: four plates, one at a time: flash, hide, wait, record. Say 'show me' only once per plate.",
      "Adult: plate. Flash. Hide. 'Show me.' Four times.",
      "Adult: flash each plate, hide it, keep the three dot cards in fixed places and wait for a reach, gaze or button press each time.",
      "Use four plates with large foam snacks. Lift and lower a cloth over each plate in turn; keep the dot cards in reach and record each response level before any modeling. Stop whenever the learner signals done.",
    ]),

    // ── Skill 2 · one cup for each animal ──
    play({
      id: "math-prek-oneeach-instruction", title: "One cup for Bear, one for Rabbit, one for Duck",
      skillId: oneEach, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["animals-row", "cups-row"],
      prompt: "Adult: line up Bear, Rabbit and Duck. Pick up one cup. 'One cup for Bear.' Put it in front of Bear. 'One cup for Rabbit.' 'One cup for Duck.' Open your hands: 'No cups left, and everyone has one. Each friend gets one.' Then take the cups back and say, 'Your turn soon.'",
    }, [
      "Adult: say 'one cup for Bear' and place it; the same for Rabbit and Duck. Show empty hands: 'everyone has one'.",
      "Adult: 'Bear, one cup.' 'Rabbit, one cup.' 'Duck, one cup.' Empty hands.",
      "Adult: place one cup in front of each animal slowly, then show empty hands and point to each animal-and-cup pair.",
      "Place the three large animals on the mat. Set one cup before each, naming the animal, then show empty hands and touch each pair. The learner watches, reaches or passes.",
    ]),
    play({
      id: "math-prek-oneeach-guided", title: "Who still needs a cup?",
      skillId: oneEach, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["animals-row", "cups-row"],
      prompt: "Adult: give Bear a cup and Duck a cup while the child watches. Hold up the last cup and ask: 'Who still needs a cup?' The child points to, looks at or taps the animal with no cup.",
      choices: choices(["Bear", "Rabbit", "Duck"], 1),
    }, [
      "Adult: cup to Bear, cup to Duck. Hold up the last cup. 'Who needs one?' Point along the row.",
      "Adult: Bear, cup. Duck, cup. 'Who needs one?'",
      "Adult: give two cups, hold the third, and wait for a reach, gaze or tap toward the animal without a cup.",
      "Give Bear and Duck a cup each, then hold the third cup out between the three animals. Record the learner's reach or gaze toward an animal before guiding.",
    ]),
    play({
      id: "math-prek-oneeach-independent", title: "Give each friend a cup",
      skillId: oneEach, type: "drag_drop", phase: "independent_practice", difficulty: "core",
      assetRefs: ["animals-row", "cups-row"],
      prompt: "Adult: hand the child three cups and say only: 'Give each friend a cup.' Then wait. Record independent if every animal gets exactly one with no cup left over and no cue; prompted if you had to point to the animal still waiting.",
      choices: [
        { id: "cup-a", label: "Cup", value: "bear", correct: true },
        { id: "cup-b", label: "Cup", value: "rabbit", correct: true },
        { id: "cup-c", label: "Cup", value: "duck", correct: true },
      ],
    }, [
      "Adult: hand over the three cups. 'Give each friend a cup.' Wait. Point to a waiting animal only if needed, and record prompted.",
      "Adult: three cups. 'Each friend, one cup.' Wait.",
      "Adult: place the three cups in reach of the three animals and wait; the child places cups or directs you by pointing to an animal and then a cup.",
      "Set the three cups beside the animals and wait. The learner places cups, hands cups to you to place, or passes. Record the level before helping; hand-under-hand placement is partner-assisted.",
    ]),
    play({
      id: "math-prek-oneeach-independent-match", title: "Match a cup to each friend",
      skillId: oneEach, type: "match", phase: "independent_practice", difficulty: "core",
      assetRefs: ["animals-row", "cups-row"],
      prompt: "Adult: on the screen (or with the real set), say only: 'Match a cup to each friend.' The child draws, drags or points each cup to a different animal. Record independent when each animal ends with one cup and no cup is left; prompted if you had to point to a waiting friend.",
      choices: [
        { id: "match-bear", label: "Bear", value: "Cup for Bear", correct: true },
        { id: "match-rabbit", label: "Rabbit", value: "Cup for Rabbit", correct: true },
        { id: "match-duck", label: "Duck", value: "Cup for Duck", correct: true },
      ],
    }, [
      "Adult: 'Match a cup to each friend.' Wait. Point to a friend without a cup only if needed, and record prompted.",
      "Adult: 'Each friend, one cup.' Wait.",
      "Adult: keep the animals and cups in fixed places; the child drags, or points animal-then-cup for you to move.",
      "Set three large cups beside the three animals and wait. The learner places, hands over or passes; record the level before guiding.",
    ]),
    play({
      id: "math-prek-oneeach-formative", title: "Does everyone have one?",
      skillId: oneEach, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["picnic-set"],
      prompt: "Adult: after the child gives out the cups, ask: 'Does everyone have one?' If the picnic shows one cup for each animal with none left, go on to counting by touching. If an animal has two cups or one has none, more cup-giving play comes next. Record the observation level.",
      choices: choices(["Yes, one each", "No, Bear has two", "No, Duck has none"], 0),
      rubric: {
        criteria: [
          observationCriterion("gives each animal exactly one cup", "Places one cup before each of the three animals with none left over after 'give each friend a cup'", "Completes the set after the adult points to the animal still waiting."),
          accuracyCriterion("one-to-one", "Every animal has exactly one cup and no cup is left over.", "Cups are piled or given to one animal.", "Two animals have one cup each; one is missing or doubled.", "Three animals, three cups, one each, none left."),
        ],
      },
    }, [
      "Adult: look at the picnic together. 'Does everyone have one?' Point along the row as you ask.",
      "Adult: 'Everyone has one?' Point along the row.",
      "Adult: point to each pair slowly and wait for a nod, a gaze at a gap, or a tap on the yes or no cards.",
      "Touch each animal-and-cup pair in turn and wait. Record the learner's reach or gaze toward any gap; nothing is required.",
    ]),
    play({
      id: "math-prek-oneeach-reteach", title: "Hop the cup to the friend",
      skillId: oneEach, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["animals-row"],
      prompt: "Adult: if cups get piled, slow the match down with a hop. Hold one cup and hop it along the table: 'hop, hop, stop at Bear!' Put it down. Next cup: 'hop, hop, stop at Rabbit!' Each cup stops at a new friend who has none. Then say: 'Bear has one, Rabbit has one, Duck has one. Done!' Let the child hop the next cup with you.",
    }, [
      "Adult: hop each cup along the table and stop it at an animal with no cup, naming the animal. Then hop one together.",
      "Adult: 'Hop, hop, stop at Bear.' Again for Rabbit and Duck. Hop one together.",
      "Adult: hop each cup slowly to an animal with no cup, pausing so the child can point where it stops.",
      "Hop each large cup along the mat to an animal without one, pausing at each. Then offer a cup and guide the hop hand-under-hand if the learner reaches. Record watching or reaching only.",
    ]),
    play({
      id: "math-prek-oneeach-transfer", title: "A spoon for each bowl",
      skillId: oneEach, type: "drag_drop", phase: "transfer", difficulty: "stretch",
      tags: ["context:home-snack-table"],
      assetRefs: ["cups-row"],
      prompt: "Adult, at home snack time: put out three bowls and hand the child three spoons. Say only: 'A spoon for each bowl.' Wait and record the observation level.",
      choices: [
        { id: "spoon-a", label: "Spoon", value: "bowl-1", correct: true },
        { id: "spoon-b", label: "Spoon", value: "bowl-2", correct: true },
        { id: "spoon-c", label: "Spoon", value: "bowl-3", correct: true },
      ],
    }, [
      "Adult: three bowls, three spoons. 'A spoon for each bowl.' Wait; point to an empty bowl only if needed.",
      "Adult: bowls, spoons. 'Each bowl, one spoon.' Wait.",
      "Adult: set the spoons within reach of the bowls and wait; placing or pointing bowl-then-spoon both count.",
      "Use three large bowls and three big-handled spoons. Set them out and wait; record placement, hand-over or pass before helping.",
    ]),
    play({
      id: "math-prek-oneeach-summative", title: "Picnic for three: cups and snacks",
      skillId: oneEach, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["picnic-set"],
      prompt: "Adult: two rounds. Round one: three cups, 'give each friend a cup'. Round two: three snacks, 'give each friend a snack'. Wait each time and record the observation level for both rounds; both rounds independent is the skill demonstrated.",
      choices: [
        { id: "snack-a", label: "Snack", value: "bear", correct: true },
        { id: "snack-b", label: "Snack", value: "rabbit", correct: true },
        { id: "snack-c", label: "Snack", value: "duck", correct: true },
      ],
      rubric: {
        criteria: [
          observationCriterion("gives one item to each animal in two rounds", "Gives exactly one cup and then one snack to each animal with none left over, both rounds, with no cue", "Completes a round after the adult points to the animal still waiting."),
          accuracyCriterion("both-rounds", "Each round ends with one item per animal and none left over.", "Neither round ends one-to-one.", "One round ends one-to-one.", "Both rounds end one-to-one."),
        ],
      },
    }, [
      "Adult: round one with cups, round two with snacks. 'Give each friend one.' Wait each time; cue only if needed and record prompted.",
      "Adult: cups, then snacks. 'Each friend, one.' Wait.",
      "Adult: set the items in reach for each round and wait; placing or pointing counts.",
      "Two rounds with large cups then large foam snacks. Set out, wait, record the level each round before any help. Stop when the learner signals done.",
    ]),

    // ── Skill 3 · touch and count to three ──
    play({
      id: "math-prek-touch-instruction", title: "Touch one, say one",
      skillId: touchCount, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["animals-row"],
      prompt: "Adult: put Bear, Rabbit and Duck in a row. Touch Bear's head: 'one.' Touch Rabbit's head: 'two.' Touch Duck's head: 'three.' Lift your hand: 'Three friends. I stopped at the last one.' Say: 'Every touch gets one number. When I run out of friends, I stop.' Count once more, slowly, with the child's hand resting on yours if they like.",
    }, [
      "Adult: touch each animal's head once while saying one, two, three. Lift your hand: 'three friends, I stop'. Count again slowly.",
      "Adult: touch, 'one'. Touch, 'two'. Touch, 'three'. Stop.",
      "Adult: touch each head once as the count plays on the screen or AAC; lift your hand clearly at the end.",
      "Touch each large animal once while the count plays, lifting your hand at the end. Offer your hand for the learner to rest on during the second count. Record watching or joining; nothing is scored.",
    ]),
    play({
      id: "math-prek-touch-guided", title: "Count the cups with me",
      skillId: touchCount, type: "tap", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["cups-row"],
      prompt: "Adult: line up three cups. 'Let's touch and count.' Touch the first cup with the child and say 'one' together, then let the child touch the next cups while you say the numbers. Ask: 'How many cups?' The child shows three on fingers, taps the three, or presses 3.",
      choices: choices(["Two", "Three", "Four"], 1),
    }, [
      "Adult: touch the first cup together and say 'one'. Let the child touch the rest while you count. 'How many?'",
      "Adult: touch together. Count. 'How many?'",
      "Adult: touch the first cup with the child's hand resting on yours, then pause before each cup so the child can touch or point; the screen counts.",
      "Line up three large cups. Guide the first touch hand-under-hand, then pause before each remaining cup and wait for the learner's touch or reach. Record which touches were the learner's own.",
    ]),
    play({
      id: "math-prek-touch-independent", title: "Count the snacks",
      skillId: touchCount, type: "tap", phase: "independent_practice", difficulty: "core",
      assetRefs: ["two-trays"],
      prompt: "Adult: put three snacks in a row on the tray. Say only: 'Count the snacks.' Watch for one touch per snack and a stop at the last one; the number words can be spoken, signed or played on AAC, and clarity of the words is not what you record. Then wait for the child to show how many.",
      choices: choices(["One", "Three", "Four"], 1),
    }, [
      "Adult: three snacks in a row. 'Count the snacks.' Wait. Touch the first one yourself only if needed, and record prompted.",
      "Adult: snacks. 'Count.' Wait.",
      "Adult: three snacks in a row; the child touches each once while the count plays on tap or AAC, then taps how many.",
      "Three large foam snacks in a row. Say 'count' once and wait. Record one touch per snack and the stop; hand-under-hand touching is partner-assisted.",
    ]),
    play({
      id: "math-prek-touch-formative", title: "Did every touch get a number?",
      skillId: touchCount, type: "multiple_choice", phase: "formative_check", difficulty: "core",
      assetRefs: ["animals-row"],
      prompt: "Adult: after the child counts the three animals, decide the next step. One touch each and a stop at Duck: the child is ready to count four friends next time. A friend skipped or touched twice: more touch-and-count play with two friends comes next. Record the observation level.",
      choices: choices(["One touch each, stopped at the last", "Touched Bear twice", "Skipped Rabbit"], 0),
      rubric: {
        criteria: [
          observationCriterion("touches each object once while counting and stops at the last", "Touches each of three objects exactly once while the count is said, signed or played, and stops at the last object, after 'count the snacks' alone", "Touches once each after the adult models the first touch."),
          accuracyCriterion("one-touch-one-number", "Each object gets one touch and one number; the count stops at the last object.", "Touches are random or the count continues past the objects.", "One object skipped or touched twice.", "Three objects, three touches, stop at the end."),
        ],
      },
    }, [
      "Adult: watch the count. Did every friend get one touch? Did the count stop at Duck?",
      "Adult: one touch each? Stopped at the end?",
      "Adult: watch for one touch or point per animal while the count plays, and a clear stop.",
      "Watch the learner's touches on the large animals while the count plays. Record one-per-animal and the stop; the words are not scored.",
    ]),
    play({
      id: "math-prek-touch-reteach", title: "Move it to the counted side",
      skillId: touchCount, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["cups-row"],
      prompt: "Adult: if touches blur together, move each cup instead of touching it. Put a line of tape on the table. 'One' and slide a cup across the line. 'Two' and slide the next cup across. 'Three' and slide the last. 'All the cups crossed the line. Three.' Moving each cup makes one-at-a-time easy to see and feel. Then try touching again.",
    }, [
      "Adult: tape line on the table. Slide one cup across for each number. 'All crossed. Three.' Then try touching.",
      "Adult: 'One,' slide. 'Two,' slide. 'Three,' slide. Done.",
      "Adult: slide each cup across the tape line as the count plays, then point to the three on the counted side.",
      "Use a tape line and three large cups. Slide each across as the count plays, then offer a cup for the learner to slide, hand-under-hand if they reach. Record watching or joining.",
    ]),
    play({
      id: "math-prek-touch-transfer", title: "Count the shoes by the door",
      skillId: touchCount, type: "tap", phase: "transfer", difficulty: "stretch",
      tags: ["context:home-shoes-by-door"],
      assetRefs: ["dots-3"],
      prompt: "Adult, at home: line up three shoes by the door and say 'count the shoes'. Watch for one touch per shoe and a stop at the last. Then the child shows how many on fingers, a dot card or a number button.",
      choices: choices(["Two", "Three"], 1),
    }, [
      "Adult: three shoes in a row. 'Count the shoes.' Wait. Touch the first shoe only if needed and record prompted.",
      "Adult: shoes. 'Count.' Wait.",
      "Adult: three shoes in a row; the child touches or points to each while the count plays, then shows how many.",
      "Three big shoes in a row on the floor. Say 'count' once and wait. Record one touch per shoe and the stop before helping.",
    ]),
    play({
      id: "math-prek-touch-summative", title: "Count the picnic three ways",
      skillId: touchCount, type: "tap", phase: "summative", difficulty: "core",
      assetRefs: ["picnic-set"],
      prompt: "Adult: three short counts at the picnic: the three animals, the three cups, then two snacks. Say only 'count the ...' each time and wait. Record the observation level for the set; two of three counts independent, each with one touch per object and a stop at the last, is the skill demonstrated.",
      choices: choices(["Three", "Two", "Five"], 0),
      rubric: {
        criteria: [
          observationCriterion("touch-counts small sets at the picnic", "Touches each object once and stops at the last on at least two of the three sets after 'count the ...' alone", "Touches once each after the adult models the first touch on a set."),
          accuracyCriterion("stops-at-last", "The count stops at the last object every time, including the two-snack set.", "The count runs past the objects on two or more sets.", "One set runs past or stops short.", "All three sets stop at the last object."),
        ],
      },
    }, [
      "Adult: animals, then cups, then two snacks. 'Count the ...' and wait each time. Model the first touch only if needed and record prompted.",
      "Adult: animals. Cups. Snacks. 'Count.' Wait.",
      "Adult: for each set, the child touches or points to each object while the count plays, then taps how many.",
      "Three sets of large objects, one at a time. Say 'count' once per set and wait. Record one-per-object and the stop for each set before any help. Stop when the learner signals done.",
    ]),
  ],
};

export const mathPreKFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: date,
  standards: [subitize, oneEach, touchCount],
  releaseNotes:
    "K12-5: first PRE_K-labelled Nova pack. Teaches subitizing to three, one-to-one cup giving and touch-counting to three through the Toy Picnic play routine, with observation-ladder rubrics (independent / prompted / partner-assisted / not observed) in place of quiz scoring. Anchored on the draft k12w5-prek-math graph; early-childhood specialist review pending. 1.0.1: tags the orientation activity math-prek-orient with prek:orientation-probe (and its context tag) so the PreK observation-probe producers can find it; no learner-facing text, key or rubric changed. This changes the sealed digest; owner acknowledgement of the 1.0.1 digest is pending.",
});

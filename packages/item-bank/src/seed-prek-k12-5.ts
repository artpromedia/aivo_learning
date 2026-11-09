/**
 * K12-5 PRE_K production items — observation records, not quizzes.
 *
 * The coverage gate (`pnpm curriculum:coverage`) lets a tutor claim an
 * `authored` PRE_K cell only when ≥ 3 active production items back the band
 * across its subjects (≥ 1 per subject) AND a reviewed, attested graph covers
 * it. The K12-5 PreK repair graphs are owner-approved (2026-11-08) and
 * attested; these are the items. Each one is an adult-run observation
 * protocol on a PreK repair skill: the `stem` is the setup and cue, the
 * `choices` are the four states of the PreK observation ladder, and
 * `correctAnswer` is `Independent` because only an independent response is
 * the skill demonstrated. Prompted and partner-assisted are instructional
 * facts; `Not observed` is a state about opportunity, never a wrong answer.
 * Nothing is timed. Three per subject; the fuller protocol bank (easier /
 * on-level / harder per evidence statement) is
 * packages/item-bank/data/assessment-bank-prek/.
 */
import type { Item, ItemVariant } from "./types.js";
import type { PreKSubject } from "./seed-prek-foundations.js";

const PUBLISHED = "2026-11-08T00:00:00Z";
export const PREK_LADDER_CHOICES = ["Independent", "Prompted", "Partner-assisted", "Not observed"] as const;

type Protocol = readonly [skillId: string, slug: string, stem: string, independent: string];

const PROTOCOLS: Record<PreKSubject, readonly Protocol[]> = {
  math: [
    ["aivo.math.prek.subitize-to-three", "subitize", "Flash a 1, 2 or 3 dot card for about two seconds, turn it over, say 'show me'. The child shows the amount on fingers, a dot card or AAC.", "Shows the amount on 3 of 4 flashes with no counting and no second flash."],
    ["aivo.math.prek.give-one-each", "one-each", "Three toy animals in a row, three cups. Say 'give each animal a cup' and wait.", "One cup per animal with none left over, after the request alone."],
    ["aivo.math.prek.count-three-by-touch", "touch-count", "Three large objects in a row. Say 'count the snacks' and wait; number words may be spoken, signed or played.", "One touch per object and a stop at the last, no model."],
  ],
  ela: [
    ["aivo.reading.prek.find-named-pictures", "find-picture", "On a familiar page with 2 to 4 things, name one and wait. The child points to, looks at or touches it.", "4 of 5 named items found with no gesture from the adult."],
    ["aivo.reading.prek.join-repeated-line", "repeated-line", "Read a familiar story and pause before its repeated line with only an expectant look.", "Joins the line by speech, sign, prop, pat or button at 2 of 3 pauses."],
    ["aivo.reading.prek.clap-word-beats", "word-beats", "Say a familiar two- or three-syllable name slowly and wait for claps, taps or switch presses.", "One beat per syllable on 3 of 4 words after the spoken word alone."],
  ],
  writing: [
    ["aivo.writing.prek.make-purposeful-marks", "marks", "Offer big paper and a chunky crayon or adapted tool. Say 'make some marks' and wait.", "Three or more separate marks made while looking at the paper, no model."],
    ["aivo.writing.prek.imitate-basic-strokes", "strokes", "Draw a line down, a line across, then a circle, each followed by 'your turn'.", "All three imitated in direction or roundness right after one model each."],
    ["aivo.writing.prek.combine-two-symbols", "two-symbols", "At snack, with action and thing symbols in reach, wait with an expectant look.", "A two-part message (action plus thing) by speech, sign or two symbols on 2 of 3 opportunities."],
  ],
  science: [
    ["aivo.science.prek.explore-with-senses", "senses", "Offer a safe textured material and the rough/smooth trays. Say 'which tray?' and wait.", "Explores with two senses and places correctly on 3 of 4 items, no cue."],
    ["aivo.science.prek.push-pull-and-watch", "push-pull", "Ball, car, soft block in reach with outcome cards. Say 'make one move, then show me what it did'.", "Acts on the object and picks the matching outcome card on 2 of 3, no cue."],
    ["aivo.science.prek.sort-living-not-living", "living", "Four picture cards and Living / Not-living mats. Say 'which mat?' one card at a time.", "3 of 4 cards placed correctly after the question alone."],
  ],
  sel: [
    ["aivo.social.prek.match-feeling-faces", "feeling-faces", "A puppet shows happy, sad or mad; hold out three photo cards and ask 'which card is the same?'", "3 of 4 cards matched with no cue; the child's own feeling is never asked."],
    ["aivo.social.prek.copy-slow-breathing", "breathing", "In a calm moment, model 'smell the flower, blow the pinwheel' once and hold the pinwheel out.", "Three slow breaths shown by the pinwheel or a belly hand after the single model."],
    ["aivo.social.prek.respond-to-greeting", "greeting", "Greet the child by name at arrival and wait.", "A wave, nod, sign, sound, look toward the greeter or button after the greeting alone on 2 of 3 mornings."],
  ],
  speech: [
    ["aivo.speech.prek.find-named-things", "named-things", "With 2 to 3 familiar things in view, name one with no gesture and wait.", "4 of 5 names located by look, point or touch after the word alone."],
    ["aivo.speech.prek.request-with-words", "request-word", "A wanted item in view but out of reach, symbol board in reach. Wait with an expectant look.", "A word, approximation, sign or single symbol on 3 of 4 opportunities; every request honoured at once."],
    ["aivo.speech.prek.choose-between-two", "choose-two", "Offer two real items or symbols and wait.", "A clear selection by touch, gaze, reach or scan on 3 of 4 offers; the item chosen is never scored."],
  ],
  executive_function: [
    ["aivo.executive-function.prek.follow-one-step", "one-step", "Give one direction with a point or picture ('ball in the bin') and wait.", "3 of 4 directions carried out or directed after the word plus cue alone."],
    ["aivo.executive-function.prek.choice-board-pick", "choice-board", "Offer a choice board of 2 to 3 activity photos: 'what next?' and wait.", "A clear pick by placing, pointing or gaze with no cue; the activity chosen is never scored."],
    ["aivo.executive-function.prek.show-help-card", "help-card", "At a naturally stuck moment with the help card in reach, wait; help is given at once when asked in any way.", "Card, sign, tap or button before leaving the task or showing distress on 2 of 3 moments."],
  ],
  life_skills: [
    ["aivo.life.prek.choose-between-two", "choose-two", "Offer two real items and wait.", "A clear selection by pointing, reaching or gaze on 3 of 4 offers, no cue."],
    ["aivo.life.prek.request-preferred-item", "request", "A wanted item in view but out of reach; card and button in reach. Wait.", "Point, picture exchange, sign or button on 3 of 4 opportunities after the pause alone."],
    ["aivo.life.prek.first-then-board", "first-then", "Show a first-then board with a short first activity and wait.", "Completes the first part and moves to or asks for the second from the board alone."],
  ],
  creative_arts: [
    ["aivo.art.prek.mark-with-tools", "mark-tools", "Big paper and three tools in reach. Say 'make some marks' and wait.", "Marks with at least two tools while looking at the paper, no model."],
    ["aivo.art.prek.point-named-color", "named-color", "Red, blue and yellow pots in fixed places. Name a colour and wait.", "4 of 5 colours found by point, touch or gaze after the name alone."],
    ["aivo.art.prek.squeeze-roll-dough", "dough", "A lump of safe dough in reach. Say 'dough time' and wait.", "At least two of squeeze, pat and roll with no model."],
  ],
  social_studies: [
    ["aivo.social-studies.prek.follow-picture-rules", "picture-rules", "At circle, point to the 'sit on the rug' and 'hands to self' cards and wait.", "Both pictured actions, in the child's own way, after the point alone."],
    ["aivo.social-studies.prek.order-daily-photos", "day-order", "Three mixed photos (arrive, play, go home) and a first-next-last strip. Say 'put our day in order'.", "All three in order with no cue."],
    ["aivo.social-studies.prek.match-worker-products", "worker-products", "Three worker cards laid out, three product cards mixed. Say 'match them'.", "All three products under the right worker, no cue."],
  ],
  world_languages: [
    ["aivo.world-languages.prek.orient-to-target-song", "target-song", "Start the familiar target-language song with no gestures and wait.", "Turns toward, settles or moves with the song on 2 of 3 starts, music alone (exposure, no level claimed)."],
    ["aivo.world-languages.prek.respond-target-greeting", "target-greeting", "Give the same target-language greeting at arrival and wait.", "Wave, look, sign, sound or button after the greeting alone on 2 of 3 mornings."],
    ["aivo.world-languages.prek.hand-over-named-object", "named-object", "With the toy in view, say its target-language word with a look and an open hand; wait.", "Named toy handed over or reached for on 3 of 4 requests without the classroom-language word."],
  ],
  coding: [
    ["aivo.coding.prek.copy-action-pattern", "action-pattern", "Model 'tap drum, then shake bell' once; say 'your turn', then 'again'.", "Both actions in order on both performances after the single model."],
    ["aivo.coding.prek.activate-cause-effect-toy", "cause-effect", "A switch-adapted cause-and-effect toy in reach; say nothing and wait.", "Two purposeful presses each followed by attention to the effect, no cue."],
    ["aivo.coding.prek.sort-by-one-feature", "sort-feature", "Six blocks in two colours and two bins with examples. Say 'sort them'.", "All six in the matching bin with no cue."],
  ],
  geography: [
    ["aivo.geography.prek.go-to-shown-spot", "shown-spot", "Show a photo of a classroom spot and say 'go'. Pointing the way counts fully.", "3 of 4 spots reached or indicated from the photo alone."],
    ["aivo.geography.prek.show-todays-weather", "weather", "On a clearly sunny, rainy or cloudy day, look outside together and offer three weather cards: 'which card is today?'", "Correct card on 3 of 4 clear days after the question alone."],
    ["aivo.geography.prek.match-helper-workplace", "helper-workplace", "Three workplace cards laid out, three helper cards mixed. Say 'match them'.", "All three helpers on the right workplace, no cue."],
  ],
  music: [
    ["aivo.music.prek.copy-one-move", "one-move", "Clap once and hold still; wait. Then a stomp, then a drum tap.", "A single matching action after 3 of 4 models with no further cue."],
    ["aivo.music.prek.pat-steady-beat", "steady-beat", "Play a slow familiar song and pat your own knees as the only model.", "Eight consecutive pats roughly in time with no shoulder taps (adult-judged, no metronome)."],
    ["aivo.music.prek.move-and-freeze", "move-freeze", "Start and stop the music four times with no cards or words.", "Moves with the music and stops within a few seconds of silence on 3 of 4 stops."],
  ],
  pe_health: [
    ["aivo.physical-education.prek.travel-open-space", "travel", "With others on the mat, say 'go to the end spot'; the child travels in their own way.", "2 of 3 crossings with no contact and no cue."],
    ["aivo.physical-education.prek.roll-ball-target", "roll-ball", "A large ball at the hands, feet or ramp, a partner or wide goal a metre away. Say 'roll'.", "2 of 3 rolls travel toward the target with no cue."],
    ["aivo.physical-education.prek.stop-look-adult", "stop-look", "During active play, give the agreed stop signal with no words.", "Stops within a few seconds and turns body or gaze toward the adult on 3 of 4 signals."],
  ],
  stem_engineering: [
    ["aivo.engineering.prek.stack-five-tower", "five-tower", "Large blocks in a pile. Say 'build a tall tower' and wait; directing a partner counts.", "A tower of five or more stands with hands away, no cue; rebuilds allowed."],
    ["aivo.engineering.prek.spot-the-gap", "spot-gap", "A toy road with one piece out. Say 'what is wrong? show me'.", "The gap pointed to, touched or looked at on 3 of 4 layouts with no cue."],
    ["aivo.engineering.prek.choose-material-fix", "fix-gap", "A gap and three pieces (fits, too short, too tall). Say 'fix the road'.", "A piece picked and tried in the gap with no cue; the fitting piece on the first try is noted, not required."],
  ],
};

function makeItem(subject: PreKSubject, [skillId, slug, stem, independent]: Protocol): Item {
  const id = `${subject}.PRE_K.k12-5.${slug}`;
  const variant: ItemVariant = {
    id: `${id}@1.0.0`,
    itemId: id,
    version: "1.0.0",
    status: "active",
    cohortWeight: 1,
    publishedAt: PUBLISHED,
    body: {
      stem: `Adult observation. ${stem} Record what you saw. Independent: ${independent} Prompted: after the one cue the protocol allows. Partner-assisted: with hand-under-hand or a partner carrying part of the action. Not observed: no opportunity, no engagement or declined (a state, never a wrong answer).`,
      choices: [...PREK_LADDER_CHOICES],
      correctAnswer: "Independent",
      observationLadder: true,
    },
    defectCount: 0,
    surfaceType: "choice_grid",
  };
  return {
    id,
    skillId,
    authoringMeta: {
      source: "K12-5 PreK repair observation protocols",
      reviewStatus: "owner-approved:2026-11-08",
      evidenceKind: "adult_observation",
    },
    variants: [variant],
  };
}

export const PREK_K12_5_ITEMS: Record<PreKSubject, readonly Item[]> = Object.fromEntries(
  (Object.keys(PROTOCOLS) as PreKSubject[]).map((subject) => [subject, PROTOCOLS[subject].map((p) => makeItem(subject, p))]),
) as unknown as Record<PreKSubject, readonly Item[]>;

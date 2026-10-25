/**
 * Chrono (Time machine) lesson templates.
 *
 * "Life long ago vs. today" is authored to the Chrono shell archetype in
 * `specs/02-TUTOR-SHELLS.md` — stories, timelines and then/now compares, with
 * dates always paired with era pictures. The ready-stage warm-up is the demo
 * warm-up from the design handoff (`lesson-data.js` shallowLesson) verbatim.
 *
 * "Moving west" is the redesign's social-studies workbench (W2 §5.4):
 * the four-event timeline (1830 Railroads → 1862 Homestead Act) becomes an
 * `order` step the learner builds; the primary-source panel becomes two
 * passage visuals carrying the design's letter and diary quotes VERBATIM;
 * "See another perspective" maps honestly to an mcq asking which perspective
 * the second quote shows (the design labels it "a doubting voice" — that
 * label is the correct choice, so the flip is a real reading move rather
 * than a button that only swaps text). Story mode and Facts mode are teach
 * chunks — the story paragraph and the three facts bullets are the design's
 * authored copy, kept exact (bullet glyphs included). The age-register
 * behaviour (Early hides the Story/Facts toggle and the source panel) is a
 * per-age presentation rule the template contract has no axis for; the
 * support-profile axes (simplePrompt, reduced) are carried instead.
 */
import type { LessonTemplate, StepVisual } from "../types.js";

/**
 * The design's primary source, default state (W2 §5.4) — quote and
 * attribution verbatim. The narrated highlight marks the quote itself.
 */
const AMOS_LETTER: StepVisual = {
  type: "passage",
  sentences: [
    "“Amos writes there is land here for any family willing to work it — land of our own at last.”",
    "— Letter read aloud in the Parker home, 1846",
  ],
  narrated: [0],
  terms: [{ term: "land of our own", gloss: "Land the family would OWN — not rent or work for someone else." }],
};

/**
 * The design's flipped source (W2 §5.4) — quote and attribution verbatim.
 * The design's "(a doubting voice)" tag is not pasted onto the attribution
 * here because naming the perspective is the learner's job in cw7; the tag
 * returns, verbatim, in that step's choices and feedback.
 */
const WHITCOMB_DIARY: StepVisual = {
  type: "passage",
  sentences: [
    "“We passed three wagons turning back today. The mountains take more than they give, whatever the letters say.”",
    "— Trail diary of E. Whitcomb, 1849",
  ],
  narrated: [0],
  terms: [{ term: "turning back", gloss: "Giving up on the trail and heading back east, toward home." }],
};

export const CHRONO_TEMPLATES: LessonTemplate[] = [
  {
    id: "chrono.life-long-ago-vs-today.v1",
    tutorSlug: "chrono",
    version: 1,
    skillCode: "SS.3.H1",
    graphSkillIds: ["c3.3.D2.His.1"],
    difficultyBand: "on_grade",
    gradeBand: "3",
    lesson: {
      title: "Life long ago vs. today",
      objective: "Compare how kids lived long ago with how you live today.",
      why: "When you know how things used to be, every old photo and story becomes a time machine.",
      already: ["Telling what happened first, next and last", "The tools you use at school today"],
      byEnd: "You’ll spot what changed from long ago to today — and one thing that stayed the same.",
      skillCode: "SS.3.H1 — Life long ago vs. today",
      steps: [
        { id: "c1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "c2", stage: "ready", kind: "checkin",
          prompt: "The time machine is warming up. How does traveling to long ago sound today?",
          simplePrompt: "Ready to visit long ago?",
          choices: [{ t: "Let’s go!", e: "🚀" }, { t: "Curious", e: "🤔" }, { t: "Not sure yet", e: "😌" }],
          hints: [],
          brainWhy: "A tiny check-in helps me pick how we tell today’s story.",
        },
        {
          id: "c3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: Long ago, kids wrote on slates. What do you write on today?",
          simplePrompt: "Long ago: slates. Today you write on…",
          choices: [{ t: "A tablet or paper", e: "📱", correct: true }, { t: "Stone walls", e: "🪨" }, { t: "Nothing, ever", e: "🚫" }],
          reduced: [0, 1],
          hints: ["What’s on your desk at school?"],
          anotherWay: "Slate → paper → tablet. Same job, new tools.",
          feedbackRight: "Then vs. now — you’re thinking like a historian!",
          masteryDelta: 10,
          brainWhy: "Warm-ups start from something you’ve seen before.",
        },
        {
          id: "c4", stage: "learn", kind: "teach",
          title: "Then and now",
          prompt: "Buckle up — here’s today’s story from the time machine.",
          vocab: ["long ago — a time far in the past, before you were born", "historian — a person who studies life in the past"],
          chunks: [
            "Climb in! We’re landing about 150 years ago, in a small town with dirt roads and no electricity.",
            "Meet Ruth, age eight. Her morning: light a candle, carry water from the well, then walk a long road to a one-room school.",
            "Different from your morning? That’s THEN vs. NOW. Tools change — but kids still learn, play and laugh in every time.",
          ],
          visual: { type: "scene", emoji: "🕰️", caption: "About 150 years ago — Ruth’s morning" },
          readAloud:
            "Long ago, about one hundred fifty years back, a girl named Ruth lit a candle, carried water from a well, and walked to a one-room school. Tools change, but kids still learn and play — then and now.",
          hints: [],
          brainWhy: "Story first, facts after — story-shaped telling works best for you.",
        },
        {
          id: "c5", stage: "guided", kind: "guided",
          prompt:
            "Let’s compare one together. I’ll start with THEN: at night, Ruth lit a candle to see. Your turn with NOW: what do you do when a room gets dark?",
          simplePrompt: "Then: Ruth lit a candle. Now: what do you do in a dark room?",
          visual: { type: "scene", emoji: "🏛️", caption: "Then: candlelight · Now: your turn" },
          choices: [{ t: "Flip a light switch", e: "💡", correct: true }, { t: "Wait for morning", e: "🌅" }, { t: "Rub two sticks together", e: "🪵" }],
          reduced: [0, 1],
          hints: ["Look at the wall by your door — what’s there?", "Candles were THEN. Today the light comes on with one tap."],
          anotherWay: "Candle → oil lamp → light switch. Same job — light up the room — newer and newer tools.",
          feedbackRight: "Exactly! Same job, brand-new tool. That’s a then-and-now match!",
          masteryDelta: 10,
          brainWhy: "We compare one together before you go solo. That’s the plan every time.",
        },
        {
          id: "c6", stage: "practice", kind: "order",
          prompt: "Your turn to time-travel: put Ruth’s school morning in the order it happened long ago. Tap the steps.",
          simplePrompt: "Tap in order: walk, write, recite.",
          items: [{ t: "write on a slate", e: "✍️" }, { t: "walk to school", e: "🚶" }, { t: "recite lessons out loud", e: "🗣️" }],
          answer: [1, 0, 2],
          hints: ["What has to happen before Ruth can write anything at school?", "First she walks. Then she writes on her slate. Then she…"],
          anotherWay: "Think about YOUR school morning: get there first, do your work, then share it out loud. Ruth’s order was the same — just older tools.",
          feedbackRight: "Timeline built! Walk, write, recite — you just replayed a morning from long ago.",
          runLine: "🚶 🏫 ✍️ 🗣️ — a school morning, 150 years ago",
          masteryDelta: 12,
          brainWhy: "Timelines put story pieces in order — a historian’s favorite tool.",
        },
        {
          id: "c7", stage: "practice", kind: "mcq",
          prompt: "One more compare. THEN: families rode to town in a wagon pulled by horses. NOW: how do most families get to town?",
          simplePrompt: "Then: horse and wagon. Now: how do families travel?",
          visual: { type: "scene", emoji: "🐴", caption: "Then: wagon wheels on a dirt road" },
          choices: [{ t: "By car or bus", e: "🚗", correct: true }, { t: "By horse and wagon", e: "🐴" }, { t: "They never leave home", e: "🏠" }],
          reduced: [0, 1],
          hints: ["Look at a busy street today — what rolls by?", "Wagons were THEN. Engines are NOW."],
          anotherWay: "Wagon → train → car. Same job — getting to town — faster and faster tools.",
          feedbackRight: "Right! Same trip, new wheels. You’re reading the past like a pro.",
          masteryDelta: 10,
          brainWhy: "Then-and-now pairs are the exact skill on your path this week.",
        },
        {
          id: "c8", stage: "show", kind: "mcq",
          prompt: "Show what you know: Ruth from long ago and you both do ONE of these exactly the same. Which one?",
          simplePrompt: "Which one is the same then AND now?",
          visual: { type: "scene", emoji: "🕰️", caption: "Then and now — what never changed?" },
          noHintPenalty: true,
          choices: [{ t: "Learn and play with friends", e: "🤝", correct: true }, { t: "Watch videos on a tablet", e: "📱" }, { t: "Ride to school in a car", e: "🚗" }],
          reduced: [0, 1],
          hints: ["Which one needs no electricity and no engine — just kids?"],
          anotherWay: "Tools change: slate → tablet, wagon → car. But kids learning and playing together? That’s then AND now.",
          feedbackRight: "That’s the big historian idea — tools change, but kids are kids in every time!",
          masteryDelta: 14,
          isCheck: true,
        },
        {
          id: "c9", stage: "reflect", kind: "reflect",
          prompt: "What made the past come alive for you today?",
          choices: [
            { t: "Ruth’s story", e: "📖" },
            { t: "Building the timeline", e: "🕰️" },
            { t: "Comparing then and now", e: "🔁" },
            { t: "The hints", e: "💡" },
          ],
          reduced: [0, 1],
          hints: [],
        },
        {
          id: "c10", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: true or false — kids long ago never learned or played.",
          simplePrompt: "Did kids long ago learn and play too? True or false: they never did.",
          choices: [{ t: "True" }, { t: "False", correct: true }],
          reduced: [0, 1],
          hints: ["Remember Ruth’s one-room school — and recess games!"],
          anotherWay: "The tools were different — slates, wells, wagons — but kids still learned and played, then AND now.",
          feedbackRight: "Exit ticket: perfect. The time machine will be waiting, historian!",
          masteryDelta: 6,
        },
      ],
      nextUp: "Reading old photographs like a source detective",
      homeworkTie: "Family interview: ask a grown-up one thing that was different when they were eight.",
    },
  },
  {
    id: "chrono.moving-west.v1",
    tutorSlug: "chrono",
    version: 1,
    skillCode: "SS.5.H2",
    graphSkillIds: ["c3.5.D2.His.3"],
    difficultyBand: "on_grade",
    gradeBand: "5",
    lesson: {
      title: "Moving west",
      objective: "Use a timeline and two primary sources to explain why people moved west in the 1840s.",
      why: "When you can read a timeline and a letter together, you can figure out WHY history happened — not just when.",
      already: ["Putting events in order", "Reading a short story for clues"],
      byEnd: "You’ll build the westward timeline and use Amos’s letter to say what pulled families west.",
      skillCode: "SS.5.H2 — Why people moved west (1840s)",
      steps: [
        { id: "cw1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "cw2", stage: "ready", kind: "checkin",
          prompt: "The time machine is set for the 1840s — wagon trails heading west. Ready to ride along?",
          simplePrompt: "Ready for the 1840s?",
          choices: [{ t: "Hitch the wagon!", e: "🐎" }, { t: "Curious", e: "🤔" }, { t: "Tell me more first", e: "📖" }],
          hints: [],
          brainWhy: "A tiny check-in helps me pick how we tell today’s story.",
        },
        {
          id: "cw3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: which year comes first on a timeline — 1830 or 1848?",
          simplePrompt: "Which comes first: 1830 or 1848?",
          choices: [{ t: "1830", e: "🚂", correct: true }, { t: "1848", e: "✨" }, { t: "They’re the same year", e: "❓" }],
          reduced: [0, 1],
          hints: ["Smaller year = earlier time."],
          anotherWay: "Count up: 1830 comes before 1848, so it sits earlier — at the start of the line.",
          feedbackRight: "Earliest first — that’s how a timeline tells its story.",
          masteryDelta: 10,
          brainWhy: "Reading the line comes before building it.",
        },
        {
          id: "cw4", stage: "learn", kind: "teach",
          title: "Story first: one wagon, one letter",
          prompt: "Here’s the story from the trail.",
          vocab: [
            "primary source — words or things from the time itself",
            "pull — the thing waiting at the other end that draws people to move",
          ],
          chunks: [
            // Design Story-mode body (W2 §5.4), verbatim.
            "Sarah's family packed everything into one wagon. Her father read a letter from Uncle Amos out loud twice — the part about land, and the part about gold.",
            "Why would a family leave home for a trail like that? Historians look for the pull — the thing waiting at the other end.",
          ],
          visual: { type: "scene", emoji: "📜", caption: "One wagon, one letter — the 1840s trail west" },
          readAloud:
            "Sarah's family packed everything into one wagon. Her father read a letter from Uncle Amos out loud twice — the part about land, and the part about gold. Historians ask: what was the pull?",
          hints: [],
          brainWhy: "Story first, facts after — story-shaped telling works best for you.",
        },
        {
          id: "cw5", stage: "learn", kind: "teach",
          title: "Now the facts",
          prompt: "Same story, told in facts.",
          chunks: [
            // Design Facts-mode bullets (W2 §5.4), verbatim including the glyphs.
            "• 1840s: ~400,000 people traveled west on overland trails.",
            "• Main pulls: free/cheap farmland, gold (after 1848), a fresh start.",
            "• The journey took 4–6 months by wagon.",
          ],
          visual: { type: "scene", emoji: "🗺️", caption: "The overland trails — four to six months by wagon" },
          readAloud:
            "The facts: in the 1840s about four hundred thousand people traveled west on overland trails. The main pulls were free or cheap farmland, gold after 1848, and a fresh start. The journey took four to six months by wagon.",
          hints: [],
          brainWhy: "Story and facts are two tellings of ONE past — historians keep both.",
        },
        {
          id: "cw6", stage: "guided", kind: "guided",
          prompt: "Let’s read a primary source together — words from the time itself. What is the letter promising families?",
          simplePrompt: "What does the letter promise?",
          visual: AMOS_LETTER,
          choices: [{ t: "Land of their own", e: "🏡", correct: true }, { t: "A faster wagon", e: "🛞" }, { t: "Easy mountains", e: "⛰️" }],
          reduced: [0, 1],
          // Design hint ladder tiers 1 and 2 (W2 §4.5, chrono), verbatim.
          hints: [
            "Restate: what made families leave home for the trail?",
            "You know: the letter mentions 'land of our own'.",
          ],
          // Design hint ladder tier 4 (the worked example), verbatim.
          anotherWay: "Similar case: people moved to cities in the 1900s for jobs — movement follows opportunity.",
          feedbackRight: "That’s reading like a historian — the promise of land pulled families west.",
          masteryDelta: 10,
          brainWhy: "We read one source together before you weigh two on your own.",
        },
        {
          // "See another perspective" (W2 §5.4), mapped honestly: the second
          // authored quote is shown and the learner names its perspective.
          id: "cw7", stage: "practice", kind: "mcq",
          prompt: "Now see another perspective — a trail diary from 1849. What kind of voice is this?",
          simplePrompt: "How does this diary voice feel about the trail?",
          visual: WHITCOMB_DIARY,
          choices: [
            { t: "A doubting voice — the trail is harder than the letters promise", e: "📔", correct: true },
            { t: "A cheering voice — the mountains sound easy", e: "🎉" },
            { t: "A bored voice — nothing is happening", e: "🥱" },
          ],
          reduced: [0, 1],
          hints: ["The letters promised land. What does the diary say the mountains do?"],
          anotherWay: "Line them up: the letter says “land of our own at last”; the diary says wagons are turning back. Hope and doubt, side by side.",
          feedbackRight: "Yes — a doubting voice. Two sources, two perspectives: hope in the letter, hard miles in the diary.",
          masteryDelta: 10,
          brainWhy: "One source is a clue. Two sources are a conversation.",
        },
        {
          // The design's 4-event timeline (W2 §5.4), built by the learner.
          // Event labels and icons verbatim; items shuffled so the order is
          // the learner's work.
          id: "cw8", stage: "practice", kind: "order",
          prompt: "Build the timeline: tap the four events in the order they happened.",
          simplePrompt: "Tap the events, earliest first.",
          items: [
            { t: "1848 Gold found", e: "✨" },
            { t: "1830 Railroads", e: "🚂" },
            { t: "1862 Homestead Act", e: "🏠" },
            { t: "1841 Oregon Trail", e: "📜" },
          ],
          answer: [1, 3, 0, 2],
          hints: ["Earliest year first — find the smallest number.", "1830, then 1841… what comes after that?"],
          anotherWay: "Read just the years: 1830, 1841, 1848, 1862 — the timeline builds itself, smallest to biggest.",
          feedbackRight: "Timeline built! Railroads, the trail, gold, then free homesteads — each event set up the next.",
          runLine: "🚂 1830 → 📜 1841 → ✨ 1848 → 🏠 1862",
          masteryDelta: 12,
          brainWhy: "Timelines put story pieces in order — a historian’s favorite tool.",
        },
        {
          id: "cw9", stage: "show", kind: "mcq",
          // The workbench's full prompt (W2 §4.4, chrono), verbatim.
          prompt: "Why did people move west in the 1840s?",
          simplePrompt: "What pulled families west?",
          noHintPenalty: true,
          choices: [
            { t: "Land of their own, gold after 1848, and a fresh start", e: "🏡", correct: true },
            { t: "The mountains were easy to cross", e: "⛰️" },
            { t: "There was nothing to read at home", e: "📚" },
          ],
          reduced: [0, 1],
          // Design retry-feedback line (W2 §4.6 FBRT chrono), verbatim, as the hint.
          hints: ["Check 1848 on the timeline — something shiny changed everything."],
          anotherWay: "Put the two sources together: the letter promises land, and 1848 adds gold — two pulls, one direction: west.",
          // Design ok-feedback (W2 §4.6 FBOK chrono), verbatim.
          feedbackRight: "You connected the letter to the gold discovery — historians call that corroboration.",
          masteryDelta: 14,
          isCheck: true,
        },
        {
          id: "cw10", stage: "reflect", kind: "reflect",
          prompt: "Which clue brought the 1840s alive for you?",
          choices: [
            { t: "Amos’s letter", e: "📜" },
            { t: "The doubting diary", e: "📔" },
            { t: "Building the timeline", e: "🕰️" },
          ],
          reduced: [0, 1],
          hints: [],
        },
        {
          id: "cw11", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: a primary source is…",
          simplePrompt: "What is a primary source?",
          choices: [
            { t: "Words or things from the time itself — like Amos’s letter", correct: true },
            { t: "A guess someone wrote this year" },
            { t: "Any book with a nice cover" },
          ],
          reduced: [0, 1],
          hints: ["Was Amos there, in the 1840s? That’s the clue."],
          anotherWay: "The letter and the diary were written BY people ON the trail — that’s what makes them primary.",
          feedbackRight: "Exit ticket: perfect. Next stop on the timeline is yours, historian!",
          masteryDelta: 6,
        },
      ],
      nextUp: "Two sources, one event: was the trail worth it?",
      homeworkTie: "Ask a grown-up: has our family ever moved for a fresh start? What was the pull?",
    },
  },
];

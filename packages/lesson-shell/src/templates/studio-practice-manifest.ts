/**
 * studio-practice/v1 manifest: one mapped skill per teaching-studio kind
 * that no registered authored lesson reaches.
 *
 * At 8907560b the client registries implemented 168 tutor-kind studios and
 * the authored catalogue composed 40 of them. Every other kind already had
 * topic-map rows and a working generator; what it lacked was a lesson the
 * selector could pick. Each row here names the skill a practice lesson is
 * compiled for (`studio-practice.ts`):
 *   - `skillId` is a skill of a SERVING skill graph, in that graph's own
 *     spelling, so the planner can target it and the tutor's topic map
 *     resolves it to `kind`;
 *   - it is the lowest-grade such skill that no registered template teaches,
 *     as a target or (through the planner's prerequisite bridges) as a
 *     bridge, so a practice lesson never competes with an authored one and
 *     is directly reachable for its skill;
 *   - `title` and `description` are that skill's own learner-facing title
 *     and "I can" statement from the skill graph, not new copy.
 *
 * Two kinds, Nova's `logic_graph` and `finance_ledger`, are the topic-map
 * kind of no serving skill. On 2026-11-14, at the repository owner's written
 * instruction to build skill maps for them, each gained ONE row that pins its
 * studio in the lesson (`pinnedStudio`, below): the lesson is bound to an
 * existing reviewed Nova skill, and its model step carries a studio segment
 * compiled from a fixed spec, served through the same authored-segment path
 * as an authored lesson's own model (`authored_step_model`). The skill's
 * topic-map kind is unchanged everywhere else. These two rows are generated
 * and NOT yet reviewed by the owner or anyone else; their copy is a separate
 * content-review item (see `studioPracticePinnedLessonsCopy`).
 *
 * A test holds this list to the topic maps and the skill graphs, so a row
 * that stops resolving fails there.
 */
import type { TutorKey } from "@aivo/billing-entitlements";
import type { TeachingSpec } from "../teaching-generators.js";

export interface StudioPracticeEntry {
  tutor: TutorKey;
  /** The studio model kind the lesson mounts. */
  kind: string;
  /** Serving-graph skill id the lesson is bound to. */
  skillId: string;
  /** The skill's grade band in its graph ("PRE_K", "K", "1" … "12"). */
  gradeBand: string;
  /** The skill's short title. */
  title: string;
  /** The skill's learner-facing "I can" statement. */
  description: string;
  /**
   * Only for a kind that is the topic-map kind of no serving skill: the studio
   * is pinned in the lesson instead of resolved from the skill's topic row.
   * `spec` is compiled into the model step's segment at compile time (an
   * authored segment, `modelSource: "authored"`); `source` names where the
   * values were taken from. Without it the studio is resolved for `skillId`
   * through the tutor's topic map, as for every other row.
   */
  pinnedStudio?: { spec: TeachingSpec; source: string };
}

export const STUDIO_PRACTICE_MANIFEST: readonly StudioPracticeEntry[] = [
  { tutor: "atlas", kind: "atlas_climate_chart", skillId: "aivo.geography.3.compare-two-biomes", gradeBand: "3", title: "Compare conditions in two biomes", description: "I can use temperature and rain records to explain why two landscapes support different kinds of living things." },
  { tutor: "atlas", kind: "atlas_decision_matrix", skillId: "aivo.geography.1.site-class-item", gradeBand: "1", title: "Choose a place for a new classroom item", description: "I can pick a spot on our room map for a new item and show how people would get to it or use it." },
  { tutor: "atlas", kind: "atlas_elevation", skillId: "aivo.geography.1.observe-water-flow", gradeBand: "1", title: "Track a trickle downhill", description: "I can find where water will go on a sloped tray and put a marker where it pools." },
  { tutor: "atlas", kind: "atlas_flow_chain", skillId: "aivo.geography.2.sequence-water-cycle", gradeBand: "2", title: "Build water's path as a loop", description: "I can use arrows to connect pictures of water going into the air, forming clouds, falling, and gathering again." },
  { tutor: "atlas", kind: "atlas_lat_long", skillId: "aivo.geography.2.name-continents-oceans", gradeBand: "2", title: "Find continents and oceans on a world map", description: "I can find the world's large land and water areas when I hear or see their names." },
  { tutor: "atlas", kind: "atlas_population", skillId: "aivo.geography.6.calculate-population-density", gradeBand: "6", title: "Calculate how much space populations share", description: "I can calculate how many people live per unit of area and use that measure to compare two countries without assuming everyone lives at that density." },
  { tutor: "atlas", kind: "atlas_region_compare", skillId: "aivo.geography.2.compare-two-communities", gradeBand: "2", title: "Compare daily places in two communities", description: "I can show one thing two communities share and two ways their places or travel differ." },
  { tutor: "atlas", kind: "atlas_route", skillId: "aivo.geography.K.follow-two-step-route", gradeBand: "K", title: "Take two stops in order", description: "I can use two picture clues to move through a route with help or move a figure along it." },
  { tutor: "cadence", kind: "chord_stack", skillId: "aivo.music.3.one-or-two-sounds", gradeBand: "3", title: "Distinguish a single note from a pair", description: "I can notice whether a sound holds one pitch or two different pitches together." },
  { tutor: "cadence", kind: "context_listening", skillId: "ncas.music.k2.connect.cultures", gradeBand: "K", title: "Connect music to people and cultures", description: "I can share a song from my family or another culture." },
  { tutor: "cadence", kind: "ensemble_parts", skillId: "aivo.music.3.maintain-ostinato", gradeBand: "3", title: "Protect a repeated rhythm against contrast", description: "I can keep a short pattern returning while a different rhythm sounds beside it." },
  { tutor: "cadence", kind: "expression_compare", skillId: "aivo.music.K.match-dynamic-cards", gradeBand: "K", title: "Separate loudness from speed", description: "I can choose a picture for how loud a clip sounds or how closely its beats follow each other." },
  { tutor: "cadence", kind: "form_map", skillId: "aivo.music.1.move-to-sections", gradeBand: "1", title: "Notice a new musical section", description: "I can give a new part of a piece its own movement." },
  { tutor: "cadence", kind: "listening_map", skillId: "aivo.music.K.move-to-changes", gradeBand: "K", title: "Respond when a musical feature changes", description: "I can switch between two moves when a new sound cue comes on." },
  { tutor: "cadence", kind: "pitch_contour", skillId: "aivo.music.K.compare-two-pitches", gradeBand: "K", title: "Notice a note moving higher or lower", description: "I can show which way the second note moves." },
  { tutor: "cadence", kind: "practice_loop", skillId: "aivo.music.8.faster-syncopation", gradeBand: "8", title: "Preserve small subdivisions in a syncopated passage", description: "I can keep sixteenth-note placements consistent at a tempo I choose for performance." },
  { tutor: "cadence", kind: "rehearsal_log", skillId: "aivo.music.5.revise-after-feedback", gradeBand: "5", title: "Document a composition revision", description: "I can use a helpful suggestion to make a specific musical change." },
  { tutor: "cadence", kind: "staff_reader", skillId: "aivo.music.2.place-notes-staff", gradeBand: "2", title: "Represent relative pitch on a small staff", description: "I can give higher sounds higher places on a music line chart." },
  { tutor: "cadence", kind: "track_mixer", skillId: "aivo.music.4.arrange-loops-digital", gradeBand: "4", title: "Shape a piece from repeating audio", description: "I can turn loops into a piece with a planned opening, development, and finish." },
  { tutor: "cadence", kind: "vocal_phrase", skillId: "aivo.music.2.new-lyrics-known-tune", gradeBand: "2", title: "Give a song a different line", description: "I can give a familiar tune new words that fit its sound pattern." },
  { tutor: "chrono", kind: "chrono-cause-consequence", skillId: "c3.k2.D2.His.14", gradeBand: "K", title: "Why did it happen?", description: "I can think of or pick a reason that might explain something that happened before." },
  { tutor: "chrono", kind: "chrono-claim-check", skillId: "aivo.social-studies.4.ad-tricks-spot", gradeBand: "4", title: "See through the ad", description: "I can spot the tricks an ad uses to push me and restate only its facts." },
  { tutor: "chrono", kind: "chrono-economic-choice", skillId: "aivo.social-studies.K.count-tokens-to-buy", gradeBand: "K", title: "Pay the posted price", description: "I can count out the right number of tokens to pay for something in our class store." },
  { tutor: "chrono", kind: "chrono-place-map", skillId: "aivo.social-studies.K.classroom-map-cards", gradeBand: "K", title: "Match places on a classroom map", description: "I can put pictures of our classroom spots where they belong on a simple map." },
  { tutor: "compass", kind: "compass_money_ledger", skillId: "aivo.life.K.exchange-coin-item", gradeBand: "K", title: "Understand a simple payment exchange", description: "I can give a pretend payment and receive the item it is meant to buy." },
  { tutor: "compass", kind: "compass_plan_timeline", skillId: "aivo.executive-function.K.check-whats-next", gradeBand: "K", title: "Find the next part of the day", description: "I can use my picture schedule to see what comes after this activity." },
  { tutor: "compass", kind: "compass_safe_choice", skillId: "aivo.life.K.avoid-danger-labels", gradeBand: "K", title: "Use a warning picture to choose distance", description: "I can notice a hazard symbol and ask a helper before going near the marked item." },
  { tutor: "compass", kind: "compass_sort_rules", skillId: "aivo.executive-function.K.match-the-photo", gradeBand: "K", title: "Restore a familiar space", description: "I can put things where the finished-space picture shows they belong." },
  { tutor: "echo", kind: "aac_board", skillId: "asha.early.aac.request", gradeBand: "PRE_K", title: "Request items via AAC", description: "I can use a symbol, picture, or device to ask for something I want." },
  { tutor: "echo", kind: "direction_scene", skillId: "ccss-ela.K.SL.3", gradeBand: "K", title: "Ask for the help I need", description: "I can choose a help question and show my answer when someone asks about the problem." },
  { tutor: "echo", kind: "listening_timeline", skillId: "ccss-ela.K.SL.2", gradeBand: "K", title: "Ask about something missing from a story", description: "I can show what I found out from a story and use a card or question when I need help." },
  { tutor: "echo", kind: "message_composer", skillId: "aivo.speech.7.strategy-phone-calls", gradeBand: "7", title: "Check what worked on a practice call", description: "I can plan a way to communicate on a call and use a private check-in to decide what helped." },
  { tutor: "echo", kind: "phrase_contour", skillId: "aivo.speech.k.easy-first-sounds", gradeBand: "K", title: "Explore a comfortable way to start", description: "I can point to or try a gentle way to start a word if I want to." },
  { tutor: "echo", kind: "semantic_map", skillId: "asha.early.vocab.core", gradeBand: "PRE_K", title: "Use a core vocabulary set", description: "I can use a small set of go-to words and signs across activities." },
  { tutor: "echo", kind: "sentence_builder", skillId: "asha.speech.1.grammar", gradeBand: "1", title: "Use regular plural forms", description: "I can add -s to a word to talk about more than one, like 'cats' and 'dogs'." },
  { tutor: "echo", kind: "story_sequence", skillId: "asha.early.narrate.event", gradeBand: "PRE_K", title: "Tell what happened today", description: "I can tell or sign one thing that happened today, in order." },
  { tutor: "forge", kind: "forge_circuit", skillId: "aivo.engineering.3.build-paperclip-switch", gradeBand: "3", title: "Make a paperclip control", description: "I can make a lamp turn on and off by swinging a metal tab across a gap." },
  { tutor: "forge", kind: "forge_mechanism", skillId: "aivo.engineering.1.lever-lift-books", gradeBand: "1", title: "Push down to lift up", description: "I can make a board raise a small book when I push its other end down." },
  { tutor: "forge", kind: "forge_structure", skillId: "aivo.engineering.k.pick-steady-base", gradeBand: "K", title: "Pick a base that stays put", description: "I can test which block helps the same tower stay put." },
  { tutor: "harmony", kind: "consent_check", skillId: "aivo.sel.k.ask-to-join-play", gradeBand: "K", title: "Ask to join a game", description: "I can show a group I want to play, with my words, my sign, my card, or a toy I bring." },
  { tutor: "harmony", kind: "conversation_repair", skillId: "aivo.sel.2.specific-compliment", gradeBand: "2", title: "Give a real compliment", description: "I can thank or praise a classmate for the exact thing they did." },
  { tutor: "harmony", kind: "decision_board", skillId: "aivo.sel.k.pick-a-pictured-fix", gradeBand: "K", title: "Pick a fix for a small problem", description: "I can look at two picture fixes and point to the one I will try." },
  { tutor: "harmony", kind: "goal_plan", skillId: "aivo.sel.1.daily-goal-card", gradeBand: "1", title: "Pick a goal for today", description: "I can choose one small goal in the morning and check at the end of the day if I did it." },
  { tutor: "harmony", kind: "negotiation_table", skillId: "casel.k2.relationship.share", gradeBand: "K", title: "Take turns and share", description: "I can take turns and share with a partner during play." },
  { tutor: "harmony", kind: "perspective_board", skillId: "aivo.sel.k.choose-helping-action", gradeBand: "K", title: "Pick a way to help", description: "I can pick the helping card that fits what a child in a picture needs." },
  { tutor: "harmony", kind: "request_composer", skillId: "aivo.sel.2.match-helpers-problems", gradeBand: "2", title: "Know who helps with what", description: "I can match a problem to the school adult whose job is to help with it." },
  { tutor: "harmony", kind: "setting_guide", skillId: "aivo.sel.k.switch-on-signal", gradeBand: "K", title: "Switch when the signal comes", description: "I can stop my activity and start cleaning up when I see or hear the signal." },
  { tutor: "harmony", kind: "share_check", skillId: "aivo.sel.4.block-report-tell", gradeBand: "4", title: "Pick the right online response", description: "I can match an unkind or unsafe online moment to the response that fits it." },
  { tutor: "harmony", kind: "strength_evidence", skillId: "aivo.sel.k.show-likes-dislikes", gradeBand: "K", title: "Show what I like", description: "I can use thumbs-up and thumbs-down spots to show things I like and things I do not." },
  { tutor: "lingua", kind: "lingua_composer", skillId: "aivo.world-languages.1.greeting-card-name", gradeBand: "1", title: "Make a short greeting card", description: "I can put my name and a word from my new language on a card by writing, typing, or choosing word tiles." },
  { tutor: "lingua", kind: "lingua_entry_map", skillId: "aivo.world-languages.k.spot-language-around", gradeBand: "K", title: "Tag a place where you notice the language", description: "I can put a sticker on a picture of a place where I have seen or heard my new language." },
  { tutor: "lingua", kind: "lingua_form_builder", skillId: "aivo.world-languages.3.compare-plural-politeness", gradeBand: "3", title: "Notice what changes between two examples", description: "I can use two pairs of words or phrases to show how my languages handle more than one thing or speak respectfully to someone." },
  { tutor: "lingua", kind: "lingua_listening_timeline", skillId: "aivo.world-languages.k.follow-one-step-commands", gradeBand: "K", title: "Move when you hear a classroom cue", description: "I can point to an action card or make the move that goes with a classroom word I hear." },
  { tutor: "lingua", kind: "lingua_mediation_bridge", skillId: "aivo.world-languages.k.match-culture-pictures", gradeBand: "K", title: "Match two objects used for the same job", description: "I can put together pictures of things people in two places use for the same kind of activity." },
  { tutor: "lingua", kind: "lingua_script_board", skillId: "aivo.world-languages.1.match-symbols-sounds", gradeBand: "1", title: "Find the written sign for a sound or meaning", description: "I can sort symbols by pointing to the sound or picture each goes with." },
  { tutor: "lingua", kind: "lingua_speech_rehearsal", skillId: "aivo.world-languages.k.perform-song-gestures", gradeBand: "K", title: "Show your part in a class rhyme", description: "I can use a move, sign, voice, or talk button to take my part when our class shares a rhyme." },
  { tutor: "lingua", kind: "lingua_text_reader", skillId: "aivo.world-languages.2.match-sentences-pictures", gradeBand: "2", title: "Find the page that fits a written sentence", description: "I can use two clues in a short line to pick the picture that fits it." },
  { tutor: "muse", kind: "artwork_context", skillId: "aivo.art.1.match-art-purpose", gradeBand: "1", title: "Discover what an artwork does", description: "I can show how a picture or object might help people celebrate, remember, or decorate." },
  { tutor: "muse", kind: "collage_board", skillId: "aivo.art.K.arrange-before-gluing", gradeBand: "K", title: "Try picture positions", description: "I can move picture pieces around until I like where they go." },
  { tutor: "muse", kind: "color_lab", skillId: "aivo.art.K.mix-two-primaries", gradeBand: "K", title: "Discover a new paint color", description: "I can make a color surprise from two paints and show which color appeared." },
  { tutor: "muse", kind: "critique_board", skillId: "ncas.arts.k2.respond.connect", gradeBand: "K", title: "Talk about feelings and meaning in art", description: "I can tell what an artwork or story makes me feel and what it might mean." },
  { tutor: "muse", kind: "drawing_stages", skillId: "aivo.art.K.draw-named-lines", gradeBand: "K", title: "Make three line paths", description: "I can send my crayon along a road, a bend, and a zigzag." },
  { tutor: "muse", kind: "form_builder", skillId: "aivo.art.1.build-standing-sculpture", gradeBand: "1", title: "Make a sculpture balance", description: "I can help my sculpture stand without someone holding it." },
  { tutor: "muse", kind: "frame_sequence", skillId: "aivo.art.3.frame-with-viewfinder", gradeBand: "3", title: "Explore what a frame includes", description: "I can decide which part of a scene deserves to stay in my picture." },
  { tutor: "muse", kind: "layout_hierarchy", skillId: "aivo.art.3.draw-digitally-basics", gradeBand: "3", title: "Control and save a digital drawing", description: "I can recover a digital mark and keep a drawing I can find again." },
  { tutor: "muse", kind: "plan_model", skillId: "aivo.art.2.plan-then-build", gradeBand: "2", title: "Use a plan during making", description: "I can give myself a picture or materials guide and check it as I build." },
  { tutor: "muse", kind: "portfolio_curation", skillId: "aivo.art.K.add-second-sitting", gradeBand: "K", title: "Continue yesterday's artwork", description: "I can find my started art and give it something more." },
  { tutor: "muse", kind: "print_matrix", skillId: "aivo.art.1.repeat-simple-pattern", gradeBand: "1", title: "Keep a two-part pattern going", description: "I can make a strip that goes one kind, another kind, again and again." },
  { tutor: "muse", kind: "weave_loom", skillId: "aivo.art.K.join-clay-pieces", gradeBand: "K", title: "Make clay parts hold together", description: "I can turn two clay bits into one piece that stays together." },
  { tutor: "nova", kind: "area_model", skillId: "ccss-math.3.MD.C.5", gradeBand: "3", title: "What area means", description: "I can tell how much flat space a shape takes up by covering it with same-size squares." },
  { tutor: "nova", kind: "array", skillId: "ccss-math.2.G.A.2", gradeBand: "2", title: "Cover a rectangle with squares", description: "I can fill a rectangle with same-size squares in rows and columns and count them all." },
  { tutor: "nova", kind: "circle_measure", skillId: "ccss-math.7.G.B.4", gradeBand: "7", title: "Circumference and circle area", description: "I can use the two circle formulas in problems and show how the area formula grows out of the circumference." },
  { tutor: "nova", kind: "count_compare", skillId: "ccss-math.K.CC.B.4b", gradeBand: "K", title: "The last number counted tells how many", description: "I can count a group and show that the last number counted tells how many there are." },
  { tutor: "nova", kind: "data_display", skillId: "ccss-math.K.MD.B.3", gradeBand: "K", title: "Sort and count categories", description: "I can put things into groups and count each group." },
  { tutor: "nova", kind: "expression", skillId: "ccss-math.5.OA.A.1", gradeBand: "5", title: "Expressions with grouping symbols", description: "I can work out an expression by doing what is inside the parentheses, brackets, or braces first." },
  { tutor: "nova", kind: "fraction_ops", skillId: "ccss-math.3.NF.A.3a", gradeBand: "3", title: "When two fractions are the same number", description: "I can show that two fractions are equal when they cover the same amount or land on the same spot." },
  { tutor: "nova", kind: "function_family", skillId: "ccss-math.8.EE.C.8a", gradeBand: "8", title: "A system's solution is a crossing point", description: "I can explain why the answer to two linear equations at once is where their lines meet." },
  { tutor: "nova", kind: "matrix_grid", skillId: "ccss-math.HSA.REI.C.8", gradeBand: "9", title: "Package a linear system as a matrix equation", description: "I can arrange a system’s coefficients so one matrix equation expresses all of its equations." },
  { tutor: "nova", kind: "measurement", skillId: "ccss-math.K.MD.A.1", gradeBand: "K", title: "Describe measurable attributes", description: "I can talk about how long, how heavy, or how big things are." },
  { tutor: "nova", kind: "open_line", skillId: "ccss-math.1.NBT.A.1", gradeBand: "1", title: "Count, read, and write numbers to 120", description: "I can keep counting up to 120 from any number, read the numerals, and write or build them." },
  { tutor: "nova", kind: "pattern", skillId: "ccss-math.2.NBT.A.2", gradeBand: "2", title: "Count and skip-count within 1000", description: "I can count up through 1000 and jump-count by fives, tens, and hundreds." },
  { tutor: "nova", kind: "place_value", skillId: "ccss-math.K.NBT.A.1", gradeBand: "K", title: "Compose and decompose teen numbers (11–19)", description: "I can show that 14 is 1 ten and 4 ones." },
  { tutor: "nova", kind: "probability", skillId: "ccss-math.7.SP.C.6", gradeBand: "7", title: "Probability from long-run data", description: "I can estimate an event's chance by running it many times, and predict counts from a known chance." },
  { tutor: "nova", kind: "proof_steps", skillId: "ccss-math.8.G.A.5", gradeBand: "8", title: "Angle arguments", description: "I can argue, not just measure, why triangle angles total a straight line and why matching angles appear at parallel lines." },
  { tutor: "nova", kind: "rate_of_change", skillId: "ccss-math.HSF.IF.B.6", gradeBand: "9", title: "Measure change over an interval", description: "I can describe how much an output changes per input unit between two chosen points." },
  { tutor: "nova", kind: "ratio_table", skillId: "ccss-math.4.MD.A.1", gradeBand: "4", title: "Units within one system", description: "I can tell how units in the same measuring system relate and fill in a table that converts bigger units to smaller ones." },
  { tutor: "nova", kind: "right_triangle", skillId: "ccss-math.8.G.B.7", gradeBand: "8", title: "Apply the Pythagorean theorem", description: "I can use a² + b² = c² to find a missing side length of a right triangle." },
  { tutor: "nova", kind: "shape_attributes", skillId: "ccss-math.K.G.A.1", gradeBand: "K", title: "Identify and name basic shapes", description: "I can name circles, squares, triangles, rectangles, and other shapes." },
  { tutor: "nova", kind: "solid_figure", skillId: "ccss-math.6.G.A.4", gradeBand: "6", title: "Nets and surface area", description: "I can unfold a solid into a flat net and add up the net's faces to get the surface area." },
  { tutor: "nova", kind: "tape_diagram", skillId: "ccss-math.1.OA.A.1", gradeBand: "1", title: "Add and subtract within 20", description: "I can solve word problems by adding or subtracting numbers up to 20." },
  { tutor: "nova", kind: "transformation", skillId: "ccss-math.7.G.A.1", gradeBand: "7", title: "Scale drawings", description: "I can read real sizes off a scale drawing and redraw the figure using a different scale." },
  { tutor: "nova", kind: "unit_circle", skillId: "ccss-math.HSF.TF.A.1", gradeBand: "9", title: "Measure a turn with a unit-circle arc", description: "I can use the distance traveled around a unit circle to describe an angle." },
  { tutor: "nova", kind: "vector_plane", skillId: "ccss-math.HSN.CN.A.1", gradeBand: "9", title: "Work with the number whose square is negative one", description: "I can keep track of a real part and an imaginary part when a square root goes beyond the real numbers." },
  // Pinned-studio rows (2026-11-14, owner instruction "Build the skill maps to
  // support them"). Generated, not owner-reviewed. The spec values are copied
  // as literals from the named NOVA_PROPOSED_TOPICS entry of the generated
  // crosswalk (packages/lesson-shell/src/nova-topic-crosswalk.ts), which is
  // not read at runtime. The skills keep their topic-map kinds (7.RP.A.3:
  // ratio_table, HSF-BF.A.2: pattern) outside these two lessons.
  {
    tutor: "nova", kind: "finance_ledger", skillId: "ccss-math.7.RP.A.3", gradeBand: "7", title: "Multistep percent problems", description: "I can chain proportional steps to solve problems about tax, tips, discounts, interest, and percent change.",
    // Source: NOVA_PROPOSED_TOPICS "M20:discount_tax".
    pinnedStudio: { spec: { kind: "finance_ledger", focus: "discount_tax", priceCents: 4000, discountBasisPoints: 2500, taxBasisPoints: 800 }, source: "NOVA_PROPOSED_TOPICS M20:discount_tax" },
  },
  {
    tutor: "nova", kind: "logic_graph", skillId: "ccss-math.HSF.BF.A.2", gradeBand: "9", title: "Connect sequence rules with repeated change", description: "I can switch between finding a term directly and finding it from the term before it.",
    // Source: NOVA_PROPOSED_TOPICS "M19:recursion_trace".
    pinnedStudio: { spec: { kind: "logic_graph", focus: "recursion_trace", a1: 3, add: 4, n: 5 }, source: "NOVA_PROPOSED_TOPICS M19:recursion_trace" },
  },
  { tutor: "pixel", kind: "access_control", skillId: "csta.1A-IC-18.privacy", gradeBand: "K", title: "Finish a pretend sign-in safely", description: "I can keep a pretend sign-in card in its safe place and leave a shared device ready for the next person." },
  { tutor: "pixel", kind: "algorithm_trace", skillId: "csta.3A-AP-15", gradeBand: "9", title: "Design algorithms with composite data", description: "I can design an algorithm that uses lists, dictionaries, or objects." },
  { tutor: "pixel", kind: "change_review", skillId: "csta.depth.2.AP.15", gradeBand: "2", title: "Describe how I built and improved my program", description: "I can use the right coding words to describe the steps I took and the choices I made while building my program." },
  { tutor: "pixel", kind: "data_query", skillId: "csta.1A-DA-06", gradeBand: "K", title: "Show one collection two ways", description: "I can turn our toy choices into picture rows and a block chart that tell the same story." },
  { tutor: "pixel", kind: "data_structure", skillId: "csta.1A-DA-05.file-actions", gradeBand: "K", title: "Keep a copy and clear a practice file", description: "I can keep a second pretend project and clear away a practice file I no longer need." },
  { tutor: "pixel", kind: "device_bench", skillId: "csta.2-CS-02", gradeBand: "6", title: "Connect a sensor reading to another component", description: "I can assemble a small sensing project that moves a reading through code to another device or display." },
  { tutor: "pixel", kind: "model_eval", skillId: "csta.1A-DA-07", gradeBand: "K", title: "Make a guess from a chart", description: "I can use the tallest and shortest parts of a picture chart to make a careful guess about the next choice." },
  { tutor: "pixel", kind: "module_contract", skillId: "csta.2-AP-13.decomposition", gradeBand: "6", title: "Divide a program by responsibility", description: "I can turn a program request into smaller jobs with clear inputs and results for each job." },
  { tutor: "pixel", kind: "network_path", skillId: "csta.1A-CS-02", gradeBand: "K", title: "Match a computer part to its job", description: "I can match a screen, keyboard, switch, and speaker to what each helps me do." },
  { tutor: "pixel", kind: "text_trace", skillId: "csta.1A-AP-09", gradeBand: "K", title: "Keep a toy score in a memory box", description: "I can use a number card to keep a toy score and swap the card when the score changes." },
  { tutor: "pixel", kind: "ui_event_flow", skillId: "csta.1A-CS-01.software", gradeBand: "K", title: "Choose a tool that fits the task", description: "I can choose a drawing or sound tool for a classroom idea and try a setting that helps me use it." },
  { tutor: "sage", kind: "letter_formation", skillId: "prek.writing.make-a-mark", gradeBand: "PRE_K", title: "Use marks to share an idea", description: "I can draw, trace, or make marks to share an idea." },
  { tutor: "sage", kind: "morpheme_builder", skillId: "ccss-ela.K.L.4b", gradeBand: "K", title: "Word endings and beginnings as clues", description: "I can use little add-ons like -ed, -s, or un- to help me guess what a new word means." },
  { tutor: "sage", kind: "phrase_reader", skillId: "ccss-ela.1.RF.4c", gradeBand: "1", title: "Does that word make sense here?", description: "I can catch a reading mistake because the sentence stops making sense, and go back to fix it." },
  { tutor: "sage", kind: "print_tracker", skillId: "ccss-ela.K.RF.1", gradeBand: "K", title: "Print concepts", description: "I can show how books and writing work — left to right, top to bottom, page by page." },
  { tutor: "sage", kind: "revision_lab", skillId: "ccss-writing.K.W.5", gradeBand: "K", title: "Make your writing stronger with help", description: "I can listen to questions about my writing and add a detail that makes it better." },
  { tutor: "sage", kind: "sentence_builder", skillId: "ccss-writing.K.L.1", gradeBand: "K", title: "Put your words together the right way", description: "I can put my words together the right way when I speak or write my ideas." },
  { tutor: "sage", kind: "writing_planner", skillId: "ccss-writing.K.W.1", gradeBand: "K", title: "Opinion writing: state a topic and an opinion", description: "I can draw, dictate, or write to tell what book I like and why." },
  { tutor: "spark", kind: "circuit_bench", skillId: "ngss.3-PS2-3", gradeBand: "3", title: "Ask how magnets and static act at a distance", description: "I can ask cause-and-effect questions about magnets or static electricity working without touching." },
  { tutor: "spark", kind: "earth_cycle", skillId: "ngss.K-ESS2-1", gradeBand: "K", title: "Watch and chart the weather", description: "I can help keep a weather chart and show the kinds of weather that come back again and again." },
  { tutor: "spark", kind: "energy_bar", skillId: "ngss.K-PS3-1", gradeBand: "K", title: "Observe sunlight's warming effect", description: "I can show how sunlight makes things on Earth warmer." },
  { tutor: "spark", kind: "food_web", skillId: "ngss.K-ESS2-2", gradeBand: "K", title: "Living things change their surroundings", description: "I can show how a plant or animal changes the place it lives to get what it needs." },
  { tutor: "spark", kind: "inheritance_lab", skillId: "ngss.1-LS3-1", gradeBand: "1", title: "Young look like their parents, mostly", description: "I can show that young plants and animals look much like their parents but not exactly the same." },
  { tutor: "spark", kind: "measurement_lab", skillId: "aivo.science.k.measure-with-cubes", gradeBand: "K", title: "Measure length with snap cubes", description: "I can line up snap cubes along an object and show how many cubes long it is." },
  { tutor: "spark", kind: "reaction_ledger", skillId: "ngss.5-PS1-4", gradeBand: "5", title: "Did mixing make something new?", description: "I can test whether mixing two substances makes a new substance or just a mixture." },
  { tutor: "spark", kind: "rock_record", skillId: "ngss.2-ESS1-1", gradeBand: "2", title: "Fast and slow Earth changes", description: "I can use information from different sources to show that some Earth changes happen quickly and some take a very long time." },
  { tutor: "spark", kind: "sky_model", skillId: "ngss.1-ESS1-1", gradeBand: "1", title: "Patterns of the sun, moon, and stars", description: "I can describe sky patterns that repeat, like the sun rising and setting." },
  { tutor: "spark", kind: "wave_lab", skillId: "ngss.1-PS4-1", gradeBand: "1", title: "Vibrations make sound", description: "I can show that things that make sound shake (vibrate), and that sound can make things shake." },
  { tutor: "vigor", kind: "decision_scene", skillId: "aivo.physical-education.k.belly-breaths-cue", gradeBand: "K", title: "Try a breathing picture cue", description: "I can use a picture to try three gentle belly breaths when I want a pause." },
  { tutor: "vigor", kind: "label_compare", skillId: "aivo.physical-education.3.find-serving-size", gradeBand: "3", title: "Separate a serving from the whole package", description: "I can find the label numbers that tell how much counts as a serving and how many fit in the container." },
  { tutor: "vigor", kind: "object_trajectory", skillId: "aivo.physical-education.k.toss-beanbag-underhand", gradeBand: "K", title: "Send a bag toward a big target", description: "I can swing a hand low to send a soft bag toward a marked spot." },
  { tutor: "vigor", kind: "rhythm_sequence", skillId: "aivo.physical-education.k.stay-active-song", gradeBand: "K", title: "Choose ways to move with music", description: "I can pick movements I enjoy and keep joining the game as the song changes." },
  { tutor: "vigor", kind: "tactics_board", skillId: "aivo.physical-education.k.follow-picture-rules", gradeBand: "K", title: "Use game rule pictures while playing", description: "I can look at our picture rules to know what to do during a game." },
];

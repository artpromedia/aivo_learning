/**
 * Music, PreK — Fall 2026 (K12-5, Cadence).
 *
 * Drum Circle: a hand drum each, a shaker, and a player with a familiar
 * steady-beat song and a freeze game. Three skills from
 * `k12w5-prek-music`:
 *   1. aivo.music.prek.copy-one-move — copy one clap or stomp right after
 *      a model;
 *   2. aivo.music.prek.pat-steady-beat — pat a steady beat on knees or a
 *      drum along with a familiar song for eight beats;
 *   3. aivo.music.prek.move-and-freeze — move when the music plays, freeze
 *      when it stops.
 *
 * Beat and timing judgements are adult-judged approximations in play, never
 * metronomic scores; hearing access is noted and every listening task has a
 * vibration or visual alternative. Stillness is a game move, never a demand.
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import { PREK_DATE, choices, labeledCards, observationRubric, play, prekLevelAdaptations, sealPreKPack, sequenceStrip } from "./prek-shared.js";

const copyMove = "aivo.music.prek.copy-one-move";
const steadyBeat = "aivo.music.prek.pat-steady-beat";
const moveFreeze = "aivo.music.prek.move-and-freeze";
const CTX = "drum-circle";

const assets: Asset[] = [
  labeledCards("instruments", [{ label: "Drum", fill: "#c98b4a" }, { label: "Shaker", fill: "#9c6" }, { label: "Knees", fill: "#e9d2b4" }], "Three ways to make a beat: a hand drum, a shaker and patting your knees."),
  labeledCards("moves", [{ label: "Clap", fill: "#fff3b0" }, { label: "Stomp", fill: "#f7c5b8" }, { label: "Tap", fill: "#cfe3f5" }], "Three single moves: a clap, a stomp and a tap on the drum."),
  sequenceStrip("beat-dots", ["1", "2", "3", "4"], "Four beat dots in a row for the steady-beat song."),
  labeledCards("go-stop", [{ label: "GO (music on)", fill: "#d4edda" }, { label: "FREEZE (music off)", fill: "#f7c5b8" }], "A green GO card for music on and a red FREEZE card for music off."),
];

const activities: Activity[] = [
  play({
    id: "music-prek-orient", title: "Welcome to drum circle",
    skillId: copyMove, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["instruments"],
    prompt: "Adult: hand out drums. 'Drum circle! We copy, we pat, we move and freeze.' Today you only watch: does the child copy one clap, pat along with the song, and move and freeze with the music? Record independent, prompted, partner-assisted or not observed. Note hearing access; a learner with limited hearing gets the vibration drum and the visual GO card.",
  }, [
    "Adult: drums out. 'We copy, pat, move and freeze.' Today we only watch.",
    "Adult: 'Drum circle!'",
    "Adult: drum in reach; nothing to answer yet.",
    "Place a drum under the learner's hands; record engagement only.",
  ], CTX),

  // ── copy one move ──
  play({
    id: "music-prek-copy-instruction", title: "One clap, your clap",
    skillId: copyMove, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["moves"],
    prompt: "Adult: 'Watch me.' Clap once. Hold your hands still. Another adult claps once back. 'One clap, one clap back.' Stomp once; the other adult stomps once. 'Any one move, then you do the same one.'",
  }, [
    "Adult: clap once; a grown-up claps once back. Stomp; stomp back. 'Same move back.'",
    "Adult: clap. Clap back.",
    "Adult: one clear clap, then stillness, then the partner's clap; drum taps shown too.",
    "Clap once with a clear pause, and have a partner clap once back; show a drum tap the same way. Let the learner watch or pass.",
  ], CTX),
  play({
    id: "music-prek-copy-guided", title: "Copy my clap",
    skillId: copyMove, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["moves"],
    prompt: "Adult: clap once and hold still. Wait. If nothing comes, gently bring the child's hands together once and record partner-assisted. Then ask 'What did we do?'",
    choices: choices(["Clap", "Stomp", "Tap"], 0),
  }, [
    "Adult: clap once. Hold still. Wait.",
    "Adult: clap. Wait.",
    "Adult: clap once; a drum tap, switch press or tray slap back counts.",
    "Clap once in view and wait; the drum is under the learner's hands. Record the level before guiding.",
  ], CTX),
  play({
    id: "music-prek-copy-independent", title: "Four moves, four copies",
    skillId: copyMove, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["moves"],
    prompt: "Adult: clap, stomp, tap the drum, clap, one at a time with a pause after each. Record independent when three of four are matched with no further cue. Then ask which move used feet.",
    choices: choices(["Stomp", "Clap", "Tap"], 0),
  }, [
    "Adult: one move, pause, wait. Four times.",
    "Adult: move. Wait. Four times.",
    "Adult: any matching action the child can make counts, including a switch press for a clap.",
    "Four single models with pauses; drum in reach; record each level.",
  ], CTX),
  play({
    id: "music-prek-copy-independent-match", title: "Which move did I make?",
    skillId: copyMove, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["moves"],
    prompt: "Adult: make one move, then hold out the move cards. The child copies the move and places or points to its card.",
    choices: [
      { id: "mv-clap", label: "I clapped", value: "Clap", correct: true },
      { id: "mv-stomp", label: "I stomped", value: "Stomp", correct: true },
      { id: "mv-tap", label: "I tapped the drum", value: "Tap", correct: true },
    ],
  }, [
    "Adult: one move. 'Which card?' Copy and place.",
    "Adult: move. 'Which?'",
    "Adult: the child drags or points move-then-card.",
    "Make one move, hold the cards in reach; wait for a copy or a reach. Record the level.",
  ], CTX),
  play({
    id: "music-prek-copy-formative", title: "Copied right after?",
    skillId: copyMove, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["moves"],
    prompt: "Adult: stomp once and wait. A single stomp (or the child's own version) right after means steady-beat patting comes next. Needing hands guided means more one-move echo games. Record the observation level.",
    choices: choices(["One matching move alone", "Matched after hands were guided", "No move today"], 0),
    rubric: observationRubric(
      ["copies one modeled move", "A single matching action after three of four models with no further cue", "Matches after the adult positions the hands or repeats the model."],
      ["matches", "Models matched with one action.", "Fewer than two of four.", "Two.", "Three or four."],
    ),
  }, [
    "Adult: stomp once. Wait.",
    "Adult: stomp. Wait.",
    "Adult: one model; any matching action counts.",
    "Stomp once in view and wait. Record the level.",
  ], CTX),
  play({
    id: "music-prek-copy-reteach", title: "Clap into my hands",
    skillId: copyMove, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["moves"],
    prompt: "Adult: if a clap in the air is hard to start, give it a target. Hold your two palms up facing the child. 'Clap!' and slap the child's hands onto yours, like a high-ten. Then hold your palms a little further away so the child's hands travel to them. Then take your hands away and the clap happens on its own.",
  }, [
    "Adult: palms up as a target. High-ten. Then further away. Then no hands.",
    "Adult: 'Clap!' Palms up.",
    "Adult: palms as a target in reach; any contact counts.",
    "Hold your palms up within reach and wait for contact; move them back gradually. Record engagement.",
  ], CTX),
  play({
    id: "music-prek-copy-transfer", title: "Copy at the dinner table",
    skillId: copyMove, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-table-taps"],
    assetRefs: ["moves"],
    prompt: "Adult, at home: tap the table once and wait. Then clap once and wait.",
    choices: choices(["Matched both", "Matched one", "No copy"], 0),
  }, [
    "Adult: tap once. Wait. Clap once. Wait.",
    "Adult: tap. Wait.",
    "Adult: one model each; any matching action counts.",
    "Tap the table once in view and wait. Record the level.",
  ], CTX),
  play({
    id: "music-prek-copy-summative", title: "Six echoes",
    skillId: copyMove, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["moves"],
    prompt: "Adult: six single moves across the session (clap, stomp, drum tap, shaker shake, clap, stomp), each with a pause. Five of six matched with no further cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Five or six matched alone", "Three or four", "Matched only with hands guided"], 0),
    rubric: observationRubric(
      ["echoes single moves across a session", "Five or six of six models matched with one action, no further cue", "After the adult guides the hands or repeats the model."],
      ["echoes", "Models matched.", "Fewer than three.", "Three or four.", "Five or six."],
    ),
  }, [
    "Adult: six moves with pauses.",
    "Adult: move. Wait. Six times.",
    "Adult: any matching action each time.",
    "Six models with pauses; drum in reach; record each level. Stop when the learner signals done.",
  ], CTX),

  // ── pat a steady beat ──
  play({
    id: "music-prek-beat-instruction", title: "Pat with the song",
    skillId: steadyBeat, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["beat-dots", "instruments"],
    prompt: "Adult: start the slow steady-beat song. Pat your knees: 'pat, pat, pat, pat' with the beat, touching a beat dot each time. 'The song has a heartbeat. My hands pat the heartbeat. Knees, drum or shaker, any one you like.'",
  }, [
    "Adult: song on. Pat knees with the beat, touching the dots. 'The song has a heartbeat.'",
    "Adult: 'Pat, pat, pat, pat.'",
    "Adult: pat the beat on a drum the child can see and feel.",
    "Start the song and pat a drum within the learner's reach so the beat is seen and felt. Let the learner watch, pat or pass.",
  ], CTX),
  play({
    id: "music-prek-beat-guided", title: "Pat along with me",
    skillId: steadyBeat, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["instruments"],
    prompt: "Adult: song on, pat your knees and invite the child to pat too. Tap their shoulder on each beat only if needed and record prompted. Then ask 'What did you pat?'",
    choices: choices(["Knees", "Drum", "Shaker"], 0),
  }, [
    "Adult: pat along. Shoulder taps only if needed.",
    "Adult: 'Pat with me.'",
    "Adult: drum under the hands; a switch pressed on the beat counts.",
    "Pat a drum beside the learner's drum and wait for patting. Record the level before shoulder taps.",
  ], CTX),
  play({
    id: "music-prek-beat-independent", title: "Eight beats on your own",
    skillId: steadyBeat, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["beat-dots"],
    prompt: "Adult: song on, pat your own knees as the only model and watch. Record independent when the child pats roughly in time for eight beats in a row with no shoulder taps. Then ask how many beat dots there are.",
    choices: choices(["Four", "Two", "Six"], 0),
  }, [
    "Adult: pat your knees; watch for eight beats.",
    "Adult: 'Pat.' Watch.",
    "Adult: drum or switch under the hands; count beats roughly in time.",
    "Pat beside the learner's drum; count the learner's own pats roughly in time. Record the level.",
  ], CTX),
  play({
    id: "music-prek-beat-independent-choice", title: "Which is the heartbeat?",
    skillId: steadyBeat, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
    assetRefs: ["beat-dots"],
    prompt: "Adult: pat a steady beat, then pat a jumbled, uneven rhythm. 'Which one was the song's heartbeat?' Pat each again and wait for a point.",
    choices: choices(["Steady pat, pat, pat", "Jumbled pats"], 0),
  }, [
    "Adult: steady, then jumbled. 'Which was the heartbeat?'",
    "Adult: 'Steady? Jumbled?'",
    "Adult: pat each on the drum the child can feel; a reach toward your hands on the steady one counts.",
    "Pat steady, then jumbled, on the learner's drum; wait for a reach or gaze. Record the level.",
  ], CTX),
  play({
    id: "music-prek-beat-formative", title: "Eight in a row?",
    skillId: steadyBeat, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["beat-dots"],
    prompt: "Adult: song on, your knees as the only model. Eight pats roughly in time means fast-and-slow moving comes next. Fewer, or needing shoulder taps, means more drum-circle songs. Adult-judged; no metronome. Record the observation level.",
    choices: choices(["Eight pats alone", "Eight with shoulder taps", "Fewer than eight"], 0),
    rubric: observationRubric(
      ["pats a steady beat with a familiar song", "Eight consecutive pats roughly in time with only the adult's own patting as a model", "Eight pats with the adult tapping the shoulder on each beat."],
      ["pats", "Consecutive pats roughly in time.", "Fewer than four.", "Four to seven.", "Eight or more."],
    ),
  }, [
    "Adult: song on, pat, watch.",
    "Adult: 'Pat.'",
    "Adult: drum or switch; count.",
    "Pat beside the learner; count the learner's pats. Record the level.",
  ], CTX),
  play({
    id: "music-prek-beat-reteach", title: "Feel the beat in the drum",
    skillId: steadyBeat, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["instruments"],
    prompt: "Adult: if hearing the beat is hard, feel it. Put the big drum between you; you pat the beat on your side while the child rests both hands flat on the drum head. The skin jumps on every beat. After a verse, say 'your turn' and pat your side very softly so the child's pats lead.",
  }, [
    "Adult: child's hands flat on the drum while you pat. Then 'your turn', you go soft.",
    "Adult: 'Feel it.' Pat.",
    "Adult: hands on the drum head; the vibration is the beat.",
    "Rest the learner's hands on the drum head (if they allow) and pat the beat; then go soft and wait. Record engagement.",
  ], CTX),
  play({
    id: "music-prek-beat-transfer", title: "Pat with the car radio",
    skillId: steadyBeat, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-car-radio"],
    assetRefs: ["instruments"],
    prompt: "Adult, in the car or kitchen: a steady song on, pat your knee and watch for the child to pat along.",
    choices: choices(["Patted along", "Did not pat"], 0),
  }, [
    "Adult: steady song. Pat. Watch.",
    "Adult: 'Pat.'",
    "Adult: tray or lap pats count.",
    "Pat beside the learner; watch for pats. Record the level.",
  ], CTX),
  play({
    id: "music-prek-beat-summative", title: "Two songs, eight beats each",
    skillId: steadyBeat, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["beat-dots", "instruments"],
    prompt: "Adult: two familiar slow songs; your own patting the only model. Eight consecutive pats roughly in time in both songs is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Eight in both songs alone", "Eight in one song", "Only with shoulder taps"], 0),
    rubric: observationRubric(
      ["pats a steady beat across songs", "Eight consecutive pats roughly in time in both songs with only the adult's patting as a model", "With shoulder taps."],
      ["songs", "Songs with eight steady pats.", "Neither.", "One.", "Both."],
    ),
  }, [
    "Adult: two songs. Pat. Watch.",
    "Adult: 'Pat.' Two songs.",
    "Adult: drum or switch each song.",
    "Two songs; count the learner's pats; record each level.",
  ], CTX),

  // ── move and freeze ──
  play({
    id: "music-prek-freeze-instruction", title: "Music on, we move; music off, we freeze",
    skillId: moveFreeze, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["go-stop"],
    prompt: "Adult: hold up the green GO card and start the music. Wiggle, wave a scarf, sway. Stop the music, hold up the red FREEZE card and freeze like a statue. 'Music on: we move. Music off: we freeze!' Do it twice. 'Freeze is part of the game, not a rule. Any body part can move and freeze.'",
  }, [
    "Adult: GO card, music, move. FREEZE card, music off, statue. Twice. 'Freeze is part of the game.'",
    "Adult: 'Music. Move!' 'Off. Freeze!'",
    "Adult: show the cards with the music so the child sees GO and FREEZE as well as hearing them.",
    "Show GO with the music and FREEZE in silence, moving a scarf and then holding it still. Let the learner watch, move or pass.",
  ], CTX),
  play({
    id: "music-prek-freeze-guided", title: "Freeze with me",
    skillId: moveFreeze, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["go-stop"],
    prompt: "Adult: music on, move together. Stop the music and show FREEZE. Wait. Say 'freeze' only if needed and record prompted. Then ask 'Which card is for music off?'",
    choices: choices(["FREEZE (music off)", "GO (music on)"], 0),
  }, [
    "Adult: move together. Music off, FREEZE card. Wait.",
    "Adult: 'Move!' 'Freeze!'",
    "Adult: cards shown with the music; any movement stopping counts as the freeze.",
    "Move a scarf with the learner while the music plays; stop the music and hold FREEZE up; wait. Record the level.",
  ], CTX),
  play({
    id: "music-prek-freeze-independent", title: "Four starts, four stops",
    skillId: moveFreeze, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["go-stop"],
    prompt: "Adult: start and stop the music four times with only the music (no cards, no words). Record independent when the child starts moving with the music and stops within a few seconds of silence on three of four stops.",
    choices: choices(["Moved and froze on three or four", "Froze only with the card", "Kept moving"], 0),
  }, [
    "Adult: music on, off, four times. No words. Watch.",
    "Adult: music. Watch.",
    "Adult: for a learner with limited hearing, the lamp that goes on with the music is the cue.",
    "Start and stop the music four times with the lamp cue; watch for movement changes. Record each level.",
  ], CTX),
  play({
    id: "music-prek-freeze-independent-match", title: "Match the sound to the card",
    skillId: moveFreeze, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["go-stop"],
    prompt: "Adult: play music, then silence, then music. After each, let the child place or point to the GO or FREEZE card.",
    choices: [
      { id: "gs-music", label: "Music playing", value: "GO (music on)", correct: true },
      { id: "gs-silence", label: "Silence", value: "FREEZE (music off)", correct: true },
    ],
  }, [
    "Adult: music, then quiet. 'Which card?'",
    "Adult: 'Which card?'",
    "Adult: the child drags or points; the lamp cue stands in for sound where needed.",
    "Play and stop with the lamp cue; hold the two cards; wait for a reach. Record the level.",
  ], CTX),
  play({
    id: "music-prek-freeze-formative", title: "Froze with the music alone?",
    skillId: moveFreeze, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["go-stop"],
    prompt: "Adult: stop the music with no card or word. A freeze within a few seconds means start-and-stop shaker play comes next. Needing the card means more freeze games with the card first. Record the observation level.",
    choices: choices(["Froze with the music alone", "Froze after the FREEZE card", "Kept moving"], 0),
    rubric: observationRubric(
      ["moves with the music and freezes when it stops", "Starts with the music and stops within a few seconds of silence on three of four stops, music alone", "With the adult saying 'freeze' or showing the card."],
      ["stops", "Stops within a few seconds of silence.", "None or one of four.", "Two.", "Three or four."],
    ),
  }, [
    "Adult: stop the music. No card. Watch.",
    "Adult: music off. Watch.",
    "Adult: lamp off with the music; watch.",
    "Stop the music and the lamp; watch for stillness; record the level.",
  ], CTX),
  play({
    id: "music-prek-freeze-reteach", title: "Freeze with a prop",
    skillId: moveFreeze, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["go-stop"],
    prompt: "Adult: if the whole body is hard to freeze, freeze one thing. Give the child a scarf. Music on: the scarf flies. Music off: the scarf lands on the head and stays. 'Scarf on head, freeze!' One prop makes the freeze visible and funny. Later, no scarf.",
  }, [
    "Adult: scarf flies with the music. Music off, scarf on the head, stays. Then no scarf.",
    "Adult: 'Scarf! Freeze!'",
    "Adult: scarf in hand; landing it on the head is the freeze.",
    "Move a scarf over the learner's hands with the music and land it on the head at the stop. Record engagement.",
  ], CTX),
  play({
    id: "music-prek-freeze-transfer", title: "Freeze dance in the kitchen",
    skillId: moveFreeze, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-freeze-dance"],
    assetRefs: ["go-stop"],
    prompt: "Adult, at home: music on, dance; pause it. Watch for the freeze.",
    choices: choices(["Froze when it stopped", "Kept dancing"], 0),
  }, [
    "Adult: dance. Pause. Watch.",
    "Adult: music off. Watch.",
    "Adult: any movement stopping counts.",
    "Pause the music; watch for stillness; record the level.",
  ], CTX),
  play({
    id: "music-prek-freeze-summative", title: "Six stops",
    skillId: moveFreeze, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["go-stop"],
    prompt: "Adult: six starts and stops with the music alone. Moving with the music and freezing within a few seconds on five of six stops is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Five or six freezes alone", "Three or four", "Only with the card"], 0),
    rubric: observationRubric(
      ["moves and freezes across a game", "Five or six of six stops met with a freeze within a few seconds, music alone", "With the card or the word."],
      ["freezes", "Stops met with a freeze.", "Fewer than three.", "Three or four.", "Five or six."],
    ),
  }, [
    "Adult: six starts and stops. Watch.",
    "Adult: music. Six stops.",
    "Adult: lamp cue where needed.",
    "Six starts and stops with the lamp cue; record each level. Stop when the learner signals done.",
  ], CTX),
];

const draft: Omit<ContentPack, "review"> = {
  id: "music-prek-fall-2026",
  title: "Music · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "music",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-music"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_DATE,
  defaultAdaptations: { maxOnScreenChoices: 3, extraThinkingTimeMs: 12000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: prekLevelAdaptations("Drum Circle", "hand drums, a shaker, scarves, GO and FREEZE cards and a music-linked lamp"),
  assets,
  activities,
};

export const musicPreKFall2026: ContentPack = sealPreKPack(draft, [copyMove, steadyBeat, moveFreeze],
  "K12-5: first PRE_K-labelled Cadence pack. Drum Circle: echo one move, pat a steady beat, move and freeze; adult-judged timing in play, vibration and lamp alternatives for hearing access, stillness as a game move only.");

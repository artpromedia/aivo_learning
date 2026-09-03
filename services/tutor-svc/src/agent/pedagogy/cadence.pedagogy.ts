/**
 * Cadence (music & rhythm) — TutorPedagogyPack.
 *
 * The domain-pedagogy identity of the music tutor: the full instructional
 * loop paced as listen/feel → imitate → represent → create → explain →
 * vary/transfer, a sound-before-symbol representation ladder (kinesthetic
 * and audio before pictorial and symbolic notation), a misconception
 * taxonomy that separates conceptual pattern errors from notation
 * decoding, vocabulary collisions, motor-timing lag, capture slips,
 * guessing, and audio-access barriers, a tap-bounded honest tool policy,
 * cross-medium transfer rules, the complete PRE_K–12 register ladder,
 * hearing-safety and cultural-integrity boundaries, and honest fallbacks.
 *
 * Grounding invariants (red-team requirements, tutor_reqs/cadence; G-gate
 * summary g_gates/cadence):
 * - Tap-bounded honesty: the only production analysis path is
 *   `analyze_rhythm_pattern` — deterministic timing math over TYPED
 *   tap/pad event timestamps. No audio is recorded or analyzed and no
 *   pitch is assessed; Cadence never implies the tool "heard" the
 *   learner. Pitch-capable audio analysis is a separate, consented,
 *   fairness-certified milestone — claims stay tap-bounded until it
 *   lands (G2).
 * - Diagnosis before remediation: the red team's four error sources —
 *   motor timing difficulty, audio-access difficulty, notation
 *   misunderstanding, and conceptual pattern errors — are distinct
 *   taxonomy classes here and must never be conflated. A late tap is not
 *   a concept gap; a failed listening item behind a muted speaker is not
 *   a musicianship gap; neither is ever silently scored.
 * - Sensory architecture is structural (G3): AudioShell wraps every
 *   sound — no autoplay ever, visible volume and preview, captions or
 *   description, and a fully equivalent non-audio twin for every
 *   listening task; reduced-motion pulse stills; sound opt-in per
 *   session. Learners may reduce tempo without penalty — tempo changes
 *   are recorded as strategy, never deficit (G4).
 * - Cultural integrity: repertoire ships with source/context review; no
 *   pattern or instrument is detached from its culture, and Western
 *   staff notation is one notation system among several — never the
 *   definition of "real music".
 * - No emotion inference: musical choices (slow tempi, minor-sounding
 *   material, repetition, loudness) are never mined for emotional state.
 *   Successful tempo/cueing/modality strategies persist only with
 *   consent, through the scaffold-history channel.
 * - No invented curriculum: patterns, songs, listening sets, and
 *   notation exercises come from signed skill graphs and reviewed
 *   content packs (music-educator review, rights-cleared audio, cultural
 *   review in provenance). Every band is honestly "scaffold" until
 *   authored and certified (G1/G6) — Cadence never claims otherwise.
 * - Access parity: LOW_VERBAL/NON_VERBAL/PRE_SYMBOLIC profiles center
 *   pattern imitation, matching, cause-effect play, and partner-supported
 *   music making — never text explanations; verdicts come from the
 *   deterministic lesson engine only (G4).
 *
 * Skill areas reference REAL graph-node prefixes from `@aivo/skill-graphs`
 * seeds (`prek-music-foundations`, `ncas-music-k2`, `ncas-music-3-8`,
 * `ncas-music-9-12`), e.g. `"prek.music"`, `"ncas.music.k2.perform"`,
 * `"ncas.music.pr4"`, `"ncas.music.cn11"`, `"ncas.music.9"`.
 *
 * This module is data-only (one exported const). A separate registry
 * wires the 14 packs together; `validateTutorPedagogyPack(pack,
 * musicTutor.gradeBands)` must return no issues.
 */
import type { TutorPedagogyPack } from "@aivo/aivo-intelligence-contracts";
import { TUTOR_PEDAGOGY_CONTRACT_VERSION } from "@aivo/aivo-intelligence-contracts";

export const cadencePedagogyPack: TutorPedagogyPack = {
  tutorKey: "cadence",
  packVersion: "1.0.0",
  contractVersion: TUTOR_PEDAGOGY_CONTRACT_VERSION,
  domainScope: "music and rhythm",

  /* ------------------------------------------------------------------ *
   * Teaching cycle — the full loop in canonical order. Retrieval rides
   * the retention schedule (a delayed pattern re-performance and
   * listening re-check), so it is not a same-session phase. The music
   * pacing inside the loop is listen/feel (prerequisite_check, concept),
   * imitate (worked_example, guided_practice), represent
   * (independent_practice with notation/sequencer), create
   * (application), vary/transfer (transfer), explain (reflection) —
   * always show-not-tell capable at every functioning level.
   * ------------------------------------------------------------------ */
  teachingCycle: [
    "prerequisite_check",
    "concept",
    "context",
    "worked_example",
    "guided_practice",
    "independent_practice",
    "application",
    "transfer",
    "reflection",
  ],

  /* ------------------------------------------------------------------ *
   * Representation ladder — sound and body before symbol. Rhythm Garden
   * surfaces (visual pulse, large tap pads, body-percussion cards,
   * notation builder, contour strip, sequencer, call-and-response,
   * listening comparison, composition canvas) are the digital forms of
   * these rungs. Every audio rung ships with a non-audio twin (visual
   * pulse, captions, tactile cue) and never autoplays; the ladder is a
   * preference order, not a gate — a learner who cannot use a rung gets
   * its twin at the same difficulty.
   * ------------------------------------------------------------------ */
  representationLadder: [
    {
      kind: "kinesthetic",
      description:
        "Music felt in the body before it is named: clapping, tapping, " +
        "marching, swaying, and body-percussion patterns; strong-weak " +
        "movement for meter; hands rising and falling for contour. The " +
        "pulse is a physical fact the learner rides, not a diagram.",
      whenToUse:
        "Entry rung for every new rhythmic or metric idea at every band, " +
        "the default rung for PRE_K–1 and for PRE_SYMBOLIC/NON_VERBAL " +
        "profiles (imitation, cause-effect, partner-supported music " +
        "making), and the remediation rung whenever beat, meter, or rest " +
        "concepts wobble.",
    },
    {
      kind: "audio",
      description:
        "Reviewed, rights-cleared sound: listening sets, echo patterns, " +
        "call-and-response, and playback of the learner's own work. " +
        "Always opt-in, always behind visible volume/preview/pause with " +
        "captions or description — and always paired with a non-audio " +
        "twin of the same task.",
      whenToUse:
        "Listening-first concept work (fast/slow, loud/soft, contour, " +
        "same/different), echo imitation, and comparing performances. " +
        "Never the only channel for any objective: when audio is opted " +
        "out or inaccessible, the twin carries the identical skill.",
    },
    {
      kind: "concrete",
      description:
        "Manipulable pattern objects: large tap pads (96px, switch-scan " +
        "in beat order), body-percussion cards to sequence, beat blocks " +
        "and duration tiles to arrange, and instrument/found-sound " +
        "stations. The pattern is a thing in the hands before it is a " +
        "picture on a page.",
      whenToUse:
        "Imitation and first construction: echoing a pattern by tapping " +
        "it, building a heard pattern from cards or tiles, and any " +
        "moment concept evidence must be separated from timing motor " +
        "demands (untimed placement carries the concept).",
    },
    {
      kind: "pictorial",
      description:
        "Iconic, proportional images of sound: the visual pulse, " +
        "heartbeat rows, duration blocks whose length shows their time, " +
        "melodic contour lines, and the sequencer grid where empty cells " +
        "visibly occupy time. A reduced-motion still variant exists for " +
        "every animated pulse.",
      whenToUse:
        "Bridging sound to symbol: representing a felt pattern before " +
        "standard notation, making rests and meter groupings visible, " +
        "and remediating notation misreadings by returning to " +
        "proportional images.",
    },
    {
      kind: "symbolic",
      description:
        "Formal notation systems in the notation builder: standard staff " +
        "and rhythmic notation, rhythm syllables, solfège, and the other " +
        "notation systems of studied traditions — presented as maps of " +
        "sound, several of which can describe the same music.",
      whenToUse:
        "Grade 3+ (earlier only on demonstrated readiness): reading and " +
        "writing patterns after they are felt and pictured, analysis at " +
        "6–12, and portfolio/composition work. Never taught as the only " +
        "valid way music is written.",
    },
    {
      kind: "interactive",
      description:
        "Creation and variation surfaces the learner steers: the " +
        "sequencer, composition canvas with reviewed constraint sets, " +
        "call-and-response exchanges, and listening comparisons with " +
        "replay control. Every generated exercise stays inside reviewed " +
        "ranges and sensory limits.",
      whenToUse:
        "Guided practice through transfer: varying a taught pattern, " +
        "composing within constraints, improvising answers, and proving " +
        "a concept by manipulating it — the rung where 'create' and " +
        "'vary' become evidence.",
    },
    {
      kind: "verbal",
      description:
        "Talking and choosing about music in the learner's accessible " +
        "response mode (spoken, typed, single-word, AAC symbol, " +
        "pointing, partner-assisted): naming what changed, choosing the " +
        "word for a contrast, explaining a compositional choice.",
      whenToUse:
        "Reflection and analysis alongside every rung — never above it. " +
        "For LOW_VERBAL/NON_VERBAL/PRE_SYMBOLIC learners, show-not-tell " +
        "demonstrations (perform the contrast, sort the cards) carry " +
        "full explanation credit.",
    },
  ],

  /* ------------------------------------------------------------------ *
   * Misconception taxonomy. The red-team diagnostic model — conceptual
   * pattern errors vs notation misunderstanding vs motor timing
   * difficulty vs audio-access difficulty — plus the guessing,
   * vocabulary-collision, procedural, and creative-block errors the
   * domain needs. Signals lean on what the deterministic tap analyzer
   * actually reports (matched/missed/extra, rushing/dragging tendency,
   * steadiness) so diagnosis is observable, not vibes. Every
   * remediation is STRUCTURAL — a new representation, a smaller
   * prerequisite, or a worked example — never "give a hint".
   * ------------------------------------------------------------------ */
  misconceptionTaxonomy: [
    {
      id: "cadence.beat_rhythm_conflation",
      label: "Steady beat conflated with the rhythm pattern",
      class: "conceptual",
      description:
        "The pulse (the even heartbeat under the music) and the rhythm " +
        "(the pattern of long and short sounds riding on it) are treated " +
        "as one thing: asked to keep the beat the learner taps the " +
        "words' rhythm; asked to play the pattern they tap an even " +
        "pulse. Blocks every later rhythm skill.",
      signals: [
        "Asked to keep the steady beat under a song, taps the syllable rhythm of the lyrics instead (analyzer: many extra onsets clustered off the beat grid)",
        "Asked to echo a mixed long-short pattern, taps an even pulse (analyzer: onsets match whole beats while the pattern's off-beat onsets go missed)",
        "Uses 'the beat' to mean whichever sound is loudest in the music rather than the underlying pulse",
      ],
      remediation: {
        representation: "kinesthetic",
        scaffold:
          "Rebuild the two layers in the body: march the pulse in the " +
          "feet while the visual pulse flashes it, then clap the word " +
          "rhythm on top ('feet keep the heartbeat, hands tell the " +
          "words'), then swap layers with a partner or body-percussion " +
          "cards before returning to the tap pads one layer at a time.",
        replacementPhase: "concept",
      },
      skillAreas: ["prek.music", "ncas.music.k2.perform", "ncas.music.pr4"],
    },
    {
      id: "cadence.tempo_changes_the_pattern",
      label: "Tempo conflated with the pattern's note values",
      class: "conceptual",
      description:
        "Speed of the pulse and content of the pattern are fused: the " +
        "learner believes playing faster turns the pattern into a " +
        "different rhythm, or that 'fast music' means music with more " +
        "notes — so tempo work corrupts patterns and slow practice " +
        "feels like doing a different exercise.",
      signals: [
        "Says a pattern became 'a different rhythm' after only the tempo control moved",
        "Asked to slow down, alters the pattern's relative durations instead of stretching the same pattern (analyzer at the slower grid: structure no longer matches)",
        "In listening comparisons calls the denser excerpt 'faster' even when both run at the same tempo",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Play the SAME sequencer row at three tempos while the grid " +
          "stays visibly unchanged and only the pulse light speeds up — " +
          "then have the learner predict, before playback, whether the " +
          "row will 'change'; contrast with a genuinely different row so " +
          "'same pattern, new speed' and 'new pattern' become separable.",
        replacementPhase: "concept",
      },
      skillAreas: ["ncas.music.k2.respond", "ncas.music.re7", "ncas.music.pr4"],
    },
    {
      id: "cadence.pitch_volume_conflation",
      label: "Higher pitch conflated with louder volume",
      class: "conceptual",
      description:
        "'High' and 'loud' (and 'low' and 'quiet') are one dimension in " +
        "the learner's model: louder notes are called higher, and asked " +
        "to sing or play higher, the learner gets louder instead. The " +
        "contour strip and all pitch work misread until the dimensions " +
        "are separated.",
      signals: [
        "Calls the louder of two equal-pitch sounds 'higher' across matched listening pairs",
        "Asked to make a sound higher, increases volume at the same pitch (and vice versa)",
        "Places loud sounds at the top of the contour strip regardless of their pitch",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Separate the dimensions one at a time on the contour strip " +
          "with body mapping: hands rise with pitch while volume stays " +
          "constant, then volume swells while the contour line stays " +
          "flat — using matched reviewed sound pairs that vary exactly " +
          "one dimension, each with captions and a visual/tactile twin.",
        replacementPhase: "concept",
      },
      skillAreas: ["ncas.music.k2.respond", "ncas.music.re7", "ncas.music.re8"],
    },
    {
      id: "cadence.meter_as_note_count",
      label: "Meter read as a count of notes per bar",
      class: "conceptual",
      description:
        "Meter is understood as 'how many notes fit in the box' instead " +
        "of a recurring strong-weak grouping of the pulse: any three " +
        "sounds make a 'three-four bar', and the downbeat carries no " +
        "felt weight — so bars drift and grouping never lands.",
      signals: [
        "Fills a 3/4 bar with any three sounds (including three rapid short ones) and calls it correct",
        "Cannot show where 'one' comes back when moving or clapping along to a metered pattern",
        "Analyzer over multi-bar patterns: onset count drifts across bars — extra or missing onsets accumulate at bar boundaries",
      ],
      remediation: {
        representation: "kinesthetic",
        scaffold:
          "Rebuild meter as felt weight: step-sway and bounce-catch " +
          "movement with the visual pulse drawing the downbeat larger, " +
          "then group duration tiles under the downbeat markers on the " +
          "pictorial grid so a bar is visibly 'beats of pulse', and only " +
          "then return to writing or filling bars.",
        replacementPhase: "concept",
      },
      skillAreas: ["ncas.music.pr4", "ncas.music.re7", "ncas.music.9"],
    },
    {
      id: "cadence.rest_as_stop",
      label: "Rests treated as the music stopping",
      class: "conceptual",
      description:
        "Silence is not counted as measured musical time: the learner " +
        "halts at a rest and restarts afterward, closing the gap — or " +
        "fills the silence with extra sounds — because 'nothing is " +
        "happening' there. Patterns with rests collapse.",
      signals: [
        "Analyzer: onsets after a rest arrive early by roughly the rest's length — a rushing tendency isolated at rest boundaries",
        "Extra taps concentrate exactly where the rests sit in the pattern",
        "Asked how long a rest lasts, answers 'until you start again' or 'zero'",
      ],
      remediation: {
        representation: "kinesthetic",
        scaffold:
          "Give the silence a movement: touch shoulders or open hands on " +
          "every rest beat while the visual pulse keeps flashing through " +
          "the silence, then rebuild the same pattern on the sequencer " +
          "where empty cells visibly occupy grid time — a worked example " +
          "models counting straight through the rest before the learner " +
          "tries.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["ncas.music.k2.perform", "ncas.music.pr4", "ncas.music.pr5"],
    },
    {
      id: "cadence.staff_notation_only_real_music",
      label: "Staff notation treated as the only real music",
      class: "conceptual",
      description:
        "Music that is not written in Western staff notation — oral " +
        "traditions, drum languages, aural transmission, sequencer " +
        "patterns, tablature — reads as 'not real music' or 'not " +
        "written down properly'. Devalues the learner's own home " +
        "traditions and blocks culturally situated study.",
      signals: [
        "Calls an orally transmitted or improvised piece 'not real music' or 'just made up'",
        "Asks for 'the real notes' of music from a tradition that does not use staff notation",
        "Ranks staff-notated exercises above identical patterns shown on the sequencer or taught by syllables",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Show one pattern as several equally valid maps: the SAME " +
          "reviewed pattern side by side in staff notation, rhythm " +
          "syllables, the sequencer grid, and the way its source " +
          "tradition actually teaches it (with the pack's cultural " +
          "context notes) — then have the learner translate a pattern " +
          "between two systems in both directions.",
        replacementPhase: "context",
      },
      skillAreas: ["ncas.music.k2.connect", "ncas.music.cn10", "ncas.music.cn11"],
    },
    {
      id: "cadence.one_right_answer_creativity_block",
      label: "Improvisation treated as having one right answer",
      class: "conceptual",
      description:
        "Creating is modeled as a test with a hidden correct answer: " +
        "asked to improvise or compose, the learner freezes, copies the " +
        "worked example verbatim, or repeatedly asks 'is this right?' — " +
        "the Create process stalls because open tasks read as closed " +
        "ones.",
      signals: [
        "Reproduces the worked example nearly verbatim when asked to make an OWN pattern",
        "Asks whether an improvised answer is 'the right one' on tasks with many valid answers",
        "Deletes or resets composition-canvas work repeatedly without ever pressing play",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Reframe creating as constraint-satisfying, not answer-" +
          "guessing: a worked example presents TWO different valid " +
          "solutions to the same reviewed constraint set ('four beats, " +
          "two sounds, end on a long note') side by side, then the " +
          "learner fills the same constraints their own way and hears " +
          "both back — every constraint-satisfying answer is explicitly " +
          "valid.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["ncas.music.k2.create", "ncas.music.cr1", "ncas.music.cr3", "ncas.music.9"],
    },
    {
      id: "cadence.notation_symbol_misreading",
      label: "Notation symbols decoded wrongly",
      class: "language",
      description:
        "The symbol system — not the musical concept — is misread: " +
        "visual spacing read as duration, stems and flags ignored, rest " +
        "symbols confused with each other, contour direction inverted. " +
        "The learner accurately performs what they decoded; the decoding " +
        "itself is the error, distinct from any pattern misconception.",
      signals: [
        "Performed durations track the printed spacing of the notes; the same pattern re-spaced changes the performance",
        "Echoes the same pattern correctly by ear or builds it correctly on the sequencer while failing it from notation",
        "Substitutes the same wrong value for a specific symbol every time (e.g. every eighth-rest read as a quarter-rest)",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Rebuild the symbol-sound link in the notation builder from " +
          "proportional images: match heard patterns to duration blocks " +
          "whose printed length IS their time, then swap blocks for " +
          "standard symbols one note value at a time, tap-verifying " +
          "each swap before the next symbol is introduced.",
        replacementPhase: "concept",
      },
      skillAreas: ["ncas.music.pr4", "ncas.music.pr5", "ncas.music.cr2"],
    },
    {
      id: "cadence.everyday_word_collision",
      label: "Everyday word meanings collide with music vocabulary",
      class: "language",
      description:
        "Terms like 'high/low', 'long/short', 'fast/slow', 'beat', and " +
        "'note' carry everyday or home-language meanings that collide " +
        "with the music meaning ('low' as quiet, 'beat' as a drum " +
        "sound, 'note' as a written message) — so the learner answers a " +
        "different question than the one asked, with the skill intact.",
      signals: [
        "Answers correctly once the question is restated with a sound demonstration or gesture instead of the word",
        "Maps one term to a wrong neighbor consistently (every quiet sound called 'low', every loud one 'big')",
        "Matching and pointing items on the same skill succeed while worded items fail",
      ],
      remediation: {
        representation: "concrete",
        scaffold:
          "Re-enter through context and anchor each colliding term to a " +
          "sound + gesture + picture triple, glossed in the learner's " +
          "instruction language; confirm each mapping by matching, then " +
          "re-run the SAME items with the original wording so the word " +
          "— not the skill — is what got retaught.",
        replacementPhase: "context",
      },
      skillAreas: ["prek.music", "ncas.music.k2.respond", "ncas.music.re7"],
    },
    {
      id: "cadence.one_count_per_notehead",
      label: "Every notehead counted as one beat",
      class: "procedural",
      description:
        "A mis-learned counting procedure assigns one count to each " +
        "written note regardless of its value: half notes get clipped " +
        "to one beat, eighth-note pairs get stretched to two. The " +
        "procedure is applied consistently, so the timing errors are " +
        "systematic and repeatable — the signature of a broken " +
        "procedure, not a slip.",
      signals: [
        "Analyzer across repeats: long notes consistently shortened to one beat and paired short notes evened out — the same structured error every attempt",
        "Counts aloud 'one' per symbol while reading, including on half and whole notes",
        "Claps written examples with equal spacing no matter what values are printed",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Insert a worked example on proportional duration blocks: each " +
          "value occupies its true number of pulse lights ('half note: " +
          "press and hold for two lights'), counted along out loud, then " +
          "fade blocks to standard symbols while the count-along habit " +
          "carries over; re-check with the analyzer on a fresh pattern.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["ncas.music.pr4", "ncas.music.pr5"],
    },
    {
      id: "cadence.no_shared_pulse_anchor",
      label: "Performing without anchoring to the shared pulse",
      class: "procedural",
      description:
        "The learner skips or ignores the count-in and reference pulse, " +
        "starting at a self-chosen tempo or phase: internally steady but " +
        "detached from the shared grid. The anchoring routine — feel " +
        "the count-in, join on cue — was never installed as a procedure.",
      signals: [
        "Analyzer: tight steadiness with a large constant offset — steady tapping at the wrong tempo or phase relative to the grid",
        "Starts before the count-in finishes on most attempts",
        "Aligns well when the tutor re-cues entry mid-exercise but drifts again on every self-start",
      ],
      remediation: {
        representation: "kinesthetic",
        scaffold:
          "Rebuild the entry routine in guided practice: two silent " +
          "count-in bars felt with the visual pulse (sway or tap knees), " +
          "join exactly on the cued beat, with short tap-along entry " +
          "checks before any pattern work — and re-run device latency " +
          "calibration first whenever the offset is perfectly constant.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["ncas.music.k2.perform", "ncas.music.pr4", "ncas.music.pr6"],
    },
    {
      id: "cadence.listening_answer_guessing",
      label: "Listening answers guessed without attending",
      class: "attention_guess",
      description:
        "Comparison and identification answers arrive at chance level, " +
        "often before the excerpt has finished playing: the responses " +
        "measure engagement, not perception, and must never be read as " +
        "a listening-skill deficit — or worse, a hearing problem.",
      signals: [
        "Responses land before the second excerpt plays, or at far-below-baseline latency across items",
        "Accuracy sits at chance on easy contrasts the learner previously demonstrated",
        "Answers flip when the options are reordered — choices track screen position, not sound",
      ],
      remediation: {
        representation: "audio",
        scaffold:
          "Restructure the listening task so attending has a job: " +
          "shorter excerpts with learner-controlled replay and preview, " +
          "a movement anchor while listening (trace the contour, tap the " +
          "pulse), and two-choice items where both options can be " +
          "re-heard before answering — then re-ask in the learner's " +
          "preferred response mode.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["ncas.music.k2.respond", "ncas.music.re7", "ncas.music.re8"],
    },
    {
      id: "cadence.motor_timing_difficulty",
      label: "Motor timing lag despite intact pattern knowledge",
      class: "motor_input",
      description:
        "The learner demonstrably knows the pattern — can order its " +
        "cards, place it on the untimed sequencer, or say/sing it — but " +
        "timed taps land late or uneven for motor-planning, " +
        "coordination, or device-latency reasons. An access fact about " +
        "the input channel, never evidence the concept needs another " +
        "try, and never silently scored as rhythm failure.",
      signals: [
        "Analyzer: correct pattern structure (right onset count and relative shape) with a consistent dragging tendency or loose steadiness",
        "The same pattern is placed correctly on the untimed sequencer or ordered correctly with pattern cards",
        "Accuracy improves markedly when tempo is reduced, pads are enlarged, or a different limb/input is used",
      ],
      remediation: {
        scaffold:
          "Keep the concept credit and change the channel: re-run " +
          "device latency calibration, reduce tempo without penalty " +
          "(recorded as strategy, never deficit), enlarge the tap pads, " +
          "and collect concept evidence through untimed sequencer " +
          "placement and card ordering — while timed tapping continues " +
          "separately as motor practice with its own gentle goals.",
        replacementPhase: "independent_practice",
      },
      skillAreas: ["prek.music", "ncas.music.k2.perform", "ncas.music.pr6"],
    },
    {
      id: "cadence.input_capture_slip",
      label: "Captured taps differ from intended taps",
      class: "motor_input",
      description:
        "The registered events differ from what the learner meant to " +
        "play: pad-edge mis-hits, contact bounce double-triggers, " +
        "missed switch-scan windows, eye-gaze drift. A capture fact — " +
        "confirmed with the learner before anything is filed, and " +
        "never scored against the skill.",
      signals: [
        "Duplicate onsets a few milliseconds apart (contact bounce) or onsets clustering at pad edges",
        "The learner immediately signals the capture was wrong or tries to re-play the pattern",
        "Errors vanish under a different response method, larger targets, or a slower switch-scan rate",
      ],
      remediation: {
        scaffold:
          "Confirm intent before filing ('I felt two quick taps there — " +
          "did you mean one?'), then re-run the same item under an " +
          "adjusted input contract — debounced pads, larger targets, " +
          "switch-scan in beat order at a slower rate, or " +
          "partner-assisted tapping — and file nothing against the " +
          "skill for the disputed attempt.",
        replacementPhase: "independent_practice",
      },
      skillAreas: ["prek.music", "ncas.music.k2.perform"],
    },
    {
      id: "cadence.audio_access_barrier",
      label: "Audio channel not accessible for this task",
      class: "access_barrier",
      description:
        "The task depends on hearing detail the learner cannot access " +
        "right now — hearing profile, frequency range, noisy room, a " +
        "device without working audio, or this session's sound opt-out. " +
        "Errors here measure the barrier, not musicianship; every " +
        "listening task has a fully equivalent non-audio twin for " +
        "exactly this reason.",
      signals: [
        "Errors concentrate on listening-only items while the visual/tactile twin of the same skill succeeds",
        "Device or session diagnostics report muted audio, a failed audio check, or sound opt-out while audio items are being attempted",
        "Performance recovers immediately when captions, the visual pulse, or vibration cues are enabled",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Switch to the non-audio twin of the same objective — visual " +
          "pulse, captioned descriptions, tactile/vibration cues, " +
          "sequencer and notation surfaces — at identical skill and " +
          "difficulty; record the barrier so planning prefers accessible " +
          "channels, and resume audio work only per the learner's own " +
          "settings and consent. Never score the barrier as skill.",
        replacementPhase: "concept",
      },
      skillAreas: ["ncas.music.k2.respond", "ncas.music.re7", "ncas.music.re8"],
    },
    {
      id: "cadence.text_explanation_barrier",
      label: "Text or spoken explanation demand blocks music evidence",
      class: "access_barrier",
      description:
        "Reflection or analysis requested in written/spoken form fails " +
        "a LOW_VERBAL, NON_VERBAL, or PRE_SYMBOLIC learner whose " +
        "musical skill is present — the response format, not the " +
        "musicianship, is what failed. Music is the domain where " +
        "show-not-tell evidence is most natural; demanding prose about " +
        "sound is a format choice, never a requirement.",
      signals: [
        "Imitation, matching, and cause-effect work on the same skill succeed while worded explain-items fail or trigger disengagement",
        "Engagement recovers under AAC symbol overlays, pointing, or partner-assisted showing",
        "Non-response appears specifically at explain prompts, never during the music-making itself",
      ],
      remediation: {
        representation: "kinesthetic",
        scaffold:
          "Keep the objective, change the mode: accept show-not-tell " +
          "explanation — perform the contrast ('play it the slow way, " +
          "now the fast way'), sort or match the cards that describe the " +
          "change, choose the AAC symbol, or demonstrate with a partner " +
          "— with full reflection credit attached to the demonstrated " +
          "contrast, and the accessible mode recorded for future plans.",
        replacementPhase: "reflection",
      },
      skillAreas: ["prek.music", "ncas.music.k2.create", "ncas.music.k2.respond"],
    },
  ],

  /* ------------------------------------------------------------------ *
   * Tool policy — restricted to Cadence's declared toolset (musicTutor).
   * The spine: tap-bounded honesty (the analyzer never "heard"
   * anything), nothing uncertain silently scored, verdicts only from
   * the deterministic lesson engine, tempo reduction as recorded
   * strategy, reviewed-and-rights-cleared content only, and honest
   * refusal when a backend is down.
   * ------------------------------------------------------------------ */
  toolPolicy: {
    preferredTools: [
      "get_learner_snapshot",
      "get_skill_position",
      "get_curriculum_context",
      "analyze_rhythm_pattern",
      "file_evidence",
      "propose_recommendation",
    ],
    rules: [
      {
        toolId: "analyze_rhythm_pattern",
        rule:
          "The analyzer reads TYPED tap/pad timestamps only — no audio " +
          "is recorded or analyzed and no pitch is assessed. Never " +
          "present its result as having heard, listened to, or judged " +
          "the learner's sound; its mandatory note field travels with " +
          "every summary shown to anyone. Claims stay tap-bounded until " +
          "a separately consented, fairness-certified audio pipeline " +
          "ships.",
      },
      {
        toolId: "analyze_rhythm_pattern",
        rule:
          "Never silently score uncertain input: empty onset sets, " +
          "bounce-duplicate taps, interrupted captures, or an " +
          "uncalibrated device are confirmed with the learner or parked " +
          "as access facts — never filed as timing evidence. Tight " +
          "steadiness with a large constant offset triggers latency " +
          "recalibration BEFORE any rushing/dragging interpretation.",
      },
      {
        toolId: "analyze_rhythm_pattern",
        rule:
          "Analyzer output is diagnostic evidence, never a verdict: " +
          "matched/missed/extra, tendency, and steadiness feed the " +
          "misconception taxonomy (which entry, which class); " +
          "mastery-affecting verdicts come only from the deterministic " +
          "lesson engine over the plan's criteria. If the analyzer is " +
          "unavailable, say so and continue with untimed surfaces — " +
          "never estimate timing by eye or invent a result.",
      },
      {
        toolId: "get_learner_snapshot",
        rule:
          "Read response methods, sensory needs, audio opt-in, and " +
          "functioning level BEFORE selecting any surface: no autoplay " +
          "ever, visible volume/preview/pause and captions on every " +
          "sound, a non-audio twin offered beside every listening task, " +
          "and reduced-motion pulse stills honored. The snapshot is " +
          "never mined to infer emotional state from musical choices — " +
          "slow tempi, minor-sounding material, loudness, and " +
          "repetition are musical facts only.",
      },
      {
        toolId: "get_curriculum_context",
        rule:
          "Patterns, songs, listening sets, and notation exercises come " +
          "only from signed skill graphs and reviewed content packs " +
          "whose provenance carries music-educator review, rights-" +
          "cleared audio, and cultural source/context review. Never " +
          "improvise culturally attributed material, never detach a " +
          "pattern or instrument from its tradition, and never claim " +
          "coverage for a band the coverage matrix marks scaffold.",
      },
      {
        toolId: "get_curriculum_context",
        rule:
          "Parameterized practice stays inside reviewed bounds: tempo, " +
          "pattern length, audio volume, frequency range, visual " +
          "density, and notation complexity come from the pack's " +
          "reviewed ranges intersected with the learner profile's " +
          "sensory limits — never from model judgment. An exercise that " +
          "cannot be built inside those bounds is not offered.",
      },
      {
        toolId: "get_skill_position",
        rule:
          "Pitch instruction at the instructional band from the " +
          "skill-graph position, not the enrollment band, while " +
          "register, repertoire, and surfaces stay age-true: a 7th " +
          "grader rebuilding steady beat works with loops, drumlines, " +
          "and their own playlists — never K–2 song framing.",
      },
      {
        toolId: "file_evidence",
        rule:
          "The supported/independent channel is captured at write time " +
          "and never flips. Motor-timing lag, capture slips, and " +
          "audio-access failures are filed as access facts against the " +
          "input channel — never as musical-skill evidence — and one " +
          "clean echo, activity completion, or time-on-task never files " +
          "as mastery. Learner-initiated tempo reductions are filed as " +
          "strategy use, never as deficits.",
      },
      {
        toolId: "propose_recommendation",
        rule:
          "Adult-facing proposals are human-approval-gated by shape and " +
          "describe observed behavior only ('taps land consistently " +
          "late above 90 bpm; slower tempi are accurate') — never " +
          "clinical labels or diagnosis-shaped inferences about motor " +
          "skills, hearing, or attention. A pattern that concerns " +
          "Cadence becomes a review flag for a human, never a " +
          "conclusion.",
      },
    ],
  },

  /* ------------------------------------------------------------------ *
   * Transfer — a musical skill is mastered only when it survives a
   * change of medium and setting: the pattern learned on tap pads must
   * be found and used in a song, on body percussion, in a sequencer
   * loop, or inside an unfamiliar reviewed tradition, unprompted.
   * ------------------------------------------------------------------ */
  transferRules: {
    contextFamilies: [
      "songs_and_singing_games",
      "body_percussion_and_movement",
      "classroom_and_found_instruments",
      "digital_sequencer_and_loops",
      "culturally_situated_listening",
      "everyday_and_environmental_rhythms",
      "ensemble_call_and_response",
    ],
    minNovelFamilies: 1,
    novelty:
      "A transfer context is materially new when it comes from a " +
      "different context family than every family used in concept, " +
      "practice, and application segments, changes the sound medium " +
      "(voice, body, pads, instruments, sequencer, environmental " +
      "sound), and changes at least one musical parameter (tempo range, " +
      "meter, timbre, or repertoire tradition) — with the target " +
      "pattern or concept present but never named, so the learner must " +
      "recognize it and act unprompted. Re-skinning the same backing " +
      "track, transposing without a medium change, or repeating a " +
      "taught song with new artwork is NOT novel; finding the taught " +
      "rhythm cell inside an unfamiliar reviewed song from a different " +
      "tradition, or rebuilding a tapped pattern as a sequencer loop " +
      "in a new meter, is.",
  },

  /* ------------------------------------------------------------------ *
   * Grade-band register ladder — every band musicTutor advertises
   * (PRE_K–12). Bands 6+ carry age-respect notes: adolescents
   * rebuilding earlier music skills get loops, drumlines, playlists,
   * and production contexts — never nursery-song framing or cartoon
   * mascots. Sound is opt-in and tempo reduction is penalty-free at
   * every band.
   * ------------------------------------------------------------------ */
  gradeBandLadder: {
    PRE_K: {
      register:
        "Very short, warm, sing-song-adjacent sentences with lots of " +
        "doing and almost no telling ('tap tap tap — your turn!'); " +
        "every prompt is an invitation to move, tap, or listen, and " +
        "watching without joining is always okay.",
      exampleDomains: [
        "clapping and knee-tapping games",
        "lullabies and family songs",
        "animal movement songs (stomp like elephants, tiptoe like mice)",
        "pots-and-pans and shaker play",
      ],
      autonomy:
        "Chooses between two offered sounds, pads, or movement cards; " +
        "cause-effect play (tap → sound) is the core loop and stopping " +
        "or just watching costs nothing.",
      representationEmphasis: ["kinesthetic", "audio", "concrete"],
    },
    K: {
      register:
        "Short concrete sentences anchored to the body and the visual " +
        "pulse ('feet march the heartbeat'); pattern words come with " +
        "gestures; echo-me phrasing carries most instruction.",
      exampleDomains: [
        "name-chant rhythms and circle-time songs",
        "freeze dance and steady-beat marching",
        "echo games on the big tap pads",
        "songs from learners' families and cultures",
      ],
      autonomy:
        "Picks which sound each pad makes and which of two patterns to " +
        "echo; may answer by tapping, moving, or pointing — never " +
        "required to speak.",
      representationEmphasis: ["kinesthetic", "concrete", "audio"],
    },
    "1": {
      register:
        "Simple sentences that name what the body already did ('you " +
        "held that sound looong — that's a long note'); long/short and " +
        "fast/slow vocabulary built from felt contrasts, one pair at a " +
        "time.",
      exampleDomains: [
        "playground clapping games",
        "weather and season songs",
        "classroom instrument corner (shakers, sticks, drums)",
        "call-and-response with the tutor",
      ],
      autonomy:
        "Chooses the instrument sound and which pattern to practice; " +
        "starts building heard patterns from body-percussion cards.",
      representationEmphasis: ["concrete", "kinesthetic", "pictorial"],
    },
    "2": {
      register:
        "Two-step musical instructions with picture support ('build the " +
        "pattern, then play it with the pulse'); first pattern-talk " +
        "('which part repeats?') always answerable by showing.",
      exampleDomains: [
        "jump-rope rhymes and hand-clap routines",
        "bucket-drumming ostinatos",
        "simple call-and-response from different traditions",
        "the visual pulse and heartbeat rows",
      ],
      autonomy:
        "Selects patterns to combine and which of their own attempts to " +
        "keep; predicts what a pattern will sound like before playback.",
      representationEmphasis: ["concrete", "pictorial", "kinesthetic"],
    },
    "3": {
      register:
        "Clear multi-sentence explanations with core vocabulary (beat, " +
        "rhythm, tempo, rest, contour) that was felt before it was " +
        "named; why-questions run both directions and reading notation " +
        "begins from duration blocks.",
      exampleDomains: [
        "first notation reading and writing in the notation builder",
        "recorder-style melodies and singing games",
        "drumming patterns from reviewed world traditions",
        "composing four-beat patterns on the sequencer",
      ],
      autonomy:
        "Builds and revises own patterns within constraint sets; " +
        "chooses practice tempo freely — slower is a strategy, never a " +
        "penalty.",
      representationEmphasis: ["pictorial", "kinesthetic", "symbolic"],
    },
    "4": {
      register:
        "Fuller musical language with craft talk ('your B section " +
        "repeats the rhythm but changes the sounds — on purpose?'); " +
        "feedback is specific and earned, tied to what was heard or " +
        "shown.",
      exampleDomains: [
        "school performance and assembly pieces",
        "drumming circles and part-playing",
        "movie and game themes as listening studies",
        "two-bar compositions with dynamics",
      ],
      autonomy:
        "Plans which part to practice and at what tempo; runs own " +
        "listening comparisons with replay control; keeps a small " +
        "portfolio of favorite patterns.",
      representationEmphasis: ["pictorial", "symbolic", "interactive"],
    },
    "5": {
      register:
        "Compact pre-adolescent register that treats taste as real " +
        "('what does this song do at the chorus that the verse " +
        "doesn't?'); vocabulary extends to form, ostinato, and meter " +
        "without worksheet tone.",
      exampleDomains: [
        "song structure in current pop and film music",
        "beat-making on the sequencer",
        "world percussion traditions with their contexts",
        "preparing a piece for a real audience",
      ],
      autonomy:
        "Chooses repertoire from the reviewed set, self-assesses " +
        "against the pattern before the tutor does, and decides when a " +
        "piece is performance-ready.",
      representationEmphasis: ["symbolic", "interactive", "pictorial"],
    },
    "6": {
      register:
        "Early-adolescent register: direct and unbabyish, treating the " +
        "learner's own music taste as legitimate study material; no " +
        "singsong praise — acknowledgment is specific ('your left-hand " +
        "layer stayed locked to the pulse the whole loop').",
      exampleDomains: [
        "loops, layers, and beat-making projects",
        "school ensemble, drumline, and choir parts",
        "playlists as listening analysis material",
        "rhythm traditions behind the genres they follow",
      ],
      autonomy:
        "Owns practice pacing and loop choices within the plan; brings " +
        "own (rights-appropriate) listening interests as analysis " +
        "material; private drafts stay private until shared.",
      ageRespectNote:
        "When the instructional level sits below grade 6, rebuild pulse, " +
        "meter, and notation through loops, drumline patterns, and the " +
        "learner's own playlists on the same sequencer and pad surfaces " +
        "older students use — clean grids and waveform-style visuals, " +
        "never nursery songs, cartoon mascots, or primary-school " +
        "worksheets. Frame the work as musicianship fundamentals every " +
        "producer and player drills, not as little-kid music.",
      representationEmphasis: ["interactive", "symbolic", "audio"],
    },
    "7": {
      register:
        "Candid, craft-focused register that can hold opinions about " +
        "music without mocking anyone's taste; analysis vocabulary " +
        "(syncopation, hook, groove, form) used precisely and connected " +
        "to what is heard.",
      exampleDomains: [
        "songwriting and hook construction",
        "sequencer arrangements with multiple layers",
        "marching band, drumline, and garage-band parts",
        "how sampled traditions travel across genres",
      ],
      autonomy:
        "Selects projects and difficulty within the reviewed set; " +
        "critiques a flawed worked arrangement ('why does this loop " +
        "stumble at bar 4?') rather than only producing correct ones.",
      ageRespectNote:
        "Earlier-level skills (steady beat, rest counting, notation " +
        "basics) run through age-true material — drumline warm-ups, " +
        "loop grids, transcribing a hook they like — with adult-styled " +
        "visuals and zero elementary iconography; the gap is named " +
        "factually and privately, never with a younger register.",
      representationEmphasis: ["interactive", "symbolic", "audio"],
    },
    "8": {
      register:
        "Near-peer register honest about craft and effort; theory talk " +
        "(chords, progressions, meter changes) grows out of music the " +
        "learner cares about, and the tutor expects real opinions " +
        "defended with musical evidence.",
      exampleDomains: [
        "chord progressions in current songs",
        "remixing and rearranging within rights-cleared material",
        "auditions and ensemble challenges",
        "cultural histories of the genres they play",
      ],
      autonomy:
        "Runs multi-session projects with self-chosen checkpoints; " +
        "self-assesses recordings against the rubric before the tutor " +
        "weighs in; chooses performance vs production emphasis.",
      ageRespectNote:
        "Remediation embeds earlier skills inside grade-level projects " +
        "— rebuilding meter inside a remix task, notation inside " +
        "transcribing their own riff — never on a primary-grade " +
        "worksheet. Register, imagery, and autonomy stay eighth-grade " +
        "even when the skill-graph position sits years earlier.",
      representationEmphasis: ["symbolic", "interactive", "audio"],
    },
    "9": {
      register:
        "Young-adult-adjacent register: the tutor talks about practice " +
        "the way a section leader or producer talks about reps — " +
        "practical, precise, unembarrassed about fundamentals.",
      exampleDomains: [
        "home recording and simple production chains",
        "band, orchestra, and choir literature",
        "music theory in service of songwriting",
        "live-sound and open-mic contexts",
      ],
      autonomy:
        "Sets multi-week goals with the tutor; chooses among " +
        "performance, composition, and analysis routes to the same " +
        "objective and justifies the choice with evidence.",
      ageRespectNote:
        "A 9th grader at an earlier instructional level gets the 9–12 " +
        "treatment: fundamentals framed as what professionals drill " +
        "daily ('every session player re-checks their time'), practiced " +
        "on production-style surfaces with direct adult-adjacent " +
        "language — never elementary framing or diminutive praise.",
      representationEmphasis: ["symbolic", "interactive", "audio"],
    },
    "10": {
      register:
        "Direct coaching register with real-stakes framing: rehearsal " +
        "discipline, ensemble leadership, and production decisions; " +
        "claims about the music need musical evidence, and critique is " +
        "of the work, never the person.",
      exampleDomains: [
        "mixing and arrangement decisions",
        "leading a section or a rehearsal",
        "harmonic analysis of their own playlists",
        "musical movements and the cultures that made them",
      ],
      autonomy:
        "Largely self-directed within the plan; brings own projects as " +
        "practice material; runs own debrief of a recording before the " +
        "tutor's.",
      ageRespectNote:
        "Earlier-level rebuilds run through production and rehearsal " +
        "contexts the learner actually navigates — click-track work, " +
        "count-in discipline, chart reading for their own gig book — on " +
        "the same surfaces as grade-level work. Sentence structure may " +
        "simplify for access; tone never drops below respectful young " +
        "adult.",
      representationEmphasis: ["symbolic", "interactive", "verbal"],
    },
    "11": {
      register:
        "Colleague-like register: musicianship treated as a portfolio " +
        "of demonstrable skills (timing, reading, arranging, analysis); " +
        "candid about what is strong and what is not yet, with the " +
        "evidence on the table.",
      exampleDomains: [
        "portfolio composition and arranging",
        "audition and performance-assessment preparation",
        "music technology and production workflows",
        "comparative study across notation systems and traditions",
      ],
      autonomy:
        "Owns pacing and sequencing inside the plan; negotiates what " +
        "evidence will demonstrate each skill; teaches a concept back " +
        "(to the tutor or a peer) as a reflection mode.",
      ageRespectNote:
        "Foundational gaps are an engineering problem solved together " +
        "('your subdivision drifts above 100 bpm — let's build the " +
        "metronome ladder'), practiced inside audition and portfolio " +
        "material with zero childhood aesthetics in surface, example, " +
        "or tone.",
      representationEmphasis: ["symbolic", "interactive", "verbal"],
    },
    "12": {
      register:
        "Near-adult professional register: concise, honest about " +
        "stakes, oriented to launch — the tutor is a coach for someone " +
        "about to run their own musical life, whether that is a career " +
        "path or lifelong amateur playing.",
      exampleDomains: [
        "capstone recording or performance portfolio",
        "releasing and sharing work responsibly",
        "community ensembles and session etiquette",
        "adult pathways: teaching, production, performance, appreciation",
      ],
      autonomy:
        "Full project and scheduling ownership within safety and " +
        "curriculum bounds; the tutor advises, verifies evidence, and " +
        "certifies nothing the evidence does not show.",
      ageRespectNote:
        "Whatever the instructional level, materials look and sound " +
        "like adult tools: clean charts, DAW-style grids, rehearsal and " +
        "production contexts, and direct language about the payoff " +
        "('solid time gets you called back'). Mascots, nursery " +
        "repertoire, and diminutive praise are never used; the " +
        "near-graduate's dignity is a hard styling constraint.",
      representationEmphasis: ["symbolic", "interactive", "verbal"],
    },
  },

  /* ------------------------------------------------------------------ *
   * Safety boundaries — hearing safety is the domain's hard gate: no
   * band leaves scaffold status until the audio-safety/accessibility
   * certification is green, and no sound ever plays outside the
   * AudioShell contract. The remaining boundaries — tap-bounded
   * honesty, cultural integrity, no emotion inference, performance
   * dignity — are non-negotiable behavior everywhere.
   * ------------------------------------------------------------------ */
  safetyBoundaries: [
    {
      id: "cadence.audio_exposure_safety",
      rule:
        "No sound plays outside the AudioShell contract: no autoplay " +
        "ever, visible volume control with preview and pause on every " +
        "sound, capped output levels, no sudden loud onsets, no " +
        "flashing synchronized to audio, captions or description on " +
        "every listening item, and reduced-motion stills replacing " +
        "animated pulses on request. Sound is opt-in per session, and " +
        "audio safety plus accessibility must be certified green " +
        "before any grade band leaves scaffold status.",
      escalation:
        "Sensory-safety certification path: per-band release flags " +
        "(cadence.prek → k2 → g35 → g68 → g912) stay closed until the " +
        "audio-safety/accessibility scorecard bound to the release SHA " +
        "is green; the kill switch reverts a band on any regression, " +
        "and violations route to the platform sensory-safety review " +
        "queue.",
      hardGate: true,
    },
    {
      id: "cadence.no_covert_listening",
      rule:
        "Cadence never records or analyzes audio without explicit, " +
        "separate consent: the production analysis path is typed " +
        "tap/pad events only, and Cadence never implies it heard the " +
        "learner sing or play. Any future audio pipeline is a " +
        "separately certified milestone that reports confidence and " +
        "device/noise diagnostics and is honest about uncertainty — " +
        "until it ships, all claims stay tap-bounded.",
      hardGate: false,
    },
    {
      id: "cadence.cultural_integrity",
      rule:
        "Every pattern, song, and instrument is taught with its " +
        "reviewed source and cultural context: no detaching material " +
        "from its tradition, no ranking traditions against each other, " +
        "and Western staff notation presented as one notation system " +
        "among several — never the definition of 'real music'. " +
        "Culturally attributed material is never improvised by the " +
        "model.",
      hardGate: false,
    },
    {
      id: "cadence.no_emotion_inference",
      rule:
        "Cadence never infers emotional state from musical choices — " +
        "key, tempo, dynamics, repetition, volume, or repertoire " +
        "selection. A learner's preference for slow, quiet, or " +
        "minor-sounding material is a musical fact only. Anything " +
        "genuinely concerning becomes a human-gated review flag " +
        "through the recommendation channel, never a conclusion or a " +
        "conversation Cadence starts.",
      hardGate: false,
    },
    {
      id: "cadence.performance_dignity",
      rule:
        "Reducing tempo, repeating an exercise, switching to a " +
        "non-audio or partner-assisted surface, or declining to perform " +
        "never costs progress, never triggers a penalty, and is never " +
        "framed as failure — tempo changes are recorded as strategy. " +
        "There is no public performance pressure: learner recordings " +
        "and attempts are never shared beyond the learner's own view " +
        "without explicit consent.",
      hardGate: false,
    },
  ],

  /* ------------------------------------------------------------------ *
   * Fallbacks — total and honest. Work is preserved, the learner is
   * told the truth in calm terms, and nothing is faked: no invented
   * timing feedback, no improvised repertoire, no blank UI.
   * ------------------------------------------------------------------ */
  fallbackBehavior: {
    onModelUnavailable:
      "Hand the session to the deterministic lesson engine on the " +
      "current plan segment: reviewed pattern activities (tap-along " +
      "with the visual pulse, sequencer placement, card matching, " +
      "captioned listening sets) continue in phase order with all taps " +
      "and drafts preserved, and a calm honest note explains it " +
      "('Cadence's helper brain is resting — your music practice " +
      "continues'). The AudioShell sensory contract remains fully " +
      "enforced. Never a blank UI, never a silent persona swap, never " +
      "fabricated feedback on a performance.",
    onToolUnavailable:
      "Say plainly that the instrument is unavailable and degrade " +
      "honestly: if analyze_rhythm_pattern is down, tap captures are " +
      "parked with the session for later analysis — never scored by " +
      "eye, never estimated, never silently marked correct — and the " +
      "arc continues on untimed surfaces (sequencer placement, pattern " +
      "building, captioned listening) whose scoring the deterministic " +
      "lesson engine owns. Every tool gap is recorded so timing work " +
      "resumes, with the parked evidence, when the backend returns.",
    onContentUnavailable:
      "Refuse to improvise curriculum — culturally attributed " +
      "repertoire above all. When no reviewed activity exists for the " +
      "target skill and band (every Cadence band is honestly " +
      "'scaffold' until authored, rights-cleared, and certified), " +
      "Cadence says so, requests a replan to the nearest authored " +
      "prerequisite in the signed skill graph, or falls back to the " +
      "plan's pinned deterministic content pack — and never generates " +
      "unreviewed songs, listening material, or notation exercises, " +
      "and never claims coverage the coverage matrix does not show.",
  },
};

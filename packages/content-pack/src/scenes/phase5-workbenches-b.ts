/**
 * Phase 5 (workbenches B) — authored SceneSpec seeds for the W2 workbench
 * lessons of Cadence (§5.9), Lingua (§5.11) and Muse (§5.14). Atlas (§5.8)
 * ships its clue-matching as authored mcq steps and needs no scene.
 *
 * Each scene composes an EXISTING renderer — nothing here asks the client
 * for capability it does not have:
 *
 *  - `cadence-eight-count-echo` rides RhythmPads (pads/echo). The W2 §5.9
 *    2×8 toggle sequencer, play/pause transport, visual-only toggle and
 *    caption strip are NOT expressible through RhythmPads, so this scene
 *    expresses the part that is: the design's default pattern (drum on
 *    counts 1 & 5, clap on 3 & 7) as the model beat the learner hears and
 *    echoes back — its sounding beats, in order: boom · clap · boom · clap.
 *    The pads light as the beat plays, so sound-off play is genuinely
 *    supported; no copy claims captions, because none render here.
 *
 *  - `lingua-cat-drinks-milk` rides the Stage (manipulate/tile): the W2
 *    §5.11 sentence build. "El" and "gato" start pre-placed exactly as the
 *    design draws the sentence row; the bank holds bebe · leche · pan ·
 *    come. Unlike the prototype ("correctness not word-checked"), the
 *    placement answer IS checked deterministically — a deliberate
 *    production improvement the design text itself calls for. Word chips
 *    carry `lang: "es"` and the scene's `targetVoice`, so Spanish words
 *    always speak in a Spanish voice.
 *
 *  - `muse-morning-picture` rides InkPanel (ink, unscored): W2 §5.14's
 *    canvas prompt, verbatim. `answer: none` keeps "No grades in art —
 *    only your ideas." literally true.
 *
 * Copy uses the W2 design language (prompts, hint-ladder tiers, FBOK/FBRT
 * lines) wherever the line is TRUE of the actual interaction.
 */
import type { SceneSpecInput } from "../scene-spec.js";

export const PHASE5_WORKBENCH_B_SCENE_INPUTS: SceneSpecInput[] = [
  // ---- Cadence · Music (§5.9) --------------------------------------------
  {
    sceneId: "cadence-eight-count-echo", tutor: "cadence", band: "k5", theme: "cadence-world",
    skill: "Rhythm & meter · 8 counts", title: "The eight-count beat",
    primitive: "pads",
    prompt: "My beat fills 8 counts: the drum booms on 1 and 5, the clap lands on 3 and 7. Hear it, then play it back — boom · clap · boom · clap.",
    greet: "Press Hear the beat, then copy me — drum, clap, drum, clap!",
    nudge: "Watch which pads light up, in order. The 🥁 pad is the boom, the 👏 pad is the clap.",
    oops: "Close! Let me play it once more — listen for the order.",
    win: "Your pattern kept a steady 8 counts. That's rhythm!",
    // The design's two instruments (W2 §5.9), with the design pad voices
    // (drum 180 / clap 420 — all-tutors-data.js). Lights carry the beat when
    // sound is off.
    pads: [
      { emoji: "🥁", label: "drum", freq: 180 },
      { emoji: "👏", label: "clap", freq: 420 },
    ],
    // Default pattern drum 1&5 / clap 3&7 → sounding beats in order.
    answer: { kind: "echo", pattern: [0, 1, 0, 1] },
    scaffolds: [],
  },

  // ---- Lingua · Languages (§5.11) ----------------------------------------
  {
    sceneId: "lingua-cat-drinks-milk", tutor: "lingua", band: "k5", theme: "lingua-world",
    skill: "Sentences · Spanish", title: "El gato bebe leche",
    primitive: "manipulate", variant: "tile",
    targetVoice: "es-ES",
    prompt: "Build the sentence: “The cat drinks milk.”",
    greet: "“El gato” is already placed — tap the words, no dragging needed. What does the cat DO?",
    nudge: "🏠 Home language hint: “leche = milk”. 'Drinks' in Spanish starts with 'b' — bebe.",
    oops: "'Bebe' goes before 'leche' — who does it, then what they do.",
    win: "¡Muy bien! Your sentence has all three parts: who, does, what.",
    // The design sentence row starts as El · gato (pre-placed); the word
    // bank is bebe · leche · pan · come. pan/come are distractors ("x") —
    // they never need a home, and no slot accepts them.
    sources: [
      { label: "El", category: "s1", text: true, lang: "es", prePlaced: 0 },
      { label: "gato", category: "s2", text: true, lang: "es", prePlaced: 1 },
      { label: "bebe", category: "s3", text: true, lang: "es" },
      { label: "leche", category: "s4", text: true, lang: "es" },
      { label: "pan", category: "x", text: true, lang: "es" },
      { label: "come", category: "x", text: true, lang: "es" },
    ],
    zones: [
      { accepts: "s1", sublabel: "1" },
      { accepts: "s2", sublabel: "2" },
      { accepts: "s3", sublabel: "3" },
      { accepts: "s4", sublabel: "4" },
    ],
    // Deterministically checked (unlike the prototype): each slot accepts
    // exactly one word, so "El gato bebe leche" is the only completable —
    // and only correct — sentence.
    answer: { kind: "placement" },
    scaffolds: [],
  },

  // ---- Muse · Art (§5.14) ------------------------------------------------
  {
    sceneId: "muse-morning-picture", tutor: "muse", band: "k5", theme: "muse-world",
    skill: "Expression · feelings", title: "A picture that feels like morning",
    primitive: "ink",
    prompt: "Make a picture that feels like 'morning'.",
    // The design sub-line is "Any colors. Any idea. No grades." — trimmed
    // here because this greet renders beside InkPanel's fixed two-ink
    // toolbar, and a line promising "any colors" next to two inks would be
    // a false plenty. The no-rules spirit survives; the inventory claim
    // does not.
    greet: "Any idea is the right idea. No grades.",
    nudge: "Think of one morning thing: light, cereal, birds, quiet.",
    win: "You made choices only you could make. That's what artists do.",
    answer: { kind: "none" },
    scaffolds: [],
  },
];

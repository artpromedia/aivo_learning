import { preKGraph } from "./k12w5-prek-shared.js";

/**
 * Provenance: ai_drafted; owner-approved 2026-11-08 (see k12w5-prek-shared.ts). See k12w5-prek-shared.ts.
 * Mark-making is recorded on the learner's own motor terms: adapted grips,
 * slant boards, switch or large-key access and AAC composition are all
 * valid forms of the behaviour; dictation is recorded as dictation.
 */
export const k12w5PreKWriting = preKGraph({
  universeSubject: "writing",
  title: "Writing: K12-5 PreK repair",
  skills: [
    {
      slug: "make-purposeful-marks",
      title: "Make marks on purpose",
      description: "I can make dots and lines on paper with a chunky crayon or marker.",
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.prek.make-purposeful-marks"],
      entryPoint: true,
      evidence: [
        "Offered large paper and a chunky crayon, marker or adapted-grip tool, the learner makes at least three separate marks (dots or lines) while looking at the paper, holding the tool in the fingers rather than a whole fist where motor ability allows. Independent: marks made after the materials are offered, no model. Prompted: after the adult makes one mark first. Partner-assisted: hand-under-hand. A tool held in a fist is recorded as independent with a grip note, never as failure.",
      ],
    },
    {
      slug: "imitate-basic-strokes",
      title: "Copy a line and a circle",
      description: "I can draw a line down, a line across and a round shape right after I watch someone do it.",
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.prek.imitate-basic-strokes"],
      prerequisites: ["make-purposeful-marks"],
      evidence: [
        "Immediately after the adult draws one stroke (vertical line, horizontal line, or circle) on the learner's paper, the learner makes a mark of the same general direction or roundness. Independent: all three strokes imitated in direction with no physical help; neatness is not scored. Prompted: imitated after a second model or a start dot. Partner-assisted: hand-under-hand. Finger painting or a stylus on a tablet counts.",
      ],
    },
    {
      slug: "mark-for-name",
      title: "Make my own name mark",
      description: "I can make the same special mark to stand for my name on my work.",
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.prek.mark-for-name"],
      prerequisites: ["imitate-basic-strokes"],
      evidence: [
        "Asked to put their name on a piece of work, the learner makes a consistent personal mark or letter-like shape (the same mark used on at least 2 earlier pieces) or stamps a personal name stamp. Independent: mark made and recognisably the same as before, no cue. Prompted: made after the adult shows an earlier piece with the mark. A name stamp or AAC name button is a valid form and is recorded as such.",
      ],
    },
    {
      slug: "tap-large-keys",
      title: "Tap the big keys",
      description: "I can tap the big key or switch I mean to tap.",
      subDomain: "handwriting-transcription",
      universeRefs: ["u.writing.aivo.handwriting-transcription.prek.tap-large-keys"],
      entryPoint: true,
      evidence: [
        "With a screen showing 2 to 4 large keys or two switches, the adult names or shows a target and the learner taps or activates it. Independent: lands on the intended target on at least 4 of 5 tries with no gesture from the adult. Prompted: lands after the adult points to the target. Any access method the learner uses (finger, stylus, head switch, eye gaze) is valid; the target size is set to the learner's access profile.",
      ],
    },
    {
      slug: "combine-two-symbols",
      title: "Put two words together",
      description: "I can put an action with a thing, like 'eat apple', to send one message.",
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.aivo.sentence-construction.prek.combine-two-symbols"],
      entryPoint: true,
      evidence: [
        "During a snack, play or book routine, the learner combines two words or symbols (an action plus a thing, or a person plus a thing) into one message by speaking, signing or selecting two symbols in sequence on AAC. Independent: two-part message produced on 2 of 3 opportunities with no model. Prompted: produced after the adult models a two-symbol message or offers the first symbol. Single-word messages are recorded as not yet, never as wrong.",
      ],
    },
    {
      slug: "order-message-cards",
      title: "Put the message cards in order",
      description: "I can put the who, the action and the what in order to make a message.",
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.aivo.sentence-construction.prek.order-message-cards"],
      prerequisites: ["combine-two-symbols"],
      evidence: [
        "Given three picture cards (a person, an action, an object) that describe something that just happened, the learner places or directs them left to right into a who-action-what strip. Independent: all three in a sensible order with no cue on 2 of 3 messages. Prompted: ordered after the adult places the first card. Partner-assisted: hand-under-hand. Pointing to cards in order for a partner to place counts.",
      ],
    },
    {
      slug: "three-word-message",
      title: "Say a three-word message",
      description: "I can tell a three-word message like 'want more juice' with my voice, my hands or my buttons.",
      subDomain: "sentence-construction",
      universeRefs: ["u.writing.aivo.sentence-construction.prek.three-word-message"],
      prerequisites: ["order-message-cards"],
      evidence: [
        "In a real routine (snack, play, clean-up), the learner produces a three-word message by speech, sign or three AAC symbols in sequence. Independent: three-part message on 2 of 3 opportunities with no model. Prompted: produced after the adult models the message once or supplies the first word. Articulation is not scored; the evidence is the three-part structure and the fit to the situation.",
      ],
    },
  ],
});

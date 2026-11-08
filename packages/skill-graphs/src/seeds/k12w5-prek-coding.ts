import { preKGraph } from "./k12w5-prek-shared.js";

/**
 * Provenance: ai_drafted; owner-approved 2026-11-08 (see k12w5-prek-shared.ts). See k12w5-prek-shared.ts.
 * PreK computing is unplugged or cause-and-effect: no screen task here
 * requires reading, and every device task has a switch-access equivalent.
 */
export const k12w5PreKCoding = preKGraph({
  universeSubject: "coding",
  title: "Coding: K12-5 PreK repair",
  skills: [
    {
      slug: "copy-action-pattern",
      title: "Copy two actions in order",
      description: "I can copy 'tap the drum, then shake the bell' in the same order.",
      subDomain: "algorithms-programming",
      universeRefs: ["u.coding.aivo.algorithms-programming.prek.copy-action-pattern"],
      entryPoint: true,
      evidence: [
        "After the adult models a two-action sequence (tap drum, shake bell) once, the learner performs or directs both actions in the same order, and repeats it once more when asked to do it again. Independent: correct order on both performances after a single model. Prompted: correct after the adult points to the first instrument. Partner-assisted: hand-under-hand. Any two distinct actions the learner can make are acceptable substitutes.",
      ],
    },
    {
      slug: "follow-two-step-cards",
      title: "Follow two picture cards",
      description: "I can do what two picture cards show, in order, like get the cup then pour.",
      subDomain: "algorithms-programming",
      universeRefs: ["u.coding.aivo.algorithms-programming.prek.follow-two-step-cards"],
      prerequisites: ["copy-action-pattern"],
      evidence: [
        "Shown two picture cards left to right (get cup, pour water) for a familiar routine, the learner does or directs each action in order, touching the card for the step being done if that is their routine. Independent: both steps done in order with the cards alone. Prompted: done after the adult points to the next card. Partner-assisted: hand-under-hand. Water play uses a small amount of water and a tray.",
      ],
    },
    {
      slug: "order-routine-cards",
      title: "Put a routine in order",
      description: "I can put three hand-washing pictures in first-next-last order.",
      subDomain: "algorithms-programming",
      universeRefs: ["u.coding.aivo.algorithms-programming.prek.order-routine-cards"],
      prerequisites: ["follow-two-step-cards"],
      evidence: [
        "Given 3 picture cards of a familiar routine (wet hands, rub with soap, dry) and a first-next-last strip, the learner places or directs the cards in the order the routine happens. Independent: all 3 in order with no cue. Prompted: ordered after the adult places the first card or mimes the routine. Pointing in order for a partner to place counts.",
      ],
    },
    {
      slug: "activate-cause-effect-toy",
      title: "Make the toy go",
      description: "I can press the button or switch on purpose to make a toy light up, move or sing.",
      subDomain: "computing-systems",
      universeRefs: ["u.coding.aivo.computing-systems.prek.activate-cause-effect-toy"],
      entryPoint: true,
      evidence: [
        "With a cause-and-effect toy or a switch-adapted toy within reach, the learner presses the button or switch and looks toward or reacts to the effect, then presses again to repeat it. Independent: 2 purposeful presses each followed by attention to the effect, no cue. Prompted: presses after the adult taps the button. Partner-assisted: hand guided to the switch. The access method (hand, head switch, foot) is the learner's own.",
      ],
    },
    {
      slug: "find-the-go-part",
      title: "Find the part that makes it go",
      description: "I can point to the button, switch or screen that makes a toy go.",
      subDomain: "computing-systems",
      universeRefs: ["u.coding.aivo.computing-systems.prek.find-the-go-part"],
      prerequisites: ["activate-cause-effect-toy"],
      evidence: [
        "Shown a toy or device the learner has used, the adult asks 'what makes it go?' and the learner points to, looks at or touches the button, switch or screen. Independent: the control found on 3 of 4 different devices with no cue. Prompted: found after the adult moves a hand near the control. Eye gaze counts as pointing.",
      ],
    },
    {
      slug: "tap-screen-on-purpose",
      title: "Tap the screen and see what changes",
      description: "I can tap or swipe a tablet on purpose and look for what changes.",
      subDomain: "computing-systems",
      universeRefs: ["u.coding.aivo.computing-systems.prek.tap-screen-on-purpose"],
      prerequisites: ["activate-cause-effect-toy"],
      evidence: [
        "In a simple touch app with large targets (a balloon pops, a shape changes colour), the learner taps or swipes a target and looks at the change, repeating on at least 3 targets. Independent: 3 purposeful taps each followed by looking at the result, no cue. Prompted: taps after the adult points to the target. A stylus, switch-scanning or eye-gaze selection is an equivalent form.",
      ],
    },
    {
      slug: "match-identical-pairs",
      title: "Match the pairs",
      description: "I can match things that are the same into pairs.",
      subDomain: "data-analysis",
      universeRefs: ["u.coding.aivo.data-analysis.prek.match-identical-pairs"],
      entryPoint: true,
      evidence: [
        "From a mixed set of up to 6 objects or picture cards forming 3 identical pairs, the learner places or directs each item next to its match. Independent: all 3 pairs matched with no cue. Prompted: matched after the adult holds up one item and asks 'where is the other one?'. Partner-assisted: hand guided to the match.",
      ],
    },
    {
      slug: "sort-by-one-feature",
      title: "Sort into two bins",
      description: "I can sort things into two bins by colour or size, putting every one in a bin.",
      subDomain: "data-analysis",
      universeRefs: ["u.coding.aivo.data-analysis.prek.sort-by-one-feature"],
      prerequisites: ["match-identical-pairs"],
      evidence: [
        "Given 6 objects that differ in one clear feature (two colours, or big and small) and two bins each marked with an example, the learner sorts or directs every object into a bin. Independent: all 6 correct with no cue. Prompted: correct after the adult holds one object beside each bin. Items left unsorted are recorded as not yet, not as wrong.",
      ],
    },
    {
      slug: "point-to-more",
      title: "Point to the group with more",
      description: "I can point to the group that has more when two groups are very different.",
      subDomain: "data-analysis",
      universeRefs: ["u.coding.aivo.data-analysis.prek.point-to-more"],
      prerequisites: ["sort-by-one-feature"],
      evidence: [
        "Shown two groups of the same object with a clear difference (1 and 4, or 2 and 5), the learner points to, looks at or taps the group with more when asked. Independent: correct on 3 of 4 pairs with no cue. Prompted: correct after the adult spreads each group into a line.",
      ],
    },
    {
      slug: "handle-device-gently",
      title: "Carry the tablet gently",
      description: "I can carry the tablet with two hands and put it back in its spot.",
      subDomain: "impacts-of-computing",
      universeRefs: ["u.coding.aivo.impacts-of-computing.prek.handle-device-gently"],
      entryPoint: true,
      evidence: [
        "At the end of a tablet turn, the learner carries the tablet with two hands (or on a lap tray, or directs a partner) to its storage spot and places it there. Independent: carried securely and placed in the spot with no cue. Prompted: placed after the adult points to the spot. Partner-assisted: adult's hands under the learner's. A learner who cannot carry directs the return and this is recorded as independent direction.",
      ],
    },
    {
      slug: "take-device-turns",
      title: "Give the tablet when my turn ends",
      description: "I can hand over or set down the tablet when the timer or card says my turn is over.",
      subDomain: "impacts-of-computing",
      universeRefs: ["u.coding.aivo.impacts-of-computing.prek.take-device-turns"],
      prerequisites: ["handle-device-gently"],
      evidence: [
        "With a visual timer or turn card in view during a shared tablet or toy turn, the learner hands over or sets down the device when the signal comes. Independent: hands over at the signal on 2 of 3 turns with no additional adult word. Prompted: hands over after the adult says 'turn is done' and holds out a hand. Distress at the hand-over is a regulation note, never a score.",
      ],
    },
    {
      slug: "match-device-to-use",
      title: "Match the device to what it does",
      description: "I can match a phone to talking to someone and a camera to taking a picture.",
      subDomain: "impacts-of-computing",
      universeRefs: ["u.coding.aivo.impacts-of-computing.prek.match-device-to-use"],
      prerequisites: ["find-the-go-part"],
      evidence: [
        "Given 3 device pictures (phone, camera, music player) and 3 use pictures (someone talking, a photo, someone dancing to music), the learner places or directs each use next to its device. Independent: all 3 matched with no cue. Prompted: matched after the adult mimes each use. Partner-assisted: hand guided to the match.",
      ],
    },
  ],
});

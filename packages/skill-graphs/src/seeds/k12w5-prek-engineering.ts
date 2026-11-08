import { preKGraph } from "./k12w5-prek-shared.js";

/**
 * Provenance: ai_drafted; owner-approved 2026-11-08 (see k12w5-prek-shared.ts). See k12w5-prek-shared.ts.
 * Blocks are large and stable; every build task may be done with the
 * learner directing a partner's hands when that is the learner's access.
 */
export const k12w5PreKEngineering = preKGraph({
  universeSubject: "engineering",
  title: "Engineering: K12-5 PreK repair",
  skills: [
    {
      slug: "stack-five-tower",
      title: "Build a tower of five",
      description: "I can stack five blocks into a tower that stands by itself.",
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.prek.stack-five-tower"],
      entryPoint: true,
      evidence: [
        "With large blocks, the learner stacks (or directs a partner to stack) at least 5 blocks so the tower stands on its own when hands are removed. Independent: a standing tower of 5 with no cue; falls and rebuilds are allowed. Prompted: after the adult steadies the base block. Partner-assisted: hand-under-hand placement. Directing each placement by pointing counts as independent direction.",
      ],
    },
    {
      slug: "rebuild-wider-base",
      title: "Make the bottom wider",
      description: "I can rebuild a fallen tower so the bottom is wider than the top.",
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.prek.rebuild-wider-base"],
      prerequisites: ["stack-five-tower"],
      evidence: [
        "After a narrow tower falls, the learner rebuilds or directs a rebuild that puts two or more blocks side by side at the bottom and fewer on top, so it stands. Independent: wider base chosen with no cue on 2 of 3 rebuilds. Prompted: after the adult places one extra block beside the base. The idea of 'wide bottom' is the evidence, not the tower height.",
      ],
    },
    {
      slug: "make-block-bridge",
      title: "Build a bridge",
      description: "I can lay a flat block across two supports so a toy can go under it.",
      subDomain: "structures",
      universeRefs: ["u.engineering.aivo.structures.prek.make-block-bridge"],
      prerequisites: ["stack-five-tower"],
      evidence: [
        "Given two support blocks and a flat plank block, the learner sets the supports apart and lays the plank across so a toy car passes underneath without the bridge falling. Independent: a standing bridge with no cue; adjustments allowed. Prompted: after the adult moves the supports to the right distance. Partner-assisted: hand-under-hand plank placement.",
      ],
    },
    {
      slug: "signal-a-need",
      title: "Ask for more blocks or help",
      description: "I can ask for more blocks or for help with a gesture, a picture or my device.",
      subDomain: "defining-problems",
      universeRefs: ["u.engineering.aivo.defining-problems.prek.signal-a-need"],
      entryPoint: true,
      evidence: [
        "During building, when blocks run out or a piece will not fit, the learner signals 'more' or 'help' by gesture, sign, picture card exchange or an AAC button before or instead of giving up. Independent: a clear signal on 2 of 3 opportunities after an expectant pause only. Prompted: after the adult holds up the 'more' and 'help' cards. The request is always honoured right away.",
      ],
    },
    {
      slug: "spot-the-gap",
      title: "Find the missing piece",
      description: "I can point to where a piece is missing in a toy road or train track.",
      subDomain: "defining-problems",
      universeRefs: ["u.engineering.aivo.defining-problems.prek.spot-the-gap"],
      entryPoint: true,
      evidence: [
        "Shown a toy road or train track with one piece removed, the learner points to, looks at or touches the gap when asked what is wrong. Independent: gap found on 3 of 4 layouts with no cue. Prompted: found after the adult rolls a car that stops at the gap. Eye gaze counts as pointing.",
      ],
    },
    {
      slug: "point-to-problem",
      title: "Show what needs fixing",
      description: "I can point to the broken or stuck part of a toy or block build.",
      subDomain: "defining-problems",
      universeRefs: ["u.engineering.aivo.defining-problems.prek.point-to-problem"],
      prerequisites: ["spot-the-gap"],
      evidence: [
        "Shown a toy with a visibly loose wheel or a block build with a leaning part, the learner points to or touches the part that needs fixing when asked. Independent: 3 of 4 problems located with no cue. Prompted: located after the adult wiggles the toy to show the fault. Pointing is the evidence; fixing is a separate skill.",
      ],
    },
    {
      slug: "choose-material-fix",
      title: "Pick a piece to close the gap",
      description: "I can pick one of three pieces and use it to close a gap in a block road.",
      subDomain: "developing-solutions",
      universeRefs: ["u.engineering.aivo.developing-solutions.prek.choose-material-fix"],
      prerequisites: ["spot-the-gap"],
      evidence: [
        "At a gap in a block road, offered three pieces (one that fits, one too short, one too tall), the learner picks and places or directs a piece into the gap and sees whether a car crosses. Independent: a piece tried in the gap with no cue; choosing the fitting piece on the first try is noted but not required. Prompted: after the adult holds each piece over the gap. Partner-assisted: hand guided to place.",
      ],
    },
    {
      slug: "imitate-modeled-fix",
      title: "Copy the fix I was shown",
      description: "I can do the same fix after I watch someone fix a matching toy.",
      subDomain: "developing-solutions",
      universeRefs: ["u.engineering.aivo.developing-solutions.prek.imitate-modeled-fix"],
      prerequisites: ["point-to-problem"],
      evidence: [
        "The adult fixes a problem on one toy (pushing a wheel back on, turning a block so it sits flat) while the learner watches, then hands over a matching toy with the same problem; the learner repeats the fix. Independent: fix repeated with no further cue on 2 of 3 problems. Prompted: repeated after the adult points to the part to move. Partner-assisted: hand-under-hand.",
      ],
    },
    {
      slug: "try-another-way",
      title: "Try another way",
      description: "I can try a different way, like turning or flipping the piece, when my first fix does not work.",
      subDomain: "developing-solutions",
      universeRefs: ["u.engineering.aivo.developing-solutions.prek.try-another-way"],
      prerequisites: ["choose-material-fix", "imitate-modeled-fix"],
      evidence: [
        "When a first attempt to fit a piece fails, the learner changes something (turns the piece, flips it, tries a different piece) and tries again rather than stopping. Independent: a changed second attempt on 2 of 3 failed fits with no cue. Prompted: a changed attempt after the adult says 'try another way' or taps the piece. Partner-assisted: hand guided to turn the piece. Frustration is a regulation note, never a score.",
      ],
    },
  ],
});

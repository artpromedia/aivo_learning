import { preKGraph } from "./k12w5-prek-shared.js";

/**
 * Provenance: ai_drafted; owner-approved 2026-11-08 (see k12w5-prek-shared.ts). See k12w5-prek-shared.ts
 * for the observation ladder every evidence statement is recorded against.
 * Quantities stay at 1–3 (subitizing range) except where the universe entry
 * says 4; no counting is timed.
 */
export const k12w5PreKMath = preKGraph({
  universeSubject: "math",
  title: "Math: K12-5 PreK repair",
  skills: [
    {
      slug: "subitize-to-three",
      title: "See how many without counting",
      description: "I can show how many dots there are, one, two or three, just by looking.",
      subDomain: "counting-cardinality",
      universeRefs: ["u.math.aivo.counting-cardinality.prek.subitize-to-three"],
      entryPoint: true,
      evidence: [
        "Shown a dot card with 1, 2 or 3 dots for about two seconds, the learner shows the amount by holding up fingers, picking the matching dot card or pressing the matching number on AAC. Independent: matches on 3 of 4 cards with no counting out loud and no cue. Prompted: matches after the adult says 'how many?' a second time or re-shows the card. Record not observed if the learner does not look at the card.",
      ],
    },
    {
      slug: "give-one-each",
      title: "Give one to each",
      description: "I can give each toy animal exactly one cup.",
      subDomain: "counting-cardinality",
      universeRefs: ["u.math.aivo.counting-cardinality.prek.give-one-each"],
      entryPoint: true,
      evidence: [
        "With 3 toy animals in a row and 3 cups, the learner places or directs one cup in front of each animal so every animal has one and none are left over. Independent: completes with no cue after 'give each animal a cup'. Prompted: completes after the adult points to the animal that still has no cup. Partner-assisted: hand-under-hand placement. The learner may hand cups to a partner who places them.",
      ],
    },
    {
      slug: "count-three-by-touch",
      title: "Touch and count to three",
      description: "I can touch each thing one time while I count, and stop at the last one.",
      subDomain: "counting-cardinality",
      universeRefs: ["u.math.aivo.counting-cardinality.prek.count-three-by-touch"],
      prerequisites: ["give-one-each"],
      evidence: [
        "With a row of 2 or 3 large objects, the learner touches (or directs a partner to touch) each object once while the count is spoken, signed or played on AAC, and stops at the last object. Independent: one touch per object and a stop at the end, no cue. Prompted: after the adult models the first touch. Scoring looks at one-to-one touching and stopping, not at how clearly the number words are said.",
      ],
    },
    {
      slug: "point-more-fewer",
      title: "Show more and fewer",
      description: "I can point to the tray that has more and the tray that has fewer.",
      subDomain: "counting-cardinality",
      universeRefs: ["u.math.aivo.counting-cardinality.prek.point-more-fewer"],
      prerequisites: ["give-one-each"],
      evidence: [
        "Shown two trays whose amounts clearly differ (for example 1 and 4 blocks), the learner points to, looks at or selects the tray with more when asked, then the tray with fewer. Independent: both answers correct with no cue on 2 of 3 pairs. Prompted: correct after the adult lines the objects up side by side. Eye gaze and reaching count as pointing.",
      ],
    },
    {
      slug: "copy-two-step-pattern",
      title: "Copy a two-color pattern",
      description: "I can copy a red-blue-red-blue pattern with blocks.",
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.aivo.operations-algebraic-thinking.prek.copy-two-step-pattern"],
      prerequisites: ["sort-by-one-feature"],
      evidence: [
        "Given a model row of 4 blocks in an AB color pattern and a supply of both colors, the learner builds or directs a matching row in the same order. Independent: all 4 positions match with no cue. Prompted: matches after the adult points to the next model block. Partner-assisted: hand-under-hand placement of each block.",
      ],
    },
    {
      slug: "extend-pattern-next",
      title: "Pick what comes next",
      description: "I can choose the block that comes next in a red-blue pattern.",
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.aivo.operations-algebraic-thinking.prek.extend-pattern-next"],
      prerequisites: ["copy-two-step-pattern"],
      evidence: [
        "Shown an AB pattern of 5 blocks and offered one block of each color, the learner picks or looks at the color that continues the pattern and places or directs it at the end. Independent: correct on 2 of 3 patterns with no cue. Prompted: correct after the adult touches each block while naming the colors aloud.",
      ],
    },
    {
      slug: "show-one-more",
      title: "Make one more",
      description: "I can add one block to a group and show how many there are now.",
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.aivo.operations-algebraic-thinking.prek.show-one-more"],
      prerequisites: ["subitize-to-three", "count-three-by-touch"],
      evidence: [
        "With a group of 1 to 3 blocks, the learner adds one block when asked for one more and then shows the new total on fingers, on a dot card or on AAC. Independent: adds exactly one and shows the correct total with no cue. Prompted: adds one after the adult hands over a single block, or shows the total after a model recount. Showing the total by matching a dot card is as valid as a spoken number.",
      ],
    },
    {
      slug: "take-one-away",
      title: "Take one away",
      description: "I can take one away and show how many are left.",
      subDomain: "operations-algebraic-thinking",
      universeRefs: ["u.math.aivo.operations-algebraic-thinking.prek.take-one-away"],
      prerequisites: ["show-one-more"],
      evidence: [
        "With a group of 2 or 3 objects, one is removed in front of the learner (or the learner removes it); the learner then shows how many are left by pointing to the remaining group, holding up fingers or picking the matching dot card. Independent: correct on 2 of 3 trials with no cue. Prompted: correct after the adult says 'count what is left'. Not observed if the learner is not watching the removal.",
      ],
    },
    {
      slug: "follow-position-words",
      title: "Put it in, on or under",
      description: "I can put a toy in, on or under a box when I am asked.",
      subDomain: "geometry-k5",
      universeRefs: ["u.math.aivo.geometry-k5.prek.follow-position-words"],
      entryPoint: true,
      evidence: [
        "With a toy and an open box, the learner places or directs the toy in, on and under the box following a spoken word paired with a picture card, one position at a time. Independent: all three positions correct with no gesture from the adult. Prompted: correct after the adult points to the location. Partner-assisted: hand-under-hand placement. Picture cards may be used instead of spoken words.",
      ],
    },
    {
      slug: "match-shapes-outlines",
      title: "Fit shapes to their outlines",
      description: "I can put the circle, square and triangle in the places where they fit.",
      subDomain: "geometry-k5",
      universeRefs: ["u.math.aivo.geometry-k5.prek.match-shapes-outlines"],
      entryPoint: true,
      evidence: [
        "With a three-piece shape puzzle or sorter (circle, square, triangle), the learner places or directs each piece onto its matching outline or through its matching hole. Independent: all three placed correctly, with self-corrections allowed and no cue. Prompted: correct after the adult turns the piece or taps the right outline. Partner-assisted: hand-under-hand.",
      ],
    },
    {
      slug: "sort-shape-blocks",
      title: "Sort circles and triangles",
      description: "I can sort blocks into circles and triangles even when they are different sizes and colors.",
      subDomain: "geometry-k5",
      universeRefs: ["u.math.aivo.geometry-k5.prek.sort-shape-blocks"],
      prerequisites: ["match-shapes-outlines", "sort-by-one-feature"],
      evidence: [
        "Given 6 blocks (3 circles, 3 triangles) of mixed sizes and colors and two trays each marked with one shape outline, the learner sorts or directs every block into the right tray. Independent: all 6 sorted correctly with no cue. Prompted: correct after the adult holds up one block beside each tray outline. Size and color distractors are the point: a learner who sorts by color instead is recorded as prompted or not yet, never as wrong.",
      ],
    },
    {
      slug: "copy-block-structure",
      title: "Build what I see",
      description: "I can copy a little block building with two or three blocks.",
      subDomain: "geometry-k5",
      universeRefs: ["u.math.aivo.geometry-k5.prek.copy-block-structure"],
      prerequisites: ["follow-position-words"],
      evidence: [
        "Shown a model of 2 or 3 blocks (a stack, or a stack beside one block), the learner builds or directs a copy with the same blocks in the same arrangement. Independent: arrangement matches with no cue. Prompted: matches after the adult points to the block that is in the wrong place. Partner-assisted: hand-under-hand stacking.",
      ],
    },
    {
      slug: "sort-by-one-feature",
      title: "Sort big and little",
      description: "I can sort things into big and little and show where a new one goes.",
      subDomain: "measurement-data",
      universeRefs: ["u.math.aivo.measurement-data.prek.sort-by-one-feature"],
      entryPoint: true,
      evidence: [
        "Given 6 everyday objects that differ clearly in one feature (big/little) and two trays, the learner sorts or directs every object, then shows where a new object goes. Independent: all placements correct with no cue. Prompted: correct after the adult holds the new object next to each tray. Reaching toward the correct tray counts as showing.",
      ],
    },
    {
      slug: "compare-length-directly",
      title: "Find the longer one",
      description: "I can line up two things and point to the longer one.",
      subDomain: "measurement-data",
      universeRefs: ["u.math.aivo.measurement-data.prek.compare-length-directly"],
      prerequisites: ["sort-by-one-feature"],
      evidence: [
        "Given two objects of clearly different length, the learner lines up their ends (or watches the adult line them up) and points to, looks at or hands over the longer one when asked. Independent: lines up the ends and chooses correctly on 2 of 3 pairs with no cue. Prompted: correct after the adult lines up the ends. Eye gaze counts as pointing.",
      ],
    },
    {
      slug: "full-empty-containers",
      title: "Show full and empty",
      description: "I can show which container is full and which is empty.",
      subDomain: "measurement-data",
      universeRefs: ["u.math.aivo.measurement-data.prek.full-empty-containers"],
      entryPoint: true,
      evidence: [
        "Shown two clear containers, one full of water or beads and one empty, the learner points to or places a matching picture card on the full one and then the empty one when asked. Independent: both correct with no cue. Prompted: correct after the adult tips each container so the contents can be seen. The learner may answer with an AAC full/empty button.",
      ],
    },
    {
      slug: "pick-heavier-object",
      title: "Find the heavier one",
      description: "I can hold two things and pick the heavier one.",
      subDomain: "measurement-data",
      universeRefs: ["u.math.aivo.measurement-data.prek.pick-heavier-object"],
      prerequisites: ["sort-by-one-feature"],
      evidence: [
        "Holding one object in each hand (or feeling each object placed on a hand or lap tray), the learner picks, hands over or looks at the heavier one when asked. Independent: correct on 2 of 3 pairs with a clear weight difference and no cue. Prompted: correct after the adult lifts each object slowly to show the difference. Record not observed if the learner will not hold or touch the objects.",
      ],
    },
  ],
});

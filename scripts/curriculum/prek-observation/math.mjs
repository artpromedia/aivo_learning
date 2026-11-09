/**
 * PreK observation protocols — math (k12w5-prek-math).
 * Difficulty = set size / contrast / familiarity. Never speed. See
 * k12-5-prek-observation-bank.mjs for the record shape.
 */
export const protocols = {
  "subitize-to-three": {
    easier: {
      prompt: "Two dot cards only (1 and 2), large dots, familiar table. Flash one card for about two seconds, turn it over, say 'show me'. Offer fingers, the two dot cards or AAC 1/2.",
      exemplar: "After the 2-dot flash the child holds up two fingers or taps the 2-dot card without counting aloud.",
      criteria: ["Independent: shows the amount on 3 of 4 flashes with no second flash and no number named by the adult.", "Prompted: shows the amount after a second flash or after the adult names the two choices.", "Record not observed if the child does not look at the card; never record a glance as a count."],
    },
    on_level: {
      prompt: "Dot cards 1, 2 and 3. Flash one for about two seconds, turn it over, say 'show me'. Offer fingers, the three dot cards or AAC 1/2/3.",
      exemplar: "After the 3-dot flash the child taps the 3-dot card or shows three fingers straight away, with no counting.",
      criteria: ["Independent: 3 of 4 cards matched with no counting aloud, no second flash and no cue.", "Prompted: matched after 'how many?' is asked a second time or the card is re-shown.", "Counting the dots one by one is recorded as not yet, never as wrong."],
    },
    harder: {
      prompt: "Cards with 1, 2 or 3 objects in scattered arrangements (not a line), or real snacks on a plate under a cloth lifted for two seconds. Say 'show me'.",
      exemplar: "After a two-second peek at three scattered snacks the child shows three fingers or taps 3.",
      criteria: ["Independent: 3 of 4 scattered sets shown correctly after one peek, no cue.", "Prompted: shown after a second peek or after the adult names the choices.", "The scattered arrangement is the difficulty; set size never exceeds three."],
    },
  },
  "give-one-each": {
    easier: {
      prompt: "Two toy animals and two cups. Say 'give each animal a cup'. Cups may be placed by the child or handed to a partner to place.",
      exemplar: "The child puts one cup in front of each of the two animals and has none left.",
      criteria: ["Independent: one cup per animal with none left over, no cue after the request.", "Prompted: completed after the adult points to the animal still without a cup.", "Hand-under-hand placement is partner-assisted."],
    },
    on_level: {
      prompt: "Three toy animals in a row and three cups. Say 'give each animal a cup' and wait.",
      exemplar: "Each of the three animals ends with exactly one cup and no cup is left over.",
      criteria: ["Independent: three animals, three cups, one each, none left, no cue.", "Prompted: completed after the adult points to the waiting animal.", "Directing a partner by pointing counts as the child's own placement."],
    },
    harder: {
      prompt: "Three animals in a circle rather than a row and four cups (one extra). Say 'give each animal a cup'.",
      exemplar: "Each animal gets one cup and the child leaves the fourth cup aside or hands it back.",
      criteria: ["Independent: one cup each with the extra cup left aside, no cue.", "Prompted: completed after the adult points to a waiting animal or to the extra cup.", "Giving the extra cup to an animal is recorded as not yet."],
    },
  },
  "count-three-by-touch": {
    easier: {
      prompt: "Two large objects in a row. Say 'count the blocks' and wait. Number words may be spoken, signed or played on AAC.",
      exemplar: "The child touches each block once while the count is said or played, and stops after the second.",
      criteria: ["Independent: one touch per object and a stop at the last, no cue.", "Prompted: after the adult models the first touch.", "Clarity of the number words is never recorded."],
    },
    on_level: {
      prompt: "Three large objects in a row. Say 'count the snacks' and wait.",
      exemplar: "One touch on each of the three objects as the count proceeds, then the hand lifts and the count stops.",
      criteria: ["Independent: one touch per object and a stop at the last on 2 of 3 rows, no cue.", "Prompted: after the adult models the first touch or taps the next object.", "A skipped or double-touched object is recorded as not yet."],
    },
    harder: {
      prompt: "Three objects in a loose cluster (not a row) or three animals of different sizes. Say 'count them' and wait.",
      exemplar: "The child touches each clustered object once, moving them aside or tracking them, and stops at the third.",
      criteria: ["Independent: one touch per object and a stop at the last on 2 of 3 clusters, no cue.", "Prompted: after the adult lines the objects up or models the first touch.", "Moving counted objects aside is a valid strategy."],
    },
  },
  "point-more-fewer": {
    easier: {
      prompt: "Two trays, 1 block and 5 blocks. Ask 'which tray has more?' and wait. Then 'which has fewer?'",
      exemplar: "The child points to or looks at the 5-block tray for more and the 1-block tray for fewer.",
      criteria: ["Independent: both answers correct on 2 of 3 pairs with no cue.", "Prompted: correct after the adult lines the blocks up side by side.", "Eye gaze and reaching count as pointing."],
    },
    on_level: {
      prompt: "Two trays with clearly different amounts (for example 2 and 4). Ask 'more?' then 'fewer?'",
      exemplar: "Points to the 4-tray for more and the 2-tray for fewer.",
      criteria: ["Independent: both correct on 2 of 3 pairs, no cue.", "Prompted: correct after the adult spreads each group into a line.", "Record not observed if the child does not look at either tray."],
    },
    harder: {
      prompt: "Two trays where the larger group is made of smaller objects (3 big blocks versus 5 small beads). Ask 'more?' then 'fewer?'",
      exemplar: "Points to the 5-bead tray for more even though the beads are smaller.",
      criteria: ["Independent: both correct on 2 of 3 pairs with no cue.", "Prompted: correct after the adult pairs the objects one to one.", "Choosing the tray with the bigger objects is recorded as not yet, never as wrong."],
    },
  },
  "copy-two-step-pattern": {
    easier: {
      prompt: "A model row of 2 blocks (red, blue) and a supply of both colours. Say 'make one like mine'.",
      exemplar: "The child places red then blue beneath the model.",
      criteria: ["Independent: both positions match with no cue.", "Prompted: matches after the adult points to the next model block.", "Hand-under-hand placement is partner-assisted."],
    },
    on_level: {
      prompt: "A model row of 4 blocks in an AB colour pattern and a supply of both colours. Say 'make one like mine'.",
      exemplar: "All four blocks placed in the same red-blue-red-blue order as the model.",
      criteria: ["Independent: all 4 positions match, no cue.", "Prompted: matches after the adult points to the next model block.", "Directing a partner by pointing counts."],
    },
    harder: {
      prompt: "A model row of 6 blocks in an AB pattern using shape instead of colour (cube, cylinder, cube ...). Say 'make one like mine'.",
      exemplar: "Six blocks placed alternating cube and cylinder to match the model.",
      criteria: ["Independent: all 6 positions match, no cue.", "Prompted: matches after the adult touches each model block in turn.", "A colour-based copy of a shape pattern is recorded as not yet."],
    },
  },
  "extend-pattern-next": {
    easier: {
      prompt: "An AB pattern of 4 blocks and two offered blocks (one of each colour). Ask 'what comes next?'",
      exemplar: "The child picks or looks at the colour that continues the pattern and places it at the end.",
      criteria: ["Independent: correct on 2 of 3 patterns with no cue.", "Prompted: correct after the adult touches each block while naming the colours.", "Eye gaze toward the correct block counts."],
    },
    on_level: {
      prompt: "An AB pattern of 5 blocks and two offered blocks. Ask 'what comes next?' and wait.",
      exemplar: "Picks the colour that continues the pattern and places it at the end.",
      criteria: ["Independent: correct on 2 of 3 patterns, no cue.", "Prompted: correct after the adult names the colours along the row.", "Placing the block anywhere but the end is recorded as not yet."],
    },
    harder: {
      prompt: "An AB pattern of 5 blocks with a third distractor colour among the offered blocks. Ask 'what comes next?'",
      exemplar: "Ignores the distractor colour and places the continuing colour at the end.",
      criteria: ["Independent: correct on 2 of 3 patterns with no cue.", "Prompted: correct after the adult touches each block while naming the colours.", "Choosing the distractor is recorded as not yet."],
    },
  },
  "show-one-more": {
    easier: {
      prompt: "One block on the table. Say 'one more' and hand over a single block, then ask 'how many now?' Offer fingers or dot cards 1-3.",
      exemplar: "The child adds the block and shows two fingers or the 2-dot card.",
      criteria: ["Independent: adds the block and shows the correct total, no cue.", "Prompted: shows the total after a modelled recount.", "A matched dot card is as valid as a spoken number."],
    },
    on_level: {
      prompt: "A group of 1 to 3 blocks. Say 'one more' with a supply of blocks in reach, then 'how many now?'",
      exemplar: "Adds exactly one block and shows the new total on fingers, a dot card or AAC.",
      criteria: ["Independent: adds exactly one and shows the correct total, no cue.", "Prompted: adds one after the adult hands over a single block, or shows the total after a modelled recount.", "Adding two blocks is recorded as not yet."],
    },
    harder: {
      prompt: "A group of 4 blocks. Say 'one more', then 'how many now?' Offer fingers or dot cards 3-5.",
      exemplar: "Adds one block and shows five fingers or the 5-dot card.",
      criteria: ["Independent: adds exactly one and shows the correct total, no cue.", "Prompted: shows the total after a modelled recount.", "The larger set is the difficulty; no speed criterion."],
    },
  },
  "take-one-away": {
    easier: {
      prompt: "Two objects. Remove one in front of the child and ask 'how many are left?' Offer fingers or dot cards.",
      exemplar: "Points to the remaining object or shows one finger.",
      criteria: ["Independent: correct on 2 of 3 trials with no cue.", "Prompted: correct after the adult says 'count what is left'.", "Record not observed if the child is not watching the removal."],
    },
    on_level: {
      prompt: "Two or three objects. One is removed in view (or the child removes it). Ask 'how many are left?'",
      exemplar: "Shows the remaining amount by pointing to the group, fingers or the matching dot card.",
      criteria: ["Independent: correct on 2 of 3 trials, no cue.", "Prompted: correct after 'count what is left'.", "Showing the removed amount instead is recorded as not yet."],
    },
    harder: {
      prompt: "Three objects; one is removed under a cup so it is hidden rather than visibly set aside. Ask 'how many are left?'",
      exemplar: "Shows two fingers or the 2-dot card for the two visible objects.",
      criteria: ["Independent: correct on 2 of 3 trials with no cue.", "Prompted: correct after the adult lifts the cup and recounts.", "Hiding the removed object is the difficulty; set size stays at three."],
    },
  },
  "follow-position-words": {
    easier: {
      prompt: "A toy and an open box. Say 'in' with a picture card showing in; then 'on'. Two positions only.",
      exemplar: "Places the toy in the box, then on the box, following the word plus picture.",
      criteria: ["Independent: both positions correct with no gesture from the adult.", "Prompted: correct after the adult points to the location.", "Picture cards may replace the spoken word."],
    },
    on_level: {
      prompt: "A toy and an open box. Say 'in', 'on', 'under', one at a time, each paired with a picture card.",
      exemplar: "Places or directs the toy to all three positions.",
      criteria: ["Independent: all three positions correct, no gesture.", "Prompted: correct after the adult points to the location.", "Hand-under-hand placement is partner-assisted."],
    },
    harder: {
      prompt: "A toy, a box and a chair. Say 'under the chair', 'on the box', 'in the box', spoken only, no picture card.",
      exemplar: "Places the toy under the chair, then on the box, then in the box, from the words alone.",
      criteria: ["Independent: all three correct from the spoken words alone.", "Prompted: correct after a picture card or point is added.", "Two containers and no card are the difficulty."],
    },
  },
  "match-shapes-outlines": {
    easier: {
      prompt: "A two-piece shape puzzle (circle and square). Say 'put the shapes in'.",
      exemplar: "Each piece placed on its outline, turning as needed.",
      criteria: ["Independent: both placed correctly with self-corrections allowed and no cue.", "Prompted: correct after the adult turns the piece or taps the right outline.", "Hand-under-hand is partner-assisted."],
    },
    on_level: {
      prompt: "A three-piece puzzle or sorter (circle, square, triangle). Say 'put the shapes in'.",
      exemplar: "All three pieces placed onto their outlines or through their holes.",
      criteria: ["Independent: all three placed correctly, no cue.", "Prompted: correct after the adult turns a piece or taps the outline.", "Trying a piece on a wrong outline and moving it is a self-correction, not an error."],
    },
    harder: {
      prompt: "A four-piece puzzle (circle, square, triangle, rectangle) with the rectangle outline rotated. Say 'put the shapes in'.",
      exemplar: "All four placed, rotating the rectangle to fit.",
      criteria: ["Independent: all four placed with no cue.", "Prompted: correct after the adult rotates one piece.", "The rotated rectangle is the difficulty."],
    },
  },
  "sort-shape-blocks": {
    easier: {
      prompt: "Four blocks (2 circles, 2 triangles) all the same colour and size; two trays with outlines. Say 'sort them'.",
      exemplar: "Each block placed in the tray with its matching outline.",
      criteria: ["Independent: all 4 sorted correctly, no cue.", "Prompted: correct after the adult holds one block beside each outline.", "Items left unsorted are recorded as not yet."],
    },
    on_level: {
      prompt: "Six blocks (3 circles, 3 triangles) of mixed sizes and colours; two trays marked with a shape outline. Say 'sort them'.",
      exemplar: "All six sorted by shape despite the size and colour differences.",
      criteria: ["Independent: all 6 sorted correctly with no cue.", "Prompted: correct after the adult holds one block beside each outline.", "Sorting by colour is recorded as not yet, never as wrong."],
    },
    harder: {
      prompt: "Eight blocks (circles, triangles) including a semicircle and a thin triangle, mixed sizes and colours. Say 'sort them'.",
      exemplar: "All eight sorted by shape family, with the unusual shapes placed correctly.",
      criteria: ["Independent: all 8 sorted with no cue.", "Prompted: correct after the adult traces the edges of an unusual shape.", "The unusual members are the difficulty."],
    },
  },
  "copy-block-structure": {
    easier: {
      prompt: "A model of 2 stacked blocks. Say 'build one like mine'.",
      exemplar: "Two blocks stacked beside the model.",
      criteria: ["Independent: the arrangement matches with no cue.", "Prompted: matches after the adult points to the block out of place.", "Hand-under-hand stacking is partner-assisted."],
    },
    on_level: {
      prompt: "A model of 3 blocks (a stack of two beside one). Say 'build one like mine'.",
      exemplar: "A copy with the same blocks in the same arrangement.",
      criteria: ["Independent: arrangement matches, no cue.", "Prompted: after the adult points to the misplaced block.", "Directing a partner counts as the child's build."],
    },
    harder: {
      prompt: "A model of 4 blocks including one placed at an angle (a bridge: two bases and a plank). Say 'build one like mine'.",
      exemplar: "Two supports with a plank across, matching the model.",
      criteria: ["Independent: arrangement matches with no cue.", "Prompted: after the adult points to the plank position.", "The angled piece is the difficulty."],
    },
  },
  "sort-by-one-feature": {
    easier: {
      prompt: "Four objects, two clearly big and two clearly little, and two trays. Say 'sort them', then hold up a new object and ask 'where does it go?'",
      exemplar: "Each object in the matching tray and the new object placed correctly.",
      criteria: ["Independent: all placements correct with no cue.", "Prompted: correct after the adult holds the new object next to each tray.", "Reaching toward the correct tray counts."],
    },
    on_level: {
      prompt: "Six everyday objects (big/little) and two trays. Say 'sort them', then show a new object: 'where does it go?'",
      exemplar: "All six sorted and the new object placed in the right tray.",
      criteria: ["Independent: all placements correct, no cue.", "Prompted: correct after the adult holds the new object beside each tray.", "Items left unsorted are recorded as not yet."],
    },
    harder: {
      prompt: "Eight objects where size differences are moderate (a cup versus a mug) and two trays. Say 'sort them', then a new object.",
      exemplar: "All eight sorted by size and the new object placed correctly.",
      criteria: ["Independent: all placements correct with no cue.", "Prompted: correct after the adult stands two objects side by side.", "Moderate contrast is the difficulty."],
    },
  },
  "compare-length-directly": {
    easier: {
      prompt: "Two ribbons, one twice as long as the other, laid with ends aligned by the adult. Ask 'which is longer?'",
      exemplar: "Points to the longer ribbon.",
      criteria: ["Independent: correct on 2 of 3 pairs with no cue.", "Prompted: correct after the adult runs a finger along each ribbon.", "Eye gaze counts as pointing."],
    },
    on_level: {
      prompt: "Two objects of clearly different length, unaligned. Ask 'which is longer?' and wait.",
      exemplar: "Lines up the ends (or watches the adult do so) and points to the longer one.",
      criteria: ["Independent: lines up the ends and chooses correctly on 2 of 3 pairs, no cue.", "Prompted: correct after the adult lines up the ends.", "Choosing without aligning is recorded as not yet if the answer depended on offset."],
    },
    harder: {
      prompt: "Two objects of moderately different length placed offset so the shorter appears to stick out further. Ask 'which is longer?'",
      exemplar: "Moves the objects to align the ends, then points to the truly longer one.",
      criteria: ["Independent: aligns and chooses correctly on 2 of 3 pairs with no cue.", "Prompted: correct after the adult aligns the ends.", "The misleading offset is the difficulty."],
    },
  },
  "full-empty-containers": {
    easier: {
      prompt: "Two identical clear jars, one full of beads, one empty. Ask 'which is full?' then 'which is empty?'",
      exemplar: "Points to the full jar, then the empty jar.",
      criteria: ["Independent: both correct with no cue.", "Prompted: correct after the adult tips each jar.", "An AAC full/empty button is a valid answer."],
    },
    on_level: {
      prompt: "Two clear containers of different shapes, one full, one empty. Ask 'full?' then 'empty?'",
      exemplar: "Points to or places the matching picture card on the full container, then the empty one.",
      criteria: ["Independent: both correct, no cue.", "Prompted: correct after the adult tips each container.", "Picture cards may replace pointing."],
    },
    harder: {
      prompt: "Three containers: full, empty and half full. Ask 'which is full?' and 'which is empty?'",
      exemplar: "Points to the full and the empty containers, leaving the half-full one.",
      criteria: ["Independent: both correct with no cue on 2 of 3 trials.", "Prompted: correct after the adult tips each container.", "The half-full distractor is the difficulty."],
    },
  },
  "pick-heavier-object": {
    easier: {
      prompt: "A large light balloon and a small heavy stone placed one in each hand (or on each palm). Ask 'which is heavier?'",
      exemplar: "Picks or looks at the stone.",
      criteria: ["Independent: correct on 2 of 3 pairs with no cue.", "Prompted: correct after the adult lifts each object slowly.", "Record not observed if the child will not hold or touch the objects."],
    },
    on_level: {
      prompt: "Two objects with a clear weight difference, one in each hand. Ask 'which is heavier?'",
      exemplar: "Hands over or looks at the heavier object.",
      criteria: ["Independent: correct on 2 of 3 pairs, no cue.", "Prompted: correct after the adult lifts each object slowly.", "Objects placed on a lap tray count the same as held."],
    },
    harder: {
      prompt: "Two objects the same size where the weight difference is moderate (a full and a half-full identical bottle). Ask 'which is heavier?'",
      exemplar: "Lifts both and picks the full bottle.",
      criteria: ["Independent: correct on 2 of 3 pairs with no cue.", "Prompted: correct after the adult lifts each object slowly.", "Same size, moderate difference is the difficulty."],
    },
  },
};

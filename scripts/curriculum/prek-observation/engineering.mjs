/** PreK observation protocols — engineering and design (k12w5-prek-engineering). Falls and rebuilds are allowed; frustration is a regulation note, never a score. */
export const protocols = {
  "choose-material-fix": {
    easier: { prompt: "A gap in a block road and two pieces (one fits, one too short). Say 'fix the road' and wait.", exemplar: "Tries a piece in the gap and watches the car.", criteria: ["Independent: a piece tried in the gap with no cue.", "Prompted: after the adult holds each piece over the gap.", "Choosing the fitting piece first is noted, not required."] },
    on_level: { prompt: "A gap in a block road and three pieces (fits, too short, too tall). Say 'fix the road'.", exemplar: "A piece placed or directed into the gap; the car is tried.", criteria: ["Independent: a piece tried in the gap with no cue.", "Prompted: after each piece is held over the gap.", "Hand guided to place is partner-assisted."] },
    harder: { prompt: "Two gaps of different sizes and four pieces. Say 'fix the road'.", exemplar: "Pieces tried in both gaps.", criteria: ["Independent: pieces tried in both gaps with no cue.", "Prompted: after a piece is held over a gap.", "Two gaps is the difficulty."] },
  },
  "imitate-modeled-fix": {
    easier: { prompt: "Push a wheel back onto a toy while the child watches, then hand over a matching toy with the wheel half off.", exemplar: "Pushes the wheel back on.", criteria: ["Independent: fix repeated with no further cue on 2 of 3 problems.", "Prompted: after the adult points to the part to move.", "Hand-under-hand is partner-assisted."] },
    on_level: { prompt: "Fix a problem on one toy (wheel, block turned flat) while the child watches; hand over a matching toy with the same problem.", exemplar: "The fix repeated.", criteria: ["Independent: repeated with no further cue on 2 of 3.", "Prompted: after a point to the part.", "Falls and retries are allowed."] },
    harder: { prompt: "Model the fix, then hand over a different toy with the same kind of problem.", exemplar: "The fix carried to a different toy.", criteria: ["Independent: repeated on the new toy with no cue on 2 of 3.", "Prompted: after a point to the part.", "The different toy is the difficulty (transfer)."] },
  },
  "make-block-bridge": {
    easier: { prompt: "Two support blocks already set the right distance apart and a flat plank. Say 'make a bridge for the car'.", exemplar: "Lays the plank across; the car passes under.", criteria: ["Independent: a standing bridge with no cue.", "Prompted: after the adult taps the top of each support.", "Hand-under-hand plank placement is partner-assisted."] },
    on_level: { prompt: "Two support blocks and a flat plank in a pile. Say 'make a bridge for the car'.", exemplar: "Supports set apart, plank laid across, car passes under.", criteria: ["Independent: a standing bridge with no cue; adjustments allowed.", "Prompted: after the adult moves the supports to the right distance.", "Falls and rebuilds are allowed."] },
    harder: { prompt: "Four blocks of mixed sizes and a plank. Say 'make a bridge for the car'.", exemplar: "Picks two matching supports and builds.", criteria: ["Independent: a standing bridge with no cue.", "Prompted: after the supports are moved.", "Choosing matching supports is the difficulty."] },
  },
  "point-to-problem": {
    easier: { prompt: "A toy with a very loose wheel. Wiggle it once, then ask 'what needs fixing?'.", exemplar: "Points to or touches the loose wheel.", criteria: ["Independent: 3 of 4 problems located with no cue beyond the single wiggle.", "Prompted: located after the adult wiggles it again.", "Pointing is the evidence; fixing is separate."] },
    on_level: { prompt: "A toy with a visibly loose wheel or a build with a leaning part. Ask 'what needs fixing?'; four problems.", exemplar: "The faulty part indicated.", criteria: ["Independent: 3 of 4 located with no cue.", "Prompted: after the toy is wiggled to show the fault.", "Eye gaze counts."] },
    harder: { prompt: "A build with one leaning part among several similar parts. Ask 'what needs fixing?'.", exemplar: "The faulty part found among similar parts.", criteria: ["Independent: 3 of 4 located with no cue.", "Prompted: after a wiggle.", "Similar parts are the difficulty."] },
  },
  "rebuild-wider-base": {
    easier: { prompt: "After a narrow tower falls, place two blocks side by side and say 'build on these'.", exemplar: "Builds up from the wide base.", criteria: ["Independent: builds on the wider base with no further cue on 2 of 3 rebuilds.", "Prompted: after the adult adds a third base block.", "Tower height is not the evidence."] },
    on_level: { prompt: "After a narrow tower falls, say 'build it again' and wait.", exemplar: "Two or more blocks side by side at the bottom, fewer on top.", criteria: ["Independent: wider base chosen with no cue on 2 of 3 rebuilds.", "Prompted: after one extra block is placed beside the base.", "The idea of 'wide bottom' is the evidence."] },
    harder: { prompt: "With a new set of blocks (different shapes), say 'build a tower that will not fall'.", exemplar: "Starts wide without a fall first.", criteria: ["Independent: wider base chosen with no cue and no prior fall.", "Prompted: after an extra block is placed beside the base.", "No prior fall is the difficulty."] },
  },
  "signal-a-need": {
    easier: { prompt: "During building, let the blocks run out with the 'more' card right beside the child's hand. Pause expectantly.", exemplar: "Signals 'more' by card, sign, gesture or button.", criteria: ["Independent: a clear signal on 2 of 3 opportunities after the pause only.", "Prompted: after the adult holds up the 'more' card.", "The request is honoured right away."] },
    on_level: { prompt: "During building, blocks run out or a piece will not fit; 'more' and 'help' cards are in reach. Pause expectantly.", exemplar: "Signals 'more' or 'help' before or instead of giving up.", criteria: ["Independent: a clear signal on 2 of 3 opportunities after the pause only.", "Prompted: after the 'more' and 'help' cards are held up.", "Any modality counts."] },
    harder: { prompt: "During outdoor sand building, the cards on the child's board; the spade is missing. Pause expectantly.", exemplar: "Signals a need in the new setting.", criteria: ["Independent: a clear signal on 2 of 3 opportunities after the pause only.", "Prompted: after the cards are held up.", "The new setting is the difficulty (transfer)."] },
  },
  "spot-the-gap": {
    easier: { prompt: "A short toy track with one large piece missing. Ask 'what is wrong?'.", exemplar: "Points to, looks at or touches the gap.", criteria: ["Independent: gap found on 3 of 4 layouts with no cue.", "Prompted: found after the adult rolls a car that stops at the gap.", "Eye gaze counts as pointing."] },
    on_level: { prompt: "A toy road or train track with one piece removed. Ask 'what is wrong?'; four layouts.", exemplar: "The gap indicated on most layouts.", criteria: ["Independent: found on 3 of 4 with no cue.", "Prompted: after a car stops at the gap.", "Fixing is not required."] },
    harder: { prompt: "A longer track with a small gap partly hidden by a toy tree. Ask 'what is wrong?'.", exemplar: "A less obvious gap found.", criteria: ["Independent: found on 3 of 4 layouts with no cue.", "Prompted: after a car stops at the gap.", "The partly hidden gap is the difficulty."] },
  },
  "stack-five-tower": {
    easier: { prompt: "Large blocks with the first one placed on a flat tray. Say 'build a tall tower'.", exemplar: "A standing tower of at least three.", criteria: ["Independent: a standing tower of 3 or more with no cue.", "Prompted: after the adult steadies the base block.", "Directing each placement by pointing counts as independent direction."] },
    on_level: { prompt: "Large blocks on the floor. Say 'build a tall tower'.", exemplar: "At least five blocks standing when hands are removed.", criteria: ["Independent: a standing tower of 5 with no cue; falls and rebuilds allowed.", "Prompted: after the base block is steadied.", "Hand-under-hand placement is partner-assisted."] },
    harder: { prompt: "Medium blocks on the floor. Say 'build a tall tower'.", exemplar: "Five smaller blocks standing.", criteria: ["Independent: a standing tower of 5 with no cue.", "Prompted: after the base is steadied.", "Smaller blocks are the difficulty."] },
  },
  "try-another-way": {
    easier: { prompt: "A shape sorter with one piece handed over upside down. Wait.", exemplar: "Turns the piece and tries again.", criteria: ["Independent: a changed second attempt on 2 of 3 failed fits with no cue.", "Prompted: after 'try another way' or a tap on the piece.", "Frustration is a regulation note, never a score."] },
    on_level: { prompt: "A puzzle or sorter where a first attempt fails. Wait; three failed fits.", exemplar: "Turns, flips or swaps the piece and tries again.", criteria: ["Independent: a changed second attempt on 2 of 3 failed fits with no cue.", "Prompted: after 'try another way' or a tap.", "Hand guided to turn the piece is partner-assisted."] },
    harder: { prompt: "A new puzzle the child has not seen, with a piece that needs two changes (flip and turn).", exemplar: "Makes more than one change before success.", criteria: ["Independent: changed attempts on 2 of 3 failed fits with no cue.", "Prompted: after 'try another way'.", "The unfamiliar puzzle and two changes are the difficulty."] },
  },
};

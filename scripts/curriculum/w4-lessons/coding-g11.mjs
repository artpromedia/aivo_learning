/**
 * K12-9 Wave 4 authored skill-lesson source: Coding Grade 11 / CSTA Level 3B
 * (`coding-g11`, 27 Grade 11 skills across Algorithms & Programming, Computing
 * Systems, Data & Analysis, Impacts of Computing, and Networks & the Internet).
 *
 * Compiled into `coding-g11-lessons-fall-2026.ts` by
 * `scripts/curriculum/k12-9-wave4-lesson-packs.mjs`.
 *
 * Tutor: Pixel · Graphs: `k12w2-coding-9-12`, `csta-coding-3-12`
 */

export const lessons = {
  // =========================================================================
  // ALGORITHMS & PROGRAMMING (16 skills)
  // =========================================================================

  "csta.3b-ap-08": {
    materials:
      "system pipeline architecture cards, probability threshold sliders, and hybrid AI-control trace sheets",
    stimulus:
      "Curbside Recycling Conveyor Pipeline (Hybrid AI + Deterministic Control)\nStage 1 [Sensor I/O]: Optical camera and near-infrared scanner capture a 640x480 image plus reflectance spectrum.\nStage 2 [Learned Model]: Convolutional neural network scores probabilities P = [PET: 0.78, HDPE: 0.14, Paper: 0.08].\nStage 3 [Policy Rule]: IF max(P) >= 0.75 AND argmax(P) == \"PET\" THEN fireAirJet(chute=1) ELSE routeToManualBelt().\nStage 4 [Actuator]: Pneumatic valve opens jet 1 for 40 ms or leaves the container moving toward manual inspection.",
    teach:
      "Modern software and physical systems rarely rely on artificial intelligence alone; instead, they embed a learned model inside a larger deterministic pipeline. In the recycling conveyor architecture, Stage 1 reads raw hardware telemetry, Stage 2 runs a neural network whose learned weights convert pixels and spectra into class probabilities, Stage 3 applies an explicit policy threshold written by engineers, and Stage 4 drives the physical valve. Separating the probabilistic inference step from the deterministic decision rule clarifies where training-data errors enter and where hard safety or fallback thresholds constrain what the physical system can do.",
    guided: {
      prompt:
        "A crinkled bottle passes under the scanner and Stage 2 outputs P = [PET: 0.71, HDPE: 0.21, Paper: 0.08]. Following Stage 3 and Stage 4 of the pipeline, what physical action occurs?",
      choices: [
        "The bottle continues to the manual belt because 0.71 falls below the 0.75 confidence gate",
        "Air jet 1 fires automatically because PET still carries the largest score in the vector",
        "Stage 1 discards the camera frame and pauses the conveyor belt until all scores sum to 1.0",
      ],
      correct: 0,
      hint: "Check both parts of the Stage 3 AND condition: the highest label is PET, yet max(P) must also reach at least 0.75.",
    },
    practice: {
      prompt:
        "Which stage of the curbside recycling pipeline relies on parameters fitted from labeled training examples rather than fixed rules coded directly by an engineer?",
      choices: [
        "Stage 3, which compares the top probability against the 0.75 policy cutoff before acting",
        "Stage 2, which transforms camera and infrared features into material probability scores",
        "Stage 4, which energizes the pneumatic solenoid valve to direct plastic toward chute 1",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Connect each subsystem inside an intelligent transit-bus safety pipeline to the functional role it plays.",
      pairs: [
        ["Roof LiDAR & wheel-speed encoders", "Raw environmental measurement"],
        ["Trained pedestrian-intent neural classifier", "Probabilistic AI inference"],
        ["Hard brake clamp when radar headway < 10 m", "Deterministic safety guardrail"],
        ["Hydraulic brake caliper controller", "Physical mechanical actuation"],
      ],
    },
    check: {
      prompt:
        "An adaptive highway vehicle combines a learned lane-cut-in detector with a deterministic radar override that brakes whenever headway drops below 15 meters. Sun glare lowers the vision score to 0.39 while headway falls to 11 meters. How does the system respond?",
      choices: [
        "Braking is suppressed because the learned vision classifier reports low confidence under glare",
        "The radar retrains the vision weights on the fly before commanding deceleration on the wheels",
        "The deterministic radar override engages braking independently of the low vision probability",
      ],
      correct: 2,
    },
    reteach:
      "Draw four boxes across a page labeled Sense, Infer, Decide, and Act, then drop each part of a real-world system into one box. Ask which box would change if you fed the company ten thousand new labeled examples without editing a single IF statement—that box is the AI inference component. Everything checking fixed numeric thresholds, enforcing physical safety envelopes, or toggling motors belongs in the deterministic control and actuation layers surrounding the model.",
    transfer: {
      setting: "Hospital radiology triage queue",
      prompt:
        "A hospital triage pipeline moves chest scans to an urgent review stack whenever an AI nodule detector scores at least 0.80, while a radiologist signs every diagnosis. If administrators lower that routing cutoff from 0.80 to 0.60, what downstream operational shift follows?",
      choices: [
        "More borderline scans enter the urgent stack, increasing review load while surfacing more subtle findings",
        "The underlying neural network weights automatically update to cut false alarms without clinical feedback",
        "Scans below 0.60 are permanently finalized as healthy without remaining available in the routine queue",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "An autonomous warehouse tug uses a trained floor-segmentation model, a deterministic LiDAR collision bubble, and a physical contact bumper. If dark warehouse shadows cause the segmentation model to score a pallet corner as clear floor with 0.84 confidence, how is a collision still prevented?",
      choices: [
        "The segmentation model overrides LiDAR depth readings whenever its visual score exceeds 0.80",
        "The deterministic LiDAR distance bubble halts the drive motors even though vision predicts clear floor",
        "The pallet disappears from the route planner until the camera recalibrates white balance after impact",
      ],
      correct: 1,
      rubric: {
        what: "Tracing how an AI inference component interacts with deterministic policy rules and physical safety layers",
        notYet:
          "Treats the entire pipeline as AI or overlooks how deterministic thresholds and safety guardrails constrain model predictions.",
        partly:
          "Identifies the learned model inside a system, needing one cue to trace how threshold shifts or deterministic overrides shape downstream action.",
        yes: "Distinguishes sensor I/O, learned AI inference, policy thresholds, and actuation cleanly across software and physical contexts.",
      },
    },
  },

  "csta.3b-ap-09": {
    materials:
      "depth-2 minimax game trees, heuristic scoring worksheets, and alpha-beta pruning trace cards",
    stimulus:
      "Minimax Move Selector & Depth-2 Game Tree (MAX Turn)\nFUNCTION minimax(state, depth, isMaxTurn):\n  IF depth == 0 OR isTerminal(state) THEN RETURN evaluate(state)\n  IF isMaxTurn THEN\n    best = -INFINITY\n    FOR each move IN legalMoves(state):\n      best = MAX(best, minimax(apply(state, move), depth - 1, false))\n    RETURN best\n  ELSE\n    best = +INFINITY\n    FOR each move IN legalMoves(state):\n      best = MIN(best, minimax(apply(state, move), depth - 1, true))\n    RETURN best\n\nEvaluated Leaf Scores After Opponent (MIN) Replies:\n  Move A -> MIN chooses among [+4, -3, +7]\n  Move B -> MIN chooses among [+2, +5]\n  Move C -> MIN chooses among [+9, -1, +1]",
    teach:
      "An adversarial game-playing algorithm does not gamble that a human opponent will make a careless reply; instead, minimax models the opponent as minimizing the bot's score on the next ply. Starting from legal moves at the current board state, the algorithm recursively explores replies down to a depth limit or terminal board, evaluates leaves with a domain heuristic, and backs scores up by alternating MIN and MAX. In the stimulus tree, Move C contains the single highest leaf (+9), yet a strong opponent will pick the reply yielding -1, whereas Move B guarantees at least +2 regardless of which reply the human selects.",
    guided: {
      prompt:
        "Back up the leaf scores in the depth-2 game tree assuming MIN chooses the lowest value under each branch and MAX chooses the highest backed-up value. Which move does minimax pick?",
      choices: [
        "Move C with backed-up value +9, because it holds the strongest possible single leaf outcome",
        "Move B with backed-up value +2, because MIN restricts Move A to -3 and Move C to -1",
        "Move A with backed-up value +4, because its opening reply exceeds Move B's opening reply",
      ],
      correct: 1,
      hint: "Compute MIN's lowest score inside each bracket first: Move A gives -3, Move B gives +2, and Move C gives -1.",
    },
    practice: {
      prompt:
        "A tile-control bot scores non-terminal boards using evaluate(b) = 3 * myCorners + myTiles - 3 * oppCorners - oppTiles. Compare Move 1 (myCorners=2, myTiles=11, oppCorners=1, oppTiles=14), Move 2 (myCorners=1, myTiles=12, oppCorners=1, oppTiles=10), and Move 3 (myCorners=1, myTiles=15, oppCorners=0, oppTiles=12). Which move scores highest?",
      choices: [
        "Move 1 with score +4, because holding two corners outweighs the tile deficit",
        "Move 2 with score +5, because matching opponent corners keeps the gap positive",
        "Move 3 with score +6, whereas Move 1 evaluates to 0 and Move 2 evaluates to +2",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Associate each function or mechanism in an adversarial game-playing agent with the computational job it handles.",
      pairs: [
        ["legalMoves(state)", "Enumerates only rule-compliant actions from the current board"],
        ["evaluate(state)", "Estimates positional strength when search hits the depth cutoff"],
        ["MIN branch recursion", "Models the opponent selecting the reply most damaging to MAX"],
        ["Alpha-beta cutoff", "Skips sibling subtrees that cannot improve an already guaranteed bound"],
      ],
    },
    check: {
      prompt:
        "During alpha-beta search at MAX's root node, exploring Move A sets alpha = +4. Next, under Move B (a MIN node), the first evaluated child returns +2. Why can the algorithm prune the remaining unexplored replies under Move B?",
      choices: [
        "MIN can force a score of +2 or lower under Move B, so Move B can never surpass MAX's secured +4",
        "Any leaf below +4 is discarded globally from the tree even if it sits inside a stronger move",
        "Seeing +2 proves that every remaining child under Move B must evaluate strictly above +4",
      ],
      correct: 0,
    },
    reteach:
      "Read a minimax tree from the bottom row upward like a tournament bracket where the lower round wants small numbers and the upper round wants large numbers. Circle the minimum value inside every MIN group first—that number is the worst outcome the human can force if you choose that move. Then compare only those circled worst-case numbers and pick the largest one, which secures the best guaranteed floor against an alert opponent.",
    transfer: {
      setting: "Power-grid dispatch game simulator",
      prompt:
        "An engineering student writes a minimax bot for a two-player grid-defense game against a demand-spike adversary, but mistakenly calls MAX in both the isMaxTurn and opponent branches. How does that defect distort the bot's play?",
      choices: [
        "The bot refuses to expand any branch past depth 1 because MAX never changes sign",
        "The bot plays as if the human opponent actively cooperates to maximize the bot's score",
        "The bot restricts itself to defensive draws by ignoring every move with a positive score",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a strategy card game, leaf boards are scored with H = 2 * control - risk. On MAX's turn, Move Shield lets MIN pick between (control=4, risk=3) or (control=3, risk=4), while Move Rush lets MIN pick between (control=6, risk=2) or (control=2, risk=5). Which move does minimax choose and with what backed-up score?",
      choices: [
        "Move Rush with backed-up value +10, choosing the peak leaf across all four outcomes",
        "Move Rush with backed-up value +4.5, averaging its two possible opponent responses",
        "Move Shield with backed-up value +2, since MIN holds Move Shield to +2 and Move Rush to -1",
      ],
      correct: 2,
      rubric: {
        what: "Evaluating board heuristics and backing up optimal adversarial moves through a minimax search tree",
        notYet:
          "Picks moves solely by the single highest leaf score or averages opponent replies instead of applying alternating MIN and MAX bounds.",
        partly:
          "Computes individual leaf heuristic scores accurately, needing one cue to back up MIN's lowest reply before maximizing at the root.",
        yes: "Evaluates leaf heuristics accurately, traces MIN and MAX ply reversals cleanly, and justifies alpha-beta pruning bounds.",
      },
    },
  },

  "csta.3b-ap-10": {
    materials:
      "algorithm adaptation cards, binary-search pointer strips, and custom comparator sorting tables",
    stimulus:
      "Adapted Binary Search: Locate the First Broken Commit\n// commits[0..n-1] are ordered oldest to newest:\n// passes(commits[i]) is true for 0..k-1 and false for k..n-1.\nFUNCTION findFirstBroken(commits):\n  low = 0\n  high = length(commits) - 1\n  firstBroken = -1\n  WHILE low <= high:\n    mid = FLOOR((low + high) / 2)\n    IF passes(commits[mid]) == false THEN\n      firstBroken = mid\n      high = mid - 1      // keep searching left for an earlier failure\n    ELSE\n      low = mid + 1\n  RETURN firstBroken",
    teach:
      "Classic algorithms rarely drop straight into real software unmodified; developers adapt their comparison rules, stopping behavior, or auxiliary structures to fit domain invariants. Standard binary search halts as soon as it spots a match, yet bug bisection asks for the earliest failing commit across a monotonic sequence of passing then failing builds. By recording mid in firstBroken and setting high = mid - 1 instead of returning early, the adapted search preserves O(log n) probe count while guaranteeing the leftmost boundary index.",
    guided: {
      prompt:
        "Trace findFirstBroken on the 8-commit array [P, P, P, P, P, F, F, F] indexed 0 through 7 (where P means passes == true and F means false). Which probe sequence and final return value occur?",
      choices: [
        "Probes indices 3, 5, 6 and returns index 6 after narrowing rightward",
        "Probes indices 4, 5 and returns index 5 immediately on the first F seen",
        "Probes indices 3, 5, 4 and returns index 5 once low exceeds high",
      ],
      correct: 2,
      hint: "Start with low=0, high=7 so mid=3 (P -> low=4); next mid=FLOOR((4+7)/2)=5 (F -> firstBroken=5, high=4); then mid=4 (P -> low=5).",
    },
    practice: {
      prompt:
        "Why does findFirstBroken update high = mid - 1 and continue looping after discovering passes(commits[mid]) == false instead of returning mid immediately?",
      choices: [
        "Earlier commits to the left of mid might also be broken, so the left half must be checked for an earlier transition",
        "The array may contain passing commits mixed randomly after failing commits, requiring a linear sweep",
        "Halting early would leave firstBroken at -1 because assignment executes only after the WHILE loop closes",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Pair each real-world computational task with the classic algorithm adaptation suited to its data and rules.",
      pairs: [
        ["First timestamp where battery temp exceeds 55 C in sorted logs", "Binary search tracking leftmost boundary"],
        ["Order clinic patients by urgency descending, then arrival ascending", "Merge sort with two-key comparator"],
        ["Fewest subway transfers from Central to Harbor", "Breadth-first search with visited set"],
        ["Detect repeated badge IDs across 40,000 gate entries", "Hash-table membership scan"],
      ],
    },
    check: {
      prompt:
        "A counselor adapts merge sort with comparator (gradeLevel DESC, requestId ASC) to schedule course petitions. Given [(11, 204), (12, 118), (11, 109), (12, 102)], what sorted list does the adapted algorithm output?",
      choices: [
        "[(11, 109), (11, 204), (12, 102), (12, 118)]",
        "[(12, 102), (12, 118), (11, 109), (11, 204)]",
        "[(12, 118), (12, 102), (11, 204), (11, 109)]",
      ],
      correct: 1,
    },
    reteach:
      "When adapting a familiar algorithm, audit three parts before changing code: the precondition on the input, the comparison predicate, and what must be preserved on ties or boundaries. For binary search, the precondition is monotonicity (every passing commit precedes every failing one), the predicate is passes(commits[mid]) == false, and the boundary rule shifts high left to confirm no earlier index satisfies the predicate. Trace a small 8-element index table with low, mid, high, and firstBroken columns to verify termination.",
    transfer: {
      setting: "City water-main sensor grid",
      prompt:
        "Engineers previously used unweighted breadth-first search with a FIFO queue to find the fewest valve hops between a pump and a pressure drop. Pipe segments now carry unequal meter lengths and crews need the shortest total pipe distance. How should the traversal be adapted?",
      choices: [
        "Sort the adjacency list alphabetically by valve ID while retaining the original FIFO queue",
        "Switch the FIFO queue to a LIFO stack so deeper pipe corridors are explored before branches",
        "Replace the FIFO queue with a priority queue ordered by cumulative distance and relax edge weights",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A telemetry script runs binary search directly on an unsorted sensor log whose timestamps arrived out of order across cellular gateways, returning 'not found' for an entry that exists. Why did the classic method break and what adaptation restores correctness?",
      choices: [
        "Binary search relies on monotonic order to safely discard half the range; sort by timestamp first or scan linearly",
        "Binary search requires an even array length; pad the log with sentinel timestamps before halving indices",
        "Binary search cannot compare numeric timestamps; convert each timestamp into a hash bucket key first",
      ],
      correct: 0,
      rubric: {
        what: "Adapting classic search, sort, and graph algorithms to custom predicates, tie-break rules, and input preconditions",
        notYet:
          "Applies a classic algorithm without verifying its preconditions or stops before refining boundary and tie-break logic.",
        partly:
          "Chooses an appropriate base algorithm for a new dataset, needing one cue to adjust boundary updates or tie-break comparators.",
        yes: "Adapts search, sorting, and traversal methods accurately while preserving input invariants and domain rules.",
      },
    },
  },

  "csta.3b-ap-11": {
    materials:
      "Big-O scaling charts, operation-count trace tables, and code-clarity rubric cards",
    stimulus:
      "Two Candidate Algorithms for hasDuplicateId(ids) on Unsorted Array of Length n\n// Algorithm A: Nested Pairwise Comparison\nFUNCTION hasDupA(ids):\n  FOR i = 0 TO length(ids) - 2:\n    FOR j = i + 1 TO length(ids) - 1:\n      IF ids[i] == ids[j] THEN RETURN true\n  RETURN false\n\n// Algorithm B: Hash-Set Membership\nFUNCTION hasDupB(ids):\n  seen = new HashSet()\n  FOR each id IN ids:\n    IF seen.contains(id) THEN RETURN true\n    seen.add(id)\n  RETURN false",
    teach:
      "Passing a single friendly test case tells you very little about whether an algorithm belongs in production. Engineers evaluate every candidate across three distinct axes: correctness across edge cases, asymptotic time and space efficiency as input size grows, and clarity for future maintainers. In the stimulus, hasDupA uses O(1) extra memory yet performs n(n - 1)/2 comparisons in the worst case—scaling quadratically as O(n^2)—whereas hasDupB trades O(n) extra memory for O(n) average-case runtime by checking a hash set once per element.",
    guided: {
      prompt:
        "Count the exact number of ids[i] == ids[j] comparisons executed by hasDupA on an array of n = 100 unique IDs with no duplicates.",
      choices: [
        "4,950 comparisons, given by 100 * 99 / 2 across all unordered index pairs",
        "10,000 comparisons, given by comparing every element against all 100 slots",
        "99 comparisons, given by scanning each element once against its immediate neighbor",
      ],
      correct: 0,
      hint: "For i = 0 there are 99 inner checks, for i = 1 there are 98, down to 1 check at i = 98; sum 1 + 2 + ... + 99 = n(n - 1)/2.",
    },
    practice: {
      prompt:
        "When an input list of unique IDs grows tenfold from n = 2,000 to n = 20,000, how do worst-case work and auxiliary memory change for hasDupA versus hasDupB?",
      choices: [
        "Both algorithms multiply work by 10x, while hasDupA doubles memory and hasDupB stays constant",
        "hasDupA grows roughly 100x in comparisons with O(1) extra space; hasDupB grows ~10x with O(n) extra space",
        "hasDupA grows roughly 20x in comparisons with O(n) extra space; hasDupB remains O(1) in both work and space",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Categorize each audit observation from an algorithm review under the evaluation dimension it reflects.",
      pairs: [
        ["Loop halts at n - 2 and misses comparing the last two elements", "Correctness defect"],
        ["Quadratic nested scan jumps from 2M to 200M steps at 10x input", "Time-efficiency trade-off"],
        ["Storing every prefix table consumes 4 GB of additional RAM", "Space-efficiency trade-off"],
        ["Cryptic identifiers a1, q, z9 inside deeply nested ternaries", "Clarity weakness"],
      ],
    },
    check: {
      prompt:
        "A student writes: maxVal = 0; FOR x IN nums: IF x > maxVal THEN maxVal = x; RETURN maxVal. It passes the test [4, 11, 7]. Which input reveals a correctness defect hidden by that first successful run?",
      choices: [
        "[0, 5, 12], because zero matches the initial sentinel value on index 0",
        "[9, 9, 9], because repeated equal elements never trigger strict greater-than",
        "[-15, -4, -22], because every value sits below 0 so the function returns 0 instead of -4",
      ],
      correct: 2,
    },
    reteach:
      "Use the three-lens checklist—Correctness, Scaling, Clarity—before signing off on any routine. First, try breaking correctness with hostile inputs: empty lists, single-element arrays, negative numbers, and boundary ties. Second, test scaling by multiplying n by 10: an O(n) algorithm takes roughly 10x work, an O(n log n) algorithm takes slightly above 10x, and an O(n^2) algorithm explodes by 100x. Third, ask whether a teammate who did not write the code can trace its purpose and invariants without deciphering opaque variable names.",
    transfer: {
      setting: "Embedded microcontroller sensor node",
      prompt:
        "A weather buoy runs on a microcontroller with only 4 KB of RAM and checks at most n = 20 probe IDs per cycle for duplicates. Why might an embedded engineer deliberately pick hasDupA over hasDupB despite hasDupA being O(n^2)?",
      choices: [
        "At n <= 20, at most 190 integer comparisons cost minimal CPU while avoiding hash-table RAM allocation",
        "Hash sets cannot store integer IDs on microcontrollers because modulo operations need floating-point units",
        "At n <= 20, hasDupA executes in O(log n) time because the inner loop stops after the midpoint",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two routines compute the median of 100,000 live telemetry readings: Routine X uses clear names with bubble sort (O(n^2), ~5e9 steps) and assumes non-empty input; Routine Y uses clear names with merge sort (O(n log n), ~1.7e6 steps) and returns null on an empty array. Which judgment accurately compares them?",
      choices: [
        "Routine X is preferable because sorting in place eliminates the empty-input branch check",
        "Routine Y dominates on asymptotic time scaling and empty-input correctness while keeping clarity",
        "Both routines are equivalent in practice because readability determines runtime on large arrays",
      ],
      correct: 1,
      rubric: {
        what: "Evaluating candidate algorithms jointly on edge-case correctness, asymptotic time/space efficiency, and code clarity",
        notYet:
          "Judges an algorithm from one passing sample or ignores how Big-O scaling and memory constraints interact with correctness.",
        partly:
          "Compares runtime growth accurately, needing one cue to surface hidden edge-case defects or space-time trade-offs.",
        yes: "Weighs correctness invariants, exact operation scaling, memory footprint, and readability to justify algorithm selection.",
      },
    },
  },

  "csta.3b-ap-13": {
    materials:
      "call-stack frame index cards, recursion tree diagrams, and trace-table grids",
    stimulus:
      "Recursive Function Execution Model\nFUNCTION foldCost(n):\n  IF n <= 1 THEN\n    RETURN 2\n  ELSE\n    sub = foldCost(n - 2)\n    RETURN sub + 3 * n\n\n// Call-stack rule: each recursive call pauses its current frame,\n// pushes a new frame with its own local parameter n, and resumes\n// only after the child frame returns a value.",
    teach:
      "Tracing recursion requires tracking two distinct phases: winding down the call stack toward the base case, and unwinding back up as each paused frame finishes its computation. Every recursive invocation allocates its own local frame holding that call's parameter value, so n = 7 is not overwritten when foldCost(5) starts. Once foldCost(1) triggers the stopping condition n <= 1 and returns 2, each suspended caller resumes in reverse order (LIFO), adding 3 * n to the returned sub-result until the top frame produces the final answer.",
    guided: {
      prompt:
        "Trace foldCost(7) down to its stopping frame and back through every return value. What stack depth is reached at the base case, and what final integer is returned?",
      choices: [
        "Peak stack depth 3 frames (7, 5, 3) returning 45",
        "Peak stack depth 4 frames (7, 5, 3, 1) returning 47",
        "Peak stack depth 4 frames (7, 5, 3, 1) returning 23",
      ],
      correct: 1,
      hint: "Unwind carefully from foldCost(1) = 2: foldCost(3) = 2 + 9 = 11, foldCost(5) = 11 + 15 = 26, then add 3 * 7.",
    },
    practice: {
      prompt:
        "Suppose a programmer edits the stopping condition in foldCost(n) from IF n <= 1 to IF n == 0, then invokes foldCost(7). What execution behavior results?",
      choices: [
        "The function halts at n = 1 and returns 0 because integer subtraction cannot pass zero",
        "The function returns 45 by automatically clamping negative arguments to the base value 2",
        "The parameter steps 7, 5, 3, 1, -1, -3 without ever hitting 0, exhausting the call stack",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each structural element of a recursive execution trace with what occurs at runtime.",
      pairs: [
        ["Base case condition (n <= 1)", "Stops further descent and supplies the anchor return value"],
        ["Pushed call-stack frame", "Preserves one invocation's local parameter while awaiting a child"],
        ["Argument reduction (n - 2)", "Moves each call strictly closer to the stopping threshold"],
        ["LIFO frame unwinding", "Combines child return values in reverse order of invocation"],
      ],
    },
    check: {
      prompt:
        "Trace the branching recursion FUNCTION countPaths(k): IF k <= 1 THEN RETURN 1; RETURN countPaths(k - 1) + countPaths(k - 2). For countPaths(4), what return value and total invocation count occur?",
      choices: [
        "Returns 5 after 9 total calls to countPaths across the recursion tree",
        "Returns 5 after 5 total calls to countPaths because repeated subcalls auto-cache",
        "Returns 4 after 7 total calls to countPaths across the recursion tree",
      ],
      correct: 0,
    },
    reteach:
      "Stack physical index cards to make hidden call frames concrete. Write foldCost(7) -> sub + 21 on card 1, place foldCost(5) -> sub + 15 on top, then foldCost(3) -> sub + 9, then foldCost(1) = 2 at the peak. Pop cards strictly from the top: hand 2 down to card 3 to get 11, hand 11 down to card 2 to get 26, and hand 26 down to card 1 to finish with 47. Notice how each card's own value of n stayed untouched while waiting.",
    transfer: {
      setting: "File-system disk usage analyzer",
      prompt:
        "A recursive disk analyzer folderBytes(dir) sums direct file sizes in dir plus folderBytes(child) for every subfolder. Root contains 120 KB directly, subfolder A contains 80 KB plus nested folder A1 (45 KB), and subfolder B is empty (0 KB). What total unwinds to the root call?",
      choices: [
        "200 KB, because nested folder A1 sits two levels deep and returns only to subfolder A",
        "245 KB, combining root's 120 KB with subfolder A's unwound 125 KB and subfolder B's 0 KB",
        "125 KB, because folderBytes replaces root's local 120 KB with the largest subfolder sum",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Trace FUNCTION height(node): IF node == NULL THEN RETURN 0; RETURN 1 + MAX(height(node.left), height(node.right)) on a binary tree where Root has children (L: A, R: B), A has (L: C, R: NULL), B has (L: NULL, R: NULL), C has (L: D, R: NULL), and D has (L: NULL, R: NULL). What value unwinds to height(Root)?",
      choices: [
        "3, because Root counts edges rather than nodes along its left chain",
        "5, because height adds the left subtree total (3) and right subtree total (1) plus Root",
        "4, because height(D)=1, height(C)=2, height(A)=3, height(B)=1, giving 1 + MAX(3, 1)",
      ],
      correct: 2,
      rubric: {
        what: "Tracing recursive call stacks from initial invocation through the base case and back through unwound return values",
        notYet:
          "Overwrites earlier parameter values during descent, skips the base-case return, or adds both branches when MAX is specified.",
        partly:
          "Tracks linear descent to the base case, needing one cue to unwind local frame arithmetic or count total calls in branching recursion.",
        yes: "Traces stack frames, base cases, return unwinding, and branching call counts accurately across numeric and tree algorithms.",
      },
    },
  },

  "csta.3b-ap-14": {
    materials:
      "module interface contract sheets, UML component diagrams, and integration boundary trace cards",
    stimulus:
      "Campus Transit Scheduler — Three Student-Built Modules\nModule 1: RouteCatalog\n  getStops(routeId: string) -> Stop[] | null\n  // Postcondition: returns ordered stop list, or null when routeId is unknown.\n\nModule 2: DemandEstimator\n  predictRiders(stopId: string, hour: int[0..23]) -> int (>= 0)\n  // Precondition: hour must lie in 0..23 inclusive; throws RangeError otherwise.\n\nModule 3: BusAllocator (imports RouteCatalog & DemandEstimator)\n  planBuses(routeId: string, hour: int, busCapacity: int > 0) -> int\n  // Sums predicted riders across stops and returns CEIL(totalRiders / busCapacity).",
    teach:
      "Building a nontrivial software project from components you wrote depends less on clever code inside one file and more on clear contracts where modules meet. Each module defines an explicit interface: preconditions that callers must guarantee before calling, postconditions the component guarantees upon return, and encapsulated internal state hidden from outsiders. In the Campus Transit Scheduler, BusAllocator can compose RouteCatalog and DemandEstimator cleanly only if it checks RouteCatalog's documented null return and supplies an hour strictly inside 0..23.",
    guided: {
      prompt:
        "RouteCatalog.getStops(\"R4\") returns three stops whose DemandEstimator.predictRiders counts at hour 8 are 42, 35, and 28. With busCapacity = 40, what integer should BusAllocator.planBuses(\"R4\", 8, 40) return?",
      choices: [
        "2 buses, because FLOOR(105 / 40) rounds down to full buses only",
        "4 buses, because each stop separately rounds up to at least one bus",
        "3 buses, because 42 + 35 + 28 = 105 riders and CEIL(105 / 40) = 3",
      ],
      correct: 2,
      hint: "Add the three stop predictions first (42 + 35 + 28), then divide by 40 and apply CEIL so every rider has a seat.",
    },
    practice: {
      prompt:
        "Suppose BusAllocator calls stops = RouteCatalog.getStops(\"R99\") and immediately runs FOR each stop IN stops without checking the return value. Which interface contract was overlooked when \"R99\" is unknown?",
      choices: [
        "Handling the documented null postcondition returned by RouteCatalog for an unknown routeId",
        "Validating that DemandEstimator stores predictions in sorted chronological order",
        "Ensuring busCapacity is rounded to the nearest multiple of 10 before division",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Link each modular-software engineering principle to its concrete realization in a student-built multi-module project.",
      pairs: [
        ["Precondition contract", "Requiring hour in 0..23 before invoking predictRiders"],
        ["Postcondition guarantee", "Documenting that getStops returns Stop[] or null"],
        ["Encapsulated internal state", "Keeping CSV/SQLite storage details private inside DemandEstimator"],
        ["Loose coupling at boundary", "Calling modules strictly through public function signatures"],
      ],
    },
    check: {
      prompt:
        "The team refactors DemandEstimator internally from reading flat CSV logs to querying a local SQLite database while preserving predictRiders(stopId: string, hour: int[0..23]) -> int (>= 0). What code edits are required inside BusAllocator?",
      choices: [
        "Rewrite BusAllocator's summation loop to open SQLite connections directly before calling getStops",
        "None, because BusAllocator relies exclusively on DemandEstimator's public interface contract",
        "Change BusAllocator's busCapacity parameter type to float to match SQLite numeric columns",
      ],
      correct: 1,
    },
    reteach:
      "Treat every module boundary like an electrical plug with a printed voltage spec on both sides. Write down three lines at the top of each procedure or class you author: what inputs it expects (preconditions), what outputs or errors it promises (postconditions), and what internal fields stay private. When two components connect, verify that every possible output of the first—including null, empty arrays, or thrown errors—is safely handled by the caller.",
    transfer: {
      setting: "Robotics club telemetry dashboard",
      prompt:
        "A student writes a BatteryMonitor class that keeps _rawMillivolts private and exposes percentRemaining(): float[0..100]. A teammate's UI panel bypasses the method and mutates battery._rawMillivolts directly during a reset button click. Why does that break modular architecture?",
      choices: [
        "Accessing a private field automatically slows execution to O(n^2) inside JavaScript engines",
        "Private fields can only be mutated inside static utility modules rather than UI panels",
        "Reaching into internal representation tightly couples the UI and breaks invariants if calibration changes",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A web form captures midnight as hour = 24 and passes it straight into BusAllocator.planBuses(\"R4\", 24, 40), which forwards 24 to DemandEstimator.predictRiders(stopId, 24). What happens per the module contract, and where belongs the cleanest fix?",
      choices: [
        "DemandEstimator throws RangeError; normalize midnight to 0 at the UI input boundary before calling BusAllocator",
        "DemandEstimator silently converts 24 to 23; leave the form unchanged and adjust CEIL to FLOOR",
        "RouteCatalog returns null for route \"R4\"; add a duplicate route named \"R4-midnight\" in the catalog",
      ],
      correct: 0,
      rubric: {
        what: "Composing student-created modules and objects while verifying preconditions, postconditions, and encapsulation across boundaries",
        notYet:
          "Ignores documented null or error contracts, reaches into private state, or places input normalization in unrelated modules.",
        partly:
          "Traces normal data flow between two modules, needing one cue to inspect boundary preconditions or encapsulation benefits.",
        yes: "Designs and integrates cohesive components by honoring public contracts, checking edge returns, and isolating internal state.",
      },
    },
  },

  "csta.3b-ap-15.patterns": {
    materials:
      "multi-department feature request cards, abstraction parameter canvases, and pipeline flow tiles",
    stimulus:
      "District Operations Portal — Four Department Requests\n1. Library: Flag overdue loans where daysLate > 14; count by branch; export CSV.\n2. Facilities: Flag HVAC filters where runHours > 500; count by buildingZone; export CSV.\n3. IT Helpdesk: Flag open tickets where ageDays > 7; count by deviceCategory; export CSV.\n4. Athletics: Flag gear checkouts where daysOut > 30; count by teamRoster; export CSV.\n\nGeneralized Pipeline Pattern:\n  summarizeFlagged(records, isFlaggedFn, groupKeyFn) -> Map<key, count> -> exportCsv()",
    teach:
      "Large software requests often look like four unrelated projects until you strip away domain nouns and inspect the underlying computation. Across Library, Facilities, IT Helpdesk, and Athletics, the exact same filter-group-aggregate-export pattern repeats with different predicates and grouping keys. Identifying that generalizable pattern lets you build and thoroughly test one parameterized pipeline—summarizeFlagged(records, isFlaggedFn, groupKeyFn)—so future departments plug in a two-line configuration instead of cloning an entire script.",
    guided: {
      prompt:
        "In the District Operations Portal brief, which three inputs vary across the four departments while the shared filter-group-export skeleton stays identical?",
      choices: [
        "The record list, the flagging predicate function, and the grouping key selector",
        "The CSV comma separator, the file-write permission model, and the map increment operator",
        "The loop iteration syntax, the UTF-8 character encoder, and the operating system directory path",
      ],
      correct: 0,
      hint: "Compare Request 1 through Request 4 word by word: notice what stays constant (filter, tally per group, export CSV) versus what changes per department.",
    },
    practice: {
      prompt:
        "Execute summarizeFlagged on five IT tickets [(Laptop, 9d), (Tablet, 4d), (Laptop, 12d), (Projector, 8d), (Tablet, 10d)] using isFlaggedFn = (ageDays > 7) and groupKeyFn = deviceCategory. What summary map is returned?",
      choices: [
        "{ Laptop: 2, Projector: 1, Tablet: 2 }",
        "{ Laptop: 2, Projector: 1, Tablet: 1 }",
        "{ Laptop: 1, Projector: 1, Tablet: 1 }",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Map each large-scale software requirement to the reusable computational pattern that generalizes it.",
      pairs: [
        ["Filter overdue items, tally counts per region, output report", "Filter -> Group -> Reduce pipeline"],
        ["Notify SMS, email, and dashboard widgets whenever a sensor trips", "Observer / Publish-Subscribe pattern"],
        ["Compute lowest-cost routes across power, rail, or packet networks", "Weighted graph shortest-path pattern"],
        ["Cache repeated subproblem answers across scheduling timetables", "Memoized dynamic lookup pattern"],
      ],
    },
    check: {
      prompt:
        "Instead of building summarizeFlagged, a developer copies the Library script three times and renames columns in each copy. Six months later, CSV export must escape commas inside names. What concrete engineering cost does duplication create?",
      choices: [
        "Copied scripts cannot execute concurrently on multi-core servers because they share function names",
        "CSV files generated by separate scripts consume four times more disk space per row exported",
        "The escaping fix must be edited and re-verified in four separate files, risking subtle drift if one is missed",
      ],
      correct: 2,
    },
    reteach:
      "To spot a generalizable pattern inside a sprawling specification, write two requests side by side and highlight every domain word (books, filters, tickets) in one color and every structural verb (flag, group, count, export) in another. Replace each highlighted domain word with a parameter slot: the dataset becomes records, the rule becomes a predicate callback, and the bucket becomes a key-selector function. Once the structural verbs align cleanly across three or more cases, you have discovered a reusable abstraction.",
    transfer: {
      setting: "Regional emergency supply network",
      prompt:
        "A county emergency center requests three tools: blood-bank expiration alerts, backup-generator fuel alerts, and vaccine freezer temperature alerts. Each reads periodic sensor readings, evaluates a hazard rule, and notifies an on-call roster. Which single reusable abstraction unifies all three?",
      choices: [
        "A parameterized threshold-alert engine accepting (readingStream, hazardPredicate, escalationRoster)",
        "Three independent desktop spreadsheets synced manually every evening by shift supervisors",
        "A single global numeric cutoff of 15 units shared uniformly across blood, fuel, and freezers",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Why is passing department rules like (runHours > 500) as callback parameters into summarizeFlagged stronger architectural design than embedding IF department == \"Facilities\" chains inside the core engine?",
      choices: [
        "Callbacks eliminate the need to test any department predicate because JavaScript validates predicates automatically",
        "Parameterizing rules keeps the core engine unchanged and closed to edits whenever a new department joins",
        "Removing IF chains lowers the asymptotic time complexity of scanning n records from O(n) down to O(1)",
      ],
      correct: 1,
      rubric: {
        what: "Decomposing large multi-part computational requests to extract parameterized, reusable algorithmic patterns",
        notYet:
          "Duplicates separate workflows per feature or hardcodes domain branches inside shared logic instead of parameterizing variation.",
        partly:
          "Identifies common workflow steps across requests, needing one cue to abstract predicates and key selectors as clean parameters.",
        yes: "Extracts generalizable computational patterns cleanly and traces how parameterization simplifies testing and future extension.",
      },
    },
  },

  "csta.3b-ap-16": {
    materials:
      "REST and SDK API specification cards, HTTP status-code charts, and client wrapper checklists",
    stimulus:
      "GeoWeather Library Specification (weatherLib v2.4)\nfetchForecast(options):\n  Required: lat (float -90..90), lon (float -180..180)\n  Optional: units (\"metric\" | \"imperial\", default \"metric\"), days (int 1..7, default 3)\n  Quota:    60 requests/minute per API key\n  Returns:  { status: 200, data: [{ date: \"YYYY-MM-DD\", tempMax: number, precipMm: number }] }\n  Errors:\n    400 InvalidParameter (out-of-range coordinates or days outside 1..7)\n    401 Unauthorized (missing, revoked, or expired API key)\n    429 RateLimited (includes Retry-After header in seconds)",
    teach:
      "Reusing an external library or API lets you build sophisticated features without reinventing meteorological models or cryptography, provided your code strictly respects its documented interface. Before writing a single call, inspect four sections of the documentation: required versus optional inputs and their defaults, exact return schemas and measurement units, quota or rate-limit rules, and every documented error code. Treating undocumented internal properties as stable or ignoring error responses turns external reuse into fragile guesswork.",
    guided: {
      prompt:
        "A weather widget invokes fetchForecast({ lat: 37.77, lon: -122.42, days: 10 }). According to the weatherLib v2.4 specification, what response should the caller expect?",
      choices: [
        "HTTP 200 returning 7 days after the library silently trims the extra 3 requested days",
        "Error 400 InvalidParameter because days: 10 exceeds the documented valid range of 1..7",
        "Error 429 RateLimited because requesting 10 forecast days consumes 10 quota tokens at once",
      ],
      correct: 1,
      hint: "Look closely at the Optional parameter constraint for days and match it against the Errors section.",
    },
    practice: {
      prompt:
        "A student calls fetchForecast({ lat: 41.88, lon: -87.63, days: 5 }) without passing units, then prints tempMax followed by \"°F\" on the dashboard. What defect will users see?",
      choices: [
        "The call throws 400 InvalidParameter because units is mandatory whenever days is specified",
        "The library detects Chicago coordinates and converts tempMax automatically into degrees Fahrenheit",
        "Celsius values from the default \"metric\" setting are mislabeled as Fahrenheit degrees on screen",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each documented weatherLib API outcome to the responsible client-side handling strategy.",
      pairs: [
        ["HTTP 200 with omitted units", "Interpret tempMax in Celsius or explicitly pass desired units"],
        ["HTTP 400 InvalidParameter", "Validate coordinate bounds and days 1..7 prior to sending requests"],
        ["HTTP 401 Unauthorized", "Check server-side API key configuration and surface auth alert"],
        ["HTTP 429 with Retry-After", "Pause requests for Retry-After seconds and serve cached data"],
      ],
    },
    check: {
      prompt:
        "A district dashboard polls fetchForecast for 90 school buildings simultaneously every minute using one API key. What occurs under the 60 requests/minute quota, and how should the client adapt?",
      choices: [
        "Requests beyond 60 trigger 429 RateLimited; cache forecasts across nearby campuses and honor Retry-After",
        "All 90 requests succeed sequentially while lowering forecast precision from 7 days to 3 days",
        "The API key automatically upgrades to 120 requests/minute once 60 simultaneous calls arrive",
      ],
      correct: 0,
    },
    reteach:
      "Read an API spec like a flight checklist before takeoff: Inputs, Defaults, Quota, and Failure Paths. Wrap every third-party library call inside a small adapter function you control so your app validates arguments before calling, explicitly declares units instead of trusting defaults silently, and branches cleanly on 400, 401, and 429 statuses. Never read underscore-prefixed private fields inside a library object—only documented public contracts survive version upgrades.",
    transfer: {
      setting: "Student transit mobile app",
      prompt:
        "A transit app reads an undocumented _internalTileCache array inside a third-party map SDK to prefetch bus stops. After upgrading the SDK from v2.4 to v2.5, the app crashes on launch. Why did this failure happen?",
      choices: [
        "Minor version upgrades always delete all previously cached tiles stored on mobile flash memory",
        "Semantic library contracts protect documented public APIs, not private internal fields that maintainers may refactor",
        "Map SDKs block offline reads whenever an application references arrays instead of linked lists",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which wrapper design around fetchForecast thoroughly honors weatherLib v2.4's documented inputs, units, quota, and error semantics?",
      choices: [
        "Pass raw user inputs directly, retry 429 responses in an immediate tight loop, and read _rawSocket for status",
        "Hardcode lat and lon to one city, ignore HTTP status codes, and multiply tempMax by 1.8 without checking units",
        "Validate lat/lon and days 1..7 first, declare units explicitly, cache results within 60/min, and back off using Retry-After on 429",
      ],
      correct: 2,
      rubric: {
        what: "Integrating external libraries and APIs safely by honoring documented parameters, defaults, quotas, and error paths",
        notYet:
          "Relies on undocumented internals, overlooks default unit rules, or leaves rate-limit and validation errors unhandled.",
        partly:
          "Supplies valid required parameters to an API, needing one cue to account for defaults, rate quotas, or retryable errors.",
        yes: "Honors input constraints, defaults, quotas, and explicit failure codes through a resilient wrapper around the documented interface.",
      },
    },
  },

  "csta.3b-ap-17": {
    materials:
      "software life cycle phase boards, stakeholder requirement cards, and staged rollout checklists",
    stimulus:
      "Municipal Park Reservation Platform — Software Life Cycle (SDLC) Log\nPhase 1 [Requirements]: Interview park rangers, screen-reader users, and mobile families; set WCAG 2.1 AA and no-double-booking goals.\nPhase 2 [Design]: Draft responsive wireframes, relational unique-slot constraints, API specs, and threat model.\nPhase 3 [Implementation]: Build in two-week sprints with peer reviews and automated unit/integration tests.\nPhase 4 [Verification]: Run end-to-end checks, keyboard/accessibility audit, and a 40-resident pilot UAT.\nPhase 5 [Deployment & Maintenance]: Staged rollout (2 parks -> all 18 parks), error telemetry, security patches, and seasonal rule updates.",
    teach:
      "Shipping reliable software for a broad public audience is a disciplined life cycle, not a single coding sprint. Requirements anchor the project in verified user and accessibility needs before architectural decisions lock in; design prevents structural bugs such as double bookings early; implementation and verification prove behavior against those criteria; and staged deployment plus post-release maintenance keep the software healthy as policies and devices evolve. Treating launch as the start of maintenance—not the end of engineering—protects real users.",
    guided: {
      prompt:
        "During Phase 4 pilot UAT across two parks, residents report that keyboard focus gets trapped inside the calendar modal, blocking screen-reader booking. What is the proper SDLC action?",
      choices: [
        "Proceed to all 18 parks right away and ask keyboard visitors to phone the park office until the next release",
        "Remove the Phase 1 WCAG 2.1 AA criterion from the requirements document so the shipped build passes audit",
        "Log the bug, fix modal focus, rerun accessibility checks, and verify before widening rollout",
      ],
      correct: 2,
      hint: "Pilot UAT exists specifically to catch real-world requirement gaps before widening deployment to all 18 parks.",
    },
    practice: {
      prompt:
        "Why does the team specify the relational database's unique time-slot constraint during Phase 2 Design instead of deferring concurrency protection to Phase 5 Maintenance?",
      choices: [
        "Enforcing uniqueness in design prevents live booking corruption and costly post-launch migrations",
        "Relational database engines forbid adding uniqueness rules after an initial version has been compiled",
        "Specifying schema constraints in Phase 2 removes the need for automated integration tests later on",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Place each concrete engineering artifact from the park platform into its corresponding SDLC stage.",
      pairs: [
        ["WCAG 2.1 AA & ranger workflow acceptance list", "Requirements"],
        ["Unique-slot ER schema & REST API blueprint", "Design"],
        ["40-resident pilot UAT accessibility defect report", "Verification"],
        ["2-park canary telemetry & seasonal rule patch plan", "Deployment & Maintenance"],
      ],
    },
    check: {
      prompt:
        "Compare a rigid single-pass waterfall schedule against an iterative SDLC for a citywide reservation app whose accessibility nuances emerge during testing. Why does iterative delivery fit better?",
      choices: [
        "Iterative delivery omits stakeholder requirements documentation so developers begin UI coding on day one",
        "Short build-feedback loops expose usability gaps early while design adjustments stay low-cost",
        "Iterative schedules eliminate Phase 5 maintenance by locking every seasonal rule during sprint one",
      ],
      correct: 1,
    },
    reteach:
      "Think of the software life cycle as a closed loop rather than a straight line that stops at Launch. Requirements define what success means for diverse users, Design chooses structures that uphold those promises, Implementation and Verification supply evidence that the build meets them, and Staged Deployment plus Maintenance feed real-world telemetry and rule changes back into the next cycle. Whenever a defect surfaces in UAT, loop back to fix and re-verify before widening rollout.",
    transfer: {
      setting: "School district meal-balance portal",
      prompt:
        "Six months after launching a district meal portal, a state law updates free-meal eligibility codes mid-year. Which SDLC discipline governs applying this change without breaking prior accounting records?",
      choices: [
        "Initial ideation, discarding the production database completely to start a greenfield prototype",
        "Ad-hoc hotfixing directly inside live production tables without automated tests or release notes",
        "Maintenance: migrate schema safely, regression-test billing history, and ship a versioned update",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student team skips Phase 1 stakeholder interviews and Phase 4 pilot UAT so they can jump straight from coding to full public release. Which broad-audience consequence is most likely?",
      choices: [
        "The release fits coder assumptions while missing assistive-tech paths and real user workflows",
        "Production servers run out of disk space immediately because UAT normally compresses database indexes",
        "Git repositories block creating release tags whenever an automated UAT log has not been uploaded",
      ],
      correct: 0,
      rubric: {
        what: "Planning, verifying, deploying, and maintaining broad-audience software through a full software development life cycle",
        notYet:
          "Treats coding and immediate full launch as the entire process, overlooking stakeholder accessibility needs, UAT, or post-release maintenance.",
        partly:
          "Sequences the core SDLC phases accurately, needing one cue to connect pilot findings or post-launch changes back into iterative maintenance.",
        yes: "Coordinates requirements, design, verification, staged rollout, and structured maintenance to deliver dependable software for diverse audiences.",
      },
    },
  },

  "csta.3b-ap-18": {
    materials:
      "code security audit cards, SQL query construction strips, and threat-modeling worksheets",
    stimulus:
      "Gradebook API Handler Under Security Review (server.js)\n// Endpoint: GET /api/records?studentId=...\nconst API_ADMIN_KEY = \"sk_live_99482_gradebook\"; // committed to Git repo\napp.get(\"/api/records\", (req, res) => {\n  const id = req.query.studentId;\n  const sql = \"SELECT * FROM grades WHERE student_id = '\" + id + \"'\";\n  db.query(sql, (err, rows) => res.json(rows));\n});",
    teach:
      "Programs become compromised when untrusted inputs, secrets, or permissions cross trust boundaries without enforcement. In the gradebook handler, three distinct flaws stack together: concatenating req.query.studentId directly into SQL allows injected syntax to rewrite the query's logic, hardcoding API_ADMIN_KEY in source code exposes credentials to anyone with repository access, and returning rows solely by query parameter without checking the authenticated user's session identity allows horizontal privilege escalation (IDOR). Tracing each data path before deployment exposes these weaknesses while they are still straightforward to fix.",
    guided: {
      prompt:
        "An attacker calls GET /api/records?studentId=' OR '1'='1 against the code in server.js. What SQL statement executes and what information leaves the database?",
      choices: [
        "WHERE student_id = '' OR '1'='1' evaluates true for every row and leaks all student grades",
        "The SQL engine rejects the single quote automatically and returns an empty JSON array safely",
        "Only the attacker's own rows return because Express strips Boolean OR clauses from query params",
      ],
      correct: 0,
      hint: "Substitute ' OR '1'='1 literally in place of id inside the concatenated string and notice how the trailing single quote closes the second '1'.",
    },
    practice: {
      prompt:
        "After refactoring the query into a parameterized prepared statement WHERE student_id = ?, a logged-in student still reads a classmate's transcript simply by changing ?studentId=412 to ?studentId=413. Which vulnerability remains open?",
      choices: [
        "Cross-site scripting triggered by unescaped characters inside the numeric studentId parameter",
        "Broken object authorization: the handler never checks if the active session owns studentId",
        "Integer buffer overflow triggered by binding three-digit IDs to a prepared SQL placeholder",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Connect each application security weakness to the defensive engineering fix that closes the exploit path.",
      pairs: [
        ["SQL built by string concatenation", "Use parameterized prepared statements separating code from data"],
        ["Hardcoded API_ADMIN_KEY in Git", "Revoke the exposed key and inject rotated secrets from a server vault"],
        ["Unchecked ?studentId= query parameter", "Derive or verify record ownership against the authenticated server session"],
        ["Raw user bio inserted into HTML DOM", "Apply context-aware HTML output encoding to block script injection"],
      ],
    },
    check: {
      prompt:
        "A developer deletes the hardcoded API_ADMIN_KEY line and pushes a new commit to the public repository without revoking or rotating the key. Why is the program still exposed?",
      choices: [
        "Deleting a constant in JavaScript leaves the variable cached inside the client browser's localStorage",
        "Git rejects commits that remove string constants unless an administrator signs the pull request",
        "The secret remains readable in prior Git history and clones until it is revoked and rotated",
      ],
      correct: 2,
    },
    reteach:
      "Inspect every program for security weaknesses using three questions: Where does untrusted input enter? Where do secrets live? Who is allowed to reach this record? Never let untrusted input share the same text channel as executable commands like SQL or HTML—always bind parameters or encode output. Never trust identifiers coming from a browser URL or hidden form field to prove identity; verify ownership on the server using the authenticated session.",
    transfer: {
      setting: "Community theater ticketing site",
      prompt:
        "A theater checkout form passes <input type=\"hidden\" name=\"ticketPrice\" value=\"18\"> to the server, and the server charges whatever ticketPrice arrives in the POST body. How can an attacker exploit this and how should the server fix it?",
      choices: [
        "Clients can edit hidden fields to $0.01; look up authoritative prices server-side by ticketTypeId",
        "Hidden HTML inputs encrypt themselves automatically over HTTPS, blocking edits unless TLS is disabled",
        "Renaming the hidden field to internalPrice conceals the value from browser developer inspection tools",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A school portal login endpoint replies \"No account exists for that email\" when an email is unknown, replies \"Password mismatch\" when an email exists, and places no limit on login guesses. Which pair of weaknesses does this create?",
      choices: [
        "SQL injection and expired TLS certificates; fix by switching from POST bodies to GET query strings",
        "Account enumeration and unthrottled brute force; unify errors and enforce rate limits with MFA",
        "Privilege escalation and memory leaks; fix by hashing the error text with SHA-256 before reply",
      ],
      correct: 1,
      rubric: {
        what: "Tracing how unsafe input handling, leaked secrets, and missing server-side permission checks compromise software",
        notYet:
          "Assumes client-side controls or removing a line from the latest commit neutralize server-side input, secret, and authorization flaws.",
        partly:
          "Spots an obvious injection or hardcoded-key issue, needing one cue to trace authorization gaps or historical secret exposure.",
        yes: "Diagnoses injection, secret leakage, and broken authorization precisely and selects durable server-side mitigations.",
      },
    },
  },

  "csta.3b-ap-19": {
    materials:
      "cross-platform architecture diagrams, responsive viewport mockups, and storage-adapter comparison cards",
    stimulus:
      "Spaced-Repetition Flashcard App — Two-Platform Architecture\nShared Platform-Agnostic Core (deckCore.js):\n  - Deck JSON schema, nextInterval(box, rating) algorithm, review session state machine.\nPlatform A — Desktop Web Browser (1280x800):\n  - Keyboard shortcuts (Space flip, 1/2/3 rate), mouse clicks, IndexedDB persistence, two-pane layout.\nPlatform B — Mobile Touch App (390x844):\n  - Swipe gestures & 48x48dp tap buttons, local SQLite file, single-column portrait layout, offline queue.",
    teach:
      "Making one application work smoothly on two computing platforms requires separating what stays identical from what must adapt to each device. Core business logic—such as spaced-repetition interval math and deck serialization—belongs in a shared platform-independent module so rules never drift between releases. Meanwhile, viewport layout, input modalities (keyboard/mouse versus touch gestures), file paths, and local storage APIs sit behind slim platform adapters tailored to each environment's ergonomics and sandbox rules.",
    guided: {
      prompt:
        "Why does placing nextInterval(box, rating) and the review state machine inside shared deckCore.js strengthen cross-platform development compared to implementing them inside both platform UIs?",
      choices: [
        "Mobile operating systems refuse to run scheduling math unless it is imported from a file named deckCore.js",
        "One shared core keeps scheduling rules identical across platforms and avoids fixing bugs twice",
        "Separating core logic lets desktop and mobile screens share identical 1280x800 fixed pixel layouts",
      ],
      correct: 1,
      hint: "Think about what happens if a bug is found in spacing math when the calculation lives in two separate platform files versus one shared core.",
    },
    practice: {
      prompt:
        "A prototype hardcodes save path \"C:\\Users\\Sam\\decks\\chem.json\" and displays card hints exclusively inside CSS :hover tooltips. What breaks when deploying that prototype to mobile tablets and macOS?",
      choices: [
        "JSON files cannot be decoded on mobile tablets unless colons inside keys are converted to semicolons",
        "CSS stylesheets fail to load on macOS browsers whenever a project's file path contains backslashes",
        "Drive-letter paths break POSIX/mobile sandboxes, and touch screens lack hover states for hints",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each flashcard application responsibility into the cross-platform architectural layer where it belongs.",
      pairs: [
        ["Spaced-repetition nextInterval calculation", "Shared platform-agnostic core"],
        ["Keyboard listener mapping Space and 1/2/3 keys", "Desktop web adapter"],
        ["Touch swipe detector and 48x48dp tap targets", "Mobile touch adapter"],
        ["Canonical deck JSON schema validation", "Shared platform-agnostic core"],
      ],
    },
    check: {
      prompt:
        "A shared export routine builds file paths with folder + \"\\\\\" + filename, causing save errors on Linux and iOS builds. Which cross-platform practice resolves path incompatibilities cleanly?",
      choices: [
        "Use the runtime's path-joining utility or an injected platform storage adapter",
        "Inspect navigator.userAgent with a hardcoded regex and strip all slash characters",
        "Prompt mobile users to type full directory strings manually before saving decks",
      ],
      correct: 0,
    },
    reteach:
      "Sketch two concentric boxes: draw Core Logic in the inner box and Platform Adapters around the outer ring. Pure rules—math, validation, state transitions, and portable JSON formats—live inside the inner box with zero references to DOM elements, mouse hover, or drive letters. Around the ring, build thin adapters that translate desktop keyboard/IndexedDB or mobile touch/SQLite into the exact same core function calls, and verify every user action works without hover-only tricks.",
    transfer: {
      setting: "Field botany offline logger",
      prompt:
        "A biology logging app must run on school Chromebooks (web browser, no native Bluetooth probe API) and field tablets (native GPS and camera). How should the codebase handle hardware differences cleanly?",
      choices: [
        "Block the Chromebook build completely until browser vendors implement native Bluetooth serial APIs",
        "Feature-detect sensors at runtime and fall back to manual coordinates or file upload cleanly",
        "Store two incompatible deck schemas so Chromebook records never merge with field tablet logs",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which verification checklist confirms that a small study-planner app truly works across both a desktop browser and a mobile touch platform?",
      choices: [
        "Keep desktop text fixed at 10px, place key actions inside hover menus, and write saves strictly to C:\\temp",
        "Verify only that both builds compile cleanly without testing touch targets, keyboard access, or narrow screens",
        "Verify JSON syncs cleanly, keyboard and touch work without hover, layouts adapt, and local storage persists",
      ],
      correct: 2,
      rubric: {
        what: "Architecting and verifying cross-platform applications with shared core logic and platform-adapted UI, input, and storage layers",
        notYet:
          "Duplicates core logic across platforms or relies on OS-specific paths, fixed desktop pixel widths, and hover-only interactions.",
        partly:
          "Adapts screen layout for mobile screens, needing one cue to decouple shared logic, storage APIs, or capability fallbacks.",
        yes: "Separates platform-independent logic from input/storage/layout adapters and validates full functional parity on both platforms.",
      },
    },
  },

  "csta.3b-ap-20": {
    materials:
      "Git branch commit graphs, three-way merge conflict strips, and pull-request documentation templates",
    stimulus:
      "Git Commit Log & Merge Conflict (billing.js)\nRecent commits on main:\n  a102f  Add regional sales-tax lookup for invoiceTotal()\n  b491c  Round discounted subtotal to nearest cent via roundCents()\n\nConflict markers while merging feature/discount-cap into main:\n<<<<<<< HEAD (main)\nconst discounted = roundCents(subtotal - promoAmount);\n=======\nconst cappedPromo = Math.min(promoAmount, subtotal * 0.30);\nconst discounted = subtotal - cappedPromo;\n>>>>>>> feature/discount-cap",
    teach:
      "In a collaborative software repository, version control is a shared engineering notebook rather than a backup folder. Short-lived feature branches isolate experiments, small atomic commits with clear intent messages explain why behavior changed, IDE linters prevent formatting churn from obscuring real diffs, and careful conflict resolution preserves every teammate's verified invariant. Looking at the conflict in billing.js, blindly clicking 'Accept Incoming' would silently erase main's cent-rounding bug fix, while 'Accept Current' would discard the new 30% promotion cap.",
    guided: {
      prompt:
        "How should the developer resolve the conflict markers in billing.js so both main's rounding fix and feature/discount-cap's 30% ceiling survive?",
      choices: [
        "Keep HEAD's roundCents line alone and plan to rewrite the 30% promotion ceiling in a later commit",
        "Leave both conflict blocks inside billing.js with the ======= divider commented out for review",
        "Combine both: cappedPromo = Math.min(promoAmount, subtotal * 0.30); discounted = roundCents(subtotal - cappedPromo);",
      ],
      correct: 2,
      hint: "Identify what main added (roundCents) and what the feature branch added (cappedPromo), then merge both intents cleanly and delete all <<< === >>> markers.",
    },
    practice: {
      prompt:
        "Compare three commit messages for that conflict resolution: (A) \"Enforce 30% promo cap while preserving roundCents precision\", (B) \"fixed billing\", and (C) \"merged branch\". Why does (A) make the shared history much more maintainable?",
      choices: [
        "It states both the added rule and preserved invariant so future teammates audit intent cleanly",
        "Git automatically generates unit tests whenever a commit message includes a percentage and function name",
        "Commit messages longer than five words block future merge conflicts from occurring on billing.js",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Pair each collaborative tooling or version-control practice with the team coordination hazard it reduces.",
      pairs: [
        ["Short-lived feature branch", "Keeps unfinished work from breaking main for teammates"],
        ["Focused atomic commit", "Allows bisecting or reverting one change without collateral fallout"],
        ["Shared IDE formatter config", "Eliminates whitespace diffs that bury real logic changes"],
        ["Function docstring naming units & edge cases", "Prevents callers from misusing parameters months later"],
      ],
    },
    check: {
      prompt:
        "A teammate runs an auto-formatter that converts tabs to spaces across 450 untouched lines of billing.js inside the same commit as a 3-line tax bug fix. Why does this practice hinder team collaboration?",
      choices: [
        "Converting tabs to spaces changes the numeric result of floating-point rounding inside JavaScript",
        "Unrelated formatting noise hides the 3-line logic fix in review and triggers extra merge conflicts",
        "Git isolates whitespace commits in a hidden branch that teammates cannot fetch from their IDEs",
      ],
      correct: 1,
    },
    reteach:
      "Before pressing commit or merge, run a four-step hygiene check: inspect git diff line by line to confirm only intended logic edits appear; resolve merge conflicts by understanding BOTH sides' purpose rather than picking one blind side; run the test suite after removing every conflict marker; and write a commit message plus docstring that tells a future teammate why the change exists, not merely which filename changed.",
    transfer: {
      setting: "Open-source robotics firmware repo",
      prompt:
        "A motor-braking regression surfaces after 16 commits landed this week from four students. Which version-control discipline allows the team to pinpoint the single culprit commit cleanly with git bisect?",
      choices: [
        "Squashing all four students' weekly work into one large Friday commit labeled \"weekly progress\"",
        "Pushing uncompiled partial drafts straight onto main every time a student writes ten lines",
        "Making small, focused, buildable commits so git bisect isolates one behavior change cleanly",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Before opening a pull request from feature/csv-export into main, which workflow keeps the shared code history safe, reviewable, and understandable?",
      choices: [
        "Sync main, resolve conflicts preserving both sides, run tests and lint, and summarize scope in the PR",
        "Force-push over main to erase teammate commits, skip linting, and paste the full file into team chat",
        "Rename billing.js to billing_v2_final.js so Git stops flagging merge conflicts with teammates' edits",
      ],
      correct: 0,
      rubric: {
        what: "Using branches, atomic commits, careful conflict resolution, IDE checks, and clear documentation to maintain shared history",
        notYet:
          "Resolves conflicts by blindly dropping one side, mixes mass formatting churn with bug fixes, or leaves vague commit messages.",
        partly:
          "Uses branches and descriptive messages cleanly, needing one cue to synthesize both sides of a merge conflict or separate formatting commits.",
        yes: "Maintains clean, reviewable version history through focused commits, intent-preserving conflict merges, and clear team documentation.",
      },
    },
  },

  "csta.3b-ap-21": {
    materials:
      "requirements traceability matrices, boundary-value test tables, and equivalence-partition cards",
    stimulus:
      "Library Fine Specification & Current Test Suite\nRequirements:\n  R1: 0 <= daysLate <= 3   -> $0.00 (3-day grace period)\n  R2: daysLate >= 4        -> $0.25 * (daysLate - 3), capped at $10.00 max (cap reached at daysLate = 43)\n  R3: daysLate < 0 or non-integer -> throw InvalidInputError\n\nExisting Automated Tests:\n  T1: fine(0)  == 0.00   (R1 lower bound)\n  T2: fine(5)  == 0.50   (R2 middle)\n  T3: fine(10) == 1.75   (R2 middle)",
    teach:
      "A green check mark on a test suite proves only what the test cases actually exercised—never that a program is defect-free. Tying every test explicitly to a design specification reveals both satisfied requirements and silent blind spots. By pairing equivalence partitions with boundary-value checks (the exact numbers where rules switch, such as daysLate = 3 vs. 4 and 43 vs. 44) plus invalid-input guards, you build concise test evidence that catches off-by-one bugs and missing ceilings.",
    guided: {
      prompt:
        "Audit T1, T2, and T3 against requirements R1, R2, and R3 in the stimulus. Which critical requirement boundaries remain completely untested?",
      choices: [
        "Grace transition (3, 4), the $10 cap (43, 44+), and invalid inputs (-1, 2.5)",
        "The zero-day lower bound (daysLate = 0) and mid-range counts from 5 through 10",
        "Currency decimal formatting for $0.50 and $1.75 inside console log printouts",
      ],
      correct: 0,
      hint: "Compare each rule in R1, R2, and R3 against inputs 0, 5, and 10: check where rules transition and where errors must be thrown.",
    },
    practice: {
      prompt:
        "A developer implements fine(d) = d <= 3 ? 0 : 0.25 * (d - 3) and forgets the $10.00 cap. Why do T1, T2, and T3 all pass, and what value would an uncapped call fine(50) erroneously return?",
      choices: [
        "All three inputs stay below 43; fine(50) erroneously returns $12.50 instead of $10.00",
        "All three inputs stay under 43; fine(50) returns $11.75 instead of $10.00",
        "T1 masks the missing cap rule; fine(50) erroneously returns $10.25 instead of $10.00",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each newly added test case to the exact specification clause and boundary rule it verifies.",
      pairs: [
        ["fine(3) == 0.00 and fine(4) == 0.25", "R1/R2 grace-period transition boundary"],
        ["fine(43) == 10.00 and fine(50) == 10.00", "R2 maximum-fine ceiling boundary"],
        ["fine(-1) throws InvalidInputError", "R3 negative-day input guard"],
        ["fine(2.5) throws InvalidInputError", "R3 non-integer type guard"],
      ],
    },
    check: {
      prompt:
        "A teammate adds nine more tests using daysLate = 6, 7, 8, 9, 11, 12, 15, 18, and 20, bringing the suite to 12/12 passing. What is the most accurate assessment of that evidence?",
      choices: [
        "Twelve passing tests establish full specification coverage because every integer modulo 3 was checked",
        "Adding nine tests proves R3 holds because none of the twelve numeric calls threw an exception",
        "The suite over-tests R2's interior while leaving boundaries, the $10 cap, and R3 untested",
      ],
      correct: 2,
    },
    reteach:
      "Build a simple traceability table before writing test code: list R1, R2, and R3 down the left column and ask what exact boundary values straddle each rule. For an interval 0..3, test 0, 3, and the first step outside (4 and -1). For a cap reached at 43, test 42, 43, and 44+. Ten redundant tests in the middle of one partition add little certainty, whereas two well-placed boundary tests catch off-by-one defects immediately.",
    transfer: {
      setting: "Automated medication-dosage calculator",
      prompt:
        "A clinical dosage spec restricts weight to 5..150 kg and scales dose linearly at 4 mg/kg up to a strict 500 mg ceiling (reached at 125 kg). Which test pair directly verifies the ceiling requirement?",
      choices: [
        "Weight 124 kg (expect 496 mg) and weight 140 kg (expect 500 mg ceiling)",
        "Weight 20 kg (expect 80 mg) and weight 40 kg (expect 160 mg linear check)",
        "Weight 0 kg (expect error) and weight 5 kg (expect 20 mg lower bound check)",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A password validator specifies: length 10..64 inclusive, at least one digit, and zero spaces. Which compact test suite ties every requirement and boundary directly to verifiable evidence?",
      choices: [
        "Five valid 14-character passwords mixing letters and digits to verify consistent acceptance",
        "Valid 10- and 64-char inputs, 9- and 65-char rejects, plus no-digit and space rejects",
        "One valid 12-character password and four empty strings to verify empty-input rejection",
      ],
      correct: 1,
      rubric: {
        what: "Constructing requirement-traceable test suites covering equivalence partitions, exact boundaries, and invalid-input rules",
        notYet:
          "Repeats tests inside one mid-range partition while leaving boundary transitions, caps, or error clauses without evidence.",
        partly:
          "Covers normal requirements and one invalid case, needing one cue to probe exact rule-switching boundaries.",
        yes: "Maps every specification clause to targeted partition, boundary, and error tests and accurately identifies remaining coverage gaps.",
      },
    },
  },

  "csta.3b-ap-22": {
    materials:
      "code-diff impact sheets, caller dependency maps, and regression test checklists",
    stimulus:
      "School Event Registration Service — Feature Diff\n// Existing callers of getRegisteredList(event):\n//   1. Student Signup UI (displays names)\n//   2. Waitlist Auto-Promoter (uses FIFO signup order in event.attendees)\n//   3. Attendance CSV Exporter (lists check-in roster)\nfunction getRegisteredList(event) {\n  return event.attendees; // returns direct reference to internal array\n}\n\n// Newly Added Feature: Alphabetize Student Signup Display\nfunction renderSignupList(event) {\n  const list = getRegisteredList(event);\n  list.sort((a, b) => a.name.localeCompare(b.name)); // sorts array in place!\n  return list;\n}",
    teach:
      "Modifying a working codebase to add one requested feature can break unrelated features whenever components share mutable data, global state, or output contracts. In the registration diff, renderSignupList fulfills the alphabetization request cleanly on screen, yet JavaScript's Array.prototype.sort mutates the referenced event.attendees array in place. Because Waitlist Auto-Promoter depends on that exact array staying in chronological FIFO signup order, checking legacy behavior via regression tests is just as essential as verifying the new feature.",
    guided: {
      prompt:
        "After renderSignupList(event) runs once on an event with signups [Zara (9:00), Liam (9:05), Aria (9:10)], what unintended side effect hits the Waitlist Auto-Promoter?",
      choices: [
        "The Waitlist Auto-Promoter crashes with a syntax error because strings cannot be compared in FIFO queues",
        "In-place sorting rewrites event.attendees to [Aria, Liam, Zara], corrupting chronological signup order",
        "The Attendance CSV Exporter drops every student whose name starts with a letter after M",
      ],
      correct: 1,
      hint: "Notice that getRegisteredList returns the actual internal array reference, not a copy, and list.sort() alters that array in place.",
    },
    practice: {
      prompt:
        "How should the developer implement alphabetical signup display without causing side effects for Waitlist Auto-Promoter or other callers?",
      choices: [
        "Call list.reverse() immediately after renderSignupList finishes so the array returns to chronological order",
        "Delete the Waitlist Auto-Promoter dependency on chronological order and promote alphabetically instead",
        "Sort a shallow copy such as [...getRegisteredList(event)].sort(...) so event.attendees stays unmodified",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Connect each feature modification in an existing codebase to the unintended side effect it risks introducing.",
      pairs: [
        ["In-place sort on a shared array reference", "Destroys chronological ordering expected by another module"],
        ["Changing API timestamp from ISO string to Unix ms", "Breaks legacy parsers expecting YYYY-MM-DD text"],
        ["Storing active tax rate in one global variable", "Cross-contaminates concurrent orders from different regions"],
        ["Adding a default 10% coupon inside shared price()", "Discounts non-promotional invoices that reuse price()"],
      ],
    },
    check: {
      prompt:
        "Before merging a new \"VIP Early Check-In\" feature into an established ticketing service, which test strategy best uncovers unintended regressions?",
      choices: [
        "Run existing standard checkout, refund, and capacity regression tests alongside new VIP tests",
        "Test only the new VIP check-in endpoint because untouched standard functions cannot be impacted",
        "Disable older capacity tests temporarily until VIP check-in has operated live for a full week",
      ],
      correct: 0,
    },
    reteach:
      "Whenever you modify an existing program, map the blast radius before editing: list every caller that reads the same function, array, database table, or API field. Ask two questions after implementing the feature: did I mutate any shared state or alter a return format, and do all pre-existing regression tests still pass untouched? Copying data before transforming it and keeping legacy behavior locked down with regression tests turns risky edits into predictable releases.",
    transfer: {
      setting: "Robotics sensor-fusion codebase",
      prompt:
        "A robotics team raises their steering controller's moving-average smoothing window from 3 readings to 15 readings to eliminate jitter on straight hallways. Which unintended side effect should their regression test suite check next?",
      choices: [
        "The battery voltage sensor switches units from volts to millivolts during sharp hallway turns",
        "Heavy smoothing adds phase lag on sharp turns, delaying steering fixes and causing overshoot",
        "Raising the window to 15 stops straight driving because odd integers bias steering leftward",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A developer adds a boolean isArchived column to the projects table so users can archive old work. Existing billing code runs SELECT COUNT(*) FROM projects WHERE owner_id = ? to enforce active project quotas. What breaks unless updated, and what proves the repair?",
      choices: [
        "Archived projects disappear from SQL backups; remove isArchived and archive records in JSON files",
        "SQL COUNT(*) throws an error on boolean columns; rewrite active quotas using floating-point math",
        "Archived rows still count toward active quotas; filter isArchived = false and add regression tests",
      ],
      correct: 2,
      rubric: {
        what: "Tracing intended and unintended side effects of modifying existing programs and confirming legacy invariants via regression testing",
        notYet:
          "Tests only the newly added feature path and overlooks shared mutable state, schema impacts, or downstream callers.",
        partly:
          "Identifies that an edit can affect another module, needing one cue to isolate the shared mutation or design a targeted regression check.",
        yes: "Anticipates side effects across shared references, queries, and contracts, isolates changes cleanly, and verifies legacy behavior with regression tests.",
      },
    },
  },

  "csta.3b-ap-23": {
    materials:
      "pull-request diff printouts, code-review quality checklists, and severity-triage cards",
    stimulus:
      "Pull Request #48 Under Review (statsUtils.js)\n// Goal: Return arithmetic mean of points for submissions with status \"graded\"\n1  function averageScore(records) {\n2    let s = 0;\n3    for (let i = 0; i <= records.length; i++) {\n4      if (records[i].status = \"graded\") {\n5        s += records[i].points;\n6      }\n7    }\n8    return s / records.length;\n9  }",
    teach:
      "An effective code review evaluates a pull request against explicit quality criteria—correctness, boundary safety, clarity, security, and maintainability—and leaves concrete, evidence-backed suggestions another developer can act on directly. Vague complaints such as 'clean this up' frustrate authors without fixing defects. In PR #48, inspecting the 9-line diff line by line reveals three blocking defects: an off-by-one loop bound (<=), an assignment operator (=) inside an IF condition, and a denominator dividing by all records rather than only graded records.",
    guided: {
      prompt:
        "Which review comment targeting Line 4 of statsUtils.js gives specific evidence and an actionable change the author can verify?",
      choices: [
        "Line 4 feels awkward and outdated; consider rewriting the whole loop using modern array methods instead",
        "Line 4 appears to have a bug in the IF condition; please review how JavaScript conditionals work on your own",
        "Line 4 uses assignment (=), overwriting status to \"graded\"; switch to strict === \"graded\"",
      ],
      correct: 2,
      hint: "Strong review feedback names the exact line, traces what breaks at runtime, and proposes a concrete correction.",
    },
    practice: {
      prompt:
        "Suppose the author fixes Line 3 to i < records.length and Line 4 to === \"graded\", then runs averageScore on [{status:\"graded\", points:90}, {status:\"pending\", points:0}, {status:\"graded\", points:70}]. Why does Line 8 return 53.33 instead of 80?",
      choices: [
        "Line 8 divides by records.length (3) instead of gradedCount (2) and lacks a zero-graded guard",
        "JavaScript integer division truncates 160 / 2 whenever a record object contains a zero points field",
        "The loop accumulator s resets to zero on the pending record before adding the third record's score",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Classify each pull-request review comment according to the quality criterion or review standard it represents.",
      pairs: [
        ["Line 3 i <= records.length throws TypeError when i hits length", "Correctness defect"],
        ["Guard gradedCount === 0 to avoid returning NaN on empty input", "Defensive boundary check"],
        ["Rename accumulator s to gradedPointsSum so intent is clear", "Maintainability and clarity"],
        ["This code is sloppy—rewrite it properly", "Non-actionable feedback"],
      ],
    },
    check: {
      prompt:
        "Why does leaving a comment like \"This function is messy—redo it\" fall short of professional code-review practice?",
      choices: [
        "Reviewers are not allowed to comment on readability once a pull request compiles without warnings",
        "It states vague disapproval without citing lines, failure inputs, or a concrete actionable fix",
        "Code-review platforms automatically hide comments shorter than twelve words before alerting authors",
      ],
      correct: 1,
    },
    reteach:
      "Structure every substantive code-review note using the What–Why–Fix pattern: cite the exact line or symbol (What), trace the concrete input or maintenance risk that triggers the issue (Why), and offer a clear replacement or test case (Fix). Separate blocking defects—such as crashes, logic bugs, security holes, or accessibility traps—from optional polish notes like naming tweaks so teammates know exactly what must change before merge.",
    transfer: {
      setting: "Open-source accessibility library",
      prompt:
        "During a PR review of a dialog component, you notice two items: (1) pressing Escape fails to close the modal for keyboard users, and (2) a loop counter is named idx instead of index. How should you prioritize your review notes?",
      choices: [
        "Block merging over idx naming first and postpone the Escape key bug to a later accessibility sprint",
        "Approve the pull request immediately without comment so neither issue delays the upcoming release",
        "Flag the broken Escape handler as blocking with steps to reproduce, and mark idx as minor polish",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Which complete summary of blocking defects in PR #48 must be resolved before approving averageScore(records)?",
      choices: [
        "Use i < records.length, strict === \"graded\", divide by gradedCount, and guard gradedCount === 0",
        "Change let s = 0 to var s = 0, switch double quotes to single quotes, and keep i <= records.length",
        "Keep assignment on Line 4 so pending items convert automatically, and return Math.floor(s / length)",
      ],
      correct: 0,
      rubric: {
        what: "Evaluating code against explicit quality criteria and writing evidence-backed, prioritized, actionable review feedback",
        notYet:
          "Gives vague stylistic criticism without line references, overlooks runtime bugs, or treats minor style preferences as blocking over defects.",
        partly:
          "Spots one concrete bug in a diff, needing one cue to trace secondary edge cases or frame a specific, respectful fix.",
        yes: "Identifies correctness, edge-case, and clarity issues with exact line evidence, clear prioritization, and actionable fixes.",
      },
    },
  },

  "csta.3b-ap-24": {
    materials:
      "programming language feature matrices, runtime trade-off cards, and architecture decision templates",
    stimulus:
      "Language Feature Matrix for High-School Engineering Projects\n- C / Rust:     Compiled native machine code; static types; deterministic memory (no GC pauses); direct hardware register access.\n- Python:       Interpreted/dynamic typing; concise high-level syntax; rich scientific/ML ecosystem backed by compiled C extensions.\n- TypeScript:   Compiles to JavaScript for browsers/servers; static structural typing; event-driven async I/O.\n- SQL:          Declarative relational queries; query-optimizer indexed joins/aggregations; ACID transactions.",
    teach:
      "No single programming language is universally superior; languages embody deliberate trade-offs across execution model, typing discipline, memory management, concurrency, and ecosystem libraries. Compiled systems languages like C and Rust sacrifice rapid scripting ergonomics to deliver deterministic low-level memory control without garbage-collection pauses, whereas Python excels at exploratory data modeling through concise syntax and vetted scientific libraries, TypeScript brings static interface checks to browser UIs, and SQL declaratively optimizes relational joins and transactions.",
    guided: {
      prompt:
        "A robotics team writes a quadcopter stabilization loop running on a 64 KB RAM microcontroller that must sample gyroscopes and adjust motor PWM deterministically every 2 milliseconds without garbage-collection pauses. Which language choice best fits?",
      choices: [
        "C or Rust, offering native compilation, deterministic memory, and zero GC pauses in 64 KB RAM",
        "Python, because dynamic typing eliminates floating-point rounding drift on gyroscope sensor samples",
        "SQL, because relational tables automatically schedule motor PWM interrupts every two milliseconds",
      ],
      correct: 0,
      hint: "Match the two tightest hardware constraints—64 KB RAM and zero garbage-collection pauses—directly against the Language Feature Matrix.",
    },
    practice: {
      prompt:
        "An environmental club needs to clean a 50,000-row air-quality CSV, run rolling linear regressions, and inspect interactive plots over a weekend. Why is Python a stronger fit than writing raw C from scratch?",
      choices: [
        "Python always executes raw nested arithmetic loops in fewer CPU cycles than optimized C binaries",
        "Concise syntax and C-backed scientific libraries accelerate analysis without manual memory setup",
        "C cannot open comma-separated text files larger than 10,000 rows due to static integer limits",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Assign each software project constraint to the programming language whose core features align best.",
      pairs: [
        ["Deterministic 2 ms drone firmware in 32 KB RAM", "C or Rust"],
        ["Browser accessibility tool needing compile-time interface checks", "TypeScript"],
        ["Multi-table bank ledger requiring atomic ACID rollbacks", "SQL"],
        ["Weekend prototype clustering satellite climate CSVs", "Python"],
      ],
    },
    check: {
      prompt:
        "Compare static typing (TypeScript, Rust, Java) against dynamic typing (Python, plain JavaScript) on a 12-developer multi-module project. What concrete engineering trade-off does static typing introduce?",
      choices: [
        "Static typing eliminates all logical algorithm bugs so integration testing becomes unnecessary",
        "Static typing forbids calling external libraries unless every dependency is written in assembly",
        "Static typing requires upfront annotations yet catches mismatched interfaces at compile time",
      ],
      correct: 2,
    },
    reteach:
      "When asked to justify a language choice, anchor your argument in four concrete project constraints rather than personal habit: target runtime (browser, microcontroller, database server), latency and memory predictability (deterministic vs. garbage-collected), team size and safety needs (static vs. dynamic typing), and domain ecosystem (scientific libraries, declarative queries, or DOM APIs). A justified choice names both what the language gives you and what trade-off you accept.",
    transfer: {
      setting: "Web-based audio synthesizer studio",
      prompt:
        "A browser music studio implements its piano-roll UI and MIDI settings in TypeScript, while compiling its real-time audio filter bank from Rust into WebAssembly. Why pair two languages in one product?",
      choices: [
        "TypeScript fits browser DOM ergonomics while compiled WebAssembly gives predictable numeric audio math",
        "Web browsers forbid TypeScript code from multiplying floating-point samples inside Web Audio callbacks",
        "Combining two languages simplifies toolchains because compilers merge Rust and TypeScript into one parser",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A peer claims: \"C++ runs closer to hardware than SQL or Python, so we should build our school's multi-table attendance reporting engine purely in C++ without SQL.\" Which technical rebuttal applies language-fit analysis accurately?",
      choices: [
        "Agree fully, because relational database engines cannot sort more than a few thousand student rows",
        "Fit follows constraints: SQL optimizes indexed joins and ACID integrity; C++ fits low-level control",
        "Reject C++ completely because compiled native binaries cannot parse relational CSV exports safely",
      ],
      correct: 1,
      rubric: {
        what: "Comparing language features—typing, memory model, runtime target, and paradigm—to justify project-specific choices",
        notYet:
          "Ranks one language as universally best or chooses a language without connecting its features to project constraints.",
        partly:
          "Matches familiar languages to common tasks, needing one cue to articulate concrete runtime or typing trade-offs.",
        yes: "Evaluates execution model, memory behavior, typing, and ecosystem fit to justify single- or multi-language architectures.",
      },
    },
  },

  // =========================================================================
  // COMPUTING SYSTEMS (2 skills)
  // =========================================================================

  "csta.3b-cs-01": {
    materials:
      "OS kernel subsystem boards, process-memory-I/O event cards, and privilege-ring diagrams",
    stimulus:
      "Operating System Kernel Trace During a 4K Video Export\nEvent 1: Video editor and music player share 4 CPU cores; kernel preempts threads every 10 ms via context switches.\nEvent 2: Editor allocates a 2 GB frame buffer; kernel maps virtual pages to physical RAM and blocks the browser from reading those addresses.\nEvent 3: Export writes clip.mp4; kernel updates directory entry, inode metadata, and SSD block allocation map.\nEvent 4: External USB capture card triggers a hardware interrupt; kernel invokes the USB driver to empty the input buffer.\nEvent 5: Standard user tries to edit /etc/system.conf; kernel verifies UID/ACL permissions and returns EACCES.",
    teach:
      "An operating system acts as the privileged resource manager sitting between user applications and raw hardware. Rather than letting every app fight directly over CPU cores, RAM chips, disks, and peripherals, the OS organizes its work into five core roles: process scheduling allocates CPU time slices, memory management provides virtual address spaces and isolation, file systems persist named hierarchies, device I/O drivers mediate hardware interrupts, and access control enforces user and kernel privilege boundaries.",
    guided: {
      prompt:
        "In the 4K video export trace, which operating system role executes Event 2 (mapping virtual page frames to physical RAM while blocking the web browser from inspecting the editor's buffer)?",
      choices: [
        "File system management tracking named directory entries on the SSD",
        "Memory management providing virtual address translation and process isolation",
        "Device I/O management routing USB hardware interrupts through a peripheral driver",
      ],
      correct: 1,
      hint: "Focus on the two actions in Event 2: virtual-to-physical RAM mapping and isolating one process's address space from another.",
    },
    practice: {
      prompt:
        "Suppose a browser tab triggers an invalid memory read (segmentation fault) and crashes while the video editor is mid-export. Why does the operating system keep the video export running undisturbed?",
      choices: [
        "Web browsers execute solely inside SSD file storage rather than allocating physical RAM pages",
        "The hardware CPU disables crash signals automatically while any video app holds a USB device",
        "Virtual address isolation keeps each process separate so the OS stops only the faulting tab",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Assign each runtime action performed by a desktop or server kernel to the operating system role responsible for it.",
      pairs: [
        ["Preempting CPU threads every 10 ms via context switch", "Process and CPU scheduling"],
        ["Swapping inactive memory pages between RAM and storage", "Memory management"],
        ["Translating hardware interrupts inside a printer driver", "Device I/O management"],
        ["Blocking a non-admin account from overwriting system binaries", "Access and privilege control"],
      ],
    },
    check: {
      prompt:
        "With 14 browser tabs, an IDE, and a virtual machine open at once, physical RAM fills completely; the laptop stays alive yet becomes sluggish as SSD read/write activity spikes. Which OS behavior explains this?",
      choices: [
        "Virtual memory paging (thrashing), swapping memory pages rapidly between RAM and SSD",
        "File-system fragmentation caused by storing too many small files inside one home folder",
        "Access-control lockout pausing CPU threads until an administrator password is re-entered",
      ],
      correct: 0,
    },
    reteach:
      "Sort every computer action by asking what physical resource is being shared or guarded. Time on CPU cores -> Process Scheduling; RAM addresses and isolation -> Memory Management; persistent folders, filenames, and disk blocks -> File System; keyboards, GPUs, printers, and interrupts -> Device I/O; who is allowed to read, write, or run privileged instructions -> Security and Access Control. Many user actions—like saving a file—hand off smoothly across several OS roles in sequence.",
    transfer: {
      setting: "Shared school Linux lab server",
      prompt:
        "Two students SSH into a shared lab server; Student A accidentally launches an infinite loop consuming 100% of one core. How does a preemptive operating system keep Student B's editor responsive?",
      choices: [
        "The file system automatically deletes Student A's script after ten seconds of sustained CPU usage",
        "Timer interrupts let the scheduler preempt Student A and grant fair CPU slices to Student B",
        "The memory manager shrinks Student A's virtual address space to zero bytes so the loop exits",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Trace the OS subsystems that cooperate when a student clicks Save to write thesis.pdf onto an external USB flash drive.",
      choices: [
        "Only the USB device driver runs, because removable drives bypass permissions and directory metadata",
        "Only CPU scheduling runs, because saving a document involves purely arithmetic register operations",
        "Access control checks write rights, the file system allocates blocks, and the USB driver writes bytes",
      ],
      correct: 2,
      rubric: {
        what: "Categorizing operating system responsibilities across process scheduling, memory isolation, file systems, device I/O, and access control",
        notYet:
          "Attributes hardware-managed OS tasks to user applications or conflates memory paging, file storage, and CPU scheduling.",
        partly:
          "Categorizes isolated OS events accurately, needing one cue to trace multi-subsystem interactions such as saving to an external drive.",
        yes: "Accurately assigns OS kernel roles and explains how isolation, scheduling, paging, drivers, and permissions coordinate safely.",
      },
    },
  },

  "csta.3b-cs-02": {
    materials:
      "digital logic gate tiles (AND, OR, NOT, XOR), truth-table whiteboards, and sensor-to-relay wiring cards",
    stimulus:
      "Laser-Cutter Hardware Safety Interlock (Combinational Logic)\nInput Bits (1 = active/high, 0 = inactive/low):\n  L = Lid closed sensor        (1 = closed, 0 = open)\n  C = Coolant flow switch      (1 = flowing, 0 = stopped)\n  O = Technician override key  (1 = inserted, 0 = removed)\n  E = Emergency-stop button    (1 = pressed/stop, 0 = released)\n\nLogic Equation:  LaserEnable = (NOT E) AND C AND (L OR O)\nHardware Output: LaserEnable = 1 energizes solid-state power relay;\n                 LaserEnable = 0 cuts power and lights amber lockout LED.",
    teach:
      "At the hardware layer, computing systems turn physical switch voltages into binary input bits, pass those bits through physical logic gates (NOT, AND, OR, XOR), and drive output actuators such as relays, LEDs, or display registers. In the laser-cutter safety circuit, wiring L and O into an OR gate lets an authorized technician align the beam with the lid open, while feeding (NOT E) and C directly into the final AND gate enforces hardware-level safety: pressing emergency stop or losing coolant drops LaserEnable to 0 instantly without waiting on software.",
    guided: {
      prompt:
        "Evaluate the laser-cutter logic circuit when the lid is open (L = 0), coolant is flowing (C = 1), the technician key is inserted (O = 1), and the emergency stop is released (E = 0). What hardware output results?",
      choices: [
        "LaserEnable = 0, because an open lid (L = 0) always forces the OR gate output to 0",
        "LaserEnable = 0, because NOT E evaluates to 0 whenever the emergency stop is released",
        "LaserEnable = 1, energizing the relay because (NOT 0) AND 1 AND (0 OR 1) = 1 AND 1 AND 1 = 1",
      ],
      correct: 2,
      hint: "Compute each sub-expression step by step: NOT E = NOT 0 = 1, C = 1, and L OR O = 0 OR 1 = 1, then AND all three results.",
    },
    practice: {
      prompt:
        "Why can inserting the technician override key (O = 1) never energize the laser if coolant flow stops (C = 0) or emergency stop is pressed (E = 1)?",
      choices: [
        "Both NOT E and C feed the final AND gate, so either being 0 forces LaserEnable to 0",
        "The technician key wires into an XOR gate that cancels out whenever coolant drops to 0",
        "Solid-state relays refuse to latch whenever three or more input pins equal 1 together",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each fundamental hardware logic block to the binary output behavior it implements.",
      pairs: [
        ["Half-adder Sum gate (A XOR B)", "Outputs 1 when inputs A and B differ, 0 when they match"],
        ["Half-adder Carry gate (A AND B)", "Outputs 1 solely when both input bits equal 1"],
        ["2-to-1 Multiplexer selector", "Routes input D0 or D1 to output based on control bit S"],
        ["Active-low E-stop inverter (NOT E)", "Outputs 1 when E-stop is unpressed (0) and 0 when pressed (1)"],
      ],
    },
    check: {
      prompt:
        "Trace a 1-bit hardware half-adder (Sum = A XOR B, Carry = A AND B) with input voltages representing A = 1 and B = 1. What 2-bit output appears on (Carry, Sum), and what decimal sum does it represent?",
      choices: [
        "Carry = 0, Sum = 1 (binary 01, decimal 1)",
        "Carry = 1, Sum = 0 (binary 10, decimal 2)",
        "Carry = 1, Sum = 1 (binary 11, decimal 3)",
      ],
      correct: 1,
    },
    reteach:
      "Evaluate any combinational hardware diagram from left to right—from input sensor pins to intermediate gate outputs to the final actuator pin—writing a 0 or 1 directly on every wire. Remember the four gate anchors: NOT flips 0/1, AND needs every input to be 1, OR needs at least one 1, and XOR outputs 1 only when its two inputs are different. Checking extreme safety cases like E = 1 confirms your truth table matches physical safety intent.",
    transfer: {
      setting: "Automated greenhouse vent controller",
      prompt:
        "A greenhouse opens its roof vent (V = 1) using V = (NOT F) AND ((T AND (NOT R)) OR M), where T = high temp, R = rain detected, M = manual override, and F = power fault. Trace V for (T = 1, R = 1, M = 0, F = 0).",
      choices: [
        "V = 1, because high temperature (T = 1) opens the roof vent even during active rainfall",
        "V = 1, because no power fault (NOT F = 1) forces the outer AND gate high automatically",
        "V = 0, because rain (R = 1) makes T AND (NOT R) = 0 and manual override M is also 0",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A hardware bit-equality detector lights a green Ready LED using Eq = NOT (A XOR B) (an XNOR gate). For which pairs of input bits (A, B) does the Ready LED illuminate (Eq = 1), and why?",
      choices: [
        "(0, 0) and (1, 1), because XOR outputs 0 on matching bits and NOT inverts 0 into 1",
        "(0, 1) and (1, 0), because XOR outputs 1 on differing bits and NOT preserves a 1 bit",
        "Only (1, 1), because a hardware LED cannot turn on when both input lines sit at 0 V",
      ],
      correct: 0,
      rubric: {
        what: "Tracing binary input signals through combinational logic gates to predict hardware actuator and register outputs",
        notYet:
          "Confuses AND/OR/XOR truth tables or applies NOT to an unintended sub-expression when tracing multi-gate hardware diagrams.",
        partly:
          "Evaluates single-gate outputs accurately, needing one cue to propagate intermediate bits through nested safety or adder circuits.",
        yes: "Evaluates multi-gate Boolean models cleanly and explains how hardware wiring enforces arithmetic and safety guarantees.",
      },
    },
  },

  // =========================================================================
  // DATA & ANALYSIS (3 skills)
  // =========================================================================

  "csta.3b-da-05": {
    materials:
      "stratified spreadsheet tables, scatterplot overlay transparencies, and confounding-check worksheets",
    stimulus:
      "Clinic Triage Software Wait-Time Audit (Aggregate vs. Stratified View)\nLegacy Triage System A (n = 100 visits):\n  - Routine visits:  80 visits, mean wait = 10.0 min\n  - Complex visits:  20 visits, mean wait = 40.0 min\n  - Overall mean:    (80*10 + 20*40) / 100 = 16.0 min\n\nNew AI-Assisted System B (n = 100 visits):\n  - Routine visits:  20 visits, mean wait =  8.0 min\n  - Complex visits:  80 visits, mean wait = 30.0 min\n  - Overall mean:    (20*8 + 80*30) / 100 = 25.6 min",
    teach:
      "Patterns in complex multi-variable datasets can reverse completely when viewed through a different grouping lens—a phenomenon known as Simpson's paradox. Looking solely at the aggregate row in the clinic audit suggests System A (16.0 min) outperforms System B (25.6 min), yet stratifying by visit complexity reveals System B lowers wait times for both routine visits (8 vs. 10 min) and complex visits (30 vs. 40 min). Rigorous computational data analysis always probes candidate patterns across subgroups, confounders, and alternative summary views before reporting conclusions.",
    guided: {
      prompt:
        "Why is System B's aggregate mean wait (25.6 min) higher than System A's (16.0 min) even though System B records shorter waits in every visit category?",
      choices: [
        "Complexity confounds the total: System B handled 80% complex visits while System A handled 80% routine",
        "Weighted averages double-count complex cases whenever an AI triage tool runs beside a legacy system",
        "System B's 8.0-minute routine wait pulls its combined mean higher because 20 visits is below 80",
      ],
      correct: 0,
      hint: "Compare the subgroup weights (80 vs. 20) between System A and System B before looking at the combined denominator of 100.",
    },
    practice: {
      prompt:
        "If an analyst exports only the aggregate wait-time bar chart without disaggregating by visit complexity, what misleading recommendation follows?",
      choices: [
        "That both triage platforms produce identical wait times across every hospital department",
        "That System B slows triage down, although subgroup averages show it speeds up both tiers",
        "That routine visits take longer than complex visits whenever total visit volume hits 100",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Pair each secondary analytical view with the data distortion it helps uncover in a complex system dataset.",
      pairs: [
        ["Stratifying group averages by case severity", "Simpson's paradox from unbalanced subgroup mix"],
        ["Splitting scatterplots by month or season", "Hidden schedule or weather confounding variable"],
        ["Reporting median and IQR beside the mean", "Extreme outlier pulling the arithmetic average"],
        ["Evaluating trend on a held-out validation split", "Spurious overfit correlation that vanishes on new records"],
      ],
    },
    check: {
      prompt:
        "Across 180 school days, cafeteria smoothie sales and campus Wi-Fi latency spikes show correlation r = +0.84. When an analyst groups the data within individual months and bell schedules, correlation drops to r = +0.04. What does this second view demonstrate?",
      choices: [
        "Smoothie blenders emit electromagnetic noise that increases campus Wi-Fi delay exclusively during winter",
        "Grouping by month shrinks sample size, making r = +0.84 strictly more accurate than r = +0.04",
        "A shared seasonal or schedule confounder drove both variables together rather than direct causation",
      ],
      correct: 2,
    },
    reteach:
      "Never trust a single summary table or correlation score on a complex dataset until it survives at least one second view. Ask what third variable could be shifting the group mix—such as severity, time of day, weather, or campus size—and re-compute the relationship inside each slice separately. When a trend flips sign or shrinks near zero after stratification, the aggregate pattern was an artifact of composition rather than a true effect.",
    transfer: {
      setting: "Urban transit on-time dashboard",
      prompt:
        "A metro bus agency's citywide on-time rate rises from 78% to 83% in one quarter even though no single route improved its own on-time percentage. How can this aggregate shift occur mathematically?",
      choices: [
        "The agency shifted trip volume toward punctual express lines or trimmed chronically late routes",
        "On-time percentages across routes automatically add together whenever new buses join the fleet",
        "Rounding every individual route to the nearest whole percent adds five points to network totals",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A city air-quality table tracks hourly PM2.5, trafficVolume, windSpeed, and hourOfDay across 12 neighborhoods. Which analysis workflow best checks whether an apparent traffic-to-PM2.5 pattern holds under a second view?",
      choices: [
        "Compute one citywide correlation between trafficVolume and PM2.5 and drop rows where windSpeed exceeds 10 km/h",
        "Stratify PM2.5 against trafficVolume by windSpeed and hourOfDay to test if the slope survives controls",
        "Sort the table by PM2.5 descending and plot only the top fifty peak hours without wind or schedule tags",
      ],
      correct: 1,
      rubric: {
        what: "Using multivariate analysis and stratified secondary views to test whether complex data patterns survive confounding checks",
        notYet:
          "Accepts a single aggregate mean or raw correlation at face value without checking subgroup composition or confounding variables.",
        partly:
          "Identifies a potential third variable in a dataset, needing one cue to interpret stratified results or Simpson's paradox accurately.",
        yes: "Applies stratified comparisons and secondary analytical views to distinguish robust relationships from compositional or confounding artifacts.",
      },
    },
  },

  "csta.3b-da-06": {
    materials:
      "data-collection protocol templates, sensor calibration logs, and sampling-bias audit cards",
    stimulus:
      "Claim to Test: \"Installing the Protected Bike Lane Increased Student Bike Commuting\"\nProtocol A (Informal Snapshot):\n  - Stand by the front bike rack on one sunny Friday in October for 15 minutes before first bell.\n  - Compare that tally to an opt-in student-club poll posted on social media last spring.\n\nProtocol B (Controlled Measurement Plan):\n  - Deploy calibrated pneumatic tube counters across all 3 campus entrances for 4 weeks pre-lane and 4 weeks post-lane.\n  - Log daily rainfall, temperature, school-calendar holidays, and total daily attendance (rates per 1,000 students).\n  - Document known data gaps: side pedestrian gates and folding scooters carried indoors are not captured by tube counters.",
    teach:
      "Data can only support a claim as strongly as the collection method behind it. Designing measurements starts with translating a claim into comparable pre/post operational metrics, choosing calibrated instruments that match the target population, normalizing raw counts by appropriate denominators (such as attendance), and making unavoidable blind spots explicit. Protocol B does not claim perfection; instead, it neutralizes weather and self-selection distortion while transparently naming uncounted side-gate and scooter entries.",
    guided: {
      prompt:
        "Why is Protocol A unable to provide credible evidence for or against the bike-lane commuting claim?",
      choices: [
        "Visual rack counts cannot track bicycles reliably unless every rider attaches a barcode tag to their helmet",
        "It mixes a one-day sunny count with an opt-in social poll, introducing weather and selection bias",
        "Counting before first bell excludes after-school sports traffic, which represents most student riders",
      ],
      correct: 1,
      hint: "Compare how Protocol A collected its 'before' evidence versus its 'after' evidence, plus how a single sunny day behaves.",
    },
    practice: {
      prompt:
        "In Protocol B, why do researchers record daily school attendance and local rainfall alongside pneumatic bicycle counter totals?",
      choices: [
        "Pneumatic tubes stop logging accurately once school attendance exceeds 1,000 students on dry days",
        "Attendance counts remove the need to collect pre-lane bicycle baselines before road construction",
        "Attendance normalizes enrollment shifts while rainfall logs separate storm dips from lane impact",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each data-collection design safeguard to the validity threat it directly counters.",
      pairs: [
        ["Identical counter setup pre- and post-intervention", "Instrumentation mismatch across comparison periods"],
        ["Expressing counts per 1,000 attending students", "Denominator drift from changing school population"],
        ["Randomly stratified student travel survey", "Self-selection bias from opt-in social media polls"],
        ["Explicit log of unmonitored side gates and scooters", "Hidden coverage gaps overstated as complete truth"],
      ],
    },
    check: {
      prompt:
        "A city transit office claims its new road-repair program slashed potholes by 35% because phone calls to the 311 pothole hotline fell 35% after launching a new 311 mobile app. Which data gap must be surfaced before accepting the claim?",
      choices: [
        "Reports may have shifted from phone to the app without physical inspections confirming fewer potholes",
        "Phone call counts cannot convert into valid percentages unless city population is a multiple of 100",
        "Mobile apps overwrite older phone-line databases so a 35% drop cannot be compared across calendar years",
      ],
      correct: 0,
    },
    reteach:
      "Plan every data collection around four concrete questions: What exact operational metric tests the claim? How will you measure both baseline and comparison periods using the same calibrated tool? What denominator or context variable (attendance, weather, season) could skew raw counts? And finally, who or what is systematically missed by your tool? Naming those gaps openly makes your findings far more trustworthy than pretending a dataset is complete.",
    transfer: {
      setting: "School library quiet-zone study",
      prompt:
        "A student council team wants evidence on whether wall acoustic panels lowered noise inside Study Room B. Which measurement plan best supports the claim while exposing its limits?",
      choices: [
        "Poll five friends studying in Room B on Monday afternoon about whether the space feels quieter now",
        "Log fixed decibel meters in Room B and a control room pre/post install, noting occupancy and door noise",
        "Record one 30-second phone clip during an empty lunch break and compare it to a textbook noise chart",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A health-tech startup analyzes resting heart rates solely from users who purchased a $350 smartwatch and opted into cloud sync, then publishes headlines claiming \"Nationwide Teen Heart Health Trends.\" Which data-collection gap must their report make visible?",
      choices: [
        "Optical wrist sensors sample heart rate too slowly to save timestamps in standard UTC format",
        "Cloud-synced health databases automatically drop resting heart rates inside normal clinical ranges",
        "Selection bias toward $350 smartwatch buyers and opt-in sync leaves lower-income teens unrepresented",
      ],
      correct: 2,
      rubric: {
        what: "Selecting aligned data-collection tools, denominators, and baselines while explicitly documenting sampling and measurement gaps",
        notYet:
          "Relies on single-day snapshots, mismatched baselines, or opt-in polls and presents biased samples as population-wide proof.",
        partly:
          "Chooses an appropriate instrument for a claim, needing one cue to add normalization denominators or document unmeasured blind spots.",
        yes: "Designs calibrated, comparable measurement protocols with clear controls and transparently reports residual sampling and coverage limits.",
      },
    },
  },

  "csta.3b-da-07": {
    materials:
      "simulation parameter cards, residual-error comparison plots, and assumption-audit tables",
    stimulus:
      "Campus Flu-Spread Simulation (SIR-School v1.2) vs. Clinic Records\nModel Assumptions:\n  1. Homogeneous mixing: every student has equal probability of contacting any other student daily.\n  2. Fixed infectious duration = 4 days; constant transmission parameter beta = 0.25.\n  3. Closed campus: zero infections imported from households or public transit.\n\nValidation Residuals (Simulated vs. Observed Weekly New Cases):\n  Week 1: Sim = 12, Obs = 14 (residual  -2)\n  Week 2: Sim = 38, Obs = 61 (residual -23; outbreak clustered in 9th-grade band & gym)\n  Week 3: Sim = 84, Obs = 72 (residual +12)\n  Week 4: Sim = 66, Obs = 31 (residual +35; school closed 2 days for holiday weekend)",
    teach:
      "Every computational model or simulation is an intentional simplification of reality—useful precisely because it omits detail, yet trustworthy only within the boundaries where its assumptions hold. Comparing SIR-School v1.2's weekly outputs against real clinic records reveals where simplifications break down: homogeneous mixing misses the Week 2 band-room cluster, and continuous daily contact ignores the Week 4 holiday closure. Challenging a simulation with empirical residuals tells you both how to refine the model and which hypotheses it can honestly test.",
    guided: {
      prompt:
        "Inspect the Week 2 validation residual (Sim = 38 vs. Obs = 61, clustered inside 9th-grade band and gym). Which assumption inside SIR-School v1.2 most directly caused that underprediction?",
      choices: [
        "Fixed 4-day infectious duration, because band rehearsals extend biological recovery to ten full days",
        "Closed-campus boundary, because every 9th-grade band student commutes from a separate municipality",
        "Homogeneous mixing, spreading contact evenly rather than modeling dense band and gym cohorts",
      ],
      correct: 2,
      hint: "Connect the clinic observation—an outbreak concentrated in two specific student groups—to Assumption 1, 2, or 3.",
    },
    practice: {
      prompt:
        "What explains why SIR-School v1.2 sharply overpredicted Week 4 cases (66 simulated versus 31 observed, residual +35)?",
      choices: [
        "Continuous daily contact omitted the 2-day holiday closure that cut campus transmission",
        "The model's random seed stopped updating beta after Week 3 reached 84 simulated cases",
        "Week 4 clinic records excluded every student whose symptoms began before Wednesday noon",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Associate each model-evaluation technique with the specific scientific question it answers about a simulation.",
      pairs: [
        ["Parameter sensitivity sweep on beta", "How strongly output peaks shift under small input uncertainty"],
        ["Residual comparison against clinic logs", "Where simulated trajectories diverge from observed reality"],
        ["Structural assumption audit", "Which real-world mechanisms were simplified or omitted"],
        ["Scope-boundary determination", "Which hypotheses the current model can reasonably test"],
      ],
    },
    check: {
      prompt:
        "Based on SIR-School v1.2's current assumptions, which hypothesis can the model reasonably explore, and which claim exceeds its valid scope?",
      choices: [
        "It can forecast exact household sibling infections accurately, yet cannot test how changing beta alters epidemic peak height",
        "It can test how lower contact shifts an ideal curve, yet cannot test home spillover without imports",
        "It can validate neither hypothesis until every individual student's genetic profile is added as state",
      ],
      correct: 1,
    },
    reteach:
      "Interrogate any simulation with three steps: List what it assumes, plot Simulated minus Observed residuals, and circle the largest mismatches. Every big residual points straight back to a missing mechanism—like clustered classrooms, holiday closures, or external imports. A model does not need to replicate every atom to be valuable, but you must only use it to test hypotheses whose key mechanisms actually exist inside its equations.",
    transfer: {
      setting: "Coastal storm-surge flood simulator",
      prompt:
        "A coastal flood simulator calibrated on 1990–2010 tide gauges accurately models 1-meter ocean surges, yet omits inland soil saturation and river runoff. During a hurricane with extreme rain, observed flooding exceeds simulated depth by 0.6 meters. How should engineers refine the model?",
      choices: [
        "Discard historical tide gauges completely and add a flat +0.6 meter offset to every calm-weather tide",
        "Double the 3D graphical mesh resolution along the coastline animation without editing physics modules",
        "Add a coupled rainfall-runoff module and revalidate against multi-hazard storm observations",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A teammate contends that because a 3D highway simulation renders realistic cars and lane merges, its prediction that adding one freeway lane permanently trims commute time by 12 minutes must be reliable. What evidence-based challenge counters that claim?",
      choices: [
        "Visual polish is not validation; check historical corridor data and missing induced-demand loops",
        "Three-dimensional rendering consumes GPU memory that introduces rounding drift in velocity math",
        "Traffic simulations cannot test freeway expansion because vehicle speeds vary continuously in time",
      ],
      correct: 0,
      rubric: {
        what: "Challenging computational models and simulations with empirical residuals, assumption audits, and hypothesis-scope boundaries",
        notYet:
          "Equates graphical detail with model validity or applies simulation outputs to claims whose mechanisms are absent from the model.",
        partly:
          "Spots a mismatch between simulated and observed data, needing one cue to link the residual to an explicit model assumption or refinement.",
        yes: "Uses empirical residuals and assumption audits to judge model scope and propose targeted structural refinements.",
      },
    },
  },

  // =========================================================================
  // IMPACTS OF COMPUTING (4 skills)
  // =========================================================================

  "csta.3b-ic-25": {
    materials:
      "algorithmic fairness audit tables, stakeholder impact matrices, and computing-policy checklists",
    stimulus:
      "Automated Scholarship Pre-Screener — Independent Fairness Audit\nInputs Used: Prior ZIP-code average test score, extracurricular club count, essay word length.\nAudit on 1,000 Blind-Panel-Verified Qualified Applicants:\n  Group A (Suburban high schools, n = 500): True Positive Rate = 88%, False Negative Rate = 12% (60 rejected)\n  Group B (Rural & under-resourced schools, n = 500): True Positive Rate = 62%, False Negative Rate = 38% (190 rejected)\nGovernance Context: Automated rejections get zero human review and applicants receive no explanation.",
    teach:
      "Evaluating a computational system's ethical and policy impact requires measuring concrete outcomes across affected communities rather than judging solely by overall accuracy or developer intent. In the scholarship audit, omitting demographic columns did not guarantee fairness: ZIP-code average scores and school-funded club counts acted as proxies that produced a 26 percentage-point false-negative gap against qualified rural applicants. Responsible computing design pairs technical debiasing with governance safeguards—transparency, human appeal paths, and recurring subgroup audits.",
    guided: {
      prompt:
        "Using the fairness audit table, compare the harm experienced by qualified applicants in Group B versus Group A and identify the mechanism driving the disparity.",
      choices: [
        "190 qualified Group B applicants are excluded vs. 60 in Group A (26-pt gap) via ZIP proxies",
        "Both groups receive identical treatment because 1,000 applicants split evenly into two pools",
        "Group A faces greater exclusion because an 88% true positive rate leaves fewer essay slots",
      ],
      correct: 0,
      hint: "Compare False Negative Rates (12% vs. 38%) and raw counts (60 vs. 190) out of 500 verified qualified applicants per group.",
    },
    practice: {
      prompt:
        "Which combined technical and policy intervention best preserves administrative efficiency while minimizing unfair exclusion in the scholarship workflow?",
      choices: [
        "Keep ZIP-code scores inside the model and withhold audit metrics so applicants trust automation",
        "Drop ZIP proxies, require human review before rejections, publish rules, and audit subgroups",
        "Replace automated scoring with a random lottery for every applicant writing under 500 words",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Connect each technical or governance safeguard to the specific societal harm it helps prevent.",
      pairs: [
        ["Disaggregated subgroup error-rate audit", "Hidden disparities masked inside one overall accuracy score"],
        ["Human-in-the-loop contestation and appeal", "Irreversible automated denial with no recourse for affected people"],
        ["Data minimization and clear consent", "Secondary surveillance or misuse of unnecessary personal records"],
        ["Published model card listing known limits", "Deploying a tool outside populations where it was validated"],
      ],
    },
    check: {
      prompt:
        "The software vendor claims its scholarship screener is \"mathematically unbiased because race and family income never appear as input fields.\" Why does the audit evidence refute that defense?",
      choices: [
        "Any program running on floating-point hardware introduces rounding bias against odd-numbered ZIP codes",
        "Machine learning models automatically reconstruct applicants' demographics from essay length counts alone",
        "Proxy inputs like ZIP-code averages and club counts reproduce unequal error rates without demographic fields",
      ],
      correct: 2,
    },
    reteach:
      "Evaluate computing ethics using four concrete checkpoints: Disaggregate errors (check false positives and false negatives separately for every affected group), Hunt for proxies (ask which innocent-looking fields mirror structural inequities), Trace accountability (who can explain and overturn a harmful output?), and Minimize retention (collect only what is strictly needed). Benefits for an organization never justify unmonitored, unappealable harms pushed onto vulnerable users.",
    transfer: {
      setting: "Municipal facial-recognition transit gate",
      prompt:
        "A city transit board proposes biometric facial-recognition fare gates that shorten boarding lines, yet trials reveal elevated false rejections in dim lighting and indefinite storage of face templates. Which policy evaluation balances benefits and harms responsibly?",
      choices: [
        "Keep an equal card lane, make biometrics opt-in, enforce template deletion, and audit accuracy",
        "Mandate biometric gates at all stations right away so riders learn to pause under bright lamps",
        "Approve indefinite biometric retention because platform CCTV cameras already record public halls",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Before approving deployment of any high-stakes automated decision tool in schools, housing, or health care, which evaluation rubric covers both technical ethics and policy governance?",
      choices: [
        "Verify only that aggregate accuracy clears 85% on historical files and server uptime meets targets",
        "Audit subgroup errors, check proxy bias, ensure appeal rights, limit retention, and assign oversight",
        "Keep source code closed so external researchers cannot inspect weights or contest denied outcomes",
      ],
      correct: 1,
      rubric: {
        what: "Evaluating computational systems for disparate error rates, proxy bias, transparency, and enforceable policy safeguards",
        notYet:
          "Relies on aggregate accuracy alone or assumes omitting demographic labels guarantees ethical neutrality.",
        partly:
          "Identifies a fairness gap or privacy concern, needing one cue to propose paired technical and governance mitigations.",
        yes: "Quantifies subgroup harms, exposes proxy features, and specifies concrete technical and policy controls maximizing benefit while limiting harm.",
      },
    },
  },

  "csta.3b-ic-26": {
    materials:
      "global broadband and affordability tables, cloud-region maps, and computing-equity case cards",
    stimulus:
      "Global Computing Access & Governance Comparison (Documented Regional Indicators)\nRegion 1 (High-Income Metro):\n  - Fixed broadband: 89% | 5 GB mobile data = 0.6% of monthly income\n  - Local cloud data centers: 42 | Native language in major dev docs & voice AI: 98%\nRegion 2 (Emerging Urban Hub):\n  - Fixed broadband: 34% | Mobile broadband: 71% | 5 GB mobile data = 3.8% of monthly income\n  - Regional data centers: 4 | Native language in major dev tools: 45%\nRegion 3 (Remote Rural Province):\n  - Fixed broadband: 9% | Mobile broadband: 41% | 5 GB mobile data = 11.5% of monthly income\n  - Local data centers: 0 (routed 3,200 km offshore) | Local languages in speech/NLP tools: < 5%",
    teach:
      "Access to computing in a global society involves far more than owning a phone or laptop. Comparing Regions 1, 2, and 3 exposes four interlocking layers of disparity: physical infrastructure (fixed fiber and nearby data centers), economic affordability (data cost as a percentage of monthly income), linguistic and accessibility inclusion (whether documentation and AI tools support local languages), and governance influence (whose priorities shape computing standards and cloud pricing). Engineers who recognize these layers build tools that widen opportunity instead of deepening the gap.",
    guided: {
      prompt:
        "Using the regional table, compare how data affordability and infrastructure jointly affect a Grade 11 student in Region 3 versus Region 1 enrolled in a browser-based cloud-IDE course.",
      choices: [
        "Students in both regions experience identical cloud-IDE behavior once mobile coverage reaches 41%",
        "5 GB costs 11.5% of income (~19x Region 1), and offshore routing plus low broadband stall cloud IDEs",
        "Region 3 students spend less than Region 1 because zero local data centers remove regional hosting fees",
      ],
      correct: 1,
      hint: "Compare 11.5% vs. 0.6% of monthly income for 5 GB alongside fixed broadband (9% vs. 89%) and 3,200 km offshore routing.",
    },
    practice: {
      prompt:
        "Beyond physical fiber lines and device cost, what does Region 3's < 5% native-language support in speech and NLP tools reveal about global computing influence?",
      choices: [
        "Indigenous languages contain grammatical patterns that Unicode UTF-8 cannot represent digitally",
        "Remote rural schools avoid voice tools and documentation when teaching software foundations",
        "Commercial R&D favors wealthy markets, leaving smaller languages excluded from core tools",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Categorize each documented barrier from the global comparison table into the dimension of computing equity it represents.",
      pairs: [
        ["Zero local data centers and 3,200 km offshore routing", "Physical infrastructure gap"],
        ["5 GB mobile data costing 11.5% of monthly income", "Economic affordability barrier"],
        ["Developer docs and voice AI omitting local languages", "Linguistic and design exclusion"],
        ["Cloud pricing and API standards set without regional voice", "Governance and decision-making power"],
      ],
    },
    check: {
      prompt:
        "An international charity donates 10,000 high-spec laptops to Region 3 schools, yet classroom use drops sharply within two months. Which documented insight explains why hardware delivery alone fell short?",
      choices: [
        "Laptops without affordable data, offline tools, local repair, and native content stall quickly",
        "High-spec laptops overheat automatically whenever operated over 1,000 km from cloud data centers",
        "Rural schools wait until fixed broadband exceeds 80% coverage before deploying donated laptops",
      ],
      correct: 0,
    },
    reteach:
      "Analyze global computing equity with the four-part lens: Pipes, Price, People, and Power. Pipes covers reliable electricity, broadband, and local servers; Price measures data and hardware relative to local income (not US dollars alone); People checks language support, disability accessibility, and local repair skills; Power asks who owns the compute clusters and sets licensing terms. Addressing only one layer while ignoring the other three leaves inequities intact.",
    transfer: {
      setting: "International AI compute consortium",
      prompt:
        "Three multinational providers control 75% of frontier GPU compute clusters and unilaterally set API pricing and usage terms worldwide. How does this concentration of influence affect global benefit from computing?",
      choices: [
        "Concentrated ownership guarantees uniform free compute grants for every public university globally",
        "High compute fees and lock-in limit lower-income regions from building local health or crop models",
        "Centralized GPU farms automatically lower offshore network delay below 5 ms for rural provinces",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Which software engineering strategy directly expands equitable access for learners across Regions 2 and 3 while keeping full instructional value?",
      choices: [
        "Stream uncompressed 4K tutorials solely from one US region with English-only hardcoded interface labels",
        "Require constant high-bandwidth sockets and paid cloud plugins before students can compile exercises",
        "Ship low-bandwidth apps with offline caching, localization, accessibility, and open local hosting",
      ],
      correct: 2,
      rubric: {
        what: "Analyzing how infrastructure, relative cost, language inclusion, and governance power shape global access to computing resources",
        notYet:
          "Reduces computing equity solely to handing out devices or ignores relative income cost, localization, and decision-making power.",
        partly:
          "Identifies infrastructure or cost gaps from a comparison table, needing one cue to trace linguistic exclusion or governance influence.",
        yes: "Synthesizes infrastructure, affordability, inclusion, and governance data to evaluate access disparities and equitable engineering designs.",
      },
    },
  },

  "csta.3b-ic-27": {
    materials:
      "technology evolution timelines, scenario-branching canvases, and assumption-labeling cards",
    stimulus:
      "Documented Technology History: Digital Media Distribution (1995–2025)\n- 1995–2001: MP3 audio compression + early broadband enabled peer-to-peer sharing, disrupting CD retail.\n- 2003–2010: Licensed digital stores paired DRM with convenient mobile players, shifting users to paid downloads.\n- 2011–2020: Cloud streaming subscriptions replaced file ownership with algorithmic playlists and per-stream pools.\n- 2021–2025: Generative audio/video tools lowered production cost while triggering copyright, provenance, and royalty disputes.",
    teach:
      "Predicting how transformative computing technologies will evolve is not about guessing one inevitable headline; history shows that technological trajectories branch according to interacting technical, economic, cultural, and legal forces. Between 1995 and 2025, digital media pivoted multiple times as compression, mobile networks, licensing laws, and business models collided. Rigorous futures thinking uses documented history to sketch multiple plausible scenarios and explicitly label the assumptions each future depends upon.",
    guided: {
      prompt:
        "Based on the 1995–2025 digital media history brief, why is sketching two or three contrasting 2035 scenarios more defensible than forecasting a single guaranteed future?",
      choices: [
        "Historical computing transitions occur randomly with no connection to earlier network or legal milestones",
        "Sketching several scenarios removes any need to reference documented shifts from 1995 through 2025",
        "Past pivots mixed tech, law, and economics, so different assumptions yield distinct plausible futures",
      ],
      correct: 2,
      hint: "Look at how each era in the brief changed not from one invention alone, but from technology interacting with law, business models, and user habits.",
    },
    practice: {
      prompt:
        "Compare Scenario A (\"Authenticated Human-Creator Co-Ops Thrive\") with Scenario B (\"Synthetic On-Demand Streams Dominate Background Media\"). Which explicit assumption most clearly underpins Scenario A?",
      choices: [
        "Provenance standards hold up legally and listeners pay a premium for verified human catalogs",
        "Audio compression codecs break on peer-to-peer networks once mobile broadband passes 1 Gbps",
        "Generative audio models become physically impossible to train on commercial GPU farms by 2026",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Pair each plausible 2035 media-technology scenario with the explicit assumption that makes that branch viable.",
      pairs: [
        ["Watermarked AI audio splits royalties with training artists", "Copyright law mandates dataset attribution and payment"],
        ["Personal offline media libraries rebound among listeners", "Rising subscription prices and title removals renew demand for ownership"],
        ["Adaptive soundtracks generate locally on wireless earbuds", "Low-power edge chips achieve real-time on-device synthesis"],
        ["Libraries lose historical access to 2020s streaming catalogs", "Strict DRM and platform shutdowns block archival preservation"],
      ],
    },
    check: {
      prompt:
        "Examine the 2003–2010 pivot from unlicensed peer-to-peer sharing toward licensed download stores. What historical lesson informs forecasts about generative media today?",
      choices: [
        "Audiences permanently abandon any new digital format as soon as a copyright lawsuit enters court",
        "Tech capability alone did not decide adoption; legal rules plus convenient fair licensing did",
        "DRM encryption permanently ended every further shift in how recorded music reached listeners",
      ],
      correct: 1,
    },
    reteach:
      "Build technology futures like a branching decision tree rooted in documented history. Step 1: Extract the recurring drivers from the past (hardware limits, business models, user convenience, law). Step 2: Change one or two key drivers to sketch at least two contrasting next steps. Step 3: Write an explicit 'Assumes:' tag beneath every branch so readers can see exactly which technical breakthrough, law, or cultural shift would need to happen for that future to materialize.",
    transfer: {
      setting: "Urban autonomous-mobility policy workshop",
      prompt:
        "After reviewing 1910–2025 transit history (streetcars, highways, ride-hailing apps, e-bikes), a civic analyst sketches three 2040 scenarios for autonomous shuttles. What makes the presentation honest and useful for voters?",
      choices: [
        "Showing only the most optimistic autonomous-taxi curve so investors back pilot corridors quickly",
        "Omitting historical transit milestones so voters focus strictly on prototype sensor spec sheets",
        "Labeling each branch's explicit assumptions—liability law, winter sensors, and transit subsidies",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A tech blog declares: \"Printed textbooks will vanish completely within five years purely because tablet hardware gets cheaper each year.\" What unstated assumptions does this claim hide, and what alternative future emerges when you question them?",
      choices: [
        "It assumes cheap licensing, reliable power, and equal screen reading; questioning yields a hybrid future",
        "It assumes tablet screens cannot draw vector graphs; questioning proves only audio editions remain",
        "It assumes paper mills convert to chip fabs; questioning proves tablet hardware prices never drop",
      ],
      correct: 0,
      rubric: {
        what: "Using documented technology histories to construct multiple plausible futures and explicitly label underlying assumptions",
        notYet:
          "Presents one deterministic tech forecast as guaranteed or ignores economic, cultural, and regulatory drivers visible in history.",
        partly:
          "Uses historical milestones to sketch one plausible next step, needing one cue to build a contrasting branch and label assumptions explicitly.",
        yes: "Draws on documented technology history to sketch contrasting plausible trajectories and states the assumptions governing each branch.",
      },
    },
  },

  "csta.3b-ic-28": {
    materials:
      "software-policy case briefs, stakeholder argument T-charts, and legal-tension comparison cards",
    stimulus:
      "Policy Case Brief: Proposed \"State Software Right-to-Repair & Interoperability Act\"\nProposed Rule: Manufacturers of connected devices (tractors, power wheelchairs, smartphones, patient monitors) must provide owners and independent repair shops with diagnostic software, schematics, and parts-pairing unlock codes on fair terms.\nTechnical Context: Connected devices rely on cryptographic firmware signing and serialized part pairing to block unauthorized swaps.\nStakeholder Positions:\n  - Proponents (Disability Advocates, Farmers, Independent Repairers): Timely local repair, lower e-waste, owner autonomy beyond warranty.\n  - Opponents (Device Manufacturers, Some Security Engineers): Wider unlock-code distribution could widen attack surfaces, enable unsafe counterfeit swaps, or leak proprietary firmware.",
    teach:
      "Debating laws and regulations that govern software requires understanding both technical reality and competing public values—such as owner autonomy versus security integrity, or privacy rights versus open innovation. Strong policy reasoning never reduces the other side to a cartoon villain; instead, it constructs the strongest evidence-grounded case (a 'steelman') for each competing position from the supplied rule and technical context, then explores targeted legal compromises that preserve core safeguards on both sides.",
    guided: {
      prompt:
        "Using the supplied policy brief, which statement builds the strongest evidence-grounded argument IN FAVOR of the Right-to-Repair & Interoperability Act?",
      choices: [
        "Requiring diagnostic access and unlock codes lets wheelchair users and farmers repair vital gear locally, cutting downtime and electronic waste",
        "Manufacturers should eliminate all cryptographic firmware checks on every hospital device because software bugs never occur in third-party parts",
        "Passing the Act guarantees that every smartphone battery lasts twenty years without needing replacement parts",
      ],
      correct: 0,
      hint: "Anchor the argument directly in concrete beneficiaries and outcomes named in the brief (wheelchair users, farmers, local repair, e-waste).",
    },
    practice: {
      prompt:
        "Which statement constructs the fairest, technically grounded argument AGAINST unrestricted public distribution of firmware signing and parts-pairing unlock tools?",
      choices: [
        "Independent repair technicians lack the math background required to interpret basic wiring schematics",
        "Sharing unlock tools widely widens attack surfaces and risks tampered parts in safety monitors",
        "Electronic waste drops automatically whenever replacement parts are restricted strictly to factories",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Connect each software law or regulatory proposal to the core competing policy tension it puts in debate.",
      pairs: [
        ["Universal age-verification checks on all websites", "Youth online safety vs. universal user privacy and identity exposure"],
        ["Mandatory 72-hour data-breach disclosure law", "Public transparency to protect victims vs. premature notice before patching"],
        ["Copyleft open-source licensing (GPL)", "Guaranteed downstream code sharing vs. proprietary commercial business models"],
        ["Law-enforcement encryption backdoor mandate", "Investigative access vs. systemic security vulnerability for all users"],
      ],
    },
    check: {
      prompt:
        "In a classroom debate on a mandatory user data-deletion statute, one speaker summarizes the opposing side as \"Tech firms just want to hoard data greedily forever.\" Why does that undermine a fair policy debate?",
      choices: [
        "Formal debate rules forbid mentioning private software firms during privacy statute hearings",
        "User data-deletion statutes apply strictly to network routers and never touch app databases",
        "It substitutes caricature for real trade-offs like immutable backups, audit logs, and small-team costs",
      ],
      correct: 2,
    },
    reteach:
      "When analyzing any software regulation, draw a two-column steelman chart before taking a personal stance. In Column A, state the strongest public benefit, technical mechanism, and affected community supporting the rule; in Column B, state the strongest technical risk, unintended economic consequence, or competing right raised against it. If both sides would recognize their own argument as fair and accurate, you are ready to debate or draft an amendment.",
    transfer: {
      setting: "Municipal open-data ordinance hearing",
      prompt:
        "A city council debates an ordinance requiring every city-funded transit-routing algorithm to publish its complete source code online. Which pairing states fair competing arguments grounded in computing trade-offs?",
      choices: [
        "For: public equity auditing and oversight; Against: exposing vendor IP or logic that enables gaming",
        "For: source code hides ridership figures; Against: transit schedules cannot be written in software",
        "For: public code stops server crashes; Against: open-source compilers always execute slower code",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "How could a legislative amendment to the Right-to-Repair Act constructively address the strongest technical arguments from BOTH stakeholder groups?",
      choices: [
        "Repeal owner repair rights completely and ask device makers to post voluntary sustainability pledges",
        "Open diagnostics and standard parts for mobility gear while keeping certified checks on medical firmware",
        "Forbid all software patches on tractors and wheelchairs so original firmware never changes post-sale",
      ],
      correct: 1,
      rubric: {
        what: "Constructing fair, technically grounded opposing arguments and balanced compromises for software laws and regulations",
        notYet:
          "Caricatures one side of a software policy debate or ignores technical mechanisms like cryptography, backups, or safety certification.",
        partly:
          "Builds a strong evidence-based argument for one side, needing one cue to articulate the competing position fairly using technical facts.",
        yes: "Articulates steelman arguments for competing policy positions grounded in technical context and synthesizes nuanced regulatory trade-offs.",
      },
    },
  },

  // =========================================================================
  // NETWORKS & THE INTERNET (2 skills)
  // =========================================================================

  "csta.3b-ni-03": {
    materials:
      "network topology diagrams, bandwidth-vs-latency calculators, and router queue trace cards",
    stimulus:
      "School Campus Network Diagnostic Model\nLink 1 (Fiber Uplink to ISP):\n  - Capacity (Bandwidth): 1,000 Mbps | Base Propagation RTT: 12 ms\n  - Lunch Peak Traffic Load: 960 Mbps (96% utilization) -> Queuing delay surges from 2 ms to 85 ms (Total RTT = 97 ms)\n\nLink 2 (Geostationary Satellite Backup):\n  - Capacity (Bandwidth): 100 Mbps | Base Propagation RTT: 600 ms (35,786 km orbit light-travel floor)\n  - Current Traffic Load: 15 Mbps (15% utilization) -> Queuing delay: 1 ms (Total RTT = 601 ms)\n\nCampus Topology: All 4 classroom wing switches connect to one core router (star topology) feeding Link 1.",
    teach:
      "Diagnosing sluggish networks requires separating four distinct concepts that people routinely blur together: bandwidth (maximum bit capacity per second), traffic load (how full the pipe is right now, which drives router queuing delay near saturation), propagation delay (physical signal travel time governed by distance and medium), and topology (how nodes connect and whether single points of failure exist). Adding more bandwidth widens the pipe for bulk downloads, yet cannot break the speed-of-light floor on a geostationary satellite link or survive a dead core router in a star layout.",
    guided: {
      prompt:
        "On Link 2 (Satellite Backup), traffic load sits at just 15% (15 Mbps out of 100 Mbps), yet interactive voice calls still lag by 601 ms round trip. Which network factor drives that lag?",
      choices: [
        "Severe router queuing congestion caused by 15 Mbps exceeding the satellite link's buffer capacity",
        "Physical propagation delay (600 ms round trip to geostationary orbit), which spare bandwidth cannot shrink",
        "Star-topology switch collisions inside the four classroom wings adding 585 ms of wire resistance",
      ],
      correct: 1,
      hint: "Compare Link 2's 1 ms queuing delay against its 600 ms base propagation RTT—notice the pipe is 85% empty.",
    },
    practice: {
      prompt:
        "During the lunch rush on Link 1, capacity is 1,000 Mbps and base propagation RTT is only 12 ms, yet measured RTT climbs to 97 ms. What causes the additional 85 ms?",
      choices: [
        "Fiber-optic glass slows light signals by 8x whenever over 500 laptops join campus Wi-Fi at once",
        "ISP switches drop link capacity from 1,000 Mbps to 100 Mbps at noon to limit router heat load",
        "96% traffic load (960/1,000 Mbps) fills router buffers, inflating packet queuing delay by 85 ms",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each network performance factor to the precise operational behavior it describes.",
      pairs: [
        ["Bandwidth (link capacity)", "Maximum bits per second a link can transmit (pipe width)"],
        ["Traffic load (utilization)", "Current bit demand relative to capacity, driving queue buildup near 100%"],
        ["Propagation delay", "Physical travel time of signals across distance at medium speed"],
        ["Mesh vs. star topology", "Redundant alternate routes versus a single central point of failure"],
      ],
    },
    check: {
      prompt:
        "Ignoring minor header overhead, how long does transmitting an 80 MB (640 Mbit) software update take over an uncongested 160 Mbps link, and how would upgrading to 320 Mbps affect a 600 ms satellite propagation RTT?",
      choices: [
        "4.0 seconds (640 / 160); 320 Mbps halves transfer to 2.0 s yet leaves 600 ms propagation unchanged",
        "0.5 seconds (80 / 160); 320 Mbps cuts both bulk transfer and 600 ms satellite propagation in half",
        "8.0 seconds (640 / 80); 320 Mbps eliminates propagation delay by doubling every IP packet payload",
      ],
      correct: 0,
    },
    reteach:
      "Picture a highway bridge to keep network terms cleanly separated: Bandwidth is the number of lanes, Load is how many cars are currently trying to cross, Queuing Delay is the traffic jam waiting at the tollbooth when load approaches 100%, Propagation Delay is the minimum driving time across a 50-mile bridge even on an empty road, and Topology is whether a second bridge exists if the main one closes. Always ask which of the four broke before buying a bigger pipe.",
    transfer: {
      setting: "Regional hospital clinic network",
      prompt:
        "In the campus star topology, every wing switch links solely through one core router. If that single core router loses its power supply, what happens to inter-wing traffic, and what topology redesign prevents total isolation?",
      choices: [
        "Wing switches reroute directly over classroom AC power wiring so no topology upgrade is required",
        "All inter-wing traffic halts at the core; redundant dual-core partial-mesh links enable failover",
        "Capacity drops by half per wing while switches continue forwarding inter-wing packets normally",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A school esports lab upgrades its ISP connection from 100 Mbps fiber (14 ms local RTT, peaking at 20% load) to 1,000 Mbps fiber along the exact same physical cable route to fix 180 ms lag to an overseas server. Why does overseas lag remain near 180 ms?",
      choices: [
        "The 1,000 Mbps router intentionally delays gaming UDP packets until campus load passes 80%",
        "Raising fiber capacity tenfold increases router serialization delay tenfold at every hop",
        "The old link was uncongested; 180 ms reflects overseas propagation distance and routing hops",
      ],
      correct: 2,
      rubric: {
        what: "Separating bandwidth, traffic load/queuing, propagation delay, and topology redundancy when diagnosing network performance",
        notYet:
          "Assumes purchasing higher bandwidth automatically fixes distance-based latency or overlooks congestion and single-point-of-failure topologies.",
        partly:
          "Computes bulk transfer time or spots congestion accurately, needing one cue to separate propagation delay from bandwidth.",
        yes: "Quantitatively distinguishes capacity, load-driven queuing, propagation floors, and topology resilience across concrete network models.",
      },
    },
  },

  "csta.3b-ni-04": {
    materials:
      "access-control matrix boards, authentication-and-encryption layer cards, and residual-exposure trace sheets",
    stimulus:
      "Student Health Portal — Three-Layer Protection Comparison\nLayer 1 [Authentication — Who Can Enter]:\n  - Option A: Password only | Option B: Password + Passkey/TOTP Multi-Factor Authentication (MFA)\nLayer 2 [Authorization / RBAC — What Authenticated Users Can Do]:\n  - Student: read own immunization record only\n  - Nurse: read & edit health records strictly for assigned school\n  - SysAdmin: manage OS patches and encrypted backup jobs; zero read permission on clinical note payloads\nLayer 3 [Encryption Scope — What Remains Readable]:\n  - TLS (In Transit): protects data over Wi-Fi/internet; web server & database read plaintext after termination\n  - Disk Encryption (At Rest): protects stolen powered-off drives; live running DB queries still read plaintext\n  - End-to-End Encryption (E2EE): only sender & recipient hold keys; relay server sees ciphertext + routing metadata",
    teach:
      "No single security control protects against every threat; developers compare safeguards by tracing three precise questions: who can authenticate in, what actions their role allows once inside, and which data still sits exposed if a layer is bypassed. HTTPS/TLS stops café Wi-Fi snooping yet cannot stop an attacker logging in with a phished password, and full-disk encryption protects a stolen powered-off drive yet does not block an over-privileged admin querying a live database. Layering MFA, least-privilege RBAC, and appropriate encryption closes each gap deliberately.",
    guided: {
      prompt:
        "A clinic deploys HTTPS/TLS (in transit) with password-only login and stores clinical notes in plaintext inside its database. An attacker phishes one nurse's password. Which control gives way, and what data becomes exposed?",
      choices: [
        "TLS breaks on the attacker's browser and immediately leaks every SysAdmin backup key district-wide",
        "Disk encryption blocks the attacker completely because TLS certificates bind to the nurse's laptop",
        "Password-only login admits the attacker, and TLS lets that valid session read school records",
      ],
      correct: 2,
      hint: "Trace all three questions in order: does TLS stop a valid stolen password from signing in, and what scope can the Nurse role read?",
    },
    practice: {
      prompt:
        "In Layer 2 (RBAC), why are SysAdmins granted OS patching and backup management privileges while explicitly denied read access to clinical note payloads?",
      choices: [
        "Least privilege limits each role to job duties, shrinking blast radius if an admin key leaks",
        "Operating systems forbid backup jobs from copying files unless SysAdmin read bits stay off",
        "Removing SysAdmin read rights converts TLS in-transit encryption into end-to-end encryption",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each defensive protection control to the specific residual exposure or threat boundary that still remains.",
      pairs: [
        ["Passkey / TOTP multi-factor authentication", "A legitimately signed-in user can still misuse their own permitted actions"],
        ["Least-privilege role-based access control", "Does not protect unencrypted network traffic from local eavesdropping"],
        ["TLS encryption in transit", "Compromising the web server or live database still exposes decrypted payloads"],
        ["End-to-end encryption (E2EE)", "Relay servers still observe routing metadata such as sender and timestamp"],
      ],
    },
    check: {
      prompt:
        "Contrast two theft scenarios involving a clinic laptop configured with full-disk encryption (at rest): (1) stolen powered off and locked, versus (2) snatched while unlocked and signed into the portal. How does data exposure differ?",
      choices: [
        "Data stays equally unreadable in both cases because disk encryption locks browser tabs every minute",
        "Powered off, disk encryption blocks reads; unlocked and logged in, files and sessions are exposed",
        "Powered off, disk keys sit readable on SSD chips; unlocked, TLS blocks all local file inspection",
      ],
      correct: 1,
    },
    reteach:
      "Evaluate any security architecture with a three-row exposure table: Entry (Authentication), Actions (Authorization), and Visibility (Encryption Scope). For every control proposed—MFA, RBAC, TLS, Disk Encryption, or E2EE—ask what an attacker still sees if they steal a password, hijack a logged-in laptop, sniff public Wi-Fi, or compromise the database server. Seeing the exact residual exposure of each layer reveals why defense-in-depth combines controls instead of trusting one buzzword.",
    transfer: {
      setting: "Peer homework tutoring chat",
      prompt:
        "A homework chat app markets \"bank-grade encryption,\" which its technical docs clarify as TLS to company servers plus disk encryption on database drives. Can a rogue employee with live database read access inspect student messages?",
      choices: [
        "No, because TLS keeps chats encrypted from the student's keyboard until deleted from the server",
        "No, because disk encryption demands each student's personal password before SQL queries execute",
        "Yes, because TLS ends at the server and live DB queries decrypt disk; only E2EE hides payloads",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "An engineering team must defend student counseling notes against three documented threats: (1) public Wi-Fi eavesdropping, (2) phished staff passwords, and (3) a compromised backup storage server. Which defense-in-depth plan addresses all three?",
      choices: [
        "Use TLS in transit, phishing-resistant MFA, least-privilege RBAC, and separate-key backup encryption",
        "Require 16-character passwords without MFA, rely solely on WPA2 Wi-Fi, and grant all staff full reads",
        "Store notes unencrypted on an internal HTTP server while renaming the SQL table to a random string",
      ],
      correct: 0,
      rubric: {
        what: "Comparing authentication, authorization, and encryption controls by tracing entry, allowed actions, and residual data exposure",
        notYet:
          "Assumes one control like TLS or disk encryption blocks all attack paths or overlooks residual metadata and authorized-session risks.",
        partly:
          "Identifies what individual security controls protect, needing one cue to trace residual exposure under server compromise or stolen sessions.",
        yes: "Compares authentication, RBAC least privilege, and encryption boundaries accurately and composes layered defenses against specific threats.",
      },
    },
  },
};

# Teacher Calibration Review Packets — Coding (Pixel)

> **Status**: `draft_pending_review` — 0 human educator decisions recorded. Synthetic learners and illustrative classroom tasks only (never attributed to real teachers or students).
> **Calibration Authority**: CSTA K-12 Computer Science Standards (Revised 2017) attested in repository skill graphs alongside explicit versioned crosswalk requirement to CSTA PK-12 Computer Science Standards (2026) pending CS curriculum-owner review (never silently relabeled as 2026); Grade 7 local progression proposal (`csta.2-ap-13.decomposition`, attested graph untouched); Grade 8 production scored-lesson alignment (`pixel.debug-boundary-error.v1`, `csta.2-AP-17`); Pre-K `aivo_local_precursor` guided by Minnesota Early Childhood Indicators of Progress (MN ECIPS) early-adoption revision (2028 full MN implementation; curriculum/observation guide only, not an assessment instrument).
> **Required Specialist Groups**: certified_computer_science_educator, early_childhood_specialist, special_education_accessibility_specialist, high_school_cs_and_ethics_reviewer

## Rubric Instructions (All 14 Grades)
Mark each of the 8 dimensions **`meets`**, **`revise`**, or **`outside my scope`**:
1. Target and course match · 2. Subject accuracy · 3. Realism of the task · 4. Adequacy of the model · 5. Response-specific feedback · 6. Independent demand · 7. Appropriate register and access · 8. Validity of the recorded claim.
For every **`revise`**, record `itemId`, `exactMismatch`, and `desiredTeachingMove`. Keep disagreements visible and re-verify against the new SHA-256 digest after edits.

---
## Pre-K — Carry the tablet gently (`aivo.coding.prek.handle-device-gently`)
- **Packet ID**: `review-packet.coding.prek` · **Packet Digest**: `cfd1060871bf8650…` · **Content Digest**: `ca1cb0010737b10e…`
- **Objective ID**: `u.coding.aivo.impacts-of-computing.prek.handle-device-gently` · **Descriptor**: Carry a shared tablet with two hands and put it back in its storage spot when done
- **Course / Offering**: `developmental_prek` (exact/band grade scope) · **Placement**: `aivo_local_precursor`
- **Synthetic Learner**: Toby (synthetic learner) — 4-year-old who loves tablet story apps, rushes during transitions, and responds warmly to picture routine strips.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.coding.01`
- **Illustrative Classroom Task**: At center cleanup, carry a bumper-cased tablet with two hands from the rug to its labeled shelf cradle.
- **Aivo Served Sequence**: Pixel models three gentle-carry steps with a foam prop, guides with a cardboard prop and cubby, observes independently during center cleanup with 4-state logging, and transfers to a shared audio player.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Places both hands on the bumper sides, walks steadily to the wooden shelf, and lays the tablet flat inside the marked slot. | Both hands stayed steady all the way to the shelf—the tablet is tucked in safe for our next story! | adult_observation: independent (observer=teacher, consent=verified, aivo_local_precursor, no numeric placement) |
| Realistic misconception | Grabs one edge with his right hand while waving his left hand at a friend. | Let's pause for one breath—our tablet feels much steadier when both hands hug the sides before we step. | adult_observation: prompted_reteach_offered (misconception=carries_one_handed_by_corner_or_drops_into_bin, not scored) |
| Assisted | Switches to a two-hand grip and walks to the shelf after the adult taps the two-hands icon card. | Nice check of our picture card! Both hands kept it steady right onto the shelf. | adult_observation: prompted (visual cue logged separately from independent) |
| Ambiguous | Sits back down on the listening mat to keep looking at the closed cover without picking it up. | Looks like you want a quiet minute on the mat—we can help put tools away another time. | adult_observation: not_observed (declined/unobserved turn never measured) |
| Access barrier | Tablet plus rubber bumper feels too heavy for steady bilateral lift while using a walker. | Let's set the tablet safely on your walker tray—you tell me 'ready' and 'shelf' to guide every step! | access_barrier_logged (walker-tray transport + learner-directed routine enabled) |

---
## K — Show one collection two ways (`csta.1a-da-06`)
- **Packet ID**: `review-packet.coding.k` · **Packet Digest**: `13af816f23fe9d43…` · **Content Digest**: `1a6fc94b70a19b25…`
- **Objective ID**: `u.coding.csta.1a-da-06` · **Descriptor**: Collect and present the same data in various visual formats
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Amina (synthetic learner) — 5-year-old who counts small collections reliably up to 6 and is practicing matching labels across tally marks and bar towers.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.coding.01`, `blind-pair.coding.02`
- **Illustrative Classroom Task**: Sort 5 apple tokens and 2 banana tokens, record them as tally marks, and build a matching block-tower chart.
- **Aivo Served Sequence**: Pixel models wooden cylinders in tallies and bars, traces a beetle dot-chart mismatch, checks independently on apple/banana charts, transfers to a 3-category horizontal weather chart, and checks retention on pet tallies.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Selects the 5-Apple/2-Banana tally card and the 5-Apple/2-Banana block tower, stating 'both have five apples and two bananas'. | Both charts agree on every label and count—5 apples and 2 bananas shown two different ways! | scored_independent_check: mastered_candidate (csta.1a-da-06) |
| Realistic misconception | Picks the tally card (5 Apple, 2 Banana) and the swapped block chart (2 Apple, 5 Banana). | Both charts use the numbers 5 and 2—now check the picture label underneath each tower! Which fruit should have the taller 5-block tower? | misconception_logged: swaps_category_labels_between_formats (routed to label-matching check) |
| Assisted | Fixes the block chart to 5 Apple and 2 Banana after Pixel highlights the fruit icon beneath each column. | Now the fruit icons match the tallies! Next time we will match two brand-new charts on your own. | guided_assisted: label_highlight_used (excluded from independent mastery) |
| Ambiguous | Taps only the tally card and pauses without choosing a second format. | Your tally card matches the basket! Now pick one stacked-block chart too so we show the same basket two ways. | ambiguous_clarification_requested (second format pending) |
| Access barrier | Has difficulty dragging small digital stickers onto narrow chart squares. | Let's switch to big tap-to-add buttons and keyboard arrow keys so one press adds each mark cleanly. | access_barrier_logged (keyboard/large-button chart builder enabled) |

---
## Grade 1 — Break a task into precise steps (`csta.depth.1.ap.11`)
- **Packet ID**: `review-packet.coding.1` · **Packet Digest**: `fc07234e8b1ac9cf…` · **Content Digest**: `a7f3b05c74a0271b…`
- **Objective ID**: `u.coding.csta.1a-ap-11` · **Descriptor**: Decompose the steps needed to solve a problem into a precise sequence of instructions
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `band_sequence_validated`
- **Synthetic Learner**: Jalen (synthetic learner) — 6-year-old who predicts final destinations quickly but sometimes omits the turn command before moving upward.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.coding.02`, `blind-pair.coding.03`
- **Illustrative Classroom Task**: Order arrow cards on a 4x4 grid to guide a toy robot around a blue block to a target token.
- **Aivo Served Sequence**: Pixel models a 4x4 snail-bot trace, guides debugging a swapped sailboat drawing sequence, checks independently on an obstacle-avoiding puppy bot path, transfers to birdhouse drawing instructions, and checks retention on a kitchen-bot bug.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Orders Turn Up, Move Forward 1, Turn Right, Move Forward 2 and traces A4 -> A3 -> B3 -> C3 aloud. | Clean trace! Turning up before stepping kept the puppy dry and landed right on the tennis ball at C3. | scored_independent_check: mastered_candidate (csta.depth.1.ap.11) |
| Realistic misconception | Selects Move Forward 2 -> Turn Up -> Move Forward 1. | Let's trace your very first command from A4: stepping right lands right inside square B4! What is sitting in B4, and which direction lets the puppy go around it first? | misconception_logged: ignores_obstacle_while_reaching_goal (routed to step-by-step grid trace) |
| Assisted | Reorders Turn Up first after Pixel animates the first step splashing into B4. | You spotted how turning first clears the puddle! Let's try a fresh grid path on your own next. | guided_assisted: trace_animation_hint_used (excluded from independent mastery) |
| Ambiguous | Says 'go up then over to the ball' without specifying how many squares to move. | Good direction—up, then right! Now tell the bot exact step counts: how many squares up, and how many squares right? | ambiguous_clarification_requested (exact step counts requested) |
| Access barrier | Cannot drag command tiles smoothly with a trackpad. | Use the Move Up and Move Down keyboard buttons—or tell me the step order aloud and I will place each tile exactly where you choose. | access_barrier_logged (keyboard reorder / spoken ordering enabled) |

---
## Grade 2 — Use passwords to protect information (`csta.depth.2.ni.04`)
- **Packet ID**: `review-packet.coding.2` · **Packet Digest**: `e118e484e7b48f3d…` · **Content Digest**: `d9ab2dda52c15c3b…`
- **Objective ID**: `u.coding.csta.1a-ni-04` · **Descriptor**: Explain what passwords are and why we use them, and use strong passwords to protect devices and information
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `band_sequence_validated`
- **Synthetic Learner**: Kira (synthetic learner) — 7-year-old who remembers simple rules quickly and wants to be generous with friends, sometimes thinking lending a password is kind.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.coding.03`, `blind-pair.coding.04`
- **Illustrative Classroom Task**: Use fictitious character sign-in cards to compare weak vs strong passwords and role-play a polite way to decline sharing a login.
- **Aivo Served Sequence**: Pixel contrasts Captain Sprout's weak vs strong fictitious cards, guides revising Otto's personal-clue password, checks independently on Nori's sketchbook scenario, transfers to an in-game pop-up prompt, and checks retention on a robotics journal.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Chooses `SilverAcorn!73` and writes 'I won't give my password, I can show you the comic when I get back.' | Strong choice and kind boundary! `SilverAcorn!73` avoids easy clues, and showing the comic directly keeps the account safe. | scored_independent_check: mastered_candidate (csta.depth.2.ni.04) |
| Realistic misconception | Chooses `SilverAcorn!73` for strength, then says 'I would tell my best friend the password just for a minute.' | You spotted the strongest password right away! Think about sharing the secret key: even a helpful friend might forget to sign out or tap delete by accident. How could Nori share the comic drawing without giving away the sign-in key? | misconception_logged: treats_password_sharing_as_polite_friendship (routed to safe-sharing alternatives) |
| Assisted | Revises to 'keep the password private and show the comic together later' after Pixel prompts for a way to share art without sharing login keys. | That keeps both the friendship and the sketchbook protected! Next time we'll test a fresh safety choice solo. | guided_assisted: sharing_boundary_prompt_used (excluded from independent mastery) |
| Ambiguous | Writes 'pick the long one and say no' without identifying which option or explaining why. | You're thinking about length and privacy—tap which of the three cards you chose and tell one reason why it protects Nori's account. | ambiguous_clarification_requested (specific choice and rationale requested) |
| Access barrier | Mixes up visually similar lowercase letters and digits (`1` vs `l`) when reading passwords. | Let's turn on high-contrast monospace display and read each character aloud so letters, numbers, and symbols look completely distinct. | access_barrier_logged (monospace + audio character read-aloud enabled) |

---
## Grade 3 — Improve a route without changing its goal (`csta.1b-ap-08.revision`)
- **Packet ID**: `review-packet.coding.3` · **Packet Digest**: `2110369a3b5cb487…` · **Content Digest**: `dfc70e980514dff3…`
- **Objective ID**: `u.coding.csta.1b-ap-08` · **Descriptor**: Compare and refine multiple algorithms for the same task and determine which is most appropriate
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Mateo (synthetic learner) — 8-year-old who enjoys shortening code puzzles and sometimes removes steps too aggressively without re-checking obstacles.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.coding.04`, `blind-pair.coding.05`
- **Illustrative Classroom Task**: Trace a 10-step robot program on a 5x5 grid with two blocked tiles and shorten it without changing the endpoint.
- **Aivo Served Sequence**: Pixel models trimming redundant reversals on a warehouse grid, guides comparing two garden routes around a fountain, checks independently on a museum map, transfers to library shelving algorithms, and checks retention on a lunar rover.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Submits `North 3 -> East 3`, noting 'East 1 + West 1 and North 1 + South 1 cancel out, and going North first avoids B5 and B4.' | Spot-on trace and refinement! Cutting those two canceling pairs dropped 10 moves to 6 while landing cleanly on D2. | scored_independent_check: mastered_candidate (csta.1b-ap-08.revision) |
| Realistic misconception | Submits `East 3 -> North 3`. | Six moves does land on D2 mathematically—now trace your very first step East from A5! Square B5 has a sculpture plinth blocking the way. Which direction lets the bot move safely first before turning East? | misconception_logged: optimizes_step_count_while_changing_goal_or_hitting_obstacle (routed to step trace) |
| Assisted | Revises to `North 3 -> East 3` after Pixel steps the bot onto blocked tile B5 during feedback. | Now you cleared both sculptures and kept all six moves tight! Let's run a fresh grid puzzle solo next. | guided_assisted: collision_trace_cue_used (excluded from independent mastery) |
| Ambiguous | Writes 'take out the useless turns so it's 6 steps' without giving the revised commands. | You spotted the exact target length (6 moves)! Write or assemble the exact directional moves in order so we can trace them to D2. | ambiguous_clarification_requested (explicit revised command sequence needed) |
| Access barrier | Finds dense grid coordinates A1-E5 visually crowded on a small screen. | Let's zoom the grid to high-contrast large tiles with clear row/column voice labels as you step with arrow keys. | access_barrier_logged (zoomed high-contrast grid + audio coordinate labels enabled) |

---
## Grade 4 — Create programs with loops and events (`csta.1b-ap-10`)
- **Packet ID**: `review-packet.coding.4` · **Packet Digest**: `5ffdb3ebb72319a5…` · **Content Digest**: `85c2116af80f476c…`
- **Objective ID**: `u.coding.csta.1b-ap-10` · **Descriptor**: Create programs that include sequences, events, loops, and conditionals
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `band_sequence_validated`
- **Synthetic Learner**: Nolan (synthetic learner) — 9-year-old who builds lively block animations and frequently puts end-of-level checks inside repeat loops.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.coding.05`, `blind-pair.coding.06`
- **Illustrative Classroom Task**: Build a keypress-triggered loop animation with a post-loop conditional message and trace what happens when the condition is false.
- **Aivo Served Sequence**: Pixel models a lantern-flash event/loop/conditional script, guides fixing a repeated frog-pond chime, checks independently on a night-sky show, transfers to a collision-triggered rocket refuel trace, and checks retention on a smart doorbell.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Assembles `when [F] pressed` -> `repeat 4 times: draw rising star` -> `if night_mode == true: display 'Show Complete!'` and predicts '4 stars draw, no banner when night_mode is false.' | Spot-on structure and trace! Keeping the `if` block below the repeat loop guarantees all 4 stars rise first and the banner checks once at the end. | scored_independent_check: mastered_candidate (csta.1b-ap-10) |
| Realistic misconception | Places `if night_mode == true: display 'Show Complete!'` inside `repeat 4 times`. | Let's trace loop pass 1, pass 2, pass 3, and pass 4 with `night_mode = true`! Since the banner check sits inside the repeat loop, how many times will `'Show Complete!'` pop up? Where can we move that block so it checks just once? | misconception_logged: confuses_inside_vs_outside_loop_scope (routed to unrolled loop trace) |
| Assisted | Moves the `if` block out below the loop after tracing all four passes. | Now it shows `'Show Complete!'` exactly once after all four stars! We will test a fresh event-and-loop script solo next. | guided_assisted: unrolled_trace_cue_used (excluded from independent mastery) |
| Ambiguous | Builds the correct blocks but leaves the `night_mode == false` prediction blank. | Your block order matches every rule! Now trace what appears on screen if `F` is pressed while `night_mode` is `false`. | ambiguous_clarification_requested (prediction for false branch requested) |
| Access barrier | Dragging nested scratch-style blocks triggers unintended snapping with fine-motor tremor. | Let's switch to keyboard line-order mode where Tab indents a line inside the loop and Shift+Tab moves it outside cleanly. | access_barrier_logged (keyboard structured indentation editor enabled) |

---
## Grade 5 — Decompose a problem into smaller parts (`csta.1b-ap-11`)
- **Packet ID**: `review-packet.coding.5` · **Packet Digest**: `9d0ac79209f31f73…` · **Content Digest**: `22b98fcd0154cb22…`
- **Objective ID**: `u.coding.csta.1b-ap-11` · **Descriptor**: Decompose problems into smaller, manageable subproblems to facilitate program development
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `band_sequence_validated`
- **Synthetic Learner**: Chloe (synthetic learner) — 10-year-old who designs creative scratch games and initially lists artwork sprites instead of functional subsystems.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.coding.06`, `blind-pair.coding.07`
- **Illustrative Classroom Task**: Break a virtual pet game into four testable subsystems before coding and locate which subsystem causes a feeding bug.
- **Aivo Served Sequence**: Pixel models decomposing Coin-Catcher, guides fixing a vague Quiz Flashcard plan, scores an independent Digital Pet Care decomposition + fault isolation, transfers to a Reading-Minutes Tracker, and checks retention on a Beat Sequencer.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Lists 1. Hunger Timer, 2. Feeding Action, 3. Mood Display, 4. Reset; writes test 'set hunger to 90 and confirm grumpy face'; isolates lettuce bug to Feeding Action. | Clean four-part blueprint! Every subsystem has one clear job, your unit test isolates Mood Display, and you traced the inverted lettuce behavior straight to Feeding Action. | rubric_artifact_or_model: level_2_independent (csta.1b-ap-11) |
| Realistic misconception | Splits into 'Draw Turtle', 'Draw Lettuce', 'Draw Bar', 'Run Game', and blames Mood Display for the lettuce bug. | You mapped every picture on screen cleanly! Look at your fourth box ('Run Game'): timer ticks, feeding clicks, mood swaps, and resets are all packed inside one box. Let's split 'Run Game' by what each action changes—and notice that the turtle's face matched the higher hunger number accurately, so which action changed the hunger number in the unexpected direction? | misconception_logged: splits_by_surface_cosmetics_instead_of_functional_subproblems (routed to action-based splitting) |
| Assisted | Re-organizes into Timer, Feeding, Mood, and Reset after Pixel lists user-event action prompts. | Now each interactive job has its own testable box! Let's decompose a fresh app solo next. | guided_assisted: event_action_scaffold_used (excluded from independent mastery) |
| Ambiguous | Lists 4 accurate subsystem names ('Timer, Feed, Mood, Reset') without writing the isolated test or bug location. | Those four subsystem names divide the simulator cleanly! Complete the last two pieces: write one test for a single subsystem, and name which subsystem holds the lettuce bug. | ambiguous_clarification_requested (unit test and fault isolation pending) |
| Access barrier | Gets fatigued typing four multi-sentence subsystem descriptions. | Speak your four parts aloud into dictation mode or use our concise 3-field quick-cards (Name, Input/Trigger, Job). | access_barrier_logged (dictation + concise structured outline enabled) |

---
## Grade 6 — Connect a sensor reading to another component (`csta.2-cs-02`)
- **Packet ID**: `review-packet.coding.6` · **Packet Digest**: `c52bffcfa0ddfb7b…` · **Content Digest**: `baeecd9a6d76cde2…`
- **Objective ID**: `u.coding.csta.2-cs-02` · **Descriptor**: Design projects that combine hardware and software components to collect and exchange data
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Tariq (synthetic learner) — 11-year-old who enjoys robotics circuits and sometimes flips `<` and `>` when sensors report smaller numbers for urgent conditions.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.coding.07`, `blind-pair.coding.08`
- **Illustrative Classroom Task**: Trace an ultrasonic rover brake script with inverted polarity, fix the condition for `<= 30 cm`, and verify across three distances.
- **Aivo Served Sequence**: Pixel models a dusk porch-lamp lux pipeline, guides repairing an inverted soil-moisture pump rule, checks independently on an ultrasonic rover brake/LED pair, transfers to a 3-zone library sound monitor, and checks retention on a solar roof vent.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Traces `18 -> OFF, 85 -> ON`, edits to `if distance_cm <= 30`, and verifies `18 -> ON, 30 -> ON, 85 -> OFF`. | Exact trace and clean fix! Using `<= 30` matches the close-means-small distance scale and keeps both brake and warning LED active right at 30 cm. | scored_independent_check: mastered_candidate (csta.2-cs-02) |
| Realistic misconception | Edits the condition to `if distance_cm < 30` and reports `30 -> ON`. | Your polarity flip protects the rover at 18 cm and keeps it moving at 85 cm! Now evaluate `30 < 30` carefully: is 30 strictly smaller than 30? Which comparison symbol includes 30 cm in the braking zone? | misconception_logged: omits_exact_threshold_equality (routed to threshold trace at 30) |
| Assisted | Updates `< 30` to `<= 30` after Pixel prompts to evaluate `30 < 30`. | Now `30 <= 30` evaluates to true so the brake engages right on the mark! Let's run a fresh sensor-actuator rule solo next. | guided_assisted: boundary_evaluation_hint_used (excluded from independent mastery) |
| Ambiguous | Writes `distance_cm <= 30` accurately without predicting what the original buggy code did at 18 and 85. | Your repaired condition is spot-on! Show the first half too: what did the original `>` code actually do at `18 cm` and `85 cm`? | ambiguous_clarification_requested (original buggy trace requested) |
| Access barrier | Has difficulty reading low-contrast schematic wires connecting sensor pins to outputs. | Let's view the structured Input -> Rule -> Output text table with high-contrast labels and audio read-aloud. | access_barrier_logged (structured text pipeline + high-contrast schematic enabled) |

---
## Grade 7 — Divide a program by responsibility (`csta.2-ap-13.decomposition`)
- **Packet ID**: `review-packet.coding.7` · **Packet Digest**: `54e742c9e1c2ed55…` · **Content Digest**: `574432bf5554b3ee…`
- **Objective ID**: `u.coding.csta.2-ap-13` · **Descriptor**: Decompose problems and subproblems into parts to facilitate program design, implementation, and review
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `local_progression_proposed`
- **Synthetic Learner**: Dev (synthetic learner) — 12-year-old who writes working single-block scripts and is learning to separate data-returning calculation helpers from display printing.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.coding.08`, `blind-pair.coding.09`
- **Illustrative Classroom Task**: Refactor a trail-counter script into Input, Transformation, and Display functions, trace `raw_breaks = 104`, and show which function changes when swapping sensors.
- **Aivo Served Sequence**: Pixel models refactoring a weather display, guides splitting a bus-arrival kiosk, scores an independent park trail-counter decomposition, transfers to adding an audio display on a greenhouse monitor, and checks retention on a bike computer.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Defines `read_beam_breaks() -> raw_breaks`, `calc_visitors(raw_breaks) -> {count: raw_breaks // 2, busy: count >= 50}`, and `show_sign(count, busy)`; traces `104 -> 52, Busy`; notes only sensor/scaling step changes for thermal camera while `show_sign` stays identical. | Textbook separation of concerns! Returning structured count and busy state keeps `show_sign` completely shielded when the hardware sensor upgrades. | rubric_artifact_or_model: level_2_independent (csta.2-ap-13.decomposition; proposed_g7_local_sequence) |
| Realistic misconception | Writes one `count_and_print(raw_breaks)` function that both divides by 2 and prints `'Visitors Today: 52'`, then says Display must change for the thermal camera. | Your math (`104 // 2 = 52`) is exact! Notice why changing the sensor forced you to touch the sign-printing line: the division and the `print` live inside the same function. If `calc_visitors` only RETURNS `52` and a separate `show_sign(count)` prints it, does `show_sign` care whether `52` came from a beam or a thermal camera? | misconception_logged: splits_sequentially_by_line_count_instead_of_responsibility (routed to return-contract separation) |
| Assisted | Splits `calc_visitors` and `show_sign` cleanly after Pixel supplies the `Receives / Does / Returns` contract table. | Now `show_sign` stays totally untouched when the sensor changes! Next we'll split a fresh multi-display problem solo. | guided_assisted: interface_contract_scaffold_used (excluded from independent mastery) |
| Ambiguous | Names three functions accurately (`read`, `convert`, `display`) but omits the `raw_breaks = 104` trace and sensor-swap explanation. | Your three responsibility buckets are well chosen! Finish the check by tracing `raw_breaks = 104` through each function and explaining which single function updates for the thermal camera. | ambiguous_clarification_requested (trace and change-localization pending) |
| Access barrier | Finds dense monospace code indentations hard to parse visually. | Let's view the three functions as high-contrast labeled flow cards with spoken parameter announcements as you tab through each stage. | access_barrier_logged (flow-card view + audio parameter read-aloud enabled) |

---
## Grade 8 — Test and debug programs systematically (`csta.2-ap-17`)
- **Packet ID**: `review-packet.coding.8` · **Packet Digest**: `4ab9687c9621e3d7…` · **Content Digest**: `e2b491f30b9040b3…`
- **Objective ID**: `u.coding.csta.2-ap-17` · **Descriptor**: Systematically test and refine programs using a range of test cases
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `band_sequence_validated`
- **Synthetic Learner**: Jordan (synthetic learner) — 13-year-old who writes conditionals fluently yet typically runs one middle test value and stops unless guided to build boundary tables.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.coding.09`, `blind-pair.coding.10`
- **Illustrative Classroom Task**: Build an ordinary-and-boundary trace table for a museum age-tier conditional (`age < 12`), isolate the boundary slip at `12`, repair to `age <= 12`, and re-run all three cases.
- **Aivo Served Sequence**: Aligned with `pixel.debug-boundary-error.v1`: models library fines (`days < 7`), guides courier contrasting pair (`weight = 5, 6`), checks independently on museum youth ages (`age <= 12`) with battery reserve recheck, transfers to smart-fan `temp >= 26`, and checks retention on freight lift `load <= 400`.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Selects `Change age < 12 to age <= 12 and re-run ages 9, 12, and 13`, confirming '9 stays youth, 12 becomes youth, and 13 stays adult.' | Clean repair and full regression check! Updating the operator to `<=` fixes age 12 while keeping both neighbors exact. | scored_independent_check: mastered_candidate (csta.2-ap-17; pixel.debug-boundary-error.v1) |
| Realistic misconception | Chooses `Change age < 12 to age > 12`. | Let's trace `age = 9` and `age = 13` through `age > 12`: `9 > 12` is false (adult!) and `13 > 12` is true (youth!)—and `12 > 12` is STILL false! Keep the `<` direction aimed at younger ages, and add equality so `12` sits inside the youth border. | misconception_logged: swapped_comparison_direction (routed to number-line reteach + db-recheck-battery) |
| Assisted | Repairs to `age <= 12` after viewing the number-line open-vs-closed border visual (`db-guided~reteach-model`). | You used the border visual to spot `<=`! Now let's verify independent mastery on a fresh tablet battery-warning rule. | guided_assisted: reteach_visual_used (routed to reserve form db-recheck-battery for independent credit) |
| Ambiguous | Writes 'fix line 1 so 12 gets youth' without specifying the exact operator or regression re-run. | You pinned down the exact responsible line! Write the exact updated boolean condition and list which ages you will re-run to confirm the fix. | ambiguous_clarification_requested (exact condition + regression set requested) |
| Access barrier | Screen reader reads `<=` rapidly as 'less equal' without distinguishing it clearly from `<`. | Switching operator speech mode to full phrases ('strictly less than' vs 'less than or equal to') with keyboard-navigable trace rows. | access_barrier_logged (verbose operator speech + structured table headers enabled) |

---
## Grade 9 — Reuse an algorithm in a different field (`csta.3a-ic-26`)
- **Packet ID**: `review-packet.coding.9` · **Packet Digest**: `281bae5426cf57ac…` · **Content Digest**: `705c4c64ffcad197…`
- **Objective ID**: `u.coding.csta.3a-ic-26` · **Descriptor**: Demonstrate ways a given algorithm applies to problems across disciplines
- **Course / Offering**: `elective` (Exploring Computer Science / Computer Science Principles) · **Placement**: `elective_course_scoped`
- **Synthetic Learner**: Elena (synthetic learner) — 14-year-old enrolled in Exploring CS who quickly sees cross-disciplinary analogies and is practicing checking edge-weight preconditions.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.coding.10`, `blind-pair.coding.11`
- **Illustrative Classroom Task**: Adapt social-network BFS to an island drone delivery graph, test it against unequal flight battery weights, and explain which precondition broke.
- **Aivo Served Sequence**: Pixel models binary search on sorted vs unsorted ISBNs, guides adapting it to chronological build bisection, scores an independent BFS-to-drone weighted-graph audit, transfers priority queues to veterinary intake, and checks retention on exact hashing vs leaf measurements.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Maps clinics to vertices and routes to edges; notes BFS validly picks the 2-hop route when hops cost the same, yet under unequal minutes picks `18+19=37 min` instead of `7+8+7=22 min` because BFS assumes equal edge costs. | Rigorous cross-domain analysis! You proved both why the abstract graph model transfers cleanly for equal hops AND exactly which uniform-cost invariant breaks under unequal battery times. | rubric_artifact_or_model: level_2_independent (csta.3a-ic-26; elective_course_scoped) |
| Realistic misconception | Writes 'BFS still finds the 22-minute path because it visits every clinic level by level.' | BFS DOES explore level by level—trace level 2! At level 2 (2 hops), BFS reaches Harbor Clinic via Reef (`18 + 19 = 37 min`) and stops BEFORE ever reaching Harbor at level 3 (`7 + 8 + 7 = 22 min`). What assumption about each hop's cost did BFS rely on? | misconception_logged: transfers_algorithm_by_surface_analogy_ignoring_preconditions (routed to level-by-level weight trace) |
| Assisted | Identifies the uniform-edge-weight precondition after tracing level 2 vs level 3 stopping order. | That level-by-level trace exposed the hidden assumption cleanly! Next we'll audit a fresh cross-field algorithm solo. | guided_assisted: level_trace_scaffold_used (excluded from independent mastery) |
| Ambiguous | Says '37 is bigger than 22 so use a different algorithm' without mapping clinics/flights to BFS or naming the precondition. | You spotted the exact cost gap (37 min vs 22 min)! Spell out both pieces: what makes BFS valid for fewest stops, and what assumption changes when legs have different battery minutes? | ambiguous_clarification_requested (mapping and precondition explanation requested) |
| Access barrier | Overlapping edge weights on the island map diagram are hard to distinguish visually. | Opening the structured adjacency list table showing each leg (`Main -> Reef: 18 min`, `Reef -> Harbor: 19 min`, etc.) with high-contrast labels. | access_barrier_logged (adjacency-list text representation enabled) |

---
## Grade 10 — Decompose into modular software components (`csta.3a-ap-17`)
- **Packet ID**: `review-packet.coding.10` · **Packet Digest**: `a7890d85cb66d0e3…` · **Content Digest**: `0b0d396faf9d25d1…`
- **Objective ID**: `u.coding.csta.3a-ap-17` · **Descriptor**: Decompose problems into smaller components through systematic analysis using constructs such as procedures, modules, and/or objects
- **Course / Offering**: `elective` (Computer Science Principles / Introduction to Software Design) · **Placement**: `elective_course_scoped`
- **Synthetic Learner**: Marcus (synthetic learner) — 15-year-old enrolled in CS Principles who writes working end-to-end scripts and is learning to avoid global state and untestable side effects.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.coding.11`, `blind-pair.coding.12`
- **Illustrative Classroom Task**: Refactor a monolithic `book_room` procedure into modular components with injected store/notifier interfaces and two automated boundary tests.
- **Aivo Served Sequence**: Pixel models separating club validation from storage, guides refactoring a cafeteria checkout bug, scores an independent library-room booking modular refactor, transfers to a CSV/JSON creek-monitoring adapter pipeline, and checks retention on invoice totals vs PDF layout.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Separates `validate_slot`, `has_conflict(slot, existing)`, `BookingStore.save`, and `Notifier.send`; tests `10..12` vs `10..11` asserting conflict=true, store unchanged, notifier count=0; notes only `Notifier` changes for SMS. | Clean modular architecture! Injecting the store and notifier let your unit tests prove zero side effects on overlap conflicts and isolated SMS updates to a single component. | rubric_artifact_or_model: level_2_independent (csta.3a-ap-17; elective_course_scoped) |
| Realistic misconception | Wraps the entire 60-line function inside `class RoomBooker` without separating conflict checking, storage, or email sending. | Putting the code in a class gave it a tidy container—yet try running a test on `10..11` overlap right now: calling that single method still mutates global `BOOKINGS` and fires an email! Which pure helper can we pull out so overlap math runs with zero storage or email side effects? | misconception_logged: wraps_monolith_in_class_without_decomposition (routed to pure-vs-side-effect split) |
| Assisted | Extracts `has_conflict(slot, existing)` and an injected `Notifier` after tagging pure vs side-effect lines. | Now overlap logic is pure and testable without touching email! Next we'll refactor an unfamiliar feature solo. | guided_assisted: pure_side_effect_tagging_used (excluded from independent mastery) |
| Ambiguous | Splits cleanly into 3 modules and names SMS isolation accurately, but writes 'test an overlap' without specific times or assertions. | Your module boundaries are crisp! Make both boundary tests concrete: give exact start/end hours and the exact values you assert on the conflict result, booking list, and notifier. | ambiguous_clarification_requested (concrete boundary test assertions needed) |
| Access barrier | Typing full multi-function pseudocode causes hand fatigue. | Use the concise interface-card builder (Name, Parameters -> Return, Side Effects) and dictate your two boundary test assertions. | access_barrier_logged (interface-card builder + voice dictation enabled) |

---
## Grade 11 — Compare data structures for a problem (`csta.3b-ap-12`)
- **Packet ID**: `review-packet.coding.11` · **Packet Digest**: `81664509c77e4137…` · **Content Digest**: `e4eba5d696ec795e…`
- **Objective ID**: `u.coding.csta.3b-ap-12` · **Descriptor**: Compare and contrast fundamental data structures and their uses
- **Course / Offering**: `elective` (Computer Science II / AP Computer Science A / Data Structures) · **Placement**: `elective_course_scoped`
- **Synthetic Learner**: Sofia (synthetic learner) — 16-year-old enrolled in CS II who knows hash maps are fast for key lookups and is learning to analyze ordered-query trade-offs explicitly.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.coding.12`, `blind-pair.coding.13`
- **Illustrative Classroom Task**: Recommend and justify fundamental data structures for a 50,000-bike live dock lookup, unique daily rider counter, and reverse-order admin undo, including one limitation under a new query.
- **Aivo Served Sequence**: Pixel contrasts list vs hash dictionary on grocery barcodes, guides replacing a starving print-server Stack with a FIFO Queue, scores an independent bike-share data-structure design, transfers to exact vs prefix word lookups, and checks retention on browser Back history vs DNS cache.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Chooses Hash Map for Feature A (O(1) ~1 step vs up to 50,000 linear comparisons in an unsorted list), Set for B(i) unique riders, Stack for B(ii) undo; notes a sorted battery listing breaks O(1) hash lookup and needs sorting or a min-heap. | Rigorous workload analysis! Every structure fits its exact access semantics, your 50,000-bike comparison is concrete, and you pinpointed why hash bucketing trades away battery-level order. | rubric_artifact_or_model: level_2_independent (csta.3b-ap-12; elective_course_scoped) |
| Realistic misconception | Picks Hash Map for Feature A, Set for B(i), Stack for B(ii), then writes 'Hash Map also finds the lowest battery bike in O(1) because maps are always O(1).' | All three structure picks fit Features A and B cleanly! Now check that battery query: the Hash Map is keyed by `bike_id`, NOT by battery level—so the bikes with 2% battery sit scattered across random buckets. How many entries must you check to guarantee you found the lowest battery? | misconception_logged: treats_hash_map_or_array_as_universal_best_structure (routed to bucket-ordering trace) |
| Assisted | Revises trade-off to note scanning all 50,000 entries or keeping a separate min-heap after Pixel traces scattered hash buckets. | That bucket trace nailed why indexing by `bike_id` doesn't sort by battery! Next we'll defend data structures on a fresh workload solo. | guided_assisted: hash_bucket_trace_used (excluded from independent mastery) |
| Ambiguous | Writes 'Feature A: Dictionary because it is faster; B(i): Set; B(ii): Stack' with no operation-count contrast or trade-off. | Your three structure choices match every workload! Strengthen the justification with concrete numbers for 50,000 bikes (dictionary vs unsorted list) and name one query where the dictionary loses its advantage. | ambiguous_clarification_requested (quantitative contrast and trade-off needed) |
| Access barrier | Screen reader reads `O(n log n)` awkwardly as 'oh en log en' without clear pacing. | Switching complexity notation to plain-language quantitative steps ('~1 lookup step' vs 'up to 50,000 sequential checks') with keyboard-accessible tables. | access_barrier_logged (plain-language operation-count presentation enabled) |

---
## Grade 12 — Evaluate computing ethics and policy (`csta.3b-ic-25`)
- **Packet ID**: `review-packet.coding.12` · **Packet Digest**: `ce5e9fa2777912bb…` · **Content Digest**: `1973590823582adc…`
- **Objective ID**: `u.coding.csta.3b-ic-25` · **Descriptor**: Evaluate computational artifacts to maximize beneficial effects and minimize harmful effects on society
- **Course / Offering**: `elective` (Senior Computer Science Seminar / AP Computer Science Principles / Computing & Society) · **Placement**: `elective_course_scoped`
- **Synthetic Learner**: Nadia (synthetic learner) — 17-year-old enrolled in Senior CS Seminar who argues persuasively about fairness and is practicing linking ethical critiques directly to algorithmic objective functions and concrete trade-offs.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.coding.13`
- **Illustrative Classroom Task**: Audit a city transit route-optimization simulation across three stakeholder groups, isolate the flawed objective function, and defend paired technical and policy revisions with trade-offs.
- **Aivo Served Sequence**: Pixel models biometric vs badge attendance policies, guides auditing a biased essay-flagging pilot, scores an independent transit-optimization policy memo, transfers to a library ebook recommendation & privacy brief, and checks retention on a park-repair triage app.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Analyzes downtown commuters, night-shift workers, and transit planners; pinpoints `total_paid_rides / operating_dollar` as omitting transit-dependency; proposes a hard late-night minimum-headway constraint plus public neighborhood equity audits before schedule cuts, noting lower cost savings (`~$0.8M` vs `$1.4M`) as the explicit trade-off. | Compelling socio-technical defense! You connected the human harm directly to the single-metric objective function and balanced an algorithmic constraint with public accountability while stating the budget trade-off honestly. | rubric_artifact_or_model: level_2_independent (csta.3b-ic-25; elective_course_scoped) |
| Realistic misconception | Argues 'the system works well because saving $1.4M and cutting average wait time by 3 minutes helps the majority of riders.' | That `$1.4M` budget saving and faster downtown average are real benefits—now examine who absorbed the cost! A `60%` cut in 10 PM–2 AM routes falls entirely on night-shift hospital and grocery staff who cannot drive. How could the agency keep part of the daytime optimization WHILE adding a constraint protecting essential late-night access? | misconception_logged: evaluates_only_aggregate_efficiency_ignoring_distributional_harm (routed to stakeholder impact matrix) |
| Assisted | Adds a minimum late-night route floor and pre-cut public hearing after completing the 4-quadrant Socio-Technical Impact Canvas. | Now your revision balances efficiency with essential community access! Next we will evaluate a fresh public-interest system solo. | guided_assisted: impact_canvas_scaffold_used (excluded from independent mastery) |
| Ambiguous | Writes a strong critique of stranding night-shift workers and suggests 'fix the code so buses still run at night' without naming the objective function, policy governance rule, or trade-off. | Your stakeholder critique is right on target! Sharpen it into an engineering + policy recommendation: which exact formula in the model caused the cut, what governance safeguard keeps future updates accountable, and what trade-off results? | ambiguous_clarification_requested (objective-function root cause, policy rule, and trade-off pending) |
| Access barrier | Long multi-paragraph policy briefs cause reading overload and slow composition. | Let's read the brief as a concise 4-row data summary with audio narration, and capture your policy defense via the 4-box organizer or voice memo. | access_barrier_logged (structured brief summary + audio narration + voice memo enabled) |


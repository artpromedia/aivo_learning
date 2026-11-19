# Teacher Calibration Review Packets — Mathematics (Nova)

> **Status**: `draft_pending_review` — 0 human educator decisions recorded. Synthetic learners and illustrative classroom tasks only (never attributed to real teachers or students).
> **Calibration Authority**: CCSS-M (2010) K-8 and High School standards; Minnesota Early Childhood Indicators of Progress (ECIPS) early-adoption revision (full MN implementation 2028; curriculum/observation guide only, not an assessment instrument); CCSS Mathematics Appendix A (Traditional and Integrated HS pathways; official portal retrieval blocked by HTTP 511 anti-bot gate, recorded honestly without bypass); AIVO K-12 Universe 0.1.0-proposed elective Calculus and AP Statistics objectives.
> **Required Specialist Groups**: certified_mathematics_teacher, early_childhood_specialist, special_education_accessibility_specialist, high_school_calculus_statistics_educator

## Rubric Instructions (All 14 Grades)
Mark each of the 8 dimensions **`meets`**, **`revise`**, or **`outside my scope`**:
1. Target and course match · 2. Subject accuracy · 3. Realism of the task · 4. Adequacy of the model · 5. Response-specific feedback · 6. Independent demand · 7. Appropriate register and access · 8. Validity of the recorded claim.
For every **`revise`**, record `itemId`, `exactMismatch`, and `desiredTeachingMove`. Keep disagreements visible and re-verify against the new SHA-256 digest after edits.

---
## Pre-K — Find the heavier one (`aivo.math.prek.pick-heavier-object`)
- **Packet ID**: `review-packet.math.prek` · **Packet Digest**: `40308ed8ed06f739…` · **Content Digest**: `953975a04fecfe31…`
- **Objective ID**: `u.math.aivo.measurement-data.prek.pick-heavier-object` · **Descriptor**: Pick the heavier of two objects after holding one in each hand
- **Course / Offering**: `developmental_prek` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Milo (synthetic learner) — 4-year-old who enjoys tactile play, communicates with single words and a 4-button AAC board, and occasionally chooses the largest bright toy first.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.math.01`
- **Illustrative Classroom Task**: During sensory center play, compare a large empty container and a small weighted pouch on palms and a pan balance.
- **Aivo Served Sequence**: Short adult-guided play invitation modeling a big empty container vs small dense object, followed by a fresh unprompted pair and a routine bottle comparison with 4-state logging.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Lifts both the empty jug and the beanbag, smiles, and presses the beanbag into the adult's palm. | You tested both and found the heavier beanbag! Want to help carry it to the basket? | adult_observation: independent (observer=teacher, consent=verified, no numeric placement) |
| Realistic misconception | Immediately grabs the large empty jug without touching the beanbag. | That big jug caught your eye! Let's rest the jug in one balance bucket and the beanbag in the other to watch what happens. | adult_observation: prompted_reteach_offered (misconception=equates_visual_size_with_weight, not scored) |
| Assisted | Holds the beanbag after the adult lifts both slowly and says 'feel this one dip down'. | Nice feeling how that beanbag dips low! Next time we can test two new toys together. | adult_observation: prompted (adult modeling cue logged separately from independent) |
| Ambiguous | Taps the empty jug like a drum and giggles without lifting the beanbag. | What a fun drum sound! We can play our lifting game another time whenever you feel ready. | adult_observation: not_observed (unobserved play never measured) |
| Access barrier | Pulls hand back when handed a cold smooth object due to tactile sensitivity. | We don't have to hold it in our hands—let's drop both into the balance buckets and look at which bucket goes down. | access_barrier_logged (sensory modality adapted to pan balance; turn not counted as missed) |

---
## K — The next number means one more (`ccss.math.k.cc.b.4c`)
- **Packet ID**: `review-packet.math.k` · **Packet Digest**: `9c11182f80707225…` · **Content Digest**: `5d8a008764985548…`
- **Objective ID**: `u.math.ccss.k-cc-b-4c` · **Descriptor**: Show that each next number name means a quantity that is one larger.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Zara (synthetic learner) — 5-year-old who counts objects reliably up to 10 but tends to recount from 1 whenever an item is added.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.math.01`, `blind-pair.math.02`
- **Illustrative Classroom Task**: Place 7 blocks under a cup, tell the child 7 are inside, slide 1 more under, and ask how many are under the cup now.
- **Aivo Served Sequence**: Nova models +1 with ladybugs, practices on a ten-frame with stars, checks independently on train cars, transfers to hidden acorns in a pouch, and schedules a delayed book-stack check.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Taps 8 right away and says 'seven, then eight!' | Right on! One more than 7 brings you straight to 8. | scored_independent_check: mastered_candidate (ccss.math.k.cc.b.4c) |
| Realistic misconception | Taps 7. | We had 7 cars before the red caboose hooked on. Slide one step forward from 7 on our number path—what number comes right after 7? | misconception_logged: repeats_starting_count (routed to number-path step) |
| Assisted | Taps 8 after hearing the hint 'say the number right after 7'. | Yes, 8 comes right after 7! Let's try a fresh puzzle on your own next. | guided_assisted: hint_used (excluded from independent mastery credit) |
| Ambiguous | Points back and forth between 8 and 9 while whispering. | I see you looking closely at 8 and 9. Start at 7 and take just one hop—tap the single number you land on. | ambiguous_clarification_requested (no score recorded yet) |
| Access barrier | Cannot hear the spoken story because classroom noise is loud and has not learned to read all words yet. | Let's replay the audio clearly with big picture captions showing 7 cars plus 1 caboose. | access_barrier_logged (audio replay + visual numeral tags activated) |

---
## Grade 1 — Understand place value (tens and ones) (`ccss.math.1.nbt.b.2`)
- **Packet ID**: `review-packet.math.1` · **Packet Digest**: `54e6a9d50d14800f…` · **Content Digest**: `328ea2d8b9066d51…`
- **Objective ID**: `u.math.ccss.1-nbt-b-2a` · **Descriptor**: Show that ten ones can be bundled into one unit called a ten.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Devon (synthetic learner) — 6-year-old who counts fluently to 50 by ones and is learning that a 10-rod represents ten ones rather than one item.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.math.02`, `blind-pair.math.03`
- **Illustrative Classroom Task**: Build 36 with base-ten rods and unit cubes, then explain what the 3 and the 6 each tell you.
- **Aivo Served Sequence**: Nova bundles cinnamon sticks to build 14, guides 25 with snap towers, checks 36 with muffin boxes, transfers regrouping 2 tens + 12 ones = 32 marbles, and retains with 47 pencils.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Enters 36 and says 'ten, twenty, thirty, then six more makes thirty-six.' | Awesome! Three full tens make 30, and 6 ones make 36. | scored_independent_check: mastered_candidate (ccss.math.1.nbt.b.2) |
| Realistic misconception | Enters 9. | You counted 3 boxes plus 6 single muffins to get 9 pieces. Peek inside each box—there are 10 muffins packed in every box! Count the three boxes by tens: 10, 20, 30, then add the 6 singles. | misconception_logged: treats_tens_digit_as_ones (routed to break-apart ten-rod visual) |
| Assisted | Enters 36 after breaking open the first box to verify 10 muffins inside. | Great checking inside the box! Now you saw why three boxes make 30 and six more make 36. | guided_assisted: visual_unpack_scaffold_used (not counted as independent mastery) |
| Ambiguous | Types '3 6' with a space and pauses. | I see a 3 and a 6. Say or pick the number name that matches 3 tens and 6 ones: is it 9, 36, or 63? | ambiguous_clarification_requested (awaiting disambiguation) |
| Access barrier | Struggles to drag small individual cubes on a touch screen. | Let's switch to big tap buttons: tap '+10 box' or '+1 muffin' instead of dragging. | access_barrier_logged (input switched from drag to tap/keyboard buttons) |

---
## Grade 2 — Fluently add and subtract within 20 (`ccss.math.2.oa.b.2`)
- **Packet ID**: `review-packet.math.2` · **Packet Digest**: `86d4a7f146289dc8…` · **Content Digest**: `2b507ac68823ed57…`
- **Objective ID**: `u.math.ccss.2-oa-b-2` · **Descriptor**: Add and subtract within 20 mentally with ease, knowing all sums of two one-digit numbers from memory by the end of the year.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Toby (synthetic learner) — 7-year-old who knows sums to 10 quickly but freezes under timed flashcards and occasionally subtracts smaller-from-larger digits (14 - 6 = 12).
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.math.03`, `blind-pair.math.04`
- **Illustrative Classroom Task**: Solve 7 + 9 and 14 - 6 on a whiteboard and explain how you bridged through 10.
- **Aivo Served Sequence**: Nova models make-ten with 8 + 5 on a double ten-frame, guides 15 - 7 on a number line, independently checks 7 + 9 and 14 - 6 (untimed), transfers to a missing-addend album page, and revisits with a two-step scoreboard.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Types 16 ('I gave 1 from 7 to 9 to make 10 + 6') and 8 ('14 - 4 = 10, then 10 - 2 = 8'). | Both answers and strategies are super clear—making 10 made both facts smooth! | scored_independent_check: mastered_candidate (ccss.math.2.oa.b.2, strategy=make_ten) |
| Realistic misconception | Answers 16 for 7 + 9, but types 12 for 14 - 6. | Nice work on 7 + 9 = 16! For 14 - 6, notice 12 is only 2 away from 14. Let's hop back 4 from 14 to land on 10—how many of the 6 are left to take away from 10? | misconception_logged: subtracts_smaller_digit_from_larger (routed to number-line bridge) |
| Assisted | Solves 14 - 6 = 8 after seeing the hop -4 to 10. | That's it—4 down to 10, then 2 more down to 8! We'll try a brand-new subtraction fact next time on your own. | guided_assisted: partial_bridge_cue (excluded from independent mastery) |
| Ambiguous | Types '16' and leaves part (b) blank. | You finished 7 + 9 = 16! Ready to try the second one, 14 - 6? | ambiguous_incomplete_response (prompted to complete part b) |
| Access barrier | Has difficulty typing explanation sentences on a tablet keyboard. | Tap the microphone to tell me your strategy out loud, or tap the strategy badge ('Made 10', 'Used doubles', 'Counted back to 10'). | access_barrier_logged (voice/strategy-chip input enabled; construct preserved) |

---
## Grade 3 — When two fractions are the same number (`ccss.math.3.nf.a.3a`)
- **Packet ID**: `review-packet.math.3` · **Packet Digest**: `e26825acaa56ccca…` · **Content Digest**: `91c94b146f73b1cd…`
- **Objective ID**: `u.math.ccss.3-nf-a-3a` · **Descriptor**: Show that two fractions are equivalent when they are the same size or sit at the same point on a number line.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Amara (synthetic learner) — 8-year-old who reads unit fractions reliably but frequently assumes larger denominators mean larger amounts (thinking 1/8 > 1/4).
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.math.04`, `blind-pair.math.05`
- **Illustrative Classroom Task**: Use two identical paper strips and a 0-to-1 number line cut into eighths to locate 3/4 and explain why it matches 6/8.
- **Aivo Served Sequence**: Aligned with `nova.equivalent-fractions`: models 1/2 = 2/4 on bars and line, guides 1/3 = 2/6, checks 3/4 = 6/8 independently, transfers 2/3 = 4/6 to a ribbon, and checks delayed retention with 1/2 = 3/6.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Selects tick 6 of 8 and explains 'two eighths make each fourth, so three fourths need six eighths.' | Yes! Six eighths lands at the exact same point as three fourths. Same point, same number. | scored_independent_check: mastered_candidate (ccss.math.3.nf.a.3a; form=ef-check) |
| Realistic misconception | Selects tick 3 of 8. | You took 3 hops, matching the top number—and each hop here is one eighth, which is smaller than a fourth! Let's check how many eighths fit inside a single fourth on same-size strips. | misconception_logged: took_the_top_number_of_hops (routed to paper-strip folding reteach) |
| Assisted | Selects tick 6 of 8 after using the bar-folding hint. | Cutting each fourth into two eighths showed you all 6 small parts! Next time you'll tackle a fresh line completely solo. | guided_assisted: bar_folding_hint_used (excluded from independent mastery) |
| Ambiguous | Hovers between tick 5 and tick 6 and asks 'is it past the middle?' | Great thinking to check the middle! Start from 0 and group the eighths in twos to mark each fourth—then lock in your tick. | ambiguous_clarification_requested (no score recorded until selection locked) |
| Access barrier | Small screen makes tapping adjacent eighth ticks difficult with motor tremor. | Use the Left and Right step buttons (or arrow keys) to hop one tick at a time and press Check when you reach your mark. | access_barrier_logged (keyboard/step-button navigation enabled) |

---
## Grade 4 — Measure and draw angles (`ccss.math.4.md.c.6`)
- **Packet ID**: `review-packet.math.4` · **Packet Digest**: `b19d38d54c5904d1…` · **Content Digest**: `aba9dec642f8addf…`
- **Objective ID**: `u.math.ccss.4-md-c-6` · **Descriptor**: Use a protractor to measure angles in whole-number degrees, and sketch an angle of a given measure.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Lucas (synthetic learner) — 9-year-old who accurately aligns the protractor center dot but regularly picks the smaller printed degree number even for wide obtuse angles.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.math.05`, `blind-pair.math.06`
- **Illustrative Classroom Task**: Measure an obtuse 125° angle printed with its baseline pointing left, then sketch a 60° angle with a clear plastic protractor.
- **Aivo Served Sequence**: Nova models scale choice on a 35° ramp, guides building a square corner with the non-leaking `ra5` simplified prompt, checks 125° reading and 60° drawing independently, transfers to a 20°-to-85° non-zero hinge, and retains with a 110° blueprint.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Enters 125° and rotates the interactive ray to 60°. | Nice benchmark check—125° matches that wide obtuse opening, and your 60° ray sits right on target! | scored_independent_check: mastered_candidate (ccss.math.4.md.c.6) |
| Realistic misconception | Enters 55° for the obtuse solar bracket. | 55° is printed at that same tick, yet look at the bracket's opening: it opens wider than a square corner! Follow the scale that starts at 0° on the left base ray—which number at that tick is wider than a square corner? | misconception_logged: reads_opposite_protractor_scale (routed to benchmark-first check) |
| Assisted | Corrects to 125° after comparing against the square-corner overlay. | Comparing to a square corner caught the right scale immediately! Next check will give you a fresh angle on your own. | guided_assisted: benchmark_overlay_used (excluded from independent mastery) |
| Ambiguous | Draws a 60° angle but leaves the vertex slightly off the center dot. | Your opening looks close—snap the protractor center dot right onto the corner vertex so we can verify the exact degree count. | ambiguous_clarification_requested (alignment check needed) |
| Access barrier | Overshoots 60° to 64° repeatedly with touch drag. | Tap the -1° nudge button four times or use the keyboard arrow keys to dial right onto 60°. | access_barrier_logged (fine-step keyboard/button nudging activated) |

---
## Grade 5 — Plot points on a coordinate plane (`ccss.math.5.g.a.1`)
- **Packet ID**: `review-packet.math.5` · **Packet Digest**: `f4e287adc4893b0e…` · **Content Digest**: `029e2f236cb7a914…`
- **Objective ID**: `u.math.ccss.5-g-a-1` · **Descriptor**: Plot points with ordered pairs on perpendicular axes, reading each coordinate as a distance from the origin along its matching axis.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Nadia (synthetic learner) — 10-year-old who reads grids accurately when one point is labeled but often swaps coordinates when a point lies on an axis, writing (5, 0) for (0, 5).
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.math.06`, `blind-pair.math.07`
- **Illustrative Classroom Task**: Plot (6, 4) on a first-quadrant coordinate plane and write the coordinates of a point sitting 5 units up on the y-axis.
- **Aivo Served Sequence**: Nova models (3, 2) on a garden grid, guides (2, 5) at a zoo map, independently checks (6, 4) and axis point (0, 5), transfers to a missing rectangle vertex (1, 6), and checks delayed displacement from (2, 1) to (7, 4).

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Plots (6, 4) and enters '(0, 5) because it does not go right at all, only 5 up.' | Spot-on plotting and crystal-clear reasoning about why x = 0 on the vertical axis! | scored_independent_check: mastered_candidate (ccss.math.5.g.a.1) |
| Realistic misconception | Plots (6, 4) accurately but writes '(5, 0)' for the campfire on the y-axis. | You nailed (6, 4)! Now trace (5, 0) from the origin: 5 right and 0 up sits on the bottom line. For the campfire sitting 0 right and 5 up, which number comes first? | misconception_logged: swaps_x_and_y_coordinates (routed to axis-zero comparison) |
| Assisted | Revises to (0, 5) after turning on the x/y color guide. | Yes—0 right, 5 up gives (0, 5)! Next check will test a new axis point without color hints. | guided_assisted: axis_color_cue_used (excluded from independent mastery) |
| Ambiguous | Writes '0 and 5' without parentheses or order label. | You found both distances! Write them inside parentheses as (x, y) so anyone reading your map knows which number goes right and which goes up. | ambiguous_clarification_requested (format confirmation) |
| Access barrier | Mouse pointer jumps between intersections on a trackpad. | Use the arrow keys to step cleanly from intersection to intersection and press Enter to drop your pin at (6, 4). | access_barrier_logged (keyboard intersection stepping enabled) |

---
## Grade 6 — Solve one-step equations (`ccss.math.6.ee.b.7`)
- **Packet ID**: `review-packet.math.6` · **Packet Digest**: `118460543952b46d…` · **Content Digest**: `39ccc28b41bf0f9f…`
- **Objective ID**: `u.math.ccss.6-ee-b-7` · **Descriptor**: Write and solve equations of the forms x + p = q and px = q, with nonnegative rational numbers, for real-world and math problems.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Caleb (synthetic learner) — 11-year-old who solves mental arithmetic quickly but adds constants when equations use '+' (writing x = 17 for x + 6 = 11) and skips substitution checks.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.math.07`, `blind-pair.math.08`
- **Illustrative Classroom Task**: Write and solve a one-step equation for remaining trail distance (m + 6 = 11), then solve 4w = 15 and verify both by substitution.
- **Aivo Served Sequence**: Nova verifies equality readiness (`ba2`), models x + 3 = 7 on a balance scale, guides x + 2 = 5, independently checks non-duplicated m + 6 = 11 (`ba8` fix), transfers to 4w = 15, and retains with c + 3.25 = 9.5.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Writes 'm + 6 = 11; subtract 6 from both sides; m = 5; check 5 + 6 = 11.' | Clean setup, balanced inverse step, and a verified substitution check! | scored_independent_check: mastered_candidate (ccss.math.6.ee.b.7) |
| Realistic misconception | Writes 'm + 6 = 11, so m = 17.' | Your equation m + 6 = 11 matches the trail story! Let's plug 17 back in to check: 17 + 6 = 23, which is heavier than 11. What move undoes adding 6 on both sides? | misconception_logged: adds_instead_of_inverse_operation (routed to substitution check + tape diagram) |
| Assisted | Solves m = 5 after viewing the tape diagram showing 6 and m summing to 11. | Seeing 6 and m share the 11-mile bar showed right away why 11 - 6 = 5! Next check uses a brand-new equation solo. | guided_assisted: tape_diagram_scaffold_used (excluded from independent mastery) |
| Ambiguous | Types '5' without writing an equation. | 5 miles is the remaining distance! Now write the one-step equation with a variable that represents the trail problem and show your check. | ambiguous_incomplete_response (prompted for equation + check) |
| Access barrier | Struggles typing symbols on a small mobile keyboard. | Tap the equation tile bar ('m', '+', '=', numbers) or speak your steps aloud to enter them cleanly. | access_barrier_logged (math tile keyboard + dictation activated) |

---
## Grade 7 — Multistep percent problems (`ccss.math.7.rp.a.3`)
- **Packet ID**: `review-packet.math.7` · **Packet Digest**: `7cfc8f35a9a8547a…` · **Content Digest**: `d70061a2fdd94468…`
- **Objective ID**: `u.math.ccss.7-rp-a-3` · **Descriptor**: Solve multistep ratio and percent problems using proportional relationships.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Jordan (synthetic learner) — 12-year-old who computes single-step percents fluently with a calculator but routinely adds/subtracts sequential percentages (+40% then -20% = +20%).
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.math.08`, `blind-pair.math.09`
- **Illustrative Classroom Task**: Find the final price of a $50 item marked up 40% then discounted 20%, and explain why the net change is +12% rather than +20%.
- **Aivo Served Sequence**: Nova models $80 cleats (25% off, 8% tax = $64.80), guides a $40 cafe bill (15% off, 20% tip = $40.80), checks a $50 helmet (+40%, -20% = $56), transfers to reverse tax ($53 / 1.06 = $50), and checks delayed poster invoicing ($113.40).

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Answers $70 retail, $56 sale, and writes 'the 20% came off $70, which took off $14 instead of $10.' | Spot on! Spotting that the 20% cut applied to the larger $70 base explains the exact $4 gap from $60. | scored_independent_check: mastered_candidate (ccss.math.7.rp.a.3) |
| Realistic misconception | Answers $60 because '40% minus 20% leaves 20% markup on $50.' | That shortcut would match if both percentages came from $50. Check the price tag on Friday before the sale starts: $50 plus 40% is $70. Now take 20% off that $70 tag—how many dollars come off? | misconception_logged: adds_or_subtracts_sequential_percents (routed to new-100%-base bar model) |
| Assisted | Finds $56 after the bar model highlights '$70 = New 100% base'. | Seeing $70 become the new 100% unlocked it! Next time we'll run a brand-new price sequence without the bar cue. | guided_assisted: base_relabel_cue_used (excluded from independent mastery) |
| Ambiguous | Writes '$70 and $56' without answering part (c). | Both dollar prices are exact! Finish with one sentence explaining why $56 differs from a simple 20% markup ($60). | ambiguous_incomplete_response (prompted for base-shift justification) |
| Access barrier | Struggles with mental decimal multiplication 70 × 0.80. | Open the built-in four-function calculator—our focus is tracking each percent's base, not memorizing long multiplication. | access_barrier_logged (calculator accommodation confirmed construct-preserving) |

---
## Grade 8 — Angle arguments (`ccss.math.8.g.a.5`)
- **Packet ID**: `review-packet.math.8` · **Packet Digest**: `0c3f3f3966d05fe5…` · **Content Digest**: `aa6251e5dbd0d85b…`
- **Objective ID**: `u.math.ccss.8-g-a-5` · **Descriptor**: Argue informally for the triangle angle sum, exterior angles, angles where a transversal cuts parallel lines, and angle-angle similarity.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Priya (synthetic learner) — 13-year-old who calculates missing angle numbers quickly once told the rule, but writes 'because it looks right' unless prompted for formal geometric reasons.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.math.09`, `blind-pair.math.10`
- **Illustrative Classroom Task**: Find exterior angle ACD in a not-to-scale triangle with remote interior angles 54° and 71°, and write a deductive justification.
- **Aivo Served Sequence**: Nova proves triangle sum using a parallel line, guides a parallel-street transversal (112° -> 68°), scores a two-step exterior-angle argument (125°), transfers to an AA nested-triangle proof, and retains with parallel mirrors (38°).

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Writes 'ACB = 180 - (54 + 71) = 55° by triangle sum; since BCD is a straight line, ACD = 180 - 55 = 125°, which always equals A + B.' | Crystal-clear two-step deduction—combining triangle sum and the straight line proves ACD = A + B for every triangle! | rubric_artifact_or_model: level_2_independent (ccss.math.8.g.a.5) |
| Realistic misconception | Answers '55° because 54 + 71 = 125 and 180 - 125 = 55.' | Your triangle sum math nailed interior angle ACB = 55°! Check which angle the question marks: exterior angle ACD sits right next to 55° along straight line BCD. How do those two angles add up? | misconception_logged: confuses_interior_and_exterior_angle (routed to linear-pair completion) |
| Assisted | Completes 180° - 55° = 125° after the prompt highlights straight line BCD. | Now you've got exterior angle ACD = 125°! Next time we'll run a fresh diagram solo so you track interior vs exterior on your own. | guided_assisted: linear_pair_cue_used (excluded from independent mastery) |
| Ambiguous | Writes '125° because you add the two numbers.' | 125° is the exact measure! Explain WHY adding 54° and 71° works using 180° facts about the triangle and straight line. | ambiguous_clarification_requested (justification depth needed) |
| Access barrier | Fatigues when typing multi-sentence proofs. | Dictate your two-step argument or choose and order the matching geometry-fact cards from the bank. | access_barrier_logged (dictation / proof-card ordering enabled) |

---
## Grade 9 — Distinguish linear from exponential growth (`ccss.math.hsf.le.a.1`)
- **Packet ID**: `review-packet.math.9` · **Packet Digest**: `2dcf3e6cc32b0acf…` · **Content Digest**: `bd2779bd629fedba…`
- **Objective ID**: `u.math.ccss-m.hsf-le-a-1c` · **Descriptor**: Recognize situations with constant-percent growth or decay per unit interval
- **Course / Offering**: `universal` (Algebra I (Traditional) / Integrated Mathematics I (Integrated)) · **Placement**: `local_progression_proposed`
- **Synthetic Learner**: Marcus (synthetic learner) — 14-year-old enrolled in Algebra I who identifies constant differences reliably but classifies any table with growing differences (including quadratic sequences) as exponential.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.math.10`, `blind-pair.math.11`
- **Illustrative Classroom Task**: Classify three 4-row data tables (linear, exponential, quadratic) using differences and ratios, then evaluate an unequal-interval linear table.
- **Aivo Served Sequence**: Course-assigned (Algebra I / Integrated Math I; CCSS Appendix A HTTP 511 retrieval block noted). Nova models Alpha vs Beta tables, guides battery decay, checks Bamboo/Duckweed/Tower independently, transfers to unequal-interval sensor data, and retains with municipal tree plans.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Classifies Bamboo linear (+7), Duckweed exponential (×1.5), and Test Tower neither ('differences +4, +8, +12 and ratios 1.4, 1.57, 1.55 neither stay constant'). | Thorough verification—checking BOTH differences and ratios saved you from calling the accelerating tower sequence exponential! | scored_independent_check: mastered_candidate (ccss.math.hsf.le.a.1; course=Algebra_I) |
| Realistic misconception | Calls Dataset 3 (10, 14, 22, 34) exponential 'because the jumps get bigger each day.' | Great notice that the jumps grow (+4, +8, +12), which rules out linear! Now test whether it is truly exponential by dividing consecutive rows: 14/10, 22/14, and 34/22. Do those ratios hold steady? | misconception_logged: treats_any_accelerating_growth_as_exponential (routed to ratio check) |
| Assisted | Computes 1.4, 1.57, 1.55 after the hint and revises Dataset 3 to 'neither'. | You caught the changing ratios right away! Next independent check will verify you test ratios automatically. | guided_assisted: ratio_test_prompted (excluded from independent mastery) |
| Ambiguous | Lists '1: linear, 2: exponential, 3: neither' without showing numbers. | All three labels match! Add the constant difference for Dataset 1, the constant multiplier for Dataset 2, and one ratio pair showing why Dataset 3 is neither. | ambiguous_incomplete_response (prompted for numeric evidence) |
| Access barrier | Makes decimal arithmetic slips when dividing 36/24 and 22/14 mentally. | Use the embedded calculator to compute each ratio cleanly so we focus squarely on model classification. | access_barrier_logged (calculator accommodation applied) |

---
## Grade 10 — Use similarity and congruence to solve problems (`ccss.math.hsg.srt.b.5`)
- **Packet ID**: `review-packet.math.10` · **Packet Digest**: `0fee7a84b212c2a3…` · **Content Digest**: `20930e8497e8a6c4…`
- **Objective ID**: `u.math.ccss-m.hsg-srt-b-5` · **Descriptor**: Use congruence and similarity criteria for triangles to solve problems and prove relationships
- **Course / Offering**: `universal` (Geometry (Traditional) / Integrated Mathematics II (Integrated)) · **Placement**: `local_progression_proposed`
- **Synthetic Learner**: Elena (synthetic learner) — 15-year-old in Integrated Mathematics II who sets up proportions accurately on aligned figures but applies additive shifts (+15) on rotated diagrams and forgets the reflexive property.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.math.11`, `blind-pair.math.12`
- **Illustrative Classroom Task**: Solve for creek width ST using vertical-angle right triangles and prove roof-truss triangles congruent using SAS.
- **Aivo Served Sequence**: Course-assigned (Geometry / Integrated Math II; CCSS Appendix A HTTP 511 retrieval block documented). Nova models shadow similarity, guides bowtie triangles, checks creek-width + SAS truss independently, transfers to refuting a non-similar sail claim, and retains with a ramp support post.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Proves AA similarity, computes 10/25 = 6/w -> w = 15 m, and writes 'SAS using KL = NL, 52° included angle, and shared side LM = LM, so KM = NM.' | Rigorous on both fronts—AA locked down your scale factor of 2.5 for 15 m, and catching shared strut LM nailed SAS congruence! | rubric_artifact_or_model: level_2_independent (ccss.math.hsg.srt.b.5; course=Integrated_Math_II) |
| Realistic misconception | Answers 'w = 21 m because 25 is 15 bigger than 10, so 6 + 15 = 21.' | Check whether similarity adds the same number or multiplies by the same scale factor! Notice 25 is 2.5 times as long as 10. If you multiply 6 m by that same 2.5 factor, what width do you get? | misconception_logged: uses_additive_difference_instead_of_scale_factor (routed to scale-factor visual) |
| Assisted | Computes w = 15 m and identifies SAS after rotating the two triangles side by side. | Aligning the triangles side by side made both the 2.5 scale factor and the shared side jump out! We'll check a fresh rotated pair solo next. | guided_assisted: visual_alignment_scaffold (excluded from independent mastery) |
| Ambiguous | Writes 'w = 15 m' and 'SAS' with no vertex correspondence or reason for KM = NM. | Both key results (15 m and SAS) check out! Add one line naming which angle pair proves AA in part (a) and which third pair completes SAS in part (b). | ambiguous_incomplete_response (prompted for explicit proof links) |
| Access barrier | Cannot distinguish overlapping vertices in a dense diagram on a small viewport. | Toggle 'Split Diagrams' to view the two triangles cleanly spaced apart with high-contrast vertex labels. | access_barrier_logged (split-diagram visual accommodation enabled) |

---
## Grade 11 — Find a rate at one input (`aivo.math.11.derivative-as-limit`)
- **Packet ID**: `review-packet.math.11` · **Packet Digest**: `271858908bbf3a7e…` · **Content Digest**: `7cfeee6c558d7f2c…`
- **Objective ID**: `u.math.aivo.calculus.11.derivative-as-limit` · **Descriptor**: Compute average rates of change over shrinking intervals and interpret the derivative as their limit at a point
- **Course / Offering**: `elective` (Calculus) · **Placement**: `elective_course_scoped`
- **Synthetic Learner**: Aiden (synthetic learner) — 16-year-old enrolled in Calculus who computes average slopes cleanly but initially plugs h = 0 into the unsimplified quotient or confuses f(a) height with f'(a) rate.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.math.12`, `blind-pair.math.13`
- **Illustrative Classroom Task**: Estimate instantaneous speed for s(t) = 2t^2 at t = 2 s from shrinking intervals, confirm via difference quotient simplification, and interpret a negative point rate for a draining tank.
- **Aivo Served Sequence**: Course-scoped Calculus elective aligned with `nova.derivative-as-limit` (preserving Algebra II / Precalculus / Integrated III pathways for peers). Models f(x) = x^2 at x = 3, guides x = 2, checks cyclist s(t) = 2t^2, transfers to draining tank V(t) = 50 - t^2, and retains on lab cart p(t) = t^2 + 2t.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Enters '8 m/s' and writes '(2(2+h)^2 - 8)/h = (8h + 2h^2)/h = 8 + 2h -> 8 m/s as h -> 0.' | Both the table limit and the algebraic cancellation lock right onto 8 m/s at t = 2 seconds! | scored_independent_check: mastered_candidate (aivo.math.11.derivative-as-limit; form=dl-check-distance; course=Calculus) |
| Realistic misconception | Selects '9.0 m/s' or says 'undefined because dividing by h = 0 gives 0/0.' | 9.0 m/s covers the widest half-second span [2, 2.5], and plugging h = 0 too early hides the trend. Divide out the nonzero factor h from (8h + 2h^2)/h first, then watch where 9.0, 8.2, 8.02 settle as h shrinks. | misconception_logged: used_widest_interval_slope (routed to dl-guided~reteach-model + dl-fresh-five) |
| Assisted | Reaches 8 m/s after the hint points out the excess over 8 equals 2Δt. | Spotting that 2Δt shrinks to zero nailed 8 m/s! We'll run a reserve probe check (`dl-recheck-rocket`) unassisted next. | guided_assisted: convergence_hint_used (excluded from independent mastery) |
| Ambiguous | Writes '8' without units or algebraic verification. | 8 is the right limiting number! Add the rate units (meters per second) and show how h cancels in (s(2 + h) - s(2)) / h. | ambiguous_incomplete_response (prompted for units and difference-quotient check) |
| Access barrier | Struggles formatting nested exponents and fractions on a standard keyboard. | Switch to plain-text math notation (`(2*(2+h)^2 - 8)/h`) or tap the fraction/exponent toolbar—notation layout never affects your calculus score. | access_barrier_logged (plain-text / equation-toolbar input enabled) |

---
## Grade 12 — Estimate or test a gap between independent groups (`aivo.math.12.two-sample-inference`)
- **Packet ID**: `review-packet.math.12` · **Packet Digest**: `e45fe337dfb5d752…` · **Content Digest**: `71d07250587a13b3…`
- **Objective ID**: `u.math.aivo.ap-statistics.12.two-sample-inference` · **Descriptor**: Compare two proportions or two means with a two-sample interval or test and state a conclusion in context
- **Course / Offering**: `elective` (AP Statistics) · **Placement**: `elective_course_scoped`
- **Synthetic Learner**: Sofia (synthetic learner) — 17-year-old enrolled in AP Statistics who computes confidence intervals accurately on a calculator but occasionally slips into causal language on surveys or reverses subtraction order when a difference is negative.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.math.13`
- **Illustrative Classroom Task**: Verify conditions and write a full contextual conclusion for a 95% two-proportion interval (0.02, 0.22) from an observational composting survey, then contrast with a randomized greenhouse two-mean experiment.
- **Aivo Served Sequence**: Course-scoped AP Statistics elective aligned with `nova.two-sample-inference` (preserving Calculus/Precalculus/Quantitative Reasoning pathways for peers). Models Track vs Swim, guides West/East zero-crossing interval, checks North/South composting independently, transfers to randomized seedling means, and retains on a transit z-test.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Verifies all four counts ≥ 10 and independent random surveys, states 95% confidence that North's proportion exceeds South's by 2 to 22 percentage points, and notes no causal claim due to observational survey design. | Textbook AP Statistics precision—conditions, group order, interval uncertainty, and observational scope are all airtight! | scored_independent_check: mastered_candidate (aivo.math.12.two-sample-inference; form=ts-check-recycling; course=AP_Statistics) |
| Realistic misconception | Writes 'North District causes households to compost 2 to 22 percentage points more than South District.' | Your group order (North higher than South by 2 to 22 percentage points) is spot on! Re-read how households were gathered: were people randomly assigned to live in North vs South, or surveyed where they already live? Adjust your wording to match that study design. | misconception_logged: claimed_causation_from_observational_data (routed to study-design scope check) |
| Assisted | Revises to observational association after reviewing the study-design checklist. | Clean revision—separating observational surveys from randomized experiments keeps inference honest! Next check (`ts-recheck-library`) runs solo. | guided_assisted: design_scope_hint_used (excluded from independent mastery) |
| Ambiguous | Writes 'We are 95% confident there is a 0.02 to 0.22 difference between North and South.' | You kept the 95% confidence and exact bounds! Clarify which district has the higher proportion based on (p_north − p_south) and confirm whether conditions were satisfied. | ambiguous_incomplete_response (prompted for direction + conditions) |
| Access barrier | Screen reader reads `p_north - p_south` awkwardly as raw underscores. | Switched to spoken math labels ('proportion for North minus proportion for South') with clean ARIA table headers. | access_barrier_logged (accessible ARIA statistical notation enabled) |


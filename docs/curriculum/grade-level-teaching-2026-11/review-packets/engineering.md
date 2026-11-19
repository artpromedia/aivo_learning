# Teacher Calibration Review Packets — Engineering (Forge)

> **Status**: `draft_pending_review` — 0 human educator decisions recorded. Synthetic learners and illustrative classroom tasks only (never attributed to real teachers or students).
> **Calibration Authority**: Next Generation Science Standards (NGSS) Engineering Design Performance Expectations (K-2-ETS1-1, 3-5-ETS1-3, MS-ETS1-1, HS-ETS1-1); AIVO K-12 Universe 0.1.0-proposed Structures, Simple Machines, and Circuits objectives; Pre-K `aivo_local_precursor` guided by Minnesota Early Childhood Indicators of Progress (MN ECIPS) early-adoption revision (2028 full MN implementation; developmental curriculum and observation guide only, not an assessment instrument).
> **Required Specialist Groups**: certified_engineering_and_stem_educator, early_childhood_specialist, special_education_accessibility_specialist, high_school_structural_and_capstone_engineering_educator

## Rubric Instructions (All 14 Grades)
Mark each of the 8 dimensions **`meets`**, **`revise`**, or **`outside my scope`**:
1. Target and course match · 2. Subject accuracy · 3. Realism of the task · 4. Adequacy of the model · 5. Response-specific feedback · 6. Independent demand · 7. Appropriate register and access · 8. Validity of the recorded claim.
For every **`revise`**, record `itemId`, `exactMismatch`, and `desiredTeachingMove`. Keep disagreements visible and re-verify against the new SHA-256 digest after edits.

---
## Pre-K — Build a tower of five (`aivo.engineering.prek.stack-five-tower`)
- **Packet ID**: `review-packet.engineering.prek` · **Packet Digest**: `53a40561f00f1b94…` · **Content Digest**: `ef16501a7612b055…`
- **Objective ID**: `u.engineering.aivo.structures.prek.stack-five-tower` · **Descriptor**: Stack at least five blocks into a tower that stands on its own
- **Course / Offering**: `developmental_prek` (exact/band grade scope) · **Placement**: `aivo_local_precursor`
- **Synthetic Learner**: Leo (synthetic learner) — 4-year-old who giggles when towers tumble, enjoys big cardboard bricks, and is discovering how wider flat bases prevent wobbling.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.engineering.01`
- **Illustrative Classroom Task**: During block-center play, invite the child to build a five-brick standing tower and test how base width helps balance.
- **Aivo Served Sequence**: Forge models a 5-block maple tower with a wide base, guides rebuilding green foam blocks, observes independently with cardboard bricks using 4-state logging, and transfers to tapered picnic cups.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Lays a wide brick flat first, stacks four more centered on top, pulls hands back, and counts 'one, two, three, four, five—it stayed!' | Five tall bricks standing all by themselves! Putting that wide flat brick on the bottom made a super steady base. | adult_observation: independent (observer=teacher, consent=verified, aivo_local_precursor, design_decision=learner, no numeric placement) |
| Realistic misconception | Stands the first brick vertically on its narrowest edge; the tower topples on brick three. | Timber! Notice how skinny the bottom edge was when it wobbled? Let's flip that bottom brick onto its wide flat belly and see what happens when we stack up to five! | adult_observation: prompted_reteach_offered (misconception=places_narrow_or_off_center_block_at_bottom, not scored) |
| Assisted | Stacks five bricks cleanly after the adult lays the first flat base brick down as a starter cue. | You lined up bricks two, three, four, and five right over the center! Next time we can pick the bottom brick together too. | adult_observation: prompted (starter base cue logged separately from independent) |
| Ambiguous | Arranges all six bricks end-to-end as a long bridge across the rug without stacking. | What a long floor bridge for toy cars! Whenever you feel like trying a tall tower another day, we can build up high. | adult_observation: not_observed (unobserved tower goal never measured) |
| Access barrier | Cannot lift bulky cardboard bricks past shoulder height due to upper-limb motor fatigue. | Let's switch to our tap-to-place screen builder—or tell me 'wide flat' and 'right on top' and my hands will follow your exact building plan! | access_barrier_logged (partner-manipulated learner-directed build enabled; design_decision=learner) |

---
## K — Ask about a problem (`ngss.engineering.k.ets1`)
- **Packet ID**: `review-packet.engineering.k` · **Packet Digest**: `ed174781edc5abd2…` · **Content Digest**: `7af3d49a4b00c889…`
- **Objective ID**: `u.engineering.ngss.k-2-ets1-1` · **Descriptor**: Define a simple problem a new or better object or tool can solve by asking, observing, and gathering facts about a situation to change.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Zoe (synthetic learner) — 5-year-old who asks lively story questions about pictures and is practicing zeroing in on functional engineering questions.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.engineering.01`, `blind-pair.engineering.02`
- **Illustrative Classroom Task**: Examine a pictured stiff lunchbox clasp, describe what makes it difficult to use, and ask a problem-defining question before sketching solutions.
- **Aivo Served Sequence**: Forge models asking problem-focused questions on a slippery brass doorknob, guides a spilling watering pitcher, checks independently on a stiff lunchbox clip, transfers to a tipping marker cup, and checks retention on a sliding pet bowl.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Points to the metal clip and selects 'How can a fastener stay shut in a backpack yet open easily without pinching fingers?' | That is a sharp engineering question! You noticed BOTH needs—keeping food safely shut AND opening smoothly for small thumbs. | scored_independent_check: mastered_candidate (ngss.engineering.k.ets1) |
| Realistic misconception | Selects 'Can we put dinosaur stickers on the lunchbox lid?' | Dinosaur stickers look awesome on a lunchbox! Check the child's thumbs in the picture: will stickers make that tight metal clip easier to snap open? Let's pick a question about the CLIP itself. | misconception_logged: confuses_decoration_with_functional_problem_definition (routed to functional vs fun sort) |
| Assisted | Picks the easy-open fastener question after Forge contrasts 'decoration' vs 'helps open the lid'. | You zeroed right in on the fastener problem! Next time we'll investigate a brand-new design scene on your own. | guided_assisted: function_contrast_hint_used (excluded from independent mastery) |
| Ambiguous | Says 'the clip is stuck' without asking a question. | Good observation—the clip really is tight! Now turn what you noticed into a question an engineer can ask to learn how to make it better. | ambiguous_clarification_requested (problem-defining question prompted) |
| Access barrier | Needs extra processing time to hear three long question sentences. | Let's read each short question card one at a time with a replay button and picture icons—take all the time you want. | access_barrier_logged (chunked audio replay + picture-paired choices enabled) |

---
## Grade 1 — Push down to lift up (`aivo.engineering.1.lever-lift-books`)
- **Packet ID**: `review-packet.engineering.1` · **Packet Digest**: `cd43d2cb250000ea…` · **Content Digest**: `32fbc7e26f1da69f…`
- **Objective ID**: `u.engineering.aivo.simple-machines.1.lever-lift-books` · **Descriptor**: Lift a stack of books by pressing down on a ruler laid over a pencil pivot
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Owen (synthetic learner) — 6-year-old who loves hands-on builds and initially places the pivot dead-center because 'even sides look fair'.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.engineering.02`, `blind-pair.engineering.03`
- **Illustrative Classroom Task**: Predict which pivot position under a ruler lifts 4 hardcover atlases with the smallest downward push and explain what changes if the pivot shifts near the hand.
- **Aivo Served Sequence**: Forge models lifting storybooks with a bamboo ruler and wooden prism, guides moving a seesaw pivot to Notch 1, checks independently on a 4-atlas ruler prediction, transfers to prying a garden stone, and checks retention on a paint-can opener.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Chooses Spot A and says 'putting the pivot close to the atlases gives me a long ruler end to push down, and moving it to Spot C makes it super hard.' | Spot-on lever thinking! Putting the pivot right near the atlases gives your hand the longest pushing arm so heavy loads lift smoothly. | scored_independent_check: mastered_candidate (aivo.engineering.1.lever-lift-books) |
| Realistic misconception | Selects Spot B (middle) because 'both sides should match evenly.' | Even sides feel fair for two equal weights! Here the atlases are super heavy while we want our push to feel light. Watch what happens when we give OUR hand the longer arm by sliding the pivot closer to the atlases—which spot gives our hand the longest arm? | misconception_logged: assumes_symmetric_center_pivot_is_always_best (routed to effort-arm comparison) |
| Assisted | Switches to Spot A after Forge contrasts equal-weight seesaws against lifting a heavier load. | You spotted how Spot A lengthens your pushing arm! Next time we'll test a fresh lever prediction solo. | guided_assisted: arm_length_comparison_used (excluded from independent mastery) |
| Ambiguous | Taps Spot A accurately without answering part 2 about moving to Spot C. | Spot A is right on target! Now tell part 2: if someone slides the pivot over to Spot C near their hand, does lifting become easier or harder? | ambiguous_clarification_requested (part 2 effort-direction check pending) |
| Access barrier | Cannot press a physical ruler steadily while keeping the pencil pivot from rolling. | Let's tape a triangular pencil block down or use our keyboard lever simulator where pressing Space tests your exact chosen pivot spot! | access_barrier_logged (keyboard lever simulator / stabilized pivot enabled) |

---
## Grade 2 — Stand a book on hollow paper (`aivo.engineering.2.tube-column-book`)
- **Packet ID**: `review-packet.engineering.2` · **Packet Digest**: `f4c4f839c6fb6813…` · **Content Digest**: `88ebe365f68990e5…`
- **Objective ID**: `u.engineering.aivo.structures.2.tube-column-book` · **Descriptor**: Roll paper into tubes and tape three together into a column that holds a hardcover book
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Maya (synthetic learner) — 7-year-old who builds imaginative paper crafts and is learning why equal column heights and closed cylinder walls govern load capacity.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.engineering.03`, `blind-pair.engineering.04`
- **Illustrative Classroom Task**: Compare three paper-column prototypes under an encyclopedia, select the three equal-height taped cylinders, and explain why the other two buckle or tilt.
- **Aivo Served Sequence**: Forge models flat fold vs 3 taped cylinders under a red dictionary, guides Prototype Alpha vs Beta under a puzzle box, checks independently on three encyclopedia columns, transfers to a 4-leg marble-jar riser, and checks retention on smooth vs dented tubes.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Chooses Design B and explains 'all three round tubes are the exact same height so they share the book evenly; Design A opens up flat and Design C leans on the tallest tube.' | Clear structural analysis! Equal height lets every closed cylinder share the encyclopedia's weight without tilting or folding open. | scored_independent_check: mastered_candidate (aivo.engineering.2.tube-column-book) |
| Realistic misconception | Selects Design C because 'the short tubes act like backup helpers if the tall tube bends.' | Having backup supports sounds clever—now watch what happens the instant the encyclopedia touches Design C! The book rests on ONLY ONE tall tube at a steep slant, so it slides or crushes that single wall before the shorter tubes ever help. Which design lets all three tubes share the book right from the start? | misconception_logged: ignores_even_load_sharing_across_equal_height_supports (routed to equal-height load diagram) |
| Assisted | Revises to Design B after Forge shows the encyclopedia tilting off the single 5-inch tube. | You spotted how equal height keeps all three cylinders working as a team! Next time we will compare fresh column shapes solo. | guided_assisted: tilt_diagram_hint_used (excluded from independent mastery) |
| Ambiguous | Selects Design B accurately and writes 'because tubes are strong' without explaining Designs A and C. | Design B is the winning column! Add one quick sentence telling what makes Design A or Design C wobble under the encyclopedia. | ambiguous_clarification_requested (contrast explanation for A/C pending) |
| Access barrier | Struggles to roll and tape smooth paper cylinders independently with fine-motor fatigue. | Let's use pre-rolled cardstock tubes—or direct me which design to build and test while you predict and explain the result! | access_barrier_logged (pre-rolled tubes / learner-directed testing enabled) |

---
## Grade 3 — Improve a design from test results (`ngss.eng.3-5.ets1-3.iterate`)
- **Packet ID**: `review-packet.engineering.3` · **Packet Digest**: `8f84218463bd9fed…` · **Content Digest**: `87a72e8c0cf17e6f…`
- **Objective ID**: `u.engineering.ngss.3-5-ets1-3` · **Descriptor**: Run fair tests, controlling variables and watching for failure points, to find what in a model or prototype can be improved.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Lucas (synthetic learner) — 8-year-old who eagerly brainstorms five upgrades at once and is learning to hold variables constant so Iteration 2 proves what worked.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.engineering.04`, `blind-pair.engineering.05`
- **Illustrative Classroom Task**: Read Trial 1 data from a shoebox solar oven (`44°C`, 2 cm front gap), propose one fair-test Iteration 2 revision with three constants, and define the confirming metric.
- **Aivo Served Sequence**: Forge models fair-test iteration on a wind-sail cart, guides fixing an unfair 3-variable parachute plan, scores an independent solar-oven revision, transfers to a craft-stick bridge joint, and checks retention on a balloon car.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Identifies warm air escaping through the 2 cm front gap; proposes sealing the gap with clear tape; holds lamp height (30 cm), time (15 min), and foil angle constant; checks whether water rises past 44°C toward 55°C. | Disciplined engineering iteration! Targeting the 2 cm air leak while locking lamp height, time, and foil angle makes Trial 2 a crystal-clear fair test. | rubric_artifact_or_model: level_2_independent (ngss.eng.3-5.ets1-3.iterate) |
| Realistic misconception | Proposes sealing the gap AND moving the lamp down from 30 cm to 15 cm so the water hits 60°C fast. | Sealing that 2 cm gap aims straight at the heat leak! Now look at moving the lamp closer to 15 cm: moving the heat source changes the test rules—so even a leaky box gets warmer! How can we test ONLY your sealed gap fairly? | misconception_logged: changes_multiple_variables_or_alters_test_constraint (routed to constant-vs-change checklist) |
| Assisted | Keeps lamp at 30 cm and isolates sealing the front gap after filling out the Fair-Test Checklist. | Now Trial 2 isolates your exact seal upgrade! Next we'll plan a fair revision on a new prototype solo. | guided_assisted: fair_test_checklist_used (excluded from independent mastery) |
| Ambiguous | Writes 'tape the lid shut and see if it gets hotter' without naming which conditions stay constant. | Taping that 2 cm lid gap targets the exact leak! Add three things you must hold constant between Trial 1 and Trial 2 so the test stays fair. | ambiguous_clarification_requested (controlled constants requested) |
| Access barrier | Struggles to read small numbers on the cross-section thermometer diagram. | Opening the large-print structured trial summary table with spoken read-aloud and dictation for your Iteration 2 plan. | access_barrier_logged (large-print trial table + audio read-aloud enabled) |

---
## Grade 4 — Isolate a bad part (`aivo.engineering.4.find-circuit-fault`)
- **Packet ID**: `review-packet.engineering.4` · **Packet Digest**: `adab0dfd477f9dbf…` · **Content Digest**: `f58663da7fc9f2e6…`
- **Objective ID**: `u.engineering.aivo.circuits.4.find-circuit-fault` · **Descriptor**: Find the break in a circuit that will not light by swapping one part at a time
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Priya (synthetic learner) — 9-year-old who enjoys snap circuits and sometimes misreads 'circuit stayed dark after swapping part X' as meaning part X is broken.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.engineering.05`, `blind-pair.engineering.06`
- **Illustrative Classroom Task**: Read a 4-test controlled swap log for a 3 V lantern loop, identify the faulty Cell Pack, confirm all four other parts are healthy, and plan Test 5 if Test 4 had stayed dark.
- **Aivo Served Sequence**: Forge models one-at-a-time swapping on a green-LED loop, guides a silent door-buzzer log, checks independently on a 3 V lantern swap log, transfers to hidden wire segments on a lighthouse board, and checks retention on a mini-fan kit.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Identifies `Cell Pack` as faulty, notes the lamp, dial, and both copper leads are healthy because the original ones all worked in Test 4, and names `Copper Lead 2` as Test 5 if Test 4 had stayed dark. | Sharp series-loop logic! Noticing that Test 4 proved original `Copper Lead 2` healthy too shows deep understanding of closed circuits. | scored_independent_check: mastered_candidate (aivo.engineering.4.find-circuit-fault) |
| Realistic misconception | Answers 'Filament Lamp, Copper Lead 1, and Rotary Dial are broken because Tests 1, 2, and 3 stayed dark.' | Let's pause and check what we put INTO the circuit during Test 1: we put in a KNOWN-GOOD spare lamp, and the lantern STILL stayed dark! That proves a good lamp could not fix the break—so the break was somewhere else. Look down the table: which single swap made the lantern glow bright? | misconception_logged: swaps_multiple_parts_simultaneously_or_blames_last_working_part (routed to loop check-mark trace) |
| Assisted | Identifies `Cell Pack` after Forge marks healthy parts with green checks on the loop diagram. | Now you see how a dark swap clears that part and points you onward! Next we'll run a fresh circuit swap log solo. | guided_assisted: loop_checkmark_scaffold_used (excluded from independent mastery) |
| Ambiguous | Writes 'Cell Pack is broken' accurately without answering part 2 about Test 5. | You isolated `Cell Pack` cleanly! Answer part 2 too: if Test 4 had stayed dark, which single untouched part would Test 5 swap next? | ambiguous_clarification_requested (Test 5 contingency deduction pending) |
| Access barrier | Cannot snap stiff tabletop wire clips apart independently. | Use our keyboard circuit simulator—or tell me which single component to swap each round and log each ON/OFF observation yourself! | access_barrier_logged (keyboard simulator / learner-directed swapping enabled) |

---
## Grade 5 — Plot a beam's bend as loads rise (`aivo.engineering.5.graph-beam-sag`)
- **Packet ID**: `review-packet.engineering.5` · **Packet Digest**: `f9a51b6ea8f7d77d…` · **Content Digest**: `ff3295114b1bbfae…`
- **Objective ID**: `u.engineering.aivo.structures.5.graph-beam-sag` · **Descriptor**: Hang increasing weights from a beam and graph how far it sags at each load step
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Ethan (synthetic learner) — 10-year-old who plots points accurately yet sometimes forgets to check the engineering sag constraint separately from the breaking point.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.engineering.06`, `blind-pair.engineering.07`
- **Illustrative Classroom Task**: Plot pine beam load-deflection data (0-10 N), identify steady bend rate, interpret the 11.5 mm jump at 10 N, and find the highest tested load meeting a 5.0 mm sag ceiling.
- **Aivo Served Sequence**: Forge models balsa beam elastic slope vs yield jump, guides plotting a basswood shelf against a 13 mm limit, checks independently on pine beam data (0-10 N), transfers to flat vs on-edge stiffness slopes, and checks retention on a foam-core cantilever.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Reports `+1.5 mm` per `2 N`, predicts `7.5 mm` at `10 N` noting `11.5 mm` signals cracking/weakening, and selects `6 N` (`4.5 mm <= 5.0 mm`). | Sharp data analysis! You read the steady `1.5 mm` per `2 N` slope, caught the structural jump at `10 N`, and honored the `5.0 mm` ceiling at `6 N`. | scored_independent_check: mastered_candidate (aivo.engineering.5.graph-beam-sag) |
| Realistic misconception | Gets `1.5 mm` per `2 N` and `7.5 mm` prediction right, then picks `8 N` as the highest safe load because 'it didn't start cracking until 10 N.' | You spotted the exact cracking jump at `10 N`! Now compare `8 N` against our bridge's `5.0 mm` sag limit: at `8 N`, the beam already bends `6.0 mm` (`6.0 > 5.0`). Which tested load stays at or below `5.0 mm`? | misconception_logged: confuses_linear_elasticity_with_meeting_sag_constraint (routed to constraint-line check) |
| Assisted | Revises safe tested load to `6 N` (`4.5 mm`) after tracing the horizontal `5.0 mm` ceiling line. | Nice catch—checking the `5.0 mm` line keeps the bridge safely within spec! Next we'll read a fresh load-sag graph solo. | guided_assisted: ceiling_line_cue_used (excluded from independent mastery) |
| Ambiguous | Writes '11.5 mm is much higher than 7.5 mm' without explaining what that means physically for the beam. | Exact comparison (`11.5 mm` vs `7.5 mm`)! Explain what that sudden extra bending tells an engineer is happening inside the pine beam at `10 N`. | ambiguous_clarification_requested (physical interpretation of nonlinear jump needed) |
| Access barrier | Decimal values (`1.5`, `4.5`, `11.5`) feel hard to estimate between integer grid lines. | Switching grid ticks to crisp `0.5 mm` minor steps with keyboard snap-to-grid and spoken coordinate readouts. | access_barrier_logged (0.5 mm snap grid + audio coordinate readout enabled) |

---
## Grade 6 — Define the criteria and constraints of a design problem (`ngss.ms-ets1-1`)
- **Packet ID**: `review-packet.engineering.6` · **Packet Digest**: `c4b92e9ec65a2dbc…` · **Content Digest**: `a3fd868709f84dd7…`
- **Objective ID**: `u.engineering.ngss.ms-ets1-1` · **Descriptor**: Spell out a design problem's criteria and constraints precisely, factoring in science principles and possible impacts on people and nature.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Amara (synthetic learner) — 11-year-old who generates practical engineering ideas quickly and is practicing separating hard constraints from measurable performance criteria.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.engineering.07`, `blind-pair.engineering.08`
- **Illustrative Classroom Task**: Author at least two measurable criteria and three hard constraints (incorporating physics and human/environmental impacts) for a 16-bike school rain canopy.
- **Aivo Served Sequence**: Forge models criteria vs constraints on a tablet charging shelf, guides sharpening a rain-barrel brief, scores an independent bike-canopy specification, transfers to a wildfire-safe trail solar warmer, and checks retention on a compost bin audit.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Criteria: shields >= 95% of 16 bike seats in angled rain; sheds water via >= 15° sloped roof. Constraints: <= $600 budget, withstands 65 km/h wind gusts (physics), maintains >= 120 cm accessible walkway clearance and routes gutter runoff into nearby rain garden (people/nature); explains unchanneled runoff causes icy puddles and mud erosion. | Comprehensive MS-ETS1-1 specification! Every criterion is measurable, every constraint draws a clear fence covering physics, cost, accessibility, and stormwater impact. | rubric_artifact_or_model: level_2_independent (ngss.ms-ets1-1) |
| Realistic misconception | Writes 'Criteria: must be under $500 and use aluminum; Constraints: keeps bikes really dry and looks cool.' | You caught key pieces—cost, materials, and keeping bikes dry! Run the Fence Test: `$500` and material rules draw the non-negotiable fence -> those belong in **Constraints**, while how dry the bikes stay measures performance -> **Criterion**. Now replace 'really dry' with a testable number, and add one safety/walkway or stormwater constraint! | misconception_logged: conflates_criteria_with_constraints_or_leaves_specs_unmeasurable (routed to 3-check Spec Filter) |
| Assisted | Re-sorts Criteria vs Constraints cleanly and adds `120 cm` walkway clearance after using the 3-check Spec Filter. | That spec filter made every line crisp and testable! Next we'll author a fresh design brief solo. | guided_assisted: spec_filter_scaffold_used (excluded from independent mastery) |
| Ambiguous | Writes strong measurable criteria and budget/wind constraints accurately, but skips any people or environmental impact. | Your structural and cost numbers are super sharp! Add the last MS-ETS1-1 piece: name ONE constraint protecting nearby walkers/wheelchair users OR channeling rainwater safely into the surrounding landscape. | ambiguous_clarification_requested (human/environmental impact constraint pending) |
| Access barrier | Blank multi-part writing box feels overwhelming when structuring five distinct points. | Switching to our 5-row structured brief card (2 Criterion rows, 3 Constraint rows) with voice dictation so you focus purely on engineering precision. | access_barrier_logged (structured 5-row brief form + voice dictation enabled) |

---
## Grade 7 — Improve strength without adding much mass (`aivo.engineering.7.raise-strength-ratio`)
- **Packet ID**: `review-packet.engineering.7` · **Packet Digest**: `185d69f8b64819c9…` · **Content Digest**: `b78621e6f5f1131e…`
- **Objective ID**: `u.engineering.aivo.structures.7.raise-strength-ratio` · **Descriptor**: Compute a bridge model's strength-to-weight ratio and redesign it to raise the ratio
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Diego (synthetic learner) — 12-year-old who builds ultra-heavy craft-stick bridges to maximize raw breaking weight and is learning to optimize strength-to-weight ratio.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.engineering.08`, `blind-pair.engineering.09`
- **Illustrative Classroom Task**: Compute strength-to-weight ratios for three model spans (P, Q, R), rank efficiency, and design a lighter triangulated revision for Span Q.
- **Aivo Served Sequence**: Forge models solid-wall vs Warren truss ratios, guides rejecting heavy Proposal X in favor of Proposal Y, scores an independent 3-span ratio & redesign analysis, transfers to aerospace drone arms, and checks retention on a crane boom.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Computes P = 40:1, Q = 35:1, R = 50:1; ranks R > P > Q; explains Q's 50 g walls drag down efficiency; proposes replacing solid side walls with triangles (~34 g total) and reinforcing the bottom midspan splice so load stays >= 1,750 g (ratio > 51:1). | Spot-on structural optimization! You nailed every ratio calculation and redesigned Span Q by attacking BOTH the heavy walls and the exact splice weak point. | rubric_artifact_or_model: level_2_independent (aivo.engineering.7.raise-strength-ratio) |
| Realistic misconception | Ranks Span Q first because `1,750 g` is the biggest load held, and proposes gluing extra wooden layers across the bottom of Span Q. | Span Q did hold the highest total load (`1,750 g`)—now divide each load by its own bridge mass (`1,750 ÷ 50` vs `1,400 ÷ 28`)! Which span carries MORE grams for every single 1 gram of wood invested? | misconception_logged: maximizes_raw_load_ignoring_denominator_mass_penalty (routed to per-gram unit-rate bar) |
| Assisted | Re-ranks R > P > Q and proposes cutting wall cutouts after Forge displays the unit-rate comparison bar (`50 g/g` vs `35 g/g`). | Now you see how cutting excess mass boosts efficiency dramatically! Let's run a fresh ratio redesign solo next. | guided_assisted: unit_rate_bar_used (excluded from independent mastery) |
| Ambiguous | Computes all three ratios and ranking accurately, then writes 'make Span Q lighter' without naming any structural feature. | Your ratios (`50`, `40`, `35`) and ranking are exact! Specify WHICH physical part of Span Q you would redesign—both to trim mass safely and protect its midspan splice. | ambiguous_clarification_requested (concrete structural redesign feature needed) |
| Access barrier | Mental multi-digit division (`1,750 ÷ 50`, `1,280 ÷ 32`) slows down engineering analysis. | Use the on-screen four-function calculator right beside the table—we are testing your structural ratio reasoning, not long-division speed! | access_barrier_logged (calculator + structured ratio table enabled) |

---
## Grade 8 — Set a sensor trigger (`aivo.engineering.8.build-sensor-circuit`)
- **Packet ID**: `review-packet.engineering.8` · **Packet Digest**: `d665a38e70c1dff9…` · **Content Digest**: `460d37f09b2194c0…`
- **Objective ID**: `u.engineering.aivo.circuits.8.build-sensor-circuit` · **Descriptor**: Build a light- or heat-sensing circuit with an LDR or thermistor that switches an output
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Kai (synthetic learner) — 13-year-old who builds neat breadboard circuits and sometimes assumes a falling NTC resistance automatically makes divider output voltage fall too.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.engineering.09`, `blind-pair.engineering.10`
- **Illustrative Classroom Task**: Calculate `V_out` at 25°C, 30°C, and 35°C for a top-leg NTC thermistor divider, write the comparator trigger rule for 30°C, and verify edge voltages.
- **Aivo Served Sequence**: Forge models an LDR hallway lamp voltage divider, guides fixing an inverted moisture-sensor trigger, scores an independent NTC thermistor cooling-fan calculation & edge test, transfers to hysteresis anti-flicker design, and checks retention on a frost heater.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Computes `25°C = 2.00 V`, `30°C = 2.50 V`, `35°C = 3.125 V`; sets `Fan ON when V_out >= 2.50 V`; verifies `2.45 V -> OFF`, `2.50 V -> ON`, `2.55 V -> ON`. | Exact voltage-divider math and crisp edge verification! Computing all three voltages proved `V_out` climbs with temperature in top-leg NTC wiring. | scored_independent_check: mastered_candidate (aivo.engineering.8.build-sensor-circuit) |
| Realistic misconception | Computes `2.00 V`, `2.50 V`, `3.125 V` accurately, then writes `Fan ON when V_out <= 2.50 V` because 'NTC resistance drops when hot.' | Your three voltage calculations (`2.00 V`, `2.50 V`, `3.125 V`) are 100% right! Look directly at your own numbers as temperature heats from `25°C` to `35°C`: does `V_out` climb UP toward `3.125 V` or drop DOWN? Which inequality turns ON at `2.50 V` and `3.125 V`? | misconception_logged: ignores_divider_direction_or_skips_edge_voltage_testing (routed to 0-5V shaded bar) |
| Assisted | Flips rule to `V_out >= 2.50 V` after plotting `2.00 V`, `2.50 V`, and `3.125 V` on the `0–5 V` shaded zone bar. | Plotting your own numbers on the voltage bar locked in the direction cleanly! Next we'll calibrate a fresh sensor trigger solo. | guided_assisted: voltage_bar_scaffold_used (excluded from independent mastery) |
| Ambiguous | Computes all three voltages and writes 'set trigger at 2.5 V' without specifying `>=` vs `<=` or edge outputs. | Your `2.50 V` threshold value is exact! Finish the spec by stating whether the fan turns ON above or below `2.50 V` and predicting `2.45 V`, `2.50 V`, and `2.55 V`. | ambiguous_clarification_requested (comparator direction and edge predictions pending) |
| Access barrier | Reading dense circuit symbols (`kΩ`, `V_ref`, `R_therm`) causes visual tracking strain. | Switching schematic labels to high-contrast large print with explicit spoken terms ('10 kilohms', 'thermistor resistance') and an inline calculator. | access_barrier_logged (large-print circuit labels + verbose audio math enabled) |

---
## Grade 9 — Analyze a global challenge for major problems (`ngss.hs-ets1-1.stem`)
- **Packet ID**: `review-packet.engineering.9` · **Packet Digest**: `92291462ee017d1e…` · **Content Digest**: `fc23c9bb7abf9219…`
- **Objective ID**: `u.engineering.ngss.hs-ets1-1` · **Descriptor**: Probe a major global challenge to set qualitative and quantitative criteria and constraints for solutions meeting societal needs and wants.
- **Course / Offering**: `elective` (Introduction to Engineering Design / STEM Engineering Foundations) · **Placement**: `elective_course_scoped`
- **Synthetic Learner**: Rosa (synthetic learner) — 14-year-old enrolled in Intro to Engineering Design who proposes creative technical specs and is learning to weigh local economics and ecological constraints explicitly.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.engineering.10`, `blind-pair.engineering.11`
- **Illustrative Classroom Task**: Decompose off-grid post-harvest produce spoilage into one scoped engineering subproblem with prioritized quantitative/qualitative criteria, multi-domain constraints, and a trade-off defense.
- **Aivo Served Sequence**: Forge models rural drinking-water scoping, guides urban heat-island bus shelters, scores an independent off-grid produce-cooling brief, transfers to a tidal-marsh footbridge priority audit, and checks retention on a river plastic skimmer.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Scopes a `100 kg` passive clay-sand evaporative cooler; Quantitative: `>= 10°C` drop below `38°C`, extends tomato freshness from `2` to `>= 6 days`; Qualitative: waist-height front door prevents bruising, uses locally sourced clay/sand repairable without imported parts; Constraints: `<= $120`, zero grid power, `<= 15 L/day` non-potable water cap; prioritizes water conservation in dry seasons even if cooling holds at `9°C` instead of `12°C`. | Grounded, human-centered engineering analysis! You scoped a realistic subproblem, balanced quantitative thermodynamics with local repairability, and defended a crisp water-vs-cooling priority. | rubric_artifact_or_model: level_2_independent (ngss.hs-ets1-1.stem; elective_course_scoped) |
| Realistic misconception | Proposes 'install electric air-conditioned shipping containers on every farm so produce stays at 4°C forever.' | Holding `4°C` would definitely preserve tomatoes! Check the brief's real-world boundaries: these small rural farms have NO electrical grid and tight household budgets. What passive or off-grid subproblem respects zero-grid power and local affordability while still cutting spoilage dramatically? | misconception_logged: ignores_local_economic_infrastructure_and_environmental_constraints (routed to constraint-feasibility audit) |
| Assisted | Reframes around a small solar-fan shaded chamber with explicit `$150` budget and repairability criteria after using the Weighted Decision Priority Matrix. | Now your brief matches real farm conditions AND defines clear testable specs! Next we will analyze a fresh community brief solo. | guided_assisted: priority_matrix_scaffold_used (excluded from independent mastery) |
| Ambiguous | Writes strong quantitative temperature targets and cost constraints accurately, but omits qualitative criteria and trade-off prioritization. | Your quantitative cooling and budget targets are rock solid! Add two remaining pieces: two qualitative usability/maintenance criteria for local farmers, and one prioritized trade-off between competing goals. | ambiguous_clarification_requested (qualitative criteria and trade-off defense needed) |
| Access barrier | Sorting five multi-part requirements simultaneously in a blank text box causes working-memory overload. | Opening the 5-tab HS-ETS1-1 specification organizer with audio read-aloud and voice dictation so you tackle one dimension at a time. | access_barrier_logged (tabbed specification organizer + voice dictation enabled) |

---
## Grade 10 — Allow a margin above the design load (`aivo.engineering.10.apply-safety-factor`)
- **Packet ID**: `review-packet.engineering.10` · **Packet Digest**: `b5b67096bc164017…` · **Content Digest**: `7d456cdc46eec1cb…`
- **Objective ID**: `u.engineering.aivo.structures.10.apply-safety-factor` · **Descriptor**: Design a footbridge model with a safety factor of two, writing down every load assumption
- **Course / Offering**: `elective` (Principles of Engineering / Structural & Mechanical Engineering I) · **Placement**: `elective_course_scoped`
- **Synthetic Learner**: Ben (synthetic learner) — 15-year-old enrolled in Principles of Engineering who calculates ratios accurately once given a total, and sometimes drops dead weight or dynamic allowances when reading dense specs.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.engineering.11`, `blind-pair.engineering.12`
- **Illustrative Classroom Task**: Compute itemized working load (`Dead + Live + 20% Dynamic`) and `FoS = 2.0` ultimate capacity for a footbridge model, pick the compliant kit under `$15`, and document one explicit load assumption.
- **Aivo Served Sequence**: Forge models balsa footbridge FoS ledger, guides catching an omitted 20 N shelf-plank dead load, scores an independent 3-kit footbridge FoS + budget selection, transfers to life-safety vs low-risk FoS judgment, and checks retention on a railing post audit.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Computes Dynamic = `3.6 N`, Working Load = `4.0 + 18.0 + 3.6 = 25.6 N`, Required Ultimate = `51.2 N`; FoS: Kit A `1.72`, Kit B `2.19`, Kit C `3.32`; selects Kit B (`$13.50 <= $15`); documents assumption that all basswood joints cure 24 h under dry indoor conditions with centered loading. | Transparent, audit-ready engineering spec! Every load term is itemized, Kit B satisfies both `FoS >= 2.0` and the `$15` cap, and your joint-curing assumption makes the limit verifiable. | rubric_artifact_or_model: level_2_independent (aivo.engineering.10.apply-safety-factor; elective_course_scoped) |
| Realistic misconception | Computes `18.0 × 2 = 36.0 N` and picks Kit A (`44.0 N`, `$9.00`) because 'it beats 36 N and saves $4.50.' | Doubling `18 N` to `36 N` handles the static blocks alone—now check the two extra lines in our brief! Add the bridge's own `4.0 N` Dead Load AND the `20%` Dynamic Step Allowance (`3.6 N`), then divide Kit A's `44.0 N` by that full working load to see its true FoS. | misconception_logged: omits_dead_or_dynamic_loads_or_adds_fixed_constant_instead_of_ratio (routed to 4-line Load Ledger) |
| Assisted | Recalculates `25.6 N` and `51.2 N` and switches to Kit B (`FoS = 2.19`) after completing the 4-line Load Ledger. | That ledger caught both hidden loads cleanly and saved you from an under-margined kit! Next we will size a fresh load spec solo. | guided_assisted: load_ledger_scaffold_used (excluded from independent mastery) |
| Ambiguous | Computes `25.6 N`, `51.2 N`, and selects Kit B accurately, without writing any documented load/fabrication assumption. | Your math (`25.6 N`, `51.2 N`, Kit B at `FoS = 2.19`) is spot-on! Finish the engineering record by writing down ONE explicit assumption (about wood moisture, joint gluing, or load placement) that must hold for Kit B to stay safe. | ambiguous_clarification_requested (explicit documented assumption needed) |
| Access barrier | Percentage arithmetic (`20% of 18.0`) plus multiple division steps triggers math-anxiety fatigue. | Use the built-in scientific calculator beside each row of the Load Ledger—focus on capturing every load cleanly and verifying `Capacity ÷ Total Working Load >= 2.0`. | access_barrier_logged (calculator + structured ledger rows enabled) |

---
## Grade 11 — Locate bending demand along a beam (`aivo.engineering.11.draw-moment-diagrams`)
- **Packet ID**: `review-packet.engineering.11` · **Packet Digest**: `7d918dc7a3b9d46d…` · **Content Digest**: `bdb5e93c3d1d34f2…`
- **Objective ID**: `u.engineering.aivo.structures.11.draw-moment-diagrams` · **Descriptor**: Draw shear and bending-moment diagrams for a simply supported beam and predict where it fails
- **Course / Offering**: `elective` (Structural Analysis & Civil Engineering / Honors Engineering Mechanics) · **Placement**: `elective_course_scoped`
- **Synthetic Learner**: Omar (synthetic learner) — 16-year-old enrolled in Structural Analysis who draws symmetric diagrams swiftly yet sometimes splits off-center beam reactions 50/50 out of habit.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.engineering.12`, `blind-pair.engineering.13`
- **Illustrative Classroom Task**: Solve reactions, construct V(x) and M(x) diagrams for a 5 m beam with a 150 N load at x = 2 m, locate the critical section (`x = 2 m`, `180 N·m`), and identify tension vs compression fibers.
- **Aivo Served Sequence**: Forge models symmetric 4 m beam V/M diagrams, guides asymmetric 6 m proof (`x = 2 m` beats midspan), scores an independent 5 m timber beam analysis, transfers to a dual-load 6 m girder, and checks retention via inverse shear reading.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Solves `R_B = 300/5 = 60 N`, `R_A = 90 N`; specifies `V = +90 N` `[0,2)` and `-60 N` `(2,5]` crossing zero at `x = 2 m`; calculates `M(0) = 0`, `M(2) = 180 N·m`, `M(5) = 0`; locates critical section at `x = 2 m` with bottom timber fibers in tension and top in compression. | Complete structural mechanics analysis! Your equilibrium, shear zero-crossing, moment closure, and tension-fiber identification align seamlessly. | rubric_artifact_or_model: level_2_independent (aivo.engineering.11.draw-moment-diagrams; elective_course_scoped) |
| Realistic misconception | Sets `R_A = 75 N` and `R_B = 75 N`, claiming peak bending is `187.5 N·m` at midspan `x = 2.5 m`. | Check rotational balance around Pin A (`ΣM_A = 0`)! The `150 N` load pushes down `2 m` away from A (clockwise torque `150 × 2 = 300 N·m`), while Roller B pushes up `5 m` away (`5 × R_B`). Solve `5 × R_B = 300` first—does Support A carry more than Support B? | misconception_logged: assumes_maximum_moment_always_sits_at_midspan_or_splits_reactions_50_50 (routed to ΣM_A equilibrium step) |
| Assisted | Recalculates `R_B = 60 N`, `R_A = 90 N`, and `M(2) = 180 N·m` after working through the `ΣM_A = 0` worksheet. | Now your moment closes right back to `0` at `x = 5 m` (`180 - 60×3 = 0`)! Next we'll run a fresh asymmetric beam solo. | guided_assisted: equilibrium_worksheet_used (excluded from independent mastery) |
| Ambiguous | Computes `R_A = 90 N`, `R_B = 60 N`, `M_max = 180 N·m` at `x = 2 m` accurately without specifying top vs bottom fiber tension. | Your reactions and `180 N·m` peak at `x = 2 m` are exact! Complete part 4: as this beam sags downward under the load, which face (top or bottom) stretches in tension? | ambiguous_clarification_requested (tension/compression fiber identification pending) |
| Access barrier | Drawing clean straight V/M diagram segments with a mouse causes motor fatigue. | Enter your exact interval endpoints in the structured Vertex Table (`x`, `V`, `M`)—it automatically plots your own numbers cleanly so we evaluate your mechanics reasoning directly. | access_barrier_logged (keyboard Vertex Table auto-plotter enabled) |

---
## Grade 12 — Build and test a structure from a brief (`aivo.engineering.12.capstone-structure-build`)
- **Packet ID**: `review-packet.engineering.12` · **Packet Digest**: `0b57ffb5cf31eba1…` · **Content Digest**: `1700f1ca28973a47…`
- **Objective ID**: `u.engineering.aivo.structures.12.capstone-structure-build` · **Descriptor**: Design, analyze, build and load-test a structure to a written brief, documenting every stage
- **Course / Offering**: `elective` (Engineering Design & Development Capstone / Senior Structural Engineering) · **Placement**: `elective_course_scoped`
- **Synthetic Learner**: Keiko (synthetic learner) — 17-year-old enrolled in Senior Engineering Capstone who builds clean prototypes and is strengthening systematic root-cause documentation and repeatable verification plans.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.engineering.13`
- **Illustrative Classroom Task**: Complete a 4-stage capstone audit and Iteration 2 engineering dossier for a 60 cm acoustic-panel roof truss whose Iteration 1 pulled out at the center bottom tension splice at 41 N.
- **Aivo Served Sequence**: Forge models a 50 cm relief-footbridge Iteration 1->2 dossier, guides auditing an incomplete cantilever-boom log, scores an independent 60 cm roof-truss capstone dossier, transfers to an overheating solar irrigation pump, and checks retention on outdoor bench weather-proofing assumptions.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Completes 5-row compliance audit (`13 g` and `$3.50` margins left); links bottom butt-joint pull-out to peak midspan tensile bending stress; proposes continuous overlapping lap splice + twin thin birch gusset plates (`+7 g`, `+$1.40` -> `89 g`, `$9.90`) leaving upper chords unchanged; defines repeatable 2-specimen step-load test verifying `25 N` sag `<= 5.0 mm` and ultimate `>= 50 N` (`FoS >= 2.0`). | Publication-grade capstone engineering dossier! Your compliance math, bending-tension root cause, budget-disciplined gusset fix, and repeatable verification protocol close every loop. | rubric_artifact_or_model: level_2_independent (aivo.engineering.12.capstone-structure-build; elective_course_scoped) |
| Realistic misconception | Suggests 'thicken the whole truss frame with double sticks (+22 g) so it holds 60 N easily' without checking the `95 g` limit or pinpointing the bottom tension splice. | Thickening everything would boost raw load—yet check TWO gates in your Compliance Matrix! First, `82 g + 22 g = 104 g` crosses the hard `95 g` ceiling. Second, Iteration 1's upper chords never broke; ONLY the center bottom butt-joint pulled apart in tension! How can you reinforce that exact splice using `<= 13 g`? | misconception_logged: redesigns_unrelated_members_or_ignores_secondary_brief_constraints (routed to Capstone Gate Checklist) |
| Assisted | Revises plan to thin twin gusset plates (`+6 g`) solely at the center bottom splice with full `25 N` sag and `50 N` ultimate checks after using the Capstone Gate Compliance Checklist. | Now your Iteration 2 targets the exact tension joint while respecting every brief cap! Next we'll run a fresh capstone brief audit solo. | guided_assisted: compliance_gate_checklist_used (excluded from independent mastery) |
| Ambiguous | Completes compliance matrix and gusset-plate fix accurately (`+7 g`), then writes 'test it again until it passes' for stage 4. | Your compliance audit, tension analysis, and `+7 g` gusset fix are right on target! Sharpen stage 4 into an audit-ready verification protocol: list exact mass/cost checks, load steps, deflection measurement at `25 N`, and ultimate threshold (`>= 50 N`). | ambiguous_clarification_requested (quantitative verification steps needed) |
| Access barrier | Writing a four-section formal technical report causes severe hand strain. | Fill the crisp 5-row Compliance Matrix checkboxes by keyboard and record a spoken 2-minute engineering design-review brief for stages 2–4! | access_barrier_logged (keyboard compliance matrix + spoken design-review recording enabled) |


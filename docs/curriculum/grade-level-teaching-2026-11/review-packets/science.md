# Teacher Calibration Review Packets — Science (Spark)

> **Status**: `draft_pending_review` — 0 human educator decisions recorded. Synthetic learners and illustrative classroom tasks only (never attributed to real teachers or students).
> **Calibration Authority**: Next Generation Science Standards (NGSS) Performance Expectations K-12; Minnesota Early Childhood Indicators of Progress (ECIPS) early-adoption revision (2028 full MN implementation; developmental curriculum and observation guide only, not an assessment instrument); AIVO K-12 Universe 0.1.0-proposed Middle School Science Practices and Grade 7 MS-LS2-3 companion ecosystems bundle (`aivo.sci.g7.ecosystems-matter-energy` + `ngss.5-PS1-1` particle bridge).
> **Required Specialist Groups**: certified_science_teacher, early_childhood_specialist, special_education_accessibility_specialist, high_school_physics_earth_science_educator

## Rubric Instructions (All 14 Grades)
Mark each of the 8 dimensions **`meets`**, **`revise`**, or **`outside my scope`**:
1. Target and course match · 2. Subject accuracy · 3. Realism of the task · 4. Adequacy of the model · 5. Response-specific feedback · 6. Independent demand · 7. Appropriate register and access · 8. Validity of the recorded claim.
For every **`revise`**, record `itemId`, `exactMismatch`, and `desiredTeachingMove`. Keep disagreements visible and re-verify against the new SHA-256 digest after edits.

---
## Pre-K — Help care for a plant (`aivo.science.prek.tend-a-plant`)
- **Packet ID**: `review-packet.science.prek` · **Packet Digest**: `8be3cad64a72e2c9…` · **Content Digest**: `63d6492af21de629…`
- **Objective ID**: `u.science.aivo.life-science.prek.tend-a-plant` · **Descriptor**: Help water a classroom plant and point to its leaf, stem or flower when each part is named
- **Course / Offering**: `developmental_prek` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Hana (synthetic learner) — 4-year-old who loves watering chores, uses brief spoken phrases plus picture cards, and is learning to differentiate stem from leaf.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.science.01`
- **Illustrative Classroom Task**: During morning helper time, water a potted violet at the soil and point to leaf, stem, and flower when named.
- **Aivo Served Sequence**: Adult-observed care invitation modeling on a spider plant, guiding on a marigold, observing independently on a violet pot, and transferring to an outdoor clear-pot plant with 4-state logging.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Pours a small splash onto the soil, then taps the fuzzy green leaf, green stem, and purple blossom as each is named. | Such careful soil watering—and you found the leaf, stem, and flower all on your own! | adult_observation: independent (observer=teacher, consent=verified, no numeric placement) |
| Realistic misconception | Taps the purple flower when asked for 'stem'. | That's the bright purple flower! Follow the little green stick holding the flower up from the soil—that's the stem. | adult_observation: prompted_reteach_offered (misconception=confuses_stem_with_flower, not scored) |
| Assisted | Points to the stem after the adult slides a finger from the pot rim up to the blossom. | You traced right along that sturdy stem! We'll check our garden shelf again another morning. | adult_observation: prompted (adult gesture cue logged separately) |
| Ambiguous | Smells the flower happily and walks over to the block rug without responding to the part prompts. | Enjoying that nice garden scent! We can check on our plants again tomorrow whenever you'd like. | adult_observation: not_observed (unobserved turn never scored) |
| Access barrier | Watering pitcher is too heavy for one-handed grip. | Let's use this light squeeze dropper, or you can point right where you want me to pour the water! | access_barrier_logged (adapted dropper/partner-directed pouring provided) |

---
## K — Care for land, water, air, and living things (`ngss.k-ess3-3`)
- **Packet ID**: `review-packet.science.k` · **Packet Digest**: `d22b7aa4db84fd5b…` · **Content Digest**: `50c31102c017e5d4…`
- **Objective ID**: `u.science.ngss.k-ess3-3` · **Descriptor**: Share ideas for lessening the harm people cause to local land, water, air, or living things.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Theo (synthetic learner) — 5-year-old who cares deeply about animals and likes picture-choice stories, though he sometimes gives 'recycle' as his default answer for every environmental question.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.science.01`, `blind-pair.science.02`
- **Illustrative Classroom Task**: Examine a woodland trail picture showing trampled wildflowers and communicate one action that protects the plants and frogs.
- **Aivo Served Sequence**: Spark models creek litter runoff, guides saving sink water, checks woodland trail protection independently, transfers to playground air quality, and checks delayed paper reuse.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Taps the 'Stay on the path' card and says 'Walk on the rocks so the little frogs keep their hiding flowers.' | Spot on! Staying on the gravel path protects both the wildflowers and the frogs hiding underneath. | scored_independent_check: mastered_candidate (ngss.k-ess3-3) |
| Realistic misconception | Selects 'Turn off the bedroom lights'. | Turning off lights saves electricity at home—great habit! Look back at our forest trail picture: what is getting squished right next to the path, and how can walkers protect those flowers? | misconception_logged: offers_unrelated_helper_action (routed to resource-match scene pair) |
| Assisted | Chooses 'Stay on the path' after the prompt zooms onto the footprints on the flowers. | Zooming in on those footprints showed how staying on the trail keeps the plants safe! Next time you'll match a brand-new scene solo. | guided_assisted: visual_zoom_cue_used (excluded from independent mastery) |
| Ambiguous | Says 'help the frogs!' without naming an action. | Helping the frogs is our goal! What should the hikers do with their feet so the frogs' flower patch stays safe? | ambiguous_clarification_requested (prompted for specific action) |
| Access barrier | Cannot read text labels beneath the three action cards. | Tap the speaker button on each card—I'll read every choice aloud while the pictures stay clear. | access_barrier_logged (card-by-card audio read-aloud activated) |

---
## Grade 1 — Vibrations make sound (`ngss.1-ps4-1`)
- **Packet ID**: `review-packet.science.1` · **Packet Digest**: `d44cae365c950108…` · **Content Digest**: `87e599a3730c0c5f…`
- **Objective ID**: `u.science.ngss.1-ps4-1` · **Descriptor**: Run investigations you plan yourself to show that vibrating materials make sound and that sound can set materials vibrating.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Owen (synthetic learner) — 6-year-old who notices rubber-band vibrations easily but insists hard metal bells cannot wiggle because metal feels stiff.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.science.02`, `blind-pair.science.03`
- **Illustrative Classroom Task**: Analyze observations of a struck metal triangle touching a suspended bead and explain how sound and vibration are connected.
- **Aivo Served Sequence**: Spark models a plucked rubber band on a shoebox, guides a desk-edge ruler test, independently checks metal-triangle bead evidence, transfers to sound vibrating salt on a bowl, and retains via a kazoo test plan.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Says 'The metal shook really tiny and fast so it made the ring—the bouncing bead proved it, and when the hand stopped it, both stopped.' | Awesome detective work! You used the bouncing bead as evidence that even stiff metal vibrates to make sound. | scored_independent_check: mastered_candidate (ngss.1-ps4-1) |
| Realistic misconception | Selects 'Metal stays completely still when it rings because it looks solid.' | Metal sure looks still to our eyes! Look back at the tiny bead resting against the triangle—what made that bead keep bouncing rapidly until the hand grabbed the metal? | misconception_logged: assumes_rigid_objects_cannot_vibrate (routed to slow-motion indicator view) |
| Assisted | Revises claim to 'the triangle was vibrating tiny fast' after viewing slow-motion footage of the bouncing bead. | Seeing it in slow motion showed those tiny shakes clearly! Next check gives you a fresh vibrating instrument solo. | guided_assisted: slow_motion_cue_used (excluded from independent mastery) |
| Ambiguous | Writes 'the bead bounced.' | Good observation! What does that bouncing bead tell us about what the metal triangle was doing while it rang? | ambiguous_clarification_requested (prompted to connect evidence to claim) |
| Access barrier | Deaf learner cannot hear the chime audio clip. | Turn on Captions + Vibration Meter—watch the bead bounce and the sound-wave bar rise together as the chime rings, then both drop flat when grabbed. | access_barrier_logged (visual waveform + captions enabled; construct 100% preserved) |

---
## Grade 2 — Describe and classify materials by properties (`ngss.2-ps1-1`)
- **Packet ID**: `review-packet.science.2` · **Packet Digest**: `550702701e438595…` · **Content Digest**: `8cedb24b58b47e89…`
- **Objective ID**: `u.science.ngss.2-ps1-1` · **Descriptor**: Investigate different kinds of materials, then describe and sort them by properties you can observe.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Mei (synthetic learner) — 7-year-old who enjoys grouping objects creatively by theme ('bathroom things', 'kitchen things') and needs practice switching to testable physical properties.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.science.03`, `blind-pair.science.04`
- **Illustrative Classroom Task**: Use recorded water-drop and flashlight tests to sort four household materials first by absorbency and then re-sort the same four by light transmission.
- **Aivo Served Sequence**: Spark models rough/smooth texture on four swatches, guides flexibility sorting on four lab items, checks two-property reclassification on glass/sponge/frosted-plastic/spoon, transfers to lunchbox liner selection, and retains via a 4-property mystery-material lookup.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Places sponge alone under absorbent (other 3 waterproof), then moves glass + frosted plastic to lets-light-through and sponge + spoon to blocks-light. | Spot-on reclassification! You showed how the same four materials regroup differently depending on which property we test. | scored_independent_check: mastered_candidate (ngss.2-ps1-1) |
| Realistic misconception | Groups sponge and steel spoon together for part (a) saying 'both go in the kitchen sink.' | Both do live near a kitchen sink! Check the water-drop column in our test table, though—when water hits the steel spoon, does it soak in like the sponge, or bead right off? | misconception_logged: sorts_by_object_use_instead_of_property (routed to property-test column check) |
| Assisted | Moves steel spoon to waterproof after checking the water-drop column icon. | Reading the water-drop observation put the spoon right into waterproof! Next check will use a fresh set of test cards solo. | guided_assisted: column_icon_cue_used (excluded from independent mastery) |
| Ambiguous | Sorts part (a) accurately and leaves part (b) unchanged. | Your water-absorbency sort is clean! Now look at the second test column—how does light behave on each of the four materials? | ambiguous_incomplete_response (prompted for second-property re-sort) |
| Access barrier | Finds dragging 4 cards twice across bins tedious on a switch device. | Use the simple 'Group 1 / Group 2' toggle buttons beside each material row so you can classify cleanly with one press. | access_barrier_logged (button-toggle classification enabled) |

---
## Grade 3 — Season-by-season weather data (`ngss.3-ess2-1`)
- **Packet ID**: `review-packet.science.3` · **Packet Digest**: `7ed2a53480987718…` · **Content Digest**: `37122f8b5bff0dd6…`
- **Objective ID**: `u.science.ngss.3-ess2-1` · **Descriptor**: Organize weather data into tables and graphs that describe the conditions typically expected in a particular season.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Mateo (synthetic learner) — 8-year-old who builds neat bar graphs but tends to answer seasonal questions from his own hometown's cold winters instead of checking the given city's chart.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.science.04`, `blind-pair.science.05`
- **Illustrative Classroom Task**: Graph Miami's seasonal rainfall from a data table and describe both its rainfall and temperature patterns citing numbers.
- **Aivo Served Sequence**: Spark models Portland's wet-winter/dry-summer pattern, guides graphing Chicago's temperatures, independently checks Miami's rainfall graph and pattern summary, transfers to a Southern Hemisphere July packing decision, and retains on a two-condition festival chart.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Plots bars at 6, 11, 24, 19 and writes 'Summer is rainiest at 24 inches, winter is driest at 6 inches, and it stays warm from 76°F to 90°F all year.' | Accurate graph and rock-solid evidence—you read Miami's actual numbers instead of guessing from another place's weather! | scored_independent_check: mastered_candidate (ngss.3-ess2-1) |
| Realistic misconception | Plots the rainfall bars accurately but writes 'Winter is freezing cold and snowy.' | Your rainfall bars (6, 11, 24, 19) are exact! Check the Winter temperature cell in Miami's table—does 76°F match freezing snow, or warm T-shirt weather? | misconception_logged: ignores_data_in_favor_of_prior_stereotypes (routed to table-reading verification) |
| Assisted | Updates summary to 'warm 76°F winter' after reading the highlighted Winter temperature cell. | Checking the table caught that warm 76°F winter right away! Next time we'll read a fresh city's chart solo. | guided_assisted: table_cell_cue_used (excluded from independent mastery) |
| Ambiguous | Plots all four bars and writes 'It rains different amounts.' | Your bar graph looks crisp! Name which season gets the most rain and which gets the least, using the exact inch numbers from your graph. | ambiguous_clarification_requested (prompted for quantitative citation) |
| Access barrier | Struggles dragging bar tops precisely to 24 on a touch trackpad. | Tap the bar and use the Up/Down arrow keys (or +1/-1 buttons) to step right onto 24 inches. | access_barrier_logged (keyboard/button bar-height stepping enabled) |

---
## Grade 4 — Weathering and erosion (`ngss.4-ess2-1`)
- **Packet ID**: `review-packet.science.4` · **Packet Digest**: `2d3af164bd069378…` · **Content Digest**: `2cea2fc6aa0010fc…`
- **Objective ID**: `u.science.ngss.4-ess2-1` · **Descriptor**: Observe or measure to gather evidence of weathering's effects or how fast water, ice, wind, or plants cause erosion.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Chloe (synthetic learner) — 9-year-old who reads data tables accurately but routinely mixes up the words weathering and erosion.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.science.05`, `blind-pair.science.06`
- **Illustrative Classroom Task**: Interpret a 3-slope runoff measurement table (5°, 15°, 30°), name a controlled variable, and classify sediment transport as weathering or erosion.
- **Aivo Served Sequence**: Spark models bare vs rooted grass stream tables, guides sorting freeze-thaw vs coastal wind, independently checks a 3-slope runoff dataset, transfers to glacial grooves and boulders, and retains with a coastal dune-grass measurement plan.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Writes '(a) Steeper slopes lost way more soil—35 g at 5°, 110 g at 15°, and 290 g at 30°; (b) They poured 1 liter of water on every tray; (c) Erosion, because water carried the soil away.' | Data-backed, fair-test smart, and nailed erosion as sediment movement! | scored_independent_check: mastered_candidate (ngss.4-ess2-1) |
| Realistic misconception | Answers (a) and (b) accurately but writes 'weathering' for part (c). | Your slope trend (35 g -> 290 g) and fair-test check (1 liter) are sharp! For part (c), ask whether the loose soil broke down from solid rock or MOVED down the ramp into the basin—which process moves sediment? | misconception_logged: conflates_weathering_and_erosion (routed to 2-stage break-then-move visual) |
| Assisted | Corrects part (c) to 'erosion' after viewing the 2-stage animation. | Seeing breaking happen first and moving happen second makes erosion stand out! Next check tests a new landform solo. | guided_assisted: two_stage_animation_used (excluded from independent mastery) |
| Ambiguous | Writes 'steep lost more' for part (a) without numbers. | You spotted the right direction! Add at least two gram or channel-depth numbers from the table to back up your claim. | ambiguous_clarification_requested (prompted for quantitative evidence) |
| Access barrier | Struggles typing all three sub-answers in a single open text box. | Switch to the three separate A / B / C cards with microphone dictation so you can answer one piece at a time. | access_barrier_logged (chunked response cards + voice input enabled) |

---
## Grade 5 — Particle model of matter (`ngss.5-ps1-1`)
- **Packet ID**: `review-packet.science.5` · **Packet Digest**: `86988a0de2fc7d03…` · **Content Digest**: `9b00d908f984a238…`
- **Objective ID**: `u.science.ngss.5-ps1-1` · **Descriptor**: Build a model showing that matter consists of particles far too small to see.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Kieran (synthetic learner) — 10-year-old who understands solids and liquids well but expects a sealed bag to get lighter once baking soda turns into invisible gas.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.science.06`, `blind-pair.science.07`
- **Illustrative Classroom Task**: Build a before-and-after particle model for baking soda fizzing inside a sealed 75 g bag and explain why the scale stays at 75 g.
- **Aivo Served Sequence**: Spark models dissolved salt conservation (110 g), guides pumped basketball mass (580 -> 586 g), independently checks sealed baking-soda/vinegar particle conservation (75 g, aligned with `ngss.5-PS1-1` bridge discipline), transfers to kitchen cinnamon diffusion, and retains with sealed melting ice (240 g).

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Places spread-out gas particles throughout the puffed bag in Panel 2 and writes 'The powder turned into invisible gas particles that still weigh the same, and the sealed bag kept every particle inside so it stayed 75 g.' | Spot-on particle model! Showing the unseen gas particles trapped inside explains the steady 75 g reading cleanly. | rubric_artifact_or_model: level_2_independent (ngss.5-ps1-1) |
| Realistic misconception | Leaves the inflated space empty and writes 'The powder disappeared into air so nothing is inside the puffed part.' | Look at how tightly the bag puffed outward—and look at the scale staying right at 75 g instead of dropping to 50 g! What invisible particles are pushing the plastic walls apart and supplying those missing 25 grams? | misconception_logged: believes_dissolved_or_gaseous_matter_has_no_mass (routed to capped-syringe compression check) |
| Assisted | Adds dispersed gas particles after feeling trapped air push back in the syringe analogy. | Adding those unseen gas dots explains both the puffed walls and the 75 g reading! Next time we'll model a fresh closed-container change solo. | guided_assisted: syringe_analogy_used (excluded from independent mastery) |
| Ambiguous | Draws gas dots inside the bag but writes only 'it stayed 75 g.' | Your particle diagram looks great! Add one sentence explaining why those invisible gas particles kept the scale at 75 g. | ambiguous_clarification_requested (prompted for written/spoken link) |
| Access barrier | Finds stamping individual dots with a mouse slow due to motor fatigue. | Use the 'Add 5 Gas Particles' keyboard button or pick from the four particle-layout cards and explain your pick aloud. | access_barrier_logged (batch-stamp / card-select + voice mode enabled) |

---
## Grade 6 — Evidence or opinion? (`aivo.science.6.sort-evidence-from-opinion`)
- **Packet ID**: `review-packet.science.6` · **Packet Digest**: `e84d7fa299dfd0bd…` · **Content Digest**: `0ffd725b77433cf5…`
- **Objective ID**: `u.science.aivo.science-practices.6.sort-evidence-from-opinion` · **Descriptor**: Distinguish evidence from opinion and inference when evaluating a science claim in a short article
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Jalen (synthetic learner) — 11-year-old who spots blatant opinions quickly but frequently labels plausible scientific inferences as direct evidence whenever technical vocabulary appears.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.science.07`, `blind-pair.science.08`
- **Illustrative Classroom Task**: Classify three statements from a bamboo-vs-paper straw investigation as Evidence, Inference, or Opinion and explain why the fiber-absorption claim is an inference.
- **Aivo Served Sequence**: Spark models a library solar trial, guides monarch-milkweed notebook sorting, checks straw-soak statements independently, transfers to auditing a sports-drink ad, and retains with fossil trackway notes.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Tags 1 = Evidence, 2 = Inference, 3 = Opinion, and writes 'Statement 2 is inference because the lab measured bending under 20 g, not water soaking into plant fibers—it explains WHY based on the test.' | Sharp scientific reading! Spotting what was actually measured versus what was inferred to explain it is the heart of evaluating science claims. | scored_independent_check: mastered_candidate (aivo.science.6.sort-evidence-from-opinion) |
| Realistic misconception | Tags 1 = Evidence, 2 = Evidence, 3 = Opinion. | You spotted Evidence (1) and Opinion (3) cleanly! Look closely at Statement 2 again using our Camera Test: did the experiment actually measure dense plant fibers absorbing water, or did the writer infer that cause from the bending test? | misconception_logged: equates_scientific_jargon_with_evidence (routed to Camera Test comparison) |
| Assisted | Changes Statement 2 to Inference after applying the Camera Test. | The Camera Test separated direct measurement from explanation cleanly! Next check will test a brand-new article without the checklist. | guided_assisted: camera_test_cue_used (excluded from independent mastery) |
| Ambiguous | Tags 1 = Evidence, 2 = Inference, 3 = Opinion with blank justification. | All three tags match! Add one brief sentence telling what makes Statement 2 an inference instead of raw evidence. | ambiguous_clarification_requested (prompted for justification) |
| Access barrier | Decoding dense scientific phrases slows comprehension of the three statements. | Tap Play beside each numbered statement to listen aloud at your preferred pace—we are assessing your science judgment, not reading speed. | access_barrier_logged (sentence-level audio playback activated) |

---
## Grade 7 — Patterns, outliers, and error (`aivo.science.7.find-patterns-and-error`)
- **Packet ID**: `review-packet.science.7` · **Packet Digest**: `8df5c3cab9cf009b…` · **Content Digest**: `51759abe64aa58eb…`
- **Objective ID**: `u.science.aivo.science-practices.7.find-patterns-and-error` · **Descriptor**: Identify patterns, outliers and likely sources of error in a data set and describe how the error could change the conclusion
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Samir (synthetic learner) — 12-year-old who computes averages quickly on a calculator and previously completed the companion Grade 7 Spark ecosystems MS-LS2-3 bundle (`aivo.sci.g7.ecosystems-matter-energy` + `ngss.5-PS1-1` bridge), but tends to average outliers blindly.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.science.08`, `blind-pair.science.09`
- **Illustrative Classroom Task**: Analyze a 4-depth pond dissolved-oxygen dataset with one 14.2 mg/L spike at 2.5 m, explain a plausible error source, calculate how leaving it unflagged distorts the mean, and decide whether the depth pattern survives.
- **Aivo Served Sequence**: Spark models a pendulum double-swing outlier, guides a mug-cooling probe slip, independently checks pond dissolved-oxygen data (cross-referenced with companion Grade 7 MS-LS2-3 ecosystems bundle `aivo.sci.g7.ecosystems-matter-energy` + bounded pond model & accessible relationship editor + `ngss.5-PS1-1` bridge without cross-crediting), transfers to systematic untared-scale offset, and retains on overlapping plant-height uncertainty.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Identifies decreasing oxygen with depth, flags 14.2 mg/L at 2.5 m ('maybe an air bubble or sensor glitch'), computes unflagged mean 8.73 mg/L vs 6.0 mg/L, and concludes the downward depth trend clearly holds. | Thorough data skepticism—you caught how one unflagged spike inverted the 2.5 m mean, documented a realistic field error, and kept the real depth trend clear! | rubric_artifact_or_model: level_2_independent (aivo.science.7.find-patterns-and-error; distinct from companion aivo.sci.g7.ecosystems-matter-energy credit) |
| Realistic misconception | Computes 8.73 mg/L for 2.5 m and writes 'Oxygen drops at 1.5 m, jumps highest at 2.5 m, then drops again.' | Your arithmetic (5.9 + 14.2 + 6.1) ÷ 3 = 8.73 is exact! Now look across the three individual trials at 2.5 m: 5.9, 14.2, and 6.1. Does 14.2 fit the other two readings at 2.5 m—and what happens to the 2.5 m center if you compare the median instead of the mean? | misconception_logged: averages_unflagged_outlier_blindly (routed to mean-vs-median dot plot) |
| Assisted | Flags 14.2 mg/L and notes the median is 6.1 mg/L after inspecting the dot plot. | Comparing mean vs median exposed that single spike right away! Next check gives you a fresh field table completely solo. | guided_assisted: dot_plot_median_scaffold (excluded from independent mastery) |
| Ambiguous | Writes '14.2 is an outlier so delete it.' | You spotted the exact outlier (14.2 mg/L)! Explain what realistic lab error could have produced 14.2, and tell why scientists flag and document it rather than silently erasing it. | ambiguous_clarification_requested (prompted for error source + transparent flagging) |
| Access barrier | Dense 12-number table causes visual crowding when scanning rows. | Toggle 'Row Focus' to inspect one depth row at a time with read-aloud and open the built-in calculator. | access_barrier_logged (row-focus table view + calculator enabled) |

---
## Grade 8 — Two models, one phenomenon (`aivo.science.8.compare-competing-models`)
- **Packet ID**: `review-packet.science.8` · **Packet Digest**: `a1382690469086f3…` · **Content Digest**: `c8b46f662be2e918…`
- **Objective ID**: `u.science.aivo.science-practices.8.compare-competing-models` · **Descriptor**: Compare two competing models of the same phenomenon and argue from evidence which one explains more observations
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Tessa (synthetic learner) — 13-year-old who builds persuasive claims from evidence but regularly stops after picking the better model without identifying any limitation of that model.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.science.09`, `blind-pair.science.10`
- **Illustrative Classroom Task**: Evaluate the Distance vs Axial-Tilt models of Earth's seasons against four astronomical observations, refuting the weaker model and naming a limitation of the stronger diagram.
- **Aivo Served Sequence**: Spark models thermal conduction vs temperature on brass/pine blocks, guides autumn-leaf models, independently checks Distance vs Axial-Tilt season models, transfers to designing a discriminating yeast-rise test, and retains on antibiotic replica plating.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Chooses Model Y (Tilt), cites opposite July seasons in Canada/Australia and July being farther (152M km) as refuting Model X, and notes Model Y omits ocean currents and elevation effects on local temperature. | Airtight scientific argument—you paired direct refutations of Model X with an honest boundary on what the simple tilt model leaves out! | rubric_artifact_or_model: level_2_independent (aivo.science.8.compare-competing-models) |
| Realistic misconception | Chooses Model X saying 'being closer to the Sun makes summer warmer, just like stepping closer to a fireplace.' | The fireplace analogy makes intuitive sense—now check it directly against Observation 2: in July, Earth is 152 million km from the Sun (FARTHER than in January's 147 million km), AND Australia has winter at the exact same moment Canada has summer! Which model handles both facts? | misconception_logged: ignores_contradictory_empirical_observations (routed to row-by-row check/cross evidence grid) |
| Assisted | Switches to Model Y and cites Obs 1 & 2 after filling in the check/cross grid. | Mapping each observation into the grid exposed the exact contradiction in Model X! Next check runs solo on a fresh phenomenon. | guided_assisted: evidence_grid_scaffold (excluded from independent mastery) |
| Ambiguous | Chooses Model Y and cites Obs 1 and 2 thoroughly, but omits any limitation. | Your refutation of Model X is spot on! Add one sentence naming something that even this simple tilt model simplifies or leaves out (such as scale, ocean currents, or mountain elevation). | ambiguous_incomplete_response (prompted for model limitation) |
| Access barrier | Dense 4-observation text block triggers visual fatigue. | Switch to 'Card-by-Card Compare' to test one observation at a time with read-aloud enabled. | access_barrier_logged (card-by-card comparison + audio playback activated) |

---
## Grade 9 — Analyze motion using Newton's second law (`ngss.hs-ps2-1`)
- **Packet ID**: `review-packet.science.9` · **Packet Digest**: `1a38cdc9c6f709ad…` · **Content Digest**: `d96210185de666c8…`
- **Objective ID**: `u.science.ngss.hs-ps2-1` · **Descriptor**: Use data to back the claim that Newton's second law links the net force on a macroscopic object, its mass, and acceleration mathematically.
- **Course / Offering**: `universal` (High School Physics / Physical Science) · **Placement**: `band_sequence_validated`
- **Synthetic Learner**: Devon (synthetic learner) — 14-year-old enrolled in HS Physics who plugs numbers into F = ma accurately when friction is zero, but forgets to subtract opposing forces and thinks balanced forces halt a moving cart.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.science.10`, `blind-pair.science.11`
- **Illustrative Classroom Task**: Analyze warehouse cart data with 6 N friction to show why Alpha (4 kg, 24 N push) and Beta (8 kg, 42 N push) both accelerate at 4.5 m/s², then predict motion when push equals friction.
- **Aivo Served Sequence**: Course-scoped HS Physics (`ngss.hs-ps2-1`). Spark models constant-mass dynamics track, guides constant-force inverse scaling, independently checks friction-included cargo carts + balanced-force constant velocity, transfers to a climbing drone v-t graph, and retains via confounded-variable refutation.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Computes F_net = 18 N (18/4 = 4.5 m/s²) and 36 N (36/8 = 4.5 m/s²), and writes 'When push drops to 6 N, F_net = 0 so a = 0 and Cart Beta keeps rolling smoothly at 4 m/s.' | Flawless Newton's second law analysis—subtracting friction first exposed the exact 2× net-force scaling, and you separated zero acceleration from zero speed! | scored_independent_check: mastered_candidate (ngss.hs-ps2-1; course=HS_Physics) |
| Realistic misconception | Calculates Alpha: 24/4 = 6.0 m/s² and says 'the sensor must be off, and at 6 N push Beta stops immediately.' | Check what else pushes horizontally on each cart besides the motor: 6 N of floor friction pulls backward! Subtract that 6 N opposing arrow to find F_net first—what is (24 − 6) ÷ 4, and if F_net drops to 0 N while rolling at 4 m/s, what does a = 0 mean for speed? | misconception_logged: uses_applied_force_instead_of_net_force (routed to free-body vector sum diagram) |
| Assisted | Recomputes 18/4 = 4.5 m/s² and 36/8 = 4.5 m/s² after summing arrows on the free-body diagram. | Drawing the opposing friction arrow locked F_net right onto the sensor reading! Next check runs solo without the vector prompt. | guided_assisted: free_body_cue_used (excluded from independent mastery) |
| Ambiguous | Writes '18/4 = 4.5 and 36/8 = 4.5; part (b) no acceleration.' | Exact ratios! Clarify part (b) in one sentence: with zero acceleration while already moving at 4 m/s, does Cart Beta stop, slow down, or keep rolling at 4 m/s? | ambiguous_clarification_requested (prompted to interpret a = 0 on moving object) |
| Access barrier | Has difficulty reading superscript units like `m/s²` on a small screen. | Enabled enlarged plain-text unit labels ('meters per second squared') and audio playback for every table cell. | access_barrier_logged (enlarged accessible unit labels activated) |

---
## Grade 10 — Quantify energy changes in a closed system (`ngss.hs-ps3-1`)
- **Packet ID**: `review-packet.science.10` · **Packet Digest**: `ea46ab92aa48cdea…` · **Content Digest**: `dd58ac28aaad6a07…`
- **Objective ID**: `u.science.ngss.hs-ps3-1` · **Descriptor**: Model, computationally, one component's energy change given the other components' energy changes and the flows in and out of the system.
- **Course / Offering**: `universal` (High School Physics / Chemistry (Energy Systems)) · **Placement**: `band_sequence_validated`
- **Synthetic Learner**: Claire (synthetic learner) — 15-year-old enrolled in HS Physics who balances closed systems reliably when E_out = 0 but frequently adds outflows with the inverted sign when energy crosses the system boundary.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.science.11`, `blind-pair.science.12`
- **Illustrative Classroom Task**: Write and run a computational energy-balance model for a regenerative-braking cart with 350 J air-drag outflow, compute brake heat, and update the model after a battery upgrade.
- **Aivo Served Sequence**: Course-scoped HS Physics/Chemistry (`ngss.hs-ps3-1`). Spark models a copper-water calorimeter, guides a sealed pendulum ledger, independently checks a regenerative-braking cart with boundary outflow, transfers to auditing an impossible heater claim, and retains on an insulated chemical hand-warmer.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Writes 'ΔE_thermal = (E_in - E_out) - (ΔE_g + ΔE_k + ΔE_chem) = -350 - (-4800 + 1100 + 2650) = +700 J; with battery at +3000 J, brake heat drops to +350 J.' | Exact conservation ledger! Tracking the -350 J outflow cleanly showed both the 700 J brake heat and the 350 J thermal savings after the upgrade. | rubric_artifact_or_model: level_2_independent (ngss.hs-ps3-1; course=HS_Physics) |
| Realistic misconception | Computes ΔE_thermal = +1,050 J, omitting the 350 J air-drag outflow. | Look at your numbers: -4,800 + 1,100 + 2,650 leaves 1,050 J unassigned. Notice 350 J already escaped across the boundary into the hall air! Once 350 J leaves the system, how many of those 1,050 J remain inside to warm the brakes? | misconception_logged: ignores_open_boundary_flow (routed to energy-bar ceiling check) |
| Assisted | Subtracts 350 J to reach +700 J after visualizing the outflow arrow leaving the system box. | Accounting for that outflow arrow balanced the entire ledger to the joule! Next check runs a fresh system solo. | guided_assisted: boundary_arrow_scaffold (excluded from independent mastery) |
| Ambiguous | Writes '700 J and 350 J' with no balance equation. | Both joule answers check out! Write the general computational equation connecting ΔE_thermal to E_in, E_out, and the other ΔE components. | ambiguous_incomplete_response (prompted for explicit computational rule) |
| Access barrier | Formatting subscripts (`ΔE_chem`) slows typing on a tablet. | Use simple labels like `dE_thermal`, `dE_g`, `dE_k`, `dE_chem` or dictate your equation—plain notation gets full credit. | access_barrier_logged (plain-ASCII variable syntax confirmed) |

---
## Grade 11 — Apply the wave equation to mechanical and electromagnetic waves (`ngss.hs-ps4-1`)
- **Packet ID**: `review-packet.science.11` · **Packet Digest**: `5763b009d6bf3911…` · **Content Digest**: `ec31b7276f1bd366…`
- **Objective ID**: `u.science.ngss.hs-ps4-1` · **Descriptor**: Back claims about how frequency, wavelength, and speed relate for waves traveling through various media, using mathematics.
- **Course / Offering**: `universal` (High School Physics (Waves & Electromagnetism)) · **Placement**: `band_sequence_validated`
- **Synthetic Learner**: Liam (synthetic learner) — 16-year-old enrolled in HS Physics who manipulates v = fλ algebraically with ease, but drops SI prefixes (MHz/mm) and occasionally thinks frequency shifts when light enters glass.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.science.12`, `blind-pair.science.13`
- **Illustrative Classroom Task**: Compute ultrasound speeds in water vs muscle tissue from MHz/mm measurements, then find a green laser's frequency in air and shortened wavelength inside glass.
- **Aivo Served Sequence**: Course-scoped HS Physics (`ngss.hs-ps4-1`). Spark models 440/880 Hz tuning forks in air, guides 2.4/5.0 GHz Wi-Fi wavelength, independently checks ultrasound + green laser boundary transitions, transfers to seismic crust-to-mantle P-waves, and retains by refuting the flute-vs-tuba speed claim.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Converts MHz/mm to get 1,480 m/s and 1,540 m/s (frequency fixed at 2.0 MHz), finds laser f = 5.64 × 10¹⁴ Hz, and computes λ_glass = 355 nm. | Spot-on unit discipline and boundary physics—keeping source frequency fixed unlocked both the ultrasound speeds and the 355 nm wavelength in glass! | scored_independent_check: mastered_candidate (ngss.hs-ps4-1; course=HS_Physics) |
| Realistic misconception | Computes 1,480 m/s cleanly, but keeps λ = 532 nm inside glass and changes frequency to 3.76 × 10¹⁴ Hz. | Your SI conversions on the ultrasound data nailed 1,480 and 1,540 m/s! Now check what stays locked when a laser crosses from air into glass: wave crests arriving per second (frequency f) cannot pile up at the glass surface, so f stays 5.64 × 10¹⁴ Hz while speed drops to 2.00 × 10⁸ m/s. Recalculate λ = v / f inside glass! | misconception_logged: changes_frequency_instead_of_wavelength_at_boundary (routed to boundary-invariant simulator) |
| Assisted | Recalculates λ_glass = 355 nm after testing the constant-frequency boundary simulator. | Watching crests cross the surface at steady rate showed right away why wavelength compresses to 355 nm! Next check runs solo on a new boundary pair. | guided_assisted: boundary_simulator_used (excluded from independent mastery) |
| Ambiguous | Enters '1480, 1540, 5.64e14, 3.55e-7' without units or naming the constant quantity. | All four numerical values match! Attach units to each answer (m/s, Hz, m or nm) and state which wave property stayed constant across both boundaries. | ambiguous_clarification_requested (prompted for units + boundary invariant) |
| Access barrier | Entering negative exponents (`5.32 × 10^-7`) on a mobile keypad causes syntax errors. | Use simple E-notation (`5.32e-7`) or the built-in ×10^ button—both formats score identically. | access_barrier_logged (E-notation calculator input confirmed) |

---
## Grade 12 — Use computational representations of Earth-system relationships (`ngss.hs-ess3-6`)
- **Packet ID**: `review-packet.science.12` · **Packet Digest**: `16047e3d054482de…` · **Content Digest**: `670cf75bd0a2ec3e…`
- **Objective ID**: `u.science.ngss.hs-ess3-6` · **Descriptor**: Show computationally how Earth systems relate to one another and how human activity is altering those relationships.
- **Course / Offering**: `universal` (High School Earth & Space Science / Environmental Science) · **Placement**: `band_sequence_validated`
- **Synthetic Learner**: Maya (synthetic learner) — 17-year-old enrolled in HS Earth & Environmental Science who traces multi-sphere causal chains sharply but tends to report simulation numbers as certain facts without citing model assumptions.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.science.13`
- **Illustrative Classroom Task**: Compare three Arctic Ice-Albedo simulation runs (Baseline, Feedback Off, Feedback Active), quantify feedback amplification (+1.5°C), trace the multi-sphere mechanism, and state both a supported claim and an explicit uncertainty.
- **Aivo Served Sequence**: Course-scoped HS Earth & Space Science (`ngss.hs-ess3-6`). Spark models a 3-box carbon cycle, guides a coastal watershed hypoxia simulation, independently checks the 3-run Arctic Ice-Albedo model, transfers to an urban cool-roof trade-off model, and retains on a marine acidification simulation.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Computes +1.5°C amplification (+2.9 vs +1.4°C) and +44 W/m² extra solar absorption from albedo falling 0.44 -> 0.31, traces ice-ocean-atmosphere coupling, and notes cloud-cover feedbacks and future emissions policy remain uncertain. | Masterful computational systems reasoning—you isolated the exact +1.5°C feedback gain and paired a clear evidence-backed claim with realistic model boundaries! | rubric_artifact_or_model: level_2_independent (ngss.hs-ess3-6; course=HS_Earth_Space_Science) |
| Realistic misconception | Writes 'Albedo loss caused all +2.9°C of warming, and the simulation proves temperatures will hit exactly +2.9°C in 30 years.' | Check Run 2 (where albedo was locked at 0.44): temperatures STILL climbed +1.4°C from CO₂ alone! Subtract Run 2 from Run 3 to isolate just the ice-albedo amplification—and list one real Arctic variable (like shifting clouds or ocean currents) that this simple 4-column table leaves out. | misconception_logged: fails_to_isolate_coupled_feedback_contribution (routed to sensitivity-band comparison) |
| Assisted | Isolates +1.5°C amplification and adds cloud-cover uncertainty after viewing the sensitivity band. | Comparing Run 2 vs Run 3 and checking the sensitivity band made both the feedback size and model limits crystal clear! Next check runs solo on a fresh simulation. | guided_assisted: sensitivity_band_cue_used (excluded from independent mastery) |
| Ambiguous | Quantifies +1.5°C and traces the albedo chain thoroughly, but omits any model limitation. | Strong quantitative analysis! Finish with one sentence identifying a real-world Earth-system variable or parameter this simplified model leaves uncertain. | ambiguous_clarification_requested (prompted for explicit uncertainty) |
| Access barrier | Wide multi-column simulation table triggers horizontal scrolling on a small laptop screen. | Switched to stacked vertical run cards with keyboard tab navigation and spoken metric readouts. | access_barrier_logged (stacked vertical run-card layout enabled) |


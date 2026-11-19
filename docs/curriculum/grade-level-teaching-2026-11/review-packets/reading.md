# Teacher Calibration Review Packets — Reading (Sage)

> **Status**: `draft_pending_review` — 0 human educator decisions recorded. Synthetic learners and illustrative classroom tasks only (never attributed to real teachers or students).
> **Calibration Authority**: Common Core State Standards for English Language Arts & Literacy (2010, K–12 Reading Foundational Skills, Literature, Informational Text, and Language), IES Foundational Reading & Adolescent Literacy Practice Guides, and Minnesota ECIPS early-adoption revision (2028 full MN implementation; curriculum/observation guide only, not an assessment instrument) for Pre-K.
> **Required Specialist Groups**: curriculum-reading (reading specialist / literacy researcher), early-childhood-educator (Pre-K–K developmental reviewer), accessibility-specialist (SPED / SLP / TVI / UDL reviewer), sage-renderer-owner (lesson-shell and audio-scope engineering)

## Rubric Instructions (All 14 Grades)
Mark each of the 8 dimensions **`meets`**, **`revise`**, or **`outside my scope`**:
1. Target and course match · 2. Subject accuracy · 3. Realism of the task · 4. Adequacy of the model · 5. Response-specific feedback · 6. Independent demand · 7. Appropriate register and access · 8. Validity of the recorded claim.
For every **`revise`**, record `itemId`, `exactMismatch`, and `desiredTeachingMove`. Keep disagreements visible and re-verify against the new SHA-256 digest after edits.

---
## Pre-K — Match the photo to the real thing (`aivo.reading.prek.match-photo-to-object`)
- **Packet ID**: `review-packet.reading.prek` · **Packet Digest**: `76e485362cf5944d…` · **Content Digest**: `d9e6141d6eaf7bd4…`
- **Objective ID**: `u.reading.aivo.informational-text.prek.match-photo-to-object` · **Descriptor**: Match a photo in an information book to the real object or body part it shows
- **Course / Offering**: `developmental_prek` (exact/band grade scope) · **Placement**: `local_progression_proposed`
- **Synthetic Learner**: Milo (synthetic learner) — 4-year-old who enjoys tactile books, uses single-word approximations and pointing, and benefits from uncluttered tabletop layouts.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.reading.01`
- **Illustrative Classroom Task**: During center time, the educator opens a classroom photo book to a photograph of a paintbrush beside three art-shelf tools and waits to see whether the child links the photo to the real paintbrush.
- **Aivo Served Sequence**: Sage offers caregivers/educators a brief play-invitation card with adult-observation checkboxes (independent, prompted, partner-assisted, not observed) and reminders not to name the target item aloud.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Milo looks closely at the toothbrush photo, glances across the tray, and sets the real toothbrush next to the book. | Nice noticing! You looked at the picture and found the real toothbrush. | adult_observation: independent (consent verified, observer=educator, no verbal naming cue). |
| Realistic misconception | Milo grabs the silver hand bell and rings it while ignoring the book page. | That bell makes a cheerful ring! Let us set the bell aside for a second and peek back at the photo—which thing on the tray looks just like this picture? | adult_observation: prompted after distraction narrowed; misconception tag matches_by_novelty_or_favorite_toy. |
| Assisted | Milo hesitates until the adult holds the book right next to the tray and covers the mitten; Milo then picks the toothbrush. | Holding them close helped you see the match—you found the real toothbrush! | adult_observation: prompted (visual field narrowed from 3 to 2 items). |
| Ambiguous | Milo hands all three tray items to the adult in a pile while laughing. | You gathered everything together! We can try another photo match later during table play. | adult_observation: not_observed (ambiguous playful gathering; no mastery claim). |
| Access barrier | Milo's tray is placed too far to reach comfortably and glare washes out the glossy book page. | Let us tilt the book out of the light and slide the tray right within reach—or you can look at the one that matches and I will lift it. | access_barrier_logged (glare and reach adjusted); turn excluded from evidence. |

---
## K — Hear and make rhymes (`ccss.ela.k.rf.2a`)
- **Packet ID**: `review-packet.reading.k` · **Packet Digest**: `46a52b308eff4576…` · **Content Digest**: `0c15be1b0889b6ab…`
- **Objective ID**: `u.reading.ccss.rf-k-2a` · **Descriptor**: Pick out rhyming words and make rhymes of your own
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Nora (synthetic learner) — 5-year-old who knows animal and everyday vocabulary well and frequently groups words by starting sound.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.reading.01`, `blind-pair.reading.02`
- **Illustrative Classroom Task**: During circle time, the teacher holds up a picture of a boat and asks students to choose which of three pictures (coat, bike, water) rhymes with it, then brainstorm one more '-oat' word.
- **Aivo Served Sequence**: Sage delivers spoken-only picture cards with deliberate alliterative and semantic distractors, separating rhyme recognition from rhyme production and avoiding printed orthographic clues.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Nora taps 'snake' for 'cake' and says 'lake!' | Listen to that match—cake, snake, and lake all end with '-ake'! | scored_independent_check: mastered_turn (recognition=correct, production=valid_rime 'lake'). |
| Realistic misconception | Nora taps 'cup' for 'cake'. | You heard that 'cake' and 'cup' both start with /k/! For rhymes, we listen to the end sound: 'c-ake'. Let us listen to 'sn-ake' and 'c-up'—which one ends with '-ake'? | misconception_logged: confuses_beginning_sound_or_meaning_with_rhyme; routed to onset-rime sound train. |
| Assisted | After Sage stretches 'c-ake' and 'sn-ake' on the sound train, Nora taps 'snake'. | Hearing the '-ake' ending side by side helped you catch it! Now let us try a fresh set on your own. | guided_practice: assisted_correct (phoneme stretching prompt used; reserve form queued). |
| Ambiguous | For a rhyme with 'cake', Nora says 'bake-y-pie'. | I heard 'bake' right at the start of what you said! Did you mean the word 'bake' to rhyme with 'cake'? | clarification_turn_issued (pending confirmation before scoring production). |
| Access barrier | Tablet volume is muted so Nora taps pictures randomly without hearing the words. | Oops, the sound is quiet right now! Let us turn the sound up and tap each picture so you can hear the words clearly. | access_barrier_logged (audio muted); turn excluded from mastery calculation. |

---
## Grade 1 — Does that word make sense here? (`ccss.ela.1.rf.4c`)
- **Packet ID**: `review-packet.reading.1` · **Packet Digest**: `54bc91bf9a9f6297…` · **Content Digest**: `3ffbce0caee9de28…`
- **Objective ID**: `u.reading.ccss.rf-1-4c` · **Descriptor**: Check a word against the rest of the sentence and fix mistakes, rereading when you need to
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Toby (synthetic learner) — 6-year-old who decodes CVC and blend words quickly but frequently reads past miscues without rereading.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.reading.02`, `blind-pair.reading.03`
- **Illustrative Classroom Task**: In small-group reading, Toby reads aloud 'The frog sat on a lock' and the teacher pauses to see if Toby notices 'lock' sounds odd, rereads, and self-corrects to 'log'.
- **Aivo Served Sequence**: Sage serves the `sage.self-correct-with-context` v1 sequence: full-audio model and guided step, directions-only independent check and cross-sentence transfer, server-tracked exposure/audio downgrading, and reserve delayed form.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Toby reads 'Eli rode his red sled down the hall.' silently, pauses, and taps 'hill' with directions-only audio. | Yes! Eli rode his red sled down the hill. You noticed 'hall' did not fit and used the sentence and letters to fix it on your own. | scored_independent_check: spontaneous_self_correction (directions_only audio, 0 target exposures). |
| Realistic misconception | Toby taps 'hull' because it starts with h and ends with ll. | Those letters look very close! Picture Eli riding a sled—does a sled go down a hull? Check the vowel in the middle of each word and reread the whole sentence. | misconception_logged: chose_a_look_alike; routed to picture-it-first reteach and reserve recheck. |
| Assisted | Toby taps the speaker icon on the sentence itself to hear it read aloud, then immediately selects 'hill'. | Hearing the sentence out loud helped you catch 'hill'! Next time we will try a brand-new sentence that you read all by yourself. | guided_practice: post_model_correction (reason=target_read_aloud; stimulus exposed; reserve form queued). |
| Ambiguous | Toby speaks 'hill' aloud into the room without tapping any choice button on screen. | I heard you thinking out loud! Tap the printed word you want to choose so I can see which one you picked. | participation_only (unscored spoken output; awaiting explicit selection). |
| Access barrier | Small default text causes Toby to skip the vowel letter between 'hall' and 'hill' and squint at the screen. | Let us turn on larger print and a line guide so every letter stands out clearly before we try a fresh sentence. | access_barrier_logged (display magnification enabled); prior attempt excluded from scoring. |

---
## Grade 2 — More vowel teams to read (`ccss.ela.2.rf.3b`)
- **Packet ID**: `review-packet.reading.2` · **Packet Digest**: `36c7e89aca82a983…` · **Content Digest**: `3d645e94c8848dc2…`
- **Objective ID**: `u.reading.ccss.rf-2-3b` · **Descriptor**: Match more common vowel teams to the sounds they spell
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Jaden (synthetic learner) — 7-year-old who reads CVC and silent-e words fluently but frequently guesses vowel-team words from the first and last letters.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.reading.03`, `blind-pair.reading.04`
- **Illustrative Classroom Task**: During word study, Jaden sorts printed word cards containing 'oi', 'aw', and 'ou' into sound columns and reads each card aloud to match a picture.
- **Aivo Served Sequence**: Sage models two-letter vowel teams in fused sound boxes, guides blending with 'aw', and checks independent decoding using minimal-pair printed choices ('soil'/'sail'/'seal'/'soul') with directions-only audio.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Jaden reads the four printed words silently and clicks 'sprout' without activating word audio. | Spot on! You blended 'spr-' with the 'ou' team to read 'sprout'. | scored_independent_check: independent_correct (pattern=ou_vowel_team, directions_only_audio=true). |
| Realistic misconception | Jaden chooses 'spout' for the growing seed shoot. | You decoded the 'ou' vowel team right! Take one more look right after 'sp'—there is an extra letter hiding in the opening blend that makes 'sprout'. | misconception_logged: drops_consonant_blend_while_focusing_on_vowel_team; routed to fused-tile blending review. |
| Assisted | Jaden asks Sage to read the printed word buttons aloud and then selects 'sprout'. | Hearing the words helped you connect 'sprout' to its meaning! Next we will try a fresh word set where your eyes do the decoding. | guided_practice: target_read_aloud (decoding construct supplied; no independent mastery credit). |
| Ambiguous | Jaden taps 'sport' after less than one second, then immediately tries to undo the click. | Let us slow down and take a fresh look at the middle vowels in each word before locking in your pick. | clarification_turn_issued (rapid accidental tap suspected; unconfirmed). |
| Access barrier | Jaden cannot distinguish 'o' from 'a' clearly on a low-brightness display. | Let us switch to high-contrast large print so every vowel shape is easy to see, then try a fresh set. | access_barrier_logged (contrast/font updated); turn excluded from scoring. |

---
## Grade 3 — Recount stories and determine the central message (`ccss.ela.3.rl.2`)
- **Packet ID**: `review-packet.reading.3` · **Packet Digest**: `92a2779630dd7cbb…` · **Content Digest**: `8b5cace45ece6452…`
- **Objective ID**: `u.reading.ccss.rl-3-2` · **Descriptor**: Retell stories, including fables, folktales, and myths from many cultures, and show how key details carry the message, lesson, or moral
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Sofia (synthetic learner) — 8-year-old who enjoys listening to stories and retells vivid details fluently, but often names the story's topic instead of its moral.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.reading.04`, `blind-pair.reading.05`
- **Illustrative Classroom Task**: After reading a classroom fable, Sofia sequences four events on sticky notes and writes one sentence explaining the moral and the clue that proves it.
- **Aivo Served Sequence**: Sage serves original multi-cultural fables with construct-preserving passage read-aloud, guiding Sofia from chronological recounting to generalizable central messages backed by story details.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Sofia dictates a 3-step recount of Bramble and Moss and writes: 'Taking your time to do a careful job helps you later, because Moss's deep pockets stayed dry in the storm while Bramble's washed away.' | You retold all three turns of the story clearly and backed up your lesson with the exact storm detail! | rubric_artifact_or_model: independent_proficient (3/3; audio_read_aloud=true, dictation=true, construct_preserved=true). |
| Realistic misconception | Sofia writes: 'The central message is acorns get wet in the rain.' | That is a true event from the story! Let us zoom out to a lesson people could use too: why did Moss's acorns stay safe while Bramble's washed away? | misconception_logged: states_topic_or_single_event_as_central_message; routed to Problem-Change-Lesson organizer. |
| Assisted | After Sage opens the Problem-Change-Lesson frame, Sofia fills in 'Plan carefully before trouble comes' and cites Moss's root pockets. | That three-step frame helped you turn the story events into a big takeaway! Let us try a brand-new tale next. | guided_practice: assisted_correct (structured organizer scaffold used). |
| Ambiguous | Sofia writes: 'Listen to your sister.' | Interesting idea! Did Moss tell Bramble what to do, or did we learn the lesson by comparing how each squirrel dug? Check the passage to see which detail matches best. | clarification_turn_issued (text-grounding check requested). |
| Access barrier | Sofia struggles to decode 'impatient' and 'ravine' silently and stops halfway through the paragraph. | You can turn on Listen Together anytime—this check is about understanding the story's message, not sounding out tricky words alone. | access_barrier_resolved (passage read-aloud activated; construct preserved). |

---
## Grade 4 — Describe characters, settings, and events in depth (`ccss.ela.4.rl.3`)
- **Packet ID**: `review-packet.reading.4` · **Packet Digest**: `d3c51e66a0d0fd25…` · **Content Digest**: `f4d411c70241b7d5…`
- **Objective ID**: `u.reading.ccss.rl-4-3` · **Descriptor**: Describe a character, setting, or event in a story or drama in depth, using specific details like a character's thoughts, words, or actions
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Amara (synthetic learner) — 9-year-old who comprehends read-aloud stories deeply, uses voice-to-text for longer answers, and sometimes stops at one-word character labels.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.reading.05`, `blind-pair.reading.06`
- **Illustrative Classroom Task**: During literature circles, Amara fills out a two-column chart naming a trait for the main character and copying two lines of dialogue or action that justify it.
- **Aivo Served Sequence**: Sage delivers short original narrative and drama scenes with optional read-aloud and click-to-cite tools, prompting Amara to link precise traits and setting details to exact textual clues.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Amara dictates: 'Devon is calm and thoughtful during the blackout. Because the hallways are pitch dark, he tapes glow-sticks on the basement stairs, counts flashlights, and remembers Mrs. Cho's steep porch steps.' | That is a rich description! You named exact traits and showed how the blackout setting sparked both his actions and his thought about Mrs. Cho. | rubric_artifact_or_model: independent_proficient (3/3; passage_read_aloud=true, dictation=true, construct_preserved=true). |
| Realistic misconception | Amara writes: 'Devon is good because he has flashlights.' | Having flashlights is a real detail from the scene! Let us zoom in closer: what does Devon actually do with the glow-sticks and what does he whisper to himself about his neighbor? Use those clues to choose a more specific trait word. | misconception_logged: lists_surface_fact_or_vague_adjective_without_text_detail; routed to Said/Did/Thought organizer. |
| Assisted | After Sage opens the Said/Did/Thought organizer and trait word bank, Amara selects 'considerate' and cites checking Mrs. Cho's porch batteries. | Sorting his actions and thoughts made that trait stand out clearly! Next we will try a fresh passage without the organizer. | guided_practice: assisted_correct (trait bank and organizer scaffold used). |
| Ambiguous | Amara highlights 'taped glow-sticks along the basement stairs' and submits without naming any character trait. | You spotted a great piece of text evidence! Now tell me what taping glow-sticks along dark stairs shows about Devon as a person. | clarification_turn_issued (evidence provided without trait inference). |
| Access barrier | Amara's speech-to-text microphone disconnects mid-sentence, cutting off her answer after 'Devon is'. | Looks like the microphone cut out right after 'Devon is'—let us reconnect audio or switch to typing whenever you are ready to finish your thought. | access_barrier_logged (input disconnect); partial response excluded from scoring. |

---
## Grade 5 — Match each proof to its point (`ccss.ela.5.ri.8`)
- **Packet ID**: `review-packet.reading.5` · **Packet Digest**: `5bf2cb44f2afad21…` · **Content Digest**: `3ade1934fdc2b3d2…`
- **Objective ID**: `u.reading.ccss.ri-5-8` · **Descriptor**: Explain how an author backs up points with reasons and evidence, telling which reasons and evidence go with which point
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Lucas (synthetic learner) — 10-year-old who reads informational science articles enthusiastically and often selects true background facts as evidence for any claim.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.reading.06`, `blind-pair.reading.07`
- **Illustrative Classroom Task**: Reading a science article on wetland restoration, Lucas uses two highlighters to color-code facts proving flood control versus facts proving wildlife habitat, leaving background trivia unhighlighted.
- **Aivo Served Sequence**: Sage presents original multi-point informational texts with an intentional true-but-irrelevant distractor fact and construct-preserving read-aloud, training Lucas to test what each statistic actually proves.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Lucas maps Fact 1 (50 gallons filtered daily) to Point A, Fact 2 (35% lower wave height) to Point B, puts Fact 3 in Neither, and types: 'Volunteers bagging shells tells how reefs get built, not whether they clean water or block waves.' | Razor-sharp reasoning! You matched both measurements to their exact claims and spotted why a true background detail still does not prove either point. | scored_independent_check: independent_proficient (matching=3/3, explanation=proficient). |
| Realistic misconception | Lucas puts Fact 3 (volunteers bagging shells) under Point B because shells make up the reef. | Those shells really do help build the reef! Pause and test Point B's exact claim: 'Oyster reefs protect shorelines from storm waves.' Does knowing volunteers met on Saturday prove that waves actually got smaller? | misconception_logged: confuses_background_process_detail_with_proof_of_effect; routed to What-Would-Prove-It bridge. |
| Assisted | After Sage prompts Lucas to check which fact actually mentions wave size, Lucas moves Fact 2 to Point B and Fact 3 to Neither. | Checking what each fact actually measures sorted them right out! Let us try an unmarked paragraph next. | guided_practice: assisted_correct (1 targeted evidence-test prompt). |
| Ambiguous | Lucas matches all three facts correctly but writes 'They fit together well' for the explanation. | Your matches are lined up! Add one phrase naming what Fact 1 and Fact 2 each measure so a reader sees why they fit. | clarification_turn_issued (matching correct, justification incomplete). |
| Access barrier | Lucas uses keyboard navigation and cannot drag the Fact 1 card into the Point A box. | Let us switch to the button-assign view so you can press 1, 2, or 3 with your keyboard to pair each fact cleanly. | access_barrier_resolved (keyboard-operable selector enabled; construct preserved). |

---
## Grade 6 — Which claims actually have backing? (`ccss.ela.6.ri.8`)
- **Packet ID**: `review-packet.reading.6` · **Packet Digest**: `d23cbbf7c86a4c69…` · **Content Digest**: `66b7af28cb9f7269…`
- **Objective ID**: `u.reading.ccss.ri-6-8` · **Descriptor**: Trace and judge the argument and specific claims in a text, separating claims backed by reasons and evidence from claims that are not
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Mateo (synthetic learner) — 11-year-old who reads fluently and loves debating school topics, often agreeing with claims that sound passionate even when unsubstantiated.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.reading.07`, `blind-pair.reading.08`
- **Illustrative Classroom Task**: In ELA class, Mateo reads a local newspaper op-ed, brackets each claim, and writes 'Backed' or 'No Backing Yet' in the margin beside each with a brief note.
- **Aivo Served Sequence**: Sage serves original community policy arguments with rotating unsupported-claim positions and styles (hyperbole, promotional forecast, dismissal), using passage read-aloud as a construct-preserving support.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Mateo selects Claim 3 and writes: 'Claim 3 just exaggerates about ruining friendships forever with zero proof. Claim 1 cites 185 borrowers saving $45 rental fees, and Claim 2 explains volunteer machinists handle repairs every Thursday.' | Sharp argument check! You separated verifiable numbers and operational reasons from sweeping exaggeration. | scored_independent_check: independent_proficient (claim_id=correct, rationale=proficient). |
| Realistic misconception | Mateo marks all three claims supported and writes: 'Borrowing tools really does help neighbors get to know each other.' | Neighbors chatting over tools is a real possibility in daily life! Check the exact wording of Claim 3 on the page, though—does the author give any survey, study, or reason proving friendships would be ruined forever without a lawnmower? | misconception_logged: equates_personal_agreement_or_confident_tone_with_evidence; routed to On-the-Page vs In-My-Head check. |
| Assisted | After Sage opens the On-the-Page evidence check, Mateo spots that Claim 3 has an empty evidence box and revises his choice to Claim 3. | Checking what is actually on the page made the gap clear! Let us test that habit on a fresh policy brief. | guided_practice: assisted_correct (evidence-box scaffold used). |
| Ambiguous | Mateo clicks Claim 3 and writes 'That one is just made up.' | You spotted Claim 3—now tell me specifically what is missing from Claim 3 compared with the kinds of proof in Claims 1 and 2. | clarification_turn_issued (classification correct, textual distinction requested). |
| Access barrier | Small multi-column layout wraps awkwardly on Mateo's screen reader so claim numbers detach from their text. | Let us switch to single-column accessible passage view so each claim number stays directly attached to its sentences. | access_barrier_resolved (single-column screen-reader layout enabled; construct preserved). |

---
## Grade 7 — Catch the allusion (`ccss.ela.7.l.5a`)
- **Packet ID**: `review-packet.reading.7` · **Packet Digest**: `42267b6d102e2711…` · **Content Digest**: `549c82c6f05ef74c…`
- **Objective ID**: `u.reading.ccss.l-7-5a` · **Descriptor**: Make sense of figures of speech in context, like literary, biblical, and mythological allusions
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Chloe (synthetic learner) — 12-year-old multilingual reader with strong inferential reasoning who benefits from concise cultural glosses for unfamiliar Greek/biblical allusions.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.reading.08`, `blind-pair.reading.09`
- **Illustrative Classroom Task**: Reading a literary essay, Chloe consults a brief allusion reference card and writes a two-sentence note explaining what each mythological reference adds to the author's tone.
- **Aivo Served Sequence**: Sage pairs every original allusion passage with an equitable, neutral source note and construct-preserving audio read-aloud so Chloe is evaluated purely on mapping figurative meaning and nuance into context.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Chloe writes: 'Saying the expansion flew too close to the sun shows the owners got greedy and ignored Elena's warning when they tripled orders, so their own choice ruined the dough. Writing "the ovens broke" would sound like an accident instead of overconfidence.' | Insightful contrast! You showed exactly how the Icarus allusion captures overreach and ignored advice that a plain sentence would leave out. | scored_independent_check: independent_proficient (3/3; source_gloss=provided, construct_preserved=true). |
| Realistic misconception | Chloe writes: 'Icarus flew near the sun and melted his wax wings because he did not listen.' | You summarized the Icarus myth clearly! Now step across to the bakery story: who in the bakery ignored a warning, and what happened as a result? | misconception_logged: interprets_allusion_literally_or_only_retells_source_myth; routed to Source-Trait-to-Scene-Match bridge. |
| Assisted | Using the Source-Trait-to-Scene-Match card, Chloe links 'ignored warning' to Elena's advice and 'melted wings' to the tripped breaker and ruined dough. | Connecting each half of the myth to the bakery events unlocked the full meaning! Let us try a new allusion next. | guided_practice: assisted_correct (bridge organizer used). |
| Ambiguous | Chloe writes: 'It shows the bakery had a problem because of heat.' | Heat is part of both the sun and the ovens—look deeper at the decision the owners made before noon. What mistake in judgment is the newspaper hinting at? | clarification_turn_issued (surface literal overlap; deeper figurative check requested). |
| Access barrier | Chloe does not know the word 'breaker' in the bakery passage and pauses her response. | A main breaker is the electrical switch that shuts off power when circuits overload—now that you have that vocabulary clue, how does the Icarus allusion describe the owners' choice? | access_barrier_resolved (non-target vocabulary gloss provided; allusion construct preserved). |

---
## Grade 8 — Irony and puns, decoded (`ccss.ela.8.l.5a`)
- **Packet ID**: `review-packet.reading.8` · **Packet Digest**: `f8f2077258935d5c…` · **Content Digest**: `56a7a425a739a275…`
- **Objective ID**: `u.reading.ccss.l-8-5a` · **Descriptor**: Make sense of figures of speech in context, like verbal irony and puns
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Ethan (synthetic learner) — 13-year-old who excels at literal technical reading and benefits from explicit Fact-vs-Words contrast routines to spot irony and puns.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.reading.09`, `blind-pair.reading.10`
- **Illustrative Classroom Task**: Reading a humorous short essay, Ethan underlines two ironic statements and completes a two-column chart contrasting literal wording with context-driven speaker intent.
- **Aivo Served Sequence**: Sage serves original narrative and review excerpts with neutral-prosody read-aloud and optional empty contrast charts, evaluating Ethan on spotting context-vs-word clashes and unpacking dual pun meanings.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Ethan writes: 'In A, Samir says five-star commute literally, but waiting 50 minutes and losing his granola bar to seagulls shows he means the ride was miserable. In B, astronomical means both about space and super expensive, and down to earth means both planet Earth and reasonable.' | Bullseye on both! You proved the verbal irony with exact context clues and unpacked both layers of the astronomy puns. | scored_independent_check: independent_proficient (4/4; irony=proficient, pun=proficient). |
| Realistic misconception | Ethan writes: 'Samir likes five-star commutes because the ferry is breezy.' | If we only looked at his quote by itself, it would sound like a compliment! Put his quote right next to the first part of the sentence—waiting 50 minutes for a five-minute trip while a seagull grabs his food. Since the words and events point in opposite directions, what is Samir really feeling? | misconception_logged: treats_verbal_irony_as_literal_or_mistakes_irony_for_mere_misfortune; routed to Fact-vs-Words clash detector. |
| Assisted | Using the Fact-vs-Words table, Ethan puts '50 min wait + stolen snack' on the left and 'five-star commute' on the right, then writes 'He means the trip was frustrating.' | Putting the facts right beside his words made the opposite meaning pop out! Let us try a new excerpt without the chart. | guided_practice: assisted_correct (contrast table scaffold used). |
| Ambiguous | For Item B, Ethan writes: 'Astronomical is funny because it is an astronomy club.' | You spotted the pun word and its space-club connection! Add the second everyday meaning of 'astronomical' (about prices) so both halves of the wordplay show. | clarification_turn_issued (one pun layer identified; second layer requested). |
| Access barrier | Ethan misses the contrast in Item A because fast auto-read playback skimmed straight through the parenthetical phrase. | Let us slow playback speed to 0.85x with sentence highlighting so you can compare both parts cleanly. | access_barrier_resolved (read-aloud speed adjusted; construct preserved). |

---
## Grade 9 — Cite strong textual evidence for analysis (`ccss.ela.rl.9-10.1`)
- **Packet ID**: `review-packet.reading.9` · **Packet Digest**: `5c0ee16f614f30e3…` · **Content Digest**: `5cc83dff9cde11de…`
- **Objective ID**: `u.reading.ccss-ela.rl-9-10-1` · **Descriptor**: Cite strong, thorough textual evidence for what a literary text says explicitly and for inferences drawn from it.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `band_sequence_validated`
- **Synthetic Learner**: Elena (synthetic learner) — 14-year-old who makes insightful inferences about characters orally but often picks overly brief or off-target quotes when writing.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.reading.10`, `blind-pair.reading.11`
- **Illustrative Classroom Task**: In English 9, Elena writes a short claim-evidence-reasoning paragraph about a short story character's unspoken grief, selecting two exact quotations and explaining how each proves her claim.
- **Aivo Served Sequence**: Sage delivers fresh prose and monologue excerpts with passage read-aloud and a Quote Isolation Test reteach routine to strengthen evidence selection and analytical warrants.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Elena writes: 'Aunt Clara feels deep pride and quiet sadness yet accepts moving on. Polishing the brass spacers "until midnight" and straightening the doorplate "one last time" prove how lovingly she cared for the shop, while stepping back "without turning around again" shows her calm resolve.' | Strong, thorough textual backing! Pairing her midnight care with stepping back without turning around captures both sides of her goodbye. | rubric_artifact_or_model: independent_proficient (3/3; band=9-10, sequenced_grade=9). |
| Realistic misconception | Elena writes: 'Aunt Clara is sad to leave because "she sold the corner print shop after forty years."' | Forty years is a long stretch, though someone selling after forty years could also feel relieved or eager for vacation! Run the Quote Isolation Test: which actions on that sidewalk—like polishing spacers until midnight or what she did with her apron—prove her deeper emotional attachment? | misconception_logged: cites_tangential_quote_without_analytical_warrant; routed to Quote Isolation Test. |
| Assisted | After the Quote Isolation Test, Elena replaces her quote with 'straighten the brass doorplate one last time' and 'tucked her ink-stained apron neatly into her canvas tote' and explains her attachment. | Testing whether the quote proves your claim on its own upgraded your evidence immediately! Let us try a poetic monologue next. | guided_practice: assisted_correct (Quote Isolation Test scaffold used). |
| Ambiguous | Elena copies two strong quotes ('polished until midnight' and 'without turning around again') with no explanation linking them. | You picked two powerful details—now add two sentences explaining what those exact phrases reveal about Aunt Clara's state of mind. | clarification_turn_issued (quotes strong, analytical warrant requested). |
| Access barrier | Elena spends five minutes struggling to copy quotations accurately by hand-typing on a touch screen. | Use the click-to-quote highlight button to copy exact phrases right into your notes so you can focus your energy on the analysis. | access_barrier_resolved (click-to-quote tool activated; construct preserved). |

---
## Grade 10 — Analyze word choice and tone (`ccss.ela.rl.9-10.4`)
- **Packet ID**: `review-packet.reading.10` · **Packet Digest**: `7347eced529f008a…` · **Content Digest**: `e3d812feb0d009bb…`
- **Objective ID**: `u.reading.ccss-ela.rl-9-10-4` · **Descriptor**: Determine figurative and connotative meanings of words and phrases and analyze the cumulative impact of word choices on meaning and tone.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `band_sequence_validated`
- **Synthetic Learner**: Devon (synthetic learner) — 15-year-old who detects mood shifts intuitively when reading aloud and benefits from moving beyond broad labels like 'dark' or 'cheerful' to exact tonal vocabulary.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.reading.11`, `blind-pair.reading.12`
- **Illustrative Classroom Task**: Annotating a short story excerpt in English 10, Devon highlights recurring verb and imagery patterns and writes a short analytical response tracing how cumulative diction shifts tone.
- **Aivo Served Sequence**: Sage delivers original multi-sentence prose and verse passages with construct-preserving audio read-aloud and a neutral Tone Vocabulary Wheel to deepen connotative precision.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Devon writes: '"Mechanical lullaby" blends cold machinery with drowsy monotony, and "bleached... to the color of chalk" makes the waiting room feel sterile and drained. In sentence two, "squeaking briskly," "bright enamel," and "purposeful morning rhythm" shift the tone to lively, reassuring energy.' | Spot-on cumulative analysis! You unpacked both the eerie blend in 'mechanical lullaby' and how four concrete choices pivot the tone from drained stillness to purposeful energy. | rubric_artifact_or_model: independent_proficient (3/3; band=9-10, sequenced_grade=10). |
| Realistic misconception | Devon writes: 'The first part is negative because waiting rooms are boring and the second part is positive because the nurse walks in.' | You caught the shift right at the hallway doors! Let us push past 'negative vs. positive' into exact word craft: what feeling do 'bleached to the color of chalk' and 'mechanical lullaby' create together, and which exact words in sentence two bring in energy? | misconception_logged: paraphrases_plot_or_labels_tone_simply_positive_negative; routed to Connotation Gradient Ladder. |
| Assisted | Using the Connotation Gradient Ladder, Devon refines 'negative' to 'sterile and numbing' and ties it to 'bleached' and 'mechanical lullaby.' | Naming 'sterile and numbing' directly from 'bleached' and 'chalk' sharpened your whole analysis! Let us try a satirical poem next. | guided_practice: assisted_correct (Connotation Gradient scaffold used). |
| Ambiguous | Devon cites 'bleached', 'chalk', 'bright enamel', and 'purposeful' accurately but writes 'These words show a contrast' without naming either tone. | You isolated the exact four contrast words—now name the two specific tones they create before and after the doors open. | clarification_turn_issued (diction cited accurately; tonal labels requested). |
| Access barrier | Devon is unfamiliar with the word 'enamel' and pauses on sentence two. | Enamel is a glossy, hard-baked painted coating on metalware—how does pairing 'bright enamel' with 'clinked with purposeful morning rhythm' change the room's tone? | access_barrier_resolved (non-target vocabulary gloss provided; construct preserved). |

---
## Grade 11 — Weigh sources before combining their information (`ccss.ela.ri.11-12.7.evaluation`)
- **Packet ID**: `review-packet.reading.11` · **Packet Digest**: `a902d233127b2a6b…` · **Content Digest**: `d4cae7bd00b75bc6…`
- **Objective ID**: `u.reading.ccss-ela.ri-11-12-7` · **Descriptor**: Integrate and evaluate multiple sources of information in different media and formats, as well as in words, to address a question or solve a problem.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `band_sequence_validated`
- **Synthetic Learner**: Priya (synthetic learner) — 16-year-old who reads data tables quickly and tends to treat quantitative numbers as automatically decisive over qualitative stakeholder accounts.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.reading.12`, `blind-pair.reading.13`
- **Illustrative Classroom Task**: In English 11, Priya evaluates a municipal budget graph alongside a public-hearing transcript and writes a synthesis memo noting what each source proves and where each is limited.
- **Aivo Served Sequence**: Sage pairs accessible data tables, graphic descriptions, and stakeholder transcripts with read-aloud narration, challenging Priya to retain methodological and scope limits when synthesizing.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Priya writes: 'Source 1's 3-year university trial shows strong water (-24%) and yield (+6%) gains on 18 irrigated tomato farms, though it only tests one crop and requires $640/acre plus cell service. Source 2 adds critical local limits—patchy ridge towers and dryland grain farms—even though it gives no exact farm count. Therefore Cedar Valley should target irrigated specialty farms with reliable coverage rather than mandating sensors statewide.' | Balanced, disciplined synthesis! You weighed both the university trial's rigor and sample boundaries alongside the growers' local infrastructure constraints. | rubric_artifact_or_model: independent_proficient (4/4; band=11-12, sequenced_grade=11). |
| Realistic misconception | Priya writes: 'The state should adopt drip sensors everywhere because university data proves 24% water savings and radio complaints are just opinions.' | University trial numbers carry real weight for irrigated tomato farms! Pause and check Source 1's own table row: it also states cellular coverage is required across fields. How does Source 2's report on ridge cell towers and dryland grain farms expose a real boundary on expanding statewide? | misconception_logged: averages_or_cherry_picks_one_source_without_weighing_limits; routed to 4-box Source Weighing Matrix. |
| Assisted | After filling in the Source Weighing Matrix, Priya notes Source 1's tomato-only/cell-service requirements and revises her answer to a targeted adoption plan. | Checking each source's scope box side by side turned a blanket recommendation into a sharp, defensible policy answer! Let us test that lens on a vendor infographic next. | guided_practice: assisted_correct (Source Weighing Matrix used). |
| Ambiguous | Priya summarizes Source 1 in paragraph one and Source 2 in paragraph two, ending with 'Both sources make good points.' | You captured each source accurately—now bring them together: given those two findings together, should Cedar Valley adopt sensors statewide, selectively, or not at all, and why? | clarification_turn_issued (parallel summaries without integrative synthesis). |
| Access barrier | Priya's screen reader reads the table cells linearly without column headers, muddling the $640/acre figure with yield percentages. | Let us switch to the accessible row-header narrative table view so every number announces its exact unit and column label. | access_barrier_resolved (accessible table narration enabled; construct preserved). |

---
## Grade 12 — Evaluate seminal US documents (`ccss.ela.ri.11-12.8`)
- **Packet ID**: `review-packet.reading.12` · **Packet Digest**: `21ec69a76755a78d…` · **Content Digest**: `7ae1fe55a8812cea…`
- **Objective ID**: `u.reading.ccss-ela.ri-11-12-8` · **Descriptor**: Delineate and evaluate the reasoning in seminal U.S. texts, including constitutional principles, legal reasoning, and the premises and arguments of public advocacy.
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `band_sequence_validated`
- **Synthetic Learner**: Jordan (synthetic learner) — 17-year-old who grasps historical context readily and benefits from sentence-level syntax read-aloud to dissect formal deductive chains in 18th/19th-century prose.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.reading.13`
- **Illustrative Classroom Task**: In English 12, Jordan reads an excerpt from a seminal U.S. text, diagrams its premises and legal/advocacy warrants, and writes a brief critique testing both its internal logic and historical counterarguments.
- **Aivo Served Sequence**: Sage serves public-domain excerpts from Federalist No. 51, Seneca Falls, Frederick Douglass, Washington's Farewell Address, and Marbury v. Madison with neutral vocabulary glosses and construct-preserving read-aloud.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Jordan writes: 'Douglass builds from the premise that human liberty is already conceded in American founding principles ("You have already declared it"). Instead of letting slavery be framed as a complex legal puzzle, his rhetorical questions and reciprocity test ("wrong for him") flip the burden of proof onto listeners' hypocrisy. A realistic 1852 counter-response from defensive audiences would invoke constitutional compromises or property statutes to claim legal authority outweighed moral consensus.' | Rigorous constitutional and rhetorical evaluation! You traced exactly how Douglass shifts the burden of proof through his audience's own premises and anticipated a historically authentic legal counter-claim. | rubric_artifact_or_model: independent_proficient (4/4; band=11-12, sequenced_grade=12). |
| Realistic misconception | Jordan writes: 'Douglass says you cannot use logic against slavery because everyone already agrees with him.' | Look closely at his sarcastic edge in 'as a matter beset with great difficulty'! Does Douglass think logic is useless, or is he exposing how absurd it is to pretend basic human liberty needs a courtroom debate when listeners already claim liberty for themselves? | misconception_logged: misreads_rhetorical_refusal_to_debate_as_absence_of_argument; routed to Premise-Warrant-Leverage blueprint. |
| Assisted | Using the Premise-Warrant-Leverage blueprint, Jordan maps 'You have already declared it' as the shared premise and explains that Douglass refuses to debate settled rights to expose contradiction. | Mapping his shared premise unlocked that rhetorical move cleanly! Let us test that same structural blueprint on Washington's Farewell Address next. | guided_practice: assisted_correct (argument blueprint scaffold used). |
| Ambiguous | Jordan writes: 'Douglass gives a powerful speech proving slavery violates the Declaration of Independence.' | You named the broad theme—now point to the specific logical move inside this excerpt: how does the line 'wrong for him' test every listener's premise, and what counterargument might an 1852 critic still try? | clarification_turn_issued (broad thematic summary; structural evaluation requested). |
| Access barrier | Jordan misreads 'Republicans' as the modern political party and builds his entire critique around 21st-century party politics. | Check the quick historical glossary note on 'Republicans'—in 1852 (before the modern party existed), it meant believers in a constitutional republic. Revisit that sentence with that 1852 meaning in mind! | access_barrier_resolved (historical vocabulary gloss highlighted; construct preserved). |


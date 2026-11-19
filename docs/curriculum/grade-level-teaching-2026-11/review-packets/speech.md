# Teacher Calibration Review Packets — Speech and communication (Echo)

> **Status**: `draft_pending_review` — 0 human educator decisions recorded. Synthetic learners and illustrative classroom tasks only (never attributed to real teachers or students).
> **Calibration Authority**: American Speech-Language-Hearing Association (ASHA) Roles and Responsibilities of Speech-Language Pathologists in Schools (school-based service delivery and scope of practice); Common Core State Standards for English Language Arts & Literacy (2010), Speaking and Listening (SL.3.1d, SL.4.3, SL.5.6) for universal Grades 3–5 discourse cells; Aivo K-12 Speech & Communication Progression (0.1.0-proposed; SLP service-plan scoped for AAC, fluency, articulation/phonology, and voice cells); Minnesota Early Childhood Indicators of Progress (ECIPS, early-adoption revision; 2028 full MN implementation; curriculum and observation guide only, never an assessment instrument) for Pre-K Language, Literacy, and Communications.
> **Required Specialist Groups**: Speech-language pathologists (speech_language_pathologist — ASHA school-based service delivery), AAC and assistive-communication specialists, Special-education and neurodiversity-affirming accessibility reviewers (sped_specialist), Early-childhood communication specialists (Pre-K MN ECIPS observation guidance), Grades 3–5 ELA Speaking & Listening teachers (CCSS-ELA SL calibration), Echo audio/AAC renderer and measurement engineering owners

## Rubric Instructions (All 14 Grades)
Mark each of the 8 dimensions **`meets`**, **`revise`**, or **`outside my scope`**:
1. Target and course match · 2. Subject accuracy · 3. Realism of the task · 4. Adequacy of the model · 5. Response-specific feedback · 6. Independent demand · 7. Appropriate register and access · 8. Validity of the recorded claim.
For every **`revise`**, record `itemId`, `exactMismatch`, and `desiredTeachingMove`. Keep disagreements visible and re-verify against the new SHA-256 digest after edits.

---
## Pre-K — Choose with two symbols (`aivo.speech.prek.choose-between-two`)
- **Packet ID**: `review-packet.speech.prek` · **Packet Digest**: `bbd3f8268255f690…` · **Content Digest**: `18c8dad32c023451…`
- **Objective ID**: `u.speech.aivo.aac.prek.choose-between-two` · **Descriptor**: Choose between two real objects or symbols to request a snack or toy
- **Course / Offering**: `developmental_prek` (exact/band grade scope) · **Placement**: `local_progression_proposed`
- **Synthetic Learner**: Mina (synthetic learner) — 3-year-old non-speaking child who communicates joyfully using eye gaze and high-contrast photo cards on a slant board.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.speech.01`
- **Illustrative Classroom Task**: During free-choice setup, an SLP/educator presents two photo-symbol cards (Toy Cars and Squishy Blocks) on Mina's eye-gaze frame and immediately honors her chosen basket.
- **Aivo Served Sequence**: Voluntary aided-language modeling invitation paired with 4-state adult observation logging, modality tagging, and zero speech requirement.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Mina looks clearly at the 'Squishy Blocks' photo card for two seconds, glances back at the adult, and smiles eagerly when the squishy blocks basket arrives. | You looked right at Squishy Blocks—here come your squishy blocks! | Observed state: independent via eye gaze (AAC symbol selection); observer: school SLP; consent verified; no numeric score. |
| Realistic misconception | Mina taps whichever card sits on her right side twice in a row, then frowns and pushes the received item away. | Hmm, it looks like you tapped the right side out of habit and didn't really want that toy! Let's hold each card up one at a time right beside the real toy so you can pick the one you truly love. | Observed state: prompted (position bias noticed; moved to single-item-plus-neutral foil check). |
| Assisted | Educator models tapping 'Toy Cars' while rolling a car, then supports Mina's wrist gently to tap the 'Toy Cars' card. | We tapped Toy Cars together—zoom, here is the blue car! | Observed state: partner-assisted; stored separately from independent observation. |
| Ambiguous | Mina turns her head away from both cards and signs 'more music' toward the CD shelf. | Aha, neither cars nor blocks right now—you want music! Thank you for telling me. | Observed state: not observed for the two offered symbols (valid spontaneous rejection/alternative honored). |
| Access barrier | Bright ceiling glare reflects off the glossy laminated cards so Mina squints and pulls back. | Those shiny cards have glare—let's swap to matte high-contrast cards angled away from the window. | Observed state: not observed (visual glare barrier corrected; zero penalty). |

---
## K — Explore a comfortable way to start (`aivo.speech.k.easy-first-sounds`)
- **Packet ID**: `review-packet.speech.k` · **Packet Digest**: `ae20ceafcd39af7d…` · **Content Digest**: `9147949453fd82d7…`
- **Objective ID**: `u.speech.aivo.fluency.k.easy-first-sounds` · **Descriptor**: Use an easy, stretched first sound on single words after a model
- **Course / Offering**: `service_plan` (Echo Early Communication & Fluency Practice (SLP-Scoped)) · **Placement**: `local_progression_proposed`
- **Synthetic Learner**: Eli (synthetic learner) — 5-year-old receiving school-based SLP support who enjoys playful animal voices and benefits from zero-pressure pacing.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.speech.01`, `blind-pair.speech.02`
- **Illustrative Classroom Task**: During SLP-guided practice, Eli listens to relaxed vs tense audio starts for 'mitten' and 'sock', picks the relaxed visual wave, and optionally tries an easy start during teddy play.
- **Aivo Served Sequence**: SLP-scoped practice (service_plan_slp_scoped) separating visual/auditory strategy practice and AAC turns from SLP-reviewed consented audio.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Eli taps the smooth wavy glide ribbon for 'mmm-mitten', then (with caregiver consent on file) records a relaxed, stretched 'mmm-mitten' for his SLP to hear. | You spotted that soft, relaxed ribbon—and saved your cozy practice clip for your speech teacher to listen to with you! | slp_communication_practice: auditory/visual strategy identified; consented audio queued for speech_language_pathologist review (no automated speech score). |
| Realistic misconception | Eli picks the sharp spiky wave and squeezes his lips tightly trying to shout 'MITTEN!' fast. | Whoa, that squeezed start felt like working way too hard! Easy starts feel soft and light like blowing a slow bubble—let's shake out our shoulders and listen to the gentle wave again. | slp_communication_practice: tension misconception routed to playful turtle/dolphin contrast; zero penalty. |
| Assisted | With the SLP tracing the wavy ribbon on screen alongside Eli, Eli identifies the relaxed start for 'sss-sock.' | Tracing the wave together made that soft start super easy to spot! | slp_communication_practice: prompted visual/auditory support logged. |
| Ambiguous | Eli chooses not to record his voice and instead taps the 'Mitten' AAC symbol to dress the teddy bear. | Awesome choice—teddy looks super cozy in that mitten! Tapping the card tells your play idea clearly. | slp_communication_practice: communicative participation via AAC logged (explicitly flagged: AAC selection does NOT attest to vocal fluency production). |
| Access barrier | Microphone permission is turned off on the classroom tablet when Eli tries the optional voice button. | The microphone is resting right now—we can keep playing with the picture ribbons and AAC cards without missing a beat, and tell your speech teacher later. | Access barrier noted; no attempt penalty and no audio claim recorded. |

---
## Grade 1 — Find a target sound in three word spots (`aivo.speech.1.produce-s-z-l`)
- **Packet ID**: `review-packet.speech.1` · **Packet Digest**: `741d8c6cab611b4a…` · **Content Digest**: `4aca379ef0028e29…`
- **Objective ID**: `u.speech.aivo.articulation-phonology.1.produce-s-z-l` · **Descriptor**: Produce s, z, and l correctly at the start, middle, and end of words
- **Course / Offering**: `service_plan` (Echo Speech Sound Awareness & Practice (SLP-Scoped)) · **Placement**: `local_progression_proposed`
- **Synthetic Learner**: Lucas (synthetic learner) — 6-year-old working with a school SLP on /s/, /z/, and /l/ awareness who uses picture cards comfortably and gets tripped up by silent-e spellings.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.speech.02`, `blind-pair.speech.03`
- **Illustrative Classroom Task**: Lucas sorts 'lantern', 'melon', and 'snail' into Start, Middle, and End tents using audio cards, while his SLP separately listens during live therapy for articulation production.
- **Aivo Served Sequence**: SLP-scoped practice (service_plan_slp_scoped) enforcing a strict boundary between digital sound-spot awareness and SLP-reviewed motor articulation.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Lucas replays each audio card once and taps Start Tent for 'lantern', Middle Tent for 'melon', and End Tent for 'snail.' | Awesome listening! You caught /l/ right at the start of lantern, tucked in the middle of melon, and finishing strong at the end of snail! | slp_communication_practice: phonemic_position_awareness_only completed (explicitly NOT entered as motor articulation production of /l/). |
| Realistic misconception | Lucas puts 'snail' into the Start Tent because he hears /s/ right at the beginning. | Great ear catching /s/ at the start of 'snail'! Right now our tent game is hunting for the /l/ sound—listen to the very end of 'snai-lll' and see which tent holds /l/! | slp_communication_practice: target-sound confusion routed to Start-vs-End two-slot warm-up. |
| Assisted | After Echo stretches 'me-lll-on' slowly, Lucas places 'melon' into the Middle Tent. | Stretching the word slowly helped your ears spot /l/ right in the middle! | slp_communication_practice: prompted auditory stretch logged. |
| Ambiguous | Lucas completes the tap sort accurately and skips the optional voice button. | Nice work sorting all three sound spots—your listening practice is saved, and skipping the mic is always totally fine! | slp_communication_practice: auditory position awareness recorded; zero vocal production claim made. |
| Access barrier | Background hallway noise makes the tablet speaker hard to hear clearly. | Let's pause until headphones are plugged in or replay in a quieter spot—no rush and nothing counted against your practice. | Acoustic access barrier paused cleanly; zero penalty. |

---
## Grade 2 — Explore a gentle sound-to-word start (`aivo.speech.2.hum-into-words`)
- **Packet ID**: `review-packet.speech.2` · **Packet Digest**: `18d4ad6b044d3682…` · **Content Digest**: `b9a9343337e1d087…`
- **Objective ID**: `u.speech.aivo.voice.2.hum-into-words` · **Descriptor**: Use a hum-to-word warm-up, sliding from 'mmm' into easy words and phrases
- **Course / Offering**: `service_plan` (Echo Healthy Voice & Communication Practice (SLP-Scoped)) · **Placement**: `local_progression_proposed`
- **Synthetic Learner**: Chloe (synthetic learner) — 7-year-old with an approved school SLP voice-care plan who loves cheering loudly at recess and is learning relaxed voice habits.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.speech.03`, `blind-pair.speech.04`
- **Illustrative Classroom Task**: Chloe compares two supplied audio models of 'make a tower', selects healthy voice-care habits, and optionally records one calm hum-glide clip for her SLP when her throat feels rested.
- **Aivo Served Sequence**: SLP-scoped voice-care practice (service_plan_slp_scoped) separating receptive model identification from SLP-reviewed consented vocal clips.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Chloe selects Track 2 ('smooth slide from mmm'), picks 'Sip water and rest if throat feels scratchy', and—checking 'My throat feels great' under her consented plan—records a soft 'mmm-make a tower' for her SLP. | Wonderful listening and voice care—your relaxed practice clip is saved privately for your speech teacher to review with you! | slp_communication_practice: receptive onset discrimination + voice-care choice logged; consented clip routed to speech_language_pathologist (not auto-scored). |
| Realistic misconception | Chloe picks Track 1 because 'Track 1 is loud so the whole class can hear it better!' | Wanting classmates to hear you is super understandable! Walking a step closer or using a smooth lip-hum glide like Track 2 helps people hear you clearly without making your throat work so hard. | slp_communication_practice: volume misconception routed to calm-wave contrast and noisy-room strategies. |
| Assisted | After the SLP points out the choppy spike on Track 1 versus the smooth curve on Track 2, Chloe selects Track 2. | Looking at the smooth curve alongside listening helped spot that gentle glide! | slp_communication_practice: prompted visual-auditory support logged. |
| Ambiguous | Chloe taps 'Rest My Voice Today' because she has a mild cold, then selects Track 2 and 'Sip water & rest' accurately. | Listening to your throat and choosing 'Rest My Voice Today' is A+ voice care! Your listening check is saved with zero speaking needed. | slp_communication_practice: receptive awareness and healthy self-care logged; zero vocal production claimed. |
| Access barrier | Chloe uses classroom captions because her tablet speaker is muted during quiet work. | Let's pause audio playback until headphones are ready, or explore the visual wave and noisy-room strategy cards silently right now. | Audio access barrier paused/rerouted cleanly; zero penalty. |

---
## Grade 3 — Explain one idea I formed in a discussion (`ccss.ela.3.sl.1d`)
- **Packet ID**: `review-packet.speech.3` · **Packet Digest**: `effd3503c4266209…` · **Content Digest**: `06040676db51b618…`
- **Objective ID**: `u.speech.ccss.sl-3-1d` · **Descriptor**: Explain your own ideas and understanding based on what came up in the discussion
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Aisha (synthetic learner) — 8-year-old who uses an AAC speech-generating tablet and crafts rich, thoughtful discussion responses when given captions and calm compose time.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.speech.04`, `blind-pair.speech.05`
- **Illustrative Classroom Task**: After listening to and reading captions for Sam, Maya, and Omar's rainy-day discussion, Aisha builds a sentence on her AAC tablet explaining her own inclusive game idea.
- **Aivo Served Sequence**: Universal CCSS-ELA SL.3.1d discourse sequence accepting spoken, typed, signed, and AAC language formulation identically.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Using her AAC tablet, Aisha composes: 'Sam needs quiet and Maya wants tables and we have 12 minutes, so we can play 10-minute quiet drawing relay at desks.' | Brilliant synthesis! You pulled all three classmates' ideas together into one calm, inclusive game that fits the 12-minute clock! | Independent rubric artifact (CCSS SL.3.1d language formulation met via AAC; explicitly distinct from vocal articulation). |
| Realistic misconception | Aisha taps: 'I like soccer outside because I run fast!' | Soccer is awesome! Right now let's connect back to what Sam, Maya, and Omar shared about our 12-minute rainy-day indoor break—which of their three clues could shape an indoor game? | Misconception routed (states_unrelated_topic_or_repeats_peer_verbatim_without_own_idea); two-box Discussion-to-Idea bridge shown. |
| Assisted | After tapping Maya's quote chip in the two-box bridge, Aisha composes: 'Maya wants table seats so quiet drawing works.' | Nice connection linking Maya's point straight to your drawing idea! | Guided practice recorded; fresh magnet-discussion transfer preserved. |
| Ambiguous | Aisha writes: 'Do drawing relay for ten minutes!' without naming Sam, Maya, or Omar's comments. | Great 10-minute drawing relay idea! Which detail from Sam, Maya, or Omar's chat made you choose ten minutes and drawing? | Clarification prompt sent to check explicit linkage to discussion turns. |
| Access barrier | Audio playback speeds past too quickly for Aisha to catch all three speakers in one listen. | Tap the 0.8x calm-speed button and follow along with the highlighted transcript—you can replay any speaker as many times as you like. | Access barrier resolved with transcript + 0.8x replay; zero penalty. |

---
## Grade 4 — Match a speaker's reason to the point it supports (`ccss.ela.4.sl.3`)
- **Packet ID**: `review-packet.speech.4` · **Packet Digest**: `fbdf337060ce50e9…` · **Content Digest**: `e328e72276e167d0…`
- **Objective ID**: `u.speech.ccss.sl-4-3` · **Descriptor**: Point out the reasons and evidence a speaker gives to back up particular points
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Mateo (synthetic learner) — 9-year-old who uses synchronized captions to catch multi-sentence spoken talks and enjoys sorting evidence cards with keyboard arrows.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.speech.05`, `blind-pair.speech.06`
- **Illustrative Classroom Task**: Mateo listens to and reads captions for Ms. Brooks's Bookmobile talk, linking two statistics to their exact points and flagging the van paint color as unrelated.
- **Aivo Served Sequence**: Universal CCSS-ELA SL.4.3 check with synchronized captions, reversed-order evidence transfer, and unrelated-detail distractor.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Mateo matches A -> Point 1 (lakeside distance), B -> Point 2 (30 extra reading minutes), and drops C (turquoise paint) into Unrelated Detail. | Sharp evidence matching—you paired the distance survey with reaching families, the weekly reading minutes with summer momentum, and caught that paint color doesn't prove either point! | Independent check (CCSS SL.4.3 draft_pending_review — practice_only until qualified review). |
| Realistic misconception | Mateo puts Statement C ('painted turquoise') under Point 1 because 'people can see a bright van from far away.' | Creative thinking about spotting a bright van! Look closely at what Point 1 claims—reaching families living miles from the library—and compare Statement A's 3-mile lakeside survey against paint color: which fact proves the distance need? | Misconception routed (treats_decorative_detail_as_supporting_evidence); keyword-highlighting table shown. |
| Assisted | After highlighting 'three miles from a bus stop', Mateo moves Statement A to Point 1 and C to Unrelated Detail. | There it is—connecting 'three miles away' right to reaching distant families nails the match! | Guided practice logged; sea-otter transfer reserved. |
| Ambiguous | Mateo places A and B accurately but leaves C unplaced. | Both A and B are matched accurately! Take one quick peek at Statement C (turquoise paint)—does it support Point 1, Point 2, or Unrelated Detail? | Clarification prompt sent to complete the third card. |
| Access barrier | Audio playback stalls on Mateo's device mid-clip. | The audio stream paused—switch right to the full captioned transcript so you can finish matching with zero delay and zero penalty. | Access barrier switched to transcript view; zero penalty. |

---
## Grade 5 — Reshape one message for two tasks (`ccss.ela.5.sl.6`)
- **Packet ID**: `review-packet.speech.5` · **Packet Digest**: `52092e4407eca184…` · **Content Digest**: `9fdf9149156d40d2…`
- **Objective ID**: `u.speech.ccss.sl-5-6` · **Descriptor**: Adjust your speech to fit different contexts and tasks, using formal English when the task and situation call for it
- **Course / Offering**: `universal` (exact/band grade scope) · **Placement**: `exact_grade_anchor`
- **Synthetic Learner**: Diego (synthetic learner) — 10-year-old bilingual speaker who switches smoothly between Spanish-inflected family English and academic English and loves pitching school events.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.speech.06`, `blind-pair.speech.07`
- **Illustrative Classroom Task**: Diego reshapes a free Friday book-swap message for his bus friend Sam and for the school library committee using clear formal English.
- **Aivo Served Sequence**: Universal CCSS-ELA SL.5.6 pragmatic register adaptation with explicit home-register respect and full multimodal access.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Bus note: 'Hey Sam! Bring an old comic Friday—we're doing a totally free book swap in the lunchroom!' Committee proposal: 'Dear Library Committee, our class proposes hosting a free comic-and-novel exchange in the cafeteria on Friday afternoon. Students would trade gently used books at no cost.' | Awesome gear-shift! Friendly and lively for Sam, then crisp, complete, and respectful for the library committee while keeping every fact accurate! | Independent rubric artifact (CCSS SL.5.6 pragmatic register mastery demonstrated). |
| Realistic misconception | Diego writes for the committee: 'Yo library team, free comics Friday in the lunchroom, gonna be lit!' | That upbeat energy is awesome for inviting Sam on the bus! For the library committee, let's turn our Register Dial up to Formal: add a polite greeting, full sentences, and mention that students trade gently used books with no money involved. | Misconception routed (keeps_identical_register_or_adds_overstuffed_pompous_words); Register Dial checklist offered. |
| Assisted | Using the Register Dial checklist, Diego revises the committee note to 'Hello Library Committee, we would like to host a free Friday book swap in the cafeteria where students trade gently used books.' | Clean, clear formal upgrade—every detail the committee needs is right there! | Guided revision logged; octopus thank-you transfer preserved. |
| Ambiguous | Diego writes an ultra-formal note for BOTH Sam and the committee ('Dear esteemed bus companion Sam...'). | Your formal English is super clear! Now try relaxing Version 1 so it sounds like how you'd genuinely chat with a friend on the bus—showing both gears proves full register flexibility! | Clarification prompt sent to verify authentic two-register contrast. |
| Access barrier | Typing two full paragraphs fatigues Diego's hands. | Use speech-to-text dictation or our formal/casual clause tiles—shaping the wording for both audiences counts identically without extra typing. | Access barrier accommodated via dictation/tiles; zero penalty. |

---
## Grade 6 — Ask for space to finish a turn (`aivo.speech.6.resist-time-pressure`)
- **Packet ID**: `review-packet.speech.6` · **Packet Digest**: `a8e4d6af00041e6e…` · **Content Digest**: `452acbdbbfeeb12a…`
- **Objective ID**: `u.speech.aivo.fluency.6.resist-time-pressure` · **Descriptor**: Keep speaking at own pace when rushed, using pausing instead of speeding up
- **Course / Offering**: `service_plan` (Echo Communication Pacing & Self-Advocacy (SLP-Scoped)) · **Placement**: `local_progression_proposed`
- **Synthetic Learner**: Noah (synthetic learner) — 11-year-old who stutters and has an SLP service-plan self-advocacy goal for holding his comfortable pace when peers rush him.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.speech.07`, `blind-pair.speech.08`
- **Illustrative Classroom Task**: Noah rehearses choosing a calm turn-holding phrase for a fictional library-desk rush and explains why pausing protects his message.
- **Aivo Served Sequence**: SLP-scoped self-advocacy practice (service_plan_slp_scoped) affirming stuttering and AAC pacing separately from clinical fluency measurement.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Noah writes: 'Priya takes one slow pause instead of speeding up, looks at the librarian, and says calmly, "Just a second, I'm finishing my hold request"—rushing makes people forget what they came for.' | Steady, grounded self-advocacy! Holding that calm pause keeps Priya's message clear and respectful without letting anyone rush her turn. | slp_communication_practice: pragmatic self-advocacy strategy demonstrated in text (explicitly NOT logged as vocal fluency sample). |
| Realistic misconception | Noah picks 'Talk twice as fast and skip asking about the sequel so the classmate isn't annoyed.' | Being thoughtful of people waiting behind you shows kindness—and your turn matters just as much! Taking two steady seconds to finish your hold request barely changes the line time while letting you get the book you came for. | slp_communication_practice: rush-yielding misconception routed to 3-Second Pause Shield visual. |
| Assisted | After viewing the 3-Second Pause Shield card, Noah picks a short self-advocacy line: 'One sec, almost finished here!' | Short, calm, and effective—you claimed your space right away! | slp_communication_practice: prompted strategy selection logged. |
| Ambiguous | Noah selects 'Take a quiet pause and finish calmly without answering the rushing peer at all.' | Calmly holding your pace without engaging the impatient comment is a rock-solid strategy—what happens to your message when you stay steady like that? | Clarification prompt sent; quiet boundary-holding validated. |
| Access barrier | Noah prefers typing his rehearsal line privately rather than recording voice in a shared classroom. | Typing or tapping your self-advocacy strategy works seamlessly in Private Text Mode—microphone audio is always optional and strictly SLP-scoped. | Access preference honored cleanly; zero vocal sample claimed. |

---
## Grade 7 — Check what worked on a practice call (`aivo.speech.7.strategy-phone-calls`)
- **Packet ID**: `review-packet.speech.7` · **Packet Digest**: `0583e2495f1b8a6d…` · **Content Digest**: `c9401ef50dbaf346…`
- **Objective ID**: `u.speech.aivo.fluency.7.strategy-phone-calls` · **Descriptor**: Make a phone or video call using planned strategies, rating fluency and effort afterward
- **Course / Offering**: `service_plan` (Echo Pragmatic Call & Strategy Practice (SLP-Scoped)) · **Placement**: `local_progression_proposed`
- **Synthetic Learner**: Jordan (synthetic learner) — 12-year-old who stutters on phone greetings and works with a school SLP on practical call prep and self-compassionate debriefing.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.speech.08`, `blind-pair.speech.09`
- **Illustrative Classroom Task**: Jordan reviews Malik's fictional bike-shop call transcript, identifies what helped vs what added effort, and selects one keep + one tweak for a library-room call.
- **Aivo Served Sequence**: SLP-scoped call strategy practice (service_plan_slp_scoped) separating text/AAC debriefing from consented SLP-reviewed audio.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Jordan writes: 'Keep the calm pause at the start—that kept Malik steady. For the library call, write down three facts on a note first (date, how many people, quiet room) so there's zero mid-call hunting!' | Practical, calm debrief—keeping the opening pause and jotting those three library details upfront will make Call #2 feel much lighter! | slp_communication_practice: pragmatic call-strategy debrief logged (explicitly NOT a clinical vocal fluency sample). |
| Realistic misconception | Jordan says, 'Malik hesitated searching for tire size, so his strategy didn't work—he should memorize everything and talk super fast next time.' | Hunting for a number mid-call can definitely feel flustered! Notice his calm opening pause actually worked great—instead of memorizing fast, keeping that pause AND writing key numbers on a sticky note beforehand solves the fluster calmly. | slp_communication_practice: perfectionism misconception routed to Call Debrief Trio graphic. |
| Assisted | Using the Call Debrief Trio graphic, Jordan checks 'Message got across: Yes', keeps the calm pause, and adds a bullet note for the library call. | Checking 'Did my message get across?' first put the whole call in perspective! | slp_communication_practice: prompted debrief logged. |
| Ambiguous | Jordan writes: 'Just book the library room on the website instead of calling.' | Booking online is a completely smart everyday communication choice! Suppose the website is down and Malik does make a 30-second call—which prep note and pacing move would you pack? | Clarification prompt sent; online alternative affirmed while checking call-strategy planning. |
| Access barrier | Jordan gets anxious about live phone audio and asks if he has to dial a real voice call right now. | No live voice dialing required! Everything here is a safe fictional simulation in text, captions, or AAC—and live calls only happen with your own agreement alongside your speech teacher. | Access comfort confirmed; zero vocal recording pressure. |

---
## Grade 8 — Chart features from speech examples privately (`aivo.speech.8.chart-own-sample`)
- **Packet ID**: `review-packet.speech.8` · **Packet Digest**: `1c5a45385270a70a…` · **Content Digest**: `398f859c9e666eb5…`
- **Objective ID**: `u.speech.aivo.fluency.8.chart-own-sample` · **Descriptor**: Count and chart own disfluency types from a speech sample taken each month
- **Course / Offering**: `service_plan` (Echo Objective Speech-Feature Observation (SLP-Scoped)) · **Placement**: `local_progression_proposed`
- **Synthetic Learner**: Owen (synthetic learner) — 13-year-old who prefers analyzing supplied audio clips first before deciding whether to chart his own optional private clips with his SLP.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.speech.09`, `blind-pair.speech.10`
- **Illustrative Classroom Task**: Owen privately tallies repetitions, stretches, and silent pauses across two supplied kayaking audio exemplars and writes one neutral comparison note.
- **Aivo Served Sequence**: SLP-scoped private charting practice (service_plan_slp_scoped) excluding raw private notes from generic analytics and blocking automated clinical labeling.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Owen enters Clip A (2 repetitions, 1 stretch, 1 pause) and Clip B (0 repetitions, 1 stretch, 1 pause), writing: 'Both clips explained the kayak trip clearly; Clip B had fewer word repetitions and kept one gentle stretch.' | Calm, accurate, scientist-style observation—clear counts and respectful, neutral phrasing! | slp_communication_practice: neutral exemplar charting completed privately (zero vocal production claimed; raw note excluded from generic analytics). |
| Realistic misconception | Owen writes: 'Clip A had 4 bad mistakes and Clip B still messed up twice.' | Your ears caught all six exact moments across both clips! Let's swap 'mess-up' wording for neutral feature labels—repetitions, stretches, and silent pauses—because natural speech variation is observation data, never a grade on communicating. | slp_communication_practice: stigmatizing wording reframed with 3-Icon Neutral Legend. |
| Assisted | Using the 3-Icon Neutral Legend and 0.75x playback, Owen sorts 'rrr-reeds' as Stretch and '...' as Silent Pause accurately. | Slowing playback slightly made the stretch versus silent pause stand out cleanly! | slp_communication_practice: prompted observational tally logged. |
| Ambiguous | Owen clicks 'Keep personal voice chart strictly private' and submits only the supplied kayaking clip counts. | Keeping your personal workspace private and working on the supplied kayaking clips is 100% supported—your tally looks spot-on! | slp_communication_practice: supplied-exemplar tally logged; learner privacy preference upheld. |
| Access barrier | Owen uses hearing aids and finds fast background rustle in audio clips tiring. | Switch on the Clean Visual Transcript with feature-timing markers—you can complete the full charting comparison visually with zero penalty. | Access barrier resolved with clean visual transcript; zero penalty. |

---
## Grade 9 — Move frequent words within reach (`aivo.speech.9.organize-own-pages`)
- **Packet ID**: `review-packet.speech.9` · **Packet Digest**: `3299a470b2ccdf3f…` · **Content Digest**: `fdfc4c91855074c1…`
- **Objective ID**: `u.speech.aivo.aac.9.organize-own-pages` · **Descriptor**: Reorganize own device pages, moving often-used words to faster places
- **Course / Offering**: `service_plan` (Echo AAC System Autonomy & Customization (SLP-Scoped)) · **Placement**: `local_progression_proposed`
- **Synthetic Learner**: Kieran (synthetic learner) — 14-year-old multimodal AAC communicator who uses a switch-scanning speech tablet and wants faster access during drama club.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.speech.10`, `blind-pair.speech.11`
- **Illustrative Classroom Task**: Kieran reorganizes a mock 4x4 AAC Drama Rehearsal board so frequent rehearsal phrases sit in top-left switch-scan spots while Core words stay fixed.
- **Aivo Served Sequence**: SLP-scoped AAC customization practice (service_plan_slp_scoped) reinforcing core motor-plan stability and ergonomic tap-depth reduction.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Kieran leaves 'I', 'have', 'question', 'pause' locked, places 'still typing' and 'cue line' in Row 1 top-left for minimal switch scans plus 'stage left' and 'run again' on Page 1, moves the four rare nouns into a 'Props & Forms' folder, and writes: 'Top-left reaches my switch fastest!' | Expert ergonomic layout—locking Core words protects your motor memory, and putting 'still typing' and 'cue line' in Row 1 cuts your switch scans way down! | slp_communication_practice: AAC page-organization skill demonstrated on mock board (AAC system autonomy only; no vocal speech claim). |
| Realistic misconception | Kieran moves 'pause' out of the Core column into a folder so all theater nouns fit on Page 1. | Getting theater phrases within easy reach is a great instinct! Notice 'pause' is a high-power Core word you use across every class—if it shifts folders, your hand or switch has to hunt for it. Let's keep 'pause' anchored and tuck 'ticket tax form' into a folder instead! | slp_communication_practice: core-displacement misconception routed to 3 AAC Layout Checks card. |
| Assisted | After checking the 3 AAC Layout Checks card, Kieran restores 'pause' to the Core strip and folds the rare ticket form. | Nice catch keeping your Core strip steady while freeing up top-level speed! | slp_communication_practice: prompted layout revision logged. |
| Ambiguous | Kieran promotes all four rehearsal phrases accurately without moving rare words cleanly or explaining ergonomic choice. | You kept Core locked and brought all four frequent phrases right onto Page 1! Share one quick sentence on why you placed 'still typing' in that specific spot for Maya's access style. | Clarification prompt sent to check ergonomic rationale. |
| Access barrier | Dragging tiles on the mock board does not work smoothly with Kieran's single switch. | Tap 'Select Tile -> Choose Destination Slot' mode—zero dragging needed, and full switch-scanning support stays active. | Access barrier switched to click-to-swap slot editor; zero penalty. |

---
## Grade 10 — Describe differences in two voice recordings (`aivo.speech.10.compare-voice-states`)
- **Packet ID**: `review-packet.speech.10` · **Packet Digest**: `4d7f16ddb66150f5…` · **Content Digest**: `24716dc5dedcc182…`
- **Objective ID**: `u.speech.aivo.voice.10.compare-voice-states` · **Descriptor**: Compare recordings of own rested and tired voice and name what differs
- **Course / Offering**: `service_plan` (Echo Vocal Awareness & Perceptual Description (SLP-Scoped)) · **Placement**: `local_progression_proposed`
- **Synthetic Learner**: Priya (synthetic learner) — 15-year-old theater and debate student working with a school SLP on voice conservation and neutral self-monitoring.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.speech.11`, `blind-pair.speech.12`
- **Illustrative Classroom Task**: Priya compares two consented neutral voice recordings using non-clinical perceptual terms (clarity, roughness, volume fade) and names appropriate rest/SLP follow-up.
- **Aivo Served Sequence**: SLP-scoped perceptual awareness practice (service_plan_slp_scoped) enforcing strict non-clinical wording and zero automated voice screening.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Priya writes: 'Recording 1 stays smooth, clear, and steady through the last word; Recording 2 turns slightly rough/raspy on "bulletin", has brief pitch breaks, and fades quietly at the end. If that lasted several days, resting the voice, drinking water, and checking in with a speech teacher or caregiver makes sense.' | Exact, observant, and responsible—neutral sound cues with zero medical guesswork, paired with smart follow-up! | slp_communication_practice: neutral perceptual comparison demonstrated (auditory awareness only; zero personal vocal production claimed). |
| Realistic misconception | Priya writes: 'Recording 2 clearly has vocal cord damage and should whisper all week to protect it.' | Good eye noticing fatigue clues in Recording 2! Remember two helpful rules: we stick strictly to neutral sound descriptions (roughness, pitch breaks, fading volume) instead of guessing medical causes, and gentle silence/hydration beats whispering—whispering actually squeezes throat muscles harder! | slp_communication_practice: clinical-label and whispering misconceptions routed to 4 Neutral Voice Clues card. |
| Assisted | After checking the 4 Neutral Voice Clues card, Priya rewrites her summary using 'rougher clarity' and 'trailing volume' plus water/rest. | Spot-on descriptive language—clear, neutral, and practical! | slp_communication_practice: prompted perceptual revision logged. |
| Ambiguous | Priya writes 'Recording 2 sounds tired' without naming any concrete audible qualities. | You caught the tired shift right away! Which two specific clues in the sound—like roughness, breathiness, pitch breaks, or fading volume—gave that tired impression? | Clarification prompt sent to elicit concrete perceptual descriptors. |
| Access barrier | Priya is in a quiet study hall without headphones and cannot play audio out loud. | No problem—pause right here with zero penalty until headphones are ready, or inspect the visual wave + caption study guide first. | Acoustic environment barrier paused cleanly; zero penalty. |

---
## Grade 11 — Track a communication practice choice (`aivo.speech.11.self-practice-routine`)
- **Packet ID**: `review-packet.speech.11` · **Packet Digest**: `38c6827e48c11923…` · **Content Digest**: `ebd17129c09db026…`
- **Objective ID**: `u.speech.aivo.fluency.11.self-practice-routine` · **Descriptor**: Build a weekly self-practice routine and track strategy use without reminders
- **Course / Offering**: `service_plan` (Echo Self-Directed Communication Practice (SLP-Scoped)) · **Placement**: `local_progression_proposed`
- **Synthetic Learner**: Nadia (synthetic learner) — 16-year-old who uses combined spoken speech and text-backup scripts and is preparing to self-manage communication routines independently before senior year.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.speech.12`, `blind-pair.speech.13`
- **Illustrative Classroom Task**: Nadia builds Carlos's adult-free weekly school communication routine and adapts its trigger cues and tracker for a loud weekend makerspace.
- **Aivo Served Sequence**: SLP-scoped weekly routine design (service_plan_slp_scoped) separating private strategy planning from clinical fluency evaluation.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Nadia writes: School week — Pause 2 seconds before answering in Tue lab, Thu seminar, and Fri lunch order; track with 3 tiny check dots in phone notes. Makerspace adaptation — Pre-shift check putting a quick card/AAC phrase ready before entering the loud shop, plus one calm pause when tools switch off, logged on the bus ride home. | Smart, grounded design—your triggers fit right into Carlos's real week with zero nagging, and prepping a visual/AAC backup before stepping into the loud makerspace is awesome adaptability! | slp_communication_practice: self-directed routine design and transfer demonstrated (planning only; zero vocal fluency sample claimed). |
| Realistic misconception | Nadia writes: 'Ask the makerspace teacher to remind Carlos every 15 minutes and score him out of 10 on smoothness.' | Having supportive mentors helps, yet relying on 15-minute adult reminders and smoothness scores takes agency away from Carlos! What built-in moment—like clocking in for his shift or putting on safety goggles—could cue his calm pause automatically? | slp_communication_practice: adult-dependency misconception routed to Anchor + Tiny Action + 10-Second Check card. |
| Assisted | Using the Anchor + Tiny Action card, Nadia hooks Carlos's cue onto putting on safety goggles at shift start and switches to a 10-second post-shift note. | Hooking the cue right onto safety goggles makes it effortless and 100% Carlos's own! | slp_communication_practice: prompted adaptation logged. |
| Ambiguous | Nadia builds a strong Part A school routine but leaves Part B's makerspace adaptation brief ('do the same thing'). | Part A looks super realistic! Since the makerspace is louder and has no class bells, which new trigger cue or noise-friendly backup tool could swap in for class bells? | Clarification prompt sent to check environmental adaptation in Part B. |
| Access barrier | Nadia wants to test a personal version of the tracker but asks if teachers can read her private comfort ratings. | Anything you type inside Private Routine Mode stays strictly private to you and is excluded from generic analytics—you choose if and when you want to share notes with your speech teacher. | Privacy control confirmed; zero penalty. |

---
## Grade 12 — Use a self-directed voice-care routine (`aivo.speech.12.independent-voice-routine`)
- **Packet ID**: `review-packet.speech.12` · **Packet Digest**: `2b8549f4feb10b44…` · **Content Digest**: `7e4b47987c121d64…`
- **Objective ID**: `u.speech.aivo.voice.12.independent-voice-routine` · **Descriptor**: Run a daily voice routine of warm-up, hydration, and rest without prompts
- **Course / Offering**: `service_plan` (Echo Transition Voice-Care Autonomy (SLP-Scoped)) · **Placement**: `local_progression_proposed`
- **Synthetic Learner**: Maya (synthetic learner) — 17-year-old graduating senior transitioning out of school-based SLP voice support into a part-time retail role and community college.
- **Blind Neighbor Comparison Pair(s)**: `blind-pair.speech.13`
- **Illustrative Classroom Task**: Maya adapts Tessa's SLP-approved daily voice-care card for both a loud hardware-store shift and a quiet college seminar, including clear safety pause cues.
- **Aivo Served Sequence**: SLP-scoped transition voice-care routine practice (service_plan_slp_scoped) enforcing strict separation between routine planning and clinical vocal production.

| Case | Learner Response | Assistant Next Utterance | Evidence Entered |
| --- | --- | --- | --- |
| Independent success | Maya retains rested morning warm-up, 90-min hydration, and post-activity quiet rest for both; adds stepping closer, aisle-tag pointing, and under-counter water for the hardware store; adds desk water bottle and calm pacing for seminar; and writes: 'If scratchiness or tightness shows up, skip warm-ups, use true silence/notes—not whispering—and contact an SLP or doctor if it lasts multiple days.' | Ready-for-anything transition plan—practical environmental adjustments for both spaces, smart privacy boundaries, and clear safety instincts! | slp_communication_practice: transition voice-care planning demonstrated (planning/self-advocacy only; never logged as clinical vocal production). |
| Realistic misconception | Maya writes: 'During the hardware shift, whisper quietly to rest your throat and do two extra loud hum warm-ups before seminar.' | Wanting to protect Tessa's voice before seminar is great foresight! Two quick voice-science flips: whispering actually squeezes throat muscles harder than relaxed quiet voice (so true silence + pointing/notes rests much better), and extra loud warm-ups on a tired throat add strain rather than relief. | slp_communication_practice: whispering/over-warming misconception routed to Pro Voice-Care Decision Tree. |
| Assisted | After checking the Pro Voice-Care Decision Tree, Maya replaces whispering with true quiet rest + aisle notes and drops extra loud warm-ups. | Clean, safe revision—that decision tree makes choosing rest vs warm-up crystal clear! | slp_communication_practice: prompted adaptation logged. |
| Ambiguous | Maya adapts Setting 1 and Setting 2 well but omits when Tessa should pause warm-ups or contact a specialist. | Your hardware-store and seminar adjustments are super practical! Add one safety rule: what signal tells Tessa to skip morning warm-ups and reach out to a speech specialist or healthcare provider? | Clarification prompt sent to confirm safety red-flag boundary. |
| Access barrier | Maya asks if she needs to record a voice warm-up audio sample to finish the activity. | No audio recording required—designing and adapting the routine card in text or AAC completes this transition planning practice fully, and live voice checks stay strictly between you and your speech teacher. | No-forced-audio reassurance provided; zero vocal production claimed. |


# Room to explore

[Open the 24-page design review](Aivo-Adaptive-Design.pdf) or download the [standalone interactive sample](Aivo-Adaptive-Explore.html) and open it in a browser. No server, build or network connection is needed. The official Aivo Learning logo sits in the learner header. The adjacent reviewer controls simulate host choices using fictional activities.

## Start with SEL and Speech

1. **Harmony opens first.** Choose a sky, clear it by choosing it again or press **Skip**. Changing activities clears the check-in. Visit the reading corner to adjust light, sound and clutter in the illustration. Rehearse an invitation or a boundary about sharing a photo. No photo is taken, no mood is inferred and no choice is scored.
2. **Select Speech.** Compare the start of *seal*, *eel* and *wheel*. Tap syllables, build a request or ask a clarifying question. **Hear request** plays a fixed local example. A learner can also point or use scanning. Echo never listens to the learner, estimates pronunciation or treats silence as a failed attempt.
3. **Use Preview** to choose a grade, access mode, subject and skill, then select **Try lesson**. Larger screens also have a direct activity selector. Try the same activity in Pre-K and grade 11. The grade changes its presentation. Changing a subject’s practice skill leaves the other subjects alone.

The lead recorded owner approval of [D11](../../../../docs/agent-handoff/platform-redteam-2026-12-13/DECISIONS.md) on 13 December 2026. Exploration is preferred for practice. A structured plan takes precedence. Independent checks stay separate and keep access supports. No release, assessment or data-policy decision is implied.

## Fourteen tutors, sixteen subject routes

Sage covers reading and writing. Compass covers life skills and executive function. The other twelve tutors each have one route. The local design uses the [tutor roster](../../../../packages/brand/src/tutors.ts) and [subject routing table](../../../../packages/lesson-shell/src/renderable-lesson-contract.ts). All 16 share the same Cloud Coach. Tutor names identify the subject expertise.

| PDF | Tutor | Subject route | Four practice choices |
| --- | --- | --- | --- |
| 3 | Harmony | SEL · `sel` | Weather check-in, Sensory choices, Joining a group, Sharing boundaries |
| 4 | Echo | Speech · `speech_language` | Sound contrasts, Syllable beats, Making a request, Clarifying a plan |
| 5 | Nova | Math · `math` | Counting, Equal groups, Ratios, Linear models |
| 6 | Sage | Reading · `reading` | Rhyming, Compound words, Inference, Compare sources |
| 7 | Sage | Writing · `writing` | Sentence parts, Vivid verbs, Tone, Write for an audience |
| 8 | Spark | Science · `science` | Light direction, Angles, Proportions, Shadow scale |
| 9 | Chrono | History · `social_studies` | Everyday objects, Change over time, Layers of evidence, Source reliability |
| 10 | Atlas | Geography · `geography` | Land and water, Compass directions, Elevation, Route trade-offs |
| 11 | Pixel | Coding · `coding` | Movement sequences, Repeat loops, Conditional rules, Route optimization |
| 12 | Forge | STEM · `stem_engineering` | Direction of rotation, Gear ratios, Idler gears, Compound gear trains |
| 13 | Cadence | Music · `music` | Steady beat, Repeating motifs, Offbeats, Chord inversions |
| 14 | Muse | Creative arts · `creative_arts` | Shape and color, Repeating patterns, Mirror composition, Rotational symmetry |
| 15 | Vigor | PE · `pe_health` | Aim a pass, Ball travel, Pass patterns, Open space |
| 16 | Lingua | Languages · `world_languages` | Market words, Quantities, Polite requests, Changing plans |
| 17 | Compass | Life skills · `life_skills` | Packing for the weather, Planning time, Picnic budget, Saving for later |
| 18 | Compass | Executive function · `executive_function` | Focus space, Memory tools, Task order, Flexible planning |

## How the preview adapts

- **Age and grade.** Four presentations cover Pre-K through grade 2, grades 3–5, grades 6–8 and grades 9–12. Earlier grades use shorter prompts and larger targets. High school learners have a smaller coach and task-specific hints when they request one in full-language practice. The phone path opens to Get Ready, Learn, Try Together, Practice, Show What You Know and Reflect.
- **Academic functioning.** The reviewer selects each subject’s concept separately. No skill is locked to an age, and the grade labels on PDF pages 3–18 only describe the captures. The 64 activities illustrate design patterns. They do not define a complete curriculum, qualification scale or automated placement rule.
- **Communication and access.** Independent exploration, guided exploration, short directions, point or select, and cause and effect are available for all subjects. A sixth setting previews an unknown profile. In cause and effect, one responding object replaces the regular task. It cannot complete the held objective. The word board uses text and optional audio. D3 still governs licensed AAC symbols.
- **Sensory and motor supports.** Preview offers quiet scenes, larger text, contrast, Atkinson Hyperlegible and switch scanning. Vigor accepts imagined and seated activity. Audio examples are optional, stored locally and independent of microphone access.

## Compare the plans

- Choose **Grade 10 across subjects**. Count in Math, look for evidence in Reading and change the angle in Science. Communication support follows the learner across the subjects. Practice drafts stay in this tab until refresh or close. The optional check-in clears when the learner leaves it.
- Choose **Structured story practice**. Select an event. The coach changes the single cue when the learner selects a position. Change **Practice preference** without losing the draft. The learner can go back and revise it.
- Choose **Independent weather check**. Mark a clue and try a choice. Only **Use this answer** confirms the intention locally. **Change answer** reopens it. No grading, progress, message or response leaves the page. The real host must honor its existing attempt and submission rules.
- On a phone, expand **Path** to see the six labels, then collapse it to return to the same work. On a tablet all six are visible. This is an orientation aid. The sample does not implement a whole six-stage lesson.
- Under **More supports**, try quiet scenes, Atkinson Hyperlegible, high contrast or switch scanning. Space activates the scanned control. Escape pauses or resumes scanning outside a dialog. The adult help control can display or speak a request to someone nearby. It cannot contact a remote adult.

## Rules for a future host

| Situation | Presentation and evidence |
| --- | --- |
| Teaching, rehearsal or reflection | Allow replay and participation. Never infer mastery from viewing, tapping, telling the coach how it felt or asking for more time. |
| Guided teaching | Keep the assigned guidance and record guided work through the existing service. A correct response cannot turn a guided step into a fresh check. |
| Practice | Prefer exploration when permitted. Apply a structured preference or plan when requested. Preserve required supports and the objective. A reversible edit is a draft. Only a deliberate answer may enter the normal submission flow. |
| Independent check | Use a fresh, authorized check. Keep access tools, including permitted read-aloud, communication, breaks and adult help. This sample withholds answer coaching on both check tasks. In production, if teaching help is needed, follow the approved supported route and preserve exposure history. Never treat a prompted, exposed or retried response as fresh independent evidence. A request for access help alone says nothing about mastery. |
| Unknown or incompatible input | Preserve current work. Do not guess the role from a layout, take a score from the browser or substitute an easier objective. Use the host's approved accessible equivalent or pause for help. The single cause-and-effect tile is separate participation, with the original activity on hold. |

Use the server-provided role, support policy and exposure ledger. The distinction between instructional exposure, participation, guided practice, supported work and independent evidence is in [teaching/evidence.ts](../../../../packages/lesson-shell/src/teaching/evidence.ts). The [activity planner](../../../../packages/lesson-shell/src/generated-activity.ts) keeps practice separate from the fresh check. The sample binds the two fictional check slots explicitly. A detached Studio task cannot establish permission for help or credit.

**Who decides.** Adults confirm communication needs, accommodations and structured plans with the learner and the relevant plan. Preserve learner preferences and required supports. The Virtual Brain may propose changes for human review. Do not infer a disability, communication profile or access need from behavior, age, reading level or performance. Automatic objective assignment and eligibility depend on D7 and Gate B. The preview uses manual skill choices, including age-respectful treatment for older learners practicing foundational skills.

**Artwork and symbols.** The official [logo](../../../../apps/web/public/assets/aivo-logo-purple-sm.png) is embedded unchanged in the sample and in the PDF source. The Cloud Coach uses the approved [Aivo vector masters](../cloud-coach/README.md) under D10. The activities and interface icons use original, machine-assisted SVG paths written for the samples. The communication choices are words and offline audio clips. Each subject has one original cause-and-effect illustration. No AAC symbol library, third-party communication board, Mulberry, ARASAAC, SymbolStix or PCS artwork is included. This gives no evidence that text works for a learner who needs symbols. Symbol selection and licensing remain open under D3. Offline voice clips were synthesized from fixed fictional prompts and short phrases with Flite through FFmpeg. Inter and Atkinson font licence notices are embedded in the HTML.

**Scope.** The [format map](FORMATS.md) covers seven small examples, including two practice projections from fictional eight-step plans. The [checklist and rerun instructions](CHECKLIST.md) cover browser geometry, interactions, contrast and data boundaries. No production renderer, real lesson generation, scoring, access record, consent flow, native surface or Virtual Brain write changed. CX3-1 remains separate from the CX2-1 and CX2-2 foundations. The 34 px controls in the earlier product host still need the input owner's fix.

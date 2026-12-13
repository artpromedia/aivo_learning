# Adaptive exploration for practice

[Open the eight-page design review](Aivo-Adaptive-Design.pdf) or download [the standalone interactive sample](Aivo-Adaptive-Explore.html) and open it locally. No server or build is required. The reviewer toolbar is outside the lesson. Use **Preview**, select an example and choose **Try lesson**. The toolbar simulates the choices a host would provide. No learner profile is loaded.

On 13 December 2026 the owner confirmed a preference for exploration in practice, with structured plans honored and independent checks kept separate. The lead owns the formal D11 entry. This design review does not authorize a learner-wide rollout.

## What to try

- Choose **Grade 10 across subjects**. Count in Math, look for evidence in Reading and change the angle in Science. Communication support follows the learner across the subjects. Choices remain in this tab until refresh or close.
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

**Artwork and symbols.** The Cloud Coach uses the approved [Aivo vector masters](../cloud-coach/README.md) under D10. The activities and interface icons use original, machine-assisted SVG paths written for the samples. The communication choices are words and offline audio clips. The splash, moons, book, writing and music scenes are illustrations for cause and effect. No AAC symbol library, third-party communication board, Mulberry, ARASAAC, SymbolStix or PCS artwork is included. This gives no evidence that text works for a learner who needs symbols. Symbol selection and licensing remain open under D3. Offline voice clips were synthesized from fixed fictional prompts and short phrases with Flite through FFmpeg. Inter and Atkinson font licence notices are embedded in the HTML.

**Scope.** The [format map](FORMATS.md) covers seven small examples, including two practice projections from fictional eight-step plans. The [checklist and rerun instructions](CHECKLIST.md) cover browser geometry, interactions, contrast and data boundaries. No production renderer, real lesson generation, scoring, access record, consent flow, native surface or Virtual Brain write changed. CX3-1 remains separate from the CX2-1 and CX2-2 foundations. The 34 px controls in the earlier product host still need the input owner's fix.

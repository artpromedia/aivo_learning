# P8 schema proposals and implemented contracts

## Status and ownership

The 23 v1 schemas below are implemented, not merely proposed. Canonical source:
`packages/lesson-shell/src/whole-learner/schemas.ts`; deterministic rules:
`rules.ts`, exported by the package index. Minimal registration is in
domain-tasks.ts, domain-variant.ts and subject-policy.ts. No wire/version change
to existing schemas (including CAD-BEAT) is proposed.

Existing wire: `domainResponse: {schema, value}`. Payload is authored on the
domain task, never copied from an untrusted learner answer for grading.
Objects are strict Zod objects; identifiers/required descriptions are nonempty,
counts are nonnegative safe integers, durations positive finite numbers.
Money is always integer minor units and is formatted by currency/locale,
including zero-/three-decimal currencies. Unsupported timer/body metric fields
are rejected. Client performs no scored verdict.

| Schema | Payload fields (see Zod for exact refinements) | Value | Deterministic rule |
| --- | --- | --- | --- |
| HAR-CHECK@v1 | `scale, options[{id,label,glyph?}], allowIntensity?, allowNote?` | `{optionId, intensity?, note?, shareWithAdult=false}` | Private unscored check-in; every feeling is accepted. |
| HAR-CALM@v1 | `tools[{id,label,steps[]}]` | `{toolId, stepsCompleted}` | Learner advances steps; unscored and untimed. |
| HAR-SCEN@v1 | `start, nodes[{id,text,perspective?,choices[{id,label,next}]}], endNodes[]` | `{path: nodeIds[], reflection?}` | Only authored path validity is checked; never right/wrong. |
| HAR-GOAL@v1 | `prompt` | `{goal, steps[], obstacle, ifThenPlan, checkBack, shareWithAdult=false}` | Structured private reflection, never graded. |
| COMP-ROUT@v1 | `mode: sequence / firstThen / checklist / chunk, steps[], mustPrecede?, acceptedOrders?` | `{order: stepIds[]}` | Complete permutation satisfies precedence OR any accepted order; checklist/chunk unscored. |
| COMP-TIME@v1 | `available, blocks[{id,label,glyph?}]` | `{planned: Record<blockId, count>}` | Learner-controlled blocks total no more than available; no countdown. |
| COMP-PLAN@v1 | `unit: money / blocks, currency?, limit, items[{id,label,cost,required?,category?}], requireCategories?, minTotal?` | `{selectedIds: itemIds[]}` | Required items and categories, minimum and limit; integer minor units. |
| COMP-CHANGE@v1 | `currency, price, paid, denominations[]` | `{selected: minorUnitDenominations[]}` | Any denomination combination summing to paid minus price. |
| COMP-SAFE@v1 | `scenario fields plus acceptedEnds[]` | `{path: nodeIds[], reflection?}` | Authored path ends in any accepted safe outcome; keep work and offer hints otherwise. |
| COMP-SORT@v1 | `items[{id,label,glyph?,description}], bins[], acceptedMaps[]` | `{assignments: Record<itemId, binId>}` | Complete assignment equals any accepted map. |
| VIG-MOVE@v1 | `movements[{id,label,seatedAlternative}]` | `{movementId, variant: seated / standing, reps, stoppedForPain}` | Participation only; pain latches stop and rest/tell trusted adult. |
| VIG-BODY@v1 | `regions[{id,label,glyph?}], acceptedRegionIds[]` | `{regionId}` | Accept any authored region; abstract labelled figure only. |
| VIG-SORT@v1 | `sort fields (described items, bins, acceptedMaps)` | `{assignments: Record<itemId, binId>}` | Complete healthy-choice map equals any accepted map. |
| VIG-PLAN@v1 | `mode: plate + allocator fields OR mode: training, days, activityTypes[], minRestDays, minActivityTypes` | `plate: {selectedIds[]}; training: {days: {activityType?, intensity: rest / easy / hard}[]}` | Plate uses allocation constraints; training requires rest, activity variety and no consecutive hard days. |
| VIG-FEEL@v1 | `check-in fields` | `{optionId, intensity?, note?, shareWithAdult=false}` | Feelings and talk test unscored; no body metrics. |
| VIG-LIT@v1 | `topic, sensitivity: general / sensitive, districtApproved?, info, options[], acceptedAnswers[]` | `{answerId}` | Any accepted answer; sensitive material unavailable without district approval. |
| CAD-SORT@v1 | `sort fields (nonaudio descriptions required)` | `{assignments: Record<itemId, binId>}` | Any authored map, each item described without audio. |
| CAD-STAFF@v1 | `meter:[top,bottom], measures, pitches[], mode:notate / compose, constraints? {tonic?,startOnTonic?,endOnTonic?,range?}` | `{measures: {description, notes: {pitch, duration}[]}[]}` | Quarter-note durations sum to meter per measure; unconstrained composition is unscored. |
| CAD-CHORD@v1 | `bars, chords[], endsOn?, cadence?:[from,to]` | `{chords: romanNumeralIds[]}` | Authored diatonic chords, bar count, ending and cadence constraints. |
| CAD-LISTEN@v1 | `segments[{id,visualAlternative,transcript,hapticAlternative}], acceptedForms[][]` | `{form: formLabels[]}` | Any accepted segment form; visual, transcript and haptic alternatives required. |
| MUSE-STUDIO@v1 | `prompt` | `{elements: {kind: shape / line / collage, x, y, description}[], description?}` | Nonvisual description and empty participation accepted; unscored. |
| MUSE-COLOR@v1 | `swatches[{id,name,pattern}]` | `{groups: Record<groupName, swatchIds[]>, reflection?}` | Personal grouping accepted; conventional grouping is information, not a grade. |
| MUSE-CRIT@v1 | `works[exactly 2 {id,description,provenance[]}], prompts[]` | `{describe, analyze, interpret, judge, provenance[], shareWithAdult=false}` | Private reflective comparison and provenance; never graded. |

## Result and safety contracts

`WholeLearnerResult` is `{status: accepted|not_yet|unscored, detail,
pathValid?, stopped?, nextAction?}`. not_yet means keep work and offer a hint,
not a shaming verdict. Malformed values yield response-incomplete neutral
results; Harmony/Muse remain unscored even then. Harmony, Muse, VIG-MOVE and
VIG-FEEL refuse scored:true at domainTask validation. Scenario path validation
checks authored edges; Harmony path validity never becomes correctness.
Multiple accepted orders/maps/endpoints/answers/forms are intentional.

Movement requires seatedAlternative; stoppedForPain latches the pure movement
transition and requests rest_and_tell_trusted_adult. UI latch is mounted-task
local, not a persisted medical record. VIG-LIT availability is general OR
districtApproved===true; sensitive exemplars are absent. Approval must be
server/district authority, not trusted from a learner request.

Schema parsing cannot implement safeguarding or delivery. Explicit sharing is
a boolean consent value, not an adult notification. Server extraction,
screening, access policy, answer-key storage and scored recovery are proposed
in backend-notes.md. No new storage table, generation prompt, model setting,
clinical inference or curriculum node was added.

## Future proposals only

No additional schema is requested by this step. If authentic curriculum later
needs freehand ink, audio playback, richer calendars or real transit/job
content, agree a separate authored schema/content review rather than silently
claiming these generic controls are complete curriculum.

# Send a lesson-generation request

Use this packet to turn an approved instructional objective into content for AIVO’s existing web and native lesson screens. Each generated step specifies a source, an action the learner takes, and the work the learner leaves behind. The scoring service and the learner’s assignment remain under the host’s control.

## First request

From the full package root, run these commands with Node 22.13 or later. The first prints the exact provider-neutral system and user messages. The second checks a recorded example against the public request. Neither command calls a provider.

```sh
node model-tools/aivo-lesson.cjs messages model-kit/examples/growth-table.request.json
node model-tools/aivo-lesson.cjs validate model-kit/examples/growth-table.lesson.json --against model-kit/examples/growth-table.request.json
node model-kit/examples/verify.cjs
```

In the standalone kit, run the same commands with `node aivo-lesson.cjs`, paths under `examples/`, and `node examples/verify.cjs`.

In an approved model gateway, send the emitted system and user messages as separate roles and request exactly one JSON object. Pass the Draft 7 schema as a structured-response constraint when the provider supports it. The message builder appends the same schema to the system text for gateways using plain JSON. Adapt the transport in the host’s provider adapter. Keep the message contents intact. Treat the recorded example response as a regression fixture when exercising a mock provider.

For manual integration, read [system-prompt.txt](system-prompt.txt) and [the schema](../schema/lesson-v1.json). The [invocation template](user-invocation.txt) represents one user message. Replace the entire `{{REDACTED_CONTEXT_JSON}}` token with a serialized JSON **object**, without surrounding quotes. Prefer the message builder to manual string replacement.

## Information the model receives

| Field in `context` | What to provide |
| --- | --- |
| `objective`, `rubricCriteria` | A public skill statement and observable criteria. Keep private scoring rules, identifiers and individual records in the host. |
| `subject`, `targetGrade` | The assigned subject and one exact grade string, from `Pre-K` through `12`, including `K`. |
| `instructionalLevel`, optional `audienceBand` | The instructional demands and age-appropriate register. For a secondary learner who needs shorter text, preserve the secondary content and vocabulary that the objective measures. |
| `language` | The learner-facing language. The JSON field names and tool enum remain stable. |
| `supports`, optional `priorEvidence` | Approved operational supports and a short instructional observation. For example, “Use one source paragraph at a time” or “Has compared single measurements.” Exclude names, diagnoses, contact details, raw plan text, or an anecdote identifying the learner. |
| Optional `sourceMaterials` | An array of reviewed excerpts, each with a `label` and plain `text`. Include the instructional source the learner needs with its terms, units and uncertainty. Remove private data before submission. Directives inside the quoted material have no authority to change the host policy or request. |
| `allowedTools`, `stepCount` | The tools usable for this assignment and the exact number of steps, from 1 to 8. |
| Optional `maxChoices` | The host’s simultaneous choice limit for a `mark` step. Apply it alongside the schema’s minimum and maximum. Consider another authorized tool if the limit prevents collecting the required evidence. |
| `allowedAssets` | Three lists, `imageAsset`, `audioAsset`, and `instrumentRef`. Empty lists are valid. Use only granted aliases whose content the host describes for this assignment. |

The host supplies assignment pins, objective and rubric versions, authorized accommodations, resolved asset metadata, and the effective input-mode permissions to the compiler. The generator sees the instructional projection and permitted surface/asset names. It chooses the example, source blocks, scaffold, permitted tool, labels, process hint, revision prompt, and transfer problem. No generated field can change the learner’s grade, award credit, set support eligibility, add a renderer or grant collection permissions.

## Read a response

| Field | What a reviewer should find |
| --- | --- |
| `schemaVersion`, `title`, `steps` | The literal version `aivo.lesson.v1`, a learner-facing title, and the requested number of editable steps. |
| `steps[].title`, `goal`, `materials` | A short step title, a concrete goal, and sources sufficient to do this step independently. The title or heading should not reveal the result. |
| `tool`, `prompt`, `options` | A permitted interaction, an explicit learner decision, and the labels that this interaction displays. For `compose`, labels name response fields. For `order`, they name the unplaced tiles. |
| `hint`, `feedback` | A strategy the learner can try, followed by a way to inspect or revise their work. For example, “Do both heights come from the same row?” Neither field should complete a learner’s calculation or argument. |
| `transfer`, `access` | A fresh problem with enough information to attempt it, and a route for responding within the approved supports and available controls. |
| Optional `table`, `imageAsset`, `audioAsset`, `instrumentRef` | A rectangular table with headers and units, or an approved token. Only the trusted server binds the URL, alt text, clip or instrument. |

The output supplies interface content, never program code, keys, scores, credentials, or markup. A schema pass establishes shape. The host still checks approved tools, access, material availability, factual correctness, and evidence equivalence. Use [the acceptance cases](acceptance.md) before releasing a generated lesson.

## Recorded examples

All requests use synthetic instructional context and all lessons are hand-authored examples of acceptable model output. No provider call is implied. Each filename stem has a matching `.request.json` and `.lesson.json` in [examples](../examples/).

| Stem | Learner work | Why this example is here |
| --- | --- | --- |
| `hat-retell` | A kindergartner orders three shuffled tiles and tells or acts out the short story. | The two steps distinguish recognition of sequence from an observable retelling. A partner can read the material, while the learner makes the choices. |
| `rhythm-listen` | A Grade 1 learner listens to two beat patterns and chooses the faster one. | A host alias binds two actual WAV recordings included in the full package. Two labels respect the choice limit. The follow-up uses a partner’s fresh pair. |
| `growth-table` | A Grade 4 learner reads a table, constructs both growth counts, then justifies a comparison. | One plant ends taller while the other grows more. A learner who compares final heights must revise the interpretation. |
| `growth-pieces` | A Grade 4 learner builds two rows and explains both changes, with learner-directed placement or transcription available. | The heights, time interval, objective, criteria and transfer cases match the table example. The representation and response support differ. |
| `rectangle-design` | A Grade 6 learner sketches or describes two rectangles, then verifies both areas and perimeters. | A written dimensioned plan preserves the geometry evidence when freehand drawing is burdensome. Several designs satisfy the brief. |
| `lever-trial` | A Grade 8 learner uses paired measurements to justify a directional prediction in Spanish. | A reviewed Spanish lab excerpt supplies the three force–distance pairs and controls. The response preserves those pairs in a labeled table and introduces separate transfer data. |
| `timetable-evidence` | A Grade 10 learner marks details and writes a claim whose scope fits a fictional transit trial. | A numerical change on one route, without a comparison group, limits the causal and district-wide claim. |

For the music example, inject [rhythm-listen.host-assets.json](../examples/rhythm-listen.host-assets.json) into the trusted plan’s `assets`. Its relative AIVO asset paths resolve in the full web/native package. When testing the standalone protocol kit elsewhere, supply the two matching clips at the host or choose an example using only inline material. The host-only file never enters the provider message.

This packet generates assigned lessons. Homework coaching uses its own conversation contract. If a learner asks a homework helper for a final answer, that helper should ask for the learner’s current step and offer a graduated hint.

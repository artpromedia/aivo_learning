# Teach through AIVO's lesson interface

AIVO supplies the learning objective, evidence criteria, reading level, audience, approved accommodations and available interaction tools. The model returns a lesson as versioned JSON. A single step can ask a learner to make a model, mark evidence, arrange a sequence, write an explanation, sketch a relationship, build on a board or demonstrate a skill. The same accepted JSON feeds the web and native players.

## Try one generation

1. Pick a paired sample under `examples/`. Compare `growth-table` and `growth-pieces` first. They target the same mathematical understanding through different presentations.
2. In the stand-alone authoring kit, run the commands below from its top directory. The included CLI runs on Node 22.13+ with no package installation. In the full React source bundle, run `npm ci` and `npm run build:model-cli`, then use `node model-tools/aivo-lesson.cjs` with input paths under `model-kit/examples/`.
3. Send the emitted system and user messages to the approved AIVO model through its existing server gateway. Where supported, supply `schema/lesson-v1.json` for structured output. The messages also contain the full contract for a model that can only return JSON text. Save the model’s response as a UTF-8 JSON object.
4. Validate the response and its requested capabilities. Then open **Model lesson preview** on the branded reviewer screen and paste the JSON. On web you can also choose a local JSON file. The preview uses synthetic host approvals and makes no model or network call.
5. To preview the assignment at its intended grade, enable **Preview assignment context**. Enter the grade, subject and optional objective, or paste the paired public request under **Use a paired public request** and select **Apply request context**. Each assignment keeps separate work. Leaving this control off preserves the original Grade 7 Inquiry draft.

```sh
node aivo-lesson.cjs messages examples/growth-table.request.json > messages.json
node aivo-lesson.cjs validate examples/growth-table.lesson.json --against examples/growth-table.request.json
node aivo-lesson.cjs schema
```

To validate an actual response from your approved gateway:

```sh
node aivo-lesson.cjs validate model-response.json --against examples/growth-table.request.json
```

For the included music example, the demo host resolves `beat_pair` to the two packaged WAV files under `public/aivo-studios/`. The web preview supplies both clips. Native playback uses the host’s audio adapter. New media must come from the assignment’s trusted resource map.

The CLI validates the structure, the step count, the allowed tools, the selection limit on marking tasks, and the material aliases. The server also applies the current learner’s response permissions, checks curriculum accuracy and requires an acceptance receipt. A syntax pass cannot establish what a child learned.

## Authoring and release boundaries

| Decision | Owner |
|---|---|
| Curriculum target, rubric, approved support revision and response permissions | Authenticated AIVO host. Supply a minimal instructional summary. Keep identifying records and private IEP text in the authorized service. |
| Context, materials, editable learner task, hints, revision feedback and fresh application | Lesson model, within the approved task and schema. Models may request resources by authorized aliases. |
| Controls, focus order, keyboard or touch operation, drawing and saved drafts | Shared React/RN interaction patterns. A new lesson or topic can use these without a new UI build. A new interaction type requires a schema and renderer release on both platforms. |
| Publishing, scoring, progression, mastery and rewards | AIVO services. Store the original model version, request and review receipts. Publish the accepted generation once and restore that exact generation on resume. |

When work depends on a class reading or measurement table, send the reviewed excerpts in `sourceMaterials` and keep their provenance in the host. Compare the model’s selected facts, quantities and units with the supplied sources before publishing.

The host can adapt the next assigned occurrence from verified learner work. For example, if a learner compares final heights but overlooks starting heights, the next authorized request can retain the same growth objective and include that observation in `priorEvidence`. Supply an approved smaller choice set or quantity model when appropriate. Preserve the earlier lesson and its artifact for revision. A changed learning target needs its own authorized rubric.

The examples are authored reference outputs for testing this protocol. Use an actual model run and AIVO review receipts when evaluating a deployed model.

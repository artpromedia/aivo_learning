# MUSE teaching-first studios

All **245** art catalogue skills now generate schema-valid `teaching-segment/v1` models in web and native studios. **Pending generation: 0.** This is bounded screen-teaching coverage, not qualification of every catalogue evidence statement or certification of physical art-making.

## Final family coverage

| Family | Kind | Mapped | Generating | Pending |
| --- | --- | ---: | ---: | ---: |
| Visual elements | composition_canvas | 27 | 27 | 0 |
| Color/value/light | color_lab | 16 | 16 | 0 |
| Drawing/observation | drawing_stages | 22 | 22 | 0 |
| Painting/media | paint_layers | 27 | 27 | 0 |
| Collage/mixed media | collage_board | 10 | 10 | 0 |
| Printmaking | print_matrix | 5 | 5 | 0 |
| Sculpture/form | form_builder | 2 | 2 | 0 |
| Clay/fiber | weave_loom | 8 | 8 | 0 |
| Photo/moving image | frame_sequence | 8 | 8 | 0 |
| Digital design | layout_hierarchy | 9 | 9 | 0 |
| Design/environment | plan_model | 1 | 1 | 0 |
| Context/culture | artwork_context | 26 | 26 | 0 |
| Critique/interpretation | critique_board | 44 | 44 | 0 |
| Portfolio/exhibition | portfolio_curation | 40 | 40 | 0 |
| **Total** | **14 kinds** | **245** | **245** | **0** |

The crosswalk preserves canonical IDs and universe references. Fidelity tests pin deliberate row-to-kind/focus assignments, including all 110 final-family rows. Coverage and dump tests fail if any row returns no segment.

## Teaching and evidence contract

Each model contains changed visual demonstration states, a key-beat reason, a three-choice guided task, two named misconception distractors with distinct feedback, claim feedback and targeted reteaching, a fresh state with a different answer, and at least two valid unscored creation plans with reflection stems. Schemas recompute facts, answers and visual records from source data and reject tampering. Copy lint rejects scene-title feedback prefixes, internal tokens, duplicate distractor feedback, raw coordinates and decimal engine parameters outside meaningful measurements. Early-grade copy has short-sentence and vocabulary checks.

Web and native support back/next/replay, static all-steps viewing, hints, claim checks, reteaching, fresh practice and local creation. Supplied scenes use concrete rotating subjects. Existing workshop titles name their actual medium or construct: a kite block sculpture is not presented as an outdoor kite scene. Captions and accessible source notes provide a non-drag alternative.

Guided and fresh tasks carry `stage: "guided"` and `purpose: "practice"`. MUSE evidence helpers use `TEACHING_EVIDENCE_KINDS`, `classifyTeachingOutcome` and `teachingPracticeFor` from `@aivo/lesson-shell/client`. Local records classify as **participation**, with **masteryEligible: false**. Because MUSE deliberately has no worked-model envelope, `teachingPracticeFor` returns null; an independent-practice envelope is never fabricated.

Attachment preserves steps already carrying authored teaching or `teachingModel`, excludes scored-answer tokens, and fails closed when no safe example can be generated. No studio reveals a scored item's answer. Reflection, preference, creation choice, number of uploads and polished assets are never used to infer mastery.

## Domain-specific scope

- **Composition/color:** grounding, placement, overlap, shape/value families, balance, negative space, emphasis, variation and viewing routes; simplified RYB relationships, value steps, tint/shade, temperature and controlled surround comparisons. These are explicit approximations, not physical pigment science.
- **Drawing/painting:** staged construction and proportion revision; contour, perspective and shading; stroke-group trials and material conditions. Screen brush behavior is not physical tool control. Material guidance stays school-safe and explicitly distinguishes simulation from handling.
- **Collage/print:** sources and attribution travel with every piece; layer order and cut/remaining-space accounting; visible matrix-to-impression reversal and second-layer registration.
- **Sculpture/craft:** simulated tip before a wider-base revision, mass line and front/side/top views; accessible non-drag choices, not stability certification. Fiber crossings and clay process order include score/slip/join, safe materials and drying checks.
- **Photo/design/planning:** supplied fictional media only, origin/consent labels, no camera requirement, static storyboards; engine-computed WCAG contrast and hierarchy; measured scale, clearance and user needs. A screen proof is not a physical venue or fabrication certificate.
- **Context:** fictional works, makers, communities and archive cards are explicitly labeled as invented. Every work carries maker/date/place/source/context metadata. Supplied practitioner accounts are bounded, not normative descriptions of whole cultures. Restricted examples stay hidden; attribution is not permission. Three public-domain paintings are briefly described with sources: Monet's *Impression, Sunrise*, van Gogh's *The Starry Night*, and Turner's *Rain, Steam and Speed*. Their diagrams are original schematic clues, not reproductions. The historical case distinguishes documented naming/exhibition evidence from a qualified broader explanation. Fictional practice/legacy cases require dated citations and mark missing influence links.
- **Critique:** describe → analyze → interpret → judge against a stated criterion. Structured comments distinguish observation, arrangement, interpretation, criterion-based judgment and taste. Missing visual references do not count as evidence. Fictional viewer reports remain situated responses, not universal emotion codes or diagnoses. Kind, specific suggestions, paraphrase confirmation, equitable invitations, AAC and processing time are modeled without requiring personal disclosure.
- **Portfolio:** private fictional collections retain intent/theme, dated versions, medium/size labels, statements, declared support and generated assistance, file briefs, inquiry maps and rejected alternatives. Ten-study examples do not certify physical skill. Selection, recurring ink/contrast checks and exhibition clearance use source records and calculations. Saved-work return cards and finish signals have simple early-grade views. Consent and audience choices are simulated; saving never publishes.

## Local artifacts and privacy

Web artifacts use `sessionStorage` keyed by `muse-artifact/<segmentId>`; native artifacts use app-session memory. Saved snapshots retain the selected source state and reflection. Both remain local and ungraded. Browser-session loss, storage restrictions and app restarts can lose work; this is not cross-device persistence. Demos never display real learner work and have no external submission, upload or publication action.

The examples teach consent, restricted-use checks and withdrawal rights. They are not a delivered backend sharing or consent-revocation service.

## Shared integration status

All 14 studios consume the shared `useTeachingTelemetry()` hook through their common web/native MUSE studio. It records each displayed model/reteach beat (including static all-steps), each guided/fresh check with a single picked choice, correctness and hints shown, misconception answers, reteach entry and explicit skip-to-turn actions. Calls without a provider are no-ops. Reteach beat numbers are offset after model beats so the shared provider's `(segmentId, beat)` debounce does not collapse different beats. Native `TeachingCursorProps` restore a supplied stage/beat before app-session memory; invalid stages/non-integer beats fail safely and out-of-range beats are clamped. Each cursor change is forwarded once through `onCursorChange`, without duplicating the shared wrapper's cursor events.

| Studios | Server interaction telemetry | Native cursor props |
| --- | --- | --- |
| composition_canvas, color_lab | delivered: shared hook | delivered: stage/beat restore and change callback |
| drawing_stages, paint_layers, collage_board, print_matrix | delivered: shared hook | delivered: stage/beat restore and change callback |
| form_builder, weave_loom, frame_sequence, layout_hierarchy, plan_model | delivered: shared hook | delivered: stage/beat restore and change callback |
| artwork_context, critique_board, portfolio_curation | delivered: shared hook | delivered: stage/beat restore and change callback |

The existing segment-realization guard suppresses client theme/plain replacement when server realization metadata is supplied. **Lesson-level realization lock remains pending shared-owner forwarding:** MUSE-owned props receive a segment and interest slug, not `lesson.teaching.realization`. Web/native shared wrappers must forward an explicit lock if that lesson-level condition is to be honored without guessing. No shared runtime, program/wire, worked-model or lesson-shell files are manually changed by MUSE.

## Open scope and dependency owners

| Open item | Owner / next action |
| --- | --- |
| Durable artifacts, secure teacher delivery and cross-device resume | Learning platform/artifact API owners: provide authenticated storage and retention contracts. |
| Real sharing, consent changes, revocation and display permissions | Privacy/product and sharing API owners: define audience authorization and withdrawal semantics before exposing publication controls. |
| Native durable local storage and resume | Mobile platform owners: provide persistence and recovery contracts beyond app-session memory. |
| Server telemetry and native cursor forwarding | Delivered using the shared teaching-runtime provider/hook and native cursor adapter. Runtime owners continue to own event delivery, durable server storage and cross-device synchronization. |
| Full lesson realization lock | Shared web/native teaching-wrapper owners: forward the lesson-level server lock through supported props. Existing segment guard remains active. |
| Physical media/tool control, material compatibility, stability, finishing and venue accessibility | Curriculum/assessment and qualified educators: provide accessible physical observation and safety review. No screen result certifies these. |
| Historical/cultural breadth and reliable community-informed interpretation | Art curriculum and cultural/community reviewers: qualify sources and expand beyond bounded fictional exercises and the three attributed descriptions. |
| Full independent evidence for broad advanced objectives | Curriculum/assessment owners: qualify authentic learner work separately. Model coverage is not independent-performance evidence. |
| Multilingual generated narratives | Art content/localization owners: translate and review instructional content. Chrome is translated in all 20 web/native catalogs; generated narratives remain English. |

## Verification artifacts

Package tests cover all kinds across four grade bands and six workshop scenes, malformed/empty sources, deterministic derivation, tampered visuals/facts/answers, valid creation alternatives, source/citation paths, objective checkpoint records, ungraded taste and local participation classification. Web/native tests render each new kind and exercise guided recovery and creation.

`muse-dump.test.ts` writes `~/muse-scripts.txt`. Batch-four review records are in `~/muse-batch4-reviewed-scripts.json`; at least three topics per new kind are read through demonstration, guided check, claim/reteach, fresh work and creation. Visual verification evidence and limitations are reported with the implementation rather than treating test coverage as native-device visual qualification.

# Social-studies teaching studios

## Contract and coverage

The package crosswalk in `chrono-topic-map.ts` preserves the 502 social-studies
catalogue IDs, grade bands and universe references. Each now binds to a reviewed
default worked-example specification and one of seven studios. Unknown external
IDs still return no binding; they are not guessed from a similar label.

| Subdomain | Mapped | Unresolved |
| --- | ---: | ---: |
| Inquiry and sources | 76 | 0 |
| Geography in social studies | 86 | 0 |
| History | 103 | 0 |
| Civics | 99 | 0 |
| Economics | 102 | 0 |
| Personal finance | 36 | 0 |
| Total | 502 | 0 |

This is default-example coverage, not a claim that a short teaching segment
exhausts every catalogue evidence statement or establishes learner mastery.
Extended corroboration, original argument writing, local historical research and
artifact review require further lesson activities. Some route diagrams are text
arrow maps and time-series records have accessible table equivalents.

| Studio kind | Rows |
| --- | ---: |
| Source inquiry | 145 |
| Place map | 86 |
| Civic process | 98 |
| Economic choice | 136 |
| Cause and consequence | 23 |
| Timeline | 11 |
| Claim check | 3 |

| Family | Rows |
| --- | ---: |
| CHR-01 | 102 |
| CHR-02 | 14 |
| CHR-03 | 70 |
| CHR-04 | 9 |
| CHR-05 | 5 |
| CHR-06 | 3 |
| CHR-07 | 25 |
| CHR-08 | 11 |
| CHR-09 | 110 |
| CHR-10 | 149 |
| CHR-11 | 1 |
| CHR-12 | 3 |

All twelve families have mapped, renderable examples. Family and canonical IDs
are developer metadata, never learner-facing labels.

## Package generation and presentation

Owned modules live in `packages/lesson-shell/src/teaching/domains/chrono*`.
The strict per-kind schemas validate inputs; chronology, map relationships,
causal links, civic prerequisites and economic arithmetic are evaluated there.
Evidence cases use bounded expressions over named input facts, not stored
correct-answer flags. Divisions by zero, unknown facts and boolean display labels
are rejected. Authored teaching already attached to a step is retained when valid.

`chrono-generators.ts` and `chrono-scene-generators.ts` build worked beats,
captions, the key explanation, guided handover, hints, a framed misconception,
specific reteach and fresh content. `chrono-presentation.ts` materialises every
display fact, choice and post-selection response into JSON. Teaching does not
score, grant credit, create mastery or submit an assessment result.

Web and native studios import no engines. Structural model types are local to
their owned folders; the documented package attachment cast remains the boundary
to the shared teaching type. No client export of engine functions is necessary.

## Content and evidence boundaries

Composed practice notes have one short provenance line. Generic practice editor,
edition and audience labels are suppressed. Real excerpts retain their original
wording and meaningful attribution/citation. Reading support and a supplied
interest bridge remain separate from the original. Automatic profile-interest
bridge generation is not implemented; default examples are neutral.

Source tasks ask one question once. Only classification tasks display a statement.
Guided and fresh input views omit worked conclusions and repeated titles; captions
and headings must not contain their choice labels. Misconception checks use
“Someone says: … Is that right?” and feedback is not shown before selection.

Economic records identify units, periods and assumptions. Dated official figures
are not live statistics, predictions or personal financial advice. Observational
co-movement does not establish a policy's independent causal effect. The trade
comparison keeps local employment effects separate from a counterfactual consumer
price model; its abstract alone is not sufficient to align numerical estimates.

The three-pathway example now uses published 2023 BLS weekly education-group
medians and an electrician occupation wage benchmark. Tuition, living costs,
grants and training pay are explicit practice assumptions. All three routes use
the same horizon; changing that horizon changes the modeled ranking. The engine
computes direct costs, financing needs, gross pay and after-cost resources.
Populations differ, annualising a weekly median does not create an observed annual
median, and borrowed principal must not be counted again as a second expense.

## Web and native surfaces

Owned renderer folders:

- `apps/web/src/components/learner/lesson-shell/teaching/domains/chrono/`
- `apps/mobile/src/components/teaching/domains/chrono/`

Both register all seven kinds and provide paired captions, static all-steps,
replay/back/next, reduced-motion handling, guided choices, hints, misconception
reteach and a fresh task. Native uses `AccessibilityInfo`, accessible controls
and `C`, `FONT`, `RADIUS` theme tokens. Chrome keys live in the matching Chrono
block of all ten web and mobile catalogues. Quoted source text is not silently
rewritten as a UI translation.

## Telemetry and resume

Both studios now use the shared teaching telemetry hook for model/reteach beat
views, guided and fresh picks (correctness, task-local pick count and hints),
misconception answers, reteach entry and early model handover skips. Calls without
a provider are no-ops. All-steps lists emit no additional beat views. The shared
provider deduplicates beat views by segment and beat index for its lifetime,
including when a reteach index overlaps a model index.

Correctness is serialized with post-selection explanations for these unscored
tasks; it is not displayed before selection. These events are assistance history,
not answer evidence. Web retains its `{stage, beat}` sessionStorage shape and
ServerCursorBridge. Native prefers its in-memory cursor, then a validated,
clamped server cursor, then model beat zero. Cursor callbacks report moves,
not mount state.

## Learner-journey status

Studio coverage is **7/7 kinds**, **12/12 CHR families** and **502/502 mapped
examples**. That is not 502 delivered server lessons.

A repository-backed composition check of all four registered Chrono templates
(`getTemplatesForTutor("chrono")` and `composeLesson`) found **one** lesson
actually serving a Chrono studio segment:

| Journey / objective | Status | Server composition |
| --- | --- | --- |
| Moving west: use a timeline and two primary sources to explain westward movement in the 1840s | Delivered (server-composable; not a production usage claim) | `chrono.moving-west.v1`, step `cw4`, `chrono-timeline` |
| Life long ago vs. today | Not delivered as a studio journey | Registered lesson exists, but composition attaches no Chrono segment |
| Writing through time (handoff and content-pack all-tutors lessons) | Not delivered as a studio journey | Two registered templates; ambiguous topic binding attaches no Chrono segment |
| Other mapped objectives / six other studio kinds | Studios render; no delivered journey established | No additional concrete server-composed lesson demonstrated |

The learning-svc prepare route calls this shared composer. The two history
templates resolve a topic, but resolution alone is insufficient: attachment can
also reject scored-content overlap. Content-pack Chrono scenes and pattern
fixtures are not themselves Chrono teaching segments. The content-pack
`chrono-writing-through-time` lesson feeds the all-tutors template counted above.
No production sessions, generated-content cache or remote curriculum database
were queried; runtime-generated lessons are not counted as delivered without an
actual lesson artifact.

## Reproduce the content audit

From `packages/lesson-shell`:

```sh
pnpm build
pnpm typecheck
pnpm exec vitest run
pnpm exec tsx -e 'import("./src/teaching/domains/chrono-dump-scripts.ts").then(m => m.writeChronoScripts(process.env.HOME + "/chrono-scripts.txt"))'
```

Web teaching Vitest and native Chrono component tests use real generated
segments, including caption/heading no-leak checks across all 502 bindings.
The coverage, copy, schema and case tests run in the package's normal suite.
The package's existing entry-point export and Nova decimal-copy audit failures
are shared baseline issues, not acceptance waivers for new Chrono failures.

## Backend dependency report

No server API, production migration or assessment integration is introduced here.
These frontend/package boundaries need explicit backend ownership before the
corresponding workflows are enabled:

| Dependency | Current boundary | Required backend work |
| --- | --- | --- |
| Cursor state | `teaching-runtime/v1` persists the latest unscored cursor on the session and returns it on resume; web seeds sessionStorage and native honours `initialCursor` / `onCursorChange` | Content-version invalidation remains open; stage names and beat bounds are validated by the runtime and each studio validates its own stages and clamps restored beats. |
| Source/evidence retrieval | Bundled dated excerpts and citation metadata | Own approved-source retrieval, rights/provenance review, stable snapshots, correction/version policy, jurisdiction and age suitability. Do not replace originals with generated summaries. |
| Artifacts | Worked examples and choices, not an artifact submission service | Store optional maps, annotated briefs, AAC or audio contributions with consent, accessibility alternatives, retention controls and attachment to the exact source version. |
| Review queues | No new teacher-review queue | Route optional artifacts or source concerns to an authorised reviewer, support correction and feedback, and separate review status from mastery/credit. |
| Source verification | Authored static records and explicit evidence limits | Assign a content/source owner for publication checks, broken links, historical interpretation, statistical revisions and local-law changes; record approvals rather than presenting model output as verification. |
| Learner interests | Supplied serialized bridge supported | Define an approved interest-to-example selection contract without changing original evidence or inferring private interests; keep a neutral fallback. |

Still-open backend items (owner: **Claude backend**):

- Picture variants beyond Nova's four (`plain`, `train_cargo`, `orange`, `apple`).
- Web in-process prepare parity with learning-svc.
- Reviewer queues for teaching content, including source concerns and artifacts.
- Invalidating stale evidence when teaching content changes.

None of these future services should turn a teaching choice, cursor completion
or artifact review into a scored item or an implicit mastery update.

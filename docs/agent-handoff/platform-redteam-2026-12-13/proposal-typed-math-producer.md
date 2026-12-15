# Proposal: a typed-math producer in tutor-svc (D7, Gate B)

Author: Devin. Status: proposal only. Nothing here is built until the owner approves it at Gate B (lead-status, answer 4 to Devin's Wave 1 requests).

## Why

DV1-4 gave `@aivo/scoring` mathematical equivalence for typed answers (`compareTypedMath`, and `SurfaceScoringSpec.math`). In tutor-svc, nothing produces a served spec for a typed math answer:
- `deriveServedSurfaceScoring` (`services/tutor-svc/src/lib/tutorSurfaceResponseNormalizer.ts`) writes specs only for `multiple_choice`, `tap`, `drag_drop`, `match`, `voice` and `draw`.
- The activity type (`packages/content-pack/src/types.ts` `ActivityType`) has no typed-answer kind.

So a typed math answer on a tutor surface never earns a receipt, and never counts as evidence.

`math_expression` surfaces do reach learners today, but only from the agent (`services/ai-svc/src/ai_svc/services/surface_directives.py`). The agent also chooses the answer key, so F13 rightly keeps those results unreceipted. This proposal does not change that.

## Proposed change

1. **Content-pack activity kind.** Add `"math_expression"` to `ActivityType`, and to `BeatType` in `@aivo/stage-ui`, which the comment says must stay in sync. A `math_expression` activity carries:
   - `expectedAnswer: string`: one canonical answer, such as `"1/2"`. Equivalent forms (`0.5`, `2/4`, `50%`) are accepted by equivalence, not by listing them.
   - `math?: { requireSimplified?: boolean; variables?: string[]; allowExpressions?: boolean }`: the existing `TypedMathOptions`.
   
   Pack validation rejects a `math_expression` activity whose `expectedAnswer` `compareTypedMath` cannot read against itself (an `unreadable` result).
2. **Surface.** `ACTIVITY_TO_SURFACE_TYPE.math_expression = "math_expression"`. The web `TutorSurfaceRenderer` already renders that mode.
3. **Served spec.** `deriveServedSurfaceScoring` adds `case "math_expression"`, which emits `{ mode: "exact", correctAnswer: activity.expectedAnswer, math: activity.math ?? {} }`. The spec comes from the reviewed pack, as it does for every other kind. `surfaceSubmit` already scores `math` specs through `compareTypedMath`:
   - an unreadable response gives `correct: null`, `outcome: "unreadable"` and no receipt (DV1-4);
   - an equivalent or not-equivalent response gives a receipt.
4. **No schema change.** `tutor_served_surfaces.scoring` is JSON, and `SurfaceScoringSpec` already has `math`. There is no migration.
5. **Adoption.** No existing activity changes kind. A pack adopts `math_expression` activity by activity, through the normal pack review and attestation. The first candidates are the Nova typed-number items that are `voice` activities today (for example `expectedAnswer: "six|6"`); those stay `voice` unless the reviewed pack moves them.

## Old clients

- **Web:** renders `math_expression` today (`TutorSurfaceRenderer.tsx`).
- **Mobile:** also renders `math_expression` today (`apps/mobile/src/components/TutorSurfaceRenderer.tsx`). Whether its submit sends the served-surface pin and handles `correct: null` is part of Antigravity's answer-6 check.
- **Beats response:** an old client that ignores the new beat type sees narration only. It cannot submit, so no receipt is minted.

## Tests

- **Pack validation:** an unreadable `expectedAnswer` is rejected; `"1/2"` with `requireSimplified` is accepted.
- **`deriveServedSurfaceScoring`:** a `math_expression` activity yields the exact spec with `math`; `math` is omitted when absent from the activity.
- **`surfaceSubmit` end-to-end**, with a served `math_expression` spec for `1/2`:
  - `0.5`, `2/4`, `1 / 2` and `50%` give correct, with a receipt;
  - `2/4` with `requireSimplified` gives not_simplified, with a receipt and correct false;
  - `3×4` against `12` gives not_equivalent (DV1-4's numeric-form rule);
  - an empty answer or `abc` gives unreadable, with no receipt and no attempt counted.
- **Agent surfaces:** a `math_expression` surface with no served spec stays unreceipted. This is the F13 regression test.

## Out of scope

- Handwriting recognition: a separate workstream.
- The scratch-pad local-recognition call site: Antigravity's lane, answer 3.
- Any change to agent-chosen answer keys.

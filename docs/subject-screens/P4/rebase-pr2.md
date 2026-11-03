# P4 on the cumulative PR 2 stack

P4 was applied additively to the cumulative PR 2 stack (P0–P3). The P3 structure and proposed-diff guidance in `docs/subject-screens/P3/proposed-diffs.md` were followed.

## Conflict resolutions

The apply reported 18 conflicted paths: eight code paths and ten locale catalogs.

| File | PR 2 / P3 side | P4 side | Resolution |
|---|---|---|---|
| `apps/mobile/src/components/stage/band/BandActivityNative.tsx` | Nova Math and math workbench imports/dispatch | P4 native science-kind imports/dispatch | Kept both P3 math and all P4 science kinds. |
| `apps/web/messages/ar.json` | Existing catalog and P3 additions | P4 `learningPatterns.p4` subtree | Deep-merged P4 keys into the existing catalog; no P3 or pre-existing keys were overwritten. |
| `apps/web/messages/de.json` | Existing catalog and P3 additions | P4 `learningPatterns.p4` subtree | Deep-merged P4 keys into the existing catalog; no P3 or pre-existing keys were overwritten. |
| `apps/web/messages/en.json` | Existing catalog and P3 additions | P4 `learningPatterns.p4` subtree | Deep-merged P4 keys into the existing catalog; no P3 or pre-existing keys were overwritten. |
| `apps/web/messages/es.json` | Existing catalog and P3 additions | P4 `learningPatterns.p4` subtree | Deep-merged P4 keys into the existing catalog; no P3 or pre-existing keys were overwritten. |
| `apps/web/messages/fr.json` | Existing catalog and P3 additions | P4 `learningPatterns.p4` subtree | Deep-merged P4 keys into the existing catalog; no P3 or pre-existing keys were overwritten. |
| `apps/web/messages/hi.json` | Existing catalog and P3 additions | P4 `learningPatterns.p4` subtree | Deep-merged P4 keys into the existing catalog; no P3 or pre-existing keys were overwritten. |
| `apps/web/messages/ja.json` | Existing catalog and P3 additions | P4 `learningPatterns.p4` subtree | Deep-merged P4 keys into the existing catalog; no P3 or pre-existing keys were overwritten. |
| `apps/web/messages/ko.json` | Existing catalog and P3 additions | P4 `learningPatterns.p4` subtree | Deep-merged P4 keys into the existing catalog; no P3 or pre-existing keys were overwritten. |
| `apps/web/messages/pt.json` | Existing catalog and P3 additions | P4 `learningPatterns.p4` subtree | Deep-merged P4 keys into the existing catalog; no P3 or pre-existing keys were overwritten. |
| `apps/web/messages/zh.json` | Existing catalog and P3 additions | P4 `learningPatterns.p4` subtree | Deep-merged P4 keys into the existing catalog; no P3 or pre-existing keys were overwritten. |
| `apps/web/src/app/design-system/learning-patterns/LearningPatternsGallery.tsx` | P3 Nova filtering, domain copy, and narrow-layout handling | P4 card title, fallback, and answer-rule handling | Kept P3 filtering/domain behavior and responsive classes; retained P4 fixture-specific title and answer-rule behavior and shared group labels. |
| `apps/web/src/components/learner/stage/band/index.tsx` | Nova Math and math-workbench imports/dispatch | P4 science-kind imports/dispatch | Kept both P3 math and all P4 science renderers. |
| `packages/content-pack/src/scene-answer.ts` | Nova Math grading and proof-order validation; `proofSteps` response | P4 `bandConfig` response and derived-value validation | Kept both response fields and both grading paths; P4 derivation runs for P4 activity kinds while P3 proof validation remains available to math scenes. |
| `packages/content-pack/src/scene-spec.ts` | Fraction equivalence and `proofGraph` answer fields | Server-held `solution` field | Retained all three answer fields. |
| `packages/content-pack/src/scene-client.ts` | Shared held-answer fields including `expected` and P3 `proofGraph` | P4 server-held `solution` | Added `solution` to the shared `values` field list and removed the P4-only scan, preserving the P3 fields and using the same presence-filtered projection path. |
| `packages/lesson-shell/src/answer-key.ts` | Expected values and canonical P3 `proofSteps` | P4 server-held `bandConfig` | Added `bandConfig` for P4 activities while preserving canonical P3 proof steps. |
| `packages/lesson-shell/tests/client-projection.test.ts` | Presence-filtered checks over the shared server-held answer fields | P4 `solution` projection check | Added `solution` to the shared `values` server-held field list, so the existing generic presence-filtered check covers it without a P4-only projection exception. |

The P3 manifest entry in `e2e/utils/steps.ts` was retained and extended from `["expected", "proofGraph"]` to `["expected", "proofGraph", "solution"]` in the separate steps diff. The lesson-shell copy-sync test then required the canonical shared `values` field list to match that manifest. P4 `solution` was therefore folded into `SCENE_SERVER_HELD_ANSWER_FIELDS.values`; the separate P4-only held-field constant and special-case scan were removed.

## Follow-up fixes

The regenerated P4 patch adds `P4NativeSupportRail.tsx` and updates the native band dispatcher to select it for P4 kinds. The dispatcher keeps the PR 2 Nova Math and math-workbench branches, all P4 science-kind branches, and the shared support rail for non-P4 kinds. The P4 support rail uses direct labeled `Pressable` controls rather than nesting the shared `ScanTarget` wrapper around a button.

`P4NativeWorkbench.tsx` uses direct accessible `Pressable` controls for its own actions. The web Lever and Wave models move labels inside their SVG viewBoxes; these were P4-only files and required no additional PR 2 registry or catalog conflict resolution.

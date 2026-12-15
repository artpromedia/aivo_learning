# Subject placement and the Studio release

Reviewed on 9 December 2026 against [Aivo main at 968c6514](https://github.com/artpromedia/aivo_learning/commit/968c65146efb15f83afe0ce67d05d1ebb1875392). This is a release recommendation. No production setting, source branch or learner record was changed.

## Decision for the release owner

Resolve placement before the learner redesign is enabled. The [committed policy inventory](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/docs/release/adaptive-runtime-policy.json#L668-L683) shows that production inherits version 1 while staging explicitly selects version 2. The inventory describes committed manifests. A release owner must verify what each running assessment service actually reads.

| Environment | Assessment service setting | Evidence |
| --- | --- | --- |
| Production | `AIVO_DELIVERY_POLICY` is absent. The resolver defaults to 1. | [Production values](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/infra/helm/aivo-service/values-production-assessment-svc.yaml#L31-L32) |
| Staging | `AIVO_DELIVERY_POLICY` is set to `"2"`. | [Staging values](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/infra/helm/aivo-service/values-staging-assessment-svc.yaml#L24-L29) |

The proposed change is a single entry under `env` in the production assessment-service override. Set `AIVO_DELIVERY_POLICY` to the string `"2"` after product and psychometric release approval. Preserve `AIVO_BASELINE_ITEM_MODE: "reviewed_bank"`. Do not copy staging service URLs, test settings or other flags. The [resolver and authored-ladder projection](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/packages/scoring/src/delivery-level.ts#L370-L419) document the decision boundary. The master brief’s section 12 reserves production flag changes for the release owner.

## What the calculation shows

I executed the repository’s two projection functions locally with Node 24.22.3, using the authored ladder for baseline-core v2. For each of 13 enrolled grades and 13 synthetic ability grades, I computed the input estimate as (ability grade − 4) × 0.55 and compared the result with the lower of enrollment and measured ability. Kindergarten has numeric value zero. This mirrors the [repository’s comparison test](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/packages/scoring/src/__tests__/delivery-level-v1-vs-v2-table.test.ts#L33-L76).

| Enrolled grade | Example ability | Policy 1 result | Policy 2 result |
| --- | --- | --- | --- |
| 7 | 4 in math | 6 | 4 |
| 7 | 7 in reading | 7 | 7 |

Across the 169 synthetic pairs, 81 projections differed from the expected band under version 1. None differed under version 2. These figures test the projection formula only. They do not measure actual baseline accuracy, instructional effectiveness or the frequency of misplaced learners. The [November audit](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/docs/redteam-adaptive-lesson-generation-2026-11-27.md#L28-L34) describes the same example.

## Why a flag change alone is insufficient

The [baseline finalizer](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/services/assessment-svc/src/services/baseline-finalizer.ts#L902-L955) requests a consent hold. The [alignment writer](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/services/assessment-svc/src/services/curriculum-alignment.ts#L264-L273) retains the version 1 projection while version 2 awaits approval for an eligible bank. Without an authored grade ladder the calculation defaults to version 1. An explicit [assessment window](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/services/assessment-svc/src/services/baseline-grade-window.ts#L17-L41) takes precedence over the wider downward reach of version 2.

The [placement outbox](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/services/assessment-svc/src/services/baseline-finalizer.ts#L970-L1008) can request per-subject recommendations even when the deployment setting is unset. A parent must approve the initial placement change. Both parents and teachers may need to see progress, while approval follows the existing authority rules. Separate pending recommendations from applied working levels in the adult view. Speech and social-emotional observations do not receive invented academic grades.

The [5 December review](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/docs/release/2026-12-05-lesson-video-journey-audit.md#L40-L48) flagged inconsistent level resolution between Studio and the lesson planner. The reviewed [Studio](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/services/learning-svc/src/services/lesson-studio-plan.ts#L797-L810) and [planner](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/services/learning-svc/src/services/adaptive-lesson-planner.ts#L588-L602) now call the same [governed resolver](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/services/learning-svc/src/services/served-lesson-level.ts#L108-L123). Check their outputs with the same learner and current approved profile. A stale overlay could otherwise mask an approved change.

## Release checks still required

1. Record the candidate revision, rendered assessment-service values in each environment, mounted policy and grade-window values, bank version and ladder. Regenerate the policy inventory with `node scripts/release/adaptive-runtime-policy.mjs`, then run it with `--check`. Run `node scripts/ci/check-assessment-svc-item-mode.mjs`.
2. Run the [grade-window tests](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/services/assessment-svc/test/k12-7-grade-window-policy.test.ts), [subject isolation tests](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/services/assessment-svc/test/bx02-placement-for-every-subject.test.ts), [parent consent tests](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/services/recommendation-svc/src/__tests__/ws1-placement-d2-d3.test.ts) and [database-backed approval tests](https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/services/recommendation-svc/src/__tests__/d05-v2-pending-consent-cleared.test.ts). A skipped database test leaves consent unverified.
3. In staging, use a synthetic Grade 7 learner. Verify the math recommendation is Grade 4 and reading remains Grade 7. Confirm the pending proposal does not override the active level. Check approval, decline, duplicate delivery and interrupted retries. After authorized approval, verify the next prepared lesson in both routes uses Grade 4 math and Grade 7 reading, with the same age register throughout.
4. Repeat for a ten-year-old with Grade 3 reading and Grade 5 math. Confirm that enabling AAC, changing the input method or changing the world preserves each assigned skill. Verify that an unmeasured subject never inherits a different subject’s placement and the adult view labels provisional or missing evidence honestly.
5. Review existing version 1 placements separately. A flag does not rewrite stored records. Re-evaluate appropriate cases from eligible evidence through the ordinary recommendation and consent path. Keep approved individual variations and history.
6. Before broad rollout, verify the deployed setting, consent backlog, duplicate recommendations and served bands in a controlled release. Stop expansion on a subject mismatch, unauthorized change or discrepancy between the adult report and the prepared lesson.

## Rollback

Restore the previous assessment-service values and deployment revision using the release process. Recheck the effective policy and the same two staged subjects. Preserve consent decisions, previously approved placements, recommendations and audit evidence. A configuration rollback does not reverse saved records. Review affected records separately through the established approval process.


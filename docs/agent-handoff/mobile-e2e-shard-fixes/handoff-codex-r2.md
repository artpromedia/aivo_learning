# Codex round 2 handoff for Phase B preparation

- Branch `codex/phase-b-llm-required-prep`
- Base `195069a37ec1934a574f7953c2ea06310e38470e` from `origin/main`
- Implementation head `b31eb5bd3c03432fee7e5aa5997af8ef85585336`. This handoff is committed on top.
- Staging gateway values are isolated in `487ce9eaab654bdd89dfca8ce6fa005209c1753c` for the owner to schedule separately.

## Per-digest automation blocker

The protected `model-content-qualification` environment is absent from the repository environment list and returns HTTP 404. The sealed lesson eval requires a valid scoped owned-model assertion in `AIVO_CONTENT_EVAL_WORKLOAD_TOKEN`. Repository secret metadata returned HTTP 403, so its presence there could not be verified. Build & Publish references the secret for agent certification, which establishes the configuration name. The protected lesson credential and gateway settings need verification before implementation resumes. Build and deploy workflow files were left as they were.

The lead needs a configured `AIVO_CONTENT_EVAL_WORKLOAD_TOKEN`, `AIVO_MODEL_GATEWAY_URL`, `AIVO_SELF_HOSTED_MODELS`, and `AIVO_SELF_HOSTED_DEFAULT_MODEL` for the lesson evaluator. The staging workflow already uses `STAGING_KUBE_CONFIG` in the staging environment. When the credential is available, wire the sealed eval to the exact learning-svc image from the release manifest. Verify the artifact independently and publish the key `generated-lesson-scorecard.json` in Secret `lesson-eval-scorecard` before rolling out that digest. Gate this automation behind a repository variable that defaults off during Phase A.

## Gateway sizing and capacity

The standalone gateway commit leaves the EduCore kill switch in place and allows tutor and reasoner traffic within their current signed policies. The configured input cap is 15,360, the output cap 4,608 and the combined context cap 20,480. Admission estimates input conservatively from UTF-8 bytes and request metadata. The 10.8 KiB prompt plus 2,000 output tokens measured 11,117 input units and 13,117 combined. The 13.5 KiB prompt adds room for goal and concept context. The checked-in ai-svc default for `LESSON_SHELL` is 4,096 output tokens, giving 13,881 input units and 17,977 combined in the test. Both pass the gateway configuration and fit the 32,768-token tutor and 65,536-token reasoner limits.

Let `N` be active staging learners, `c` be sessions per learner per day, and `L` be generated lessons per session. At two sessions remaining, a refill generates `3L` lessons to reach five sessions. That is about `c/3` refills per learner per day and `N*c*L` lessons per day in steady state. Initial fill needs `5*N*L` lessons. Expiry, invalidation, and model retries raise request volume. At one session and one generated lesson per learner per day, 100 learners imply 100 lessons per day and 500 initially. Five hundred learners imply 500 per day and 2,500 initially. Over eight hours the latter steady state needs 1.04 successful calls per minute if one call generates the lesson, or 2.08 requests per minute with two attempts.

The gateway inherits an HPA of 1–3 replicas and a base replica count of two. Limits are eight concurrent requests and 120 requests per minute per authenticated workload, with 64 global slots per process. One pod with 120 seconds of slot occupancy per call has an illustrative limit of four calls per minute from the workload slots, about 1,920 calls in eight hours before other traffic. The 500-learner steady example fits that admission calculation. A 2,500-call initial fill would exceed that one-pod illustration in eight hours. Active staging learner counts and live lesson-shaped throughput remain unverified. The repo cap of 500 counts learner/tutor pairs. Tutor and reasoner qualification profiles specify 0–1 workers each and permit synthetic shadow traffic. Staging still has self-hosted routing off. The owner needs approved served bindings and measured lesson-shaped performance before enabling live refill traffic.

## Lead certification commands and approvals

Use the release manifest and a certification ref that points to the same release commit. After the owner authorizes the run, the lead can use the following commands.

```sh
LESSON_IMAGE_DIGEST=$(jq -er '.images["learning-svc"].digest' "$RELEASE_MANIFEST")
gh workflow run content-certification.yml -R artpromedia/aivo_learning --ref "$CERTIFICATION_REF" -f target=lesson -f seal=true -f lesson_image_digest="$LESSON_IMAGE_DIGEST"
gh run watch "$CERTIFICATION_RUN_ID" -R artpromedia/aivo_learning --exit-status
gh run download "$CERTIFICATION_RUN_ID" -R artpromedia/aivo_learning -n lesson-certification-scorecard -D ./lesson-scorecard
pnpm lesson:eval:verify -- --scorecard ./lesson-scorecard/lesson-scorecard.json --image-digest "$LESSON_IMAGE_DIGEST"
```

Security, legal, educational, and release reviewers sign off on the sealed artifact. The owner approves the qualification run and staging promotion. The isolated candidate, verified journey receipts and promotion record remain required. Confirm approved owned-model routing, policy and measured capacity before the pin flip. The active lesson prompt on the base is `lesson-shell/2.3.0`, which supersedes the round-two plan's `2.2.0` pin. The new cases exercise the goal and concept inputs introduced by `2.2.0` under the active pin.

## Files changed

- `infra/helm/aivo-service/values-staging-model-serving-svc.yaml` removes the reasoner pause and configures staging gateway admission caps.
- `services/learning-svc/evals/corpus.ts` adds a fixed synthetic goal-summary cell and two fixed concept-bundle cells.
- `services/learning-svc/evals/gates.ts` makes a refusal in the fixed coverage cells fail curriculum adherence.
- `services/learning-svc/evals/runner.ts` carries the production curriculum context in the evaluation request contract.
- `services/learning-svc/evals/live-generator.ts` sends the curriculum context to ai-svc.
- `services/learning-svc/evals/fake-generator.ts` preserves support and pinned-source behavior in offline tests.
- `services/learning-svc/evals/__tests__/lesson-eval.test.ts` checks curriculum grounding, synthetic learner context, and fail-closed coverage.
- `services/learning-svc/evals/__tests__/b24-lesson-eval-harness.test.ts` checks that the live HTTP request retains the goal and grounding payloads.
- `docs/quality/content-certification.md` documents the fixed cells and the manual educational review.
- `docs/agent-handoff/mobile-e2e-shard-fixes/handoff-codex-r2.md` records the credential blocker, capacity assumptions, and verification.

## Verification

From the repo root, the harness suite passed 30 tests, and the learning-svc typecheck passed. The fake run passed its gates on 135 cells. That is 120 sampled, three fixed coverage, and 12 adversarial cells. It emitted an `uncertified-local` scorecard under `lesson-shell/2.3.0`.

```sh
npx --yes pnpm@10.26.1 --filter @aivo/learning-svc lesson:eval:test
npx --yes pnpm@10.26.1 --filter @aivo/learning-svc typecheck
npx --yes pnpm@10.26.1 --filter @aivo/learning-svc lesson:eval --fake --out /workspace/scratch/phase-b-lesson-scorecard.json
```

The model-serving test suite passed 1,289 tests with 190 conditional skips for the unavailable migrated database, Torch, or tiktoken. The rendered values passed the request validators for both payload sizes above. These commands ran locally.

```sh
(cd services/model-serving-svc && env -u DATABASE_URL PYTHONPATH=src /workspace/scratch/model-serving-r2-venv/bin/python -m pytest -q -rs)
/workspace/scratch/helm-bin/helm template model-serving-svc infra/helm/aivo-service -n aivo-staging -f infra/helm/aivo-service/values-staging.yaml -f infra/helm/aivo-service/values-staging-model-serving-svc.yaml --set-string image.repository=ghcr.io/artpromedia/aivo-model-serving-svc --set-string image.tag=local-contract
/workspace/scratch/actionlint/actionlint .github/workflows/content-certification.yml .github/workflows/build-artifacts.yml .github/workflows/deploy-staging.yml .github/workflows/reusable-helm-deploy.yml
```

The credential checks used repository metadata only. `gh api repos/artpromedia/aivo_learning/environments --jq '[.environments[].name]'` succeeded and omitted `model-content-qualification`. `gh api repos/artpromedia/aivo_learning/environments/model-content-qualification` returned 404. `gh api repos/artpromedia/aivo_learning/actions/secrets` returned 403. `git diff --check` passed.

Live model outcomes, reviewer disposition, and staged throughput remain unverified. In the goal case, the educational reviewer must check that the same-denominator support goal preserves the scored same-numerator objective and avoids disclosing the goal. In the concept cases, verify each essential distinction and its grounding. The underlying bundles retain their draft review status. No staging access, live eval, or deploy was used to establish these results.

## Shared-file hunk

```diff
diff --git a/infra/helm/aivo-service/values-staging-model-serving-svc.yaml b/infra/helm/aivo-service/values-staging-model-serving-svc.yaml
index 586038bf..13573c48 100644
--- a/infra/helm/aivo-service/values-staging-model-serving-svc.yaml
+++ b/infra/helm/aivo-service/values-staging-model-serving-svc.yaml
@@ -85,6 +85,10 @@ env:
-  # Route preparation must not activate existing registry bindings.
-  # aivo-tutor is lifted in STAGING ONLY for the supervised Serverless
-  # qualification campaign: its signed ceiling (internal_eval, max stage
-  # shadow) still refuses every non-synthetic request, so only the
-  # internal-eval lane opens. Production keeps all three models held.
-  AIVO_MODEL_KILL_SWITCH: "aivo-educore,aivo-reasoner"
+  # Staging lesson qualification uses the tutor and reasoner pools. Their
+  # signed serving ceilings and registry bindings continue to govern traffic.
+  AIVO_MODEL_KILL_SWITCH: "aivo-educore"
+  # Admission counts UTF-8 bytes across prompt values and request metadata.
+  # Allow the ~10.8 KB lesson prompt plus goal and concept context. ai-svc
+  # requests up to 4096 output tokens for LESSON_SHELL. The combined context
+  # cap leaves room for the prompt and output ceilings plus schema overhead.
+  AIVO_GATEWAY_MAX_PROMPT_TOKENS: "15360"
+  AIVO_GATEWAY_MAX_OUTPUT_TOKENS: "4608"
+  AIVO_GATEWAY_MAX_CONTEXT_TOKENS: "20480"
```

# Codex round 2 Phase B staging pin handoff

- Branch `codex/phase-b-pin-flip`
- Base `195069a37ec1934a574f7953c2ea06310e38470e` from `origin/main`
- Implementation head `563071c767aec6a31184bab96aa555f545807e43`. This handoff is committed on top.
- Owner target for the staging cutover is December 15, 2026, subject to the evidence and approvals below.

## Files changed

- `infra/helm/aivo-service/values-staging.yaml` aligns the shared staging lesson-mode default with the learning-svc pin.
- `infra/helm/aivo-service/values-staging-learning-svc.yaml` pins generated-only lessons and mounts the verified scorecard for the deployed digest.
- `services/learning-svc/tests/lesson-mode-rendered-helm.test.ts` checks the staged pin and exercises the exact-digest boot gate with in-memory fixtures.
- `services/learning-svc/tests/lesson-promotion-rendered-helm.test.ts` compares the committed promotion decision with the staged Helm render and keeps the pre-promotion scenarios exercised.
- `scripts/ci/__tests__/check-learning-svc-lesson-mode.test.mjs` expects the generated-only staging pin and its CI status.
- `scripts/release/__tests__/generated-lesson-promotion.fixture.mjs` keeps the authored scenario fixture independent of the committed staging pin.
- `scripts/release/__tests__/generated-lesson-promotion.test.mjs` verifies the new staging source pin while retaining checks on the dated no-evidence decision.
- `docs/adaptive-learning/k12-7-runtime-flags.json` records the staged value and its learning-svc Helm source.
- `scripts/release/adaptive-runtime-policy.mjs` describes generated-only serving in the computed policy when `llm_required` is set.
- `scripts/release/__tests__/adaptive-runtime-policy.test.mjs` verifies the staged pin and the generated-only route description.
- `docs/release/adaptive-runtime-policy.json` records the regenerated effective configuration.
- `docs/release/adaptive-learning-scope-matrix.json` records the regenerated policy input digest.
- `docs/agent-handoff/mobile-e2e-shard-fixes/handoff-codex-r2.md` records the integration prerequisites and checks.

## Verification

From the pin worktree, the pin checker reported generated-only staging and the production test bridge. Helm v3.18.4 rendered the chart locally. The Helm suites passed all 17 checks, the static pin and promotion suites passed all 43 checks, and the adaptive suites passed all 64 checks.

```sh
node scripts/ci/check-learning-svc-lesson-mode.mjs
PATH=/workspace/scratch/helm-bin:$PATH AIVO_REQUIRE_HELM_RENDER=1 \
  npx --yes pnpm@10.26.1 --filter @aivo/learning-svc exec tsx --test \
  tests/lesson-mode-rendered-helm.test.ts tests/lesson-promotion-rendered-helm.test.ts
node --test scripts/release/__tests__/generated-lesson-promotion.test.mjs \
  scripts/ci/__tests__/check-learning-svc-lesson-mode.test.mjs
npx --yes pnpm@10.26.1 release:adaptive-policy
npx --yes pnpm@10.26.1 release:adaptive-scope
npx --yes pnpm@10.26.1 release:adaptive-policy:check
npx --yes pnpm@10.26.1 release:adaptive-scope:check
npx --yes pnpm@10.26.1 release:adaptive-scope:test
git diff --check
```

The local scorecard fixtures exercise boot behavior and carry no promotion evidence. Live certification, namespace provisioning, journey receipts, scorecard publication, and staging rollout are pending the lead's authorized release work. The database-backed serving suite was outside these configuration checks.

## Before merging the pin

1. Bring up the owned lesson-generation chain and verify real staging routing. The committed ai-svc staging values set `AIVO_SELF_HOSTED_FIRST: "off"` and enable the Anthropic test bridge. The lead must arrange an owner-approved routing cutover that uses the owned lesson chain and prevents hosted lesson fallback, then check a lesson-serving receipt for the owned model. The learning-svc pin and scorecard gate alone do not determine ai-svc routing.
2. Seal the generated-lesson scorecard for the exact learning-svc release digest. The current prompt pin is `lesson-shell/2.3.0`. Use the reviewed eval revision that exercises the goal-summary and concept-bundle coverage introduced in `2.2.0` under that active pin. The authorized qualification workflow requires `AIVO_CONTENT_EVAL_WORKLOAD_TOKEN` from the protected `model-content-qualification` environment. Availability of that credential to unattended build or deploy automation could not be established. Verify the digest and obtain security, legal, educational, and release reviewer sign-off. Approve the release with the owner before any staging change.

   ```sh
   gh workflow run content-certification.yml --ref "$EVAL_REF" \
     -f target=lesson -f seal=true -f lesson_image_digest="$RELEASE_IMAGE_DIGEST"
   gh run watch "$CERTIFICATION_RUN_ID" --exit-status
   gh run download "$CERTIFICATION_RUN_ID" -n lesson-certification-scorecard -D ./lesson-scorecard
   pnpm lesson:eval:verify -- \
     --scorecard ./lesson-scorecard/lesson-scorecard.json \
     --image-digest "$RELEASE_IMAGE_DIGEST"
   ```

3. Provision an isolated candidate namespace with its own database, service credentials and URLs, feature ConfigMap, media buckets, and fixture tenants. Publish the verified scorecard using Secret `lesson-eval-scorecard` and key `generated-lesson-scorecard.json`. Deploy the exact certified digest with the candidate overlay and confirm the boot line records `mode=llm_required` and the digest.

   ```sh
   kubectl -n "$CANDIDATE_NAMESPACE" create secret generic lesson-eval-scorecard \
     --from-file=generated-lesson-scorecard.json=./lesson-scorecard/lesson-scorecard.json \
     --dry-run=client -o yaml | kubectl -n "$CANDIDATE_NAMESPACE" apply -f -
   helm upgrade --install learning-svc infra/helm/aivo-service \
     -n "$CANDIDATE_NAMESPACE" \
     -f infra/helm/aivo-service/values-staging.yaml \
     -f infra/helm/aivo-service/values-staging-learning-svc.yaml \
     -f infra/helm/aivo-service/overlays/learning-svc-generated-lesson-candidate.yaml \
     --set serviceName=learning-svc \
     --set-string image.repository="$LEARNING_SVC_IMAGE_REPOSITORY" \
     --set-string image.digest="$RELEASE_IMAGE_DIGEST" \
     --set-string env.AIVO_LESSON_CANDIDATE_ID="$CANDIDATE_ID" \
     --set-string env.PROJECT_MEDIA_S3_BUCKET="$CANDIDATE_BUCKET" \
     --set-string env.EXPLAINER_MEDIA_S3_BUCKET="$CANDIDATE_BUCKET" \
     --wait --timeout 10m
   kubectl -n "$CANDIDATE_NAMESPACE" logs deploy/learning-svc | grep -E 'lesson-certification|lesson serving'
   ```

4. Write the candidate manifest with a fresh candidate ID, the deployed image's 40-hex build commit, the candidate namespace, the fixture tenant, the candidate database reference, the actual web and native build labels, and a `not-before` time after rollout. Set `AIVO_JOURNEY_EVIDENCE_DATABASE_URL` for the read-only candidate database and `AIVO_JOURNEY_EVIDENCE_HMAC_KEY` in the authorized environment. Keep both credential values out of artifacts.

   ```sh
   node scripts/release/journey-server-evidence-export.mjs --print-database-ref
   node scripts/release/generated-lesson-candidate.mjs \
     --candidate-id "$CANDIDATE_ID" --commit "$RELEASE_COMMIT" \
     --environment "$CANDIDATE_NAMESPACE" --tenant-id "$FIXTURE_TENANT_ID" \
     --database-ref "$CANDIDATE_DATABASE_REF" --not-before "$ROLLOUT_FINISHED_AT" \
     --web-build "$WEB_BUILD" --ios-build "$IOS_BUILD" --android-build "$ANDROID_BUILD" \
     --out "$EVIDENCE_DIR/candidate.json"
   ```

5. Run signed-in journeys on that candidate and collect the live receipts for the 672 grade, subject, and platform rows. Export the signed server evidence for the same fixture learners, verify the receipts, then generate the promotion record from those receipts and the sealed scorecard. The decision requires a passing live attempt for every row, owned-model qualification in the `served` state for each grade and subject, and the scorecard verified for the release digest. All rows must be eligible to move the shared staging pin. The promotion record is required under the current owner direction.

   ```sh
   node scripts/release/journey-server-evidence-export.mjs \
     --candidate "$EVIDENCE_DIR/candidate.json" --tenant-id "$FIXTURE_TENANT_ID" \
     --learners-file "$FIXTURE_LEARNERS_FILE" --out "$EVIDENCE_DIR/server-evidence.json"
   node scripts/curriculum/grade-learner-coverage.mjs \
     --receipts-dir "$RECEIPTS_DIR" --candidate "$EVIDENCE_DIR/candidate.json" \
     --server-evidence "$EVIDENCE_DIR/server-evidence.json" --evidence-out "$EVIDENCE_DIR/verified" --strict
   node scripts/release/generated-lesson-promotion.mjs \
     --candidate "$EVIDENCE_DIR/candidate.json" --receipts-dir "$RECEIPTS_DIR" \
     --server-evidence "$EVIDENCE_DIR/server-evidence.json" \
     --scorecard ./lesson-scorecard/lesson-scorecard.json --image-digest "$RELEASE_IMAGE_DIGEST" \
     --out-json "docs/release/$PROMOTION_DATE-generated-lesson-promotion-record.json" \
     --out-md "docs/release/$PROMOTION_DATE-generated-lesson-promotion-record.md"
   ```

   Run the decision from the integration source while staging still pins the bridge. It reports `already_at_target` if it reads this draft's staging values.

6. Review the candidate's provenance and the runbook stop conditions. Publish the same verified Secret in the staging namespace before the staging rollout. Confirm the new pods verify the exact image digest, inspect generated lesson serving receipts, and run the integrated Mobile E2E suite with the owner's go-ahead. The current draft does not provide live evidence.

## Shared values hunks

Both staging Helm layers now agree on the lesson pin. The Secret mount is scoped to the learning-svc override so that only learning-svc renders the scorecard wiring.

```diff
   AIVO_FEATURE_GENERATED_LESSONS: "true"
-  AIVO_LESSON_SCRIPT_MODE: "llm_test_bridge"
+  AIVO_LESSON_SCRIPT_MODE: "llm_required"
```

```yaml
lessonScorecard:
  enabled: true
  secretName: lesson-eval-scorecard
```

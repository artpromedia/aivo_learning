# Execute the real launch evidence

These are existing repository authorities, not synthetic substitutes. This patch does not dispatch deployment, approve spending, activate a billing/retention policy, issue money refunds or mutate customer data. Freeze a reviewed combined candidate before measuring it; evidence from the parent implementation branch does not certify this new code.

## Owned model and content qualification

1. From a full checkout, run `python ml/scripts/qualification_run_package.py --source-sha <candidate> --out <private-run-package.json> --markdown <private-run-package.md>`. Its documented exit codes are FAIL, BLOCKED_REAL_ENV, HOLD or refused; a preflight cannot measure a pass. Resolve the named real inputs using the existing approved budget, dataset, rights, signing and runtime authorities. Do not commit credentials or manufacture signed approvals.
2. Use `.github/workflows/model-runtime-qualification.yml` with `candidate_sha` for candidate-bound runtime verification. Its optional real GPU preflight does not itself approve GPU spending or serving scope. Existing artifact/scorecard/coverage/ceiling/registry checks remain required; adding `aivo-image` reserves a family identifier and grants no serving permission.
3. Prepare local media bundles with `media-manifest.json`: modelId (`aivo-asr`, `aivo-tts`, `aivo-image`), modelVersion, supportedLocales, SHA-256 map of every mounted file, and (TTS) voice-to-embedding-file map. Mount read-only, pin the manifest digest, supply `AIVO_MEDIA_RUNTIME_TOKEN`, and start `python ml/runtime/media_worker.py --bundle <directory> --artifact-digest sha256:<digest>`. The heavy model dependencies are in `ml/runtime/requirements-media.txt`. Verify real load/inference/latency/voice rights/safety with approved weights before producing a serving binding. No such model inference was run in the implementation workspace.
4. Deploy through the existing model-serving gateway with workload authentication, immutable artifact identity, appropriate admission/media ceilings and approved traffic scope. ai-svc requires its existing `AIVO_MODEL_GATEWAY_URL`, `AIVO_WORKLOAD_TOKEN_FILE`, explicit self-hosted allowlist/rollout controls, `AIVO_MEDIA_SAFETY_MODEL_DIGEST`, and image checker digest (`AIVO_IMAGE_SAFETY_CHECKER_DIGEST`). Set Speech Buddy STT/TTS provider to `owned`; keep the actual semantic safety judge configured. Do not disable qualification gates to make fresh generation available.
5. For `.github/workflows/content-certification.yml`, configure the protected `model-content-qualification` environment. Variables: `AIVO_MODEL_GATEWAY_URL` (HTTPS), `AIVO_SELF_HOSTED_MODELS`, `AIVO_SELF_HOSTED_DEFAULT_MODEL`. Secret: `AIVO_CONTENT_EVAL_WORKLOAD_TOKEN`, a real appropriately scoped, nonexpired workload assertion; rotate/renew according to the identity authority. It is written to a private temporary file and removed after the job. No hosted API key is accepted as model access. Run target lesson/assessment/both against actual owned model service. `seal=true` requires exact pushed image digests; a rehearsal remains uncertified. Missing credentials, model failures and failing content gates must fail, not skip into a pass.

The child-media safety protocol is version `child-media/v1`. The independently qualified `aivo-safety` runtime must return an affirmative `allowed`, exact input `contentDigest`, and explicit false checks for sexual content, violence, self-harm, hate and personal data. An image generator also returns its pinned NSFW checker verdict. Protocol fixtures are not classifier qualification.

## Integration, devices and production certificate

Use the actual existing producers on the final reviewed candidate:

- `enrollment-runtime-evidence.yml`: protected serving-process observation, candidate SHA and target staging/production. Read-only observations do not prove transactional enrollment routes.
- `enrollment-route-certification.yml`: actual transactional route receipts, with the declared producer identity and candidate inputs.
- `focus-physical-certification.yml`: reviewed physical evidence importer. An empty operator record or emulator screenshot is not physical-device proof.
- `mobile-e2e.yml`, release/carry-forward workflows: execute the required native device/build matrix; preserve actual device, build and journey provenance. Do not re-label fixture tests as device acceptance.
- `launch-ledger-blocks.yml`: publish reviewed learner defects, accessibility, Focus and analytics blocks with real producer inputs.
- `production-certificate.yml`: evaluate the actual Deploy—Production run and accepted exact-candidate producer artifacts. Its P11 certificate is the production GO authority; the new backend contract CI workflow cannot replace it.

Record concrete journeys for parent consent and revocation, platform support start/stop/logout across replicas, partial/full/historical refunds and dispute outcomes against provider test accounts, legal hold between privacy batches, export download revocation, owned speech capture/playback and owned-image safety failures. Include negative cases and independent device/accessibility observations. Never run destructive privacy tests against real customers merely to collect launch evidence.

## Privacy coverage and policy approval

The direct-field catalog is deliberately broader than the old learner-only inventory, but JSON-contained identities, shared content, logs, backups, caches and object stores still need reviewed ownership. Reconcile communications, engagement, research, reports and all existing governance owners against the real physical catalog. Approve retention/disposition and legal-hold requirements through the policy API, using independent current admins. Test storage failures and restore/replay behavior. The executor cannot turn unreviewed ownership into a full erasure receipt: `fullDsarConfirmed` remains false.

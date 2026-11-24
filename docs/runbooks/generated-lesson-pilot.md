# Generated-lesson pilot: certify, flip, expand, pause, return

Operator runbook for moving learning-svc from the `authored_only` pin to the
target mode, `llm_required`. Work order C10.

**Target state.** Every lesson is generated for the learner from their
learning profile, and from their IEP goals where they have them. A learner
gets a generated lesson or an honest typed "not available right now" state.
An authored template is never served in its place.

**Where things stand.** Shared staging and production are pinned to
`authored_only` because they are **pending certification**: no sealed
generated-lesson scorecard exists and no live eval has run. Nothing in this
runbook has been executed. Each step below needs a named, authorized
operator; none of it is done by merging a pull request.

## 1. The controls

| Control | Where | Effect |
|---|---|---|
| `AIVO_LESSON_SCRIPT_MODE` | container `env` in `infra/helm/aivo-service/values-<env>-learning-svc.yaml` | `authored_only` (pending certification) or `llm_required` (target). `llm_preferred` is refused at boot in staging and production and rejected by CI. |
| `lessonScorecard` | same values file | Mounts the sealed scorecard Secret and injects `LESSON_SCORECARD_PATH` and `LESSON_IMAGE_DIGEST` (= the deployed image digest). Required by `llm_required`. |
| `AIVO_KILL_GENERATED_LESSONS` | container `env` | Incident kill switch. Truthy = **pause**. |
| `AIVO_FEATURE_GENERATED_LESSONS` | `aivo-enterprise-flags` ConfigMap (`"false"`), overridable in container `env` | Back-compat kill switch. Falsy = **pause**. It never turns generation on. |

Precedence, first match wins (recorded on every serving receipt):

1. `AIVO_KILL_GENERATED_LESSONS` truthy → paused
2. `AIVO_FEATURE_GENERATED_LESSONS` falsy → paused
3. `AIVO_LESSON_SCRIPT_MODE`
4. unset → `authored_only`

A container `env` entry beats the ConfigMap copy of the same key. The
ConfigMap declares `AIVO_FEATURE_GENERATED_LESSONS: "false"`, so a values
file that selects `llm_required` must state the flag itself; CI enforces it.

**What "paused" means.** In a deployment configured for `llm_required`, a
kill switch does not switch learners to authored templates. A fresh lesson
start answers `503` with `code: "lesson_generation_paused"`,
`state: "paused"`. No model call is made, no session row is created, nothing
is charged or scored. A saved session still resumes, on the script and
versions it was served with, and is still graded. The pause is a different
code from a generation failure, which answers `503`
`lesson_generation_unavailable`, `state: "preparing"`.

Under the `authored_only` pin the kill switch changes nothing.

**No tenant or cohort selector exists.** learning-svc selects the mode per
process, from environment variables. A cohort cannot be carved out of shared
staging or production. The isolated candidate is therefore a separate
environment, and expansion is by environment: candidate, then shared
staging, then production.

## 2. Run the generated-lesson eval against the real model

The scorecard certifies one exact image. Record the learning-svc image
digest of the release you intend to deploy (`sha256:<64 hex>`), from the
build run's release manifest.

Either dispatch the workflow (preferred; it brings up ai-svc against the
self-hosted model gateway, runs the eval, verifies, and uploads the
artifact):

```bash
gh workflow run content-certification.yml \
  -f target=lesson -f seal=true \
  -f lesson_image_digest=sha256:<digest>
gh run watch                      # wait for it
gh run download <run-id> -n lesson-certification-scorecard -D ./lesson-scorecard
```

Or run it directly against a running self-hosted ai-svc:

```bash
SEAL=1 \
LESSON_IMAGE_DIGEST=sha256:<digest> \
AI_SVC_URL=<self-hosted ai-svc base URL> \
INTERNAL_AI_TOKEN=<secret> \
  pnpm lesson:eval -- --out ./lesson-scorecard/lesson-scorecard.json
```

A rehearsal first (`seal=false`, or omit `SEAL`) is worthwhile: it runs the
real model and must produce an `uncertified-local` scorecard that every
verifier rejects.

The eval refuses to run with a hosted-model key present, fails if any
observed model is not a self-hosted `aivo-*` model, and exits 1 without
sealing when any gate fails. If it does not seal, stop here: fix the cause
and rerun. Never edit a scorecard; any change after sealing breaks its hash.

## 3. Verify the sealed scorecard and publish it

```bash
pnpm lesson:eval:verify -- \
  --scorecard ./lesson-scorecard/lesson-scorecard.json \
  --image-digest sha256:<digest>
```

It must exit 0. Then obtain the reviewer sign-off the eval prints
(security, legal, educational, release).

Publish the verified file as the Secret the chart mounts. The key must be
`generated-lesson-scorecard.json`:

```bash
kubectl -n <namespace> create secret generic lesson-eval-scorecard \
  --from-file=generated-lesson-scorecard.json=./lesson-scorecard/lesson-scorecard.json \
  --dry-run=client -o yaml | kubectl -n <namespace> apply -f -
```

A new learning-svc image has a new digest. It needs its own sealed run and
the Secret updated **before** that image is deployed, or its pods will
refuse to start (the previous pods keep serving). The same is true after a
change to the lesson prompt version, model policy or lesson schema version.

## 4. Stage 0: the isolated candidate environment

Prepare a separate namespace with its own database and credentials
(`aivo-common-env`), service URLs (`aivo-svc-urls`), a copy of
`aivo-enterprise-flags`, its own media buckets, and only fixture tenants.
Publish the Secret from step 3 into it. Then:

```bash
helm upgrade --install learning-svc infra/helm/aivo-service \
  -n <candidate-namespace> \
  -f infra/helm/aivo-service/values-staging.yaml \
  -f infra/helm/aivo-service/values-staging-learning-svc.yaml \
  -f infra/helm/aivo-service/overlays/learning-svc-generated-lesson-candidate.yaml \
  --set serviceName=learning-svc \
  --set image.repository=<registry>/aivo-learning-svc \
  --set image.digest=sha256:<digest> \
  --set env.AIVO_LESSON_CANDIDATE_ID=<candidate-id> \
  --set env.PROJECT_MEDIA_S3_BUCKET=<candidate bucket> \
  --set env.EXPLAINER_MEDIA_S3_BUCKET=<candidate bucket> \
  --wait --timeout 10m
```

Confirm the effective mode from the pod, not from the values file:

```bash
kubectl -n <candidate-namespace> logs deploy/learning-svc | grep -E "lesson-certification|lesson serving"
# expect: [lesson-certification] verified: mode=llm_required ... image=sha256:<digest>
#         lesson serving: llm_required — a generated lesson, or a typed 503 ...
```

Write the candidate manifest the journey-evidence verifier binds receipts to
(`aivo.journey-candidate/1`). Its flags are read from the overlay and the
version pins; the tenant is written only as a hash, and the candidate's
database as a reference that names no host:

```bash
export AIVO_JOURNEY_EVIDENCE_DATABASE_URL=postgres://<read-only role>@<candidate database>
node scripts/release/journey-server-evidence-export.mjs --print-database-ref

node scripts/release/generated-lesson-candidate.mjs \
  --candidate-id <candidate-id> \
  --commit <40-hex commit of the deployed build> \
  --environment <candidate-namespace> \
  --tenant-id <fixture tenant id> \
  --database-ref <the reference printed above> \
  --web-build "<web build label>" [--ios-build "<label>"] [--android-build "<label>"] \
  --not-before <YYYY-MM-DDTHH:MM:SSZ> \
  --out <evidence dir>/candidate.json
```

`docs/release/generated-lesson-candidate/candidate.synthetic.json` shows the
shape. It is labelled synthetic and the verifier awards it nothing.

Use a new `<candidate-id>` for every deployed commit, and set `--not-before`
after the rollout has finished. Each served lesson records the label and the
commit of the process that served it, and the exporter refuses a session
whose label or commit is not the manifest's.

Run the signed-in journeys (work order C12), export what the server recorded
for the fixture learners, and verify
(`docs/curriculum/k12-7/journey-evidence.md`):

```bash
export AIVO_JOURNEY_EVIDENCE_HMAC_KEY=...
node scripts/release/journey-server-evidence-export.mjs \
  --candidate <evidence dir>/candidate.json --tenant-id <fixture tenant id> \
  --learners-file <fixture learner ids> --out <signed export.json>
node scripts/curriculum/grade-learner-coverage.mjs \
  --receipts-dir <receipts dir> --candidate <evidence dir>/candidate.json \
  --server-evidence <signed export.json> --evidence-out <output dir> --strict
```

The exporter is read-only. It refuses a database other than the one the
manifest names, a session of another tenant, and a session another build or
candidate served.

Check what was actually served and refused. Served lessons carry a
serving-decision receipt on the session row; refusals are in the logs and
the `lesson_serving_refusal_total` counter:

```sql
-- provenance mix of the last hour
select content_source, generation_mode, count(*)
from lesson_sessions
where started_at > now() - interval '1 hour'
group by 1, 2;

-- the receipt: scope, precedence, source, versions (no learner content)
select id, quality_gate_result -> 'lessonServingDecision'
from lesson_sessions
order by started_at desc limit 5;

-- every lesson of the candidate must name its label and the deployed commit
select quality_gate_result #>> '{lessonServingDecision,scope,candidateId}' as candidate,
       quality_gate_result #>> '{lessonServingDecision,scope,buildCommit}' as commit,
       count(*)
from lesson_sessions
where started_at > now() - interval '1 hour'
group by 1, 2;
```

`scope.buildCommit` is the image's `GIT_SHA`, the value `/health` reports as
`sha`. A row with another commit, or with none, was not served by the
candidate build, and the exporter will refuse it.

```bash
kubectl -n <candidate-namespace> logs deploy/learning-svc \
  | grep -E '"event":"(lesson_serving_refused|lesson_generation_unavailable)"'
```

In an `llm_required` environment every row of the first query must be
`generated` with `generation_mode = llm_required`, except the start types
generation does not write (homework mode, and a reviewed concept bundle's
own lesson), which stay `authored`. An `authored_fallback` row is a defect.

## 5. Stage 1 and 2: flip the shared pin

Do this for staging first. Production is a separate decision, made on the
release evidence, after staging has run clean.

Preconditions: the scorecard for the exact digest is sealed, verified and
signed off; the Secret is published in the target namespace; the candidate
passed its journey evidence; the stop conditions in section 8 are clear.

### Decide the scope first

Run the promotion decision (work order C20) on the candidate's receipts and
the sealed scorecard. It verifies the receipts itself with the
journey-evidence verifier, runs `scripts/ci/verify-lesson-scorecard.mjs` on
the scorecard, and reads the owned-model qualification from
`docs/release/teaching-scope-registry.generated.json`:

```bash
export AIVO_JOURNEY_EVIDENCE_HMAC_KEY=...
node scripts/release/generated-lesson-promotion.mjs \
  --candidate <evidence dir>/candidate.json \
  --receipts-dir <receipts dir> --server-evidence <signed export.json> \
  --scorecard ./lesson-scorecard/lesson-scorecard.json --image-digest sha256:<digest> \
  --out-json docs/release/<date>-generated-lesson-promotion-record.json \
  --out-md docs/release/<date>-generated-lesson-promotion-record.md
```

It lists the eligible journeys with the receipt and completion each rests
on, lists the held journeys with the unmet condition for each, and says
whether each shared pin may move. A journey is eligible only with a passing
live receipt on that exact candidate, an owned-model text row in the
`served` state for its grade and subject, and a verified scorecard. A held
journey never makes another journey ineligible.

- **Every journey eligible:** the staging pin may move. Add `--apply staging`
  to write the edit below, or make it by hand. Production stays where it is
  until the committed staging values already pin `llm_required`; then rerun
  the decision for production (`--apply production`).
- **Part of the ledger eligible:** no shared pin moves. The mode is read per
  process, so a shared pin would also move every held journey. Serve the
  eligible cohort from a separate candidate environment (section 4), with
  only that cohort's tenants signed into it. Do not add cohort routing to a
  shared environment.
- **Nothing eligible:** nothing moves. The record names what is missing.

`--evidence-report <journey-evidence.json>` shows the scope from a report an
earlier run wrote, without the signing key. It never moves a pin.

The record for the evidence committed today is
`docs/release/2026-11-24-generated-lesson-promotion-record.md`: no candidate,
no receipt and no scorecard exist, so nothing is eligible and neither pin
moves.

### The edit

One pull request edits `infra/helm/aivo-service/values-<env>-learning-svc.yaml`.
The pin and the wiring change together:

```yaml
env:
  AIVO_LESSON_SCRIPT_MODE: "llm_required"
  AIVO_FEATURE_GENERATED_LESSONS: "true"   # stated: the ConfigMap's "false" would deploy paused

lessonScorecard:
  enabled: true
  secretName: lesson-eval-scorecard
```

Then, in the same pull request:

```bash
node scripts/ci/check-learning-svc-lesson-mode.mjs          # must report generated-only for that env
AIVO_REQUIRE_HELM_RENDER=1 pnpm --filter @aivo/learning-svc exec tsx --test tests/lesson-mode-rendered-helm.test.ts
pnpm release:adaptive-policy && pnpm release:adaptive-scope  # regenerate the records that quote the pin
```

The rendered-contract test asserts that shared staging and production
render `authored_only`. Update those assertions to the new pin in the same
pull request; that edit is the reviewed statement that the pin moved.

Deploy through the normal release process. After the rollout:

```bash
kubectl -n <namespace> logs deploy/learning-svc | grep -E "lesson-certification|lesson serving"
```

If the scorecard does not match the deployed image, the new pods refuse to
start and the rollout stops with the previous pods still serving. That is
the gate working. Fix the scorecard; do not relax the gate.

To deploy the flip **paused** and release later, set
`AIVO_KILL_GENERATED_LESSONS: "true"` in the same `env`; CI reports the
environment as "generated-only, deployed PAUSED".

## 6. Pause (kill switch)

Use this for a safety or correctness concern, a generation outage you will
not ride out, or any stop condition in section 8.

Candidate:

```bash
helm upgrade learning-svc infra/helm/aivo-service -n <candidate-namespace> \
  --reuse-values --set-string env.AIVO_KILL_GENERATED_LESSONS=true --wait
```

Shared staging or production, immediately:

```bash
kubectl -n <namespace> set env deployment/learning-svc AIVO_KILL_GENERATED_LESSONS=true
kubectl -n <namespace> rollout status deployment/learning-svc
```

Then commit `AIVO_KILL_GENERATED_LESSONS: "true"` to the values file so the
next deploy does not undo the pause.

Confirm:

```bash
kubectl -n <namespace> logs deploy/learning-svc | grep "lesson serving"
# expect: lesson serving: PAUSED — configured llm_required, kill switch AIVO_KILL_GENERATED_LESSONS engaged ...
```

`lesson_serving_refusal_total{code="lesson_generation_paused"}` rises and the
`LessonGenerationPaused` alert fires after five minutes; generated serves
stop; no `authored` serve appears in their place. Learners with a saved
lesson can still resume it.

Optionally retire a bad cached script so it never serves again:

```sql
update generated_lesson_scripts
set status = 'retired', retired_at = now(), retirement_reason = '<why>'
where id = '<script id>';
```

## 7. Release the pause, or return to the previous state

**Release the pause.** Remove the switch and roll:

```bash
# candidate
helm upgrade learning-svc infra/helm/aivo-service -n <candidate-namespace> \
  --reuse-values --set-string env.AIVO_KILL_GENERATED_LESSONS=false --wait
# shared
kubectl -n <namespace> set env deployment/learning-svc AIVO_KILL_GENERATED_LESSONS-
```

and remove it from the values file. Boot verifies the sealed scorecard
again; a pause is never a way around certification.

**Return the candidate to its previous state.**

```bash
helm history learning-svc -n <candidate-namespace>
helm rollback learning-svc <previous revision> -n <candidate-namespace> --wait
# or remove the candidate entirely
helm uninstall learning-svc -n <candidate-namespace>
```

**Return a shared environment to the `authored_only` pin.** This serves
authored templates again, which is not the target state. It is a
configuration change that needs the same approval as the flip, not an
incident reflex; pause first. Revert the pull request from section 5 (pin
back to `authored_only`, `lessonScorecard` block removed), rerun the three
commands from section 5, and deploy. The boot log then reads
`lesson serving: authored_only — PENDING CERTIFICATION, target llm_required`.

In every case, sessions already served are untouched. Each keeps the script,
content hash, prompt and model-policy versions and serving-decision receipt
it was served with, resumes on them, and is graded against them.

## 8. Stop conditions

Stop expansion, pause the stage that shows the condition, and do not move
to the next stage until it is explained:

| Condition | How it shows |
|---|---|
| **Evidence mismatch** | The server-evidence exporter refuses a session (`session_outside_candidate`, `session_outside_candidate_build`, `session_flag_mismatch`, `database_serves_another_deployment`), `journey-evidence` refuses or rejects a receipt (`candidate_mismatch`, `flags_mismatch`, `build_mismatch`, `provenance_unverifiable`), a session's `lessonServingDecision` does not show `llm_required` for the candidate, an `authored_fallback` or unexpected `authored` row appears, or the boot log does not show `verified` for the deployed digest. |
| **Lost work** | A saved session fails to resume, resumes on different content than it was served (`content_hash` changed), a `learner-work/v1` receipt is missing or in `conflict`, or a paused `startFresh` abandoned a session. |
| **Progression regression** | Completion, mastery movement or next-lesson selection for the cohort is worse than the same cells under the incumbent, or a completed generated lesson does not advance the learner where the authored one did. |
| **Breached service limits** | Existing SLO or serving-ceiling alerts fire: `LessonGenerationOutageUnderLlmRequired`, generation latency, error budget, model traffic or cost ceilings, or weekly-usage limits behaving differently. |

Certification, consent, serving ceilings, model review and quality gates are
never bypassed to keep a stage open.

## 9. What a client sees

| Situation | HTTP | Body |
|---|---|---|
| Paused, fresh start | 503 | `code: "lesson_generation_paused"`, `state: "paused"`, `reason: "generation_paused"`, `retryable: true`, and `resume: { sessionId, stepIndex, lessonTitle, savedAt }` when a saved session exists |
| Paused, hub | 200 | `GET /api/learning/lesson-shell/tutors?learnerId=` adds `lessonServing: { state: "paused", code: "lesson_generation_paused", retryable: true }` |
| Paused, resume | 200 | the saved lesson, unchanged |
| `llm_required`, generation failed | 503 | `code: "lesson_generation_unavailable"`, `state: "preparing"`, `reason: <typed failure>` |

Both 503s are registered in `packages/ui-state-contracts`
(`PREPARE_TYPED_REPLY_STATUS`).

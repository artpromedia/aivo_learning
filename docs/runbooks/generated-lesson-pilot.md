# Generated-lesson pilot: certify, flip, expand, pause, return

Operator runbook for moving learning-svc from the `authored_only` pin to the
target mode, `llm_required`. Work orders C10 and CR-E.

**Target state.** Every lesson is generated for the learner from their
learning profile, and from their IEP goals where they have them. A learner
gets a generated lesson or an honest typed "not available right now" state.
An authored template is never served in its place.

**What `llm_required` serves, start by start (CR-E).**

| Start | Under `llm_required` | Under a pause | Under `authored_only` (pending certification) |
|---|---|---|---|
| A normal lesson | generated, or `503 lesson_generation_unavailable` | `503 lesson_generation_paused` | authored, as before |
| A concept request with a concept bundle | **generated** for the concept's target, with the bundle's reviewed content sent as source material and its digests pinned and required; or `503 lesson_generation_unavailable`. The bundle's own lesson is not served | paused | the bundle's own lesson, as before |
| A lesson start for which no plan can be built (the grade target cannot be resolved) | `200` `status: "empty_curriculum"`, `stateContext.reason: "lesson_plan_unavailable"`, `reasonCode: "grade_target_unresolvable"`. No objective is invented and nothing is generated | paused | a band-selected authored lesson, as before |
| Homework mode | the homework Socratic stage, unchanged | **not paused**, unchanged | unchanged |

Homework mode is not a lesson. The product owner keeps OmniEdu Homework on
its dedicated Socratic path: its typed stage is compiled from the learner's
own confirmed question and is never routed through lesson generation, so the
lesson serving mode does not govern it. See "Reading the homework stage"
in section 4.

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

Under `llm_required` the pause covers every lesson-mode start, concept
requests included. It does not cover homework mode, which generates nothing.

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
#         lesson serving: llm_required — a generated lesson, or a typed unavailable state ...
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

In an `llm_required` environment every LESSON row of the first query must be
`generated` with `generation_mode = llm_required`. An `authored_fallback`
row is a defect. So is an `authored` or `authored_variant` row for a lesson:
a concept request and a start with no plan no longer serve authored content
(CR-E).

**Reading the homework stage.** A homework-mode session still has
`content_source = 'authored'`: nothing generated the stage, and the column is
a closed union that clients and reports share. It is not an authored lesson.
The serving receipt says what it is, so split the count by stage before
reading it:

```sql
select quality_gate_result #>> '{lessonServingDecision,stage,kind}'           as stage,
       content_source,
       (quality_gate_result #>> '{lessonServingDecision,stage,authoredLesson}') as authored_lesson,
       count(*)
from lesson_sessions
where started_at > now() - interval '1 hour'
group by 1, 2, 3;
```

Expect `lesson | generated | false` and `homework_socratic_stage | authored |
false`. Any row with `authored_lesson = true` in an `llm_required`
environment is a defect: stop and pause. (`stage` is absent on receipts
written before CR-E; read those by `scope.start.mode`.) The prepare response
carries the same value as `servedStage`.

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
| **Evidence mismatch** | The server-evidence exporter refuses a session (`session_outside_candidate`, `session_outside_candidate_build`, `session_flag_mismatch`, `database_serves_another_deployment`), `journey-evidence` refuses or rejects a receipt (`candidate_mismatch`, `flags_mismatch`, `build_mismatch`, `provenance_unverifiable`), a session's `lessonServingDecision` does not show `llm_required` for the candidate, an `authored_fallback` row or any receipt with `stage.authoredLesson = true` appears, or the boot log does not show `verified` for the deployed digest. |
| **Disclosure** | `lesson_generation_unavailable` with `reason: grounding_gate_failed` whose detail names `learner-context-disclosure` rises: generated lessons are quoting an IEP goal, repeating its criterion or naming a plan, and the gate is refusing them. The refusals are the gate working; a rising rate means the model does not follow the prompt's rule and the eval must be rerun before expanding. |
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
| `llm_required`, generation failed (a concept request included) | 503 | `code: "lesson_generation_unavailable"`, `state: "preparing"`, `reason: <typed failure>` |
| `llm_required`, no plan could be built | 200 | `status: "empty_curriculum"`, `stateContext: { reason: "lesson_plan_unavailable", reasonCode: "grade_target_unresolvable", missing: "grade_target" }`. No session. The log event `lesson_serving_refused` says which grade inputs were present. Fix the learner's grade data; retrying does not help |
| `llm_required`, hub | 200 | per tutor: `readinessV2.inventory` is `generated_eligible` or `certified` (never `authored`), the state is `ready` or `unavailable` (never `practice_only`), and `nextLessonTitle` is the objective's title |
| Homework mode, any configuration | 200 | the typed homework stage; `servedStage: "homework_socratic_stage"`, `contentSource: "authored"` (unchanged) |

Both 503s are registered in `packages/ui-state-contracts`
(`PREPARE_TYPED_REPLY_STATUS`).

## 10. What still stands between this branch and generated lessons

Nothing below is done by merging. Items 1 to 4 block the flip; the rest are
known limits to carry into the pilot.

1. **No sealed scorecard, and no live eval has run.** The scorecard binds to
   the image digest, the model policy, the lesson schema and the prompt
   version, which is now `lesson-shell/2.2.0` (CR-E bumped it twice: 2.1.0
   for the IEP goal summary, 2.2.0 for reviewed source material on concept
   requests). The serving gates are `grounding-gates/5`. A scorecard sealed
   against an earlier prompt version does not certify this build.
2. **The owned model's default admission limits refuse the lesson request.**
   model-serving-svc admits 8,192 bytes of input and 1,024 output tokens by
   default (`TenantLimits`). Measured on the fixture plans, the
   `LESSON_SHELL` prompt is 8.2 to 9.5 KB with no learner context, 9.5 to
   10.8 KB with the learner profile block, up to 1.2 KB more with three goal
   statements of 160 characters, and 1.2 to 1.5 KB more with the source
   material of the two concept bundles on file; ai-svc asks for 2,000 output
   tokens. The prompt was over the default bound before CR-E. The limits are
   operator settings (`AIVO_GATEWAY_MAX_PROMPT_TOKENS`,
   `AIVO_GATEWAY_MAX_OUTPUT_TOKENS`). The values a live gateway runs with
   were not inspected. Until a gateway profile raises them, every generation
   attempt ends in `503 lesson_generation_unavailable`.
3. **The pins.** Shared staging and production stay `authored_only` until
   section 5 is carried out. Under that pin a concept request and a no-plan
   start still serve authored content, by design.
4. **The eval set has to cover what CR-E added.** Stub generations prove what
   the pipeline accepts, rejects and records. They do not show what a model
   does. The live eval needs cells with a goal summary (does the lesson keep
   the objective and the construct, and does it avoid quoting or revealing
   the goal) and concept requests grounded in a bundle (does the lesson
   agree with every essential distinction).
5. **De-identification is a pattern check.** The learner's own name, titled
   adults, named schools and dates are removed, and statements with contact
   details, identifiers, URLs, birth dates, addresses or disability terms are
   dropped. A nickname, a name the learner record does not hold, a sibling's
   or classmate's name, an untitled staff name, a place or a rare detail is
   not caught. The disclosure gate catches a verbatim echo, not a paraphrase.
   `learners.name` is the only name on the record; there is no preferred-name
   field.
6. **A generated concept lesson does not use the bundle's step-level
   material.** The bundle's alternate representations, misconception map,
   fresh checks, diagrams, prerequisite bridge lessons and prerequisite
   teaching steps belong to its own authored lesson. Under `llm_required`
   they are not served; a known prerequisite gap the generated lesson does
   not teach is recorded `gap_known_unserved`. Reteaching falls back to the
   generated lesson's own support ladder.
7. **A draft concept bundle in production** still answers
   `concept_content_pending_review` (a typed unavailable state). It is not
   generated without grounding.
8. **`aivo.lesson.v1`.** The studio runtime is installed but nothing builds
   its model context yet. `iepGoalSupportsForLessonStudio` gives the goal
   summary as `supports` entries for the order that does.
9. **Clients.** The web source label still maps `contentSource: "authored"`
   to "Authored lesson", which is what a homework session carries. The
   prepare response now also carries `servedStage`; a client should read it
   first. No client was changed in this order.

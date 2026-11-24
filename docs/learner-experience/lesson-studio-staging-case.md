# Lesson studio (`aivo.lesson.v1`): the staging case

A reproducible staging case for the `aivo.lesson.v1` studio format
(content discriminator `LESSON_STUDIO_V1`, order LS-3), written to the
bundle's "Minimum staging evidence": one Grade 4 plant-growth request, then a
second with the same objective and rubric and different supports, played on
web and on native, with the malformed-output case, a conflicting support
request and an access-plan revision.

**Status: NOT RUN.** No step below has been run against staging, a live
model, a deployed service or a device. Everything in this repository that
touches these routes ran against a local Postgres with ai-svc stubbed at the
HTTP seam and authored kit lessons as the replies
(`services/learning-svc/tests/ls3-studio-*.integration.test.ts`). Each step
below says what is needed to run it.

## What must be configured first

| Item | What to set | Where it comes from | Status |
| --- | --- | --- | --- |
| Gateway admission limits | A gateway or serving profile whose input limit admits the studio request. The owned plane's DEFAULT tenant limits are 8,192 input bytes, 1,024 output tokens and schema depth 8 (`services/ai-svc/src/ai_svc/services/plane_limits.py`). LS-2 measured the studio system message alone at 13.7 KB; the user message adds the context (up to 12,000 characters of source passages, 18 supports of at most 260 characters, of which CR-E's de-identified goal lines are at most 3 statements and 480 characters). The default limits refuse every studio request. | LS-2 (ai-svc), CR-E (`iep-goal-summary.ts` limits) | Not configured; needs the platform owner's gateway profile |
| Traffic class and serving ceiling | The traffic data class the staging requests run under (synthetic accounts only) and the serving ceiling for the studio route on the gateway. | ai-svc routing policy | Not configured |
| Serving mode | `AIVO_LESSON_SCRIPT_MODE=llm_required`, kill switch released (`lessonServingDecision`, C10). A pause returns `lesson_generation_paused`; `authored_only` returns `lesson_generation_unavailable` / `authored_only_no_studio_equivalent`. | `services/learning-svc/src/services/lesson-script-mode.ts` | Production is pinned to `authored_only` by `scripts/ci/check-learning-svc-lesson-mode.mjs`; the staging value was not inspected |
| Certification gate | Production-like environments (`NODE_ENV` or `ENV` = `staging`/`production`) refuse every fresh studio generation with `studio_prompt_not_certified` (`lessonStudioCertification`). The sealed generated-lesson scorecard (schema v1) binds the LESSON_SHELL prompt version only and cannot certify this format. Running this case on staging needs a scorecard schema revision that seals the studio system-prompt SHA-256, the `aivo.lesson.v1` schema SHA-256, ai-svc's studio prompt version, the review policy version `aivo.lesson-studio-review/1`, the image digest and the model policy, with every v1 gate run on studio output; then the refusal is replaced by a check of that scorecard. Nothing in this repository writes or seals one. | `services/learning-svc/src/services/lesson-studio-generation.ts` | Blocking |
| Resource map | For the plant-growth case, none (no picture, recording or instrument). For a case with audio, every clip of an audio entry must carry its text equivalent, or the alias is not offered to the model. | the assignment's `plan.resources` | Not needed for this case |
| Host key | `aivo.studio-host-key.v1` with the two gains (mint 4 cm, basil 3 cm) and the result statements, so the model and board steps are scored and the review's disclosure check runs. | the assignment's `scoring` | To be written by the host for the run |

## The two requests

Both are authorized by the host through the service-only route
`POST /api/learning/lesson-studio/internal/assignments` (headers
`x-internal-service`, `x-service-token`), one per synthetic learner, with the
same `assignmentId`, objective and rubric:

- objective `obj-plant-growth` v1: "Compare the growth of two plants over the
  same interval and justify the comparison using the change in height for
  each plant.";
- rubric `rub-plant-growth` v1, two criteria (the kit's `growth-table`
  criteria), allowed modes `type ink aac dictate manipulate partner`;
- plan: Mathematics, target grade 4, two steps.

| | Learner A (`growth-table`) | Learner B (`growth-pieces`) |
| --- | --- | --- |
| Tools | `model`, `compose` | `board`, `compose` |
| Approved supports | a labeled table, a typed response | short source blocks, learner-directed partner placement or transcription (an accommodation token for a scribe on the approved profile) |
| Expected presentation | `inputModes` from a typing response mode | adds `partner` |

The second presentation's review must report `presentation_equivalence:
passed` against the first (same criteria, same evidence ceilings).

## The calls, in order

Web first (signed in on the web app as the learner's adult, through the BFF),
then native (the mobile app, same account). Every call is a route of
`docs/learner-experience/lesson-studio-contract.md`.

1. **Web: prepare** `POST /api/learning/lesson-studio/prepare`
   `{ learnerId, assignmentId, occurrenceId }`. Record the reply's
   `generationId` and `contentSha256`. One ai-svc call; a second prepare
   returns the same generation with no call.
2. **Web: resolve each step** `POST /api/learning/lesson-studio/delivery`.
   Record each `stepKey`.
3. **Web: save meaningful work on step 1** `PUT /api/learning/lesson-studio/work`
   (baseRevision 0): counters set and recorded.
4. **Web: revise** the counters and save again (baseRevision 1 → revision 2).
5. **Web: close** the app without checking.
6. **Native: reopen the original occurrence**: prepare with the same
   `assignmentId` and `occurrenceId`. It must return the same
   `generationId`, the same step requests and the same step keys.
7. **Native: journey load** `POST /api/learning/lesson-studio/journey`: the
   cursor is on step 1. **Work load** returns revision 2 and the revised
   counters.
8. **Native: check** `POST /api/learning/lesson-studio/check` with a new
   `attemptKey`, baseRevision 2. With the host key the receipt is
   `independent` (first try, no hint) or `supported`.
9. **Native: advance** `POST /api/learning/lesson-studio/journey/advance`; then
   save and check step 2 (review pending without a registered definition)
   and advance again to complete.
10. Repeat 1 to 9 for learner B.

## What to record

For each learner, from the service's own rows and ai-svc's receipt (no
learner text):

- model id and version (`lesson_studio_generations.model_version`,
  `provenance.ai.modelVersionSource`), provider request id;
- prompt version and system SHA-256 (`provenance.ai.promptVersion`,
  `systemSha256`, `systemPromptSha256`), schema version and schema SHA-256;
- the curriculum revision (objective and rubric ids and versions) and the
  support revision (the opaque profile pin of the sequence, the approval
  version of the assignment);
- the two accepted response digests (`content_sha256` of each generation, and
  ai-svc's `canonicalContentSha256`);
- the review receipts (`lesson_studio_reviews.receipt`, `reviewer`,
  `policy_version`, the checks that passed, failed and did not run);
- ai-svc's serving receipt id (`serving_receipt_id`) and the serving-decision
  receipt (`lesson_sessions.quality_gate_result.lessonServingDecision`);
- the receipts of every check and the journey documents.

## The three further cases

- **Malformed output.** Make the first model reply unparseable (a gateway
  fault-injection profile, or a model known to wrap JSON in prose). Expected:
  ai-svc answers 502 `structural_mismatch` with `repair_eligible`, the service
  sends one repair (`studio_request.repair.issues: ["invalid_json"]`), and the
  published generation records `repair_count: 1` with ai-svc's issue codes in
  `provenance.calls`. A second failure answers `lesson_generation_withheld`
  and stores no generation, session or attempt.
- **Conflicting support request.** Prepare with `requestedInputModes`
  outside the approved plan (for learner A, `["aac"]`). Expected: 422
  `response_mode_not_permitted` with the permitted modes; no ai-svc call.
- **Access-plan revision.** After step 3, change an approved accommodation of
  learner A (for example, read-aloud becomes required). Expected: delivery,
  save, check and journey answer 409 `profile_revision_changed`; the saved
  work still loads; Today's resume target says `contentChanged: true`; a new
  prepare publishes a fresh generation under the new profile pin, and the old
  step keys answer `stale_generation`.

## Exporting the evidence

C12's exporter (`scripts/release/journey-server-evidence-export.mjs`) is the
tool for the signed `aivo.journey-server-evidence/1` export:

```
export AIVO_JOURNEY_EVIDENCE_DATABASE_URL=postgres://<read-only role>@<candidate db>
export AIVO_JOURNEY_EVIDENCE_HMAC_KEY=<key>
node scripts/release/journey-server-evidence-export.mjs --candidate <candidate.json> \
  --tenant-id <fixture tenant> --learner-id <learner A> --learner-id <learner B> --out <export.json>
```

Today it reads lesson-shell sessions only: it selects the `lessonShell` part
of `session_data` and the lesson-shell `answer` events, and it skips client
event ids that contain `:`. A studio session (`session_data.format =
LESSON_STUDIO_V1`) and its `studio_check`, `studio_advance` and
`studio_completion` events are not in its export. Exporting this case needs
the exporter extended with a studio branch (the generation id, the review
receipt, the per-step receipts from `session_data.studio.steps`, the attempt
events by type, and the completion event), and the verifier (C11) taught the
same. Until then the evidence is the list under "What to record", read from
the candidate database with a read-only role.

Not run: every step on this page.

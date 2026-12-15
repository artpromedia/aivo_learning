# Handoff: Devin (handwriting recognition, reasoning analysis and mastery integration)

Read `README.md` in this folder first (the decision, what exists, the privacy gaps, rules H1 to H7), then `lead-status.md`, then the hard rules in `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md`. Do only the phase `lead-status.md` opens for you. Line numbers cite `integration/platform-redteam-2026-12-13` at `9c35559d`.

## Why this lane matters

The server half of handwritten math is mostly built and has never carried a learner's work: the turn-in routes, the confirm modes and the signed receipt exist; the owned reader slot exists but nothing calls it; the verifier can say which line of a worked solution stops following, but nothing reads that. Meanwhile the stores that would keep children's handwriting have no retention, no row-level security and tenant-wide adult access. Your lane makes the server path honest and safe first, then adds the reader and the analysis, and proposes how any of it may touch mastery.

## Your file lane

Everything in your platform handoff lane (`services/**`, `packages/scoring/**`, `packages/pedagogy/**`, `packages/aivo-intelligence-contracts/**`, `packages/events/**`, `packages/db/**` code only, `packages/feature-flags/**` code only, `ml/evals/**` except the folder below), plus for this workstream:

- `packages/scratch-pad/src/recognition.ts`, `mode-registry.ts` and `activity-request.ts` (policy resolution only; the capture files stay Antigravity's)
- `packages/lesson-shell/src/work-mode.ts` (contract changes, coordinated with the lead)
- `packages/observability/src/**` (stroke and answer key families in the scrubbers)
- `ml/model-registry/**` (the reader's registry entry, Phase 2)

Not yours this time: `ml/evals/handwriting_ink/**` (the lead owns evaluation for this workstream; add cases or labels by request), helm values, workflows and docs outside this folder (lead), any client code.

## Phase 1: a safe server path that needs no reader

### HW-DV1-1 · Turn-in on `show_work` with the answer stated through the normal input

LJ-D6's first form: the learner turns in the pad and gives the answer with the step's input. Make the server path exact for it.

- **Policy from the step, never from the client.** `resolveScratchPadPolicyForWorkMode` maps `show_work` and `answer_by_ink` to `scored` (`packages/scratch-pad/src/recognition.ts:172`), but only tests reach it (`activity-request.ts:136`), and math modes default to `assistive` (`mode-registry.ts:205`). The session bound to a lesson step must take its policy from that step's work mode on the server.
- **The confirm mode for "answer stated, no reading".** Today the closest is `typed_fallback` (`services/learning-svc/src/routes/scratch-pad.ts:143-149`), which loses whether the answer came from the pad, a choice or speech, and reads as a failure. Either record the confirmed answer's `inputMode` (`work-mode.ts:28`) with it, or add a mode for it; say which in your report and give Antigravity the exact request shape. A turn-in without a reading must never count as participation only, unless the step's construct requires handwriting (`scratch-pad.ts:1082-1084`).
- **Validate the turn-in at the answer route.** `validateWorkTurnIn` has no runtime caller; use it where the lesson answer accepts `scratchPad` (`lesson-shell.ts:7889`, receipt check `:8358`).
- **The answer never waits for the work.** If the learner's answer arrives without a receipt (upload failed), score the answer and record that evidence is missing.
- **Tests:** a `show_work` lesson step end to end (create, autosave, submit, confirm, answer with receipt) scores the stated answer with `compareTypedMath`; a client that sends `policy: "assistive"` for a `show_work` step is overridden; an answer without a receipt is scored and flagged.

### HW-DV1-2 · Close the privacy gaps in the stores (README section 3)

The lead owns the privacy record (HW-L1-2); you implement the server side. Each sub-item is its own commit with a test that fails on the base.

1. **Send the reader strokes only.** `scratch-pad-recognizer.ts:88-100` sends `learnerId`, `prompt` and `expectedAnswer` with the full strokes to `/recognize`. Route ink to `/api/math-recognizer/handwriting/read`, which forwards strokes only (`handwriting-provider.ts:166-185`). Keep `/recognize` for typed work, without the learner id unless a rule needs it. Fix the stale comment at `services/math-recognizer-svc/src/services/stroke-feature-extractor.ts:9-10`.
2. **Relationship-based access.** Replace the tenant-wide roles in `services/learning-svc/src/lib/scratch-pad-access.ts:14-22,57-79` with the rule in `docs/security/learner-relationship-authorization.md` (roster or caseload for teachers and therapists, every guardian on the account, admins only for support with an audit record), matching the web check (`apps/web/src/server/core/scope.ts:34-49`). Record export downloads (`scratch-pad.ts:1356-1376`) in `scratch_pad_review_events` like views and previews.
3. **Export and erase cover scratch pad.** Add the `scratch_pad_*` tables and their objects to `services/learning-svc/src/services/learning-data-lifecycle.ts`, and mark them covered in `packages/db/src/learner-lifecycle-inventory.ts:1186`. `n5-learning-lifecycle.test.ts:209` asserts the current refusal; once coverage exists, change it to assert the export and erase results, and say in the commit body that the product changed.
4. **Retention.** A sweep for turned-in work (rows and objects) and a delete route for the roles HW-D2 names, honouring legal holds like `services/tutor-svc/src/lib/k-photo-retention.ts:66-105`. Build it with the period as configuration and no default period; the value comes from HW-D2. Raw points move to the object store only, with the database keeping a reference and digest, if HW-D2 approves that form.
5. **Scrubbers know strokes.** Add a stroke, point and answer key family to the logger redaction and the Sentry scrubber (`packages/observability/src/index.ts:17-52`, `sentry-scrub.ts`). Add a learning-svc test that runs the scratch-pad routes with logging on and asserts no coordinates reach the output (today those tests run with `logger: false`).
6. **Row-level security: proposal only.** `packages/db/drizzle/0152_scratch_pad.sql` creates the tables without policies. Write the policies you would add, in `proposal-scratch-pad-rls.md` in this folder. A migration needs the owner's approval (rule 9).
7. **Correct the schema comment** at `packages/db/src/schema/scratch-pad.ts:7-9`, which says raw bytes never live in the database.

### HW-DV1-3 · A server switch for turn-in

No handwriting or scratch-pad flag exists (`packages/feature-flags` has `learnerStageV1` as the nearest). Add one that decides, per learner on the server, whether clients offer Turn in on `show_work` steps, and carry the decision where clients already read step capabilities (the step projection or the signed-in bootstrap). Default off. You never change its value in any manifest; production changes only with the owner's approval. Test: off by default; on, the projection says so; old clients that ignore it behave as today.

### HW-DV1-4 · Analyse confirmed working, line by line

The analysis reads only confirmed text: typed working from the pad's keyboard, and in Phase 2 a reading the learner confirmed. It never reads unconfirmed strokes.

- **Where.** math-recognizer-svc already splits working into lines and reports the first line that does not follow (`verification.ts:862-934`, `firstDivergenceIndex`), and has a rule-based misconception seam (`rule-based-recognizer.ts:176-190`). Expose the analysis as a service-token route there.
- **Contract `work-analysis/1`:** per line, `follows`, `does_not_follow` or `unchecked` with a reason code; the index of the first line that does not follow; at most one misconception code per break, from a closed catalogue, with a certainty class (`certain` only when a rule matches exactly); a learner-safe feedback key. The expected answer and the corrected line never appear in anything a learner receives.
- **Catalogue.** Start with the grade 3 to 5 fraction range of the Nova pilot (4.NF). Reuse the codes in `packages/scoring/src/subject-checkers.ts:110-157` (`added_denominators`, `not_simplified`, `sign_error`, `reciprocal`, `place_value`) and authored misconception ids before inventing new ones; each new code gets a catalogue entry and tests.
- **Grammar limits.** The verifier refuses mixed numbers, division by a variable, functions and nonlinear equations (`verification.ts:55-68,398,459-463`); such lines are `unchecked`, never `does_not_follow`. Do not use `compareTypedMath` to split lines: it deletes whitespace first, so `1 2` reads as 12 (`math-equivalence.ts:31`).
- **Not wired to mastery** (Phase 3). Store nothing new about the learner in Phase 1.
- **Tests:** a table of worked solutions with the expected first break and code, including correct solutions (no code), unsupported lines (unchecked) and an ambiguous break (no code rather than a guess).

## Phase 2: the owned reader (after Gate H2 approves the engine)

### HW-DV2-1 · Reader contract v2, additive

Keep `aivo.handwriting-read/1` accepted. Add an honest `no_reading` result when the model returns nothing usable (today empty text becomes `invalid_model_response`, `handwriting-provider.ts:193`), optional alternative readings (at most three) and optional per-symbol boxes, which Codex's correction design can use. Normalise every reading to the grammar `compareTypedMath` reads. Never send the expected answer.

### HW-DV2-2 · Engine adapter for the HW-D1 choice

Bind the chosen model in the cluster behind the existing slot, following `docs/runbooks/owned-handwriting-reader.md`: a registry entry in `ml/model-registry/` with the pinned revision, licence and checksum; a runtime that writes no request to disk and logs no payload. The inference runtime is a new runtime dependency: add it only after `lead-status.md` records the owner's approval.

### HW-DV2-3 · learning-svc asks the reader

On submit for a `show_work` or `answer_by_ink` step, call the reader and store the result as a proposal (`needsConfirmation: true`, `usableForScoring: false`). Record whether the learner accepted, corrected or replaced it (the confirm modes and `correctionProvenance`, `scratch-pad.ts:1099-1111`). Add an input mode for a confirmed reading to `work-turn-in/1` (today typed, number pad, choice or spoken only); coordinate the contract change with the lead.

### HW-DV2-4 · A recorded-fixture reader

For tests and the lead's offline evaluation runs: returns recorded readings by case id. It must remain impossible to bind in staging or production (the in-cluster URL rule and the boot check stay as they are).

## Phase 3: mastery (Gate H3 is a Gate B decision)

### HW-DV3-1 · Proposal: what handwriting may change in mastery

Write `proposal-handwriting-mastery.md` in this folder for HW-D5. Cover:

- Where "handwritten, confirmed, corrected or not" would be recorded: mastery-svc already accepts `modality` and `input_mode` and nothing sends them (`services/mastery-svc/src/mastery_svc/models/schemas.py:24-25`); the observation-batch contract has no slot, and adding one changes its evidence-hash canonical form (`packages/aivo-intelligence-contracts/src/mastery-observation.ts:37`); `adaptive_mastery_evidence.inputMode` exists (`packages/db/src/schema/adaptive.ts:365`).
- That lesson-bound scratch-pad sessions post nothing to mastery today (`services/learning-svc/src/lib/scratch-pad-mastery.ts:26-52`), and that `AIVO_MASTERY_MODEL_ENABLED` is set in staging but in no production manifest.
- How misconception codes would reach subject-brain-svc's lifecycle as hypotheses (`services/learning-svc/src/services/lesson-learner-history.ts:19-50`).
- The recommendation in README HW-D5, the tests, and what old clients see.

### HW-DV3-2 · Build what Gate H3 approves

Nothing in Phase 3 is built before the lead records the approval.

## Verification

Baseline first, then after each item:

- `pnpm --filter @aivo/learning-svc test`, `pnpm --filter @aivo/math-recognizer-svc test`, `pnpm --filter @aivo/scratch-pad test`, `pnpm --filter @aivo/scoring test`, `pnpm --filter @aivo/lesson-shell test` for contract changes, and the observability package tests
- `pnpm --filter @aivo/learning-svc typecheck` and lint for touched packages
- `cd services/mastery-svc && python -m pytest -q` if Phase 3 touches it

## What a correct Phase 1 predicts

- With the switch on for a fictional learner, a turned-in pad on a `show_work` step produces one artifact, one confirmed answer scored like a typed one, and a receipt the answer route accepts.
- A teacher with no roster or caseload relationship to that learner gets 403 on the pad; a second guardian gets 200.
- An erase request for a learner with pad rows succeeds and removes the rows and objects.
- No learning-svc log line contains a coordinate, and the recognizer receives no learner id with ink.

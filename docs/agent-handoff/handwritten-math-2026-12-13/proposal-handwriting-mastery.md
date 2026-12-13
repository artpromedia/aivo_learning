# Proposal: what handwriting may change in mastery (HW-DV3-1, for HW-D5 / Gate H3)

**Status:** this is a proposal only. Nothing in Phase 3 gets built until the lead records Gate H3. Line numbers refer to `integration/platform-redteam-2026-12-13` at `9c35559d`.

## What is already true

- **Scoring needs no change for LJ-D6.**
  - The learner states the answer through the step's normal input.
  - The lesson answer route scores that answer like any typed answer, using the shared typed-math equivalence in `@aivo/scoring`.
  - Phase 1 adds two things around it:
    - a `stated_answer` confirm mode, which records `inputMode`;
    - a `workEvidence` status (`attached` or `missing`) on the verdict.
  - Neither of these changes credit.
- **Lesson-bound pads post nothing to mastery.**
  - The confirm route only calls `emitScratchPadMasteryObservation` when the session is *not* bound to a lesson step (`routes/scratch-pad.ts`, the `!policyInfo.boundToLessonStep` guard).
  - That helper sends `source: "scratch_pad"` and no modality or input mode (`lib/scratch-pad-mastery.ts:26-52`).
  - For lesson steps, the lesson's own answer evidence is the only mastery input. The pad adds nothing and takes nothing away.
- **The model flag is staging-only.** `AIVO_MASTERY_MODEL_ENABLED` is set only in `infra/helm/aivo-service/values-staging.yaml:92`. No production manifest sets it.
- **Slots that already exist but receive nothing:**
  - **mastery-svc observe:** accepts `modality` and `input_mode` (`services/mastery-svc/src/mastery_svc/models/schemas.py:24-25`). No sender fills them.
  - **adaptive mastery evidence:** `adaptive_mastery_evidence.input_mode` exists (`packages/db/src/schema/adaptive.ts:365`), documented as tap/type/voice/aac/switch.
  - **Lesson completion observation contract v2:** has `scratch_pad` as a response kind, but no input-mode or correction slot (`packages/aivo-intelligence-contracts/src/mastery-observation.ts`).
    - The `evidenceHash` is SHA-256 over the canonical, key-sorted body.
    - Adding any field therefore changes the canonical form and needs a contract version bump to `"3"`.
    - Every owner must verify both versions during rollout.
- **Misconception lifecycle:**
  - `enqueueLessonMisconception` (`services/learning-svc/src/services/lesson-learner-history.ts:28-60`) already sends closed-catalogue codes to subject-brain-svc as hypotheses through the adaptive outbox.
  - Its `detectorVersion` is one of `lesson-shell-answer/1` or `subject-checker/1`.
  - Codes outside `lessonMisconceptionEntry`'s catalogue are dropped.
- **Line-by-line analysis (HW-DV1-4):** `work-analysis/1` returns per-line status, the first break, and at most one code per break with a certainty class. It stores nothing.

## Options (README HW-D5)

| Option | What changes | Risk |
| --- | --- | --- |
| (a) Context only | Input mode, whether the learner corrected a proposed reading, and the analysis summary are stored with the evidence and shown to adults. Credit and mastery estimates are unchanged. | Low |
| (b) Evidence class | The analysis changes the evidence class. For example, a correct answer after a broken step counts as `supported`. | High: the analysis precision on children's working is unmeasured. A wrong break would lower credit for a right answer. |
| (c) Hypotheses | Misconception codes go to subject-brain-svc as hypotheses, never as mastery changes. | Medium: needs measured precision per code. |

## Recommendation

1. **Approve (a) now.**
2. **Approve (c) per code**, once the evaluation set shows each code's precision. Gate 0.9 or higher on synthetic plus teacher-labelled working, measured by Claude Code's evaluation lane. Start with `added_denominators`, which is the only `certain` code.
3. **Defer (b)** until it has been validated against teachers' judgement on real classroom samples under the HW-D3 consent rules.

## What (a) would build

1. **Lesson answer verdict.** Already carries `workEvidence` from Phase 1. Add:
   - `confirmedInputMode`, taken from the receipt's `correctionProvenance.inputMode`;
   - `readingCorrected: boolean | null`: `true` when the learner changed a reader proposal, `false` when they kept it, `null` when there was no proposal.

   The verdict is snapshotted for replay; no scoring field changes.
2. **`adaptive_mastery_evidence.input_mode`.** Map the confirmed input mode as follows: typed → `type`, number_pad → `type`, choice → `tap`, spoken → `voice`. This is an existing column with existing values, so no migration is needed.
3. **mastery-svc observe.** Where learning-svc already sends an observation for the step, set `modality: "handwriting"` and `input_mode` to the mapped value.
   - mastery-svc already accepts both fields and ignores them in the estimate.
   - A pytest must prove that `p` and `theta` are identical with and without the fields.
4. **Observation contract.** No change in (a). The completion contract stays at version `"2"`; the per-step verdict already carries the context.
5. **Adult surfaces.** Codex and Antigravity render the context: "answer typed after showing work", "reading corrected". No learner-facing change.

## What (c) would build, per approved code

1. **Hypotheses only.** When `work-analysis/1` returns a `certain` code (or a `likely` code the gate approved) on a step whose answer was wrong, call `enqueueLessonMisconception` with:
   - the new `detectorVersion: "work-analysis/1"`;
   - `evidenceId` = `<answer attempt id>:work`;
   - nothing else.
2. **Data minimisation.** No line text, values or strokes go to subject-brain-svc. It receives only the code, the skill and the evidence id, as it does today.
3. **Mastery and scoring unchanged.** A hypothesis never changes mastery or the step's score.

## Tests the build would carry

- With the context present, mastery-svc estimates are byte-identical with and without `modality`/`input_mode`.
- A replayed answer reports the same `confirmedInputMode`, `readingCorrected` and `workEvidence`.
- An analysis code below its approved certainty sends nothing.
- An approved code sends exactly one outbox event, idempotent on replay.
- The payload deep-scan shows no learner working text in the outbox.
- The completion contract `evidenceHash` is unchanged for v2 bodies.

## What old clients see

Nothing changes for old clients:

- New verdict fields are additive and ignored by clients that don't read them.
- Turn-in stays behind `handwritingTurnInV1`, which defaults to off.
- With the flag off, no `stated_answer` receipts exist, so none of the above is produced.

## Decisions for the owner (HW-D5)

1. Approve (a) as specified above.
2. Approve (c) gated per code on measured precision of 0.9 or higher, starting with `added_denominators`.
3. Defer (b).

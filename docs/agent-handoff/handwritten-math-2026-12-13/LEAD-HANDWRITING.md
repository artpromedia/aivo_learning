# Lead: Claude Code (integration, privacy safeguards, evaluation and release verification)

You are the lead for the handwritten-math workstream. You are the only agent that opens pull requests, runs GitHub Actions, touches staging or deploys, and production needs the owner's approval each time. Read `README.md` and the three handoffs in this folder. Keep `lead-status.md` current: the branch, the phase open for each agent, items moved or cancelled, every owner decision with its date, and your answers to agents' requests.

This workstream runs alongside the platform waves (`docs/agent-handoff/platform-redteam-2026-12-13/`). The release and the platform Wave 1 pull request come first; nothing here may delay them.

## Phase 0: set up (now)

### HW-L0-1 · Branch, status, moved items

1. Agree the branch with the owner. Proposed: `integration/handwritten-math-2026-12-13`, cut from the platform integration branch, so handwriting work does not enter the platform Wave 1 pull request. Check that no workflow's `push` trigger matches it before anyone pushes. Name it in `lead-status.md`.
2. Record in `docs/agent-handoff/platform-redteam-2026-12-13/lead-status.md` that AG2-1, AG2-5 and the ink parts of AG2-6 and AG2-7 moved here (README section 5).
3. Open Phase 1 per agent in `lead-status.md`. Codex can start at once (its platform Wave 1 is done). Open it for Devin and Antigravity when their platform Wave 1 items are closed.
4. Merge the platform integration branch into this branch whenever it moves. Never force-push, never rebase a shared branch.

### HW-L0-2 · Decisions

Send HW-D1 to HW-D5 (README section 6) to the owner. HW-D2 and HW-D3 are needed before Phase 1b reaches production; HW-D1 before Phase 2; HW-D4 before Gate H2; HW-D5 before Phase 3. HW-D3 and HW-D4 need counsel: say so when asking.

## Phase 1: privacy record, privacy checks, evaluation set, integration

### HW-L1-1 · Integrate

For each push: read the commits, check each `Lane:` trailer and `HW-` item id against the files touched, and check rules 4, 9 and 12 and H1 to H7. Run each handoff's verification on the integrated head. Resolve cross-lane conflicts yourself and record them in `lead-status.md`.

- **BFF allowlist.** The scratch-pad entries (`apps/web/src/lib/services/bff-allowlist.ts:930-939`) list `/reopen`, which learning-svc does not serve, and lack PATCH, `/strokes` and `/export`. Add what the clients call, with a forwarding test using the caller's own identity, and remove the ghost entry once nothing calls it. math-recognizer routes stay service-only.
- **Native build.** When Antigravity mounts `apps/mobile/modules/stage-pointer`, rebuild the EAS profiles that need it (`apps/mobile/eas.json` is yours).

### HW-L1-2 · The privacy record for handwriting

Write `docs/privacy/handwriting.md` (`docs/privacy/` holds analytics documents only today):

- **Data map:** capture on the device; the BFF; learning-svc's `scratch_pad_*` tables (raw points in `scratch_pad_pages.strokes_json` and `scratch_pad_strokes.payload_json`); the objects `vector-v1.json` and `preview.svg` under `scratch-pad/<tenant>/<learner>/<session>/` in the in-cluster MinIO bucket; math-recognizer-svc; the reader runtime (Phase 2). For each: what is kept, for how long (HW-D2), who can read it, how it is exported and erased.
- **Purposes and limits:** the learner's own record and their adults' review; no vendor (LJ-D6); no training or evaluation on learner information (`apps/web/src/content/legal/privacy.md:26,197`).
- **Risks and mitigations:** identification by handwriting, adult over-access, indefinite retention, leakage through logs, error reports or analytics, and a reader that proposes the expected answer to a child who wrote something else.
- **Corrections:** `docs/scratch-pad/storage-and-privacy.md` misleads in three places. It calls the tenant-wide check relationship-aware (lines 35-37). It says only stroke counts go to the recognizer (56-58). And it implies sessions are soft-deleted and swept by erasure (64-68), though nothing sets `deletedAt` and learning-svc's erase refuses learners with pad rows. Fix it from the code.
- **Notice:** draft the privacy-policy, DPA and trust-page wording that names turned-in handwriting, for counsel. Publish nothing until the owner and counsel approve (HW-D3).
- **Infrastructure findings to put to the owner:** the scratch-pad bucket shares the `app-shared` MinIO credential with the transcript, evidence, report and curriculum buckets (`infra/terraform/modules/object-storage/main.tf:287-290`), so propose its own credential; terraform names the encryption key `<env>-scratch-pad-work` (`main.tf:75`) while the operator steps set `aivo-sse-1` (`infra/terraform/README.md:183-213`), so confirm which one the live bucket uses; current objects never expire (`main.tf:228-253`) until Devin's sweep exists.
- **Found outside this workstream:** the subprocessor register lacks the production speech provider and the hosting and storage providers (`packages/subprocessor-registry/src/registry.json`; draft update in `docs/compliance/DRAFT-subprocessor-register-update-2026-11-27.md`). Report it to the owner; it is not an agent item.

### HW-L1-3 · Checks that keep handwriting inside Aivo

- A CI check, `scripts/ci/check-handwriting-privacy.mjs`, with tests: the reader slot's in-cluster URL rule and boot check are still present; no analytics event schema, log call or Sentry context in the scratch-pad and reader paths carries stroke or point fields; no ai-svc or tutor-svc call site forwards scratch-pad strokes. Run it in verify-static.
- Run `ml/evals/handwriting_ink/tests` in CI: it sits outside `testpaths` (`ml/pyproject.toml:24`) and no workflow runs it.
- Model the check on `scripts/ci/check-ai-processor-permission.mjs`. Do not weaken either.

### HW-L1-4 · Evaluation set v2

You own `ml/evals/handwriting_ink/` for this workstream. Keep v1 and its scorecards reproducible.

- **Cases:** at least 300 synthetic cases across grade bands K-2, 3-5, 6-8 and 9-12, in English and Spanish: digits, multi-digit arithmetic, inline and stacked fractions, mixed numbers, decimals, negatives, `×`, `÷` and `−`, simple equations, and multi-line worked solutions. Writer profiles: young writers, left-handed slant, tremor and jitter for motor needs, very large and very small writing, slow strokes. Canvas classes: phone with a finger, tablet with a pen, desktop with a mouse.
- **Labels:** the expected text and its normalised form; for worked solutions, the first line that does not follow and the misconception code from Devin's catalogue (HW-DV1-4), or none.
- **Scorer v2:** accuracy by mathematical equivalence (the `compareTypedMath` semantics), not only exact strings; character error rate; the no-reading rate; latency at p50 and p95; per-slice minimums so a strong average cannot hide a weak group; and **false-credit risk**: on cases where the written answer is wrong, how often the reading equals the step's expected answer. For the analysis: precision and recall per misconception code, and the rate of `does_not_follow` on lines that do follow.
- **Thresholds:** keep the runbook's bar (0.90, 0.08, 0.80) as the floor and propose to the owner at Gate H2: false-credit risk below 1 in 1,000 cases, and analysis precision of at least 0.95 per code before any code reaches a learner.
- **Say what it cannot show:** synthetic strokes do not measure accuracy on real children's handwriting. Every scorecard and report says so until HW-D4 (c) data exists.

## Phase 1b: turn-in on staging, then production

### HW-L1b-1 · Staging verification

With HW-D2 and HW-D3 decided and Devin's privacy fixes merged: turn on Devin's server switch for staging fixture learners only. Check with fictional learners on a tablet browser with a pen, a phone with a finger and a desktop:

- the turn-in round trip, and the answer still counts when the upload fails;
- the teacher and parent work pages show the work, step and answer;
- a teacher without a roster relationship is refused;
- erase removes the rows and objects;
- the retention sweep's dry run lists what it would delete;
- a log scan over the run finds no coordinates.

Record the evidence in this folder (no learner data).

### HW-L1b-2 · Production

Ask the owner before each step: the pull request, the merge, Deploy — Staging certification, Deploy — Production, then the switch for a first cohort. Verify after each step and report.

## Phase 2: qualify and bind the reader

### HW-L2-1 · Qualification

Run the v2 set against the exact revision and runtime image Devin binds (`docs/runbooks/owned-handwriting-reader.md`), first offline through the recorded-fixture reader, then on staging. Produce the scorecard id for `AIVO_HANDWRITING_QUALIFICATION_ID`. Present per-slice results, false-credit risk and the HW-D4 caveat to the owner. Collect the runbook's four sign-offs (product, privacy, ML evaluation, SRE) before the staging values change.

### HW-L2-2 · Staging, then production

On staging: the capability endpoint shows `configured` with the expected host and id; a wrong proposal can be corrected in one step in every confirm mode; the reader off or slow falls back to the normal input without an error; latency within the design's limit. Production needs its own four sign-offs and the owner's approval (H7).

## Phase 3

Present Devin's mastery proposal (HW-DV3-1) to the owner as HW-D5, record the answer, and verify what is built the same way.

## After rollout

Watch only aggregate, non-identifying counts: turn-ins, upload failures, no-reading rate, how often learners correct the reading (a live accuracy signal), retention sweep deletions, access refusals. Report them to the owner with each phase.

## Status you owe the owner

After each phase: what merged, what runs where, the evaluation results with their caveat, the privacy checks' state, decisions still open, and the next date that matters.

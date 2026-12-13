# Handwritten math: handoffs (2026-12-13)

A learner should be able to work a math problem by hand, with a stylus or a finger, on web, tablet and mobile. They turn the work in, and the answer counts once they have confirmed it. Later, an owned reader proposes what they wrote, and their written working is checked line by line. This folder holds the lane handoffs for that build. The owner set the lanes on 2026-12-13:

| Agent | Responsibility | Handoff |
| --- | --- | --- |
| Codex | Intelligent workspace design, recognition feedback and the correction interface | `handoff-codex.md` |
| Antigravity | Web, tablet and mobile handwriting capture, stylus support and submission | `handoff-antigravity.md` |
| Devin | Handwriting recognition, mathematical reasoning analysis and mastery integration | `handoff-devin.md` |
| Claude Code (lead) | Integration, privacy safeguards, evaluation and release verification | `LEAD-HANDWRITING.md` |

Line numbers cite `integration/platform-redteam-2026-12-13` at `9c35559d` unless they say otherwise. Re-read the code before you change it and follow the code where it differs (shared rule 8).

## 1. The governing decision: LJ-D6 (approved 2026-12-13)

The owner approved LJ-D6 from the 2026-11-28 learner-journeys review (`docs/redteam-learner-journeys-2026-11-28/README.md` section 5.1) as written:

> The learner turns in the ink **and** states their answer through the step's normal input: typed, number pad, choice, or spoken for learners who cannot write. That learner-confirmed answer is what gets scored. The strokes are kept as evidence of working for adults and for process signals. Later, a qualified owned model proposes a reading for the learner to confirm. Children's handwriting is never sent to a hosted model (consistent with LJ-D4).

Three consequences shape every lane:

- **Turn-in can ship before any reader exists.** Phase 1 below needs no model.
- **A reading is only ever a proposal.** It pre-fills the learner's confirmation. Nothing is scored from it.
- **No hosted vendor, ever.** The only reader that may be bound is an owned model served inside Aivo's cluster.

## 2. What exists today

Much of the plumbing was built for the earlier learner-journeys work and never connected to a screen.

| Piece | State | Evidence |
| --- | --- | --- |
| Owned reader slot | Built, off everywhere. Accepts only in-cluster model URLs, sends strokes only (no learner id, prompt or answer), returns `proposed` or `not_available`, always `needsConfirmation: true` and `usableForScoring: false`. Nothing calls it | `services/math-recognizer-svc/src/services/handwriting-provider.ts:41-46,74-94`; route `services/math-recognizer-svc/src/routes/recognize.ts:20-44`; `AIVO_HANDWRITING_PROVIDER: "none"` in `infra/helm/aivo-service/values-{staging,production}-math-recognizer-svc.yaml:18` |
| Turn-on runbook | Written: four sign-offs (product, privacy, ML evaluation, SRE), a qualification bar, staging first | `docs/runbooks/owned-handwriting-reader.md` |
| Rule-based recognizer | Parses typed work only. Ink is reported as "cannot be recognized" | `services/math-recognizer-svc/src/services/rule-based-recognizer.ts` |
| Evaluation set | 28 synthetic cases, one expected string each, bar of 0.90 exact match, 0.08 mean character error rate, 0.80 per slice. No multi-line working, no step labels. Not run by CI | `ml/evals/handwriting_ink/`; `score_handwriting_ink.py:32-36`; `ml/pyproject.toml:24` (`testpaths = ["tests"]`) |
| Server turn-in | Built end to end: scratch-pad session create, autosave, submit, recognize, confirm with five modes, an HMAC receipt, and the lesson answer route verifies the receipt. **No web or mobile screen calls recognize or confirm, or sends the receipt** | `services/learning-svc/src/routes/scratch-pad.ts:143-149,258,526,532,742,927`; `lesson-shell.ts:7889,8358`; `apps/web/src/lib/api/index.ts:6861` (sends only the recognition id, drops the receipt, no caller) |
| Work modes | Contract `work-turn-in/1`: `none`, `scratch`, `show_work`, `answer_by_ink`; the confirmed answer's input is typed, number pad, choice or spoken. Only the default-mode helper runs | `packages/lesson-shell/src/work-mode.ts:20-73`; `compose.ts:144` |
| Scoring policy | `show_work` and `answer_by_ink` map to the `scored` policy, but only tests call that mapping; math modes default to `assistive` | `packages/scratch-pad/src/recognition.ts:172`; `activity-request.ts:136`; `mode-registry.ts:205` |
| Capture | Web `ScratchPadCanvas` records time, pressure, tilt and pointer type. The lesson pad (`CanvasInk`) records only x and y. Native records every contact as touch; the pen-aware native module is not mounted | `packages/learner-ui/src/CanvasInk.tsx:323`; `apps/mobile/src/components/ScratchPadCanvasNative.tsx:97`; `apps/mobile/modules/stage-pointer/src/StagePointer.tsx:18` |
| Honest copy | Done in Wave 1 (AG1-4): the stage ink box is scratch work and never goes to an assessor | `fb56bd69`, `2b200afd` (ink lands under the pen) |
| Equivalence | `compareTypedMath` (fractions, decimals, percent, mixed number as a whole answer). The recognizer's verifier reads multi-line working and reports the first line that does not follow | `packages/scoring/src/math-equivalence.ts:166`; `services/math-recognizer-svc/src/services/verification.ts:862-934` |
| Mastery slots | mastery-svc already accepts `modality` and `input_mode` (unused). The observation-batch contract has no slot for them | `services/mastery-svc/src/mastery_svc/models/schemas.py:24-25`; `packages/aivo-intelligence-contracts/src/mastery-observation.ts:37` |

## 3. Privacy gaps that must close before more handwriting is kept

From the lead's survey on 2026-12-13. Each is assigned in a handoff.

1. **Raw strokes sit in Postgres** (`scratch_pad_pages.strokes_json`, `scratch_pad_strokes.payload_json`), against the schema's own comment that raw bytes never live in the database (`packages/db/src/schema/scratch-pad.ts:7-9`). The `scratch_pad_*` tables have no row-level security policy (`packages/db/drizzle/0152_scratch_pad.sql`).
2. **No retention.** No sweep, no delete route; current objects in the bucket never expire (`infra/terraform/modules/object-storage/main.tf:228-253`).
3. **Export and erase stop at scratch pad.** learning-svc's lifecycle throws `owner_review_required:scratch_pad_sessions` for any learner with pad rows (`packages/db/src/learner-lifecycle-inventory.ts:1186`, asserted in `services/learning-svc/tests/n5-learning-lifecycle.test.ts:209`). Family erasure covers the tables for family tenants only.
4. **Adult access is tenant-wide.** Any teacher, therapist, caregiver or admin in the tenant can read any learner's pad; only `parentId` counts as a parent (`services/learning-svc/src/lib/scratch-pad-access.ts:14-22,57-79`). The written rule is a roster or caseload relationship (`docs/security/learner-relationship-authorization.md:36`; web check `apps/web/src/server/core/scope.ts:34-49`).
5. **More is sent than needed.** learning-svc sends the learner id, the prompt and the expected answer with the full strokes to the recognizer (`services/learning-svc/src/services/scratch-pad-recognizer.ts:88-100`). The feature doc says only stroke counts are sent (`docs/scratch-pad/storage-and-privacy.md:56-58`).
6. **No consent check** on the scratch-pad routes, and no consent purpose names handwriting (`services/data-governance-svc/src/services/consent-store.ts:38`; precedents: `speech_capture`, `k_photo_capture`).
7. **Scrubbers do not know strokes.** Neither the logger redaction nor the Sentry scrubber has a stroke, point or answer key family (`packages/observability/src/index.ts:17-52`, `sentry-scrub.ts`), and no test checks that coordinates stay out of logs.
8. **The public privacy policy never mentions handwriting or work samples** (`apps/web/src/content/legal/privacy.md`). It forbids training **or evaluating** any model on learner information, even de-identified (`privacy.md:26,197`). So no reader may be trained or measured on Aivo learners' handwriting.

## 4. Rules for this workstream

The hard rules in `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md` apply in full: no pull requests and no Actions by anyone but the lead, no staging writes, never weaken a gate, stay in your file lane, no new runtime dependency or migration without recorded approval, Conventional Commits with a `Lane:` trailer, no AI model name in commits, code or docs. These are added:

- **H1. Handwriting stays inside Aivo.** No hosted model, vendor, analytics tool, error tracker or log ever receives strokes, point coordinates or a rendering of them (LJ-D6).
- **H2. Nothing is scored from an unconfirmed reading.** A reading is a proposal. The learner's confirmed answer is what counts.
- **H3. Never blame the writing.** "Couldn't read it" describes the reader, not the child.
- **H4. Writing is never required.** Every step that offers the pad also offers the step's normal input. Switch, eye-gaze, AAC and speech users never have to write.
- **H5. Synthetic strokes only** in tests, fixtures, screenshots and evaluation data. No learner's handwriting is used to train or evaluate anything (privacy policy section 3).
- **H6. Scratch stays on the device.** Work on a `scratch` step is never uploaded; only `show_work` and `answer_by_ink` steps turn work in.
- **H7. Production needs the owner at each step,** and binding a reader also needs the runbook's four sign-offs.
- **Item ids.** Name the item in the commit body (`HW-AG1-3`, `HW-DV1-2`) so the lead can separate this work from the platform waves.

## 5. Phases and gates

| Phase | Goal | Codex | Antigravity | Devin | Lead |
| --- | --- | --- | --- | --- | --- |
| 1 | Turn-in without a reader (LJ-D6), groundwork for the reader | Workspace, feedback, correction, step-feedback and adult-review samples | Full-fidelity capture, pen behaviour, turn-in on `show_work` steps, client privacy, tests that draw | Server turn-in for the no-reader path, privacy fixes, a server switch for turn-in, analysis of confirmed working | Branch, decisions, privacy record, CI privacy checks, evaluation set v2, integration |
| Gate H1 | Owner approves the samples (on the Gate A visual system), HW-D2 retention and access, HW-D3 consent and notice | | | | |
| 1b | Turn-in on staging, then production with approval | Build feedback and correction components, adult review | Mount them | Retention period and access rule configured | Staging verification, production with approval |
| Gate H2 | HW-D1 engine chosen; qualification passed on the bound revision; the runbook's four sign-offs | | | | |
| 2 | An owned reader proposes a reading | Correction against real proposals | Ask for a reading, confirm with the chosen mode | Reader contract v2, engine adapter, learning-svc calls the reader | Qualification run, staging verification, production with approval |
| Gate H3 | HW-D5 (a Gate B scoring and mastery decision) | | | | |
| 3 | Analysis and input mode reach feedback and mastery as approved | Step feedback built | Render it | Build what Gate H3 approves | Verify, production with approval |

Items absorbed from the platform waves (the lead records the move in `docs/agent-handoff/platform-redteam-2026-12-13/lead-status.md`): AG2-1 (work mode and confirm) becomes HW-AG1-3 and HW-AG2-1; AG2-5 (pen and palm) becomes HW-AG1-2; the ink parts of AG2-6 and AG2-7 become HW-AG1-2 and HW-AG1-5. Codex's `design/samples/2026-12-clean/math.html` is the starting point for HW-CX1-1.

## 6. Decisions for the owner

The lead records each answer in `lead-status.md` with its date. An open decision is a stop for the work that depends on it, not for the rest.

| ID | Decision | Status | Blocks |
| --- | --- | --- | --- |
| LJ-D6 | How handwriting is read and scored | Decided 2026-12-13 | Everything (section 1) |
| HW-D1 | Which owned reader to qualify | Open | Phase 2 |
| HW-D2 | How long turned-in handwriting is kept, and who may see it | Decided 2026-12-13 (12 months, relationship-based access); two parts open | Phase 1b |
| HW-D3 | Consent and the privacy notice for handwriting | Open, needs counsel | Phase 1b |
| HW-D4 | Evaluation data from children's handwriting | Open, needs counsel | Gate H2 |
| HW-D5 | Whether input mode, corrections and analysis affect mastery (Gate B) | Open | Phase 3 |

### HW-D1 · Which owned reader

LJ-D6 rules out every hosted service. The candidates are:

- **(a) A dedicated handwritten-math model,** small enough to run on CPU, trained on public online-handwriting data such as the CROHME competition sets and served in the cluster behind the existing slot. Each candidate's code, weights and training data need a licence that allows commercial use, confirmed by counsel. It needs an inference runtime, which is a new runtime dependency.
- **(b) The owned vision-capable model** already in the registry (`ml/model-registry/aivo-reasoner.json`), reading an image rendered from the strokes. No new model, but it ties handwriting to the 2027 serving decision (platform D2), costs GPU time per reading, and its accuracy on children's writing is unmeasured.
- **(c) The operating system's handwriting-to-text** (for example iPadOS Scribble) writing into the labelled answer field. Not a reader inside Aivo: it yields text only, handles stacked fractions poorly, and whether each platform processes the writing on the device is unverified. It could be allowed as an input method where on-device processing is confirmed.

**Recommendation:** qualify (a), chosen by measured results on the evaluation set, with the inference runtime approved in the same decision. Treat (c) separately, as an accessibility input, platform by platform.

### HW-D2 · Keeping turned-in handwriting

LJ-D6 keeps the strokes as evidence of working. Not yet decided: for how long, in what form, and who sees them.

- **Period:** (a) a fixed period after turn-in, for example 12 months, then deletion; (b) the life of the account; (c) a period each school tenant sets, with a maximum.
- **Form:** keep the raw points in the object store only, with the database holding a reference and digest, instead of today's copies in Postgres.
- **Access:** the learner, every guardian on the account, and adults with a roster or caseload relationship to the learner. No tenant-wide reading. Admin access only for support, with an audit record.

**Recommendation:** 12 months after turn-in or sooner on erasure; school tenants may set a shorter period; raw points in the object store only; relationship-based access as above. Scratch work never leaves the device (H6).

**Owner's answer (2026-12-13).** Kept 12 months after turn-in, then deleted (an erase request deletes it sooner), with relationship-based access as above. Still open: whether school tenants may set a shorter period, and whether raw points move to the object store only.

### HW-D3 · Consent and notice

- **(a)** Turned-in handwriting is schoolwork, like a typed answer, and falls under the existing data-collection consent, with the privacy policy, DPA and trust page naming it.
- **(b)** A separate consent purpose, `handwriting_capture`, like `speech_capture` and `k_photo_capture`. A guardian who declines still gets the pad as scratch, and the answer still counts through the normal input.

**Recommendation:** (a), with the notice updated before Phase 1b reaches production, because the work stays inside Aivo, is used only in the learner's own record and is never used for training. Counsel confirms. Choose (b) if counsel treats handwriting like voice or photos.

### HW-D4 · Evaluation data

The privacy policy forbids evaluating any model on learner information, so the qualification bar cannot be met with Aivo learners' work. Options:

- **(a)** Synthetic strokes only: no consent needed, but they show nothing about real children's writing.
- **(b)** Public handwriting datasets: mostly adult writers; licences need checking.
- **(c)** A separate, consented collection of children's handwriting outside the service, for example a study with its own guardian consent, kept apart from learner information (the consent ledger already has a `research_participation` purpose).

**Recommendation:** (a) and (b) now. Run (c) before any reader is shown to learners in production. Without (c), a passing scorecard says nothing about accuracy on children's writing; the lead's reports will say so every time.

### HW-D5 · Mastery (Gate B)

The confirmed answer is already scored like any typed answer; LJ-D6 needs no scoring change. Open: whether the input mode, whether the learner corrected the reading, and the line-by-line analysis may change credit or mastery.

- **(a)** Context only: record them with the evidence and show them to adults; no change to credit or mastery estimates.
- **(b)** The analysis changes the evidence class, for example a correct answer after a broken step counts as supported.
- **(c)** Misconception codes go to subject-brain-svc's misconception lifecycle as hypotheses.

**Recommendation:** (a) and (c), once the analysis precision is measured; (b) only after validation against teachers' judgement. Devin writes the proposal (HW-DV3-1).

## 7. Prompts to hand each agent

Each handoff file is the agent's full prompt.

**Codex:**

```text
You are Codex, design lead for the handwritten-math workstream on artpromedia/aivo_learning. Read docs/agent-handoff/handwritten-math-2026-12-13/README.md, then handoff-codex.md, then lead-status.md in the same folder, plus docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md for the hard rules. Check out the branch lead-status.md names and do only the phase it opens for you. Never open a pull request or start a workflow.
```

**Antigravity:**

```text
You are Antigravity, owner of handwriting capture, stylus support and submission on artpromedia/aivo_learning. Read docs/agent-handoff/handwritten-math-2026-12-13/README.md, then handoff-antigravity.md, then lead-status.md in the same folder, plus docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md for the hard rules. Check out the branch lead-status.md names and do only the phase it opens for you. Never open a pull request or start a workflow.
```

**Devin:**

```text
You are Devin, owner of handwriting recognition, reasoning analysis and mastery integration on artpromedia/aivo_learning. Read docs/agent-handoff/handwritten-math-2026-12-13/README.md, then handoff-devin.md, then lead-status.md in the same folder, plus docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md for the hard rules. Check out the branch lead-status.md names and do only the phase it opens for you. Never open a pull request or start a workflow.
```

**Claude Code (lead):**

```text
You are the lead for the handwritten-math workstream on artpromedia/aivo_learning. Read docs/agent-handoff/handwritten-math-2026-12-13/LEAD-HANDWRITING.md with README.md and lead-status.md in the same folder. You are the only agent that opens pull requests, runs Actions, touches staging or deploys; production needs the owner's approval each time.
```

## 8. Files in this folder

| File | For |
| --- | --- |
| `README.md` | Everyone: the decision, what exists, the privacy gaps, rules, phases, owner decisions |
| `LEAD-HANDWRITING.md` | Claude Code: integration, privacy safeguards, evaluation, release verification |
| `handoff-codex.md`, `handoff-antigravity.md`, `handoff-devin.md` | Each agent's work items by phase |
| `lead-status.md` | The branch, the open phase, decisions with dates, answers to requests |

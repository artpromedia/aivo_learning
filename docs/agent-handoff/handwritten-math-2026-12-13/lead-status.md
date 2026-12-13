# Lead status: handwritten math

Read this before each work item. The lead (Claude Code) updates it when a phase opens or closes, an item moves or is cancelled, or the owner decides something.

Last updated: 2026-12-13 by the lead.

## Branch

| | Value |
| --- | --- |
| Branch | `integration/handwritten-math-2026-12-13` |
| Created | 2026-12-13, from `integration/platform-redteam-2026-12-13` at `227c7ba1`, with the owner's agreement |
| Line numbers in the handoffs | Cite `9c35559d`. Follow the code where it differs (shared rule 8) |
| Workflows | None starts on a push here: every `push` trigger in the 88 workflows is limited to `main`, `release/*` or `v*` tags, and none has a `create` or `delete` trigger (checked 2026-12-13) |

- Start: `git fetch origin integration/handwritten-math-2026-12-13`, then `git switch -c integration/handwritten-math-2026-12-13 --track origin/integration/handwritten-math-2026-12-13`.
- Push small and often to this branch only. Never `--force` or `--force-with-lease`. If a push is rejected, `git pull --rebase origin integration/handwritten-math-2026-12-13`, re-run your checks, push again.
- `HW-` items go on this branch. Platform items (from `docs/agent-handoff/platform-redteam-2026-12-13/`) stay on `integration/platform-redteam-2026-12-13`. Never commit the same change to both.
- The lead merges the platform branch into this one whenever it moves. Pull before each work item.
- Reports: `report-<agent>-phase<N>.md` in this folder on this branch, with the sections the shared brief lists.

## Open phase

| Agent | Phase | Notes |
| --- | --- | --- |
| Codex | **Phase 1 open** (HW-CX1-1 to HW-CX1-6) | Samples only, no product code. Use the treatments the owner approved at Gate A on 2026-12-13 (`DECISIONS.md` D1 and D6 on the platform branch). Gate A opening does not open HW-CX2: that waits for Gate H1 |
| Antigravity | **Phase 1 open** (HW-AG1-1 to HW-AG1-5) | HW-AG1-1 to HW-AG1-4 are integrated. **First: the five web type errors under "Returned to Antigravity" below**, then HW-AG1-5. Turn-in stays behind Devin's switch (HW-DV1-3); until that exists, build against a stubbed switch in tests |
| Devin | **Phase 1 open** (HW-DV1-1 to HW-DV1-4) | Any platform request from the lead comes first: the rest of DV1-6b now blocks the release (platform `lead-status.md`). HW-DV1-2: access, reader request, redaction and export and erase are integrated; retention (sub-items 4 and 8) and raw points in the object store are still open. HW-DV1-2 sub-item 6 (row-level security) is a proposal only. The switch in HW-DV1-3 defaults off and no manifest sets it |
| Lead | Phase 1 (HW-L1-1 to HW-L1-4) | HW-L1-2 done (`docs/privacy/handwriting.md`). HW-L1-3 done: the privacy check runs in verify-static. HW-L1-4 done: evaluation set v2 and scorer v2, two thresholds proposed for Gate H2. HW-L1-1: the BFF allowlist is done; no native rebuild is needed yet; integration continues per push |

Gate A (the visual system) is open since 2026-12-13; Gate B (scoring and mastery) from the platform waves is still closed. Gates H1, H2 and H3 are closed. Nothing from this branch reaches `main` except through a pull request the lead opens with the owner's approval.

## Owner decisions

| ID | Status |
| --- | --- |
| LJ-D6 Reading handwriting | Decided 2026-12-13: approved as written (README section 1) |
| Lanes | Set 2026-12-13: Codex workspace design, recognition feedback and correction interface; Antigravity capture, stylus support and submission; Devin recognition, reasoning analysis and mastery integration; Claude Code integration, privacy safeguards, evaluation and release verification |
| HW-D1 Which owned reader | Open |
| HW-D2 Keeping turned-in handwriting | **Decided 2026-12-13.** Turned-in handwriting is kept for 12 months after turn-in, then deleted; an erase request deletes it sooner. Access is relationship-based: the learner, every guardian on the account, and adults with a roster or caseload relationship to the learner. No tenant-wide reading; admin access only for support, with an audit record. Also decided the same day: a school tenant may set a shorter period (never longer than 12 months), and raw points are kept in the object store only, with the database holding a reference and digest |
| HW-D3 Consent and notice | Open, needs counsel |
| HW-D4 Evaluation data | Open, needs counsel |
| HW-D5 Mastery (Gate B) | Open |

## Items moved

- From the platform handoff to this one (recorded in both status files): AG2-1 becomes HW-AG1-3 and HW-AG2-1; AG2-5 becomes HW-AG1-2; the ink parts of AG2-6 and AG2-7 become HW-AG1-2 and HW-AG1-5.

## Notes for Phase 1 items

- **HW-DV1-2 (Devin), after HW-D2.** Build all of HW-D2 as recorded above:
  - Sub-item 2: the access rule exactly as recorded.
  - Sub-item 4: retention of 12 months after turn-in as configuration, with this value where the service reads its defaults, and a per-tenant shorter period read from the tenant's existing settings mechanism (refuse or clamp anything over 12 months). Tests: a turn-in older than the tenant's period is swept and a newer one is not; a tenant value over 12 months is refused or clamped. No admin-console control in this item; name the setting in your report.
  - Raw points to the object store only: new writes keep points only in the object store, and `scratch_pad_pages.strokes_json` and `scratch_pad_strokes.payload_json` hold a reference and digest (`payload_digest` exists since migration 0421). Reads that need points fetch them from the store through the same access check. Build it without a schema change if the existing columns allow it. If it needs a migration, do not write one: describe it in `proposal-scratch-pad-storage.md` in this folder and stop that part; the lead takes it to the owner (shared rule 9). Moving existing rows is a dry-run backfill script that you write and never run against any environment. Tests: a new turn-in leaves no coordinates in Postgres; a reviewer with access still sees the work; export and erase cover the objects.
- **HW-DV1-2 sub-item 8 (Devin), added by the lead under HW-D2.** tutor-svc homework ink (`homework_work_inks` and its `hw-ink-*` objects) is children's handwriting too, and nothing deletes it on a schedule. Apply the same 12-month period and per-school shorter period to it, reusing the existing deletion queue (`tutor_k_photo_object_deletions`, drained by `drainKPhotoObjectDeletions`) rather than a second mechanism. It already keeps points in the object store only, so it needs no storage change. Tests: an ink older than the period is queued and its row removed; a newer one is not.
- **Everyone: the privacy check.** `node scripts/ci/check-handwriting-privacy.mjs` runs in verify-static. Run it before you push. It fails on stroke or point data passed to a log, error-report or analytics call in a handwriting path (counts and `sanitizeAnalyticsPayload` are fine), on a widened request to the reader model, and on any ai-svc file, or tutor-svc file that calls ai-svc, that handles strokes or reads the ink store. A new handwriting folder named in the handoffs (`apps/web/src/components/learner/handwriting/`, `apps/mobile/src/components/handwriting/`) is already covered. If it flags something you believe is safe, say so in your report; do not reword code to get past it.
- **HW-CX1-5 (Codex).** The adult review shows "Kept until" the turn-in date plus 12 months.

## Returned to Antigravity

The web typecheck (`pnpm --filter @aivo/web exec tsc --noEmit`) finds five errors in this branch's handwriting work, besides the six platform Wave 1 errors already returned on the platform branch. vitest does not typecheck, so the tests pass; CI's typecheck does not. Fix the code and fixtures without changing what the tests assert:

- `StageScene.penAutoEnter.test.tsx` (HW-AG1-2, `3b4c17b7`): line 18 casts the message catalogue to `Record<string, string>` (cast through `unknown`, or index the nested catalogue); line 59 gives the scene a `correct` field the `count` scene type does not have; line 130 renders `StageScene` without the required `step` prop.
- `ScratchPadSurface.tsx` line 124 (HW-AG1-2): the profile getter returns `ageTier: "G3_5"` where `ScratchPadLearnerProfile` expects its own type. This one is product code.
- `ScratchpadOverlay.turnIn.test.tsx` line 136 (HW-AG1-3, `5f176395`): the stub client does not match `ScratchPadTurnInClient`.

## Answers to requests

None yet.

## Lead log

- 2026-12-13: the owner approved LJ-D6 and set the lanes. The lead surveyed the capture, recognition, privacy, mastery and evaluation code and wrote this folder.
- 2026-12-13: the owner agreed to a separate branch. The lead opened `integration/handwritten-math-2026-12-13` from `227c7ba1` and opened Phase 1 for Codex, Antigravity and Devin.
- 2026-12-13: the owner decided HW-D2: 12 months after turn-in, relationship-based access. Per-school periods and the storage form are still open.
- 2026-12-13: the owner decided the two open parts of HW-D2: school tenants may set a shorter period, and raw points move to the object store only. A schema migration for the storage change, if one is needed, still goes to the owner as a proposal.
- 2026-12-13: merged the platform branch at `72fc8da9` into this branch (Antigravity's two follow-ups, Codex's Cloud Coach sheet, the fixture-health CI fix).
- 2026-12-13: HW-L1-3. Added `scripts/ci/check-handwriting-privacy.mjs` and its tests to verify-static, and the handwriting ink eval tests to the ml pytest run (`ml/pyproject.toml` testpaths). While writing the check the lead found a second handwriting store the privacy record had missed: tutor-svc homework ink. It already keeps points in the object store only and is covered by export and erase, but nothing deletes it on a schedule. Recorded in `docs/privacy/handwriting.md` and added to HW-DV1-2 as sub-item 8. Checked locally: the check finds nothing on this branch (51 files) and its self-test catches every planted case; its tests 16 of 16; `check-script-tests-run` 233 of 233; the ink eval tests 3 of 3.
- 2026-12-13: integrated Antigravity `4fe7d0ff` (HW-AG1-1: one point shape with time, pointer type, pressure and tilt across CanvasInk, the native pad and the homework sheet; the stage-pointer native view is now mounted). In lane, no dependency or migration, no skips. One existing assertion went from `toEqual` to `toMatchObject` because points now carry more fields; it still checks x and y exactly, and the new capture tests check the added fields. Checked locally: learner-ui 1,842 of 1,842 tests, typecheck clean; the web typecheck shows no new errors (its six existing errors come from two platform Wave 1 tests and are returned to Antigravity on the platform branch); the privacy check is clean. The native capture test was not run here (the mobile app installs separately); CI runs it.
- 2026-12-13: the owner approved Gate A (D1, D6, D10) on the platform branch. Codex's handwriting samples now follow the approved treatments. Gates H1 to H3 are unchanged.
- 2026-12-13: HW-L1-4. Added version 2 of `ml/evals/handwriting_ink` beside version 1, which is unchanged. The set has 3,542 synthetic cases: a core block of 542 across the four grade bands, English and Spanish, every item type the brief lists (280 worked solutions among them), seven writer profiles and three canvas classes, and a block of 3,000 near-miss wrong answers so that a false-credit rate below 1 in 1,000 can be shown at all. The repository keeps only the manifest of counts and digests; the generator rebuilds the set and `--check` fails on drift. Scorer v2 reports exact match, character error rate, equivalence by `compareTypedMath` semantics, the no-reading rate, latency, every slice, false-credit risk with its exact 95% upper bound, and per-code precision and recall for worked solutions. The equivalence check is a Python port held to the TypeScript by 77 shared cases, checked from both sides (ml pytest and a new verify-static step). Misconception codes reuse the five in `packages/scoring/src/subject-checkers.ts` until Devin's catalogue (HW-DV1-4) lands; the labels move to it then. The runbook's bar stays the floor. Proposed for the owner at Gate H2, not in force: false-credit upper bound below 0.001, and analysis precision of at least 0.95 per code. The README, the runbook and every scorecard say that synthetic strokes do not measure real children's handwriting until HW-D4 (c) data exists. Checked locally: eval tests 19 of 19 (v1 and v2), manifest check OK, parity 77 of 77 in both languages, `ruff check ml` clean, `check-script-tests-run` 234 of 234, the privacy check clean. A perfect reader passes everything; a reader that autocorrects wrong answers fails both the floor and the proposed false-credit bar.
- 2026-12-13: HW-AG1-2 (Antigravity `3b4c17b7`: pen lock and palm rejection on the web and native pads, the pen eraser end, the first pen stroke kept on StageScene's pen auto-enter, the learner's accessibility adaptations in ScratchPadSurface, and canvas labels in all ten locales). It reached this branch through the lead's platform merge `c0828a01` without the lead reviewing it first. The lead reviewed it afterwards: in lane, no dependency or migration, no skips and no removed assertions; the privacy check is clean. Checked locally: learner-ui 1,845 of 1,845 tests, typecheck clean; the web ink, stage, lesson-shell and homework tests 2,586 of 2,586. The web typecheck finds four errors in it (returned above). The native pen test was not run here; CI runs it. From now on the lead reviews every commit before it enters this branch, including commits that arrive with a fetch before a merge.
- 2026-12-13: integrated Devin's HW-DV1-2 commits `3a73c911`, `ca4800a2`, `0f13e024`, `32add313`, `b255887e`, `33e4ce99` and `c395a28c`, and Antigravity's HW-AG1-3 commit `5f176395` (turn-in on the web sheet and the native homework sheet, the confirm receipt, and offline retry).
  - Reader request: learning-svc now calls the owned reader's read route with `subject` and the active strokes only. The learner id, the prompt, the expected answer and stroke ids are gone, and the reader's result is stored as a proposal that needs confirmation and is never used for scoring. The recognizer route no longer requires a learner id; it still requires `subject` to be math.
  - Access follows HW-D2: only the relationships recorded there can read a pad, with an integration test against a real database.
  - Logs and error reports redact handwriting geometry and answers.
  - Export and erase cover scratch-pad sessions and review events, so the lifecycle inventory moves both tables from `review_required` to learning-svc export and erase, and they leave the triage list.
  - The schema change is a comment only: it now says correctly that page snapshots and the stroke ledger hold raw points in Postgres today. Moving them to the object store is still open under HW-DV1-2.
  - In lane, no dependency or migration, no skips. Two assertions changed, both stricter: the reader route test now also checks that the request body holds only `strokes` and `subject`.
  - Checked locally on the merged head, against a local Postgres 16 with all migrations applied: the changed learning-svc tests 26 of 26 (scratch-pad routes, recognizer, storage, the lifecycle suite, recourse and the relationship suite); learning-svc typecheck clean; lifecycle inventory and triage tests 3 of 3; scratch-pad 98 of 98 and its committed `dist/` matches a fresh build; observability 60 of 60; math-recognizer-svc 129 of 129; the web turn-in and confirm tests 4 of 4; the privacy check clean (52 files); `check-script-tests-run` 234 of 234. The web typecheck finds one error in `5f176395` (returned above). The native turn-in test was not run here; CI runs it.
- 2026-12-13: integrated Antigravity `359e4640` (HW-AG1-4): analytics payloads now drop coordinates, pressure, tilt, SVG paths and image data, and mobile crash reports strip stroke arrays, points, paths and image data from messages and stacks before they leave the device. It also commits the compiled `dist/turn-in.*` that `5f176395` left out. In lane, no dependency or migration, no skips or removed assertions. Checked locally: scratch-pad 99 of 99 and `dist/` matches a fresh build; the web lesson-shell tests 2,398 of 2,398; no new web type errors; the privacy check clean. The mobile crash-report test was not run here; CI runs it.
- 2026-12-13: HW-L1-1, BFF allowlist. The web and native turn-in clients (HW-AG1-3) both go through the shared web API module and call only routes already allowed: open a session, autosave, submit and confirm. Nothing needed adding. The lead removed the ghost `/reopen` entry, which learning-svc does not serve and no client calls. New tests in `apps/web/src/server/__tests__/bff-allowlist.test.ts`: the four turn-in calls forward with the learner's own identity; reopen, PATCH, raw strokes, export and export reads are refused without reaching learning-svc; and no allowlist entry names the reader, which stays service-only. A test that only an allowlist entry would satisfy is needed because the existing coverage check flags only stale manual-review entries, not unused allowlist entries. Checked locally: the allowlist tests 31 of 31, and with the ghost entry restored the new test fails as it should; `extract-bff-calls.mjs --check` covers 891 web and 237 platform-admin call sites; no new web type errors; the privacy check clean.
- 2026-12-13: HW-L1-1, native build. HW-AG1-1 mounted the stage-pointer view, but against `main` this branch changes only the module's TypeScript wrapper (`apps/mobile/modules/stage-pointer/src/StagePointer.tsx`): no Swift, Kotlin, `app.json` or `eas.json` change. The native module has been in every build since #528, so no EAS profile needs a rebuild now. The lead checks again on each push that touches native code or the app config.

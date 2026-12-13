# Lead status: platform red-team waves

Read this before each work item. The lead (Claude Code) updates it whenever a wave opens or closes, an item is cancelled or reassigned, or the owner decides something.

Last updated: 2026-12-13 by the lead.

## Open wave

**Wave 1 is open** for Codex, Devin and Antigravity, as written in your handoff files. Gate A and Gate B are closed: no visual-system change in product code (rule 10) and no backend extension (rule 11) until this file records the owner's approval.

## Base

| | Value |
| --- | --- |
| Integration branch | `integration/platform-redteam-2026-12-13` |
| Created from | `5e2b44de` (head of `claude/busy-goldberg-upcblj`, PR #598), merged with `8410bdf9` (this handoff folder and `design_handoff_aivo_studio_v15/`) |
| Base merge commit | `3718045a` |
| `main` merged in | `547ff0b7` (PR #598 merged 2026-12-13 05:35 UTC), merged into this branch as `ed67e92e` |
| Finding line numbers | Still cite `main` at `8771b9f1`. The integration branch also carries PR #598 (the family-svc reap fix `dcebc06f`, the Maestro flow fixes, the host-routing fixes, the hosted window moved to 2026-12-27), so some files differ from `8771b9f1`. Follow the code (rule 8). |

PR #598 had not merged when this branch was created; it merged on 2026-12-13 and the lead merged `main` into this branch the same morning. Nobody rebases this branch. If your local copy predates `ed67e92e`, pull before your next push.

Pushes here start no workflow: of 88 workflows, 21 have a `push` trigger and every one is limited to `main`, `release/*` or `v*` tags (checked 2026-12-13 by parsing each file's `on.push`). No workflow has a `create` or `delete` trigger.

## Items cancelled or reassigned

None.

## Notes for Wave 1 items

- **DV1-6 (Devin).** The staging log evidence is in `evidence/staging-preflight-2026-12-13.md`. In short:
  - `ai_unreachable` was ai-svc refusing the bridge model's draft at validation stage `deterministic_math` (`arithmetic-statement-false`, `services/ai-svc/src/ai_svc/routing/validation.py:438-467`). ai-svc and the bridge were up.
  - `schema_invalid` was learning-svc's activity parser rejecting `items[].label` at steps s5 and s7.
  - For cell 4.NF.B.3d, no draft passed both checks between 03:55 and 04:16 UTC.
  - The stored lessons had been consumed by run 1633's probe (never abandoned; the BFF has no abandon route, lead item L1-3) and by a fixture-controller prepare. The "other key" is either format (studio-format fills counted by the hub) or objective (4.MD.B.4 fills against a 4.NF.B.3d prepare); the evidence lists what each would predict.
  - The ai-svc and learning-svc observability gaps at the end of the evidence file are in your lane. They are not Wave 1 items unless you need them for DV1-6.
- **Lead L1-1 is done** (`bf4e4730`): both "Surface Maestro failure evidence" steps print each failing attempt from the journal first: `lastRoot`, `debugDir`, `hierarchyDigest`, `maestroLogTail` and, on Android, `adbCrashLog` (AG1-3 field names, `58e5c9f9`). The printer is `scripts/ci/print-failed-attempts.mjs`; verify-static runs its tests.
- **Lead L1-2 is done** (`6d477bb8`, D5): every lane of a pull-request run is on the new `pr` fixture family, with its leases under `pr::`, so PR runs never lease what an exact-release or scheduled run leases. Every non-PR event keeps the single `staging-fixtures-mutation` group. Two PR runs at once still share `pr` and take turns through its leases. The first PR run registers the `pr` family's accounts on staging through the controller. Docs: `docs/mobile-app/28-fixture-lease-authority.md` 5.1.
- **Lead L1-3 is done:** the BFF forwards `POST /api/learning/lesson-shell/:id/abandon` (harness route) with the caller's own identity.
- **Requests for the lead** go in your wave report. The lead answers each one here.
- **Gate A (Codex report, 2026-12-13).** `report-codex-wave1.md` says the owner approved D1 and D6 and the tablet samples on 2026-12-12. The lead has not yet received that approval from the owner and has asked for it. Until this file records it, Gate A stays closed: no visual-system change in product code.
- **Answers to Codex's requests:**
  - Record D1 and D6: done as soon as the owner confirms to the lead (see above). The sample preview stays private.
  - Pass the phone and tablet geometry to the native lane: Antigravity may read `design/samples/2026-12-clean/` as reference now, including the Arabic landscape entry. Applying it in product code waits for Gate A.
  - D3 stays open pending symbol rights and review.

## Owner decisions

The full text is in `DECISIONS.md`. Dates are when the owner answered.

| ID | Status |
| --- | --- |
| D0 Release before 2026-12-16 | Decided 2026-12-13: merge #598 after run 1633 via admin bypass, then staging certification, then Deploy — Production. #598 merged 2026-12-13 05:35 UTC (`547ff0b7`) |
| D1 Visual system | Direction given 2026-12-12 (clean, Aivo violet). Codex reports owner approval of the variants on 2026-12-12; awaiting the owner's confirmation to the lead |
| D2 Serving model for 2027 | Open |
| D3 AAC symbol licence | Open |
| D4 Crisis resources | Open |
| D5 Mobile E2E fixture isolation | Decided 2026-12-13: split PR lanes; one group for exact-release and scheduled |
| D6 Phone lesson layout | Open, at Gate A. Codex reports owner approval on 2026-12-12; awaiting the owner's confirmation to the lead |
| D7 V2 backend extensions (Gate B) | Open, after DV2-7 |
| D8 Branch and PR clean-up | Open |
| D9 Web-only promotions while mobile evidence is red | Decided 2026-12-13: allowed for web/backend only, until the first green exact-release run, never after 2027-01-10 |

## Lead log

- 2026-12-13: integration branch opened at `3718045a`; Wave 1 open.
- 2026-12-13: owner decided D0, D5 and D9 (recorded in `DECISIONS.md`).
- 2026-12-13: L1-3 closed (BFF abandon harness route and test).
- 2026-12-13: Diagnose — Identity Auth extended with learning-svc, ai-svc and a lesson-request trace (allowlisted fields only). Runs 18 to 21 read staging for the two refused gate requests; evidence committed as `evidence/staging-preflight-2026-12-13.md`.
- 2026-12-13: Mobile E2E run 1633 finished, failed. `learner-lesson-complete` failed on Android shard 1 and iOS shard 1, and `-recovery` on Android shard 1, all on the lesson-not-ready screen (evidence Finding 5). Android shard 2 and iOS shard 2 passed.
- 2026-12-13: PR #598 merged with the owner's admin bypass (D0) as `547ff0b7`; `main` merged into this branch (`ed67e92e`).
- 2026-12-13: integrated the first agent pushes (merge `ce647c51`):
  - Codex `ed0ac893`, `e7414f9a`, `640ae558`, `fd884596` (CX1-1 to CX1-3 and the Wave 1 report).
  - Devin `8f680887` (DV1-1).
  - All in lane. No dependency, lockfile or migration changes; no model names. Devin's change deletes exactly the two level-keyed rules DV1-1 names and keeps the profile-fact rule.
  - Checked locally: responsible-ai-svc 111 of 111 tests, ai-svc `test_generate_support_profiles_rai.py` 6 of 6.
- 2026-12-13: integrated Antigravity `00ad7d58`, `054f281e`, `58e5c9f9`, `fb56bd69`, `2b200afd`. All in lane; the message-catalogue edits change two existing keys of AG's own item. The classifier change makes an in-app stuck timeout a final product failure (stricter); the single infrastructure retry is unchanged. Checked locally: mobile run-maestro-flows, lesson-walk-sim and e2e-plan 115 of 115; StageScene ink 2 of 2; LearnerSurfaces ink mapping 1 of 1; CanvasInk 16 of 16. The native ScratchPadCanvasNative jest test needs the Expo preset, not installed here; CI runs it.
- 2026-12-13: L1-2 (`6d477bb8`) and L1-1 (`bf4e4730`) closed. `ci.yml` verify-static now also runs the lesson-request filter tests (`701d8847`), which `check-script-tests-run` had flagged as unrun. All 1508 `scripts/ci` tests: 1504 pass, 0 fail, 4 skipped.
- 2026-12-13: commit trailers. Eight lead commits (`2c88f644` to `2246351a`) carry a co-author trailer naming a model, against shared rule 12. They are on the remote and are not rewritten. From `6d477bb8` on, the lead's trailer is `Co-Authored-By: Claude Code`. The Wave 1 PR description will name the affected commits so the owner can choose a squash merge.

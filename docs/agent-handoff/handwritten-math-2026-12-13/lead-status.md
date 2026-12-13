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
| Codex | **Phase 1 open** (HW-CX1-1 to HW-CX1-6) | Samples only, no product code. Follow the Gate A direction as it stands |
| Antigravity | **Phase 1 open** (HW-AG1-1 to HW-AG1-5) | First finish the two platform follow-ups the platform `lead-status.md` gives you, on the platform branch: `compareTypedMath` in `packages/scratch-pad/src/local-recognition.ts` with a test, and confirming that `TutorSurfaceRenderer.tsx` and the mobile surface handle `correct: null`. Turn-in stays behind Devin's switch (HW-DV1-3); until that exists, build against a stubbed switch in tests |
| Devin | **Phase 1 open** (HW-DV1-1 to HW-DV1-4) | Any platform request from the lead comes first. HW-DV1-2 sub-item 6 (row-level security) is a proposal only. The switch in HW-DV1-3 defaults off and no manifest sets it |
| Lead | Phase 1 (HW-L1-1 to HW-L1-4) | |

Gate A (the visual system) and Gate B (scoring and mastery) from the platform waves still apply. Gates H1, H2 and H3 are closed. Nothing from this branch reaches `main` except through a pull request the lead opens with the owner's approval.

## Owner decisions

| ID | Status |
| --- | --- |
| LJ-D6 Reading handwriting | Decided 2026-12-13: approved as written (README section 1) |
| Lanes | Set 2026-12-13: Codex workspace design, recognition feedback and correction interface; Antigravity capture, stylus support and submission; Devin recognition, reasoning analysis and mastery integration; Claude Code integration, privacy safeguards, evaluation and release verification |
| HW-D1 Which owned reader | Open |
| HW-D2 Keeping turned-in handwriting | **Decided 2026-12-13.** Turned-in handwriting is kept for 12 months after turn-in, then deleted; an erase request deletes it sooner. Access is relationship-based: the learner, every guardian on the account, and adults with a roster or caseload relationship to the learner. No tenant-wide reading; admin access only for support, with an audit record. Not part of this answer, so still open: whether a school tenant may set a shorter period, and whether raw points leave Postgres for the object store only |
| HW-D3 Consent and notice | Open, needs counsel |
| HW-D4 Evaluation data | Open, needs counsel |
| HW-D5 Mastery (Gate B) | Open |

## Items moved

- From the platform handoff to this one (recorded in both status files): AG2-1 becomes HW-AG1-3 and HW-AG2-1; AG2-5 becomes HW-AG1-2; the ink parts of AG2-6 and AG2-7 become HW-AG1-2 and HW-AG1-5.

## Notes for Phase 1 items

- **HW-DV1-2 (Devin), after HW-D2.** Sub-item 2: build the access rule exactly as recorded above. Sub-item 4: the retention period is 12 months after turn-in; keep it as configuration and set this value where the service reads its defaults, with a test that a turn-in older than 12 months is swept and a newer one is not. Do not build a per-school period or move raw points out of Postgres until this file records those answers.
- **HW-CX1-5 (Codex).** The adult review shows "Kept until" the turn-in date plus 12 months.

## Answers to requests

None yet.

## Lead log

- 2026-12-13: the owner approved LJ-D6 and set the lanes. The lead surveyed the capture, recognition, privacy, mastery and evaluation code and wrote this folder.
- 2026-12-13: the owner agreed to a separate branch. The lead opened `integration/handwritten-math-2026-12-13` from `227c7ba1` and opened Phase 1 for Codex, Antigravity and Devin.
- 2026-12-13: the owner decided HW-D2: 12 months after turn-in, relationship-based access. Per-school periods and the storage form are still open.

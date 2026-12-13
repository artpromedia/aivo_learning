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
| Finding line numbers | Still cite `main` at `8771b9f1`. The integration branch also carries PR #598 (the family-svc reap fix `dcebc06f`, the Maestro flow fixes, the host-routing fixes, the hosted window moved to 2026-12-27), so some files differ from `8771b9f1`. Follow the code (rule 8). |

PR #598 had not merged when this branch was created. It is the same content the brief names as the fallback base. When PR #598 merges, the lead merges `main` into this branch; nobody rebases it.

Pushes here start no workflow: of 88 workflows, 21 have a `push` trigger and every one is limited to `main`, `release/*` or `v*` tags (checked 2026-12-13 by parsing each file's `on.push`). No workflow has a `create` or `delete` trigger.

## Items cancelled or reassigned

None.

## Notes for Wave 1 items

- **DV1-6 (Devin).** The lead's staging log evidence for requests `lsp-03d2545861c2` and `lsp-2676ce4568f3` will be in `evidence/staging-preflight-2026-12-13.md`. Until then, three facts from the job logs:
  - Run 1633 (PR #599, same SHA `5e2b44de`) passed the same served-lesson gate at 04:02 UTC: 2 stored lessons ready after 1 s, content `generated`, but "probe session NOT abandoned". The probe abandons through `/api/bff/learning/api/learning/lesson-shell/:id/abandon`, and the BFF allowlist has no abandon entry (lead item L1-3).
  - Runs 1634 (04:06) and 1632 (04:07) then started with 0 stored lessons. One became ready after 320 s and 193 s respectively, and the prepare still refused it as "made for another key" before fresh generation failed (`schema_invalid` at `step:s5.activity.content`; `ai_unreachable`).
  - `services/learning-svc/src/routes/lesson-shell.ts` (about line 5462) says the hub fills only a learner with no stored rows at all, and a refusal schedules a refill keyed exactly as its claim. The hub-triggered fill and the prepare's claim key are the first pair to compare.
- **Antigravity AG1-3 and lead L1-1** share the journal fields for the failing attempt's log. Antigravity writes the runner side; the lead changes `.github/workflows/mobile-e2e.yml`.
- **Requests for the lead** go in your wave report. The lead answers each one here.

## Owner decisions

The full text is in `DECISIONS.md`. Dates are when the owner answered.

| ID | Status |
| --- | --- |
| D0 Release before 2026-12-16 | Asked 2026-12-13; open |
| D1 Visual system | Direction given 2026-12-12 (clean, Aivo violet); variants at Gate A |
| D2 Serving model for 2027 | Open |
| D3 AAC symbol licence | Open |
| D4 Crisis resources | Open |
| D5 Mobile E2E fixture isolation | Open |
| D6 Phone lesson layout | Open, at Gate A |
| D7 V2 backend extensions (Gate B) | Open, after DV2-7 |
| D8 Branch and PR clean-up | Open |
| D9 Web-only promotions while mobile evidence is red | Asked 2026-12-13; open |

## Lead log

- 2026-12-13: integration branch opened at `3718045a`; Wave 1 open.
- 2026-12-13: Diagnose — Identity Auth extended with learning-svc, ai-svc and a lesson-request trace (allowlisted fields only), to pull staging logs for the two refused gate requests.

# AIVO backend red-team package (29 Oct 2026) — frontend D01–D06

Base: `main` @ `aae80ede113e3b68f5d6745e60b23bdcbab154b9`. Earlier integrated branch: `devin/1793337062-backend-redteam-integrated`. **Current integration branch: `devin/1793364438-redteam-frontend-integration`** — all six frontend streams (D01 `9406d7870`, D02 scoring `3502d6446`, D02 availability `0ab2e4388`, D03 `257e173b0`, D04 `24bc4b272`, D05 `773640ed4`) plus backend source `claude/fervent-thompson-90mq4f` @ `216a0fd08`.

Frontend-only implementation. The frontend diff makes no `services/**`, `packages/db/**`, `infra/**`, workflow, lockfile or backend-contract changes. **Backend implementation prompt: [CLAUDE-CODE-HANDOFF.md](CLAUDE-CODE-HANDOFF.md)** (exact REAL vs PROPOSED vs OPEN contracts, priority order, acceptance tests). Per-stream wire contracts: [contracts/](contracts/).

**Full D06 staging/native qualification remains blocked/not-run.** A runnable real-service probe suite now exists (`e2e/tests/redteam/`), but it has not been run against any candidate (11/11 skipped as blocked on this branch). The older bounded local admin browser smoke applies only to frontend `fd147e31c`; the flows integrated here were not browser-tested. See [D06](D06.md).

## Status on the integration branch (honest three-way split)

"Frontend implemented" = live-wired into the existing app routes/engine with strict runtime validation and focused component/unit tests (stubbed transport). "Backend" = state in backend **source** on `216a0fd08`. "Real-service" = verified against a running candidate through the UI.

| Flow | Frontend implemented | Backend | Real-service |
| --- | --- | --- | --- |
| D01 representation requests/apply + adult explanation (web + native) | yes, fail-closed unavailable | **absent** (PROPOSED `representation.v1`, handoff P4) | unverified |
| D02 tutor availability on hub/entry/Start (web + native) | yes | **real** `GET /api/tutors/:tutorKey/availability`; fail-open bugs reported (handoff R1/P1) | unverified |
| D02 pinned surface scoring receipts, recovery, adult confirmation (web + native) | yes | **real** submit/recovery/confirmation (0361/0362); **pins not projected into lesson steps** (handoff R3/P2), so the lesson path is unreachable live | unverified (parent ran local SQL-backed backend tests only) |
| D03 lifecycle outbox, district engagement report, summaries | yes | engagement report **real**; lifecycle events + cohort outcomes **absent** (PROPOSED, handoff P3/P7) | unverified |
| D04 operator lifecycle v1 (platform-admin) | yes; legacy B07 mode works | v1 **absent** (PROPOSED, handoff P5); B07 basic routes real | unverified (older `fd147e31c` smoke covered B07 only) |
| D05 privacy/consent/content workflow/release evidence | yes | compliance `evidenceState` + tutor certification/coverage **real**; privacy lists, consent state, content workflow/writes **absent** (handoff P6) | unverified |
| D06 end-to-end | probe suite + pending matrix | — | **not run** |

## Coverage summary

| Stream                                       | Findings               | Implemented (frontend)                                                                                                                                                                                                                                                                                                                                                                                            | Blocked (owner)                                                                                                                                                                                                                                                                                        | Handoff                                            |
| -------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| D01 profile-based teaching                   | BR03, BR04             | "My plan today" chip (web + native) from the tutor-svc learner plan view; distinct loading/none/ready/updated/unavailable/offline; interest pause/stop/undo confirmed only by family-svc's re-ranked list; "applies to new lessons" wording                                                                                                                                                                       | B03 learner-safe `plannedAdaptations` + typed interest delivery status; representation-request API, representation payload + receipt, mid-session swap; adult plan read by lesson-run id; typed plan refusals. B01 canonical interest inputs into objective planning and mid-session refresh semantics | [d01-profile-teaching.md](d01-profile-teaching.md) |
| D02 honest tutor discovery / response states | BR01, BR02, BR05, BR06 | Domain capability notes, server-derived evidence line (never "mastered"), pending/unconfirmed submit states (web + native); Spark observation/inference; Pixel run states + output cap; Chrono missing sources; Echo typed alternative; scratch-pad recognition confirmation                                                                                                                                      | B04 effective availability (tutor × objective × grade × language × method × provider × pause); B02 reviewed objective coverage; B05 server-owned recognition/rubric evidence, support-use ledger and artifact re-scoring after confirmation; alternate-modality acknowledgement                        | [d02.md](d02.md)                                   |
| D03 engagement / reliable resume             | BR10                   | Break transitions confirmed only on live `accepted:true` (queued/failed distinct); return point; voluntary/non-shaming copy; save-and-return confirmed/uncertain/refused; active-time, neutral breaks, rewards only when returned; parent "What happened"                                                                                                                                                         | B10 background/visibility events, cohort return/abandonment metrics, theme-fatigue/stop signal, next-review date + attempted-step count, return step on break ack                                                                                                                                      | [d03.md](d03.md)                                   |
| D04 admin access / operator workflows        | BR07, BR08             | Dedicated structured assignable-role read from B07; eight provisionable roles, privileged PLATFORM_ADMIN explained separately; directory `manageable` and self guards; account-save vs email queued/failed/unknown; no displayed temporary password; suspend/reactivate/reset with reason + step-up; uncertain-create recovery; denied/signed-out states; support assign/resolve/close/reopen, uncertain comments | B07 pagination/search, token-invitation lifecycle, idempotency + receipt, expected-version, role change, session revocation, last-admin lifecycle. B06 deployed nine-role positive/denial evidence still not-run                                                                                       | [d04-admin-access.md](d04-admin-access.md)         |
| D05 honest operator evidence                 | BR09, BR11, BR12, BR02 | Compliance observed/configured/stale/unknown (never verified); release inputs unavailable; scoped DSAR not full; privacy-job inspector; content validation distinct from publication; scoped support-session/consent-basis facts; independent billing-policy approvals; permission-scoped model/source-rights links without blanket qualification                                                                 | Operator-scoped current-consent/revocation reads; approved provider policy and Legal media/model rights decision; B08 verification/control predicates, CMS invalidation receipts, full DSAR and erasure reconciliation; B00/B09 candidate-bound evidence                                               | [d05.md](d05.md)                                   |
| D06 end-to-end evidence                      | all                    | Integration of D01–D05, reserved-file wiring, combined checks, journey matrix                                                                                                                                                                                                                                                                                                                                     | Every real-service journey blocked/not-run: no B09 / final backend staging candidate                                                                                                                                                                                                                   | [D06.md](D06.md)                                   |

## Exact backend requests (for the backend owner)

Superseded by [CLAUDE-CODE-HANDOFF.md](CLAUDE-CODE-HANDOFF.md), which reconciles every earlier B01–B10 request with the latest backend source (certification/coverage reads, idempotent surface submit/recovery and adult confirmation are now real) and lists only what remains, in priority order.

## Automated checks on the integrated branch (not journey evidence)

Node 24, on `devin/1793364438-redteam-frontend-integration` after the final D03 merge (`257e173b0`; sign-out conflict resolved by keeping both the availability-cache clear and the awaited lesson-store purge). All passed:

- web: `tsc --noEmit`; `pnpm run lint` (incl. no-fabricated-success); Vitest `src/components/learner src/lib src/components/parent src/components/admin src/i18n` + `bff-allowlist.test.ts` — 398 files / 4150 tests (incl. `src/components/auth`)
- platform-admin: lint, typecheck (app + tests), Vitest 106 files / 954 tests
- mobile: typecheck; `test:components` 120 suites / 874 tests
- repo: `scripts/i18n-audit.mjs` 0 findings (matrix regenerated); `check-i18n-call-sites.mjs` 0 defects; `extract-bff-calls.mjs --check` ok (web 680 call sites, admin 205); `generate-journey-inventory.mjs --write` then check 0 findings (journey inventory + route-control contract regenerated); `check-route-audit.mjs` 0; `check-ux-parity.mjs` pass; `check-public-claims.mjs` 0 findings; e2e typecheck ok; `git diff --check` clean
- D06 probes: `npm run test:redteam-d06` without env — 11 skipped as blocked (no candidate), 0 passed

Integration fixes found by the combined run (each stream had run only its own suites): web/native lesson-shell test doubles lacked the D03 `engagement` view; the native offline mock lacked `currentDurableAccount`; two attempt-sync tests selected the new engagement status line; the D03 completion-note test still expected the superseded "active time" copy; the fallback-surface test counted the scoring review's own status region; an `operatorLifecycle.actions.${action}` label resolved against the legacy B07 action union (missing `reset` key). These are test/label fixes; product behaviour is unchanged. Unit/component tests use stubbed transport and are not real-service evidence; no browser, device or deployed-service testing was performed on this branch.

## Pack learning acceptance matrix (worklist — NOT evidence)

Every item below is open. None has been verified against real services.

- [ ] New learner: placement → subject → explanation → guided → independent → transfer → saved summary → next session/retrieval
- [ ] Grade-7 learner, grade-5 science delivery, nature preference
- [ ] Same objective with plain/alternate representation after rejecting nature
- [ ] Non-speaking/AAC and required-support path without spoken-answer dependency
- [ ] Speech consent / mic denial / ASR uncertainty / TTS outage with permitted alternatives
- [ ] Repeated difficulty → another explanation/scaffold/break → resume with server-confirmed effects
- [ ] Interrupted submission, background/restart, offline retry, cross-device resume, profile/consent change, content withdrawal
- [ ] Each enabled tutor's real domain surface and grade/objective scope
- [ ] Operator onboarding/lifecycle for each permitted seat; every role's positive task and denials (nine roles)
- [ ] Customer Care case closure without impersonation
- [ ] Security/Finance compliance reads with fresh evidence
- [ ] Content gap → review/publish → learner runtime → correction/quarantine
- [ ] Scoped privacy work with blocked full completion
- [ ] Job/provider/step-up failure, retry and uncertain-success recovery

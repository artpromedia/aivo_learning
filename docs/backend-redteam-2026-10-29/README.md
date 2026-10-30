# AIVO backend red-team package (29 Oct 2026) — frontend D01–D06

Base: `main` @ `aae80ede113e3b68f5d6745e60b23bdcbab154b9`. Integrated branch: `devin/1793337062-backend-redteam-integrated`.

Frontend-only implementation, stacked on Claude's backend handoff `claude/fervent-thompson-90mq4f` @ `b407dc0c5`. The frontend diff against that branch makes no `services/**`, `packages/db/**`, `infra/**`, workflow or backend-contract changes. See the backend owner's [B00 integration handoff](../release/2026-10-30-b00-integration-base.md). Remaining companion contract names (B00–B10) are requirements, not invented APIs; where one is missing the UI shows an honest unavailable state.

**No real-service, staging, browser or native-device evidence exists for this package.** See [D06](D06.md).

## Coverage summary

| Stream | Findings | Implemented (frontend) | Blocked (owner) | Handoff |
| --- | --- | --- | --- | --- |
| D01 profile-based teaching | BR03, BR04 | "My plan today" chip (web + native) from the tutor-svc learner plan view; distinct loading/none/ready/updated/unavailable/offline; interest pause/stop/undo confirmed only by family-svc's re-ranked list; "applies to new lessons" wording | B03 learner-safe `plannedAdaptations` + typed interest delivery status; representation-request API, representation payload + receipt, mid-session swap; adult plan read by lesson-run id; typed plan refusals. B01 canonical interest inputs into objective planning and mid-session refresh semantics | [d01-profile-teaching.md](d01-profile-teaching.md) |
| D02 honest tutor discovery / response states | BR01, BR02, BR05, BR06 | Domain capability notes, server-derived evidence line (never "mastered"), pending/unconfirmed submit states (web + native); Spark observation/inference; Pixel run states + output cap; Chrono missing sources; Echo typed alternative; scratch-pad recognition confirmation | B04 effective availability (tutor × objective × grade × language × method × provider × pause); B02 reviewed objective coverage; B05 server-owned recognition/rubric evidence, support-use ledger and artifact re-scoring after confirmation; alternate-modality acknowledgement | [d02.md](d02.md) |
| D03 engagement / reliable resume | BR10 | Break transitions confirmed only on live `accepted:true` (queued/failed distinct); return point; voluntary/non-shaming copy; save-and-return confirmed/uncertain/refused; active-time, neutral breaks, rewards only when returned; parent "What happened" | B10 background/visibility events, cohort return/abandonment metrics, theme-fatigue/stop signal, next-review date + attempted-step count, return step on break ack | [d03.md](d03.md) |
| D04 admin access / operator workflows | BR07, BR08 | Dedicated structured assignable-role read from B07; eight provisionable roles, privileged PLATFORM_ADMIN explained separately; directory `manageable` and self guards; account-save vs email queued/failed/unknown; no displayed temporary password; suspend/reactivate/reset with reason + step-up; uncertain-create recovery; denied/signed-out states; support assign/resolve/close/reopen, uncertain comments | B07 pagination/search, token-invitation lifecycle, idempotency + receipt, expected-version, role change, session revocation, last-admin lifecycle. B06 deployed nine-role positive/denial evidence still not-run | [d04-admin-access.md](d04-admin-access.md) |
| D05 honest operator evidence | BR09, BR11, BR12, BR02 | Compliance observed/configured/stale/unknown (never verified); release inputs unavailable; scoped DSAR not full; privacy-job inspector; content validation distinct from publication; scoped support-session/consent-basis facts; independent billing-policy approvals; permission-scoped model/source-rights links without blanket qualification | Operator-scoped current-consent/revocation reads; approved provider policy and Legal media/model rights decision; B08 verification/control predicates, CMS invalidation receipts, full DSAR and erasure reconciliation; B00/B09 candidate-bound evidence | [d05.md](d05.md) |
| D06 end-to-end evidence | all | Integration of D01–D05, reserved-file wiring, combined checks, journey matrix | Every real-service journey blocked/not-run: no B09 / final backend staging candidate | [D06.md](D06.md) |

## Exact backend requests (for the backend owner)

- **B01**: the backend now re-reads stored stop/pause/sensory constraints across legacy planning paths. Still needed: canonical interest inputs into the objective-plan caller, per-field source/version/staleness, theme-delivery/age-band/fatigue inputs and mid-session refresh semantics; typed refusals on the learner plan read (`profile_withdrawn`, `content_unavailable`, `generation_timeout`, `quota`).
- **B02**: reviewed objective-coverage read (tutor × grade × objective) for the learner hub and content console; CMS author/review task contract; publish proxied through admin with reviewer ≠ publisher; CMS publish → runtime serving version → withdrawal/quarantine linkage.
- **B03**: learner plan view fields `plannedAdaptations[].{kind,reason}` and interest delivery status (`requested|selected|delivered|rejected|unavailable`); representation-request API (nature / plain / another example) with per-step availability; representation payload (visual, narration, alt description, response activity, revision id) with delivered/failed receipt; engine-applied mid-session swap; adult plan read by lesson-run id with `adultExplanation`, adaptations and freshness.
- **B04**: effective-availability contract distinguishing `unsupported_response_method`, `provider_unavailable`, `paused_by_operator`, with objective/grade scope; alternate-modality acknowledgement field.
- **B05**: the backend now returns non-certifying, non-penalizing `verdict: needs_confirmation` with `correct: null` for uncertain ink and refuses that receipt as observation evidence. The served-surface scoring route is not currently called by either learner client; it must not be counted as end-to-end protection. Scratch-pad captures no longer invent correctness or help signals. Still needed: canonical surface/receipt integration, server-owned recognition/rubric authority, support-use ledger, confirmation artifact re-scoring and downstream reward/recommendation propagation.
- **B06**: canonical support/compliance permission guards are implemented on the backend handoff, including CUSTOMER_CARE support and SECURITY/FINANCE compliance. Deployed positive/denial evidence remains not-run.
- **B07**: the backend now exposes all nine role policies through `GET /api/admin/staff/assignable-roles`, the full directory, `email_queued` / `email_failed` dispatch states, atomic account/audit and a self-deactivation guard. Still needed: pagination/search/filter; token invitation state/lifecycle; `Idempotency-Key` + receipt for staff create; expected-version on lifecycle routes; role-change endpoint; suspension/session revocation; invitation resend/revoke/expiry; privileged-seat/last-admin lifecycle.
- **B08**: candidate-bound compliance verification receipts; privacy job list, creation, approved-policy lifecycle and block reason on job GET; full-DSAR ownership/dispositions; correction/decision evidence.
- **B09 / B00**: stage/candidate evidence read contract (certification, reviewed coverage, device/browser evidence, external decisions) and the agreed staging candidate needed for D06.
- **B10**: client event types for app background/foreground/visibility; cohort return/abandonment/intervention-outcome metrics API; theme-fatigue / stop-pause signal in the session wire; `SessionSummary` next-review date and attempted-step count; return step in the `break_started` acknowledgement.

## Automated checks on the integrated branch (not journey evidence)

Node 24. All passed:

- web: `tsc --noEmit`; `pnpm run lint` (incl. no-fabricated-success); Vitest `src/components/learner src/lib src/components/parent src/i18n` + `bff-allowlist.test.ts` — 354 files / 3556 tests (i18n coverage included)
- platform-admin: lint, typecheck (app + tests), Vitest 96 files / 808 tests
- mobile: typecheck; `test:components` 114 suites / 799 tests; `npm test` 1323 tests
- repo: `scripts/i18n-audit.mjs` 0 findings; `extract-bff-calls.mjs --check` ok (web + admin); `generate-journey-inventory.mjs` 0 findings; `check-route-audit.mjs` 0; `check-ux-parity.mjs` pass; `check-public-claims.mjs` 0 findings; e2e typecheck ok; `git diff --check` clean

No browser, dev-server, staging or device run was performed.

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

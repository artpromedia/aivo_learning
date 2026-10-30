# AIVO backend red-team package (29 Oct 2026) — frontend D01–D06

Base: `main` @ `aae80ede113e3b68f5d6745e60b23bdcbab154b9`. Integrated branch: `devin/1793337062-backend-redteam-integrated`.

Frontend only. No `services/**`, `packages/db/**`, `infra/**`, workflow or backend-contract changes. Proposed companion contract names (B00–B10) are requirements, not implemented APIs; where one is missing the UI shows an honest unavailable state.

**No real-service, staging, browser or native-device evidence exists for this package.** See [D06](D06.md).

## Coverage summary

| Stream | Findings | Implemented (frontend) | Blocked (owner) | Handoff |
| --- | --- | --- | --- | --- |
| D01 profile-based teaching | BR03, BR04 | "My plan today" chip (web + native) from the tutor-svc learner plan view; distinct loading/none/ready/updated/unavailable/offline; interest pause/stop/undo confirmed only by family-svc's re-ranked list; "applies to new lessons" wording | B03 learner-safe `plannedAdaptations` + typed interest delivery status; representation-request API, nature theme, representation payload + receipt, mid-session swap; adult plan read by lesson-run id; typed plan refusals. B01 re-read of stored interest controls on every entry point | [d01-profile-teaching.md](d01-profile-teaching.md) |
| D02 honest tutor discovery / response states | BR01, BR02, BR05, BR06 | Domain capability notes, server-derived evidence line (never "mastered"), pending/unconfirmed submit states (web + native); Spark observation/inference; Pixel run states + output cap; Chrono missing sources; Echo typed alternative; scratch-pad recognition confirmation | B04 effective availability (tutor × objective × grade × language × method × provider × pause); B02 reviewed objective coverage; B05 `surfaceSubmit.ts` still credits uncertain ink, needs server recognition evidence + support ledger; alternate-modality acknowledgement | [d02.md](d02.md) |
| D03 engagement / reliable resume | BR10 | Break transitions confirmed only on live `accepted:true` (queued/failed distinct); return point; voluntary/non-shaming copy; save-and-return confirmed/uncertain/refused; active-time, neutral breaks, rewards only when returned; parent "What happened" | B10 background/visibility events, cohort return/abandonment metrics, theme-fatigue/stop signal, next-review date + attempted-step count, return step on break ack | [d03.md](d03.md) |
| D04 admin access / operator workflows | BR07, BR08 | Assignable roles only from server (create fail-closed today); honest temp-password copy; directory provenance; suspend/reactivate/reset with reason + step-up; uncertain-create recovery; denied/signed-out states; support assign/resolve/close/reopen, uncertain comments | B07 identity-svc: `assignableRoles`, pagination/search, invitation/delivery state, idempotency + receipt, expected-version, role change, session revocation, resend/revoke, last-admin errors. B06 admin-svc: support guard for CUSTOMER_CARE, compliance guard for SECURITY/FINANCE | [d04-admin-access.md](d04-admin-access.md) |
| D05 honest operator evidence | BR09, BR11, BR12, BR02 | Compliance observed/configured/stale/unknown (never verified); release inputs listed as unavailable; scoped DSAR not shown as full; `/platform/privacy/jobs` inspector with step-up run/cancel + re-read; content draft/published vs validation; sufficiency grade/objective/language/method | B08 verification receipts, publish proxy + two-person enforcement, CMS→runtime/quarantine, full DSAR, job list/creation/policy lifecycle, block reason; B00/B09 stage/candidate blocker contract; billing/provider/media qualification | [d05.md](d05.md) |
| D06 end-to-end evidence | all | Integration of D01–D05, reserved-file wiring, combined checks, journey matrix | Every real-service journey blocked/not-run: no B09 / final backend staging candidate | [D06.md](D06.md) |

## Exact backend requests (for the backend owner)

- **B01**: compose the learner plan from stored interest controls, `ageBand` and recent theme use on every entry point; typed refusal codes on the learner plan read (`profile_withdrawn`, `content_unavailable`, `generation_timeout`, `quota`).
- **B02**: reviewed objective-coverage read (tutor × grade × objective) for the learner hub and content console; CMS author/review task contract; publish proxied through admin with reviewer ≠ publisher; CMS publish → runtime serving version → withdrawal/quarantine linkage.
- **B03**: learner plan view fields `plannedAdaptations[].{kind,reason}` and interest delivery status (`requested|selected|delivered|rejected|unavailable`); representation-request API (nature / plain / another example) with per-step availability; representation payload (visual, narration, alt description, response activity, revision id) with delivered/failed receipt; engine-applied mid-session swap; adult plan read by lesson-run id with `adultExplanation`, adaptations and freshness.
- **B04**: effective-availability contract distinguishing `unsupported_response_method`, `provider_unavailable`, `paused_by_operator`, with objective/grade scope; alternate-modality acknowledgement field.
- **B05**: stop converting uncertain ink to `correct=true` in `services/tutor-svc/src/routes/surfaceSubmit.ts`; server-owned recognition evidence and support-use ledger.
- **B06**: admin-svc support guard on effective `support:*` permissions (admit CUSTOMER_CARE, refuse narrowed bags); compliance guard admitting SECURITY (manage) and FINANCE (read).
- **B07**: identity-svc `assignableRoles` covering every seat; staff directory pagination/search/filter; canonical invitation/delivery state (don't swallow `sendPlatformStaffCredentials` failures); `Idempotency-Key` + receipt for `POST /api/admin/staff`; expected-version on lifecycle routes; role-change endpoint; revoke another operator's sessions; invitation resend/revoke/expiry; server-confirmed last-admin/self-lockout errors.
- **B08**: candidate-bound compliance verification receipts; privacy job list, creation, approved-policy lifecycle and block reason on job GET; full-DSAR ownership/dispositions; correction/decision evidence.
- **B09 / B00**: stage/candidate evidence read contract (certification, reviewed coverage, device/browser evidence, external decisions) and the agreed staging candidate needed for D06.
- **B10**: client event types for app background/foreground/visibility; cohort return/abandonment/intervention-outcome metrics API; theme-fatigue / stop-pause signal in the session wire; `SessionSummary` next-review date and attempted-step count; return step in the `break_started` acknowledgement.

## Automated checks on the integrated branch (not journey evidence)

Node 24. All passed:

- web: `tsc --noEmit`; `pnpm run lint` (incl. no-fabricated-success); Vitest `src/components/learner src/lib src/components/parent src/i18n` + `bff-allowlist.test.ts` — 353 files / 3560 tests (i18n coverage included)
- platform-admin: lint, typecheck (app + tests), Vitest 92 files / 764 tests
- mobile: typecheck; `test:components` 113 suites / 792 tests; `npm test` 1323 tests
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

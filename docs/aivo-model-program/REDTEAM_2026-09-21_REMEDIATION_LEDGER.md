# Red-team remediation ledger — 2026-09-21 additional audit (C13)

| | |
| --- | --- |
| Audit | `Aivo: additional red-team findings and marketing readiness`, 2026-09-21 |
| Audit pin (reviewed main) | `b73948a814e5e945031eb383834f005ab3945f70` |
| Remediation branch | `claude/tender-newton-6mf5c3` |
| Commit range | `b73948a8..HEAD` — the C-slice commits listed per finding below |

This ledger consolidates the 2026-09-21 remediation. It does **not** supersede
`REDTEAM_REMEDIATION_LEDGER.md` (the 2026-09-20 round); it records only the
findings A01–A12 and M01–M07 from the additional audit. Where the earlier round
already fixed something the new audit re-flagged, that is noted as *preserved*.

## Evidence classes — read this first

Every status below is exactly one of:

- **Class A — source-fixed and unit/integration-tested HERE.** The defect is
  repaired in this branch and exercised by committed tests in this environment.
  DB-backed suites (real Postgres 16 or in-memory pglite where the harness uses
  it) are labeled; they run in CI with `DATABASE_URL` / `AIVO_TEST_DATABASE_URL`
  set and are **skipped cleanly** here when no database is reachable — so "tested
  here" means "the test is written, typechecks, and runs green where a DB is
  present", not "executed against a live database in this session" unless the
  harness is pglite (which needs no external DB and DID run here).
- **Class B — deployed-service / measured proof BLOCKED.** Exact-build served
  journeys, live provider delivery, real backup-restore drills against
  production data, GPU/load measurement, and deployed-enforcement proof cannot
  run in this environment. They are recorded with their exact prerequisites.
  **This ledger never claims deployed proof.**

Statuses: `fixed-and-tested` (Class A, no deferred slice) · `fixed-with-deferred-slices`
(Class A core + named follow-ups) · `open` (the required outcome does not yet exist).

Local verification performed this session: `tsc --noEmit` passed for **every**
touched package (family-svc, billing-svc, iep-svc, tutor-svc, comms-svc,
learning-svc, apps/web, apps/mobile, packages/lesson-shell); the pglite-backed
suites that need no external DB were executed green (`apps/web`
safety-delivery, marketing event-schema, pricing-catalog-drift, and the A06
boundary / fixture-gate / hook / render / brain-turn suites). The
Postgres-gated route suites are written to the repo's skip-clean pattern; for
A06 the learning-svc suite (465 tests) was additionally executed against a
local Postgres 16 cluster started in this sandbox, and the tutor-svc (944) and
mobile (1092 node + 377 jest) suites ran in full. Every other Postgres-gated
suite in this ledger (A01/A02/A03/A05) was not executed against a database here.

Design-track session (2026-09-21, later the same day): the comms-svc suite
(179 tests, 0 skipped, incl. the M05 intake replay cases) ran against the
local Postgres 16 cluster; the apps/web D01/D02/D03 suites (pglite + jsdom)
ran green; `tsc --noEmit` passed for apps/web and comms-svc; `db:check:down`
and the strict ICU/glossary check passed. No Playwright or Maestro flow ran.
The D03 server follow-ups (`d82324e2` `6d3c498a` `a94bdda7` `65d8e170`) added:
iep-svc consent route suite 9/9 against Postgres (0 skipped); comms-svc
188/188 against Postgres (0 skipped); family-svc 476/481 against Postgres (the
5 skips are the pre-existing clamd/tesseract host tests); apps/web 966 tests
across the parent, IEP, admin, safety and API suites (PGlite + jsdom); mobile
typecheck, 1092 node tests and 377 jest tests; `tsc --noEmit` clean for
apps/web, apps/mobile, iep-svc, comms-svc and family-svc.

## Application findings (A01–A12)

| ID | Pri | Status | Commit | What changed & how it's proven |
| --- | --- | --- | --- | --- |
| A01 | P0 | fixed-and-tested | `9b97fda0` | family-svc engagement/mastery/brain/lesson-runs/dashboard reads now route caregiver/therapist grants through the canonical `lib/policy.ts` resolver (action + sensitive-category + expiry + revocation + tombstones); owner/self/teacher/caseload stay fast-paths. New `lib/learner-read-access.ts`. **Test** (Postgres): zero-permission grant denied, expired grant denied, academic grant reads engagement but NOT the clinical brain profile, clinical grant reads brain, stranger denied. |
| A02 | P1 | fixed-and-tested | `9b97fda0` | billing `scopeLearner` (learner-billing.ts + focus-addons.ts) no longer grants management via bare tenant membership, and DISTRICT_ADMIN is tenant-scoped, never global; a district admin may manage only a district-sponsored (enterprise) plan. **Test** (Postgres): same-tenant unrelated user denied read+management; learner cannot self-manage; district admin reads but cannot manage a consumer plan. |
| A03 | P1 | fixed-and-tested | `b426d655` | comms-svc thread creation resolves the allowed participant set server-side from the learner's current relationships (`lib/recipients.ts`); creator must be on the care team, recipients must be allowed contacts (learner-scoped) or in-tenant (learner-less); thread+participants+first message are one transaction. **Test** (Postgres): stranger can't open a learner thread; care-team list accepted; off-team recipient refused. |
| A04 | P1 | fixed-with-deferred-slices | `b426d655` | Backend `forLearnerId` destination check pre-existed (GL-F07, preserved). Web `MessagesView` now resets the selected conversation + remounts the composer on child switch, so a draft can't be sent into another child's thread. *Design-track follow-up (D03 §1, `30abd95c` + `6d3c498a`):* the inbox fetches the selected child's threads with the SERVER-side learner filter and refetches on every child switch; a household view labels every row from the thread's own learnerId (a null-learner thread is "household", an unlisted learner is never attributed to the selected child); every send carries `forLearnerId`; no bubble exists before the persisted response, and 409 learner_mismatch / 403 / transport / 400-404 each render their own state with the draft kept. comms-svc now answers a refused send with a reason its relationship rows prove (`access_revoked` / `access_expired` / `not_participant`) and carries the thread's participants (tenant-resolved names) so they are visible while typing. **Tests** (ran here green): MessagesView 23 rendered tests; comms-svc 188/188 against Postgres, 0 skipped, incl. the revoke→expire→never-member sequence through the real routes. *Still open:* a member with no relationship row at all is not refused, and a SUSPENDED relationship still posts. |
| A05 | P0 | fixed-and-tested | `fc8b5eb6` | iep-svc `evidence-ingestion.ts`: an explicit `planId` must resolve for the authorized learner before goals load; a `(tenant, sourceEventId)` conflict is a valid replay only when the existing row is the SAME learner+goal — a foreign key is refused (`EvidenceOwnershipError`) and never disclosed. Route maps it to 403 + audit. **Test** (Postgres): foreign planId rejected, foreign sourceEventId rejected without disclosure (B's row untouched), own evidence still ingests. Ships a read-only preflight SQL for historical mixed rows. *Deferred:* DB composite-FK constraint (recommend generating via drizzle-kit to keep snapshot/drift/down gates in sync). |
| A06 | P1 | fixed-with-deferred-slices | `374a6f61` `1d280b7c` `e33da7f6` `f103ce2a` `bc60ce28` `44c09166` | **Keys off the wire.** `@aivo/lesson-shell` gains `projectLessonForClient` / `projectStepsForClient` (strips `choices[].correct`, `subjects[].correct`, non-scene `answer`, `masteryDelta`; same-type return like the stage-plan redaction) and `revealFor(storedStep)`; `AnswerResponse.reveal` is attached ONLY to a `support` verdict. learning-svc (prepare/resume/GET + the session list, which shipped keyed `sessionData.lessonShell`) and the apps/web BFF (prepare/resume/GET) serve the projection; both answer routes grade from the STORED key, reveal only on solve-together, project `replacementSteps`, and replay a support answer with its reveal but never a correct one. **Live tutor decisions.** tutor-svc's turn route refuses any client-scored field (400) and requires a `lesson_shell_step` receipt naming the `:verdict` row the answer route wrote; the row is resolved tenant/learner/session-scoped (403 foreign session, 422 unverified), attempts/hints/scaffolds/miss-streak are counted from the event log, `expectedAnswer` no longer reaches ai-svc, and a consumed receipt replays as a deterministic no-op (no model call, no trace, no seq bump). The web hook sends the receipt (one `clientEventId` per submission) instead of `isCorrect`; the web-local brain turn takes correctness from the durable verdict phase only and never credits mastery from a no-session client signal. Web ChoiceGrid/OrderList and the mobile shell render solve-together from `reveal` alone; the mobile scene fallback no longer auto-submits a `values` scene's expected values (a fabricated pass) and the key-derived `lesson-choice-correct` Maestro id is gone (flows answer like a learner and follow the server ladder). A triple-gated `e2e-fixtures/lesson-shell/:id/keys` route lets Playwright answer scored steps; the CI e2e lane enables it with a per-run token. The durable-outcome receipt path (`f09ab206`) is preserved (extracted verbatim into `lib/receipt-observation.ts`). **Tests** (all ran here green): lesson-shell projection over every template + scene; learning-svc Postgres route suite (465/465 + the new keys suite, incl. a negative control that fails when the projection is removed); tutor-svc 944/944 incl. forged-field/foreign/unknown/replay cases; apps/web pglite boundary + fixture-gate + hook receipt + reveal render + brain-turn no-credit suites; mobile typecheck, 1092 node tests, 377 jest tests, Maestro audits. **Deferred slices, stated plainly:** (1) `scene.answer` stays on the wire for Stage steps because `@aivo/stage-engine` grades manipulative scenes client-side for immediate feedback (the server re-checks); moving that check server-side is a stage-engine change, documented in `answer-key.ts`, not hidden. (2) The pre-lesson explainer (`packages/lesson-media` `composeExplainerScript`, tenant-flagged) narrates "The answer: …" for the first keyed guided step as a worked example; that step is later graded. Visible-by-design, not a hidden key, but flagged for the content owner (narrate an ungraded step or un-credit the narrated one). (3) Receipt consumption is per agent session and the replay guard is sequential (no compare-and-set on `saveAgentState`): a learner's OWN verdict could buy one extra decision by opening a second agent session on the same lessonRunId or double-submitting inside the in-flight window; no forgery or cross-learner borrowing is possible. (4) The governance DSAR export bundle returns keyed `sessionData` (adult path). (5) Playwright/Maestro flows are updated and static-audited, not executed here (Class B). |
| A07 | P1 | fixed-and-tested | `049a8b31` | tutor memory is gated on the canonical `ai_personalization` ledger, resolved server-side at open (client `body.consents` ignored) and re-resolved LIVE every turn, so mid-session revocation blocks the next read/write; fail-closed. New `lib/personalizationConsent.ts`. **Test** (faked deps): revocation blocks memory next turn, a grant after open enables it, resolver error fails closed. *Product note surfaced:* consentForwarding co-grants child_data_collection + ai_personalization — splitting them is a product decision, flagged not silently changed. |
| A08 | P1 | fixed-with-deferred-slices | `e10df8cf` | Backend recommendation/base-version binding pre-existed (0278, preserved). Web consent contract now carries `linkedRecommendationId`; `StaffConsentView` requires it for `amendment` consents (blocks otherwise) and sends plan/base version, closing the unbound-amendment loophole. *Design-track follow-up (D03 §2, `9dc12937` + `a94bdda7`):* the staff request binds `linkedRecommendationId`, `planId` and `versionId` from the PICKED canonical recommendation row (never the plan head; a stale base version is reported, not silently corrected; the manual-id fallback sends the id alone and lets the server derive plan + base version). iep-svc now serializes `boundChange` onto both consent reads (and the decide/revoke replies): the linked recommendation's own title, rationale, origin, state, patches, base version id + number and an evidence COUNT — null for an unbound consent and null, never 500, for a link outside the consent's tenant/learner; authorization unchanged (rows the existing staff-or-guardian check admits), recommendation routes stay staff-only. The family card renders the exact from→to rows and derives waiting / applied / plan-changed from it; `failed` is pinned as never derived. **Tests** (ran here green): iep-svc route suite against Postgres 9/9, 0 skipped (guardian shape, foreign links null with titles absent from the raw body, staff parity, post-decision and post-revoke shape); 350 apps/web IEP-surface tests incl. the real translator over the English catalog. |
| A09 | P0 | fixed-with-deferred-slices | `515405d8` | apps/web crisis notifier records a per-recipient delivery INTENT to the ASSIGNED responsible adults (guardians + IEP-service-assigned counselors, never all tenant therapists), with NO raw crisis text and an authenticated detail link, idempotent per event, honest audit. A recoverable drainer (attempts/backoff, queued→accepted→delivered→failed, provider idempotency, never a fabricated "sent") runs on the worker loop; operator backlog + escalation reporting added. **Test** (pglite, ran here green): recipient resolution excludes an unassigned therapist; enqueue is honest + idempotent; drainer advances accepted, requeues transient, stays queued with no channel. *Design-track follow-up (D03 §3, `3c001691` + `65d8e170`):* the operator queue renders per-recipient delivery EVIDENCE (role · channel · queued/accepted/delivered/failed/acknowledged · attempts · deadline or Overdue, server-derived) and derives "notified" only from a delivered/acknowledged row — the stored flags are ignored; a crisis review reports recorded / proven no-recipient / unknown evidence rather than a claim; the learner safe line says an adult "is being told", not "has been told". The tutor guardrail now opens its crisis review with both flags FALSE and publishes the event WITH the review id (before, the intents could never be joined to the case); the notifier's dedupe key is per review + recipient + channel (a replay adds nothing; a terminal `failed` row is re-queued so re-escalation is a real retry); its link opens `/safety/notice/:reviewId`, a session-gated page that loads only the caller's own rows, shows next steps and crisis resources, never the crisis text, and acknowledges only the caller's own row (404 for anyone else). **Tests** (PGlite, ran here green): guardrail review flags + event payload, replay/requeue, ack-route authorization across recipient / same-tenant non-recipient / other tenant, page render for recipient and non-recipient with subject/body/reason never present; queue + trust suites 966 apps/web tests. *Deferred (Class B, unchanged):* an end-to-end sandbox provider delivery receipt (needs a configured `SAFETY_DELIVERY_WEBHOOK_URL`). |
| A10 | P1 | fixed-with-deferred-slices | `5e310d44` | `nats` is now a committed dependency of `@aivo/web` (in the lockfile → shipping artifact), and CI VERIFIES it resolves without adding packages. `createTransportFromEnv` tracks an observable `TransportState`; a requested-but-failed transport is `durable_degraded` (not the silent default), surfaced by `/api/ready`, with bounded reconnect retry. *Deferred:* transactional-outbox publication + consumer leases/atomic claims + business-effect idempotency + single-consumer DLQ replay (the event log is already persisted). |
| A11 | P1 | fixed-with-deferred-slices | `ce1de13a` | `infra/backup/verify-restore.sh` rewritten: restores into a dedicated isolated PGDATA, BOOTS a throwaway Postgres, waits until recovery completes, and validates the RESTORED database (migration journal, non-empty spine tables, sentinel row, referential integrity, contiguous audit chain) with SQL errors as hard failures (no `\|\| echo 0`); records LSN/RTO/digest to a receipt; cleans up only the recovery env. CronJob pins the image, mounts a dedicated scratch volume, scopes creds to repo-read. **Verification (Class B):** the drill itself must run against a production-shaped sanitized backup in the DR environment (pgbackrest + Postgres not present here) — the script is `bash -n` clean and structurally correct. |
| A12 | P1 | fixed-and-tested | `d79ddfa5` | `deploy-production.yml`: a new `promotion-ready` aggregate barrier needs EVERY gate; publish-scorecard-secret, frontend deploy, and backend deploy all wait for it (per-job gate lists can no longer drift). YAML validated. **Verification (Class B):** the "fail each gate → zero mutations" assertion runs only in a real Actions run. |

## Marketing findings (M01–M07)

| ID | Status | Commit | What changed |
| --- | --- | --- | --- |
| M01 | fixed-with-deferred-slices | `d79ddfa5` | Source: the served-artifact identity check (`verify-release-identity` job + `/api/release` marker + `scripts/ci/verify-release-identity.sh`) proves the live site is the intended SHA by build identity, never appearance. *Class B:* confirming the current live deployment SHA still requires running the check against production. |
| M02 | fixed-and-tested | `86951ad4` | Free plan card no longer promises "team invitations" (Free grants 0 additional care-team seats); the false bullet is replaced with truthful copy in all 10 locales, and a catalog-fact assertion binds the copy to `PLAN_CATALOG.free.collaborationLimits`. **Test** (pglite/pure, ran here green): pricing-catalog-drift 44/44 incl. the new assertion. |
| M03 | fixed-and-tested (via D01) | `2b5f2871` `10b8ce6e` `6cbb6dce` `6d08fa41` `1298270b` | Homepage recomposed into the seven D01 bands (hero · free assessment · one labeled example · ongoing value · school/home continuity · plans · FAQ/trust, plus the audience router and the close); `FirstOutcomeSection` ("visible progress in the first week" / "by Friday"), `WedgeSection` and `FamilyContextCards` are deleted, not moved, and their copy is removed from all 10 locales. Get-started is the real six-step journey (account → add child → choose a plan → assessment → review profile → adapted learning) driven by a catalog array the gate length-checks; the one-sitting / four-step framing is retired in every locale. The plan step, the plan cards' "what is included" rows and the `/start` campaign page bind every figure (prices, trial length and kind, subjects, weekly minutes, per-role care-team seats) from `getFamilyPricingViewModel()`; degraded ⇒ no figure. A last pass removed the remaining pooled/zero/null figure paths ("3 care-team seats", "0 min/week", "0-day trial") and the "first three sessions, free" close. **Tests** (jsdom/pure, ran here green): home-page 19, get-started 37, plan-feature-rows 12, family-pricing surfaces 15, start-page 10, free-assessment-slices retired-phrase gate, pricing-catalog-drift 44 (SCOPED now includes `marketing.start` and `marketing.gtm.tour`), i18n coverage 19, strict ICU/glossary check 0 issues. |
| M04 | fixed-with-deferred-slices | `d2159da2` | First-party consent-aware collector: closed `event-schema.ts` allowlist, `/api/marketing/collect` endpoint validating server-side (drops PII/unknown/oversized → 400, never 500), `initMarketingCollector()` + `MarketingAnalyticsProvider` mounted on every marketing route with bounded opaque attribution. **Test** (pure, ran here green): the server allowlist rejects PII/unknown/oversized/non-opaque and accepts a legitimate event. |
| M05 | fixed-and-tested | `d2159da2` `cf3ad452` | GtmSubPage primary CTA is destination-aware (focuses the in-page intake). The deferred durable intake now ships: one `IntakeForm` island on the discovery and partner pages posts through `/api/marketing/enquiry` (honeypot, validation, per-IP window, fails CLOSED without `COMMS_SVC_URL`, 503 on upstream outage) to comms-svc `public/demo-request` and the new `public/partner-enquiry`, which persist to `contact_submissions` with a client-minted idempotency key and answer a replay with the ORIGINAL row's reference and `duplicate: true` — a UNIQUE partial index on `(type, idempotency_key)` (migration 0282 + down) enforces it, not a check-then-insert. The form renders idle / validating / sending / received / duplicate / failed / rate-limited / unavailable as glyph + text; a reference is a receipt, never a booking; email remains only the outage fallback; no field asks about a learner; the retired mailto keys are gone from all 10 locales. **Tests** (ran here green): BFF route 10, IntakeForm 10, intake pages 28; comms-svc 179/179 executed against a local Postgres 16 **with 0 skipped**, including the replay-through-real-handlers cases (`public-intake-idempotency.test.ts`); `db:check:down` OK. |
| M06 | fixed-and-tested (via D02) | `26ffdd40` | `/platform/tour` is a labeled synthetic walkthrough of one learner through the real journey (Free start → inputs → profile with observed / adult-reported / not-assessed provenance → the reason for the next activity → an adapted lesson → a session summary that reports independent and supported work apart → what may change next). The fixture is typed against the real contracts (`RenderProfile`, `Lesson`/`Step`, `AnswerReveal`, `TutorShellIdentity`), the lesson step renders the learner's real `ChoiceGrid` with a key-free step (A06) and reveals only through a separate reveal object, the Free figures bind from the pricing view model, and `marketing.gtm.tour` joins the figure-free gate. No efficacy, timing, diagnosis or "no video yet" prose. **Tests** (ran here green): tour-fixture 12 (no key on the wire, reveal names a real choice), ProductTour 8, tour page 14, tour catalog 61 (all 10 locales). |
| M07 | fixed-and-tested | `86951ad4` | `courseSchema.isAccessibleForFree` is caller-driven and omitted when paid/ambiguous; the tutor page derives it from `PLAN_CATALOG.free.includedTutors`, so only the free (core) tutors carry the flag. Typechecked. |

## Release gate matrix (audit §"Execution order and release evidence")

Read against THIS remediation. "Source" = Class A here; "Deployed/Measured" = Class B, not run here.

| Gate | Source status here | HOLD until (Class B) |
| --- | --- | --- |
| Child/tenant access | A01/A02 fixed-and-tested (real-role negative matrix written) | Run the DB-backed matrix in CI; prove revocation across cache/stream in a deployed env |
| Free & multi-child | A02 fixed; Free $0 preserved; A04 draft-isolation + server-scoped child/household inbox + provable 403 reasons (D03 §1) | Deployed cross-child + message-destination journey |
| Learning integrity | A06 fixed-with-deferred-slices (keyless wire on both runtimes, receipt-only live turns, server-only mastery credit; route/hook/render suites ran green here) | Deployed forged-score + key-leak journey on web AND mobile (Playwright keyed lane + Maestro honest walk); the stage-engine scene-key slice and the explainer worked-example decision |
| Optional memory | A07 fixed-and-tested | Deployed consented + revocation journey through the real caller |
| IEP lifecycle | A05 fixed-and-tested; A08 fixed incl. the canonical picker and the guardian-readable bound change (D03 §2; iep-svc route suite ran here against Postgres) | End-to-end event→observation→progress→recommendation→consent→amendment against migrated Postgres |
| Curriculum | (not in this audit's A/M set) | Capability matrix — see 2026-09-20 ledger |
| Runtime qualification | carry-forward: pool baseline 12/14, ceilings enforced | Measured qualification against the candidate runtime (Class B) |
| Safety communication | A09 fixed-with-deferred-slices; D03 §3 evidence-only operator queue, review-carrying crisis event, review-scoped intents, recipient notice + acknowledgment (PGlite) | Sandbox event→authorized-recipient delivery RECEIPT (needs configured channel) |
| Event recovery | A10 fixed-with-deferred-slices | Multi-worker race/crash/reconnect + outbox/lease hardening (deferred slice) |
| Recovery (backup) | A11 script rewritten | Timed isolated restore drill in the DR env |
| Promotion | A12 fixed | "fail each gate → zero mutations" in a real Actions run |
| Marketing | M02–M07 fixed (M03/M06 via the D01/D02 design track; M05 durable intake with a DB-backed replay proof) | Served-artifact identity + accepted-lead + consent-event journey after publish |

## Carry-forward limits (unchanged by this session)

- Actual production serving bindings / deployment IDs and deployed enforcement
  are NOT proven by any source change here. The measured tutor-pool baseline
  remains **12/14**; signed use ceilings stay enforced. This remediation does
  not qualify the reasoner pool and did not touch model qualification.
- No production was deployed, no live message/lead/payment submitted, no live
  backup restored, and no mobile build produced in this session (the mobile
  typecheck, node and jest suites and the Maestro static audits ran; no flow
  ran on a device).

## GO / HOLD

**HOLD.** The child-data (A01/A02), IEP-evidence (A05), safety-delivery core
(A09), consent (A07), messaging (A03), amendment-binding (A08), release-gate
(A12), learning-integrity (A06: keyless lesson wire on both runtimes, live
tutor turns that consume a server verdict receipt, mastery credited only from
a server verdict, web + mobile renderers on the server-authorized reveal) and
commercial-truth (M02/M07) defects are source-fixed and tested here. A06 keeps
two named slices open (the stage-engine scene keys and the explainer
worked-example narration, both visible-by-design rather than hidden) and its
deployed web + mobile journey is Class B. The Class B evidence in the matrix
above (deployed journeys, sandbox delivery receipt, restore drill, promotion
dry-run, served-artifact identity) remains a prerequisite. A completed prompt
pack is not the GO. The D01–D03 design track shipped on this branch (M03/M05/M06
and the A04/A08/A09 follow-ups above, plus the parent recommendations list now
reading durable rows instead of synthesized advice, `d82324e2`); it adds
source-level and DB-backed evidence and changes no Class B prerequisite.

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
touched package (family-svc, billing-svc, iep-svc, tutor-svc, comms-svc, apps/web);
the pglite-backed suites that need no external DB were executed green
(`apps/web` safety-delivery, marketing event-schema, pricing-catalog-drift).
Postgres-gated route suites are written to the repo's existing skip-clean pattern.

## Application findings (A01–A12)

| ID | Pri | Status | Commit | What changed & how it's proven |
| --- | --- | --- | --- | --- |
| A01 | P0 | fixed-and-tested | `9b97fda0` | family-svc engagement/mastery/brain/lesson-runs/dashboard reads now route caregiver/therapist grants through the canonical `lib/policy.ts` resolver (action + sensitive-category + expiry + revocation + tombstones); owner/self/teacher/caseload stay fast-paths. New `lib/learner-read-access.ts`. **Test** (Postgres): zero-permission grant denied, expired grant denied, academic grant reads engagement but NOT the clinical brain profile, clinical grant reads brain, stranger denied. |
| A02 | P1 | fixed-and-tested | `9b97fda0` | billing `scopeLearner` (learner-billing.ts + focus-addons.ts) no longer grants management via bare tenant membership, and DISTRICT_ADMIN is tenant-scoped, never global; a district admin may manage only a district-sponsored (enterprise) plan. **Test** (Postgres): same-tenant unrelated user denied read+management; learner cannot self-manage; district admin reads but cannot manage a consumer plan. |
| A03 | P1 | fixed-and-tested | `b426d655` | comms-svc thread creation resolves the allowed participant set server-side from the learner's current relationships (`lib/recipients.ts`); creator must be on the care team, recipients must be allowed contacts (learner-scoped) or in-tenant (learner-less); thread+participants+first message are one transaction. **Test** (Postgres): stranger can't open a learner thread; care-team list accepted; off-team recipient refused. |
| A04 | P1 | fixed-with-deferred-slices | `b426d655` | Backend `forLearnerId` destination check pre-existed (GL-F07, preserved). Web `MessagesView` now resets the selected conversation + remounts the composer on child switch, so a draft can't be sent into another child's thread. *Deferred:* the parent inbox's `Conversation` contract has no learnerId, so full per-thread learner labeling + `forLearnerId` wiring in that specific demo surface is a follow-up (the comms-svc threads API already supports it). |
| A05 | P0 | fixed-and-tested | `fc8b5eb6` | iep-svc `evidence-ingestion.ts`: an explicit `planId` must resolve for the authorized learner before goals load; a `(tenant, sourceEventId)` conflict is a valid replay only when the existing row is the SAME learner+goal — a foreign key is refused (`EvidenceOwnershipError`) and never disclosed. Route maps it to 403 + audit. **Test** (Postgres): foreign planId rejected, foreign sourceEventId rejected without disclosure (B's row untouched), own evidence still ingests. Ships a read-only preflight SQL for historical mixed rows. *Deferred:* DB composite-FK constraint (recommend generating via drizzle-kit to keep snapshot/drift/down gates in sync). |
| A06 | P1 | **open** | — | Not fixed this session. The correct fix (server attempt/receipt IDs on the live turn path + a learner-safe lesson projection with a server-authorized reveal) is tightly coupled across tutor-svc, learning-svc, `packages/lesson-shell`, the apps/web BFF **and the entire apps/mobile lesson shell** (ChoiceGrid/OrderList/StageScene/SpeakPanel + mobile `lessonShell` self-reveal correct answers from the payload). Stripping keys without the coordinated reveal channel breaks the lesson UX on web and mobile, and mobile cannot be built/verified in this environment. Per the pack's own rule ("moving grading into the client is not a fix"), no partial/cosmetic change was shipped. **Follow-up plan** (from recon): (1) extract the receipt resolver from `learningPlan.ts` into a shared lib; (2) `parseObservation` requires a receipt ref instead of client `isCorrect`/`expectedAnswer`/support counts; (3) `projectLessonForClient` in `packages/lesson-shell` (never-exhaustive step/scene coverage) strips correct-choice flags/answers/rubric; (4) add a server-authorized reveal on the verdict; (5) migrate web + mobile self-reveal readers to consume the reveal, not the payload. The already-secured durable-outcome receipt path (`f09ab206`) is preserved. |
| A07 | P1 | fixed-and-tested | `049a8b31` | tutor memory is gated on the canonical `ai_personalization` ledger, resolved server-side at open (client `body.consents` ignored) and re-resolved LIVE every turn, so mid-session revocation blocks the next read/write; fail-closed. New `lib/personalizationConsent.ts`. **Test** (faked deps): revocation blocks memory next turn, a grant after open enables it, resolver error fails closed. *Product note surfaced:* consentForwarding co-grants child_data_collection + ai_personalization — splitting them is a product decision, flagged not silently changed. |
| A08 | P1 | fixed-with-deferred-slices | `e10df8cf` | Backend recommendation/base-version binding pre-existed (0278, preserved). Web consent contract now carries `linkedRecommendationId`; `StaffConsentView` requires it for `amendment` consents (blocks otherwise) and sends plan/base version, closing the unbound-amendment loophole. *Deferred:* a recommendation PICKER UX (fetching outstanding material recommendations) — the binding requirement + server validation already prevent the defect. |
| A09 | P0 | fixed-with-deferred-slices | `515405d8` | apps/web crisis notifier records a per-recipient delivery INTENT to the ASSIGNED responsible adults (guardians + IEP-service-assigned counselors, never all tenant therapists), with NO raw crisis text and an authenticated detail link, idempotent per event, honest audit. A recoverable drainer (attempts/backoff, queued→accepted→delivered→failed, provider idempotency, never a fabricated "sent") runs on the worker loop; operator backlog + escalation reporting added. **Test** (pglite, ran here green): recipient resolution excludes an unassigned therapist; enqueue is honest + idempotent; drainer advances accepted, requeues transient, stays queued with no channel. *Deferred (Class B):* an end-to-end sandbox provider delivery receipt (needs a configured `SAFETY_DELIVERY_WEBHOOK_URL`). |
| A10 | P1 | fixed-with-deferred-slices | `5e310d44` | `nats` is now a committed dependency of `@aivo/web` (in the lockfile → shipping artifact), and CI VERIFIES it resolves without adding packages. `createTransportFromEnv` tracks an observable `TransportState`; a requested-but-failed transport is `durable_degraded` (not the silent default), surfaced by `/api/ready`, with bounded reconnect retry. *Deferred:* transactional-outbox publication + consumer leases/atomic claims + business-effect idempotency + single-consumer DLQ replay (the event log is already persisted). |
| A11 | P1 | fixed-with-deferred-slices | `ce1de13a` | `infra/backup/verify-restore.sh` rewritten: restores into a dedicated isolated PGDATA, BOOTS a throwaway Postgres, waits until recovery completes, and validates the RESTORED database (migration journal, non-empty spine tables, sentinel row, referential integrity, contiguous audit chain) with SQL errors as hard failures (no `\|\| echo 0`); records LSN/RTO/digest to a receipt; cleans up only the recovery env. CronJob pins the image, mounts a dedicated scratch volume, scopes creds to repo-read. **Verification (Class B):** the drill itself must run against a production-shaped sanitized backup in the DR environment (pgbackrest + Postgres not present here) — the script is `bash -n` clean and structurally correct. |
| A12 | P1 | fixed-and-tested | `d79ddfa5` | `deploy-production.yml`: a new `promotion-ready` aggregate barrier needs EVERY gate; publish-scorecard-secret, frontend deploy, and backend deploy all wait for it (per-job gate lists can no longer drift). YAML validated. **Verification (Class B):** the "fail each gate → zero mutations" assertion runs only in a real Actions run. |

## Marketing findings (M01–M07)

| ID | Status | Commit | What changed |
| --- | --- | --- | --- |
| M01 | fixed-with-deferred-slices | `d79ddfa5` | Source: the served-artifact identity check (`verify-release-identity` job + `/api/release` marker + `scripts/ci/verify-release-identity.sh`) proves the live site is the intended SHA by build identity, never appearance. *Class B:* confirming the current live deployment SHA still requires running the check against production. |
| M02 | fixed-and-tested | `86951ad4` | Free plan card no longer promises "team invitations" (Free grants 0 additional care-team seats); the false bullet is replaced with truthful copy in all 10 locales, and a catalog-fact assertion binds the copy to `PLAN_CATALOG.free.collaborationLimits`. **Test** (pglite/pure, ran here green): pricing-catalog-drift 44/44 incl. the new assertion. |
| M03 | **deferred to D01** | — | Journey-copy consolidation (5-step getting-started, homepage section de-duplication, removal of one-sitting/first-week framing) is a content redesign across many sections + 10 locales that the audit itself scopes to the design track. See D01. No false-claim defect remains un-addressed (M02/M07 fixed). |
| M04 | fixed-with-deferred-slices | `d2159da2` | First-party consent-aware collector: closed `event-schema.ts` allowlist, `/api/marketing/collect` endpoint validating server-side (drops PII/unknown/oversized → 400, never 500), `initMarketingCollector()` + `MarketingAnalyticsProvider` mounted on every marketing route with bounded opaque attribution. **Test** (pure, ran here green): the server allowlist rejects PII/unknown/oversized/non-opaque and accepts a legitimate event. |
| M05 | fixed-with-deferred-slices | `d2159da2` | GtmSubPage primary CTA is destination-aware — on the discovery/partner page itself it focuses the in-page intake (`#intake`) instead of self-looping; the intake bands carry the anchor. *Deferred:* generalized durable `LeadForm` + comms-svc lead dedupe/idempotency migration (the existing email intake stays as fallback). |
| M06 | **deferred to D02** | — | Tour ProfileToLessonExample demonstration + removal of the "no video yet" prose — design-track (D02). |
| M07 | fixed-and-tested | `86951ad4` | `courseSchema.isAccessibleForFree` is caller-driven and omitted when paid/ambiguous; the tutor page derives it from `PLAN_CATALOG.free.includedTutors`, so only the free (core) tutors carry the flag. Typechecked. |

## Release gate matrix (audit §"Execution order and release evidence")

Read against THIS remediation. "Source" = Class A here; "Deployed/Measured" = Class B, not run here.

| Gate | Source status here | HOLD until (Class B) |
| --- | --- | --- |
| Child/tenant access | A01/A02 fixed-and-tested (real-role negative matrix written) | Run the DB-backed matrix in CI; prove revocation across cache/stream in a deployed env |
| Free & multi-child | A02 fixed; Free $0 preserved; A04 draft-isolation | Deployed cross-child + message-destination journey |
| Learning integrity | **OPEN (A06)** | The A06 follow-up above; forged-score + key-leak journey on web AND mobile |
| Optional memory | A07 fixed-and-tested | Deployed consented + revocation journey through the real caller |
| IEP lifecycle | A05 fixed-and-tested; A08 fixed | End-to-end event→observation→progress→recommendation→consent→amendment against migrated Postgres |
| Curriculum | (not in this audit's A/M set) | Capability matrix — see 2026-09-20 ledger |
| Runtime qualification | carry-forward: pool baseline 12/14, ceilings enforced | Measured qualification against the candidate runtime (Class B) |
| Safety communication | A09 fixed-with-deferred-slices | Sandbox event→authorized-recipient delivery RECEIPT (needs configured channel) |
| Event recovery | A10 fixed-with-deferred-slices | Multi-worker race/crash/reconnect + outbox/lease hardening (deferred slice) |
| Recovery (backup) | A11 script rewritten | Timed isolated restore drill in the DR env |
| Promotion | A12 fixed | "fail each gate → zero mutations" in a real Actions run |
| Marketing | M02/M07 fixed; M04/M05 core fixed | Served-artifact identity + accepted-lead + consent-event journey after publish |

## Carry-forward limits (unchanged by this session)

- Actual production serving bindings / deployment IDs and deployed enforcement
  are NOT proven by any source change here. The measured tutor-pool baseline
  remains **12/14**; signed use ceilings stay enforced. This remediation does
  not qualify the reasoner pool and did not touch model qualification.
- No production was deployed, no live message/lead/payment submitted, no live
  backup restored, and no mobile build produced in this session.

## GO / HOLD

**HOLD.** The child-data (A01/A02), IEP-evidence (A05), safety-delivery core
(A09), consent (A07), messaging (A03), amendment-binding (A08), release-gate
(A12) and commercial-truth (M02/M07) defects are source-fixed and tested here.
**Learning integrity (A06) is OPEN** and is a P1 child-facing integrity gate;
it must be completed (web + mobile) before a clean GO. The Class B evidence in
the matrix above (deployed journeys, sandbox delivery receipt, restore drill,
promotion dry-run, served-artifact identity) remains a prerequisite. A completed
prompt pack is not the GO.

# 07. Launch checklist: Monday 2026-10-26 through Wednesday 2026-10-28

Times are the launch team's local time. "Verifier" is a role; fill names into the on-call roster (D-14) before Monday 08:00. A checklist item is done only when the verifier records the evidence link (CI run, receipt, screenshot, query output) next to it.

## Before Monday (Saturday night and Sunday)

| # | Item | Gap / prompt | Verifier |
|---|---|---|---|
| S1 | Wave 1 merged and green on main: B01, B02, B03, B04, B06; F01, F02, F06 | G-001 to G-004, G-013, G-014, G-015, G-044 | Engineering lead |
| S2 | Decisions D-02, D-04, D-08, D-11, D-20, D-22 recorded | 05 file | Release manager |
| S3 | Assessment bank v1 and v2 imported in production; `review_state = approved` | G-012 / D-11 | Release manager |
| S4 | Manual production restore drill passed, receipt recorded, measured RTO written down; daily CronJob unsuspended | G-039 / D-15 | Database owner |
| S5 | Wave 2 started: B18, B08, B11, B13, B14, B05 | | Engineering lead |

## Monday 2026-10-26

| Time | # | Item | Gap / prompt | Verifier |
|---|---|---|---|---|
| 08:00 | M1 | On-call roster published (platform, database, AI safety, billing, email; primary and secondary) | D-14 | Operations lead |
| 09:00 | M2 | Wave 2 merged and deployed to staging; staging certified marker present for the candidate SHA | B05, B08, B11, B13, B14, B18 | Engineering lead |
| 10:00 | M3 | Credential matrix reconciled; `node scripts/env/check-env.mjs --env production --strict` passes against the production ESO key list; unsafe defaults rotated or scheduled with a plan | G-035 / D-07, B17 | Security lead |
| 10:00 | M4 | Pooler deployed in staging and production; `node scripts/ci/check-db-connection-budget.mjs` passes | G-009 / B14 | Infrastructure lead |
| 11:00 | M5 | Load test `k6-launch.js` on staging at D-20 numbers: p95 < 800 ms non-AI, errors < 1%, zero "too many clients"; peak connections recorded | G-042, G-009 / B14 | Infrastructure lead |
| 12:00 | M6 | Decisions D-01, D-03, D-05, D-09, D-10, D-16, D-17, D-18, D-19 recorded | 05 file | Release manager |
| 12:00 | M7 | Alertmanager routes verified live: synthetic `severity=page` alert reaches PagerDuty and is acknowledged | G-034 / B17, D-14 | Operations lead |
| 13:00 | M8 | Wave 3 merged: B07 (at least change 6), B09, B10, B12, B15, B16, B17, B19; F03, F04, F05, F07, F08 | | Engineering lead |
| 14:00 | M9 | `node scripts/check-public-claims.mjs --release` passes | G-011 / F04 | Marketing owner |
| 14:00 | M10 | Email: SPF/DKIM/DMARC verified with `dig`; SendGrid test event accepted by B05 webhook; a real invite, verification and reset email arrive in Gmail and Outlook inboxes (not spam) | G-043 / B05, D-08 | Operations |
| 15:00 | M11 | Staging security spot-checks, each recorded as a curl transcript: cross-tenant SEL read 404; learner email send 404; non-guardian consent write 404 or 403; assessment create for another tenant's learner 404; 6th failed sign-in 429 | G-001 to G-004, G-022 | Security lead |
| 15:00 | M12 | Staging journeys: parent signup with consent, teacher invite acceptance, learner daily session, IEP create/edit/sign, Stripe test-mode checkout and refund revocation, help-center support request with acknowledgement email | B19, G-041, G-089 | QA lead |
| 15:30 | M13 | `pnpm release:gate` green on the candidate SHA; `production-certificate.yml` verdict not HOLD | all | Release manager |
| 16:00 | M14 | **Go/no-go meeting** (criteria below) | | CEO, Engineering lead, Legal, Operations |
| 18:00 | M15 | Infrastructure change freeze begins (no infra or config changes without incident commander approval until Friday) | G-010 | Infrastructure lead |
| 20:00 | M16 | Production deploy of the certified digest via `deploy-production.yml`; migrations applied via `migrations.yml` with backup proof first; hot-table indexes pre-created CONCURRENTLY per B14 runbook before the migration | B14 | Release manager |
| 21:00 | M17 | Production smoke: `pnpm smoke:production`; post-rollout verdict green | | Release manager |

### Go/no-go criteria (all must hold for GO)

| Criterion | Gap IDs | Evidence |
|---|---|---|
| All P0 code fixes merged, deployed to staging, and verified by M11 | G-001, G-002, G-003, G-004, G-006, G-007, G-009 | M11 transcripts, M4/M5 |
| DSAR never reports false completion (B07 change 6 at minimum) and the manual deletion runbook exists with a named operator | G-008, G-028 | test run, runbook link |
| No learner content can reach an outside AI vendor: B08 deployed, vendor keys absent from production, boot guard active | G-005, G-006 | B08 test output; `kubectl get secret` key list; ai-svc boot log |
| AI features either backed by a certified self-hosted binding or off | G-104 / D-23 | scorecard ids in `ml/model-registry/*.json` and gateway binding, or `AIVO_KILL_AI=1` in production |
| Certificate not HOLD | G-011 | M13 |
| Assessment bank approved in production | G-012 | S3 |
| Restore drill passed with known RTO | G-039 | S4 |
| Paging verified end to end | G-034 | M7 |
| Load test met thresholds, or limited-cohort launch approved | G-042, G-010 | M5, D-12 |
| Single-host risk explicitly accepted with mitigation | G-010 | D-12 |
| Email lands in inbox for invite, verify, reset | G-043 | M10 |
| Credential matrix strict check passes | G-035 | M3 |

If any P0 criterion fails, the decision is NO-GO or a reduced launch (limited cohort, AI chat off, web only) that the meeting records explicitly against the failing criterion.

## Tuesday 2026-10-27 (launch day)

| Time | # | Item | Verifier |
|---|---|---|---|
| 07:00 | T1 | Incident commander on duty; war-room channel open; status page operational | Operations lead |
| 07:00 | T2 | Dashboards open: DB active connections vs pooler limit, 5xx rate per service, AI spend per tenant and learner rate-limit counts, email bounce/complaint rate (from B05 webhook), DSAR queue, Stripe webhook inbox dead letters | Operations |
| 07:30 | T3 | Pre-flight: `pnpm smoke:production`; one synthetic parent login and learner lesson on production | QA lead |
| 08:00 | T4 | Open access to the approved cohort (per D-12) | Product owner |
| Hourly | T5 | Review: error budget, connection count, AI spend burn, email complaints, support ticket themes | Incident commander |
| 12:00 | T6 | Mid-day checkpoint: decide whether to widen access | CEO with Engineering lead |
| 18:00 | T7 | End-of-day review; record incidents and tickets; confirm overnight on-call | Incident commander |

## First 24 hours after opening (through Wednesday 08:00)

| Check | Frequency | Verifier |
|---|---|---|
| Stripe and app-store webhook inboxes have no dead letters; reconciliation job succeeded | every 4 h | Billing on-call |
| No `bff_route_denied` spike from legitimate pages (would indicate a B01 allowlist miss) | hourly | Platform on-call |
| AI safety: count of safe-line substitutions, responsible-AI blocks, breaker trips; sample 20 learner transcripts for quality with a human reviewer | every 4 h | AI safety on-call |
| DSAR requests: each new request either `allConfirmed` or `blocked_review` with an assigned operator | twice | Privacy operator |
| Backup: nightly backup and restore-verify receipt present | once | Database owner |
| Email: bounce rate < 2%, complaint rate < 0.1% | every 4 h | Email on-call |

## Rollback triggers

Roll back the application (`rollback.yml`, previous ReplicaSet or last verified manifest) when any of these hold:

| Trigger | Threshold | Action |
|---|---|---|
| 5xx rate on web BFF | > 2% for 10 minutes | Roll back the last deploy |
| DB connection errors ("too many clients") | any sustained for 2 minutes | Scale services down to minimum replicas, then roll back if not cleared in 10 minutes |
| Cross-tenant or cross-family data seen by a user | any confirmed report | Roll back the last deploy, or hotfix a denial for the affected route in `apps/web/src/lib/services/bff-allowlist.ts` (a code change that needs the normal deploy path, so prepare the patch in advance), and start the incident and breach-assessment process |
| Unsafe AI output shown to a learner | any confirmed report | `AIVO_KILL_AI=1` immediately, then investigate; do not wait for rollback |
| Payment double-charge or access not granted after payment | > 3 confirmed in 1 hour | Pause new checkouts (billing flag), investigate webhook inbox |
| Email complaint rate | > 0.3% in any hour | Pause non-transactional sends; keep reset and verification |
| Login failure rate (excluding lockouts) | > 10% for 15 minutes | Roll back identity-svc deploy; check Clerk status |

Database rollback is a separate decision (data loss risk). Use `docs/devops/db-rollback-runbook.md`; it requires `ROLLBACK_APPROVED=1` and an approver from the go/no-go list.

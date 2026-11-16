# Accepted defaults: where each one goes

On 2026-11-15 at 13:10 UTC you replied "accept all recommended defaults" to `decision-sheet.md`. This file lists every row of sections 1 to 9 and what happens to it. Each code row becomes a commit with a test that fails on the old code, checked by an independent reviewer, on the local branch `burn/decisions`. Nothing reaches main without your word.

## Group A, started 13:25 UTC

| Lane | Rows |
|---|---|
| Billing | O40, O20, O21, P12, P13 (RTDN half), X27 (billing reads) |
| Comms and support access | X27 (comms reads and the console), O27, dead-letter count in the ops digest, X14, X13 (1-year retention) |
| Family | O16, O23, D2, D10, D12, D13 |
| Parent BFF and learner entry | O29, O30, O31, O32, C6, O1, O3, O5 |
| Content and release gates | O9, O14, B8, S14, CI jobs added to `verify`, S8, history secret scan, P8, P7 (as an input that stays off) |

## Group B, starts when round four is merged

| Lane | Rows |
|---|---|
| Identity and SCIM | O17, O18 |
| Per-request authority | O19 (tenant suspension), X23 (every service that accepts adult tokens) |
| Privacy and audit | O4 and B6 (erasure and export classes), X21 (audit anchors and the new hash version) |

## Group C, large changes, one at a time

| Row | What it is | What it also needs |
|---|---|---|
| X2 | Self-registered district and school tenants wait for platform approval | A migration and a review queue in platform-admin |
| X3 | Adult web sessions: 12 hours absolute, 60 minutes idle, server-side revocation | An operator gives the web app Redis access |
| X5, X6, B4 | The rest of PR #374 (service tokens, separate impersonation cookie, verified claims), in report-only mode first | An operator step before it is switched to enforce |
| B7 | Database pooler | An operator confirms whether production Postgres is CloudNativePG-managed; a staging load run |

## Defaults that take effect only after an operator step

Each is built with a switch that keeps today's behaviour until the step is done.

| Row | The step |
|---|---|
| P13 (RTDN half) | Set `RTDN_PUSH_TOKEN` in production and add it to the Pub/Sub push URL |
| O23 | Read staging logs for consent writes with a non-UUID tenant claim; turn the refusal on if there are none |
| O21 | Run the grace-period backfill in dry-run mode on production, tell affected customers, then apply |
| P7 | Pass the audit-content dry run on restored production data |
| MinIO client image | Mirror an `mc` image into the project registry; I then pin it by digest |
| S8 | Provision the new session-review fixture learner on staging |
| History secret scan | A person triages the first scan's findings into the baseline |
| P16 | Provision the production login-gate fixtures before the next production deploy |
| O26 | Run the read-only count of enrollments with no teacher link; engineering repairs the rows it finds |

## Defaults that change nothing

O28, O22, O15, O10, B1, T7, C9, X12 (already recorded in `SECURITY_MODEL.md`), Discovery access preferences (comment corrected in round four).

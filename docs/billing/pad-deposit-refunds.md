# AIVO Pad deposit refunds: server contract and D06 handoff (B05)

Status: B05 server contract and D06 frontend implemented. Local browser evidence
and remaining deployed/provider boundaries are recorded below.

## Canonical deposit state

The shared vocabulary lives in `@aivo/admin-contracts/pad-deposit`, which exports `PAD_DEPOSIT_STATES`, `derivePadDepositState`, `isPadDepositRefundable` and `PAD_DEPOSIT_STATE_LABEL`.

| State                | Meaning                                                            | Refund action                |
| -------------------- | ------------------------------------------------------------------ | ---------------------------- |
| `subscribed`         | Admin only: a free sign-up with no reservation.                    | no                           |
| `payment_pending`    | The deposit charge has not been confirmed.                         | no                           |
| `held`               | The deposit is held.                                               | yes                          |
| `canceled`           | The charge failed or was canceled.                                 | no                           |
| `refund_pending`     | A refund was requested and the provider has not settled it.        | no (operators: check status) |
| `refund_reconciling` | The provider outcome is unknown (timeout) and is being reconciled. | no (operators: check status) |
| `refund_failed`      | The provider refused the last attempt. The money is still held.    | yes (new attempt)            |
| `refunded`           | The provider confirmed the refund.                                 | no                           |
| `refund_unverified`  | Marked refunded before B05, with no provider evidence.             | no                           |
| `unknown`            | The stored status is unrecognised.                                 | no                           |

Rules for every client:

- Render `state`, never the raw `status`.
- Show "refunded" only for `state === "refunded"`.
- Never map an unknown or unrecognised state to held, refunded or subscribed.

## Parent: `GET /api/waitlist/reservations`

The response is `{ deposits: PadDeposit[] }`. Each `PadDeposit` adds three fields:

- `state` (above).
- `refundable`.
- `refund: PadRefundReceipt | null`, holding the attempt, operation status, provider refund id, failure reason, and requested and confirmed times.

## Parent: `POST /api/waitlist/reservations/:id/refund`

The request has no body. Amount, currency and payment reference come from the stored deposit.

| HTTP | Body                           | Meaning                                                                                    |
| ---- | ------------------------------ | ------------------------------------------------------------------------------------------ |
| 200  | `{ refunded: true, receipt }`  | The provider confirmed the refund.                                                         |
| 202  | `{ refunded: false, receipt }` | The refund was requested; `receipt.state` is `refund_pending` or `refund_reconciling`.     |
| 502  | `REFUND_FAILED`                | The provider refused. The deposit is still held and can be retried.                        |
| 409  | `NOT_REFUNDABLE`               | The deposit is not in a refundable state.                                                  |
| 409  | `PAYMENT_REFERENCE_MISSING`    | No refundable payment reference; contact support.                                          |
| 404  | `NOT_FOUND`                    | Missing reservation, or one owned by another account. The two cases are indistinguishable. |

Replay rules:

- A repeat request while a refund is in flight returns 202 with the same `refundId`. It does not call the provider again.
- After a 5xx or a network error the outcome may be uncertain. Re-read `GET /api/waitlist/reservations` before offering a retry.

## Operator: admin-svc via the platform-admin BFF

`POST /api/admin-svc/pad-waitlist/reservations/:id/refund` requires `billing:manage` and a body of `{ reason }`, where the reason is 3 to 500 characters.

| HTTP | Body                                                                                                              |
| ---- | ----------------------------------------------------------------------------------------------------------------- |
| 200  | `{ ok: true, status: "refunded", outcome: "refunded", receipt }`                                                  |
| 202  | `{ ok: false, status: "refund_pending" \| "refund_reconciling", receipt }`                                        |
| 502  | `{ status: "refund_failed", receipt }`                                                                            |
| 409  | `not_refundable` or `payment_reference_missing`                                                                   |
| 404  | Reservation not found.                                                                                            |
| 400  | `reason_required`                                                                                                 |
| 504  | `{ status: "unknown", reread: true }`: the refund service was unreachable and the refund may have been requested. |
| 503  | `refund_service_unconfigured`                                                                                     |

`POST /api/admin-svc/pad-waitlist/reservations/:id/reconcile` requires `billing:manage`. It checks provider truth for a `refund_pending` or `refund_reconciling` row. It returns 200 when the refund is no longer in flight, and 202 when it is still in flight or another reconciler holds the lease.

`GET /api/admin-svc/pad-waitlist` returns rows where `status` is the canonical state or `subscribed`, plus `refundable` and `refund` (status, attempt, failureReason, requestedVia, requestedAt, confirmedAt). `kpis` now includes `refundsInFlight`.

## Historical B05 frontend baseline (superseded by D06 below)

Parent panel (`apps/web/src/components/parent/PadDepositsPanel.tsx`):

- It now renders from `state` and `refundable`.
- The success toast appears only when `refunded === true`; otherwise it shows "Pending".
- New states map onto the existing four labels: in-flight, unverified and unknown show as Pending, and refund_failed shows as Held with the refund action.

Platform console (`PadWaitlistClient.tsx`):

- Chips use the canonical labels.
- The refund action is gated on `refundable`.
- In-flight rows offer "Check refund status".
- The confirm copy no longer says the deposit is refunded immediately.

## D06 implementation checklist (completed; evidence below)

1. Parent panel: add distinct, translated copy for `refund_failed`, `refund_pending`, `refund_reconciling`, `refund_unverified` and `unknown` in all locales, and stop folding them into the existing four labels.
2. Parent refund flow: on 202, show a pending-confirmation message, not "refunded". On a network error or 5xx, re-read before offering retry. On 502, keep the deposit held and say the provider refused.
3. Platform console: show `refund.failureReason`, the attempt and `requestedVia`. Show the `refundsInFlight` KPI. Handle 504 `reread` by reloading the row, not by offering another refund.
4. Browser tests for each state chip and the 200, 202, 502 and 504 flows. Native: none (no native deposit surface exists).

## Evidence

Every result below is local contract evidence. None of it was produced against a real payment provider.

| Suite                                                       | Tests | Backing                                           |
| ----------------------------------------------------------- | ----- | ------------------------------------------------- |
| `apps/web/src/server/__tests__/pad-deposit-refunds.test.ts` | 21    | PGlite with a fake provider ledger                |
| `apps/web/src/server/__tests__/pad-refund-gateway.test.ts`  | 5     | Stripe error and status classification            |
| `apps/web/src/server/__tests__/pad-waitlist.test.ts`        | 9     | Existing suite, updated                           |
| `services/admin-svc/tests/pad-deposit-refund.test.ts`       | 6     | Real Postgres 16, with the web migrations applied |
| `packages/admin-contracts/src/pad-deposit.test.ts`          | 6     | Pure contract tests                               |

A Stripe sandbox run, and the historical audit against production data, are still to do.

## D06 runtime browser route/state/evidence inventory — 2026-11-01

The earlier B05 frontend follow-up checklist above is historical. The implemented
D06 components were now exercised through the isolated
[`e2e/d06-pad-refunds`](../../e2e/d06-pad-refunds/README.md) harness:
**11 browser cases passed, zero failed/skipped/flaky**, with no retries, in 23.3s.
This supplements the preceding contract evidence; it does not certify deployed
authentication, BFF policy or a real payment provider.

| Surface / route under test                                      | State or action verified                                                                                                                                               | Runtime evidence                                                                                                           |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Harness `/parent`, production `PadDepositsPanel` + HTTP adapter | All nine canonical labels, persisted before rendered checks; only held/failed actionable                                                                               | `persisted canonical states…`, `parent-canonical-full.png`, per-case `service-evidence.json`                               |
| Harness `/admin`, production `PadWaitlistClient` + HTTP adapter | Separate `subscribed` free signup; unsupported search/sort/filter controls hidden                                                                                      | Same canonical case; real imported grid and test-only admin DTO                                                            |
| Parent `/api/waitlist/reservations/:id/refund`                  | Paid HELD $100 USD owner fixture → provider refusal → held reservation + failed operation, no ledger payment or false refunded UI                                      | `provider refusal…`, `parent-provider-failed.png`, `admin-provider-failed-draft.png`                                       |
| Admin adapter `/api/bff/admin/api/admin-svc/pad-waitlist/...`   | Reads same failed operation; attempt increments, explicit request, 3/500 boundaries, 501st typed character blocked, draft survives reopen/reload                       | Same refusal case, service/provider snapshot                                                                               |
| Parent timeout → admin `?reservation=timeout`                   | Reconciling, not success; status lookup confirms the same operation, one provider refund call/ledger entry; both reloads retain confirmation                           | `timeout remains reconciling…`, `timeout-reconciling.png`, primary annotated video                                         |
| Parent + operator concurrently, separate contexts               | Two adapter writes, one persisted operation, one provider call/payment; duplicate activation guarded                                                                   | `concurrent parent and operator…`, `concurrent-confirmed.png`, ledger snapshot                                             |
| Denied operator fixture                                         | Verified support actor with manage=false, read-only UI; supplementary browser 403 probe creates no operation/provider call                                             | `unauthorized operator…`, service/event snapshot; **not production RBAC proof**                                            |
| Parent actor A→B; operator/reservation switch                   | Outstanding old reads cannot repaint the wrong actor/reservation or draft; operational errors never claim empty                                                        | `late parent read…`, `late operator read…`, request-actor/event snapshots                                                  |
| Admin response 504 after real operation                         | Mandatory reread shows real reconciling state, retained scoped reason, no immediate second refund                                                                      | `admin 504 response fault…`, `admin-504-reread-draft.png`                                                                  |
| 390 / 834 / 1440                                                | Native keyboard visible focus, containment/restoration; reduced-motion preference; 200% root text sizing; no document overflow; button minimums; both dialog axe scans | Three `responsive keyboard dialog…` cases, `parent-modal-focus-<width>.png`, `admin-text200-<width>.png`, JSON attachments |

The nine seeded persisted canonical states are `payment_pending`, `held`,
`canceled`, `refund_pending`, `refund_reconciling`, `refund_failed`, `refunded`,
`refund_unverified` and `unknown`. They are not generic pending/refunded aliases.
`subscribed` is admin-only and is not a deposit state. Real-service action fixtures
are separately verified as owner-matching HELD reservations, 10000 cents USD with
valid local fake-provider charge references before mutation.

### Reproduction and run-local artifacts

From the repository root after starting the loopback harness as documented in its
README:

```sh
source ~/.nvm/nvm.sh && nvm use 24
node e2e/d06-pad-refunds/build.mjs
e2e/node_modules/.bin/playwright test \
  -c e2e/d06-pad-refunds/playwright.config.ts
```

Run-local artifacts are not committed/generated source:

- Results: `e2e/d06-pad-refunds/output/results.json`
- Screenshots, DB/service/provider snapshots: `e2e/d06-pad-refunds/output/results/`
- Primary recording snapshot: `e2e/d06-pad-refunds/output/recording-evidence.json`
- The annotated recording, selected screenshots and runtime report accompany
  the D06 PR/session evidence rather than being committed as generated source.

The parent scoped outline and shared grid containing-block fixes were rebuilt
with real production CSS before the final run. The 834px/200% document-overflow
assertion now passes; screen-reader header labels are retained. Both dialogs had
zero axe violations in the scoped scans. Parent/admin buttons meet the tested
24px minimum; normal buttons are 40px high and the parent modal icon is 36px,
below the recommended 44px target. Text reflow uses root text sizing, not browser
full-page zoom. Reduced-motion preference was emulated.

**Evidence boundaries:** imported production components/adapters and real B05
services/migrations/PGlite are exercised, but the identity cookie/permissions,
Next hooks/font loading, HTTP route dispatch/admin DTO and provider are synthetic.
This does not test deployed Next middleware/BFF/RBAC/cache behavior, live
admin-svc transport, Stripe sandbox/live payments, production historical data,
manual screen-reader use, real touch, native hardware or non-Chromium browsers.
No native Pad deposit surface was tested. D10 artifacts are separate and excluded.

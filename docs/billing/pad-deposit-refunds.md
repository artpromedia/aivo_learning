# AIVO Pad deposit refunds: server contract and D06 handoff (B05)

Status: implemented on the server. The frontend copy and state polish belong to Devin task D06.

## Canonical deposit state

The shared vocabulary lives in `@aivo/admin-contracts/pad-deposit`, which exports `PAD_DEPOSIT_STATES`, `derivePadDepositState`, `isPadDepositRefundable` and `PAD_DEPOSIT_STATE_LABEL`.

| State | Meaning | Refund action |
|---|---|---|
| `subscribed` | Admin only: a free sign-up with no reservation. | no |
| `payment_pending` | The deposit charge has not been confirmed. | no |
| `held` | The deposit is held. | yes |
| `canceled` | The charge failed or was canceled. | no |
| `refund_pending` | A refund was requested and the provider has not settled it. | no (operators: check status) |
| `refund_reconciling` | The provider outcome is unknown (timeout) and is being reconciled. | no (operators: check status) |
| `refund_failed` | The provider refused the last attempt. The money is still held. | yes (new attempt) |
| `refunded` | The provider confirmed the refund. | no |
| `refund_unverified` | Marked refunded before B05, with no provider evidence. | no |
| `unknown` | The stored status is unrecognised. | no |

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

| HTTP | Body | Meaning |
|---|---|---|
| 200 | `{ refunded: true, receipt }` | The provider confirmed the refund. |
| 202 | `{ refunded: false, receipt }` | The refund was requested; `receipt.state` is `refund_pending` or `refund_reconciling`. |
| 502 | `REFUND_FAILED` | The provider refused. The deposit is still held and can be retried. |
| 409 | `NOT_REFUNDABLE` | The deposit is not in a refundable state. |
| 409 | `PAYMENT_REFERENCE_MISSING` | No refundable payment reference; contact support. |
| 404 | `NOT_FOUND` | Missing reservation, or one owned by another account. The two cases are indistinguishable. |

Replay rules:

- A repeat request while a refund is in flight returns 202 with the same `refundId`. It does not call the provider again.
- After a 5xx or a network error the outcome may be uncertain. Re-read `GET /api/waitlist/reservations` before offering a retry.

## Operator: admin-svc via the platform-admin BFF

`POST /api/admin-svc/pad-waitlist/reservations/:id/refund` requires `billing:manage` and a body of `{ reason }`, where the reason is 3 to 500 characters.

| HTTP | Body |
|---|---|
| 200 | `{ ok: true, status: "refunded", outcome: "refunded", receipt }` |
| 202 | `{ ok: false, status: "refund_pending" \| "refund_reconciling", receipt }` |
| 502 | `{ status: "refund_failed", receipt }` |
| 409 | `not_refundable` or `payment_reference_missing` |
| 404 | Reservation not found. |
| 400 | `reason_required` |
| 504 | `{ status: "unknown", reread: true }`: the refund service was unreachable and the refund may have been requested. |
| 503 | `refund_service_unconfigured` |

`POST /api/admin-svc/pad-waitlist/reservations/:id/reconcile` requires `billing:manage`. It checks provider truth for a `refund_pending` or `refund_reconciling` row. It returns 200 when the refund is no longer in flight, and 202 when it is still in flight or another reconciler holds the lease.

`GET /api/admin-svc/pad-waitlist` returns rows where `status` is the canonical state or `subscribed`, plus `refundable` and `refund` (status, attempt, failureReason, requestedVia, requestedAt, confirmedAt). `kpis` now includes `refundsInFlight`.

## Done in this change (minimal, to keep the UIs truthful)

Parent panel (`apps/web/src/components/parent/PadDepositsPanel.tsx`):

- It now renders from `state` and `refundable`.
- The success toast appears only when `refunded === true`; otherwise it shows "Pending".
- New states map onto the existing four labels: in-flight, unverified and unknown show as Pending, and refund_failed shows as Held with the refund action.

Platform console (`PadWaitlistClient.tsx`):

- Chips use the canonical labels.
- The refund action is gated on `refundable`.
- In-flight rows offer "Check refund status".
- The confirm copy no longer says the deposit is refunded immediately.

## D06 work remaining (Devin)

1. Parent panel: add distinct, translated copy for `refund_failed`, `refund_pending`, `refund_reconciling`, `refund_unverified` and `unknown` in all locales, and stop folding them into the existing four labels.
2. Parent refund flow: on 202, show a pending-confirmation message, not "refunded". On a network error or 5xx, re-read before offering retry. On 502, keep the deposit held and say the provider refused.
3. Platform console: show `refund.failureReason`, the attempt and `requestedVia`. Show the `refundsInFlight` KPI. Handle 504 `reread` by reloading the row, not by offering another refund.
4. Browser tests for each state chip and the 200, 202, 502 and 504 flows. Native: none (no native deposit surface exists).

## Evidence

Every result below is local contract evidence. None of it was produced against a real payment provider.

| Suite | Tests | Backing |
|---|---|---|
| `apps/web/src/server/__tests__/pad-deposit-refunds.test.ts` | 20 | PGlite with a fake provider ledger |
| `apps/web/src/server/__tests__/pad-refund-gateway.test.ts` | 5 | Stripe error and status classification |
| `apps/web/src/server/__tests__/pad-waitlist.test.ts` | 9 | Existing suite, updated |
| `services/admin-svc/tests/pad-deposit-refund.test.ts` | 6 | Real Postgres 16, with the web migrations applied |
| `packages/admin-contracts/src/pad-deposit.test.ts` | 6 | Pure contract tests |

A Stripe sandbox run, and the historical audit against production data, are still to do.

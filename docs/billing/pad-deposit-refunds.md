# AIVO Pad deposit refunds: server contract and D06 handoff (B05)

Status: server contract (B05) and frontend states and flows (D06) are implemented.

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

## D06: implemented

Parent panel (`apps/web/src/components/parent/PadDepositsPanel.tsx`, presentation in `padDepositPresentation.ts`):

- Every canonical state has its own label, and each unsettled or uncertain state has an explanation line. Labels: Payment processing, Held, Canceled, Refund pending, Confirming refund, Refund declined, Refunded, Refund being verified, Status unavailable.
- "Refunded" appears only for a provider-confirmed refund.
- The refund button follows `refundable`. After a declined refund it reads "Try refund again".
- Refund answers are reported as what is known, and the list is re-read after every answer:

| Answer | Message |
|---|---|
| 200 | Refunded |
| 202 | Requested; shows as refunded once the provider confirms |
| 502 `REFUND_FAILED` | Declined; the deposit is still held |
| 409 `PAYMENT_REFERENCE_MISSING` | Contact support |
| 409 `NOT_REFUNDABLE`, 404 | The deposit changed; refreshed |
| Network error, timeout, other 5xx | Couldn't confirm; check the status before trying again |

- The new copy is in `messages/en.json` only. Other locales fall back to English at runtime until the i18n pipeline (`i18n:mt` or Crowdin) backfills them.

Platform console (`apps/platform-admin/src/app/platform/pad-waitlist/`, outcome logic in `src/lib/platform-api/pad-waitlist.ts`):

- Status chips use the canonical labels. Under each chip, the row shows the refund attempt, the channel (parent, operator or legacy) and the failure reason.
- The refund action is gated on `refundable`. A declined refund offers "Retry refund"; in-flight rows offer "Check refund status".
- Every outcome reloads the grid and the stat strip:

| Answer | Shown as |
|---|---|
| 200 | Confirmed |
| 202 | Waiting on the provider |
| 502 | Declined; still held |
| 504 or network error | Couldn't confirm; re-read before trying again |
| 503 | Not configured; nothing was sent |
| 409 | Changed, or no payment reference |

- The "Deposits held" card shows the number of refunds waiting on the provider and turns amber while any are in flight.
- The CSV export adds a `refund_detail` column.

Not done: browser end-to-end runs for these flows. There is no native deposit surface.

## Evidence

Every result below is local contract evidence. None of it was produced against a real payment provider.

| Suite | Tests | Backing |
|---|---|---|
| `apps/web/src/server/__tests__/pad-deposit-refunds.test.ts` | 20 | PGlite with a fake provider ledger |
| `apps/web/src/server/__tests__/pad-refund-gateway.test.ts` | 5 | Stripe error and status classification |
| `apps/web/src/server/__tests__/pad-waitlist.test.ts` | 9 | Existing suite, updated |
| `services/admin-svc/tests/pad-deposit-refund.test.ts` | 6 | Real Postgres 16, with the web migrations applied |
| `packages/admin-contracts/src/pad-deposit.test.ts` | 6 | Pure contract tests |
| `apps/web/src/components/parent/PadDepositsPanel.test.tsx` | 5 | jsdom render with the real English catalog |
| `apps/platform-admin/src/lib/platform-api/__tests__/pad-waitlist.test.ts` | 6 | DTO normalisation and outcome copy |

A Stripe sandbox run, and the historical audit against production data, are still to do.

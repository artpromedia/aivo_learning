# AIVO Pad deposit refunds: reconciliation and historical audit

Scope: refundable AIVO Pad reservation deposits (`pad_reservations`) only. Merchandise orders, subscriptions and learner rewards use other resources and are out of scope.

## How a refund works now (B05)

One operation per reservation lives in `pad_deposit_refunds` (owned by apps/web, migration 0067). Parents (`POST /api/waitlist/reservations/:id/refund`) and platform operators (admin-svc, forwarded to `POST /api/internal/pad-deposits/:id/refund`) share it.

1. **Claim.** Under row locks the reservation moves `held → refund_pending` and the operation is recorded as `requested`, with attempt n and provider key `pad-refund:<code>` (attempt 1) or `pad-refund:<code>:a<n>`.
2. **Send.** The gateway refund call uses the amount, currency and payment reference stored on the deposit.
3. **Apply.** Provider truth is recorded:
   - `succeeded`: the operation succeeds and the reservation becomes `refunded`.
   - `pending`: the operation is `pending`.
   - `failed`: the operation fails and the reservation returns to `held`.
   - timeout or ambiguous error: the operation is `reconciling`.
4. **Reconcile.** In-flight operations are resolved by looking the refund up at the provider. A `not_found` re-sends under the **same** key, which the provider deduplicates.

The reconciler runs inside every web pod:

| Variable | Default | Meaning |
|---|---|---|
| `PAD_REFUND_RECONCILER` | `on` | Set to `off` to disable. |
| `PAD_REFUND_RECONCILE_INTERVAL_MS` | 300000 | Interval between passes; the floor is 30000. |
| `PAD_REFUND_RECONCILE_MIN_AGE_MS` | 120000 | How long an operation must be untouched before a pass picks it up. |

Each operation is leased in the database, so concurrent pods never act on the same row.

## Required configuration

- admin-svc `WEB_INTERNAL_URL`: the in-cluster web BFF base URL, for example `http://web-learner:3000`. Without it in production, operator refunds answer `503 refund_service_unconfigured` and nothing is sent.
- Both services: the same `INTERNAL_SERVICE_TOKEN`.
- Web: `STRIPE_SECRET_KEY` for live Stripe refunds and lookups.
- Live Razorpay and M-Pesa have no refund call yet. With live credentials set, their refunds report `failed: provider_refund_unsupported` and the deposit stays held. Refund those deposits in the provider dashboard, then record the outcome through the manual repair below.

## Stuck or uncertain refund

1. In the platform console (AIVO Pad waitlist), find rows showing **Refund pending** or **Refund reconciling**, then use **Check refund status**. This calls the same leased reconcile step. It never sends a refund under a new key.
2. If a row stays reconciling, read `failure_reason` on its `pad_deposit_refunds` row and its `pad_deposit_refund_attempts`:
   - `provider_lookup_unavailable`: Stripe could not be reached. Retry later.
   - `provider_lookup_unsupported`: the gateway has no lookup. Check the PSP dashboard and follow the manual repair.
   - `gateway_unavailable`: the reservation names an unknown gateway. Investigate the data.
3. Never set `pad_reservations.status` to `refunded` by hand without provider evidence.

## Historical audit (rows refunded before B05)

Before B05 the platform-admin refund endpoint set `refunded` **without calling the payment provider**. Migration 0067 records every row that was already `refunded` as a `legacy` operation with status `unverified`. Parent and admin reads show those rows as **Refund unverified**.

From `apps/web`, with production `DATABASE_URL` and `STRIPE_SECRET_KEY`, run the report:

```bash
pnpm tsx scripts/pad-refund-audit.ts > pad-refund-audit.json
```

The script never sends a refund. Each row gets one finding:

| Finding | Meaning | Proposed repair |
|---|---|---|
| `provider_confirmed` | The provider holds a succeeded refund for the payment. | Re-run with `--apply` to record the evidence (operation → succeeded). |
| `provider_pending` | The provider refund has not settled. | Re-run later. |
| `provider_refund_failed` | The provider's refund failed, but the row says refunded. | Discrepancy: manual repair. |
| `no_provider_refund` | The row says refunded, but the provider has no refund. | Discrepancy: manual repair. |
| `sandbox_reference` | The payment reference is a sandbox ref (`sbx_…`), so no money moved. | Close as sandbox. |
| `missing_payment_reference` | No payment reference is stored. | Reconcile from PSP records. |
| `lookup_unavailable` | The gateway has no lookup (Razorpay, M-Pesa) or the lookup failed. | Verify in the PSP dashboard. |

To record evidence for provider-confirmed rows only, run:

```bash
pnpm tsx scripts/pad-refund-audit.ts --apply
```

### Manual repair for a discrepancy

No automated step sends money for a historical discrepancy. For each `no_provider_refund` or `provider_refund_failed` row:

1. Confirm the payment and refund state in the PSP dashboard.
2. Confirm with the depositor, through support, whether they still expect a refund.
3. If money is still held and a refund is owed, a billing operator with `billing:manage` restores the reservation to `held` and sets the legacy operation to `failed`, both in one reviewed SQL change recorded in the change log with the ticket id. The deposit then shows **Refund failed**, and the normal refund action sends it through the provider with a new attempt key.
4. If the PSP shows the money was returned outside Aivo, record that refund id on the operation (`status = 'succeeded'`, `provider_refund_id`, `confirmed_at`) in the same reviewed way.

## Audit events

Web `audit_events`, with resource `pad-reservation:<id>`:

| Event | Written when |
|---|---|
| `pad_deposit_refund_requested` | A refund is claimed. |
| `pad_deposit_refund` | The provider confirms the refund. This is the same event name used before B05, but it is now only ever written on confirmation. |
| `pad_deposit_refund_pending` | The provider accepted the refund but has not settled it. |
| `pad_deposit_refund_failed` | The provider definitively refused. |
| `pad_deposit_refund_reconciling` | The outcome is unknown and awaits reconciliation. |
| `pad_deposit_refund_blocked` | The payment reference is missing or invalid. |
| `pad_deposit_refund_evidence_recorded` | The historical audit recorded provider evidence with `--apply`. |

admin-svc `admin_audit_log`:

| Event | Written when |
|---|---|
| `pad.deposit_refund_requested` | Before forwarding, with the operator's reason. |
| `pad.deposit_refunded` | Only when the returned state is `refunded`. |
| `pad.deposit_refund_outcome` | Any other returned state. |
| `pad.deposit_refund_forward_failed` | The web BFF was unreachable. The outcome is unknown, so re-read before retrying. |

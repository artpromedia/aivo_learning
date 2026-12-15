# Gate B Proposal 9 — Coupons, Maker-Checker, Second-Person Approval, and Finance Reads (D18: MK-3, MK-4, MK-15, OPS-11)

**Status:** Gate B proposal (no product code, no migration applied).
**Phase 0 baseline:** T1 (`bfc92ef43`), T8 (`9a9193389`), T14 (`ad7bc6097`) already enforce checkout discount consumption, tenant-admin provisioning validation, step-up, `Idempotency-Key`, universal `DISCOUNT` campaign gate, and awaited `auditDelivered`.
**Owner decisions applied:**
- **Choice 4 (maker-checker):** Marketing requests coupons and drafts price campaigns; Finance approves and issues. No single person creates a live discount.
- **Choice 6 (second-person threshold):** Second-person approval is required for **every 100% discount code**, **every provisioning code batch**, and **every refund or code batch with face value / cap above USD 500** (`50000` cents).
- **Choice 13 (Stripe codes):** Setting `allow_promotion_codes: false` at `stripe.ts:635` and `:1104` is **held** until Finance confirms no Stripe dashboard promotion code is currently active.

## 1. What the screen shows without it
- Marketing has no workflow to submit coupon requests; Finance has no maker-checker queue or second-person approval gate above USD 500.
- Price campaign publisher is not checked against the drafter (MK-15).
- Refunds, invoices, and revenue reads are split off the console's default path and MRR lacks currency labeling (OPS-11, OPS-12).

## 2. Smallest option (recommended)
- Add `coupon_requests` table (`draft -> pending_approval -> approved_first -> issued | rejected`) where `MARKETING` submits requests, `FINANCE` approves & issues (`approver_id !== requester_id`), and any request matching Choice 6 (`percent_off === 100`, `type === 'PROVISIONING'` batch, or `estimated_max_value_cents > 50000`) requires a distinct second `FINANCE`/`PLATFORM_ADMIN` approver (`second_approver_id !== requester_id && second_approver_id !== first_approver_id`).
- Enforce `drafter_id !== publisher_id` on `POST /api/billing/admin/campaigns/:id/publish` (MK-15).
- Add two-person approval on `POST /api/billing/admin/refunds` whenever `amountCents > 50000` (USD 500), with step-up (`billing:refund`), `Idempotency-Key`, and a persisted receipt (`refund_receipts` / operation receipt).
- Expose refunds, invoices, and revenue (with explicit ISO 4217 `currency` on every money amount and MRR) on the console's default `billing-svc` BFF path.

## 3. Schema changes (Gate B)
- New table `coupon_requests (id uuid PK, requester_id uuid, request_kind text, payload jsonb, estimated_value_cents int, requires_second_person boolean, first_approver_id uuid, first_approved_at timestamptz, second_approver_id uuid, second_approved_at timestamptz, status text, issued_coupon_ids text[], receipt_id uuid, created_at timestamptz)`.
- New table `refund_approvals (id uuid PK, invoice_id text, amount_cents int, currency text, requester_id uuid, approver_id uuid, status text, stripe_refund_id text, idempotency_key text UNIQUE, created_at timestamptz)`.
- Additive column `created_by uuid` check on `billing_price_campaigns` (already exists or backfilled) enforced at publish time (`publisher_id !== created_by`).

## 4. Routes, permissions, and refusal tests
| Route | Permission | Scope | Refusal test |
| --- | --- | --- | --- |
| `POST /api/billing/admin/coupon-requests` | `price_campaigns.draft` (`MARKETING`, `PLATFORM_ADMIN`) | Platform billing | `SUPPORT`/`SALES` -> `403`. |
| `POST /api/billing/admin/coupon-requests/:id/approve` | `billing.manage` (`FINANCE`, `PLATFORM_ADMIN`) + step-up (`config:update`) + `Idempotency-Key` | Request row | Requester approving own request -> `403 self_approval_forbidden`; same approver twice on >USD 500 / 100% / provisioning batch -> `403 distinct_second_approver_required`; missing step-up -> `401`; missing idempotency key -> `428`. |
| `POST /api/billing/admin/campaigns/:id/publish` | `billing.manage` + step-up | Campaign row | Drafter publishing own campaign -> `403 drafter_cannot_publish` (MK-15). |
| `POST /api/billing/admin/refunds` | `billing.manage` + step-up (`billing:refund`) + `Idempotency-Key` | Invoice/tenant | Refund > `50000` cents without distinct second approver -> `202 pending_second_approval` (never calls Stripe until second approver signs). |

## 5. Audit, receipts, and personal data
- **Audit & receipts:** Every approval, issue, publish, and refund awaits `emitBillingAudit` (`auditDelivered` returned) and stores an idempotent receipt with actor(s), amount, currency, reason, and external ID.
- **Personal data:** Marketing sees aggregate redemption counts and masked metrics only — never parent emails or learner names.

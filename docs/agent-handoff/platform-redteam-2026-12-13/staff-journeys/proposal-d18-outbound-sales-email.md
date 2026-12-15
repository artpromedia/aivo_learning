# Gate B Proposal 5 — Outbound Sales Email & Quote Delivery (D18: SJ-2, SJ-3)

**Status:** Gate B proposal (no product code, no migration applied).
**Owner decisions applied:** **Choice 11:** Sales sends email one at a time from a lead or deal through `comms-svc`, logged as an outreach activity, honouring suppression/opt-outs. **No bulk sends.**

## 1. What the screen shows without it
- Sales cannot email a prospect from a lead or deal inside the console, and "Issue to customer" on a quote changes status without sending a quote document or storing a delivery receipt.

## 2. Smallest option (recommended)
- Add `POST /api/admin-svc/sales/leads/:id/email` (and `/deals/:id/email`) sending a single 1-to-1 message via `comms-svc` (max 1 recipient, rejecting arrays/CC lists > 1 to enforce Choice 11 no-bulk), checking `lead_submissions.opted_out_at` and `comms-svc` suppression list before enqueueing, and recording a `sales_activities` row (`type = 'email'`) + `comms_outbox_id` in one transaction.
- On quote issue (`POST /api/admin-svc/sales/quotes/:id/issue`), generate a versioned quote document summary (HTML/PDF payload hash + line items + terms), send via `comms-svc` (`sales_quote_issued`), and persist `quote_delivery_receipt` (`outbox_id`, `sent_at`, `recipient_masked`, `document_sha256`, `delivery_status`).

## 3. Schema changes (Gate B)
- Additive columns on `sales_quotes`: `document_sha256 text`, `delivery_outbox_id uuid`, `delivered_at timestamptz`, `delivery_status text`.
- Additive column on `sales_activities`: `comms_outbox_id uuid`.

## 4. Routes, permissions, and refusal tests
| Route | Permission | Scope | Refusal test |
| --- | --- | --- | --- |
| `POST /api/admin-svc/sales/leads/:id/email` | `sales.manage` (`SALES`, `PLATFORM_ADMIN`) | Single lead | Opted-out / suppressed recipient -> `409 recipient_opted_out`; >1 recipient -> `400 bulk_send_forbidden`; `MARKETING`/`SUPPORT` -> `403`. |
| `POST /api/admin-svc/sales/quotes/:id/issue` | `sales.manage` + step-up (`sales:quote_issue`) + `Idempotency-Key` | Single quote | Missing step-up -> `401`; missing idempotency key -> `428`; `comms-svc` outage leaves `delivery_status = 'failed'` (never claims delivered). |

## 5. Audit, personal data, and PR fit
- **Audit:** Atomic `admin_audit_log` + `audit_events` row (`sales.email.sent`, `sales.quote.issued`) with actor, role, target, reason, outbox ID, outcome.
- **Personal data:** Recipient email masked in outbox reads for non-support/super roles (T2); suppressed addresses never sent.
- **Receipts & idempotency:** Quote issue is a commercial/money-adjacent commitment carrying step-up, `Idempotency-Key`, and stored delivery receipt.

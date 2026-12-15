# Gate B Proposal 6 — Pilot Lifecycle & District Launch (D18: SJ-6, SJ-7, SJ-12, SJ-13)

**Status:** Gate B proposal (no product code, no migration applied).
**Phase 0 baseline:** T4 (`370589533`) fixed the `{ pilots }` envelope and `Active`/`Expired` tabs.

## 1. What the screen shows without it
- Pilots stop at creation: Sales cannot link a pilot to a lead/deal, record goals or check-ins, extend, end early, or convert it to a paid subscription.
- Paid orders are stamped as pilots (`sales/fulfillment.ts:228`, `pilot-provisioning.ts:154,177,193`), distorting conversion metrics (`trial-conversion.ts:73-77`).
- District launch orders hide `districtId`, conflate invitation delivery with pilot creation, and cannot resend failed invitations.

## 2. Smallest option (recommended)
- Add `engagement_type text NOT NULL DEFAULT 'paid'` (`'pilot' | 'paid'`) to `subscriptions` / `sales_orders` so paid orders stop masquerading as pilots and `trial-conversion.ts` counts only `engagement_type = 'pilot'`.
- Build pilot lifecycle routes on top of PR #582 (B10d pilot decisions): link `lead_id`/`deal_id`, store `pilot_goals` and `pilot_checkins`, and add `extend`, `end`, and `convert` actions (each audited and idempotent).
- Return `districtId` and a separate `invitation: { status, maskedEmail, sentAt, outboxId, canResend }` object on pilot and order responses, plus `POST /api/billing/admin/pilots/:id/resend-invitation`.

## 3. Schema changes (Gate B)
- Additive columns on `subscriptions` / `sales_orders`: `engagement_type text NOT NULL DEFAULT 'paid'`, `lead_id uuid`, `deal_id uuid`, `pilot_goals jsonb`.
- New table `pilot_checkins (id uuid PK, subscription_id uuid FK, author_id uuid, summary text, health text, next_step text, created_at timestamptz)`.

## 4. Routes, permissions, and refusal tests
| Route | Permission | Scope | Refusal test |
| --- | --- | --- | --- |
| `POST /api/billing/admin/pilots/:id/checkins` | `sales.manage` (`SALES`, `PLATFORM_ADMIN`) | Pilot's tenant | `MARKETING`/`SUPPORT` -> `403`. |
| `POST /api/billing/admin/pilots/:id/extend` & `/end` & `/convert` | `sales.manage` (`extend`/`end`), `billing.manage` + step-up (`convert`) | Pilot's tenant | Converting without `billing.manage` + step-up -> `403`/`401`; extending an ended pilot -> `409`. |
| `POST /api/billing/admin/pilots/:id/resend-invitation` | `sales.manage` or `support.manage` | Pilot's tenant | Returns invitation delivery status separately from pilot status; `comms-svc` failure returns `invitation.status = 'failed'`. |

## 5. Audit, personal data, and PR fit
- **Audit:** `emitBillingAudit` (awaited, delivery reported) + `audit_events` for every lifecycle transition and invitation resend.
- **Personal data:** Order/pilot views return masked admin email (`a***@***edu`) for non-support/super roles.
- **Fit with open PRs:** Directly extends B10d (PR #582) pilot decisions and RT-08 fulfillment.

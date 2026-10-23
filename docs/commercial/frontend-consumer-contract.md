# Commercial frontend ↔ backend contract (2026-10-23 red-team)

The backend contract is
[`docs/redteam-2026-10-23-backend-remediation.md`](../redteam-2026-10-23-backend-remediation.md)
(branch `claude/epic-ritchie-3erfb5`). This file records what the frontend
consumes from it, and which surfaces stay **fail-closed** ("not available
yet", no data shown) because their backend is explicitly out of scope there
(P2: RT-08, RT-09 delegation, RT-10).

## Live contracts consumed

| Surface | Route | Fields / codes the UI uses |
| --- | --- | --- |
| Household quote (`AddLearnerJourney`) | `POST /api/billing/learners/:learnerId/price-preview` with `campaignCode` | `campaignEvaluation: { code, eligible, reason, selectedOffer, discountPercent, firstChargeDiscountCents, firstChargeNetAmountCents, renewalNetAmountCents, explanation }`. Campaign line + first charge + renewal shown only when `selectedOffer === "campaign"`; otherwise `reason` (`household_discount_selected`, `household_pending_verification`, `not_found`, `not_a_price_campaign`, `inactive`, `not_active_yet`, `expired`, `exhausted`, `customer_restricted`) is explained. A new preview id resets consent. |
| Household checkout | `POST /api/billing/learners/:learnerId/checkout` | 409 `code: "campaign.<reason>"` (e.g. `campaign.exhausted`) → "nothing was charged", consent reset, fresh quote. |
| Post-checkout status (`CheckoutStatusPanel`) | `GET /api/billing/households/mine/summary` | "Plan active" only when the learner's row has `status` `active`/`trialing`; `pending_provider`, `past_due` or no row stay pending. The provider redirect is never treated as payment. |
| Coupon redemption (`CouponRedemptionCard`) | `POST /api/billing/coupons/redeem` | DISCOUNT → `status: "reserved"`, `reservationExpiresAt`, `alreadyReserved`: shown as "Discount reserved — applied at checkout, counts once payment is confirmed". `customer_restricted` / `per_user_limit_reached` explained. |
| District deploy-to-schools (`/admin/district/deployment`) | `GET /api/billing/:tenantId/pool`, `POST /api/billing/:tenantId/allocate` (`to_tenant_id`, `count`, `effective_at`) | `pool.total` / `allocated` / `future_committed` / `used` / `available` shown as five separate numbers (all-or-nothing); `pending[]` as scheduled moves; `exceptions[]` as an alert. 409 `seats.capacity_conflict`, 422 `scope.school_not_in_district`, 403 explained. School picker is the district's canonical list (`GET /api/district/schools`). |
| Care-team invite send (team page) | `POST /api/learners/:learnerId/team/:role/invite` | `emailDelivery.status` `sent` / `pending` / `failed` (missing = queued, never sent). Denials: `LEARNER_RELATIONSHIP_{LIMIT_REACHED,CONTRACT_LIMIT_REACHED,ROLE_NOT_INCLUDED,SUBSCRIPTION_INACTIVE,ORG_ASSIGNMENT_REQUIRED}`, `policy.denied_seat_limit`, `scope.school_not_assigned`, `scope.organization_mismatch`. The team list is re-read from the server after a send. |
| Invite accept (web + mobile) | `POST /api/access/invitations/:id/accept` | `policy.denied_email_unverified` → verify email; `policy.denied_recipient_mismatch` → wrong account; `policy.denied_seat_limit` → no seat, invitation still pending. |

## Fail-closed until the backend ships (proposed shapes; backend names win)

- **Price campaign console** (platform-admin `/platform/coupons/campaigns`):
  `billing/api/billing/admin/campaigns` (list/create, `/:id/{publish,revoke,sync}`
  with `expectedVersion`) and `billing/api/billing/admin/campaign-templates`.
  Outcome metrics must come from consumed reservations / ledger "succeeded"
  rows (RT-01), never redeem counts.
- **Sales deal / quote / order workspace** (RT-08), platform-admin
  `/platform/leads/:leadId/deal`: `admin-svc` `leads/:leadId/deals`,
  `sales/price-options`, `deals`, `deals/:id/quotes`, `quotes/:id/issue`,
  `orders/:id/fulfillment/retry`. CRM "won" is shown as distinct from
  commercial authorization, fulfillment and activation.
- **School-side rollout and delegation** (RT-09): school readiness, admin
  nomination, roster blockers and allocation cancel/amend have no backend yet,
  so the district page shows only the seat-pool truth above.
- **Existing-account mixed-license accept completion** (RT-10): unchanged.

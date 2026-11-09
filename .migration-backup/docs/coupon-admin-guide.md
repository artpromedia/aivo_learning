# Coupon Admin Guide (Platform Admin Console)

_Last updated: 2026-07-02_

Console: **`/platform/coupons`** ("Coupons & promotions", Tenancy & billing
group). RBAC: `super` and `finance` operators manage; `sales` reads
(read-only pill shown, mutating controls hidden). The server gate is
`BillingRead` for visibility; every mutation is re-authorized by billing-svc's
own PLATFORM_ADMIN check — the console can never out-privilege the backend.

Everything on this page is backed by billing-svc's canonical store; there are
no client-side-only actions and no no-op buttons.

## The console at a glance

- **Stat strip** — codes (total/active), successful redemptions, failed
  attempts (with the top failure reason), campaign count. All from the
  redemption-ledger analytics endpoint.
- **Table** — every code with type badge (Pilot access / Subscription grant /
  Discount), grant summary, redemptions vs cap, lifecycle badge, expiry.
  Tabs filter by type and Disabled. Lifecycle badges are derived from server
  state: `active`, `scheduled` (starts_at in the future), `expired`,
  `exhausted`, `disabled`.
- **Row click** → detail drawer.

## Create a single code ("New coupon…")

1. **Code** — 2–64 chars, `A–Z 0–9 - _` (uppercased as you type).
2. **Coupon type**:
   - *Pilot access* (PROVISIONING) — tier, plan, seat limit, duration days.
     Redemption sets the tenant's licensing tier + seat cap and inserts the
     ACTIVE pilot subscription.
   - *Subscription grant* (SUBSCRIPTION) — duration days of direct access
     (scholarships, sponsored families, manual grants).
   - *Discount* (DISCOUNT) — checkout percentage (1–100).
3. **Limits** — max redemptions (blank = unlimited), max per user.
4. **Window** — starts / expires dates. A future start shows as `scheduled`
   and rejects redemption with `not_active_yet` until it opens.
5. **Campaign** — free-form grouping key; drives the analytics roll-ups
   (use it to distinguish scholarships / partner campaigns / launch offers).
6. **Assigned email** (optional) — email-binds the code: only that account
   can redeem it. Public validation reveals *that* the code is bound, never
   to whom.

Duplicate codes are rejected (`duplicate_code`); server-side validation
mirrors every rule above (the dialog is a convenience, not the enforcement).

## Bulk generate ("Bulk generate…")

Mints 1–500 **unique high-entropy** codes (`PREFIX-XXXXXXXXXX`, 31-char
unambiguous alphabet via `crypto.randomInt`). Bulk codes default to
**single-use** unless you set a different max.

- **Email assignment (CSV import)** — paste one email per line (or
  comma/semicolon separated). The count must match 1:1; each code is bound to
  its row's address. Invalid addresses and count mismatches are rejected
  before anything is created.
- **One-time export** — the result view is the only time the batch is shown
  together: copy all, or download as CSV. Individual codes stay readable on
  the codes list (platform admins are the distribution channel). The audit
  trail records batch metadata (count/prefix/campaign) — never the codes.

## Detail drawer

- Grant summary, redemption count vs cap, per-user cap, window, email-binding
  notice, description.
- **Redemption ledger** — every attempt, succeeded and failed, with the
  failure reason (`exhausted`, `expired`, `email_mismatch`,
  `per_user_limit_reached`, `not_active_yet`, `inactive`) and the attempting
  account's email. Loading/empty/error states are explicit; failures render
  as reason badges, not generic errors.
- **Disable code…** — two-step confirm. Deactivation is soft: future
  validation/redemption is blocked immediately (`inactive`), history and
  already-granted entitlements are preserved. Re-enabling requires creating a
  new code (deliberate — a killed code stays killed).

## What disabling does and does not do

| | Effect |
|---|---|
| New validations | rejected (`inactive`) |
| New redemptions | rejected (`inactive`) |
| Already-granted entitlements | **preserved** — access granted before the kill continues until its own `current_period_end`, at which point read-time expiry ends it (see [coupon-promotion-system.md](coupon-promotion-system.md) § Entitlement enforcement) |
| Ledger/audit history | preserved forever |

To revoke *granted access* (not just the code), adjust the tenant's
subscription from the Subscriptions console — coupon disabling is
intentionally not a bulk access-revocation tool.

## Pilots vs coupons

Organization pilots are normally provisioned from **`/platform/pilots`**
(one step: tenant + entitlement + seats + first-admin invite; the pilot's
single-use PROVISIONING coupon is minted and redeemed server-side in the same
transaction). Use `/platform/coupons` when you need *distributable* codes:
parent/family pilots, sponsored cohorts redeeming self-serve, partner
campaigns, discounts. Pilot coupons appear in this console too (they're the
same store), including their redemption ledger.

## Audit trail

Every create / bulk-generate / disable lands on two trails:

1. billing-svc's `audit_events` (`billing.coupon.created` / `.disabled`,
   bulk batches as `action: bulk_generate` metadata).
2. admin-svc's `admin_audit_log` with the operator's identity
   (`billing.coupon.created` / `.bulk_created` / `.disabled`) — SOC2
   evidence of *who* did it from the console.

Redemptions and validations are audited by billing-svc as they happen
(`billing.coupon.redeemed`, `billing.coupon.validated` with result + caller
IP/UA), and every attempt lands on the durable redemption ledger.

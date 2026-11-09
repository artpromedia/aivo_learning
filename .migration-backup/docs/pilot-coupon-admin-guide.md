# Pilot Coupon Admin Guide

_Last updated: 2026-07-02_

Operator playbook for granting pilot access. General coupon-console mechanics
(all types, bulk generation, CSV binding, disabling, ledger) are in
[coupon-admin-guide.md](coupon-admin-guide.md) — this page is the
pilot-specific decision guide.

## Which tool for which pilot

| You want | Use |
|---|---|
| A district / school / NGO / nonprofit / foundation pilot with a known first admin | **`/platform/pilots` → New pilot…** — creates the org tenant, seats, entitlement, and the first-admin email invite in one atomic step |
| A code the org signs itself up with | **`/platform/coupons` → New coupon** (type: Pilot access) — hand the code to the org contact |
| A family pilot (one parent) | New coupon, Pilot access, seat limit = family size, optionally email-bound to the parent |
| A sponsored cohort (N families) | **Bulk generate** N single-use Pilot-access codes with the sponsor's email list pasted 1:1; tag the `campaign` with the sponsor |
| Extending / upsizing a running pilot | `/platform/subscriptions` → provision (same entitlement write; the pilot keeps its tenant and data) |
| Killing a leaked code | Coupon drawer → **Disable code…** (immediate; granted access unaffected — see below) |

## Creating a pilot via the wizard

1. `/platform/pilots` → **New pilot…**
2. Organization type (district / nonprofit / foundation), name, first admin
   name + email, seat limit (default 50), duration days (default 180 in the
   dialog; API default 90).
3. Create (step-up `pilot.create` will interpose if your session isn't
   elevated). Field-level errors anchor to the offending input (e.g. a
   staff/admin email is rejected as the first-admin address).
4. The pilot appears immediately in the table with live diagnostics; the
   drawer shows plan/tier, seats used/remaining, learners created,
   parents/therapists onboarded, the auto-minted coupon + its single
   redemption, and expiry.

The wizard is atomic: if billing provisioning fails, the org tenant is rolled
back — you will never find a half-provisioned pilot.

## Creating pilot codes in the coupon console

Type **Pilot access** with:

- **Tier / plan**: `enterprise` unless the pilot agreement says otherwise.
- **Seat limit**: the learner cap the entitlement will set on the tenant.
- **Duration (days)**: access length from the moment of *redemption* (not
  creation).
- **Max redemptions**: 1 for org codes (one tenant), N for family-pilot
  campaign codes where each family redeems for its own tenant.
- **Max per user**: 1 (a family never needs to redeem twice — re-submits are
  idempotent anyway).
- **Window**: `starts_at` for coordinated launches (code shows `scheduled`
  until then), `expires_at` as the redemption deadline. Grant length is
  governed by duration days, not the code window.
- **Email binding / bulk CSV**: for sponsored cohorts, so a forwarded code is
  useless to anyone but the intended family.
- **Campaign**: always set it (`district-pilots-2026`, `sponsor-acme`, …) —
  it's the analytics roll-up key.

## Watching a pilot

- **Pilots console**: seat utilization bar, learners created, onboarding
  counts, expiry countdown, status (`active`/`expired`).
- **Coupon drawer ledger**: every redemption attempt incl. failures
  (`email_mismatch` = someone forwarded a bound code; `exhausted` = more
  demand than seats — consider a follow-up campaign).
- **Analytics strip**: failed-attempt spikes are your early abuse signal.

## End-of-pilot

Nothing to operate: access ends at the entitlement's `current_period_end`
(read-time enforcement), dashboards show `expired`, and all learner data
survives. Renewal/conversion = re-provision the tenant from the
Subscriptions console. Deactivating the pilot's coupon is only needed if the
*code* leaked — it doesn't end granted access early by design.

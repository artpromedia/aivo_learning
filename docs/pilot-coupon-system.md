# Pilot Coupon System

_Last updated: 2026-07-02_

How pilots get full platform access through coupon codes. This doc covers the
pilot-access subset; the full engine (all coupon types, data model, endpoint
reference) lives in [coupon-promotion-system.md](coupon-promotion-system.md).

## What a pilot coupon is

A `PROVISIONING`-type code in the canonical `billing_coupons` store. Redeeming
one executes the **shared entitlement write** (`provisionTenantEntitlement`,
also used by admin subscription provisioning — the money/seat path can never
drift):

1. `tenants.licensing_tier` ← the code's `grants_tier` (e.g. `enterprise`)
2. `tenants.seat_limit` ← `grants_seat_limit` (learner-creation cap)
3. An **ACTIVE `subscriptions` row** with
   `current_period_end = now + grants_duration_days` and provenance metadata
   (`couponCode`, `provisionedBy: "coupon" | "pilot"`, UTM attribution)
4. A durable ledger row + `billing.coupon.redeemed` audit event

That subscription is what the entitlement resolver reads: pilot learners
resolve to enterprise all-access (tutor, homework tutor, baseline,
learning-brain, IEP where included, dashboards, team invitations) until the
period ends. Expiry is enforced at **read time** — an expired pilot loses
access without any sweep or webhook (see the expiry section of the main doc).

## Supported pilot shapes

| Pilot | Path |
|---|---|
| District / school pilot | Pilot wizard (below) or a distributable PROVISIONING code |
| NGO / nonprofit / foundation pilot | Pilot wizard with org type `nonprofit`/`foundation` (sponsor-org tenant type + admin role) |
| Parent / family pilot | Distributable or email-bound PROVISIONING code, redeemed on the parent plan page |
| Sponsored learner cohort | Bulk email-bound codes (one per family), campaign-tagged |
| Teacher-led pilot | Org pilot + care-team/classroom provisioning inside the tenant |
| Therapist/specialist pilot access | Care-team invitation into a pilot learner (access rides the learner's pilot entitlement) |

Learners never redeem codes directly — their access always derives from the
tenant's entitlement (age-appropriate by design).

## The pilot wizard (operator path)

`/platform/pilots` → "New pilot…" — one atomic step orchestrated by
identity-svc (`POST /api/admin/pilots`, PLATFORM_ADMIN + step-up
`pilot.create`, rate-limited 10/hour):

1. Insert the bare org tenant (district/nonprofit/foundation).
2. Call billing-svc `POST /api/billing/internal/pilots/provision`
   (service-token gated): mints a deterministic single-use coupon
   `PILOT-<8char>`, `max_redemptions=1`, and redeems it for the tenant in one
   transaction via the shared write. **Idempotent** on (tenant, code) — a
   re-run returns the existing entitlement, never double seats.
3. On success: `district.created` audit + first-admin email invite.
   On billing failure: the bare tenant is **deleted** — no half-provisioned
   pilots.

Defaults: 50 seats, 90 days, tier/plan `enterprise` (all overridable in the
wizard).

## The distributable-code path (self-serve)

Platform admin creates codes in `/platform/coupons` (single, or bulk with 1:1
email binding for sponsored cohorts) and distributes them. The recipient
redeems on the parent plan page — validate first (grant summary shown:
_"Full platform pilot access — N days, up to M learner seats · valid until
…"_), then redeem. Full state/UX table in
[pilot-coupon-redemption-flow.md](pilot-coupon-redemption-flow.md).

## Monitoring a pilot

The Pilots console reads billing-svc's live pilot read model
(`GET /api/billing/admin/pilots`): seats used/remaining, learners created,
parents/therapists onboarded, coupon code + redemption count, expiry date and
computed `active`/`expired` status. The Coupons console shows the same code's
redemption ledger (including failed attempts).

## Lifecycle

- **Seat cap**: learner creation blocks at `tenants.seat_limit` (upgrade/
  extension via the Subscriptions console, which reuses the same shared write).
- **Expiry**: at `current_period_end`, read-time enforcement ends learner
  access platform-wide. Nothing is deleted — learner data, brains, progress,
  IEPs, and care-team relationships survive and reactivate on renewal or
  paid conversion.
- **Revocation**: deactivating the code blocks new redemptions immediately;
  ending granted access is a subscription-level operation (deliberate
  separation — see [coupon-admin-guide.md](coupon-admin-guide.md)).
- **Conversion**: pilot → paid/district subscription re-provisions through
  the same entitlement write; all learner state is preserved.

## Security & QA

See [pilot-coupon-security.md](pilot-coupon-security.md) and
[pilot-coupon-qa-checklist.md](pilot-coupon-qa-checklist.md).

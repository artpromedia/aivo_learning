# Coupon Redemption Flows

_Last updated: 2026-07-02_

How a code becomes real access, per persona. All flows terminate in the same
billing-svc engine (`services/billing-svc/src/routes/coupons.ts`) with the
same guarantees: atomic slot claim, durable ledger row, audit event, and a
server-created entitlement. See
[coupon-promotion-system.md](coupon-promotion-system.md) for the engine
itself.

## Parent / family flow (self-serve)

Surface: `/parent/billing/upgrade` → "Have a pilot or promo code?" card
(`apps/web/src/components/parent/CouponRedemptionCard.tsx`).

1. Parent enters the code and hits **Apply**.
2. The card calls `validateCoupon` → `POST /api/billing/coupons/validate`
   through the web BFF (public endpoint, per-IP rate-limited; the code
   travels in the POST body, never the URL).
3. **Valid** → the card shows exactly what the code grants before anything is
   committed: _"Full platform pilot access — 180 days, up to 250 learner
   seats · valid until 2026-12-31"_, plus an email-bound notice when
   applicable. **Invalid** → a reason-specific message (see UX states below),
   never a generic error.
4. Parent hits **Redeem** → `redeemCoupon` →
   `POST /api/billing/coupons/redeem` with the parent's Bearer JWT and their
   own `tenantId` (the server rejects any other tenant).
5. Server-side, in one transaction: slot claimed atomically → email binding +
   per-user cap enforced → entitlement created (PROVISIONING: tenant tier +
   seat cap + ACTIVE subscription; SUBSCRIPTION: ACTIVE duration
   subscription) → ledger row written. Audit event emitted.
6. The card's success state mirrors the server response: _"Your access is now
   active until ... Includes up to N learner seats. You can add learners and
   start learning right away."_ For DISCOUNT codes: _"Your X% discount is
   confirmed."_
7. From here the normal product flow applies with the entitlement in force:
   learner creation (seat-capped by the grant), onboarding assessment,
   baseline, learning-brain build, tutor + homework tutor access — all gated
   by `resolveLearnerTutorAccess` reading the real subscription state.

Re-submitting the same code (double-click, flaky network) is idempotent: the
server returns the original grant with `alreadyRedeemed: true` and the card
says so — no double provisioning.

Org-sponsored learners don't see the card (their access is managed by the
sponsoring organization).

## District / school / NGO / nonprofit / foundation flow

Two paths:

**A. Pilot wizard (recommended, operator-driven)** — Platform admin opens
`/platform/pilots` → "New pilot…" (org type: district / nonprofit /
foundation; seats; duration). identity-svc orchestrates atomically: bare org
tenant → billing-svc internal provision (mints + redeems the single-use
`PILOT-XXXXXXXX` PROVISIONING coupon, sets tier/seats, inserts the ACTIVE
pilot subscription) → first-admin email invite. Billing failure rolls the
tenant back — no half-provisioned orgs. The admin accepts the invite, signs
in, and can provision schools, staff, classrooms, and learners within the
seat cap. The Pilots console shows live seats/learners/coupon/expiry.

**B. Distributable org code (self-serve)** — Platform admin creates a
PROVISIONING code (or an email-bound one) in `/platform/coupons` and hands it
to the org contact, who redeems it from their parent-role account's plan page
for their tenant. Same entitlement write as path A.

## Teacher / caregiver / therapist access

These personas do not redeem coupons for themselves — they receive
**learner-scoped access through care-team invitations** (see
[parent-learner-team-flow.md](parent-learner-team-flow.md)) or org
provisioning. The pilot's entitlement lives on the tenant; a teacher
/caregiver/therapist invited to a pilot learner gets role-scoped access that
lives and dies with the invitation/grant, and the learner's tutor access is
resolved from the pilot subscription. When the pilot expires, read-time
expiry ends learner access platform-wide; the care-team relationships remain
(revocable, auditable) but gate on the learner's entitlement.

## Learner access

Learners never redeem codes directly (age-appropriate by design). A learner's
access always derives from their tenant's entitlement (parent-redeemed pilot
code, org pilot, or paid subscription) via `loadLearnerEffectivePlan` →
`resolveLearnerTutorAccess`.

## UX states (parent card)

Every state mirrors a server response — no fake success:

| Server signal | Card copy |
|---|---|
| validating (in flight) | "Checking…" |
| `valid` | "Code accepted." + grant summary (+ expiry, seats, email-bound note) |
| `not_found` | "That code doesn't match any active coupon. Check the spelling…" |
| `inactive` | "This code has been deactivated…" |
| `expired` | "This code has expired." |
| `exhausted` | "This code has already been fully used." |
| `not_active_yet` | "This code isn't active yet — check the start date…" |
| 429 (rate limit) | "Too many attempts. Please wait a minute and try again." |
| redeeming (in flight) | "Redeeming…" |
| redeem success | "Pilot access active" / "Discount applied" + entitlement summary |
| `alreadyRedeemed` | "This code was already redeemed for your account — your access is unchanged." |
| 403 `coupon_not_assigned_to_user` | "This code is reserved for a different account. Sign in with the email address the code was sent to." |
| 403 `tenant_mismatch` | "This code can't be redeemed for this account." |
| 422 `per_user_limit_reached` | "You've already redeemed this code the maximum number of times." |
| 422 `exhausted` (lost the race) | "This code was just fully used. Contact the organization that gave it to you." |
| transport failure | "We couldn't check that code right now. Please try again." |

## Expiration & renewal

- Entitlement expiry is enforced at **read time**: once the pilot
  subscription's `current_period_end` passes, `loadLearnerEffectivePlan`
  reports `expired` and tutor/learner access ends — no sweep required, no
  webhook dependency.
- The parent plan page then shows the real (Free) state with upgrade CTAs —
  the paid-conversion path. Org pilots renew via the Subscriptions console
  (`provisionTenantEntitlement` again) — learner data, brains, progress, IEPs,
  and team access are never deleted by expiry.
- Code expiry (`expires_at`) is independent of grant expiry: an expired code
  can't create new grants; existing grants run to their own period end.

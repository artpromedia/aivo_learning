# Pilot Coupon Redemption Flow

_Last updated: 2026-07-02_

The end-to-end journey from "family/org receives a pilot code" to "learner is
learning". The persona-general version (incl. promotional codes and all UX
state copy) is [coupon-redemption-flow.md](coupon-redemption-flow.md).

## Parent / family pilot

```
receive code ─▶ sign up / sign in ─▶ /parent/billing/upgrade
      │
      ▼
 Apply (validate)  ──── invalid ──▶ precise reason (expired / exhausted /
      │                              not active yet / deactivated / typo)
      ▼ valid
 grant summary shown: "Full platform pilot access — 90 days,
 up to 5 learner seats · valid until <date>" (+ email-bound note)
      │
      ▼
 Redeem (authenticated, tenant-scoped)
      │            ├─ 403 reserved-for-another-account (email-bound)
      │            ├─ 422 just-exhausted (lost the race for the last slot)
      │            └─ idempotent replay → "already redeemed, access unchanged"
      ▼ success
 "Pilot access active until <date>. Includes up to N learner seats."
      │
      ▼
 add learner(s) ─▶ parent onboarding assessment ─▶ learner baseline
      ─▶ learning brain built ─▶ tutor + homework tutor unlocked
      ─▶ progress/dashboards live ─▶ care-team invitations available
```

Server-side, the redeem step is one transaction: atomic slot claim →
email-binding + per-user checks under the row lock → tenant tier + seat cap
set → ACTIVE pilot subscription inserted → ledger row. The entitlement exists
before the HTTP response returns — there is no "pending activation" state and
no payment step to bypass.

## District / school / NGO / nonprofit / foundation pilot

Operator-driven (the common case):

1. Platform admin runs the pilot wizard (`/platform/pilots`) — tenant +
   entitlement + seats + coupon (minted & redeemed server-side) + first-admin
   invite, atomically.
2. Org admin accepts the emailed invite → sets credentials → lands in the org
   admin workspace.
3. Org admin provisions schools, staff, classrooms, learners, and family
   invitations within the seat cap.
4. Learners/parents onboard normally; every access check resolves against the
   pilot subscription.
5. The Pilots console tracks usage live; expiry ends access at
   `current_period_end` (read-time enforcement), preserving all data.

Self-serve variant: the org contact redeems a distributable Pilot-access code
for their own tenant from the plan page (same entitlement write), then
proceeds from step 3.

## Teacher / caregiver / therapist in a pilot

No code redemption: they join through **care-team invitations**
([parent-learner-team-flow.md](parent-learner-team-flow.md)) or org staff
provisioning. Their access is learner/tenant-scoped and independent of who
paid; the *learner's* pilot entitlement is what gates tutor/content access.
When the pilot expires, learner access gates close platform-wide while the
relationships (and all records) persist for renewal.

## Failure modes you can see (and where)

| Failure | Redeemer sees | Admin sees |
|---|---|---|
| Typo / unknown code | "doesn't match any active coupon" | validate audit `not_found` (+ IP) |
| Before `starts_at` | "isn't active yet — check the start date" | ledger `not_active_yet` on redeem attempts |
| After `expires_at` | "has expired" | ledger `expired` |
| All slots used | "already been fully used" / "just fully used" (race) | ledger `exhausted` per attempt |
| Forwarded email-bound code | "reserved for a different account" | ledger `email_mismatch` with attempting email |
| Same account repeat | idempotent success (`alreadyRedeemed`) or per-user-limit message | single succeeded ledger row |
| >10 attempts/min (user) or >30/min (IP on validate) | "Too many attempts…" | 429s + validate audits |

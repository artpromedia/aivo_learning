---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Pilot Coupon QA Checklist

_Last updated: 2026-07-02_

Pilot-path verification. The combined checklist covering promotional codes,
lifecycle, and abuse cases is [coupon-qa-checklist.md](coupon-qa-checklist.md)
— run that in full for release passes; this page is the pilot-focused cut.

## Automated

| Assertion | Test |
|---|---|
| Pilot provision sets tier + seat_limit, inserts the ACTIVE subscription, mints + redeems the coupon exactly once | `services/billing-svc/tests/pilot-provisioning.test.ts` |
| Provision re-run is idempotent (no double subscription/counter) | `pilot-provisioning.test.ts` |
| Internal route rejects missing/wrong service token | `pilot-provisioning.test.ts` |
| Wizard orchestration: district + invite created, billing called, audit written, auth enforced, tenant rolled back on billing failure | `services/identity-svc/tests/pilot-create.test.ts` |
| Pilot read model joins subscription ⋈ tenant ⋈ redemptions + live onboarded counts; platform-admin gated | `pilot-status.test.ts` |
| PROVISIONING code redemption: race-safe, idempotent, email-bindable, windowed, ledgered | `coupon-hardening.test.ts` |
| Expired pilot subscription → learner tutor access denied; active → allowed | `learner-assignments.test.ts` |
| Seat-limit enforcement on learner creation | `billing-svc/tests/seats.test.ts` + e2e `team-seats.spec.ts` |

Run: `DATABASE_URL=… pnpm --filter @aivo/billing-svc test && pnpm --filter @aivo/identity-svc test`

## Manual — parent/family pilot (Scenario C)

1. Create a Pilot-access code (5 seats, 90 days, max 1, campaign tag).
2. Fresh parent account → plan page → Apply → grant summary correct.
3. Redeem → "Pilot access active until …" → **no payment step**.
4. Add learner → onboarding assessment → baseline → brain built → tutor +
   homework tutor work → dashboard shows progress.
5. Seat cap enforced on learner N+1 (block with upgrade path, not an error card).
6. Re-redeem → idempotent message. Wrong account on an email-bound code → 403
   message. Ledger + audits show every attempt.

## Manual — org pilot (Scenario D)

1. Pilot wizard: district AND nonprofit/foundation variants → pilot row live
   with coupon + seats + expiry.
2. First-admin invite lands; accept → org workspace works; provision school /
   teacher / learner.
3. Learner has full access under the pilot entitlement.
4. Pilots console counts tick with usage; drawer shows redemptions.
5. Expiry rehearsal (staging): backdate `current_period_end` → console shows
   `expired`, learner tutor access closes, parent surfaces show the honest
   Free/renewal state, no data lost; re-provision from Subscriptions restores
   access with all state intact.
6. Wizard failure path: point billing-svc at an unreachable URL in a dev
   stack → pilot creation fails loud and the org tenant is rolled back.

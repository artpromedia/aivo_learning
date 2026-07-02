# Coupon Analytics

_Last updated: 2026-07-02_

All coupon reporting derives from the durable redemption ledger
(`billing_coupon_redemptions`) — which records **every attempt, succeeded and
failed** — plus the `billing_coupons` store itself. Because failures are
first-class rows with machine reasons, the analytics distinguish "nobody used
this campaign" from "everybody tried and hit a wall".

## Endpoint

`GET /api/billing/admin/coupons/analytics` (PLATFORM_ADMIN; proxied by
admin-svc at `/api/admin-svc/billing/coupons/analytics`).

Response shape:

```jsonc
{
  "totals": {
    "codes": 14,             // all codes ever created
    "activeCodes": 11,       // currently active
    "counterRedemptions": 428, // sum of the atomic claim counters
    "succeeded": 428,        // ledger: successful redemptions
    "failed": 37             // ledger: failed attempts
  },
  "byType": [                // per coupon_type success/failure split
    { "coupon_type": "PROVISIONING", "succeeded": 12, "failed": 2 }
  ],
  "byCampaign": [            // top 50 campaigns by successes; null → "(none)"
    { "campaign": "district-pilots-2026", "succeeded": 12, "failed": 2 }
  ],
  "last30Days": [            // daily time series (redemptions over time)
    { "day": "2026-07-01", "succeeded": 9, "failed": 1 }
  ],
  "failureReasons": [        // abuse/expiry visibility
    { "reason": "exhausted", "count": 18 },
    { "reason": "email_mismatch", "count": 8 }
  ]
}
```

## Console surfaces

- **`/platform/coupons` stat strip** — codes (total/active), successful
  redemptions, failed attempts (with top failure reason), campaign count.
- **Detail drawer ledger** — per-code attempt history with reason badges and
  attempting-account emails (`GET …/:code/redemptions`, latest 200).
- **`/platform/pilots`** — pilot-specific operational analytics from the
  billing-svc pilot read model: live seats used/remaining, learners created,
  parents/therapists onboarded, coupon redemptions, expiry status per pilot.

## Metric definitions

| Metric | Source | Notes |
|---|---|---|
| Codes generated | `billing_coupons` count | bulk batches audit their size (`action: bulk_generate`) |
| Redemptions (success) | ledger `status='succeeded'` | one row per grant; idempotent re-redeems do NOT add rows |
| Failed redemptions | ledger `status='failed'` | reasons: `exhausted`, `expired`, `not_active_yet`, `inactive`, `email_mismatch`, `per_user_limit_reached` |
| Redemption rate | succeeded ÷ (succeeded + failed) | compute client-side from totals |
| Seats granted | `grants_seat_limit` on PROVISIONING grants; live usage on the Pilots console (`seatsUsed`/`seatsRemaining`) |
| Learners created through coupon | Pilots read model `learnersCreated` (joins the pilot subscription's tenant to real learner rows) |
| Subscriptions created through coupon | `subscriptions.metadata->>'couponCode'` — every grant carries its provenance |
| Trial starts / conversions | Stripe-side (plan-level trials); `services/admin-svc` trial-conversion reporting |
| Discounted revenue | Stripe invoices for Stripe-native promotion codes (internal DISCOUNT codes confirm a percentage; price effects live provider-side — see [coupon-payment-provider-integration.md](coupon-payment-provider-integration.md)) |
| Expirations | read-time expiry — an expired grant shows as `expired` on the Pilots console and resolves to no access platform-wide |
| Abuse / rate-limit events | `billing.coupon.validated` audit rows (with IP/UA) + 429 counts; `failureReasons` aggregates |

## Prometheus

`couponsCreated` and `couponsRedeemed` counters (labeled by type) feed the
ops dashboards for rate/volume alerting, independent of the product
analytics above.

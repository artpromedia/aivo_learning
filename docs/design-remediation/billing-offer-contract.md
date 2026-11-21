# Canonical U.S. family offer contract

Source: Conversion Readiness Review, page 3 (21 November 2026).
This package/doc change activates no provider prices and charges nobody.
Consumer/backend migration is a separate handoff; do not deploy the catalog
change as a substitute for that integration.

## Catalog and allowances

`US_FAMILY_OFFER_2026_11` (`2026-11.1`) is the default
`PLAN_CATALOG_VERSION` and `PLAN_CATALOG`. No environment, config or frontend
activation flag selects this offer. Enterprise economics and contract access
are unchanged. Every consumer subscription is for **one learner**, in USD.

| Plan    | Monthly list | Regular learning/week                                                  | Homework Helper/month | IEP progress report           | Parents/caregivers/therapists/teachers |
| ------- | ------------ | ---------------------------------------------------------------------- | --------------------- | ----------------------------- | -------------------------------------- |
| Free    | $0           | 60 minutes after Discovery assessment                                  | 0                     | None                          | 2/0/0/0                                |
| Pro     | $119         | Prior catalog value retained: null/unlimited; **pending confirmation** | 120 minutes           | Monthly, with recommendations | 2/1/0/0                                |
| Premium | $149.99      | Prior null/unlimited value retained                                    | Unlimited (null)      | Weekly, with recommendations  | 2/3/1/1                                |

The optional teacher occupies Premium's one teacher seat. Invited professionals
use their own accounts; professional services are not included. The IEP report
is a parent progress report to discuss with the school team, not a promise of
school-provided services. Pro regular-instruction time must be confirmed before
making a new public allowance promise: it is separate from Homework Helper.
Existing subject selection, trial and annual-list calculation behavior is not
redesigned here. This does not authorize configuring an annual provider price.

## Frontend inputs and checkout evidence

Use `getActiveFamilyOffer({ servedPrices })` from
`@aivo/billing-entitlements` for public cards. It returns the version,
USD amounts/display prices, intervals, allowances, role caps, actions, and the
computed Pro-to-Premium delta ($30.99). Never duplicate amounts or the delta.
Free has a signup action and needs no checkout. A paid tier is available for
checkout only when one backend-served entry matches **all** of:

- `planId`: pro or premium;
- a non-blank `priceId`;
- exact `offerVersion`;
- exact integer `amountCents`;
- `currency: "USD"`;
- `interval: "month"`.

Missing prices, undefined/empty evidence, stale versions, wrong amounts,
currencies or intervals fail closed: `checkoutAvailable: false` and an
`unavailable` action. Frontend code must disable paid actions rather than
substitute an old or guessed Stripe price. The backend independently verifies
the provider price and rejects mismatches; this helper is not payment authority.

Inspection found billing-svc's `routes/plans.ts` wire rows use
`id/version/amountCents/currency/interval` but do not serve a per-plan price id.
Web's `server/services/billing/publicCatalog.ts` exports a local Zod-derived
`ServedPlan`, not a shared price-evidence type, and lacks the required fields.
Stripe's `getPriceIdForPlan` returns only a configured id. There is no existing
shared complete served-price type to import into this package without a reverse
application dependency. The package exports `ServedPlanPrice` as the shared
verified projection; the next backend handoff must map `id -> planId`,
`version -> offerVersion` and supply verified price ids.

Frontend consumers rely on backend delivery/enforcement of:

1. Verified per-plan price ids and the matching version/amount/currency/interval.
2. Homework minutes, report cadence/recommendations, and independent regular
   minutes (including Free's post-assessment start and Pro's pending status).
3. Transactional invite limits per role, counting existing/reserved memberships.
4. Actual monthly/weekly IEP progress-report generation and delivery, with
   recommendations, authorization and delivery/retry visibility. Catalog
   cadence alone does not implement report delivery.

Backend integration must remove pricing-offer selection flags and serve the new
canonical prices, without adding a replacement frontend/config flag. Other
unrelated discount policies are not pricing-offer activation controls.

## Historical subscriptions and migrations

`US_FAMILY_OFFER_2026_08` retains id `2026-08-15.1` and the $39.99/$59.99
catalog and original role limits. `PLAN_CATALOG_HISTORY` and
`getPlanDefinitionForVersion(planId, version)` resolve historical receipts,
assignments and entitlements; unknown versions throw, never fall back to current.
New allowance fields are absent on historical/contract definitions that never
recorded them. Absence is neither zero nor unlimited: retain their existing
policy rather than retroactively grant or deny Homework Helper/reports.
All three new consumer definitions supply explicit allowances. Preserve legacy all-access
normalization and contract access; do not reinterpret old provider purchases.

Existing subscribers stay stamped on their historical version until an explicit
migration. **No silent repricing**: provide advance notice, required consent and
effective date according to applicable rules; retain original provider price ids,
receipt amounts and audit history. Backfill missing old stamps from authoritative
purchase/assignment records, not from today's default. Unstamped canonical ids
still default to current for API compatibility; legacy family/single ids retain
their historical tutor-access version. Consumers must pass stored `planVersion`
through loaders and `accessInputsForPlan`; this handoff updates package reading
but does not repair service loaders that discard stamps.

Webhook handling must deduplicate on provider **event id**, transactionally record
processing, and stamp the verified offer version on assignments/subscriptions.
Retries must not duplicate entitlements, charges, reports or migrations. Resolve
historical events using stored/provider price-to-version mappings, never today's
default. Unknown price/version events are quarantined/refused, not treated as new
paid coverage. Refunds, renewals and receipt rendering keep the original version.

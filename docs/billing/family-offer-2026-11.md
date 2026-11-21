# Family offer, November 2026: backend contract and rollout

This document describes the backend behind the approved U.S. family offer: what changed in each response contract, how the offer is switched on and off, and what remains to be configured or decided. It is written for the people integrating the family website and the signed-in dashboards against these services.

**Status.** The code is merged behind a server setting that defaults to the outgoing offer. Deploying it changes no price, no seat cap and no access for anyone. Production price activation and any migration of existing subscribers remain release-owner decisions.

## 1. The offer

Terms are per learner.

| | Free | Pro | Premium |
|---|---|---|---|
| U.S. monthly price | $0, no payment | $119 | $149.99 |
| Parents (the primary parent is one) | 2 | 2 | 2 |
| Other adults | none | 1 caregiver | up to 3 caregivers, 1 therapist, 1 optional teacher |
| Regular learning | Discovery, then 60 active minutes a week | unlimited for included subjects (unchanged scope) | unlimited |
| Homework Helper | unavailable | 7,200 active seconds per subscription month | unlimited |
| Parent IEP progress report with recommendations | none | one per calendar month | one per week |

The outgoing offer (Pro $39.99, Premium $59.99) stays registered. It is the **baseline offer**, version `2026-08-15.1`. The new offer is version `2026-11-21.1`. Both live in `packages/billing-entitlements/src/offers.ts`. A version is appended, never edited.

## 2. Which offer governs a learner

Three rules, shared by every service:

1. **A paid plan is governed by the version stamped on its purchase** (`learner_plan_assignments.plan_version`). A family keeps the price, seats and allowances it bought when the offer on sale changes.
2. **Free is not a purchase.** A Free learner, including a lapsed paid plan floored to Free, follows the offer on sale.
3. **An organization-sponsored learner is governed by its contract.** The family offer neither limits nor grants anything for it.

A paid row whose stamp is not a registered version is read as the baseline offer and is listed for reconciliation. It is never read as the offer on sale.

Before this work the stamp could not be relied on: `reconcileLearnerAssignment` rewrote it to the current catalog version on every Stripe, Apple and Google event, so bumping the catalog would have moved every subscriber at their next renewal. The stamp is now sticky. Only the purchase record moves it: the offer of the billed Stripe Price or store product, or the offer stamped on a new checkout.

## 3. Configuration

| Setting | Read by | Meaning |
|---|---|---|
| `AIVO_CONSUMER_OFFER_VERSION` | billing-svc, family-svc, tutor-svc, homework-svc | The offer on sale. Unset means the baseline offer. An unregistered value fails the pod at boot. **Set the same value on all four services.** A split affects only Free learners and upgrade recommendations, because paid learners are read from their stamp, but it must still be avoided. |
| `STRIPE_PRICE_PRO_2026_11`, `STRIPE_PRICE_PREMIUM_2026_11` | billing-svc | Monthly Stripe Prices of the new offer. Required before it can be bought. |
| `STRIPE_PRICE_PRO_ANNUAL_2026_11`, `STRIPE_PRICE_PREMIUM_ANNUAL_2026_11` | billing-svc | Annual Prices (monthly list times ten). Optional: without them the annual option is not offered. |
| `APPLE_PRODUCT_PRO_2026_11`, `APPLE_PRODUCT_PREMIUM_2026_11` | billing-svc | App Store product ids of the new offer. Without them the new offer is not sold through the App Store. |
| `GOOGLE_PRODUCT_PRO_2026_11`, `GOOGLE_PRODUCT_PREMIUM_2026_11` | billing-svc | Play product ids of the new offer. Same rule. |
| `PARENT_IEP_REPORTS_PERIOD_MS` | family-svc | How often the report job runs. Default one hour. |

The existing `STRIPE_PRICE_PRO`, `STRIPE_PRICE_PREMIUM` and their annual counterparts keep selling the baseline offer and are unchanged. A Price is never shared between offers. A missing Price returns 503 from checkout; checkout never falls back to another offer's Price.

Each offer is sold as its own store product because a store product has one price. The existing products `aivo.pro.monthly` and `aivo.premium.monthly` keep meaning the baseline offer. An older app build that buys one is honoured at the baseline terms it paid for. Stopping new sales of the baseline offer on mobile is therefore a storefront action (removing those products from sale), not a server one.

## 4. Contract changes

All changes are additive. No field was removed or renamed. Generated fixtures are named in section 8.

### 4.1 Public offer

`GET /api/billing/plans`

- New top-level `offerVersion`: the offer on sale. Every plan was built from it.
- New per-plan fields: `offerVersion`, `checkoutAvailable`, `trialTermsStatus`, `trialPromotable`, `homeworkHelper`, `parentIepReport`. `collaborationLimits` and `annualAmountCents` were already served and now come from the offer.
- `homeworkHelper`: `{ access, monthlyActiveSeconds, monthlyMinutes, drawsOnWeeklyLearningPool }`. `access` is `unavailable`, `limited` or `unlimited`. `null` for Enterprise.
- `parentIepReport`: `{ access, cadence }`. `access` is `unavailable` or `included`. `cadence` is `none`, `on_demand`, `monthly` or `weekly`. `null` for Enterprise.
- `checkoutAvailable` is false when the offer is displayed but its monthly Stripe Price is not configured. Show the terms and hide the purchase action.
- `trialPromotable` is false for the new offer's paid plans. Checkout applies the 14-day trial the outgoing plans carry, so the charge date on the checkout page and the receipt agree, but whether the new offer is sold with a trial has not been confirmed commercially. Acquisition copy must not promise a trial while this is false. The served `features` prose omits the trial line for the same reason.
- `features` for the baseline offer is unchanged. For the new offer it adds three lines derived from the terms (seats, Homework Helper, parent IEP report).

The served catalog is the offer on sale, and a client cannot know that from its own bundle. Render the response. See section 7 for the two web guards that currently compare the response with the bundled baseline catalog.

### 4.2 Quote and checkout

`POST /api/billing/checkout/session`

- New optional request field `offerVersion`: the version the client showed the buyer.
- New `409 { code: "offer.stale", requestedOfferVersion, offerVersion, plan }` when that version is no longer on sale. No session is created. `plan` carries the current terms; show them and ask for consent again. A client that sends no `offerVersion` is sold the offer on sale.
- New response fields: `offerVersion`, `plan`, `learnerId`, `amountCents`, `currency`, `interval`, `trialDays` (the trial actually applied, 0 for a repeat purchase) and `firstChargeAt`.
- New `503 { code: "offer.price_mismatch" }` when the configured Stripe Price would charge an amount, currency or interval other than the offer displays. No session is created. This check did not exist; the catalog comment "verified Stripe Price" described an intent. A mismatch on a baseline Price is logged and does not block checkout, because those Prices have been charging since before the check.
- The session and the subscription carry `aivo_offer_version` in metadata. `aivo_terms_version` (consent) is the offer bought.

`POST /api/billing/subscription/:tenantId/plan-change` moves the subscription to the Price of the offer on sale and returns `offerVersion` and `amountCents`. An explicit switch is a new sale.

`POST /api/billing/learners/:learnerId/price-preview` and `/checkout` (household) price a new learner subscription under the offer on sale. A quote issued before the offer on sale changed fails verification with the existing "pricing changed since this quote was issued" answer. Existing sibling subscriptions keep the list price stored on their own rows.

### 4.3 Effective learner entitlement

`GET /api/billing/learners/:learnerId/plan` adds:

- `offerVersion`, `offerVersionBasis` (`stamped`, `baseline_default` or `acquisition`) and `needsReconciliation`.
- `amountCents` and `priceLabel` from the learner's own offer. Before, `priceLabel` was always the current catalog price, so an existing subscriber would have been shown a price they do not pay.
- `collaborationLimits`, `homeworkHelper`, `parentIepReport`: the learner's own terms.
- `canManagePlan` and `viewerRole`.

A second parent holding a live parent seat can now read this route and the usage route (`viewerRole: "coparent"`, `canManagePlan: false`). Before, only the account owner could, so the second parent could not see the balance. A second parent still cannot change the plan or the subject selections.

`GET /api/learners/:learnerId/team/entitlements` adds top-level `offerVersion`, and each role adds `offerVersion` and `offerVersionBasis`. `limit` and `availableCount` now come from the learner's offer.

`GET /api/learners/:learnerId/team/downgrade-impact` adds `targetOfferVersion` and reads the target plan from the offer on sale.

`POST /api/billing/free/activate` adds `offerVersion`, `collaborationLimits`, `homeworkHelper` and `parentIepReport`.

Seat counting changed in two ways that a client will notice:

- **One invitee holds one seat.** A co-parent invitation writes a parent seat row and an access invitation. Both were counted, so under a two-parent cap the invitee could never be accepted, and the refusal was skipped silently. `pendingReservedCount` is now one per invitee.
- **A pending invitation past its expiry no longer reserves a seat.**

### 4.4 Usage balances

`GET /api/billing/learners/:learnerId/usage` keeps the weekly fields and adds `homeworkHelper`:

```json
{
  "state": "limited",
  "metered": true,
  "limitSeconds": 7200,
  "usedSeconds": 7140,
  "remainingSeconds": 60,
  "periodStart": "2026-11-21T15:00:00.000Z",
  "resetsAt": "2026-12-21T15:00:00.000Z",
  "planId": "pro",
  "offerVersion": "2026-11-21.1"
}
```

`state` is `unavailable`, `limited`, `unlimited`, or `unknown` when the meter could not be read. Treat `unknown` as "do not show time". The weekly balance and the Homework Helper balance are separate ledgers and never draw on each other.

Homework routes in tutor-svc (`/api/tutors/homework/...`) and homework-svc (`/api/homework-sessions...`) now answer:

| Status | `code` | Meaning | Body |
|---|---|---|---|
| 403 | `homework_helper_unavailable` | the plan has no Homework Helper | `recommendedPlanId`, `homeworkHelper` |
| 402 | `homework_helper_exhausted` | this month's allowance is used | `resetsAt`, `workSaved: true`, `recommendedPlanId`, `homeworkHelper` |
| 503 | `homework_helper_meter_unavailable` | the meter could not be reached | `retryable: true`, `workSaved: true`, and `sessionId` when a session was kept |

Successful session start, resume, turn, answer and completion responses add `homeworkHelper` (the balance after the action). On a turn or an answer it also carries `exhausted`: true means this was the last action of the month. That action is answered; the next is refused with 402.

What counts as time:

- Only the server clock. A client never reports a duration.
- A turn or answer charges the time since the session's previous action, to a maximum of five minutes. A longer gap is idle and is charged as five minutes at most.
- Upload and recognition are never charged.
- Reopening a session never charges for the time it was closed.
- Two devices, or two homework sessions, that overlap in time are charged once.
- A replayed turn is not charged twice.

Fail-closed behaviour replaces fail-open in three places. Resuming an open homework session used to return ahead of every gate. A failed reservation used to be logged as non-blocking and the session carried on. homework-svc had no plan check at all.

### 4.5 Reporting state

New, parent-only routes in family-svc:

| Route | Returns |
|---|---|
| `GET /api/family/learners/:learnerId/iep-access` | `{ access, allowed, cadence, planId, offerVersion, source, denialReason, recommendedPlanId, schedule }`. No report data, so it can drive the locked state. |
| `GET /api/family/learners/:learnerId/iep-reports` | `{ access, cadence, planId, offerVersion, schedule, bundles[] }` |
| `GET /api/family/learners/:learnerId/iep-reports/:bundleId` | one bundle: `goals`, `evidence`, `recommendations`, `evidenceState`, `missing`, `revision`, dates |
| `GET /api/family/learners/:learnerId/iep-reports/:bundleId/export` | an accessible HTML document as an attachment |

- `schedule` is `{ cadence, currentPeriod, nextDueAt, timeZone }`.
- `periodStart` and `periodEnd` are civil dates (`YYYY-MM-DD`) in `timeZone`, the account owner's time zone, both inclusive. Display them as written. Do not convert them to the viewer's zone. This is what makes both parents and both platforms show the same date.
- Weekly periods run Monday to Sunday. Monthly periods are calendar months. A bundle covers one completed period and falls due at the first instant of the next.
- `evidenceState` is `sufficient`, `low_evidence` or `no_linked_goals`. `missing` names what is absent (`linked_goals`, `practice_sessions`, `goal_observations`). A thin period is still issued and says so.
- `revision` rises when late evidence changes a bundle within seven days of its due date. The same bundle is revised. No second bundle and no second notification follow.
- A change of cadence takes effect from the first period that closes after it. Earlier periods are not back-filled.
- Refusals: `403 parent_iep_access_unavailable` (the plan has no parent IEP access; carries `recommendedPlanId`), `403 parent_owner_required` (the caller is not a parent of the learner), `404 learner_not_found`, `404 report_not_found`.
- Every response is `cache-control: private, no-store`, and every request is checked against the learner's current plan. A bundle issued while a family was on Pro is not served after a downgrade to Free, whatever link, cache or notification the request came from. The bundle is kept and is readable again on resubscription.
- Each parent receives one in-app notification per bundle (`type: "parent_iep_report_ready"`, `actionUrl: /parent/learners/:learnerId/iep/reports/:bundleId`) and one email (template `parent_iep_progress_report_ready`). The web and native apps need a route for that `actionUrl`.

The existing family IEP read routes (`/api/family/iep/:learnerId/goals`, `/goals/:goalId`, `/profile`, `/documents`, `/progress`, `/report`, `/dape/*`) are now gated on the family plan and answer `403 parent_iep_access_unavailable` for a Free learner under the new offer. The IEP entry in `GET /api/family/learners/:learnerId/reports` and IEP milestones in `/activity` are left out for the same learner. Institutional readers (a district caseload, platform support) are not gated.

These bundles are parent reports from Aivo practice. They are not school-issued IEP documents. The school plane in iep-svc (`sped_progress_reports`, the reporting calendar, signatures, the `/api/iep/family/...` routes) was not changed.

### 4.6 Public evidence

`getFamilyExperiencesPublication(channel)` in `apps/web/src/server/marketing/family-experiences.ts` returns the only object the Family experiences page should serialize: six cases (LRN-5BB6, LRN-3D07, LRN-857B, LRN-AF63, LRN-F5B2, LRN-3133), the 47-case cohort overview, the modeled-data label and a method note. `channel` is `marketing_web`, `social_preview` or `download`. Every reference value on the approved page matches the payload.

`parentAccounts` is empty and `parentAccountsStatus` is `{ state: "awaiting_verified_records", required: 6, publishable: 0 }`. See section 6.

### 4.7 Defaults for existing data

| Case | Reads as |
|---|---|
| Paid assignment stamped `2026-08-15.1` | baseline offer |
| Paid assignment with any other unregistered stamp | baseline offer, `needsReconciliation: true` |
| Tenant-level (grandfathered) subscription row | baseline offer |
| No assignment row | Free under the offer on sale |
| Free with an explicit activation | Free under the offer on sale |
| Lapsed Pro or Premium | Free under the offer on sale |
| Enterprise or school-sponsored | its contract |

## 5. Rollout and rollback

Order:

1. Deploy. Nothing changes. `GET /api/billing/admin/offers` lists both offers and what each still needs.
2. Apply migration `0423_family_offer_metering_and_reports` (five new tables, additive).
3. Create the provider prices and products, set the environment variables, and confirm `readiness.readyForMonthlyCheckout` for `2026-11-21.1`.
4. Reconcile stamps: `GET /api/billing/admin/offers/reconciliation`, then `POST .../reconciliation/backfill` (dry run unless `apply: true`). Rows whose purchase record names no offer stay flagged for manual review.
5. Set `AIVO_CONSUMER_OFFER_VERSION=2026-11-21.1` on billing-svc, family-svc, tutor-svc and homework-svc together.

Rollback is step 5 in reverse: unset the variable. New sales return to the baseline offer. What a rollback leaves in place:

- Purchases made under the new offer keep their stamp, price, seats, Homework Helper allowance and report cadence.
- Homework Helper balances and issued report bundles are untouched.
- Free learners return to the baseline Free terms. A Free family that added a second parent keeps that parent: nothing suspends an existing member, and the cap only stops new invitations.

Rolling the migration back drops the five tables after exporting their rows (`destructive-exports.json`). Restore those rows before re-enabling the offer, or a metered learner's month restarts at zero and closed report periods are issued and notified again.

## 6. Open items

**Needs a decision or a record from the release owner**

- **Parent accounts.** The design brief calls the six parent testimonials genuine. The repository records all six as `COMPOSITE_PILOT_FEEDBACK_PREVIEW` with placeholder consent hashes (`preview-sha256-pt01-9f3a` and five like it), no channel approval, and the claims registry lists `testimonials` as withdrawn. The publication gate therefore releases none of them. Supplying a verified status, a real consent record hash and channel approval for each record is a data change; no code change is needed. The page copy around that section ("accounts from participating parents") needs the same treatment until then.
- **Free and the family offer.** Under rule 2, activating the offer removes Homework Helper and family IEP viewing from existing Free families and gives them a second parent seat. This follows the offer as written. If existing Free families should keep what they have, that is a change to rule 2.
- **Recommendations on Free.** The offer says "no IEP view, reports or recommendations". I gated the IEP surfaces and the bundle. I did not gate the general learning recommendations a parent approves after Discovery (`/api/family/recommendations/...`), because they are part of the learning loop and are not IEP-specific. Confirm that reading.
- **Paid trial** for the new offer (see 4.1), and **annual pricing** (computed as monthly times ten: $1,190 and $1,499.90).
- **Repricing existing subscribers.** Not implemented. No policy was supplied.

**Pending configuration**

- Stripe test and live Prices for the new offer; App Store and Play products.
- The same `AIVO_CONSUMER_OFFER_VERSION` value in the config of all four services.

**Not exercised here**

- No staging deployment, provider sandbox, store sandbox or real device was available. Stripe, Apple and Google behaviour is covered with stand-in clients and the existing fake databases; everything else ran against a local PostgreSQL 16 with the full migration chain.
- Journeys J01 to J19 are end-to-end across the frontend and were not run. Section 9 maps the backend half of each to the tests that cover it.

## 7. Integration notes for the frontend

- `apps/web/src/lib/marketing/family-pricing.ts` (`servedMatchesCanonical`) and `apps/web/src/lib/api/signupPlan.ts` (`wirePlansMatchCanonical`) reject a served catalog whose `amountCents` differs from the bundled `PLAN_CATALOG`. `PLAN_CATALOG` remains the baseline offer, so these guards reject the new offer once it is on sale. Compare against `planCatalogForOffer(served.offerVersion)` instead.
- `apps/web/src/lib/contracts/types.ts` `TeamEntitlements` has no `offerVersion`; the offline fallback in `apps/web/src/lib/api/index.ts` hardcodes one parent seat on Free.
- `apps/web/src/server/services/billing/learnerPlanReads.ts` always reports `PLAN_CATALOG_VERSION` instead of the stored stamp.
- `apps/web/src/app/api/billing/checkout/session/route.ts` (the BFF fallback) creates Stripe sessions itself from `STRIPE_PRICE_PRO` and `STRIPE_PRICE_PREMIUM`, without the offer version or the amount check. It must use the offer on sale or defer to billing-svc before the new offer is sold.
- `apps/web/src/lib/services/bff-allowlist.ts` needs the four new family-svc routes.
- Copy that encodes the baseline caps: `messages/*.json` keys `upgrade.secondParentPremium`, `inclusions.free`, `featureRows.seatsNone`, `proFeatures`, `premiumFeatures`; `apps/web/src/lib/invites/send-outcome.ts`; `apps/help-center/src/content/registry.ts` (a second hand-maintained copy of the plans, pinned by a drift test).
- `apps/web/src/app/case-study/page.tsx` still passes the full payload to a client component, and `/case-study` and `/console/pilot-monitor` have no auth check and no `noindex`. The payload includes channel sizes and a regional cohort title. Use the publication loader for the public page.
- `apps/mobile/store/appstore/LISTING.md` and `apps/mobile/scripts/lint-store-copy.mjs` require the $39.99 and $59.99 strings.

## 8. Fixtures

Generated from the code, with tests that fail when they drift.

| File | Contents |
|---|---|
| `packages/billing-entitlements/fixtures/offers/offer.<version>.json` | the terms of each offer |
| `packages/billing-entitlements/fixtures/offers/diff.2026-08-15.1__2026-11-21.1.json` | every term that differs |
| `packages/billing-entitlements/fixtures/offers/learner-entitlements.json` | twelve learner states with the resolved offer, Homework Helper, parent IEP report and seats |
| `services/billing-svc/tests/fixtures/offers/plans.<version>.json` | the public catalog `plans` array per offer |

Regenerate with `UPDATE_OFFER_FIXTURES=1` on the two test commands named in those tests.

## 9. Journey coverage (backend half)

| Journey | Covered by |
|---|---|
| J01, J02 | `tutor-svc/tests/free-plan-gate.test.ts` and `learning-svc/tests/usage-ledger.test.ts` (existing: the 3,600-second weekly pool, reservation, reset); `billing-svc/tests/offer-assignment-stamp.postgres.test.ts` (both parents read the same weekly balance and reset); `tutor-svc/tests/homework-helper-gate.test.ts` and `family-svc/test/parent-iep-reports.test.ts` (Free has no Homework Helper and no IEP view); `family-svc/test/versioned-seat-caps.test.ts` (no third adult). Discovery time is not metered because assessment-svc never opens a usage session. |
| J03 | `billing-svc/tests/offer-catalog-routes.postgres.test.ts` (offer on sale, stale offer, sold terms, wrong-amount Price, missing Price); `billing-svc/tests/offer-versioning.test.ts` (Price selection, metadata, store products). Delayed confirmation, duplicate callbacks, cancel, refund and restore use the existing webhook, inbox and store suites, which pass unchanged. |
| J04 | `tutor-svc/tests/homework-helper-ledger.test.ts` (119 then 120 minutes, Premium past 120, two devices, replay, idle, background, restart, reset boundary, regular learning untouched) |
| J05 | `family-svc/test/versioned-seat-caps.test.ts` (new caps, grandfathered rights, concurrent last seat, second-parent acceptance, expiry, revocation, school access) |
| J06 | `family-svc/test/parent-iep-reports.test.ts` (five-week span, month-end, time zones, duplicate run, no goals, low evidence, late evidence, missed delivery, tier change, downgrade, direct link) |
| J08 | `packages/case-study-kit/src/__tests__/publication.test.ts` (six cases and values, cohort, withdrawal fixture, nothing else serialized) |
| J14 | sibling isolation in the three suites above (different offers per sibling, separate allowances, a bundle id under another learner is not found) |
| J15 to J17 | no backend change. Native admin still has no registered role; the existing services expose no admin identity path for a native client. |
| J18 | `family-svc/test/parent-iep-reports.test.ts` (an unauthorized or stale deep link renders no report data) |
| J19 | `billing-svc/tests/offer-assignment-stamp.postgres.test.ts` (renewal after the offer changes, an older client that names no offer, rollback of the offer on sale); `billing-svc/tests/offer-versioning.test.ts` (an old store product is honoured at the offer it bought) |

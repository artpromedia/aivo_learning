# Family offer, November 2026: backend contract and rollout

This document describes the backend behind the approved U.S. family offer: what changed in each response contract, how the offer is switched on and off, and what remains to be configured or decided. It is written for the people integrating the family website and the signed-in dashboards against these services.

**Status.** The outgoing `2026-08-15.1` ($39.99 / $59.99) packages had no active users and have been removed. Offer `2026-11-21.1` is now the sole canonical consumer offer across `PLAN_CATALOG`, `CONSUMER_OFFERS`, Stripe, App Store, Google Play, web, mobile, and help center. It is active by default with no `AIVO_CONSUMER_OFFER_VERSION` toggle or `_2026_11` env var split required.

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

Version `2026-11-21.1` is the sole registered consumer offer in `packages/billing-entitlements/src/offers.ts` and `PLAN_CATALOG`. Future revisions append a new version rather than editing `2026-11-21.1` once subscribers exist.

## 2. Which offer governs a learner

Three rules, shared by every service:

1. **A paid plan is governed by the version stamped on its purchase** (`learner_plan_assignments.plan_version`). A family keeps the price, seats and allowances it bought when a future offer is introduced.
2. **Free is not a purchase.** A Free learner, including a lapsed paid plan floored to Free, follows the active offer (`2026-11-21.1`).
3. **An organization-sponsored learner is governed by its contract.** The family offer neither limits nor grants anything for it.

Before this work the stamp could not be relied on: `reconcileLearnerAssignment` rewrote it to the current catalog version on every Stripe, Apple and Google event, so bumping the catalog would have moved every subscriber at their next renewal. The stamp is now sticky. Only the purchase record moves it: the offer of the billed Stripe Price or store product, or the offer stamped on a new checkout.

## 3. Configuration

| Setting | Read by | Meaning |
|---|---|---|
| `STRIPE_PRICE_PRO`, `STRIPE_PRICE_PREMIUM` | billing-svc, web BFF | Monthly Stripe Prices for Pro ($119.00/mo USD) and Premium ($149.99/mo USD). Required before checkout can open; verified against exact `unit_amount`, currency (`usd`), interval (`month`), and `active: true` before creating any session. |
| `STRIPE_PRICE_PRO_ANNUAL`, `STRIPE_PRICE_PREMIUM_ANNUAL` | billing-svc | Optional annual Stripe Prices ($1,190.00/yr Pro, $1,499.90/yr Premium — monthly list times ten). Without them the annual option is not offered. |
| `APPLE_PRODUCT_PRO`, `APPLE_PRODUCT_PREMIUM` | billing-svc | Optional App Store product id overrides. Defaults directly to `aivo.pro.monthly` ($119/mo) and `aivo.premium.monthly` ($149.99/mo). |
| `GOOGLE_PRODUCT_PRO`, `GOOGLE_PRODUCT_PREMIUM` | billing-svc | Optional Google Play product id overrides. Defaults directly to `aivo.pro.monthly` ($119/mo) and `aivo.premium.monthly` ($149.99/mo). |
| `AIVO_CONSUMER_OFFER_VERSION` | billing-svc, family-svc, tutor-svc, homework-svc | Optional override; defaults to `2026-11-21.1` when unset. Any unregistered value fails closed at boot. |
| `PARENT_IEP_REPORTS_PERIOD_MS` | family-svc | How often the report job runs. Default one hour. |

A missing Price returns 503 from checkout. A Price whose `unit_amount`, currency, interval, or active status disagrees with `2026-11-21.1` (for example, an old $39.99 or $59.99 Price) fails closed with `503 offer.price_mismatch` before creating any Checkout Session.

Because there are no active subscribers on the old packages, App Store Connect and Google Play Console update the prices on the canonical products (`aivo.pro.monthly` -> $119/mo, `aivo.premium.monthly` -> $149.99/mo) directly.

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
| Paid assignment stamped `2026-11-21.1` | canonical `2026-11-21.1` offer |
| Paid assignment with any other unregistered stamp | canonical `2026-11-21.1` offer, `needsReconciliation: true` |
| No assignment row | Free under `2026-11-21.1` |
| Free with an explicit activation | Free under `2026-11-21.1` |
| Lapsed Pro or Premium | Free under `2026-11-21.1` |
| Enterprise or school-sponsored | its contract |

## 5. Rollout

Order:

1. Apply migration `0423_family_offer_metering_and_reports` (five new tables, additive).
2. In Stripe (Test & Live), create new recurring USD monthly Prices for Aivo Pro (`$119.00/month`) and Aivo Premium (`$149.99/month`) on the existing products (and optional annual Prices `$1,190.00/year` and `$1,499.90/year`), archive the old `$39.99` / `$59.99` Prices, and set `STRIPE_PRICE_PRO` and `STRIPE_PRICE_PREMIUM` (and optional `STRIPE_PRICE_PRO_ANNUAL` / `STRIPE_PRICE_PREMIUM_ANNUAL`) on `billing-svc` and `web`.
3. Confirm `GET /api/billing/admin/offers` reports `readiness.readyForMonthlyCheckout: true` for `2026-11-21.1`.
4. In App Store Connect and Google Play Console, update `aivo.pro.monthly` to `$119.00/month` and `aivo.premium.monthly` to `$149.99/month`.

## 6. Open items

**Needs a decision or a record from the release owner**

- **Parent accounts.** The design brief calls the six parent testimonials genuine. The repository records all six as `COMPOSITE_PILOT_FEEDBACK_PREVIEW` with placeholder consent hashes (`preview-sha256-pt01-9f3a` and five like it), no channel approval, and the claims registry lists `testimonials` as withdrawn. The publication gate therefore releases none of them. Supplying a verified status, a real consent record hash and channel approval for each record is a data change; no code change is needed.
- **Recommendations on Free.** The offer says "no IEP view, reports or recommendations". IEP surfaces and report bundles are gated. General learning recommendations a parent approves after Discovery (`/api/family/recommendations/...`) remain part of the learning loop and are not IEP-specific. Confirm that reading.
- **Paid trial** for the offer (see 4.1), and **annual pricing** (computed as monthly times ten: $1,190 and $1,499.90).

**Pending configuration**

- Stripe Test and Live Prices (`STRIPE_PRICE_PRO` = `$119.00/mo`, `STRIPE_PRICE_PREMIUM` = `$149.99/mo`); App Store Connect & Google Play Console price updates on `aivo.pro.monthly` and `aivo.premium.monthly`.

## 7. Frontend integration (completed)

All frontend surfaces (`apps/web`, `apps/mobile`, `apps/help-center`) are wired to the `2026-11-21.1` contract:
- `family-pricing.ts` and `signupPlan.ts` validate served catalogs against `planCatalogForOffer(served.offerVersion)`.
- `checkout/session/route.ts` reads `STRIPE_PRICE_PRO` / `STRIPE_PRICE_PREMIUM` directly and enforces `verifyStripePriceMatchesOffer` (`503 offer.price_mismatch` on drift).
- `BFF_ALLOWLIST` includes all four family-svc parent IEP report routes.
- Public `/case-study` uses `getFamilyExperiencesPublication("marketing_web")` and `/console/pilot-monitor` is auth-gated + `noindex`.
- `apps/mobile` (`storeIdentity.ts`, `PlanStoreCard.tsx`, `LISTING.md`, `lint-store-copy.mjs`) and `apps/help-center` (`registry.ts` + drift tests) match `$119` / `$149.99` and `2026-11-21.1` terms.

## 8. Fixtures

Generated from the code, with tests that fail when they drift.

| File | Contents |
|---|---|
| `packages/billing-entitlements/fixtures/offers/offer.2026-11-21.1.json` | the terms of the canonical `2026-11-21.1` offer |
| `packages/billing-entitlements/fixtures/offers/learner-entitlements.json` | learner states with the resolved offer, Homework Helper, parent IEP report and seats |
| `services/billing-svc/tests/fixtures/offers/plans.2026-11-21.1.json` | the public catalog `plans` array for `2026-11-21.1` |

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

# Marketing staff journeys (MK)

Checkout: the integration branch (`integration/platform-redteam-2026-12-13`) at `2ac66de66`. Read only.

**Short answer.** Marketing does not create coupons. The `marketing` role has no `coupons` access in the console (`roles.ts:139-143`) and no `billing:read` on the backend (`packages/security/src/permissions.ts:263-276`). Its one promotion tool is a **price campaign draft**: a percent-off code for the first charge, valid on web and household checkout only. Finance or super publishes it with step-up. Finance and super create coupons: pilot access, subscription grants and discount codes. The backend behind both consoles is real (billing-svc, Postgres, Stripe for discounts). Around them, much of the job is missing or broken: one parent code-entry path never applies the discount, there is no attribution after the marketing site, there are no marketing analytics, marketing does not send email, site content and claims can only be changed through code, and the marketing role can read parent email addresses next to children's names.

## 1. Coupons (`/platform/coupons`) and price campaigns (`/platform/coupons/campaigns`)

| Step | Screen | API | Service and storage | Status | Evidence |
|---|---|---|---|---|---|
| Marketing reaches coupons | none | none | none | Missing (by matrix) | `roles.ts:139-143`, `permissions.ts:263-276` |
| Finance/super reach coupons | `coupons/page.tsx:22-23` | BFF GET `billing/admin/coupons` | billing-svc `routes/coupons.ts:268`, `billing_coupons` (0090, 0146) | Built | |
| Create one code | `CouponsClient.tsx:205-257` | POST `/api/billing/admin/coupons` | `coupons.ts:280` (billing:manage) | Built. No step-up, no idempotency, no receipt | `CouponsClient.tsx:487` (receiptGap copy) |
| Bulk codes (1-500, shown once, CSV, email-bound) | `CouponsClient.tsx:259-371` | POST `.../coupons/bulk` | `coupons.ts:334-425` | Built | |
| Edit a code | none | none | none | Missing | |
| Expire | disable only, `CouponsClient.tsx:488-499` | DELETE `.../coupons/:code` | `coupons.ts:552-588` (409 if a price campaign owns it) | Built (disable) | |
| Limits: total, per user, start/end, email | `GrantFields` | same | `parseGrantFields` `coupons.ts:155-222` | Built | |
| Limits: plan, first-time only, region, tenant | none | none | none | Missing on coupons (plan and channel exist only on price campaigns) | `price-campaigns.ts:525-548` |
| Approval | none | none | none | Missing | |
| Audit visible to super | `/platform/audit` | admin-svc `audit-log` | reads `admin_audit_log`; coupons write `audit_events`, fire-and-forget | Partial | `admin-svc routes/audit.ts:128`, `billing-svc lib/audit.ts:1-10,152` |
| Sync to payment provider | n/a | n/a | DISCOUNT: a real Stripe coupon, created on first checkout or on campaign publish, `duration: once`. PROVISIONING/SUBSCRIPTION: internal entitlements, no provider object | Built for DISCOUNT | `stripe.ts:454-486` |
| Draft price campaign (marketing, finance, super) | `campaigns/page.tsx:17-20` | POST `billing/admin/campaigns` | `routes/price-campaigns.ts`, `billing_price_campaigns` (0374), `runAdminOperation` (audit + receipt) | Built. The form offers options the backend refuses | MK-5 |
| Publish/revoke (finance, super) | `CampaignsClient.tsx:127-171` | POST `:id/publish`, `:id/revoke`, step-up `pricing:publish` | `pushProviderCoupon` to Stripe | Built | `permissions.ts:296-310` |
| Edit or delete a draft | none | none | none | Missing | |

## 2. Redemption

| Step | Screen | API | Service and storage | Status | Evidence |
|---|---|---|---|---|---|
| Parent enters a code on the plan page | `CouponRedemptionCard` in `LearnerPlanManager.tsx:351` | POST `coupons/validate`, `coupons/redeem` | `coupons.ts:590, 678`; `billing_discount_reservations` (0337) | Built for pilot and subscription codes. DISCOUNT codes are reserved but never applied (MK-1) | |
| Parent enters a code while adding a learner | `AddLearnerJourney.tsx:371-378` | signed quote with `campaignCode`, then household checkout | `household-billing.ts:521-580` | Built end to end | |
| Web plan checkout with a code | no client sends `couponCode` | POST `checkout/session` | `plans.ts:590-640` | Backend only | `lib/api/index.ts:2720-2726`, `signupPlan.ts:515-523` |
| Stripe-native promotion codes | Stripe Checkout page | none | `allow_promotion_codes: true` | Unmanaged (MK-6) | `stripe.ts:635, 1104` |
| Mobile in-app purchase | none | none | apple/google refused on purpose | Missing (by design) | `price-campaigns.ts:44-47, 254-262` |
| `apps/shop` | none | shop checkout has no discount field | none | Missing | grep of `apps/shop/src` |
| District invoicing | sales quotes, not coupons | admin-svc `lib/sales/pricing.ts` | | Not a coupon path; not confirmed in detail | |
| Counting and reporting | coupon stat strip, drawer ledger; campaign usage | `coupons/analytics`, `:code/redemptions` | `billing_coupon_redemptions` | Built for finance, super, sales. Marketing sees only price campaign usage | `coupons.ts:428-518` |

## 3. Campaigns and attribution

| Step | Evidence | Status |
|---|---|---|
| `/platform/coupons/campaigns` = seasonal percent-off price campaign | `lib/price-campaigns.ts` | Built |
| `/platform/intel/campaigns` = model-training campaigns (model-serving). Not marketing. Marketing has no access | `intel/campaigns/page.tsx:50` | n/a |
| Coupon "campaign" = a free-text analytics tag | `CouponsClient.tsx:197`, `coupons.ts:212-215` | Built, linked to nothing |
| Campaign linked to emails or landing pages | none | Missing |
| UTM capture on the site | `MarketingAnalyticsProvider.tsx:17-31`, `CampaignCta.tsx:25-35` | Built (consent-gated, catalog only) |
| UTM read at sign-up | `app/(auth)/signup` reads no `utm` | Missing |
| UTM and code sent at checkout or redeem | the client sends neither (`lib/api/index.ts:2720-2726, 3300`) | Partial (backend accepts both, `plans.ts:522-526`, `coupons.ts:706`) |
| Storage and reporting | collector writes to stdout only | Missing |

## 4. Email marketing

| Step | Evidence | Status |
|---|---|---|
| `/platform/emails` (marketing: read) | transactional outbox, `emails/page.tsx:14-19`, admin-svc `routes/settings.ts:168-222` | Built; privacy issue MK-2 |
| Templates | code-defined, `comms-svc lib/templates.ts` | No editor |
| Audiences | workforce console `governance.tsx:148`, data-governance-svc `marketing-audiences.ts:47-63` | Built behind the separate workforce (Okta) session; nothing feeds it (MK-10) |
| Consent | `staff_marketing_consents` (0440), only from `scripts/import-marketing-consent.ts` | Partial |
| Unsubscribe | comms-svc `routes/unsubscribe.ts:25` (`marketing` category) | Built |
| Sending | AIVO sends none; a signed one-time export to an external endpoint, `marketing-audience-claim.ts` | Partial |
| Logs and bounces | outbox plus `webhook-email-events.ts:124-223` suppression | Built for transactional mail |

## 5. Marketing site and lead capture

| Step | Evidence | Status |
|---|---|---|
| Page copy | code and `messages/*.json` in `apps/web` | Engineering only |
| Blog | `server/services/blog/service.ts:101-149` has create/update/delete with no route or UI; `AIVO_CONTENT_TENANT_ID` is set in no manifest | Authoring missing |
| Public claims | `packages/public-claims-registry/src/records.json`, a gate on `release/*` only | Partial (MK-12) |
| Enquiry and contact | comms-svc, then admin-svc leads (UTM columns `leads.ts:290-346`). Sales and super only (`owner-route-policy.ts:84`) | Built; marketing has no access |
| Newsletter | `NewsletterForm.tsx` is mounted nowhere | Not live (MK-14) |

## 6. Referral, trials, offers, pad waitlist

| Step | Evidence | Status |
|---|---|---|
| Customer referral (refer a friend) | none; `(marketing)/partners/referral` is a partner enquiry form | Missing |
| Opt-in family trial | billing-svc `learner-billing.ts:239-283`, migration 0425, `FamilyTrialButton.tsx` | Built. Off in production: it needs `AIVO_CONSUMER_OFFER_VERSION=2026-11-22.1` (`offers.ts:200, 239`), which no manifest sets |
| Choosing the offer on sale | an environment variable only | No console |
| Pad waitlist capture | `apps/web/app/api/waitlist/route.ts`, `waitlistEnabled: true` (`lib/aivo-pad.ts:72`) | Live |
| Pad waitlist console | `/platform/pad-waitlist`: finance manage, sales read | Built. Marketing has no access, and the UTM source is not shown |

## 7. Marketing analytics

| Step | Evidence | Status |
|---|---|---|
| Marketing home | `dashboard/registry.ts:70`: emails, content, curriculum (the pad panel is filtered out) | Partial; no marketing data |
| Coupon analytics | finance and super only | Built |
| Campaign performance | price campaign reserved, confirmed, outcomes | Built |
| Funnel and conversion | `docs/privacy/marketing-analytics-collector.md`: "There is no marketing dashboard." | Missing |
| Workforce GROWTH reports (M17-M20) | `reports-svc/src/workforce/metric-catalog.ts:21-24`; no code writes `wf_report_publications` (0439: "These tables begin empty") | Read surface only |
| What super sees | audit shows price campaign operations; coupon events do not appear; no marketing panel (`registry.ts:65`) | Partial |

## Findings

**MK-1 · P0 · A reserved discount is never applied at plan checkout.** What: on the parent plan page, `CouponRedemptionCard` reserves a DISCOUNT code and tells the parent "It's applied to your price at checkout…" (`apps/web/messages/en.json:34994`). The checkout button on the same page calls `startLearnerCheckout` (`LearnerPlanManager.tsx:98`), whose body has no `couponCode` (`lib/api/index.ts:2720-2726`). billing-svc attaches a discount only `if (body.couponCode)` (`plans.ts:590`). The parent pays full price, and the reservation holds a redemption slot for 60 minutes (`discount-reservations.ts:44`). Who: parents, and finance reconciling. Fix: carry the code or reservation into plan checkout, or have checkout attach the caller's live reservation. Until then, send discount codes to the quote journey and change the copy. Lane: Devin, Codex (copy), Antigravity (test). Verified.

**MK-2 · P0 · Marketing can read parent emails next to children's names.** What: `emails: read` for marketing (`roles.ts:142`). admin-svc serves the whole transactional outbox to any `platform.read` role (`settings.ts:172`). Recipients are unmasked, and the list can be searched by email (`settings.ts:105, 207`). Subjects carry learner first names, for example `${learner}'s ${sName} plan is ready` (`comms-svc lib/templates.ts:444`). The pad waitlist masks emails; the outbox does not. Marketing has no educational interest in this data (FERPA), and it exposes child data (COPPA). Who: every family. Fix: remove `emails` from marketing; mask recipient and subject server-side for any role without a support case. Lane: Lead (grant), Devin (masking). Verified.

**MK-3 · P1 · Marketing cannot run or see coupons.** What: there is no coupons console for marketing, and no billing read for marketing. Its only path is a price campaign draft (percent off, first charge only, web and household channels). There is no way to request a code and no coupon analytics. The role comment says "MARKETING: owns content packs + curriculum mappings" (`permissions.ts:261-262`). Who: marketing. Fix: the owner decides marketing's scope. At least: read access to coupons and analytics, plus a draft-and-approve request for codes. Lane: Lead, then Devin and Codex. Verified.

**MK-4 · P1 · The coupon console gets around the price campaign controls.** What: one finance operator can create a 100% DISCOUNT code, or 500 enterprise pilot codes with no seat limit. This needs no step-up, no second person, no idempotency key and no receipt (`coupons.ts:280-332, 334-425`). A DISCOUNT code with no campaign row skips the plan and channel gate (`price-campaigns.ts:525-527`). The audit write is fire-and-forget and goes to `audit_events`, which no console reads (`lib/audit.ts:6-10, 152` against admin-svc `audit.ts:128`). The console itself says "Audit confirmation is unavailable" (`CouponsClient.tsx:487`). Who: finance, super, revenue. Fix: route coupon writes through `runAdminOperation` with step-up and a receipt; apply the campaign gate to all DISCOUNT codes; show the events in audit. Lane: Devin. Verified.

**MK-5 · P1 · The campaign draft form offers what the backend refuses.** What: the form offers "Fixed amount off" (`CampaignsClient.tsx:429`), "A number of months" and "Every renewal" (`:446-447`), and Apple/Google channels (`:456`). The backend rejects all of them (`price-campaigns.ts:213-219, 254-262, 296-302`). `errorText` turns those codes into "The request failed. Reload and retry." (`CampaignsClient.tsx:47-57`). A draft cannot be edited or deleted. Who: marketing. Fix: offer only what is supported, show the server's field message, and add edit and delete for drafts. Lane: Codex, Devin. Verified.

**MK-6 · P1 · A second, unmanaged coupon system.** What: plan and add-on checkouts set `allow_promotion_codes: true` (`stripe.ts:635, 1104`). Any promotion code made in the Stripe dashboard works there, outside AIVO roles, audit and the redemption ledger. The webhook records only AIVO reservations (`webhooks.ts:668-697`). Who: finance, marketing reporting. Fix: turn it off, or bring those codes into the ledger and the console. Lane: Lead (decision), Devin. Verified; whether such codes exist in Stripe is not confirmed.

**MK-7 · P1 · Pilot codes have no role check.** What: the comment says "PARENT minimum" (`coupons.ts:21, 677`), but the only check is that the caller's tenant matches (`:714`). Any authenticated user of a tenant can redeem a PROVISIONING code. That code sets `tenants.licensing_tier` and `seat_limit` (`provision-tenant.ts:55`), so a teacher could lower a district's seat limit. Tier and plan are unvalidated free text. Tests use only PARENT tokens (`coupon-hardening.test.ts:84-92`). Who: districts, finance. Fix: enforce a role and existing-tier rules; validate tier and plan against the catalog. Lane: Devin, Antigravity. Role gap verified; the district scenario is inferred.

**MK-8 · P1 · Attribution stops at the marketing site.** What: UTMs reach `/signup` (`CampaignCta.tsx:25-35`), and nothing reads them there. Checkout and redeem send no UTM or code (`lib/api/index.ts:2720-2726, 3300`). The collector writes to stdout only (`collect/route.ts:24-27`). Campaign ids are a code constant, so each new campaign needs a deploy (`event-schema.ts:135`). Who: marketing, super. Fix: keep attribution through sign-up to the subscription, add a campaign registry and store events. Lane: Devin, Codex. Verified.

**MK-9 · P1 · Marketing has no analytics it can reach.** What: the marketing home shows the email outbox, content and curriculum (`registry.ts:70`). Coupon analytics needs billing read. The workforce GROWTH reports have no producer, and the super home has no marketing panel (`registry.ts:65`). Who: marketing, super. Fix: a funnel and campaign panel from stored events and the ledger. Lane: Devin, Codex. Verified.

**MK-10 · P1 · The consent-audience export has no inputs.** What: the export is well built, with maker and reviewer separation and signed one-time delivery. But consents arrive only through a CLI import (`scripts/import-marketing-consent.ts`). No code creates `staff_marketing_campaigns`, endpoints, endpoint keys or verified addresses. Newsletter and pad waitlist opt-ins never reach it. It is reachable only through the workforce session, not the console's marketing role. Who: marketing. Fix: setup flows, and a product opt-in that writes consent. Lane: Devin, Lead. Verified.

**MK-11 · P1 · Marketing can edit learning content.** What: marketing holds manage on content, item bank, curriculum mappings and corrections (`roles.ts:140`). Every content capability rides on `ContentManage`, including publish and withdraw with step-up (`platform-capabilities.ts:157-186`). admin-svc accepts it for item create, approve and retire, and for jurisdiction create and delete (`owner-route-policy.ts:283-309, 439-448`). Two marketing operators can author and approve items that special-education learners see. Who: learners. Fix: a content or curriculum seat, with marketing at read. Lane: Lead. Verified (that it is intended is documented at `permissions.ts:261`).

**MK-12 · P1 · Claim changes have a weak review.** What: claims are a JSON file changed by pull request. CODEOWNERS has no entry for it, approvers are free text, and the gate runs only on `release/*` (`adaptive-persona-release-gate.yml:22-29, 284`) and never checks `nextReviewAt`. 20 of 37 records are past review, and 15 of those still render. `soc2-status` says the report is "expected in Q4 2026" and expires on 2027-01-15. Who: owner, procurement readers. Fix: CODEOWNERS, run the gate on main pull requests, fail on overdue review. Lane: Lead, Codex. Verified.

**MK-13 · P2 · Coupon console polish.** What: the list stops at 500 rows (`coupons.ts:275`). The bulk dialog has no `DialogTrap` (`CouponsClient.tsx:323`). Modals are hand-built with raw palette classes (`:215, 286, 479`) rather than D14 parts. A failed templates read shows as no templates (`CampaignsClient.tsx:117`). The channel hint says "publishing is refused" when it is the draft that is refused. SUBSCRIPTION grants write plan `subscription_duration` (`coupons.ts:875`), which `normalizeStoredPlan` maps to premium by default (inferred). Lane: Codex, Antigravity.

**MK-14 · P2 · Newsletter and pad consent.** What: if the newsletter form were mounted, it would promise monthly tips. Sign-ups would land in `contact_submissions` (`comms-svc notifications.ts:3609-3626`) with no sending, no consent record, no age check and no confirmation email. The pad waitlist makes marketing consent a condition of joining (`waitlist/route.ts:102-104`). Lane: Devin, Codex.

**MK-15 · P2 · One person can draft and publish a price campaign.** What: finance can draft and publish the same campaign. The only check is step-up; nothing requires the publisher to differ from the drafter. Lane: Devin.

## Already tracked elsewhere

- The D14 home rebuild and the marketing panel inventory, including the pad KPI for marketing that the access matrix filters out: `admin-dashboards/data-inventory.md:109-113`.
- The claims gate scope and Focus claim rewording: `lead-status.md` (claims gate, F13, Finding 36).
- The open pull requests #578 to #590 touch none of these steps.

## Counts

P0: 2 (MK-1, MK-2). P1: 10 (MK-3 to MK-12). P2: 3 (MK-13 to MK-15). Total: 15.

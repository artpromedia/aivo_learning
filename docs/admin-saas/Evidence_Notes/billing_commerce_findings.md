# Platform-admin billing and commerce audit

Pin: `artpromedia/AIVO-LEARNING-ENTERPRISE-READY@0d620ed2113c6ceb23440757a7a759c1f07dd343`. Fresh GitHub source is in `platform-admin-audit/commerce-source/`; the parallel platform-app inventory materialized the same pinned app under `platform-admin-audit/platform-app-source/`. Findings trace source paths, not a deployed certification. No charge, refund, subscription mutation, external write or provider account access was performed.

## Verdict

There is substantial real commerce infrastructure: provider-backed checkout/subscription state, entitlements, household/per-learner billing, coupon reservations, campaign publication, enterprise sales/fulfillment services, invoice mirrors, dunning notifications, durable provider-event recovery and revenue/cost reconciliation. Platform-admin is **not complete end to end**. Three core grids silently discard live data; the revenue strip invents zero values for unavailable fields; enterprise sales and adjustment recovery expose only part of existing backend workflows; and a webhook branch equates invoice finalization with payment confirmation.

## Confirmed defects

### C01 — High: billing, subscription and seat grids display empty results from nonempty services

- BillingClient uses `cursorFetcher("admin/api/admin-svc/billing/accounts", ...)` (`apps/platform-admin/src/app/platform/billing/BillingClient.tsx:42`). SubscriptionsClient does the same (`.../subscriptions/SubscriptionsClient.tsx:192`). SeatsClient uses the seats endpoint (`.../seats/SeatsClient.tsx:160`).
- The actual endpoints return `{accounts:[...]}` (`services/admin-svc/src/routes/platform.ts:2288-2355`) and `{seats:[...],totals}` (`:2194-2239`).
- `apps/platform-admin/src/lib/platform-api/grid.ts:44-49` recognizes only bare arrays or `rows/items/staff/learners/tenants/data`; it does not recognize `accounts` or `seats`. The platform BFF forwards the service body without adapting those envelopes.
- Thus populated services map to `rows:[], total:0` and an empty-state screen. Seat Adjust cap is a row action (`SeatsClient.tsx:171-173`), so it is unreachable from the empty grid despite its backend existing.

Executed an isolated probe of the exact current grid.ts after TypeScript transpilation, stubbing only its unused query-serialization import. Nonempty accounts and seats envelopes both produced zero rows/zero total; a normal rows envelope produced one row (5 assertions passed). This is stronger than a filename or TODO scan; it does not substitute for real UI/BFF tests.

Fix the shared contracts and exact adapters. Do not merely add more fallback property names and declare pagination complete: both backend handlers ignore cursor/search/tab/sort query semantics; seats also has a hard LIMIT 1000 and billing loads all subscription history before tenant deduplication. Implement actual bounded cursor reads, server search/filter/order, true totals and missing-source states. Test real service responses in the browser and row actions.

### C02 — High: displayed financial and lifecycle truth is incomplete or fabricated

`platform.ts:2294-2352` emits plan/status/provider references/trial metadata, but no MRR or seat count. `platform-api/server.ts:558-563` and `BillingClient.tsx:24-31` coerce absent `mrr/seats` to zero. BillingPage sums those values and renders a dollar MRR KPI (`billing/page.tsx:22,54-61`), so a nonempty set of paid accounts can show $0 total MRR without an unavailable indicator. SubscriptionsClient already handles missing MRR as unavailable (`:30,218-223`); use that truthful behavior consistently.

Both client adapters collapse every status other than a string containing past/cancel to `current` (`BillingClient.tsx:31`; SubscriptionsClient.tsx:32). Trialing, unknown, expired or paused cannot remain distinct. The server reads stored status and period end but does not use the shared read-time expiry rule. `packages/billing-entitlements/src/stored-plan.ts:78-86` correctly expires a tenant grant at its period end; the admin view can still call its stored ACTIVE row current. The account endpoint also deduplicates all subscriptions to the most recently updated row per tenant (`platform.ts:2321-2326`). That is an account summary, not a subscription/learner inventory, yet the subscriptions screen uses it.

Fix with explicit account, subscription, learner coverage and revenue read models. Preserve provider/status/term/payment/entitlement/renewal states separately. Define MRR basis, currency, interval normalization, discounts/credits and custom enterprise pricing; unavailable is not zero and list/catalog price is not collected revenue. Display per-learner subscriptions and provenance instead of hiding them under one tenant row. Do not sum mixed currencies into a hardcoded dollar KPI.

A separate internal report is also an estimate: `services/billing-svc/src/routes/internal-reports.ts:55-66` sums catalog amounts for stored active rows, treating custom enterprise as zero and not checking period end. Do not reuse it as authoritative realized MRR without fixing its declared basis and missingness.

### C03 — High: invoice.finalized is processed as paid

`services/billing-svc/src/routes/webhooks.ts:342-345` groups `invoice.finalized` with `invoice.paid`/`invoice.payment_succeeded` and passes `"paid"` to the shared handler. For a finalized/open invoice with amount_paid=0 and no paid_at:
- `:1290-1293` invents a paid timestamp using now;
- `:1350-1358` audits billing.invoice.paid;
- `:1363-1370` sets subscription.paymentStatus=paid;
- the Focus add-on branch `:1238-1242` can restore a billing_retry row to active.

The invoice status field itself may still be open, creating contradictory facts. This is a source-confirmed state transition defect, not a tested real charge. Distinguish finalized/open from provider-confirmed paid, failed, void and uncollectible outcomes. Preserve provider timestamps and explicit unknowns; do not create paidAt from the clock for an unpaid invoice. Test out-of-order events across *different invoices* as well as one invoice: the current invoice stale check (`:1320-1325`) does not itself establish that an older invoice may overwrite the subscription's latest payment outcome.

### C04 — High: legacy plan change can report success after provider failure

`services/billing-svc/src/routes/seats.ts:682-724` implements a platform-admin/step-up plan change. It contacts Stripe only when the new plan is legacy family and STRIPE_PRICE_FAMILY exists (`:699-703`), catches provider failure (`:709-713`), then updates local subscriptions.plan and seatPools.planId regardless (`:715-724`) and audits billing.plan.changed.

This route is not currently click-wired/allowlisted by the platform console, so do not call it a broken visible button. It is an existing financial/entitlement mutation that must be retired with migrated callers or fixed before exposing new plan controls. Provider failure must produce pending/failed state and retryable reconciliation; local paid access cannot move on an unconfirmed price change. Canonical plan/price/term/proration/effective-date rules must replace the old family-only branch.

### C05 — High: enterprise console stops before acceptance, authorization and initial fulfillment

The actual DealWorkspaceClient imports and implements create deal, create quote, issue quote and retry failed fulfillment (`apps/platform-admin/src/app/platform/leads/[leadId]/deal/DealWorkspaceClient.tsx:7-22,162-174`). The order panel displays authorization/steps and retry only (`:192-225`). `platform-api/commercial/deals.ts:205-223` contains no client operation for quote acceptance, order authorization, initial fulfillment, cancellation or suspension/resume. Refresh selects only the first deal (`DealWorkspaceClient.tsx:76-81`), so multiple new/expansion/renewal deals under a lead lack a selector.

Real backend routes already exist in `services/admin-svc/src/routes/sales.ts`: accept :880; authorize :1025; fulfillment :1160; cancel :1564; suspend/resume :1654. They are not platform-BFF allowlisted either: current bff-allowlist contains create/quote, lead deals, issue and retry only (:62-63,82,95,125). Therefore a real enterprise sale cannot be completed from the console alone.

Complete capability-driven forms/actions with typed errors, immutable quote version, authoritative price/term/currency, acceptance provenance, actual payment evidence or authorized net terms, initial customer/tenant mapping, bounded fulfillment receipts, retry, cancellation/suspension/resume and renewal/expansion selection. Preserve backend distinctions: CRM won is not payment authorization. Backend payment authorization verifies a cited paid Stripe invoice or records an explicit authorized attestation; do not relabel all attestations provider-verified. Respect existing step-up and permission requirements.

### C06 — High/medium by operation: subscription recovery and adjustment services are backend-only in this console

The BFF allowlist has adjustment policy reads/writes/approve, adjustment case reads/reconcile and per-subscription recovery/revoke (`platform-api/bff-allowlist.ts:156-162`). Services implement independent approval, step-up, version/idempotency and provider re-fetching (`billing-svc/src/routes/adjustment-policies.ts`; `admin-subscriptions.ts:137-167`). However:
- billing/RecoveryClient is provider-inbox rail replay, not a customer subscription/refund/dispute case workbench;
- the compliance policy view only renders read/approval evidence (`apps/platform-admin/src/app/platform/compliance/PolicyDependencies.tsx:7-39`);
- no platform client calls the policy proposal/approve, case reconcile or per-subscription revoke routes in the pinned 399-file non-test platform source inventory.

`billing-svc/src/lib/adjustment-policy.ts:178-204` explicitly holds events in pending_policy or needs_review; an allowlisted API is not a usable operator path to resolve them. Complete these screens, expose approval/review ownership and exact access effects, and show provider/entitlement receipts. Preserve two-operator policy approval. Do not invent an active policy or automatically restore access after a won dispute when the configured policy says retain_without_restore.

Revoke access is explicitly **not a refund** (`subscription-recovery.ts:14-16`; receipts refundPerformed:false). The repo has a real hardware-deposit refund UI/path (`PadRefundDialog`, platform-api/index.ts:204-227); that does not establish general subscription partial/full refunds, credit notes or dispute-evidence submission. No general plan-refund initiation action was found in this platform console. Treat those as missing operational capabilities if included in product scope, not existing endpoints that can simply be renamed.

### C07 — High: direct grant provisioning and coupon bulk generation lack durable retry identity

Admin create (`admin-subscriptions.ts:168-244`) writes a grant in a transaction, then audits after commit. It has no operation/idempotency key or expected-version check. `lib/provision-tenant.ts:53-75` overwrites tenant tier/cap and always INSERTs another ACTIVE subscription row; the schema has provider-ID uniqueness but no unique tenant grant identity (`packages/db/src/schema/billing.ts:147-154`). An ambiguous response/retry can create multiple grants and change effective term/latest-row selection. This is authorized administrative provisioning, not a confirmed provider charge.

Manual coupon bulk (`routes/coupons.ts:382-400`) inserts each generated code independently and returns an error if a later insertion exhausts retries, leaving earlier unreturned codes active. Retrying the batch can mint a second set. Batch audit runs only after the loop (:402-423). The UI sensibly warns about losing the combined output (`CouponsClient.tsx:283-315`), but it cannot recover a failed/ambiguous creation operation.

Add scoped durable operation receipts for grants and coupon batches, stable request identity/hash, replay of the same generated result, bounded atomicity or resumable batch semantics, and transactionally consistent audit. Validate allowed plan/tier/contract terms, distinguish complimentary/test/pilot grants from provider-backed paid subscriptions, and preview current entitlement effects before replacing them. Reuse price-campaign operation receipts rather than weakening that newer flow.

### C08 — High integration gap: admin provision success does not establish multi-learner access

The provision UI requests a tenant plan/cap/duration, and the service helper only writes tenants + a subscription row (`provision-tenant.ts:53-75`). It creates neither a seat pool/contract nor per-learner plan assignments. The actual runtime resolves assignments first and refuses tenant fallback with 2+ learners (`packages/entitlement-runtime/src/learner-plan.ts:113-157`), leaving unassigned learners on Free. Therefore for a tenant with two existing unassigned learners, the isolated provision action does not itself grant each learner the requested plan, even if it returns ok and seatLimit=40.

This does not mean enterprise contracts or learner assignments are universally absent: the sales fulfillment and learner assignment systems exist. Connect or clearly scope the direct action so operators see exactly whom it covers and which fulfillment remains. Verify after provisioning through the same tutor/session entitlement resolver the learner will use. Raising a tenant seat cap controls learner creation; it is not purchase settlement, seat assignment or proof of paid tutor access. Preserve per-learner paid isolation for family tenants rather than restoring unsafe shared subscription fallback.

### C09 — Medium: older coupon codes and large populations fall out of the operator view

Manual coupon list returns newest 500 (`coupons.ts:268-277`); CouponsClient uses an unpaginated fetcher and explicitly disables query controls (`:522-530,568`). Two legitimate 500-code batches can make the first batch unreachable from the normal list once newer codes exist. Seats similarly caps at 1000 and ignores cursor/search/filter while claiming server-cursor behavior. This is a scale/completeness gap, not a placeholder attribute. Add cursor/search/filter/export or batch retrieval with true totals, stable ordering, field-level access and audit. Test >500 coupons and >1000 tenants and make summaries use all eligible rows or explicitly disclose scope.

## SaaS capability boundary and positive evidence

- Plans, per-learner entitlements and household billing have real shared catalogs/runtime/service implementations. The platform subscription dialog is a direct grant tool using legacy enterprise/district/school/family choices (`SubscriptionsClient.tsx:39-40`), not a full catalog/pricing/paid-subscription editor.
- Coupon creation/bulk/email binding/deactivation/redemption history are click-wired. Discount reservations defer redemption until provider-confirmed paid checkout; do not count lookup as a sale. Price campaigns have real create/publish/revoke/sync, capability checks, versioned receipts and provider sync (`routes/price-campaigns.ts:617-736` and CampaignsClient). Preserve them.
- Provider webhooks use signature verification and a durable inbox (`webhooks.ts:119-258`), with replay and scheduled reconciliation (`billing-svc/src/index.ts:219-229,340-355`). Recovery UI is real inbox/reconciliation monitoring/replay, not a replacement for customer-level finance tools.
- Invoice mirrors/PDF links and failed-payment notifications exist (`routes/plans.ts:1194-1221`; `webhooks.ts:1295-1397`). The platform billing page intentionally omits invoice creation (`billing/page.tsx:28-30`); no invoice-create backend is promised there. Full invoice browsing/creation/credit/refund/receivables needs explicit product scope and implementation.
- Service-cost period/components/revenue/reconciliation/close has an actual platform workbench. It is distinct from the broken account MRR rollup and should not be reported as absent.
- The platform `intel/licenses` area manages content/model rights and license authorities; do not confuse it with paid SaaS seats/learner subscription coverage.
- No tax configuration, tax exemption workflow, operator tax breakdown/reconciliation or tax policy console was identified in the audited platform app/billing routes. That is an unresolved product/operational scope item, not proof of provider tax-account configuration or a legal conclusion. Likewise, a tested integration is not PCI, accounting, tax or legal certification.

## Required frontend/backend/integration work

1. Freeze typed account/subscription/learner/grant/seat/invoice/payment/adjustment and currency/amount contracts with strict unknown states. Repair the exact three grid envelopes and implement real server pagination/query/summary scope before adding buttons.
2. Separate paid subscription/provider status, complimentary grant, term/renewal state, entitlement coverage and invoiced/collected/revenue values. Show authorized detail/drilldowns with evidence freshness and source, and never turn missing finance data into zero or current.
3. Fix invoice finalization/payment truth and legacy local-only plan changes. Keep duplicate/out-of-order provider event handling, durable inbox, reconciliation and last-provider-version guards. Wire new UI only after financial mutations have receipts and pending/failure semantics.
4. Complete enterprise quote→acceptance→authorization→initial fulfillment→contract/seat/assignment→actual learner access, plus expansion/renewal/cancel/suspend/resume, through existing services. Add BFF allowlisting, permission and step-up policy for the actual operations, not broad proxy access.
5. Implement adjustment policy/case/subscription recovery UI from real APIs, preserving independent approval and refund-versus-revoke distinctions. Add general invoice/refund/dispute/tax functions only through concrete agreed provider contracts and product decisions; leave genuinely unavailable scope honest until implemented.
6. Add durable grant/coupon-batch operation identities, atomic or resumable writes, audit and safe replays. Reconcile direct tenant grants with per-learner and enterprise assignment authorities; show coverage proof in the operator UI.

## Essential end-to-end tests

Use isolated synthetic tenants and provider test-mode/sandbox resources. Do not run real charges/refunds as audit validation.

- Nonempty accounts/seats service data renders in real app roots; actual search/sort/tab/cursor transitions work; summary totals agree at >page-size/>population caps; Adjust cap and subscription detail can be reached and read back.
- Realized missing MRR/custom enterprise amount shows unavailable, not $0. Multiple learner subscriptions, trials, expired grants, canceled-but-period-active, failed/unpaid, unknown provider and mixed-currency values retain correct distinct status/units/basis.
- A finalized/open/unpaid invoice never writes paidAt/paymentStatus=paid or restores a retrying add-on. Provider-confirmed paid does; duplicate, delayed and cross-invoice events cannot regress newer truth. Drop a webhook, replay/reconcile and verify provider→mirror→entitlement→UI agreement.
- Provider outage or rejected plan change leaves no false local success. Test pending confirmation, DB failure after provider action, retries under the same operation key and read-after-write reconciliation.
- Enterprise quote revisions/prices/terms are server authoritative; acceptance binds the exact revision; authorization proves payment or explicit approved terms; first fulfillment and each retry are idempotent. Verify actual seats, assignments, entitlement and a learner tutor session, then expansion/renewal/suspend/resume/expiry/released learner boundaries.
- Direct admin grant for 0/1/2+ learner tenants, existing assignments and active paid/contract subscriptions has explicit scope, no accidental overwrite or duplicated grant, correct expiry and actual resolver agreement. Tenant cap changes cannot silently charge or create paid coverage.
- Coupon batch500 plus second batch: all authorized codes remain retrievable. Interrupt generation after partial writes, lose the response, retry and prove stable batch output/no extra active codes. Exercise time window, per-user/budget/email caps, concurrent final redemption, abandoned checkout hold release and paid discounted invoice confirmation.
- Different authorized operators propose/approve adjustment policy; self-approval/refused step-up is visible. Refund/dispute cases with absent policy/ambiguous mapping remain held, not green. Customer access revocation is versioned/idempotent and does not claim a refund. Any actual refund workflow handles partial/full/failed/ambiguous provider states and exactly one receipt.
- Read-only finance/support roles cannot mutate; revoked/deactivated/current-role changes and impersonation restrictions are enforced at service as well as BFF. Cross-tenant invoice/payment/detail requests fail; no secrets/card data leaks in UI/log/export.
- Dunning notifications, grace/access policy and retry/payment recovery are coherent; old failed invoices cannot mask later recovery. Required jobs with zero executions/missing credentials remain unverified. Record source/provider object/event IDs, final tested SHA, command and passed/failed/skipped counts, real UI traces and DB/provider receipt comparisons.

## Verification and limits

Inspected current platform app route/client/BFF adapters and relevant billing/admin/runtime services. Ran only the exact grid adapter's isolated read-only unit probe (5 assertions passed). Did not run DB service suites, actual app browsers, provider sandbox lifecycle or scheduled jobs. Existing tests were inspected selectively; their presence is not proof these journeys pass. All other runtime/provider/UI execution remains required.

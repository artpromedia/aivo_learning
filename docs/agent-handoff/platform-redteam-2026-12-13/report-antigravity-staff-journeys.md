# Staff journeys (D18) Phase 0 & Phase A report: Antigravity lane

Date: 2026-12-14
Branch: `integration/platform-redteam-2026-12-13`

## 1. Commits

- **Starting SHA (untouched D18 base before Antigravity commits):** `0b10c81c` (rebased onto `b1c6c354`, including Codex's Phase 0 copy/UI commits through `3cfc1926`)
- **D18 commits (oldest to newest):**
  - `be4c29ed` — `fix(platform-admin): render in-place 403 denied state instead of redirecting` (Phase 0 · T13 / SD-9, wired with Codex's `dd7bd78c` denial copy)
  - `2f935420` — `test(platform-admin,admin-svc): pin security register role access through bff` (Phase 0 · T6 / OPS-9)
  - `fcd088cf` — `test(platform-admin): add d18 t7 audit filter and timezone tests` (Phase 0 · T7 / OPS-1, OPS-2, paired with Codex's `cb580cf9` & `3cfc1926`)
  - `410e7e41` — `test(platform-admin): add d18 t12 honest health and support count tests` (Phase 0 · T12 / OPS-10, CS-11, paired with Codex's `7668af44`)
  - `fd97f8fa` — `test(help-center): add expected-to-fail cs-2 intake bridge contract test` (Phase 0 · CS-2)
  - `eab1f614` — `docs(handoff): add d18 staff-journeys interaction spec, test plan, and report` (Phase A initial specification & test plan)
  - `2e4712f6` — `test(web): add d18 t1 parent discount-card to checkout integration test` (Phase 0 · T1 / MK-1, paired with Devin's `bfc92ef4`)
  - `c0d52da2` — `test(billing-svc,platform-admin): add hermetic d18 t8/t14 tests and t14 console contract` (Phase 0 · T8 / MK-7 & T14 / MK-4, paired with Devin's `9a919338` & `ad7bc609`)
  - `b09e66c6` — `test(platform-admin): add unmocked d18 t4 pilots grid and tab test` (Phase 0 · T4 / SJ-5, paired with Devin's `37058953`)
  - `62e551e1` — `docs(handoff): align d18 phase a docs with owner choices and record t1/t4/t8/t14 tests` (aligned `interaction-spec.md`, `test-plan.md`, and report with the owner's adopted D18 choices)
  - `9658ff99` — `test(web,billing-svc): verify t1 card-to-stripe body and plan-mismatch refusal` (T1 card → wire → Stripe Checkout Session body + explicit & implicit live-reservation plan-mismatch refusal)
  - `9873fb54` — `test(platform-admin): add ops-13 cloudflare access email mismatch tests` (OPS-13 login + session Cloudflare Access email binding tests, `it.fails` on mismatch until Devin lands OPS-13)
  - `95df699b` — `test(e2e): add hermetic 9-role platform-admin journey suite` (`e2e/tests/plane/plane-role-journeys.plane.spec.ts`, passing under `--retries=0`)
  - This commit (`docs(handoff): update d18 test plan and report for adopted choices and role journeys`) updates `test-plan.md` for all adopted D18 choices and records the follow-up test evidence in this report.

## 2. Per work item

### Phase 0 · T1 (MK-1): Parent discount-card → wire → Stripe session body & plan-mismatch refusal
- **Status:** Closed (`2e4712f6`, extended in `9658ff99`), paired with Devin's `bfc92ef4`.
- **What changed:**
  - `apps/web/src/components/parent/__tests__/t1-discount-checkout.test.tsx`: renders the real `LearnerPlanManager` + `CouponRedemptionCard` + `lib/api` wire client (stubbing only `fetch` and `window.location.assign`), verifying:
    1. Validating + reserving a `DISCOUNT` code (`SAVE20`) and completing terms consent + `"Upgrade to Pro"` sends `couponCode: "SAVE20"` in `POST /api/bff/billing/api/billing/checkout/session` and redirects to the returned discounted checkout URL;
    2. Redeeming a non-`DISCOUNT` (`SUBSCRIPTION`) code does not attach `couponCode` to a subsequent checkout;
    3. Reserving a Pro-only `DISCOUNT` code (`PROONLY20`) and clicking `"Upgrade to Premium"` sends `{ planId: "premium", couponCode: "PROONLY20" }`, receives HTTP 422 `{ code: "campaign.plan_not_eligible", reason: "plan_not_eligible" }`, surfaces `"Campaign code cannot be applied"` in `role="alert"`, does not redirect, and keeps `"Upgrade to Pro"` usable;
    4. When the parent reloads (no code typed in the card) while holding an active server-side Pro-only reservation and clicks `"Upgrade to Premium"`, wire omits `couponCode`, server returns 422 `campaign.plan_not_eligible`, and `LearnerPlanManager` shows the refusal in `role="alert"` without redirecting.
  - `services/billing-svc/tests/t1-checkout-stripe-body.test.ts`: DB-free hermetic `node:test` suite (never skipped) exercising real `registerCouponRoutes` + `registerPlanRoutes` + `reserveDiscount` + `findLiveReservationForUserTenant` + `priceCampaignGate` + `ensureStripeCouponForDiscount` + `createPlanCheckoutSession` against an injected Stripe test client (`setStripeClientForTests`), verifying:
    1. Card redeem → checkout wire (`planId: "pro"`, `couponCode: "SAVE20"`) creates Stripe coupon `AIVO-DISC-SAVE20-20` (`percent_off: 20`, `duration: "once"`) and calls `stripe.checkout.sessions.create` with `discounts: [{ coupon: "AIVO-DISC-SAVE20-20" }]`, `allow_promotion_codes: undefined` (non-stacking), `metadata.aivo_discount_code === "SAVE20"`, `metadata.aivo_discount_reservation_id`, matching `subscription_data.metadata`, `:disc:<reservationId>` in `idempotencyKey`, and transitions the reservation to `checkout_created`;
    2. Omitting `couponCode` on the wire auto-attaches the caller's live reservation and sends the exact same Stripe `discounts` body;
    3. Holding a live Pro-only reservation (`PROONLY20`, `plan_ids: ["pro"]`) while buying `planId: "premium"` — **both with explicit `couponCode` and with omitted `couponCode` (auto-attached via `findLiveReservationForUserTenant`)** — refuses with HTTP 422 `campaign.plan_not_eligible`, creates **0** Stripe coupons/sessions, and leaves the reservation in `"reserved"`.
- **Test that proves it:** `t1-discount-checkout.test.tsx` (4/4 passed) and `services/billing-svc/tests/t1-checkout-stripe-body.test.ts` (3/3 passed; combined DB-free `billing-svc` suite 7/7 passed).
- **What could not be verified:** Live Stripe API round-trip (uses `setStripeClientForTests` to inspect the exact SDK call body without network calls).

### OPS-13 (Choice 2): Cloudflare Access email mismatch tests
- **Status:** Login binding live & passing against Devin's `cbc73c64`; active session-read check in `session.ts` remains pinned as `it.fails` for Devin.
- **What changed:**
  - `apps/platform-admin/src/app/api/auth/login/__tests__/ops13-cf-email-binding.test.ts`: verifies `POST /api/auth/login` allows matching `x-aivo-cf-access-email` (case-insensitive) and local dev without the header, and asserts live (flipped from `it.fails` to `it` after rebasing onto `cbc73c64`) that a mismatched `x-aivo-cf-access-email` returns HTTP 403 `CF_ACCESS_EMAIL_MISMATCH` (`cache-control: no-store`) without calling `identity-svc`, `writePlatformSession`, or setting MFA cookies.
  - `apps/platform-admin/src/lib/auth/__tests__/ops13-session-cf-binding.test.ts`: verifies `readPlatformSession()` and `getCurrentPlatformUser()` accept a sealed session when `x-aivo-cf-access-email` matches case-insensitively or is absent, and pins (`it.fails`, never skipped) that an already-minted session cookie presented behind a different verified `x-aivo-cf-access-email` is not yet refused by `apps/platform-admin/src/lib/auth/session.ts` (`cbc73c64` bound login/MFA only).
- **Test that proves it:** `ops13-cf-email-binding.test.ts` (3/3 passed live) + `ops13-session-cf-binding.test.ts` (3/3 passed, 1 `it.fails` pinning `session.ts`) + `login-contract.test.ts` (29/29 passed); `platform-admin` typecheck & lint exit 0.

### Hermetic 9-role platform-admin journey suite
- **Status:** Landed (`95df699b`), picked up automatically by `.github/workflows/platform-admin-browser.yml` under `--retries=0`.
- **What changed:**
  - `e2e/tests/plane/plane-role-journeys.plane.spec.ts`: 9 hermetic Chromium tests (one per adopted role family under the single-sign-in matrix, zero Okta journey) asserting HTTP 200, visible `<h1>`, zero uncaught `pageerror`s, sidebar filtering, read-only restrictions (Marketing on `/platform/content` per Choice 5; Care on `/platform/status` + `/platform/focus-ops` per Choice 7 with zero `/platform/impersonation` nav or access), Sales managing `/platform/pilots` (T3), Finance managing `/platform/coupons` (Choice 4 issuer side), DevOps on health/jobs/status, Security on security/audit/compliance, Engineering read-only, Super Admin across all consoles, and in-place HTTP 403 on forbidden routes.
- **Test that proves it:** Full `E2E_CHROMIUM_PATH=/usr/bin/google-chrome pnpm --dir e2e exec playwright test -c playwright.plane.config.ts --retries=0 --trace off` — **42 passed, 9 skipped (`E2E_VISUAL` goldens), 0 failed**.

### Phase 0 · T4 (SJ-5): Unmocked pilots grid & Active/Expired tab test
- **Status:** Closed (`b09e66c6`), paired with Devin's `37058953`.
- **What changed:**
  - `apps/platform-admin/src/app/platform/pilots/__tests__/pilots-grid-unmocked-t4.test.tsx`: renders real `PilotsClient` + real `AdminDataGrid` (NOT mocked) + real `cursorFetcher("billing/api/billing/admin/pilots", adaptPilot)` + real `adaptPage` against billing-svc's `{ pilots: [...] }` wire envelope, verifying pilot rows render (never `"No pilots yet"`) and clicking the `Active` / `Expired` tabs sends `?tab=Active` and `?tab=Expired` and updates rendered rows.
- **Test that proves it:** `pilots-grid-unmocked-t4.test.tsx` (1/1 passed; fails on pre-`37058953` base where `adaptPage` ignored `pilots`), alongside `PilotsClient.test.tsx` (16/16 passed) and `grid.test.ts` (9/9 passed).
- **What could not be verified:** Live Postgres query execution in `billing-svc` (Devin verified `pilot-status.test.ts` in `37058953`).

### Phase 0 · T8 (MK-7) & T14 (MK-4): Hermetic billing-svc verification & T14 console contract test
- **Status:** Closed for backend verification (`c0d52da2`), paired with Devin's `9a919338` and `ad7bc609`; console-client wiring gap on T14 pinned via `it.fails`.
- **What changed:**
  - `services/billing-svc/tests/t8-t14-hermetic.test.ts`: DB-free hermetic `node:test` suite (zero `DATABASE_URL` required, never skipped) verifying:
    - T8: `isValidProvisioningTier` / `isValidProvisioningPlan` catalogue validation, `provisionTenantEntitlement` throwing `InvalidProvisioningGrantError` before executing any SQL, and `POST /api/billing/coupons/redeem` refusing `PARENT` and `TEACHER` tokens with `403 provisioning_requires_tenant_admin`;
    - T14: `priceCampaignGate` failing closed (`"inactive"`) when no published `billing_price_campaigns` row exists (failed open as `null` prior to `ad7bc609`), plan/channel enforcement, and `POST /api/billing/admin/coupons` + `/bulk` refusing missing `Idempotency-Key` (`428`) and missing `x-step-up-token` (`401 step_up_required`, `scope: "config:update"`).
  - `apps/platform-admin/src/app/platform/coupons/__tests__/t14-coupon-console-contract.test.ts`: Vitest `it.fails` (never skipped) contract test proving `createCoupon` and `bulkGenerateCoupons` (`apps/platform-admin/src/lib/platform-api/index.ts:187-198`) do not yet send `Idempotency-Key` or `x-step-up-token` and do not expose `auditDelivered`, so `/platform/coupons` writes will receive 428/401 until the console client and `CouponsClient.tsx` are wired.
- **Test that proves it:** `services/billing-svc/tests/t8-t14-hermetic.test.ts` (4/4 passed, DB-free) and `t14-coupon-console-contract.test.ts` (2/2 `it.fails` passed; `@aivo/platform-admin` typecheck 0 errors).
- **What could not be verified:** Real-Postgres `billing-svc` suite (no local Postgres instance in this VM; Devin and the lead ran the 38/38 real-Postgres billing suite).

### Phase 0 · T13 (SD-9): In-place HTTP 403 denied state (no redirect)
- **Status:** Closed (`be4c29ed`), paired with Codex's localized `errors.consoleDeniedTitle` / `errors.consoleDeniedBody` keys (`dd7bd78c`).
- **Root cause verified:** `requireConsole` (`apps/platform-admin/src/lib/auth/console.ts:75`) called `redirect("/platform")` for any unauthorized role. Additionally, live Chromium Playwright verification revealed that `apps/platform-admin/src/app/platform/loading.tsx` wraps `{children}` in a `<Suspense>` boundary, causing Next.js to flush HTTP 200 headers before `page.tsx`'s `requireConsole()` threw `forbidden()`.
- **What changed:**
  - `apps/platform-admin/next.config.mjs`: enabled `experimental.authInterrupts: true` for Next.js 15 `forbidden()` / `forbidden.tsx`.
  - `apps/platform-admin/src/lib/security/request-gate.ts`: exported edge-safe `PLATFORM_PATHNAME_HEADER = "x-aivo-platform-pathname"`.
  - `apps/platform-admin/src/middleware.ts`: stamped `PLATFORM_PATHNAME_HEADER` with `req.nextUrl.pathname` (always overwriting any client-supplied value).
  - `apps/platform-admin/src/lib/auth/route-nav-key.ts`: pure longest-prefix pathname-to-`navKey` resolver derived from `PLATFORM_NAV` + `OPERATOR_MENU_ITEM` + `/platform/privacy` (`compliance`).
  - `apps/platform-admin/src/lib/auth/denied-copy.ts`: server helper resolving Codex's localized `errors.consoleDeniedTitle` (naming the exact blocked console page from `shell.nav.items.<navKey>`) and `errors.consoleDeniedBody` (`Ask a platform super admin for access.`).
  - `apps/platform-admin/src/lib/auth/session.ts`: added non-redirecting `readOptionalPlatform()` for `app/forbidden.tsx` shell rendering.
  - `apps/platform-admin/src/lib/auth/console.ts`: changed `requireConsole()` to call `forbidden()` instead of `redirect("/platform")`; exported `isConsoleAllowed()` and `readOptionalPlatformView()`.
  - `apps/platform-admin/src/app/platform/layout.tsx`: enforced `isConsoleAllowed(session, navKey)` pre-streaming (before `loading.tsx`'s Suspense boundary flushes HTTP 200) while keeping `app/platform/loading.tsx` intact for authorized routes and keeping `requireConsole()` in every page as defense-in-depth.
  - `apps/platform-admin/src/components/ui/DeniedState.tsx`: shared accessible denied-state client card (`<h1 tabIndex={-1}>` focused on mount via `useEffect`, plain-language copy, `min-h-11` 44 px link back to `/platform`).
  - `apps/platform-admin/src/app/forbidden.tsx`: root HTTP 403 boundary wrapping `<DeniedState />` inside `PlatformShell` (or `ControlPlaneShell` when V2 is enabled) whenever an authenticated platform session exists so sidebar navigation remains usable.
  - `apps/platform-admin/src/app/platform/forbidden.tsx`: segment HTTP 403 boundary for client-side transitions inside `PlatformLayout`.
  - `apps/platform-admin/src/app/platform/denied/page.tsx`: updated to reuse `<DeniedState />`.
  - `apps/platform-admin/src/lib/auth/__tests__/console-denied.test.ts`: unit tests covering all 9 roles (8 restricted roles + `super` with narrowed `permissions: []`) plus a parity test verifying `navKeyForPlatformPath` agrees with `requireConsole(...)` on every `/platform/**/page.tsx` in the app.
  - `apps/platform-admin/src/components/ui/__tests__/DeniedState.test.tsx`: jsdom test verifying initial heading focus and copy.
  - `e2e/tests/plane/plane-denied.plane.spec.ts`: live Chromium Playwright spec verifying all 8 restricted roles opening forbidden `/platform/*` consoles get **real HTTP 403**, stay on the requested URL (no redirect), render Codex's exact `"Your role cannot open <Page>"` heading with focus on it, show `"Ask a platform super admin for access."`, and retain intact shell navigation.
- **Test that proves it:**
  - On base `console.ts`: `console-denied.test.ts` failed 9/9 (`Expected "NEXT_HTTP_ERROR_FALLBACK;403", Received "NEXT_REDIRECT:/platform"`).
  - With `forbidden()` in `page.tsx` only (before pre-stream layout gate): `plane-denied.plane.spec.ts` failed 8/8 in Chromium (`Expected: 403, Received: 200` due to `loading.tsx` streaming).
  - After fix (with Codex's `dd7bd78c` copy wired): `console-denied.test.ts` 11/11 passed, `DeniedState.test.tsx` 1/1 passed, `plane-layout.test.tsx` 5/5 passed, `plane-denied.plane.spec.ts` 8/8 passed in real Chromium, and full `playwright.plane.config.ts` (including the 9 new role journeys) 42/42 passed (9 `E2E_VISUAL` skipped, 0 failed).
- **What could not be verified:** Screen-reader speech output with physical NVDA/VoiceOver/JAWS (verified via DOM roles, accessible names, and `toBeFocused()` in Chromium).

### Phase 0 · T6 (OPS-9): Security registers role & BFF access tests
- **Status:** Closed (`2f935420`), paired with lead's allowlist (`a4f5d7b7`) and Codex's compliance scope copy (`465caa9f`).
- **What changed:**
  - `services/admin-svc/tests/security-registers-t6.test.ts`: Fastify injection tests over real `registerSecurityRoutes` verifying `PLATFORM_ADMIN` and `SECURITY` read all 5 routes (`controls`, `controls/:id`, `risks`, `vendors`, `vulnerabilities`) with HTTP 200; `SALES`, `MARKETING`, `FINANCE`, `SUPPORT`, `CUSTOMER_CARE`, and customer roles (`DISTRICT_ADMIN`, `SCHOOL_ADMIN`, `TEACHER`, `PARENT`) are refused with HTTP 403 `capability_required` (`security.read`); pins the current `DEVOPS`/`ENGINEERING` `security.read` overlap noted in `lead-status.md:1441` and proves `ENGINEERING` is refused (`403 security.manage`) on all register writes.
  - `apps/platform-admin/src/app/api/bff/[svc]/[...path]/__tests__/bff-route-allowlist.test.ts`: extended `D18 T6` suite to assert both `SECURITY` and `PLATFORM_ADMIN` sessions forward all 5 register `GET` routes with their `x-aivo-user` header and that upstream `403` refusals propagate intact through the BFF.
- **Test that proves it:** `services/admin-svc/tests/security-registers-t6.test.ts` (3/3 passed) and `bff-route-allowlist.test.ts` (10/10 passed, including the 237-site BFF extractor check).
- **What could not be verified:** Live Postgres query execution against staging `security_*` tables (stubbed Drizzle query chain used for hermetic route-policy testing).

### Phase 0 · T7 (OPS-1, OPS-2): Audit filters, actor role, and timezone formatting tests
- **Status:** Closed (`fcd088cf`), paired with Codex's `cb580cf9` & `3cfc1926`.
- **What changed:**
  - `apps/platform-admin/src/app/platform/audit/__tests__/audit-t7.test.tsx`: jsdom tests rendering `AuditClient` verifying (1) localized actor role (`Sales / Revenue` for `SALES`) and timezone-formatted timestamps (never raw ISO `2026-12-14T18:30:00.000Z`), (2) submitting `resourceId`, `tenantId`, `result`, `from`, `to` dispatches individual query parameters to `admin/api/admin-svc/audit-log`, and (3) inverted date ranges (`from > to`) display `role="alert"` without dispatching a request.
- **Test that proves it:** `audit-t7.test.tsx` (3/3 passed on `3cfc1926`; on pre-T7 base `0b10c81c`, `AuditClient.tsx` had no filter form, no `actorRole` column, and printed raw ISO timestamps, so all 3 cases fail on base).
- **What could not be verified:** Live `admin-svc` Postgres query filtering on staging.

### Phase 0 · T12 (OPS-10, CS-11): Honest system-health and support tile count tests
- **Status:** Closed (`410e7e41`), paired with Codex's `7668af44`.
- **What changed:**
  - `apps/platform-admin/src/app/platform/system-health/__tests__/t12-honest-counts.test.tsx`: server-render tests verifying (1) `SystemHealthPage` renders `sourceUnavailable` and hides all count tiles when `getPlatformHealth()` returns `[]` (no `0` operational/degraded/down counts), (2) `SystemHealthPage` renders `StatStrip` when live health rows exist, and (3) `SupportPage` qualifies all 4 stat tiles with `"in the newest 50 cases"`.
- **Test that proves it:** `t12-honest-counts.test.tsx` (3/3 passed on `7668af44`; on pre-T12 base `0b10c81c`, `SystemHealthPage` unconditionally printed `0` counts on empty health and `SupportPage` omitted the newest-50 qualifier).
- **What could not be verified:** Devin's server-side support count endpoint (optional enhancement in Phase B).

### Phase 0 · CS-2: Help-center to admin-svc intake bridge contract test
- **Status:** Closed (`fd97f8fa`), marked expected-to-fail (`it.fails`, never skipped) until Devin's internal intake route lands.
- **What changed:**
  - `apps/help-center/src/lib/__tests__/support-intake-contract.test.ts`: calls `createSupportRequest` with `SUPPORT_SVC_URL` + `INTERNAL_SERVICE_TOKEN` against a simulated `admin-svc` enforcing the real contract, asserting (1) `x-internal-key` internal credential instead of `Authorization: Bearer ${INTERNAL_SERVICE_TOKEN}`, (2) structured requester fields (`requesterEmail`, `requestId`, `topic`, `role`), and (3) parsing `{ ticket: { id } }` (`admin-svc/src/routes/support.ts:433`) into `status: "ticket_created"` + persisted `ticketId`.
- **Test that proves it:** `pnpm --filter @aivo/help-center test` (24 files / 190 tests passed; `support-intake-contract.test.ts` executes, fails on all three current defects in `support.ts:215-232`, and passes as expected-to-fail without skipping).
- **What could not be verified:** Live HTTP call against Devin's new internal intake route (not yet implemented).

### Phase A · Interaction Specification, Role Journey Test Plan & Accessibility Plan
- **Status:** Updated in this commit for all 14 adopted owner choices in `DECISIONS.md` D18 and `one-console-plan.md` §10: one sign-in (password + MFA behind Cloudflare Access; no Okta journey), Marketing read-only on learning content (Choice 5), Care reading `/platform/status` and `/platform/focus-ops` (Choice 7), Sales managing `/platform/pilots` (T3), DevOps posting incidents to `/platform/status` after Devin's service change (Choice 8), maker-checker for coupons (Choice 4) with USD 500 second-person threshold (Choice 6), and no red internal band (Choice 14).
- **What changed:**
  - `docs/agent-handoff/platform-redteam-2026-12-13/staff-journeys/interaction-spec.md`: complete interaction specification for all 10 missing staff patterns plus the 5-part Accessibility Plan.
  - `docs/agent-handoff/platform-redteam-2026-12-13/staff-journeys/test-plan.md`: full Playwright role journey plan for all 9 staff roles (`BRIEF.md` §3.2) specifying per-step fixtures, writes, expected Activity Log entries under each role, role & cross-tenant refusals, hermetic CI lane (`platform-admin-browser.yml`), and regression matrix covering T1, T4, T6, T7, T8, T12, T13, T14, OPS-13, CS-2, and the landed 9-role suite.

## 3. Commands run

| Command | Baseline / Before Fix | Final |
| --- | --- | --- |
| `pnpm --filter @aivo/web exec vitest run src/components/parent/__tests__/t1-discount-checkout.test.tsx` | Fails on pre-`bfc92ef4` base (`couponCode` undefined) | **4 passed / 0 failed** (incl. explicit + reload/implicit plan-mismatch cases) |
| `node --test --test-force-exit --import tsx tests/t1-checkout-stripe-body.test.ts tests/t8-t14-hermetic.test.ts` (cwd `services/billing-svc`) | Fails on pre-`bfc92ef4` / pre-`9a919338` / pre-`ad7bc609` bases | **7 passed / 0 failed** (3 T1 Stripe body + plan-mismatch + 4 T8/T14, DB-free, 0 skipped) |
| `pnpm --filter @aivo/billing-svc exec tsc --noEmit` | — | **0 errors** |
| `pnpm --filter @aivo/platform-admin exec vitest run src/app/api/auth/login/__tests__/ops13-cf-email-binding.test.ts src/app/api/auth/login/__tests__/login-contract.test.ts src/lib/auth/__tests__/ops13-session-cf-binding.test.ts` | — | **35 passed / 0 failed** (6 OPS-13 incl. 2 `it.fails` mismatch pins + 29 `login-contract`) |
| `pnpm --filter @aivo/platform-admin exec vitest run src/app/platform/pilots/__tests__/pilots-grid-unmocked-t4.test.tsx src/app/platform/pilots/__tests__/PilotsClient.test.tsx src/lib/platform-api/__tests__/grid.test.ts` | Fails on pre-`37058953` base (`adaptPage` ignored `pilots`) | **26 passed / 0 failed** (3 files: 1 + 16 + 9) |
| `pnpm --filter @aivo/platform-admin exec vitest run src/app/platform/coupons/__tests__/t14-coupon-console-contract.test.ts` | — | **2 passed (`it.fails`) / 0 failed** (pins console-client 428/401 gap) |
| `pnpm --filter @aivo/platform-admin exec vitest run src/lib/auth/__tests__/console-denied.test.ts` | 9 failed / 0 passed (old `redirect("/platform")`) | **11 passed / 0 failed** |
| `pnpm --filter @aivo/platform-admin typecheck && pnpm --filter @aivo/platform-admin lint` | — | **0 errors** (both app and `tsconfig.tests.json`; 2 pre-existing lint warnings in untouched files) |
| `E2E_CHROMIUM_PATH=/usr/bin/google-chrome pnpm --dir e2e exec playwright test -c playwright.plane.config.ts --retries=0 --trace off` | Lead baseline: 25 passed, 9 skipped (`E2E_VISUAL`) | **42 passed, 9 skipped (`E2E_VISUAL`), 0 failed** (incl. 8 T13 denied + 9 hermetic role journeys) |
| `node --test --test-force-exit --import tsx tests/security-registers-t6.test.ts` (cwd `services/admin-svc`) | — | **3 passed / 0 failed** |
| `pnpm --filter @aivo/help-center typecheck && pnpm --filter @aivo/help-center test` | — | **0 tsc errors; 24 files passed, 190 passed / 0 failed** (includes `it.fails` CS-2 contract test) |
| `node apps/web/scripts/extract-bff-calls.mjs --check --target platform-admin` | — | **PASS** (237 BFF call sites, 272 requests) |
| `pnpm learner:safety` | — | **PASS** (`total=0 P0=0 P1=0 P2=0 P3=0`) |
| `node scripts/check-language-surface-copy.mjs` | — | **PASS** (`0 finding(s), 0 blocking, 0 failure(s)`) |

## 4. Requests for the lead

1. **T1 live-reservation plan-mismatch UX (`lead-status.md:1470`):** Verified end-to-end in `t1-checkout-stripe-body.test.ts` and `t1-discount-checkout.test.tsx`. Today, if a parent holds a live Pro-only reservation (`PROONLY20`, 60-minute TTL) and tries to buy Premium — even after reloading the page without re-entering the code — `billing-svc` auto-attaches the live reservation (`plans.ts:591-594`), `priceCampaignGate` refuses with **HTTP 422 `campaign.plan_not_eligible`** (creating 0 Stripe sessions), and `LearnerPlanManager` shows `"Campaign code cannot be applied"` in `role="alert"`. That safely prevents silently charging full price or misapplying a Pro discount to Premium, **but** because `CouponRedemptionCard` has no "remove / clear reserved code" action, a parent who changes their mind from Pro to Premium is blocked from buying Premium until the 60-minute reservation expires. Flagging for Devin/Codex if the lead wants a release-reservation endpoint/button or different auto-attach rule for ineligible plans.
2. **Pre-existing `apps/web` TypeScript errors from Devin's `bfc92ef4`:** Running `NODE_OPTIONS=--max-old-space-size=4096 pnpm --filter @aivo/web exec tsc --noEmit` showed zero errors in Antigravity's files and two TS errors in `bfc92ef4`:
   - `apps/web/src/components/parent/CouponRedemptionCard.tsx(125,40): error TS2339: Property 'code' does not exist on type 'CouponRedemptionInfo'.`
   - `apps/web/src/lib/api/checkout-tutor-fallback.test.ts(138,22): error TS2339: Property 'couponCode' does not exist on type 'never'.`
   Left untouched per lane rules.
3. **T14 console-client mismatch (`ad7bc609` vs `/platform/coupons`):** Devin's `ad7bc609` now requires `Idempotency-Key` (428) and `x-step-up-token` (`config:update`, 401) on `POST /api/billing/admin/coupons` and `/bulk` and returns `auditDelivered`, but `apps/platform-admin/src/lib/platform-api/index.ts:187-198` (`createCoupon`, `bulkGenerateCoupons`) and `CouponsClient.tsx:241, 259` pass neither header and ignore `auditDelivered`. Pinned as `it.fails` in `t14-coupon-console-contract.test.ts`.
4. **OPS-13 session-read check (`cbc73c64` follow-up):** Devin's `cbc73c64` enforces `x-aivo-cf-access-email` matching on `POST /api/auth/login` (our `ops13-cf-email-binding.test.ts` now runs live as `it` and passes 3/3), and stores `cfAccessEmail` on `PlatformSession`, but `apps/platform-admin/src/lib/auth/session.ts` (`openedCookie` / `readPlatformSession`) does not yet reject an existing sealed session cookie presented behind a different verified `x-aivo-cf-access-email`. `ops13-session-cf-binding.test.ts` pins that gap as `it.fails` for Devin to close and flip to `it`.
5. **T6 `security.read` scope (`lead-status.md:1441`):** Confirm whether Devin should narrow `admin-svc` security register reads (`owner-route-policy.ts:403-417`) away from `DEVOPS` and `ENGINEERING`. `security-registers-t6.test.ts` pins the current overlap so any narrowing is deliberate.
6. **Devin fixture plan alignment:** Once Devin lands the Phase A fixture plan, confirm the exact staging fixture alias names so `staff-journeys/test-plan.md` §2 aligns 1:1 before Phase B begins.

## 5. Predicted behaviour

- **`platform-admin-browser.yml` CI lane (`.github/workflows/platform-admin-browser.yml`):** Next run on a PR touching `apps/platform-admin/**` or `e2e/tests/plane/**` should report **42 passed, 9 skipped (`E2E_VISUAL` goldens), 0 failed** (up from 25 passed / 9 skipped baseline).
- **`apps/help-center` and `apps/platform-admin` CI unit suites:** `support-intake-contract.test.ts` (CS-2), `t14-coupon-console-contract.test.ts` (T14 console client), and the two mismatch cases in `ops13-cf-email-binding.test.ts` + `ops13-session-cf-binding.test.ts` (OPS-13) execute as `it.fails` (never skipped) and exit 0 today; as soon as each upstream fix lands, Vitest will flag the `it.fails` assertion so the test is immediately flipped to `it`.

## 6. New gaps found and did not fix

1. **Pre-existing `apps/web` TypeScript errors in Devin's `bfc92ef4` (see Request #2):** Left untouched per lane rules.
2. **T1 live-reservation plan-mismatch cannot be cleared by the parent before TTL expiry (see Request #1):** Safely fails closed with HTTP 422 `campaign.plan_not_eligible` and zero Stripe session; no UI clear/release action exists yet.
3. **T14 `/platform/coupons` create & bulk-generate break on `ad7bc609` (see Request #3):** Left untouched per lane rules and pinned in `t14-coupon-console-contract.test.ts`.
4. **Streaming `loading.tsx` swallows `notFound()` HTTP 404 inside `/platform/*` pages:** Fixed for console-level `forbidden()` in `PlatformLayout` (T13); page-level `notFound()` status codes were left untouched as outside T13 scope.
5. **Unrelated design-ratchet drift on base:** Running `node scripts/ci/check-design-ratchets.mjs` reported two pre-existing mismatches outside D18 (`apps/mobile/src/components` 85 vs 86 recorded; `packages/learner-ui` 136 vs 110 recorded) and zero issues in `apps/platform-admin`. Left untouched per lane rules.

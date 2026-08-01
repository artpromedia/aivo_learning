# AIVO Focus — Implementation Log

Branch: `claude/aivo-focus-cross-platform-production-nkpuvv` (from `main` @ `858c132`).
Scope: AIVO Focus — a $9.99/learner/month add-on (`focus`) plus the cross-platform
Focus Mode session engine (Aivo Pad, managed Android, standard Android BYOD, iOS BYOD,
supervised iOS), one architecture, one additive migration sequence, one PR.

Design handoff: `design_handoff_aivo_focus` (boards 1a–1l + docs 00–12 + PRODUCT-SPEC).
The 12 merge-blocking invariants in PRODUCT-SPEC.md govern every surface below.

## Phase 1 — Current-source inventory and impact map

### Billing / entitlements
- `packages/billing-entitlements/src/plans.ts` — canonical catalog (`PlanId = free|pro|premium|enterprise`,
  `PLAN_CATALOG_VERSION`, `getDisplayPrice`). **Impact:** new `src/addons.ts` (AddOnId `focus`,
  `ADDON_CATALOG`, `ADDON_CATALOG_VERSION`, guards, display price). `focus` is NEVER added to `PlanId`.
- `services/billing-svc/src/routes/plans.ts` — `GET /api/billing/plans` returns `addons: []`
  (empty `ADDON_CATALOG` kept for wire compatibility). **Impact:** serve the real add-on catalog.
- `services/billing-svc/src/lib/{stripe,apple,google}.ts` — env-registered Stripe prices
  (`STRIPE_PRICE_PRO/PREMIUM`), `APPLE_PRODUCT_TO_PLAN`, Play registry. **Impact:** add
  `STRIPE_PRICE_FOCUS`, `aivo.focus.monthly` (both stores, base plan `monthly`), add-on
  purchase kind (`aivo_purchase_kind=addon`, `aivo_addon_id=focus`) alongside plan flows.
- Per-learner precedents: `learner_plan_assignments` (partial-unique live row per learner),
  `apps/web/src/server/services/billing/tutorAddons.ts` + `tutor_addon_entitlements`
  (event-spine durable consumer). **Impact:** new canonical `focus_addon_subscriptions`
  table (packages/db) owned by billing-svc; web BFF projection `focus_addon_entitlements`
  via `focus.addon.*` events for the device/session domain.
- Drift gates to extend: `packages/billing-entitlements/tests/catalog-alignment.test.ts`,
  `apps/web/src/i18n/__tests__/pricing-catalog-drift.test.ts`,
  `apps/help-center/src/content/__tests__/registry.drift.test.ts`, `scripts/check-billing-env.mjs`.

### Store identity
- `packages/mobile-store-contract/src/index.ts` — bundle `com.aivolearning.aivo`, package
  `com.aivo.mobile`, EAS `fb7fb48b-…`, products `aivo.{pro,premium}.monthly`, base plan `monthly`,
  `STORE_ENV_VARS`, fail-closed validators. **Impact:** add `FOCUS_ADDON_ID`,
  `APPLE_ADDON_PRODUCT_IDS.focus = GOOGLE_ADDON_PRODUCT_IDS.focus = "aivo.focus.monthly"`,
  `STRIPE_PRICE_FOCUS` env name, add-on-aware validation; widen `appleProductIdFor`/
  `googleProductIdFor` families without touching pro/premium values.
- Lockstep consumers: `apps/mobile/src/lib/storeIdentity.ts` (drift-locked mirror),
  billing-svc verifiers, `scripts/check-mobile-store-identity.mjs` (P0 gate),
  helm values, `.env` examples, store checklists.

### Device domain (server — apps/web BFF)
- `apps/web/src/server/services/devices/{lock-sessions,policy,enrollment,mdm,service}.ts`;
  routes `apps/web/src/app/api/devices/**`; schema `server/db/schema/devices.ts`
  (web migrations next free ≥ 0048). Frozen contract `docs/devices/aivo-pad-provisioning.md`.
- Reuse verbatim: lock-session machine (`locked→completed|overridden|expired`, lazy expiry,
  audited transitions), policy versioning + sha256 checksum + `deviceFacingConfig` redaction,
  hashed device tokens (`timingSafeEqual`).
- **Defects to fix in this branch:** `mdm.ts bridgeForSerial` selects Jamf/AirWatch by serial-hash
  parity (persist real platform/provider instead); `com.aivo.pad.app` stale id in
  `policy.ts`/`mdm.ts`/tests (replace with `com.aivo.mobile` / `com.aivolearning.aivo`);
  `devices.assignedTo` is a display string (add real learner-device relation);
  lock override passcode compare is `===` (make hash + timing-safe, write-only);
  no heartbeat/OS-version reporting (add to sync protocol).
- **New:** focus capability tier per device (8-value contract), learner-scoped pairing codes,
  Focus session protocol v2 (clientOperationId idempotency, out-of-order settlement),
  `focus_policies` (parent) + `focus` block in district `PolicyConfig`, release-command rails,
  entitlement resolver `resolveLearnerFocusEntitlement` (device_included → contract → consumer
  → grace → denied).

### Mobile (apps/mobile — Expo SDK 54, outside pnpm workspace)
- `modules/lesson-lock/` Android-native tier detector (`lock_task|screen_pinning|unavailable`,
  `LessonLockAdminReceiver`, provisioning store) — extend with structured engage/release results +
  `ActivityManager.lockTaskModeState` verification (NONE/PINNED/LOCKED). No second lock module.
- `src/lessonLock/{lessonLockController,LessonLockProvider,deviceEnrollment}.ts` — engage-first
  controller, device-token auth, offline outbox. **Impact:** generalize into a root-level Focus
  device agent mounted above role shells in `App.tsx` (survives login/logout/role switch),
  one Focus session state machine, shared protected-session adapter, literal Lesson Focus Guard
  via `registerNavGuard`/route-intent interception.
- Engagement today is a single call site (`screens/TutorStage.tsx`); HomeworkSession, Quizzes,
  Baseline are not protected. **Impact:** one adapter, four+ protected session types.
- New iOS native module + extensions (FamilyControls/ManagedSettings/DeviceActivity, App Group,
  shield extensions) + deterministic Expo config plugin, alongside existing `plugins/withLessonLock.js`.
- Billing rails: `src/lib/iap.ios.ts`, `src/lib/googlePlayBilling.android.ts`, `screens/Billing.tsx`
  (origin-routed manage; `EXPO_PUBLIC_DISTRIBUTION` fail-closed) — extend for the Focus add-on SKU.

### Web parent + admin
- Parent: `apps/web/src/app/parent/billing/**`, `components/parent/views/SettingsView.tsx`,
  `LearnerPlanManager.tsx`; checkout template `app/api/billing/checkout/session/route.ts`.
  **New:** `/parent/focus` Focus Center (entitlement, devices, pairing, policy, sessions, release);
  parents lack `device:manage` — add guardian-scoped Focus routes keyed on `learners.guardianIds`.
- District: `components/admin/DistrictDeviceConsole.tsx` — fake `bridges` ("Jamf Pro… Synced"),
  server-built English status strings. **Impact:** truthful provider column, Focus columns
  (capability, entitlement source, session, last verified protection).
- Platform admin: `apps/platform-admin` (BFF allow-list registry, `HIGH_RISK_OPERATIONS` step-up
  registry in `packages/security/src/platform.ts`). **New:** `/platform/focus-ops` console +
  admin-svc platform Focus endpoints (none exist today).

### AivoOS (os/aivoos)
- Real: device-tree graft, provisioning chain (`init.aivoos.rc` → `dpm set-device-owner`),
  honest smoke tiers. Fabricated/missing: `build/{Dockerfile,build.sh}` (6 dangling references),
  `scripts/{fetch-release-apk,launch-cuttlefish}.sh`, inactive CI, unread `ro.aivoos.version`,
  permissive sepolicy without property_contexts. **Impact:** implement the missing helpers,
  enforcing-capable sepolicy + property_contexts, user-build Cuttlefish target, signed-APK input
  verification, version reporting through device sync into fleet console, hard-gated
  ODM/BSP/HSM readiness (fail closed, operator checklist).

### CI / DB / i18n / tests
- Release gate: `scripts/run-all-audits.mjs` GATES + fresh `.sweep/findings-*.json`; new Focus
  auditors join it. `migrations.yml` proves up/down for all three migration systems
  (packages/db next `0193`; apps/web next `0048`).
- Feature flags: `packages/feature-flags` `AIVO_FEATURE_*` + web configmap; Focus rollout flags
  land in both (client gating stays server-entitlement-driven; mobile has no env flags by design).
- i18n: author `apps/web/messages/en.json` + all 10 locales (es fr de pt zh ja ko ar hi; additive MT),
  ratcheted audits; Maestro copy audit binds flows to the catalog.
- Tests: apps/web vitest (+PGlite), mobile node:test + jest-expo, billing-svc node:test vs real
  migrated DB, e2e standalone Playwright + Maestro.

## Architecture (one implementation)

1. **Contracts** — `@aivo/billing-entitlements` add-on catalog; `@aivo/mobile-store-contract`
   Focus product identity; new `@aivo/focus-contract` (capability tiers, truth-matrix labels,
   session states, policy schema, protocol v2 wire types, command/release lifecycles,
   analytics event names) shared by web server, mobile, admin, and services.
2. **Billing** — canonical `focus_addon_subscriptions` (packages/db, billing-svc owner; all three
   rails converge; replay + cross-rail protection), `focus.addon.*` events → web BFF projection
   `focus_addon_entitlements`; resolver honors device_included (verified Pad) and enterprise
   contract without fabricating subscriptions.
3. **Device/session** — devices domain gains capability, learner links, pairing, focus sessions v2
   (idempotent, out-of-order-safe), focus policy blocks, truthful commands + release rails.
4. **Clients** — mobile root device agent + one Focus state machine + guard + adapter + native
   modules; web Parent Focus Center; district + platform consoles.
5. **AivoOS** — code-side hardening, honest gates, external inputs fail readiness closed.

Workstream sequencing: contracts → server domains → clients → OS/CI/i18n/tests → gates + report.
All work lands in this one branch and one PR.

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

## Phase 4–10 + 17–18 — Web BFF server domain (devices, focus, billing seam)

Landed in `apps/web` (migration `0048_focus_devices` + down; journal idx 48):

- **Shared Focus device model** — `devices` gains platform/device_class/
  management_mode/mdm_provider/external_device_id, focus capability +
  status + needs_attention_reason, app/OS/AivoOS/security-patch versions,
  is_device_owner, iOS authorization/guided-access/lock-task snapshot,
  iOS selection COUNTS (never identities), last focus test, heartbeat,
  applied policy version/checksum, entitlement_source, setup_state,
  quarantined, revoked_at. `learner_device_links` is the REAL learner
  relation (partial-unique active link per device); `assignedTo` stays as a
  display string. Pad enrollment stamps `management_mode='aivo_pad'`,
  `platform='aivoos'`, `mdm_provider='none'`.
- **Pairing (Phase 6)** — `focus_pairing_codes` + `services/focus/pairing.ts`:
  single-use 8-char codes, sha256-at-rest, 10-min TTL, lazy expiry, generic
  `PAIRING_DENIED`, duplicate-hardware + tenant-isolation denials, PARENT
  CONFIRMATION gate (link + entitlement check), safe reassignment (sessions
  end first), removal; routes `POST /api/devices/focus/pair` (10/min/IP) +
  guardian-scoped `/api/parent/learners/:id/focus/pairing[…]`.
- **Session protocol v2 (Phases 8–9)** — `focus_sessions`
  (clientOperationId unique per device) + `services/focus/sessions.ts`:
  idempotent start (replay → same serverSessionId + settledOutcome),
  terminal settles even when the start never landed (echo reconstruction),
  out-of-order safe (first outcome wins), ONE active session per device
  (guarded supersession), server-clamped deadline (policy cap + 5-min
  tolerance), lazy expiry on read, lesson-shell session-ref validation
  (local refs must match tenant+learner; non-local refs stay opaque per the
  lock-sessions posture). Every v2 session maintains a silent
  `lock_sessions` mirror row so v1 admin surfaces/sync read one feed;
  v1 routes untouched for old Pad clients.
- **Policy (Phase 10)** — district `PolicyConfig` gains a `focus` block
  (`services/focus/policy-schema.ts`, FOCUS_POLICY_LIMITS bounds,
  additive-only accessibility allowances via schema transform,
  `.default({})` forward-compat); NEW `focus_policies` parent-per-learner
  store with versioned + sha256 sorted-key checksummed CRUD; effective
  resolution: managed → district (pool over fleet), BYOD → linked learner's
  parent policy, unlinked BYOD → null (fail closed); device envelope =
  EffectiveFocusPolicy incl. validUntil from offlinePolicyLifetimeHours.
  Kiosk `exitPasscode` never enters the focus envelope.
- **Entitlement resolver (Phase 4)** —
  `services/focus/entitlement.ts#resolveLearnerFocusEntitlement`: verified
  Pad `device_included` (no subscription row) → contract → consumer active
  → grace (window honored lazily) → DENIED. Sources 2–4 read the LOCAL
  `focus_addon_entitlements` projection (documented choice: no synchronous
  billing-svc call on the device hot path; billing-svc rails feed the same
  projection through focus.addon.* events). Errors → denied +
  reconciliationDelayed (UI may say "checking"; enforcement never claims).
- **Billing BFF seam (Phase 5)** — checkout route accepts
  `purchaseKind:'addon'` (guardian-scoped, termsAccepted required,
  STRIPE_PRICE_FOCUS env, aivo_addon_id/aivo_purchase_kind/
  aivo_catalog_version metadata, `/parent/focus` return URLs, NO trial,
  catalog eligibility, cross-rail block "managed on <origin>"); webhook
  decodes `focus-addon|<learnerId>` and publishes
  FOCUS_ADDON_ACTIVATED/DEACTIVATED only after real settlement; durable
  `focus-addon-provisioner` (`services/billing/focusAddons.ts`) upserts the
  projection (idempotent, cross-rail Blocked backstop, externalRef unique
  per origin for replay protection). Focus lifecycle never touches
  learner_plan_assignments. Client: `startFocusAddonCheckout` /
  `getFocusEntitlement` (+ `FocusEntitlementWire`).
- **Release + recovery (Phase 17)** — `focus_release_commands`
  (requested→delivered→device_acknowledged→platform_release_verified→
  completed | timed_out | failed; every forward step device-evidence-gated,
  lazy timeout), delivery via the focus sync command channel, ack/verify
  device callbacks, roles checked against policy releaseRoles
  (platform_support deferred); signed offline recovery QR (HMAC-SHA256 with
  the session-secret discipline, 10-min TTL, single-use, bound to
  clientOperationId) + device verify endpoint with 3-attempt → 5-min
  cooldown + security audit. Legacy kiosk passcode is now WRITE-ONLY:
  hashed at rest on upsert, redacted from GETs (null preserves), timing-safe
  compare fixes lock-sessions.ts `===`.
- **Command truthfulness (Phase 18)** — `bridgeForSerial` DELETED; commands
  route by persisted `mdm_provider` (`bridgeForDevice`); provider `none` →
  in-app agent channel (queued → delivered via focus sync → evidence acks);
  production without provider creds = recorded `failed` configuration error
  (sandbox seam is explicit and non-production only); DeviceCommandState
  lifecycle columns (payload/delivered/acknowledged/completed); wipe keeps
  the command channel until the device ACKS (then token revoked); OTA
  `otaUpdated` only on device acknowledgement; `com.aivo.pad.app` removed
  everywhere (default/fallbacks now `com.aivo.mobile`).
- **Events/audit** — payload types for focus.addon/session/device/release
  events (PII-safe, opaque ids); every mutation audited via appendAudit
  with Blocked denials; consumer registered in bootstrap.
- **Tests** — `focus-{pairing,sessions,policy,entitlement,release}.test.ts`
  (40 tests) + updated `device-{mdm,policy,enrollment}`, `devices`,
  `lock-session`, `checkout-session-route` suites; migration 0048 up+down
  verified against Postgres 16.

Deferred to later waves: parent/learner UI, mobile agent, platform Focus
Ops console, billing-svc store rails (Apple ASN / Play RTDN handlers), i18n
catalogs, helm env plumbing for STRIPE_PRICE_FOCUS.

## Phases 21 (docs) + 25 + 26 — rollout machinery: flags, truth gate, readiness, docs

- **Feature flags (Phase 26)** — `@aivo/feature-flags`: registered
  `focusSessions` / `focusIosShields` / `focusAndroidPinning` /
  `focusManagedAndroid` (rollout gates, default false) +
  `focusSessionV2Protocol` (kill switch, default TRUE — v2 is the shipped
  protocol; adaptiveBaselineV2 pattern) in `ENTERPRISE_FLAG_ENV_VARS`,
  `resolveEnterpriseFlags`, and `ENTERPRISE_FLAG_META` (kill semantics
  documented in the operator-facing descriptions). New `FOCUS_FLAG_KEYS`,
  `FOCUS_GLOBAL_KILL_ENV_VAR = "AIVO_KILL_FOCUS"`, `isFocusGloballyKilled`;
  the tenant resolver applies the global kill above overrides/env (forces
  the whole family off, v2→v1-only) — blocks NEW session starts, never
  strands active sessions. Mirrored into BOTH configmaps in lockstep
  (`infra/k8s/web/base` + `infra/k8s/base/enterprise`). Package tests: 49
  passing (defaults, META⇄resolver drift-lock, kill precedence).
  Pre-staged flags allowlisted in `check-feature-flag-audit` with the
  consumer that lands next named.
- **Focus truth gate (Phase 26)** — `scripts/ci/check-focus-truth.mjs`
  (`pnpm audit:focus-truth`, GATES entry, findings
  `.sweep/findings-focus-truth.json`): P0 hardcoded protection-claim
  strings outside i18n catalogs (comment-stripped scan; claims must render
  from `focus.capability.*` keys), P1 capability wire literals in files
  without the drift-locking contract import (@aivo/focus-contract or the
  mobile `focus/contract` mirror), P0 `com.aivo.pad.app` regression guard.
  Self-tests its own detection power on every run against
  `scripts/ci/__fixtures__/focus-truth/` (4 planted violations + 3 clean
  controls; fail-closed P0 if detection breaks). Zero findings on the
  current tree.
- **Readiness (Phase 25)** — `generate-operational-readiness-report.mjs`
  gained "AIVO Focus readiness (per surface)": Focus billing, Android
  standard, managed Android, iOS code, Apple Family Controls entitlement,
  Aivo Pad app/backend, AivoOS image (bound to the live
  `pnpm aivoos:evidence` exit status), physical-device certification. New
  fail-closed ledger `docs/release/focus-external-requirements.json`
  (explicit false values; PENDING-OPERATOR/FAIL-CLOSED never render as a
  pass; missing ledger = BLOCKED).
- **Docs (Phases 21/26)** — `docs/focus/rollout.md` (8-step rollout order
  with per-step flag flips, old-Pad-API preservation + four removal
  preconditions, rollback procedures for catalog/store/flags/v2-protocol/
  AivoOS, incident quick card) and `docs/focus/privacy.md` (data
  inventory, never-stored list, retention/deletion aligned with the
  account-deletion flow, Apple App Privacy + Play Data Safety deltas,
  parent consent snippet, COPPA/FERPA). `docs/mobile-app/21` §2.2/§2.3
  gained the Focus declaration deltas and §4 the Focus-tables erasure
  scope.

## Post-review correction — CI-only failures the local gates could not see

The first pushed revision passed all 43 local release gates yet failed CI.
Three defects were invisible locally, and two were pre-existing CI bugs the
Focus work was the first to actually exercise. Recorded here because each is
a class of mistake, not a one-off:

1. **Untracked source that every local run read from disk.** The generic
   `build/` ignore rule swallowed `os/aivoos/build/{Dockerfile,build.sh}`, so
   the `dockerfile-lint` gate linted a file that was not in the repository —
   the exact trap `.gitignore` already documented for
   `apps/web/src/app/**/build/`. Fixed with the matching negation + a
   force-add. **Lesson: a gate that reads a path proves nothing until
   `git ls-files` shows the path is tracked.**
2. **`ios.appExtensions` is not in the Expo config schema.** The Focus config
   plugin wrote it so EAS could provision per-extension credentials;
   `expo-doctor` (a blocking `mobile validate` check) rejects unknown `ios`
   properties. The three extension targets and their entitlements are still
   generated by `withXcodeProject`; per-extension EAS credentials moved to an
   operator step (docs/mobile-app/22 §3a).
3. **Commit type `i18n`** is outside the conventional-commit enum the
   `lint-commits` regex allows. Reworded to `feat(i18n)`.
4. **`migration-changes` was broken for every pull request** (pre-existing):
   the job sets `persist-credentials: false`, then ran `git fetch`, which dies
   with "could not read Username". Because `migration-cycle` is gated on its
   output, **no PR migration has been up/down verified by CI since that job
   was written** — including this branch's `0193`/`0048`/`0049`. It now diffs
   against the PR base SHA that `fetch-depth: 0` already provides.
5. **`android-e2e` had never executed a single flow** (pre-existing): the
   `MAESTRO_*` seed identities are not provisioned, so the job reported a red
   "device E2E failed" on every PR *and on main* — a permanently red check
   carrying no signal about the app. The seed check moved into a
   `seed-preflight` job: seeds absent → the device job is **skipped** with a
   warning + step summary (never "success" — a skipped run claims no
   evidence); seeds present → it runs and a red device run still blocks.

6. **`verify` was passing on ~1% of its time budget.** Not a failure — which
   is why it nearly shipped. The `verify` job caps at `timeout-minutes`, and
   Focus pushed the *cold* pipeline to ~34.5 min: measured 34m31s (vitest
   22m41s + build 6m39s) and 34m23s (vitest 21m57s + build 7m38s) on two
   separate heads. Both were green under the old 35 min cap, with 29s and 37s
   to spare. Green, but on runner variance rather than on headroom.

   This is specifically a **main** risk, not a branch risk. Actions scopes
   caches so a default-branch run cannot restore a feature branch's cache;
   after this merge, main restores its own pre-Focus cache, and because Focus
   changes four shared packages (`focus-contract`, `billing-entitlements`,
   `mobile-store-contract`, `db`) that nearly the whole graph depends on, that
   restored cache is invalidated almost everywhere. So main's post-merge run
   is the ~34.5 min cold path, against a 35 min ceiling. Raised to 55 min with
   the measurements recorded in the workflow comment. **Lesson: a green check
   is not the same as a check with margin — for any capped job, compare
   measured duration against the cap, and evaluate the cap against the cache
   state the _destination_ branch will actually have, not the one the feature
   branch enjoyed.** If it creeps again, split test and build into separate
   jobs rather than raising one ceiling further.

7. **A latent flake in `alerts-proxy-svc` that this branch is the first to
   expose.** CI failed with
   `slo.routes.test.ts > ... > rejects observations without the service token —
   Error: Hook timed out in 30000ms`. Not an assertion: the `beforeEach` boots a
   fresh in-memory PGlite (WASM Postgres) per test, and that boot crossed its
   30s budget. The timings say why — the same package runs in **14.4s locally
   and took 339.76s in CI** (`slo.routes` alone 131.6s for 10 tests), because
   turbo co-schedules a dozen other test tasks onto one 4-core runner.

   Nothing in Focus touches this service. What Focus changes is whether the task
   *runs at all*: `alerts-proxy-svc` depends on `@aivo/db`, which this branch
   modifies, so turbo can no longer replay a cached result and the suite
   actually executes — on this branch, and on main after the merge, where the
   cache is equally cold. The flake was always there; it was hidden behind a
   cache hit.

   Fixed at the cause: a `vitest.config.ts` for the package sets
   `hookTimeout: 120_000` / `testTimeout: 60_000`, and the four inline
   `}, 30_000)` hook budgets were dropped so the config is the single source of
   truth. That also covers the `afterEach` hooks, which carried no explicit
   timeout and were silently sitting on vitest's 10s default — the same
   exposure, one step behind. `include` is deliberately NOT set: the sibling
   configs use `src/__tests__/**`, which here would have silently dropped the
   four `src/*.test.ts` files (26 tests). Verified 8 files / 51 tests before and
   after, and proved the config is live with a throwaway 12s hook that the 10s
   default would have failed. **Lesson: a cached green task is not a passing
   task. Changing a widely-depended-on package re-executes suites that have not
   genuinely run in a long time, so their latent flakes become your merge's
   problem.**

Still failing for reasons outside this branch, and NOT masked:
`dependency-review` / `security-gate` require Dependency Graph + GitHub
Advanced Security to be enabled on the repository (owner setting), and
`@aivo/assessment-svc` tests fail identically on `main`'s own content.

## Phase 27 — Release-safety: the ONE settlement primitive (P0 audit)

Baseline `cbd0a922`; every finding reproduced on tree before changing it.
The seven P0s and their fixes live in the commit trail of
`claude/aivo-focus-release-safety-jrz2p7`; the shape of the result:

- **One primitive.** Every terminal path — completion, exit-and-save, local
  and remote adult release, entitlement ending, max-duration expiry, offline
  expiry, platform drop, emergency assistance, quarantine, cold-start
  recovery — routes through `FocusSessionMachine.settle()`. It persists a
  settlement intent before the first native call, probes the platform
  INDEPENDENTLY of the release call's own verdict (`probeNativeRelease` +
  `decideEvidence`, fail-closed, the independent post-release OS query
  outranking everything), retries under `FOCUS_RELEASE_RETRY`, persists every
  attempt to a bounded ledger, submits the terminal with the REAL
  `releaseVerified`, reaches `released` only on verified evidence and
  `recovery_required` (durable session intact) otherwise, collapses duplicate
  commands onto one in-flight settlement, and resumes the SAME
  `clientOperationId` across process death. `transition()` refuses `idle`
  while native protection is unresolved AND refuses it when the durable clear
  fails — both invariants live in the one place no call site can bypass.
- **Server ledger.** `focus_sessions.release_verified/evidence/verified_at/
  attempts/quarantined` (migration 0056, nullable, never back-filled). False
  is stored false; a later verified terminal upgrades the same operation
  exactly once (guarded, audited); a later unverified one never downgrades;
  quarantine is its own column; server-side settles record honest unknowns
  for native capabilities and honest releases for guard-only ones; kill
  switches gate NEW starts only. The recovery queue
  (`focusSessionsAwaitingRecovery`) feeds the learner view, the parent rails,
  the sync envelope (`awaitingRecovery`), and the ops surfaces.
- **Tests.** 53 deterministic fault-matrix tests + 1200-sequence seeded
  property suite (five invariants checked after every step; two real bugs
  found and fixed: emergency availability inconsistency, ignored durable-
  clear failures) + 12 mutation tests (seven decision-table mutants, five
  lying-device behavioural mutants) + 18 server invariant tests + the
  existing suites, all green. The property suite ALSO caught a concurrent
  editing defect mid-development (`clearQuarantine` bypassing the idle
  guards), which is exactly the reason it exists.

Deliberately NOT done, with reasons — revisit when their preconditions land:

- `reconcile()` (iOS) is not wired into the settlement probe. The current
  probe (stop + independent `getShieldState` read-back) is sound; reconcile
  adds lazy-expiry semantics the machine already owns. Needs a `source`
  discriminator on `sanitizeReconciliation` first.
- No device-owner `setLockTaskPackages([])` escalation on the last Android
  retry. It widens the native surface a certification pass should exercise
  first; the DO path's ordinary `stopLockTask` release is verified as-is.
- The legacy `LessonLockProvider` v1 release path is untouched: the Pad v1
  stack is preserved byte-for-byte by design (`useProtectedSession` docs);
  the v2 machine settles alongside and `notifyExternalRelease` feeds external
  releases into it.
- `sendTerminal` does not adopt the server's `releaseVerified` verdict on
  reply: the device's own fresh native evidence is the closer truth, and
  auto-exiting recovery on a server word would invert the evidence hierarchy.
  The server's `awaitingRecovery` sync field covers the opposite direction.

Physical certification: `docs/focus/certification.md` (five hardware
runbooks), `docs/release/focus-certification-evidence.json` (fail-closed
ledger, all pending), `pnpm focus:certification` (exit 3 until real runs
land; 13 self-tests). `docs/release/focus-external-requirements.json` is
untouched: both values remain false, and remain the human release owner's to
flip with verifiable external evidence. Focus release flags all remain off.

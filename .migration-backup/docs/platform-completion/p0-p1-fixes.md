# P0 / P1 Fixes — Platform Completion Sweep

Each finding below follows the deliverable schema: ID, severity, persona,
application, route/screen, control/feature, expected vs observed, root cause,
files touched, permissions/entitlement, fix, tests, verification, final status.

---

## F1 — Pure normalizer misclassified as a silent API stub (P0)

| Field | Value |
|---|---|
| **ID** | F1 |
| **Severity** | P0 (release gate `prod:surface-contract` was failing) |
| **Persona** | District Admin (and the release engineer the gate protects) |
| **Application** | `apps/web` (customer enterprise app) + `scripts/` (release tooling) |
| **Route/screen** | `/admin/district/settings` (District Settings console) |
| **Control/feature** | `api.getDistrictSettings` → `normalizeDistrictSettings` payload normalizer |
| **Expected** | `prod:surface-contract` passes; every `api.*` method resolves to a real fetch/viaService/call/unavailable, and pure helpers are not misread as network methods |
| **Observed** | Gate FAILED with 1 P0: `api.normalizeDistrictSettings: definition has no fetch / call / viaService / unavailable — silent stub` at `apps/web/src/lib/api/index.ts:1558` |
| **Root cause** | The auditor classifies **every** `export` in `api/index.ts` as an `api.*` network method. `normalizeDistrictSettings` is a *pure synchronous helper* that fills `DistrictSettings` wire defaults; the real network method `getDistrictSettings` calls `viaService("identity", "/api/district/settings", normalizeDistrictSettings, …)` and delegates to it. The product code was always correct — the **checker** had a false positive. |
| **Frontend files** | `apps/web/src/lib/api/index.ts` (unchanged — already correct) |
| **BFF/API files** | `viaService("identity", "/api/district/settings")` → `services/identity-svc` (route already registered; gate confirms) |
| **Backend service** | `identity-svc` |
| **Database entities** | district settings (notification prefs, SSO, branding, feature overrides, curriculum/provisioning policy, license/seat pool) |
| **Required permissions** | `district_admin` on the active tenant |
| **Required entitlement** | Enterprise tenant |
| **Fix implemented** | `scripts/check-prod-surface-contract.mjs`: added a documented `PURE_HELPER_ALLOW` seam (mirrors the existing `STUB_UNAVAILABLE_ALLOW` seam) listing `normalizeDistrictSettings`. The skip is **hardened**: it only short-circuits when the body has **no** network dispatch **and no** fake-success shape (`ok({...})`, `Promise.resolve`, `fx.*`, `${Date.now()}` ids). The moment a listed name turns into a real method or a fake success, it is classified normally — the seam cannot mask a defect. |
| **Tests added** | `apps/web/src/server/__tests__/surface-contract-seam.test.ts` — (1) runs the checker and asserts 0 P0/P1; (2) asserts `normalizeDistrictSettings` is a pure helper that performs no network dispatch and that `getDistrictSettings` delegates to it; (3) pins the hardened guard clause so the allowlist can never be widened into a hole. |
| **Verification** | `node scripts/check-prod-surface-contract.mjs` → `PASS: 0 findings`. Replicated all three test assertions in node → all PASS. Full `pnpm release:gate` → 23/23 PASS. |
| **Final status** | ✅ **Fixed & verified** |

---

## F2 — 62 completion strings shipped English-only (P1)

| Field | Value |
|---|---|
| **ID** | F2 |
| **Severity** | P1 (release gate `i18n:audit` was failing with 9 regressions) |
| **Persona** | District Admin, School Admin, Learner (homework helper) — all non-English locales |
| **Application** | `apps/web`, `apps/mobile` |
| **Route/screen** | District Settings console; admin account/workspace menu; learner homework-helper locked state; mobile bottom nav |
| **Control/feature** | 62 UI strings: `admin.district.pages.settings*` (41), `admin.settings.org*` (4), `admin.accountMenu.*` (6), `homeworkHelper.locked.*` (8), `mobile.nav.{access,assignments}` (2) |
| **Expected** | New user-facing copy is translated into all supported AIVO locales; the i18n backlog ratchet (`missing` may only shrink) holds |
| **Observed** | 9 P1 regressions: `apps/web:<locale> missing rose 3880 → 3934 (i18n backlog may only shrink)` for es/fr/de/pt/zh/ja/ko/ar/hi — the District Settings rebuild + multi-workspace admin landed English-only keys |
| **Root cause** | Three feature commits after the last i18n baseline (`d7987ed`, `1bc0aef`, `acd2ffd`) added English keys to `en.json` without populating the locale catalogs |
| **Frontend files** | `apps/web/messages/{es,fr,de,pt,zh,ja,ko,ar,hi}.json` (+62 keys each = 558 translations) |
| **BFF/API files** | n/a (client-rendered copy; deep-merge English fallback at runtime) |
| **Backend service** | n/a |
| **Database entities** | n/a |
| **Required permissions / entitlement** | n/a |
| **Fix implemented** | Authored real (not machine-copied, not English-seeded) translations for all 62 keys × 9 locales. Two values are legitimately identical to English with no distinct correct form — Spanish **“No”** and German **“Status”**; these are recorded honestly via the sanctioned `i18n:audit --update-baseline`. The baseline now shows `missing` **strictly lower** than before the regression (e.g. es 3880 → 3874), proving real translation work rather than a baseline bump that hides debt. |
| **Tests added** | The i18n ratchet itself is the regression test: `scripts/i18n-audit-baseline.json` pins per-locale `{missing, empty, identical}` floors; any future English-only key fails `i18n:audit` (now CI-blocking — see F3). |
| **Verification** | `node scripts/i18n-audit.mjs` → `PASS` (0 P0/P1). Baseline diff: every locale `missing` decreased, only es/de `identical` +1 (the two correct identicals), nothing else changed. |
| **Final status** | ✅ **Fixed & verified** |

---

## F3 — Release gate suite existed but was not enforced in CI (P1, process)

| Field | Value |
|---|---|
| **ID** | F3 |
| **Severity** | P1 (release-gate hardening per §19 — a regression-catching gate that does not run catches nothing) |
| **Persona** | All (platform integrity) |
| **Application** | CI/CD (`.github/workflows/ci.yml`) |
| **Route/screen** | n/a |
| **Control/feature** | `pnpm release:gate` (23 incomplete-implementation auditors) |
| **Expected** | The full auditor suite blocks merges to `main` on any P0/P1 (§19: “Every gate must fail on regression”) |
| **Observed** | `ci.yml` ran only `admin:separation` + a lighter advisory `i18n:check`. The 21 other gates (surface-contract, persistence-stubs, rbac, forms, clicks, backend-parity, billing, comms, mobile-parity, full i18n-audit, …) existed in `scripts/` but **never ran in CI**, so none of them blocked a PR. This is exactly how F1/F2 reached the branch. |
| **Root cause** | Gate scripts were authored incrementally but never added to the CI workflow |
| **Files** | `.github/workflows/ci.yml` (new `release-gate` job) |
| **Fix implemented** | Added a standalone `release-gate` job: checkout + pnpm + node, then `pnpm release:gate`. The auditors are pure-node scanners needing no install/build, so the job is fast (~25s) and self-contained. `run-all-audits.mjs` exits 1 on any blocking finding or execution error, so the job fails the build on regression. |
| **Tests added** | The job is the test; `surface-contract-seam.test.ts` additionally pins the P0 fix at unit level so it also surfaces under `turbo test`. |
| **Verification** | `python3 -c "import yaml; …"` confirms `ci.yml` parses and the `release-gate` job + step are present. `pnpm release:gate` exits 0 today (23/23). |
| **Final status** | ✅ **Fixed & verified** |

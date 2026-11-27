---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Mobile ↔ Web Parity — Final Report (§19)

> **Historical document.** This sweep record references branches/SHAs that
> predate the July-2026 residual remediation. Current status, gate counts
> and evidence live in
> [production-readiness-report.md](./production-readiness/production-readiness-report.md) —
> regenerate with `pnpm release:gate && node scripts/ci/generate-readiness-report.mjs`.


> **Superseded — historical audit snapshot.** The verdict table below reflects
> the 2026-07-04 state on the audit branch and is preserved as the record of
> what was found. The AUTHORITATIVE parity status is the live release gate:
> `pnpm mobile:parity:strict` (blocking, zero-tolerance — read-capability
> divergence is P1) plus `pnpm mobile:audit` / `pnpm mobile:role-audit`, all
> green on the current branch. The blocking issue IDs below were remediated in
> subsequent work (including the Pro subject-selection workflow, now
> implemented on mobile with server-authoritative limits, and Maestro persona
> flows under `apps/mobile/.maestro/`). Where this document and the live gates
> disagree, the gates win.

**Date:** 2026-07-04 · **Branch:** `claude/aivo-mobile-parity-audit-i1qm0a` · **Fix commit:** `9d4f978`

Produced by a 17-dimension multi-agent audit (91 agents, adversarial verification of every
P0/P1 finding) plus a full local command battery. Companion docs:
[§2 audit](./mobile-web-super-app-parity-audit.md) ·
[§3 matrix](./mobile-web-parity-matrix.md) ·
[§12 i18n](./mobile-i18n-parity-report.md) ·
[§13 a11y](./mobile-accessibility-parity-report.md) ·
[§15 stubs](./mobile-stub-placeholder-noop-audit.md).

## Verdict (historical — see banner above)

| Question | Answer | Blocking issue IDs |
|---|---|---|
| Production-ready mobile parity | **No** | all P0s below |
| Learner mobile parity | **No** | OFF-01, OFF-02, TUT-03, TUT-04, LRN-03, OFF-06 |
| Parent mobile parity | **No** | BIL-02, BIL-03, BIL-04, PAR-03, PAR-04, PAR-06 |
| Teacher mobile parity | **No** (closest to Yes) | TEA-01, TEA-02 |
| Caregiver mobile parity | **No** | CGV-01, CGV-03, CGV-02, CGV-05 |
| Therapist mobile parity | **No** | THX-01, THX-02, THX-03…07 |
| Tutor lesson parity | **No** | TUT-01, TUT-02, TUT-03, TUT-04, TUT-05 |
| Homework tutor parity | **No** | HWK-02, HWK-03, HWK-04 |
| IEP/support-plan parity | **No** | IEP-01, IEP-02, IEP-03, IEP-04 |
| Subscription/coupon parity | **No** | BIL-02…07 |
| Localization parity | **No** | I18-01, I18-02, I18-03, I18-04 |
| Accessibility parity | **No** | A11-01, A11-02, A11-03 |
| RBAC/tenant isolation parity | **Yes** (with platform-wide caveats) | — (RBC-01, RBC-04 are backend defects hitting both clients equally; RBC-02 is a CI gap) |
| iOS readiness | **No** | NAT-01, BIL-07, NAT-02, NAT-04 |
| Android readiness | **No** | NAT-01, NAT-03, NAT-04 |

**The architecture is right; the build-out is incomplete.** Mobile consumes web's exact typed
API layer (one contract, one backend), auth/tenancy are enforced server-side identically for
both clients, fixture fallback is dev-only, and all 105 api.* functions mobile calls do real
wire work. The gaps are concentrated in write paths, lifecycle flows, and native plumbing —
and the repo's 23 release gates are structural (route maps + regexes), so they stay green
across nearly every finding here. Gate-green must not be read as parity.

## Fixed during this audit (commit `9d4f978`)

| Was | Fix |
|---|---|
| P0 — mobile onboarding never recorded COPPA consent → every mobile-onboarded learner 409'd on the first tutor turn (PAR-01) | grantConsent("signed_form") before approveBrainClone, step fails on error (web parity) |
| P0 — mobile bundle unbuildable (Metro couldn't resolve @aivo/billing-entitlements after the lesson-shell work) | Babel source aliases for the 4 client-side workspace packages + Metro resolveRequest retry for NodeNext `./x.js` specifiers |
| P0→Fixed — signup/forgot/reset were no-op stubs claiming success (PAR-02) | Real POSTs to /api/auth/register, forgot-password, reset-password; truthful states; demo-login fallback removed; reset-password deep links routed |
| P1 — mock scenario toggle in the production nav sheet (PAR-05) | `__DEV__`-only |
| P2 — parent home missing web's tutor-usage/plan-limits view (PAR-13) | TutorTimeCard: real usage/entitlement reads, weekly meter, included tutors, upgrade CTA |
| Contract-test gap | Full §16 surface asserted + regression locks for all fixes (48 tests green); jest component harness recipe verified & documented |

## Top gaps by area (verified severities)

**Top mobile parity gaps**
1. Caregiver experience is broken for real caregivers — wrong access-resolution model, no permission gates (CGV-01, CGV-03 — P0).
2. Adaptive Lesson Shell was never ported; mobile runs the superseded beat engine with silent completion-loss and no quota messaging (TUT-01 P1, TUT-03 P0, TUT-04/05 P1).
3. No mobile checkout/trial/coupon lifecycle at all; the one plan-switch UI dead-ends for Free tenants (BIL-02/03/04 P0, BIL-05/06 P1).
4. IEP surface reads a disconnected backend; web-authored IEPs invisible on mobile (IEP-01 P0, IEP-02 P1).
5. Invitation accept claims every pending invite; decline never reaches the server (INV-01 P0, INV-02 P1).

**Top learner-experience gaps** — OFF-01 (no session resume → progress loss), OFF-02 (no token refresh → sessions die at 15 min), TUT-03 (completion save failures invisible), TUT-04 (quota dead-end loop), OFF-06 (baseline restart discards answers), TUT-06 (no voice input).

**Top payment/subscription gaps** — BIL-02 (Free→paid dead-end), BIL-04 (no payment-failure remediation), BIL-07 (**no documented IAP/App-Store compliance position — verified up to P0**: the moment checkout is wired as a Stripe URL in the native app it violates store rules), BIL-05 (no coupon UI), BIL-06 (no cancel/reactivate).

**Top tutor/homework gaps** — TUT-01/02/03/04/05, HWK-02 (no subscription-gate or failed-OCR handling → false-success handoff), HWK-03 (intake mirrors an orphaned web component), HWK-07 (subject→tutor table covers 6 of 14 tutors).

**Top IEP/support-plan gaps** — IEP-01 (two unsynced stores), IEP-02 (zero authoring, undocumented), IEP-04 (broken "Import IEP" affordance), THX-02 (therapist notes fragmented across three backends).

**Top RBAC/security gaps** — THX-01 (observations route shadows verifyLearnerAccess and 403s legitimate therapists), RBC-01 (tutor-svc homework routes 403 legitimate caregivers — both clients), RBC-04 (any same-tenant staff can read a learner's billing/usage), RBC-02 (the RBAC negative-test suites never run in CI), STB-06 (25 screens fall back to demo identities instead of failing closed).

**Top i18n gaps** — I18-01 (47/55 screens hardcoded English), I18-02 (no language switcher), I18-04 (locale-incorrect hand-rolled date/currency/plural), I18-06 (push/email not localized), I18-03 (both i18n gates blind to mobile).

**Top native platform gaps** — NAT-01 (AASA/assetlinks.json missing → universal/app links open the browser), NAT-04 (no crash reporting, no error boundary), NAT-02 (runtimeVersion policy doc contradicts app.json → OTA mismatch risk), NAT-03 (Android link scope narrower than iOS), NTF-02 (no push-tap navigation).

## Commands run (§18)

| Command | Platform | Result | Errors | Fixes Applied | Final Status |
|---|---|---|---|---|---|
| `pnpm install --frozen-lockfile` | workspace | ✅ | — | — | Pass |
| `npm install` (apps/mobile) | mobile | ✅ | — | — | Pass |
| `npm run typecheck` (apps/mobile) | mobile | ✅ | — | — | Pass |
| `npm test` (apps/mobile) | mobile | ✅ 48/48 | 1 initial failure (strict-audit read divergence) | ParentHome usage/entitlement reads + allow-list entry | Pass |
| `npm run test:components` (apps/mobile) | mobile | ✅ 1/1 | jest missing, then jest-30 skew | Pinned harness recipe documented in jest.config.cjs | Pass (dep-gated) |
| `npm run build:web` / `expo export` | mobile | ✅ | Metro could not resolve @aivo/billing-entitlements | Babel aliases + resolveRequest fallback | Pass |
| `npx expo-doctor` | mobile | 17/18 | disableHierarchicalLookup flag | deliberate monorepo config — documented | Pass (waived) |
| `pnpm check:mobile-web-parity` / `mobile:audit` / `mobile:role-audit` / `mobile:parity:strict` / `ux:parity` | repo | ✅ 0 P0/P1 | 3 P2 read-divergences initially | fixed (see above) | Pass |
| `pnpm release:gate` (23 audits) | repo | ✅ 23/23 | — | — | Pass |
| `pnpm --filter @aivo/web typecheck` | web | ✅ | — | — | Pass |
| `pnpm --filter @aivo/web test` (vitest) | web | ✅ 961/961 (129 files) | — | — | Pass |
| `pnpm --filter @aivo/web lint` | web | ✅ | — | — | Pass |
| `pnpm --filter @aivo/web build` | web | ✅ compiled in 58s | — | — | Pass |
| `npx playwright test` (e2e/) | web E2E | ✅ 60 passed, 21 skipped, 0 failed | skipped = realinfra (needs Docker services) | — | Pass |
| `pnpm --filter aivo-mobile <anything>` | ⚠ trap | exit 0, runs nothing | apps/mobile is outside the pnpm workspace | documented in jest.config.cjs | Known trap |
| `expo run:ios` / `expo run:android` / EAS device builds | mobile native | **Not runnable in this environment** (no macOS/Android SDK) | — | — | Documented gap — verify on EAS |

## Test coverage state (§16/§17)

- **Contract tests:** `apps/mobile/src/__tests__/contract.test.ts` now asserts the complete
  §16 endpoint surface in the shared layer plus regression locks for every fix in `9d4f978`.
  These are static/structural by design (RBC-03) — they prove the one-contract architecture,
  not runtime behavior.
- **Behavioral backend coverage mobile inherits:** the `e2e/` Playwright API suite (60 green)
  exercises RBAC 401/403, billing/trial/Free-plan, lesson-shell runtime, tutor entitlement,
  IEP ingestion, brain, progress — against the same BFF mobile calls.
- **Missing (documented gap):** there is **no mobile-native E2E harness** (no Detox/Maestro).
  The §17 scenario files (`tests/e2e/mobile-*.e2e.*`) cannot exist meaningfully until one is
  added. Recommended: Maestro flows on EAS builds for Scenarios A–H, starting with
  Scenario B (learner PIN → baseline → lesson → progress) and Scenario H (RBAC negative
  paths). Also: make CI run `family-svc`/`assessment-svc` test suites (RBC-02) and the
  component smoke test (NAT-05).

## Recommended remediation order

1. **Learner data integrity (P0):** token refresh on 401 (OFF-02); port the resumable
   lesson-shell session stack to TutorStage — pause/resume, completion retry, quota/gate
   messaging (OFF-01, TUT-01/03/04/05). The dead `offlineOutbox`/`lessonCache` modules were
   built for exactly this.
2. **Caregiver + therapist correctness (P0):** switch caregiver screens to the access-grant
   system + permission gates (CGV-01/03); fix `observations.ts` to use the canonical
   `verifyLearnerAccess` and unify the three notes backends (THX-01/02); fix tutor-svc
   homework relationship checks (RBC-01).
3. **Invitations (P0/P1):** thread the deep-link token into accept; wire decline; mount the
   pending-invitations UI (INV-01/02/04); publish AASA + assetlinks.json and widen the
   Android intent filter (NAT-01/03).
4. **Monetization (P0):** decide the App-Store/IAP compliance position **first** (BIL-07),
   then build mobile plan-selection/trial/checkout/remediation/coupon flows accordingly
   (BIL-01…06, PAR-03).
5. **IEP (P0/P1):** point mobile (and web's parent tab) at the Living IEP store or sync the
   two; define and document the mobile contribution scope (IEP-01/02/04, RBC-05).
6. **Homework (P1):** adopt the lesson-shell homework intake + guardrails; handle
   subscription-lock and failed-OCR states (HWK-01/02/03).
7. **Notifications (P1):** fan out push for the documented lifecycle events; add the
   response listener + tap routing; enforce preferences (NTF-01/02/03).
8. **Multi-learner selection (P1):** an active-learner context for parent/caregiver
   aggregate surfaces (PAR-06, CGV-06).
9. **i18n adoption (P1):** convert the 47 hardcoded screens, add the language switcher, use
   the shared Intl helpers, make the i18n gate scan mobile (I18-01…04).
10. **Accessibility (P1):** hardware-switch input path, integrate accessibility-contract +
    prefs sync, label the bottom tabs; correct the legal statement until fixed (A11-01/02/03/05).
11. **Platform hygiene (P1/P2):** crash reporting + ErrorBoundary (NAT-04); fix the
    runtimeVersion doc (NAT-02); run RBAC + component suites in CI (RBC-02, NAT-05); remove
    demo-identity fallbacks and dead code (STB-05/06/07/09); drop the 260ms artificial delay
    (STB-08).

## Release verdict

**Do not ship the mobile app as a production peer of the web super-app yet.** The
architectural bet — one shared contract, one backend, server-side authority — is sound and
already delivers real read-parity across most persona surfaces, with honest error/empty
states and no fixture data in production paths. But confirmed P0s in learner progress
integrity, caregiver/therapist correctness, payments, IEP data unification, and invitation
semantics — plus missing store-compliance groundwork and absent crash telemetry — mean the
mobile app is a strong beta, not a first-class production client. The remediation order
above is dependency-sorted; items 1–4 are the release blockers.

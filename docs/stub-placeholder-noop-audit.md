---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# AIVO Platform — Stub / Placeholder / No-op Audit

> **Historical document.** This sweep record references branches/SHAs that
> predate the July-2026 residual remediation. Current status, gate counts
> and evidence live in
> [production-readiness-report.md](./production-readiness/production-readiness-report.md) —
> regenerate with `pnpm release:gate && node scripts/ci/generate-readiness-report.mjs`.


> Sweep date: 2026-07-01. Production paths audited: `apps/web/src`, `apps/platform-admin/src`, `apps/mobile/src`, `apps/help-center/src`, `services/*`. Finding IDs (F-xx) reference `docs/e2e-platform-production-readiness-gap-report.md`.

> **Status update (2026-07-02):** the enumerations below are the PRE-FIX
> snapshot; every F-xx item is listed as fixed in the gap report's
> remediation banner, and the current tree scans clean — 0 TODO/FIXME/
> "coming soon" markers in production source (the only remaining hits are a
> content-quality scanner that detects such markers, i18n form-placeholder
> keys, and a guard that refuses to serve placeholder speech scores). The
> living consolidated ledger is
> [broken-views-platform-sweep-audit.md](broken-views-platform-sweep-audit.md).

## Key insight

The repo's own literal-pattern gates are **green**: `check-no-coming-soon` = 0, `check-persistence-stubs` = 0, `check-prod-no-demo` = 0. But the production-blocking stubs on this platform are **semantic no-ops** — buttons that show a success toast without persisting, reads that only ever resolve against seeded data, and "Phase 3 / until then" placeholders — none of which the literal scanners detect. That is the blind spot this audit closes.

Literal-marker counts in production paths (excl. tests): **17** `TODO/FIXME`, **21** `Phase 2/3 / until then / not implemented` markers, `coming soon` = 0, `Oakland Unified` live occurrences = 0 (only in `seed.ts`, the dead `fixtures.ts`, and one explanatory comment). `from ".../fixtures"` prod imports = 0.

## Classification

Categories: **NEEDS IMPLEMENTATION** (production-blocking stub) · **PRODUCTION RISK** (ships but harmful/misleading) · **DEAD CODE** · **LEGITIMATE** (test/fixture/demo-only, correctly isolated).

### A. NEEDS IMPLEMENTATION — production-blocking no-ops / stubs

| Item | Location | Class | Finding |
|---|---|---|---|
| IEP "Add suggested goal" persists nothing | `components/iep/LivingIEP.tsx:320-339` | Needs impl | F-03 |
| IEP "Add from goal bank" persists nothing | `components/iep/LivingIEP.tsx:421-427` | Needs impl | F-03 |
| IEP "Add accommodation" (toast lies "pushed live to the Brain Clone") | `components/iep/LivingIEP.tsx:481-488` | Needs impl / misleading | F-03 |
| IEP accommodation toggle — local only | `components/iep/LivingIEP.tsx:550` | Needs impl | F-03 |
| IEP "Log progress" — toast only, score discarded | `components/iep/LivingIEP.tsx:404-407` | Needs impl | F-03 |
| IEP "Amend" — toast only | `components/iep/LivingIEP.tsx:148-151` | Needs impl | F-03 |
| IEP "Edit PLAAFP" (present levels) — toast only | `components/iep/LivingIEP.tsx:269-277` | Needs impl | F-03 |
| IEP "Schedule meeting" — toast only | `components/iep/LivingIEP.tsx:638-644` | Needs impl | F-03 |
| No from-scratch IEP creation wizard | `app/teacher/iep/page.tsx`, `components/iep/*` | Needs impl | F-04 |
| IEP PDF export returns fake `export://` URL | `server/services/iep/service.ts:177-181` | Needs impl | F-12 |
| IEP e-signature "request" only; no signing | `server/services/iep/service.ts:155-160` | Needs impl | F-24 |
| Learner profile chooser hardcoded empty (`profiles = []`, "wired in Phase 3") | `app/(auth)/signin/learner/page.tsx:17` | Needs impl | F-07 |
| COPPA consent never persisted by onboarding | `app/onboarding/brain-review/page.tsx:61-70` | Needs impl | F-06 |
| Progress `cbmSeries` never created at runtime (only seeded) | `server/services/progress/service.ts:6-9,133-140` | Needs impl | F-08 |
| Learner content surface hardcoded single problem | `server/services/surfaces/service.ts:20-23,47-52` | Needs impl | F-09 |
| Bulk CSV import writes staging only; never promoted to `learners` | `services/admin-svc/src/stores/learner-import-store.ts:121-137` | Needs impl | F-21 |
| District usage — read-only, no seat-request UI (`requestSeats` absent) | `app/admin/district/usage/page.tsx`; `lib/api/index.ts` | Needs impl | F-35 |
| District settings — read-only, no edit affordances | `app/admin/district/settings/page.tsx` | Needs impl | F-35 |
| Therapist session-note save — toast only, not persisted | `app/therapist/sessions/page.tsx:33-36` | Needs impl | F-37 |
| In-app notification mark-read never called (unread never clears) | `components/parent/views/NotificationsView.tsx:61,131` | Needs impl | F-48 |
| Parent reports filters — non-interactive placeholders | `components/parent/views/ReportsView.tsx:216-227` | Needs impl | F-39 |
| Mobile push registration — silent no-op (`expo-notifications` missing) | `apps/mobile/src/push.ts:33-39` | Needs impl | F-53 |
| Platform-admin "Start session" button — no `onClick` | `apps/platform-admin/.../impersonation/page.tsx:27` | Dead affordance | F-54 |

### B. PRODUCTION RISK — ships but harmful/misleading

| Item | Location | Class | Finding |
|---|---|---|---|
| Session cookie base64-only (no signature) | `lib/auth/session.ts:52-59`; `server/core/http.ts:24-49` | Production risk (P0) | F-01 |
| BFF mints signed service token from unverified session | `app/api/bff/[svc]/[...path]/route.ts:68-83`; `lib/services/auth.ts:31-66` | Production risk (P0) | F-02 |
| DB seed ungated by `NODE_ENV` (demo tenant/learners in prod) | `server/db/client.ts` (getDb), `server/db/seed.ts` | Production risk (P1) | F-05 |
| Tenant fallback to seeded `tenant-demo` | `server/core/http.ts:42,58`; `rbac.ts:16` | Production risk (P1) | F-13 |
| Ungated impersonation server action | `lib/auth/actions.ts:308-321` | Production risk (P2) | F-16 |
| Webhook HMAC verification skipped when secret unset | `server/services/billing/gateways.ts:44-57` | Production risk (P1) | F-32 |
| Stripe signature format not parsed (`t=,v1=`) | `server/services/billing/gateways.ts:36-41` | Production risk (P2) | F-33 |
| IEP draft never promotes to active; header always "Active" | `server/services/iep/ingestion.ts:299-303`; `LivingIEP.tsx:105` | Production risk (P1) | F-11 |
| IEP duplicate profiles (no uniqueness guard) | `server/services/iep/ingestion.ts:299-303` | Production risk (P1) | F-25 |
| curriculum-svc `_DEV_FALLBACK_TOKEN` | `services/curriculum-svc/src/curriculum_svc/auth.py:43,95` | Production risk (verify) | F-29 |
| Platform-admin cookie unsigned (CF-Access-gated) | `apps/platform-admin/src/lib/auth/session.ts:31,53` | Production risk (conditional) | F-27 |
| cookie.md claims session is "Encrypted" | `content/legal/cookie.md:49,156` | Doc accuracy | F-23 |

### C. DEAD CODE

| Item | Location | Class | Finding |
|---|---|---|---|
| `lib/api/fixtures.ts` mock module (no prod imports) | `apps/web/src/lib/api/fixtures.ts` | Dead code | F-30 |
| Orphan API routes (no caller) | `api/residency/evaluate`, `api/transition/compliance`, `api/trust/review/[id]/resolve` | Dead/incomplete | F-22 |

### D. LEGITIMATE (correctly isolated; not a production risk)

- `server/db/seed.ts` demo content (`liam/maya`, "Oakland Unified", starter blog) — legitimate *as seed data*, but must be gated out of production (that gating is the defect F-05, not the seed content itself).
- `AdminAccountMenu.tsx:21` "Oakland Unified" — explanatory comment about a *fixed* historical leak; code uses real tenant name + generic fallback. Not a defect.
- Most of the 17 `TODO/FIXME` — explanatory comments in `Stepper.tsx`, `IepIngestionFlow.tsx`, `contentQuality.ts`, onboarding pages; not user-facing stubs (review individually, but low risk).
- Fixture fallback behind `NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK` / `NEXT_PUBLIC_PLATFORM_FIXTURES` — off in production by default; legitimate dev affordance.

## Why the green gates miss these

- `check-no-coming-soon` matches the literal string "coming soon" — the real stubs say "wired in Phase 3 / until then" instead.
- `check-persistence-stubs` looks for known stub shapes — the IEP no-ops persist an *audit log* + toast, which pattern-matches as "does something".
- `check-prod-no-demo` scans source literals (demo@, Alex Rivera, demo- prefixes) — it does not scan the **DB seed** path, so F-05 sails through.

**Recommendation:** add gates that (1) flag an `onClick`/submit that fires a success toast without an awaited network mutation, (2) scan `server/db/seed.ts` reachability under `NODE_ENV=production`, and (3) assert every write button has a corresponding persistence route. See the risk checklist for the full list.

# Proposal: how the mobile app learns D15 "one product" switches (Gate B line B6.11)

From Antigravity (mobile client architecture, precedence rules, and offline caching half; Devin's `identity-svc` flags verification half noted explicitly below for co-sign), for the owner, 2026-12-16. Written against `integration/platform-redteam-2026-12-13` at `2ff256ca`. **Nothing here is built.**

## Context: how mobile reads switches today

Two mechanisms already exist in `apps/mobile`:

1. **Runtime server flags (`GET /api/users/me/flags` in `services/identity-svc/src/routes/feature-flags.ts:54-65`):** authenticated clients fetch `{ tenantId, flags }` from `identity-svc`, where `flags` is resolved from `ENTERPRISE_FLAG_ENV_VARS` + tenant overrides + `AIVO_KILL_*` kill switches (`packages/feature-flags/src/enterprise-flags.ts`). Today the learner stage reads `learnerStageV1` at runtime through `apps/web/src/hooks/useLearnerStageFlag.ts` (shared with `apps/mobile`).
2. **Build-time EAS environment settings:** pre-auth sign-in screens read `EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2` (`apps/mobile/src/accountEntry.ts:3`), and Studio reads `EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` (`apps/mobile/eas.json`). Changing a build-time setting requires a store release (D19) or fingerprint-compatible EAS Update.

## Key finding: does `GET /api/users/me/flags` need to change its answer?

**For the five existing D15 keys: NO wire-format change is needed.** Verified directly in code:

- `packages/feature-flags/src/enterprise-flags.ts:84-88` already defines:
  - `oneProductAccess` (`AIVO_FEATURE_ONE_PRODUCT_ACCESS`)
  - `oneProductFamily` (`AIVO_FEATURE_ONE_PRODUCT_FAMILY`)
  - `oneProductEducator` (`AIVO_FEATURE_ONE_PRODUCT_EDUCATOR`)
  - `oneProductIep` (`AIVO_FEATURE_ONE_PRODUCT_IEP`)
  - `oneProductPublicSite` (`AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE`)
- `services/identity-svc/src/routes/feature-flags.ts:54-65` returns `resolver.resolveForTenant(tenantId)` verbatim in `{ tenantId, flags }`, so **all five `oneProduct*` booleans (including their derived `AIVO_KILL_ONE_PRODUCT_*` kill switches) are ALREADY present in `GET /api/users/me/flags`**.
- **Open question for Devin to confirm:**
  1. Mobile parity (`one-product/mobile-parity.md`) lists five areas: sign-in (`access`), `family`, `educator`, `iep`, and `assessment`. Confirm whether mobile `assessment` shares `oneProductFamily` / `oneProductEducator` (zero change to `ENTERPRISE_FLAG_ENV_VARS`) or requires a new key `oneProductAssessment` (`AIVO_FEATURE_ONE_PRODUCT_ASSESSMENT`, which adds one boolean to `GET /api/users/me/flags`).
  2. Confirm whether `GET /api/users/me/flags` needs any caching or rate-limit adjustment for mobile clients polling once on auth/launch + foreground resume (no 30-second background timer needed on mobile; launch + foreground resume debounced to 5 minutes is sufficient and keeps load low).

## Options and costs

| Option | How it works | Pros | Costs & risks |
| --- | --- | --- | --- |
| **Option A — Build-time only** (`EXPO_PUBLIC_AIVO_ONE_PRODUCT_*`) | Each D15 area flag is compiled into the EAS build env. | Zero network latency on first paint; works when signed out; zero `identity-svc` traffic. | Enabling or rolling back any area requires Apple App Store + Google Play review (or an EAS Update push); cannot turn on a single staging tenant or soak cohort on one shared binary; forces parallel `eas.json` profiles. |
| **Option B — Runtime only** (`GET /api/users/me/flags`) | Mobile reads every D15 flag from `identity-svc` after sign-in, cached per `userId:tenantId` in `SecureStore`. | Instant staging activation on preview builds; per-tenant gradual rollout; instant emergency rollback via `AIVO_KILL_ONE_PRODUCT_*` with zero store delay. | Cannot govern **signed-out pre-auth** screens (`access` / sign-in) because `GET /api/users/me/flags` requires a Bearer token (`feature-flags.ts:58`); first cold launch after sign-in before cache warms can flash legacy UI unless cached. |
| **Option C — Hybrid split (Recommended)** | **Build-time** (`EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2` / `EXPO_PUBLIC_AIVO_ONE_PRODUCT_ACCESS`) governs signed-out pre-auth entry only; **runtime** (`GET /api/users/me/flags`, cached per `userId:tenantId` in `SecureStore`) governs post-auth D15 mobile areas (`family`, `educator`, `iep`, `assessment`), gated by a compile-time capability guard per area. | Works on signed-out first paint with zero network dependency; enables instant staging validation, per-tenant rollout, and emergency kill switch for every post-auth area without a store release; reuses existing `GET /api/users/me/flags` response. | Small client hook (`useOneProductFlags`) + `SecureStore` cache keyed by `userId:tenantId` (using existing `secureStoreKey` encoder). Requires clear precedence rules when build-time and run-time disagree (defined below). |

## Precedence rules when build-time and run-time settings disagree

Let `compiledIn(area)` be the binary's compile-time build capability (whether that area's D15 screens exist and are enabled in this binary, `boolean`), and let `runtimeFlag(area)` be the latest value from `GET /api/users/me/flags` (or its `userId:tenantId`-scoped `SecureStore` cache when offline):

| Surface | Build-time (`compiledIn` / `EXPO_PUBLIC_*`) | Runtime (`GET /api/users/me/flags`) | Effective mobile behaviour | Why |
| --- | --- | --- | --- | --- |
| **Signed-out pre-auth (`access` / sign-in)** | `false` | *(unavailable — signed out)* | **Legacy sign-in** | No user/tenant token exists before sign-in. |
| **Signed-out pre-auth (`access` / sign-in)** | `true` | *(unavailable — signed out)* | **D15 access screens** | Instant first paint without blocking sign-in on a network round-trip. |
| **Post-auth (`family`, `educator`, `iep`, `assessment`)** | `false` (older binary or area disabled at build time) | `true` | **Legacy screens (`false`)** | A runtime flag can **never** activate screens that are not compiled/shipped in the installed binary. |
| **Post-auth (`family`, `educator`, `iep`, `assessment`)** | `true` (screens compiled into binary) | `false` (off or `AIVO_KILL_ONE_PRODUCT_*=true`) | **Legacy screens (`false`)** | **Server off / kill switch always wins** over build-time `true`, guaranteeing instant emergency rollback without waiting on App Store or Play Store review. |
| **Post-auth (`family`, `educator`, `iep`, `assessment`)** | `true` | `true` | **D15 area screens (`true`)** | Both binary readiness and tenant/environment rollout agree. |
| **Post-auth, offline cold launch** | `true` | *(network unreachable)* | **Last cached `SecureStore` value for `${userId}:${tenantId}`** (`false` if no cache exists yet) | Prevents flicker when resuming offline while failing closed on first-ever unauthenticated/uncached launch. Switching accounts or signing out clears/isolates the cache key so two users on one device never inherit each other's flags. |

In short: for post-auth areas, `effective(area) = compiledIn(area) && runtimeFlag(area)`. Neither side can override a safety `"off"` on the other.

## Verification plan (once approved)

1. **Service check (Devin):** Confirm `GET /api/users/me/flags` returns `oneProductFamily`, `oneProductEducator`, `oneProductIep`, `oneProductAccess` (and `oneProductAssessment` if added), respects `AIVO_KILL_ONE_PRODUCT_*` overrides, and passes existing tenant-isolation tests.
2. **Mobile unit tests (Antigravity):** Test all six rows of the precedence table above, `userId:tenantId` `SecureStore` isolation (two accounts on one device), offline cache read + fail-closed default when cache is empty, and immediate kill-switch flip from `true` to `false` on foreground refresh.
3. **Native config impact:** None. Uses existing `secureKeyValueStore` (`apps/mobile/src/lib/secureStorage.ts`).

## The line to approve (Gate B6.11)

Adopt Option C (Hybrid split): build-time setting for signed-out pre-auth entry; runtime read of `GET /api/users/me/flags` (cached per `userId:tenantId` in `SecureStore`, with `compiledIn && runtimeFlag` precedence so server kill switches always win and older binaries never mount unbuilt screens) for post-auth D15 mobile areas (`family`, `educator`, `iep`, `assessment`), with Devin confirming whether `assessment` reuses an existing `oneProduct*` key or adds `oneProductAssessment`.

/**
 * Mobile API layer for the canonical IEP plane.
 *
 * Re-exports apps/web's typed `/api/iep-canonical/*` BFF client verbatim
 * (`@/lib/api/iepCanonical`, resolved by the `@` alias to apps/web/src —
 * the SAME choke point every other mobile IEP call already goes through,
 * see src/shared.ts). That client's transport (`callCanonical` in
 * lib/api/wire/base.ts) already uses `apiUrl()` / `authHeaders()` — the
 * auth pattern used by IepLivingCanonical.tsx through CanonicalIepRoute — so
 * no new auth code is needed here: a signed-in mobile session's bearer
 * token is forwarded to the proxy exactly like every other BFF call.
 *
 * This module is deliberately NOT re-exported through the `api.*` namespace
 * in src/shared.ts (whose backing barrel, apps/web/src/lib/api/index.ts,
 * does not carry these functions either — mirrors the existing precedent of
 * `apiUrl`/`setAuthHeaderProvider` in auth.ts, which imports directly from
 * `@/lib/api/wire/base` for the same reason). CanonicalIepRoute imports from here by
 * name instead: `import { getCanonicalLearnerOverview, decideConsent, ... }
 * from "@mobile/lib/api/iepCanonical"`.
 *
 * Tenant gating: `/api/iep-canonical/*` is flag-gated SERVER-SIDE on
 * `iep_canonical_cutover` — a tenant that hasn't cut over gets
 * `error.code === "IEP_CANONICAL_NOT_ENABLED"` on every call here (see
 * `isCanonicalNotEnabled` below). Mobile inherits that gating automatically
 * by calling through this same proxy; it never re-implements or guesses the
 * flag state client-side. Callers must render the honest "not enabled"
 * state on that error code — never an empty screen that looks like a
 * served (but empty) answer.
 */
export * from "@/lib/api/iepCanonical";

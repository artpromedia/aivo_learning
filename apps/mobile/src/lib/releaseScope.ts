/**
 * Mobile-local mirror of the release-scope section of
 * @aivo/mobile-store-contract (packages/mobile-store-contract/src/index.ts).
 *
 * WHY A MIRROR EXISTS: the same reason storeIdentity.ts is a mirror —
 * apps/mobile resolves workspace packages through explicit babel aliases and
 * @aivo/mobile-store-contract is not one of them. This is the ONE mobile-side
 * copy and it is DRIFT-LOCKED: src/__tests__/release-scope.test.ts parses the
 * package source and fails the build if any literal here diverges.
 *
 * WHAT IT DECIDES: whether this binary is the INITIAL store release (Core AIVO
 * Learning — Free/Pro/Premium, every role, no AIVO Focus) or the FUTURE
 * Focus-inclusive release. Nothing else may decide that. A screen that wants to
 * know reads `focusReleaseEnabled()`; it never reads the env var itself, so the
 * scope cannot be re-derived differently in two places.
 *
 * FAIL-CLOSED: the flag defaults to OFF. An unset, empty, misspelled or
 * loosely-truthy value ships the initial release. Only the exact string "true"
 * turns Focus on, and `assertReleaseScopeEnv` in the contract additionally
 * refuses the half-configured native/JS combinations at build time.
 */

/**
 * Read as a STATIC `process.env.EXPO_PUBLIC_*` member so Expo's build-time
 * inlining substitutes the literal — a computed lookup (`process.env[name]`)
 * is NOT inlined and would read undefined in the release bundle, silently
 * turning every gate off (or, worse, on, if the default were inverted).
 */
function rawFocusFlag(): string {
  return (process.env.EXPO_PUBLIC_FOCUS_ENABLED ?? "").trim();
}

/** The release profiles this app can be built as. Mirrors MOBILE_RELEASE_PROFILES. */
export type MobileReleaseProfile = "initial" | "focus-future";

/** The profile this binary was built as. */
export function releaseProfile(): MobileReleaseProfile {
  return rawFocusFlag() === "true" ? "focus-future" : "initial";
}

/**
 * Whether AIVO Focus ships in this binary — the ONE gate every Focus surface
 * consults (navigation entry, Settings row, route resolution, deep link,
 * paywall, store-product request).
 */
export function focusReleaseEnabled(): boolean {
  return releaseProfile() === "focus-future";
}

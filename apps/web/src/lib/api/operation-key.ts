/**
 * Client-minted operation references for saves the BFF dedupes on an
 * Idempotency-Key. Lives beside, not inside, lib/api/index.ts: that module's
 * exports are the audited `api.*` production surface (every member must
 * dispatch a request), and this is a pure helper.
 */
/**
 * Operation reference for a single add-learner save. The BFF refuses a POST
 * without one (428 IDEMPOTENCY_KEY_REQUIRED) because identity-svc dedupes the
 * provisioning on it; neither the web onboarding page nor the mobile
 * Onboarding screen sent one, so every "Add a learner" answered "Couldn't add
 * the learner" (exact-release Mobile E2E 41819158346,
 * onboarding-school-district-control / -external-only). One key per attempt:
 * a retry after a genuine failure is a new save; a duplicate submit of the
 * SAME attempt should pass the same key through `idempotencyKey`. Shape
 * matches the BFF's validator (`^[A-Za-z0-9][A-Za-z0-9_.:-]{15,127}$`), and
 * the UUID comes from `crypto.randomUUID` with the house guarded fallback for
 * runtimes without it (Hermes without the expo-crypto polyfill).
 */
export function mintOperationKey(prefix = "op"): string {
  const safePrefix = prefix.replace(/[^A-Za-z0-9_.:-]/g, "").replace(/^[^A-Za-z0-9]+/, "") || "op";
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  let uuid: string | null = null;
  if (c?.randomUUID) {
    try {
      uuid = c.randomUUID();
    } catch {
      uuid = null;
    }
  }
  if (!uuid) {
    uuid = "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
      const r = (Math.random() * 16) | 0;
      const v = ch === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }
  return `${safePrefix}.${uuid}`;
}


/**
 * Constant-time check of the internal service secret presented to the web
 * app's /api/internal/* routes (red team 4 Nov 2026, S2: no plain string
 * comparison of a secret). Node runtime only.
 */
import { createHash, timingSafeEqual } from "node:crypto";

/** INTERNAL_SERVICE_TOKEN or INTERNAL_SERVICE_KEY; a dev fallback only outside production. */
export function internalSecretCandidates(env: NodeJS.ProcessEnv = process.env): string[] {
  const out = [env.INTERNAL_SERVICE_TOKEN, env.INTERNAL_SERVICE_KEY].filter(
    (v): v is string => typeof v === "string" && v.length > 0,
  );
  if (out.length === 0 && env.NODE_ENV !== "production") out.push("aivo-internal-dev-token");
  return out;
}

/** Compares fixed-length digests and checks every candidate, so timing reveals nothing. */
export function internalSecretMatches(presented: string | null | undefined, candidates: readonly string[]): boolean {
  if (!presented) return false;
  const p = createHash("sha256").update(presented).digest();
  let matched = false;
  for (const c of candidates) {
    if (timingSafeEqual(p, createHash("sha256").update(c).digest())) matched = true;
  }
  return matched;
}

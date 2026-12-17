/**
 * D7-B1 (mobile): Server-resolved `learnerExperienceV2` bootstrap client.
 *
 * Reads `flags.learnerExperienceV2` from the existing `GET /api/users/me/flags`
 * identity-svc endpoint (via `/api/bff/identity/api/users/me/flags`, `no-store`)
 * and always fails closed to `false` on error, timeout, or non-boolean payloads.
 * Never authorizes V2 from a build flag or query parameter.
 */
import { apiUrl, authHeaders } from "@/lib/api/wire/base";

let cachedFlag: { userId: string | null; enabled: boolean } | null = null;

export function cachedMobileLearnerExperienceV2(userId?: string | null): boolean {
  if (!userId || !cachedFlag || cachedFlag.userId !== userId) return false;
  return cachedFlag.enabled;
}

export function clearMobileLearnerExperienceV2Cache(): void {
  cachedFlag = null;
}

export async function getMobileLearnerExperienceV2Enabled(userId?: string | null): Promise<boolean> {
  try {
    const response = await fetch(apiUrl("/api/bff/identity/api/users/me/flags"), {
      method: "GET",
      headers: authHeaders(),
      cache: "no-store",
    });
    if (!response.ok) {
      if (userId) cachedFlag = { userId, enabled: false };
      return false;
    }
    const body = (await response.json()) as { flags?: Record<string, unknown> } | null;
    const enabled = body?.flags?.learnerExperienceV2 === true;
    if (userId) cachedFlag = { userId, enabled };
    return enabled;
  } catch {
    if (userId) cachedFlag = { userId, enabled: false };
    return false;
  }
}

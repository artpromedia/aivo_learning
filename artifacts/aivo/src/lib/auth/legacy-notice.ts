/** Sealed httpOnly notice cookie is opened on the API server. */
import { callServerLoader } from "@/next-compat/server-action";
import type { LegacyNotice } from "./legacy-notice.server";
export type { LegacyNotice } from "./legacy-notice.server";
export const LEGACY_NOTICE_COOKIE = "aivo_legacy_notice";
export async function readLegacyNotice(): Promise<LegacyNotice | null> {
  return callServerLoader<LegacyNotice | null>("readLegacyNotice").catch(() => null);
}

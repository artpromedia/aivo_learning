/** Sealed httpOnly notice cookie is opened on the API server. */
import { callServerLoader } from "@/next-compat/server-action";
import type { PlatformSurfaceNotice } from "./platform-notice.server";
export type { PlatformSurfaceNotice } from "./platform-notice.server";
export const PLATFORM_NOTICE_COOKIE = "aivo_platform_notice";
export async function readPlatformSurfaceNotice(): Promise<PlatformSurfaceNotice | null> {
  return callServerLoader<PlatformSurfaceNotice | null>("readPlatformSurfaceNotice").catch(() => null);
}

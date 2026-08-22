/**
 * Platform-surface hand-off state (red-team close-out, §17 carve-out).
 *
 * When a legacy customer sign-in (district password form, MFA completion)
 * resolves to a PLATFORM-PLANE identity, identity-svc refuses with
 * `platform_surface_required` and no customer session exists to prove who
 * the visitor is. The proof that the control-plane door may be shown rides
 * this SEALED, short-lived, httpOnly cookie instead — set exclusively by the
 * server action that just saw identity-svc verify the credential. A bare
 * /platform-handoff visit without a platform session or this notice still
 * discloses nothing (§4).
 *
 * Same sealing/read pattern as legacy-notice.ts (clerk_required hand-off).
 */
import { cookies } from "next/headers";
import { openSession, sealSession } from "./cookie-crypto";

export const PLATFORM_NOTICE_COOKIE = "aivo_platform_notice";
const NOTICE_TTL_MS = 5 * 60 * 1000;

export interface PlatformSurfaceNotice {
  notice: "platform_surface_required";
  at: number;
}

/** Seal + set the notice (server actions / route handlers only). */
export async function writePlatformSurfaceNotice(): Promise<void> {
  const sealed = await sealSession({
    notice: "platform_surface_required",
    at: Date.now(),
  } satisfies PlatformSurfaceNotice);
  (await cookies()).set(PLATFORM_NOTICE_COOKIE, sealed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(NOTICE_TTL_MS / 1000),
  });
}

/** Read the sealed notice; absent/expired/invalid all read as null. */
export async function readPlatformSurfaceNotice(): Promise<PlatformSurfaceNotice | null> {
  const raw = (await cookies()).get(PLATFORM_NOTICE_COOKIE)?.value;
  if (!raw) return null;
  const opened = await openSession<PlatformSurfaceNotice>(raw);
  if (
    !opened ||
    opened.notice !== "platform_surface_required" ||
    typeof opened.at !== "number" ||
    Date.now() - opened.at > NOTICE_TTL_MS
  ) {
    return null;
  }
  return opened;
}

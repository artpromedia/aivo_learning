/**
 * Sealed short-lived notice for credential-verified sign-ins whose identity-svc
 * role is not enabled in the web workspace (e.g. INTERVENER, SCHOOL_NURSE —
 * D15 Phase 0 S1 / ED-2). Mirrors platform-notice.ts: no customer session is
 * written, and a bare visit to /workspace-not-set-up without this notice (or a
 * refused session) redirects to /signin.
 */
import { cookies } from "next/headers";
import { openSession, sealSession } from "./cookie-crypto";

export const ROLE_NOT_SETUP_NOTICE_COOKIE = "aivo_role_not_setup_notice";
const NOTICE_TTL_MS = 5 * 60 * 1000;

export interface RoleNotSetUpNotice {
  notice: "role_not_enabled";
  rawRole: string;
  at: number;
}

export async function writeRoleNotSetUpNotice(rawRole: string): Promise<void> {
  const sealed = await sealSession({
    notice: "role_not_enabled",
    rawRole: rawRole.slice(0, 64),
    at: Date.now(),
  } satisfies RoleNotSetUpNotice);
  (await cookies()).set(ROLE_NOT_SETUP_NOTICE_COOKIE, sealed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(NOTICE_TTL_MS / 1000),
  });
}

export async function readRoleNotSetUpNotice(): Promise<RoleNotSetUpNotice | null> {
  const raw = (await cookies()).get(ROLE_NOT_SETUP_NOTICE_COOKIE)?.value;
  if (!raw) return null;
  const opened = await openSession<RoleNotSetUpNotice>(raw);
  if (
    !opened ||
    opened.notice !== "role_not_enabled" ||
    typeof opened.rawRole !== "string" ||
    typeof opened.at !== "number" ||
    Date.now() - opened.at > NOTICE_TTL_MS
  ) {
    return null;
  }
  return opened;
}

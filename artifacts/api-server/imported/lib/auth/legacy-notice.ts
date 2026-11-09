/**
 * "Right password, wrong door" hand-off state (design contract spec/05).
 *
 * When the legacy action hits 403 clerk_required, the tenant's display name
 * travels to the notice screen in a SEALED, short-lived, httpOnly cookie —
 * never in the URL (a crafted ?org= would let anyone render arbitrary text
 * inside our card, and the raw email must never enter a URL either). The
 * cookie seals with the same key resolution as the session cookie.
 */
import { cookies } from "next/headers";
import { openSession } from "./cookie-crypto";

export const LEGACY_NOTICE_COOKIE = "aivo_legacy_notice";
const NOTICE_TTL_MS = 5 * 60 * 1000;

export interface LegacyNotice {
  notice: "clerk_required";
  org: string | null;
  at: number;
}

/** Read the sealed notice; absent/expired/invalid all read as null. */
export async function readLegacyNotice(): Promise<LegacyNotice | null> {
  const raw = (await cookies()).get(LEGACY_NOTICE_COOKIE)?.value;
  if (!raw) return null;
  const opened = await openSession<LegacyNotice>(raw);
  if (
    !opened ||
    opened.notice !== "clerk_required" ||
    typeof opened.at !== "number" ||
    Date.now() - opened.at > NOTICE_TTL_MS
  ) {
    return null;
  }
  return { notice: "clerk_required", org: typeof opened.org === "string" ? opened.org : null, at: opened.at };
}

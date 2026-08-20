/**
 * Persisted pre-auth hold for deep links and invite tokens (rule R6, handoff
 * §01.1). `deeplink-held-through-signin` passes today only because the helper
 * signs in *in place*; a relaunch mid-sign-in discards the in-memory
 * `pendingDeepLink`. The hold must survive process death, stay single-use,
 * and expire.
 */
import * as SecureStore from "expo-secure-store";
import {
  HOLD_TTL_MS,
  isValidPendingLink,
  withinHoldTtl,
  type PendingDeepLink,
} from "@mobile/pendingLinkContract";

export { HOLD_TTL_MS, type PendingDeepLink } from "@mobile/pendingLinkContract";

const KEY = "aivo.pendingDeepLink.v1";
const INVITE_KEY = "aivo.pendingInviteToken.v1";

export async function savePendingLink(link: PendingDeepLink): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(link));
}

/** Single-use read: the record is deleted before it is returned. */
export async function takePendingLink(): Promise<PendingDeepLink | null> {
  const raw = await SecureStore.getItemAsync(KEY);
  if (!raw) return null;
  await SecureStore.deleteItemAsync(KEY);
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return null; }
  if (!isValidPendingLink(parsed)) return null;
  if (!withinHoldTtl(parsed.receivedAt)) return null;
  return parsed;
}

export async function clearPendingLink(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
}

/**
 * Invite-token hold (same TTL, same single-use discipline). When both a held
 * route intent and a held invite token exist, the INVITE TOKEN WINS —
 * single-use, security-bearing — and the route intent is dropped
 * (`route_intent_dropped{reason:"invite_precedence"}`).
 */
interface PendingInvite {
  token: string;
  receivedAt: string;
}

export async function savePendingInviteToken(token: string): Promise<void> {
  const rec: PendingInvite = { token, receivedAt: new Date().toISOString() };
  await SecureStore.setItemAsync(INVITE_KEY, JSON.stringify(rec));
}

/** Single-use read: the record is deleted before it is returned. */
export async function takePendingInviteToken(): Promise<string | null> {
  const raw = await SecureStore.getItemAsync(INVITE_KEY);
  if (!raw) return null;
  await SecureStore.deleteItemAsync(INVITE_KEY);
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return null; }
  const p = parsed as Record<string, unknown> | null;
  if (!p || typeof p.token !== "string" || typeof p.receivedAt !== "string") return null;
  if (!withinHoldTtl(p.receivedAt)) return null;
  return p.token;
}

export async function clearPendingInviteToken(): Promise<void> {
  await SecureStore.deleteItemAsync(INVITE_KEY);
}

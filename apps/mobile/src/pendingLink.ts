/**
 * Persisted pre-auth hold for deep links and invite tokens (rule R6, handoff
 * §01.1). `deeplink-held-through-signin` passes today only because the helper
 * signs in *in place*; a relaunch mid-sign-in discards the in-memory
 * `pendingDeepLink`. The hold must survive process death, stay single-use,
 * and expire.
 */
import * as SecureStore from "expo-secure-store";
import {
  isValidPendingLink,
  parseInviteHold,
  type PendingInviteHold,
  withinHoldTtl,
  type PendingDeepLink,
} from "@mobile/pendingLinkContract";

export { HOLD_TTL_MS, type PendingDeepLink } from "@mobile/pendingLinkContract";

const KEY = "aivo.pendingDeepLink.v1";
const INVITE_KEY = "aivo.pendingInviteToken.v1";

// Serialize reads/deletes with writes. A cold restore must not delete a newer warm link.
const pendingQueue = new Map<string,Promise<unknown>>();
function serial<T>(key:string,operation:()=>Promise<T>):Promise<T> {
  const next=(pendingQueue.get(key)??Promise.resolve()).then(operation,operation);
  pendingQueue.set(key,next.catch(()=>{}));
  return next;
}
export function savePendingLink(link: PendingDeepLink): Promise<void> {
  return serial(KEY,async()=>{
  await SecureStore.setItemAsync(KEY, JSON.stringify(link));});
}

/** Read and acknowledge in the same per-key queue. A superseded attempt
 * leaves its held intent for the active attempt, including during a retry. */
export function replayPendingLink(accept: (link: PendingDeepLink) => boolean): Promise<void> {
  return serial(KEY, async () => {
    const raw = await SecureStore.getItemAsync(KEY);
    if (!raw) return;
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { /* malformed; remove below */ }
    if (isValidPendingLink(parsed) && withinHoldTtl(parsed.receivedAt) && !accept(parsed)) return;
    await SecureStore.deleteItemAsync(KEY);
  });
}
export async function takePendingLink(): Promise<PendingDeepLink | null> {
  let held: PendingDeepLink | null = null;
  await replayPendingLink(link => { held = link; return true; });
  return held;
}

export async function clearPendingLink(): Promise<void> {
  await serial(KEY,()=>SecureStore.deleteItemAsync(KEY));
}

/**
 * Invite-token hold (same TTL, same single-use discipline). When both a held
 * route intent and a held invite token exist, the INVITE TOKEN WINS —
 * single-use, security-bearing — and the route intent is dropped
 * (`route_intent_dropped{reason:"invite_precedence"}`).
 */
export function savePendingInviteToken(token:string,receivedAt=new Date().toISOString(),revision?:string):Promise<void> {
  return serial(INVITE_KEY,()=>SecureStore.setItemAsync(INVITE_KEY,JSON.stringify({token,receivedAt,revision})));
}
export function takePendingInviteHold(consume = true):Promise<PendingInviteHold|null> {
  return serial(INVITE_KEY,async()=>{
    const raw=await SecureStore.getItemAsync(INVITE_KEY);
    if(!raw)return null;
    const held = parseInviteHold(raw);
    if (consume || !held) await SecureStore.deleteItemAsync(INVITE_KEY);
    return held;
  });
}
export async function takePendingInviteToken():Promise<string|null> {
  return (await takePendingInviteHold())?.token??null;
}
export function clearPendingInviteToken():Promise<void> {
  return serial(INVITE_KEY,()=>SecureStore.deleteItemAsync(INVITE_KEY));
}

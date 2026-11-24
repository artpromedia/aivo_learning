/**
 * Pure contract for the persisted pre-auth hold (rule R6, handoff §01.1) —
 * split from pendingLink.ts so the node test runner can assert the TTL and
 * validation rules without importing expo-secure-store.
 */
import type { RouteIntentSource } from "@mobile/routeParity";

/** A held link is a navigation wish, not a grant. It expires fast on purpose. */
export const HOLD_TTL_MS = 15 * 60 * 1000;

export interface PendingDeepLink {
  segments: string[];
  query: Record<string, string>;
  fragment: string | null;
  source: RouteIntentSource;
  receivedAt: string;
  /** Role the session held when the link arrived (wrong-role replay). */
  heldWhileRole?: string | null;
}

export function isValidPendingLink(v: unknown): v is PendingDeepLink {
  if (!v || typeof v !== "object") return false;
  const p = v as Record<string, unknown>;
  return (
    Array.isArray(p.segments) && p.segments.every((s) => typeof s === "string") &&
    !!p.query && typeof p.query === "object" &&
    (p.fragment === null || typeof p.fragment === "string") &&
    typeof p.source === "string" &&
    typeof p.receivedAt === "string"
  );
}

/** TTL check shared by the single-use reads: null when expired/invalid age. */
export function withinHoldTtl(receivedAt: string, now: number = Date.now()): boolean {
  const age = now - Date.parse(receivedAt);
  return Number.isFinite(age) && age >= 0 && age <= HOLD_TTL_MS;
}

/**
 * Parse a persisted invite-token record (the SecureStore payload written by
 * savePendingInviteToken). Returns the token only while the hold is still
 * inside its intended lifecycle — well-formed AND within the TTL — and null
 * for anything else: cleared (null raw), malformed JSON, wrong shape, or
 * expired. Pure so the node runner can pin the lifecycle without
 * expo-secure-store.
 */
export interface PendingInviteHold {token:string;receivedAt:string;revision?:string}
export function parseInviteHold(
  raw: string | null | undefined,
  now: number = Date.now(),
): PendingInviteHold | null {
  if (!raw) return null;
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return null; }
  const p = parsed as Record<string, unknown> | null;
  if (!p || typeof p.token !== "string" || typeof p.receivedAt !== "string") return null;
  if (!withinHoldTtl(p.receivedAt, now)) return null;
  if (!p.token || (p.revision!==undefined && (typeof p.revision!=="string" || p.revision.length>256))) return null;
  return {token:p.token,receivedAt:p.receivedAt,...(typeof p.revision==="string"?{revision:p.revision}:{})};
}

export function parsePendingInviteRecord(raw:string|null|undefined,now:number=Date.now()):string|null {
  return parseInviteHold(raw,now)?.token??null;
}

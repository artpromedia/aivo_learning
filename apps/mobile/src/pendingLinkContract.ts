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
  return Number.isFinite(age) && age <= HOLD_TTL_MS;
}

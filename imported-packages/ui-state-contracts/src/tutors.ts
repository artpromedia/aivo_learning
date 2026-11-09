/**
 * Tutor catalog & entitlement contract (docs 03 + 09).
 *
 * Identity truth stays in @aivo/billing-entitlements (`TUTOR_CATALOG`, 14
 * keys) — never a second list. Entitlement truth is billing-svc; a missing
 * or unresolved entry FAILS CLOSED (locked, reason unknown), never open.
 */
import type { TutorKey } from "@aivo/billing-entitlements";

export const TUTOR_CATALOG_STATES = [
  "loading",
  "ready",
  "partial",
  "empty",
  "registry-unavailable",
  "retrying",
] as const;
export type TutorCatalogState = (typeof TUTOR_CATALOG_STATES)[number];

export type LockReason =
  | "plan-excludes"
  | "subscription-inactive"
  | "seat-unassigned"
  | "trial-ended"
  | "unknown";

export interface TutorEntitlement {
  state: "unlocked" | "locked";
  lockReason?: LockReason;
  /** stale = cache older than TTL and the refresh failed. */
  freshness: "live" | "refreshing" | "stale";
  /** ISO — powers the "as of" line when stale. */
  refreshedAt: string;
}

/** Missing/failed entitlement entry ⇒ FAIL CLOSED. Never fail open. */
export function entitlementOrLocked(e: TutorEntitlement | undefined): TutorEntitlement {
  return (
    e ?? {
      state: "locked",
      lockReason: "unknown",
      freshness: "stale",
      refreshedAt: new Date(0).toISOString(),
    }
  );
}

export type TutorCtaKind = "continue" | "jump-back-in" | "meet" | "made-for-you";

export interface TutorActivity {
  /** Resumable ≤ 7 days (server enforces the window). */
  activeSession: { stepIndex: number; lessonTitle: string; savedAt: string } | null;
  lastCompletedAt: string | null;
  lifetimeSessions: number;
  madeForYou: boolean;
}

/**
 * CTA semantics are machine-readable (`data-cta-kind`), never copy.
 * `null` ⇒ locked ⇒ render NO `lesson-start-cta` node at all.
 */
export function ctaKindFor(
  e: TutorEntitlement,
  a: TutorActivity,
  now: number = Date.now(),
): TutorCtaKind | null {
  if (e.state === "locked") return null;
  if (a.activeSession) return "continue";
  if (a.lifetimeSessions === 0) return a.madeForYou ? "made-for-you" : "meet";
  const days = a.lastCompletedAt ? (now - Date.parse(a.lastCompletedAt)) / 86_400_000 : Infinity;
  if (days <= 14) return "jump-back-in";
  return a.madeForYou ? "made-for-you" : "meet";
}

export type TutorPreviewState = "loading" | "ready" | "locked" | "lock-race";

/** Stable ids (doc 09). Mobile testID ≡ web data-testid, string-for-string. */
export const TUTOR_IDS = {
  rootFor: (s: TutorCatalogState) =>
    s === "registry-unavailable"
      ? ("tutors-root-unavailable" as const)
      : (`tutors-root-${s}` as const),
  card: (slug: TutorKey) => `tutors-card-${slug}` as const,
  cardState: (slug: TutorKey, unlocked: boolean) =>
    `tutors-card-${slug}-${unlocked ? "unlocked" : "locked"}` as const,
  madeForYou: (slug: TutorKey) => `tutors-card-${slug}-made-for-you` as const,
  badge: (slug: TutorKey) => `tutors-badge-${slug}` as const, // + data-entitlement
  lockedAsk: (slug: TutorKey) => `tutors-locked-ask-${slug}` as const,
  /** THE only start affordance (+ data-cta-kind) — absent from locked trees. */
  startCta: "lesson-start-cta",
  partialRetry: "tutors-partial-retry",
  emptyRefresh: "tutors-empty-refresh",
  retry: "tutors-retry",
  retryingLine: "tutors-retrying-line",
  previewFor: (s: TutorPreviewState) => `tutor-preview-${s}` as const,
  previewLockedAsk: "preview-locked-ask",
  live: "catalog-live",
} as const;

/**
 * Day-One state vocabulary (design_handoff_aivo_day_one_intelligence
 * 03-STATE-VOCABULARY.md), transcribed for the State Gallery (ADMIN-GALLERY-11).
 *
 * This module is a STATIC reference: it documents the design system's closed
 * vocabularies and their token mapping. It makes no runtime claims — the
 * gallery page labels itself accordingly. Pure data so the render tests can
 * assert the gallery stays complete.
 */

/** Doc-03 token mapping: 50-tint backgrounds + 600/700 text per meaning. */
export type GalleryTone =
  | "positive" // emerald — positive / retained
  | "supported" // teal — supported / review
  | "brand" // violet — building / brand
  | "early" // amber — early / stale / partial
  | "checking" // orange — checking / degraded / fragile
  | "blocked" // red — unavailable / blocked; NEVER learner performance
  | "unknown" // slate — unknown / not-run
  | "governed"; // indigo — governed / certified

export interface GalleryEntry {
  id: string;
  label: string;
  tone: GalleryTone;
  note?: string;
}

/** ## Data states (doc 03) — how fresh/complete a read is. */
export const DATA_STATES: GalleryEntry[] = [
  { id: "live", label: "live", tone: "positive" },
  { id: "partial", label: "partial", tone: "early" },
  { id: "stale", label: "stale", tone: "early" },
  { id: "unavailable", label: "unavailable", tone: "blocked" },
  { id: "unsupported", label: "unsupported", tone: "unknown" },
  { id: "not-enough-evidence", label: "not-enough-evidence", tone: "unknown" },
  { id: "not-run", label: "not-run", tone: "unknown" },
  { id: "degraded", label: "degraded", tone: "checking", note: "always names the fallback the user actually gets" },
];

/** Doc 03: "mock is a red internal-only state, impossible in production builds." */
export const MOCK_STATE: GalleryEntry = {
  id: "mock",
  label: "mock",
  tone: "blocked",
  note: "red internal-only state, impossible in production builds",
};

export const DATA_STATE_RULES = [
  "unknown never renders as 0%/red/blank",
  "degraded always names the fallback the user actually gets",
  "mock is a red internal-only state, impossible in production builds",
] as const;

/** ## Workflow states (doc 03) — where a mutation is in its lifecycle. */
export const WORKFLOW_STATES: GalleryEntry[] = [
  { id: "draft", label: "draft", tone: "unknown" },
  { id: "ready", label: "ready", tone: "brand" },
  { id: "queued", label: "queued", tone: "early" },
  { id: "in-progress", label: "in-progress", tone: "brand" },
  { id: "paused", label: "paused", tone: "early" },
  { id: "awaiting-review", label: "awaiting-review", tone: "supported" },
  { id: "approved", label: "approved", tone: "positive" },
  { id: "rejected", label: "rejected", tone: "blocked" },
  { id: "superseded", label: "superseded", tone: "unknown" },
  { id: "completed", label: "completed", tone: "positive" },
  { id: "failed", label: "failed", tone: "blocked" },
  { id: "cancelled", label: "cancelled", tone: "unknown" },
];

export const WORKFLOW_STATE_RULES = [
  "no optimistic success unless the server contract supports it",
  'privileged/async mutations show durable operation receipts (prototype pattern: "receipt XX-123")',
] as const;

/** ## Learner-state language (doc 03) — never a single green/yellow/red scale. */
export const LEARNER_STATES: GalleryEntry[] = [
  { id: "not-assessed", label: "not assessed", tone: "unknown" },
  { id: "emerging", label: "emerging", tone: "checking" },
  { id: "building", label: "building", tone: "brand" },
  { id: "independent", label: "independent", tone: "positive" },
  { id: "independent-with-uncertainty", label: "independent-with-uncertainty", tone: "supported" },
  { id: "supported", label: "supported", tone: "supported", note: "supports render as tools, never warnings/deficits" },
  { id: "remembered-later", label: "remembered later", tone: "positive" },
  { id: "review-due", label: "review due", tone: "early" },
  { id: "fragile", label: "fragile", tone: "checking" },
  { id: "lapsed-restored", label: "lapsed (+support restored)", tone: "brand" },
  { id: "checking-a-pattern", label: "checking a pattern", tone: "checking" },
  { id: "resolved", label: "resolved", tone: "positive" },
];

export const LEARNER_STATE_RULES = [
  "no single green/yellow/red scale across concepts",
  "freshness fades gently and invites review",
  "supports render as tools (never warnings/deficits)",
  'learner-facing vocabulary stays non-clinical ("we\'ll bring it back", "almost there")',
] as const;

/** Doc-03 token mapping, verbatim for the gallery's reference strip. */
export const TOKEN_MAPPING: { tone: GalleryTone; family: string; meaning: string }[] = [
  { tone: "positive", family: "emerald", meaning: "positive / retained" },
  { tone: "supported", family: "teal", meaning: "supported / review" },
  { tone: "brand", family: "violet", meaning: "building / brand" },
  { tone: "early", family: "amber", meaning: "early / stale / partial" },
  { tone: "checking", family: "orange", meaning: "checking / degraded / fragile" },
  { tone: "blocked", family: "red", meaning: "unavailable / blocked — never for learner performance" },
  { tone: "unknown", family: "slate", meaning: "unknown / not-run" },
  { tone: "governed", family: "indigo", meaning: "governed / certified" },
];

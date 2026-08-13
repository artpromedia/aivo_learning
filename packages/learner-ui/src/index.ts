// @aivo/learner-ui — shared learner-facing UI patterns.
// Design: AIVO Design Program Spec 3 §2 — the truthful unavailable state,
// plus the canonical reduced-motion hook (Phase 2 foundation slice).

export { UnavailableCard } from "./UnavailableCard.js";
export type {
  UnavailableCardProps,
  UnavailableEvidence,
  UnavailableEvidencePhase,
} from "./UnavailableCard.js";

export { AnnounceOnce } from "./AnnounceOnce.js";
export type { AnnounceOnceProps } from "./AnnounceOnce.js";

export { useReducedMotion } from "./useReducedMotion.js";

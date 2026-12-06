/**
 * Brain Clone — team & district projections (design doc 04, wires BC-07/BC-08).
 *
 * These are the SERVER-FILTERED shapes: the teacher/therapist projection is filtered by role on
 * the server (doc 04 access table — a teacher never receives raw parent narrative or documented
 * conditions beyond authorized supports), and district reads are counts + audited status lines
 * with ZERO insight contents. The web client renders exactly what is served and adds nothing.
 */

import type { CloneStatus, ConfidenceLevel, ProfileCategory, SourceType } from "./types";

/**
 * The care-team role-scoped placement summary DTO is owned by
 * @aivo/aivo-intelligence-contracts (four-area contract §2.4). It is
 * re-exported here (never redefined) so care-team surfaces can import the DTO
 * and its role/omitted-group vocabularies alongside the other team shapes.
 */
export type {
  CareTeamRole,
  OmittedGroup,
  RoleScopedAreaSummary,
  RoleScopedPlacementSummary,
} from "@aivo/aivo-intelligence-contracts";
export { CARE_TEAM_ROLES, OMITTED_GROUPS } from "@aivo/aivo-intelligence-contracts";

export type TeamRole = "teacher" | "therapist" | "caregiver";

/** One projected insight row (already role-filtered server-side). */
export interface TeamBrainInsight {
  id: string;
  category: ProfileCategory;
  title: string;
  /** Instructional/discipline framing from the server — never parent-private narrative. */
  note: string;
  confidence: ConfidenceLevel;
  /** Source attributions as chip-ready types (verbatim labels derive client-side). */
  sources: SourceType[];
  /** True when this area is open — an invitation to contribute evidence, not a conclusion. */
  open?: boolean;
}

/** Why a care-team summary carries no governing clone (see `TeamBrainSummary.reviewState`). */
export type TeamBrainReviewState = "awaiting_family_review" | "not_in_use";

/** Teacher (R1) / therapist-caregiver (R2) projection — served by BC-08. */
export interface TeamBrainSummary {
  learnerId: string;
  role: TeamRole;
  learnerLabel: string;
  status: CloneStatus;
  /**
   * Only with `status: "review_required"` — why no clone governs:
   * `awaiting_family_review` (the newest clone waits for the family's
   * review) or `not_in_use` (the family declined the newest clone, or its
   * state is not a review state). The card never says a declined update
   * awaits the family.
   */
  reviewState?: TeamBrainReviewState;
  revision?: number;
  approvedAt?: string;
  /** R1: strengths to build on. */
  strengths: TeamBrainInsight[];
  /** R1: supports in class today (IEP-sourced items are flagged). */
  supports: { label: string; fromIep?: boolean }[];
  /** R1: next instructional focus per subject / R2: discipline-relevant insights. */
  focus: TeamBrainInsight[];
  /** R2 stat cards (therapist/caregiver variants only). */
  stats?: {
    communicationMode?: string;
    responseMode?: string;
    regulationSupports?: string;
    sensoryPattern?: string;
  };
  /** WEB-DB-02 (CS2 / AG1): reading needs a re-check after legacy special-needs mastery writes. */
  readingMasteryRecheck?: import("../contracts/types").ReadingMasteryRecheck | null;
}

/**
 * District/school aggregate (R3) — counts only, tenant-scoped (BC-07).
 * A `null` metric means the durable store doesn't track it yet — the UI renders "—",
 * never a fabricated zero (the district adaptive-page rule).
 */
export interface DistrictBrainStatusCounts {
  approvedActive: number;
  waitingOnFamilyReview: number;
  needsMoreEvidence: number | null;
  failedBuilds: number | null;
}

/** Audited per-learner drill-down status line (R3) — status only, no insight contents. */
export interface DistrictLearnerBrainStatus {
  learnerId: string;
  status: CloneStatus;
  revision?: number;
  /** One-liner like "Profile updated Jul 22 (IEP)" — composed server-side. */
  lastChangeNote?: string;
  /** Review state, e.g. acks pending / family notified. */
  reviewState?: string;
}

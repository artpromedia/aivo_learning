import type { DiscoveryResultsReport } from "@aivo/aivo-intelligence-contracts";
import type { ReportedProjection } from "./discovery-player-context.js";
import type { candidateEvidence } from "./discovery-result-builder.js";
import type { buildDiscoveryAcademicPlacements } from "./discovery-reporting-scales.js";

/** Private, server-side input to stage_discovery_brain. Learners receive only their player state. */
export interface DiscoveryBrainProfile {
  schemaVersion: "aivo.discovery.profile/1";
  learnerId: string;
  enrolledGrade: string;
  observed: DiscoveryResultsReport["rows"];
  reported: ReportedProjection;
  conflicts: ReportedProjection["conflicts"];
  itemEvidence: ReturnType<typeof candidateEvidence>;
  academicPlacements: ReturnType<typeof buildDiscoveryAcademicPlacements>;
  report: DiscoveryResultsReport;
}

/** Projection of discovery_brain_versions joined to its one child-scoped registry identity. */
export interface DiscoveryBrainVersionRow {
  learner_id: string;
  brain_id: string;
  revision_id: string;
  session_id: string;
  report_id: string;
  profile_version: number;
  seed_id: string;
  seed_version: number;
  seed_level: string;
  seed_template: Record<string, unknown>;
  kt_priors: Record<string, unknown>;
  profile: DiscoveryBrainProfile;
  created_at: Date | string;
  approved_at: Date | string | null;
  approved_by: string | null;
  approved_role: "parent" | "teacher" | null;
}

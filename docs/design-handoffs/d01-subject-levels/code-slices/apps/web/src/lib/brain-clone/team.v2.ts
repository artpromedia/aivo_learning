/**
 * Care-team projection of the Learning Profile (P05). The SERVER decides what each role sees;
 * `omitted` names the field groups the grant excluded so the UI can render truthful locked rows.
 * Session E owns this file. Merge into `team.ts` or import as a sibling.
 */
import type { CoverageState, DiscoveryAreaKey } from "@/lib/api/family-learning-profile.v2";

export type CareRole = "teacher" | "therapist" | "caregiver";
export type OmittedGroup = "academic_levels" | "independent_vs_supported" | "guardian_notes" | "evidence_provenance" | "sel_skills" | "communication_dimensions";

export interface RoleScopedAreaSummary {
  key: DiscoveryAreaKey;
  /** Academic areas only; null for Speech/SEL and for roles whose grant excludes it. */
  classTarget?: string | null;
  instructionalStart?: string | null;
  instructionalStartNote?: string | null;
  supports: string[];
  evidence: { assessedAtLabel: string; state: CoverageState };
}

export interface RoleScopedPlacementSummaryDTO {
  role: CareRole;
  learnerLabel: string;
  revisionId: string;
  profileVersion: number;
  approvedAtLabel: string;
  areas: RoleScopedAreaSummary[];
  communication?: { dimensions: Array<{ key: string; label: string; level: string }>; accessMode: string; measureNote?: string } | null;
  sel?: { supports: string[]; strengths?: string[] } | null;
  /** e.g. "Grade 4 · audio available" — therapist access context. */
  readingDemand?: string | null;
  omitted: OmittedGroup[];
}

export class CareTeamAccessError extends Error {
  constructor(public status: 401 | 403, message = "care_team_view_forbidden") { super(message); }
}

/** GET /api/assessments/learner/:learnerId/profile/care-team-view?role=… — 404 → null (no profile yet). */
export async function fetchCareTeamPlacementSummary(learnerId: string, role: CareRole, init?: RequestInit): Promise<RoleScopedPlacementSummaryDTO | null> {
  const res = await fetch(`/api/assessments/learner/${encodeURIComponent(learnerId)}/profile/care-team-view?role=${role}`, { ...init, headers: { accept: "application/json", ...(init?.headers ?? {}) } });
  if (res.status === 404) return null;
  if (res.status === 401 || res.status === 403) throw new CareTeamAccessError(res.status);
  if (!res.ok) throw new Error(`care_team_view_${res.status}`);
  const dto = (await res.json()) as RoleScopedPlacementSummaryDTO;
  if (dto.role !== role) throw new Error("care_team_view_role_mismatch");
  return dto;
}

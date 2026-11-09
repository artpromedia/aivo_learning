/**
 * Agent-session audience derivation (pure core).
 *
 * `AgentAudience` is NEVER client-chosen: a caller's relationship to the
 * learner (`lib/authz.ts#IepRelationship`, already resolved server-side
 * from the verified JWT) picks the family audiences outright; a staff
 * caller's audience narrows further from their verified role. An unmapped
 * staff role degrades to `invited_specialist` — the least-privileged staff
 * audience — rather than guessing upward.
 */
import type { AgentAudience } from "@aivo/iep-contracts";
import type { IepRelationship } from "../lib/authz.js";

const ROLE_TO_AUDIENCE: Readonly<Record<string, AgentAudience>> = {
  DISTRICT_ADMIN: "district_sped_admin",
  SPONSOR_ADMIN: "district_sped_admin",
  SPED_LEAD: "school_sped_lead",
  SCHOOL_ADMIN: "school_sped_lead",
  CASE_MANAGER: "case_manager",
  SPECIAL_EDUCATION_TEACHER: "special_education_teacher",
  GENERAL_EDUCATION_TEACHER: "general_education_teacher",
  TEACHER: "general_education_teacher",
  SCHOOL_PSYCHOLOGIST: "school_psychologist",
  SPEECH_LANGUAGE_PATHOLOGIST: "speech_language_pathologist",
  OCCUPATIONAL_THERAPIST: "occupational_therapist",
  PHYSICAL_THERAPIST: "physical_therapist",
  ADAPTED_PE_PROVIDER: "adapted_pe_provider",
  BEHAVIORAL_SPECIALIST: "behavioral_specialist",
  LEA_REPRESENTATIVE: "lea_representative",
};

/**
 * Derive the ONE audience a session may be opened with. `relationship` is
 * the precedence-ordered relationship `resolveIepLearnerAccess` already
 * settled on for this caller/learner pair; `role` is the verified JWT role.
 */
export function deriveAgentAudience(relationship: IepRelationship, role: string | undefined): AgentAudience {
  if (relationship === "guardian") return "parent_guardian";
  if (relationship === "self") return "eligible_student";
  const mapped = role ? ROLE_TO_AUDIENCE[role.toUpperCase()] : undefined;
  return mapped ?? "invited_specialist";
}

/** Whether an audience is a family (non-staff) audience — used to scope tool projections. */
export function isFamilyAudience(audience: AgentAudience): boolean {
  return audience === "parent_guardian" || audience === "eligible_student";
}

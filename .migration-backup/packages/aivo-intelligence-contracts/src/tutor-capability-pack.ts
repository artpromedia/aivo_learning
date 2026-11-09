/**
 * TutorCapabilityPack — the machine contract by which the product plane
 * discovers what a tutor can actually do for a given scope, honestly.
 *
 * A pack never claims more than the core plane can serve: each capability
 * carries its own readiness state, so "Cadence has no reviewed item bank for
 * grade 9-12 music theory in locale X" is representable as data instead of a
 * fake success.
 */

import type {
  GradeBand,
  ResponseMode,
  SubjectId,
  TutorKey,
} from "./vocabulary.js";
import type { CapabilityReadiness } from "./refs.js";

/* -------------------------- Capability kinds --------------------------- */

export const TUTOR_CAPABILITY_KINDS = [
  "lesson-delivery",
  "practice",
  "assessment-probe",
  "baseline-assessment",
  "rubric-feedback",
  "goal-tracking",
  "explainer",
  "homework-support",
] as const;
export type TutorCapabilityKind = (typeof TUTOR_CAPABILITY_KINDS)[number];

export interface TutorCapability {
  capabilityId: string;
  kind: TutorCapabilityKind;
  subjectId: SubjectId;
  gradeBands: GradeBand[];
  /** Response modes with a validated path for this capability. */
  supportedResponseModes: ResponseMode[];
  /** BCP-47 locales with validated support. */
  locales: string[];
  readiness: CapabilityReadiness;
}

/* ---------------------------- The pack -------------------------------- */

export interface TutorCapabilityPack {
  tutorKey: TutorKey;
  /** Must equal the canonical TUTOR_SUBJECTS mapping for tutorKey. */
  subjects: SubjectId[];
  /** Version of this pack's content, independent of the contract version. */
  packVersion: string;
  /** Contract version the pack was authored against, e.g. "1.0.0". */
  contractVersion: string;
  capabilities: TutorCapability[];
  /** RFC3339 timestamp the pack was computed/published. */
  publishedAt: string;
}

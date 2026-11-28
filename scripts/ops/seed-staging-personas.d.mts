/** Types for the staging persona manifest (seed-staging-personas.mjs), for TypeScript importers. */
import type { P2LjMotorAccessPersona } from "./seed-staging-personas-lj.mjs";

export interface PersonaUser {
  userId: string;
  slug?: string;
  email: string;
  role?: string;
  locale?: string;
}

export interface PersonaLearner {
  learnerId: string;
  userId: string;
  email?: string;
  placeholderFamilyId?: string;
  slug?: string;
  displayName: string;
  enrolledGrade: string;
  functioningLevel?: string;
  responseModes?: string[];
  subjectLevels?: Record<string, string>;
  interests?: string[];
  iep?: { active?: boolean; accommodations?: string[] };
  slpCaseload?: boolean;
  thirdPartyAiConsent?: boolean;
}

/** An LJ wave persona: an extra learner inside an existing persona family (README 6.6). */
export interface LjPersona {
  key: string;
  label: string;
  tenantId: string;
  guardianUserId: string;
  learner: PersonaLearner;
  expectedFirstMathLesson?: { targetGrade: string; deliveryLevel: string; readabilityCeilingFk: number };
}

export interface StagingPersonasManifest {
  schemaVersion: string;
  syntheticOnly: true;
  syntheticTenants: string[];
  testBridgeTenants: string[];
  ljPersonas?: Record<string, LjPersona>;
  personas: {
    P1: { tenantId: string; planTier: string; guardian: PersonaUser; teacher: PersonaUser; caregiver: PersonaUser; learner: PersonaLearner };
    P2: {
      tenantId: string;
      planTier: string;
      seatsPurchased: number;
      schoolId: string;
      schoolName: string;
      contractId: string;
      districtGuardian: PersonaUser & { learnerIndex: number };
      staff: Record<"districtAdmin" | "schoolAdmin" | "teacher" | "speechTherapist" | "spedLead" | "districtApprover", PersonaUser>;
      classRoster: { classId: string; teacherId: string; learnerCount: number; learners: PersonaLearner[] };
      slpCaseloadCount: number;
    };
    P3: {
      sponsorTenantId: string;
      familyTenantId: string;
      sponsorTier: string;
      seatPoolSize: number;
      contractId: string;
      voucherCode: string;
      sponsorAdmin: PersonaUser;
      guardian: PersonaUser;
      caregiverInviteEmail: string;
      learner: PersonaLearner;
    };
    P4: { tenantId: string; learner: PersonaLearner };
    P5: { tenantId: string; planTier: string; guardian: PersonaUser; learners: PersonaLearner[] };
  };
  /** LJ wave personas. p1LjMathAtGrade5 is seeded on the WS1 branch. */
  learnerJourneyPersonas: {
    p2LjMotorAccess: P2LjMotorAccessPersona;
  };
}

export const STAGING_PERSONA_IDS: Readonly<Record<string, Readonly<Record<string, string>>>>;
export const PERSONA_EMAIL_DOMAIN: string;
export const LJ_PERSONA_IDS: Readonly<Record<string, Readonly<{ learnerId: string; userId: string }>>>;
export const LJ_REQUIRED_FIXTURE_PATHS: string[];
export function buildStagingPersonasManifest(): StagingPersonasManifest;
export function validatePersonasManifest(manifest: unknown): string[];
export function p2StudentUserUuid(index1Based: number): string;
export function p2PlaceholderFamilyUuid(index1Based: number): string;

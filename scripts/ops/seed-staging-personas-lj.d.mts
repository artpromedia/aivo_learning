/** Types for the LJ wave staging personas (seed-staging-personas-lj.mjs), for TypeScript importers. */
import type { PersonaLearner, PersonaUser, StagingPersonasManifest } from "./seed-staging-personas.mjs";

export interface P2LjMotorAccessPersona {
  id: "p2LjMotorAccess";
  label: string;
  tenantId: string;
  tenantSlug: string;
  planTier: string;
  guardian: PersonaUser;
  caregiver: PersonaUser & { relationship: string };
  speechTherapist: PersonaUser & { specialty: string };
  learner: PersonaLearner & {
    communicationMode: string;
    accessIntake: { communicationMode: string; deviceInteraction: string; responseMethod: string };
  };
}

export const LJ_PERSONA_KEYS: Readonly<{ persona1: "p1LjMathAtGrade5"; persona2: "p2LjMotorAccess" }>;
export const LJ_P2_IDS: Readonly<Record<"tenant" | "guardian" | "learnerUser" | "caregiver" | "speechTherapist" | "learner", string>>;
export function buildP2LjMotorAccess(): P2LjMotorAccessPersona;
export function validateP2LjMotorAccess(persona: unknown): string[];
export function ljPersonaActorEmails(manifest: StagingPersonasManifest): Record<string, string>;
export function buildLjFixtures(manifest: StagingPersonasManifest, opts?: { sessions?: Record<string, unknown> }): Record<string, unknown>;
export function missingLjFixturePaths(data: unknown, manifest: StagingPersonasManifest): string[];

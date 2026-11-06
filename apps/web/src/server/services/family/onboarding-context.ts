/**
 * What the parent already told us during onboarding, so a later form can
 * prefill it instead of asking again (GET /api/parent/onboarding-context).
 *
 * Sources, all already written by the onboarding flow:
 *   - the web learners table (0070): ZIP or country, schooling mode, grade,
 *     grade source and the two `needs*` flags, mirrored there by the create
 *     route in both topologies;
 *   - the parent assessment answers (learner_assessments.responses): the
 *     communication mode, response method and device interaction;
 *   - identity-svc's affiliation read, when identity-svc is configured: the
 *     district and school the parent picked (the onboarding ZIP step writes
 *     only there). Best effort: a failed read is reported as unavailable,
 *     never guessed.
 *
 * Privacy: the date of birth is NOT part of this context (only whether one
 * is missing). See docs/onboarding/dob-grade-wire-contract.md.
 */
import { and, arrayContains, desc, eq, inArray } from "drizzle-orm";
import { parseStoredGradeLevel, resolveLocation } from "@aivo/grade-placement";
import type { Db } from "@/server/db/client";
import { learners, learnerAssessments } from "@/server/db/schema";
import { isGradeSource } from "./learner-onboarding";
import { callIdentity } from "./identity-upstream";

export interface OnboardingModes {
  communicationMode: string | null;
  responseMethod: string | null;
  deviceInteraction: string | null;
}

export interface DistrictChoice {
  districtId: string | null;
  districtName: string | null;
  schoolId: string | null;
  externalSchool: Record<string, unknown> | null;
}

export type AffiliationRead =
  | { status: "ok"; schoolingMode: string | null; district: DistrictChoice | null }
  | { status: "unavailable" }
  | { status: "unconfigured" };

export interface OnboardingContextLearner extends OnboardingModes {
  id: string;
  firstName: string;
  /** Exact grade as the picker spells it ("PreK", "K", "6"); null when unreadable. */
  grade: string | null;
  /** Stored spelling ("Grade 6"). */
  gradeLevel: string;
  gradeSource: string | null;
  needsGradeConfirmation: boolean;
  needsDateOfBirth: boolean;
  schoolingMode: string | null;
  zip: string | null;
  country: string | null;
  jurisdiction: string | null;
  district: DistrictChoice | null;
  affiliation: AffiliationRead["status"];
}

export interface OnboardingContext {
  zip: string | null;
  country: string | null;
  /** `US-CA` when the ZIP resolves to a state, `US` when it does not, or the country code. */
  jurisdiction: string | null;
  schoolingMode: string | null;
  district: DistrictChoice | null;
  learners: OnboardingContextLearner[];
}

/** Unwrap a ConstructAnswer cell ({v,k}) or pass a plain value through. */
function answer(responses: Record<string, unknown>, key: string): string | null {
  let v = responses[key];
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const cell = v as { v?: unknown; k?: unknown };
    if ("v" in cell || "k" in cell) v = cell.k ? undefined : cell.v;
  }
  if (Array.isArray(v)) v = v[0];
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/** The access-profile answers of the parent assessment (instrument keys `section.field`). */
export function modesFromResponses(responses: unknown): OnboardingModes {
  const r = responses && typeof responses === "object" ? (responses as Record<string, unknown>) : {};
  return {
    communicationMode: answer(r, "communicationMode.mode"),
    responseMethod: answer(r, "responseMethod.method"),
    deviceInteraction: answer(r, "deviceInteraction.mode"),
  };
}

function jurisdictionOf(zip: string | null, country: string | null): string | null {
  const loc = resolveLocation(zip ? { zip } : country ? { country } : null);
  return loc.ok ? loc.jurisdiction : null;
}

async function readAffiliation(actor: { id: string; role: string }, learnerId: string): Promise<AffiliationRead> {
  const call = await callIdentity(actor, "GET", ["api", "users", "learners", learnerId, "affiliation"]);
  if (call.kind === "unconfigured") return { status: "unconfigured" };
  if (call.kind !== "response" || call.status !== 200) return { status: "unavailable" };
  const aff = (call.json as { affiliation?: Record<string, unknown> } | null)?.affiliation;
  if (!aff || typeof aff !== "object") return { status: "unavailable" };
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  const district: DistrictChoice = {
    districtId: str(aff.districtId),
    districtName: str(aff.districtName),
    schoolId: str(aff.schoolId),
    externalSchool: aff.externalSchool && typeof aff.externalSchool === "object" ? (aff.externalSchool as Record<string, unknown>) : null,
  };
  const any = district.districtId || district.districtName || district.schoolId || district.externalSchool;
  return { status: "ok", schoolingMode: str(aff.schoolingMode), district: any ? district : null };
}

export async function buildOnboardingContext(
  db: Db,
  actor: { id: string; role: string; tenantId: string },
): Promise<OnboardingContext> {
  const rows = await db
    .select({
      id: learners.id,
      firstName: learners.firstName,
      grade: learners.grade,
      gradeSource: learners.gradeSource,
      gradeNeedsConfirmation: learners.gradeNeedsConfirmation,
      // Selected only to answer "is a date on file"; never returned.
      dateOfBirth: learners.dateOfBirth,
      schoolingMode: learners.schoolingMode,
      postalCode: learners.postalCode,
      country: learners.country,
      createdAt: learners.createdAt,
    })
    .from(learners)
    .where(and(eq(learners.tenantId, actor.tenantId), arrayContains(learners.guardianIds, [actor.id])))
    .orderBy(desc(learners.createdAt));

  const ids = rows.map((r) => r.id);
  const assessments = ids.length
    ? await db
      .select({
        learnerId: learnerAssessments.learnerId,
        respondentId: learnerAssessments.respondentId,
        respondentRole: learnerAssessments.respondentRole,
        responses: learnerAssessments.responses,
        updatedAt: learnerAssessments.updatedAt,
      })
      .from(learnerAssessments)
      .where(and(
        eq(learnerAssessments.tenantId, actor.tenantId),
        inArray(learnerAssessments.learnerId, ids),
        inArray(learnerAssessments.respondentRole, ["parent", "caregiver"]),
      ))
    : [];

  /** The actor's own answers first, then the most recently updated family answer. */
  const modesFor = (learnerId: string): OnboardingModes => {
    const mine = assessments.filter((a) => a.learnerId === learnerId)
      .sort((a, b) => Number(b.respondentId === actor.id) - Number(a.respondentId === actor.id) || b.updatedAt.getTime() - a.updatedAt.getTime());
    const merged: OnboardingModes = { communicationMode: null, responseMethod: null, deviceInteraction: null };
    for (const a of mine) {
      const m = modesFromResponses(a.responses);
      merged.communicationMode ??= m.communicationMode;
      merged.responseMethod ??= m.responseMethod;
      merged.deviceInteraction ??= m.deviceInteraction;
    }
    return merged;
  };

  const affiliations = await Promise.all(rows.map((r) => readAffiliation(actor, r.id)));

  const list: OnboardingContextLearner[] = rows.map((r, i) => {
    const aff = affiliations[i];
    const zip = r.postalCode ?? null;
    const country = r.country ?? null;
    return {
      id: r.id,
      firstName: r.firstName,
      grade: parseStoredGradeLevel(r.grade),
      gradeLevel: r.grade,
      gradeSource: isGradeSource(r.gradeSource) ? r.gradeSource : null,
      needsGradeConfirmation: r.gradeNeedsConfirmation === true,
      needsDateOfBirth: !r.dateOfBirth,
      schoolingMode: r.schoolingMode ?? (aff.status === "ok" ? aff.schoolingMode : null),
      zip,
      country,
      jurisdiction: jurisdictionOf(zip, country),
      district: aff.status === "ok" ? aff.district : null,
      affiliation: aff.status,
      ...modesFor(r.id),
    };
  });

  // Family-level answers: the most recent learner that has each one.
  const first = <T>(pick: (l: OnboardingContextLearner) => T | null): T | null => {
    for (const l of list) {
      const v = pick(l);
      if (v !== null && v !== undefined) return v;
    }
    return null;
  };
  const placed = list.find((l) => l.zip || l.country) ?? null;
  return {
    zip: placed?.zip ?? null,
    country: placed?.country ?? null,
    jurisdiction: placed?.jurisdiction ?? null,
    schoolingMode: first((l) => l.schoolingMode),
    district: first((l) => l.district),
    learners: list,
  };
}

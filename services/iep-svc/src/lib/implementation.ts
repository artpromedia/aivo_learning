/**
 * Implementation-responsibility domain helpers (design handoff 2026-09,
 * slice S12; red-team P0-08).
 *
 * A responsibility binds ONE person to ONE implementable subject on ONE
 * version. Activation must prove that every subject requiring an
 * implementer is covered by a live responsibility — nothing is ever
 * auto-assigned from a role. A service prescription that already NAMES a
 * provider (`provider_id`) is treated as explicitly assigned to that
 * person: activation materializes the responsibility row for them so they
 * receive and acknowledge it like everyone else.
 */
import { and, eq, inArray } from "drizzle-orm";
import {
  spedAccommodations,
  spedAssistiveTechnology,
  spedBehaviorSupports,
  spedGoals,
  spedImplementationResponsibilities,
  spedModifications,
  spedServicePrescriptions,
  spedSupplementaryAids,
  spedTransportation,
  type Database,
} from "@aivo/db";

export const RESPONSIBILITY_SUBJECT_KINDS = [
  "accommodation",
  "modification",
  "supplementary_aid",
  "assistive_technology",
  "service_prescription",
  "goal_measure",
  "behavior_support",
  "transportation",
] as const;
export type ResponsibilitySubjectKind = (typeof RESPONSIBILITY_SUBJECT_KINDS)[number];

export const RESPONSIBILITY_STATES = ["pending_ack", "acknowledged", "reassigned", "superseded", "blocked"] as const;
export type ResponsibilityState = (typeof RESPONSIBILITY_STATES)[number];

/** States that still bind the person — what "covered" and "in my inbox" mean. */
export const LIVE_RESPONSIBILITY_STATES: readonly ResponsibilityState[] = ["pending_ack", "acknowledged", "blocked"];

/** Exact receipt-not-consent copy (design Deliverable 7). */
export const ACKNOWLEDGEMENT_STATEMENT =
  "This confirms you've received and read these responsibilities. It isn't a signature, consent, or a promise of compliance.";

/** Exact escalation-receipt copy (design Deliverable 7). `{name}` is filled by the client from the notified case manager. */
export const BLOCKER_RECEIPT_STATEMENT =
  "Your case manager has been notified. Keep using the current written plan where you can — this report doesn't pause it.";

export const BLOCKER_REASON_CODES = ["scheduling", "staffing", "materials", "training", "conflict", "safety", "other"] as const;
export const BLOCKER_URGENCIES = ["today", "this_week", "next_review"] as const;
export const BLOCKER_CONTEXT_CODES = ["classroom", "testing", "transition", "related_service", "other"] as const;

/** Staff identities that may hold an implementation responsibility. */
export const IMPLEMENTER_IDENTITY_ROLES: ReadonlySet<string> = new Set(["TEACHER", "THERAPIST", "SPED_LEAD"]);

export const RESPONSIBILITY_SUBJECT_TABLES = {
  accommodation: spedAccommodations,
  modification: spedModifications,
  supplementary_aid: spedSupplementaryAids,
  assistive_technology: spedAssistiveTechnology,
  service_prescription: spedServicePrescriptions,
  goal_measure: spedGoals,
  behavior_support: spedBehaviorSupports,
  transportation: spedTransportation,
} as const;

function summarize(kind: ResponsibilitySubjectKind, row: Record<string, unknown>): string {
  const candidate = [row.name, row.serviceType, row.statement, row.description, row.arrangement, row.summary].find(
    (v) => typeof v === "string" && v.trim().length > 0,
  ) as string | undefined;
  const text = candidate ?? kind;
  return text.length > 200 ? `${text.slice(0, 197)}…` : text;
}

export interface ResolvedSubject {
  kind: ResponsibilitySubjectKind;
  id: string;
  summary: string;
  row: Record<string, unknown>;
}

/** Load a subject row and prove it belongs to `versionId`; null when not. */
export async function resolveSubject(
  db: Database,
  versionId: string,
  kind: ResponsibilitySubjectKind,
  subjectId: string,
): Promise<ResolvedSubject | null> {
  const table = RESPONSIBILITY_SUBJECT_TABLES[kind];
  if (!table) return null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const t = table as any;
  const [row] = await db
    .select()
    .from(t)
    .where(and(eq(t.id, subjectId), eq(t.versionId, versionId)))
    .limit(1);
  if (!row) return null;
  const rec = row as Record<string, unknown>;
  return { kind, id: subjectId, summary: summarize(kind, rec), row: rec };
}

export interface UncoveredSubject {
  subjectKind: ResponsibilitySubjectKind;
  subjectId: string;
  summary: string;
  /** Deep link target for the GateChecklist — the owning authoring section. */
  section: "accommodations" | "services" | "goals";
}

export interface ProviderAutoAssignment {
  prescriptionId: string;
  providerId: string;
  providerRole: string;
  summary: string;
  startDate: string;
}

export interface ImplementationCoverage {
  /** Subjects that require an implementer and have no live responsibility. */
  uncovered: UncoveredSubject[];
  /** Prescriptions that NAME a provider but have no responsibility row yet — materialized at activation. */
  providerAutoAssignments: ProviderAutoAssignment[];
  /** Live responsibilities on the version (all people). */
  liveResponsibilityCount: number;
}

/**
 * Activation-gate input: every accommodation, every service prescription,
 * and every goal that carries a measurement plan needs a live
 * responsibility. Modifications / aids / AT / behavior / transportation
 * MAY be assigned but do not block on their own — the compliance pack, not
 * this helper, decides when they are required at all.
 */
export async function evaluateImplementationCoverage(db: Database, versionId: string): Promise<ImplementationCoverage> {
  const [responsibilities, accommodations, prescriptions, goals] = await Promise.all([
    db
      .select({ subjectKind: spedImplementationResponsibilities.subjectKind, subjectId: spedImplementationResponsibilities.subjectId })
      .from(spedImplementationResponsibilities)
      .where(and(eq(spedImplementationResponsibilities.versionId, versionId), inArray(spedImplementationResponsibilities.state, [...LIVE_RESPONSIBILITY_STATES]))),
    db.select({ id: spedAccommodations.id, name: spedAccommodations.name }).from(spedAccommodations).where(eq(spedAccommodations.versionId, versionId)),
    db
      .select({ id: spedServicePrescriptions.id, serviceType: spedServicePrescriptions.serviceType, providerId: spedServicePrescriptions.providerId, providerRole: spedServicePrescriptions.providerRole, startDate: spedServicePrescriptions.startDate })
      .from(spedServicePrescriptions)
      .where(eq(spedServicePrescriptions.versionId, versionId)),
    db.select({ id: spedGoals.id, statement: spedGoals.statement, measurementPlanId: spedGoals.measurementPlanId }).from(spedGoals).where(eq(spedGoals.versionId, versionId)),
  ]);
  const covered = new Set(responsibilities.map((r) => `${r.subjectKind}:${r.subjectId}`));
  const uncovered: UncoveredSubject[] = [];
  const providerAutoAssignments: ProviderAutoAssignment[] = [];

  for (const a of accommodations) {
    if (!covered.has(`accommodation:${a.id}`)) uncovered.push({ subjectKind: "accommodation", subjectId: a.id, summary: summarize("accommodation", a as never), section: "accommodations" });
  }
  for (const p of prescriptions) {
    if (covered.has(`service_prescription:${p.id}`)) continue;
    if (p.providerId) {
      providerAutoAssignments.push({ prescriptionId: p.id, providerId: p.providerId, providerRole: p.providerRole, summary: summarize("service_prescription", p as never), startDate: String(p.startDate) });
    } else {
      uncovered.push({ subjectKind: "service_prescription", subjectId: p.id, summary: summarize("service_prescription", p as never), section: "services" });
    }
  }
  for (const g of goals) {
    if (!g.measurementPlanId) continue;
    if (!covered.has(`goal_measure:${g.id}`)) uncovered.push({ subjectKind: "goal_measure", subjectId: g.id, summary: summarize("goal_measure", g as never), section: "goals" });
  }
  return { uncovered, providerAutoAssignments, liveResponsibilityCount: responsibilities.length };
}

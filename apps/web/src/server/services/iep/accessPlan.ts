/**
 * Tutor access plan (ADR 0010). The distilled, tutor-consumable projection of
 * the ACTIVE IEP version: enabled accommodations, goal focus areas + targets,
 * monitoring cadence, and scaffolding directives. Rebuilt at activation and on
 * every applied amendment; each rebuild bumps `plan_version`, re-renders the
 * personalization profile card (learner_profiles — the cached prompt prefix
 * tutors actually consume), and announces IEP_ACCESS_PLAN_REBUILT.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { buildLearnerProfile } from "../brain/personalization";
import type { IepVersionContent } from "./versions";

export interface TutorAccessPlan {
  learnerId: string;
  iepVersionId: string;
  accommodations: Array<{ name: string; detail: string }>;
  modifications: Array<{ name: string; detail: string }>;
  goalFocus: Array<{ domain: string; target: string; measure: string; reviewCadence: string }>;
  monitoring: Array<{ goalDomain: string; method: string; cadence: string }>;
  scaffolding: Record<string, string>;
  assistiveTech: string[];
  behaviorSupports: Array<{ name: string; detail: string }>;
}

export function buildPlanFromContent(learnerId: string, versionId: string, content: IepVersionContent, scaffolding: Record<string, string> = {}): TutorAccessPlan {
  return {
    learnerId,
    iepVersionId: versionId,
    accommodations: content.accommodations
      .filter((a) => a.enabled && a.kind !== "modification")
      .map((a) => ({ name: a.name, detail: a.detail })),
    modifications: content.accommodations
      .filter((a) => a.enabled && a.kind === "modification")
      .map((a) => ({ name: a.name, detail: a.detail })),
    goalFocus: content.goals.map((g) => ({ domain: g.domain, target: g.target, measure: g.measure, reviewCadence: g.reviewCadence })),
    monitoring: content.progressMonitoring.map((m) => ({ goalDomain: m.goalDomain, method: m.method, cadence: m.cadence })),
    scaffolding,
    assistiveTech: content.assistiveTech.map((a) => a.name),
    behaviorSupports: content.behaviorSupports,
  };
}

/**
 * Rebuild + persist the access plan from an IEP version, then re-render the
 * tutor profile card. `scaffoldingOverrides` come from applied
 * access_plan_directive patch ops (merged over the previous plan's directives).
 */
export async function rebuildAccessPlan(
  db: Db,
  tenantId: string,
  learnerId: string,
  versionId: string,
  scaffoldingOverrides: Record<string, string> = {},
): Promise<s.IepAccessPlanRow> {
  const [version] = await db
    .select()
    .from(s.iepVersions)
    .where(and(eq(s.iepVersions.tenantId, tenantId), eq(s.iepVersions.id, versionId)));
  if (!version) throw new Error("version_not_found");
  const content = version.content as unknown as IepVersionContent;

  const [existing] = await db
    .select()
    .from(s.iepAccessPlans)
    .where(and(eq(s.iepAccessPlans.tenantId, tenantId), eq(s.iepAccessPlans.learnerId, learnerId)));
  const priorScaffolding = ((existing?.plan as TutorAccessPlan | undefined)?.scaffolding ?? {}) as Record<string, string>;
  const plan = buildPlanFromContent(learnerId, versionId, content, { ...priorScaffolding, ...scaffoldingOverrides });

  let row: s.IepAccessPlanRow;
  if (existing) {
    const [updated] = await db
      .update(s.iepAccessPlans)
      .set({
        activeVersionId: versionId,
        planVersion: existing.planVersion + 1,
        plan: plan as unknown as Record<string, unknown>,
        rebuiltAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(s.iepAccessPlans.id, existing.id))
      .returning();
    row = updated;
  } else {
    const [inserted] = await db
      .insert(s.iepAccessPlans)
      .values({
        tenantId,
        learnerId,
        activeVersionId: versionId,
        planVersion: 1,
        plan: plan as unknown as Record<string, unknown>,
      })
      .returning();
    row = inserted;
  }

  // Re-render the cached tutor prompt prefix so tutors see the new plan.
  await buildLearnerProfile(db, tenantId, learnerId);

  await publish(db, {
    type: EVENTS.IEP_ACCESS_PLAN_REBUILT,
    tenantId,
    subjectId: learnerId,
    source: "iep-access-plan",
    payload: { learnerId, versionId, planVersion: row.planVersion },
  });
  return row;
}

export async function getAccessPlan(db: Db, tenantId: string, learnerId: string): Promise<TutorAccessPlan | null> {
  const [row] = await db
    .select()
    .from(s.iepAccessPlans)
    .where(and(eq(s.iepAccessPlans.tenantId, tenantId), eq(s.iepAccessPlans.learnerId, learnerId)));
  return row ? (row.plan as unknown as TutorAccessPlan) : null;
}

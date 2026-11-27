import type { FastifyInstance } from "fastify";
import { registerGovernanceSubscriber } from "@aivo/enterprise-core";
import {
  deleteFamilyErasureRows,
  fenceFamilyPrivateWrites,
  withFamilyErasureScope,
  type Database,
} from "@aivo/db";
import { sql } from "drizzle-orm";

export function registerFamilyRecommendationErasure(app: FastifyInstance, db: Database | undefined) {
  registerGovernanceSubscriber(app, {
    service: "recommendation-svc",
    erase: (request) =>
      withFamilyErasureScope(db, request, async (tx, scope) => {
        await fenceFamilyPrivateWrites(tx, scope);
        const counts: Record<string, number> = {};
        const tenant = sql`tenant_id=${scope.tenantId}::uuid`;
        if (!scope.learnerAliases.length) {
          counts.recommendation_engagements = await deleteFamilyErasureRows(
            tx,
            "recommendation_engagements",
            sql`actor_user_id=${scope.subjectId}
        AND recommendation_id IN (SELECT id FROM profile_recommendations_v2 WHERE ${tenant} AND decision_scope='family_b2c')`,
          );
          return { counts };
        }
        const ids = sql.join(
          scope.learnerAliases.map((id) => sql`${id}::uuid`),
          sql`, `,
        );
        const child = sql`learner_id IN (${ids})`;
        const familyRecs = sql`${tenant} AND ${child} AND decision_scope='family_b2c'`;
        // Snapshots lack a tenant FK. Preserve a digest of every removed parent so
        // its delayed child writes remain recognizable after the registry is gone.
        await tx.execute(sql`INSERT INTO family_private_write_guards(digest, dsar_id, erased_at)
          SELECT family_private_digest('recommendation', '', id::text), ${scope.dsarId}::uuid, now()
          FROM profile_recommendations_v2 WHERE ${familyRecs} ORDER BY 1
          ON CONFLICT(digest) DO UPDATE SET dsar_id=excluded.dsar_id, erased_at=coalesce(family_private_write_guards.erased_at, excluded.erased_at)`);
        const linked = sql`${child} AND recommendation_id IN (SELECT id FROM profile_recommendations_v2 WHERE ${familyRecs})`;
        counts.profile_recommendation_snapshots = await deleteFamilyErasureRows(
          tx,
          "profile_recommendation_snapshots",
          linked,
        );
        counts.recommendation_engagements = await deleteFamilyErasureRows(
          tx,
          "recommendation_engagements",
          sql`(tenant_id IS NULL OR ${tenant}) AND ${linked}`,
        );
        counts.brain_recommendations = await deleteFamilyErasureRows(
          tx,
          "brain_recommendations",
          sql`${tenant} AND ${child} AND
      (superseded_by_v2_id IS NULL OR superseded_by_v2_id IN (SELECT id FROM profile_recommendations_v2 WHERE ${familyRecs}))`,
        );
        counts.profile_recommendations_v2 = await deleteFamilyErasureRows(
          tx,
          "profile_recommendations_v2",
          familyRecs,
        );
        const familyCases = sql`${tenant} AND ${child} AND school_id IS NULL AND safeguarding_ref IS NULL`;
        const caseEvents = sql`case_id IN (SELECT id FROM learning_support_cases WHERE ${familyCases})`;
        counts.learning_support_case_actions = await deleteFamilyErasureRows(
          tx,
          "learning_support_case_actions",
          caseEvents,
        );
        counts.learning_support_case_events = await deleteFamilyErasureRows(
          tx,
          "learning_support_case_events",
          caseEvents,
        );
        counts.learning_support_cases = await deleteFamilyErasureRows(tx, "learning_support_cases", familyCases);
        return { counts };
      }),
  });
}

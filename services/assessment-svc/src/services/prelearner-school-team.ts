import { sql, type SQL } from "drizzle-orm";
import { PrelearnerError, type Person } from "@aivo/prelearner/domain";
import type { SchoolTeamPort } from "./prelearner-authority.js";

interface SqlTransaction {
  execute(statement: SQL): Promise<unknown>;
}

function returned(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value;
  if (
    value &&
    typeof value === "object" &&
    "rows" in value &&
    Array.isArray(value.rows)
  )
    return value.rows;
  throw new PrelearnerError(
    "unavailable",
    "The school team could not be confirmed.",
  );
}

/** An assessment request already runs in a DB transaction with its authorized child selected.
 * Lock the school grant and the current school, enrollment and job so revocation serializes with use.
 */
export const currentSchoolTeam: SchoolTeamPort = {
  async eligible(tx: SqlTransaction, child): Promise<Person[]> {
    // Establish row-policy context for repository routes using db.transaction(). A nested operation
    // with a pre-existing different tenant is denied. SET LOCAL expires on commit and rollback.
    const context = returned(
      await tx.execute(sql`
      SELECT set_config('app.tenant_id', ${child.tenantId}, true) AS tenant
      WHERE NULLIF(current_setting('app.tenant_id', true), '') IS NULL
         OR current_setting('app.tenant_id', true) = ${child.tenantId}`),
    );
    if (context.length !== 1 || context[0]?.tenant !== child.tenantId) {
      throw new PrelearnerError(
        "forbidden",
        "This school team is unavailable for this account.",
      );
    }
    const rows = returned(
      await tx.execute(sql`
      SELECT person_id, respondent_role, display_name, email
      FROM prelearner_school_team_current team
      WHERE team.tenant_id = ${child.tenantId}::uuid AND team.learner_id = ${child.id}::uuid
        AND NOT EXISTS (
          SELECT 1 FROM prelearner_requests r JOIN prelearner_cycles c ON c.id = r.cycle_id
          WHERE c.tenant_id = team.tenant_id AND c.learner_id = team.learner_id
            AND c.source = 'district' AND c.archived_at IS NULL AND r.status <> 'revoked'
            AND r.respondent_id = team.person_id AND r.role IN ('support','therapist')
            AND r.school_support_membership_id IS DISTINCT FROM team.membership_id
        )
      ORDER BY display_name, person_id FOR SHARE`),
    );
    return rows.map((row) => {
      if (
        typeof row.person_id !== "string" ||
        (row.respondent_role !== "support" &&
          row.respondent_role !== "therapist")
      ) {
        throw new PrelearnerError(
          "unavailable",
          "The school team could not be confirmed.",
        );
      }
      const email =
        typeof row.email === "string" && row.email ? row.email : undefined;
      return {
        id: row.person_id,
        role: row.respondent_role,
        name:
          (typeof row.display_name === "string" && row.display_name) ||
          email ||
          "Team member",
        ...(email ? { email } : {}),
      };
    });
  },
};

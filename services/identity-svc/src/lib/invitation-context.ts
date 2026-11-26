import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";

/** Resolve a bearer invitation for display only. Keep learner, grant and user IDs private. */
export async function invitationContext(db: any, token: string) {
  const hash = createHash("sha256").update(token).digest("hex");
  const result = await db.execute(sql`
    WITH candidates AS (
      SELECT 'identity' AS kind, email, role::text, invited_by, tenant_id, tenant_id AS organization_id, learner_id, 'organization' AS source,
             CASE WHEN accepted_at IS NULL AND revoked_at IS NULL AND declined_at IS NULL
                  THEN 'PENDING' ELSE 'CLOSED' END AS status, expires_at
      FROM district_admin_invites WHERE token_hash = ${hash}
      UNION ALL SELECT 'collaboration', recipient_email,
             CASE relationship WHEN 'guardian' THEN 'PARENT' WHEN 'caregiver' THEN 'CAREGIVER'
               WHEN 'parent_invited_teacher' THEN 'TEACHER' WHEN 'parent_invited_therapist' THEN 'THERAPIST'
               WHEN 'district_therapist' THEN 'THERAPIST' ELSE upper(relationship) END,
             invited_by, tenant_id, NULL::uuid, learner_id, 'family', status, expires_at
        FROM access_invitations WHERE token_hash = ${hash} OR consumed_token_hash = ${hash}
      UNION ALL SELECT 'collaboration', parent_email, 'PARENT', teacher_user_id, tenant_id, tenant_id, learner_id, 'roster', status, expires_at
        FROM teacher_parent_invites WHERE token_hash = ${hash}
      UNION ALL SELECT 'collaboration', parent_email, 'PARENT', invited_by, tenant_id, NULL::uuid, learner_id, 'family', status, expires_at
        FROM learner_parents WHERE token_hash = ${hash}
      UNION ALL SELECT 'collaboration', teacher_email, 'TEACHER', invited_by, tenant_id, NULL::uuid, learner_id, 'family', status, expires_at
        FROM learner_teachers WHERE token_hash = ${hash}
      UNION ALL SELECT 'collaboration', caregiver_email, 'CAREGIVER', invited_by, tenant_id, NULL::uuid, learner_id, 'family', status, expires_at
        FROM learner_caregivers WHERE token_hash = ${hash}
      UNION ALL SELECT 'collaboration', therapist_email, 'THERAPIST', invited_by, tenant_id, NULL::uuid, learner_id, 'family', status, expires_at
        FROM learner_therapists WHERE token_hash = ${hash}
      UNION ALL SELECT 'collaboration', invitee_email, role, invited_by, tenant_id, NULL::uuid, learner_id, 'family', status, expires_at
        FROM collaboration_invites WHERE token = ${token}
    )
    SELECT c.kind, lower(c.email) AS email, upper(c.role) AS role, c.status, c.learner_id, c.tenant_id, c.source, c.invited_by,
           (c.expires_at IS NULL OR c.expires_at > (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')) AS live,
           u.name AS inviter_name, t.name AS organization_name
    FROM candidates c LEFT JOIN users u ON u.id = c.invited_by LEFT JOIN tenants t ON t.id = c.organization_id
    LIMIT 9`);
  const rows = Array.isArray(result) ? result : result.rows;
  if (!rows.length) return { status: 404, body: { error: "invite_invalid" } };
  const row = rows[0];
  // Some care-team invitations have both a canonical grant and an older seat.
  // Reveal their context only when both records identify exactly the same grant.
  const sameTarget = (other: typeof row) => ["kind", "source", "role", "email", "learner_id", "tenant_id", "invited_by"]
    .every(key => other[key] === row[key]);
  if (!rows.every(sameTarget)) return { status: 409, body: { error: "invite_unavailable" } };
  if (rows.some((other: typeof row) => String(other.status).toUpperCase() !== "PENDING" || !other.live)) {
    return { status: 410, body: { error: "invite_unavailable" } };
  }
  if (!row.email) return { status: 409, body: { error: "invite_email_required" } };
  return {
    status: 200 as const,
    auditTenantId: row.tenant_id as string | null,
    body: {
      kind: row.kind, email: row.email, role: row.role, inviterName: row.inviter_name ?? null,
      organizationName: row.organization_name ?? null, methods: ["email_code"],
    },
  };
}

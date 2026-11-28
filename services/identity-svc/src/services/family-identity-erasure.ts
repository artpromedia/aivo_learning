import { familyIdentityErasureReceipts } from "@aivo/db";
import type { EraseResult, GovernanceSubjectRequest } from "@aivo/enterprise-core";
import { sql } from "drizzle-orm";

const rows = (result: any): any[] => (Array.isArray(result) ? result : result.rows);

/** Called only for a Clerk subject bound to AIVO's configured issuer. An
 * already-absent object is the expected outcome after a lost HTTP response. */
async function closeClerkIdentity(issuer: string, externalId: string): Promise<void> {
  const { clerkConfig } = await import("../lib/clerk/config.js");
  const { clerkBackendClient } = await import("../lib/clerk/client.js");
  if (!issuer || issuer !== clerkConfig().issuer || !externalId.startsWith("user_")) {
    throw new Error("clerk_identity_owner_review_required");
  }
  try {
    const deleted = await clerkBackendClient().users.deleteUser(externalId);
    if (deleted.id !== externalId) throw new Error("clerk_identity_receipt_mismatch");
  } catch (error) {
    const failure = error as { status?: number; errors?: Array<{ code: string }> };
    if (failure.status !== 404 || !failure.errors?.some((e) => e.code === "resource_not_found"))
      throw error;
  }
}

const loginTables = [
  "sessions",
  "mfa_codes",
  "mfa_recovery_codes",
  "webauthn_credentials",
  "password_history",
  "password_reset_tokens",
  "email_verification_tokens",
  "admin_sessions",
  "adult_recovery_phones",
  "user_onboarding_confirmations",
  "notification_push_dispatches",
] as const;

/** Use the canonical learner ID and its separate login ID. The shared
 * governance dispatcher keeps both intact until the other owners confirm. */
export async function eraseFamilyIdentity(
  db: any,
  req: GovernanceSubjectRequest,
  closeProvider = closeClerkIdentity,
): Promise<EraseResult | null> {
  if (!req.dsarId || !req.tenantId) return null;
  return db.transaction(async (tx: any) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id',${req.tenantId},true)`);
    const [scope] = rows(
      await tx.execute(sql`SELECT s.subject_type,s.disposition,s.identity_authorized_until>now() AS authorized,
      q.tenant_id,q.user_id,q.status,q.billing_receipt,t.type AS tenant_type,
      d.status AS dsar_status,d.identity_verified
      FROM family_deletion_subjects s JOIN account_deletion_requests q ON q.id=s.request_id
      JOIN dsar_requests d ON d.id=s.dsar_id JOIN tenants t ON t.id=q.tenant_id
      WHERE s.dsar_id=${req.dsarId}::uuid AND s.subject_id=${req.subjectId}::uuid
        AND q.tenant_id=${req.tenantId}::uuid FOR UPDATE OF s`),
    );
    if (!scope) return null;
    const [prior] = rows(
      await tx.execute(sql`SELECT counts FROM ${familyIdentityErasureReceipts}
      WHERE dsar_id=${req.dsarId}::uuid AND subject_id=${req.subjectId}::uuid AND tenant_id=${req.tenantId}::uuid`),
    );
    if (prior) return { counts: prior.counts };
    if (
      !scope.authorized ||
      !scope.identity_verified ||
      scope.dsar_status !== "fulfilling" ||
      scope.disposition !== "erase" ||
      scope.subject_type !== req.subjectType ||
      !scope.billing_receipt ||
      scope.status !== "processing"
    ) {
      throw new Error("family_identity_authorization_required");
    }
    const child = scope.subject_type === "learner";
    let uid = req.subjectId;
    if (child) {
      const [learner] = rows(
        await tx.execute(sql`SELECT id,user_id FROM learners WHERE id=${req.subjectId}::uuid
        AND parent_id=${scope.user_id}::uuid AND tenant_id=${req.tenantId}::uuid FOR UPDATE`),
      );
      if (!learner || scope.tenant_type !== "B2C_FAMILY")
        throw new Error("family_identity_owner_changed");
      uid = learner.user_id;
    } else if (scope.user_id !== uid) throw new Error("family_identity_owner_changed");
    const [user] = rows(
      await tx.execute(
        sql`SELECT role FROM users WHERE id=${uid}::uuid AND tenant_id=${req.tenantId}::uuid FOR UPDATE`,
      ),
    );
    if (!user || (user.role === "LEARNER") !== child) throw new Error("family_identity_role_changed");
    const linked = rows(
      await tx.execute(sql`SELECT id FROM learners WHERE parent_id=${uid}::uuid
       OR (user_id=${uid}::uuid AND id IS DISTINCT FROM ${child ? req.subjectId : null}::uuid) LIMIT 1`),
    );
    if (linked.length) throw new Error("family_identity_shared_login");
    const providers = rows(
      await tx.execute(
        sql`SELECT provider,issuer,external_id,tenant_id FROM identity_links WHERE user_id=${uid}::uuid FOR UPDATE`,
      ),
    );
    if (providers.some((p) => p.tenant_id && p.tenant_id !== req.tenantId))
      throw new Error("family_identity_provider_scope_changed");

    const counts: Record<string, number> = {};
    const erase = async (name: string, where: ReturnType<typeof sql>) => {
      const result =
        await tx.execute(sql`WITH erased AS (DELETE FROM ${sql.identifier(name)} WHERE ${where} RETURNING 1)
        SELECT count(*)::int AS count FROM erased`);
      counts[name] = rows(result)[0].count;
    };
    for (const table of loginTables) await erase(table, sql`user_id=${uid}::uuid`);
    await erase("learner_pin_credentials", sql`learner_user_id=${uid}::uuid`);
    await erase(
      "learner_provision_operations",
      sql`tenant_id=${req.tenantId}::uuid AND
      (actor_id=${uid}::uuid OR learner_id=${child ? req.subjectId : null}::uuid)`,
    );
    await erase("consent_records", sql`child_id=${uid}::uuid OR parent_id=${uid}::uuid`);
    if (child) {
      await erase("grade_rollovers", sql`learner_id=${req.subjectId}::uuid`);
      await erase(
        "learners",
        sql`id=${req.subjectId}::uuid AND user_id=${uid}::uuid AND tenant_id=${req.tenantId}::uuid`,
      );
    }
    await erase("identity_links", sql`user_id=${uid}::uuid`);
    // Any unrelated retained FK vetoes this transaction. Only contact Clerk
    // after PostgreSQL has accepted all scoped row and credential removals.
    await erase("users", sql`id=${uid}::uuid AND tenant_id=${req.tenantId}::uuid`);
    for (const provider of providers.filter((p) => p.provider === "clerk"))
      await closeProvider(provider.issuer, provider.external_id);
    counts.clerk_accounts = providers.filter((p) => p.provider === "clerk").length;
    await tx.execute(sql`INSERT INTO ${familyIdentityErasureReceipts}(dsar_id,tenant_id,subject_id,counts)
      VALUES(${req.dsarId}::uuid,${req.tenantId}::uuid,${req.subjectId}::uuid,${JSON.stringify(counts)}::jsonb)`);
    await tx.execute(
      sql`UPDATE family_deletion_subjects SET identity_authorized_until=NULL WHERE dsar_id=${req.dsarId}::uuid`,
    );
    return { counts };
  });
}

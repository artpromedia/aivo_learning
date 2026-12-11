import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { identityLinks, tenants, users } from "@aivo/db";
import type { ClerkUserProfile } from "../lib/clerk/client.js";
import type { VerifiedClerkToken } from "../lib/clerk/verify.js";
import { decideTenantSessionAccess } from "../lib/released-family.js";
import {
  linkMigratedCollaborationRecipient,
  linkNewCollaborationRecipient,
  migratedCollaborationRecipientOf,
} from "./clerk-account-resolution.js";

type Account = typeof users.$inferSelect;
type FamilyRole = "PARENT" | "CAREGIVER" | "THERAPIST" | "TEACHER";
type Outcome =
  | { ok: true; user: Account; role: FamilyRole; learnerId: string; invitedEmail: string; alreadyAccepted: boolean }
  | { ok: false; status: number; error: string };

interface Target {
  tenant_id: string;
  learner_id: string;
  email: string | null;
  recipient: string | null;
  role: FamilyRole | null;
  status: string;
  usable: boolean;
  grant_id: string | null;
  relationship: string | null;
}

const FAMILY_ROLES: readonly string[] = ["PARENT", "CAREGIVER", "THERAPIST", "TEACHER"];
const seatTables = [
  ["learner_parents", "parent_email", "user_id", "PARENT"],
  ["learner_teachers", "teacher_email", "teacher_user_id", "TEACHER"],
  ["learner_caregivers", "caregiver_email", "caregiver_user_id", "CAREGIVER"],
  ["learner_therapists", "therapist_email", "therapist_user_id", "THERAPIST"],
] as const;
const invalid = { ok: false, status: 404, error: "invite_invalid" } as const;
const review = { ok: false, status: 409, error: "identity_review" } as const;

async function rows<T>(tx: any, query: ReturnType<typeof sql>): Promise<T[]> {
  const result = await tx.execute(query);
  return Array.isArray(result) ? result : result.rows;
}

async function lockedTargets(tx: any, digest: string): Promise<Target[]> {
  // A school contact request is not a guardian relationship. Preserve family-svc's
  // verified-roster requirement even when a mirrored invitation has the same hash.
  const guardian = await rows(tx, sql`SELECT id FROM teacher_parent_invites WHERE token_hash = ${digest} LIMIT 1 FOR UPDATE`);
  if (guardian.length) return [];
  const targets: Target[] = [];
  for (const [table, email, recipient, role] of seatTables) {
    targets.push(...await rows<Target>(tx, sql`
      SELECT tenant_id, learner_id, lower(${sql.identifier(email)}) AS email,
             ${sql.identifier(recipient)} AS recipient, ${role}::text AS role, status,
             (expires_at IS NULL OR expires_at > (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')) AND suspended_at IS NULL
               AND revoked_at IS NULL AS usable, NULL::uuid AS grant_id, NULL::text AS relationship
      FROM ${sql.identifier(table)} WHERE token_hash = ${digest} FOR UPDATE`));
  }
  targets.push(...await rows<Target>(tx, sql`
    SELECT tenant_id, learner_id, lower(recipient_email) AS email, recipient_user_id AS recipient,
      CASE relationship WHEN 'caregiver' THEN 'CAREGIVER'
        WHEN 'parent_invited_therapist' THEN 'THERAPIST' WHEN 'district_therapist' THEN 'THERAPIST'
        WHEN 'parent_invited_teacher' THEN 'TEACHER' WHEN 'guardian' THEN 'PARENT' END AS role,
      status, (expires_at IS NULL OR expires_at > (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')) AND cancelled_at IS NULL AND declined_at IS NULL
        AND (status <> 'PENDING' OR token_hash = ${digest}) AS usable,
      grant_id, relationship
    FROM access_invitations WHERE token_hash = ${digest} OR consumed_token_hash = ${digest} FOR UPDATE`));
  return targets;
}

async function acceptedFor(tx: any, target: Target, userId: string): Promise<boolean> {
  if (!["ACCEPTED", "ACTIVE"].includes(target.status) || target.recipient !== userId) return false;
  if (!target.relationship) return true; // The accepted seat row is itself the live relationship.
  if (!target.grant_id) return false;
  const grants = await rows(tx, sql`SELECT id FROM learner_access_grants
    WHERE id = ${target.grant_id} AND user_id = ${userId}
      AND learner_id = ${target.learner_id} AND tenant_id = ${target.tenant_id}
      AND relationship = ${target.relationship} AND status = 'ACCEPTED'
      AND effective_at <= (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') AND (expires_at IS NULL OR expires_at > (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'))
      AND revoked_at IS NULL AND suspended_at IS NULL FOR SHARE`);
  return grants.length === 1;
}

class LinkRace extends Error {}

/** Establish a recipient identity for the exact token. Only family-svc accepts the invitation. */
export async function bootstrapClerkCollaborationInvite(
  db: any, rawToken: string, clerkToken: VerifiedClerkToken, profile: ClerkUserProfile,
): Promise<Outcome> {
  if (!rawToken || profile.clerkUserId !== clerkToken.subject || !profile.verifiedEmails.length) return invalid;
  const digest = createHash("sha256").update(rawToken).digest("hex");
  const emails = [...new Set(profile.verifiedEmails.map(email => email.trim().toLowerCase()))];
  const attempt = async (tx: any): Promise<Outcome> => {
    const targets = await lockedTargets(tx, digest);
    const seat = targets[0];
    if (!seat?.email || !seat.role) return invalid;
    const invitedEmail = seat.email;
    const role = seat.role;
    if (!emails.includes(invitedEmail)) return { ok: false, status: 403, error: "invite_email_mismatch" };
    if (targets.some(row => !row.usable || !["PENDING", "ACCEPTED", "ACTIVE"].includes(row.status))) {
      return { ok: false, status: 410, error: "invite_unavailable" };
    }
    // Co-parent and access-grant stores may intentionally mirror one token. Reject
    // inconsistent destinations or recipients instead of choosing whichever matched first.
    const recipients = new Set(targets.map(row => row.recipient).filter(Boolean));
    if (recipients.size > 1 || targets.some(row => row.role !== role || row.tenant_id !== seat.tenant_id
      || row.learner_id !== seat.learner_id || row.email !== invitedEmail)) return review;
    // Serialize different invitation tokens for the same email; the global issuer/subject
    // uniqueness constraint also protects a concurrent ordinary Clerk login.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${invitedEmail}, 51))`);
    const [link] = await tx.select().from(identityLinks).where(and(eq(identityLinks.provider, "clerk"),
      eq(identityLinks.issuer, clerkToken.issuer), eq(identityLinks.externalId, clerkToken.subject))).limit(1).for("share");
    let user: Account;
    if (link) {
      if (link.status !== "active") return review;
      const [existing] = await tx.select().from(users).where(eq(users.id, link.userId)).limit(1).for("share");
      if (!existing || existing.deactivatedAt || !existing.emailVerified) return review;
      if (existing.role !== role) return { ok: false, status: 409, error: "account_role_mismatch" };
      if (recipients.size && !recipients.has(existing.id)) return review;
      user = existing;
    } else {
      // O-1: a migrated adult's first v2 sign-in may come through this invitation.
      // Honour the importer's ledger pre-link (never email possession, never the
      // provider's externalId alone) when it names exactly the invited adult.
      const migrated = await migratedCollaborationRecipientOf(tx, clerkToken);
      if (migrated.kind === "ineligible") return review;
      if (migrated.kind === "eligible") {
        const existing = migrated.user;
        if (existing.email?.trim().toLowerCase() !== invitedEmail) return review;
        if (profile.externalId && profile.externalId !== existing.id) return review;
        if (!FAMILY_ROLES.includes(existing.role)) return review;
        if (existing.role !== role) return { ok: false, status: 409, error: "account_role_mismatch" };
        if (recipients.size && !recipients.has(existing.id)) return review;
        const linked = await linkMigratedCollaborationRecipient(tx, existing, clerkToken);
        if (linked === "race") throw new LinkRace(); // Resolve again through the winner's link.
        if (linked === "conflict") return review;
        user = existing;
      } else {
        if (recipients.size || profile.externalId || targets.some(row => row.status !== "PENDING")) return review;
        // Never auto-adopt an existing AIVO account on email possession. Its original
        // linking/migration flow must prove identity before it can accept this invitation.
        const addresses = sql.join(emails.map(email => sql`${email}`), sql`, `);
        const collisions = await rows(tx, sql`SELECT id FROM users WHERE lower(email) IN (${addresses})
          UNION ALL SELECT user_id FROM user_contact_methods WHERE type='email' AND value_normalized IN (${addresses})
          UNION ALL SELECT user_id FROM clerk_migration_ledger WHERE clerk_user_id=${clerkToken.subject}
          LIMIT 1`);
        if (collisions.length) return review;
        const access = await decideTenantSessionAccess(tx, { id: null, role, tenantId: seat.tenant_id }, { lock: true });
        if (!access.allowed) return { ok: false, status: access.status, error: access.code };
        // Give the invited adult an isolated home. A parent-issued invitation into one
        // learner's team is never an organization membership or access to an entire school.
        const [home] = await tx.insert(tenants).values({ type: "B2C_FAMILY", name: "Personal workspace" }).returning({ id: tenants.id });
        const [created] = await tx.insert(users).values({
          email: invitedEmail, name: profile.firstName || invitedEmail.split("@")[0],
          tenantId: home.id, role, emailVerified: true, provisionedBy: "clerk",
        }).returning();
        if (!await linkNewCollaborationRecipient(tx, created, clerkToken, profile)) {
          throw new LinkRace(); // Roll back this new workspace before resolving the winning identity.
        }
        user = created;
      }
    }
    const sourceAccess = await decideTenantSessionAccess(tx, user, { actingTenantId: seat.tenant_id, lock: true });
    if (!sourceAccess.allowed) return { ok: false, status: sourceAccess.status, error: sourceAccess.code };
    const homeAccess = await decideTenantSessionAccess(tx, user, { lock: true });
    if (!homeAccess.allowed) return { ok: false, status: homeAccess.status, error: homeAccess.code };
    const consumed = targets.filter(row => row.status !== "PENDING");
    for (const row of consumed) if (!await acceptedFor(tx, row, user.id)) return review;
    return { ok: true, user, role, learnerId: seat.learner_id, invitedEmail, alreadyAccepted: consumed.length === targets.length };
  };
  try {
    return await db.transaction(attempt);
  } catch (err) {
    if (!(err instanceof LinkRace)) throw err;
    return db.transaction(attempt);
  }
}

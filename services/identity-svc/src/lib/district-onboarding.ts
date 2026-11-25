import { staffInviteUrl } from "./staff-invite-url.js";
/**
 * Shared district-onboarding primitives.
 *
 * Extracted from the `POST /api/admin/create-district` route so the new
 * pilot-provisioning orchestration (`POST /api/admin/pilots`) reuses the exact
 * same tenant-creation, hashed-invite, audit, and comms-delivery logic — no
 * copy-paste drift. The original route is a thin caller of these helpers.
 *
 * Onboarding never creates or returns a temporary password: the first admin
 * always arrives via the hashed single-use invite + accept-invite flow.
 */
import crypto from "crypto";
import { internalServiceToken } from "@aivo/security";
import { tenants, districtAdminInvites, adminAuditLog, appendAudit } from "@aivo/db";
import { eq, and, isNull, gt } from "drizzle-orm";
import { recordDistrictInviteCreated } from "./district-onboarding-observability.js";

export const INVITE_TTL_HOURS = 72;
const COMMS_SVC_URL = process.env.COMMS_SVC_URL || "http://localhost:3003";

export function hashInviteToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

/** Actor (platform admin) attribution stamped on audit rows. */
export interface OnboardingActor {
  sub: string;
  email?: string | null;
  role?: string | null;
}

/** Raised when the invite is persisted but comms delivery fails, carrying the
 *  partial result so the caller can surface a "resend the invite" 502. */
export class DistrictInviteDeliveryError extends Error {
  constructor(
    public readonly tenant: { id: string; name: string; type: string },
    public readonly invite: { id: string; email: string; expiresAt: Date },
  ) {
    super("District invite email delivery failed");
    this.name = "DistrictInviteDeliveryError";
  }
}

async function sendDistrictAdminInvite(input: {
  to: string;
  name: string;
  districtName: string;
  inviteUrl: string;
}): Promise<{ inviteUrl?: string }> {
  // Shared internal secret — accepts INTERNAL_SERVICE_TOKEN or INTERNAL_SERVICE_KEY
  // so a single configured name works for both the comms invite and billing paths.
  const internalKey = internalServiceToken();
  const response = await fetch(`${COMMS_SVC_URL}/api/comms/internal/district-admin-invite`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-internal-key": internalKey },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(5000),
  });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(
      typeof payload.error === "string" ? payload.error : "Failed to send district admin invite",
    );
  }
  if (payload.status === "dev_mode") {
    if (process.env.NODE_ENV !== "production" && typeof payload.inviteUrl === "string") {
      return { inviteUrl: payload.inviteUrl };
    }
    throw new Error("District invite email service is not configured");
  }
  return {};
}

/**
 * Deliver the guardian onboarding invite (school/NGO provisioned a child and
 * attached the guardian's email). Reuses the durable comms `parent-invite`
 * template. Fail-soft: a delivery error is reported to the caller but never
 * thrown — the invite row is already persisted so an admin can resend, and a
 * bounced email must not roll back a successfully provisioned learner.
 */
async function sendParentOnboardingInvite(input: {
  to: string;
  name: string;
  districtName: string;
  schoolName?: string | null;
  inviteUrl: string;
}): Promise<{ ok: boolean; devInviteUrl?: string }> {
  // Shared internal secret — accepts INTERNAL_SERVICE_TOKEN or INTERNAL_SERVICE_KEY
  // so a single configured name works for both the comms invite and billing paths.
  const internalKey = internalServiceToken();
  try {
    const response = await fetch(`${COMMS_SVC_URL}/api/comms/internal/parent-invite`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": internalKey },
      body: JSON.stringify({
        to: input.to,
        name: input.name,
        districtName: input.districtName,
        schoolName: input.schoolName ?? "",
        inviteUrl: input.inviteUrl,
      }),
      signal: AbortSignal.timeout(5000),
    });
    const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) return { ok: false };
    if (payload.status === "dev_mode" && typeof payload.inviteUrl === "string") {
      return { ok: true, devInviteUrl: payload.inviteUrl };
    }
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

/**
 * Deliver a teacher invite (school/NGO attached a teacher to a provisioned
 * learner) via the durable comms `teacher-invite` template. Fail-soft — see
 * sendParentOnboardingInvite. The acceptance is handled by family-svc's
 * collaboration accept-invite flow keyed on the learner_teachers token hash.
 */
export async function sendTeacherProvisionInvite(input: {
  to: string;
  name: string;
  schoolName?: string | null;
  inviteUrl: string;
}): Promise<boolean> {
  // Shared internal secret — accepts INTERNAL_SERVICE_TOKEN or INTERNAL_SERVICE_KEY
  // so a single configured name works for both the comms invite and billing paths.
  const internalKey = internalServiceToken();
  try {
    const response = await fetch(`${COMMS_SVC_URL}/api/comms/internal/teacher-invite`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": internalKey },
      body: JSON.stringify({
        to: input.to,
        name: input.name,
        schoolName: input.schoolName ?? "",
        inviteUrl: input.inviteUrl,
      }),
      signal: AbortSignal.timeout(5000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Issue a single-use guardian onboarding invite bound to a freshly provisioned
 * learner. On accept the guardian account is created/activated and routed into
 * the parent assessment + learner baseline for THIS child (the `learnerId` is
 * carried on the invite envelope). The invite row persists even if email
 * delivery fails so it can be resent. Returns the raw token only in non-prod so
 * a wizard can surface a copyable link when email is unconfigured.
 */
export async function inviteGuardianForLearner(
  db: any,
  args: {
    tenant: { id: string; name: string };
    learnerId: string;
    learnerName: string;
    guardianEmail: string;
    guardianName: string;
    schoolId?: string | null;
    schoolName?: string | null;
    actor: OnboardingActor;
    clientIp: string | null;
    userAgent: string | null;
  },
): Promise<{
  invite: { id: string; email: string; expiresAt: Date };
  emailSent: boolean;
  inviteUrl?: string;
}> {
  const email = args.guardianEmail.trim().toLowerCase();
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 60 * 60 * 1000);

  const [invite] = await db
    .insert(districtAdminInvites)
    .values({
      tenantId: args.tenant.id,
      email,
      name: args.guardianName,
      role: "PARENT",
      schoolId: args.schoolId ?? null,
      learnerId: args.learnerId,
      invitedBy: args.actor.sub,
      tokenHash: hashInviteToken(rawToken),
      expiresAt,
    })
    .returning();

  await appendAudit(db, "admin_audit_log", adminAuditLog, {
    tenantId: args.tenant.id,
    action: "guardian.invited",
    actorId: args.actor.sub,
    actorEmail: args.actor.email ?? null,
    actorRole: args.actor.role ?? null,
    onBehalfOfId: null,
    resourceType: "district_admin_invite",
    resourceId: invite.id,
    details: { email, learnerId: args.learnerId, learnerName: args.learnerName },
    ipAddress: args.clientIp,
    userAgent: args.userAgent,
  });
  recordDistrictInviteCreated({ inviteId: invite.id, tenantId: args.tenant.id, source: "district" });

  const inviteUrl = `${process.env.WEB_BASE_URL || "https://app.aivolearning.com"}/accept-invite?token=${rawToken}`;
  const delivery = await sendParentOnboardingInvite({
    to: email,
    name: args.guardianName,
    districtName: args.tenant.name,
    schoolName: args.schoolName,
    inviteUrl,
  });

  return {
    invite: { id: invite.id, email, expiresAt },
    emailSent: delivery.ok,
    inviteUrl: process.env.NODE_ENV !== "production" ? inviteUrl : undefined,
  };
}

/**
 * Guard: refuse onboarding when the email already owns an account or has a
 * still-open invite. Returns a typed conflict (with a stable `code` + `field`
 * the BFF can forward to the wizard for field-level error UX) instead of
 * throwing so the caller maps it to a 409.
 *
 * Codes (stable contract for the platform-admin wizard):
 *   - "email_in_use"    — `users.email` already exists. Pilot admins must be
 *                          new accounts; reuse needs a different email.
 *   - "invite_pending"  — an open `district_admin_invites` row is live for
 *                          this email; accept or revoke it before retrying.
 */
export type FirstAdminUnavailableCode = "email_in_use" | "invite_pending";
export async function ensureFirstAdminAvailable(
  db: any,
  email: string,
): Promise<
  | { ok: true }
  | { ok: false; error: string; code: FirstAdminUnavailableCode; field: "adminEmail" }
> {
  const { users } = await import("@aivo/db");
  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (existing.length > 0) {
    return {
      ok: false,
      code: "email_in_use",
      field: "adminEmail",
      error:
        "This email already belongs to an existing account. Pilot admins must be a new email — use a different address for the district's first admin.",
    };
  }
  const [openInvite] = await db
    .select({ id: districtAdminInvites.id })
    .from(districtAdminInvites)
    .where(
      and(
        eq(districtAdminInvites.email, email),
        isNull(districtAdminInvites.acceptedAt),
        isNull(districtAdminInvites.revokedAt),
        gt(districtAdminInvites.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (openInvite) {
    return {
      ok: false,
      code: "invite_pending",
      field: "adminEmail",
      error:
        "There's already a pending invite for this email. Accept or revoke the existing invite before retrying.",
    };
  }
  return { ok: true };
}

/**
 * Insert the bare `B2B_DISTRICT` tenant — WITHOUT writing the `district.created`
 * audit. `extraSettings` is merged into the default `{ plan, setupComplete:false }`
 * so the pilot flow can stamp pilot metadata (seat cap, expiry) on the tenant.
 *
 * Audit emission is split out (`recordDistrictCreated`) so the pilot flow can
 * provision billing entitlement BEFORE any audit row references the tenant —
 * `admin_audit_log.tenant_id` FKs `tenants.id`, so a compensating delete of a
 * bare (un-audited) tenant succeeds, but a delete after the audit would not.
 */
/** B2B sponsor-org tenant types that share the district seat/entitlement model. */
export type SponsorTenantType = "B2B_DISTRICT" | "B2B_NONPROFIT" | "B2B_FOUNDATION";

export async function insertDistrictTenant(
  db: any,
  args: { districtName: string; extraSettings?: Record<string, unknown>; tenantType?: SponsorTenantType },
): Promise<{ id: string; name: string; type: string; createdAt: Date }> {
  const [tenant] = await db
    .insert(tenants)
    .values({
      name: args.districtName,
      type: args.tenantType ?? "B2B_DISTRICT",
      settings: { plan: "enterprise", setupComplete: false, ...(args.extraSettings ?? {}) },
    })
    .returning();
  return tenant;
}

/** Write the `district.created` audit for an already-inserted tenant. */
export async function recordDistrictCreated(
  db: any,
  args: {
    tenant: { id: string; name: string };
    actor: OnboardingActor;
    clientIp: string | null;
    userAgent: string | null;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  await appendAudit(db, "admin_audit_log", adminAuditLog, {
    tenantId: args.tenant.id,
    action: "district.created",
    actorId: args.actor.sub,
    actorEmail: args.actor.email ?? null,
    actorRole: args.actor.role ?? null,
    onBehalfOfId: null,
    resourceType: "tenant",
    resourceId: args.tenant.id,
    details: { districtName: args.tenant.name, ...(args.details ?? {}) },
    ipAddress: args.clientIp,
    userAgent: args.userAgent,
  });
}

/**
 * Convenience: insert the tenant and write its `district.created` audit (the
 * non-pilot create-district path, where no billing step sits between the two).
 */
export async function createDistrictTenant(
  db: any,
  args: {
    districtName: string;
    actor: OnboardingActor;
    clientIp: string | null;
    userAgent: string | null;
    extraSettings?: Record<string, unknown>;
  },
): Promise<{ id: string; name: string; type: string; createdAt: Date }> {
  const tenant = await insertDistrictTenant(db, {
    districtName: args.districtName,
    extraSettings: args.extraSettings,
  });
  await recordDistrictCreated(db, {
    tenant,
    actor: args.actor,
    clientIp: args.clientIp,
    userAgent: args.userAgent,
  });
  return tenant;
}

/**
 * Create the hashed first-admin invite, write `district_admin.invited`, record
 * the observability metric, and deliver the email. On delivery failure the
 * invite row is already persisted (so an operator can resend), and a
 * `DistrictInviteDeliveryError` is thrown carrying the partial result.
 */
export async function inviteFirstDistrictAdmin(
  db: any,
  args: {
    tenant: { id: string; name: string; type: string };
    adminName: string;
    adminEmail: string;
    actor: OnboardingActor;
    clientIp: string | null;
    userAgent: string | null;
    /** First-admin role to mint on accept (default DISTRICT_ADMIN). */
    adminRole?: string;
  },
): Promise<{
  invite: { id: string; email: string; expiresAt: Date };
  delivery: { inviteUrl?: string };
}> {
  const email = args.adminEmail.trim().toLowerCase();
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 60 * 60 * 1000);

  const [invite] = await db
    .insert(districtAdminInvites)
    .values({
      tenantId: args.tenant.id,
      email,
      name: args.adminName,
      role: args.adminRole ?? "DISTRICT_ADMIN",
      invitedBy: args.actor.sub,
      tokenHash: hashInviteToken(rawToken),
      expiresAt,
    })
    .returning();

  await appendAudit(db, "admin_audit_log", adminAuditLog, {
    tenantId: args.tenant.id,
    action: "district_admin.invited",
    actorId: args.actor.sub,
    actorEmail: args.actor.email ?? null,
    actorRole: args.actor.role ?? null,
    onBehalfOfId: null,
    resourceType: "district_admin_invite",
    resourceId: invite.id,
    details: { districtName: args.tenant.name, email },
    ipAddress: args.clientIp,
    userAgent: args.userAgent,
  });
  recordDistrictInviteCreated({
    inviteId: invite.id,
    tenantId: args.tenant.id,
    source: "platform",
  });

  const inviteUrl = staffInviteUrl(args.adminRole ?? "DISTRICT_ADMIN", rawToken);
  let delivery: { inviteUrl?: string };
  try {
    delivery = await sendDistrictAdminInvite({
      to: email,
      name: args.adminName,
      districtName: args.tenant.name,
      inviteUrl,
    });
  } catch {
    throw new DistrictInviteDeliveryError(args.tenant, { id: invite.id, email, expiresAt });
  }

  return { invite: { id: invite.id, email, expiresAt }, delivery };
}

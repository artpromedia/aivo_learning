/**
 * Clerk → AIVO account resolution (ADR 0022, Phase 4).
 *
 * Exact trust hierarchy — evaluated strictly in this order:
 *   1. Existing identity_links row (provider='clerk', verified issuer, subject).
 *   2. Explicit pre-migration link: clerk_migration_ledger row, or the Clerk
 *      user's externalId carrying an AIVO UUID (set only by our migration CLI
 *      through the Backend API).
 *   3. A valid, unexpired, unrevoked AIVO invitation whose target email is
 *      verified on the Clerk account (creates the invited user).
 *   4. A UNIQUE verified-email match — PARENT only (the explicitly permitted
 *      non-privileged migration path). Staff/admin roles are never auto-linked
 *      by email; they arrive via ledger pre-links, invitations, SSO, or SCIM.
 *   5. A UNIQUE verified-phone match — PARENT only, and only when AIVO
 *      previously stored that verified number in user_contact_methods.
 *   6. New public PARENT bootstrap (CLERK_PARENT_SIGNUP_ENABLED only).
 *
 * Collisions return a generic 409 identity-review result and write an audit
 * event. Unverified identifiers never resolve anything. Race safety comes
 * from the (provider, issuer, external_id) unique index + transactions: a
 * concurrent first exchange loses the insert and adopts the winner's link.
 */
import {
  users,
  tenants,
  identityLinks,
  userContactMethods,
  clerkMigrationLedger,
  districtAdminInvites,
  auditEvents,
  appendAudit,
} from "@aivo/db";
import { eq, and, sql, isNull, inArray } from "drizzle-orm";
import { isPlatformRole } from "@aivo/security";
import type { VerifiedClerkToken } from "../lib/clerk/verify.js";
import { authEntryV2 } from "../lib/auth-entry.js";
import { clerkConfig } from "../lib/clerk/config.js";
import {
  fetchClerkUserProfile,
  isClerkKeyRejection,
  type ClerkUserProfile,
} from "../lib/clerk/client.js";
import {
  recordIdentityLinkCreated,
  recordIdentityCollision,
  recordBootstrapParent,
  recordInvitationAcceptance,
  recordAuditAppendFailure,
  recordClerkApiUnavailable,
  type ExchangeResolution,
  type ExchangeFailureReason,
} from "../lib/clerk-observability.js";
import { supportRefFromRequestId } from "../lib/support-ref.js";
import { recordDistrictInviteAccepted } from "../lib/district-onboarding-observability.js";

/** Roles an invitation may grant (mirrors /api/auth/accept-invite). */
const INVITE_ACCEPT_ROLES = [
  "DISTRICT_ADMIN",
  "SCHOOL_ADMIN",
  "TEACHER",
  "PARENT",
  "THERAPIST",
  "CAREGIVER",
  "SPED_LEAD",
  "NONPROFIT_ADMIN",
  "FOUNDATION_ADMIN",
  "COMMUNITY_FACILITATOR",
] as const;

/**
 * The only role the unique verified email/phone migration path may link.
 * Everything else — platform, district, school, sponsor, teacher, therapist,
 * caregiver — requires an invitation, SSO, SCIM, or a ledger pre-link.
 */
const IDENTIFIER_MATCH_ROLES = new Set(["PARENT"]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type UserRow = typeof users.$inferSelect;

export type ClerkResolutionOutcome =
  | { ok: true; user: UserRow; resolution: ExchangeResolution; requiredActions?: ["set_migrated_password"] }
  | { ok: false; status: number; error: string; reason: ExchangeFailureReason };

/** Injectable Clerk Backend API surface (tests stub this; prod uses the real client). */
export interface ClerkResolutionDeps {
  fetchProfile: (clerkUserId: string) => Promise<ClerkUserProfile>;
}

const REVIEW_409 = {
  ok: false as const,
  status: 409,
  // Deliberately generic: never discloses whether/which account exists.
  error: "identity_review",
  reason: "identity_review" as ExchangeFailureReason,
};

/**
 * Wrong-surface resolution (red-team round 3, gap B): the caller has PROVEN
 * control of a verified identifier through Clerk, and that identifier
 * belongs to exactly ONE AIVO account — a PLATFORM-PLANE one. This is not a
 * collision to review and never an account to link: the operator simply
 * used the wrong door. The route attaches the control-plane URL (`next`);
 * disclosure is to the verified holder only (§17 carve-out). No
 * identity_links row, no ledger write, no token — ever.
 */
const PLATFORM_SURFACE_403 = {
  ok: false as const,
  status: 403,
  error: "platform_surface_required",
  reason: "platform_surface_required" as ExchangeFailureReason,
};

/** Audit the wrong-surface refusal — same resilience posture as auditCollision. */
async function auditWrongSurface(
  db: any,
  kind: "email" | "phone",
  token: VerifiedClerkToken,
  req?: { headers: Record<string, unknown>; ip?: string },
): Promise<void> {
  await appendAudit(db, "audit_events", auditEvents, {
    tenantId: null,
    userId: null,
    eventType: "PLATFORM_SURFACE_REFUSED",
    resourceType: "identity_link",
    resourceId: token.subject,
    // No raw identifiers — the Clerk subject + kind is enough for review.
    details: { kind, issuer: token.issuer },
    ...auditContext(req),
  }).catch((e: unknown) => recordAuditAppendFailure("wrong_surface", e));
}

function auditContext(req?: { headers: Record<string, unknown>; ip?: string }) {
  if (!req) return { ipAddress: null, userAgent: null };
  return {
    ipAddress:
      String(req.headers["x-forwarded-for"] ?? "")
        .split(",")[0]
        ?.trim() ||
      req.ip ||
      null,
    userAgent: (req.headers["user-agent"] as string) || null,
  };
}

async function auditCollision(
  db: any,
  kind: "email" | "phone" | "link" | "invitation",
  token: VerifiedClerkToken,
  req?: { headers: Record<string, unknown>; ip?: string },
): Promise<void> {
  recordIdentityCollision(kind);
  // The 409 the caller is about to send MUST stand even when the audit chain
  // is unhappy: with migration OFF, EVERY known adult's sign-in traverses
  // this — an uncaught audit throw here converted the contract's typed 409
  // into the incident's opaque 500. The failure is loud (counter + error
  // log), never user-facing.
  await appendAudit(db, "audit_events", auditEvents, {
    tenantId: null,
    userId: null,
    eventType: "CLERK_IDENTITY_COLLISION",
    resourceType: "identity_link",
    resourceId: token.subject,
    // No raw identifiers — the Clerk subject + kind is enough for review.
    details: { kind, issuer: token.issuer },
    ...auditContext(req),
  }).catch((e: unknown) => recordAuditAppendFailure("collision", e));
}

async function loadUser(db: any, userId: string): Promise<UserRow | null> {
  const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  return u ?? null;
}

/**
 * Create the clerk identity link, tolerating a concurrent winner. Returns the
 * link's user id (ours or the winner's) — or null when the winner bound the
 * same subject to a DIFFERENT user (caller treats as collision).
 */
async function createLinkIdempotent(
  db: any,
  input: {
    userId: string;
    tenantId: string | null;
    token: VerifiedClerkToken;
    email: string | null;
    displayName: string | null;
    source: "login" | "signup" | "migration" | "invitation";
  },
): Promise<{ userId: string; created: boolean } | null> {
  const inserted = await db
    .insert(identityLinks)
    .values({
      userId: input.userId,
      tenantId: input.tenantId,
      provider: "clerk",
      issuer: input.token.issuer,
      externalId: input.token.subject,
      email: input.email,
      emailVerified: input.email != null,
      displayName: input.displayName,
      status: "active",
      migrationSource: input.source,
      lastUsedAt: new Date(),
      metadata: {},
    })
    .onConflictDoNothing()
    .returning({ id: identityLinks.id, userId: identityLinks.userId });
  if (inserted.length > 0) {
    recordIdentityLinkCreated({ source: input.source, aivoUserId: input.userId });
    return { userId: input.userId, created: true };
  }
  // Lost the race (or the user already holds a clerk link). Adopt the
  // existing row only when it points at the same user we resolved.
  const [existing] = await db
    .select()
    .from(identityLinks)
    .where(
      and(
        eq(identityLinks.provider, "clerk"),
        eq(identityLinks.issuer, input.token.issuer),
        eq(identityLinks.externalId, input.token.subject),
      ),
    )
    .limit(1);
  if (existing && existing.status === "active") {
    return { userId: existing.userId, created: false };
  }
  return null;
}

/** Link a newly provisioned collaboration recipient inside the invitation transaction. */
export async function linkNewCollaborationRecipient(
  tx: any,
  recipient: UserRow,
  token: VerifiedClerkToken,
  profile: ClerkUserProfile,
): Promise<boolean> {
  const email = recipient.email?.trim().toLowerCase();
  if (!email || !recipient.emailVerified || recipient.provisionedBy !== "clerk" || recipient.deactivatedAt ||
      !recipient.tenantId || !["PARENT", "CAREGIVER", "TEACHER", "THERAPIST"].includes(recipient.role) ||
      profile.clerkUserId !== token.subject ||
      !profile.verifiedEmails.some((address) => address.trim().toLowerCase() === email)) return false;

  const link = await createLinkIdempotent(tx, {
    userId: recipient.id,
    tenantId: recipient.tenantId,
    token,
    email,
    displayName: recipient.name,
    source: "invitation",
  });
  // A concurrent winner must be resolved again against the locked invitation.
  if (!link?.created) return false;

  await appendAudit(tx, "audit_events", auditEvents, {
    tenantId: recipient.tenantId,
    userId: recipient.id,
    eventType: "REGISTER",
    resourceType: "user",
    resourceId: recipient.id,
    details: { role: recipient.role, source: "clerk_collaboration_invitation", tenantType: "B2C_FAMILY" },
  });
  return true;
}

/**
 * O-1 (2026-12-11): the migration ledger's pre-link for a Clerk subject, as a
 * collaboration invitation may honour it. Stricter than sign-in's Gate 2: the
 * subject must have exactly one ledger row, from the same issuer (or none
 * recorded), in an importer-completed state, for an active, email-verified
 * account. `absent`: no row, so the ordinary no-link rules apply. `ineligible`:
 * a row exists that this path will not honour, so the caller sends review.
 */
export const COLLABORATION_PRELINK_STATUSES = ["created", "linked"] as const;

export type MigratedCollaborationRecipient =
  | { kind: "absent" }
  | { kind: "ineligible" }
  | { kind: "eligible"; user: UserRow };

export async function migratedCollaborationRecipientOf(
  tx: any,
  token: VerifiedClerkToken,
): Promise<MigratedCollaborationRecipient> {
  const rows = await tx
    .select()
    .from(clerkMigrationLedger)
    .where(eq(clerkMigrationLedger.clerkUserId, token.subject))
    .limit(2)
    .for("share");
  if (rows.length === 0) return { kind: "absent" };
  const [row] = rows;
  if (rows.length !== 1 || !row) return { kind: "ineligible" };
  if (row.issuer && row.issuer !== token.issuer) return { kind: "ineligible" };
  if (!(COLLABORATION_PRELINK_STATUSES as readonly string[]).includes(row.status)) return { kind: "ineligible" };
  const [user] = await tx.select().from(users).where(eq(users.id, row.userId)).limit(1).for("update");
  if (!user || user.deactivatedAt || !user.emailVerified || !user.email || !user.tenantId) return { kind: "ineligible" };
  return { kind: "eligible", user };
}

/**
 * Link a migrated account to its Clerk subject inside the invitation
 * transaction, through the same idempotent insert sign-in uses. `race`: a
 * concurrent sign-in linked this subject first (the caller retries and reads
 * the link). `conflict`: the subject or the account is bound elsewhere.
 */
export async function linkMigratedCollaborationRecipient(
  tx: any,
  recipient: UserRow,
  token: VerifiedClerkToken,
): Promise<"linked" | "race" | "conflict"> {
  const email = recipient.email?.trim().toLowerCase() ?? null;
  const link = await createLinkIdempotent(tx, {
    userId: recipient.id,
    tenantId: recipient.tenantId,
    token,
    email,
    displayName: recipient.name,
    source: "migration",
  });
  if (!link) return "conflict";
  if (!link.created) return link.userId === recipient.id ? "race" : "conflict";
  await appendAudit(tx, "audit_events", auditEvents, {
    tenantId: recipient.tenantId,
    userId: recipient.id,
    eventType: "CLERK_IDENTITY_LINKED",
    resourceType: "identity_link",
    resourceId: token.subject,
    details: { source: "clerk_collaboration_invitation", via: "migration_ledger", issuer: token.issuer },
  });
  return "linked";
}

/** Upsert the verified contact-method projection for an adult. */
export async function syncContactMethods(
  db: any,
  userId: string,
  profile: ClerkUserProfile,
): Promise<void> {
  const rows: Array<{
    type: "email" | "phone";
    value: string;
    isPrimary: boolean;
  }> = [
    ...profile.verifiedEmails.map((e) => ({
      type: "email" as const,
      value: e,
      isPrimary: e === profile.primaryEmail,
    })),
    ...(authEntryV2() ? [] : profile.verifiedPhones).map((p) => ({
      type: "phone" as const,
      value: p,
      isPrimary: p === profile.primaryPhone,
    })),
  ];
  for (const row of rows) {
    await db
      .insert(userContactMethods)
      .values({
        userId,
        type: row.type,
        valueNormalized: row.value,
        verifiedAt: new Date(),
        isPrimary: row.isPrimary,
        clerkIdentifierId: profile.identifierIds[row.value] ?? null,
        source: "clerk",
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [
          userContactMethods.userId,
          userContactMethods.type,
          userContactMethods.valueNormalized,
        ],
        set: {
          verifiedAt: new Date(),
          isPrimary: row.isPrimary,
          clerkIdentifierId: profile.identifierIds[row.value] ?? null,
          source: "clerk",
          updatedAt: new Date(),
        },
      });
  }
}

/**
 * Sync the adult profile projection from Clerk (email/name/avatar/verified).
 * Never touches role, tenant, permissions, learner, consent, or subscription
 * data, and never clears an existing email when Clerk has none.
 */
export async function syncUserProjection(
  db: any,
  userId: string,
  profile: ClerkUserProfile,
): Promise<void> {
  const set: Record<string, unknown> = { updatedAt: new Date() };
  if (profile.primaryEmail) {
    set.email = profile.primaryEmail;
    set.emailVerified = true;
  }
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ").trim();
  if (name) set.name = name;
  if (profile.imageUrl) set.avatarUrl = profile.imageUrl;
  await db.update(users).set(set).where(eq(users.id, userId));
  await syncContactMethods(db, userId, profile);
}

function displayNameFromProfile(profile: ClerkUserProfile): string {
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ").trim();
  if (name) return name;
  if (profile.primaryEmail) return profile.primaryEmail.split("@")[0] ?? "Parent";
  return "Parent";
}

/** Distinct AIVO users holding any of the given verified emails. */
async function usersByVerifiedEmails(db: any, emails: string[]): Promise<UserRow[]> {
  if (emails.length === 0) return [];
  const byColumn: UserRow[] = await db
    .select()
    .from(users)
    .where(and(sql`lower(${users.email}) IN ${emails}`, authEntryV2() ? undefined : isNull(users.deactivatedAt)));
  const contactRows = await db
    .select({ userId: userContactMethods.userId })
    .from(userContactMethods)
    .where(
      and(
        eq(userContactMethods.type, "email"),
        inArray(userContactMethods.valueNormalized, emails),
        sql`${userContactMethods.verifiedAt} IS NOT NULL`,
      ),
    );
  const ids = new Set(byColumn.map((u) => u.id));
  const extraIds = contactRows.map((r: { userId: string }) => r.userId).filter((id: string) => !ids.has(id));
  const extra: UserRow[] =
    extraIds.length > 0
      ? await db
          .select()
          .from(users)
          .where(and(inArray(users.id, extraIds), authEntryV2() ? undefined : isNull(users.deactivatedAt)))
      : [];
  return [...byColumn, ...extra];
}

async function usersByVerifiedPhones(db: any, phones: string[]): Promise<UserRow[]> {
  if (phones.length === 0) return [];
  const contactRows = await db
    .select({ userId: userContactMethods.userId })
    .from(userContactMethods)
    .where(
      and(
        eq(userContactMethods.type, "phone"),
        inArray(userContactMethods.valueNormalized, phones),
        sql`${userContactMethods.verifiedAt} IS NOT NULL`,
      ),
    );
  const ids = [...new Set(contactRows.map((r: { userId: string }) => r.userId))] as string[];
  if (ids.length === 0) return [];
  return db
    .select()
    .from(users)
    .where(and(inArray(users.id, ids), isNull(users.deactivatedAt)));
}

/**
 * Resolve (or create) the AIVO user for a verified Clerk token. Pure with
 * respect to authorization: every role/tenant decision is read from the AIVO
 * database; nothing client-supplied reaches this function beyond the verified
 * token itself.
 */
export async function resolveClerkIdentity(
  db: any,
  token: VerifiedClerkToken,
  req?: { headers: Record<string, unknown>; ip?: string; id?: unknown },
  deps: ClerkResolutionDeps = { fetchProfile: fetchClerkUserProfile },
  intent: "sign_in" | "family_signup" = "sign_in",
): Promise<ClerkResolutionOutcome> {
  // 1. Existing link.
  const [link] = await db
    .select()
    .from(identityLinks)
    .where(
      and(
        eq(identityLinks.provider, "clerk"),
        eq(identityLinks.issuer, token.issuer),
        eq(identityLinks.externalId, token.subject),
      ),
    )
    .limit(1);
  if (link) {
    if (link.status !== "active") {
      // A link the deactivation reconciler parked ("suspended") must refuse
      // with the SAME envelope the route emits for users.deactivatedAt;
      // otherwise the learner-facing card depends on whether housekeeping
      // ran before the sign-in (WS-6 J13 saw account_unavailable instead).
      const parked = await loadUser(db, link.userId);
      if (parked?.deactivatedAt) {
        return {
          ok: false,
          status: 403,
          error: "account_deactivated",
          reason: "account_deactivated",
        };
      }
      return {
        ok: false,
        status: 403,
        error: "account_unavailable",
        reason: "account_deactivated",
      };
    }
    const user = await loadUser(db, link.userId);
    if (!user) {
      return { ok: false, status: 403, error: "account_unavailable", reason: "internal_error" };
    }
    // Fire-and-forget freshness marker; never blocks the hot path.
    void db
      .update(identityLinks)
      .set({ lastUsedAt: new Date(), updatedAt: new Date() })
      .where(eq(identityLinks.id, link.id))
      .catch(() => {});
    if (authEntryV2() && link.metadata?.passwordSetupRequired === true) {
      // Only migrated adults marked by the importer incur the provider read.
      // A client success screen is not proof that a password now exists.
      const profile = await deps.fetchProfile(token.subject);
      if (profile.passwordEnabled !== true) {
        return { ok: true, user, resolution: "linked", requiredActions: ["set_migrated_password"] };
      }
      await db.update(identityLinks)
        .set({ metadata: sql`coalesce(${identityLinks.metadata}, '{}'::jsonb) - 'passwordSetupRequired'` })
        .where(eq(identityLinks.id, link.id));
    }
    return { ok: true, user, resolution: "linked" };
  }

  // 2. Migration-ledger pre-link (row, or Clerk externalId = AIVO UUID).
  const [ledger] = await db
    .select()
    .from(clerkMigrationLedger)
    .where(eq(clerkMigrationLedger.clerkUserId, token.subject))
    .limit(1);
  if (ledger && (!ledger.issuer || ledger.issuer === token.issuer)) {
    const user = await loadUser(db, ledger.userId);
    if (user) {
      const adopted = await createLinkIdempotent(db, {
        userId: user.id,
        tenantId: user.tenantId,
        token,
        email: user.email ? user.email.toLowerCase() : null,
        displayName: user.name,
        source: "migration",
      });
      if (!adopted) {
        await auditCollision(db, "link", token, req);
        return REVIEW_409;
      }
      const resolved = adopted.userId === user.id ? user : await loadUser(db, adopted.userId);
      if (!resolved) {
        return { ok: false, status: 403, error: "account_unavailable", reason: "internal_error" };
      }
      return { ok: true, user: resolved, resolution: "ledger" };
    }
  }

  // Paths 3–6 need the Clerk-side verified identifier set.
  let profile: ClerkUserProfile;
  try {
    profile = await deps.fetchProfile(token.subject);
  } catch (e) {
    // Clerk refused the SECRET KEY itself (revoked / foreign instance): a
    // deterministic operator fault, not an outage that heals between
    // retries. Rethrow so the route's fault rails classify it
    // clerk_key_invalid, mark the envelope deterministic (the client shows
    // the X.fault card with the support ref instead of auto-retrying), and
    // page on first occurrence. Production verifies tokens networkless, so
    // this throw is the FIRST time a dead key is exercised — sign-in screens
    // keep working while every unlinked adult's exchange dies here.
    if (isClerkKeyRejection(e)) throw e;
    // Genuinely transient (network, Clerk 5xx/429, edge 403): keep the typed
    // 502 the bridge/client contract retries — but name the cause in the log
    // instead of swallowing it (the catch used to be silent).
    const requestId = req && req.id !== undefined ? String(req.id) : null;
    recordClerkApiUnavailable({
      err: e,
      requestId,
      ref: requestId ? supportRefFromRequestId(requestId) : null,
    });
    return {
      ok: false,
      status: 502,
      error: "identity_temporarily_unavailable",
      reason: "clerk_api_error",
    };
  }

  // 2b. Migration external id (set exclusively by our migration CLI).
  if (profile.externalId && UUID_RE.test(profile.externalId)) {
    const user = await loadUser(db, profile.externalId);
    if (user) {
      const adopted = await createLinkIdempotent(db, {
        userId: user.id,
        tenantId: user.tenantId,
        token,
        email: profile.primaryEmail,
        displayName: displayNameFromProfile(profile),
        source: "migration",
      });
      if (!adopted) {
        await auditCollision(db, "link", token, req);
        return REVIEW_409;
      }
      const resolved = adopted.userId === user.id ? user : await loadUser(db, adopted.userId);
      if (!resolved) {
        return { ok: false, status: 403, error: "account_unavailable", reason: "internal_error" };
      }
      await syncContactMethods(db, resolved.id, profile).catch(() => {});
      return { ok: true, user: resolved, resolution: "ledger" };
    }
  }

  const cfg = clerkConfig();
  const verifiedEmails = profile.verifiedEmails;

  // 3. Invitation addressed to a Clerk-verified email → create the invited user.
  if (!authEntryV2() && verifiedEmails.length > 0) {
    const invites = await db
      .select()
      .from(districtAdminInvites)
      .where(
        and(
          sql`lower(${districtAdminInvites.email}) IN ${verifiedEmails}`,
          isNull(districtAdminInvites.revokedAt),
          isNull(districtAdminInvites.acceptedAt),
          sql`${districtAdminInvites.expiresAt} > (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')`,
        ),
      );
    if (invites.length > 1) {
      await auditCollision(db, "invitation", token, req);
      recordInvitationAcceptance("invalid");
      return REVIEW_409;
    }
    if (invites.length === 1) {
      const invite = invites[0];
      const inviteEmail = String(invite.email).toLowerCase();
      const holders = await usersByVerifiedEmails(db, [inviteEmail]);
      if (!(INVITE_ACCEPT_ROLES as readonly string[]).includes(invite.role)) {
        await auditCollision(db, "invitation", token, req);
        recordInvitationAcceptance("invalid");
        return REVIEW_409;
      }
      if (holders.length === 0) {
        // New invited adult: create under the invitation's scope — the role,
        // tenant, school, learner scope are read-only from the invite row.
        const created = await db.transaction(async (tx: any) => {
          const claimed = await tx
            .update(districtAdminInvites)
            .set({ acceptedAt: new Date() })
            .where(
              and(eq(districtAdminInvites.id, invite.id), isNull(districtAdminInvites.acceptedAt)),
            )
            .returning({ id: districtAdminInvites.id });
          if (claimed.length === 0) return null; // concurrent acceptance
          const [user] = await tx
            .insert(users)
            .values({
              tenantId: invite.tenantId,
              email: inviteEmail,
              name: invite.name || displayNameFromProfile(profile),
              role: invite.role,
              emailVerified: true,
              schoolId: invite.schoolId ?? null,
              provisionedBy: "clerk",
            } as any)
            .returning();
          await tx
            .update(districtAdminInvites)
            .set({ acceptedUserId: user.id })
            .where(eq(districtAdminInvites.id, invite.id));
          return user as UserRow;
        });
        if (!created) {
          recordInvitationAcceptance("invalid");
          return REVIEW_409;
        }
        const adopted = await createLinkIdempotent(db, {
          userId: created.id,
          tenantId: created.tenantId,
          token,
          email: inviteEmail,
          displayName: created.name,
          source: "invitation",
        });
        if (!adopted) {
          await auditCollision(db, "link", token, req);
          return REVIEW_409;
        }
        await syncContactMethods(db, created.id, profile).catch(() => {});
        // The invited user EXISTS now — failing their sign-in over a lost
        // audit mirror line would strand the account it documents.
        await appendAudit(db, "audit_events", auditEvents, {
          tenantId: created.tenantId,
          userId: created.id,
          eventType: "CLERK_INVITE_ACCEPTED",
          resourceType: "invite",
          resourceId: invite.id,
          details: { role: invite.role, schoolId: invite.schoolId ?? null },
          ...auditContext(req),
        }).catch((e: unknown) => recordAuditAppendFailure("invite_accepted", e));
        recordInvitationAcceptance("accepted");
        recordDistrictInviteAccepted({
          inviteId: invite.id,
          tenantId: invite.tenantId,
          role: invite.role,
        });
        return { ok: true, user: created, resolution: "invitation" };
      }
      // The invited email already belongs to an AIVO user (e.g. pending
      // guardian). That activation carries scope changes, so it must go
      // through the explicit accept-invite flow — fall through to path 4.
    }
  }

  // 4. Unique verified-email match — PARENT only, migration flag required.
  if (!authEntryV2() && cfg.migrationEnabled && verifiedEmails.length > 0) {
    const holders = await usersByVerifiedEmails(db, verifiedEmails);
    const distinct = new Map(holders.map((u) => [u.id, u]));
    if (distinct.size > 1) {
      await auditCollision(db, "email", token, req);
      return REVIEW_409;
    }
    if (distinct.size === 1) {
      const user = [...distinct.values()][0]!;
      if (isPlatformRole(user.role)) {
        // Wrong surface, not a collision: the verified holder is a
        // control-plane operator. Name the door, link nothing (round 3, B).
        await auditWrongSurface(db, "email", token, req);
        return PLATFORM_SURFACE_403;
      }
      if (!IDENTIFIER_MATCH_ROLES.has(user.role)) {
        // Privileged/staff CUSTOMER account matched by email alone — never
        // auto-link; a human reviews (invitation/SSO/CLI are their lanes).
        await auditCollision(db, "email", token, req);
        return REVIEW_409;
      }
      const adopted = await createLinkIdempotent(db, {
        userId: user.id,
        tenantId: user.tenantId,
        token,
        email: profile.primaryEmail,
        displayName: displayNameFromProfile(profile),
        source: "login",
      });
      if (!adopted) {
        await auditCollision(db, "link", token, req);
        return REVIEW_409;
      }
      await syncContactMethods(db, user.id, profile).catch(() => {});
      return { ok: true, user, resolution: "email" };
    }
  }

  // 5. Unique verified-phone match — PARENT only, prior AIVO-verified number.
  if (!authEntryV2() && cfg.migrationEnabled && profile.verifiedPhones.length > 0) {
    const holders = await usersByVerifiedPhones(db, profile.verifiedPhones);
    const distinct = new Map(holders.map((u) => [u.id, u]));
    if (distinct.size > 1) {
      await auditCollision(db, "phone", token, req);
      return REVIEW_409;
    }
    if (distinct.size === 1) {
      const user = [...distinct.values()][0]!;
      if (isPlatformRole(user.role)) {
        await auditWrongSurface(db, "phone", token, req);
        return PLATFORM_SURFACE_403;
      }
      if (!IDENTIFIER_MATCH_ROLES.has(user.role)) {
        await auditCollision(db, "phone", token, req);
        return REVIEW_409;
      }
      const adopted = await createLinkIdempotent(db, {
        userId: user.id,
        tenantId: user.tenantId,
        token,
        email: profile.primaryEmail,
        displayName: displayNameFromProfile(profile),
        source: "login",
      });
      if (!adopted) {
        await auditCollision(db, "link", token, req);
        return REVIEW_409;
      }
      await syncContactMethods(db, user.id, profile).catch(() => {});
      return { ok: true, user, resolution: "phone" };
    }
  }

  // 6. Public PARENT bootstrap — for an identity AIVO has NEVER seen.
  //
  // Paths 4 and 5 are both gated on CLERK_MIGRATION_ENABLED. Production runs
  // that flag OFF with PARENT_SIGNUP ON (values-production.yaml: existing
  // adults keep the legacy door, new parents may sign up through Clerk), so
  // neither path runs there — and without this guard a KNOWN adult's first
  // Clerk sign-in fell straight through to the bootstrap below and inserted a
  // SECOND users row for an address AIVO already had. Nothing in the database
  // stops that: users.email carries only a NON-unique lower(email) index
  // (0183_normalize_user_emails). The adult was then "signed in" — 200,
  // resolution bootstrap — to an empty family holding none of their learners,
  // subscription, or district membership, and the duplicate had to be merged
  // by hand. /api/auth/register has refused a known address since day one
  // ("Email already registered"); this is the same rule for the Clerk door.
  //
  // So the migration flag gates AUTO-LINKING, never collision DETECTION: an
  // identifier AIVO already holds is a review (the generic 409, with the
  // audit row an operator needs), not a signup. Deliberately ahead of the
  // parentSignupEnabled check so a known adult gets the SAME answer in both
  // migration postures — with the flag on, paths 4/5 have already answered
  // for every holder, so this lookup only ever runs when it is load-bearing.
  // Account entry v2 skips paths 4/5 in both postures, so here it must run
  // with the flag on too: otherwise a known adult, a staff holder or a
  // platform operator falls through to "sign-ups are paused" with no
  // collision audit.
  if (!cfg.migrationEnabled || authEntryV2()) {
    const knownByEmail = await usersByVerifiedEmails(db, verifiedEmails);
    const knownByPhone =
      authEntryV2() || knownByEmail.length > 0 ? [] : await usersByVerifiedPhones(db, profile.verifiedPhones);
    if (knownByEmail.length > 0 || knownByPhone.length > 0) {
      // ...unless the account we just found is one WE created moments ago. A
      // concurrent first exchange for this same Clerk identity commits its
      // bootstrap between the link lookup at the top of this function and this
      // one, so the loser sees the winner's brand-new user and would call its
      // own signup a collision — a spurious identity_review, plus an audit row
      // implicating nobody, for a person who simply tapped twice. Path 1 found
      // no link, so a link for THIS subject existing now can only be that
      // winner: adopt it, exactly as the bootstrap race below does.
      const [winner] = await db
        .select()
        .from(identityLinks)
        .where(
          and(
            eq(identityLinks.provider, "clerk"),
            eq(identityLinks.issuer, token.issuer),
            eq(identityLinks.externalId, token.subject),
          ),
        )
        .limit(1);
      if (winner && winner.status === "active") {
        const adopted = await loadUser(db, winner.userId);
        if (adopted) return { ok: true, user: adopted, resolution: "linked" };
      }
      // Wrong-surface resolution holds in the flag-OFF posture too (round 3,
      // gap B): production runs migration disabled, so this is where a
      // platform operator's mistaken customer sign-in actually lands. A
      // UNIQUE verified-identifier holder with a platform-plane role gets
      // the typed door, never the generic review; any ambiguity (multiple
      // holders) stays the enumeration-safe 409.
      const known = knownByEmail.length > 0 ? knownByEmail : knownByPhone;
      const kind = knownByEmail.length > 0 ? ("email" as const) : ("phone" as const);
      const distinctKnown = new Map(known.map((u) => [u.id, u]));
      if (distinctKnown.size === 1) {
        const holder = [...distinctKnown.values()][0]!;
        if (isPlatformRole(holder.role)) {
          await auditWrongSurface(db, kind, token, req);
          return PLATFORM_SURFACE_403;
        }
      }
      await auditCollision(db, kind, token, req);
      return REVIEW_409;
    }
  }
  if (!cfg.parentSignupEnabled || (authEntryV2() && (intent !== "family_signup" || !profile.primaryEmail || !verifiedEmails.includes(profile.primaryEmail)))) {
    return { ok: false, status: 403, error: "signup_disabled", reason: "signup_disabled" };
  }
  const name = displayNameFromProfile(profile);
  const bootstrapped = await db.transaction(async (tx: any) => {
    if (authEntryV2()) {
      // Serialize mailbox provisioning across family signup and both invitation issuers.
      for (const email of [...new Set(verifiedEmails)].sort()) {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${email}, 51))`);
      }
      if ((await usersByVerifiedEmails(tx, verifiedEmails)).length) throw new BootstrapRace();
    }
    // Same B2C family provisioning semantics as /api/auth/register — the
    // canonical PARENT path. The role is fixed server-side; nothing the
    // client sent can influence it. No learner, IEP, assessment, or
    // subscription is created here — the existing onboarding workflows own
    // those. Clerk authentication is NOT parental consent; the consent
    // workflow is unchanged.
    const [tenant] = await tx
      .insert(tenants)
      .values({ name: `${name}'s Family`, type: "B2C_FAMILY" })
      .returning();
    const [user] = await tx
      .insert(users)
      .values({
        tenantId: tenant.id,
        email: profile.primaryEmail,
        name,
        role: "PARENT",
        emailVerified: profile.primaryEmail != null,
        avatarUrl: profile.imageUrl,
        provisionedBy: "clerk",
      } as any)
      .returning();
    const inserted = await tx
      .insert(identityLinks)
      .values({
        userId: user.id,
        tenantId: tenant.id,
        provider: "clerk",
        issuer: token.issuer,
        externalId: token.subject,
        email: profile.primaryEmail,
        emailVerified: profile.primaryEmail != null,
        displayName: name,
        status: "active",
        migrationSource: "signup",
        lastUsedAt: new Date(),
      })
      .onConflictDoNothing()
      .returning({ id: identityLinks.id });
    if (inserted.length === 0) {
      // A concurrent bootstrap for the same Clerk identity won — roll our
      // tenant/user back by aborting; the caller re-resolves via the link.
      throw new BootstrapRace();
    }
    if (authEntryV2()) await syncContactMethods(tx, user.id, profile);
    return { user: user as UserRow, tenantId: tenant.id as string };
  }).catch((e: unknown) => {
    if (e instanceof BootstrapRace) return null;
    throw e;
  });

  if (!bootstrapped) {
    // Adopt the concurrent winner's link.
    const [winner] = await db
      .select()
      .from(identityLinks)
      .where(
        and(
          eq(identityLinks.provider, "clerk"),
          eq(identityLinks.issuer, token.issuer),
          eq(identityLinks.externalId, token.subject),
        ),
      )
      .limit(1);
    const user = winner && winner.status === "active" ? await loadUser(db, winner.userId) : null;
    if (!user) return REVIEW_409;
    return { ok: true, user, resolution: "linked" };
  }

  recordIdentityLinkCreated({ source: "signup", aivoUserId: bootstrapped.user.id });
  recordBootstrapParent(bootstrapped.user.id);
  if (!authEntryV2()) await syncContactMethods(db, bootstrapped.user.id, profile).catch(() => {});
  // The family/user/link are COMMITTED — a lost audit mirror line must not
  // turn this bootstrap into a 500 (the account would exist with the adult
  // stranded outside it).
  await appendAudit(db, "audit_events", auditEvents, {
    tenantId: bootstrapped.tenantId,
    userId: bootstrapped.user.id,
    eventType: "REGISTER",
    resourceType: "user",
    resourceId: bootstrapped.user.id,
    details: { role: "PARENT", source: "clerk", tenantType: "B2C_FAMILY" },
    ...auditContext(req),
  }).catch((e: unknown) => recordAuditAppendFailure("bootstrap_register", e));
  return { ok: true, user: bootstrapped.user, resolution: "bootstrap" };
}

class BootstrapRace extends Error {
  constructor() {
    super("clerk bootstrap race");
  }
}

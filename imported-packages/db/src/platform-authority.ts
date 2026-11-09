import { and, eq, gt, isNull } from "drizzle-orm";
import { installAccessTokenAuthority } from "@aivo/security";
import { isPlatformRole } from "@aivo/security/platform";
import { users, sessions } from "./schema/users.js";
import { userRoles } from "./schema/user-roles.js";
import { tenantMemberships } from "./schema/tenant-memberships.js";
import type { Database } from "./index.js";

/** Recheck native login authority without trusting an access token's cached roles. */
export function installPlatformAuthority(db: Database): void {
  installAccessTokenAuthority(async payload => {
    const platform = isPlatformRole(payload.role as string);
    const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
    // Support-view and external identity sessions have their own validators.
    // Do not treat their subject as a native login session.
    if (!platform && (payload.imp === true || !uuid.test(String(payload.sid)))) return;
    if (!uuid.test(String(payload.sub)) || !uuid.test(String(payload.sid))) {
      throw new Error("A current platform login session is required.");
    }
    const [current] = await db.select({ role: users.role, tenantId: users.tenantId })
      .from(users).innerJoin(sessions, eq(users.id, sessions.userId))
      .where(and(
        eq(users.id, String(payload.sub)), eq(sessions.id, String(payload.sid)),
        gt(sessions.expiresAt, new Date()), isNull(users.deactivatedAt),
      )).limit(1);
    if (!current) {
      throw new Error("The account or session has been revoked.");
    }
    const home = (current.tenantId ?? null) === (payload.tenantId ?? null);
    if (platform || home) {
      if (!home || current.role !== payload.role) {
        throw new Error("The platform account, role, or session has been revoked.");
      }
    } else {
      // Workspace switching deliberately retains the login sid. Its authority
      // is the active membership, not the user's home-tenant role.
      const [membership] = await db.select({ role: tenantMemberships.role })
        .from(tenantMemberships).where(and(
          eq(tenantMemberships.userId, String(payload.sub)),
          eq(tenantMemberships.tenantId, String(payload.tenantId)),
          eq(tenantMemberships.status, "active"),
        )).limit(1);
      if (!membership || membership.role !== payload.role) {
        throw new Error("The workspace membership has been revoked.");
      }
    }
    // Never add newly granted roles to an old bearer. Remove revoked roles
    // before any active-role-header consumer can use the signed snapshot.
    if (Array.isArray(payload.availableRoles)) {
      const extras = payload.tenantId ? await db.select({ role: userRoles.role })
        .from(userRoles).where(and(
          eq(userRoles.userId, String(payload.sub)),
          eq(userRoles.tenantId, String(payload.tenantId)),
        )) : [];
      // Historical extra-role rows cannot turn a customer bearer into a staff
      // session (or vice versa); those planes have separate login policies.
      const currentRoles = new Set([String(payload.role),
        ...extras.filter(row => isPlatformRole(row.role) === platform).map(row => row.role)]);
      payload.availableRoles = payload.availableRoles.filter(role =>
        typeof role === "string" && currentRoles.has(role));
    }
  });
}

import { and, eq, gt, isNull } from "drizzle-orm";
import { installAccessTokenAuthority } from "@aivo/security";
import { isPlatformRole } from "@aivo/security/platform";
import { users, sessions } from "./schema/users.js";
import type { Database } from "./index.js";

/** A valid signature is not proof that a staff role/session is still active. */
export function installPlatformAuthority(db: Database): void {
  installAccessTokenAuthority(async payload => {
    if (!isPlatformRole(payload.role as string)) return;
    const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
    if (!uuid.test(String(payload.sub)) || !uuid.test(String(payload.sid))) {
      throw new Error("A current platform login session is required.");
    }
    const [current] = await db.select({ role: users.role, tenantId: users.tenantId })
      .from(users).innerJoin(sessions, eq(users.id, sessions.userId))
      .where(and(
        eq(users.id, String(payload.sub)), eq(sessions.id, String(payload.sid)),
        gt(sessions.expiresAt, new Date()), isNull(users.deactivatedAt),
      )).limit(1);
    if (!current || current.role !== payload.role || (current.tenantId ?? null) !== (payload.tenantId ?? null)) {
      throw new Error("The platform account, role, or session has been revoked.");
    }
  });
}

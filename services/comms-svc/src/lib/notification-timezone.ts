import { eq } from "drizzle-orm";
import { tenants, users } from "@aivo/db";
import { validTimeZone } from "@aivo/aivo-intelligence-contracts";

/** Saved recipient choice, saved user zone, tenant zone, then explicit UTC. */
export async function resolveNotificationTimezone(
  db: any,
  userId: string,
  prefs: any,
): Promise<string> {
  if (validTimeZone(prefs.quietHours?.timezone))
    return prefs.quietHours.timezone;
  const [user] = await db
    .select({ timezone: users.timezone, tenantId: users.tenantId })
    .from(users)
    .where(eq(users.id, userId));
  if (validTimeZone(user?.timezone)) return user.timezone;
  const [tenant] = user?.tenantId
    ? await db
        .select({ settings: tenants.settings })
        .from(tenants)
        .where(eq(tenants.id, user.tenantId))
    : [];
  const timezone = tenant?.settings?.timezone;
  return validTimeZone(timezone) ? timezone : "UTC";
}

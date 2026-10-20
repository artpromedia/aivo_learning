import { and, eq } from "drizzle-orm";
import { notificationTasks, parentInAppNotifications } from "@aivo/db";

/** Revalidate attached canonical references. Legacy producers without references
 * retain their bounded dispatch expiry and preference/frequency checks. */
export async function notificationStillRelevant(
  db: any,
  userId: string,
  category: string,
  refs: Record<string, string>,
  now: Date,
) {
  if (refs.notificationTaskId) {
    const [task] = await db
      .select()
      .from(notificationTasks)
      .where(
        and(
          eq(notificationTasks.id, refs.notificationTaskId),
          eq(notificationTasks.audienceUserId, userId),
        ),
      );
    if (
      !task ||
      task.completedAt ||
      ["completed", "expired", "suppressed", "cancelled", "canceled"].includes(
        task.status,
      ) ||
      (task.expiresAt && task.expiresAt <= now)
    )
      return false;
  }
  if (refs.notificationId) {
    const [notice] = await db
      .select()
      .from(parentInAppNotifications)
      .where(
        and(
          eq(parentInAppNotifications.id, refs.notificationId),
          eq(parentInAppNotifications.parentId, userId),
        ),
      );
    if (!notice || notice.readAt) return false;
  }
  return true;
}

import { familyErasureOwnerTasks } from "@aivo/db";
import { sql } from "drizzle-orm";
import { attemptProcessorDelivery } from "./family-owner-dispatch.js";
const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);

export function startProcessorDispatch(db: any) {
  let active: Promise<void> | undefined;
  const tick = () => {
    active ??= (async () => {
      // Tenant-scoped processing below rechecks ownership, holds and approval.
      // Use the existing system-wide work queue to enumerate candidate tenants.
      const requests = rows(
        await db.execute(sql`SELECT DISTINCT q.tenant_id,s.dsar_id FROM account_deletion_requests q
        JOIN family_deletion_subjects s ON s.request_id=q.id WHERE q.status='processing' AND s.disposition='erase' AND s.dsar_id IS NOT NULL`),
      );
      for (const req of requests) {
        const jobs = await db.transaction(async (tx: any) => {
          await tx.execute(sql`SELECT set_config('app.tenant_id',${req.tenant_id},true)`);
          return rows(
            await tx.execute(sql`SELECT owner FROM ${familyErasureOwnerTasks}
          WHERE tenant_id=${req.tenant_id}::uuid AND dsar_id=${req.dsar_id}::uuid AND owner LIKE 'processor-%' AND status='queued'
            AND next_attempt_at<=now()`),
          );
        });
        for (const job of jobs) {
          try {
            await attemptProcessorDelivery(db, req.tenant_id, req.dsar_id, job.owner);
          } catch {
            /* Held requests are checked again next run. */
          }
        }
      }
    })()
      .catch((err) =>
        console.error("Processor erasure dispatch unavailable", err instanceof Error ? err.name : "error"),
      )
      .finally(() => {
        active = undefined;
      });
  };
  const timer = setInterval(tick, 30000);
  timer.unref();
  return async () => {
    clearInterval(timer);
    await active;
  };
}

import { NextRequest } from "next/server";
import { runAttachmentMaintenance } from "@/lib/attachments/service";
import { hasAttachmentScopedToken } from "@/lib/attachments/token";
import { emitAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * Scheduled attachment maintenance (WS8) — the k8s CronJob target
 * (infra/k8s/base/help-center-attachment-maintenance.yaml):
 *
 *   · sweeps expired rows (24h orphans AND claimed rows past the 90-day
 *     retention), deleting object then row;
 *   · retries quarantined pending_scan rows against clamd (clean → served,
 *     infected → object destroyed + row marked, MAX attempts → scan_failed).
 *
 * Guarded by the purpose-limited HELP_ATTACH_READ_TOKEN (unset ⇒ disabled);
 * the broad INTERNAL_SERVICE_TOKEN deliberately does not grant. The same work
 * also runs opportunistically on upload/submit, so the CronJob is a liveness
 * floor, not the only trigger.
 */
export async function POST(req: NextRequest) {
  if (!hasAttachmentScopedToken(req.headers.get("authorization"))) {
    return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  const now = new Date();
  const report = await runAttachmentMaintenance(now);
  await emitAudit({
    action: "help_center.attachment.maintenance",
    entityType: "support_attachment",
    entityId: "maintenance",
    outcome: "success",
    details: { ...report },
    occurredAt: now.toISOString(),
  });
  return Response.json({ ok: true, ...report });
}

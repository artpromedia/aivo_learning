import { NextRequest } from "next/server";
import { createAttachment, runAttachmentMaintenance } from "@/lib/attachments/service";
import { ATTACHMENT_REJECT_COPY } from "@/lib/attachments/validate";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { emitAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * Upload-first attachment endpoint (D-06). One file per call; the browser
 * uploads on selection, BEFORE the form submits, and the submit later claims
 * the returned attachmentId transactionally with the request insert. The
 * response is issued only after the bytes are durably stored and the metadata
 * row exists — success here is durable truth, not intent.
 *
 * GET is the uploader's health probe: 200 when the attachment service accepts
 * uploads, so the form can render the honest "attachments unavailable" state
 * (HC-ATT-06) instead of failing at first use.
 */
export async function GET() {
  return Response.json({ ok: true });
}

export async function POST(req: NextRequest) {
  const ip = clientIp(req.headers);
  const limited = await rateLimit(`support-attach:${ip}`, 20, 10 * 60_000, Date.now());
  if (!limited.ok) {
    return Response.json(
      { ok: false, error: "rate_limited" },
      { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } },
    );
  }

  // Opportunistic maintenance — sweeps expired uploads (orphans + past-retention
  // claimed rows) and retries quarantined pending_scan rows, so the lifecycle
  // advances even without the scheduled maintenance CronJob.
  void runAttachmentMaintenance();

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ ok: false, message: "Invalid request." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return Response.json({ ok: false, errors: { file: ATTACHMENT_REJECT_COPY.empty_file } }, { status: 422 });
  }

  const body = Buffer.from(await file.arrayBuffer());
  const result = await createAttachment({ name: file.name, contentType: file.type, body });

  if (!result.ok) {
    if (result.status === 503) {
      return Response.json({ ok: false, error: "attachments_unavailable" }, { status: 503 });
    }
    if ("infected" in result && result.infected) {
      await emitAudit({
        action: "help_center.attachment.rejected_infected",
        entityType: "support_attachment",
        entityId: "rejected",
        outcome: "failure",
        details: { name: file.name.slice(0, 100), size: file.size },
        occurredAt: new Date().toISOString(),
      });
      return Response.json(
        { ok: false, errors: { file: "This file was removed by our safety scan. The rest of your request went through." } },
        { status: 422 },
      );
    }
    const validation = "validation" in result ? result.validation : undefined;
    return Response.json(
      { ok: false, errors: { file: validation?.error ?? ATTACHMENT_REJECT_COPY.unsupported_type }, code: validation?.code },
      { status: 422 },
    );
  }

  const { record } = result;
  return Response.json({
    ok: true,
    attachmentId: record.id,
    name: record.name,
    size: record.sizeBytes,
    type: record.contentType,
    sha256: record.sha256,
    scanStatus: record.scanStatus,
  });
}

import { NextRequest } from "next/server";
import { getAttachment, readAttachmentBytes } from "@/lib/attachments/service";
import { hasAttachmentScopedToken } from "@/lib/attachments/token";
import { getRequestForConfirmation } from "@/lib/support";
import { getSession } from "@/lib/auth";
import { hasHelpPermission } from "@/lib/admin/permissions";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { emitAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * Authenticated attachment download (Finding B, hardened by WS8). Two
 * authorization paths:
 *
 *   · HELP_ATTACH_READ_TOKEN bearer — the PURPOSE-LIMITED attachment token for
 *     support tooling. The broad INTERNAL_SERVICE_TOKEN deliberately no longer
 *     grants here (and is never a fallback): leaking the widely-shared
 *     platform token must not expose support uploads. Unset ⇒ grant disabled.
 *   · a signed-in SUPPORT OPERATOR (help.support.read — platform admin /
 *     support staff), the session behind the admin triage view's links;
 *   · the signed-in OWNER of the associated request (session email match).
 *
 * Bytes are served ONLY for scanStatus "clean". Absent, unassociated,
 * quarantined (pending_scan), scan_failed, and infected all return the SAME
 * non-disclosing 404 — no state oracle. Responses carry nosniff + attachment
 * disposition so nothing executes in the browser. Every grant is audited.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ip = clientIp(req.headers);
  const limited = await rateLimit(`support-attach-dl:${ip}`, 60, 10 * 60_000, Date.now());
  if (!limited.ok) {
    return Response.json(
      { ok: false, error: "rate_limited" },
      { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } },
    );
  }

  const { id } = await params;
  const rec = await getAttachment(id);
  // Absent, unassociated, or ANY non-clean scan state → the same 404
  // (no existence/state oracle; quarantined bytes are unavailable by design).
  if (!rec || !rec.requestId || rec.scanStatus !== "clean") {
    return Response.json({ ok: false, error: "not_found" }, { status: 404 });
  }

  let grant: "attachment_read_token" | "support_operator" | "owner" | null = null;
  if (hasAttachmentScopedToken(req.headers.get("authorization"))) grant = "attachment_read_token";
  if (!grant) {
    const session = await getSession();
    if (session && hasHelpPermission(session.role, "help.support.read")) grant = "support_operator";
    else if (session?.email) {
      const request = await getRequestForConfirmation(rec.requestId);
      if (request && request.email.toLowerCase() === session.email.toLowerCase()) grant = "owner";
    }
  }
  if (!grant) return Response.json({ ok: false, error: "forbidden" }, { status: 403 });

  let bytes: Buffer;
  try {
    bytes = await readAttachmentBytes(rec);
  } catch {
    // Metadata exists but the object is gone (lifecycle raced) — honest 410.
    return Response.json({ ok: false, error: "gone" }, { status: 410 });
  }

  await emitAudit({
    action: "help_center.attachment.downloaded",
    entityType: "support_attachment",
    entityId: rec.id,
    outcome: "success",
    details: { requestId: rec.requestId, grant, sizeBytes: rec.sizeBytes },
    requestId: rec.requestId,
    occurredAt: new Date().toISOString(),
  });

  const safeName = rec.name.replace(/[^\w.\- ]+/g, "_").slice(0, 128) || "attachment";
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": rec.contentType || "application/octet-stream",
      "content-length": String(bytes.length),
      "content-disposition": `attachment; filename="${safeName}"`,
      "x-content-type-options": "nosniff",
      "cache-control": "no-store, private",
      "x-checksum-sha256": rec.sha256,
    },
  });
}

import { NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getAttachment, readAttachmentBytes } from "@/lib/attachments/service";
import { getRequestForConfirmation } from "@/lib/support";
import { getSession } from "@/lib/auth";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { emitAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

/**
 * Authenticated attachment download (Finding B: "support operators can
 * retrieve authorized attachments"). Two authorization paths:
 *
 *   · INTERNAL_SERVICE_TOKEN bearer — support tooling / operators reaching
 *     through admin-svc (the ticket body references this endpoint);
 *   · the signed-in OWNER of the associated request (session email match).
 *
 * Unassociated uploads are never downloadable (they belong to no request yet),
 * infected files are never served, and responses carry nosniff + attachment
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
  // Absent, unassociated, or scan-removed → the same 404 (no existence oracle).
  if (!rec || !rec.requestId || rec.scanStatus === "infected") {
    return Response.json({ ok: false, error: "not_found" }, { status: 404 });
  }

  let grant: "internal_service" | "owner" | null = null;
  const auth = req.headers.get("authorization") ?? "";
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  if (expected && auth.startsWith("Bearer ")) {
    const presented = Buffer.from(auth.slice(7));
    const wanted = Buffer.from(expected);
    if (presented.length === wanted.length && timingSafeEqual(presented, wanted)) grant = "internal_service";
  }
  if (!grant) {
    const session = await getSession();
    if (session?.email) {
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

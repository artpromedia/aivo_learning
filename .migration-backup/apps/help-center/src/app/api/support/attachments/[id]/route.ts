import { NextRequest } from "next/server";
import { deleteUnassociatedAttachment } from "@/lib/attachments/service";
import { rateLimit, clientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Remove an UNASSOCIATED upload (the chip's Remove / Replace action, and the
 * client's cancel cleanup). Attachment ids are unguessable uuids minted by the
 * upload endpoint, and rows already claimed by a request are never deletable
 * here — so possession of the id is the capability, exactly like the upload
 * flow itself. Idempotent: deleting an already-gone id succeeds.
 */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ip = clientIp(req.headers);
  const limited = await rateLimit(`support-attach-del:${ip}`, 40, 10 * 60_000, Date.now());
  if (!limited.ok) {
    return Response.json(
      { ok: false, error: "rate_limited" },
      { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } },
    );
  }
  const { id } = await params;
  await deleteUnassociatedAttachment(id);
  return Response.json({ ok: true });
}

import { NextRequest } from "next/server";
import { getAttachment } from "@/lib/attachments/service";
import { rateLimit, clientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Scan/persistence status for one upload (chip polling). The id is the
 * unguessable capability minted at upload; only status fields are returned. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ip = clientIp(req.headers);
  const limited = await rateLimit(`support-attach-status:${ip}`, 120, 10 * 60_000, Date.now());
  if (!limited.ok) {
    return Response.json(
      { ok: false, error: "rate_limited" },
      { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } },
    );
  }
  const { id } = await params;
  const rec = await getAttachment(id);
  if (!rec) return Response.json({ ok: false, error: "not_found" }, { status: 404 });
  return Response.json({ ok: true, attachmentId: rec.id, scanStatus: rec.scanStatus, associated: !!rec.requestId });
}

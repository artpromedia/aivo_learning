import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { feedbackSchema, recordFeedback } from "@/lib/feedback";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { articleSlugExists } from "@/content/source";

export const dynamic = "force-dynamic";

/** Article "was this helpful?" feedback. Validated, rate-limited, persisted. */
export async function POST(req: NextRequest) {
  const ip = clientIp(req.headers);
  const limited = await rateLimit(`feedback:${ip}`, 30, 60_000, Date.now());
  if (!limited.ok) {
    return Response.json(
      { ok: false, error: "rate_limited" },
      { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }

  const parsed = feedbackSchema.safeParse(body);
  if (!parsed.success) return Response.json({ ok: false }, { status: 422 });
  if (!articleSlugExists(parsed.data.slug)) return Response.json({ ok: false }, { status: 404 });

  await recordFeedback(parsed.data, { uuid: randomUUID(), now: new Date().toISOString() });
  return Response.json({ ok: true });
}

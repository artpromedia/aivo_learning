import { NextRequest } from "next/server";
import { searchFailureSchema, recordSearchFailure } from "@/lib/feedback";
import { rateLimit, clientIp } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Log a no-result search for the content team's no-result report. We store only
 *  the query text + locale — no user identity or sensitive data. */
export async function POST(req: NextRequest) {
  const ip = clientIp(req.headers);
  const limited = await rateLimit(`searchfail:${ip}`, 60, 60_000, Date.now());
  if (!limited.ok) {
    return Response.json(
      { ok: false },
      { status: 429, headers: { "retry-after": String(limited.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }

  const parsed = searchFailureSchema.safeParse(body);
  if (!parsed.success) return Response.json({ ok: false }, { status: 422 });

  await recordSearchFailure(parsed.data, { now: new Date().toISOString() });
  return Response.json({ ok: true });
}

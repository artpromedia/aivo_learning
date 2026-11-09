/**
 * Identity-review request bridge (design contract spec/08, screens N1/N2).
 *
 * POST — requires a LIVE Clerk session (clerkMiddleware request context; the
 * token is minted server-side, never read from the body). Forwards the review
 * request to identity-svc POST /api/auth/clerk/review, which writes the
 * CLERK_IDENTITY_REVIEW_REQUESTED audit event and answers { reference } —
 * the id shown on the review screens for support calls. The Clerk session is
 * KEPT throughout: requesting a review never signs anyone out.
 */
import { NextResponse, type NextRequest } from "next/server";
import { authProviderMode } from "@/lib/auth/provider-mode";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function err(error: string, status: number): NextResponse {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    return await handle(req);
  } catch (e) {
    console.error(`[clerk-review] bridge_failed: ${e instanceof Error ? e.message : String(e)}`);
    return err("bridge_failed", 500);
  }
}

async function handle(req: NextRequest): Promise<NextResponse> {
  if (authProviderMode() === "legacy") return err("auth_provider_unavailable", 503);
  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl) {
    console.error("[clerk-review] identity_unconfigured: IDENTITY_SVC_URL is not set");
    return err("identity_unconfigured", 502);
  }

  let getToken: (() => Promise<string | null>) | null = null;
  try {
    const { auth } = await import("@clerk/nextjs/server");
    const state = await auth();
    getToken = state.userId ? state.getToken : null;
  } catch {
    return err("unauthorized", 401);
  }
  if (!getToken) return err("unauthorized", 401);
  const clerkToken = await getToken().catch(() => null);
  if (!clerkToken) return err("unauthorized", 401);

  // `surface` is the only forwarded body field — a bounded enum for the
  // operator queue's context, validated again server-side.
  let surface: string | undefined;
  try {
    const body = (await req.json()) as { surface?: unknown } | null;
    if (body && typeof body.surface === "string" && /^[a-z_]{1,32}$/.test(body.surface)) {
      surface = body.surface;
    }
  } catch {
    /* empty body is fine */
  }

  let res: Response;
  try {
    res = await fetch(`${baseUrl.replace(/\/+$/, "")}/api/auth/clerk/review`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${clerkToken}`,
      },
      body: JSON.stringify(surface ? { surface } : {}),
    });
  } catch {
    return err("identity_unreachable", 502);
  }
  const body = (await res.json().catch(() => null)) as {
    reference?: string;
    error?: string;
  } | null;
  if (!res.ok || !body || typeof body.reference !== "string") {
    return err(body?.error ?? "review_intake_failed", res.ok ? 502 : res.status);
  }
  return NextResponse.json({ reference: body.reference });
}

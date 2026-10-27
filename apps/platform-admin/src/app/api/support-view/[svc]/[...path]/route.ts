import { NextRequest, NextResponse } from "next/server";
import {
  verifyJWT,
  supportReadRequestAllowed,
  hasPlatformCapability,
} from "@aivo/security";
import { readPlatformSession } from "@/lib/auth/session";
import { validatePlatformClaims } from "@/lib/auth/claims";
import { SESSION } from "@/lib/env";

export const runtime = "nodejs";
const services: Record<string, { service: string; env: string }> = {
  family: { service: "family-svc", env: "FAMILY_SVC_URL" },
  learning: { service: "learning-svc", env: "LEARNING_SVC_URL" },
  assessment: { service: "assessment-svc", env: "ASSESSMENT_SVC_URL" },
};

/** The operator cookie remains a platform session. A separate short-lived
 * support bearer is forwarded verbatim; it is never reminted as a normal user.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ svc: string; path: string[] }> },
) {
  const session = await readPlatformSession();
  if (
    !session ||
    session.impersonator ||
    !validatePlatformClaims(session, {
      audience: SESSION.audience,
      issuer: SESSION.issuer,
    }).ok ||
    !hasPlatformCapability(
      { role: session.role, permissions: session.permissions },
      "impersonation.start",
    )
  ) {
    return NextResponse.json(
      { error: "platform_support_session_required" },
      { status: 403 },
    );
  }
  const params = await context.params;
  const target = services[params.svc];
  if (
    !target ||
    params.path.some(
      (p) => !p || /[\\/%]/.test(p) || p === "." || p === "..",
    ) ||
    req.nextUrl.search.length > 4096
  ) {
    return NextResponse.json(
      { error: "support_path_not_allowed" },
      { status: 404 },
    );
  }
  const path = "/" + params.path.join("/");
  const request = { method: "GET", path, service: target.service };
  if (!supportReadRequestAllowed(request))
    return NextResponse.json(
      { error: "support_path_not_allowed" },
      { status: 404 },
    );
  const token = req.headers.get("x-aivo-support-token");
  if (!token || token.length > 16384)
    return NextResponse.json(
      { error: "support_bearer_required" },
      { status: 401 },
    );
  try {
    const claims = await verifyJWT<any>(token, {
      impersonationRequest: request,
    });
    if (claims.imp !== true || claims.act !== session.userId)
      return NextResponse.json(
        { error: "support_actor_mismatch" },
        { status: 403 },
      );
    const configured = process.env[target.env];
    if (!configured)
      return NextResponse.json(
        { error: "support_service_unconfigured" },
        { status: 503 },
      );
    const url = new URL(configured);
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== "/"
    )
      throw Error("invalid_service_url");
    url.pathname = path;
    url.search = req.nextUrl.search;
    const upstream = await fetch(url, {
      method: "GET",
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (
      !upstream.headers
        .get("content-type")
        ?.toLowerCase()
        .startsWith("application/json")
    ) {
      await upstream.body?.cancel();
      return NextResponse.json(
        { error: "support_json_required" },
        { status: 502 },
      );
    }
    const reader = upstream.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 2 * 1024 * 1024) {
            await reader.cancel();
            return NextResponse.json(
              { error: "support_response_too_large" },
              { status: 502 },
            );
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
    }
    return new NextResponse(new Uint8Array(Buffer.concat(chunks)), {
      status: upstream.status,
      headers: {
        "content-type": "application/json",
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        error:
          error?.statusCode === 503
            ? "support_verifier_unavailable"
            : "support_session_or_upstream_unavailable",
      },
      { status: error?.statusCode === 503 ? 503 : 401 },
    );
  }
}

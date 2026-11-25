import { getSession } from "@/lib/auth/session";
import { buildUpstreamUrl, serviceBaseUrl } from "@/lib/services/registry";
import { mintServiceToken } from "@/lib/services/auth";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jsonResponse(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      Vary: "Cookie, Authorization",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function isJwtExpired(token: string): boolean {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return true;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { exp?: unknown };
    return typeof payload.exp !== "number" || Date.now() / 1000 >= payload.exp - 30;
  } catch {
    return true;
  }
}

async function resolveBoardAuth(session: Awaited<ReturnType<typeof getSession>>) {
  if (!session) return { ok: false as const, status: 401, error: "unauthorized" };
  if (session.role !== "district_admin" || !session.tenantId) {
    return { ok: false as const, status: 403, error: "permission_limited" };
  }
  const base = serviceBaseUrl("reports");
  if (!base) return { ok: false as const, status: 503, error: "reports_unavailable" };

  let bearer = session.accessToken;
  if (!bearer || isJwtExpired(bearer)) {
    bearer = (await mintServiceToken(session)) ?? undefined;
  }
  if (!bearer) return { ok: false as const, status: 401, error: "missing_service_token" };
  return { ok: true as const, tenantId: session.tenantId, base, bearer };
}

/**
 * POST /api/district-launch/board-exports
 * Creates an audience-bound board PDF or CSV export job against a frozen
 * district insights snapshot on reports-svc (B16). Downstream reports-svc
 * owns the authoritative audit record for job creation.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return jsonResponse({ error: "unauthorized" }, 401);
  if (session.role !== "district_admin" || !session.tenantId) {
    return jsonResponse({ error: "permission_limited" }, 403);
  }
  const auth = await resolveBoardAuth(session);
  if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);

  let body: { snapshotId?: unknown; format?: unknown };
  try {
    body = (await request.json()) as { snapshotId?: unknown; format?: unknown };
  } catch {
    return jsonResponse({ error: "invalid_request" }, 400);
  }
  const snapshotId = typeof body.snapshotId === "string" ? body.snapshotId.trim() : "";
  const format = body.format === "pdf" || body.format === "csv" ? body.format : null;
  if (!UUID_RE.test(snapshotId) || !format) {
    return jsonResponse({ error: "invalid_export_request" }, 400);
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
    Authorization: `Bearer ${auth.bearer}`,
  };
  const opKey = request.headers.get("idempotency-key");
  if (opKey && opKey.trim().length > 0 && opKey.trim().length <= 160) {
    headers["Idempotency-Key"] = opKey.trim();
  }

  try {
    const upstreamUrl = buildUpstreamUrl(
      auth.base,
      ["api", "reports", "districts", auth.tenantId, "board-exports"],
      "",
    );
    const upstream = await fetch(upstreamUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({ snapshotId, format }),
      cache: "no-store",
      signal: request.signal,
    });
    const data = await upstream.json().catch(() => ({ error: "reports_unavailable" }));
    return jsonResponse(data, upstream.status);
  } catch {
    return jsonResponse({ error: "reports_unavailable" }, 503);
  }
}

/**
 * GET /api/district-launch/board-exports?jobId=<uuid>[&download=1]
 * Polls job status or downloads the generated board artifact bytes.
 */
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return jsonResponse({ error: "unauthorized" }, 401);
  if (session.role !== "district_admin" || !session.tenantId) {
    return jsonResponse({ error: "permission_limited" }, 403);
  }
  const auth = await resolveBoardAuth(session);
  if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);

  const params = new URL(request.url).searchParams;
  const jobId = params.get("jobId")?.trim() ?? "";
  if (!UUID_RE.test(jobId)) {
    return jsonResponse({ error: "invalid_job_id" }, 400);
  }
  const download = params.get("download") === "1";

  const segments = download
    ? ["api", "reports", "districts", auth.tenantId, "board-exports", jobId, "download"]
    : ["api", "reports", "districts", auth.tenantId, "board-exports", jobId];

  try {
    const upstream = await fetch(buildUpstreamUrl(auth.base, segments, ""), {
      headers: {
        Accept: download ? "*/*" : "application/json",
        Authorization: `Bearer ${auth.bearer}`,
      },
      cache: "no-store",
      signal: request.signal,
    });
    if (!download) {
      const data = await upstream.json().catch(() => ({ error: "reports_unavailable" }));
      return jsonResponse(data, upstream.status);
    }
    if (!upstream.ok) {
      const data = await upstream.json().catch(() => ({ error: "export_unavailable" }));
      return jsonResponse(data, upstream.status);
    }
    const bytes = await upstream.arrayBuffer();
    const contentType = upstream.headers.get("content-type") ?? "application/octet-stream";
    const disposition =
      upstream.headers.get("content-disposition") ?? 'attachment; filename="aivo-board-report"';
    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": disposition,
        "Cache-Control": "private, no-store",
        Vary: "Cookie, Authorization",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return jsonResponse({ error: "reports_unavailable" }, 503);
  }
}

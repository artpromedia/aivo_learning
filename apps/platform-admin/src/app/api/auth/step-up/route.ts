import { NextResponse, type NextRequest } from "next/server";
import { readPlatformSession, writePlatformSession } from "@/lib/auth/session";
import { validatePlatformClaims } from "@/lib/auth/claims";
import { actorFromSession, can } from "@/lib/auth/rbac";
import { highRiskOperation } from "@aivo/security/platform";
import { mintStepUpToken, isJwtExpired, mintPlatformServiceToken } from "@/lib/auth/mint";
import { buildHighRiskAuditEvent, emitPlatformAudit } from "@/lib/auth/audit";
import { SESSION } from "@/lib/env";

/**
 * Step-up exchange (the HANDOFF's `POST /api/auth/step-up { action }`).
 * ------------------------------------------------------------------
 * Called when a sensitive mutation returns 401 `step_up_required`. It:
 *   1. validates the platform session,
 *   2. looks up the high-risk operation's required permission + step-up scope,
 *   3. re-checks the REAL base permission from the session,
 *   4. verifies a FRESH factor (TOTP/passkey) against identity-svc, and
 *   5. mints a single-purpose, 5-minute step-up grant scoped to the action.
 * The client passes that grant as `x-step-up-token` on the retried mutation;
 * the backend verifies the signature + scope independently. There is NO path
 * that trusts an unverified factor — if identity-svc is unconfigured, step-up
 * fails closed.
 */
export async function POST(req: NextRequest) {
  const session = await readPlatformSession();
  const verdict = validatePlatformClaims(session, { audience: SESSION.audience, issuer: SESSION.issuer });
  if (!verdict.ok || !session) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { action?: string; code?: string; method?: string };
  if (!body.action) return NextResponse.json({ error: "action required" }, { status: 400 });

  const requirement = highRiskOperation(body.action);
  if (!requirement) return NextResponse.json({ error: "unknown_operation" }, { status: 400 });

  // Base permission must be held before a step-up can even be attempted.
  const actor = actorFromSession(session);
  if (!can(actor, requirement.permission)) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const auditBase = {
    actor: session.userId,
    role: session.role,
    permission: requirement.permission,
    action: `step_up.${body.action}`,
    reason: "step-up:exchange",
    targetResource: body.action,
    mfaAssurance: session.assuranceLevel,
    requestId: crypto.randomUUID(),
    requestContext: {
      ip: req.headers.get("x-forwarded-for") ?? undefined,
      userAgent: req.headers.get("user-agent") ?? undefined,
    },
    timestamp: new Date().toISOString(),
  } as const;

  const url = process.env.IDENTITY_SVC_URL;
  if (!url) {
    // Fail closed: a step-up grant must never be minted without a verified factor.
    await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "error" }));
    return NextResponse.json({ error: "STEP_UP_UNCONFIGURED" }, { status: 503 });
  }
  if (!body.code) {
    return NextResponse.json({ error: "code required" }, { status: 400 });
  }

  // Mint a service token so identity-svc can resolve the actor for the challenge.
  let bearer = session.accessToken;
  if (isJwtExpired(bearer)) {
    const minted = await mintPlatformServiceToken(session);
    if (minted) bearer = minted;
  }

  // identity-svc step-up is a two-step challenge flow:
  //   1. POST /api/auth/step-up/initiate { scope, factor } → { challengeToken }
  //   2. POST /api/auth/step-up/verify   { challengeToken, totpCode|emailCode }
  // We support TOTP/email codes here (the OtpInput path); passkey/WebAuthn needs
  // the browser ceremony and is not wired through this server route yet.
  const base = url.replace(/\/$/, "");
  const authz: Record<string, string> = { "content-type": "application/json", ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) };
  const factor = body.method === "email" ? "email" : "totp";
  if (body.method === "passkey") {
    return NextResponse.json({ error: "passkey_not_supported_here" }, { status: 400 });
  }

  let verified = false;
  try {
    const initRes = await fetch(`${base}/api/auth/step-up/initiate`, {
      method: "POST",
      headers: authz,
      body: JSON.stringify({ scope: requirement.scope, factor }),
      signal: AbortSignal.timeout(10000),
    });
    if (!initRes.ok) {
      await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "blocked" }));
      return NextResponse.json({ error: "step_up_init_failed" }, { status: 401 });
    }
    const init = (await initRes.json().catch(() => ({}))) as { challengeToken?: string };
    if (!init.challengeToken) {
      await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "error" }));
      return NextResponse.json({ error: "step_up_no_challenge" }, { status: 502 });
    }
    const verifyRes = await fetch(`${base}/api/auth/step-up/verify`, {
      method: "POST",
      headers: authz,
      body: JSON.stringify({ challengeToken: init.challengeToken, ...(factor === "email" ? { emailCode: body.code } : { totpCode: body.code }) }),
      signal: AbortSignal.timeout(10000),
    });
    verified = verifyRes.ok;
  } catch {
    await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "error" }));
    return NextResponse.json({ error: "STEP_UP_SERVICE_UNREACHABLE" }, { status: 502 });
  }

  if (!verified) {
    await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "blocked" }));
    return NextResponse.json({ error: "step_up_failed" }, { status: 401 });
  }

  const token = await mintStepUpToken(session.userId, requirement.scope, body.action);
  if (!token) {
    await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "error" }));
    return NextResponse.json({ error: "STEP_UP_KEY_UNCONFIGURED" }, { status: 503 });
  }

  // Stamp the 5-minute, single-purpose grant onto the session cookie so the BFF
  // can mint+forward a step-up token on the retried mutation (and the topbar
  // chip can show the live grant). The client simply retries after elevation.
  const stepUpUntil = Date.now() + 300_000;
  await writePlatformSession({ ...session, stepUpUntil, stepUpScope: requirement.scope });

  await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "ok" }));
  return NextResponse.json({ ok: true, token, scope: requirement.scope, expiresInSeconds: 300 });
}

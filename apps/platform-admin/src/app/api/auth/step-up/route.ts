import { NextResponse, type NextRequest } from "next/server";
import { readPlatformSession, writePlatformSession } from "@/lib/auth/session";
import { validatePlatformClaims, type PlatformSession } from "@/lib/auth/claims";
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
 *   4. verifies a FRESH factor (TOTP / email OTP / WebAuthn passkey) against
 *      identity-svc, and
 *   5. mints a single-purpose, 5-minute step-up grant scoped to the action.
 *
 * Passkey/WebAuthn is a two-stage flow because the browser must perform the
 * navigator.credentials.get ceremony between server calls:
 *   - stage="initiate" + method="passkey" → returns the authentication
 *     options + challenge tokens the browser needs.
 *   - stage="verify"   + method="passkey" → forwards the signed assertion
 *     back to identity-svc.
 *
 * TOTP/email are one-shot (no stage parameter; just `{action, method, code}`).
 *
 * The client passes the resulting grant token as `x-step-up-token` on the
 * retried mutation; the backend verifies the signature + scope independently.
 * There is NO path that trusts an unverified factor — if identity-svc is
 * unconfigured or unreachable, step-up fails closed.
 */

type Requirement = NonNullable<ReturnType<typeof highRiskOperation>>;
type AuditBase = Omit<Parameters<typeof buildHighRiskAuditEvent>[0], "result">;

export async function POST(req: NextRequest) {
  const session = await readPlatformSession();
  const verdict = validatePlatformClaims(session, {
    audience: SESSION.audience,
    issuer: SESSION.issuer,
  });
  if (!verdict.ok || !session) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    code?: string;
    method?: string;
    stage?: string;
    webauthnResponse?: unknown;
    webauthnChallengeToken?: string;
    idChallengeToken?: string;
  };
  if (!body.action) return NextResponse.json({ error: "action required" }, { status: 400 });

  const requirement = highRiskOperation(body.action);
  if (!requirement) return NextResponse.json({ error: "unknown_operation" }, { status: 400 });

  // Base permission must be held before a step-up can even be attempted.
  const actor = actorFromSession(session);
  if (!can(actor, requirement.permission)) {
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }

  const auditBase: AuditBase = {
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
  };

  const url = process.env.IDENTITY_SVC_URL;
  if (!url) {
    // Fail closed: a step-up grant must never be minted without a verified factor.
    await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "error" }));
    return NextResponse.json({ error: "STEP_UP_UNCONFIGURED" }, { status: 503 });
  }

  // Mint a service token so identity-svc can resolve the actor for the challenge.
  let bearer = session.accessToken;
  if (isJwtExpired(bearer)) {
    const minted = await mintPlatformServiceToken(session);
    if (minted) bearer = minted;
  }
  const base = url.replace(/\/$/, "");
  const authz: Record<string, string> = {
    "content-type": "application/json",
    ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
  };

  const method =
    body.method === "email" || body.method === "passkey" || body.method === "totp"
      ? body.method
      : "totp";

  // Passkey is a two-stage ceremony (browser-side WebAuthn assertion in
  // between). TOTP and email are single-shot.
  if (method === "passkey") {
    if (body.stage !== "initiate" && body.stage !== "verify") {
      return NextResponse.json(
        { error: "passkey requires stage=initiate|verify" },
        { status: 400 },
      );
    }
    if (body.stage === "initiate") {
      return passkeyInitiate(base, authz, requirement, auditBase);
    }
    return passkeyVerify(base, authz, requirement, session, body, auditBase);
  }

  // TOTP / email — single-shot.
  if (!body.code) {
    return NextResponse.json({ error: "code required" }, { status: 400 });
  }
  return otpFlow(base, authz, requirement, session, method, body.code, body.action, auditBase);
}

async function passkeyInitiate(
  base: string,
  authz: Record<string, string>,
  requirement: Requirement,
  auditBase: AuditBase,
): Promise<NextResponse> {
  try {
    const initRes = await fetch(`${base}/api/auth/step-up/initiate`, {
      method: "POST",
      headers: authz,
      body: JSON.stringify({ scope: requirement.scope, factor: "webauthn" }),
      signal: AbortSignal.timeout(10000),
    });
    if (!initRes.ok) {
      await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "blocked" }));
      return NextResponse.json({ error: "step_up_init_failed" }, { status: 401 });
    }
    const init = (await initRes.json().catch(() => ({}))) as {
      factor?: string;
      challengeToken?: string;
      webauthn?: { options?: unknown; webauthnChallengeToken?: string };
    };
    // identity-svc returns the strongest enrolled factor when it cannot honour
    // the requested one (e.g. user has no passkey enrolled). Refuse to silently
    // downgrade — the dialog has TOTP / email tabs for those cases.
    if (
      init.factor !== "webauthn" ||
      !init.challengeToken ||
      !init.webauthn?.options ||
      !init.webauthn.webauthnChallengeToken
    ) {
      return NextResponse.json({ error: "passkey_not_available" }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      stage: "initiate",
      options: init.webauthn.options,
      webauthnChallengeToken: init.webauthn.webauthnChallengeToken,
      idChallengeToken: init.challengeToken,
    });
  } catch {
    await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "error" }));
    return NextResponse.json({ error: "STEP_UP_SERVICE_UNREACHABLE" }, { status: 502 });
  }
}

async function passkeyVerify(
  base: string,
  authz: Record<string, string>,
  requirement: Requirement,
  session: PlatformSession,
  body: {
    action?: string;
    webauthnResponse?: unknown;
    webauthnChallengeToken?: string;
    idChallengeToken?: string;
  },
  auditBase: AuditBase,
): Promise<NextResponse> {
  if (!body.action) return NextResponse.json({ error: "action required" }, { status: 400 });
  if (!body.webauthnResponse || !body.webauthnChallengeToken || !body.idChallengeToken) {
    return NextResponse.json({ error: "missing_webauthn_payload" }, { status: 400 });
  }
  let verified = false;
  try {
    const verifyRes = await fetch(`${base}/api/auth/step-up/verify`, {
      method: "POST",
      headers: authz,
      body: JSON.stringify({
        challengeToken: body.idChallengeToken,
        webauthnResponse: body.webauthnResponse,
        webauthnChallengeToken: body.webauthnChallengeToken,
      }),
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
  return finaliseGrant(session, requirement, body.action, auditBase);
}

async function otpFlow(
  base: string,
  authz: Record<string, string>,
  requirement: Requirement,
  session: PlatformSession,
  method: "totp" | "email",
  code: string,
  action: string,
  auditBase: AuditBase,
): Promise<NextResponse> {
  let verified = false;
  try {
    const initRes = await fetch(`${base}/api/auth/step-up/initiate`, {
      method: "POST",
      headers: authz,
      body: JSON.stringify({ scope: requirement.scope, factor: method }),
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
      body: JSON.stringify({
        challengeToken: init.challengeToken,
        ...(method === "email" ? { emailCode: code } : { totpCode: code }),
      }),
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
  return finaliseGrant(session, requirement, action, auditBase);
}

async function finaliseGrant(
  session: PlatformSession,
  requirement: Requirement,
  action: string,
  auditBase: AuditBase,
): Promise<NextResponse> {
  const token = await mintStepUpToken(session.userId, requirement.scope, action);
  if (!token) {
    await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "error" }));
    return NextResponse.json({ error: "STEP_UP_KEY_UNCONFIGURED" }, { status: 503 });
  }

  // Stamp the 5-minute, single-purpose grant onto the session cookie so the BFF
  // can mint+forward a step-up token on the retried mutation (and the topbar
  // chip can show the live grant). The client simply retries after elevation.
  const stepUpUntil = Date.now() + 300_000;
  await writePlatformSession({
    ...session,
    stepUpUntil,
    stepUpScope: requirement.scope,
  });

  await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "ok" }));
  return NextResponse.json({ ok: true, token, scope: requirement.scope, expiresInSeconds: 300 });
}

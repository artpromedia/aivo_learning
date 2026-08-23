import { NextResponse, type NextRequest } from "next/server";
import { readPlatformSession, writePlatformSession } from "@/lib/auth/session";
import { validatePlatformClaims, type PlatformSession } from "@/lib/auth/claims";
import { actorFromSession, can } from "@/lib/auth/rbac";
import { highRiskOperation } from "@aivo/security/platform";
import { isJwtExpired, mintPlatformServiceToken } from "@/lib/auth/mint";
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
 * Code factors are ALSO two-stage (round 10 — honest-factor UX): identity-svc
 * may downgrade a requested factor to the strongest one actually enrolled, so
 * the dialog must learn the REAL factor before collecting a code:
 *   - stage="initiate" + method="code" + factor="totp"|"email" → opens the
 *     challenge and returns { factor, challengeToken, sentTo? } — `factor` is
 *     what identity-svc actually issued, `sentTo` the masked email
 *     destination when a code was emailed.
 *   - stage="verify" + method="code" + { challengeToken, kind, code } →
 *     forwards the code as totpCode / emailCode / recoveryCode per `kind`.
 *
 * The response's `token` is the EXACT single-use grant identity-svc minted;
 * the client passes it explicitly on the retried mutation as
 * `x-step-up-token` (round 10: it is NOT held on the session — the grant
 * travels only through the elevation callback). There is NO path that trusts
 * an unverified factor — if identity-svc is unconfigured or unreachable,
 * step-up fails closed.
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
    kind?: string;
    factor?: string;
    challengeToken?: string;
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

  // Both methods are two-stage: passkey needs the browser's WebAuthn
  // ceremony between calls, and code factors need the dialog to learn the
  // ACTUAL issued factor (and, for email, the masked destination) before
  // collecting a code.
  if (body.stage !== "initiate" && body.stage !== "verify") {
    return NextResponse.json({ error: "stage=initiate|verify required" }, { status: 400 });
  }

  if (body.method === "passkey") {
    if (body.stage === "initiate") {
      return passkeyInitiate(base, authz, requirement, auditBase);
    }
    return passkeyVerify(base, authz, requirement, session, body, auditBase);
  }

  if (body.method === "code") {
    if (body.stage === "initiate") {
      const factor = body.factor === "email" ? "email" : "totp";
      return codeInitiate(base, authz, requirement, factor, auditBase);
    }
    return codeVerify(base, authz, requirement, session, body, auditBase);
  }

  return NextResponse.json({ error: "method=passkey|code required" }, { status: 400 });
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
  // Round 9: RETAIN the exact grant identity-svc returns. The old code
  // read only verifyRes.ok, threw identity's jti/sid/factor-bound token
  // away, and minted an unbound local one the backends rightly reject.
  let stepUpToken: string | null = null;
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
    if (verifyRes.ok) {
      const parsed = (await verifyRes.json().catch(() => ({}))) as { stepUpToken?: unknown };
      if (typeof parsed.stepUpToken === "string" && parsed.stepUpToken) {
        stepUpToken = parsed.stepUpToken;
      }
    }
  } catch {
    await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "error" }));
    return NextResponse.json({ error: "STEP_UP_SERVICE_UNREACHABLE" }, { status: 502 });
  }
  if (!stepUpToken) {
    await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "blocked" }));
    return NextResponse.json({ error: "step_up_failed" }, { status: 401 });
  }
  return finaliseGrant(session, requirement, auditBase, stepUpToken);
}

/**
 * Open a code challenge and report the factor identity-svc ACTUALLY issued
 * (round 10 — honest-factor UX). identity-svc may downgrade a requested
 * factor to the strongest enrolled one; the old single-shot flow hid that
 * and sent the operator's code to the wrong verifier. The masked email
 * destination (`sentTo`) is passed through when a code was emailed, and
 * re-initiating (the dialog's Resend) issues a fresh challenge + code.
 */
async function codeInitiate(
  base: string,
  authz: Record<string, string>,
  requirement: Requirement,
  factor: "totp" | "email",
  auditBase: AuditBase,
): Promise<NextResponse> {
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
    const init = (await initRes.json().catch(() => ({}))) as {
      factor?: string;
      challengeToken?: string;
      email?: { sentTo?: string };
    };
    if (!init.challengeToken || !init.factor) {
      await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "error" }));
      return NextResponse.json({ error: "step_up_no_challenge" }, { status: 502 });
    }
    return NextResponse.json({
      ok: true,
      stage: "initiate",
      // The ACTUAL factor — the dialog renders this, never its request.
      factor: init.factor,
      challengeToken: init.challengeToken,
      ...(init.email?.sentTo ? { sentTo: init.email.sentTo } : {}),
    });
  } catch {
    await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "error" }));
    return NextResponse.json({ error: "STEP_UP_SERVICE_UNREACHABLE" }, { status: 502 });
  }
}

/** Complete a code challenge; `kind` names the credential the operator
 *  actually typed (totp/email code, or a single-use recovery code). */
async function codeVerify(
  base: string,
  authz: Record<string, string>,
  requirement: Requirement,
  session: PlatformSession,
  body: { challengeToken?: string; code?: string; kind?: string },
  auditBase: AuditBase,
): Promise<NextResponse> {
  if (!body.challengeToken || !body.code) {
    return NextResponse.json({ error: "challengeToken and code required" }, { status: 400 });
  }
  const kind = body.kind === "email" || body.kind === "recovery" ? body.kind : "totp";
  // Round 9: RETAIN the exact grant identity-svc returns (see passkeyVerify).
  let stepUpToken: string | null = null;
  try {
    const verifyRes = await fetch(`${base}/api/auth/step-up/verify`, {
      method: "POST",
      headers: authz,
      body: JSON.stringify({
        challengeToken: body.challengeToken,
        ...(kind === "recovery"
          ? { recoveryCode: body.code }
          : kind === "email"
            ? { emailCode: body.code }
            : { totpCode: body.code }),
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (verifyRes.ok) {
      const parsed = (await verifyRes.json().catch(() => ({}))) as { stepUpToken?: unknown };
      if (typeof parsed.stepUpToken === "string" && parsed.stepUpToken) {
        stepUpToken = parsed.stepUpToken;
      }
    }
  } catch {
    await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "error" }));
    return NextResponse.json({ error: "STEP_UP_SERVICE_UNREACHABLE" }, { status: 502 });
  }
  if (!stepUpToken) {
    await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "blocked" }));
    return NextResponse.json({ error: "step_up_failed" }, { status: 401 });
  }
  return finaliseGrant(session, requirement, auditBase, stepUpToken);
}

async function finaliseGrant(
  session: PlatformSession,
  requirement: Requirement,
  auditBase: AuditBase,
  /** The EXACT single-use grant identity-svc returned from verify (round 9). */
  stepUpToken: string,
): Promise<NextResponse> {
  // Round 9: no local minting. Round 10: no session-held grant either — the
  // identity-issued grant (jti-bound, sid-bound, factor-stamped) is returned
  // ONLY in this response; the dialog hands it to the retried mutation,
  // which presents it explicitly as x-step-up-token. A grant parked on the
  // session leaked to whichever BFF request happened to run next (a polling
  // GET, a background refresh) instead of the mutation it was minted for.
  // stepUpUntil/stepUpScope survive purely as UI state (topbar chip).
  const stepUpUntil = Date.now() + 300_000;
  await writePlatformSession({
    ...session,
    stepUpUntil,
    stepUpScope: requirement.scope,
  });

  await emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result: "ok" }));
  return NextResponse.json({
    ok: true,
    token: stepUpToken,
    scope: requirement.scope,
    expiresInSeconds: 300,
  });
}

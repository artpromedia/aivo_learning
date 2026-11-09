/**
 * Step-up MFA + impersonation client (M4). Drives the REAL identity-svc flow from the browser:
 *
 *   1. initiateStepUp(scope)            → POST /api/bff/identity/api/auth/step-up/initiate
 *   2. verifyStepUp({ challengeToken }) → POST /api/bff/identity/api/auth/step-up/verify  → stepUpToken
 *   3. adoptImpersonation({ stepUpToken, subjectUserId, reason })
 *        → POST /api/auth/impersonate (our own Next route) which performs /api/impersonation/start
 *          server-side and swaps the session — the impersonation token never reaches the browser.
 *
 * These calls deliberately do NOT fall back to a fixture: a security gate must fail closed, so an
 * unconfigured/unreachable identity-svc surfaces an error rather than faking a successful step-up.
 */
"use client";

const IDENTITY = "/api/bff/identity";

export type StepUpFactor = "webauthn" | "totp" | "email";

export interface AccessMutationOptions {
  reason?: string;
  stepUpToken?: string;
  idempotencyKey: string;
}
export function accessMutationHeaders(options: AccessMutationOptions): Record<string, string> {
  return { "idempotency-key": options.idempotencyKey, ...(options.stepUpToken ? { "x-step-up-token": options.stepUpToken } : {}) };
}

export interface FlowError {
  ok: false;
  error: string;
  /** Backend error code when present (e.g. STEP_UP_REQUIRED, RBAC_*). */
  code?: string;
}

async function postJson(
  url: string,
  body: unknown,
  headers?: Record<string, string>,
): Promise<Response> {
  return fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json", ...(headers ?? {}) },
    body: JSON.stringify(body),
  });
}

function svcMessage(status: number, fallback: string): string {
  if (status === 503) return "The identity service is not configured in this environment.";
  if (status === 502) return "Could not reach the identity service.";
  return fallback;
}

// ---------- 1. initiate ----------
export interface InitiateOk {
  ok: true;
  factor: StepUpFactor;
  challengeToken: string;
  /** email factor: masked destination address. */
  sentTo?: string;
}

export async function initiateStepUp(
  scope: string,
  factor?: StepUpFactor,
): Promise<InitiateOk | FlowError> {
  let res: Response;
  try {
    res = await postJson(`${IDENTITY}/api/auth/step-up/initiate`, factor ? { scope, factor } : { scope });
  } catch {
    return { ok: false, error: "Network error contacting the identity service." };
  }
  const data = (await res.json().catch(() => null)) as
    | { factor?: StepUpFactor; challengeToken?: string; email?: { sentTo?: string }; error?: string; code?: string }
    | null;
  if (!res.ok || !data?.challengeToken || !data.factor) {
    return { ok: false, error: svcMessage(res.status, data?.error ?? "Could not start step-up verification."), code: data?.code };
  }
  return { ok: true, factor: data.factor, challengeToken: data.challengeToken, sentTo: data.email?.sentTo };
}

// ---------- 2. verify ----------
export interface VerifyOk {
  ok: true;
  stepUpToken: string;
}

export async function verifyStepUp(args: {
  challengeToken: string;
  totpCode?: string;
  emailCode?: string;
  recoveryCode?: string;
}): Promise<VerifyOk | FlowError> {
  let res: Response;
  try {
    res = await postJson(`${IDENTITY}/api/auth/step-up/verify`, args);
  } catch {
    return { ok: false, error: "Network error contacting the identity service." };
  }
  const data = (await res.json().catch(() => null)) as
    | { stepUpToken?: string; error?: string; locked?: boolean }
    | null;
  if (!res.ok || !data?.stepUpToken) {
    return { ok: false, error: svcMessage(res.status, data?.error ?? "Verification failed.") };
  }
  return { ok: true, stepUpToken: data.stepUpToken };
}

// ---------- 3. adopt (server-side impersonation start + session swap) ----------
export interface AdoptOk {
  ok: true;
  subjectName: string;
  endsAt: string;
}

export async function adoptImpersonation(args: {
  stepUpToken: string;
  subjectUserId: string;
  reason: string;
}): Promise<AdoptOk | FlowError> {
  let res: Response;
  try {
    res = await postJson("/api/auth/impersonate", args);
  } catch {
    return { ok: false, error: "Network error starting the impersonation session." };
  }
  const data = (await res.json().catch(() => null)) as
    | { status?: string; data?: { subjectName?: string; endsAt?: string }; error?: { message?: string; code?: string } }
    | null;
  if (!res.ok || data?.status !== "success" || !data.data) {
    return { ok: false, error: data?.error?.message ?? svcMessage(res.status, "Could not start the impersonation session."), code: data?.error?.code };
  }
  return { ok: true, subjectName: data.data.subjectName ?? "", endsAt: data.data.endsAt ?? "" };
}

/** End the active impersonation session server-side and restore the admin's own session. */
export async function endImpersonation(): Promise<void> {
  try {
    await fetch("/api/auth/impersonate/stop", { method: "POST" });
  } catch {
    /* best-effort: the banner clears regardless so the admin is never stuck "as" someone else */
  }
}

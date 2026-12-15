/**
 * Spec-side access to the running certification stack. run.sh boots the
 * topology BEFORE Playwright starts, so a missing runtime file means the
 * lane is being run wrong — that is a hard failure, never a skip
 * (Prompt 6, item 9).
 */
import fs from "node:fs";
import path from "node:path";

export interface CertPrincipal {
  id: string;
  email: string;
  name: string;
  role: string;
  tenantId: string;
  schoolId: string | null;
  bearer: string;
  cookie: string;
}

export interface CertRuntime {
  startedAt: string;
  password: string;
  baseUrls: {
    web: string;
    identity: string;
    admin: string;
    billing: string;
    comms: string;
    sidecar: string;
  };
  databases: { services: string; web: string };
  tenants: Record<string, { id: string; name: string; type: string }>;
  schools: Record<string, { id: string; tenantId: string; name: string }>;
  users: Record<string, CertPrincipal>;
  evidenceDir: string;
  internalToken: string;
}

// Playwright's TS transform emits CJS, so __dirname (not import.meta) is
// the portable anchor here.
const RUNTIME_PATH = path.resolve(__dirname, "..", ".fullstack", "runtime.json");

let cached: CertRuntime | null = null;
export function certRuntime(): CertRuntime {
  if (cached) return cached;
  if (!fs.existsSync(RUNTIME_PATH)) {
    throw new Error(
      `certification stack runtime not found at ${RUNTIME_PATH} — run e2e/fullstack/run.sh; ` +
        "certification journeys never self-skip",
    );
  }
  cached = JSON.parse(fs.readFileSync(RUNTIME_PATH, "utf8")) as CertRuntime;
  return cached;
}

export const bearerHeaders = (p: CertPrincipal): Record<string, string> => ({
  authorization: `Bearer ${p.bearer}`,
  "content-type": "application/json",
});

export interface WorkforceLogin {
  staffId: string;
  /** The workforce login session (token `sid`). */
  sessionId: string;
  /** The open support case this staff member's assignment is scoped to. */
  caseId: string;
  /** Workforce access token (aud aivo:workforce). */
  bearer: string;
  /** Single-use passkey step-up proof (scope user:impersonate) for this login. */
  stepUp: string;
}

/**
 * Open a fresh workforce login for an enrolled staff principal (the
 * launcher's stand-in for the workforce IdP round trip; see launcher.ts).
 */
export async function workforceSignIn(principal: string): Promise<WorkforceLogin> {
  const rt = certRuntime();
  const res = await fetch(`${rt.baseUrls.sidecar}/workforce-sign-in`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ principal }),
  });
  if (res.status !== 200) {
    throw new Error(`workforce sign-in for ${principal} failed: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as WorkforceLogin;
}

/** Headers for a support view-session start on the workforce case. */
export const viewSessionStartHeaders = (login: WorkforceLogin, operation: string): Record<string, string> => ({
  authorization: `Bearer ${login.bearer}`,
  "content-type": "application/json",
  "x-step-up-token": login.stepUp,
  "idempotency-key": `cert-view-${operation}-${Date.now()}`,
});

/**
 * A fresh single-use step-up proof for a platform principal and scope: the
 * launcher's stand-in for the passkey challenge (see launcher.ts). Only the
 * principal and scope pairs the launcher lists are issued; anything else
 * throws.
 */
export async function stepUpProof(principal: string, scope: string): Promise<string> {
  const rt = certRuntime();
  const res = await fetch(`${rt.baseUrls.sidecar}/step-up-proof`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ principal, scope }),
  });
  if (res.status !== 200) {
    throw new Error(`step-up proof for ${principal} (${scope}) failed: ${res.status} ${await res.text()}`);
  }
  return ((await res.json()) as { stepUp: string }).stepUp;
}

/** Append a machine-readable evidence record for the release report. */
export function recordEvidence(kind: string, data: Record<string, unknown>): void {
  const rt = certRuntime();
  const file = path.join(rt.evidenceDir, "journey-evidence.jsonl");
  fs.appendFileSync(file, `${JSON.stringify({ kind, at: new Date().toISOString(), ...data })}\n`);
}

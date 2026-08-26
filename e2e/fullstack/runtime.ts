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

/** Append a machine-readable evidence record for the release report. */
export function recordEvidence(kind: string, data: Record<string, unknown>): void {
  const rt = certRuntime();
  const file = path.join(rt.evidenceDir, "journey-evidence.jsonl");
  fs.appendFileSync(file, `${JSON.stringify({ kind, at: new Date().toISOString(), ...data })}\n`);
}

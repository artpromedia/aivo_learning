/**
 * Spec-side harness for the IX04 LMS-passback real-service stack.
 *
 * `startLmsStack()` spawns utils/lms-stack/launcher.ts as a child `tsx`
 * process (tsx from packages/db/node_modules — the repo-root `pnpm install`
 * must have run). The launcher migrates the target Postgres database and
 * boots the REAL identity-svc, tenant-svc and integration-svc apps on local
 * ports, with the stub LMS (LTI 1.3 platform + Google Classroom API) as a
 * sidecar behind the network seam. The handle gives the spec base URLs for
 * real HTTP, `sql()`, `signJwt()`, the stub LMS's state/controls, and the
 * on-demand REAL drains (learning-svc outbox → integration-svc intake;
 * integration-svc passback worker → the stub LMS).
 *
 * DATABASE_URL default: postgres://postgres:postgres@localhost:5432/
 * aivo_e2e_lms_passback (auto-created). Override with E2E_LMS_DATABASE_URL
 * (the lane runner points it at a scratch cluster).
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { allocatePorts } from "../ports";

const repoRoot = path.resolve(__dirname, "..", "..", "..");

export const DEFAULT_DATABASE_URL =
  process.env.E2E_LMS_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/aivo_e2e_lms_passback";

export const INTERNAL_SERVICE_TOKEN = "e2e-lms-passback-internal-token";
export const APP_URL = "https://app.aivo-e2e.example";
export const LMS_HOST = "lms.e2e-district.example";

export interface StubLmsState {
  issuer: string;
  clientId: string;
  deploymentId: string;
  registeredJwksUri: string | null;
  registrations: Array<{ body: Record<string, any>; authorization?: string }>;
  tokenGrants: Array<{ ok: boolean; reason?: string; scope?: string }>;
  lineItems: Array<{
    id: string;
    url: string;
    contextId: string;
    label: string;
    scoreMaximum: number;
    resourceId: string | null;
    tag: string | null;
    resourceLinkId: string;
    scores: Array<Record<string, unknown>>;
  }>;
  resourceLinks: Array<{ id: string; title: string; url: string; contextId: string; custom: Record<string, string>; lineItemId: string | null }>;
  platformRequests: Array<{ method: string; url: string }>;
  googleClassroom: {
    courseWork: Array<{
      id: string;
      courseId: string;
      body: Record<string, any>;
      submissions: Array<{ id: string; userId: string; assignedGrade?: number; draftGrade?: number; patches: Array<Record<string, any>> }>;
    }>;
    requests: Array<{ method: string; url: string; body: any }>;
  };
}

export interface LmsStack {
  identityUrl: string;
  tenantUrl: string;
  integrationUrl: string;
  sidecarUrl: string;
  internalToken: string;
  logs: string[];
  sql<T = Record<string, unknown>>(sqlText: string, params?: unknown[]): Promise<T[]>;
  signJwt(payload: Record<string, unknown>, expiresIn?: string): Promise<string>;
  stubState(): Promise<StubLmsState>;
  stubConfig(cfg: { failNextScores?: number; failNextPatches?: number; toolJwksUrl?: string | null; gcStudents?: Record<string, string[]> }): Promise<void>;
  signLaunch(nonce: string, input: Record<string, unknown>): Promise<string>;
  acceptDeepLink(jwt: string): Promise<{ status: number; json: any }>;
  privacyAudit(sentinels: string[]): Promise<{ inspected: number; offenders: Array<Record<string, string>> }>;
  completeLesson(input: Record<string, unknown>): Promise<{ enqueued: boolean; payload: Record<string, any> | null }>;
  drainLearningOutbox(): Promise<{ claimed: number; delivered: number; retried: number; deadLettered: number }>;
  drainPassback(nowOffsetMs?: number): Promise<Record<string, number | string>>;
  stop(): Promise<void>;
}

async function postJson(url: string, body: unknown): Promise<{ status: number; json: any }> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON */
  }
  return { status: res.status, json };
}

async function ok(url: string, body: unknown, what: string): Promise<any> {
  const { status, json } = await postJson(url, body);
  if (status !== 200) throw new Error(`sidecar ${what} failed (${status}): ${json?.error ?? ""} ${json?.detail ?? ""}`);
  return json;
}

export async function startLmsStack(): Promise<LmsStack> {
  const ports = await allocatePorts(["sidecar", "integration", "identity", "tenant"]);
  const jwtKeyDir = mkdtempSync(path.join(os.tmpdir(), "aivo-e2e-lms-jwt-"));
  const tsxBin = path.join(repoRoot, "packages/db/node_modules/.bin/tsx");
  const launcher = path.join(__dirname, "launcher.ts");
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV: "development",
    DATABASE_URL: DEFAULT_DATABASE_URL,
    INTERNAL_SERVICE_TOKEN,
    JWT_KEY_DIR: jwtKeyDir,
    E2E_SIDECAR_PORT: String(ports.sidecar),
    E2E_INTEGRATION_PORT: String(ports.integration),
    E2E_IDENTITY_PORT: String(ports.identity),
    E2E_TENANT_PORT: String(ports.tenant),
    E2E_LMS_HOST: LMS_HOST,
    E2E_APP_URL: APP_URL,
  };
  // Nothing inherited may point the stack at a real dependency.
  for (const k of ["REDIS_URL", "NATS_URL", "AUDIT_SVC_URL", "AI_SVC_URL", "LTI_LAUNCH_URL", "LTI_WEB_SESSION_EXCHANGE_URL"]) delete env[k];

  const logs: string[] = [];
  const child: ChildProcess = spawn(tsxBin, [launcher], { env, cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout!.on("data", (d) => logs.push(String(d)));
  child.stderr!.on("data", (d) => logs.push(String(d)));

  const sidecarUrl = `http://127.0.0.1:${ports.sidecar}`;
  const deadline = Date.now() + 300_000; // first run migrates the full chain
  let ready = false;
  let exited = false;
  child.on("exit", () => {
    exited = true;
  });
  while (Date.now() < deadline) {
    if (exited) break;
    if (logs.some((l) => l.includes("LMS_STACK_READY"))) {
      try {
        if ((await fetch(`${sidecarUrl}/health`)).ok) {
          ready = true;
          break;
        }
      } catch {
        /* not yet */
      }
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!ready) {
    child.kill("SIGTERM");
    throw new Error(`LMS stack failed to start (exited=${exited}). Launcher output:\n${logs.join("")}`);
  }

  return {
    identityUrl: `http://127.0.0.1:${ports.identity}`,
    tenantUrl: `http://127.0.0.1:${ports.tenant}`,
    integrationUrl: `http://127.0.0.1:${ports.integration}`,
    sidecarUrl,
    internalToken: INTERNAL_SERVICE_TOKEN,
    logs,
    async sql(sqlText, params) {
      return (await ok(`${sidecarUrl}/sql`, { sql: sqlText, params }, "/sql")).rows;
    },
    async signJwt(payload, expiresIn) {
      return (await ok(`${sidecarUrl}/sign-jwt`, { payload, expiresIn }, "/sign-jwt")).token;
    },
    async stubState() {
      return (await (await fetch(`${sidecarUrl}/stub-lms/state`)).json()) as StubLmsState;
    },
    async stubConfig(cfg) {
      await ok(`${sidecarUrl}/stub-lms/config`, cfg, "/stub-lms/config");
    },
    async signLaunch(nonce, input) {
      return (await ok(`${sidecarUrl}/stub-lms/sign-launch`, { nonce, input }, "/stub-lms/sign-launch")).idToken;
    },
    acceptDeepLink(jwt) {
      return postJson(`${sidecarUrl}/stub-lms/accept-deep-link`, { jwt });
    },
    async privacyAudit(sentinels) {
      return ok(`${sidecarUrl}/stub-lms/privacy-audit`, { sentinels }, "/stub-lms/privacy-audit");
    },
    async completeLesson(input) {
      return ok(`${sidecarUrl}/complete-lesson`, input, "/complete-lesson");
    },
    async drainLearningOutbox() {
      return ok(`${sidecarUrl}/drain-learning-outbox`, {}, "/drain-learning-outbox");
    },
    async drainPassback(nowOffsetMs) {
      return ok(`${sidecarUrl}/drain-lms-passback`, nowOffsetMs === undefined ? {} : { nowOffsetMs }, "/drain-lms-passback");
    },
    async stop() {
      child.kill("SIGTERM");
      await new Promise<void>((resolve) => {
        const t = setTimeout(() => {
          child.kill("SIGKILL");
          resolve();
        }, 5_000);
        child.on("exit", () => {
          clearTimeout(t);
          resolve();
        });
      });
    },
  };
}

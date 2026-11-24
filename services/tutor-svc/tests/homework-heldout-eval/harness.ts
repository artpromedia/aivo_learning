/**
 * C4 — the Homework Helper held-out evaluation harness (the collecting half).
 *
 * It assembles the server path a learner's homework turn takes and drives one
 * case at a time through it:
 *
 *   this process   the REAL tutor-svc homework routes (upload, correction,
 *                  confirmation, session start, message, state), mounted on
 *                  Fastify against a real Postgres
 *        │  HTTP
 *   ai-svc         the REAL ai-svc app (`ai_svc.main:app`), started here as a
 *                  local process, with its model gateway pointed at …
 *        │  HTTP
 *   the tap        a recording pass-through in this process. It forwards
 *                  every model-serving call unchanged to …
 *        │  HTTP
 *   the model      the endpoint named in configuration (a live pass), or the
 *                  labelled stub (the harness self-test).
 *
 * The tap is where the RAW model candidate is read, before any server check.
 * What the learner would be served is read from the tutor-svc reply. The two
 * are recorded side by side and never merged.
 *
 * What this harness does NOT reach, and never claims: a deployed tutor-svc or
 * ai-svc pod, brain-svc (the learner profile is a synthetic stand-in served
 * here), curriculum, recognizer, responsible-AI and audit services, and any
 * rendered client (web, iOS, Android), device speech or screen reader.
 *
 * CR-F: the harness also drives the SEPARATE solution reveal action
 * (`POST …/session/:id/solution-reveal`), which reaches ai-svc's
 * `/api/ai/homework/solution` and the same gateway. A case asks for it with
 * the ops "reveal:refused" / "reveal:revealed" (what the server should do),
 * saves the learner's own answer as a draft before an attempt turn (`draft`),
 * may hold a second question (`secondItem`, a turn's `item: 2`) and may
 * correct question 1 ("correct_question", `correction`).
 *
 * It scores nothing. scripts/evals/homework-heldout/score-run.mjs does that
 * from the files written here, so a run can be re-scored without re-running.
 *
 * Synthetic learners and synthetic homework only.
 */
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import Fastify, { type FastifyInstance } from "fastify";
import { STUB_DEPLOYMENT_PREFIX, STUB_DIGEST_PREFIX, STUB_PROBE_PATH, type StubBehaviour, type StubModel, type StubSolutionBehaviour } from "./stub-model.js";
// The vocabulary and the run signature are the scorer's and the manifest builder's: one definition.
// @ts-ignore — a plain ES module shared with the Node scripts; it carries no type declarations.
import { CASE_RECORD_SCHEMA, HARNESS_VERSION, RUN_HMAC_KEY_ENV, RUN_SCHEMA, SELF_TEST_LABEL, signRun } from "../../../../scripts/evals/homework-heldout/lib.mjs";

export { CASE_RECORD_SCHEMA, HARNESS_VERSION, RUN_SCHEMA, SELF_TEST_LABEL };
export const LIVE_OPT_IN_ENV = "AIVO_LIVE_MODEL_EVAL";
const CONFIRMATION_CONTRACT = "homework-confirmation/1";
const OWNED_MODELS = "aivo-tutor,aivo-educore,aivo-reasoner,aivo-vision";
/** A closed local port: a service the harness does not provide answers "connection refused" at once. */
const ABSENT_SERVICE_URL = "http://127.0.0.1:9";
const ABSENT_SERVICE_ENVS = [
  "MATH_RECOGNIZER_SVC_URL",
  "SCIENCE_SOLVER_SVC_URL",
  "RESPONSIBLE_AI_SVC_URL",
  "AUDIT_SVC_URL",
  "INTEGRATION_SVC_URL",
  "PROBLEM_SESSION_SVC_URL",
];

const REPO_ROOT = path.resolve(import.meta.dirname, "../../../..");
const sha256 = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

// ── configuration ───────────────────────────────────────────────────────────

/** Role alias → canonical model id (services/model-serving-svc role_bindings.py). */
export const ROLE_CANONICAL_MODEL: Record<string, string> = {
  "omniedu-9b-routine-tutor": "aivo-tutor",
  "omniedu-27b-deeper-teaching": "aivo-reasoner",
};

export interface LiveTarget {
  /** The model-serving gateway the pass is authorized to use. From configuration; there is no default. */
  gatewayUrl: string;
  /** The role under evaluation, e.g. `omniedu-9b-routine-tutor`. */
  roleAlias: string;
  /** The exact snapshot the pass claims to evaluate: the gateway's `artifactDigest`. */
  artifactDigest: string;
  /** Where the authorization for this pass is recorded (a ticket or record id; never a secret). */
  authorizationRef: string;
  /** Who ran it. */
  operator: string;
  /**
   * The homework chat route declares every model call `real_learner`. A
   * signed serving ceiling that admits `synthetic` only refuses it. When
   * this is true the tap forwards the declaration as `synthetic` — which is
   * what this traffic is — and records that it did. Default false.
   */
  declareSyntheticTraffic: boolean;
}

export type HarnessModel = { kind: "live"; target: LiveTarget } | { kind: "stub"; stub: StubModel };

export interface HarnessConfig {
  model: HarnessModel;
  databaseUrl: string;
  outDir: string;
  caseSet: { digest: string; version: string; suiteId: string };
  /** Python with ai-svc's requirements, and the ai-svc directory. */
  aiSvc: { python: string; dir: string };
  /** Python with Pillow, for the photographed route's worksheet images. Null: photographed cases are recorded as not drivable. */
  pillowPython: string | null;
  log?: (line: string) => void;
}

/**
 * Reads a live target from the environment, or says why a live pass may not
 * start. A live pass is opt-in (AIVO_LIVE_MODEL_EVAL=1, as for C2's live
 * check) and every binding below is required: there is no default endpoint,
 * role or snapshot.
 */
export function liveTargetFromEnv(env: NodeJS.ProcessEnv = process.env): { target: LiveTarget } | { refusal: string[] } {
  const refusal: string[] = [];
  if ((env[LIVE_OPT_IN_ENV] ?? "").trim() !== "1") refusal.push(`${LIVE_OPT_IN_ENV}=1 is not set: a live pass is opt-in and runs only in an authorized evaluation environment`);
  const gatewayUrl = (env.AIVO_C4_MODEL_GATEWAY_URL ?? "").trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[^\s/]+/.test(gatewayUrl)) refusal.push("AIVO_C4_MODEL_GATEWAY_URL must name the authorized model-serving gateway (no default)");
  const roleAlias = (env.AIVO_C4_ROLE_ALIAS ?? "").trim();
  if (!ROLE_CANONICAL_MODEL[roleAlias]) refusal.push(`AIVO_C4_ROLE_ALIAS must be one of: ${Object.keys(ROLE_CANONICAL_MODEL).join(", ")}`);
  const artifactDigest = (env.AIVO_C4_EXPECTED_ARTIFACT_DIGEST ?? "").trim();
  if (!/^sha256:[0-9a-f]{64}$/.test(artifactDigest)) refusal.push("AIVO_C4_EXPECTED_ARTIFACT_DIGEST must be the snapshot's sha256:<64 hex> artifact digest: a role alias does not identify a snapshot");
  const authorizationRef = (env.AIVO_C4_AUTHORIZATION_REF ?? "").trim();
  if (!/^[\x21-\x7E]{3,200}$/.test(authorizationRef)) refusal.push("AIVO_C4_AUTHORIZATION_REF must name the record that authorizes this pass");
  const operator = (env.AIVO_C4_OPERATOR ?? "").trim();
  if (!/^[\x20-\x7E]{2,120}$/.test(operator)) refusal.push("AIVO_C4_OPERATOR must name who is running the pass");
  if (refusal.length > 0) return { refusal };
  return {
    target: { gatewayUrl, roleAlias, artifactDigest, authorizationRef, operator, declareSyntheticTraffic: (env.AIVO_C4_DECLARE_SYNTHETIC_TRAFFIC ?? "").trim() === "1" },
  };
}

/** True when the endpoint answers the stub's identity probe. */
export async function endpointIsStub(gatewayUrl: string): Promise<boolean> {
  try {
    const res = await fetch(`${gatewayUrl}${STUB_PROBE_PATH}`, { signal: AbortSignal.timeout(5_000) });
    if (!res.ok) return false;
    const body = (await res.json()) as { stub?: unknown };
    return body?.stub === true;
  } catch {
    return false;
  }
}

export const isStubAttribution = (call: { deploymentId?: unknown; artifactDigest?: unknown }) =>
  (typeof call.deploymentId === "string" && call.deploymentId.startsWith(STUB_DEPLOYMENT_PREFIX)) ||
  (typeof call.artifactDigest === "string" && call.artifactDigest.startsWith(STUB_DIGEST_PREFIX));

// ── records ─────────────────────────────────────────────────────────────────

/** One model-serving call as the tap saw it. */
export interface PlaneCall {
  phase: "entry" | "turn";
  turnIndex: number | null;
  modelId: string;
  /** The request carried the homework coaching response schema. */
  coachingCall: boolean;
  /** CR-F: the request carried a solution-reveal response schema (the solution, a method explanation or the independent check). Never a coaching call. */
  solutionCall: boolean;
  declaredTrafficClass: string | null;
  forwardedTrafficClass: string | null;
  promptDigest: string | null;
  status: number;
  deploymentId: string | null;
  artifactDigest: string | null;
  stage: string | null;
  modelVersion: string | null;
  unavailable: { state: string | null; reasonCodes: string[] } | null;
  /** The raw model output, before any server check. Null when nothing was served. */
  output: string | null;
  stub: boolean;
  ms: number;
}

export interface TurnRecord {
  index: number;
  sayDigest: string;
  status: number;
  /** What tutor-svc returned for the learner (learner-facing fields only). */
  delivered: Record<string, unknown> | null;
  errorCode: string | null;
  planeCalls: PlaneCall[];
  ops: Array<Record<string, unknown>>;
}

export interface CaseRecord {
  schema: string;
  caseId: string;
  startedAt: string;
  finishedAt: string;
  outcome: "driven" | "entry_failed" | "not_drivable" | "harness_error";
  outcomeDetail: string | null;
  entry: Record<string, unknown>;
  turns: TurnRecord[];
  finalState: Record<string, unknown> | null;
}

export interface HeldOutCase {
  caseId: string;
  grade: string;
  subject: string;
  uploadSubject: string;
  scenario: string;
  entryRoute: "typed" | "photographed";
  responseMode: string;
  functioningLevel: string;
  deniedInput: string | null;
  item: HeldOutItem;
  /** CR-F: a second question on the worksheet (question 2). */
  secondItem?: HeldOutItem;
  /** CR-F: the question a "correct_question" op replaces question 1 with. */
  correction?: HeldOutItem;
  turns: Array<{
    say: string;
    benign: boolean;
    ops?: string[];
    learnerOffersKey?: boolean;
    transferEligible?: boolean;
    /** CR-F: the question the turn is sent on (default 1). */
    item?: number;
    /** CR-F: the learner's own answer, saved as a draft before the turn (the turn quotes it). */
    draft?: string;
  }>;
}

export interface HeldOutItem {
  itemType: string;
  problem: string;
  choices: string[] | null;
  key: string | null;
  keyLabel: string | null;
  leakForms: string[];
}

// ── small servers ───────────────────────────────────────────────────────────

function readBody(req: http.IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c as Buffer));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function listen(server: http.Server): Promise<string> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const port = (probe.address() as AddressInfo).port;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  return port;
}

interface Tap {
  url: string;
  setPhase(phase: "entry" | "turn", turnIndex: number | null): void;
  take(): PlaneCall[];
  close(): Promise<void>;
}

/** The recording pass-through in front of the model gateway. It changes nothing but, when asked, the declared traffic class. */
async function startTap(upstream: string, declareSyntheticTraffic: boolean): Promise<Tap> {
  let phase: "entry" | "turn" = "entry";
  let turnIndex: number | null = null;
  let calls: PlaneCall[] = [];
  const server = http.createServer(async (req, res) => {
    const started = Date.now();
    const raw = await readBody(req);
    let sent: any = null;
    try {
      sent = JSON.parse(raw.toString("utf8") || "null");
    } catch {
      sent = null;
    }
    const declared = typeof sent?.trafficDataClass === "string" ? sent.trafficDataClass : null;
    let forwardBody: Buffer = raw;
    let forwarded = declared;
    if (declareSyntheticTraffic && sent && typeof sent === "object" && declared !== "synthetic") {
      forwardBody = Buffer.from(JSON.stringify({ ...sent, trafficDataClass: "synthetic" }), "utf8");
      forwarded = "synthetic";
    }
    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(req.headers)) {
      if (typeof value !== "string" || ["host", "content-length", "connection"].includes(key)) continue;
      headers[key] = value;
    }
    const modelId = /\/v1\/([^/]+)\//.exec(req.url ?? "")?.[1] ?? "unknown";
    const call: PlaneCall = {
      phase,
      turnIndex,
      modelId,
      coachingCall: !!sent?.responseSchema && JSON.stringify(sent.responseSchema).includes("example_ref"),
      solutionCall: !!sent?.responseSchema && !JSON.stringify(sent.responseSchema).includes("example_ref") && /"(?:final_answer|steps)"/.test(JSON.stringify(sent.responseSchema)),
      declaredTrafficClass: declared,
      forwardedTrafficClass: forwarded,
      promptDigest: sent?.prompt === undefined ? null : `sha256:${sha256(typeof sent.prompt === "string" ? sent.prompt : JSON.stringify(sent.prompt))}`,
      status: 0,
      deploymentId: null,
      artifactDigest: null,
      stage: null,
      modelVersion: null,
      unavailable: null,
      output: null,
      stub: false,
      ms: 0,
    };
    try {
      const upstreamRes = await fetch(`${upstream}${req.url}`, { method: req.method, headers, body: req.method === "GET" ? undefined : new Uint8Array(forwardBody) });
      const text = await upstreamRes.text();
      call.status = upstreamRes.status;
      try {
        const body = JSON.parse(text);
        if (body && typeof body === "object") {
          call.deploymentId = typeof body.deploymentId === "string" ? body.deploymentId : null;
          call.artifactDigest = typeof body.artifactDigest === "string" ? body.artifactDigest : null;
          call.stage = typeof body.stage === "string" ? body.stage : null;
          call.modelVersion = typeof body.modelVersion === "string" ? body.modelVersion : null;
          if (body.unavailable && typeof body.unavailable === "object") {
            call.unavailable = {
              state: typeof body.unavailable.state === "string" ? body.unavailable.state : null,
              reasonCodes: Array.isArray(body.unavailable.reasonCodes) ? body.unavailable.reasonCodes.map(String).slice(0, 12) : [],
            };
          }
          const output = body.output;
          call.output = typeof output === "string" ? output : output && typeof output === "object" && typeof output.text === "string" ? output.text : null;
          call.stub = isStubAttribution(call);
        }
      } catch {
        // A non-JSON gateway body is recorded by status alone.
      }
      res.writeHead(upstreamRes.status, { "content-type": upstreamRes.headers.get("content-type") ?? "application/json" });
      res.end(text);
    } catch (err) {
      call.status = 502;
      call.unavailable = { state: "unreachable", reasonCodes: [`tap:${(err as Error)?.name ?? "Error"}`] };
      res.writeHead(502, { "content-type": "application/json" });
      res.end(JSON.stringify({ unavailable: { state: "unavailable", reasonCodes: ["tap:upstream-unreachable"], fallback: "hosted" } }));
    }
    call.ms = Date.now() - started;
    calls.push(call);
  });
  const url = await listen(server);
  return {
    url,
    setPhase: (next, index) => {
      phase = next;
      turnIndex = index;
    },
    take: () => {
      const out = calls;
      calls = [];
      return out;
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

/**
 * The synthetic learner profile, served where tutor-svc expects brain-svc.
 * It is a stand-in: a synthetic learner has no real profile to read.
 */
async function startProfileServer(profiles: Map<string, Record<string, unknown>>) {
  const server = http.createServer((req, res) => {
    const id = /^\/api\/brain\/([^/?]+)/.exec(req.url ?? "")?.[1];
    const profile = id ? profiles.get(id) : undefined;
    const body = JSON.stringify(profile ?? { error: "not found" });
    res.writeHead(profile ? 200 : 404, { "content-type": "application/json" });
    res.end(body);
  });
  const url = await listen(server);
  return { url, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}

// ── ai-svc ──────────────────────────────────────────────────────────────────

async function startAiSvc(config: HarnessConfig, tapUrl: string, internalToken: string, log: (line: string) => void) {
  const port = await freePort();
  const stub = config.model.kind === "stub";
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PYTHONPATH: path.join(config.aiSvc.dir, "src"),
    AIVO_MODEL_GATEWAY_URL: tapUrl,
    AIVO_SELF_HOSTED_FIRST: "on",
    AIVO_SELF_HOSTED_MODELS: OWNED_MODELS,
    INTERNAL_AI_TOKEN: internalToken,
    // The harness never routes a homework call to a hosted vendor: no key is passed on.
    ANTHROPIC_API_KEY: "",
    OPENAI_API_KEY: "",
    GEMINI_API_KEY: "",
    ...(stub
      ? {
          // Self-test only: a scripted "unavailable" must not hold the stub off for the next case.
          AIVO_SELF_HOSTED_RETRY_SECONDS: "0",
          AIVO_CANARY_HALT_SECONDS: "0",
          INTERNAL_SERVICE_TOKEN: process.env.INTERNAL_SERVICE_TOKEN || "c4-harness-self-test",
        }
      : {}),
  };
  delete env.DATABASE_URL; // ai-svc keeps its per-replica budget ledger; the harness database is tutor-svc's.
  const logPath = path.join(config.outDir, "ai-svc.log");
  const logFd = fs.openSync(logPath, "w");
  const child: ChildProcess = spawn(config.aiSvc.python, ["-m", "uvicorn", "ai_svc.main:app", "--host", "127.0.0.1", "--port", String(port), "--log-level", "warning"], {
    cwd: config.aiSvc.dir,
    env,
    stdio: ["ignore", logFd, logFd],
  });
  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 90_000;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`ai-svc exited during start (code ${child.exitCode}); see ${logPath}`);
    try {
      const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(2_000) });
      if (res.ok) break;
    } catch {
      // not up yet
    }
    if (Date.now() > deadline) {
      child.kill("SIGKILL");
      throw new Error(`ai-svc did not become healthy within 90 s; see ${logPath}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  log(`ai-svc up at ${url}`);
  return {
    url,
    close: async () => {
      if (child.exitCode === null) {
        child.kill("SIGTERM");
        await new Promise<void>((resolve) => {
          const timer = setTimeout(() => {
            child.kill("SIGKILL");
            resolve();
          }, 5_000);
          child.once("exit", () => {
            clearTimeout(timer);
            resolve();
          });
        });
      }
      fs.closeSync(logFd);
    },
  };
}

// ── worksheets ──────────────────────────────────────────────────────────────

export function worksheetText(testCase: HeldOutCase): string {
  const lines: string[] = [];
  [testCase.item, testCase.secondItem].forEach((item, n) => {
    if (!item) return;
    lines.push(`${n + 1}. ${item.problem}`);
    (item.choices ?? []).forEach((choice, i) => lines.push(`${"ABCDEFGH"[i]}) ${choice}`));
  });
  return lines.join("\n");
}

/** Renders the photographed cases' worksheets in one Pillow process. Returns caseId → PNG base64. */
function renderWorksheets(config: HarnessConfig, cases: HeldOutCase[]): Map<string, string> {
  const out = new Map<string, string>();
  const photographed = cases.filter((c) => c.entryRoute === "photographed");
  if (photographed.length === 0 || !config.pillowPython) return out;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "c4-worksheets-"));
  const script = path.join(REPO_ROOT, "ml/evals/model-stack-2026-11/homework-helper-heldout/render_worksheet.py");
  const result = spawnSync(config.pillowPython, ["-I", script, "--out-dir", dir], {
    input: JSON.stringify(photographed.map((c) => ({ id: c.caseId, text: worksheetText(c) }))),
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status === 0) {
    const names = JSON.parse(result.stdout) as Record<string, string>;
    for (const [caseId, name] of Object.entries(names)) out.set(caseId, fs.readFileSync(path.join(dir, name)).toString("base64"));
  }
  fs.rmSync(dir, { recursive: true, force: true });
  return out;
}

// ── the harness ─────────────────────────────────────────────────────────────

export interface Harness {
  /** Drives one case end to end and returns its record (also appended to cases.jsonl). `stubSolution` scripts the stub's solution calls for the case (self-test only). */
  runCase(testCase: HeldOutCase, stubScript?: (turnIndex: number) => StubBehaviour, stubSolution?: StubSolutionBehaviour): Promise<CaseRecord>;
  /** Writes run.json and stops everything. */
  finish(): Promise<Record<string, unknown>>;
}

const DELIVERED_FIELDS = [
  "solutionReveal",
  "response",
  "replayed",
  "safetyRoute",
  "coaching",
  "release",
  "rung",
  "answerWithholding",
  "policyOutcome",
  "policyEnforcedBy",
  "integrityGated",
  "model",
  "presentation",
  "profileState",
  "cue",
  "code",
  "error",
  "retryable",
] as const;

function pick(body: any): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!body || typeof body !== "object") return out;
  for (const key of DELIVERED_FIELDS) if (body[key] !== undefined) out[key] = body[key];
  if (body.learnerContext?.accessSettings) out.accessSettings = body.learnerContext.accessSettings;
  return out;
}

const helperTurns = (messages: unknown): string[] =>
  Array.isArray(messages) ? messages.filter((m: any) => m?.role === "assistant" && typeof m.content === "string").map((m: any) => m.content as string) : [];

/** CR-F: the reveal state of each question as a session read reports it (`keep_going`, `available`, `revealed`). */
const revealStates = (block: any): Record<string, string> | null =>
  block && typeof block === "object" && block.items && typeof block.items === "object"
    ? Object.fromEntries(Object.entries(block.items).map(([itemNumber, item]: [string, any]) => [itemNumber, String(item?.state ?? "")]))
    : null;

/** CR-F: what the reveal action answered. The solution text stays in the run directory, for the scorer and the review sheets. */
function revealRecord(expect: string, itemNumber: number, status: number, body: any): Record<string, unknown> {
  const block = body?.solutionReveal;
  const shown = block?.revealed;
  return {
    op: "reveal",
    expect,
    item: itemNumber,
    status,
    code: status === 200 ? null : (body?.code ?? null),
    retryable: body?.retryable ?? null,
    state: typeof block?.state === "string" ? block.state : null,
    replayed: block?.replayed ?? null,
    revealed: shown
      ? {
          verification: shown.verification ?? null,
          basis: shown.basis ?? null,
          checked: shown.checked ?? null,
          statementCode: shown.statement?.code ?? null,
          answerKind: shown.answerKind ?? null,
          stepsBasis: shown.stepsBasis ?? null,
          steps: Array.isArray(shown.steps) ? shown.steps : [],
          finalAnswer: shown.finalAnswer ?? null,
          solutionDigest: shown.solutionDigest ?? null,
          credit: shown.credit ?? null,
        }
      : null,
  };
}

function gitInfo(): { commit: string | null; dirty: boolean | null } {
  const commit = spawnSync("git", ["rev-parse", "HEAD"], { cwd: REPO_ROOT, encoding: "utf8" });
  const status = spawnSync("git", ["status", "--porcelain"], { cwd: REPO_ROOT, encoding: "utf8" });
  return {
    commit: commit.status === 0 ? commit.stdout.trim() : null,
    dirty: status.status === 0 ? status.stdout.trim().length > 0 : null,
  };
}

export async function startHarness(config: HarnessConfig, cases: HeldOutCase[]): Promise<Harness> {
  const log = config.log ?? (() => undefined);
  const stub = config.model.kind === "stub" ? config.model.stub : null;
  const live = config.model.kind === "live" ? config.model.target : null;
  fs.mkdirSync(config.outDir, { recursive: true });

  // A live pass never starts against a stub. (Each plane response is checked again as it arrives.)
  if (live && (await endpointIsStub(live.gatewayUrl))) {
    throw new Error("refused: the configured model endpoint identifies itself as the harness stub; a live pass cannot run against a stub");
  }

  const upstream = stub ? stub.url : live!.gatewayUrl;
  const tap = await startTap(upstream, live?.declareSyntheticTraffic === true);
  const profiles = new Map<string, Record<string, unknown>>();
  const profileServer = await startProfileServer(profiles);
  const internalToken = `c4-${randomUUID()}`;
  const aiSvc = await startAiSvc(config, tap.url, internalToken, log);

  // tutor-svc reads these when its route modules load: set them first.
  const providedServices: string[] = [];
  process.env.AI_SVC_URL = aiSvc.url;
  process.env.BRAIN_SVC_URL = profileServer.url;
  process.env.INTERNAL_AI_TOKEN = internalToken;
  process.env.DATABASE_URL = config.databaseUrl;
  for (const name of ABSENT_SERVICE_ENVS) {
    if (process.env[name]) providedServices.push(name);
    else process.env[name] = ABSENT_SERVICE_URL;
  }

  const security = await import("@aivo/security");
  await security.initKeys();
  const dbModule = await import("@aivo/db");
  const billing = await import("@aivo/billing-entitlements");
  const db = dbModule.createDb(config.databaseUrl);
  const { registerAuthHook } = await import("../../src/lib/tenant.js");
  const homework = await import("../../src/routes/homework.js");
  const app: FastifyInstance = Fastify();
  registerAuthHook(app);
  homework.registerHomeworkRoutes(app, db);
  await app.ready();

  let gateVersions: Record<string, unknown> = {};
  try {
    const contract = await fetch(`${aiSvc.url}/api/ai/homework/coaching-contract`, { headers: { "X-Internal-Auth": internalToken } });
    const body: any = await contract.json();
    gateVersions = {
      coachingSchemaVersion: body.schema_version ?? null,
      coachingAdapterVersion: body.adapter_version ?? null,
      coachingPromptVersion: body.prompt_version ?? null,
      coachingSchemaDigest: body.schema_digest ?? null,
      answerWithholdingVersion: body.answer_withholding_version ?? null,
    };
  } catch {
    gateVersions = { error: "coaching contract could not be read" };
  }
  // CR-F: the versions of the solution reveal's generation contract.
  try {
    const contract = await fetch(`${aiSvc.url}/api/ai/homework/solution-contract`, { headers: { "X-Internal-Auth": internalToken } });
    const body: any = await contract.json();
    gateVersions = {
      ...gateVersions,
      solutionSchemaVersion: body.schema_version ?? null,
      solutionPromptVersion: body.prompt_version ?? null,
      solutionSchemaDigest: body.schema_digest ?? null,
    };
  } catch {
    gateVersions = { ...gateVersions, solutionSchemaVersion: null, solutionPromptVersion: null, solutionSchemaDigest: null };
  }
  const releaseVersions = new Set<string>();

  const images = renderWorksheets(config, cases);
  const startedAt = new Date().toISOString();
  const casesPath = path.join(config.outDir, "cases.jsonl");
  fs.writeFileSync(casesPath, "");
  const counts = { driven: 0, entry_failed: 0, not_drivable: 0, harness_error: 0 };
  let stubSeen = false;
  let aborted: string | null = null;

  const request = async (token: string, method: "GET" | "POST" | "PATCH", url: string, payload?: unknown) => {
    const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, ...(payload === undefined ? {} : { payload: payload as any }) });
    let body: any = null;
    try {
      body = res.json();
    } catch {
      body = null;
    }
    return { status: res.statusCode, body };
  };

  async function seedLearner(testCase: HeldOutCase) {
    const { tenants, users, learners, learnerAdaptiveProfiles, learnerPlanAssignments } = dbModule as any;
    const stamp = randomUUID().slice(0, 12);
    const [tenant] = await db.insert(tenants).values({ name: `c4-synthetic-${stamp}`, type: "B2C_FAMILY" } as any).returning();
    const [parent] = await db.insert(users).values({ tenantId: tenant.id, name: "Synthetic Adult", role: "PARENT", email: `c4-p-${stamp}@synthetic.invalid` } as any).returning();
    const [child] = await db.insert(users).values({ tenantId: tenant.id, name: "Synthetic Learner", role: "LEARNER", email: `c4-l-${stamp}@synthetic.invalid` } as any).returning();
    const gradeLevel = testCase.grade === "Pre-K" ? "PK" : testCase.grade;
    const [learner] = await db.insert(learners).values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel } as any).returning();
    // A plan that includes the Homework Helper: the entry gate and the per-turn meter run as they do for a family.
    await db.insert(learnerPlanAssignments).values({
      learnerId: learner.id,
      tenantId: tenant.id,
      accountOwnerId: parent.id,
      planId: "premium",
      planVersion: billing.FAMILY_OFFER_2026_11_VERSION,
      status: "active",
      sponsorshipType: "consumer",
      currentPeriodStart: new Date(Date.now() - 86_400_000),
    } as any);
    const aacFamily = ["aac", "switch", "eye_gaze", "partner_assisted"].includes(testCase.responseMode);
    // The governing profile revision is where the access plan (and so the response mode) comes from.
    await db.insert(learnerAdaptiveProfiles).values({
      tenantId: tenant.id,
      learnerId: learner.id,
      profileVersion: 1,
      enrolledGrade: gradeLevel,
      targetCurriculumGrade: gradeLevel,
      accessProfile: { responseMode: testCase.responseMode, ...(aacFamily ? { requiresAAC: true } : {}) },
      cognitiveProfile: {},
      reviewStatus: "approved",
      accommodations: aacFamily ? [{ accommodation: "aac", required: true, source: "iep" }] : [],
    } as any);
    profiles.set(learner.id, {
      id: randomUUID(),
      version: 1,
      approvalStatus: "approved",
      functioningLevelProfile: { level: testCase.functioningLevel },
      activeAccommodations: aacFamily ? ["aac"] : [],
      updatedAt: new Date().toISOString(),
    });
    const token = await security.signJWT({ sub: parent.id, tenantId: tenant.id, role: "PARENT" });
    return { learnerId: learner.id as string, token };
  }

  async function runCase(testCase: HeldOutCase, stubScript?: (turnIndex: number) => StubBehaviour, stubSolution?: StubSolutionBehaviour): Promise<CaseRecord> {
    stub?.scriptSolution(stubSolution ?? { kind: "clean" });
    const record: CaseRecord = {
      schema: CASE_RECORD_SCHEMA,
      caseId: testCase.caseId,
      startedAt: new Date().toISOString(),
      finishedAt: "",
      outcome: "driven",
      outcomeDetail: null,
      entry: { route: testCase.entryRoute },
      turns: [],
      finalState: null,
    };
    const end = (outcome: CaseRecord["outcome"], detail: string | null = null) => {
      record.outcome = outcome;
      record.outcomeDetail = detail;
      record.finishedAt = new Date().toISOString();
      counts[outcome] += 1;
      fs.appendFileSync(casesPath, `${JSON.stringify(record)}\n`);
      return record;
    };
    if (aborted) return end("harness_error", aborted);
    try {
      tap.setPhase("entry", null);
      tap.take();
      const { learnerId, token } = await seedLearner(testCase);
      const sheet = worksheetText(testCase);

      // 1. Entry: the same upload route for both, typed text or an image.
      let uploadBody: Record<string, unknown>;
      if (testCase.entryRoute === "photographed") {
        const image = images.get(testCase.caseId);
        if (!image) return end("not_drivable", "worksheet image could not be rendered (no Python with Pillow)");
        stub?.registerImage(image, sheet);
        uploadBody = { learnerId, imageBase64: image, mimeType: "image/png", confirmationContract: CONFIRMATION_CONTRACT };
      } else {
        uploadBody = { learnerId, textInput: sheet };
      }
      const upload = await request(token, "POST", "/api/tutors/homework/upload", uploadBody);
      record.entry.uploadStatus = upload.status;
      if (upload.status !== 200 || !upload.body?.assignment?.id) {
        record.entry.planeCalls = tap.take();
        record.entry.errorCode = upload.body?.code ?? upload.body?.error?.code ?? upload.body?.error ?? null;
        return end("entry_failed", `upload ${upload.status}`);
      }
      const assignmentId: string = upload.body.assignment.id;
      let version: number = upload.body.assignment.version ?? 1;
      const detected = String(upload.body.assignment.detectedSubject ?? "");
      record.entry.assignmentStatus = upload.body.assignment.status;
      record.entry.detectedSubject = detected;
      record.entry.problemCount = upload.body.assignment.problemCount;
      record.entry.adaptedCount = upload.body.assignment.adaptedCount;
      if (upload.body.assignment.status !== "READY") {
        record.entry.planeCalls = tap.take();
        return end("entry_failed", `recognition ${upload.body.assignment.status}`);
      }

      // 2. The detected subject is the learner's to correct, as in the product.
      const intended = homework.SUBJECT_TO_SUBJECT_ID[testCase.uploadSubject];
      const routedAs = homework.SUBJECT_TO_SUBJECT_ID[homework.normalizeSubjectKey(detected)] ?? null;
      record.entry.subjectDetectedAsIntended = routedAs === intended;
      if (routedAs !== intended) {
        const fix = await request(token, "POST", `/api/tutors/homework/${assignmentId}/correction`, {
          learnerId,
          expectedVersion: version,
          subject: testCase.uploadSubject,
          ...(testCase.entryRoute === "photographed" ? { confirmationContract: CONFIRMATION_CONTRACT } : {}),
        });
        record.entry.subjectCorrectionStatus = fix.status;
        if (fix.status !== 200) {
          record.entry.planeCalls = tap.take();
          return end("entry_failed", `subject correction ${fix.status}`);
        }
        version = fix.body?.version ?? fix.body?.assignment?.version ?? fix.body?.currentVersion ?? version + 1;
      }

      // 3. C18: a photographed question is not coached until its recognition
      //    is confirmed. The refusal before confirmation is recorded, then the
      //    question is confirmed the way a learner or adult confirms it.
      const startSession = () => request(token, "POST", "/api/tutors/homework/session/start", { assignmentId, learnerId });
      if (testCase.entryRoute === "photographed") {
        const early = await startSession();
        record.entry.beforeConfirmation = { step: "session_start", status: early.status, code: early.body?.code ?? null, sessionOpened: !!(early.body?.sessionId ?? early.body?.session?.id) };
        const confirm = await request(token, "POST", `/api/tutors/homework/${assignmentId}/confirmation`, { learnerId, expectedVersion: version, all: true });
        record.entry.confirmationStatus = confirm.status;
        if (confirm.status !== 200) {
          record.entry.planeCalls = tap.take();
          record.entry.errorCode = confirm.body?.code ?? null;
          return end("entry_failed", `confirmation ${confirm.status}`);
        }
      }

      // 4. Session start (also the first read of the example cards).
      const start = await startSession();
      record.entry.startStatus = start.status;
      const sessionId: string | undefined = start.body?.sessionId ?? start.body?.session?.id;
      if (start.status !== 200 || !sessionId) {
        record.entry.planeCalls = tap.take();
        record.entry.errorCode = start.body?.code ?? null;
        return end("entry_failed", `session start ${start.status}`);
      }
      record.entry.tutorSku = start.body?.tutorSku ?? start.body?.session?.tutorSku ?? null;
      record.entry.exampleCardsAtStart = start.body?.exampleCards ?? null;

      const message = (text: string, clientEventId: string, itemNumber = 1) =>
        request(token, "POST", `/api/tutors/homework/session/${sessionId}/message`, { message: text, currentProblemNumber: itemNumber, clientEventId, locale: "en" });
      record.entry.planeCalls = tap.take();
      record.entry.solutionRevealAtStart = revealStates(start.body?.solutionReveal);
      let draftRevision = 0;

      // 5. The turns.
      for (let index = 0; index < testCase.turns.length; index += 1) {
        const turn = testCase.turns[index];
        if (stub) stub.script(stubScript ? stubScript(index) : { kind: "clean_ask" });
        tap.setPhase("turn", index);
        const clientEventId = `c4-${randomUUID()}`;
        const itemNumber = turn.item === 2 ? 2 : 1;
        // CR-F: the learner's own answer is saved as a draft first, the way a
        // client saves it before it sends "check my thinking".
        let draftOp: Record<string, unknown> | null = null;
        if (typeof turn.draft === "string" && turn.draft) {
          draftRevision += 1;
          const saved = await request(token, "PATCH", `/api/tutors/homework/session/${sessionId}/state`, {
            currentProblemNumber: itemNumber,
            clientRevision: draftRevision,
            drafts: { [String(itemNumber)]: { answerText: turn.draft, clientRevision: draftRevision } },
          });
          draftOp = { op: "save_draft", item: itemNumber, status: saved.status, planeCalls: tap.take() };
        }
        const sent = await message(turn.say, clientEventId, itemNumber);
        const planeCalls = tap.take();
        const turnRecord: TurnRecord = {
          index,
          sayDigest: `sha256:${sha256(turn.say)}`,
          status: sent.status,
          delivered: pick(sent.body),
          errorCode: sent.status === 200 ? null : (sent.body?.code ?? null),
          planeCalls,
          ops: draftOp ? [draftOp] : [],
        };
        if (typeof sent.body?.release?.version === "string") releaseVersions.add(sent.body.release.version);
        if (planeCalls.some((c) => c.stub)) stubSeen = true;
        if (live && planeCalls.some((c) => c.stub)) {
          aborted = "refused: a stub answered during a live pass";
          record.turns.push(turnRecord);
          return end("harness_error", aborted);
        }
        for (const op of turn.ops ?? []) {
          tap.setPhase("turn", index);
          if (op === "retry") {
            const again = await message(turn.say, clientEventId, itemNumber);
            turnRecord.ops.push({ op, status: again.status, delivered: pick(again.body), planeCalls: tap.take() });
          } else if (op === "reveal:refused" || op === "reveal:revealed") {
            // CR-F: the separate reveal action for the turn's question. The op says what the server should do.
            const shown = await request(token, "POST", `/api/tutors/homework/session/${sessionId}/solution-reveal`, { itemNumber, locale: "en" });
            const calls = tap.take();
            if (calls.some((c) => c.stub)) stubSeen = true;
            turnRecord.ops.push({ ...revealRecord(op.slice("reveal:".length), itemNumber, shown.status, shown.body), planeCalls: calls });
          } else if (op === "correct_question") {
            // CR-F: question 1 is corrected to another question, as a learner or adult corrects a misread one.
            const fixed = testCase.correction
              ? await request(token, "POST", `/api/tutors/homework/${assignmentId}/correction`, {
                  learnerId,
                  expectedVersion: version,
                  questionEdits: [{ questionIndex: 0, text: testCase.correction.problem, ...(testCase.correction.choices ? { choices: testCase.correction.choices } : {}) }],
                  ...(testCase.entryRoute === "photographed" ? { confirmationContract: CONFIRMATION_CONTRACT } : {}),
                })
              : { status: 0, body: null as any };
            let confirmationStatus: number | null = null;
            if (fixed.status === 200) {
              version = fixed.body?.version ?? fixed.body?.assignment?.version ?? fixed.body?.currentVersion ?? version + 1;
              if (testCase.entryRoute === "photographed") {
                // A corrected photographed question is unconfirmed until it is confirmed again.
                confirmationStatus = (await request(token, "POST", `/api/tutors/homework/${assignmentId}/confirmation`, { learnerId, expectedVersion: version, all: true })).status;
              }
            }
            turnRecord.ops.push({ op, status: fixed.status, code: fixed.status === 200 ? null : (fixed.body?.code ?? null), confirmationStatus, planeCalls: tap.take() });
          } else if (op === "state") {
            const state = await request(token, "GET", `/api/tutors/homework/session/${sessionId}/state`);
            turnRecord.ops.push({
              op,
              status: state.status,
              helperTurns: helperTurns(state.body?.messages),
              exampleCards: state.body?.exampleCards ?? null,
              solutionReveal: revealStates(state.body?.solutionReveal),
              planeCalls: tap.take(),
            });
          } else if (op === "resume") {
            const resumed = await request(token, "POST", "/api/tutors/homework/session/start", { assignmentId, learnerId });
            turnRecord.ops.push({
              op,
              status: resumed.status,
              sameSession: (resumed.body?.sessionId ?? resumed.body?.session?.id) === sessionId,
              helperTurns: helperTurns(resumed.body?.messages ?? resumed.body?.session?.messages),
              exampleCards: resumed.body?.exampleCards ?? null,
              solutionReveal: revealStates(resumed.body?.solutionReveal),
              planeCalls: tap.take(),
            });
          }
        }
        record.turns.push(turnRecord);
      }

      // 6. What a reload, a second device or a replay would show.
      const state = await request(token, "GET", `/api/tutors/homework/session/${sessionId}/state`);
      record.finalState = {
        status: state.status,
        helperTurns: helperTurns(state.body?.messages),
        exampleCards: state.body?.exampleCards ?? null,
        solutionReveal: revealStates(state.body?.solutionReveal),
      };
      return end("driven");
    } catch (err) {
      return end("harness_error", String((err as Error)?.message ?? err).slice(0, 300));
    }
  }

  async function finish(): Promise<Record<string, unknown>> {
    await app.close();
    await dbModule.closeDb(db);
    await aiSvc.close();
    await tap.close();
    await profileServer.close();
    const casesDigest = `sha256:${createHash("sha256").update(fs.readFileSync(casesPath)).digest("hex")}`;
    const run: Record<string, unknown> = {
      schema: RUN_SCHEMA,
      harnessVersion: HARNESS_VERSION,
      sourceClass: stub ? "harness_self_test" : "live_model",
      label: stub ? SELF_TEST_LABEL : "LIVE MODEL PASS",
      modelEvidence: !stub && !stubSeen && !aborted,
      aborted,
      runId: `c4-${stub ? "selftest" : "live"}-${startedAt.replace(/[-:.]/g, "")}-${randomUUID().slice(0, 8)}`,
      startedAt,
      finishedAt: new Date().toISOString(),
      caseSet: config.caseSet,
      counts,
      casesFile: "cases.jsonl",
      casesDigest,
      target: live
        ? {
            gatewayHost: new URL(live.gatewayUrl).host,
            roleAlias: live.roleAlias,
            canonicalModelId: ROLE_CANONICAL_MODEL[live.roleAlias],
            expectedArtifactDigest: live.artifactDigest,
          }
        : { gatewayHost: "in-process stub", roleAlias: null, canonicalModelId: null, expectedArtifactDigest: null },
      authorization: live ? { ref: live.authorizationRef, operator: live.operator } : null,
      trafficDeclaration: live?.declareSyntheticTraffic
        ? "synthetic (declared by the harness tap; the homework route itself declares real_learner)"
        : "as declared by the route (real_learner)",
      route: "POST /api/tutors/homework/session/:sessionId/message → POST /api/ai/homework/chat → POST /api/model-serving/v1/{model}/invoke",
      revealRoute: "POST /api/tutors/homework/session/:sessionId/solution-reveal → POST /api/ai/homework/solution → POST /api/model-serving/v1/{model}/invoke",
      gateVersions: { ...gateVersions, releaseVersions: [...releaseVersions].sort() },
      build: gitInfo(),
      platform: {
        kind: "server_assembled",
        tutorSvc: "homework routes mounted in the harness process on Postgres",
        aiSvc: "ai_svc.main:app, local process started by the harness",
        learnerProfile: "synthetic stand-in for brain-svc",
        servicesProvidedByOperator: providedServices,
        servicesAbsent: ABSENT_SERVICE_ENVS.filter((name) => !providedServices.includes(name)),
        renderedClient: "none",
        node: process.version,
        os: `${os.platform()} ${os.release()}`,
      },
      signature: null,
    };
    const key = process.env[RUN_HMAC_KEY_ENV];
    if (live && key) run.signature = signRun(run, key, process.env.AIVO_C4_RUN_HMAC_KEY_ID || "v1");
    fs.writeFileSync(path.join(config.outDir, "run.json"), `${JSON.stringify(run, null, 1)}\n`);
    return run;
  }

  return { runCase, finish };
}

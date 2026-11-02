/**
 * Spec-side harness for the IX03 journeys stack (contract §C.6).
 *
 * `startIx03Stack()` (called ONCE per lane by global-setup.ts) spawns
 * utils/ix03-stack/launcher.ts as a child `tsx` process (tsx from
 * packages/db/node_modules — the repo-root `pnpm install` must have run),
 * waits for `IX03_STACK_READY`, and writes e2e/ix03/output/stack.json.
 * Every spec then calls `ix03Stack()`, which reads that file and returns the
 * base URLs plus helpers that talk to the REAL services over HTTP and to the
 * launcher's local-only sidecar (SQL seeding/assertions, JWT minting, the
 * fake gateway's call log, the egress record, the stub Canvas).
 *
 * Playwright loads this file as CommonJS: no `import.meta` here (see
 * typecheck-guards.mjs). Helpers throw plain Errors (never `expect`) so the
 * global setup can use them too; specs assert on what they return.
 *
 * Helpers are HARNESS-owned (journeys request changes, never edit). Each spec
 * seeds its own tenant with unique run ids and never depends on another
 * spec's rows.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { createWriteStream, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { allocatePorts } from "../ports";

const repoRoot = path.resolve(__dirname, "..", "..", "..");

export const OUTPUT_DIR = process.env.IX03_OUTPUT_DIR ?? path.join(repoRoot, "e2e", "ix03", "output");
export const STACK_FILE = path.join(OUTPUT_DIR, "stack.json");
export const DEFAULT_DATABASE_URL =
  process.env.E2E_IX03_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/aivo_e2e_ix03";

export const INTERNAL_SERVICE_TOKEN = "e2e-ix03-internal-token";
export const INTERNAL_SERVICE_KEY = "e2e-ix03-internal-key";
export const INTERNAL_AI_TOKEN = "e2e-ix03-internal-ai-token";
export const CANVAS_HOST = process.env.E2E_CANVAS_HOST || "canvas.e2e-district.example";
export const CANVAS_TOKEN = "e2e-ix03-canvas-token";

/** Mirrors services/learning-svc/evals/cli.ts HOSTED_MODEL_ENV_VARS (the learning-loop gate). */
export const HOSTED_MODEL_ENV_VARS = [
  "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY",
  "GEMINI_API_KEY",
  "GOOGLE_API_KEY",
  "GROQ_API_KEY",
] as const;

/** The AIVO family — the only model ids the fake gateway (and AIVO) serves. */
export const AIVO_MODEL_IDS = ["aivo-educore", "aivo-tutor", "aivo-reasoner"] as const;

export interface Ix03StackInfo {
  familyUrl: string;
  learningUrl: string;
  tutorUrl: string;
  integrationUrl: string;
  brainUrl: string;
  aiSvcUrl: string;
  aiFrontUrl: string;
  gatewayUrl: string;
  sidecarUrl: string;
  canvasHost: string;
  databaseUrl: string;
  launcherPid: number | null;
}

export interface HttpResult {
  status: number;
  json: any;
}

export interface GatewayCall {
  at: string;
  modelId: string;
  kind: "leak" | "comply" | "unavailable" | "violation" | "rejected";
  promptSha256: string;
  promptBytes: number;
  trafficDataClass: string | null;
  returnedText: string | null;
  /** The output cap the caller asked for, or null. */
  maxNewTokens: number | null;
  /** Why a non-served call was not served (e.g. "output-cap:1500>1024"). */
  reason: string | null;
}

export interface EgressRecord {
  inProcess: Array<{ at: string; host: string; method: string }>;
  sentinel: Array<{ at: string; target: string }>;
}

export interface StubCanvasConfig {
  courses?: Array<{ id: string | number; name: string; courseCode?: string }>;
  gradingPeriods?: Array<{ id: string | number; title: string; startDate: string; endDate: string }>;
  enrollmentTerm?: { id: string | number; name: string; startDate: string | null; endDate: string | null } | null;
  timeZone?: string | null;
  events?: Array<{ id: string | number; title: string; date: string; allDay?: boolean; workflowState?: string }>;
}

export interface SeededUser {
  id: string;
  email: string;
  token: string;
}

export interface SeededDistrict {
  tenantId: string;
  schoolId: string;
  admin: SeededUser;
}

export interface SeededLearner {
  learnerId: string;
  learnerUserId: string;
  parent: SeededUser;
  /** The child's own LEARNER token (what the child's device carries). */
  learnerToken: string;
}

export interface CalendarTerm {
  term_number: number;
  title?: string | null;
  start_date: string;
  end_date: string;
}

export interface CalendarBreak {
  name?: string | null;
  kind?: string;
  start_date: string;
  end_date: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// lane boot (global setup only)
// ─────────────────────────────────────────────────────────────────────────────

export interface Ix03StackHandle {
  info: Ix03StackInfo;
  logs: string[];
  stop(): Promise<void>;
}

/** Boot the lane's stack and write stack.json. Called once, by global-setup.ts. */
export async function startIx03Stack(): Promise<Ix03StackHandle> {
  const hosted = HOSTED_MODEL_ENV_VARS.filter((k) => (process.env[k] ?? "").trim() !== "");
  if (hosted.length > 0) {
    throw new Error(`REFUSED — hosted-model configuration present: ${hosted.join(", ")}. Unset it before running the IX03 journeys.`);
  }
  mkdirSync(OUTPUT_DIR, { recursive: true });
  const ports = await allocatePorts(["sidecar", "family", "learning", "tutor", "integration", "brain", "aiSvc"]);
  const tmp = mkdtempSync(path.join(os.tmpdir(), "aivo-e2e-ix03-"));
  const jwtKeyDir = path.join(tmp, "jwt");
  mkdirSync(jwtKeyDir, { recursive: true });
  const tsxBin = path.join(repoRoot, "packages/db/node_modules/.bin/tsx");
  const launcher = path.join(__dirname, "launcher.ts");
  const url = (port: number) => `http://127.0.0.1:${port}`;

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV: "development",
    DATABASE_URL: DEFAULT_DATABASE_URL,
    INTERNAL_SERVICE_TOKEN,
    INTERNAL_SERVICE_KEY,
    INTERNAL_AI_TOKEN,
    JWT_KEY_DIR: jwtKeyDir,
    E2E_IX03_TMP: tmp,
    E2E_SIDECAR_PORT: String(ports.sidecar),
    E2E_FAMILY_PORT: String(ports.family),
    E2E_LEARNING_PORT: String(ports.learning),
    E2E_TUTOR_PORT: String(ports.tutor),
    E2E_INTEGRATION_PORT: String(ports.integration),
    E2E_BRAIN_PORT: String(ports.brain),
    E2E_AI_SVC_PORT: String(ports.aiSvc),
    E2E_CANVAS_HOST: CANVAS_HOST,
    E2E_CANVAS_TOKEN: CANVAS_TOKEN,
    BRAIN_SVC_URL: url(ports.brain),
    LEARNING_SVC_URL: url(ports.learning),
    FAMILY_SVC_URL: url(ports.family),
    TUTOR_SVC_URL: url(ports.tutor),
    INTEGRATION_SVC_URL: url(ports.integration),
    // Flags: the lane's OWN env (base configmaps keep all of these "false").
    // Classroom sync stays OFF fleet-wide here too — journey b turns it on per
    // tenant through a district override, which IS the D-29 mechanism.
    AIVO_FEATURE_HOLIDAY_PLANS: "true",
    AIVO_FEATURE_WHY_LESSON_PANEL: "true",
    AIVO_FEATURE_CLASSROOM_SYNC: "false",
    AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS: "false",
    AIVO_FEATURE_CLASSROOM_SYNC_FOCUS: "false",
    AIVO_FEATURE_CLASSROOM_SYNC_NOTIFICATIONS: "false",
    AIVO_FEATURE_CLASSROOM_SYNC_CALENDARS: "false",
    AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS: "false",
    AIVO_LESSON_SCRIPT_MODE: "llm_preferred",
    AIVO_DELIVERY_POLICY: "2",
  };
  // Nothing inherited may point the stack at a real dependency or a vendor.
  for (const k of [
    "REDIS_URL",
    "NATS_URL",
    "AUDIT_SVC_URL",
    "RESPONSIBLE_AI_SVC_URL",
    "CURRICULUM_SVC_URL",
    "AI_SVC_URL",
    "HTTP_PROXY",
    "HTTPS_PROXY",
    "http_proxy",
    "https_proxy",
    "ALL_PROXY",
    "all_proxy",
    "NODE_USE_ENV_PROXY",
    ...HOSTED_MODEL_ENV_VARS,
  ]) {
    delete env[k];
  }

  const logs: string[] = [];
  const logFile = createWriteStream(path.join(OUTPUT_DIR, "stack.log"), { flags: "w" });
  const child: ChildProcess = spawn(tsxBin, [launcher], { env, cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"] });
  const onData = (d: Buffer) => {
    const s = String(d);
    logs.push(s);
    logFile.write(s);
    if (process.env.IX03_STACK_VERBOSE === "1") process.stderr.write(s);
  };
  child.stdout!.on("data", onData);
  child.stderr!.on("data", onData);
  let exited = false;
  child.on("exit", () => {
    exited = true;
  });

  const sidecarUrl = url(ports.sidecar);
  const deadline = Date.now() + 420_000; // first run migrates the full Drizzle chain + two Python boots
  let ready = false;
  while (Date.now() < deadline && !exited) {
    if (logs.some((l) => l.includes("IX03_STACK_READY"))) {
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
    throw new Error(`IX03 stack failed to start (exited=${exited}). Launcher output:\n${logs.join("").slice(-12_000)}`);
  }

  const info: Ix03StackInfo = {
    familyUrl: url(ports.family),
    learningUrl: url(ports.learning),
    tutorUrl: url(ports.tutor),
    integrationUrl: url(ports.integration),
    brainUrl: url(ports.brain),
    aiSvcUrl: url(ports.aiSvc),
    aiFrontUrl: "",
    gatewayUrl: "",
    sidecarUrl,
    canvasHost: CANVAS_HOST,
    databaseUrl: DEFAULT_DATABASE_URL,
    launcherPid: child.pid ?? null,
  };
  const readyLine = logs.join("").split("\n").find((l) => l.includes("IX03_STACK_READY"));
  try {
    const parsed = JSON.parse(String(readyLine).slice(String(readyLine).indexOf("{")));
    info.aiFrontUrl = url(Number(parsed.aiFront));
    info.gatewayUrl = url(Number(parsed.gateway));
  } catch {
    /* the sidecar still answers; the two helper URLs are informational */
  }
  writeFileSync(STACK_FILE, JSON.stringify(info, null, 2));

  return {
    info,
    logs,
    async stop() {
      child.kill("SIGTERM");
      await new Promise<void>((resolve) => {
        const t = setTimeout(() => {
          child.kill("SIGKILL");
          resolve();
        }, 10_000);
        child.on("exit", () => {
          clearTimeout(t);
          resolve();
        });
        if (exited) {
          clearTimeout(t);
          resolve();
        }
      });
      logFile.end();
    },
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// spec-side handle
// ─────────────────────────────────────────────────────────────────────────────

export async function http(
  method: string,
  url: string,
  opts: { token?: string; serviceToken?: string; headers?: Record<string, string>; body?: unknown } = {},
): Promise<HttpResult> {
  const res = await fetch(url, {
    method,
    headers: {
      ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.serviceToken ? { "x-service-token": opts.serviceToken } : {}),
      ...(opts.headers ?? {}),
    },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text.slice(0, 2000) };
  }
  return { status: res.status, json };
}

const brief = (r: HttpResult) => JSON.stringify(r.json ?? null).slice(0, 600);

function must(r: HttpResult, ok: number[], what: string): HttpResult {
  if (!ok.includes(r.status)) throw new Error(`${what} → HTTP ${r.status}: ${brief(r)}`);
  return r;
}

/** Calendar day `offset` days from today (UTC), YYYY-MM-DD. */
export function isoDay(offset = 0, from: Date = new Date()): string {
  return new Date(from.getTime() + offset * 24 * 3600_000).toISOString().slice(0, 10);
}

/**
 * The calendar day in `tz` right now, YYYY-MM-DD. School-date decisions in
 * brain-svc are made in the learner's effective calendar timezone, never the
 * server's or UTC — a journey that seeds a calendar must date itself the
 * same way, or the UTC day runs ahead of the class's day every evening
 * (E2E #3695: a Monday 00:37 UTC run published "this week" from a Monday
 * Chicago had not reached, so the class had no active unit).
 */
export function dayIn(tz: string, at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** `day` (YYYY-MM-DD) plus `n` calendar days. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The Monday of `day`'s ISO week (brain-svc paces weeks Monday–Sunday). */
export function mondayOf(day: string): string {
  return addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
}

/** A unique, readable run tag for seeded names. */
export function runTag(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}

export interface Ix03Stack extends Ix03StackInfo {
  internalToken: string;
  sql<T = Record<string, any>>(sqlText: string, params?: unknown[]): Promise<T[]>;
  signJwt(payload: Record<string, unknown>, expiresIn?: string): Promise<string>;
  sidecarGet(route: string): Promise<any>;
  sidecarPost(route: string, body?: unknown): Promise<any>;
  gateway: {
    calls(): Promise<GatewayCall[]>;
    /** Chat reply mode, the chat marker (regex source) and the admission output cap (default 1024 = model-serving-svc's). */
    mode(next: { chat?: "leak" | "comply-parallel"; marker?: string; maxNewTokens?: number }): Promise<{ chat: string; marker: string; maxNewTokens: number }>;
    reset(): Promise<void>;
  };
  canvas: {
    configure(cfg: StubCanvasConfig): Promise<StubCanvasConfig>;
    requests(): Promise<Array<{ at: string; method: string; path: string }>>;
  };
  egress(): Promise<EgressRecord>;
}

/** The running lane's stack (stack.json written by global-setup.ts). */
export function ix03Stack(): Ix03Stack {
  let info: Ix03StackInfo;
  try {
    info = JSON.parse(readFileSync(STACK_FILE, "utf8")) as Ix03StackInfo;
  } catch (err: any) {
    throw new Error(`IX03 stack is not running (${STACK_FILE}: ${err?.message ?? err}) — run via \`pnpm e2e:ix03\``);
  }
  const sidecarPost = async (route: string, body: unknown = {}) => {
    const r = await http("POST", `${info.sidecarUrl}${route}`, { body });
    return must(r, [200], `sidecar ${route}`).json;
  };
  const sidecarGet = async (route: string) => must(await http("GET", `${info.sidecarUrl}${route}`), [200], `sidecar ${route}`).json;
  return {
    ...info,
    internalToken: INTERNAL_SERVICE_TOKEN,
    async sql(sqlText, params) {
      return (await sidecarPost("/sql", { sql: sqlText, params })).rows;
    },
    async signJwt(payload, expiresIn) {
      return (await sidecarPost("/sign-jwt", { payload, expiresIn })).token;
    },
    sidecarGet,
    sidecarPost,
    gateway: {
      calls: () => sidecarGet("/gateway/calls"),
      mode: (next) => sidecarPost("/gateway/mode", next),
      async reset() {
        await sidecarPost("/gateway/reset");
      },
    },
    canvas: {
      configure: (cfg) => sidecarPost("/canvas/config", cfg),
      requests: () => sidecarGet("/canvas/requests"),
    },
    egress: () => sidecarGet("/egress"),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// seed helpers — canonical rows that have no public creation API in the
// services under test. Everything curriculum-, calendar- and lesson-shaped
// goes through the REAL HTTP routes below instead.
// ─────────────────────────────────────────────────────────────────────────────

async function seedUser(stack: Ix03Stack, tenantId: string, role: string, name: string): Promise<SeededUser> {
  const email = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${randomUUID().slice(0, 8)}@e2e-ix03.test.local`;
  const [row] = await stack.sql<{ id: string }>(
    `INSERT INTO users (tenant_id, name, role, email, email_verified) VALUES ($1, $2, $3, $4, true) RETURNING id`,
    [tenantId, name, role, email],
  );
  const token = await stack.signJwt({ sub: row.id, role, tenantId, email, name });
  return { id: row.id, email, token };
}

/** A district tenant, one school and its district admin. */
export async function seedDistrict(stack: Ix03Stack, opts: { name?: string } = {}): Promise<SeededDistrict> {
  const name = opts.name ?? runTag("ix03-district");
  const [tenant] = await stack.sql<{ id: string }>(`INSERT INTO tenants (name, type) VALUES ($1, 'B2B_DISTRICT') RETURNING id`, [name]);
  const [school] = await stack.sql<{ id: string }>(`INSERT INTO schools (tenant_id, name, state, zip) VALUES ($1, $2, 'IL', '60601') RETURNING id`, [
    tenant.id,
    `${name} Elementary`,
  ]);
  const admin = await seedUser(stack, tenant.id, "DISTRICT_ADMIN", `${name} Admin`);
  return { tenantId: tenant.id, schoolId: school.id, admin };
}

export async function seedTeacher(stack: Ix03Stack, opts: { tenantId: string; schoolId?: string; name?: string }): Promise<SeededUser> {
  const teacher = await seedUser(stack, opts.tenantId, "TEACHER", opts.name ?? runTag("ix03-teacher"));
  if (opts.schoolId) await stack.sql(`UPDATE users SET school_id = $2 WHERE id = $1`, [teacher.id, opts.schoolId]);
  return teacher;
}

/** A classroom led by `teacherId` (classrooms.teacher_id is the lead-teacher authority). */
export async function seedClassroom(
  stack: Ix03Stack,
  opts: { tenantId: string; schoolId: string; teacherId: string; gradeLevel: string; subject: string; name?: string },
): Promise<string> {
  const [row] = await stack.sql<{ id: string }>(
    `INSERT INTO classrooms (tenant_id, school_id, name, grade_level, subject, teacher_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [opts.tenantId, opts.schoolId, opts.name ?? `Grade ${opts.gradeLevel} ${opts.subject} ${randomUUID().slice(0, 4)}`, opts.gradeLevel, opts.subject, opts.teacherId],
  );
  return row.id;
}

/**
 * A learner every lesson/tutor gate serves (rows as
 * services/learning-svc/tests/bx06-syllabus-steering.test.ts seeds them,
 * plus the governed approved revision tutor-svc's homework/chat resolve):
 * in-school learner with `curriculum_alignment.delivery_levels`, approved
 * brain state, learner profile, premium subscription, an ACCEPTED teacher
 * link to the classroom's lead teacher, a live classroom enrollment, and an
 * approved learner_adaptive_profiles revision.
 */
export async function seedServableLearner(
  stack: Ix03Stack,
  opts: {
    tenantId: string;
    schoolId: string;
    classroomId: string;
    gradeLevel: string;
    deliveryLevels: Record<string, string>;
    parentId?: string;
    name?: string;
    zip?: string;
  },
): Promise<SeededLearner> {
  const name = opts.name ?? runTag("ix03-learner");
  const parent = opts.parentId
    ? await (async () => {
        const [u] = await stack.sql<{ id: string; email: string }>(`SELECT id, email FROM users WHERE id = $1`, [opts.parentId]);
        return { id: u.id, email: u.email, token: await stack.signJwt({ sub: u.id, role: "PARENT", tenantId: opts.tenantId, email: u.email }) };
      })()
    : await seedUser(stack, opts.tenantId, "PARENT", `${name} Parent`);
  const childUser = await seedUser(stack, opts.tenantId, "LEARNER", `${name} (user)`);
  const alignment = { grade_band: opts.gradeLevel, delivery_levels: opts.deliveryLevels };
  const [learner] = await stack.sql<{ id: string }>(
    `INSERT INTO learners (tenant_id, user_id, parent_id, name, grade_level, schooling_mode, school_id, zip_code, curriculum_alignment)
     VALUES ($1, $2, $3, $4, $5, 'in_school', $6, $7, $8::jsonb) RETURNING id`,
    [opts.tenantId, childUser.id, parent.id, name, opts.gradeLevel, opts.schoolId, opts.zip ?? null, JSON.stringify(alignment)],
  );
  const learnerId = learner.id;
  const mastery = Object.fromEntries(Object.keys(opts.deliveryLevels).map((s) => [s, 0.5]));
  await stack.sql(
    `INSERT INTO brain_states (tenant_id, learner_id, mastery_levels, functioning_level_profile, active_accommodations, curriculum_alignment, approval_status, version)
     VALUES ($1, $2, $3::jsonb, '{"level":"STANDARD"}'::jsonb, '[]'::jsonb, $4::jsonb, 'approved', 1)`,
    [opts.tenantId, learnerId, JSON.stringify(mastery), JSON.stringify(alignment)],
  );
  await stack.sql(
    `INSERT INTO learner_profiles (learner_id, tenant_id, theta_placement, subject_thetas) VALUES ($1, $2, 0, $3::jsonb)`,
    [learnerId, opts.tenantId, JSON.stringify(Object.fromEntries(Object.keys(opts.deliveryLevels).map((s) => [s, 0])))],
  );
  await stack.sql(
    `INSERT INTO subscriptions (tenant_id, user_id, plan, stripe_status, current_period_end) VALUES ($1, $2, 'premium', 'active', now() + interval '30 days')`,
    [opts.tenantId, parent.id],
  );
  await stack.sql(
    `INSERT INTO learner_adaptive_profiles (tenant_id, learner_id, profile_version, enrolled_grade, target_curriculum_grade, access_profile, cognitive_profile, accommodations, review_status)
     VALUES ($1, $2, 1, $3, $3, '{}'::jsonb, '{}'::jsonb, '[]'::jsonb, 'approved')`,
    [opts.tenantId, learnerId, opts.gradeLevel],
  );
  const [room] = await stack.sql<{ teacher_id: string | null }>(`SELECT teacher_id FROM classrooms WHERE id = $1`, [opts.classroomId]);
  if (room?.teacher_id) {
    const [teacher] = await stack.sql<{ email: string }>(`SELECT email FROM users WHERE id = $1`, [room.teacher_id]);
    await stack.sql(
      `INSERT INTO learner_teachers (tenant_id, learner_id, teacher_email, teacher_user_id, invited_by, status, classroom_id, accepted_at)
       VALUES ($1, $2, $3, $4, $5, 'ACCEPTED', $6, now())`,
      [opts.tenantId, learnerId, teacher.email, room.teacher_id, parent.id, opts.classroomId],
    );
  }
  await stack.sql(`INSERT INTO classroom_enrollments (classroom_id, learner_id) VALUES ($1, $2)`, [opts.classroomId, learnerId]);
  const learnerToken = await stack.signJwt({ sub: childUser.id, role: "LEARNER", tenantId: opts.tenantId, learnerId });
  return { learnerId, learnerUserId: childUser.id, parent, learnerToken };
}

/** Publish a CLASSROOM calendar through brain-svc's REAL PUT (service token + body tenant_id → source 'manual'). */
export async function publishClassroomCalendar(
  stack: Ix03Stack,
  opts: { tenantId: string; classroomId: string; terms: CalendarTerm[]; breaks?: CalendarBreak[]; timezone?: string; name?: string },
): Promise<HttpResult> {
  return must(
    await http("PUT", `${stack.brainUrl}/api/brain/pacing/calendars/CLASSROOM/${opts.classroomId}`, {
      serviceToken: stack.internalToken,
      body: {
        name: opts.name ?? "Classroom calendar",
        timezone: opts.timezone ?? "America/Chicago",
        terms: opts.terms,
        breaks: opts.breaks ?? [],
        tenant_id: opts.tenantId,
      },
    }),
    [200],
    "brain PUT classroom calendar",
  );
}

/**
 * The teacher's syllabus upload through the REAL family-svc routes: upload
 * (pasted text) → the in-process parse job (ai-svc /parse-term on the
 * self-hosted path; the fake gateway answers 503 → heuristic parse) → the
 * NEEDS_REVIEW draft version (GET …/versions/:id body).
 */
export async function uploadClassSyllabus(
  stack: Ix03Stack,
  opts: { teacherToken: string; text: string; subject: string; gradeLevel: string; title?: string },
): Promise<{ versionId: string; documentId: string; version: any }> {
  const F = stack.familyUrl;
  const upload = must(
    await http("POST", `${F}/api/teacher/curriculum/documents`, {
      token: opts.teacherToken,
      body: {
        filename: "syllabus.txt",
        contentType: "text/plain",
        contentBase64: Buffer.from(opts.text, "utf8").toString("base64"),
        subject: opts.subject,
        gradeLevel: opts.gradeLevel,
        title: opts.title ?? `Grade ${opts.gradeLevel} ${opts.subject} syllabus`,
      },
    }),
    [201],
    "syllabus upload",
  );
  const documentId = String(upload.json.document.id);
  let versionId: string | null = null;
  let lastJob: any = null;
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline && !versionId) {
    const docs = must(await http("GET", `${F}/api/teacher/curriculum/documents`, { token: opts.teacherToken }), [200], "documents");
    const doc = (docs.json.documents as any[]).find((d) => d.id === documentId);
    lastJob = doc?.parseJob ?? null;
    if (lastJob?.status === "succeeded" && lastJob.resultVersionId) versionId = String(lastJob.resultVersionId);
    else if (lastJob?.status === "dead_letter") throw new Error(`syllabus parse dead-lettered: ${lastJob.lastError}`);
    else {
      // The upload's in-process kick normally finishes the job; drain any
      // job it missed (the durable row is the contract, as in production).
      await stack.sidecarPost("/family/run-parse-jobs");
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  if (!versionId) throw new Error(`syllabus parse did not finish within 90s (last job: ${JSON.stringify(lastJob)})`);
  const version = must(await http("GET", `${F}/api/teacher/curriculum/versions/${versionId}`, { token: opts.teacherToken }), [200], "version").json;
  return { versionId, documentId, version };
}

export interface OutboxDrain {
  claimed: number;
  delivered: number;
  retried: number;
  deadLettered: number;
  /** Every family-svc outbox row not yet delivered (any tenant), oldest first. */
  undelivered: Array<{ tenant_id: string | null; event_type: string; audience: string; status: string; attempts: number; last_error: string | null }>;
}

/**
 * Deliver family-svc's pending outbox rows now — what its 60 s drain cron
 * does in production (the lane runs no cron): `curriculum.*` publication
 * events reach brain-svc's /internal/curriculum-event, which applies them
 * and runs the curriculum_published pacing refresh.
 */
export function drainFamilyOutbox(stack: Ix03Stack): Promise<OutboxDrain> {
  return stack.sidecarPost("/family/drain-outbox");
}

/**
 * Publish a draft version to the classroom through the REAL route ([units PUT
 * first when given]; objective → skill mapping and brain-svc unit pacing run
 * inside publish), deliver the publication event to brain-svc (the outbox
 * drain), then read the teacher's mappings review payload.
 */
export async function publishVersionToClassroom(
  stack: Ix03Stack,
  opts: { teacherToken: string; versionId: string; classroomId: string; units?: unknown[]; effectiveFrom?: string },
): Promise<{ publish: any; mappings: any; outbox: OutboxDrain }> {
  const F = stack.familyUrl;
  const versionId = opts.versionId;
  if (opts.units) {
    must(
      await http("PUT", `${F}/api/teacher/curriculum/versions/${versionId}/units`, { token: opts.teacherToken, body: { units: opts.units } }),
      [200],
      "units PUT",
    );
  }
  const publish = must(
    await http("POST", `${F}/api/teacher/curriculum/versions/${versionId}/publish`, {
      token: opts.teacherToken,
      body: {
        classroomId: opts.classroomId,
        // No curriculum-svc in the lane: the codes stay unverified and the
        // teacher publishes without verified-standards claims (never "validated").
        acceptUnverifiedStandards: true,
        ...(opts.effectiveFrom ? { effectiveFrom: opts.effectiveFrom } : {}),
      },
    }),
    [200],
    "publish",
  ).json;
  const outbox = await drainFamilyOutbox(stack);
  const mappings = must(
    await http("GET", `${F}/api/teacher/curriculum/versions/${versionId}/mappings`, { token: opts.teacherToken }),
    [200],
    "mappings",
  ).json;
  return { publish, mappings, outbox };
}

/** Upload → parse → [units] → publish to the classroom → mappings (the two steps above). */
export async function publishClassSyllabus(
  stack: Ix03Stack,
  opts: {
    teacherToken: string;
    classroomId: string;
    text: string;
    subject: string;
    gradeLevel: string;
    title?: string;
    units?: unknown[];
    effectiveFrom?: string;
  },
): Promise<{ versionId: string; documentId: string; version: any; publish: any; mappings: any; outbox: OutboxDrain }> {
  const uploaded = await uploadClassSyllabus(stack, opts);
  const published = await publishVersionToClassroom(stack, { ...opts, versionId: uploaded.versionId });
  return { ...uploaded, ...published };
}

/** The teacher confirms one proposed objective → skill mapping (BX06 PATCH), then any event it queued is delivered. */
export async function confirmMapping(
  stack: Ix03Stack,
  teacherToken: string,
  versionId: string,
  objectiveId: string,
): Promise<HttpResult & { outbox: OutboxDrain }> {
  const res = await http("PATCH", `${stack.familyUrl}/api/teacher/curriculum/versions/${versionId}/mappings`, {
    token: teacherToken,
    body: { decisions: [{ objectiveId, action: "confirm" }] },
  });
  return { ...res, outbox: await drainFamilyOutbox(stack) };
}

export function getMappings(stack: Ix03Stack, teacherToken: string, versionId: string): Promise<HttpResult> {
  return http("GET", `${stack.familyUrl}/api/teacher/curriculum/versions/${versionId}/mappings`, { token: teacherToken });
}

/** The REAL Lesson Shell prepare route (learning-svc). */
export function prepareLesson(
  stack: Ix03Stack,
  opts: { token: string; learnerId: string; tutorSlug: string; mode?: "lesson" | "homework"; startFresh?: boolean },
): Promise<HttpResult> {
  return http("POST", `${stack.learningUrl}/api/learning/lesson-shell/prepare`, {
    token: opts.token,
    body: {
      learnerId: opts.learnerId,
      tutorSlug: opts.tutorSlug,
      mode: opts.mode ?? "lesson",
      ...(opts.startFresh ? { startFresh: true } : {}),
    },
  });
}

/** Answer every step with the server-held key (sidecar; A06 keeps it off the wire), then complete. */
export async function walkLessonToCompletion(stack: Ix03Stack, sessionId: string, token: string): Promise<any> {
  for (let guard = 0; guard < 120; guard++) {
    const state = await stack.sidecarPost("/lesson-shell-state", { sessionId });
    if (state.completedAt || state.stepIndex >= state.stepCount) break;
    must(
      await http("POST", `${stack.learningUrl}/api/learning/lesson-shell/${sessionId}/answer`, {
        token,
        body: {
          stepId: state.step.id,
          response: state.answer,
          hintsUsed: 0,
          inputMode: "tap",
          clientEventId: `ix03-${sessionId}-${state.step.id}-${guard}`,
        },
      }),
      [200],
      `answer ${state.step?.id}`,
    );
  }
  const done = must(await http("POST", `${stack.learningUrl}/api/learning/lesson-shell/${sessionId}/complete`, { token, body: {} }), [200], "complete");
  if (done.json?.status !== "COMPLETED") throw new Error(`lesson ${sessionId} did not complete: ${brief(done)}`);
  return done.json;
}

/**
 * Turn per-tenant flags on — the stored effect of the operator's
 * PATCH /api/admin/tenants/:tenantId/flags/:flagKey (district_settings.
 * feature_overrides, merged). The fleet env flags stay "false".
 * integration-svc caches overrides for 30 s: set them before the first read.
 */
export async function enableTenantFlags(stack: Ix03Stack, tenantId: string, flags: Record<string, boolean>): Promise<void> {
  await stack.sql(
    `INSERT INTO district_settings (tenant_id, feature_overrides) VALUES ($1, $2::jsonb)
     ON CONFLICT (tenant_id) DO UPDATE SET feature_overrides = COALESCE(district_settings.feature_overrides, '{}'::jsonb) || EXCLUDED.feature_overrides, updated_at = now()`,
    [tenantId, JSON.stringify(flags)],
  );
}

/**
 * A Canvas classwork connection to the stub instance: credentials sealed with
 * integration-svc's own envelope, then the REAL discovery route and the REAL
 * mapping-confirm route bind the course to the AIVO classroom. Requires
 * classroomSync on for the tenant (enableTenantFlags).
 */
export async function seedCanvasConnection(
  stack: Ix03Stack,
  opts: { tenantId: string; admin: SeededUser; classroomId: string; course: { id: string | number; name: string; courseCode?: string } },
): Promise<{ connectionId: string; externalCourseRowId: string; mappingId: string }> {
  const I = stack.integrationUrl;
  const { credentials } = await stack.sidecarPost("/integration/encrypt-credentials", { credentials: { apiToken: CANVAS_TOKEN } });
  const [conn] = await stack.sql<{ id: string }>(
    `INSERT INTO integration_connections (tenant_id, connector_id, connector_name, connector_type, status, credentials, config, connected_by, connected_at)
     VALUES ($1, 'canvas_lms', 'Canvas', 'lms', 'active', $2::jsonb, $3::jsonb, $4, now()) RETURNING id`,
    [opts.tenantId, JSON.stringify(credentials), JSON.stringify({ canvasUrl: `https://${stack.canvasHost}`, syncMode: "classwork" }), opts.admin.id],
  );
  await stack.canvas.configure({ courses: [opts.course] });
  must(await http("POST", `${I}/api/classroom-sync/connections/${conn.id}/discover`, { token: opts.admin.token, body: {} }), [200], "discover");
  const courses = must(await http("GET", `${I}/api/classroom-sync/connections/${conn.id}/courses`, { token: opts.admin.token }), [200], "courses").json;
  const course = (courses.courses as any[]).find((c) => String(c.externalId) === String(opts.course.id));
  if (!course) throw new Error(`discovery did not persist course ${opts.course.id}: ${JSON.stringify(courses).slice(0, 600)}`);
  let mappingId: string | null = course.mappings?.[0]?.id ?? null;
  if (!mappingId) {
    // No name-based suggestion for this course: the admin's "map to class"
    // starts from a PENDING row, which the REAL confirm route then binds.
    const [m] = await stack.sql<{ id: string }>(
      `INSERT INTO external_course_mappings (tenant_id, external_course_id, mapping_status) VALUES ($1, $2, 'PENDING') RETURNING id`,
      [opts.tenantId, course.id],
    );
    mappingId = m.id;
  }
  must(
    await http("POST", `${I}/api/classroom-sync/mappings/${mappingId}/confirm`, { token: opts.admin.token, body: { aivoClassId: opts.classroomId } }),
    [200],
    "mapping confirm",
  );
  return { connectionId: conn.id, externalCourseRowId: String(course.id), mappingId: String(mappingId) };
}

/** "Sync now" (instructional.full by default) — runs in-process through runInstructionalJob. */
export function runClassroomSync(
  stack: Ix03Stack,
  connectionId: string,
  adminToken: string,
  domain: "instructional.full" | "instructional.reconcile" | "instructional.delta" = "instructional.full",
): Promise<HttpResult> {
  return http("POST", `${stack.integrationUrl}/api/classroom-sync/connections/${connectionId}/sync`, {
    token: adminToken,
    body: { domain },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// wire-shape helpers shared by the journeys
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Key paths of a JSON value: objects contribute their keys, arrays collapse
 * to `[]` and are described by their FIRST element. Used to compare a live
 * body's shape with an IX01/IX03 frozen fixture.
 */
export function keyPaths(value: unknown, prefix = ""): string[] {
  if (Array.isArray(value)) return value.length ? keyPaths(value[0], `${prefix}[]`) : [`${prefix}[]`];
  if (value && typeof value === "object") {
    const out: string[] = [];
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const p = prefix ? `${prefix}.${k}` : k;
      out.push(p, ...keyPaths(v, p));
    }
    return out;
  }
  return [];
}

/** Paths present in both values' arrays-with-elements (an empty array cannot be described). */
export function comparableKeyPaths(live: unknown, fixture: unknown): { live: string[]; fixture: string[] } {
  const l = new Set(keyPaths(live));
  const f = new Set(keyPaths(fixture));
  const emptyIn = (set: Set<string>) => [...set].filter((p) => p.endsWith("[]") && ![...set].some((q) => q.startsWith(`${p}.`)));
  const cut = [...emptyIn(l), ...emptyIn(f)];
  const keep = (p: string) => !cut.some((c) => p.startsWith(`${c}.`));
  return { live: [...l].filter(keep).sort(), fixture: [...f].filter(keep).sort() };
}

/** Grade-gap language the child must never see (copy rule). */
export const GRADE_GAP_PATTERN = /below grade|grade \d+ level|behind/i;

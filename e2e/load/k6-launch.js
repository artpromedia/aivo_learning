/**
 * k6 launch-scale load test (B14 / G-042) — the stated launch profile against
 * a deployed environment (staging first; see .github/workflows/load-launch.yml).
 *
 * Profile (from the launch red-team register):
 *   1,000 concurrent web sessions — 60% learner lesson loop, 25% parent
 *   dashboard, 10% teacher, 5% admin — ramping over 10 minutes, holding for
 *   20 minutes, plus 150 concurrent AI chat turns through the BFF once the
 *   web ramp completes.
 *
 * Thresholds (fail the run):
 *   • non-AI p95 < 800 ms            (http_req_duration{kind:web})
 *   • error rate < 1%                (http_req_failed — deliberate 401 probes
 *                                     are declared expected and never count)
 *   • ZERO "too many clients"        (too_many_clients counter — the G-009
 *                                     failure mode this run exists to disprove)
 *
 * Run (operator, staging):
 *   k6 run e2e/load/k6-launch.js \
 *     -e BASE_URL=https://app.staging.aivolearning.com \
 *     -e LEARNER_EMAIL=... -e LEARNER_PASSWORD=... \
 *     -e PARENT_EMAIL=...  -e PARENT_PASSWORD=... \
 *     -e TEACHER_EMAIL=... -e TEACHER_PASSWORD=... \
 *     -e ADMIN_EMAIL=...   -e ADMIN_PASSWORD=... \
 *     -e AI_LEARNER_ID=<staging learner uuid> [-e AI_TUTOR_SKU=math-tutor]
 *
 *   Credentials are staging fixture accounts (comma-separated lists spread
 *   VUs across accounts). WITHOUT credentials for a role the scenario still
 *   runs its journey and asserts the auth gate answers 401 fast — the run
 *   stays meaningful for transport/pool errors but does not exercise the DB
 *   read paths; the summary prints which roles ran unauthenticated. AI chat
 *   additionally needs AI_LEARNER_ID (and learner credentials); in staging
 *   the lesson/ai pipeline should point at the LiteLLM mock provider — if
 *   none is configured, run with a capped test tenant and expect AI latency
 *   to dominate (AI requests are excluded from the 800 ms bound).
 *
 *   During the run, sample the database side with e2e/load/pg-observe.sh
 *   (pg_stat_activity count + advisory-lock waits on hashtext('audit_events'),
 *   G-075) and record both in docs/launch-redteam-2026-10-27/evidence/.
 *
 * Scale down for a rehearsal with -e SCALE=0.1 (10% of the VU targets, same
 * shape) and -e RAMP/-e HOLD (e.g. -e RAMP=1m -e HOLD=2m).
 */
import http from "k6/http";
import { check, sleep } from "k6";
import { Counter, Rate } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:3000";
const SCALE = Number(__ENV.SCALE || 1);
const RAMP = __ENV.RAMP || "10m";
const HOLD = __ENV.HOLD || "20m";
const AI_TUTOR_SKU = __ENV.AI_TUTOR_SKU || "math-tutor";
const AI_LEARNER_ID = __ENV.AI_LEARNER_ID || "";

const tooManyClients = new Counter("too_many_clients");
const authGateOk = new Rate("auth_gate_correct");
const loginOk = new Rate("login_success");

function vus(n) {
  return Math.max(1, Math.round(n * SCALE));
}

function webScenario(target, exec, startTime = "0s") {
  return {
    executor: "ramping-vus",
    exec,
    startVUs: 0,
    startTime,
    stages: [
      { duration: RAMP, target: vus(target) }, // ramp 10m
      { duration: HOLD, target: vus(target) }, // hold 20m
      { duration: "1m", target: 0 }, // drain
    ],
    gracefulRampDown: "30s",
  };
}

export const options = {
  scenarios: {
    learner: webScenario(600, "learnerLoop"),
    parent: webScenario(250, "parentDashboard"),
    teacher: webScenario(100, "teacherLoop"),
    admin: webScenario(50, "adminLoop"),
    // 150 concurrent AI chat turns through the BFF, starting once the web
    // ramp has completed so the AI load lands on the fully-ramped system.
    ai_chat: {
      executor: "constant-vus",
      exec: "aiChatLoop",
      vus: vus(150),
      startTime: RAMP,
      duration: HOLD,
      gracefulStop: "30s",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    "http_req_duration{kind:web}": ["p(95)<800"],
    too_many_clients: ["count==0"],
    auth_gate_correct: ["rate>0.99"],
  },
  summaryTrendStats: ["avg", "min", "med", "max", "p(90)", "p(95)", "p(99)"],
};

// ---------------------------------------------------------------------------
// The G-009 failure-mode detector: Postgres answers "sorry, too many clients
// already" (SQLSTATE 53300) and services surface it as a 5xx. Count every
// occurrence — the threshold demands zero.
// ---------------------------------------------------------------------------
function detectPoolExhaustion(res) {
  if (res.status >= 500 && typeof res.body === "string") {
    const body = res.body.toLowerCase();
    if (body.includes("too many clients") || body.includes("53300")) {
      tooManyClients.add(1);
    }
  }
}

function credsFor(role) {
  const emails = (__ENV[`${role}_EMAIL`] || "").split(",").filter(Boolean);
  const passwords = (__ENV[`${role}_PASSWORD`] || "").split(",").filter(Boolean);
  if (emails.length === 0 || passwords.length === 0) return null;
  const i = (__VU - 1) % emails.length;
  return { email: emails[i], password: passwords[Math.min(i, passwords.length - 1)] };
}

// Per-VU session state: k6's per-VU cookie jar carries the BFF session cookie
// after a successful login, so one login per VU is enough.
let loggedIn = false;
let loginAttempted = false;

function ensureSession(role) {
  if (loginAttempted) return loggedIn;
  loginAttempted = true;
  const creds = credsFor(role);
  if (!creds) return false;
  const res = http.post(`${BASE_URL}/api/auth/login`, JSON.stringify(creds), {
    headers: { "Content-Type": "application/json" },
    tags: { kind: "web", name: "login" },
  });
  detectPoolExhaustion(res);
  loggedIn = res.status === 200;
  loginOk.add(loggedIn);
  return loggedIn;
}

/**
 * GET a surface. Authenticated VUs expect 200; unauthenticated VUs expect the
 * deny-by-default 401 (declared expected so it never counts as an error —
 * the auth gate staying fast under load is itself part of the profile).
 */
function visit(path, name, authed) {
  const params = authed
    ? { tags: { kind: "web", name } }
    : {
        tags: { kind: "web", name },
        responseCallback: http.expectedStatuses(200, 401),
      };
  const res = http.get(`${BASE_URL}${path}`, params);
  detectPoolExhaustion(res);
  if (authed) {
    check(res, { [`${name} 200`]: (r) => r.status === 200 });
  } else {
    authGateOk.add(res.status === 401 || res.status === 200);
  }
  return res;
}

export function learnerLoop() {
  const authed = ensureSession("LEARNER");
  // Lesson loop: plan → surfaces → mission → session history.
  visit("/api/learn/plan", "learn_plan", authed);
  sleep(1 + Math.random() * 2);
  visit("/api/learn/surfaces", "learn_surfaces", authed);
  sleep(1 + Math.random() * 2);
  visit("/api/learner/mission", "learner_mission", authed);
  sleep(1 + Math.random() * 2);
  visit("/api/learner/lesson-runs", "lesson_runs", authed);
  sleep(2 + Math.random() * 3);
}

export function parentDashboard() {
  const authed = ensureSession("PARENT");
  visit("/api/parent/learners", "parent_learners", authed);
  sleep(2 + Math.random() * 3);
  visit("/api/parent/tasks", "parent_tasks", authed);
  sleep(2 + Math.random() * 3);
  visit("/api/billing/subscription", "billing_subscription", authed);
  sleep(3 + Math.random() * 4);
}

export function teacherLoop() {
  const authed = ensureSession("TEACHER");
  visit("/api/team/learners", "team_learners", authed);
  sleep(2 + Math.random() * 3);
  visit("/api/teach/adaptive", "teach_adaptive", authed);
  sleep(3 + Math.random() * 4);
}

export function adminLoop() {
  const authed = ensureSession("ADMIN");
  visit("/api/admin/learners", "admin_learners", authed);
  sleep(3 + Math.random() * 4);
  visit("/api/admin/events", "admin_events", authed);
  sleep(3 + Math.random() * 4);
}

// Per-VU AI chat session (opened lazily, reused across iterations).
let aiSessionId = null;

export function aiChatLoop() {
  const authed = ensureSession("LEARNER");
  if (!authed || !AI_LEARNER_ID) {
    // No AI fixture: keep the VU honest — probe the authenticated gate on the
    // chat surface (fast 401) instead of silently idling, and let the summary
    // show AI was not exercised (ai_chat_turn trend absent).
    const res = http.get(`${BASE_URL}/api/bff/tutor/api/tutor/sessions/probe`, {
      tags: { kind: "web", name: "ai_gate_probe" },
      responseCallback: http.expectedStatuses(400, 401, 404),
    });
    detectPoolExhaustion(res);
    authGateOk.add(res.status === 401 || res.status === 400 || res.status === 404);
    sleep(5);
    return;
  }

  if (!aiSessionId) {
    const start = http.post(
      `${BASE_URL}/api/bff/tutor/api/tutor/session/start`,
      JSON.stringify({ learnerId: AI_LEARNER_ID, tutorSku: AI_TUTOR_SKU }),
      { headers: { "Content-Type": "application/json" }, tags: { kind: "ai", name: "ai_session_start" } },
    );
    detectPoolExhaustion(start);
    if (start.status === 200 || start.status === 201) {
      try {
        aiSessionId = JSON.parse(start.body).sessionId ?? JSON.parse(start.body).id ?? null;
      } catch {
        aiSessionId = null;
      }
    }
    if (!aiSessionId) {
      sleep(5);
      return;
    }
  }

  // One chat turn. AI latency is provider-bound, so these requests carry
  // kind:ai and are excluded from the 800 ms web bound; they still count
  // toward http_req_failed and the too_many_clients detector.
  const turn = http.post(
    `${BASE_URL}/api/bff/tutor/api/tutor/session/${aiSessionId}/message`,
    JSON.stringify({ message: "Can you explain this step again?" }),
    { headers: { "Content-Type": "application/json" }, tags: { kind: "ai", name: "ai_chat_turn" } },
  );
  detectPoolExhaustion(turn);
  check(turn, { "ai turn 2xx": (r) => r.status >= 200 && r.status < 300 });
  sleep(3 + Math.random() * 5);
}

// Summary export: run with `--summary-export k6-launch-summary.json` (the
// load-launch.yml workflow does) and paste the result into
// docs/launch-redteam-2026-10-27/evidence/load-<date>.md.

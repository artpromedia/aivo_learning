/**
 * k6 model-concurrency ladder (ADR 0023) — REAL generations held in flight,
 * stepped through the pilot sizing matrix. This is what "can the GPU fleet
 * carry simultaneous classrooms" means; logged-in WebSockets and learners
 * parked on a lesson page do not count and are not what this drives.
 *
 * Each VU keeps exactly ONE generation in flight (no think-time sleep), so
 * active VUs == concurrent active generations:
 *
 *   25   normal family traffic
 *   50   small multi-school peak
 *   100  expected pilot peak
 *   200  classroom burst (a teacher starts the whole class at once)
 *   300  failure/overflow probe — OPT-IN (OVERFLOW=1) and excluded from
 *        thresholds: it exists to OBSERVE saturation behavior (queueing,
 *        shed, overflow spillover), not to be green.
 *
 * Targets (never production bindings — run against staging):
 *   gateway (default) — the full path through model-serving-svc:
 *     BASE_URL=https://<staging-gateway> SERVICE_TOKEN=… MODEL_ID=aivo-educore \
 *       k6 run e2e/load/k6-model-concurrency.js
 *   runtime — one Runpod replica directly (isolates GPU capacity from the
 *   gateway hop; URL carries the adapter's path secret):
 *     TARGET=runtime RUNTIME_URL=https://<pod>-8000.proxy.runpod.net/t/<token> \
 *       k6 run e2e/load/k6-model-concurrency.js
 *
 * Thresholds are INITIAL bounds, not a measured baseline. Repo convention
 * (see k6-smoke.js history): measure on the real fleet first, then pin
 * ~1.5× the measured p95 so a genuine cliff reddens the run and noise does
 * not. Until then: <2% failures and a wide p95 that catches only gross
 * saturation (a 7B/8B model emitting ~128 tokens should sit far under it
 * at the 25–100 stages).
 */
import http from "k6/http";
import { check } from "k6";
import { Trend, Rate, Counter } from "k6/metrics";

const TARGET = __ENV.TARGET || "gateway";
const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:8005";
const MODEL_ID = __ENV.MODEL_ID || "aivo-educore";
const SERVICE_TOKEN = __ENV.SERVICE_TOKEN || "";
const RUNTIME_URL = (__ENV.RUNTIME_URL || "").replace(/\/$/, "");
const MAX_NEW_TOKENS = Number(__ENV.MAX_NEW_TOKENS || 128);
const HOLD = __ENV.HOLD || "3m"; // per-plateau hold
const RAMP = __ENV.RAMP || "1m"; // ramp between plateaus

const generationLatency = new Trend("generation_latency", true);
const generationOk = new Rate("generation_ok");
const completionTokens = new Counter("completion_tokens");

const ladderStages = [25, 50, 100, 200].flatMap((target) => [
  { duration: RAMP, target },
  { duration: HOLD, target },
]);

// "2m30s"-style k6 durations aren't supported here — one unit per env var.
function seconds(duration) {
  const match = /^(\d+)(s|m|h)$/.exec(duration);
  if (!match) throw new Error(`unsupported duration: ${duration} (use e.g. 90s or 3m)`);
  return Number(match[1]) * { s: 1, m: 60, h: 3600 }[match[2]];
}
// The overflow probe starts only after the ladder has fully drained,
// whatever RAMP/HOLD were overridden to.
const overflowStart = `${4 * (seconds(RAMP) + seconds(HOLD)) + 90}s`;

export const options = {
  scenarios: {
    ladder: {
      executor: "ramping-vus",
      startVUs: 1,
      stages: [...ladderStages, { duration: "30s", target: 0 }],
      gracefulRampDown: "60s",
      tags: { phase: "ladder" },
    },
    ...(__ENV.OVERFLOW === "1"
      ? {
          overflow: {
            executor: "ramping-vus",
            startVUs: 0,
            // Starts after the ladder drains; observational only (see header).
            startTime: overflowStart,
            stages: [
              { duration: RAMP, target: 300 },
              { duration: HOLD, target: 300 },
              { duration: "30s", target: 0 },
            ],
            gracefulRampDown: "60s",
            tags: { phase: "overflow" },
          },
        }
      : {}),
  },
  thresholds: {
    // Scoped to the ladder — the overflow probe is allowed to hurt.
    "generation_ok{phase:ladder}": ["rate>0.98"],
    "http_req_failed{phase:ladder}": ["rate<0.02"],
    "generation_latency{phase:ladder}": ["p(95)<15000"],
  },
};

export default function () {
  // Vary the problem per iteration so KV-prefix caching cannot flatter the
  // numbers — every request is a distinct real generation. Synthetic content
  // only; a load test never carries learner data.
  const a = (__VU * 7 + __ITER * 13) % 90 + 10;
  const b = (__VU * 11 + __ITER * 5) % 90 + 10;
  const prompt =
    `You are a patient math tutor. A student asks: what is ${a} times ${b}? ` +
    `Walk through the multiplication step by step, then state the answer.`;
  const body = { prompt, maxNewTokens: MAX_NEW_TOKENS, temperature: 0.7 };

  const [url, headers] =
    TARGET === "runtime"
      ? [`${RUNTIME_URL}/invoke`, { "content-type": "application/json" }]
      : [
          `${BASE_URL}/api/model-serving/v1/${MODEL_ID}/invoke`,
          { "content-type": "application/json", "x-service-token": SERVICE_TOKEN },
        ];

  const res = http.post(url, JSON.stringify(body), {
    headers,
    timeout: "120s",
    tags: { name: `invoke-${TARGET}` },
  });

  let text = "";
  let tokens = 0;
  if (res.status === 200) {
    const parsed = res.json();
    // Gateway wraps the runtime reply under `output`; the runtime answers flat.
    const output = parsed.output || parsed;
    text = output.text || "";
    tokens = (output.usage && output.usage.completionTokens) || 0;
  }

  const ok = check(res, {
    "status 200": (r) => r.status === 200,
    "non-empty generation": () => text.length > 0,
  });
  generationOk.add(ok);
  generationLatency.add(res.timings.duration);
  if (tokens > 0) completionTokens.add(tokens);
}

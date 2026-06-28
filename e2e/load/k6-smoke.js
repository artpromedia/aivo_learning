/**
 * k6 load smoke (B3) — a small, fast performance gate for the AIVO BFF.
 *
 * Not a soak/stress test: it drives a steady trickle of traffic at the cheap,
 * always-available read surfaces and FAILS the run if latency or error-rate
 * thresholds regress. Wire it into CI after the stack is up so a perf cliff is
 * caught as a red build rather than in production.
 *
 * Run locally (needs the k6 binary, https://k6.io):
 *   BASE_URL=http://127.0.0.1:3000 k6 run e2e/load/k6-smoke.js
 *
 * Thresholds (tune as the baseline is measured on CI hardware):
 *   • http_req_failed   < 1%      — virtually no 5xx / transport errors
 *   • http_req_duration  p95<500ms, p99<1200ms across all checks
 *   • health_latency     p95<250ms — the liveness path must stay snappy
 */
import http from "k6/http";
import { check, sleep } from "k6";
import { Trend, Rate } from "k6/metrics";

const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:3000";

const healthLatency = new Trend("health_latency", true);
const authGateOk = new Rate("auth_gate_correct");

export const options = {
  scenarios: {
    smoke: {
      executor: "ramping-vus",
      startVUs: 1,
      stages: [
        { duration: "10s", target: 5 }, // warm up
        { duration: "30s", target: 5 }, // hold
        { duration: "5s", target: 0 }, // ramp down
      ],
      gracefulRampDown: "5s",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500", "p(99)<1200"],
    health_latency: ["p(95)<250"],
    auth_gate_correct: ["rate>0.99"],
  },
};

export default function () {
  // 1. Liveness — must be fast and always 200.
  const health = http.get(`${BASE_URL}/api/health`, { tags: { name: "health" } });
  healthLatency.add(health.timings.duration);
  check(health, { "health 200": (r) => r.status === 200 });

  // 2. Deny-by-default — a protected read with no session must be 401, fast.
  //    This keeps the security gate on the perf radar (a 200 here = regression).
  const protectedRes = http.get(`${BASE_URL}/api/brain/master`, { tags: { name: "protected" } });
  authGateOk.add(protectedRes.status === 401);
  check(protectedRes, { "protected 401": (r) => r.status === 401 });

  sleep(1);
}

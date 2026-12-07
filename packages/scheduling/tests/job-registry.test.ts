/**
 * X13 and round four (lane Q): pins JOB_REGISTRY against the jobs the
 * services actually start, in both directions.
 *
 * The watchdog (admin-svc) pages only for registered jobs, so a job missing
 * from the registry can stop without anyone being told. This test reads each
 * service's source for `startSafeCron({ jobName: ... })` (a string, or a
 * constant the service exports) and checks:
 *   - every registry entry names a job its service really starts, at the
 *     cadence it really runs (the stated period, or the tick when the tick
 *     is longer; a weekly schedule is 7 days);
 *   - every job a service starts is registered, or named in EXEMPT with the
 *     reason it cannot be watched yet;
 *   - every registered job's stall bound (staleAfterMs, or 1.5 periods)
 *     outlasts its period plus two ticks, so one late tick never pages; a
 *     staleAfterMs is at least 10 minutes; a job that runs more often than
 *     hourly still pages within 2 hours;
 *   - the safety-critical jobs below are registered, with a stall bound that
 *     pages within minutes.
 */
import { test } from "node:test";
import assert from "node:assert";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { JOB_REGISTRY, computeFreshness } from "../src/index.js";

function repoRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  while (!existsSync(join(dir, "pnpm-workspace.yaml"))) {
    const up = resolve(dir, "..");
    if (up === dir) throw new Error("repository root not found");
    dir = up;
  }
  return dir;
}

function tsFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...tsFiles(p));
    else if (name.endsWith(".ts") && !name.endsWith(".d.ts")) out.push(p);
  }
  return out;
}

const DEFAULT_PERIOD_MS = 24 * 60 * 60 * 1000;
const DEFAULT_TICK_MS = 5 * 60 * 1000;
const WEEK_MS = 7 * DEFAULT_PERIOD_MS;

function numeric(expr: string | undefined): number | null {
  if (!expr) return null;
  // eslint-disable-next-line no-new-func
  return Function(`return (${expr.replace(/_/g, "")});`)() as number;
}

interface StartSite {
  /** How often the job really runs, or null when the start site computes it. */
  cadenceMs: number | null;
  tickMs: number;
  file: string;
}

/** jobName -> where and how often the service starts it. */
function startedJobs(service: string): Map<string, StartSite> {
  const root = repoRoot();
  const sources = tsFiles(join(root, "services", service, "src")).map((f) => ({
    file: f.slice(root.length + 1),
    src: readFileSync(f, "utf8"),
  }));
  // `export const NAME = "job.name"` anywhere in the service, for start sites
  // that name the job by constant.
  const constants = new Map<string, string>();
  for (const { src } of sources) {
    for (const m of src.matchAll(/export const ([A-Z][A-Z0-9_]*)\s*=\s*["']([^"']+)["']/g)) {
      constants.set(m[1]!, m[2]!);
    }
  }
  const started = new Map<string, StartSite>();
  for (const { file, src } of sources) {
    const re = /startSafeCron\(\s*\{([\s\S]*?)\}\s*\)/g;
    for (const m of src.matchAll(re)) {
      const body = m[1] ?? "";
      const literal = /jobName:\s*["']([^"']+)["']/.exec(body)?.[1];
      const ident = /jobName:\s*([A-Z][A-Z0-9_]*)\b/.exec(body)?.[1];
      const name = literal ?? (ident ? constants.get(ident) : undefined);
      assert.ok(name || !/jobName:/.test(body), `${file}: a startSafeCron jobName this test cannot resolve`);
      if (!name) continue;
      const period = numeric(/periodMs:\s*([0-9_*\s]+)[,\n]/.exec(body)?.[1]);
      const tick = numeric(/tickIntervalMs:\s*([0-9_*\s]+)[,\n]/.exec(body)?.[1]) ?? DEFAULT_TICK_MS;
      let cadenceMs: number | null;
      if (/schedule:\s*\{/.test(body)) cadenceMs = WEEK_MS;
      else if (/periodMs:/.test(body) && period === null) cadenceMs = null; // computed at the start site
      else cadenceMs = Math.max(period ?? DEFAULT_PERIOD_MS, tick);
      assert.ok(!started.has(name), `${name} is started twice in ${service}`);
      started.set(name, { cadenceMs, tickMs: tick, file });
    }
  }
  return started;
}

/** Every service directory with a startSafeCron call. */
function servicesWithJobs(): string[] {
  const dir = join(repoRoot(), "services");
  return readdirSync(dir).filter((name) =>
    tsFiles(join(dir, name, "src")).some((f) => readFileSync(f, "utf8").includes("startSafeCron(")),
  );
}

/**
 * Registry entries that no service starts today (Sprint 7 placeholders: no
 * family-svc weekly summary or research-svc aggregation job exists). The
 * watchdog reports them `never_run` on every tick. Whether to build the jobs
 * or drop the entries is an open product question; the set is pinned exactly
 * so neither a new phantom entry nor a fix goes unnoticed.
 */
const KNOWN_UNSTARTED = new Set(["family.weekly-summary", "research.weekly-aggregation"]);

/**
 * Jobs a service starts that are deliberately not registered. Each reason
 * says why the watchdog cannot watch it yet; the set is pinned exactly, so a
 * job that becomes watchable (or stops existing) updates this list.
 */
const EXEMPT: Record<string, string> = {
  "integration.classroom-sync-notification-renewal":
    "Started only with AIVO_FEATURE_CLASSROOM_SYNC on, which every deployment sets false; registered, it would page never_run on every watchdog tick.",
  "integration.classroom-sync-dedup-retention":
    "Started only with AIVO_FEATURE_CLASSROOM_SYNC on, which every deployment sets false; registered, it would page never_run on every watchdog tick.",
  "class-objective-signal-sweep":
    "Started only with LEARNING_CLASS_OBJECTIVE_SIGNALS=on, which no deployment sets until the owner enables the DV11 cards; registered, it would page never_run on every watchdog tick.",
  "lesson-overview-catalog-prewarm":
    "Started only when AIVO_LESSON_EXPLAINER_MODE is a video mode, which only the staging values set; registered, production would page never_run on every watchdog tick.",
  "family-relationship-outbox-drain":
    "Started only when ASSESSMENT_SVC_URL is set, and no family-svc boot check or deployment file sets or requires it; registered, a deployment without it would page never_run. Its failed deliveries already alert (infra/prometheus/baseline-readiness-alerts.yaml).",
};

/** Jobs whose silence must page: the only reader of a durable safety queue. */
const MUST_BE_REGISTERED = [{ jobName: "comms.safety-queue-resend", service: "comms-svc" }];

test("every registered job is started by the service the registry names, at its cadence", () => {
  const cache = new Map<string, Map<string, StartSite>>();
  const unstarted = new Set<string>();
  const names = new Set<string>();
  for (const entry of JOB_REGISTRY) {
    assert.ok(!names.has(entry.jobName), `${entry.jobName} is registered twice`);
    names.add(entry.jobName);
    if (!cache.has(entry.service)) cache.set(entry.service, startedJobs(entry.service));
    const started = cache.get(entry.service)!;
    if (KNOWN_UNSTARTED.has(entry.jobName)) {
      if (!started.has(entry.jobName)) unstarted.add(entry.jobName);
      continue;
    }
    assert.ok(
      started.has(entry.jobName),
      `${entry.jobName} is registered for ${entry.service} but no startSafeCron there starts it`,
    );
    const cadence = started.get(entry.jobName)!.cadenceMs;
    if (typeof cadence === "number") {
      assert.equal(
        entry.periodMs,
        cadence,
        `${entry.jobName}: registry periodMs differs from the cadence ${entry.service} runs it at`,
      );
    }
  }
  assert.deepEqual(
    [...unstarted].sort(),
    [...KNOWN_UNSTARTED].sort(),
    "a known-unstarted registry entry is now started (or was removed): update KNOWN_UNSTARTED",
  );
});

test("every job a service starts is registered, or exempt with a reason", () => {
  const registered = new Map(JOB_REGISTRY.map((e) => [e.jobName, e.service]));
  const exemptSeen = new Set<string>();
  const missing: string[] = [];
  for (const service of servicesWithJobs()) {
    for (const [jobName, site] of startedJobs(service)) {
      if (jobName in EXEMPT) {
        assert.ok(!registered.has(jobName), `${jobName} is both registered and exempt: drop it from EXEMPT`);
        exemptSeen.add(jobName);
        continue;
      }
      const owner = registered.get(jobName);
      if (!owner) missing.push(`${jobName} (${site.file})`);
      else assert.equal(owner, service, `${jobName} is started by ${service} but registered for ${owner}`);
    }
  }
  assert.deepEqual(missing, [], "started but not in JOB_REGISTRY, so the watchdog never pages when they stop");
  assert.deepEqual(
    [...exemptSeen].sort(),
    Object.keys(EXEMPT).sort(),
    "an EXEMPT job is no longer started: drop it from EXEMPT",
  );
});

test("every stall bound outlasts one late tick, and a frequent job still pages within 2 hours", () => {
  const cache = new Map<string, Map<string, StartSite>>();
  for (const entry of JOB_REGISTRY) {
    if (KNOWN_UNSTARTED.has(entry.jobName)) continue;
    if (!cache.has(entry.service)) cache.set(entry.service, startedJobs(entry.service));
    const site = cache.get(entry.service)!.get(entry.jobName)!;
    const bound = entry.staleAfterMs ?? 1.5 * entry.periodMs;
    assert.ok(
      bound >= entry.periodMs + 2 * site.tickMs,
      `${entry.jobName}: a stall bound of ${bound} ms pages on one late tick (period ${entry.periodMs} ms, tick ${site.tickMs} ms); set staleAfterMs`,
    );
    if (entry.staleAfterMs !== undefined) {
      assert.ok(entry.staleAfterMs >= 10 * 60_000, `${entry.jobName}: a staleAfterMs under 10 minutes would flap`);
    }
    if (entry.periodMs < 60 * 60_000) {
      assert.ok(bound <= 2 * 60 * 60_000, `${entry.jobName}: a stall bound over 2 hours pages too late`);
    }
  }
});

test("safety-critical jobs are registered with a stall bound that pages within minutes", () => {
  for (const { jobName, service } of MUST_BE_REGISTERED) {
    const entry = JOB_REGISTRY.find((e) => e.jobName === jobName);
    assert.ok(entry, `${jobName} must be in JOB_REGISTRY so the watchdog pages when it stops`);
    assert.equal(entry.service, service);
    assert.equal(typeof entry.staleAfterMs, "number", `${jobName} needs a staleAfterMs stall bound`);
    // Tolerates several missed ticks, yet still pages within a quarter hour.
    assert.ok(entry.staleAfterMs! >= 5 * entry.periodMs, `${jobName}: stall bound would flap`);
    assert.ok(entry.staleAfterMs! <= 15 * 60_000, `${jobName}: stall bound too slow to page`);
  }
});

test("comms.safety-queue-resend reads stale at 10 minutes, not at 1.5 periods", () => {
  const entry = JOB_REGISTRY.find((e) => e.jobName === "comms.safety-queue-resend")!;
  const now = new Date("2026-11-15T12:00:00Z");
  const at = (ageMs: number) =>
    computeFreshness(
      {
        jobName: entry.jobName,
        periodMs: entry.periodMs,
        staleAfterMs: entry.staleAfterMs,
        lastRunAt: new Date(now.getTime() - ageMs),
        lastFinishedAt: new Date(now.getTime() - ageMs),
        lastStatus: "ok",
      },
      now,
    ).status;
  assert.equal(at(30_000), "fresh");
  assert.equal(at(3 * 60_000), "warning");
  assert.equal(at(10 * 60_000), "stale");
});

test("X13: comms.safety-queue-retention is registered daily for comms-svc and started by comms-svc", () => {
  // Owner accepted the recommended default on 2026-11-15: sent rows of
  // safety_hard_flag_queue are kept 1 year, then deleted by this job.
  const entry = JOB_REGISTRY.find((e) => e.jobName === "comms.safety-queue-retention");
  assert.ok(entry, "comms.safety-queue-retention is registered");
  assert.equal(entry!.service, "comms-svc");
  assert.equal(entry!.periodMs, DEFAULT_PERIOD_MS);
  assert.ok(startedJobs("comms-svc").has("comms.safety-queue-retention"), "comms-svc starts it");
});

/**
 * X13: pins JOB_REGISTRY against the jobs the services actually start.
 *
 * The watchdog (admin-svc) pages only for registered jobs, so a job missing
 * from the registry can stop without anyone being told. This test reads each
 * service's source for `startSafeCron({ jobName: "..." })` and checks:
 *   - every registry entry names a job its service really starts, with the
 *     same period when the start site states one;
 *   - the safety-critical jobs below are registered, with a stall bound that
 *     tolerates tick drift but still pages within minutes.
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

/** jobName -> stated periodMs (null when the start site uses the default). */
function startedJobs(service: string): Map<string, number | null> {
  const started = new Map<string, number | null>();
  for (const file of tsFiles(join(repoRoot(), "services", service, "src"))) {
    const src = readFileSync(file, "utf8");
    const re = /startSafeCron\(\s*\{([\s\S]*?)\}\s*\)/g;
    for (const m of src.matchAll(re)) {
      const body = m[1] ?? "";
      const name = /jobName:\s*["']([^"']+)["']/.exec(body)?.[1];
      if (!name) continue;
      const period = /periodMs:\s*([0-9_*\s]+)[,\n]/.exec(body)?.[1];
      // eslint-disable-next-line no-new-func
      const value = period ? (Function(`return (${period.replace(/_/g, "")});`)() as number) : null;
      started.set(name, value);
    }
  }
  return started;
}

/**
 * Registry entries that no service starts today (Sprint 7 placeholders: no
 * family-svc weekly summary or research-svc aggregation job exists). The
 * watchdog reports them `never_run` on every tick. Whether to build the jobs
 * or drop the entries is an open product question; the set is pinned exactly
 * so neither a new phantom entry nor a fix goes unnoticed.
 */
const KNOWN_UNSTARTED = new Set(["family.weekly-summary", "research.weekly-aggregation"]);

/** Jobs whose silence must page: the only reader of a durable safety queue. */
const MUST_BE_REGISTERED = [{ jobName: "comms.safety-queue-resend", service: "comms-svc" }];

test("every registered job is started by the service the registry names", () => {
  const cache = new Map<string, Map<string, number | null>>();
  const unstarted = new Set<string>();
  for (const entry of JOB_REGISTRY) {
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
    const statedPeriod = started.get(entry.jobName);
    if (typeof statedPeriod === "number") {
      assert.equal(
        entry.periodMs,
        statedPeriod,
        `${entry.jobName}: registry periodMs differs from the period ${entry.service} starts it with`,
      );
    }
  }
  assert.deepEqual(
    [...unstarted].sort(),
    [...KNOWN_UNSTARTED].sort(),
    "a known-unstarted registry entry is now started (or was removed): update KNOWN_UNSTARTED",
  );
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

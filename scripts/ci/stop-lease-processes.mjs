#!/usr/bin/env node
/**
 * stop-lease-processes.mjs: stop what a cancelled step left running, BEFORE
 * the job releases its fixture leases.
 *
 * A cancelled step's children can outlive it (lease-process-registry.mjs says
 * why). One of them that is waiting for a lease takes it after the release
 * step has run, and then nothing releases it. So every release step of
 * mobile-e2e.yml runs this first:
 *
 *   1. read the job's registry of lease-capable processes;
 *   2. keep the entries whose pid is alive AND whose command line still names
 *      the registered script (a reused pid is never touched);
 *   3. freeze them and everything they started (SIGSTOP), repeating until a
 *      pass finds nothing new, so none of them can start another process
 *      between being seen and being killed;
 *   4. kill the frozen set (SIGKILL) and wait until none is left.
 *
 * It kills nothing else: not a process that is not in the registry or under
 * one that is, and never this process or its own ancestors. A lease the
 * killed processes held is released by the release step that follows, which
 * releases by owner.
 *
 * Steps of a job run one after another, so when a release step runs, a
 * registered process of an earlier step that is still alive is a leftover by
 * definition.
 *
 * Exit 0: nothing was left, or everything left was stopped. Exit 1: a process
 * survived, or the process table could not be read. The release step goes on
 * to release either way.
 *
 * Usage: node scripts/ci/stop-lease-processes.mjs [--dir <registry>] [--wait-seconds <n>]
 */
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { leaseProcessRegistryDir } from "./lease-process-registry.mjs";

const PS_COLUMNS = ["-o", "pid=", "-o", "ppid=", "-o", "stat=", "-o", "command="];

/** Parse `ps -o pid= -o ppid= -o stat= -o command=` output. */
export function parseProcessTable(text) {
  const rows = [];
  for (const line of String(text).split("\n")) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\S+)(?:\s+(.*))?$/.exec(line);
    if (!m) continue;
    rows.push({ pid: Number(m[1]), ppid: Number(m[2]), zombie: m[3].startsWith("Z"), command: m[4] ?? "" });
  }
  return rows;
}

/** Every process of the machine: [{ pid, ppid, zombie, command }]. Works with procps (Linux) and BSD ps (macOS). */
export function listProcesses() {
  // One -o per column: with a single comma list, POSIX lets `pid=` swallow
  // the rest of the argument as its header. -ww lifts the line-width cap.
  for (const wide of [["-ww"], []]) {
    const res = spawnSync("ps", ["-A", ...wide, ...PS_COLUMNS], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (res.status === 0 && typeof res.stdout === "string") return parseProcessTable(res.stdout);
  }
  throw new Error("the process table could not be read (ps failed)");
}

/** The registry's entries: [{ file, pid, role, marker }]. Unreadable files are ignored. */
export function readRegistry(dir) {
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  const entries = [];
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    const file = path.join(dir, name);
    try {
      const entry = JSON.parse(readFileSync(file, "utf8"));
      if (Number.isInteger(entry?.pid) && entry.pid > 1 && typeof entry.marker === "string" && entry.marker) {
        entries.push({ file, pid: entry.pid, role: String(entry.role ?? "process"), marker: entry.marker });
      }
    } catch {
      // A half-written or foreign file names no process.
    }
  }
  return entries;
}

function send(kill, pid, signal) {
  try {
    kill(pid, signal);
  } catch {
    // Already gone, or not ours to signal: the final check decides.
  }
}

/**
 * Stop every registered process that is still alive, and its descendants.
 * Returns { registered, stopped: [{ pid, role }], survivors: [pid], skipped: [{ pid, reason }] }.
 */
export async function stopLeaseProcesses({
  dir,
  selfPid = process.pid,
  list = listProcesses,
  kill = process.kill.bind(process),
  waitMs = 10_000,
  pollMs = 100,
  log = () => {},
} = {}) {
  const entries = dir ? readRegistry(dir) : [];
  const result = { registered: entries.length, stopped: [], survivors: [], skipped: [] };
  if (entries.length === 0) return result;

  /** pid → role, in the order they were frozen. */
  const targets = new Map();
  const skipped = new Map();
  // Freeze until a pass adds nothing: a process seen in one pass may have
  // started another before its SIGSTOP landed.
  for (let pass = 0; pass < 100; pass++) {
    const table = list();
    const byPid = new Map(table.map((p) => [p.pid, p]));
    const untouchable = new Set([selfPid]);
    for (let p = byPid.get(selfPid); p && !untouchable.has(p.ppid); p = byPid.get(p.ppid)) untouchable.add(p.ppid);

    const fresh = new Map();
    for (const entry of entries) {
      if (targets.has(entry.pid)) continue;
      const proc = byPid.get(entry.pid);
      if (!proc || proc.zombie) continue;
      if (!proc.command.includes(entry.marker)) {
        // The registered process is gone and its pid was given to another program.
        skipped.set(entry.pid, { reason: `pid ${entry.pid} now runs another program (registered as ${entry.role})`, stale: true });
        continue;
      }
      if (untouchable.has(entry.pid)) {
        skipped.set(entry.pid, { reason: `pid ${entry.pid} (${entry.role}) started this step`, stale: false });
        continue;
      }
      fresh.set(entry.pid, entry.role);
    }
    let grew = true;
    while (grew) {
      grew = false;
      for (const proc of table) {
        if (proc.zombie || targets.has(proc.pid) || fresh.has(proc.pid) || untouchable.has(proc.pid)) continue;
        const parentRole = targets.get(proc.ppid) ?? fresh.get(proc.ppid);
        if (parentRole === undefined) continue;
        fresh.set(proc.pid, parentRole.startsWith("started by ") ? parentRole : `started by ${parentRole}`);
        grew = true;
      }
    }
    if (fresh.size === 0) break;
    for (const [pid, role] of fresh) {
      send(kill, pid, "SIGSTOP");
      targets.set(pid, role);
    }
  }
  result.skipped = [...skipped].map(([pid, { reason }]) => ({ pid, reason }));
  for (const { reason } of result.skipped) log(`[stop-lease-processes] left alone: ${reason}`);

  for (const pid of targets.keys()) send(kill, pid, "SIGKILL");

  const alive = () => {
    const now = new Map(list().map((p) => [p.pid, p]));
    return [...targets.keys()].filter((pid) => now.has(pid) && !now.get(pid).zombie);
  };
  const deadline = Date.now() + waitMs;
  let remaining = targets.size > 0 ? alive() : [];
  while (remaining.length > 0 && Date.now() < deadline) {
    await delay(pollMs);
    for (const pid of remaining) send(kill, pid, "SIGKILL");
    remaining = alive();
  }
  result.survivors = remaining;
  result.stopped = [...targets].filter(([pid]) => !remaining.includes(pid)).map(([pid, role]) => ({ pid, role }));

  // Entries of processes that are gone (stopped here, or dead before) would
  // only be skipped again; an entry that still names a live process stays.
  const stillRegistered = new Set([...remaining, ...[...skipped].filter(([, s]) => !s.stale).map(([pid]) => pid)]);
  for (const entry of entries) {
    if (stillRegistered.has(entry.pid)) continue;
    try {
      rmSync(entry.file, { force: true });
    } catch {
      // Best effort.
    }
  }
  return result;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const arg = (name) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : undefined;
  };
  const dir = arg("dir") ?? leaseProcessRegistryDir(process.env);
  const waitSeconds = Number(arg("wait-seconds") ?? "10");
  if (!dir) {
    console.log("[stop-lease-processes] no registry directory (RUNNER_TEMP is not set): nothing to stop.");
    process.exit(0);
  }
  try {
    const result = await stopLeaseProcesses({
      dir,
      waitMs: (Number.isFinite(waitSeconds) && waitSeconds > 0 ? waitSeconds : 10) * 1000,
      log: (line) => console.log(line),
    });
    if (result.stopped.length === 0 && result.survivors.length === 0) {
      console.log("[stop-lease-processes] no process of an earlier step is still running.");
      process.exit(0);
    }
    const named = result.stopped.map(({ pid, role }) => `${pid} (${role})`).join(", ");
    if (result.stopped.length > 0) {
      console.log(
        `::notice title=Stopped processes a cancelled step left running::${result.stopped.length} process(es) were still running after their step ended and were stopped before the lease release, so none of them can take a lease after it: ${named}`,
      );
    }
    if (result.survivors.length > 0) {
      console.log(
        `::warning title=A process of a cancelled step is still running::pid(s) ${result.survivors.join(", ")} did not stop within ${waitSeconds}s. If one of them takes a lease after this release, the lease stands until it expires.`,
      );
      process.exit(1);
    }
    process.exit(0);
  } catch (err) {
    console.log(`::warning title=Leftover processes not checked::${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}

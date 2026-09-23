#!/usr/bin/env node
// =============================================================================
// db-certification-supervisor.mjs — own the WHOLE process tree of one suite run.
// -----------------------------------------------------------------------------
// The certification runner used to hand its suite command to spawnSync with a
// timeout. On expiry spawnSync SIGKILLs only its direct child. For node:test
// that child is the tsx CLI, which starts the real `node --test` in a child
// of its own and relays only SIGINT/SIGTERM (a SIGKILL cannot be relayed), and
// `node --test` / vitest run each file in further child processes. So a timed
// out run left the runner and its per-file workers orphaned — still writing to
// the certification database and the report — while the certifier moved on to
// its post-run RLS probe.
//
// This supervisor starts the command DETACHED, as the leader of a new process
// group that every descendant inherits (tsx, node --test, vitest forks, the
// OCR CLIs a suite shells out to). It then:
//
//   * on timeout: SIGTERM to the whole group, SIGKILL to the whole group after
//     a grace period, and waits until no live member remains;
//   * when the leader exits on its own: terminates any stray descendant still
//     in the group (a leaked server or subprocess) the same way, so nothing
//     keeps touching the database after the run;
//   * forwards SIGINT/SIGTERM/SIGHUP (job cancellation) to the group;
//   * writes a JSON status file — {pgid, exitCode, signal, timedOut,
//     strayProcesses, groupEmpty} — that the certifier reads. The pgid is
//     written first, so the certifier can still kill the group if the
//     supervisor itself is killed by the outer backstop.
//
// Usage:
//   node db-certification-supervisor.mjs --timeout-ms <n> --grace-ms <n> \
//     --status <file> -- <command> [args...]
// Node builtins only.
// =============================================================================

import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** Live (non-zombie) members of a process group; `null` when /proc is unavailable. */
export function groupMembers(pgid) {
  let entries;
  try {
    entries = fs.readdirSync("/proc");
  } catch {
    return null;
  }
  const live = [];
  for (const e of entries) {
    if (!/^\d+$/.test(e)) continue;
    let stat;
    try {
      stat = fs.readFileSync(`/proc/${e}/stat`, "utf8");
    } catch {
      continue; // exited while we looked
    }
    // pid (comm) state ppid pgrp …  — comm may contain spaces and parens.
    const rest = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    const state = rest[0];
    const pgrp = Number(rest[2]);
    if (pgrp === pgid && state !== "Z" && state !== "X") live.push(Number(e));
  }
  return live;
}

/** True while any live process remains in the group. */
export function groupAlive(pgid) {
  const members = groupMembers(pgid);
  if (members) return members.length > 0;
  try {
    process.kill(-pgid, 0);
    return true;
  } catch (err) {
    return err.code === "EPERM";
  }
}

export function signalGroup(pgid, signal) {
  try {
    process.kill(-pgid, signal);
    return true;
  } catch {
    return false; // ESRCH: nothing left to signal
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** SIGTERM the group, SIGKILL it after `graceMs`, then wait (bounded) for it to empty. */
export async function terminateGroup(pgid, graceMs) {
  if (!groupAlive(pgid)) return true;
  signalGroup(pgid, "SIGTERM");
  const termDeadline = Date.now() + graceMs;
  while (Date.now() < termDeadline && groupAlive(pgid)) await sleep(25);
  if (!groupAlive(pgid)) return true;
  signalGroup(pgid, "SIGKILL");
  const killDeadline = Date.now() + Math.max(graceMs, 2_000);
  while (Date.now() < killDeadline && groupAlive(pgid)) await sleep(25);
  return !groupAlive(pgid);
}

function parseArgs(argv) {
  const sep = argv.indexOf("--");
  if (sep < 0 || sep === argv.length - 1) throw new Error("usage: --timeout-ms <n> --grace-ms <n> --status <file> -- <command> [args...]");
  const opts = {};
  const head = argv.slice(0, sep);
  for (let i = 0; i < head.length; i += 2) opts[head[i].replace(/^--/, "")] = head[i + 1];
  const timeoutMs = Number(opts["timeout-ms"]);
  const graceMs = Number(opts["grace-ms"] ?? 10_000);
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error("--timeout-ms must be a positive number");
  if (!Number.isFinite(graceMs) || graceMs < 0) throw new Error("--grace-ms must be a non-negative number");
  if (typeof opts.status !== "string") throw new Error("--status <file> is required");
  return { timeoutMs, graceMs, statusFile: opts.status, command: argv[sep + 1], args: argv.slice(sep + 2) };
}

async function main() {
  const { timeoutMs, graceMs, statusFile, command, args } = parseArgs(process.argv.slice(2));
  const status = { pgid: null, exitCode: null, signal: null, timedOut: false, forwardedSignal: null, strayProcesses: 0, groupEmpty: null };
  const writeStatus = () => fs.writeFileSync(statusFile, `${JSON.stringify(status)}\n`);

  const child = spawn(command, args, { detached: true, stdio: "inherit" });
  const spawnFailed = new Promise((resolve) => child.once("error", resolve));
  const pgid = child.pid;
  if (!pgid) {
    const err = await spawnFailed;
    console.error(`[db-certification-supervisor] could not start the suite command: ${err?.code ?? err?.message ?? "unknown error"}`);
    status.exitCode = 127;
    status.groupEmpty = true; // nothing was started
    writeStatus();
    process.exitCode = 127;
    return;
  }
  status.pgid = pgid;
  writeStatus();

  let stopping = null;
  const stop = (why) => {
    stopping ??= terminateGroup(pgid, graceMs).then((empty) => {
      status.groupEmpty = empty;
      return why;
    });
    return stopping;
  };
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.on(sig, () => {
      status.forwardedSignal = sig;
      void stop(sig);
    });
  }
  const timer = setTimeout(() => {
    status.timedOut = true;
    void stop("timeout");
  }, timeoutMs);

  const [code, signal] = await new Promise((resolve) => child.once("exit", (c, s) => resolve([c, s])));
  clearTimeout(timer);
  status.exitCode = code;
  status.signal = signal;
  if (stopping) {
    await stopping;
  } else {
    // The leader finished on its own; anything still in its group is a stray.
    const strays = groupMembers(pgid);
    status.strayProcesses = strays ? strays.length : groupAlive(pgid) ? 1 : 0;
    status.groupEmpty = status.strayProcesses === 0 ? true : await terminateGroup(pgid, Math.min(graceMs, 5_000));
  }
  writeStatus();
  if (status.timedOut) process.exitCode = 124;
  else if (signal) process.exitCode = 128 + (signalNumber(signal) ?? 0);
  else process.exitCode = code ?? 1;
}

function signalNumber(sig) {
  return { SIGHUP: 1, SIGINT: 2, SIGKILL: 9, SIGTERM: 15 }[sig];
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error(`[db-certification-supervisor] ${err.message}`);
    process.exitCode = 2;
  });
}

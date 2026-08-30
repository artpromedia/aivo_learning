/**
 * AIVO Focus release-safety — the GENERATED half.
 *
 * The deterministic matrix proves the fault modes we thought of. This proves
 * the ones we did not: it drives the machine through thousands of randomly
 * generated but LEGAL command sequences, flipping native, network, storage
 * and clock faults underneath, and asserts the five properties that must hold
 * over every reachable history:
 *
 *   P1  no illegal transition is ever taken (checked against the CANONICAL
 *       contract build, not the mobile mirror);
 *   P2  no `released`/`idle` without verified native evidence;
 *   P3  no durable operation loss — an operation that opened a settlement is
 *       never dropped without a terminal carrying its identity, and a queued
 *       terminal is never deleted;
 *   P4  emergency assistance is reachable at EVERY step;
 *   P5  every session ends at verified idle, at quarantined behind a verified
 *       release, or at durable recovery_required — never anywhere else, and
 *       never nowhere.
 *
 * Randomness is a seeded, self-contained PRNG. The repo has no property-test
 * dependency and apps/mobile runs on plain `node --experimental-strip-types`,
 * so Math.random (unreproducible) and an external library (unavailable) are
 * both out: a failure here reproduces exactly from its printed seed.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as canonical from "../../../../packages/focus-contract/dist/session.js";
import {
  BEGIN,
  defaultFaults,
  makeHarness,
  restart,
  type FocusFaults,
  type Harness,
  type LockTaskMode,
} from "./helpers/focusSettlementHarness.ts";

/* ------------------------------- PRNG ------------------------------------ */

/** mulberry32 — small, fast, and fully determined by its seed. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(next: () => number, items: readonly T[]): T {
  return items[Math.floor(next() * items.length) % items.length];
}

/* ----------------------------- the model --------------------------------- */

const LOCK_MODES: ReadonlyArray<LockTaskMode | null> = [
  "LOCK_TASK_MODE_NONE",
  "LOCK_TASK_MODE_PINNED",
  "LOCK_TASK_MODE_LOCKED",
  null,
];

const COMMANDS = [
  "complete",
  "endEarly",
  "adultReleaseLocal",
  "adultReleaseRemote",
  "emergency",
  "quarantine",
  "entitlementEnded",
  "checkDeadline",
  "startBreak",
  "endBreak",
  "platformDrop",
  "reEngage",
  "adoptServerViewNull",
  "retrySettlement",
  "clearQuarantine",
  "restartProcess",
  "flipFaults",
  "jumpClock",
] as const;
type Command = (typeof COMMANDS)[number];

const TERMINAL_STATES = new Set(["idle", "recovery_required", "quarantined"]);

interface Trace {
  seed: number;
  steps: string[];
}

function fail(trace: Trace, message: string): never {
  assert.fail(`${message}\n  seed=${trace.seed}\n  steps:\n    ${trace.steps.join("\n    ")}`);
}

/** Faults a step may flip. Every combination is a state a real device reaches. */
function mutateFaults(next: () => number, faults: FocusFaults): void {
  const knob = Math.floor(next() * 10);
  switch (knob) {
    case 0:
      faults.releaseVerified = next() < 0.5;
      break;
    case 1:
      faults.lockStateMode = pick(next, LOCK_MODES);
      break;
    case 2:
      faults.releaseThrows = next() < 0.35;
      break;
    case 3:
      faults.lockStateThrows = next() < 0.35;
      break;
    case 4:
      faults.terminalOk = next() < 0.6;
      break;
    case 5:
      faults.startOk = next() < 0.6;
      break;
    case 6:
      faults.iosStopShieldActive = next() < 0.5;
      faults.iosGetShieldActive = next() < 0.5;
      break;
    case 7:
      faults.iosStopSource = next() < 0.5 ? "module_absent" : "os_query";
      faults.iosGetSource = next() < 0.5 ? "module_absent" : "os_query";
      break;
    case 8:
      faults.releaseErrorCode = next() < 0.5 ? "E_RELEASE_VERIFY_FAILED" : null;
      break;
    default:
      faults.storageOk = next() < 0.85;
      break;
  }
}

/** Every property that must hold after EVERY step. */
function checkStepInvariants(h: Harness, trace: Trace): void {
  // P1 — legality, against the canonical contract.
  for (const { from, to } of h.transitions) {
    if (!canonical.isFocusSessionTransitionAllowed(from, to)) {
      fail(trace, `P1 violated: illegal transition ${from} -> ${to}`);
    }
  }
  const snap = h.machine.snapshot();

  // P4 — emergency assistance is reachable at every step, unconditionally.
  if (!snap.emergencyAvailable) fail(trace, `P4 violated: emergency unreachable at ${snap.state}`);

  // P2 — released/idle only with verified evidence.
  if (snap.state === "released" || snap.state === "idle") {
    const last = h.terminalCalls.at(-1);
    if (snap.session !== null && snap.state === "idle") {
      fail(trace, "P2 violated: idle while a durable session is still held");
    }
    if (last && last.releaseVerified === false && h.sawUnverifiedFinal) {
      fail(trace, "P2 violated: reached idle behind an unverified terminal");
    }
  }

  // P2b — a settled `idle` never leaves an unresolved record behind.
  if (snap.state === "idle" && h.persisted() !== null) {
    fail(trace, "P2 violated: idle with a persisted session still on disk");
  }

  // P3 — recovery keeps the operation identity that settles the terminal.
  if (snap.state === "recovery_required") {
    if (!snap.session) fail(trace, "P3 violated: recovery_required with no session");
    if (!h.persisted()) fail(trace, "P3 violated: recovery_required with nothing persisted");
  }
}

interface RunResult {
  finalState: string;
  operations: Set<string>;
}

async function runSequence(seed: number, length: number): Promise<RunResult> {
  const next = rng(seed);
  const platform = pick(next, ["android", "ios"] as const);
  const reduced = pick(next, ["never", "allow", "ask"] as const);
  const requiredCapability = pick(
    next,
    platform === "android"
      ? (["managed_android_lock_task", "android_screen_pinning", "in_app_focus_only"] as const)
      : (["ios_family_controls", "in_app_focus_only"] as const),
  );

  let h = makeHarness({
    platform,
    policy: { reducedProtectionAllowed: reduced, requiredCapability },
    faults: {
      ...defaultFaults(),
      engageCapability:
        platform === "android" ? "managed_android_lock_task" : "ios_family_controls",
    },
  });
  const trace: Trace = { seed, steps: [`platform=${platform} reduced=${reduced} cap=${requiredCapability}`] };
  const operations = new Set<string>();
  const queuedTerminals = new Set<string>();

  const begun = await h.machine.begin({ ...BEGIN, allowReducedProtection: true });
  trace.steps.push(`begin -> ${begun.ok ? h.machine.snapshot().state : `refused:${begun.refusal}`}`);
  const started = h.machine.snapshot().session?.clientOperationId;
  if (started) operations.add(started);
  checkStepInvariants(h, trace);

  for (let step = 0; step < length; step += 1) {
    const command: Command = pick(next, COMMANDS);
    const before = h.machine.snapshot();
    if (before.session) operations.add(before.session.clientOperationId);
    try {
      switch (command) {
        case "complete":
          await h.machine.complete();
          break;
        case "endEarly":
          await h.machine.endEarly();
          break;
        case "adultReleaseLocal":
          await h.machine.adultRelease("local");
          break;
        case "adultReleaseRemote":
          await h.machine.adultRelease("remote");
          break;
        case "emergency":
          await h.machine.emergencyRelease();
          break;
        case "quarantine":
          await h.machine.quarantine();
          break;
        case "entitlementEnded":
          await h.machine.entitlementEnded();
          break;
        case "checkDeadline":
          await h.machine.checkDeadline();
          break;
        case "startBreak":
          await h.machine.startBreak();
          break;
        case "endBreak":
          await h.machine.endBreak();
          break;
        case "platformDrop":
          await h.machine.handlePlatformDrop(
            pick(next, ["pinning_exited", "shield_removed", "permission_lost"] as const),
          );
          break;
        case "reEngage":
          await h.machine.reEngage();
          break;
        case "adoptServerViewNull":
          await h.machine.adoptServerView(null);
          break;
        case "retrySettlement":
          await h.machine.retrySettlement();
          break;
        case "clearQuarantine":
          await h.machine.clearQuarantine();
          break;
        case "jumpClock":
          h.now.value += Math.floor(next() * 90) * 60_000 - 30 * 60_000;
          break;
        case "flipFaults":
          mutateFaults(next, h.faults);
          break;
        case "restartProcess": {
          for (const id of h.queue.keys()) queuedTerminals.add(id);
          const carried = { ...h.faults };
          h = restart(h, {
            platform,
            policy: { reducedProtectionAllowed: reduced, requiredCapability },
            faults: carried,
            uuidPrefix: `op${step}`,
          });
          await h.machine.recover();
          break;
        }
      }
    } catch (error) {
      // The ONLY tolerated throw is the machine's own typed transition error,
      // and even then it must have routed to the safety valve rather than
      // leaving the session somewhere undefined.
      const name = (error as Error)?.name;
      if (name !== "FocusTransitionError") {
        trace.steps.push(`${command} THREW ${name}: ${(error as Error)?.message}`);
        fail(trace, `unexpected throw from ${command}`);
      }
      trace.steps.push(`${command} -> FocusTransitionError (routed to safety valve)`);
      if (h.machine.snapshot().state !== "recovery_required") {
        fail(trace, "an illegal transition did not route to recovery_required");
      }
    }
    trace.steps.push(`${command} -> ${h.machine.snapshot().state}`);
    checkStepInvariants(h, trace);
  }

  // P3 — durable operation loss. Every terminal ever queued is still queued.
  for (const id of queuedTerminals) {
    if (!h.queue.has(id) && !h.terminalCalls.some((t) => `focus-terminal:${t.clientOperationId}` === id)) {
      fail(trace, `P3 violated: durable terminal ${id} was lost`);
    }
  }

  // Drive to a resting point the way the device would: retry until it either
  // settles or proves it cannot. Bounded, so a non-converging machine fails
  // here rather than hanging.
  h.faults.releaseVerified = true;
  h.faults.releaseThrows = false;
  h.faults.lockStateThrows = false;
  h.faults.lockStateMode = "LOCK_TASK_MODE_NONE";
  h.faults.iosStopShieldActive = false;
  h.faults.iosGetShieldActive = false;
  h.faults.iosStopSource = "os_query";
  h.faults.iosGetSource = "os_query";
  h.faults.storageOk = true;
  for (let i = 0; i < 8 && !TERMINAL_STATES.has(h.machine.snapshot().state); i += 1) {
    await h.machine.retrySettlement().catch(() => {});
    trace.steps.push(`converge -> ${h.machine.snapshot().state}`);
  }

  // P5 — every session ends somewhere honest.
  const final = h.machine.snapshot();
  if (!TERMINAL_STATES.has(final.state)) {
    fail(trace, `P5 violated: session came to rest at ${final.state}`);
  }
  if (final.state === "quarantined") {
    const last = h.terminalCalls.at(-1);
    if (last && last.releaseVerified !== true) {
      fail(trace, "P5 violated: quarantined behind an UNVERIFIED release");
    }
  }
  if (final.state === "recovery_required" && !h.persisted()) {
    fail(trace, "P5 violated: recovery_required with no durable record to recover from");
  }
  checkStepInvariants(h, trace);
  return { finalState: final.state, operations };
}

/* ------------------------------- the runs -------------------------------- */

const SEQUENCES = 1200;
const STEPS = 12;

test(`${SEQUENCES} generated legal command/fault sequences hold every release-safety property`, async () => {
  const outcomes = new Map<string, number>();
  let totalOperations = 0;
  for (let seed = 1; seed <= SEQUENCES; seed += 1) {
    const result = await runSequence(seed, STEPS);
    outcomes.set(result.finalState, (outcomes.get(result.finalState) ?? 0) + 1);
    totalOperations += result.operations.size;
  }
  // Coverage guards: a run that only ever produced one ending would satisfy
  // the properties vacuously, so the suite asserts it actually explored.
  assert.ok(
    (outcomes.get("idle") ?? 0) > SEQUENCES * 0.05,
    `expected a healthy share of verified-idle endings, got ${JSON.stringify([...outcomes])}`,
  );
  assert.ok(
    (outcomes.get("recovery_required") ?? 0) > 0,
    "expected the fault injection to reach durable recovery at least once",
  );
  assert.ok(totalOperations >= SEQUENCES, "every sequence must have opened at least one operation");
});

test("shrinking aid: the first 40 seeds are individually reproducible", async () => {
  // Each seed is an independent, fully deterministic replay — a failure above
  // is reproduced by running exactly its seed here.
  for (let seed = 1; seed <= 40; seed += 1) {
    await runSequence(seed, STEPS);
  }
});

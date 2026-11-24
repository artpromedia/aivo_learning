/**
 * C17 route-test harness: boot, a session with a known step at the cursor,
 * the answer and draft calls, a capture of every route log line, and the
 * versioned sample receipts.
 *
 * SAMPLE RECEIPTS (`packages/lesson-shell/fixtures/work-evidence-samples.json`)
 * are what the routes returned in these suites, with session ids, attempt
 * keys, digests (the served-step digest included) and times replaced by
 * placeholders. A run compares what it
 * observed with the file; to rewrite the file from a run:
 *   UPDATE_WORK_EVIDENCE_SAMPLES=1 pnpm exec tsx --test --test-concurrency=1 \
 *     tests/c17-work-evidence.integration.test.ts tests/c17-studio-response.integration.test.ts
 * Synthetic identities and synthetic work only.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Step } from "@aivo/lesson-shell";
import { bootHarness, call, storedShell, type CallResult, type Family, type Harness } from "./k12-7-harness.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const SAMPLES_PATH = resolve(HERE, "../../../../packages/lesson-shell/fixtures/work-evidence-samples.json");

export interface C17Harness {
  h: Harness;
  /** Every route log line written while the suite runs, serialized. */
  logLines: string[];
  close: () => Promise<void>;
}

const realFetch = globalThis.fetch;

export async function bootC17(): Promise<C17Harness> {
  // The authored lesson, not a practice-only studio lesson: a receipt on a
  // practice-only lesson is `unassessed` by design.
  process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS = "false";
  const h = await bootHarness();
  // External services are best-effort in prepare; refuse them deterministically.
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 })) as typeof fetch;
  const logLines: string[] = [];
  const { learningRouteLog } = await import("../../src/lib/route-log.js");
  const real = learningRouteLog.logger;
  learningRouteLog.logger = new Proxy(real, {
    get(target, prop, receiver) {
      if (prop === "info" || prop === "warn" || prop === "error" || prop === "debug") {
        return (...args: unknown[]) => {
          logLines.push(JSON.stringify(args, (_k, v) => (v instanceof Error ? { name: v.name, message: v.message } : v)));
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });
  return {
    h,
    logLines,
    close: async () => {
      globalThis.fetch = realFetch;
      delete process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS;
      learningRouteLog.logger = real;
      const { setConstructedResponseRegistryForTests } = await import("../../src/services/work-evidence.js");
      setConstructedResponseRegistryForTests(null);
      await h.close();
    },
  };
}

export const base = (sessionId: string) => `/api/learning/lesson-shell/${sessionId}`;
export const uid = () => randomUUID().slice(0, 8);
export const key = (label: string) => `c17-${label}-${uid()}`;

/** A fresh session with `step` as its current step. */
export async function sessionAt(h: Harness, fam: Family, step: Step): Promise<string> {
  const prep = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prep.status, 200, prep.raw.slice(0, 300));
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
  const sessionId = prep.body.sessionId as string;
  await placeAtCursor(h, sessionId, step);
  return sessionId;
}

/** Make `step` the current step of the session. */
export async function placeAtCursor(h: Harness, sessionId: string, step: Step): Promise<void> {
  const [row] = await h.db.select().from(h.dbm.lessonSessions).where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));
  const data = row.sessionData as any;
  const shell = data.lessonShell;
  shell.lesson.steps.splice(shell.state.stepIndex, 0, step);
  await h.db.update(h.dbm.lessonSessions).set({ sessionData: data }).where(h.orm.eq(h.dbm.lessonSessions.id, sessionId));
}

/** POST …/answer. `over` replaces any field of the body. */
export function answer(h: Harness, token: string, sessionId: string, step: Step, over: Record<string, unknown> = {}): Promise<CallResult> {
  return call(h, token, "POST", `${base(sessionId)}/answer`, { stepId: step.id, response: {}, hintsUsed: 0, inputMode: "tap", clientEventId: key("a"), ...over });
}

/** PUT …/task-draft. */
export function draft(h: Harness, token: string, sessionId: string, step: Step, baseRevision: number, over: Record<string, unknown>): Promise<CallResult> {
  return call(h, token, "PUT", `${base(sessionId)}/task-draft`, { stepId: step.id, binding: { planVersion: 0 }, baseRevision, ...over });
}

/** The session state as it is stored now. */
export async function stateOf(h: Harness, sessionId: string): Promise<any> {
  return (await storedShell(h, sessionId)).state;
}

/* ----------------------------- Sample receipts ---------------------------- */

const collected: Record<string, unknown> = {};

function normalise(res: CallResult): unknown {
  const b = res.body ?? {};
  const receipt = b.workReceipt
    ? {
        ...b.workReceipt,
        lessonSessionId: "<session>",
        attemptKey: b.workReceipt.attemptKey ? "<attempt>" : null,
        recordedAt: "<time>",
        workDigest: b.workReceipt.workDigest ? "<digest>" : null,
        revisedFrom: b.workReceipt.revisedFrom ? { ...b.workReceipt.revisedFrom, attemptKey: "<attempt>", workDigest: b.workReceipt.revisedFrom.workDigest ? "<digest>" : null } : null,
        // The served-step digest moves whenever the client projection gains a field: a placeholder here.
        ...(b.workReceipt.evidence?.servedDigest ? { evidence: { ...b.workReceipt.evidence, servedDigest: `sha256:${"0".repeat(64)}` } } : {}),
      }
    : null;
  const evidence = b.workEvidence
    ? { ...b.workEvidence, ...(b.workEvidence.studio ? { studio: { ...b.workEvidence.studio, ...(b.workEvidence.studio.receiptId ? { receiptId: "<receipt>" } : {}) } } : {}) }
    : null;
  return {
    status: res.status,
    body: {
      result: b.result ?? null,
      advance: b.advance ?? null,
      masteryDelta: b.masteryDelta ?? null,
      feedback: b.feedback ?? null,
      validity: b.validity ?? null,
      reasonCode: b.reasonCode ?? null,
      countsTowardMastery: b.countsTowardMastery ?? null,
      workReceipt: receipt,
      ...(evidence ? { workEvidence: evidence } : {}),
    },
  };
}

/** Keep one answer response as a named sample receipt. */
export function sample(name: string, res: CallResult): void {
  assert.ok(!(name in collected), `sample ${name} recorded twice`);
  collected[name] = normalise(res);
}

/**
 * Compare this run's samples with the versioned file, or rewrite the file's
 * entries for this run when UPDATE_WORK_EVIDENCE_SAMPLES=1. Called once, at
 * the end of each suite.
 */
export function settleSamples(options: { path?: string; note?: string } = {}): void {
  const names = Object.keys(collected).sort();
  if (names.length === 0) return;
  // A subject order (C22, C23, …) keeps its samples in its own file beside the C17 one.
  const path = options.path ?? SAMPLES_PATH;
  const file = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : { contract: "work-evidence/v1", note: "", samples: {} };
  if (process.env.UPDATE_WORK_EVIDENCE_SAMPLES === "1") {
    const samples = { ...file.samples, ...Object.fromEntries(names.map((name) => [name, collected[name]])) };
    const sorted = Object.fromEntries(Object.keys(samples).sort().map((name) => [name, samples[name]]));
    const out = {
      contract: "work-evidence/v1",
      note:
        options.note ??
        "Sample answer responses observed by learning-svc tests/c17-*.integration.test.ts over Postgres (stub generation, synthetic work). Session ids, attempt keys, digests, receipt ids and times are placeholders. Rewrite with UPDATE_WORK_EVIDENCE_SAMPLES=1.",
      samples: sorted,
    };
    writeFileSync(path, `${JSON.stringify(out, null, 2)}\n`);
    return;
  }
  for (const name of names) assert.deepEqual(collected[name], file.samples[name], `sample receipt "${name}" differs from ${path.split("/").slice(-2).join("/")}`);
}

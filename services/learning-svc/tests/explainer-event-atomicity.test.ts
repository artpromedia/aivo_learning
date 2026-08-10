/**
 * Workstream A2 hardening — recordExplainerEvent must be atomic and honest:
 *
 *  - event insert + ledger transition share one transaction;
 *  - the compare-and-swap result is CHECKED: a lost race reconciles against
 *    the current durable row and retries (bounded), so the returned playback
 *    is always durable state;
 *  - a duplicate (replayed) event answers with the CURRENT ledger, not the
 *    stale pre-insert snapshot;
 *  - ledgerAdvanced reports what this call actually did.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { recordExplainerEvent } from "../src/services/lesson-explainer.js";

type Row = Record<string, any>;

/** Minimal drizzle-shaped double over one assignment row + an event table
 *  with (lessonSessionId, clientEventId) idempotency. `onCasAttempt` lets a
 *  test simulate a concurrent writer between read and update. */
function makeDb(assignment: Row, opts?: { onCasAttempt?: (attempt: number, current: Row) => void }) {
  const state = {
    assignment: { ...assignment },
    events: [] as Row[],
    casAttempts: 0,
    transactions: 0,
    inTx: 0,
  };

  function runner(_tx: boolean) {
    return {
      select() {
        return {
          from() {
            return {
              where: async () => [{ ...state.assignment }],
            };
          },
        };
      },
      insert() {
        return {
          values(v: Row) {
            return {
              onConflictDoNothing() {
                return {
                  returning: async () => {
                    const dup = state.events.some(
                      (e) =>
                        e.lessonSessionId === v.lessonSessionId &&
                        e.clientEventId != null &&
                        e.clientEventId === v.clientEventId,
                    );
                    if (dup) return [];
                    state.events.push({ ...v });
                    return [{ id: `evt_${state.events.length}` }];
                  },
                };
              },
            };
          },
        };
      },
      update() {
        return {
          set(patch: Row) {
            return {
              where(_cond: unknown) {
                const chain = {
                  returning: async () => {
                    state.casAttempts += 1;
                    opts?.onCasAttempt?.(state.casAttempts, state.assignment);
                    // The double honors the version predicate semantics: the
                    // caller CAS'd on the version it last read. We model that
                    // by letting onCasAttempt bump the stored version to
                    // simulate a concurrent commit; the predicate check is
                    // "did the caller read the current version?" — tracked
                    // via expectedVersion side-channel set by the test.
                    if (chain._expectedVersion !== state.assignment.version) return [];
                    state.assignment = {
                      ...state.assignment,
                      playbackState: patch.playbackState ?? state.assignment.playbackState,
                      progressMs: patch.progressMs ?? state.assignment.progressMs,
                      completedAt: patch.completedAt ?? state.assignment.completedAt,
                      skippedAt: patch.skippedAt ?? state.assignment.skippedAt,
                      shownAt: patch.shownAt ?? state.assignment.shownAt,
                      fallbackUsed: patch.fallbackUsed ?? state.assignment.fallbackUsed,
                      version: state.assignment.version + 1,
                    };
                    return [{ version: state.assignment.version }];
                  },
                  _expectedVersion: state.assignment.version,
                  // shownAt / fallback paths await the chain directly.
                  then(resolve: any) {
                    state.assignment = { ...state.assignment, ...patch };
                    resolve(undefined);
                  },
                };
                return chain;
              },
            };
          },
        };
      },
    };
  }

  const db: any = runner(false);
  db.transaction = async (fn: (tx: any) => Promise<any>) => {
    state.transactions += 1;
    state.inTx += 1;
    try {
      return await fn(runner(true));
    } finally {
      state.inTx -= 1;
    }
  };
  return { db, state };
}

const ASSIGNMENT = {
  id: "asg_1",
  lessonSessionId: "ses_1",
  assetId: "ast_1",
  playbackState: "not_started",
  progressMs: null,
  completedAt: null,
  skippedAt: null,
  shownAt: null,
  fallbackUsed: null,
  version: 1,
};

const EVENT_ARGS = {
  lessonSessionId: "ses_1",
  tenantId: "t1",
  learnerId: "l1",
  explainerId: "ast_1",
  eventType: "explainer_played",
  payload: {},
  clientEventId: "c1",
  positionMs: 0,
  surface: "web",
  log: { warn() {}, info() {}, error() {} } as any,
};

test("event insert and ledger transition run inside one transaction", async () => {
  const { db, state } = makeDb(ASSIGNMENT);
  const result = await recordExplainerEvent(db, { ...EVENT_ARGS });
  assert.ok(result);
  assert.equal(state.transactions, 1);
  assert.equal(result!.accepted, true);
  assert.equal(result!.duplicate, false);
  assert.equal(result!.ledgerAdvanced, true);
  assert.equal(result!.playback.state, "in_progress");
  assert.equal(state.assignment.playbackState, "in_progress");
  assert.equal(state.events.length, 1);
});

test("duplicate replay answers the CURRENT ledger, not the stale snapshot", async () => {
  const { db, state } = makeDb(ASSIGNMENT);
  await recordExplainerEvent(db, { ...EVENT_ARGS });
  // Simulate another device completing playback after the first event.
  state.assignment = { ...state.assignment, playbackState: "completed", version: 9 };
  const replay = await recordExplainerEvent(db, { ...EVENT_ARGS });
  assert.ok(replay);
  assert.equal(replay!.duplicate, true);
  assert.equal(replay!.ledgerAdvanced, false);
  // The pre-insert snapshot said in_progress; the durable truth is completed.
  assert.equal(replay!.playback.state, "completed");
  assert.equal(state.events.length, 1, "no second event row");
});

test("a lost CAS reconciles on the concurrent row and converges", async () => {
  const { db, state } = makeDb(ASSIGNMENT, {
    onCasAttempt(attempt, current) {
      if (attempt === 1) {
        // Concurrent writer commits between our read and our update: it
        // advanced the ledger to in_progress and bumped the version.
        state.assignment = { ...current, playbackState: "in_progress", progressMs: 0, version: current.version + 1 };
      }
    },
  });
  const result = await recordExplainerEvent(db, { ...EVENT_ARGS });
  assert.ok(result);
  assert.equal(result!.accepted, true);
  // Our transition (play → in_progress) was already carried by the winner:
  // the reconciled re-apply is a no-op, honestly reported.
  assert.equal(result!.ledgerAdvanced, false);
  assert.equal(result!.playback.state, "in_progress");
  assert.equal(state.assignment.playbackState, "in_progress");
});

test("cross-asset events are rejected, not re-pointed", async () => {
  const { db, state } = makeDb(ASSIGNMENT);
  const result = await recordExplainerEvent(db, { ...EVENT_ARGS, explainerId: "ast_OTHER" });
  assert.equal(result, null);
  assert.equal(state.events.length, 0);
  assert.equal(state.transactions, 0, "nothing to commit for a rejected event");
});

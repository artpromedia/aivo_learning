/**
 * Durable step-up jti replay ledger (consumed_step_up_jtis).
 *
 * The consume operation is an atomic INSERT ... ON CONFLICT DO NOTHING —
 * a conflict (zero rows returned) means the token was already used on any
 * replica, so the request is rejected. These tests drive the consume logic
 * through a minimal drizzle-shaped store double implementing exactly the
 * conflict semantics, plus the production fail-closed contract: with no
 * durable store configured, production/staging must throw rather than fall
 * back to the process-local cache.
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  checkAndConsumeJti,
  configureStepUpReplayStore,
} from "../src/services/step-up.js";

/** Drizzle-shaped double with real ON CONFLICT DO NOTHING semantics. */
function makeLedgerDouble() {
  const rows = new Map<string, { userId: string | null; expiresAt: Date }>();
  return {
    rows,
    insert() {
      return {
        values(v: { jti: string; userId: string | null; expiresAt: Date }) {
          return {
            onConflictDoNothing() {
              return {
                async returning() {
                  if (rows.has(v.jti)) return []; // conflict — already consumed
                  rows.set(v.jti, { userId: v.userId, expiresAt: v.expiresAt });
                  return [{ jti: v.jti }];
                },
              };
            },
          };
        },
      };
    },
    delete() {
      return {
        async where() {
          const now = Date.now();
          for (const [jti, row] of rows) {
            if (row.expiresAt.getTime() < now) rows.delete(jti);
          }
          return [];
        },
      };
    },
  };
}

const savedNodeEnv = process.env.NODE_ENV;

afterEach(() => {
  configureStepUpReplayStore(null);
  if (savedNodeEnv === undefined) delete (process.env as Record<string, unknown>).NODE_ENV;
  else (process.env as Record<string, string>).NODE_ENV = savedNodeEnv;
});

test("first consume succeeds, second consume of the same jti is a replay", async () => {
  const ledger = makeLedgerDouble();
  configureStepUpReplayStore(ledger);
  assert.equal(await checkAndConsumeJti("jti-durable-1", "user-a"), false, "first use accepted");
  assert.equal(await checkAndConsumeJti("jti-durable-1", "user-a"), true, "replay rejected");
  assert.equal(ledger.rows.get("jti-durable-1")?.userId, "user-a");
});

test("replay is rejected even when 'another replica' shares the ledger", async () => {
  // Two configure calls with the SAME backing store simulate two replicas:
  // whichever consumes first wins; the other sees the conflict.
  const ledger = makeLedgerDouble();
  configureStepUpReplayStore(ledger);
  assert.equal(await checkAndConsumeJti("jti-shared", "user-b"), false);
  configureStepUpReplayStore(ledger); // "replica 2" wiring
  assert.equal(await checkAndConsumeJti("jti-shared", "user-b"), true, "cross-replica replay rejected");
});

test("production without a configured durable store fails closed (throws)", async () => {
  configureStepUpReplayStore(null);
  (process.env as Record<string, string>).NODE_ENV = "production";
  await assert.rejects(
    () => checkAndConsumeJti("jti-prod-unconfigured"),
    /refusing to fall back to a process-local jti cache/,
  );
});

test("staging without a configured durable store fails closed (throws)", async () => {
  configureStepUpReplayStore(null);
  (process.env as Record<string, string>).NODE_ENV = "staging";
  await assert.rejects(
    () => checkAndConsumeJti("jti-staging-unconfigured"),
    /refusing to fall back to a process-local jti cache/,
  );
});

test("development without a db uses the process-local fallback (single-use still enforced)", async () => {
  configureStepUpReplayStore(null);
  (process.env as Record<string, string>).NODE_ENV = "test";
  const jti = `jti-dev-${Date.now()}`;
  assert.equal(await checkAndConsumeJti(jti), false);
  assert.equal(await checkAndConsumeJti(jti), true);
});

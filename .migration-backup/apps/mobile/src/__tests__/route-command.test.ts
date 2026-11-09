/**
 * Consumed-once command-ledger contract (rule R1/R2, handoff §01.2). The
 * documented deviation from the handoff snippet — `useRouteIntent` keeps
 * ADDRESS semantics, only the COMMAND aspect is single-use via
 * `useRouteCommand` — hangs off these ledger rules; the component-level
 * behavior (leave take view → same delivery never re-opens it, fresh
 * delivery does) is pinned in components/quiz-take-intent.test.tsx.
 */
import assert from "node:assert/strict";
import { test, beforeEach } from "node:test";
import { CommandLedger, routeCommandKey, commandLedger } from "../routeCommand.ts";
import { resolveDeepRoute, routeIntentKey } from "../routeParity.ts";

const at = (iso: string) => ({ receivedAt: iso, source: "universal_link" as const });
const quiz = (iso: string) => resolveDeepRoute("learner", ["quiz", "qz-9"], at(iso))!.intent;

let ledger: CommandLedger;
beforeEach(() => {
  ledger = new CommandLedger();
});

test("a delivery is fresh exactly once per screen (R1)", () => {
  const d1 = quiz("2026-08-20T00:00:00.000Z");
  assert.equal(ledger.isFresh("quizzes", d1), true);
  ledger.consume("quizzes", d1);
  assert.equal(ledger.isFresh("quizzes", d1), false, "re-render/refresh/Back must never re-issue the command");
});

test("a genuine re-delivery (new receivedAt) is a fresh command (R2)", () => {
  const d1 = quiz("2026-08-20T00:00:00.000Z");
  const d2 = quiz("2026-08-20T00:05:00.000Z");
  // Same route identity — the navState layer treats them as one entry…
  assert.equal(routeIntentKey(d1), routeIntentKey(d2));
  // …but each DELIVERY is its own command.
  ledger.consume("quizzes", d1);
  assert.equal(ledger.isFresh("quizzes", d2), true);
});

test("consumption is screen-scoped — one screen's hand-off never starves another", () => {
  const d1 = quiz("2026-08-20T00:00:00.000Z");
  ledger.consume("quizzes", d1);
  assert.equal(ledger.isFresh("some-other-screen", d1), true);
});

test("different records are independent commands", () => {
  const a = resolveDeepRoute("parent", ["parent", "learners", "l-1"], at("2026-08-20T00:00:00.000Z"))!.intent;
  const b = resolveDeepRoute("parent", ["parent", "learners", "l-2"], at("2026-08-20T00:00:00.000Z"))!.intent;
  ledger.consume("learner-detail", a);
  assert.equal(ledger.isFresh("learner-detail", b), true);
  assert.notEqual(routeCommandKey("learner-detail", a), routeCommandKey("learner-detail", b));
});

test("subview changes are distinct commands (routeIntentKey carries the subview)", () => {
  const overview = resolveDeepRoute("parent", ["parent", "learners", "l-1"], at("2026-08-20T00:00:00.000Z"))!.intent;
  const homework = resolveDeepRoute("parent", ["parent", "learners", "l-1", "homework"], at("2026-08-20T00:00:00.000Z"))!.intent;
  ledger.consume("learner-detail", overview);
  assert.equal(ledger.isFresh("learner-detail", homework), true);
});

test("a null intent is never a command", () => {
  assert.equal(ledger.isFresh("quizzes", null), false);
});

test("reset clears the ledger (process-restart semantics)", () => {
  const d1 = quiz("2026-08-20T00:00:00.000Z");
  commandLedger.consume("quizzes", d1);
  assert.equal(commandLedger.isFresh("quizzes", d1), false);
  commandLedger.reset();
  assert.equal(commandLedger.isFresh("quizzes", d1), true);
});

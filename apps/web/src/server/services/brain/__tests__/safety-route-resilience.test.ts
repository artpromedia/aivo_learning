/**
 * Profile Visibility & Recap pack §1 — the safe line is reachable on every
 * entry path: it is resolved before the session lookup (an unreadable or
 * foreign session id cannot turn it into a 500), and a failed escalation
 * write is logged and named in the trace instead of costing the learner the
 * reply.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import type { Actor } from "../../../core/rbac";
import { takeTurn, screenLearnerMessage } from "../turn";

const T = "tenant-safety-resilience";
const learner: Actor = { id: "lrn-sr", role: "learner", tenantId: T };
let db: Db;

beforeEach(async () => {
  db = await createTestDb();
});

describe("safety route resilience", () => {
  it("serves the safe line for a session id the web store cannot resolve (e.g. a governed learning-svc session)", async () => {
    const message = "I'm scared and alone";
    const expected = screenLearnerMessage(message);
    expect(expected.route).toBe("safety_route");
    const d = await takeTurn(db, learner, "lrn-sr", {
      subject: "math",
      signal: "unsure",
      context: { message, sessionId: "00000000-0000-4000-8000-00000000beef", stepId: "n3" },
    });
    expect(d.action).toBe("safety_route");
    expect(d.utterance).toBe(expected.route === "safety_route" ? expected.reply : "");
  });

  it("serves the safe line when recording the escalation fails, and says so in the trace", async () => {
    const insert = db.insert.bind(db);
    const spy = vi.spyOn(db, "insert").mockImplementation(((table: unknown) => {
      if (table === s.guardrailEvents) throw new Error("guardrail_events unavailable");
      return insert(table as never);
    }) as typeof db.insert);
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const message = "nobody likes me";
      const expected = screenLearnerMessage(message);
      const d = await takeTurn(db, learner, "lrn-sr", { subject: "math", signal: "unsure", context: { message } });
      expect(d.utterance).toBe(expected.route === "safety_route" ? expected.reply : "");
      expect(d.blocked).toBe(true);
      expect(d.rationale).toMatch(/escalation_failed/);
      expect(err.mock.calls.some((c) => String(c[0]).includes("chat_safety_escalation_failed"))).toBe(true);
    } finally {
      spy.mockRestore();
      err.mockRestore();
    }
  });
});

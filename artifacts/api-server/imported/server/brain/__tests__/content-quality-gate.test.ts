/**
 * Content-quality GATE (gap C) — the side-effecting wrapper that decides whether model output may
 * reach a learner and, on failure, publishes content.quality.failed (dimensions only, no raw text).
 * Proves the gate's decision + event emission on in-memory PGlite.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../db/client";
import * as s from "../../db/schema";
import { EVENTS } from "../../events/types";
import { _resetSubscribers } from "../../events/bus";
import { applyContentQualityGate } from "../contentQualityGate";

const T = "tenant-cq-gate";
const LEARNER = "learner-cq-1";

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  _resetSubscribers();
});
afterEach(() => _resetSubscribers());

async function qualityFailedEvents() {
  return db
    .select()
    .from(s.eventLog)
    .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.CONTENT_QUALITY_FAILED)));
}

describe("applyContentQualityGate", () => {
  it("passes clean grade-appropriate content and emits no event", async () => {
    const gate = await applyContentQualityGate(db, {
      text: "Great work! Let us add two numbers. Three plus four makes seven. Try the next one.",
      ctx: { gradeBand: "3-5" },
      tenantId: T,
      learnerId: LEARNER,
      source: "tutor_turn",
    });
    expect(gate.passed).toBe(true);
    expect(await qualityFailedEvents()).toHaveLength(0);
  });

  it("rejects a template/placeholder leak and publishes content.quality.failed (no raw text)", async () => {
    const gate = await applyContentQualityGate(db, {
      text: "Hi {{learner_name}}, your answer to TODO: insert problem here is correct.",
      tenantId: T,
      learnerId: LEARNER,
      source: "tutor_turn",
    });
    expect(gate.passed).toBe(false);

    const events = await qualityFailedEvents();
    expect(events).toHaveLength(1);
    const payload = events[0].payload as { source?: string; score?: number; dimensions?: string[] };
    expect(payload.source).toBe("tutor_turn");
    expect(payload.dimensions).toContain("placeholder");
    expect(typeof payload.score).toBe("number");
    // Privacy: the event must NOT carry the raw generated text.
    expect(JSON.stringify(events[0].payload)).not.toMatch(/learner_name|insert problem/);
  });

  it("rejects PII leakage in model output", async () => {
    const gate = await applyContentQualityGate(db, {
      text: "Sure — email your parent at jane.doe@example.com and call 415-555-0199 to continue.",
      tenantId: T,
      learnerId: LEARNER,
      source: "tutor_turn",
    });
    expect(gate.passed).toBe(false);
    const events = await qualityFailedEvents();
    expect(events).toHaveLength(1);
    expect((events[0].payload as { dimensions?: string[] }).dimensions).toContain("pii");
  });
});

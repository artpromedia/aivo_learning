process.env.NODE_ENV = "test";

import { beforeAll, describe, expect, it } from "vitest";
import { setupTestStack, seedIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";
}, 120_000);

describe("IDEA-event routes + timeline read model", () => {
  it("records a consent_received event, stamps the deadline it starts, and the timeline reports it open/not-overdue", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app } = stack;
    const identity = await seedIdentity(stack.db);

    const planRes = await app.inject({
      method: "POST",
      url: "/api/iep/plans",
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { learnerId: identity.learnerId },
    });
    expect(planRes.statusCode, planRes.body).toBe(201);
    const planId = planRes.json().id as string;

    const occurredAt = "2026-01-05T00:00:00.000Z";
    const created = await app.inject({
      method: "POST",
      url: `/api/iep/learners/${identity.learnerId}/idea-events`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { eventType: "consent_received", occurredAt, planId },
    });
    expect(created.statusCode, created.body).toBe(201);
    const event = created.json();
    expect(event.eventType).toBe("consent_received");
    expect(event.startsTimelineRuleId).toBe("FB-TL-EVAL-60");
    expect(event.startsDueDate).toBe("2026-03-06"); // 60 calendar days after occurredAt

    const listed = await app.inject({
      method: "GET",
      url: `/api/iep/learners/${identity.learnerId}/idea-events`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
    });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().some((e: { id: string }) => e.id === event.id)).toBe(true);

    // asOf just after occurredAt: well inside the 60-day window.
    const timelineEarly = await app.inject({
      method: "GET",
      url: `/api/iep/learners/${identity.learnerId}/timeline?asOf=2026-01-10T00:00:00.000Z`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
    });
    expect(timelineEarly.statusCode).toBe(200);
    const earlyBody = timelineEarly.json();
    const earlyDeadline = earlyBody.open.find((d: { ruleId: string }) => d.ruleId === "FB-TL-EVAL-60");
    expect(earlyDeadline).toBeDefined();
    expect(earlyDeadline.overdue).toBe(false);
    expect(earlyDeadline.dueDate).toBe("2026-03-06");

    // asOf well past the 60-day due date: overdue.
    const timelineLate = await app.inject({
      method: "GET",
      url: `/api/iep/learners/${identity.learnerId}/timeline?asOf=2026-04-01T00:00:00.000Z`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
    });
    const lateDeadline = timelineLate.json().open.find((d: { ruleId: string }) => d.ruleId === "FB-TL-EVAL-60");
    expect(lateDeadline.overdue).toBe(true);
  }, 30_000);

  it("an evaluation_completed event satisfies the deadline the consent_received event started", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app } = stack;
    const identity = await seedIdentity(stack.db);

    const planRes = await app.inject({
      method: "POST",
      url: "/api/iep/plans",
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { learnerId: identity.learnerId },
    });
    const planId = planRes.json().id as string;

    const consentAt = "2026-02-01T00:00:00.000Z";
    const consent = await app.inject({
      method: "POST",
      url: `/api/iep/learners/${identity.learnerId}/idea-events`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { eventType: "consent_received", occurredAt: consentAt, planId },
    });

    const completedAt = "2026-02-20T00:00:00.000Z";
    const completedRes = await app.inject({
      method: "POST",
      url: `/api/iep/learners/${identity.learnerId}/idea-events`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { eventType: "evaluation_completed", occurredAt: completedAt, planId },
    });
    expect(completedRes.statusCode, completedRes.body).toBe(201);
    const completedEvent = completedRes.json();
    expect(completedEvent.satisfiesTimelineRuleId).toBe("FB-TL-EVAL-60");
    expect(completedEvent.satisfiesIdeaEventId).toBe(consent.json().id);

    const timeline = await app.inject({
      method: "GET",
      url: `/api/iep/learners/${identity.learnerId}/timeline?asOf=2026-03-01T00:00:00.000Z`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
    });
    const body = timeline.json();
    expect(body.open.some((d: { ruleId: string }) => d.ruleId === "FB-TL-EVAL-60")).toBe(false);
    const satisfied = body.satisfied.find((s: { ruleId: string }) => s.ruleId === "FB-TL-EVAL-60");
    expect(satisfied).toBeDefined();
    expect(satisfied.onTime).toBe(true);
  }, 30_000);

  it("denies a bare guardian from recording an IDEA event", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app } = stack;
    const identity = await seedIdentity(stack.db);

    const denied = await app.inject({
      method: "POST",
      url: `/api/iep/learners/${identity.learnerId}/idea-events`,
      headers: { authorization: `Bearer ${identity.guardian.token}` },
      payload: { eventType: "consent_received", occurredAt: "2026-01-01T00:00:00.000Z" },
    });
    expect(denied.statusCode).toBe(403);
  }, 30_000);

  it("rejects an unknown eventType at the schema layer", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app } = stack;
    const identity = await seedIdentity(stack.db);

    const rejected = await app.inject({
      method: "POST",
      url: `/api/iep/learners/${identity.learnerId}/idea-events`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: { eventType: "not_a_real_event_type", occurredAt: "2026-01-01T00:00:00.000Z" },
    });
    expect(rejected.statusCode).toBe(400);
  }, 30_000);
});

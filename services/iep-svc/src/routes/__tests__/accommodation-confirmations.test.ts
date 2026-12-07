process.env.NODE_ENV = "test";

import { randomUUID } from "node:crypto";
import { beforeAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { accommodationTokenMappings, agentReviewBatches, spedAccommodationConfirmations } from "@aivo/db";
import { seedIdentity, setupTestStack, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
beforeAll(async () => { stack = await setupTestStack(); }, 120_000);

it("limits decisions to the plan case manager or the owner parent and returns only the live decision", async (ctx) => {
  if (!stack) return ctx.skip("No test Postgres configured");
  const { app, db } = stack;
  const identity = await seedIdentity(db);
  const other = await seedIdentity(db);
  const auth = (token: string) => ({ authorization: `Bearer ${token}` });
  const path = `/api/iep/learners/${identity.learnerId}/accommodation-confirmations`;
  const reviewedAt = new Date("2026-01-01T00:00:00Z");
  const batch = `accommodation-route-${randomUUID()}`;
  await db.insert(agentReviewBatches).values({ batch, scope: "accommodation_token_mappings" });
  const [rule] = await db.insert(accommodationTokenMappings).values({
    pattern: batch, match: "normalized_exact", supportToken: "extended_time", active: true,
    agentBatch: batch, agentReviewedAt: reviewedAt, agentWriter: "fixture-writer", agentReviewer: "fixture-reviewer",
  }).returning();
  const item = { source: "iep", planId: identity.planId!, accommodationText: batch, supportToken: "extended_time", mappingId: rule!.id };
  const put = (token: string, data: typeof item | Omit<typeof item, "planId" | "mappingId">, decision: string) =>
    app.inject({ method: "PUT", url: path, headers: auth(token), payload: { ...data, decision } });
  const get = (token: string, data: Record<string, string>) =>
    app.inject({ method: "GET", url: `${path}?${new URLSearchParams(data)}`, headers: auth(token) });
  const pending = await get(identity.caseManager.token, item);
  expect(pending.statusCode, pending.body).toBe(200);
  expect(pending.json()).toEqual({ confirmationStatus: "pending", confirmedAt: null, reviewedAt: null, agentReviewedAt: reviewedAt.toISOString() });
  expect((await put(identity.teacher.token, item, "confirmed")).statusCode).toBe(403);
  expect((await put(identity.guardian.token, item, "confirmed")).statusCode).toBe(403);
  expect((await put(identity.caseManager.token, { ...item, source: "section_504" }, "confirmed")).statusCode).toBe(403);
  const confirmed = await put(identity.caseManager.token, item, "confirmed");
  expect(confirmed.statusCode, confirmed.body).toBe(200);
  expect(confirmed.json()).toMatchObject({ confirmationStatus: "confirmed", confirmedAt: expect.any(String) });
  const declined = await put(identity.caseManager.token, { ...item, accommodationText: batch.toUpperCase() }, "declined");
  expect(declined.statusCode, declined.body).toBe(200);
  expect((await get(identity.caseManager.token, item)).json()).toEqual({
    confirmationStatus: "declined", confirmedAt: null, reviewedAt: null, agentReviewedAt: reviewedAt.toISOString(),
  });
  const rows = await db.select().from(spedAccommodationConfirmations).where(eq(spedAccommodationConfirmations.learnerId, identity.learnerId));
  expect(rows).toHaveLength(2);
  expect(rows.find((row) => row.decision === "confirmed")?.supersededAt).toBeInstanceOf(Date);

  const parentItem = { source: "parent", accommodationText: "Extra time at home", supportToken: "extended_time" };
  expect((await put(other.guardian.token, parentItem, "confirmed")).statusCode).toBe(403);
  expect((await put(identity.caseManager.token, parentItem, "confirmed")).statusCode).toBe(403);
  const parent = await put(identity.guardian.token, parentItem, "confirmed");
  expect(parent.statusCode, parent.body).toBe(200);
  expect((await get(identity.guardian.token, parentItem)).json()).toEqual(parent.json());

  const plan504 = await app.inject({
    method: "POST", url: "/api/iep/plans", headers: auth(identity.caseManager.token),
    payload: { learnerId: identity.learnerId, planType: "section_504" },
  });
  expect(plan504.statusCode, plan504.body).toBe(201);
  const decision504 = await put(identity.caseManager.token, { ...item, source: "section_504", planId: plan504.json().id }, "confirmed");
  expect(decision504.statusCode, decision504.body).toBe(200);
});

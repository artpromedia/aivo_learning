process.env.NODE_ENV = "test";

import { beforeAll, describe, expect, it } from "vitest";
import { setupTestStack, seedIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres)";
}, 120_000);

describe("daily home-school sheets, school side (DV11, DB-13)", () => {
  it("staff write one school sheet per day (re-writes update it) and read the range; others are refused", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const url = (d: string) => `/api/iep/learners/${identity.learnerId}/daily-sheets/${d}`;
    const auth = (t: string) => ({ authorization: `Bearer ${t}` });
    const first = await app.inject({ method: "PUT", url: url("2026-12-07"), headers: auth(identity.caseManager.token), payload: { entries: [{ topic: "communication", text: "Used the AAC board for snack" }] } });
    expect(first.statusCode, first.body).toBe(200);
    const again = await app.inject({ method: "PUT", url: url("2026-12-07"), headers: auth(identity.caseManager.token), payload: { entries: [{ topic: "communication", text: "Used the AAC board for snack" }, { topic: "successes", text: "Finished the puzzle" }] } });
    expect(again.statusCode, again.body).toBe(200);
    expect(again.json().id).toBe(first.json().id);
    expect(again.json().entries).toHaveLength(2);
    expect((await app.inject({ method: "PUT", url: url("2026-12-07"), headers: auth(identity.caseManager.token), payload: { entries: [{ topic: "diagnosis", text: "x" }] } })).statusCode).toBe(400);
    expect((await app.inject({ method: "PUT", url: url("2026-12-07"), headers: auth(identity.guardian.token), payload: { entries: [] } })).statusCode).toBe(403);
    const list = await app.inject({ method: "GET", url: `/api/iep/learners/${identity.learnerId}/daily-sheets?from=2026-12-01&to=2026-12-31`, headers: auth(identity.caseManager.token) });
    expect(list.statusCode, list.body).toBe(200);
    expect(list.json().sheets.map((s: any) => s.authorRole)).toEqual(["school"]);
  });
});

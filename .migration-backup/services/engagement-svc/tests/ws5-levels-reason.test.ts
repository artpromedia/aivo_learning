/**
 * Redesign addendum C1 (WS5 mobile getLearnerLevels) — real Postgres + a
 * learning-svc double.
 *
 *   - default answer is the frozen IX01 `{ learnerId, levels }` envelope;
 *   - `?contract=v2` adds `state`, `reason` ("not_placed" | "not_configured")
 *     and `readAt`;
 *   - an unreadable upstream is a typed 503 `temporarily_unavailable`, never
 *     an empty list.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";

const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
const SKIP = !URL;
const fx = (label: string, body: unknown) => {
  if (process.env.WS5_FIXTURES === "1") console.log(`WS5_FIXTURE ${label} ${JSON.stringify(body)}`);
};

let app: any;
let teardown: (() => Promise<void>) | null = null;
let stub: Server | null = null;
/** What the learning-svc double answers next, per learner id in the URL. */
const answers = new Map<string, { status: number; body: unknown }>();
const tokens: Record<string, string> = {};
const learnerIds: Record<string, string> = {};

test("pure: levelsState names why a list is empty", async () => {
  const { levelsState } = await import("../src/routes/levels.js");
  assert.deepEqual(levelsState({ subjects: {} }, []), { state: "empty", reason: "not_placed" });
  assert.deepEqual(
    levelsState({ subjects: { latin: { subjectKey: "latin", gradeBand: "4", deliveryLevel: null } } }, []),
    { state: "empty", reason: "not_configured" },
  );
  assert.deepEqual(
    levelsState({ subjects: {} }, [{ tutorSlug: "nova", subjectKey: "math", deliveryBand: null, gradeBand: null, skillsMastered: 0, skillsToGrade: null, caughtUp: false }]),
    { state: "ok", reason: null },
  );
});

before(async () => {
  if (SKIP) return;
  stub = createServer((req, res) => {
    const id = Object.keys(learnerIds).find((k) => req.url?.includes(learnerIds[k]!)) ?? "";
    const answer = answers.get(id) ?? { status: 500, body: {} };
    res.writeHead(answer.status, { "content-type": "application/json" });
    res.end(JSON.stringify(answer.body));
  });
  await new Promise<void>((resolve) => stub!.listen(0, "127.0.0.1", resolve));
  process.env.LEARNING_SVC_URL = `http://127.0.0.1:${(stub.address() as { port: number }).port}`;

  const { provisionTestDatabase, tenants, users, learners } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const provisioned = await provisionTestDatabase(URL);
  teardown = provisioned.teardown;
  app = await buildApp(provisioned.db);
  await app.ready();

  const tenantId = randomUUID();
  await provisioned.db.insert(tenants).values({ id: tenantId, name: "WS5 Levels", type: "B2C_FAMILY" } as any);
  const [parent] = await provisioned.db
    .insert(users)
    .values({ tenantId, name: "WS5 Parent", role: "PARENT", email: `ws5-parent-${randomUUID()}@test.local` } as any)
    .returning();
  for (const label of ["unplaced", "unmapped", "placed", "down"]) {
    const [user] = await provisioned.db
      .insert(users)
      .values({ tenantId, name: `WS5 ${label}`, role: "LEARNER", email: `ws5-${label}-${randomUUID()}@test.local` } as any)
      .returning();
    const [learner] = await provisioned.db
      .insert(learners)
      .values({ tenantId, userId: user.id, parentId: parent.id, name: `WS5 ${label}`, gradeLevel: "4" } as any)
      .returning();
    learnerIds[label] = learner.id;
    tokens[label] = await signJWT({ sub: user.id, role: "LEARNER", tenantId } as any);
  }
  answers.set("unplaced", { status: 200, body: { subjects: {} } });
  answers.set("unmapped", { status: 200, body: { subjects: { latin: { subjectKey: "latin", gradeBand: "4", deliveryLevel: null } } } });
  answers.set("placed", {
    status: 200,
    body: { subjects: { math: { subjectKey: "math", gradeBand: "4", deliveryLevel: "3", caughtUp: false, skillsToGrade: 7, counts: { masteredIndependent: 5 } } } },
  });
  answers.set("down", { status: 500, body: { error: "boom" } });
});

after(async () => {
  if (SKIP) return;
  await app?.close?.();
  if (teardown) await teardown();
  if (stub) await new Promise<void>((resolve) => stub!.close(() => resolve()));
});

async function levels(label: string, v2: boolean) {
  const res = await app.inject({
    method: "GET",
    url: `/api/engagement/learners/${learnerIds[label]}/levels${v2 ? "?contract=v2" : ""}`,
    headers: { authorization: `Bearer ${tokens[label]}` },
  });
  return { status: res.statusCode, body: res.json() };
}

test("levels: legacy envelope by default; ?contract=v2 adds state/reason/readAt; 503 fail-closed", { skip: SKIP }, async () => {
  const legacy = await levels("unplaced", false);
  assert.equal(legacy.status, 200);
  assert.deepEqual(Object.keys(legacy.body).sort(), ["learnerId", "levels"], "frozen IX01 envelope unchanged");

  const unplaced = await levels("unplaced", true);
  assert.equal(unplaced.status, 200);
  assert.deepEqual(unplaced.body.levels, []);
  assert.equal(unplaced.body.state, "empty");
  assert.equal(unplaced.body.reason, "not_placed");
  assert.ok(Date.parse(unplaced.body.readAt));
  fx("levels.v2.not_placed", unplaced.body);

  const unmapped = await levels("unmapped", true);
  assert.equal(unmapped.body.reason, "not_configured");

  const placed = await levels("placed", true);
  assert.equal(placed.body.state, "ok");
  assert.equal(placed.body.reason, null);
  assert.equal(placed.body.levels.length, 1);
  fx("levels.v2.ok", placed.body);

  const down = await levels("down", true);
  assert.equal(down.status, 503);
  assert.equal(down.body.code, "temporarily_unavailable");
  assert.equal(down.body.retryable, true);
  fx("levels.503", down.body);
});

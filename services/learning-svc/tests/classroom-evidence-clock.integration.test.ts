import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

for (const zone of ["America/Chicago", "Asia/Tokyo", "Asia/Kolkata", "UTC"]) {
  test(`classroom verdict timestamps and the class evidence window agree in ${zone}`, { skip: dbSuiteSkip() }, async () => {
    const { provisionTestDatabase, lessonShellEvents } = await import("@aivo/db");
    const { sessionEvidence } = await import("../src/services/classroom/live-state.js");
    const { db, teardown } = await provisionTestDatabase();
    const rollback = new Error("discard synthetic verdict");
    try {
      await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('TimeZone', ${zone}, true)`);
        const [clock] = await tx.execute(sql`SELECT floor(extract(epoch FROM CURRENT_TIMESTAMP) * 1000)::bigint AS ms`);
        const now = Number(clock.ms);
        const lessonSessionId = randomUUID();
        await tx.insert(lessonShellEvents).values({
          lessonSessionId, learnerId: randomUUID(), tenantId: randomUUID(), tutorSlug: "spark",
          eventType: "answer_incorrect", payload: { verdict: { result: "incorrect" } },
        });
        const duringClass = await sessionEvidence(tx, lessonSessionId, new Date(now - 1));
        assert.equal(duringClass.attempted, 1);
        assert.equal(duringClass.lastEvidenceAt?.getTime(), now);
        const nextClass = await sessionEvidence(tx, lessonSessionId, new Date(now + 1));
        assert.equal(nextClass.attempted, 0);
        assert.equal(nextClass.lastEvidenceAt, null);
        throw rollback;
      }).catch(error => { if (error !== rollback) throw error; });
    } finally {
      await teardown();
    }
  });
}

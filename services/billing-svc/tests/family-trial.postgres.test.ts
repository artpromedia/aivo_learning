import { test } from "node:test";
import { readFile } from "node:fs/promises";
import postgres from "postgres";

test("family trials enforce household ownership, replay, exact expiry and paid precedence", {
  skip: !process.env.DATABASE_URL,
}, async () => {
  const db = postgres(process.env.DATABASE_URL!, { max: 1 });
  const checks = await readFile(new URL("./fixtures/family-trial-boundaries.sql", import.meta.url), "utf8");
  try {
    await db.unsafe("BEGIN");
    await db.unsafe(checks);
  } finally {
    try { await db.unsafe("ROLLBACK"); } finally { await db.end(); }
  }
});

test("concurrent requests can start only one trial for a household", { skip: !process.env.DATABASE_URL }, async () => {
  const { randomUUID } = await import("node:crypto");
  const assert = (await import("node:assert/strict")).default;
  const db = postgres(process.env.DATABASE_URL!, { max: 6 });
  const household = randomUUID(), owner = randomUUID(), childUser = randomUUID(), child = randomUUID();
  try {
    await db.begin(async tx => {
      await tx`INSERT INTO tenants(id,name,type,status) VALUES (${household},'Concurrent trial test','B2C_FAMILY','active')`;
      await tx`INSERT INTO users(id,tenant_id,name,email,role) VALUES
        (${owner},${household},'Owner',${owner + "@trial.example"},'PARENT'),
        (${childUser},${household},'Learner',${childUser + "@trial.example"},'LEARNER')`;
      await tx`INSERT INTO learners(id,tenant_id,user_id,parent_id,name)
        VALUES (${child},${household},${childUser},${owner},'Trial learner')`;
    });
    const replies = await Promise.all(Array.from({ length: 10 }, (_, i) =>
      db`SELECT * FROM start_family_plan_trial(${household},${child},${owner},${i % 2 ? "pro" : "premium"},'2026-11-22.1')`));
    const outcomes = replies.flat().map(r => r.outcome);
    assert.equal(outcomes.filter(o => o === "started").length, 1);
    assert.equal(outcomes.filter(o => o === "active").length, 4);
    assert.equal(outcomes.filter(o => o === "trial_used").length, 5);
  } finally {
    try {
      await db.begin(async tx => {
        await tx`DELETE FROM family_plan_trials WHERE tenant_id=${household}`;
        await tx`DELETE FROM learners WHERE id=${child} AND tenant_id=${household}`;
        await tx`DELETE FROM users WHERE tenant_id=${household}`;
        await tx`DELETE FROM tenants WHERE id=${household}`;
      });
    } finally { await db.end(); }
  }
});

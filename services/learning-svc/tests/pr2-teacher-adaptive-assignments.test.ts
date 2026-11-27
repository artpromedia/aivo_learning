/**
 * PR2 unit tests: Teacher adaptive assignment creation (standards/skills
 * picker, priority objective metadata, decoupled from CLASSROOM_LIVE_SESSIONS)
 * and class mastery small-group suggestions.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { buildSuggestedMasteryGroups, registerAssignmentRoutes } from "../src/routes/assignments.js";

describe("PR2 Class Mastery Small Groups & Adaptive Assignment Picker", () => {
  it("groups learners into needsReteach (<0.60), corePractice (0.60-0.84), extension (>=0.85), and unassessed", () => {
    const groups = buildSuggestedMasteryGroups([
      { learnerId: "l-1", name: "Maya", masteryScore: 0.42 },
      { learnerId: "l-2", name: "Liam", masteryScore: 0.72 },
      { learnerId: "l-3", name: "Noah", masteryScore: 0.91 },
      { learnerId: "l-4", name: "Zoe", masteryScore: null },
    ]);
    assert.deepEqual(groups.needsReteach.map((m) => m.learnerId), ["l-1"]);
    assert.deepEqual(groups.corePractice.map((m) => m.learnerId), ["l-2"]);
    assert.deepEqual(groups.extension.map((m) => m.learnerId), ["l-3"]);
    assert.deepEqual(groups.unassessed.map((m) => m.learnerId), ["l-4"]);
  });

  it("exposes GET /api/learning/skills/picker decoupled from CLASSROOM_LIVE_SESSIONS", async () => {
    const prevFlag = process.env.AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS;
    process.env.AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS = "false";
    const app = Fastify({ logger: false });
    app.addHook("preHandler", async (req: any) => {
      req.auth = { sub: "teacher-1", tenantId: "tenant-district-1", role: "TEACHER" };
    });
    registerAssignmentRoutes(app, {});
    await app.ready();

    try {
      const res = await app.inject({
        method: "GET",
        url: "/api/learning/skills/picker?subject=math&limit=10",
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json();
      assert.equal(Array.isArray(body.skills), true);
      assert.ok(body.skills.length > 0, "expected math skills from curriculum graph");
      assert.ok(body.skills[0].skillCode);
      assert.ok(body.skills[0].label);
    } finally {
      if (prevFlag === undefined) delete process.env.AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS;
      else process.env.AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS = prevFlag;
      await app.close();
    }
  });
});

/**
 * F3 — content sufficiency routes over real Postgres (DATABASE_URL-gated).
 *
 *   F3-B1  create scope → run forecast → tasks opened once (a second run
 *          confirms, never duplicates) → review approve → next forecast
 *          carries the approval as an assumption and the cell recovers.
 *   F3-B2  refusals: no token 401, PARENT and DISTRICT_ADMIN 403 in the
 *          platform namespace, SUPPORT lacks curriculum.read, ENGINEERING
 *          reads but cannot write.
 *   F3-B5  stale expectedVersion ⇒ 409 STALE_VERSION; a run pinned to an
 *          old scope version ⇒ 409; a run after archiving ⇒ 409.
 *
 * Inventory tables are read for real (they are empty in the test database,
 * so every cell is short on day 1); the `@aivo/item-bank` loader is injected
 * to fail as an unlinked package so that source deterministically reads
 * `unavailable` and coverage is `partial`, whatever the local node_modules
 * happen to link (the linked read path is covered by the engine suite).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { eq, like } from "drizzle-orm";
import {
  assessmentBankItems,
  assessmentBankVersions,
  contentPacks,
  contentSufficiencyScopes,
  createDb,
  generatedLessonScripts,
} from "@aivo/db";
import { signJWT } from "@aivo/security";
import { requirePlatformActor } from "../src/lib/namespace-guards.js";
import { registerContentSufficiencyRoutes } from "../src/routes/content-sufficiency.js";

const SKIP = !process.env.DATABASE_URL;
const BASE = "/api/admin-svc/platform/content-sufficiency";
const KEY_PREFIX = `f3-test-${Date.now()}`;
// Per-run skill id: inventory readers are global (every published pack, every
// approved bank version…), so rows other suites leave in the shared test
// database must never align with this scope's skill. Global `counted` values
// are therefore asserted as deltas against a baseline forecast, while
// cell-level eligibility stays absolute.
const SKILL = `test.f3.${Date.now()}.NF.A.1`;

async function tokenFor(role: string, extra: Record<string, unknown> = {}) {
  return `Bearer ${await signJWT({
    sub: "11119999-0000-4000-8000-0000000000f3",
    role,
    email: `${role.toLowerCase()}@aivo.test`,
    ...extra,
  } as any)}`;
}

async function buildApp() {
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  await app.register(async (platform) => {
    platform.addHook("preHandler", requirePlatformActor);
    registerContentSufficiencyRoutes(platform, db, {
      inventory: {
        itemBankLoader: async () => {
          throw new Error("Cannot find module '@aivo/item-bank' (injected: package not linked)");
        },
      },
    });
  });
  await app.ready();
  return { app, db };
}

function scopeBody(scopeKey: string, overrides: Record<string, unknown> = {}) {
  return {
    scopeKey,
    name: "District X — Grade 3 fractions (en)",
    targetSkills: [{ skillId: SKILL, subject: "math", gradeBand: "3" }],
    language: "en",
    responseModes: ["selection"],
    requiredAccommodations: [],
    scenario: {
      learners: 10,
      sessionsPerWeek: 2,
      itemsPerSession: { teaching: 1, practice: 2, independent_check: 1, delayed_transfer_probe: 1 },
      maxExposuresPerItem: 3,
      spacedRepetitionShare: 0,
      confidence: "medium",
    },
    ...overrides,
  };
}

type Json = Record<string, any>;

test("F3 content sufficiency routes", { skip: SKIP }, async (t) => {
  const { app, db } = await buildApp();
  const admin = await tokenFor("PLATFORM_ADMIN");
  const call = (method: "GET" | "POST" | "PATCH", url: string, auth: string | null, payload?: unknown) =>
    app.inject({ method, url, headers: auth ? { authorization: auth } : {}, payload });

  try {
    await t.test("F3-B1 create scope → forecast → tasks once → approve → next forecast", async () => {
      const key = `${KEY_PREFIX}-b1`;
      const created = await call("POST", `${BASE}/scopes`, admin, scopeBody(key));
      assert.equal(created.statusCode, 201, created.body);
      const createdBody = created.json() as Json;
      assert.deepEqual(createdBody.source, { service: "admin-svc", contract: "product-success/f3@1" });
      assert.ok(createdBody.asOf);
      assert.equal(createdBody.replayed, false);
      assert.equal(createdBody.operation.auditStatus, "confirmed");
      const scope = createdBody.scope;
      assert.equal(scope.version, 1);
      assert.equal(scope.status, "active");
      assert.equal(scope.tenantId, null);

      // Caller-key replay returns the original row.
      const replay = await call("POST", `${BASE}/scopes`, admin, scopeBody(key, { name: "different" }));
      assert.equal(replay.statusCode, 200);
      assert.equal((replay.json() as Json).replayed, true);
      assert.equal((replay.json() as Json).scope.id, scope.id);
      assert.equal((replay.json() as Json).scope.name, scope.name);

      // Run 1: empty inventories ⇒ every cell short on day 1 ⇒ one task per cell.
      const run1 = await call("POST", `${BASE}/scopes/${scope.id}/forecasts`, admin, {});
      assert.equal(run1.statusCode, 201, run1.body);
      const f1 = (run1.json() as Json).forecast;
      assert.equal(f1.runNo, 1);
      assert.equal(f1.scopeVersion, 1);
      assert.equal(f1.engineVersion, "sufficiency-engine/1");
      assert.equal(f1.confidence, "medium");
      assert.match(f1.digest, /^sha256:[0-9a-f]{64}$/);
      assert.equal(f1.cells.length, 4);
      assert.ok(f1.cells.every((c: Json) => c.eligible === 0 && c.firstInsufficientDay === 1));
      assert.equal(f1.firstShortage.day, 1);
      assert.equal(f1.firstShortage.kind, "teaching");
      assert.deepEqual((run1.json() as Json).tasks, { opened: 4, confirmed: 0 });

      // Real reads vs unavailable: DB-backed sources read (empty); the item-bank loader is injected as not linked.
      const status = Object.fromEntries(f1.inventorySources.map((s: Json) => [s.source, s]));
      for (const name of ["assessment_bank", "content_packs", "authored_variants", "generated_scripts", "quarantine_registry"]) {
        // Read for real: `empty` when the shared database holds no candidate
        // rows, `available` when other suites left some — never `unavailable`.
        assert.ok(["empty", "available"].includes(status[name].status), `${name} is read from the database (${status[name].status})`);
        assert.equal(status[name].status === "empty", status[name].counted === 0, `${name} status agrees with its count`);
      }
      assert.equal(status.item_bank.status, "unavailable");
      assert.equal(status.item_bank.reason, "package_not_linked");
      assert.equal(f1.coverage, "partial");
      assert.ok(f1.unknowns.some((u: Json) => u.kind === "inventory_source_unavailable" && u.source === "item_bank"));
      assert.ok(f1.unknowns.some((u: Json) => u.kind === "generated_scripts_review_marker_absent"));
      assert.ok(f1.assumptions.some((a: Json) => a.kind === "declared_scenario" && a.learners === 10));

      // No learner-level data anywhere in the response.
      assert.ok(!/learnerId|learner_id/.test(run1.body));

      // Run 2: the same shortage confirms the open tasks; nothing is duplicated.
      const run2 = await call("POST", `${BASE}/scopes/${scope.id}/forecasts`, admin, {});
      assert.equal(run2.statusCode, 201);
      assert.equal((run2.json() as Json).forecast.runNo, 2);
      assert.equal((run2.json() as Json).forecast.digest, f1.digest, "same inventory ⇒ same digest");
      assert.deepEqual((run2.json() as Json).tasks, { opened: 0, confirmed: 4 });

      const list = await call("GET", `${BASE}/tasks?scopeId=${scope.id}`, admin);
      assert.equal(list.statusCode, 200);
      const tasks = (list.json() as Json).tasks as Json[];
      assert.equal(tasks.length, 4);
      assert.ok(tasks.every((x) => x.reviewState === "queued" && x.lastConfirmedForecastId === (run2.json() as Json).forecast.id));
      const teachingTask = tasks.find((x) => x.kind === "teaching")!;
      assert.equal(teachingTask.dedupKey, `${scope.id}:${SKILL}:teaching:en:selection`);
      assert.equal(teachingTask.openedByForecastId, f1.id);
      assert.equal(teachingTask.planningWindowDays, 30);

      // Review: approve the teaching task with enough supply for 90 days (demand90 = 258 exposures, 3 each).
      const approved = await call("POST", `${BASE}/tasks/${teachingTask.id}/review`, admin, {
        reviewState: "approved",
        ownerId: "curriculum-lead-1",
        approvedSupply: 100,
        expectedConfidence: 0.7,
        note: "authoring sprint committed",
      });
      assert.equal(approved.statusCode, 200, approved.body);
      const task = (approved.json() as Json).task;
      assert.equal(task.reviewState, "approved");
      assert.equal(task.approvedSupply, 100);
      assert.equal(task.ownerId, "curriculum-lead-1");
      assert.equal(task.reviewedBy, "11119999-0000-4000-8000-0000000000f3");

      const filtered = await call("GET", `${BASE}/tasks?scopeId=${scope.id}&reviewState=approved`, admin);
      assert.equal((filtered.json() as Json).tasks.length, 1);

      // Run 3: the approval is an assumption; teaching recovers, the other three cells are confirmed.
      const run3 = await call("POST", `${BASE}/scopes/${scope.id}/forecasts`, admin, {});
      assert.equal(run3.statusCode, 201);
      const f3 = (run3.json() as Json).forecast;
      const teaching = f3.cells.find((c: Json) => c.kind === "teaching");
      assert.equal(teaching.eligible, 0, "promised supply is never inventory");
      assert.equal(teaching.pendingSupply, 100);
      assert.equal(teaching.firstInsufficientDay, null);
      assert.equal(teaching.sufficient90, true);
      assert.equal(f3.firstShortage.kind, "practice");
      const assumption = f3.assumptions.find((a: Json) => a.kind === "approved_replenishment_pending");
      assert.equal(assumption.taskId, teachingTask.id);
      assert.equal(assumption.confidence, 0.7);
      assert.deepEqual((run3.json() as Json).tasks, { opened: 0, confirmed: 3 });
      assert.notEqual(f3.digest, f1.digest);

      // Illegal transition: an approved task cannot go back to in_review.
      const illegal = await call("POST", `${BASE}/tasks/${teachingTask.id}/review`, admin, { reviewState: "in_review", note: "x" });
      assert.equal(illegal.statusCode, 409);
      assert.equal((illegal.json() as Json).error.code, "ILLEGAL_TRANSITION");

      // Fulfil it; the shortage persists (inventory still empty) ⇒ a NEW task opens on the next run.
      const fulfilled = await call("POST", `${BASE}/tasks/${teachingTask.id}/review`, admin, { reviewState: "fulfilled", note: "shipped" });
      assert.equal(fulfilled.statusCode, 200);
      const run4 = await call("POST", `${BASE}/scopes/${scope.id}/forecasts`, admin, {});
      assert.equal(run4.statusCode, 201);
      assert.deepEqual((run4.json() as Json).tasks, { opened: 1, confirmed: 3 });
      assert.ok(!(run4.json() as Json).forecast.assumptions.some((a: Json) => a.kind === "approved_replenishment_pending"));

      // Reads.
      const one = await call("GET", `${BASE}/scopes/${scope.id}/forecasts/${f1.id}`, admin);
      assert.equal(one.statusCode, 200);
      assert.equal((one.json() as Json).forecast.digest, f1.digest);
      const all = await call("GET", `${BASE}/scopes/${scope.id}/forecasts`, admin);
      assert.equal((all.json() as Json).forecasts.length, 4);
      const missing = await call("GET", `${BASE}/scopes/${scope.id}/forecasts/00000000-0000-4000-8000-000000000000`, admin);
      assert.equal(missing.statusCode, 404);
      assert.equal((missing.json() as Json).error.code, "FORECAST_NOT_FOUND");

      // Validation uses the programme envelope with fields[].
      const bad = await call("POST", `${BASE}/scopes`, admin, { scopeKey: `${KEY_PREFIX}-bad`, name: "x", targetSkills: [], language: "english!", scenario: { learners: -1 } });
      assert.equal(bad.statusCode, 400);
      const err = (bad.json() as Json).error;
      assert.equal(err.code, "VALIDATION");
      assert.equal(err.retryable, false);
      assert.ok(err.fields.some((f: Json) => f.field === "targetSkills"));
      assert.ok(err.fields.some((f: Json) => f.field === "language"));
      assert.ok(err.fields.some((f: Json) => f.field === "scenario.learners"));
    });

    await t.test("F3-B1 inventory readers count real rows: published pack counted, bank item and generated script excluded with reasons", async () => {
      const key = `${KEY_PREFIX}-inv`;
      const packKey = `${KEY_PREFIX}-pack`;
      const bankId = `${KEY_PREFIX}-bank`;
      // Baseline over whatever the shared database already holds.
      const baseScope = await call("POST", `${BASE}/scopes`, admin, scopeBody(`${key}-baseline`));
      assert.equal(baseScope.statusCode, 201, baseScope.body);
      const baseRun = await call("POST", `${BASE}/scopes/${(baseScope.json() as Json).scope.id}/forecasts`, admin, {});
      assert.equal(baseRun.statusCode, 201, baseRun.body);
      const baseline = Object.fromEntries((baseRun.json() as Json).forecast.inventorySources.map((s: Json) => [s.source, s]));
      const [bankVersion] = await db
        .insert(assessmentBankVersions)
        .values({
          bankId,
          version: "v1.0.0",
          contentHash: "sha256:" + "a".repeat(64),
          reviewedBy: "curriculum-reviewer",
          reviewedAt: new Date(),
          reviewState: "approved",
          frozen: true,
          frozenAt: new Date(),
        })
        .returning();
      const [script] = await db
        .insert(generatedLessonScripts)
        .values({
          tutorSlug: "math-tutor",
          subjectKey: "math",
          skillCode: SKILL,
          gradeTarget: "3",
          deliveryLevel: "3",
          template: { steps: [] },
          status: "active",
          locale: "en",
        })
        .returning();
      try {
        await db.insert(assessmentBankItems).values({
          bankVersionId: bankVersion.id,
          itemKey: "frac-1",
          subject: "math",
          skillId: SKILL,
          gradeBand: "3",
          prompt: "Which fraction is larger?",
          choices: [{ id: "a", label: "1/2", correct: true }, { id: "b", label: "1/3" }],
          answerKey: "a",
          irtA: 1,
          irtB: 0,
          calibrationMethod: "seeded",
          responseModes: ["selection"],
          contentLanguage: "en",
        });
        await db.insert(contentPacks).values({
          packKey,
          title: "G3 fractions",
          version: "1.0.0",
          subject: "math",
          gradeBand: "3",
          status: "published",
          pack: {
            id: packKey,
            version: "1.0.0",
            license: "CC-BY-4.0",
            review: { reviewerId: "r1", reviewerName: "Reviewer", contentDigest: "b".repeat(64) },
            activities: [
              { id: "a1", skillId: SKILL, type: "multiple_choice", phase: "instruction", functioningLevels: ["STANDARD"] },
              { id: "a2", skillId: SKILL, type: "multiple_choice", phase: "independent_practice", functioningLevels: ["STANDARD"] },
              { id: "a3", skillId: SKILL, type: "voice", phase: "independent_practice" },
              { id: "a4", skillId: SKILL, type: "multiple_choice", phase: "transfer" },
            ],
          },
        });
        await db.insert(contentPacks).values({
          packKey: `${packKey}-draft`,
          title: "G3 fractions draft",
          version: "1.1.0",
          subject: "math",
          gradeBand: "3",
          status: "draft",
          pack: { id: `${packKey}-draft`, activities: [{ id: "d1", skillId: SKILL, type: "multiple_choice", phase: "instruction" }] },
        });

        const created = await call("POST", `${BASE}/scopes`, admin, scopeBody(key));
        assert.equal(created.statusCode, 201);
        const run = await call("POST", `${BASE}/scopes/${(created.json() as Json).scope.id}/forecasts`, admin, {});
        assert.equal(run.statusCode, 201, run.body);
        const f = (run.json() as Json).forecast;
        const status = Object.fromEntries(f.inventorySources.map((s: Json) => [s.source, s]));
        assert.equal(status.content_packs.status, "available");
        assert.equal(status.content_packs.counted - baseline.content_packs.counted, 1, "exactly the published pack is read; drafts are not");
        if (baseline.content_packs.counted === 0) assert.equal(status.content_packs.version, `${packKey}@1.0.0`);
        else assert.equal(typeof status.content_packs.version, "string");
        assert.equal(status.assessment_bank.status, "available");
        assert.equal(status.assessment_bank.counted - baseline.assessment_bank.counted, 1, "exactly the approved, frozen bank version is read");
        if (baseline.assessment_bank.counted === 0) assert.equal(status.assessment_bank.version, `${bankId}@v1.0.0`);
        else assert.equal(typeof status.assessment_bank.version, "string");
        assert.equal(status.generated_scripts.status, "available");
        assert.equal(status.generated_scripts.counted - baseline.generated_scripts.counted, 1, "exactly the active script is read");

        const byKind = Object.fromEntries(f.cells.map((c: Json) => [c.kind, c]));
        assert.equal(byKind.teaching.eligible, 1, "instruction activity of the published, licensed, reviewed pack");
        assert.deepEqual(byKind.teaching.excluded, [{ reason: "unreviewed_generation", count: 1 }]);
        assert.equal(byKind.practice.eligible, 1, "the voice activity lacks the selection mode");
        assert.deepEqual(byKind.practice.excluded, [{ reason: "response_mode_unsupported", count: 1 }]);
        assert.equal(byKind.independent_check.eligible, 0);
        assert.deepEqual(byKind.independent_check.excluded, [{ reason: "license_unknown", count: 1 }], "bank carries no license attribution");
        assert.equal(byKind.delayed_transfer_probe.eligible, 1);
        assert.ok(f.risks.some((r: Json) => r.kind === "unqualified_generator" && r.kind_cell === "teaching"));
        assert.ok(f.risks.some((r: Json) => r.kind === "held_out_leakage" && r.kind_cell === "practice"));
        assert.ok(f.assumptions.some((a: Json) => a.kind === "content_kind_mapping"));
      } finally {
        await db.delete(contentPacks).where(like(contentPacks.packKey, `${packKey}%`));
        await db.delete(assessmentBankItems).where(eq(assessmentBankItems.bankVersionId, bankVersion.id));
        await db.delete(assessmentBankVersions).where(eq(assessmentBankVersions.id, bankVersion.id));
        await db.delete(generatedLessonScripts).where(eq(generatedLessonScripts.id, script.id));
      }
    });

    await t.test("F3-B2 refusals: namespace, role family and capability", async () => {
      const key = `${KEY_PREFIX}-b2`;
      const created = await call("POST", `${BASE}/scopes`, admin, scopeBody(key));
      assert.equal(created.statusCode, 201);
      const scopeId = (created.json() as Json).scope.id;

      const anon = await call("GET", `${BASE}/scopes/${scopeId}`, null);
      assert.equal(anon.statusCode, 401);

      for (const role of ["PARENT", "DISTRICT_ADMIN", "SCHOOL_ADMIN", "TEACHER"]) {
        const read = await call("GET", `${BASE}/scopes/${scopeId}`, await tokenFor(role, { permissions: ["*"] }));
        assert.equal(read.statusCode, 403, `${role} read`);
        assert.equal((read.json() as Json).error, "platform_namespace_forbidden");
        const write = await call("POST", `${BASE}/scopes/${scopeId}/forecasts`, await tokenFor(role), {});
        assert.equal(write.statusCode, 403, `${role} write`);
      }

      // SUPPORT is a platform role without curriculum.read / content.manage.
      const support = await call("GET", `${BASE}/scopes/${scopeId}`, await tokenFor("SUPPORT"));
      assert.equal(support.statusCode, 403);
      assert.deepEqual(support.json(), { error: "forbidden", code: "capability_required", required_capability: "curriculum.read", reason: "missing_permission" });

      // ENGINEERING reads (curriculum.read) but never writes (no content.manage).
      const eng = await tokenFor("ENGINEERING");
      const engRead = await call("GET", `${BASE}/scopes/${scopeId}`, eng);
      assert.equal(engRead.statusCode, 200);
      const engTasks = await call("GET", `${BASE}/tasks?scopeId=${scopeId}`, eng);
      assert.equal(engTasks.statusCode, 200);
      const engRun = await call("POST", `${BASE}/scopes/${scopeId}/forecasts`, eng, {});
      assert.equal(engRun.statusCode, 403);
      assert.deepEqual(engRun.json(), { error: "forbidden", code: "capability_required", required_capability: "content.manage", reason: "missing_permission" });
      const engPatch = await call("PATCH", `${BASE}/scopes/${scopeId}`, eng, { expectedVersion: 1, name: "nope" });
      assert.equal(engPatch.statusCode, 403);

      // D18 Choice 5: MARKETING reads learner content/curriculum but cannot write (no content.manage).
      const mktTok = await tokenFor("MARKETING");
      const mktRead = await call("GET", `${BASE}/scopes/${scopeId}`, mktTok);
      assert.equal(mktRead.statusCode, 200);
      const mkt = await call("POST", `${BASE}/scopes/${scopeId}/forecasts`, mktTok, {});
      assert.equal(mkt.statusCode, 403);
      assert.deepEqual(mkt.json(), { error: "forbidden", code: "capability_required", required_capability: "content.manage", reason: "missing_permission" });

      // Revoked session (empty bag) and impersonation tokens never pass.
      const revoked = await call("GET", `${BASE}/scopes/${scopeId}`, await tokenFor("PLATFORM_ADMIN", { permissions: [] }));
      assert.equal(revoked.statusCode, 403);
      const imp = await call("GET", `${BASE}/scopes/${scopeId}`, await tokenFor("PLATFORM_ADMIN", { impersonatedBy: "op-1" }));
      assert.equal(imp.statusCode, 403);
      assert.equal((imp.json() as Json).reason, "impersonated_token");
    });

    await t.test("F3-B5 stale version and archived scope are refused", async () => {
      const key = `${KEY_PREFIX}-b5`;
      const created = await call("POST", `${BASE}/scopes`, admin, scopeBody(key));
      assert.equal(created.statusCode, 201);
      const scopeId = (created.json() as Json).scope.id;

      const stale = await call("PATCH", `${BASE}/scopes/${scopeId}`, admin, { expectedVersion: 7, name: "renamed" });
      assert.equal(stale.statusCode, 409);
      assert.equal((stale.json() as Json).error.code, "STALE_VERSION");

      const missingVersion = await call("PATCH", `${BASE}/scopes/${scopeId}`, admin, { name: "renamed" });
      assert.equal(missingVersion.statusCode, 400);

      const patched = await call("PATCH", `${BASE}/scopes/${scopeId}`, admin, {
        expectedVersion: 1,
        name: "renamed",
        responseModes: ["selection", "verbal"],
      });
      assert.equal(patched.statusCode, 200, patched.body);
      assert.equal((patched.json() as Json).scope.version, 2);
      assert.deepEqual((patched.json() as Json).scope.responseModes, ["selection", "verbal"]);

      // The old version is stale for both the next PATCH and a pinned run.
      const again = await call("PATCH", `${BASE}/scopes/${scopeId}`, admin, { expectedVersion: 1, name: "again" });
      assert.equal(again.statusCode, 409);
      const pinned = await call("POST", `${BASE}/scopes/${scopeId}/forecasts`, admin, { scopeVersion: 1 });
      assert.equal(pinned.statusCode, 409);
      assert.equal((pinned.json() as Json).error.code, "STALE_VERSION");

      // A run on version 2 starts its own run sequence (forecasts are pinned to the scope version).
      const run = await call("POST", `${BASE}/scopes/${scopeId}/forecasts`, admin, { scopeVersion: 2 });
      assert.equal(run.statusCode, 201);
      assert.equal((run.json() as Json).forecast.scopeVersion, 2);
      assert.equal((run.json() as Json).forecast.runNo, 1);
      assert.equal((run.json() as Json).forecast.cells.length, 8, "two modes ⇒ eight cells");

      // Archive ⇒ no further runs.
      const archived = await call("PATCH", `${BASE}/scopes/${scopeId}`, admin, { expectedVersion: 2, status: "archived" });
      assert.equal(archived.statusCode, 200);
      assert.equal((archived.json() as Json).scope.status, "archived");
      const refused = await call("POST", `${BASE}/scopes/${scopeId}/forecasts`, admin, {});
      assert.equal(refused.statusCode, 409);
      assert.equal((refused.json() as Json).error.code, "SCOPE_ARCHIVED");

      const unknown = await call("PATCH", `${BASE}/scopes/00000000-0000-4000-8000-000000000000`, admin, { expectedVersion: 1, name: "x" });
      assert.equal(unknown.statusCode, 404);
      assert.equal((unknown.json() as Json).error.code, "SCOPE_NOT_FOUND");
    });
  } finally {
    // Scopes cascade to forecasts and tasks; the audit log is append-only by design.
    await db.delete(contentSufficiencyScopes).where(like(contentSufficiencyScopes.scopeKey, `${KEY_PREFIX}-%`));
    await app.close();
  }
});

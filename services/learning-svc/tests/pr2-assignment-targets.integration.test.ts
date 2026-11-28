import { randomUUID } from "node:crypto";
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { createDb } from "@aivo/db";
import { sql } from "drizzle-orm";
import { registerAssignmentRoutes } from "../src/routes/assignments.js";
import { resolveAssignmentEntry } from "../src/services/assignment-entry.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

test(
  "a teacher assigns a reviewed objective to current class, group and individual recipients with live sessions off",
  { skip: dbSuiteSkip() },
  async () => {
    const db = createDb(process.env.DATABASE_URL!);
    const app = Fastify();
    const rollback = new Error("roll back test household");
    const previous = process.env.AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS;
    process.env.AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS = "false";
    try {
      await db
        .transaction(async (tx) => {
          const tenant = randomUUID(),
            school = randomUUID(),
            classroom = randomUUID(),
            group = randomUUID();
          const teacher = randomUUID(),
            other = randomUUID(),
            parent = randomUUID(),
            ids = [randomUUID(), randomUUID(), randomUUID()];
          await tx.execute(
            sql`INSERT INTO tenants(id,name,type) VALUES(${tenant},'Assignment fixture','B2B_DISTRICT')`,
          );
          await tx.execute(
            sql`INSERT INTO schools(id,tenant_id,name) VALUES(${school},${tenant},'Fixture school')`,
          );
          await tx.execute(sql`INSERT INTO users(id,tenant_id,name,role) VALUES
        (${teacher},${tenant},'Teacher','TEACHER'),(${other},${tenant},'Other teacher','TEACHER'),(${parent},${tenant},'Guardian','PARENT')`);
          await tx.execute(sql`INSERT INTO classrooms(id,school_id,tenant_id,teacher_id,name) VALUES
        (${classroom},${school},${tenant},${teacher},'Fixture class')`);
          await tx.execute(sql`INSERT INTO instructional_groups(id,tenant_id,classroom_id,objective_ref,display_name,status,created_by_user_id,client_request_id)
        VALUES(${group},${tenant},${classroom},'science','Blue','active',${teacher},${randomUUID()})`);
          for (const [i, id] of ids.entries()) {
            const login = randomUUID();
            await tx.execute(
              sql`INSERT INTO users(id,tenant_id,name,role) VALUES(${login},${tenant},'Learner','LEARNER')`,
            );
            await tx.execute(
              sql`INSERT INTO learners(id,user_id,parent_id,tenant_id,name) VALUES(${id},${login},${parent},${tenant},${"Learner " + i})`,
            );
            await tx.execute(sql`INSERT INTO classroom_enrollments(classroom_id,learner_id,removed_at)
          VALUES(${classroom},${id},${i === 2 ? new Date().toISOString() : null})`);
            if (i !== 1)
              await tx.execute(sql`INSERT INTO instructional_group_members(tenant_id,group_id,learner_id)
          VALUES(${tenant},${group},${id})`);
          }
          // Exercise the same non-owner policies as the served runtime after fixture setup.
          await tx.execute(sql`SET LOCAL ROLE app_runtime`);
          let actor = teacher;
          app.addHook("onRequest", async (req) => {
            (req as any).auth = { sub: actor, role: "TEACHER", tenantId: tenant };
          });
          registerAssignmentRoutes(app, tx);
          const options = () =>
            app.inject({
              method: "GET",
              url: `/api/learning/teacher/assignment-targets?classroomId=${classroom}`,
            });
          const picker = await app.inject({
            method: "GET",
            url: "/api/learning/skills/picker?subject=science&limit=100",
          });
          assert.equal(picker.statusCode, 200, picker.body);
          const chosen = picker
            .json()
            .skills.find((s: { frameworkRefs: string[] }) => s.frameworkRefs.length);
          assert.ok(chosen);
          const base = {
            title: chosen.label,
            subject: "science",
            skillCode: chosen.skillCode,
            standardCode: chosen.frameworkRefs[0],
            classroomId: classroom,
            priorityObjective: true,
          };
          const create = (extra: Record<string, unknown>) =>
            app.inject({
              method: "POST",
              url: "/api/learning/assignments",
              payload: { ...base, ...extra },
            });
          const classrooms = await app.inject({ method: "GET", url: "/api/learning/teacher/assignment-targets" });
          assert.equal(classrooms.statusCode, 200, classrooms.body);
          assert.deepEqual(classrooms.json().classes, [{ id: classroom, name: "Fixture class" }]);
          const targetResponse = await options();
          assert.equal(targetResponse.statusCode, 200, targetResponse.body);
          const targetOptions = targetResponse.json();
          assert.deepEqual(
            targetOptions.learners.map((l: { id: string }) => l.id),
            ids.slice(0, 2),
          );
          assert.deepEqual(targetOptions.groups[0].learnerIds, [ids[0]]);
          actor = other;
          assert.equal((await options()).statusCode, 404);
          assert.equal((await create({ targetType: "class" })).statusCode, 404);
          actor = teacher;
          assert.equal(
            (await create({ targetType: "learner", learnerIds: [ids[2]] })).statusCode,
            400,
          );
          assert.equal(
            (await create({ targetType: "class", skillCode: "unpublished" })).statusCode,
            400,
          );
          assert.equal(
            (await create({ targetType: "class", standardCode: "unrelated" })).statusCode,
            400,
          );
          for (const [targetType, extra, expected] of [
            ["class", {}, ids.slice(0, 2)],
            ["group", { groupId: group }, [ids[0]]],
            ["group", { learnerIds: ids.slice(0, 2) }, ids.slice(0, 2)],
            ["learner", { learnerIds: [ids[1]] }, [ids[1]]],
          ] as const) {
            const response = await create({ targetType, ...extra });
            assert.equal(response.statusCode, 201, response.body);
            const assignment = response.json();
            assert.deepEqual(assignment.learnerIds, expected);
            const entry = await resolveAssignmentEntry(tx, {
              entrySource: "teacher_assigned",
              tenantId: tenant,
              learnerId: expected[0],
              assignmentId: assignment.id,
              assignmentVersion: 1,
            });
            assert.ok(entry.ok);
            assert.deepEqual(entry.objective?.skillIds, [chosen.skillCode]);
            assert.equal((entry.objective as any).tutorSlug, "spark");
            assert.equal(
              entry.objective?.standardCode,
              chosen.frameworkRefs[0].split(":").slice(1).join(":"),
            );
            const rejected = await resolveAssignmentEntry(tx, {
              entrySource: "teacher_assigned",
              tenantId: tenant,
              learnerId: ids[2],
              assignmentId: assignment.id,
              assignmentVersion: 1,
            });
            assert.ok(!rejected.ok);
            const [version] = await tx.execute(
              sql`SELECT objective_snapshot FROM teacher_assignment_versions WHERE assignment_id=${assignment.id}::uuid`,
            );
            assert.deepEqual(version.objective_snapshot, entry.objective);
          }
          throw rollback;
        })
        .catch((error) => {
          if (error !== rollback) throw error;
        });
    } finally {
      if (previous === undefined) delete process.env.AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS;
      else process.env.AIVO_FEATURE_CLASSROOM_LIVE_SESSIONS = previous;
      await app.close();
      await db.$client.end({ timeout: 2 });
    }
  },
);

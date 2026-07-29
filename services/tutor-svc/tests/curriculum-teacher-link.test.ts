/**
 * Authorization regression — curriculum routes' verifyLearnerOwnership must
 * only honor an ACCEPTED learner_teachers link. A REVOKED (or otherwise
 * non-ACCEPTED) link previously still granted a TEACHER full learner scope
 * because the lookup never filtered on status.
 *
 * Exercised through GET /api/tutors/curriculum/learner/:learnerId/active with
 * a real (ephemeral-key) TEACHER JWT and a fake drizzle db that actually
 * EVALUATES the learner_teachers where-clause against in-memory rows — so a
 * status-less query would still match the REVOKED row and the test would
 * catch the gap.
 */
process.env.NODE_ENV = "test";

import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";

const LEARNER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TENANT_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const TEACHER_ID = "99999999-9999-4999-8999-999999999999";

let registerCurriculumRoutes: (app: FastifyInstance, db: any) => void;
let dbSchema: typeof import("@aivo/db");
let signJWT: (payload: object, expiresIn?: string) => Promise<string>;

before(async () => {
  dbSchema = await import("@aivo/db");
  ({ registerCurriculumRoutes } = await import("../src/routes/curriculum.js"));
  ({ signJWT } = await import("@aivo/security"));
});

// Extract (db-column, value) equality pairs from a drizzle and(eq(...), ...)
// tree. Duck-typed (Column has name+keyAsName, Param has value+encoder)
// because @aivo/db's drizzle class instances differ from this package's.
function collectEqPairs(node: any, pairs: Array<{ column: string; value: unknown }>): void {
  if (!node || !Array.isArray(node.queryChunks)) return;
  let pending: string | null = null;
  for (const chunk of node.queryChunks as any[]) {
    if (chunk && Array.isArray(chunk.queryChunks)) collectEqPairs(chunk, pairs);
    else if (chunk && typeof chunk.name === "string" && "keyAsName" in chunk) pending = chunk.name;
    else if (chunk && typeof chunk === "object" && "encoder" in chunk && "value" in chunk) {
      if (pending !== null) {
        pairs.push({ column: pending, value: chunk.value });
        pending = null;
      }
    }
  }
}

/**
 * Fake db: learners returns the (other-parented) learner row; the
 * learner_teachers query is evaluated for real against `linkRows` (keyed by
 * db column names); everything else is empty.
 */
function makeDb(linkRows: Array<Record<string, unknown>>) {
  const thenable = (rows: any[]): any => {
    const p: any = Promise.resolve(rows);
    p.limit = () => Promise.resolve(rows);
    p.orderBy = () => thenable(rows);
    return p;
  };
  return {
    select() {
      return {
        from(table: unknown) {
          return {
            where(cond: unknown) {
              if (table === dbSchema.learners) {
                return thenable([
                  {
                    id: LEARNER_ID,
                    tenantId: TENANT_ID,
                    parentId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
                    userId: "ffffffff-ffff-4fff-8fff-ffffffffffff",
                  },
                ]);
              }
              if (table === dbSchema.learnerTeachers) {
                const pairs: Array<{ column: string; value: unknown }> = [];
                collectEqPairs(cond, pairs);
                const rows = linkRows.filter((r) => pairs.every((p) => r[p.column] === p.value));
                return thenable(rows.map((r) => ({ id: r.id })));
              }
              return thenable([]);
            },
          };
        },
      };
    },
  } as any;
}

async function requestActiveFocus(linkRows: Array<Record<string, unknown>>): Promise<number> {
  const app = Fastify({ logger: false });
  registerCurriculumRoutes(app, makeDb(linkRows));
  await app.ready();
  const token = await signJWT({ sub: TEACHER_ID, role: "TEACHER", tenantId: TENANT_ID }, "10m");
  try {
    const res = await app.inject({
      method: "GET",
      url: `/api/tutors/curriculum/learner/${LEARNER_ID}/active`,
      headers: { authorization: `Bearer ${token}` },
    });
    return res.statusCode;
  } finally {
    await app.close();
  }
}

describe("curriculum verifyLearnerOwnership — teacher link status", () => {
  it("denies a teacher whose link is REVOKED", async () => {
    const status = await requestActiveFocus([
      { id: "link-1", learner_id: LEARNER_ID, teacher_user_id: TEACHER_ID, status: "REVOKED" },
    ]);
    assert.equal(status, 403);
  });

  it("denies a teacher whose invite is still PENDING", async () => {
    const status = await requestActiveFocus([
      { id: "link-1", learner_id: LEARNER_ID, teacher_user_id: TEACHER_ID, status: "PENDING" },
    ]);
    assert.equal(status, 403);
  });

  it("allows a teacher with an ACCEPTED link (control — the evaluator matches)", async () => {
    const status = await requestActiveFocus([
      { id: "link-1", learner_id: LEARNER_ID, teacher_user_id: TEACHER_ID, status: "ACCEPTED" },
    ]);
    assert.equal(status, 200);
  });

  it("denies a teacher with no link at all", async () => {
    const status = await requestActiveFocus([]);
    assert.equal(status, 403);
  });
});

/**
 * SIS import idempotency — POST /api/sis/import-export dedupes on the
 * (tenant, vendor, export digest) key via the idempotency_keys mechanics
 * (the same durable store the AGS score route uses): a duplicate POST inside
 * the window replays the ORIGINAL jobId with the original body (plus a
 * `deduplicated` marker) and enqueues NO second job row; a different export
 * gets a fresh job.
 */
import { describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { enterpriseSisImportJobs, idempotencyKeys } from "@aivo/db";
import { registerSisRoutes, sisImportIdempotencyKey } from "../routes/sis.js";
import type { NormalizedRosterExport } from "../services/sis-provider-interface.js";

const TENANT = "11111111-1111-4111-8111-111111111111";

const EXPORT: NormalizedRosterExport = {
  schools: [{ externalId: "s1", name: "S One" }],
  teachers: [{ externalId: "t1", givenName: "T", familyName: "One", schoolExternalIds: ["s1"] }],
  students: [{ externalId: "stu1", givenName: "A", familyName: "B", schoolExternalId: "s1" }],
  classes: [
    { externalId: "c1", name: "Class A", schoolExternalId: "s1", teacherExternalIds: ["t1"] },
  ],
  enrollments: [{ classExternalId: "c1", studentExternalId: "stu1" }],
};

interface IdemRow {
  tenantId: string;
  route: string;
  idempotencyKey: string;
  responseBody: unknown;
  responseStatus: number;
  expiresAt: Date;
}

/**
 * Table-dispatching fake Drizzle handle: job rows insert-with-returning,
 * idempotency rows select/insert(onConflictDoNothing). The where() clause is
 * not evaluated (single-tenant fixture), matching the fake-db style of
 * ags-passback.test.ts.
 */
function fakeDb() {
  const jobRows: Array<Record<string, unknown> & { id: string }> = [];
  const idemRows: IdemRow[] = [];
  return {
    jobRows,
    idemRows,
    select: () => ({
      from: (table: unknown) => ({
        where: () => ({
          limit: async () => (table === idempotencyKeys ? [...idemRows] : []),
        }),
      }),
    }),
    insert: (table: unknown) => ({
      values: (v: Record<string, unknown>) => {
        if (table === enterpriseSisImportJobs) {
          return {
            onConflictDoNothing: () => ({
              returning: async () => {
                const row = { id: `job-${jobRows.length + 1}`, ...v };
                jobRows.push(row);
                return [row];
              },
            }),
          };
        }
        return {
          onConflictDoNothing: async () => {
            if (table === idempotencyKeys) idemRows.push(v as unknown as IdemRow);
          },
        };
      },
    }),
    update: () => ({ set: () => ({ where: async () => undefined }) }),
  };
}

async function buildSisApp(db: unknown): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as { enterpriseContext?: unknown }).enterpriseContext = {
      actorId: "admin-1",
      tenant: { tenantId: TENANT, role: "DISTRICT_ADMIN" },
    };
  });
  registerSisRoutes(app, { db: db as never });
  await app.ready();
  return app;
}

describe("POST /api/sis/import-export idempotency", () => {
  it("duplicate POST inside the window replays the same jobId with a single job row", async () => {
    const db = fakeDb();
    const app = await buildSisApp(db);

    const first = await app.inject({
      method: "POST",
      url: "/api/sis/import-export",
      payload: { vendor: "clever", export: EXPORT },
    });
    expect(first.statusCode).toBe(202);
    const firstBody = first.json();
    expect(firstBody.jobId).toBe("job-1");
    expect(db.jobRows).toHaveLength(1);
    // The idempotency key was recorded AFTER the successful enqueue.
    expect(db.idemRows).toHaveLength(1);
    expect(db.idemRows[0].route).toBe("sis.import-export");
    expect(db.idemRows[0].tenantId).toBe(TENANT);
    expect(db.idemRows[0].idempotencyKey).toBe(sisImportIdempotencyKey("clever", EXPORT));
    expect(db.idemRows[0].expiresAt.getTime()).toBeGreaterThan(Date.now());

    const second = await app.inject({
      method: "POST",
      url: "/api/sis/import-export",
      payload: { vendor: "clever", export: EXPORT },
    });
    expect(second.statusCode).toBe(202);
    const secondBody = second.json();
    expect(secondBody.deduplicated).toBe(true);
    expect(secondBody.jobId).toBe(firstBody.jobId);
    expect(secondBody.summary).toEqual(firstBody.summary);
    // No second job row, no second idempotency record.
    expect(db.jobRows).toHaveLength(1);
    expect(db.idemRows).toHaveLength(1);
    await app.close();
  });

  it("an expired idempotency record does NOT dedupe (window elapsed → new job)", async () => {
    const db = fakeDb();
    const app = await buildSisApp(db);
    await app.inject({
      method: "POST",
      url: "/api/sis/import-export",
      payload: { vendor: "clever", export: EXPORT },
    });
    db.idemRows[0].expiresAt = new Date(Date.now() - 1_000);
    const replay = await app.inject({
      method: "POST",
      url: "/api/sis/import-export",
      payload: { vendor: "clever", export: EXPORT },
    });
    expect(replay.statusCode).toBe(202);
    expect(replay.json().deduplicated).toBe(false);
    expect(replay.json().jobId).toBe("job-2");
    expect(db.jobRows).toHaveLength(2);
    await app.close();
  });

  it("passes the content-hash key to the DURABLE job so the atomic constraint dedups on the same identity as the fast path", async () => {
    const db = fakeDb();
    const app = await buildSisApp(db);
    await app.inject({
      method: "POST",
      url: "/api/sis/import-export",
      payload: { vendor: "clever", export: EXPORT },
    });
    expect(db.jobRows).toHaveLength(1);
    // The durable job row's idempotency_key is the SAME content hash the
    // fast-path cache uses, so the unique (district_id, idempotency_key)
    // constraint — not the best-effort cache — is what prevents duplicate work.
    expect(db.jobRows[0].idempotencyKey).toBe(sisImportIdempotencyKey("clever", EXPORT));
    await app.close();
  });

  it("a fast-path read failure does NOT break the import and still sets the atomic dedup key", async () => {
    const base = fakeDb();
    // Override the idempotency_keys SELECT to throw (store outage); the route
    // must fall through to the atomic enqueue rather than 500 or skip dedup.
    const db = {
      ...base,
      select: () => ({
        from: (table: unknown) => ({
          where: () => ({
            limit: async () => {
              if (table === idempotencyKeys) throw new Error("idempotency store down");
              return [];
            },
          }),
        }),
      }),
    };
    const app = await buildSisApp(db);
    const res = await app.inject({
      method: "POST",
      url: "/api/sis/import-export",
      payload: { vendor: "clever", export: EXPORT },
    });
    expect(res.statusCode).toBe(202);
    expect(base.jobRows).toHaveLength(1);
    expect(base.jobRows[0].idempotencyKey).toBe(sisImportIdempotencyKey("clever", EXPORT));
    await app.close();
  });

  it("a different export payload is a different key → separate job", () => {
    const other: NormalizedRosterExport = {
      ...EXPORT,
      students: [
        ...EXPORT.students,
        { externalId: "stu2", givenName: "C", familyName: "D", schoolExternalId: "s1" },
      ],
    };
    expect(sisImportIdempotencyKey("clever", other)).not.toBe(
      sisImportIdempotencyKey("clever", EXPORT),
    );
    // Vendor participates in the digest too.
    expect(sisImportIdempotencyKey("classlink", EXPORT)).not.toBe(
      sisImportIdempotencyKey("clever", EXPORT),
    );
  });
});

import { describe, it, expect, vi } from "vitest";
import {
  enqueueSisImportJob,
  runSisImportJob,
  type SisImportJobInput,
} from "../services/sis-import-job.js";
import { RecordingRosterWriter } from "../pipeline/load.js";

interface FakeRow {
  id: string;
  status: string;
  districtId: string;
  schoolsCount: number;
  classesCount: number;
  studentsCount: number;
  enrollmentsCount: number;
  warningsJson: unknown;
  errorMessage: string | null;
  startedAt: Date;
  completedAt: Date | null;
}

function fakeDb() {
  const rows: (FakeRow & { idempotencyKey?: string })[] = [];
  const makeRow = (v: any): FakeRow & { idempotencyKey?: string } => ({
    id: `job-${rows.length + 1}`,
    status: v.status,
    districtId: v.districtId,
    idempotencyKey: v.idempotencyKey,
    schoolsCount: v.schoolsCount,
    classesCount: v.classesCount,
    studentsCount: v.studentsCount,
    enrollmentsCount: v.enrollmentsCount,
    warningsJson: v.warningsJson,
    errorMessage: null,
    startedAt: v.startedAt,
    completedAt: null,
  });
  return {
    rows,
    insert: () => ({
      values: (v: any) => {
        // Emulate ON CONFLICT (district_id, idempotency_key) DO NOTHING.
        const conflict = () =>
          rows.some((r) => r.districtId === v.districtId && r.idempotencyKey === v.idempotencyKey);
        return {
          returning: async () => {
            const row = makeRow(v);
            rows.push(row);
            return [row];
          },
          onConflictDoNothing: () => ({
            returning: async () => {
              if (conflict()) return [];
              const row = makeRow(v);
              rows.push(row);
              return [row];
            },
          }),
        };
      },
    }),
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            // The dedup fetch path returns the existing row for the key.
            return rows.slice(-1);
          },
        }),
      }),
    }),
    update: () => ({
      set: (patch: any) => ({
        where: async () => {
          const row = rows[rows.length - 1];
          Object.assign(row, patch);
          return [row];
        },
      }),
    }),
  };
}

const SAMPLE: SisImportJobInput = {
  tenantId: "tenant-1",
  vendor: "clever",
  schools: [{ externalId: "s1", name: "S One" }],
  teachers: [{ externalId: "t1", givenName: "T", familyName: "One", schoolExternalIds: ["s1"] }],
  students: [{ externalId: "stu1", givenName: "A", familyName: "B", schoolExternalId: "s1" }],
  classes: [
    { externalId: "c1", name: "Class A", schoolExternalId: "s1", teacherExternalIds: ["t1"] },
  ],
  enrollments: [{ classExternalId: "c1", studentExternalId: "stu1" }],
  actor: { id: "admin-1", role: "DISTRICT_ADMIN" },
};

describe("SIS import job", () => {
  it("enqueueSisImportJob inserts a durable job row and returns a handle", async () => {
    const db = fakeDb();
    const writer = new RecordingRosterWriter();
    const audit = { emit: vi.fn(async (e: any) => e) };
    let scheduled: (() => Promise<void>) | null = null;
    const handle = await enqueueSisImportJob(SAMPLE, {
      db,
      writer,
      audit,
      scheduler: (fn) => {
        scheduled = fn as () => Promise<void>;
      },
    });

    expect(handle.jobId).toBe("job-1");
    expect(handle.status).toBe("queued");
    expect(db.rows[0].schoolsCount).toBe(1);
    expect(db.rows[0].studentsCount).toBe(1);
    expect(db.rows[0].enrollmentsCount).toBe(1);
    expect(scheduled).toBeTypeOf("function");
  });

  it("runSisImportJob upserts every kind, emits per-row audit, and marks succeeded", async () => {
    const db = fakeDb();
    const writer = new RecordingRosterWriter();
    const audit = { emit: vi.fn(async (e: any) => e) };
    // Insert the row first.
    await enqueueSisImportJob(SAMPLE, {
      db,
      writer,
      audit,
      scheduler: () => undefined,
    });

    const result = await runSisImportJob("job-1", SAMPLE, { db, writer, audit });

    expect(result.status).toBe("succeeded");
    // 1 org + 0 terms + 0 courses + 1 class + 2 users + 2 enrollments (1 teacher + 1 student) = 6 upserts.
    expect(writer.ops).toHaveLength(6);
    expect(writer.ops.every((o) => o.op === "upsert")).toBe(true);
    expect(audit.emit).toHaveBeenCalledTimes(6);
    expect(db.rows[0].status).toBe("succeeded");
    expect(db.rows[0].completedAt).toBeInstanceOf(Date);
  });

  it("records partial status and warnings when some rows fail", async () => {
    const db = fakeDb();
    const writer = {
      upsert: vi
        .fn()
        .mockResolvedValueOnce(undefined) // org
        .mockRejectedValueOnce(new Error("identity-svc down")) // class
        .mockResolvedValueOnce(undefined) // user 1
        .mockResolvedValueOnce(undefined) // user 2
        .mockResolvedValueOnce(undefined), // enrollment
      softDelete: vi.fn(),
    };
    const audit = { emit: vi.fn(async (e: any) => e) };
    await enqueueSisImportJob(SAMPLE, { db, writer, audit, scheduler: () => undefined });

    const result = await runSisImportJob("job-1", SAMPLE, { db, writer, audit });
    expect(result.status).toBe("partial");
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0].kind).toBe("classes");
    expect(db.rows[0].status).toBe("partial");
  });
});

/**
 * Privacy: a child's date of birth never leaves the web BFF except as the
 * create's `dateOfBirth` field to identity-svc (the canonical store).
 *
 *   - the learner-create path writes no log line, console line or audit
 *     detail that carries the date, on either store, and a store failure
 *     (whose driver error embeds the query parameters) is logged scrubbed;
 *   - the audit log redacts the date under any key spelling;
 *   - the learner DTO, the AI-bound IEP evidence snapshot and the plan
 *     composer's band read the derived age only, never the date.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as schema from "../db/schema";
import type { Actor } from "../core/rbac";

let db: Db;
let realDb: Db;
let actor: Actor;

vi.mock("@/server/core/http", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/core/http")>();
  return { ...real, authorize: async () => ({ actor }) };
});
vi.mock("@/server/db/client", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/db/client")>();
  return { ...real, getDb: async () => db };
});
vi.mock("@/lib/services/auth", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/services/auth")>();
  return {
    ...real,
    getServiceSession: async () => ({ userId: actor.id, role: actor.role, tenantId: actor.tenantId, accessToken: "test-access-token" }),
  };
});

const DOB = "2016-03-14";
const ORIG_IDENTITY = process.env.IDENTITY_SVC_URL;

const consoleLines: string[] = [];
function captureConsole() {
  consoleLines.length = 0;
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      consoleLines.push(args.map((a) => (typeof a === "string" ? a : a instanceof Error ? `${a.message} ${a.stack ?? ""}` : JSON.stringify(a))).join(" "));
    });
  }
}

async function create(body: unknown) {
  const { POST } = await import("@/app/api/parent/learners/route");
  return POST(
    new Request("http://x/api/parent/learners", {
      method: "POST",
      headers: { "idempotency-key": `dob-privacy-test-${crypto.randomUUID()}` },
      body: JSON.stringify(body),
    }),
  );
}

async function auditDetailsFor(tenantId: string): Promise<string> {
  const rows = await realDb.select().from(schema.auditEvents).where(eq(schema.auditEvents.tenantId, tenantId));
  return JSON.stringify(rows.map((r) => ({ details: r.details, resource: r.resource, action: r.action })));
}

beforeAll(async () => {
  realDb = await createTestDb();
});

beforeEach(() => {
  db = realDb;
  actor = { id: `parent-${crypto.randomUUID()}`, role: "parent", tenantId: `tenant-${crypto.randomUUID()}` };
  captureConsole();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (ORIG_IDENTITY === undefined) delete process.env.IDENTITY_SVC_URL;
  else process.env.IDENTITY_SVC_URL = ORIG_IDENTITY;
});

describe("learner create: no date of birth in logs, console or audit", () => {
  it("local store: the date is stored, and appears in no log line and no audit detail", async () => {
    delete process.env.IDENTITY_SVC_URL;
    const res = await create({ firstName: "Noa", dateOfBirth: DOB, zipCode: "90210", country: "US" });
    expect(res.status).toBe(200);
    const body = JSON.stringify(await res.json());
    expect(body).not.toContain(DOB);
    expect(body).not.toContain("dateOfBirth");

    const [row] = await realDb.select().from(schema.learners).where(eq(schema.learners.tenantId, actor.tenantId));
    expect(row.dateOfBirth).toBe(DOB);

    const audit = await auditDetailsFor(actor.tenantId);
    expect(audit).toContain("learner_created");
    expect(audit).not.toContain(DOB);
    expect(audit).not.toMatch(/dateOfBirth|date_of_birth/);
    // The ZIP is not audited either: grade provenance only.
    expect(audit).not.toContain("90210");
    expect(consoleLines.join("\n")).not.toContain(DOB);
  });

  it("identity-svc store: the date travels ONLY in the canonical create body", async () => {
    process.env.IDENTITY_SVC_URL = "http://identity.test";
    const outbound: Array<{ url: string; body: string }> = [];
    vi.stubGlobal("fetch", vi.fn(async (input: unknown, init?: RequestInit) => {
      outbound.push({ url: String(input), body: String(init?.body ?? "") });
      return new Response(JSON.stringify({ learner: { id: crypto.randomUUID(), name: "Noa" }, requiresParentConsent: true }), { status: 201 });
    }));
    const res = await create({ firstName: "Noa", dateOfBirth: DOB, zipCode: "90210" });
    expect(res.status).toBe(200);
    expect(JSON.stringify(await res.json())).not.toContain(DOB);

    const carrying = outbound.filter((c) => c.body.includes(DOB) || c.url.includes(DOB));
    expect(carrying.map((c) => c.url)).toEqual(["http://identity.test/api/users/learners"]);
    expect(JSON.parse(carrying[0].body).dateOfBirth).toBe(DOB);

    expect(await auditDetailsFor(actor.tenantId)).not.toContain(DOB);
    expect(consoleLines.join("\n")).not.toContain(DOB);
  });

  it("a store failure is logged without the query parameters that hold the date", async () => {
    delete process.env.IDENTITY_SVC_URL;
    // What a driver error looks like: drizzle embeds the parameters in the message.
    const throwInsert = () => {
      throw Object.assign(new Error(`Failed query: insert into "learners" ... params: tenant,Noa,,Grade 1,${DOB}`), { code: "23505" });
    };
    const wrapInsertFail = (targetDb: any): any =>
      new Proxy(targetDb, {
        get(target, prop, receiver) {
          if (prop === "insert") return throwInsert;
          if (prop === "transaction") {
            return (fn: (tx: any) => Promise<unknown>) => target.transaction((tx: any) => fn(wrapInsertFail(tx)));
          }
          return Reflect.get(target, prop, receiver);
        },
      });
    db = wrapInsertFail(realDb) as Db;
    const res = await create({ firstName: "Noa", dateOfBirth: DOB });
    expect(res.status).toBe(500);
    const body = JSON.stringify(await res.json());
    expect(body).not.toContain(DOB);
    expect(body).toContain("learner_store_write_failed");
    expect(consoleLines.join("\n")).not.toContain(DOB);
    expect(consoleLines.join("\n")).toContain("learner_store_write_failed (sqlstate 23505)");
  });
});

describe("the date of birth stays out of derived payloads", () => {
  it("the audit log redacts the date under every key spelling", async () => {
    const { appendAudit } = await import("../core/audit");
    const tenantId = `tenant-${crypto.randomUUID()}`;
    await appendAudit(realDb, {
      tenantId,
      action: "test",
      resource: "learner/x",
      details: { dob: DOB, dateOfBirth: DOB, date_of_birth: DOB, birthDate: DOB, gradeLevel: "Grade 4" },
    });
    const audit = await auditDetailsFor(tenantId);
    expect(audit).not.toContain(DOB);
    expect(audit).toContain("Grade 4");
  });

  it("the learner DTO carries the age band, never the date", async () => {
    const { toLearnerDto } = await import("../services/family/learner-dto");
    const dto = toLearnerDto(
      { id: "l", firstName: "Noa", lastName: "", grade: "Grade 4", functioningLevel: "STANDARD", guardianIds: ["p"], dateOfBirth: DOB },
      { hasIep: false, setupComplete: false },
    );
    expect(dto.ageYears).toBeGreaterThanOrEqual(10);
    expect(dto.ageBand).toBeTruthy();
    expect(JSON.stringify(dto)).not.toContain(DOB);
    expect(dto).not.toHaveProperty("dateOfBirth");
  });

  it("the IEP evidence snapshot (the AI drafter's input) never includes the date of birth", async () => {
    const { buildSnapshotPayload } = await import("../services/iep/snapshot");
    const tenantId = `tenant-${crypto.randomUUID()}`;
    const [row] = await realDb.insert(schema.learners).values({ tenantId, firstName: "Noa", lastName: "", grade: "Grade 4", guardianIds: ["p"], dateOfBirth: DOB }).returning();
    const payload = await buildSnapshotPayload(realDb, {
      tenantId,
      learnerId: row.id,
      profileId: "profile-x",
      policy: { id: "policy-x", version: 1, name: "test" },
      missingEvidence: [],
    });
    expect(JSON.stringify(payload)).not.toContain(DOB);
    expect(Object.keys(payload.learner).sort()).toEqual(["functioningLevel", "grade", "id", "schoolYear"]);
  });
});

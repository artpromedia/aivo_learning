/**
 * B07 — FERPA record export error contract.
 *
 * The route used to answer `success(null)` for a learner the caller could not
 * read (or that did not exist), so clients downloaded an empty "export" and
 * reported success. Drives the real route against a seeded PGlite store:
 *
 *   - missing, foreign-tenant and revoked/unlinked-guardian learners all get
 *     the same 404 NOT_FOUND body (no enumeration), never success(null);
 *   - an authorized guardian gets the validated record bundle (no-store);
 *   - a bundle that fails its DTO contract is a 500 EXPORT_INVALID, and
 *     neither path writes the education record to logs;
 *   - correct/erase denials are NOT_FOUND, not a generic 500.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import os from "node:os";
import path from "node:path";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => ({ get: () => null }),
}));

type Actor = import("../core/rbac").Actor;
const T = "tenant-demo";

let POST: typeof import("../../app/api/learners/[learnerId]/data-rights/route")["POST"];
let http: typeof import("../core/http");

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-b07-export-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  await getDb(); // migrates + seeds demo learners (liam guarded by ppl-sarah)
  http = await import("../core/http");
  ({ POST } = await import("../../app/api/learners/[learnerId]/data-rights/route"));
}, 120_000);

afterEach(() => {
  vi.restoreAllMocks();
});

function as(actor: Actor) {
  vi.spyOn(http, "authorize").mockResolvedValue({ actor } as never);
}
const call = (learnerId: string, body: unknown) =>
  POST(
    new Request(`http://localhost/api/learners/${learnerId}/data-rights`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ learnerId }) },
  );
const json = async (res: Response) => (await res.json()) as { status: string; data?: any; error?: { code: string; message: string } };

const guardian: Actor = { id: "ppl-sarah", role: "parent", tenantId: T } as Actor;
const otherParent: Actor = { id: "ppl-stranger", role: "parent", tenantId: T } as Actor;
const foreignAdmin: Actor = { id: "ppl-else", role: "district_admin", tenantId: "tenant-other" } as Actor;
const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T } as Actor;

describe("export", () => {
  it("returns the validated record bundle to an authorized guardian, uncached", async () => {
    as(guardian);
    const res = await call("liam", { action: "export" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = await json(res);
    expect(body.status).toBe("success");
    expect(body.data).not.toBeNull();
    expect(body.data.learner.id).toBe("liam");
    expect(Object.keys(body.data).sort()).toEqual(
      ["brain", "consent", "generatedAt", "iep", "learn", "learner", "progress", "transition"].sort(),
    );
  });

  it("answers missing, foreign-tenant and unlinked learners identically with 404 NOT_FOUND", async () => {
    const answers: Array<{ status: number; body: unknown }> = [];
    for (const [actor, learnerId] of [
      [guardian, "no-such-learner"],
      [foreignAdmin, "liam"],
      [otherParent, "liam"],
    ] as const) {
      as(actor);
      const res = await call(learnerId, { action: "export" });
      const body = await json(res);
      expect(body.status).toBe("error");
      expect(body.data).toBeUndefined();
      answers.push({ status: res.status, body: body.error });
      vi.restoreAllMocks();
    }
    expect(answers[0]).toEqual({ status: 404, body: { code: "NOT_FOUND", message: "Learner not found", ref: "AIVO-404-NOT_FOUND" } });
    expect(answers[1]).toEqual(answers[0]);
    expect(answers[2]).toEqual(answers[0]);
  });

  it("a revoked guardian loses export access on the next request", async () => {
    const { getDb } = await import("../db/client");
    const db = await getDb();
    const s = await import("../db/schema");
    const { eq } = await import("drizzle-orm");
    await db.insert(s.learners).values({ id: "b07-kid", tenantId: T, firstName: "Bea", lastName: "Seven", grade: "2", guardianIds: ["ppl-sarah"] });
    as(guardian);
    expect((await call("b07-kid", { action: "export" })).status).toBe(200);
    await db.update(s.learners).set({ guardianIds: [] }).where(eq(s.learners.id, "b07-kid"));
    const res = await call("b07-kid", { action: "export" });
    expect(res.status).toBe(404);
    expect((await json(res)).error?.code).toBe("NOT_FOUND");
  });

  it("never writes the education record to logs", async () => {
    const lines: string[] = [];
    for (const level of ["log", "info", "warn", "error"] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        lines.push(args.map(String).join(" "));
      });
    }
    as(guardian);
    expect((await call("liam", { action: "export" })).status).toBe(200);
    vi.restoreAllMocks();
    as(otherParent);
    await call("liam", { action: "export" });
    expect(lines.join("\n")).not.toMatch(/Liam|Hill|Ms\. Alvarez/);
  });

  it("an export that fails its DTO contract is a 500 EXPORT_INVALID with field paths only in the log", async () => {
    const dataRights = await import("../services/compliance/dataRights");
    vi.spyOn(dataRights, "exportLearnerData").mockRejectedValue(new dataRights.LearnerExportInvalidError(["progress.probes"]));
    const errors: string[] = [];
    vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      errors.push(args.map(String).join(" "));
    });
    as(guardian);
    const res = await call("liam", { action: "export" });
    expect(res.status).toBe(500);
    expect((await json(res)).error?.code).toBe("EXPORT_INVALID");
    expect(errors.join("\n")).toContain("progress.probes");
  });

  it("the DTO schema rejects a bundle for a different or absent learner", async () => {
    const { LearnerRecordExportSchema } = await import("../services/compliance/dataRights");
    expect(LearnerRecordExportSchema.safeParse(null).success).toBe(false);
    expect(LearnerRecordExportSchema.safeParse({ learner: {}, generatedAt: new Date().toISOString() }).success).toBe(false);
  });
});

describe("correct / erase denials", () => {
  it("are NOT_FOUND for an unreadable learner, not a generic 500", async () => {
    as(foreignAdmin);
    const corr = await call("liam", { action: "correct", field: "grade", value: "4" });
    expect(corr.status).toBe(404);
    expect((await json(corr)).error?.code).toBe("NOT_FOUND");
    const erase = await call("liam", { action: "erase" });
    expect(erase.status).toBe(404);
  });

  it("a non-correctable field is a typed 400", async () => {
    as(admin);
    const res = await call("liam", { action: "correct", field: "guardianIds", value: "x" });
    expect(res.status).toBe(400);
    expect((await json(res)).error?.code).toBe("FIELD_NOT_CORRECTABLE");
  });
});

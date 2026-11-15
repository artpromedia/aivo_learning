/**
 * BFF composition — POST /api/parent/learners/:learnerId/baseline-contributors
 * (invite+require saga, ADR 0014) driven through the REAL route handler with a
 * verified parent session and both upstream services mocked at the fetch
 * boundary.
 *
 * Pins:
 *  - both-legs-success → HTTP 200, partial:false, invitation + requirement
 *    outcomes carried through, and the PUT body contains ONLY the parent-
 *    managed slice (org/system rows are never re-submitted);
 *  - one-leg-fail (assessment-svc 500) → HTTP 207, partial:true, failedLeg
 *    "requirement", retryable:true — never a fake success;
 *  - retry after the partial → idempotent: the invite short-circuits upstream,
 *    the merged PUT still contains exactly ONE teacher requirement (no dupes),
 *    and both legs carry the SAME derived x-idempotency-key.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import * as jose from "jose";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const ORIG_ENV = { ...process.env };

interface Envelope {
  status: string;
  data?: {
    invitation: Record<string, unknown> | null;
    requirement: Record<string, unknown> | null;
    partial: boolean;
    failedLeg?: string;
    retryable?: boolean;
  };
  error?: { code: string; message: string };
}

const FAMILY = "http://family-svc.test";
const ASSESSMENT = "http://assessment-svc.test";

const req = (body: unknown) =>
  new Request("http://localhost/api/parent/learners/liam/baseline-contributors", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

let T: string;
beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-baseline-contrib-test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  // RS256 signing key so the BFF can mint the parent's upstream identity token.
  const { privateKey } = await jose.generateKeyPair("RS256", { extractable: true });
  process.env.JWT_PRIVATE_KEY = await jose.exportPKCS8(privateKey);

  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  await getDb(); // migrate + seed (learner "liam" guarded by "sarah")
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: "sarah", role: "parent", tenantId: T });
}, 120_000);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  process.env = { ...ORIG_ENV, PGLITE_DATA_DIR: process.env.PGLITE_DATA_DIR, JWT_PRIVATE_KEY: process.env.JWT_PRIVATE_KEY };
});

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: Record<string, unknown> | null;
}

/** Fetch stub with per-endpoint behavior + full call capture. */
function stubUpstreams(opts: { putStatus?: number; inviteIdempotent?: boolean } = {}) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: unknown, init?: RequestInit) => {
      const u = String(url);
      const call: Call = {
        url: u,
        method: init?.method ?? "GET",
        headers: (init?.headers as Record<string, string>) ?? {},
        body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null,
      };
      calls.push(call);
      const json = (body: unknown, status = 200) =>
        ({ ok: status < 400, status, json: async () => body }) as unknown as Response;

      if (u.startsWith(`${FAMILY}/api/learners/liam/team/teachers/invite`)) {
        if (opts.inviteIdempotent) {
          return json({ id: "rel-1", userId: null, status: "PENDING", idempotent: true }, 200);
        }
        return json(
          { id: "rel-1", userId: null, status: "PENDING", emailDelivery: { status: "sent" } },
          201,
        );
      }
      // Co-parent/guardian invitations land on the parents seat route.
      if (u.startsWith(`${FAMILY}/api/learners/liam/team/parents/invite`)) {
        return json(
          { id: "rel-p1", userId: null, status: "PENDING", emailDelivery: { status: "sent" } },
          201,
        );
      }
      if (u.startsWith(`${ASSESSMENT}/api/assessments/baseline/liam/requirements`) && call.method === "GET") {
        return json({
          learnerId: "liam",
          requirementSet: { id: "set-1", version: 1 },
          requirements: [
            // System mandate: must be carried forward implicitly, never re-PUT.
            {
              id: "req-parent",
              evidenceType: "parent_assessment",
              relationshipRole: "parent",
              requirementScope: "role_any",
              required: true,
              source: "system",
              waiverAllowed: false,
            },
          ],
        });
      }
      if (u.startsWith(`${ASSESSMENT}/api/assessments/baseline/liam/requirements`) && call.method === "PUT") {
        if (opts.putStatus && opts.putStatus >= 400) {
          return json({ error: "internal" }, opts.putStatus);
        }
        const submitted = (call.body?.requirements ?? []) as Array<Record<string, unknown>>;
        // Echo the slice that was written: a co-parent PUT answers with the
        // member-specific parent row, a teacher PUT with the teacher row.
        if (submitted.some((s) => s.evidenceType === "parent_assessment")) {
          return json({
            learnerId: "liam",
            changed: true,
            requirementSet: { id: "set-2", version: 2 },
            requirements: [
              {
                id: "req-coparent",
                evidenceType: "parent_assessment",
                relationshipRole: "parent",
                relationshipId: "rel-p1",
                requirementScope: "member_specific",
                required: true,
                source: "parent",
              },
            ],
          });
        }
        return json({
          learnerId: "liam",
          changed: true,
          requirementSet: { id: "set-2", version: 2 },
          requirements: [
            {
              id: "req-teach",
              evidenceType: "teacher_assessment",
              relationshipId: "rel-1",
              required: true,
              source: "parent",
            },
          ],
        });
      }
      throw new Error(`unexpected upstream call: ${call.method} ${u}`);
    }),
  );
  return calls;
}

async function post(body: unknown): Promise<{ res: Response; json: Envelope }> {
  process.env.FAMILY_SVC_URL = FAMILY;
  process.env.ASSESSMENT_SVC_URL = ASSESSMENT;
  const { POST } = await import(
    "../../app/api/parent/learners/[learnerId]/baseline-contributors/route"
  );
  const res = await POST(req(body), { params: Promise.resolve({ learnerId: "liam" }) });
  return { res, json: (await res.json()) as Envelope };
}

const INPUT = { role: "teacher", email: "ms.alvarez@school.test", required: true };

describe("invite+require composition", () => {
  it("both legs succeed → 200, honest composite, parent-slice-only PUT", async () => {
    const calls = stubUpstreams();
    const { res, json } = await post(INPUT);

    expect(res.status).toBe(200);
    expect(json.status).toBe("success");
    expect(json.data?.partial).toBe(false);
    expect(json.data?.invitation).toMatchObject({ ok: true, invitationId: "rel-1" });
    expect(json.data?.requirement).toMatchObject({
      ok: true,
      requirementId: "req-teach",
      requirementSetVersion: 2,
    });

    const put = calls.find((c) => c.method === "PUT");
    expect(put).toBeDefined();
    const specs = put!.body!.requirements as Array<Record<string, unknown>>;
    // ONLY the new parent-managed teacher requirement — the system
    // parent_assessment row is never re-submitted (it would be duplicated
    // as a parent row upstream).
    expect(specs).toHaveLength(1);
    expect(specs[0]).toMatchObject({
      evidenceType: "teacher_assessment",
      relationshipId: "rel-1",
      requirementScope: "member_specific",
      required: true,
    });
    // Both legs authenticated as the PARENT (Bearer), with idempotency keys.
    const invite = calls.find((c) => c.url.includes("/invite"))!;
    expect(invite.headers.authorization).toMatch(/^Bearer /);
    expect(put!.headers.authorization).toMatch(/^Bearer /);
    expect(invite.headers["x-idempotency-key"]).toBeTruthy();
    expect(put!.headers["x-idempotency-key"]).toBe(invite.headers["x-idempotency-key"]);
  });

  it("requirement leg fails → 207 partial with the failed leg named + retryable", async () => {
    stubUpstreams({ putStatus: 500 });
    const { res, json } = await post(INPUT);

    expect(res.status).toBe(207);
    expect(json.data?.partial).toBe(true);
    expect(json.data?.failedLeg).toBe("requirement");
    expect(json.data?.retryable).toBe(true);
    expect(json.data?.invitation).toMatchObject({ ok: true, invitationId: "rel-1" });
    expect(json.data?.requirement).toMatchObject({ ok: false, status: 500 });
  });

  it("joins the partial's audit row and diagnostic line to the response's correlation id, with each leg's outcome (C7)", async () => {
    stubUpstreams({ putStatus: 500 });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { res } = await post(INPUT);
    expect(res.status).toBe(207);
    const correlationId = res.headers.get("x-correlation-id");
    expect(correlationId).toMatch(/^cid_/);

    const line = warn.mock.calls
      .map(([l]) => JSON.parse(String(l)) as Record<string, unknown>)
      .find((l) => l.msg === "baseline_contributors.leg_failed");
    expect(line).toMatchObject({ operation: "invite", leg: "requirement", correlationId });

    const { getDb } = await import("../db/client");
    const { and, desc, eq } = await import("drizzle-orm");
    const s = await import("../db/schema");
    const [row] = await (await getDb())
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.action, "baseline_contributor_invited"), eq(s.auditEvents.subjectId, "liam")))
      .orderBy(desc(s.auditEvents.createdAt))
      .limit(1);
    expect(row?.details).toEqual({
      role: "teacher",
      required: true,
      partial: true,
      failedLeg: "requirement",
      retryable: true,
      legs: {
        invitation: { ok: true, status: 201, step: null, code: null, retryable: null, requestId: null },
        requirement: { ok: false, status: 500, step: "requirements_write_failed", code: null, retryable: true, requestId: null },
      },
      correlationId,
    });
    // No personal data: not the contributor's email, not the token.
    expect(JSON.stringify(row?.details)).not.toContain("ms.alvarez");
    expect(JSON.stringify(row?.details)).not.toMatch(/Bearer|token/i);
  });

  it("a guardian invite composes to /team/parents/invite + a member-specific parent_assessment requirement", async () => {
    const calls = stubUpstreams();
    const { res, json } = await post({
      role: "parent",
      email: "Co.Parent@Home.Test",
      required: true,
      relationship: "legal_guardian",
    });

    expect(res.status).toBe(200);
    expect(json.data?.partial).toBe(false);
    expect(json.data?.invitation).toMatchObject({ ok: true, invitationId: "rel-p1" });
    expect(json.data?.requirement).toMatchObject({ ok: true, requirementId: "req-coparent" });

    // Invitation leg: the parents seat route, with the relationship sub-type
    // passed through (and the email normalized).
    const invite = calls.find((c) => c.url.includes("/invite"))!;
    expect(invite.url).toBe(`${FAMILY}/api/learners/liam/team/parents/invite`);
    expect(invite.body).toMatchObject({ email: "co.parent@home.test", relationship: "legal_guardian" });

    // Requirement leg: the co-parent requirement is anchored to THAT guardian
    // (member_specific), and the system role_any parent row is never re-PUT.
    const put = calls.find((c) => c.method === "PUT")!;
    const specs = put.body!.requirements as Array<Record<string, unknown>>;
    expect(specs).toHaveLength(1);
    expect(specs[0]).toMatchObject({
      evidenceType: "parent_assessment",
      relationshipRole: "parent",
      relationshipId: "rel-p1",
      requirementScope: "member_specific",
      required: true,
    });
  });

  it("retry after the partial is idempotent — no duplicate invite, no duplicate requirement", async () => {
    // The upstream now short-circuits the invite (active row already exists)
    // and the PUT succeeds.
    const calls = stubUpstreams({ inviteIdempotent: true });
    const { res, json } = await post(INPUT);

    expect(res.status).toBe(200);
    expect(json.data?.partial).toBe(false);
    expect(json.data?.invitation).toMatchObject({ ok: true, invitationId: "rel-1", idempotent: true });

    const put = calls.find((c) => c.method === "PUT")!;
    const specs = put.body!.requirements as Array<Record<string, unknown>>;
    const teacherSpecs = specs.filter((s) => s.evidenceType === "teacher_assessment");
    expect(teacherSpecs).toHaveLength(1); // merged, never appended twice
  });

  it("invitation leg fails → requirement leg is NOT attempted and is reported honestly", async () => {
    const calls = stubUpstreams();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        if (String(url).includes("/invite")) {
          return { ok: false, status: 503, json: async () => ({ error: "seat service down" }) } as unknown as Response;
        }
        throw new Error(`unexpected call ${String(url)}`);
      }),
    );
    const { res, json } = await post(INPUT);
    expect(res.status).toBe(207);
    expect(json.data?.partial).toBe(true);
    expect(json.data?.failedLeg).toBe("invitation");
    expect(json.data?.invitation).toMatchObject({ ok: false, status: 503, retryable: true });
    expect(json.data?.requirement).toMatchObject({ ok: false, error: "skipped_invitation_failed" });
    expect(calls.filter((c) => c.method === "PUT")).toHaveLength(0);
  });

  it("a family-svc plan denial keeps its code + recommended plan and is NOT retryable", async () => {
    const fetchStub = vi.fn(async (url: unknown) => {
      if (String(url).includes("/invite")) {
        return {
          ok: false,
          status: 409,
          json: async () => ({
            error: "Cannot add teacher: role_not_included",
            code: "LEARNER_RELATIONSHIP_ROLE_NOT_INCLUDED",
            role: "teacher",
            planId: "family_basic",
            recommendedPlanId: "premium",
            entitlement: { allowed: false, denialReason: "role_not_included" },
          }),
        } as unknown as Response;
      }
      throw new Error(`unexpected call ${String(url)}`);
    });
    vi.stubGlobal("fetch", fetchStub);
    const { res, json } = await post(INPUT);
    expect(res.status).toBe(207);
    expect(json.data?.failedLeg).toBe("invitation");
    expect(json.data?.retryable).toBe(false);
    expect(json.data?.invitation).toMatchObject({
      ok: false,
      status: 409,
      retryable: false,
      code: "LEARNER_RELATIONSHIP_ROLE_NOT_INCLUDED",
      recommendedPlanId: "premium",
    });
    // The raw entitlement envelope is not echoed to the browser.
    expect(json.data?.invitation).not.toHaveProperty("entitlement");
    expect(fetchStub).toHaveBeenCalledTimes(1);
  });

  it("rejects a non-contributor role and a bad email before touching any upstream", async () => {
    const calls = stubUpstreams();
    const bad1 = await post({ role: "admin", email: "a@b.co" });
    expect(bad1.res.status).toBe(400);
    const bad2 = await post({ role: "teacher", email: "not-an-email" });
    expect(bad2.res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("a stranger session gets 404 without leaking upstream calls", async () => {
    const calls = stubUpstreams();
    const { sealSession } = await import("../../lib/auth/cookie-crypto");
    const mine = currentCookie;
    currentCookie = await sealSession({ userId: "someone-else", role: "parent", tenantId: T });
    try {
      // family-svc fallback check also goes through fetch — make it deny.
      vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 403, json: async () => ({}) }) as unknown as Response));
      const { res } = await post(INPUT);
      expect(res.status).toBe(404);
      expect(calls.filter((c) => c.method === "PUT")).toHaveLength(0);
    } finally {
      currentCookie = mine;
    }
  });
});

/**
 * Audit A01 / slice C01 — fix round 5 (F2): the web co-parent path.
 *
 * `resolveParentLearnerAccess` (server/services/family/access.ts) is the
 * learner-profile layout's, the baseline-readiness history route's and the
 * baseline-contributors saga's access question for a parent who is NOT on
 * the local web roster — i.e. the co-parent. It reads family-svc's
 * effective-grant wire and then the canonical `/detail` read. The
 * per-learner read is authoritative: a structured family-svc policy denial
 * (an expired / revoked / scope-less guardian grant, or an authorization
 * lookup failure) must resolve to `allowed: false` carrying the reason —
 * never "allowed, learner unknown", which rendered the not-found state for
 * a permission state and let the API routes proceed on the parent's behalf.
 *
 * family-svc is stubbed at the fetch boundary; the local roster is the real
 * PGlite web schema (empty → the canonical path is taken).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createTestDb, type Db } from "../db/client";

const LEARNER = "e50facc4-06d4-4837-9d45-4c6862310ded";
const TENANT = "2b1c0a4e-0d7f-4a1c-9c1e-2a6d1f3b5c7d";
const CO_PARENT = "7f0a9b2c-3d4e-4f5a-8b6c-1d2e3f4a5b6c";
const FAMILY_BASE = "http://family-svc.test";

let db: Db;

vi.mock("@/server/db/client", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/db/client")>();
  return { ...real, getDb: async () => db };
});
vi.mock("@/lib/auth/session", () => ({
  getSession: vi.fn(async () => ({ accessToken: "co-parent-token", tenantId: TENANT, userId: CO_PARENT })),
  getCurrentUser: vi.fn(async () => null),
}));

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const GUARDIAN_ACCEPTED = () =>
  json(200, {
    grants: [
      {
        id: "g1",
        learnerId: LEARNER,
        relationship: "guardian",
        invitationSource: "parent_invited",
        status: "ACCEPTED",
        organizationId: null,
        permissions: ["caregiver.dashboard.view"],
        grantedBy: "p1",
        userId: CO_PARENT,
      },
    ],
  });
const DETAIL = () =>
  json(200, { id: LEARNER, firstName: "Policy", lastName: "Kid", age: 9, gradeBand: "Grade 4", guardianIds: ["p1"], streakDays: 3 });
const DENIED = (code: string) => json(403, { error: "Access denied", code });

function stubFamily(handlers: { effective: () => Response; detail: () => Response }) {
  // Recorded, not asserted inside the stub: a throw in here would be caught
  // by access.ts's own try/catch and masquerade as a denial.
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      calls.push(`${(init?.headers as Record<string, string>)?.authorization ?? "-"} ${url}`);
      if (url === `${FAMILY_BASE}/api/access/learner/${LEARNER}/effective`) return handlers.effective();
      if (url === `${FAMILY_BASE}/api/family/learners/${LEARNER}/detail`) return handlers.detail();
      throw new Error(`unexpected upstream call ${url}`);
    }),
  );
  return calls;
}

async function resolve() {
  const { resolveParentLearnerAccess } = await import("../services/family/access");
  return resolveParentLearnerAccess({ id: CO_PARENT, tenantId: TENANT }, LEARNER);
}

beforeEach(async () => {
  process.env.FAMILY_SVC_URL = FAMILY_BASE;
  db = await createTestDb();
  vi.resetModules();
});
afterEach(() => {
  delete process.env.FAMILY_SVC_URL;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("C01 fix 5 (F2) — resolveParentLearnerAccess treats the canonical /detail denial as authoritative", () => {
  it("an expired co-parent grant: the grant wire still lists guardian ACCEPTED (stale) but /detail denies → allowed:false with the reason", async () => {
    const calls = stubFamily({ effective: GUARDIAN_ACCEPTED, detail: () => DENIED("policy.denied_status_expired") });
    const access = await resolve();
    expect(access).toEqual({ allowed: false, learner: null, reason: "policy.denied_status_expired" });
    expect(calls).toEqual([
      `Bearer co-parent-token ${FAMILY_BASE}/api/access/learner/${LEARNER}/effective`,
      `Bearer co-parent-token ${FAMILY_BASE}/api/family/learners/${LEARNER}/detail`,
    ]);
  });

  it.each(["policy.denied_status_revoked", "policy.denied_no_grant", "no_relationship", "authorization_unavailable"])(
    "every structured policy denial on /detail (%s) resolves to allowed:false",
    async (code) => {
      stubFamily({ effective: GUARDIAN_ACCEPTED, detail: () => DENIED(code) });
      const access = await resolve();
      expect(access.allowed).toBe(false);
      expect(access.learner).toBeNull();
      expect(access.reason).toBe(code);
    },
  );

  it("a live co-parent: guardian ACCEPTED + /detail 200 → allowed with the learner record", async () => {
    stubFamily({ effective: GUARDIAN_ACCEPTED, detail: DETAIL });
    const access = await resolve();
    expect(access.allowed).toBe(true);
    expect(access.reason).toBeUndefined();
    expect((access.learner as { firstName?: string } | null)?.firstName).toBe("Policy");
  });

  it("no live guardian grant on the wire → denied before /detail is ever read", async () => {
    const calls = stubFamily({
      effective: () => json(200, { grants: [] }),
      detail: () => {
        throw new Error("must not be called");
      },
    });
    const access = await resolve();
    expect(access).toEqual({ allowed: false, learner: null });
    expect(calls).toHaveLength(1);
  });

  it("a non-policy /detail failure (upstream 500) keeps the confirmed access without a learner record — an outage is not a denial", async () => {
    stubFamily({ effective: GUARDIAN_ACCEPTED, detail: () => json(500, { error: "upstream" }) });
    const access = await resolve();
    expect(access).toEqual({ allowed: true, learner: null });
  });
});

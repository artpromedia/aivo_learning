/**
 * Canonical Brain writes cutover (GL-A1-5, ADR 0012 step 3).
 *
 * Behind AIVO_BRAIN_CANONICAL_WRITES the web's approve/regenerate call
 * brain-svc's canonical lifecycle APIs FIRST and fail closed: a canonical
 * refusal fails the web action with the local row untouched, so the
 * web-local mirror can never advance ahead of (or instead of) the
 * canonical store. With the flag off, behavior is byte-identical to the
 * legacy path (web-local write + family-svc best-effort sync).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { approveBrainClone, brainReviewRevision, getBrainCloneState, regenerateBrainClone } from "../services/brain/clone";
import { canonicalDistrictBrainReview, CanonicalBrainWriteError } from "../services/brain/canonicalWrites";
import { newestBrainState } from "../services/brain/governing";
import { makeParentBrainDecision } from "@/lib/brain-clone/parent-decision";

const sessions = vi.hoisted(() => ({
  read: vi.fn(async () => ({
    userId: "sarah",
    role: "parent",
    tenantId: "tenant-1",
    accessToken: "session-token",
  })),
}));
vi.mock("@/lib/auth/session", () => ({ getSession: sessions.read }));
vi.mock("@/lib/services/auth", () => ({
  getServiceSession: sessions.read,
  mintServiceToken: vi.fn(async () => "minted-token"),
}));

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  await seed(db);
});

const parent = { id: "sarah", role: "parent" as const, tenantId: T };

const FLAG = "AIVO_BRAIN_CANONICAL_WRITES";
const BRAIN_URL = "BRAIN_SVC_URL";
const FAMILY_URL = "FAMILY_SVC_URL";
const ASSESSMENT_URL = "ASSESSMENT_SVC_URL";
const INTERNAL_TOKEN = "INTERNAL_SERVICE_TOKEN";
const keys = [FLAG, BRAIN_URL, FAMILY_URL, ASSESSMENT_URL, INTERNAL_TOKEN];
const savedEnv: Record<string, string | undefined> = {};

const canonicalDecision = makeParentBrainDecision({
  brainId: "canonical-brain", brainVersion: 6, profileRevisionId: "profile-42", profileVersion: 42,
}, "approved", true, true);
const canonicalReceipt = { ...canonicalDecision, id: "saved-receipt", learnerId: "liam", version: 7 };

beforeEach(() => {
  for (const key of keys) savedEnv[key] = process.env[key];
});
afterEach(() => {
  for (const key of keys) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  vi.unstubAllGlobals();
});

function stubFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: string[] = [];
  const spy = vi.fn(async (url: URL | string, init?: RequestInit) => {
    calls.push(String(url));
    return handler(String(url), init);
  });
  vi.stubGlobal("fetch", spy);
  return { calls, spy };
}

it("only returns the canonical district review for the actor's tenant and requested learner", async () => {
  process.env[BRAIN_URL] = "http://brain.internal:8010";
  const { calls } = stubFetch(() => Response.json({
    learner_id: "district-learner",
    tenant_id: "tenant-1",
    version: 3,
    approval_status: "pending_parent_review",
  }));

  await expect(canonicalDistrictBrainReview("district-learner", "tenant-1")).resolves.toEqual({
    learnerId: "district-learner",
    version: 3,
    approvalStatus: "pending_parent_review",
  });
  expect(calls[0]).toBe("http://brain.internal:8010/api/brain/district-learner/review");
  await expect(canonicalDistrictBrainReview("district-learner", "other-tenant")).rejects.toThrow(/invalid_response/);
  await expect(canonicalDistrictBrainReview("other-learner", "tenant-1")).rejects.toThrow(/invalid_response/);
});

describe("flag OFF — legacy path unchanged", () => {
  it("approve never contacts brain-svc (family-svc sync only)", async () => {
    delete process.env[FLAG];
    process.env[BRAIN_URL] = "http://brain.internal:8010";
    process.env[FAMILY_URL] = "http://family.internal:3010";
    const { calls } = stubFetch(() => new Response("{}", { status: 200 }));

    await regenerateBrainClone(db, parent, "liam"); // → back to review
    const row = await newestBrainState(db, T, "liam");
    const a = await approveBrainClone(db, parent, "liam",
      makeParentBrainDecision(brainReviewRevision(row!), "approved", true, true));
    expect(a.decision).toBe("approved");
    expect(calls.some((u) => u.includes("brain.internal"))).toBe(false);
    expect(calls.some((u) => u.includes("/brain-approval"))).toBe(true);
  });
});

describe("flag ON — brain-svc is the authoritative writer", () => {
  it("approve calls the canonical API first and skips the retired family-svc sync", async () => {
    process.env[FLAG] = "1";
    process.env[BRAIN_URL] = "http://brain.internal:8010";
    process.env[FAMILY_URL] = "http://family.internal:3010";
    process.env[ASSESSMENT_URL] = "http://assessment.internal:3010";
    process.env[INTERNAL_TOKEN] = "synthetic-internal-token";
    const { calls } = stubFetch((url, init) => {
      if (url.includes("/approve")) {
        expect(JSON.parse(String(init?.body))).toEqual({ parent_review: canonicalDecision });
        return Response.json({ status: "approved", version: 7, decision_receipt: canonicalReceipt });
      }
      throw new Error(`unexpected call: ${url}`);
    });

    const a = await approveBrainClone(db, parent, "liam", canonicalDecision);
    expect(a).toEqual(canonicalReceipt);
    expect(calls).toHaveLength(1);
    expect(calls.some((u) => u.includes("/api/brain/liam/approve"))).toBe(true);
    // The retired workaround is NOT called under the flag (it 410s anyway).
    expect(calls.some((u) => u.includes("/brain-approval"))).toBe(false);
  });

  it("a canonical refusal FAILS the approval and leaves the local row untouched", async () => {
    process.env[FLAG] = "1";
    process.env[BRAIN_URL] = "http://brain.internal:8010";
    stubFetch((url) => {
      if (url.includes("/api/brain/clone")) {
        return new Response(JSON.stringify({ approval_status: "pending_parent_review" }), { status: 200 });
      }
      return new Response(JSON.stringify({ detail: "consent_required" }), { status: 403 });
    });

    await regenerateBrainClone(db, parent, "liam"); // pending review
    const before = await getBrainCloneState(db, parent, "liam");
    expect(before?.approvalStatus).toBe("pending_parent_review");

    await expect(approveBrainClone(db, parent, "liam", canonicalDecision)).rejects.toThrow(CanonicalBrainWriteError);
    // Fail-closed: the web-local row did NOT flip — no silent divergence.
    const after = await getBrainCloneState(db, parent, "liam");
    expect(after?.approvalStatus).toBe("pending_parent_review");
  });

  it("retries the exact decision after the committed response is lost", async () => {
    process.env[FLAG] = "1";
    process.env[BRAIN_URL] = "http://brain.internal:8010";
    let lostFirstResponse = true;
    const { calls } = stubFetch((url, init) => {
      expect(url).toContain("/api/brain/liam/approve");
      expect(JSON.parse(String(init?.body))).toEqual({ parent_review: canonicalDecision });
      if (lostFirstResponse) {
        lostFirstResponse = false;
        throw new Error("connection lost after commit");
      }
      return Response.json({ status: "approved", version: 7, decision_receipt: canonicalReceipt });
    });
    await expect(approveBrainClone(db, parent, "liam", canonicalDecision)).rejects.toThrow(/unreachable/);
    await expect(approveBrainClone(db, parent, "liam", canonicalDecision)).resolves.toEqual(canonicalReceipt);
    expect(calls).toHaveLength(2);
  });

  it("does not treat an unrelated already-approved response as a receipt", async () => {
    process.env[FLAG] = "1";
    process.env[BRAIN_URL] = "http://brain.internal:8010";
    stubFetch(() => Response.json({ detail: "Brain already approved" }, { status: 400 }));
    await expect(approveBrainClone(db, parent, "liam", canonicalDecision)).rejects.toThrow(CanonicalBrainWriteError);
  });

  it("regenerate routes the rebuild request through the canonical gates and fails closed", async () => {
    process.env[FLAG] = "1";
    process.env[BRAIN_URL] = "http://brain.internal:8010";
    const { calls } = stubFetch((url) => {
      if (url.includes("/api/brain/clone")) {
        return new Response(
          JSON.stringify({ detail: { error: "readiness_incomplete", code: "readiness_incomplete" } }),
          { status: 409 },
        );
      }
      return new Response("{}", { status: 200 });
    });

    const before = await getBrainCloneState(db, parent, "liam");
    await expect(regenerateBrainClone(db, parent, "liam")).rejects.toThrow(CanonicalBrainWriteError);
    expect(calls.some((u) => u.includes("/api/brain/clone"))).toBe(true);
    // Fail-closed: version not bumped, status unchanged.
    const after = await getBrainCloneState(db, parent, "liam");
    expect(after?.version).toBe(before?.version);
    expect(after?.approvalStatus).toBe(before?.approvalStatus);
  });

  it("an Adjust-details note goes to brain-svc /adjust so the rebuild under review uses it", async () => {
    process.env[FLAG] = "1";
    process.env[BRAIN_URL] = "http://brain.internal:8010";
    const { calls } = stubFetch((url) => {
      if (url.includes("/api/brain/liam/adjust")) {
        return new Response(JSON.stringify({ detail: "Brain already approved" }), { status: 409 });
      }
      return new Response("{}", { status: 200 });
    });
    await expect(regenerateBrainClone(db, parent, "liam", "Larger text please")).rejects.toThrow(CanonicalBrainWriteError);
    expect(calls.some((u) => u.includes("/api/brain/liam/adjust"))).toBe(true);
    expect(calls.some((u) => u.includes("/api/brain/clone"))).toBe(false);
  });

  it("flag on without BRAIN_SVC_URL is a hard misconfiguration, never a silent fallback", async () => {
    process.env[FLAG] = "1";
    delete process.env[BRAIN_URL];
    const { spy } = stubFetch(() => new Response("{}", { status: 200 }));
    await expect(approveBrainClone(db, parent, "liam", canonicalDecision)).rejects.toThrow(/brain_svc_unconfigured/);
    expect(spy).not.toHaveBeenCalled();
  });
});

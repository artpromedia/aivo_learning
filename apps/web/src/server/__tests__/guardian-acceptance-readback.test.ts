/**
 * What a guardian SEES after accepting an invitation: the assessment read
 * (GET /api/assessments/:learnerId, the request behind the onboarding
 * assessment page) and the consent decision (POST /api/compliance/consent),
 * driven through the REAL route handlers with a sealed parent session.
 *
 * Before the learner-keyed refresh, one scope miss on ANY learner suppressed
 * the family-svc roster mirror for that parent for 60s. A guardian who
 * accepted an invitation inside that window got 403 FORBIDDEN on the new
 * learner's assessment and 403 CONSENT_AUTHORITY_REQUIRED on its consent,
 * with the generic error card and no way to recover but waiting.
 *
 * Pinned here, as the user-facing readback of
 * services/family/guardian-scope-sync.ts:
 *  - the same session reads 403 before the acceptance and 200 after it, even
 *    with an earlier miss on another learner cached;
 *  - the documented cost of the per-parent fetch floor: 1ms under 5s after
 *    the previous roster fetch the read is still 403 (family-svc is not
 *    asked); at 5s it is 200;
 *  - family-svc down at acceptance time fails closed (403, nothing written)
 *    and recovers on the first read at the floor, not 60s later;
 *  - a caregiver without an accepted grant is refused on both routes and is
 *    never looked up through the guardian roster.
 *
 * family-svc is stubbed at the fetch boundary; the web store is an isolated
 * PGlite database. Every id, name and token is synthetic.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined; // aivo_session for the acting user
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const FAMILY = "http://family-svc.readback.test";
const ACCESS_URL = `${FAMILY}/api/access/learners`;
const FLOOR_MS = 5_000;
const rosterUrl = (parentId: string) => `${FAMILY}/api/family/activity-feed/${parentId}`;

type Envelope = {
  status: string;
  data?: Record<string, unknown>;
  error?: { code: string; message?: string };
};
const json = async (res: Response) => (await res.json()) as Envelope;

let T: string;
const signIn = async (userId: string, role: "parent" | "caregiver") => {
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId, role, tenantId: T, accessToken: `synthetic-token-${userId}` });
};

const readAssessment = async (learnerId: string) => {
  const { GET } = await import("../../app/api/assessments/[learnerId]/route");
  return GET(new Request(`http://localhost/api/assessments/${learnerId}`), {
    params: Promise.resolve({ learnerId }),
  });
};
const grantConsent = async (learnerId: string) => {
  const { POST } = await import("../../app/api/compliance/consent/route");
  return POST(
    new Request("http://localhost/api/compliance/consent", {
      method: "POST",
      body: JSON.stringify({ action: "grant", learnerId }),
    }),
  );
};
const readConsent = async (learnerId: string) => {
  const { GET } = await import("../../app/api/compliance/consent/route");
  return GET(new Request(`http://localhost/api/compliance/consent?learnerId=${learnerId}`));
};

const localLearner = async (id: string) => {
  const { getDb } = await import("../db/client");
  const { eq } = await import("drizzle-orm");
  const s = await import("../db/schema");
  const [row] = await (await getDb()).select().from(s.learners).where(eq(s.learners.id, id));
  return row;
};
const consentRows = async (learnerId: string) => {
  const { getDb } = await import("../db/client");
  const { eq } = await import("drizzle-orm");
  const s = await import("../db/schema");
  return (await getDb()).select().from(s.consents).where(eq(s.consents.learnerId, learnerId));
};

interface Call {
  url: string;
  authorization: string | null;
}

/** family-svc stub: `respond` decides every read; each call is recorded. */
function stubFamily(respond: (url: string) => Response) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, authorization: new Headers(init?.headers).get("authorization") });
      return respond(url);
    }),
  );
  return calls;
}
const rosterOf = (items: { id: string; name: string }[]) =>
  new Response(JSON.stringify({ learners: items }), { status: 200 });

/** A frozen clock the case moves explicitly (starts at the real time, so the sealed session stays valid). */
function freezeClock() {
  const start = Date.now();
  const now = vi.spyOn(Date, "now").mockReturnValue(start);
  return { at: (offsetMs: number) => void now.mockReturnValue(start + offsetMs) };
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-guardian-readback-test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  await getDb();
}, 120_000);

afterEach(async () => {
  delete process.env.FAMILY_SVC_URL;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  const { resetGuardianScopeSyncTtl } = await import("../services/family/guardian-scope-sync");
  const { resetCaregiverAccessListCache } = await import("../services/family/caregiver-scope-sync");
  resetGuardianScopeSyncTtl();
  resetCaregiverAccessListCache();
  currentCookie = undefined;
});

describe("assessment readback after a guardian accepts an invitation", () => {
  it("the same session reads 403 before acceptance and 200 after it, despite a cached miss on another learner", async () => {
    process.env.FAMILY_SVC_URL = FAMILY;
    const parentId = "readback-parent-accepts";
    const acceptedId = "readback-accepted-learner";
    await signIn(parentId, "parent");
    // The parent already has a learner, so family-svc answers the earlier miss
    // with a roster and that miss is cached (an empty roster never is).
    const own = { id: "readback-parent-own-learner", name: "Own Learner" };
    let roster: { id: string; name: string }[] = [own];
    const calls = stubFamily(() => rosterOf(roster));
    const clock = freezeClock();

    // Before acceptance: another surface misses on a learner that is not theirs...
    const otherMiss = await readAssessment("readback-someone-elses-learner");
    expect(otherMiss.status).toBe(403);
    // ...and the invited learner is not readable either. Nothing is mirrored.
    const before = await readAssessment(acceptedId);
    expect(before.status).toBe(403);
    expect((await json(before)).error?.code).toBe("FORBIDDEN");
    expect(await localLearner(acceptedId)).toBeUndefined();
    expect(calls).toHaveLength(1);

    // The guardian accepts the invitation in family-svc.
    roster = [own, { id: acceptedId, name: "Accepted Learner" }];

    // 1ms under the per-parent floor: family-svc is not asked again yet.
    clock.at(FLOOR_MS - 1);
    expect((await readAssessment(acceptedId)).status).toBe(403);
    expect(calls).toHaveLength(1);

    // At the floor the same session's read mirrors the learner and succeeds.
    clock.at(FLOOR_MS);
    const after = await readAssessment(acceptedId);
    expect(after.status).toBe(200);
    const body = await json(after);
    expect(body.status).toBe("success");
    expect(body.data).toMatchObject({ learnerId: acceptedId, respondentRole: "parent", respondentId: parentId });
    expect(calls).toHaveLength(2);
    // The roster is read as this parent, with this parent's own token.
    expect(calls.map((c) => c.url)).toEqual([rosterUrl(parentId), rosterUrl(parentId)]);
    expect(calls.every((c) => c.authorization === `Bearer synthetic-token-${parentId}`)).toBe(true);
    expect((await localLearner(acceptedId))?.guardianIds).toEqual([parentId]);

    // Reading back again is a local hit: same assessment row, no further fetch.
    const again = await readAssessment(acceptedId);
    expect(again.status).toBe(200);
    expect((await json(again)).data?.id).toBe(body.data?.id);
    expect(calls).toHaveLength(2);

    // The earlier miss was cached for ITS learner only: past the floor and
    // inside its 60s window it is refused without asking family-svc again.
    clock.at(2 * FLOOR_MS);
    expect((await readAssessment("readback-someone-elses-learner")).status).toBe(403);
    expect(calls).toHaveLength(2);

    // The learner that was never theirs stays refused once that window ends.
    clock.at(60_000);
    expect((await readAssessment("readback-someone-elses-learner")).status).toBe(403);
    expect(calls).toHaveLength(3);
    expect(await localLearner("readback-someone-elses-learner")).toBeUndefined();
  });

  it("an acceptance proxied by this BFF closes the floor and the learner's window: the next read is 200 at once (O36)", async () => {
    process.env.FAMILY_SVC_URL = FAMILY;
    const parentId = "readback-parent-proxied-accept";
    const acceptedId = "readback-proxied-accept-learner";
    await signIn(parentId, "parent");
    const own = { id: "readback-proxied-own-learner", name: "Own Learner" };
    let roster: { id: string; name: string }[] = [own];
    const ACCEPT_URL = `${FAMILY}/api/family/collaboration/accept-invite`;
    const calls = stubFamily((url) =>
      url === ACCEPT_URL
        ? new Response(JSON.stringify({ accepted: [{ role: "parent", learnerId: acceptedId }] }), {
            status: 200,
            headers: { "content-type": "application/json" },
          })
        : rosterOf(roster),
    );
    const clock = freezeClock();

    // The miss on the invited learner is answered with a roster that does not
    // list it yet: that answer closes the learner's 60 s window AND the floor.
    expect((await readAssessment(acceptedId)).status).toBe(403);
    expect(calls).toHaveLength(1);

    // The guardian accepts through this BFF's proxy, 1 ms later.
    roster = [own, { id: acceptedId, name: "Accepted Learner" }];
    clock.at(1);
    const { POST: proxyPost } = await import("../../app/api/bff/[svc]/[...path]/route");
    const accepted = await proxyPost(
      new Request("http://localhost/api/bff/family/api/family/collaboration/accept-invite", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: "synthetic-invite-token" }),
      }),
      { params: Promise.resolve({ svc: "family", path: ["api", "family", "collaboration", "accept-invite"] }) },
    );
    expect(accepted.status).toBe(200);
    expect(calls.map((c) => c.url)).toEqual([rosterUrl(parentId), ACCEPT_URL]);

    // Still inside both windows, the very next read asks family-svc and succeeds.
    clock.at(2);
    const after = await readAssessment(acceptedId);
    expect(after.status).toBe(200);
    expect(calls.map((c) => c.url)).toEqual([rosterUrl(parentId), ACCEPT_URL, rosterUrl(parentId)]);
    expect((await localLearner(acceptedId))?.guardianIds).toEqual([parentId]);
  });

  it("family-svc down at acceptance time fails closed, then recovers at the floor instead of 60s later", async () => {
    process.env.FAMILY_SVC_URL = FAMILY;
    const parentId = "readback-parent-outage";
    const acceptedId = "readback-outage-learner";
    await signIn(parentId, "parent");
    let available = false;
    const calls = stubFamily(() =>
      available
        ? rosterOf([{ id: acceptedId, name: "Outage Learner" }])
        : new Response("upstream unavailable", { status: 503 }),
    );
    const clock = freezeClock();

    const during = await readAssessment(acceptedId);
    expect(during.status).toBe(403);
    expect((await json(during)).error?.code).toBe("FORBIDDEN");
    expect(await localLearner(acceptedId)).toBeUndefined();
    expect(calls).toHaveLength(1);

    available = true;
    clock.at(FLOOR_MS);
    const recovered = await readAssessment(acceptedId);
    expect(recovered.status).toBe(200);
    expect((await json(recovered)).data).toMatchObject({ learnerId: acceptedId, respondentId: parentId });
    expect(calls).toHaveLength(2);
  });
});

describe("consent decision after a co-parent accepts an invitation", () => {
  it("is refused before acceptance and recorded after it, with an earlier consent miss on another learner cached", async () => {
    process.env.FAMILY_SVC_URL = FAMILY;
    const coParentId = "readback-coparent";
    const acceptedId = "readback-consent-learner";
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    await (await getDb()).insert(s.learners).values({
      id: acceptedId,
      tenantId: T,
      firstName: "Consent",
      lastName: "Learner",
      guardianIds: ["readback-first-parent"],
    });
    await signIn(coParentId, "parent");
    // The co-parent already has a learner of their own, so the earlier consent
    // miss is answered with a roster and cached for that learner.
    const own = { id: "readback-coparent-own-learner", name: "Own Learner" };
    let roster: { id: string; name: string }[] = [own];
    const calls = stubFamily(() => rosterOf(roster));
    const clock = freezeClock();

    // Not yet a guardian of anyone: both decisions are refused and nothing is written.
    const otherMiss = await grantConsent("readback-consent-other-learner");
    expect(otherMiss.status).toBe(403);
    const before = await grantConsent(acceptedId);
    expect(before.status).toBe(403);
    expect((await json(before)).error?.code).toBe("CONSENT_AUTHORITY_REQUIRED");
    expect(await consentRows(acceptedId)).toHaveLength(0);
    expect((await localLearner(acceptedId))?.guardianIds).toEqual(["readback-first-parent"]);
    expect(calls).toHaveLength(1);

    // The co-parent accepts; the first decision at the floor is recorded as theirs.
    roster = [own, { id: acceptedId, name: "Consent Learner" }];
    clock.at(FLOOR_MS);
    const after = await grantConsent(acceptedId);
    expect(after.status).toBe(200);
    expect((await json(after)).data).toMatchObject({
      learnerId: acceptedId,
      decisionAuthority: "guardian",
      guardianId: coParentId,
      status: "active",
    });
    expect(calls).toHaveLength(2);
    // The existing guardian is kept; the co-parent is appended once.
    expect((await localLearner(acceptedId))?.guardianIds).toEqual(["readback-first-parent", coParentId]);

    // Readback: the consent state is visible to the co-parent, with no further fetch.
    const state = await readConsent(acceptedId);
    expect(state.status).toBe(200);
    expect((await json(state)).data).toMatchObject({ learnerId: acceptedId, active: true });
    expect(await consentRows(acceptedId)).toHaveLength(1);
    expect(calls).toHaveLength(2);
  });
});

describe("a caregiver without an accepted grant", () => {
  it("is refused on the assessment and on consent, and is never looked up through the guardian roster", async () => {
    process.env.FAMILY_SVC_URL = FAMILY;
    const caregiverId = "readback-caregiver-no-grant";
    const learnerId = "readback-caregiver-learner";
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    await (await getDb()).insert(s.learners).values({
      id: learnerId,
      tenantId: T,
      firstName: "Guarded",
      lastName: "Learner",
      guardianIds: ["readback-caregiver-primary-parent"],
    });
    await signIn(caregiverId, "caregiver");
    // The guardian roster WOULD list the learner for this user id; the grant list holds only a pending invite.
    const calls = stubFamily((url) =>
      url === ACCESS_URL
        ? new Response(
            JSON.stringify({
              learners: [{ learnerId, relationship: "caregiver", status: "PENDING" }],
              endedGrants: [],
            }),
            { status: 200 },
          )
        : rosterOf([{ id: learnerId, name: "Guarded Learner" }]),
    );

    const assessment = await readAssessment(learnerId);
    expect(assessment.status).toBe(403);
    expect((await json(assessment)).error?.code).toBe("FORBIDDEN");
    const consent = await grantConsent(learnerId);
    expect(consent.status).toBe(403);
    expect((await json(consent)).error?.code).toBe("CONSENT_AUTHORITY_REQUIRED");

    expect(calls.map((c) => c.url)).toEqual([ACCESS_URL]);
    expect((await localLearner(learnerId))?.guardianIds).toEqual(["readback-caregiver-primary-parent"]);
    expect(await consentRows(learnerId)).toHaveLength(0);
  });
});

/**
 * WS6 — the teach gate verifies the EXACT profile revision, not just an
 * approval bit. Pins:
 *
 *   - a stale pin (approval references a superseded canonical revision)
 *     closes the gate with the typed `brain_profile_revision_stale` refusal;
 *   - a guardian-decided recommendation-effect revision does NOT close it
 *     (that change is designed to flow into the next lesson);
 *   - `changes_requested` from the guardian on the governing revision closes
 *     the gate;
 *   - a consent revocation (latest child_data_collection decision granted =
 *     false) closes the gate; a re-grant reopens it;
 *   - a legacy null pin is grandfathered.
 *
 * Same in-memory table-aware stub harness as path-init-gate.test.ts, extended
 * with learner_adaptive_profiles + consents and `.limit()` support.
 */
process.env.NODE_ENV = "test";
process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
process.env.BRAIN_SVC_URL = "http://brain.test.invalid";

import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { brainStates, learners, learningPaths, learnerAdaptiveProfiles, consents } from "@aivo/db";
import { withUnmanagedDiscovery } from "../../../tests/helpers/discovery-release.js";

const originalFetch = globalThis.fetch;
before(() => {
  globalThis.fetch = (async () => {
    throw new Error("ECONNREFUSED (stubbed)");
  }) as typeof fetch;
});
after(() => {
  globalThis.fetch = originalFetch;
});

const LEARNER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const TENANT_ID = "00000000-0000-0000-0000-000000000000";
const REV_1 = "11111111-1111-1111-1111-111111111111";
const REV_2 = "22222222-2222-2222-2222-222222222222";

const INTERNAL_HEADERS = {
  "x-internal-service": "brain-svc",
  "x-service-token": "test-internal-token",
  "content-type": "application/json",
} as const;

function tableName(table: unknown): string {
  const sym = Object.getOwnPropertySymbols(table as object).find((s) =>
    String(s).includes("drizzle:Name"),
  );
  return sym ? ((table as Record<symbol, unknown>)[sym] as string) : "";
}

interface StubData {
  brain: { approvalStatus: string; learningProfileRevisionId: string | null };
  revision: {
    id: string;
    profileVersion: number;
    revisionReason: string;
    guardianReviewStatus: string;
  } | null;
  consents: Array<{ granted: boolean }>;
}

function makeDb(data: StubData) {
  return {
    select() {
      let table = "";
      const rowsFor = (): unknown[] => {
        if (table === tableName(brainStates)) {
          return [{ id: "bs_1", version: 3, ...data.brain }];
        }
        if (table === tableName(learnerAdaptiveProfiles)) {
          return data.revision ? [data.revision] : [];
        }
        if (table === tableName(consents)) {
          return data.consents;
        }
        if (table === tableName(learners)) {
          return [{ tenantId: TENANT_ID }];
        }
        if (table === tableName(learningPaths)) {
          return [];
        }
        return [];
      };
      const chain: any = {
        from(t: unknown) {
          table = tableName(t);
          return chain;
        },
        where() {
          return chain;
        },
        orderBy() {
          // The legacy brain_states gate awaits directly off orderBy; the
          // WS6 checks chain .limit(1) after it. Support both: a thenable
          // that also exposes .limit.
          const rows = rowsFor();
          const p: any = Promise.resolve(rows);
          p.limit = (n: number) => Promise.resolve(rows.slice(0, n));
          return p;
        },
        limit(n: number) {
          return Promise.resolve(rowsFor().slice(0, n));
        },
        then(resolve: (v: unknown) => void) {
          resolve(rowsFor());
        },
      };
      return chain;
    },
    insert() {
      return {
        values(v: any) {
          return { returning: async () => [{ id: "lp_new", ...v }] };
        },
      };
    },
    update() {
      return { set: () => ({ where: () => ({ returning: async () => [{ id: "lp_new" }] }) }) };
    },
    // The discovery release gate reads this learner as unmanaged (no registry row).
    execute: withUnmanagedDiscovery(async () => { throw new Error("unexpected execute in fixture"); }),
  } as any;
}

let registerSessionRoutes: (app: FastifyInstance, db: any) => void;
before(async () => {
  ({ registerSessionRoutes } = await import("../sessions.js"));
});

async function initPath(data: StubData) {
  const app = Fastify({ logger: false });
  registerSessionRoutes(app, makeDb(data));
  await app.ready();
  const res = await app.inject({
    method: "POST",
    url: `/api/learning/path/${LEARNER_ID}/math/init`,
    headers: INTERNAL_HEADERS,
    payload: { functioning_level: "STANDARD" },
  });
  await app.close();
  return res;
}

const CURRENT_OK = {
  id: REV_1,
  profileVersion: 4,
  revisionReason: "baseline",
  guardianReviewStatus: "acknowledged",
};

describe("teach gate — exact-revision verification (WS6)", () => {
  it("approval pinned to the governing revision proceeds", async () => {
    const res = await initPath({
      brain: { approvalStatus: "approved", learningProfileRevisionId: REV_1 },
      revision: CURRENT_OK,
      consents: [{ granted: true }],
    });
    assert.notEqual(res.statusCode, 403, res.body);
  });

  it("a STALE pin (superseded revision) closes the gate with the typed refusal", async () => {
    const res = await initPath({
      brain: { approvalStatus: "approved", learningProfileRevisionId: REV_1 },
      revision: { id: REV_2, profileVersion: 5, revisionReason: "baseline", guardianReviewStatus: "pending" },
      consents: [{ granted: true }],
    });
    assert.equal(res.statusCode, 403, res.body);
    const body = res.json() as any;
    assert.equal(body.code, "brain_profile_revision_stale");
    assert.equal(body.pinnedRevisionId, REV_1);
    assert.equal(body.currentRevisionId, REV_2);
    assert.equal(body.currentProfileVersion, 5);
  });

  it("a guardian-decided recommendation-effect revision does NOT close the gate", async () => {
    const res = await initPath({
      brain: { approvalStatus: "approved", learningProfileRevisionId: REV_1 },
      revision: {
        id: REV_2,
        profileVersion: 5,
        revisionReason: "recommendation_effect",
        guardianReviewStatus: "pending",
      },
      consents: [{ granted: true }],
    });
    assert.notEqual(res.statusCode, 403, res.body);
  });

  it("guardian changes_requested on the governing revision closes the gate", async () => {
    const res = await initPath({
      brain: { approvalStatus: "approved", learningProfileRevisionId: REV_1 },
      revision: { ...CURRENT_OK, guardianReviewStatus: "changes_requested" },
      consents: [{ granted: true }],
    });
    assert.equal(res.statusCode, 403);
    assert.equal((res.json() as any).code, "guardian_changes_requested");
  });

  it("consent revocation closes the gate; a legacy learner with no consent rows proceeds", async () => {
    const revoked = await initPath({
      brain: { approvalStatus: "approved", learningProfileRevisionId: REV_1 },
      revision: CURRENT_OK,
      consents: [{ granted: false }],
    });
    assert.equal(revoked.statusCode, 403);
    assert.equal((revoked.json() as any).code, "consent_withdrawn");

    const legacy = await initPath({
      brain: { approvalStatus: "approved", learningProfileRevisionId: REV_1 },
      revision: CURRENT_OK,
      consents: [],
    });
    assert.notEqual(legacy.statusCode, 403, legacy.body);
  });

  it("a legacy null pin is grandfathered (no canonical pin to compare)", async () => {
    const res = await initPath({
      brain: { approvalStatus: "approved", learningProfileRevisionId: null },
      revision: { id: REV_2, profileVersion: 5, revisionReason: "baseline", guardianReviewStatus: "pending" },
      consents: [{ granted: true }],
    });
    assert.notEqual(res.statusCode, 403, res.body);
  });
});

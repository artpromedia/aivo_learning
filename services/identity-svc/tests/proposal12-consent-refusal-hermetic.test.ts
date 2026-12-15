/**
 * D18 Phase B Step 1 — Proposal 12 (Support View consent refusal, DB-free & hermetic).
 *
 * Runs without `DATABASE_URL` (never skipped) over the real Fastify route
 * `registerSupportConsentRoutes` (`POST /api/impersonation/consent-requests/:id/decision`).
 *
 * Proves:
 *   1. Another user CANNOT answer someone else's consent request (HTTP 404
 *      `consent_request_not_found`, 0 `consent_records` inserts, 0 updates).
 *   2. A former / replaced guardian CANNOT answer a pending consent request
 *      whose subject now has a different current guardian (HTTP 403
 *      `subject_or_current_guardian_required`, 0 inserts/updates).
 *   3. An expired consent request CANNOT be answered (HTTP 409
 *      `consent_request_expired`, 0 inserts/updates).
 *   4. A support impersonation (`imp`) token CANNOT answer a consent request
 *      on the user's behalf (HTTP 401 `authentication_required`).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { initKeys, signJWT } from "@aivo/security";
import { registerSupportConsentRoutes } from "../src/routes/support-consents.js";

const TENANT_ID = "d1800000-0012-4000-8000-000000000001";
const PARENT_A = "d1800000-0012-4000-8000-000000000002";
const PARENT_B = "d1800000-0012-4000-8000-000000000003";
const CHILD_ID = "d1800000-0012-4000-8000-000000000004";
const STAFF_ID = "d1800000-0012-4000-8000-000000000005";
const REQUEST_ID = "d1800000-0012-4000-8000-000000000010";
const CASE_ID = "d1800000-0012-4000-8000-000000000011";
const SESSION_A = "d1800000-0012-4000-8000-000000000020";
const SESSION_B = "d1800000-0012-4000-8000-000000000021";

function inspectSql(query: unknown): { text: string; params: unknown[] } {
  const parts: string[] = [];
  const params: unknown[] = [];
  const walk = (node: unknown) => {
    if (node === null || node === undefined) return;
    if (typeof node === "object") {
      const obj = node as Record<string, unknown>;
      if (Array.isArray(obj.value) && obj.value.every((v) => typeof v === "string")) {
        parts.push(obj.value.join(""));
        return;
      }
      if (Array.isArray(obj.queryChunks)) {
        for (const chunk of obj.queryChunks) walk(chunk);
        return;
      }
      params.push(node);
      return;
    }
    params.push(node);
  };
  walk(query);
  return { text: parts.join(" "), params };
}

function createConsentStubDb(options: {
  consenterUserId: string;
  currentGuardianId: string;
  expiresAtIso: string;
}) {
  let consentInserts = 0;
  let requestUpdates = 0;

  const usersById = new Map<string, Record<string, any>>([
    [PARENT_A, { id: PARENT_A, tenant_id: TENANT_ID, role: "PARENT", name: "Parent Alpha", deactivated_at: null }],
    [PARENT_B, { id: PARENT_B, tenant_id: TENANT_ID, role: "PARENT", name: "Other User", deactivated_at: null }],
  ]);

  const requestRow = {
    id: REQUEST_ID,
    case_id: CASE_ID,
    tenant_id: TENANT_ID,
    subject_user_id: CHILD_ID,
    consenter_user_id: options.consenterUserId,
    consenter_relationship: "guardian",
    requested_by_staff_id: STAFF_ID,
    reason_code: "support_troubleshoot",
    duration_seconds: 1800,
    expires_at: options.expiresAtIso,
    decision: null,
    decided_at: null,
    consent_id: null,
    created_at: "2026-12-14T19:00:00.000Z",
    request_digest: "digest-prop12",
    consent_row_id: null,
    consent_revoked_at: null,
    consent_expires_at: null,
    session_id: null,
    session_started_at: null,
    read_at: "2026-12-14T20:00:00.000Z",
  };

  const db: any = {
    get stats() {
      return { consentInserts, requestUpdates };
    },
    execute: async (query: unknown) => {
      const { text, params } = inspectSql(query);
      const upper = text.toUpperCase();

      // actor() user lookup
      if (upper.includes("SELECT * FROM USERS WHERE ID=")) {
        const userId = String(params[0] ?? "");
        const u = usersById.get(userId);
        return { rows: u ? [u] : [] };
      }
      // assertSupportActorSession()
      if (upper.includes("FROM SESSIONS WHERE ID::TEXT=")) {
        return { rows: [{ "?column?": 1 }] };
      }
      // Decision lock query: WHERE id=$1 AND consenter_user_id=$2 FOR UPDATE
      if (
        upper.includes("SELECT ID FROM SUPPORT_VIEW_CONSENT_REQUESTS") &&
        upper.includes("CONSENTER_USER_ID=")
      ) {
        const reqId = String(params[0] ?? "");
        const callerId = String(params[1] ?? "");
        if (reqId === requestRow.id && callerId === requestRow.consenter_user_id) {
          return { rows: [{ id: requestRow.id }] };
        }
        return { rows: [] };
      }
      // loadConsentRequests()
      if (upper.includes("FROM SUPPORT_VIEW_CONSENT_REQUESTS R")) {
        return { rows: [requestRow] };
      }
      // consenterForSubject()
      if (upper.includes("FROM USERS U LEFT JOIN LEARNERS L")) {
        return {
          rows: [
            {
              id: CHILD_ID,
              role: "LEARNER",
              tenant_id: TENANT_ID,
              name: "Minor Learner",
              learner_row_id: "d1800000-0012-4000-8000-000000000030",
              parent_id: options.currentGuardianId,
              date_of_birth: "2016-05-01",
            },
          ],
        };
      }
      if (upper.includes("INSERT INTO CONSENT_RECORDS")) {
        consentInserts += 1;
        return { rows: [{ id: "d1800000-0012-4000-8000-000000000099", expires_at: "2026-12-14T21:00:00.000Z" }] };
      }
      if (upper.includes("UPDATE SUPPORT_VIEW_CONSENT_REQUESTS")) {
        requestUpdates += 1;
        return { rows: [] };
      }
      return { rows: [] };
    },
    transaction: async (fn: (tx: any) => Promise<any>) => fn(db),
  };

  return db;
}

test("D18 Proposal 12: another user cannot answer someone else's consent request", async () => {
  await initKeys();
  const db = createConsentStubDb({
    consenterUserId: PARENT_A,
    currentGuardianId: PARENT_A,
    expiresAtIso: "2026-12-14T22:00:00.000Z",
  });
  const app = Fastify({ logger: false });
  registerSupportConsentRoutes(app, db);
  await app.ready();

  try {
    const otherUserToken = await signJWT({
      sub: PARENT_B,
      sid: SESSION_B,
      tenantId: TENANT_ID,
      role: "PARENT",
    } as never);

    const res = await app.inject({
      method: "POST",
      url: `/api/impersonation/consent-requests/${REQUEST_ID}/decision`,
      headers: {
        authorization: `Bearer ${otherUserToken}`,
        "content-type": "application/json",
      },
      payload: JSON.stringify({ decision: "grant", affirmed: true }),
    });

    assert.equal(res.statusCode, 404, "another user must be refused without disclosing the request");
    assert.equal(res.json().code, "consent_request_not_found");
    assert.equal(db.stats.consentInserts, 0, "must not write a consent record");
    assert.equal(db.stats.requestUpdates, 0, "must not mutate the consent request");
  } finally {
    await app.close();
  }
});

test("D18 Proposal 12: former guardian cannot answer after subject guardian changed", async () => {
  await initKeys();
  const db = createConsentStubDb({
    consenterUserId: PARENT_A,
    currentGuardianId: PARENT_B,
    expiresAtIso: "2026-12-14T22:00:00.000Z",
  });
  const app = Fastify({ logger: false });
  registerSupportConsentRoutes(app, db);
  await app.ready();

  try {
    const formerGuardianToken = await signJWT({
      sub: PARENT_A,
      sid: SESSION_A,
      tenantId: TENANT_ID,
      role: "PARENT",
    } as never);

    const res = await app.inject({
      method: "POST",
      url: `/api/impersonation/consent-requests/${REQUEST_ID}/decision`,
      headers: {
        authorization: `Bearer ${formerGuardianToken}`,
        "content-type": "application/json",
      },
      payload: JSON.stringify({ decision: "grant", affirmed: true }),
    });

    assert.equal(res.statusCode, 403);
    assert.equal(res.json().code, "subject_or_current_guardian_required");
    assert.equal(db.stats.consentInserts, 0);
    assert.equal(db.stats.requestUpdates, 0);
  } finally {
    await app.close();
  }
});

test("D18 Proposal 12: expired consent request cannot be granted", async () => {
  await initKeys();
  const db = createConsentStubDb({
    consenterUserId: PARENT_A,
    currentGuardianId: PARENT_A,
    expiresAtIso: "2026-12-14T19:30:00.000Z", // before read_at 20:00:00Z
  });
  const app = Fastify({ logger: false });
  registerSupportConsentRoutes(app, db);
  await app.ready();

  try {
    const parentAToken = await signJWT({
      sub: PARENT_A,
      sid: SESSION_A,
      tenantId: TENANT_ID,
      role: "PARENT",
    } as never);

    const res = await app.inject({
      method: "POST",
      url: `/api/impersonation/consent-requests/${REQUEST_ID}/decision`,
      headers: {
        authorization: `Bearer ${parentAToken}`,
        "content-type": "application/json",
      },
      payload: JSON.stringify({ decision: "grant", affirmed: true }),
    });

    assert.equal(res.statusCode, 409);
    assert.equal(res.json().code, "consent_request_expired");
    assert.equal(db.stats.consentInserts, 0);
    assert.equal(db.stats.requestUpdates, 0);
  } finally {
    await app.close();
  }
});

test("D18 Proposal 12: support impersonation (imp) token cannot answer a consent request", async () => {
  await initKeys();
  const db = createConsentStubDb({
    consenterUserId: PARENT_A,
    currentGuardianId: PARENT_A,
    expiresAtIso: "2026-12-14T22:00:00.000Z",
  });
  const app = Fastify({ logger: false });
  registerSupportConsentRoutes(app, db);
  await app.ready();

  try {
    const impToken = await signJWT({
      sub: PARENT_A,
      sid: SESSION_A,
      tenantId: TENANT_ID,
      role: "PARENT",
      imp: { by: STAFF_ID, sessionId: "d1800000-0012-4000-8000-000000000090" },
    } as never);

    const res = await app.inject({
      method: "POST",
      url: `/api/impersonation/consent-requests/${REQUEST_ID}/decision`,
      headers: {
        authorization: `Bearer ${impToken}`,
        "content-type": "application/json",
      },
      payload: JSON.stringify({ decision: "grant", affirmed: true }),
    });

    assert.equal(res.statusCode, 401);
    assert.equal(res.json().error, "authentication_required");
    assert.equal(db.stats.consentInserts, 0);
    assert.equal(db.stats.requestUpdates, 0);
  } finally {
    await app.close();
  }
});

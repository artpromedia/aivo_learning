/**
 * D06 red-team real-service contract + journey probes (docs/backend-redteam-2026-10-29/D06.md).
 *
 * Every request goes over real HTTP to a DEPLOYED or locally booted candidate: no route
 * interception, no fixtures, no mocked envelopes. Each test names the exact environment,
 * actor and context it needs and validates its own starting state; when something is
 * missing the test is SKIPPED with a `blocked` annotation (never passed). A PROPOSED
 * backend route answering 404/405/501 is reported as `blocked: backend absent`, not as a
 * pass. Set E2E_RT_REQUIRE=1 to turn every skip into a hard failure (qualification runs).
 *
 * Run: cd e2e && npm run test:redteam-d06   (env table in D06.md "Automated real-service probes").
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { test, expect, type TestInfo } from "@playwright/test";

const env = (k: string) => {
  const v = process.env[k];
  return v && v.trim() ? v.trim() : undefined;
};
const REQUIRE = process.env.E2E_RT_REQUIRE === "1";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Per-test prerequisite gate: skip (or fail under E2E_RT_REQUIRE=1) naming every missing item. */
function requireEnv(info: TestInfo, keys: string[]): Record<string, string> {
  const missing = keys.filter((k) => !env(k));
  if (missing.length) {
    const reason = `blocked: missing ${missing.join(", ")}`;
    if (REQUIRE) throw new Error(`E2E_RT_REQUIRE=1 — ${reason}`);
    info.annotations.push({ type: "blocked", description: reason });
    test.skip(true, reason);
  }
  return Object.fromEntries(keys.map((k) => [k, env(k)!]));
}

function blocked(info: TestInfo, reason: string): never {
  if (REQUIRE) throw new Error(`E2E_RT_REQUIRE=1 — blocked: ${reason}`);
  info.annotations.push({ type: "blocked", description: reason });
  test.skip(true, `blocked: ${reason}`);
  throw new Error("unreachable");
}

interface Res {
  status: number;
  json: any;
}
async function http(
  method: string,
  url: string,
  opts: { token?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<Res> {
  const res = await fetch(url, {
    method,
    headers: {
      accept: "application/json",
      ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      ...opts.headers,
    },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON */
  }
  return { status: res.status, json };
}

/** A PROPOSED route that is not deployed yet: report blocked, never pass. */
function blockIfAbsent(info: TestInfo, res: Res, route: string) {
  if ([404, 405, 501].includes(res.status) && !res.json?.code) {
    blocked(info, `backend absent — ${route} answered ${res.status} (PROPOSED contract, see CLAUDE-CODE-HANDOFF.md)`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// REAL contracts (implemented on claude/fervent-thompson-90mq4f)
// ─────────────────────────────────────────────────────────────────────────────

test.describe("REAL tutor-svc operator reads (B02/B09)", () => {
  test("certification-state: operator read is typed and non-operator is denied", async ({}, info) => {
    const e = requireEnv(info, ["E2E_RT_TUTOR_SVC_URL", "E2E_RT_OPERATOR_TOKEN", "E2E_RT_LEARNER_TOKEN"]);
    const ok = await http("GET", `${e.E2E_RT_TUTOR_SVC_URL}/api/tutors/certification-state`, { token: e.E2E_RT_OPERATOR_TOKEN });
    expect(ok.status, JSON.stringify(ok.json)).toBe(200);
    expect(["certified_for_agentic", "blocked"]).toContain(ok.json.state);
    expect(typeof ok.json.rolloutFlagOn).toBe("boolean");
    expect(typeof ok.json.gate?.enabled).toBe("boolean");
    expect(Array.isArray(ok.json.lifecycles)).toBe(true);
    // Certified requires an actual sha-bound scorecard; never a green state without one.
    if (ok.json.state === "certified_for_agentic") expect(ok.json.gate.scorecardSha).toMatch(/^[0-9a-f]{7,64}$/);
    const denied = await http("GET", `${e.E2E_RT_TUTOR_SVC_URL}/api/tutors/certification-state`, { token: e.E2E_RT_LEARNER_TOKEN });
    expect(denied.status).toBe(403);
    const anon = await http("GET", `${e.E2E_RT_TUTOR_SVC_URL}/api/tutors/certification-state`);
    expect(anon.status).toBe(401);
  });

  test("coverage-matrix: operator read, learner denied", async ({}, info) => {
    const e = requireEnv(info, ["E2E_RT_TUTOR_SVC_URL", "E2E_RT_OPERATOR_TOKEN", "E2E_RT_LEARNER_TOKEN"]);
    const ok = await http("GET", `${e.E2E_RT_TUTOR_SVC_URL}/api/tutors/coverage-matrix`, { token: e.E2E_RT_OPERATOR_TOKEN });
    expect(ok.status, JSON.stringify(ok.json)).toBe(200);
    expect(ok.json && typeof ok.json).toBe("object");
    const denied = await http("GET", `${e.E2E_RT_TUTOR_SVC_URL}/api/tutors/coverage-matrix`, { token: e.E2E_RT_LEARNER_TOKEN });
    expect(denied.status).toBe(403);
  });
});

test.describe("REAL tutor availability (B04)", () => {
  test("per-learner availability is scope-checked and typed", async ({}, info) => {
    const e = requireEnv(info, ["E2E_RT_TUTOR_SVC_URL", "E2E_RT_LEARNER_TOKEN", "E2E_RT_LEARNER_ID", "E2E_RT_TUTOR_KEY", "E2E_RT_GRADE_BAND", "E2E_RT_OTHER_LEARNER_ID"]);
    expect(e.E2E_RT_LEARNER_ID, "starting state: learner id must be a UUID").toMatch(UUID);
    const q = (learner: string) => `${e.E2E_RT_TUTOR_SVC_URL}/api/tutors/${encodeURIComponent(e.E2E_RT_TUTOR_KEY)}/availability?gradeBand=${encodeURIComponent(e.E2E_RT_GRADE_BAND)}&learnerId=${encodeURIComponent(learner)}`;
    const ok = await http("GET", q(e.E2E_RT_LEARNER_ID), { token: e.E2E_RT_LEARNER_TOKEN });
    expect(ok.status, JSON.stringify(ok.json)).toBe(200);
    for (const k of ["content", "agenticSession", "tools"]) expect(ok.json[k], k).toBeTruthy();
    expect(ok.json.session, "learnerId supplied ⇒ session gate present").toBeTruthy();
    expect(Number.isNaN(Date.parse(ok.json.asOf))).toBe(false);
    const cross = await http("GET", q(e.E2E_RT_OTHER_LEARNER_ID), { token: e.E2E_RT_LEARNER_TOKEN });
    expect([403, 404]).toContain(cross.status);
  });
});

test.describe("REAL served-surface scoring (B05: ebd6ff6e + 30a1355e)", () => {
  test("pinned idempotent submit → replay → conflict → recovery → adult confirmation", async ({}, info) => {
    const e = requireEnv(info, [
      "E2E_RT_ALLOW_WRITES", "E2E_RT_TUTOR_SVC_URL", "E2E_RT_LEARNER_TOKEN", "E2E_RT_LEARNER_ID",
      "E2E_RT_TUTOR_KEY", "E2E_RT_GRADE_BAND", "E2E_RT_SESSION_ID", "E2E_RT_SURFACE_RESPONSE_FILE",
    ]);
    if (e.E2E_RT_ALLOW_WRITES !== "1") blocked(info, "E2E_RT_ALLOW_WRITES must be 1 (writes real receipts for a dedicated fixture learner)");
    const base = e.E2E_RT_TUTOR_SVC_URL;
    // Starting state: a real serve with persisted pins for this learner.
    const beats = await http("POST", `${base}/api/tutor/${encodeURIComponent(e.E2E_RT_TUTOR_KEY)}/surface-beats`, {
      token: e.E2E_RT_LEARNER_TOKEN, body: { learnerId: e.E2E_RT_LEARNER_ID, gradeBand: e.E2E_RT_GRADE_BAND, maxActivities: 3 },
    });
    expect(beats.status, JSON.stringify(beats.json)).toBe(200);
    const pins: Array<{ surfaceId: string; servedSurfaceId: string }> = beats.json?.servedSurfaces ?? [];
    if (!pins.length) blocked(info, "surface-beats returned no servedSurfaces pins (no persisted serve for this learner/tutor)");
    // The exact learner response for a served surface: { surfaceId, scoring: {mode}, response: {...} }.
    const fixture = JSON.parse(readFileSync(e.E2E_RT_SURFACE_RESPONSE_FILE, "utf8")) as { surfaceId: string; scoring: unknown; response: Record<string, unknown> };
    const pin = pins.find((p) => p.surfaceId === fixture.surfaceId);
    if (!pin) blocked(info, `served pins do not include surface ${fixture.surfaceId}`);
    expect(pin.servedSurfaceId).toMatch(UUID);

    const operationId = `d06-${randomUUID()}`;
    const body = {
      operationId, learnerId: e.E2E_RT_LEARNER_ID, sessionId: e.E2E_RT_SESSION_ID, tutorKey: e.E2E_RT_TUTOR_KEY,
      servedSurfaceId: pin.servedSurfaceId, surface: { id: fixture.surfaceId, scoring: fixture.scoring },
      response: { ...fixture.response, surfaceId: fixture.surfaceId },
    };
    const send = (b: unknown) => http("POST", `${base}/api/tutor/surface-submit`, { token: e.E2E_RT_LEARNER_TOKEN, body: b, headers: { "Idempotency-Key": operationId } });
    const first = await send(body);
    expect(first.status, JSON.stringify(first.json)).toBe(200);
    expect(["confirmed", "needs_confirmation"]).toContain(first.json.verdict);
    expect(first.json.servedSurfaceId).toBe(pin.servedSurfaceId);
    expect(first.json.operationId).toBe(operationId);
    if (first.json.verdict === "needs_confirmation") expect(first.json.correct).toBeNull();

    const replay = await send(body);
    expect(replay.status).toBe(200);
    expect(replay.json).toEqual(first.json);
    const conflict = await send({ ...body, response: { ...body.response, d06Changed: true } });
    expect(conflict.status).toBe(409);
    expect(conflict.json?.code).toBe("idempotency_conflict");

    const rec = await http("GET", `${base}/api/tutor/surface-submissions/${encodeURIComponent(operationId)}?learnerId=${encodeURIComponent(e.E2E_RT_LEARNER_ID)}`, { token: e.E2E_RT_LEARNER_TOKEN });
    expect(rec.status).toBe(200);
    expect(rec.json).toMatchObject({ contractVersion: "surface-operation.v1", operationId, status: "confirmed" });
    expect(rec.json.receipt).toEqual(first.json);
    const unknown = await http("GET", `${base}/api/tutor/surface-submissions/d06-${randomUUID()}?learnerId=${encodeURIComponent(e.E2E_RT_LEARNER_ID)}`, { token: e.E2E_RT_LEARNER_TOKEN });
    expect(unknown.status).toBe(404);
    expect(unknown.json?.code).toBe("operation_not_found");

    // Adult confirmation is only meaningful for an uncertain receipt.
    if (first.json.verdict !== "needs_confirmation" || !first.json.receiptId) {
      info.annotations.push({ type: "blocked", description: "confirmation leg not exercised: fixture response was not needs_confirmation" });
      return;
    }
    const confirmPath = `${base}/api/tutor/scoring-receipts/${encodeURIComponent(first.json.receiptId)}/confirmation`;
    const learnerTry = await http("POST", confirmPath, { token: e.E2E_RT_LEARNER_TOKEN, body: { operationId: `d06-${randomUUID()}`, interpretation: { text: "7" } } });
    expect(learnerTry.status).toBe(403);
    expect(learnerTry.json?.code).toBe("reviewer_required");
    const adult = env("E2E_RT_ADULT_TOKEN");
    if (!adult) {
      info.annotations.push({ type: "blocked", description: "adult confirmation leg needs E2E_RT_ADULT_TOKEN (PARENT/TEACHER authorized for the learner)" });
      return;
    }
    const confirmOp = `d06-${randomUUID()}`;
    const confirm = await http("POST", confirmPath, { token: adult, body: { operationId: confirmOp, interpretation: { text: env("E2E_RT_CONFIRM_TEXT") ?? "7" } }, headers: { "Idempotency-Key": confirmOp } });
    expect([200, 201, 422], JSON.stringify(confirm.json)).toContain(confirm.status);
    if (confirm.status === 422) {
      expect(confirm.json?.code).toBe("artifact_unavailable");
      info.annotations.push({ type: "blocked", description: "confirmation refused: original artifact unavailable on this candidate" });
      return;
    }
    expect(confirm.json.originalReceiptId).toBe(first.json.receiptId);
    expect(confirm.json.receiptId).not.toBe(first.json.receiptId);
    const again = await http("POST", confirmPath, { token: adult, body: { operationId: confirmOp, interpretation: { text: env("E2E_RT_CONFIRM_TEXT") ?? "7" } }, headers: { "Idempotency-Key": confirmOp } });
    expect(again.json).toEqual(confirm.json);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// PROPOSED contracts (frontend wired; backend absent until Claude ships them)
// ─────────────────────────────────────────────────────────────────────────────

test.describe("PROPOSED learning-svc representation.v1 (B03)", () => {
  test("offers read is bound to session/step/plan version", async ({}, info) => {
    const e = requireEnv(info, ["E2E_RT_LEARNING_SVC_URL", "E2E_RT_LEARNER_TOKEN", "E2E_RT_LESSON_SESSION_ID", "E2E_RT_LESSON_STEP_ID", "E2E_RT_PLAN_VERSION"]);
    const url = `${e.E2E_RT_LEARNING_SVC_URL}/api/learning/lesson-shell/${encodeURIComponent(e.E2E_RT_LESSON_SESSION_ID)}/representations?stepId=${encodeURIComponent(e.E2E_RT_LESSON_STEP_ID)}&planVersion=${encodeURIComponent(e.E2E_RT_PLAN_VERSION)}`;
    const res = await http("GET", url, { token: e.E2E_RT_LEARNER_TOKEN });
    blockIfAbsent(info, res, "GET /api/learning/lesson-shell/:sessionId/representations");
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(res.json.contractVersion).toBe("representation.v1");
    expect(res.json.stepBinding?.stepId).toBe(e.E2E_RT_LESSON_STEP_ID);
    expect(Array.isArray(res.json.offers)).toBe(true);
    for (const o of res.json.offers) expect(o.kind).not.toBe("simplify_words");
    const anon = await http("GET", url);
    expect(anon.status).toBe(401);
  });
});

test.describe("PROPOSED lesson-engagement-events.v1 (B10)", () => {
  test("batch write is idempotent per Idempotency-Key", async ({}, info) => {
    const e = requireEnv(info, ["E2E_RT_ALLOW_WRITES", "E2E_RT_LEARNING_SVC_URL", "E2E_RT_LEARNER_TOKEN", "E2E_RT_LESSON_SESSION_ID"]);
    if (e.E2E_RT_ALLOW_WRITES !== "1") blocked(info, "E2E_RT_ALLOW_WRITES must be 1");
    const runId = randomUUID();
    const body = { contractVersion: "lesson-engagement-events.v1", runId, events: [{ clientEventId: `${runId}:1`, seq: 1, type: "visibility_hidden", occurredAt: new Date().toISOString() }] };
    const key = `d06-${runId}`;
    const url = `${e.E2E_RT_LEARNING_SVC_URL}/api/learning/lesson-shell/${encodeURIComponent(e.E2E_RT_LESSON_SESSION_ID)}/engagement-events`;
    const first = await http("POST", url, { token: e.E2E_RT_LEARNER_TOKEN, body, headers: { "Idempotency-Key": key } });
    blockIfAbsent(info, first, "POST /api/learning/lesson-shell/:sessionId/engagement-events");
    if (first.status === 409) blocked(info, `starting state: lesson session ${e.E2E_RT_LESSON_SESSION_ID} is ${first.json?.code}`);
    expect(first.status, JSON.stringify(first.json)).toBe(200);
    expect(first.json.results?.[0]?.status).toBe("recorded");
    const replay = await http("POST", url, { token: e.E2E_RT_LEARNER_TOKEN, body, headers: { "Idempotency-Key": key } });
    expect(replay.json).toEqual(first.json);
  });
});

test.describe("PROPOSED engagement-cohort-outcomes.v1 (B10)", () => {
  test("district cohort outcomes are tenant-scoped and typed", async ({}, info) => {
    const e = requireEnv(info, ["E2E_RT_ENGAGEMENT_SVC_URL", "E2E_RT_DISTRICT_ADMIN_TOKEN", "E2E_RT_LEARNER_TOKEN"]);
    const url = `${e.E2E_RT_ENGAGEMENT_SVC_URL}/api/engagement/operator/cohort-outcomes?windowDays=30`;
    const res = await http("GET", url, { token: e.E2E_RT_DISTRICT_ADMIN_TOKEN });
    blockIfAbsent(info, res, "GET /api/engagement/operator/cohort-outcomes");
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(res.json).toMatchObject({ contractVersion: "engagement-cohort-outcomes.v1", windowDays: 30 });
    const denied = await http("GET", url, { token: e.E2E_RT_LEARNER_TOKEN });
    expect(denied.status).toBe(403);
  });
});

test.describe("PROPOSED platform-staff-directory.v1 (B07)", () => {
  test("v1 directory carries server action grants bound to target version", async ({}, info) => {
    const e = requireEnv(info, ["E2E_RT_IDENTITY_SVC_URL", "E2E_RT_PLATFORM_ADMIN_TOKEN"]);
    const res = await http("GET", `${e.E2E_RT_IDENTITY_SVC_URL}/api/admin/staff?contract=v1&size=5`, { token: e.E2E_RT_PLATFORM_ADMIN_TOKEN });
    if (res.status === 200 && res.json?.contractVersion !== "platform-staff-directory.v1") {
      blocked(info, "backend absent — identity-svc ignored contract=v1 (legacy {staff} shape)");
    }
    blockIfAbsent(info, res, "GET /api/admin/staff?contract=v1");
    expect(res.status).toBe(200);
    for (const row of res.json.rows) {
      for (const g of row.actions) expect(g).toMatchObject({ targetId: row.id, targetVersion: row.version });
    }
  });
});

test.describe("PROPOSED content-workflow/v1 (B02/B08)", () => {
  test("pack workflow read exposes server serving + allowed actions", async ({}, info) => {
    const e = requireEnv(info, ["E2E_RT_ADMIN_SVC_URL", "E2E_RT_PLATFORM_ADMIN_TOKEN", "E2E_RT_CONTENT_PACK_ID"]);
    const res = await http("GET", `${e.E2E_RT_ADMIN_SVC_URL}/api/admin/content-cms/packs/${encodeURIComponent(e.E2E_RT_CONTENT_PACK_ID)}/workflow`, { token: e.E2E_RT_PLATFORM_ADMIN_TOKEN });
    blockIfAbsent(info, res, "GET /api/admin/content-cms/packs/:id/workflow");
    expect(res.status, JSON.stringify(res.json)).toBe(200);
    expect(res.json.contract).toBe("content-workflow/v1");
    expect(Array.isArray(res.json.allowedActions)).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Browser journeys through the deployed apps (real BFF + SSR, no interception)
// ─────────────────────────────────────────────────────────────────────────────

test.describe("browser journeys", () => {
  test("web BFF: learner availability allowlisted with injected identity; cross-learner refused", async ({ browser }, info) => {
    const e = requireEnv(info, ["E2E_RT_WEB_URL", "E2E_RT_LEARNER_STORAGE_STATE", "E2E_RT_LEARNER_ID", "E2E_RT_TUTOR_KEY", "E2E_RT_GRADE_BAND", "E2E_RT_OTHER_LEARNER_ID"]);
    const ctx = await browser.newContext({ storageState: e.E2E_RT_LEARNER_STORAGE_STATE, baseURL: e.E2E_RT_WEB_URL });
    try {
      const page = await ctx.newPage();
      // Starting state: the stored session is a live learner-access session.
      const hub = await page.goto("/learner");
      expect(hub?.status() ?? 0, "starting state: /learner must load signed-in").toBeLessThan(400);
      expect(page.url(), "starting state: session must not be redirected to sign-in").not.toMatch(/sign-?in/);
      const p = (l: string) => `/api/bff/tutor/api/tutors/${encodeURIComponent(e.E2E_RT_TUTOR_KEY)}/availability?gradeBand=${encodeURIComponent(e.E2E_RT_GRADE_BAND)}&learnerId=${encodeURIComponent(l)}`;
      const ok = await page.request.get(p(e.E2E_RT_LEARNER_ID));
      expect(ok.status()).toBe(200);
      expect(await ok.json()).toHaveProperty("agenticSession");
      const cross = await page.request.get(p(e.E2E_RT_OTHER_LEARNER_ID));
      expect([403, 404]).toContain(cross.status());
      // Non-allowlisted method on the same path is refused by the BFF itself.
      const wrongMethod = await page.request.post(p(e.E2E_RT_LEARNER_ID), { data: {} });
      expect([403, 404, 405]).toContain(wrongMethod.status());
    } finally {
      await ctx.close();
    }
  });

  test("platform-admin compliance shows the deployed certification state, not a green claim", async ({ browser }, info) => {
    const e = requireEnv(info, ["E2E_RT_PLATFORM_ADMIN_URL", "E2E_RT_OPERATOR_STORAGE_STATE", "E2E_RT_TUTOR_SVC_URL", "E2E_RT_OPERATOR_TOKEN"]);
    const truth = await http("GET", `${e.E2E_RT_TUTOR_SVC_URL}/api/tutors/certification-state`, { token: e.E2E_RT_OPERATOR_TOKEN });
    expect(truth.status, "starting state: certification-state must be readable by the operator").toBe(200);
    const ctx = await browser.newContext({ storageState: e.E2E_RT_OPERATOR_STORAGE_STATE, baseURL: e.E2E_RT_PLATFORM_ADMIN_URL });
    try {
      const page = await ctx.newPage();
      await page.goto("/platform/compliance");
      expect(page.url(), "starting state: operator session must not be redirected to sign-in").not.toMatch(/sign-?in|login/);
      const region = page.getByRole("region", { name: "Deployed-build agentic evidence gate" });
      await expect(region).toBeVisible();
      await expect(region.getByRole("heading", { name: "Deployed-build agentic evidence gate" })).toBeVisible();
      // The rendered server state is the one tutor-svc returns (blocked stays blocked).
      await expect(region).toContainText(String(truth.json.state));
    } finally {
      await ctx.close();
    }
  });
});

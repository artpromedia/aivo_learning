/**
 * GET /api/__test__/lesson-shell/:sessionId/keys — the staging-only answer
 * key fixture (audit A06) through the REAL handler against PGlite.
 *
 * Posture pinned: 404 (indistinguishable from absent) on ANY gate failure —
 * WEB_TEST_MODE off, AIVO_DEPLOY_ENV=production, no token configured, header
 * missing or mismatched — and only with the full triple gate the keyed
 * payload `{ sessionId, steps: { [stepId]: correctAnswerFor(storedStep) } }`
 * over the STORED (keyed) session. Past the gate an unknown session is a
 * 422, so a spec can tell "fixture dark" from "wrong id".
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from "vitest";
import os from "node:os";
import path from "node:path";
import { correctAnswerFor, initShellState } from "@aivo/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../packages/lesson-shell/src/templates/nova.js";

const TOKEN = "fixture-token-akb-test";
const lesson = NOVA_TEMPLATES[0].lesson;

let sessionId: string;
let notAShellSessionId: string;
const savedEnv: Record<string, string | undefined> = {};

async function getKeys(id: string, headers: Record<string, string> = {}) {
  const { GET } = await import("../../app/api/e2e-fixtures/lesson-shell/[sessionId]/keys/route");
  return GET(new Request(`http://localhost/api/e2e-fixtures/lesson-shell/${id}/keys`, { headers }), {
    params: Promise.resolve({ sessionId: id }),
  });
}

/** The full triple gate, lit. */
function lightGate() {
  process.env.WEB_TEST_MODE = "1";
  process.env.AIVO_DEPLOY_ENV = "staging";
  process.env.FIXTURE_AUTH_TOKEN = TOKEN;
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-keys-fixture-test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  const db = await getDb();
  const s = await import("../db/schema");
  const state = initShellState({ now: new Date(), mode: "lesson", masteryStart: 50 });
  const rows = await db
    .insert(s.webLessonShellSessions)
    .values([
      {
        tenantId: DEFAULT_TENANT_ID,
        learnerId: "kf-pip",
        tutorSlug: "nova",
        mode: "lesson",
        status: "in_progress",
        // A REAL authored (keyed) lesson, stored exactly as prepare stores it.
        sessionData: { lesson, state, templateId: NOVA_TEMPLATES[0].id } as unknown as Record<string, unknown>,
      },
      { tenantId: DEFAULT_TENANT_ID, learnerId: "kf-pip", tutorSlug: "nova", mode: "lesson", status: "in_progress", sessionData: {} },
    ])
    .returning();
  sessionId = rows[0].id;
  notAShellSessionId = rows[1].id;
}, 120_000);

beforeEach(() => {
  for (const key of ["WEB_TEST_MODE", "AIVO_DEPLOY_ENV", "FIXTURE_AUTH_TOKEN"]) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("lesson-shell keys fixture: the triple gate", () => {
  it("404s with test mode off, even with the right token", async () => {
    process.env.FIXTURE_AUTH_TOKEN = TOKEN;
    const res = await getKeys(sessionId, { "x-fixture-auth": TOKEN });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });

  it("404s in production whatever else is set", async () => {
    lightGate();
    process.env.AIVO_DEPLOY_ENV = "production";
    expect((await getKeys(sessionId, { "x-fixture-auth": TOKEN })).status).toBe(404);
  });

  it("404s without a configured token, with a missing header, and with a mismatched header", async () => {
    process.env.WEB_TEST_MODE = "1";
    process.env.AIVO_DEPLOY_ENV = "staging";
    expect((await getKeys(sessionId, { "x-fixture-auth": TOKEN })).status).toBe(404);

    lightGate();
    expect((await getKeys(sessionId)).status).toBe(404);
    expect((await getKeys(sessionId, { "x-fixture-auth": `${TOKEN}x` })).status).toBe(404);
    expect((await getKeys(sessionId, { "x-fixture-auth": "" })).status).toBe(404);
  });
});

describe("lesson-shell keys fixture: the keyed payload", () => {
  it("serves correctAnswerFor(storedStep) for every step of the stored session", async () => {
    lightGate();
    const res = await getKeys(sessionId, { "x-fixture-auth": TOKEN });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { sessionId: string; steps: Record<string, Record<string, unknown>> };
    expect(body.sessionId).toBe(sessionId);
    expect(Object.keys(body.steps).sort()).toEqual(lesson.steps.map((st) => st.id).sort());
    for (const step of lesson.steps) {
      expect(body.steps[step.id], step.id).toEqual(correctAnswerFor(step));
    }
    // Spot-check against the authored key, not just the helper.
    const keyedMcq = lesson.steps.find((st) => (st.kind === "mcq" || st.kind === "guided") && !st.scene && (st.choices ?? []).some((c) => c.correct))!;
    expect(body.steps[keyedMcq.id]).toEqual({ choiceIndex: keyedMcq.choices!.findIndex((c) => c.correct) });
  });

  it("422s past the gate for an unknown session or a row that is not a lesson-shell session", async () => {
    lightGate();
    const missing = await getKeys("no-such-session", { "x-fixture-auth": TOKEN });
    expect(missing.status).toBe(422);
    expect(await missing.json()).toEqual({ error: "unprocessable_fixture", detail: "lesson_shell_session_not_found" });
    expect((await getKeys(notAShellSessionId, { "x-fixture-auth": TOKEN })).status).toBe(422);
  });
});

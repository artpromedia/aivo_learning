/**
 * CC-06 review fix (P1) — regression test for the IEP Prior Written Notice
 * caller of the governed brain path. Landed together with the fix in
 * apps/web/src/server/services/iep/service.ts (`tenantId: actor.tenantId,
 * learnerId, purpose: "iep_notice"`).
 *
 * What it proves:
 *   - generatePwn reaches ai-svc (AI_SVC_URL set, fetch stubbed at the boundary)
 *     with the ACTOR's tenant as tenant authorization, the learner id, and the
 *     closed purpose `iep_notice`;
 *   - the persisted notice is the SERVED text, not the deterministic template.
 * Before the fix the tenant-less call failed closed to the template (0 ai-svc
 * calls), which is the regression this guards.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { generatePwn } from "../services/iep/service";
import { BRAIN_GENERATE_SCHEMA_VERSION } from "../brain/aiSvcClient";

const AI_SVC_URL = "http://ai-svc.test:8000";
const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const SERVED_TEXT = "PRIOR WRITTEN NOTICE — body served through the governed path for this test.";

/** Answers ONLY the ai-svc host; records every request body; echoes the request id. */
function aiSvcFetch(bodies: Record<string, unknown>[]) {
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (!u.startsWith(AI_SVC_URL)) throw new Error(`forbidden host contacted: ${u}`);
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    bodies.push(body);
    return new Response(
      JSON.stringify({
        schema_version: BRAIN_GENERATE_SCHEMA_VERSION,
        request_id: body.request_id,
        text: SERVED_TEXT,
        attribution: {
          receipt_id: "77777777-7777-4777-8777-777777777777",
          request_id: body.request_id,
          schema_version: BRAIN_GENERATE_SCHEMA_VERSION,
          prompt_version: "web-brain/v1",
          route: "hosted-fallback",
          model_family: "hosted",
          model_version_hash: null,
          fallback_class: "self_hosted_unconfigured",
          fallback_reason_hash: null,
          attempts: 1,
          cache_hit: false,
          serving_stage: null,
          tenant_authorization: "verified-learner-scope",
        },
        usage: { prompt_tokens: 30, completion_tokens: 60, cost_cents: 1 },
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  });
}

describe("generatePwn — governed brain path caller contract (CC-06)", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb();
    await seed(db);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("sends the actor's tenant, the learner and purpose iep_notice to ai-svc, and persists the SERVED notice", async () => {
    vi.stubEnv("AI_SVC_URL", AI_SVC_URL);
    vi.stubEnv("NODE_ENV", "test");
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal("fetch", aiSvcFetch(bodies));

    const { meetingId } = await generatePwn(db, teacher, "liam");

    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({
      schema_version: BRAIN_GENERATE_SCHEMA_VERSION,
      surface: "web-brain",
      purpose: "iep_notice",
      tenant_id: teacher.tenantId,
      learner_id: "liam",
    });
    const [meeting] = await db.select().from(s.iepMeetings).where(eq(s.iepMeetings.id, meetingId));
    expect(meeting.detail).toBe(SERVED_TEXT);
    expect(meeting.detail).not.toContain("The team proposes to amend the IEP");
  });
});

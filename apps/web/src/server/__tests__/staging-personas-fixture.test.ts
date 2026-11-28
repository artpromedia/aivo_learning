import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { buildStagingPersonasManifest } from "../../../../../scripts/ops/seed-staging-personas.mjs";
import { POST as seedPost } from "@/app/api/e2e-fixtures/personas/seed/route";
import { POST as resetPost } from "@/app/api/e2e-fixtures/personas/reset/route";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";

const TEST_TOKEN = "test-persona-fixture-secret-token";

function makeReq(path: string, body: unknown, token?: string): Request {
  return new Request(`http://localhost:3000${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { "x-fixture-auth": token } : {}),
    },
    body: JSON.stringify(body),
  });
}

describe("D-02 staging persona fixture routes (/api/__test__/personas/{seed,reset})", () => {
  const prevEnv = { ...process.env };

  beforeEach(() => {
    process.env.WEB_TEST_MODE = "1";
    process.env.FIXTURE_AUTH_TOKEN = TEST_TOKEN;
    process.env.AIVO_DEPLOY_ENV = "staging";
  });

  afterEach(() => {
    process.env = { ...prevEnv };
  });

  it("returns 404 when triple-gate fails (missing token, WEB_TEST_MODE off, or production)", async () => {
    const manifest = buildStagingPersonasManifest();

    const noToken = await seedPost(makeReq("/api/e2e-fixtures/personas/seed", manifest));
    expect(noToken.status).toBe(404);

    process.env.WEB_TEST_MODE = "0";
    const modeOff = await seedPost(makeReq("/api/e2e-fixtures/personas/seed", manifest, TEST_TOKEN));
    expect(modeOff.status).toBe(404);

    process.env.WEB_TEST_MODE = "1";
    process.env.AIVO_DEPLOY_ENV = "production";
    const prod = await resetPost(makeReq("/api/e2e-fixtures/personas/reset", manifest, TEST_TOKEN));
    expect(prod.status).toBe(404);
  });

  it("rejects non-UUID learner IDs and non-synthetic payloads with 422", async () => {
    const manifest = buildStagingPersonasManifest();
    const badSynthetic = await seedPost(
      makeReq("/api/e2e-fixtures/personas/seed", { ...manifest, syntheticOnly: false }, TEST_TOKEN),
    );
    expect(badSynthetic.status).toBe(422);

    const badUuidManifest = structuredClone(manifest) as {
      personas: { P5: { learners: Array<{ learnerId: string }> } };
    };
    badUuidManifest.personas.P5.learners[0].learnerId = "persona-p5-child-delete";
    const badUuid = await seedPost(
      makeReq("/api/e2e-fixtures/personas/seed", badUuidManifest, TEST_TOKEN),
    );
    expect(badUuid.status).toBe(422);
    const errJson = (await badUuid.json()) as { errors: string[] };
    expect(errJson.errors.some((e) => e.includes("P5.learners[0].learnerId"))).toBe(true);
  });

  it("idempotently seeds and resets all P1-P5 personas with valid UUIDs", async () => {
    const manifest = buildStagingPersonasManifest();

    const first = await seedPost(makeReq("/api/e2e-fixtures/personas/seed", manifest, TEST_TOKEN));
    expect(first.status).toBe(200);
    const body1 = (await first.json()) as {
      ok: boolean;
      mode: string;
      seeded: { tenants: number; people: number; learners: number; teacherLinks: number; planAssignments: number };
    };
    expect(body1.ok).toBe(true);
    expect(body1.mode).toBe("seed");
    expect(body1.seeded.tenants).toBe(5);
    // P1, P3 and P5 guardians plus the six P2 staff (the district approver signs in for S11).
    expect(body1.seeded.people).toBe(9);
    expect(body1.seeded.learners).toBe(34);
    expect(body1.seeded.teacherLinks).toBe(30);
    expect(body1.seeded.planAssignments).toBe(34);

    const db = await getDb();
    const [p4] = await db
      .select()
      .from(s.learners)
      .where(eq(s.learners.id, manifest.personas.P4.learner.learnerId));
    expect(p4?.functioningLevel).toBe("NON_VERBAL");

    // Second seed is idempotent; reset clears and re-seeds cleanly.
    const second = await seedPost(makeReq("/api/e2e-fixtures/personas/seed", manifest, TEST_TOKEN));
    expect(second.status).toBe(200);

    const resetRes = await resetPost(makeReq("/api/e2e-fixtures/personas/reset", manifest, TEST_TOKEN));
    expect(resetRes.status).toBe(200);
    const resetBody = (await resetRes.json()) as { ok: boolean; mode: string; seeded: { learners: number } };
    expect(resetBody.ok).toBe(true);
    expect(resetBody.mode).toBe("reset");
    expect(resetBody.seeded.learners).toBe(34);
  });
});

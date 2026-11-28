/**
 * S15 staging-only synthetic DSAR operator (`staging-synthetic-dsar.ts`).
 *
 *  - The gate opens only for NODE_ENV staging/test, never with
 *    AIVO_DEPLOY_ENV=production, and only for listed UUID tenants.
 *  - With a real Postgres (DB-gated), the operator fulfils an open erasure
 *    DSAR of a listed tenant marked `syntheticPersona`, and leaves alone a
 *    listed tenant without the mark and a marked tenant that is not listed.
 *  - A partial owner fan-out still refuses the receipt.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  STAGING_SYNTHETIC_OPERATOR_ID,
  advanceSyntheticDsars,
  resolveStagingSyntheticOperator,
} from "../services/staging-synthetic-dsar.js";

const T1 = "a1b00000-0005-4000-8000-000000000001";
const T2 = "a1b00000-0005-4000-8000-000000000002";

describe("resolveStagingSyntheticOperator", () => {
  it("never opens in production", () => {
    expect(resolveStagingSyntheticOperator({ NODE_ENV: "production", AIVO_STAGING_SYNTHETIC_TENANTS: T1 })).toBeNull();
    expect(
      resolveStagingSyntheticOperator({ NODE_ENV: "staging", AIVO_DEPLOY_ENV: "production", AIVO_STAGING_SYNTHETIC_TENANTS: T1 }),
    ).toBeNull();
  });

  it("requires an explicit staging or test NODE_ENV", () => {
    expect(resolveStagingSyntheticOperator({ AIVO_STAGING_SYNTHETIC_TENANTS: T1 })).toBeNull();
    expect(resolveStagingSyntheticOperator({ NODE_ENV: "development", AIVO_STAGING_SYNTHETIC_TENANTS: T1 })).toBeNull();
  });

  it("requires at least one UUID tenant and drops anything else", () => {
    expect(resolveStagingSyntheticOperator({ NODE_ENV: "staging" })).toBeNull();
    expect(resolveStagingSyntheticOperator({ NODE_ENV: "staging", AIVO_STAGING_SYNTHETIC_TENANTS: "*,all,p5" })).toBeNull();
    expect(
      resolveStagingSyntheticOperator({ NODE_ENV: "staging", AIVO_STAGING_SYNTHETIC_TENANTS: ` ${T1}, nope ,${T2},${T1}` }),
    ).toEqual({ tenantIds: [T1, T2] });
  });
});

const DB_URL = process.env.DATABASE_URL;

describe.skipIf(!DB_URL)("advanceSyntheticDsars (Postgres)", () => {
  let db: any;
  let closeDb: (db: any) => Promise<void>;
  let sql: any;

  beforeAll(async () => {
    const dbMod = await import("@aivo/db");
    ({ sql } = await import("drizzle-orm"));
    const { initDsarStoreFromDb } = await import("../services/dsar-store.js");
    db = dbMod.createDb(DB_URL!);
    closeDb = dbMod.closeDb;
    initDsarStoreFromDb(db);
  });
  afterAll(async () => {
    if (db) await closeDb(db);
  });

  /** A family with one processing learner-deletion request and an intake erasure DSAR. */
  async function family(opts: { synthetic: boolean }) {
    const { createDsar } = await import("../services/dsar-store.js");
    const tenantId = randomUUID();
    const parentId = randomUUID();
    const learnerId = randomUUID();
    const settings = opts.synthetic ? { syntheticPersona: true } : {};
    await db.execute(sql`INSERT INTO tenants (id, name, type, settings)
      VALUES (${tenantId}::uuid, ${"S15 family " + tenantId.slice(0, 8)}, 'B2C_FAMILY', ${JSON.stringify(settings)}::jsonb)`);
    const dsar = await createDsar({
      tenantId,
      type: "erasure",
      subjectId: learnerId,
      subjectType: "learner",
      requesterId: parentId,
      requesterRole: "parent",
      onBehalfOfMinor: true,
    });
    const requestId = randomUUID();
    await db.execute(sql`INSERT INTO account_deletion_requests (id, tenant_id, user_id, status, scope)
      VALUES (${requestId}::uuid, ${tenantId}::uuid, ${parentId}::uuid, 'processing', 'learner')`);
    await db.execute(sql`INSERT INTO family_deletion_subjects (request_id, subject_id, subject_type, dsar_id, disposition)
      VALUES (${requestId}::uuid, ${learnerId}::uuid, 'learner', ${dsar.id}::uuid, 'erase')`);
    return { tenantId, dsarId: dsar.id };
  }

  async function statusOf(dsarId: string): Promise<string> {
    const { getDsar } = await import("../services/dsar-store.js");
    return (await getDsar(dsarId))!.status;
  }

  const confirmedErase = async () => ({
    checksum: "a".repeat(64),
    totalErased: 3,
    totalAnonymized: 0,
    failedServices: [],
    missingServices: [],
    retryableServices: [],
    requiredServices: ["identity-svc", "learning-svc"],
    results: [
      { service: "identity-svc", ok: true, counts: {} },
      { service: "learning-svc", ok: true, counts: {} },
    ],
    allConfirmed: true,
  });

  it("fulfils only a listed tenant marked as a synthetic persona", async () => {
    const synthetic = await family({ synthetic: true });
    const unmarked = await family({ synthetic: false });
    const unlisted = await family({ synthetic: true });
    const env = { NODE_ENV: "test", AIVO_STAGING_SYNTHETIC_TENANTS: `${synthetic.tenantId},${unmarked.tenantId}` };

    const steps = await advanceSyntheticDsars(db, confirmedErase as any, env);

    expect(steps).toEqual([{ dsarId: synthetic.dsarId, outcome: "fulfilled" }]);
    expect(await statusOf(synthetic.dsarId)).toBe("fulfilled");
    expect(await statusOf(unmarked.dsarId)).toBe("intake");
    expect(await statusOf(unlisted.dsarId)).toBe("intake");

    const { getDsar, getTimeline } = await import("../services/dsar-store.js");
    const done = await getDsar(synthetic.dsarId);
    expect(done!.assigneeId).toBe(STAGING_SYNTHETIC_OPERATOR_ID);
    expect(done!.evidence.some((e: any) => e.kind === "erasure_receipt" && e.checksum === "a".repeat(64))).toBe(true);
    const events = (await getTimeline(synthetic.dsarId)).map((e: any) => e.eventType ?? e.type);
    expect(events).toEqual(expect.arrayContaining(["identity_verified", "assigned", "approved", "fulfilled"]));
  });

  it("does nothing outside staging even for a marked, listed tenant", async () => {
    const synthetic = await family({ synthetic: true });
    const steps = await advanceSyntheticDsars(db, confirmedErase as any, {
      NODE_ENV: "production",
      AIVO_STAGING_SYNTHETIC_TENANTS: synthetic.tenantId,
    });
    expect(steps).toEqual([]);
    expect(await statusOf(synthetic.dsarId)).toBe("intake");
  });

  it("refuses the receipt when an owner did not confirm", async () => {
    const synthetic = await family({ synthetic: true });
    const partial = async () => ({ ...(await confirmedErase()), allConfirmed: false, missingServices: ["learning-svc"] });
    const steps = await advanceSyntheticDsars(db, partial as any, {
      NODE_ENV: "test",
      AIVO_STAGING_SYNTHETIC_TENANTS: synthetic.tenantId,
    });
    expect(steps).toEqual([
      { dsarId: synthetic.dsarId, outcome: "held", status: 502, reason: expect.stringContaining("partial erasure") },
    ]);
    expect(await statusOf(synthetic.dsarId)).not.toBe("fulfilled");
  });
});

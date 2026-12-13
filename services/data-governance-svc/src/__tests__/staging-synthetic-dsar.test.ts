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
import { eq } from "drizzle-orm";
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
    return { tenantId, dsarId: dsar.id, requestId, parentId, learnerId };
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

  it("family owner erasure queues scratch-pad page and ledger references with artifacts and exports", async () => {
    const fixture = await family({ synthetic: true });
    const { createFamilyOwnerFetch } = await import("../services/family-owner-erasure.js");
    const learnerUserId = randomUUID();
    const stamp = randomUUID();
    await db.insert((await import("@aivo/db")).users).values([
      {
        id: fixture.parentId,
        tenantId: fixture.tenantId,
        role: "PARENT",
        name: "Synthetic family parent",
        email: `family-parent-${stamp}@test.local`,
      },
      {
        id: learnerUserId,
        tenantId: fixture.tenantId,
        role: "LEARNER",
        name: "Synthetic family learner",
        email: `family-learner-${stamp}@test.local`,
      },
    ] as any);
    const dbMod = await import("@aivo/db");
    await db.insert(dbMod.learners).values({
      id: fixture.learnerId,
      tenantId: fixture.tenantId,
      userId: learnerUserId,
      parentId: fixture.parentId,
      name: "Synthetic family learner",
      gradeLevel: "4",
    } as any);
    await db.update(dbMod.dsarRequests)
      .set({ status: "approved", identityVerified: true })
      .where(eq(dbMod.dsarRequests.id, fixture.dsarId));
    await db.update(dbMod.accountDeletionRequests)
      .set({ status: "processing", scope: "learner", billingReceipt: { synthetic: true } })
      .where(eq(dbMod.accountDeletionRequests.id, fixture.requestId));

    const sessionId = randomUUID();
    const pageId = randomUUID();
    const keys = [
      `scratch-pad/${fixture.tenantId}/${fixture.learnerId}/${sessionId}/artifact.json`,
      `scratch-pad/${fixture.tenantId}/${fixture.learnerId}/${sessionId}/preview.svg`,
      `scratch-pad/${fixture.tenantId}/${fixture.learnerId}/${sessionId}/export.json`,
      `scratch-pad/${fixture.tenantId}/${fixture.learnerId}/${sessionId}/page-${pageId}-s1.json`,
      `scratch-pad/${fixture.tenantId}/${fixture.learnerId}/${sessionId}/autosave-${pageId}-s1.json`,
    ];
    const pointRef = (key: string) => ({
      $ref: "scratch-pad-object/1",
      key,
      digest: `sha256:${"a".repeat(64)}`,
      byteSize: 1,
      strokeCount: 1,
      objectCount: 0,
    });
    await db.insert(dbMod.scratchPadSessions).values({
      id: sessionId,
      tenantId: fixture.tenantId,
      learnerId: fixture.learnerId,
      mode: "math_grid",
      template: "blank",
    } as any);
    await db.insert(dbMod.scratchPadArtifacts).values({
      id: randomUUID(),
      sessionId,
      tenantId: fixture.tenantId,
      storageKey: keys[0],
      previewStorageKey: keys[1],
    } as any);
    await db.insert(dbMod.scratchPadExports).values({
      id: randomUUID(),
      sessionId,
      tenantId: fixture.tenantId,
      storageKey: keys[2],
      requestedBy: fixture.parentId,
      requestedByRole: "parent",
    } as any);
    await db.insert(dbMod.scratchPadPages).values({
      id: pageId,
      sessionId,
      tenantId: fixture.tenantId,
      strokesJson: pointRef(keys[3]),
      objectsJson: [],
    } as any);
    await db.insert(dbMod.scratchPadStrokes).values({
      id: randomUUID(),
      sessionId,
      pageId,
      tenantId: fixture.tenantId,
      seq: 1,
      payloadJson: pointRef(keys[4]),
      payloadDigest: "a".repeat(64),
      strokeCount: 1,
    } as any);

    const fetchOwner = createFamilyOwnerFetch(db);
    const result = await fetchOwner(
      { name: "tutor-svc" } as any,
      "/__governance/erase",
      {
        tenantId: fixture.tenantId,
        subjectId: fixture.learnerId,
        subjectType: "learner",
        dsarId: fixture.dsarId,
      } as any,
    );
    expect(result.ok).toBe(true);
    const queued = await db.select().from(dbMod.tutorKPhotoObjectDeletions);
    expect(queued.map((row: any) => row.storageKey)).toEqual(
      expect.arrayContaining(keys),
    );
  });
});

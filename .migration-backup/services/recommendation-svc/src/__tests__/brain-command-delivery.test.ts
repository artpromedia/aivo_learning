/**
 * CC-08 — owner verdicts are surfaced, never swallowed.
 *
 * The drain worker delivers `brain.recommendation_effect.apply` commands to
 * brain-svc's inbox. This suite drives the delivery module with a stubbed
 * `fetch` (the owner's real responses: 200 applied, 422 rejected, 503) and
 * a REAL profile_recommendations_v2 row so the receipt write-back is proven
 * on Postgres:
 *   - 200 → receipt `details.brainEffect` flips pending → applied (with the
 *     owner's appliedStateSeq / commandId), row acknowledged;
 *   - 422 (closed reasonCode) → receipt flips to `refused` with the reason,
 *     the row is NOT retryable (dead-letter), an error is logged;
 *   - 503 → retryable, receipt untouched (still pending);
 *   - BRAIN_SVC_URL unset → retryable `brain_svc_url_unconfigured`.
 * Requires DATABASE_URL (skipped otherwise); the fetch stub never leaves
 * the process.
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  createDb,
  learners,
  profileRecommendationsV2,
  tenants,
  users,
  type Database,
} from "@aivo/db";
import {
  deliverBrainCommandRow,
  parseOwnerRejection,
  recommendationIdOf,
  type BrainCommandRow,
} from "../services/brain-command-delivery.js";

const DATABASE_URL = process.env.DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;

function row(recommendationId: string, tenantId: string): BrainCommandRow {
  return {
    eventType: "owner.command",
    audience: "brain-svc",
    targetPath: "/api/brain/inbox/commands",
    tenantId,
    correlationId: null,
    causationId: recommendationId,
    idempotencyKey: `brain-cmd:recommendation-effect:${recommendationId}`,
    payload: {
      commandType: "brain.recommendation_effect.apply",
      idempotencyKey: `brain-cmd:recommendation-effect:${recommendationId}`,
      tenantId,
      learnerId: randomUUID(),
      sourceService: "recommendation-svc",
      observedAt: new Date().toISOString(),
      payload: {
        recommendationId,
        recommendationType: "accommodation_add",
        effects: [{ kind: "list_add", field: "activeAccommodations", token: "read_aloud" }],
      },
    },
  };
}

function stubFetch(status: number, body: unknown) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      });
    }),
  );
  return calls;
}

describe("parseOwnerRejection / recommendationIdOf (pure)", () => {
  it("reads the closed reasonCode out of the owner's ApiErrorEnvelope", () => {
    const excerpt = JSON.stringify({
      detail: {
        code: "validation-failed",
        message: "brain command rejected: INVALID_PAYLOAD",
        details: { reasonCode: "INVALID_PAYLOAD", detail: "effects[] required", commandId: "c-1" },
      },
    });
    expect(parseOwnerRejection(excerpt)).toEqual({
      reasonCode: "INVALID_PAYLOAD",
      detail: "effects[] required",
      commandId: "c-1",
    });
    expect(parseOwnerRejection("not json")).toEqual({ reasonCode: null, detail: null, commandId: null });
    expect(parseOwnerRejection(undefined)).toEqual({ reasonCode: null, detail: null, commandId: null });
  });

  it("extracts the recommendation id from the command envelope", () => {
    const id = randomUUID();
    expect(recommendationIdOf(row(id, randomUUID()))).toBe(id);
    expect(recommendationIdOf({ ...row(id, randomUUID()), payload: {} })).toBeNull();
  });
});

describeDb("deliverBrainCommandRow (Postgres receipt write-back)", () => {
  let db: Database;
  let tenantId: string;
  let parentId: string;
  let learnerId: string;
  const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const created: string[] = [];

  beforeAll(async () => {
    process.env.INTERNAL_SERVICE_TOKEN ??= "test-internal-token";
    db = createDb(DATABASE_URL!);
    tenantId = randomUUID();
    parentId = randomUUID();
    learnerId = randomUUID();
    await db.insert(tenants).values({ id: tenantId, name: "delivery-test", type: "B2C_FAMILY" });
    await db.insert(users).values({
      id: parentId,
      tenantId,
      name: "Delivery Parent",
      role: "PARENT",
      email: `delivery-${tenantId}@test.local`,
    });
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: parentId,
      parentId,
      name: "Delivery Learner",
      gradeLevel: "4",
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    log.error.mockClear();
    log.warn.mockClear();
  });

  afterAll(async () => {
    for (const id of created) {
      await db.delete(profileRecommendationsV2).where(eq(profileRecommendationsV2.id, id));
    }
    await db.delete(learners).where(eq(learners.id, learnerId));
    await db.delete(users).where(eq(users.id, parentId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
  });

  async function appliedRecommendation(): Promise<string> {
    const id = randomUUID();
    created.push(id);
    await db.insert(profileRecommendationsV2).values({
      id,
      learnerId,
      tenantId,
      type: "accommodation_add",
      title: "t",
      parentSummary: "s",
      confidence: 0.8,
      status: "APPLIED",
      appliedReceipt: {
        rowsTouched: ["brain_state_commands"],
        outboxEventIds: [],
        appliedBy: parentId,
        appliedRole: "parent",
        details: {
          brainEffect: { status: "pending", commandKey: `brain-cmd:recommendation-effect:${id}` },
        },
      },
    });
    return id;
  }

  async function brainEffectOf(id: string) {
    const [r] = await db
      .select({ appliedReceipt: profileRecommendationsV2.appliedReceipt })
      .from(profileRecommendationsV2)
      .where(eq(profileRecommendationsV2.id, id));
    return ((r!.appliedReceipt as { details: { brainEffect: Record<string, unknown> } }).details)
      .brainEffect;
  }

  it("200 applied → receipt flips to applied with the owner's verdict; row acknowledged", async () => {
    const id = await appliedRecommendation();
    const calls = stubFetch(200, { status: "applied", commandId: "cmd-1", appliedStateSeq: 7 });
    const result = await deliverBrainCommandRow(row(id, tenantId), {
      db,
      log,
      baseUrl: "http://brain.test.invalid",
    });
    expect(result).toEqual({ ok: true });
    expect(calls.length).toBe(1);
    expect(calls[0]!.url).toBe("http://brain.test.invalid/api/brain/inbox/commands");
    expect(await brainEffectOf(id)).toMatchObject({
      status: "applied",
      ownerStatus: "applied",
      appliedStateSeq: 7,
      commandId: "cmd-1",
      commandKey: `brain-cmd:recommendation-effect:${id}`,
    });
    expect(log.error).not.toHaveBeenCalled();
  });

  it("422 rejected → receipt flips to refused with the closed reason, row dead-letters (not retryable), error logged", async () => {
    const id = await appliedRecommendation();
    stubFetch(422, {
      detail: {
        code: "validation-failed",
        message: "brain command rejected: INVALID_PAYLOAD",
        details: {
          reasonCode: "INVALID_PAYLOAD",
          detail: "mastery_nudge.math exceeds the bounded nudge",
          commandId: "cmd-2",
        },
      },
    });
    const result = await deliverBrainCommandRow(row(id, tenantId), {
      db,
      log,
      baseUrl: "http://brain.test.invalid",
    });
    expect(result).toEqual({
      ok: false,
      error: "owner_rejected:INVALID_PAYLOAD",
      retryable: false,
    });
    expect(await brainEffectOf(id)).toMatchObject({
      status: "refused",
      ownerStatus: "rejected",
      reasonCode: "INVALID_PAYLOAD",
      detail: "mastery_nudge.math exceeds the bounded nudge",
      commandId: "cmd-2",
    });
    expect(log.error).toHaveBeenCalledTimes(1);
    expect((log.error.mock.calls[0]![0] as { event: string }).event).toBe(
      "brain_effect.refused_by_owner",
    );
  });

  it("503 → retryable and the receipt stays pending", async () => {
    const id = await appliedRecommendation();
    stubFetch(503, { error: "unavailable" });
    const result = await deliverBrainCommandRow(row(id, tenantId), {
      db,
      log,
      baseUrl: "http://brain.test.invalid",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.retryable).toBe(true);
    expect(await brainEffectOf(id)).toMatchObject({ status: "pending" });
  });

  it("BRAIN_SVC_URL unset → retryable, nothing called, receipt untouched", async () => {
    const id = await appliedRecommendation();
    const calls = stubFetch(200, {});
    const result = await deliverBrainCommandRow(row(id, tenantId), { db, log, baseUrl: undefined });
    expect(result).toEqual({ ok: false, error: "brain_svc_url_unconfigured", retryable: true });
    expect(calls.length).toBe(0);
    expect(await brainEffectOf(id)).toMatchObject({ status: "pending" });
  });
});

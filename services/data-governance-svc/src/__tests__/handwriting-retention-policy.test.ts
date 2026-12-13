import Fastify from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerRetentionPolicyRoutes } from "../routes/retention/index.js";
import {
  clearCatalogStoreForTest,
  DATA_CATALOG,
  InMemoryRetentionPolicyStore,
  PostgresRetentionPolicyStore,
  setRetentionPolicy,
} from "../services/catalog-store.js";

const handwritingClasses = ["handwriting_turned_in_work", "homework_ink"] as const;

describe("handwriting retention owner maximum", () => {
  beforeEach(() => clearCatalogStoreForTest());
  afterEach(() => clearCatalogStoreForTest());

  it("registers both restricted, erasable 365-day data classes", () => {
    expect(DATA_CATALOG).toContainEqual({
      dataClass: "handwriting_turned_in_work",
      owningService: "learning-svc",
      sensitivity: "restricted",
      description: "Turned-in scratch-pad handwriting (points, artifacts, previews, exports).",
      defaultRetentionDays: 365,
      erasable: true,
    });
    expect(DATA_CATALOG).toContainEqual({
      dataClass: "homework_ink",
      owningService: "tutor-svc",
      sensitivity: "restricted",
      description: "Homework handwriting ink (homework-ink/1 strokes).",
      defaultRetentionDays: 365,
      erasable: true,
    });
  });

  it.each(handwritingClasses)("rejects a null or over-365-day %s policy in the store", async (dataClass) => {
    for (const retentionDays of [null, 366]) {
      await expect(
        setRetentionPolicy({ dataClass, retentionDays, disposition: "purge" }),
      ).rejects.toThrow("retention_exceeds_owner_maximum");
      expect(() => new InMemoryRetentionPolicyStore().upsert({ dataClass, retentionDays, disposition: "purge" }))
        .toThrow("retention_exceeds_owner_maximum");
      await expect(
        new PostgresRetentionPolicyStore({ insert: vi.fn() }).upsert({
          dataClass,
          retentionDays,
          disposition: "purge",
        }),
      ).rejects.toThrow("retention_exceeds_owner_maximum");
    }
  });

  it("accepts 90 days for either handwriting class", async () => {
    for (const dataClass of handwritingClasses) {
      const policy = await setRetentionPolicy({ dataClass, retentionDays: 90, disposition: "purge" });
      expect(policy).toMatchObject({ dataClass, retentionDays: 90 });
    }
  });

  it.each(handwritingClasses)("returns HTTP 400 for invalid %s policies", async (dataClass) => {
    const app = Fastify({ logger: false });
    app.addHook("preHandler", async (request) => {
      (request as any).enterpriseContext = { actorId: "admin", actorRole: "platform_admin" };
    });
    registerRetentionPolicyRoutes(app);
    try {
      for (const retentionDays of [null, 366]) {
        const response = await app.inject({
          method: "PUT",
          url: `/retention/policies/${dataClass}`,
          payload: { retentionDays },
        });
        expect(response.statusCode).toBe(400);
        expect(response.json()).toEqual({ error: "retention_exceeds_owner_maximum" });
      }
    } finally {
      await app.close();
    }
  });
});

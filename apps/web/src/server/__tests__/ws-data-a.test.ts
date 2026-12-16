/**
 * WS-DATA-A — data hygiene / tenancy / read-scope / sponsor login.
 *
 * F-05  seed is gated: production/staging NEVER seed demo data (no override).
 * F-50  public blog listing is scoped to the content tenant → no demo leakage.
 * F-15  assertCanReadLearner enforces relationship scoping (teacher caseload,
 *       therapist caseload, learner-self, guardian) — not just tenancy.
 * F-19  sponsor-org identity roles map to an admin web session.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { createTestDb, shouldSeedDemo, type Db } from "../db/client";
import { seed } from "../db/seed";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { assertCanReadLearner, readableLearnerIds } from "../core/scope";
import { createPost, listPublishedPosts, getPublishedPost } from "../services/blog/service";
import { mapIdentityRole } from "@/lib/auth/identity";

// ─────────────────────────── F-05: seed gating ───────────────────────────
describe("F-05 shouldSeedDemo — production/staging must never seed demo data", () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it("does NOT seed in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(shouldSeedDemo()).toBe(false);
  });

  it("does NOT seed in staging", () => {
    vi.stubEnv("NODE_ENV", "staging");
    expect(shouldSeedDemo()).toBe(false);
  });

  it("the retired AIVO_SEED_DEMO flag has NO effect in production or staging", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AIVO_SEED_DEMO", "1");
    expect(shouldSeedDemo()).toBe(false);
    vi.stubEnv("NODE_ENV", "staging");
    vi.stubEnv("AIVO_SEED_DEMO", "true");
    expect(shouldSeedDemo()).toBe(false);
  });

  it("seeds in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(shouldSeedDemo()).toBe(true);
  });
});

// ─────────────────── F-50: public blog listing scope ───────────────────
describe("F-50 public blog listing is content-tenant scoped", () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it("a fresh (unseeded) DB shows no posts publicly", async () => {
    const fresh = await createTestDb(); // NOT seeded
    expect(await listPublishedPosts(fresh)).toHaveLength(0);
  });

  it("does not leak published posts from another (non-content) tenant", async () => {
    const db = await createTestDb();
    // A published post authored under a DIFFERENT tenant (e.g. a district's
    // internal post) must never appear on the public marketing surface.
    const districtAdmin: Actor = { id: "d-admin", role: "district_admin", tenantId: "tenant-district-x" };
    const leak = await createPost(db, districtAdmin, { title: "District internal notice", status: "published" });
    expect(leak.status).toBe("published");

    // Default content tenant is DEFAULT_TENANT_ID; the district post is elsewhere.
    const slugs = (await listPublishedPosts(db)).map((p) => p.slug);
    expect(slugs).not.toContain("district-internal-notice");
    expect(await getPublishedPost(db, "district-internal-notice")).toBeNull();
  });

  it("serves posts from the configured content tenant", async () => {
    vi.stubEnv("AIVO_CONTENT_TENANT_ID", "tenant-content");
    const db = await createTestDb();
    const contentAdmin: Actor = { id: "c-admin", role: "platform_admin", tenantId: "tenant-content" };
    await createPost(db, contentAdmin, { title: "Public marketing post", status: "published" });
    const slugs = (await listPublishedPosts(db)).map((p) => p.slug);
    expect(slugs).toContain("public-marketing-post");
    expect((await getPublishedPost(db, "public-marketing-post"))?.title).toBe("Public marketing post");
  });
});

// ─────────────── F-15: assertCanReadLearner relationship scope ───────────────
describe("F-15 assertCanReadLearner enforces relationship scope", () => {
  let db: Db;
  beforeAll(async () => { db = await createTestDb(); await seed(db); });

  // seed relationships:
  //  guardians "sarah"/"grandma-lee" guard every learner
  //  teacher ppl-alvarez → liam/maya/ava/zoe (ACCEPTED); noah/eli unassigned
  //  therapist ppl-reyes/ppl-obi → liam only (iep-liam service lines)

  it("guardian (parent/caregiver) reads only guarded learners", async () => {
    const parent: Actor = { id: "sarah", role: "parent", tenantId: T };
    const stranger: Actor = { id: "nobody", role: "parent", tenantId: T };
    expect(await assertCanReadLearner(db, parent, "liam")).toBe(true);
    expect(await assertCanReadLearner(db, stranger, "liam")).toBe(false);
  });

  it("learner reads only their own record", async () => {
    const liam: Actor = { id: "liam", role: "learner", tenantId: T };
    expect(await assertCanReadLearner(db, liam, "liam")).toBe(true);
    expect(await assertCanReadLearner(db, liam, "zoe")).toBe(false);
  });

  it("teacher reads only ACCEPTED-caseload learners, not the whole tenant", async () => {
    const alvarez: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
    expect(await assertCanReadLearner(db, alvarez, "liam")).toBe(true);
    expect(await assertCanReadLearner(db, alvarez, "zoe")).toBe(true);
    // eli/noah are NOT on her caseload — previously leaked via tenant-only scope.
    expect(await assertCanReadLearner(db, alvarez, "eli")).toBe(false);
    expect(await assertCanReadLearner(db, alvarez, "noah")).toBe(false);
    // A teacher with no links reads no one.
    const other: Actor = { id: "ppl-nobody", role: "teacher", tenantId: T };
    expect(await assertCanReadLearner(db, other, "liam")).toBe(false);
  });

  it("therapist reads only their assigned (IEP-service) caseload", async () => {
    const reyes: Actor = { id: "ppl-reyes", role: "therapist", tenantId: T };
    expect(await assertCanReadLearner(db, reyes, "liam")).toBe(true);
    // reyes has no service line for zoe → denied (cross-relationship read).
    expect(await assertCanReadLearner(db, reyes, "zoe")).toBe(false);
    const unassigned: Actor = { id: "ppl-nosuch", role: "therapist", tenantId: T };
    expect(await assertCanReadLearner(db, unassigned, "liam")).toBe(false);
  });

  it("admins remain tenant-scoped (whole-tenant read)", async () => {
    const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
    expect(await assertCanReadLearner(db, admin, "liam")).toBe(true);
    expect(await assertCanReadLearner(db, admin, "noah")).toBe(true);
  });

  it("never crosses tenants", async () => {
    const alvarez: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: "tenant-other" };
    expect(await assertCanReadLearner(db, alvarez, "liam")).toBe(false);
  });

  it("Choice 7 (7.1): case_manager and counselor read only their assigned caseload; community_facilitator stays refused", async () => {
    for (const role of ["case_manager", "counselor"] as const) {
      // Assigned via existing iep_services.provider_id (ppl-reyes → liam only)
      const assigned: Actor = { id: "ppl-reyes", role, tenantId: T };
      expect(await assertCanReadLearner(db, assigned, "liam")).toBe(true);
      expect(await assertCanReadLearner(db, assigned, "zoe")).toBe(false);
      const ids = await readableLearnerIds(db, assigned);
      expect(ids).toEqual(new Set(["liam"]));

      // Unassigned actor in the same tenant is refused
      const unassigned: Actor = { id: "ppl-unassigned", role, tenantId: T };
      expect(await assertCanReadLearner(db, unassigned, "liam")).toBe(false);
      expect(await readableLearnerIds(db, unassigned)).toEqual(new Set());

      // Cross-tenant is refused even with the same providerId
      const otherTenant: Actor = { id: "ppl-reyes", role, tenantId: "tenant-other" };
      expect(await assertCanReadLearner(db, otherTenant, "liam")).toBe(false);
      expect(await readableLearnerIds(db, otherTenant)).toEqual(new Set());
    }

    // community_facilitator stays refused
    const facilitator: Actor = { id: "ppl-reyes", role: "community_facilitator", tenantId: T };
    expect(await assertCanReadLearner(db, facilitator, "liam")).toBe(false);
    expect(await readableLearnerIds(db, facilitator)).toEqual(new Set());
  });
});

// ─────────────────── F-19 / B2.1: sponsor-admin login mapping ───────────────────
describe("F-19 / B2.1 sponsor-org identity roles map to sponsor_admin web role", () => {
  it("maps NONPROFIT_ADMIN / FOUNDATION_ADMIN to sponsor_admin", () => {
    expect(mapIdentityRole("NONPROFIT_ADMIN")).toBe("sponsor_admin");
    expect(mapIdentityRole("FOUNDATION_ADMIN")).toBe("sponsor_admin");
  });
});

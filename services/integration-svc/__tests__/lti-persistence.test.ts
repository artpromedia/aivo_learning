/**
 * Sprint 1 (production readiness) — LTI 1.3 runtime persistence.
 *
 * Exercises persistLaunch + upsertAgsLineitem against a real Postgres
 * (migration 0045 tables). Skips when DATABASE_URL is not set, matching the
 * opt-in DB-test pattern used across the fleet so CI without a database stays
 * green.
 *
 * Covers:
 *   1. a launch upserts deployment → context → resource link
 *   2. a repeat launch reuses the same rows (idempotent — no duplicates)
 *   3. an unregistered platform is rejected
 *   4. an AGS line item is recorded/refreshed under its resource link
 *   5. OIDC login secrets are single-use with TTL (nonce replay protection)
 *   6. launches populate the NRPS context roster (lti_context_memberships)
 */
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { and, eq } from "drizzle-orm";

import { dbSuiteSkip } from "../src/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

describe.skipIf(SKIP)("LTI 1.3 runtime persistence", () => {
  let db: any;
  let mod: typeof import("../src/lti/persistence.js");
  let schema: any;
  const issuer = `https://platform.test/${Date.now()}`;
  const clientId = "client-abc";
  let platformId: string;

  beforeAll(async () => {
    const { createDb } = await import("@aivo/db");
    schema = await import("@aivo/db");
    mod = await import("../src/lti/persistence.js");
    db = createDb(process.env.DATABASE_URL!);
    const [platform] = await db
      .insert(schema.ltiPlatforms)
      .values({
        tenantId: "00000000-0000-0000-0000-0000000000aa",
        issuer,
        clientId,
        jwksUrl: `${issuer}/jwks`,
        authTokenUrl: `${issuer}/token`,
        authLoginUrl: `${issuer}/login`,
        label: "test platform",
      })
      .returning({ id: schema.ltiPlatforms.id });
    platformId = platform.id;
  });

  afterAll(async () => {
    if (!db) return;
    // Cascades clean deployments/contexts/links/lineitems.
    await db.delete(schema.ltiPlatforms).where(eq(schema.ltiPlatforms.id, platformId));
    try {
      await db.$client?.end?.({ timeout: 2 });
    } catch {
      /* ignore */
    }
  });

  it("persists deployment → context → resource link and is idempotent", async () => {
    const input = {
      issuer,
      clientId,
      deploymentId: "dep-1",
      context: { id: "ctx-1", label: "Period 3", title: "Algebra I" },
      resourceLink: { id: "rl-1", title: "Unit 2 Quiz" },
      targetLinkUri: "/learn/algebra",
    };

    const first = await mod.persistLaunch(db, input);
    expect(first.platformId).toBe(platformId);
    expect(first.contextRowId).toBeTruthy();
    expect(first.resourceLinkRowId).toBeTruthy();

    const second = await mod.persistLaunch(db, input);
    expect(second.deploymentRowId).toBe(first.deploymentRowId);
    expect(second.contextRowId).toBe(first.contextRowId);
    expect(second.resourceLinkRowId).toBe(first.resourceLinkRowId);

    const deployments = await db
      .select()
      .from(schema.ltiDeployments)
      .where(eq(schema.ltiDeployments.platformId, platformId));
    expect(deployments).toHaveLength(1);

    const links = await db
      .select()
      .from(schema.ltiResourceLinks)
      .where(eq(schema.ltiResourceLinks.id, first.resourceLinkRowId));
    expect(links).toHaveLength(1);
    expect(links[0].targetLinkUri).toBe("/learn/algebra");
  });

  it("rejects an unregistered platform", async () => {
    await expect(
      mod.persistLaunch(db, {
        issuer: "https://unknown.test/x",
        clientId: "nope",
        deploymentId: "dep-x",
      }),
    ).rejects.toBeInstanceOf(mod.UnregisteredPlatformError);
  });

  it("issues and consumes single-use OIDC nonces with TTL semantics", async () => {
    const value = `nonce-${Date.now()}`;
    await mod.issueOidcSecret(db, { kind: "nonce", value, issuer, ttlMs: 60_000 });

    const first = await mod.consumeOidcSecret(db, "nonce", value);
    expect(first.status).toBe("ok");
    expect(first.issuer).toBe(issuer);

    const replayed = await mod.consumeOidcSecret(db, "nonce", value);
    expect(replayed.status).toBe("replayed");

    const unknown = await mod.consumeOidcSecret(db, "nonce", "never-issued");
    expect(unknown.status).toBe("unknown");

    const staleValue = `stale-${Date.now()}`;
    await mod.issueOidcSecret(db, { kind: "nonce", value: staleValue, issuer, ttlMs: -1_000 });
    const expired = await mod.consumeOidcSecret(db, "nonce", staleValue);
    expect(expired.status).toBe("expired");
  });

  it("upserts the launching user into the context roster (NRPS source)", async () => {
    const { contextRowId, tenantId } = await mod.persistLaunch(db, {
      issuer,
      clientId,
      deploymentId: "dep-1",
      context: { id: "ctx-1" },
      resourceLink: { id: "rl-1" },
      user: {
        sub: "platform-user-9",
        email: "t@example.edu",
        name: "Terry Teacher",
        roles: ["http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor"],
        aivoRole: "TEACHER",
      },
    });
    expect(tenantId).toBe("00000000-0000-0000-0000-0000000000aa");
    expect(contextRowId).toBeTruthy();

    const context = await mod.getContextWithPlatform(db, contextRowId!);
    expect(context).toBeTruthy();
    expect(context!.platformId).toBe(platformId);
    expect(context!.ltiContextId).toBe("ctx-1");

    const members = await mod.listContextMemberships(db, contextRowId!);
    const member = members.find((m) => m.ltiUserId === "platform-user-9");
    expect(member).toBeTruthy();
    expect(member!.email).toBe("t@example.edu");
    expect(member!.aivoRole).toBe("TEACHER");
    expect(member!.roles).toContain(
      "http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor",
    );

    // Second launch by the same user refreshes rather than duplicates.
    await mod.persistLaunch(db, {
      issuer,
      clientId,
      deploymentId: "dep-1",
      context: { id: "ctx-1" },
      user: { sub: "platform-user-9", name: "Terry T." },
    });
    const refreshed = await mod.listContextMemberships(db, contextRowId!);
    expect(refreshed.filter((m) => m.ltiUserId === "platform-user-9")).toHaveLength(1);
  });

  it("records and refreshes an AGS line item under its resource link", async () => {
    const { resourceLinkRowId } = await mod.persistLaunch(db, {
      issuer,
      clientId,
      deploymentId: "dep-1",
      context: { id: "ctx-1" },
      resourceLink: { id: "rl-1" },
    });
    const lineitemUrl = "https://platform.test/lineitems/42";

    const id1 = await mod.upsertAgsLineitem(db, {
      resourceLinkRowId: resourceLinkRowId!,
      lineitemUrl,
      scoreMaximum: 100,
      label: "Quiz",
    });
    const id2 = await mod.upsertAgsLineitem(db, {
      resourceLinkRowId: resourceLinkRowId!,
      lineitemUrl,
      scoreMaximum: 50,
    });
    expect(id2).toBe(id1); // de-duped on (resource_link_id, lineitem_url)

    const rows = await db
      .select()
      .from(schema.ltiAgsLineitems)
      .where(and(eq(schema.ltiAgsLineitems.id, id1)));
    expect(rows).toHaveLength(1);
    expect(rows[0].scoreMaximum).toBe(50); // refreshed
  });
});

describe.skipIf(SKIP)("LTI platform registration (Sprint 6C)", () => {
  let db: any;
  let mod: typeof import("../src/lti/persistence.js");
  let schema: any;
  const tenantId = "00000000-0000-0000-0000-0000000000bb";
  const issuer = `https://reg.test/${Date.now()}`;
  const clientId = "reg-client";

  beforeAll(async () => {
    const { createDb } = await import("@aivo/db");
    schema = await import("@aivo/db");
    mod = await import("../src/lti/persistence.js");
    db = createDb(process.env.DATABASE_URL!);
  });

  afterAll(async () => {
    if (!db) return;
    await db
      .delete(schema.ltiPlatforms)
      .where(
        and(eq(schema.ltiPlatforms.issuer, issuer), eq(schema.ltiPlatforms.clientId, clientId)),
      );
    try {
      await db.$client?.end?.({ timeout: 2 });
    } catch {
      /* ignore */
    }
  });

  it("registers a platform + deployments, is idempotent, and lists by tenant", async () => {
    const input = {
      tenantId,
      issuer,
      clientId,
      jwksUrl: `${issuer}/jwks`,
      authTokenUrl: `${issuer}/token`,
      authLoginUrl: `${issuer}/login`,
      label: "Canvas Prod",
      deployments: [{ deploymentId: "d-1", label: "Main" }],
    };

    const first = await mod.registerPlatform(db, input);
    expect(first.platformId).toBeTruthy();
    expect(first.deploymentIds).toHaveLength(1);

    // Re-registering the same (issuer, clientId) reuses rows (no duplicates).
    const second = await mod.registerPlatform(db, { ...input, label: "Canvas Prod v2" });
    expect(second.platformId).toBe(first.platformId);
    expect(second.deploymentIds[0]).toBe(first.deploymentIds[0]);

    const platforms = await mod.listPlatforms(db, tenantId);
    const found = platforms.find((p) => p.issuer === issuer && p.clientId === clientId);
    expect(found).toBeTruthy();
    expect(found!.label).toBe("Canvas Prod v2");
    expect(found!.deployments).toHaveLength(1);
    expect(found!.deployments[0].deploymentId).toBe("d-1");
  });
});

describe.skipIf(SKIP)("LTI platform registration CRUD + AGS write-back round-trip", () => {
  let db: any;
  let mod: typeof import("../src/lti/persistence.js");
  let schema: any;
  const tenantId = "00000000-0000-0000-0000-0000000000cc";
  const otherTenant = "00000000-0000-0000-0000-0000000000dd";
  const issuer = `https://crud.test/${Date.now()}`;
  const clientId = "crud-client";

  beforeAll(async () => {
    const { createDb } = await import("@aivo/db");
    schema = await import("@aivo/db");
    mod = await import("../src/lti/persistence.js");
    db = createDb(process.env.DATABASE_URL!);
  });

  afterAll(async () => {
    if (!db) return;
    await db
      .delete(schema.ltiPlatforms)
      .where(
        and(eq(schema.ltiPlatforms.issuer, issuer), eq(schema.ltiPlatforms.clientId, clientId)),
      );
    try {
      await db.$client?.end?.({ timeout: 2 });
    } catch {
      /* ignore */
    }
  });

  it("updates platform fields, replaces deployments, deletes (tenant-scoped), and supports the full register → launch → AGS write-back flow", async () => {
    // 1. Register via the public admin API (no manual insert).
    const reg = await mod.registerPlatform(db, {
      tenantId,
      issuer,
      clientId,
      jwksUrl: `${issuer}/jwks`,
      authTokenUrl: `${issuer}/token`,
      authLoginUrl: `${issuer}/login`,
      label: "Canvas",
      deployments: [{ deploymentId: "dep-A", label: "Period 1" }],
    });
    expect(reg.deploymentIds).toHaveLength(1);

    // 2. Update mutable fields + replace deployments.
    const updated = await mod.updatePlatform(db, reg.platformId, {
      tenantId,
      label: "Canvas Prod",
      jwksUrl: `${issuer}/jwks/v2`,
      deployments: [{ deploymentId: "dep-B", label: "Period 2" }, { deploymentId: "dep-C" }],
    });
    expect(updated.label).toBe("Canvas Prod");
    expect(updated.jwksUrl).toBe(`${issuer}/jwks/v2`);
    expect(updated.deployments.map((d) => d.deploymentId).sort()).toEqual(["dep-B", "dep-C"]);
    expect(updated.agsEndpoints).toEqual([]);

    // 2b. G-017: extra AGS origins persist and feed the score route's lookup.
    const withAgs = await mod.updatePlatform(db, reg.platformId, {
      tenantId,
      agsEndpoints: ["https://district.crud.test"],
    });
    expect(withAgs.agsEndpoints).toEqual(["https://district.crud.test"]);
    const { resolvePlatformByIssuer } = await import("../src/lti/ags-token.js");
    const target = await resolvePlatformByIssuer(db, tenantId, issuer);
    expect(target).toMatchObject({ tenantId, agsEndpoints: ["https://district.crud.test"] });

    // 3. Cross-tenant update is rejected.
    await expect(
      mod.updatePlatform(db, reg.platformId, { tenantId: otherTenant, label: "hijack" }),
    ).rejects.toBeInstanceOf(mod.PlatformNotFoundError);

    // 4. A launch persists against the registered platform.
    const launch = await mod.persistLaunch(db, {
      issuer,
      clientId,
      deploymentId: "dep-B",
      context: { id: "ctx-crud-1", title: "Algebra I" },
      resourceLink: { id: "rl-crud-1", title: "Quiz" },
      targetLinkUri: "/learn/algebra/quiz",
    });
    expect(launch.platformId).toBe(reg.platformId);
    expect(launch.resourceLinkRowId).toBeTruthy();

    // 5. AGS score write-back records a line item under that resource link.
    const lineitemUrl = `${issuer}/lineitems/crud-1`;
    const lineId = await mod.upsertAgsLineitem(db, {
      resourceLinkRowId: launch.resourceLinkRowId!,
      lineitemUrl,
      scoreMaximum: 25,
      label: "Crud quiz",
    });
    const rows = await db
      .select()
      .from(schema.ltiAgsLineitems)
      .where(eq(schema.ltiAgsLineitems.id, lineId));
    expect(rows).toHaveLength(1);
    expect(rows[0].scoreMaximum).toBe(25);

    // 6. Cross-tenant delete is a no-op.
    const stranger = await mod.deletePlatform(db, reg.platformId, otherTenant);
    expect(stranger).toBe(false);

    // 7. Owning-tenant delete cascades (platform + deployments + contexts +
    //    resource links + AGS line items all go via ON DELETE CASCADE).
    const ok = await mod.deletePlatform(db, reg.platformId, tenantId);
    expect(ok).toBe(true);

    const after = await db
      .select()
      .from(schema.ltiPlatforms)
      .where(eq(schema.ltiPlatforms.id, reg.platformId));
    expect(after).toHaveLength(0);

    const orphans = await db
      .select()
      .from(schema.ltiAgsLineitems)
      .where(eq(schema.ltiAgsLineitems.id, lineId));
    expect(orphans).toHaveLength(0);
  });
});

describe.skipIf(SKIP)("BX11 — launches are pinned to admin-registered deployments (live Postgres)", () => {
  let db: any;
  let mod: typeof import("../src/lti/persistence.js");
  let schema: any;
  const tenantId = "00000000-0000-0000-0000-0000000000ee";
  const openIssuer = `https://open.test/${Date.now()}`;
  const pinnedIssuer = `https://pinned.test/${Date.now()}`;
  const clientId = "dep-client";

  beforeAll(async () => {
    const { createDb } = await import("@aivo/db");
    schema = await import("@aivo/db");
    mod = await import("../src/lti/persistence.js");
    db = createDb(process.env.DATABASE_URL!);
    for (const issuer of [openIssuer, pinnedIssuer]) {
      await mod.registerPlatform(db, {
        tenantId,
        issuer,
        clientId,
        jwksUrl: `${issuer}/jwks`,
        authTokenUrl: `${issuer}/token`,
        authLoginUrl: `${issuer}/login`,
        deployments: issuer === pinnedIssuer ? [{ deploymentId: "dep-admin-1", label: "District" }] : undefined,
      });
    }
  });

  afterAll(async () => {
    if (!db) return;
    for (const issuer of [openIssuer, pinnedIssuer]) {
      await db
        .delete(schema.ltiPlatforms)
        .where(and(eq(schema.ltiPlatforms.issuer, issuer), eq(schema.ltiPlatforms.clientId, clientId)));
    }
    try {
      await db.$client?.end?.({ timeout: 2 });
    } catch {
      /* ignore */
    }
  });

  const launch = (issuer: string, deploymentId: string) =>
    mod.persistLaunch(db, {
      issuer,
      clientId,
      deploymentId,
      context: { id: `ctx-${deploymentId}` },
      resourceLink: { id: `rl-${deploymentId}` },
      targetLinkUri: "/learn",
    });

  it("a platform with no registered deployments accepts any — and a recorded one never locks out the next", async () => {
    await expect(launch(openIssuer, "dep-a")).resolves.toMatchObject({ contextRowId: expect.any(String) });
    // dep-a is now recorded (registered=false); dep-b must still be accepted.
    await expect(launch(openIssuer, "dep-b")).resolves.toMatchObject({ contextRowId: expect.any(String) });
    const rows = await db
      .select({ deploymentId: schema.ltiDeployments.deploymentId, registered: schema.ltiDeployments.registered })
      .from(schema.ltiDeployments)
      .innerJoin(schema.ltiPlatforms, eq(schema.ltiDeployments.platformId, schema.ltiPlatforms.id))
      .where(eq(schema.ltiPlatforms.issuer, openIssuer));
    expect(rows.every((r: { registered: boolean }) => r.registered === false)).toBe(true);
  });

  it("once an admin registers deployments, only those may launch", async () => {
    await expect(launch(pinnedIssuer, "dep-admin-1")).resolves.toMatchObject({ contextRowId: expect.any(String) });
    await expect(launch(pinnedIssuer, "dep-attacker")).rejects.toBeInstanceOf(mod.UnregisteredDeploymentError);
  });

  it("a launch never downgrades an admin-registered deployment", async () => {
    await launch(pinnedIssuer, "dep-admin-1");
    const [row] = await db
      .select({ registered: schema.ltiDeployments.registered })
      .from(schema.ltiDeployments)
      .innerJoin(schema.ltiPlatforms, eq(schema.ltiDeployments.platformId, schema.ltiPlatforms.id))
      .where(and(eq(schema.ltiPlatforms.issuer, pinnedIssuer), eq(schema.ltiDeployments.deploymentId, "dep-admin-1")));
    expect(row.registered).toBe(true);
  });
});

import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { eq, sql } from "drizzle-orm";
import {
  createDb,
  closeDb,
  tenants,
  users,
  integrationConnections,
  integrationSyncLogs,
} from "@aivo/db";
import { registerConnectorRoutes, getProviderCredentialPosture } from "../routes/connectors.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const DATABASE_URL = process.env.DATABASE_URL;
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

async function signTestJwt(payload: { sub: string; role: string; tenantId: string }) {
  return signJWT(payload as any);
}

describe("D20 N6 (configured flag) & N7 (Clever connect, reconnect, OAuth authorize, roster sync)", () => {
  it("N6: getProviderCredentialPosture returns boolean configured flags only and never exposes secret values", () => {
    const sentinel = "super-secret-clever-value-never-leak";
    const posture = getProviderCredentialPosture({
      CLEVER_CLIENT_ID: "clever-id-1",
      CLEVER_CLIENT_SECRET: sentinel,
      GOOGLE_CLIENT_ID: "google-id-1",
      GOOGLE_CLIENT_SECRET: "",
      CLASSLINK_CLIENT_ID: "",
      CLASSLINK_CLIENT_SECRET: "",
    });
    expect(posture.clever.configured).toBe(true);
    expect(posture.google_classroom.configured).toBe(false);
    expect(posture.classlink.configured).toBe(false);
    expect(posture.canvas.configured).toBe(true);
    expect(posture.canva.configured).toBe(false);
    expect(JSON.stringify(posture)).not.toContain(sentinel);
    expect(JSON.stringify(posture)).not.toContain("clever-id-1");
  });

  it.skipIf(SKIP)(
    "N6 + N7 (real Postgres): posture endpoint + Clever connect, OAuth authorize, reconnect, and roster sync routes",
    async () => {
      const prevCleverId = process.env.CLEVER_CLIENT_ID;
      const prevCleverSecret = process.env.CLEVER_CLIENT_SECRET;
      const prevSisFlag = process.env.AIVO_FEATURE_SIS_SYNC;
      const secretSentinel = "d20-n6-secret-sentinel-do-not-expose";
      process.env.CLEVER_CLIENT_ID = "d20-n7-clever-client-id";
      process.env.CLEVER_CLIENT_SECRET = secretSentinel;
      process.env.AIVO_FEATURE_SIS_SYNC = "true";

      const db = createDb(DATABASE_URL!);
      const app = Fastify();
      registerConnectorRoutes(app, db, null);
      await app.ready();

      const suffix = crypto.randomBytes(4).toString("hex");
      const [tenant] = await db
        .insert(tenants)
        .values({ name: `D20 N7 Clever ${suffix}`, type: "B2B_DISTRICT" } as any)
        .returning();
      const [adminUser] = await db
        .insert(users)
        .values({
          tenantId: tenant.id,
          email: `admin+${suffix}@district.test`,
          name: "District Admin",
          role: "DISTRICT_ADMIN",
        } as any)
        .returning();

      const adminToken = await signTestJwt({ sub: adminUser.id, role: "DISTRICT_ADMIN", tenantId: tenant.id });
      const teacherToken = await signTestJwt({ sub: adminUser.id, role: "TEACHER", tenantId: tenant.id });
      let connectionId: string | null = null;

      try {
        // N6: posture endpoint requires admin, returns booleans, never secret values
        const teacherPosture = await app.inject({
          method: "GET",
          url: "/api/integrations/providers/posture",
          headers: { authorization: `Bearer ${teacherToken}` },
        });
        expect(teacherPosture.statusCode).toBe(403);

        const adminPosture = await app.inject({
          method: "GET",
          url: "/api/integrations/providers/posture",
          headers: { authorization: `Bearer ${adminToken}` },
        });
        expect(adminPosture.statusCode).toBe(200);
        expect(adminPosture.body).not.toContain(secretSentinel);
        expect(adminPosture.body).not.toContain("d20-n7-clever-client-id");
        const postureJson = adminPosture.json();
        expect(postureJson.providers.clever.configured).toBe(true);

        // N7: Connect Clever via OAuth authorize (GET /api/integrations/oauth/clever/authorize)
        const teacherAuth = await app.inject({
          method: "GET",
          url: `/api/integrations/oauth/clever/authorize?tenantId=${tenant.id}`,
          headers: { authorization: `Bearer ${teacherToken}` },
        });
        expect(teacherAuth.statusCode).toBe(403);

        const authRes = await app.inject({
          method: "GET",
          url: `/api/integrations/oauth/clever/authorize?tenantId=${tenant.id}`,
          headers: { authorization: `Bearer ${adminToken}` },
        });
        expect(authRes.statusCode, `authRes=${authRes.body}`).toBe(200);
        const authBody = authRes.json();
        expect(String(authBody.authorizationUrl ?? authBody.authUrl ?? "")).toContain("https://clever.com/oauth/authorize");

        // Create/seed the active Clever connection row (simulating completed OAuth callback)
        const [conn] = await db
          .insert(integrationConnections)
          .values({
            tenantId: tenant.id,
            connectorId: "clever",
            connectorName: "Clever",
            connectorType: "sis",
            status: "active",
          } as any)
          .returning();
        connectionId = conn.id;

        // N7: Reconnect Clever via OAuth authorize on existing connection
        const reconnectRes = await app.inject({
          method: "GET",
          url: `/api/integrations/oauth/clever/authorize?tenantId=${tenant.id}&connectionId=${connectionId}`,
          headers: { authorization: `Bearer ${adminToken}` },
        });
        expect(reconnectRes.statusCode, `reconnectRes=${reconnectRes.body}`).toBe(200);
        expect(String(reconnectRes.json().authorizationUrl ?? reconnectRes.json().authUrl ?? "")).toContain(
          "https://clever.com/oauth/authorize",
        );

        // N7: Roster sync (POST /api/integrations/sync/:connectionId) — DISTRICT_ADMIN allowed, TEACHER 403
        const teacherSync = await app.inject({
          method: "POST",
          url: `/api/integrations/sync/${connectionId}`,
          headers: { authorization: `Bearer ${teacherToken}` },
          payload: { syncType: "full" },
        });
        expect(teacherSync.statusCode).toBe(403);

        const adminSync = await app.inject({
          method: "POST",
          url: `/api/integrations/sync/${connectionId}`,
          headers: { authorization: `Bearer ${adminToken}` },
          payload: { syncType: "full" },
        });
        expect([200, 202], `adminSync=${adminSync.body}`).toContain(adminSync.statusCode);
      } finally {
        await db.execute(sql`DELETE FROM integration_oauth_transactions WHERE tenant_id = ${tenant.id}::uuid`).catch(() => {});
        if (connectionId) {
          await db.delete(integrationSyncLogs).where(eq(integrationSyncLogs.connectionId, connectionId)).catch(() => {});
          await db.delete(integrationConnections).where(eq(integrationConnections.id, connectionId)).catch(() => {});
        }
        await db.delete(users).where(eq(users.id, adminUser.id)).catch(() => {});
        await db.delete(tenants).where(eq(tenants.id, tenant.id)).catch(() => {});
        await app.close();
        await closeDb(db);
        if (prevCleverId === undefined) delete process.env.CLEVER_CLIENT_ID;
        else process.env.CLEVER_CLIENT_ID = prevCleverId;
        if (prevCleverSecret === undefined) delete process.env.CLEVER_CLIENT_SECRET;
        else process.env.CLEVER_CLIENT_SECRET = prevCleverSecret;
        if (prevSisFlag === undefined) delete process.env.AIVO_FEATURE_SIS_SYNC;
        else process.env.AIVO_FEATURE_SIS_SYNC = prevSisFlag;
      }
    },
  );
});

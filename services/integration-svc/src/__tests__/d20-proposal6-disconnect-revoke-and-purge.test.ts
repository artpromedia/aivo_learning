import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import {
  createDb,
  closeDb,
  tenants,
  users,
  integrationConnections,
  integrationDisconnectReceipts,
  rosterSyncSchedules,
  studentMatchQueue,
  userExternalIdentities,
} from "@aivo/db";
import {
  disconnectIntegrationConnection,
  runDueIntegrationDisconnectPurges,
} from "../services/disconnect-service.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const DATABASE_URL = process.env.DATABASE_URL;
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

describe("D20 Phase B Proposal 6: disconnect, Google/Canvas token revoke, receipt & gated scheduled purge", () => {
  it.skipIf(SKIP)(
    "real Postgres: revokes Google & Canvas tokens, reports Clever not_supported, wipes credentials, disables schedule, gates purge OFF by default, and purges strictly inside tenant when enabled",
    async () => {
      const db = createDb(DATABASE_URL!);
      const suffix = crypto.randomUUID().slice(0, 8);
      const [tenantA] = await db.insert(tenants).values({ name: `D20 P6 A ${suffix}` } as any).returning();
      const [tenantB] = await db.insert(tenants).values({ name: `D20 P6 B ${suffix}` } as any).returning();

      const [adminA] = await db
        .insert(users)
        .values({ tenantId: tenantA.id, email: `admin+${suffix}@p6a.test`, name: "Admin A", role: "DISTRICT_ADMIN" } as any)
        .returning();

      const [googleConn] = await db
        .insert(integrationConnections)
        .values({
          tenantId: tenantA.id,
          connectorId: "google_classroom",
          connectorName: "Google Classroom",
          connectorType: "lms",
          status: "active",
          credentials: { refreshToken: "g-ref-123" },
          config: {},
        } as any)
        .returning();

      const [canvasConn] = await db
        .insert(integrationConnections)
        .values({
          tenantId: tenantA.id,
          connectorId: "canvas",
          connectorName: "Canvas",
          connectorType: "lms",
          status: "active",
          credentials: { accessToken: "c-tok-123" },
          config: { canvasUrl: "https://school.instructure.com" },
        } as any)
        .returning();

      const [cleverConn] = await db
        .insert(integrationConnections)
        .values({
          tenantId: tenantA.id,
          connectorId: "clever",
          connectorName: "Clever",
          connectorType: "sis",
          status: "active",
          credentials: { accessToken: "cl-tok-123" },
          config: {},
        } as any)
        .returning();

      const [otherTenantConn] = await db
        .insert(integrationConnections)
        .values({
          tenantId: tenantB.id,
          connectorId: "canvas",
          connectorName: "Canvas B",
          connectorType: "lms",
          status: "active",
          credentials: {},
          config: {},
        } as any)
        .returning();

      await db.insert(rosterSyncSchedules).values({
        tenantId: tenantA.id,
        connectionId: googleConn.id,
        enabled: true,
        cadenceHours: 24,
      });

      await db.insert(userExternalIdentities).values({
        tenantId: tenantA.id,
        userId: adminA.id,
        provider: "google",
        externalUserId: `g-sub-${suffix}`,
      });

      await db.insert(studentMatchQueue).values([
        {
          tenantId: tenantA.id,
          connectionId: googleConn.id,
          provider: "google_classroom",
          externalStudentId: "g-s-1",
          displayName: "Student A",
          reason: "unmatched",
        },
        {
          tenantId: tenantB.id,
          connectionId: otherTenantConn.id,
          provider: "canvas",
          externalStudentId: "c-s-1",
          displayName: "Student B",
          reason: "unmatched",
        },
      ] as any);

      const revokedCalls: Array<{ url: string; method: string }> = [];
      const fakeFetch: typeof fetch = async (input: any, init?: RequestInit) => {
        revokedCalls.push({ url: String(input), method: init?.method ?? "GET" });
        return new Response("ok", { status: 200 });
      };

      try {
        // 1. Google disconnect revokes token via Google endpoint, clears credentials, disables schedule, revokes SSO binding
        const gRes = await disconnectIntegrationConnection(db, {
          tenantId: tenantA.id,
          connectionId: googleConn.id,
          actorUserId: adminA.id,
          purgeWindowDays: 0,
          fetchFn: fakeFetch,
        });
        expect(gRes.ok).toBe(true);
        if (gRes.ok) {
          expect(gRes.receipt.tokenRevocationStatus).toBe("revoked");
          expect(gRes.receipt.receiptHash).toHaveLength(64);
          expect(gRes.receipt.purgeStatus).toBe("scheduled");
        }
        expect(revokedCalls.some((c) => c.url === "https://oauth2.googleapis.com/revoke" && c.method === "POST")).toBe(true);

        const [afterGoogle] = await db
          .select()
          .from(integrationConnections)
          .where(eq(integrationConnections.id, googleConn.id));
        expect(afterGoogle.status).toBe("disconnected");
        expect(afterGoogle.credentials).toEqual({});

        const [afterSched] = await db
          .select()
          .from(rosterSyncSchedules)
          .where(eq(rosterSyncSchedules.connectionId, googleConn.id));
        expect(afterSched.enabled).toBe(false);

        const [afterId] = await db
          .select()
          .from(userExternalIdentities)
          .where(eq(userExternalIdentities.tenantId, tenantA.id));
        expect(afterId.revokedAt).not.toBeNull();

        // 2. Canvas disconnect calls DELETE <canvasUrl>/login/oauth2/token
        const cRes = await disconnectIntegrationConnection(db, {
          tenantId: tenantA.id,
          connectionId: canvasConn.id,
          actorUserId: adminA.id,
          fetchFn: fakeFetch,
        });
        expect(cRes.ok && cRes.receipt.tokenRevocationStatus === "revoked").toBe(true);
        expect(
          revokedCalls.some(
            (c) => c.url === "https://school.instructure.com/login/oauth2/token" && c.method === "DELETE",
          ),
        ).toBe(true);

        // 3. Clever disconnect honestly reports not_supported
        const clRes = await disconnectIntegrationConnection(db, {
          tenantId: tenantA.id,
          connectionId: cleverConn.id,
          actorUserId: adminA.id,
          fetchFn: fakeFetch,
        });
        expect(clRes.ok && clRes.receipt.tokenRevocationStatus === "not_supported").toBe(true);

        // 4. Purge job is OFF by default -> deletes ZERO rows
        const gateOff = await runDueIntegrationDisconnectPurges(db, { env: {} });
        expect(gateOff.gateEnabled).toBe(false);
        expect(gateOff.processed).toBe(0);
        const queueBefore = await db
          .select()
          .from(studentMatchQueue)
          .where(eq(studentMatchQueue.tenantId, tenantA.id));
        expect(queueBefore).toHaveLength(1);

        // 5. Purge job explicitly enabled -> purges due tenantA connection data, leaves tenantB untouched
        const gateOn = await runDueIntegrationDisconnectPurges(db, {
          env: { INTEGRATION_DISCONNECT_PURGE_ENABLED: "true" },
          now: new Date(Date.now() + 60_000),
        });
        expect(gateOn.gateEnabled).toBe(true);
        expect(gateOn.processed).toBeGreaterThanOrEqual(1);

        const queueAfterA = await db
          .select()
          .from(studentMatchQueue)
          .where(eq(studentMatchQueue.tenantId, tenantA.id));
        expect(queueAfterA).toHaveLength(0);

        const queueAfterB = await db
          .select()
          .from(studentMatchQueue)
          .where(eq(studentMatchQueue.tenantId, tenantB.id));
        expect(queueAfterB).toHaveLength(1);
      } finally {
        await db.delete(integrationDisconnectReceipts).where(eq(integrationDisconnectReceipts.tenantId, tenantA.id)).catch(() => {});
        await db.delete(studentMatchQueue).where(eq(studentMatchQueue.tenantId, tenantA.id)).catch(() => {});
        await db.delete(studentMatchQueue).where(eq(studentMatchQueue.tenantId, tenantB.id)).catch(() => {});
        await db.delete(rosterSyncSchedules).where(eq(rosterSyncSchedules.tenantId, tenantA.id)).catch(() => {});
        await db.delete(userExternalIdentities).where(eq(userExternalIdentities.tenantId, tenantA.id)).catch(() => {});
        await db.delete(integrationConnections).where(eq(integrationConnections.tenantId, tenantA.id)).catch(() => {});
        await db.delete(integrationConnections).where(eq(integrationConnections.tenantId, tenantB.id)).catch(() => {});
        await db.delete(users).where(eq(users.tenantId, tenantA.id)).catch(() => {});
        await db.delete(tenants).where(eq(tenants.id, tenantA.id)).catch(() => {});
        await db.delete(tenants).where(eq(tenants.id, tenantB.id)).catch(() => {});
        await closeDb(db);
      }
    },
  );
});

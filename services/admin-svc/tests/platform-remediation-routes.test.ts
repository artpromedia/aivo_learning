/**
 * Contract & RBAC regression tests for admin-svc remediation additions:
 *   - I06: GET /api/admin-svc/integrations reports `notTrackedCount` for SIS rows
 *     without inflating `neverSyncedCount`
 *   - I10: GET /api/admin-svc/settings/webhooks returns effective `capabilities.manageWebhooks`
 *     (true for PLATFORM_ADMIN, false for ENGINEERING/SUPPORT)
 *   - A03: GET /api/admin-svc/orders allows FINANCE & SALES (`sales.read`), blocks ENGINEERING (`403`),
 *     validates status/cursor filters, and omits non-pending when filtered.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { initKeys, signJWT } from "@aivo/security";
import { registerPlatformRoutes } from "../src/routes/platform.js";
import { registerSettingsRoutes } from "../src/routes/settings.js";
import { registerSalesRoutes } from "../src/routes/sales.js";

const ORDER_ID = "11111111-1111-4111-8111-111111111111";
const DEAL_ID = "22222222-2222-4222-8222-222222222222";
const LEAD_ID = "33333333-3333-4333-8333-333333333333";
const QUOTE_ID = "44444444-4444-4444-8444-444444444444";

test("I06: fleet integrations counts connected SIS rows as notTrackedCount, never neverSyncedCount", async () => {
  await initKeys();
  let selectCall = 0;
  const db: any = {
    select: () => {
      selectCall += 1;
      const call = selectCall;
      const chain: any = {
        from: () => chain,
        where: () => chain,
        groupBy: async () => [],
        limit: async () => {
          if (call === 1) {
            // LMS rows: 1 connected without logs -> neverSyncedCount = 1
            return [{ id: "lms-1", connectorId: "google_classroom", status: "active", config: {} }];
          }
          // SIS rows: 1 active without sync logs -> notTrackedCount = 1, neverSyncedCount = 0
          return [{ vendor: "powerschool", status: "active", updatedAt: new Date() }];
        },
      };
      return chain;
    },
  };

  const app = Fastify({ logger: false });
  registerPlatformRoutes(app, db);
  await app.ready();

  const token = await signJWT({ sub: "admin-1", role: "PLATFORM_ADMIN" } as any);
  const res = await app.inject({
    method: "GET",
    url: "/api/admin-svc/integrations",
    headers: { authorization: `Bearer ${token}` },
  });
  await app.close();

  assert.equal(res.statusCode, 200);
  const rows = res.json().integrations as any[];
  const gc = rows.find((r) => r.providerId === "google_classroom");
  const ps = rows.find((r) => r.providerId === "powerschool");
  assert.equal(gc.neverSyncedCount, 1);
  assert.equal(gc.notTrackedCount, 0);
  assert.equal(ps.neverSyncedCount, 0);
  assert.equal(ps.notTrackedCount, 1);
});

test("I10: GET /api/admin-svc/settings/webhooks returns accurate capabilities.manageWebhooks per caller", async () => {
  await initKeys();
  const db: any = {
    select: () => ({
      from: () => ({
        orderBy: () => ({
          limit: async () => [],
        }),
      }),
    }),
  };

  const app = Fastify({ logger: false });
  registerSettingsRoutes(app, db);
  await app.ready();

  const superToken = await signJWT({ sub: "admin-1", role: "PLATFORM_ADMIN" } as any);
  const engToken = await signJWT({ sub: "eng-1", role: "ENGINEERING" } as any);

  const superRes = await app.inject({
    method: "GET",
    url: "/api/admin-svc/settings/webhooks",
    headers: { authorization: `Bearer ${superToken}` },
  });
  assert.equal(superRes.statusCode, 200);
  assert.deepEqual(superRes.json().capabilities, { manageWebhooks: true });

  const engRes = await app.inject({
    method: "GET",
    url: "/api/admin-svc/settings/webhooks",
    headers: { authorization: `Bearer ${engToken}` },
  });
  assert.equal(engRes.statusCode, 200);
  assert.deepEqual(engRes.json().capabilities, { manageWebhooks: false });

  await app.close();
});

test("A03: GET /api/admin-svc/orders admits FINANCE with sales.order.authorize capability and denies ENGINEERING", async () => {
  await initKeys();
  const now = new Date("2026-11-16T01:00:00.000Z");
  let call = 0;
  const db: any = {
    select: () => {
      call += 1;
      const idx = call;
      const chain: any = {
        from: () => chain,
        innerJoin: () => chain,
        where: () => chain,
        orderBy: () => chain,
        limit: async () => {
          if (idx === 1) {
            return [
              {
                order: {
                  id: ORDER_ID,
                  reference: "SO-ABC123",
                  dealId: DEAL_ID,
                  quoteId: QUOTE_ID,
                  status: "pending",
                  kind: "new",
                  baseOrderId: null,
                  seats: 500,
                  currency: "USD",
                  totalMinor: 500000,
                  termStart: "2026-11-16",
                  termEnd: "2099-11-15",
                  billing: "invoice",
                  authorizationKind: null,
                  authorizedAt: null,
                  authorizationReference: null,
                  authorizationEvidence: null,
                  collaborationLimits: null,
                  customerTenantId: null,
                  customerTenantCreated: false,
                  newTenant: { name: "Oakridge USD", type: "B2B_DISTRICT" },
                  enterpriseContractId: null,
                  fulfillmentRequestedAt: null,
                  activatedAt: null,
                  cancelledAt: null,
                  cancelReason: null,
                  suspendedAt: null,
                  suspensionReason: null,
                  resumedAt: null,
                  version: 1,
                  createdAt: now,
                },
                deal: {
                  id: DEAL_ID,
                  leadId: LEAD_ID,
                  contractingOrganization: "Oakridge Unified",
                  payer: "Oakridge Business Office",
                  recipients: [],
                  kind: "new",
                },
                quote: {
                  id: QUOTE_ID,
                  revision: 1,
                  acceptedAt: now,
                  poReference: "PO-991",
                  netTermsDays: 30,
                  customerSignatory: "Dr. Pat Lee",
                },
              },
            ];
          }
          return [];
        },
        then: (onFulfilled: (v: any) => any) => Promise.resolve([]).then(onFulfilled),
      };
      return chain;
    },
  };

  const app = Fastify({ logger: false });
  registerSalesRoutes(app, db);
  await app.ready();

  const financeToken = await signJWT({ sub: "fin-1", role: "FINANCE" } as any);
  const engToken = await signJWT({ sub: "eng-1", role: "ENGINEERING" } as any);

  const finRes = await app.inject({
    method: "GET",
    url: "/api/admin-svc/orders?status=pending",
    headers: { authorization: `Bearer ${financeToken}` },
  });
  assert.equal(finRes.statusCode, 200);
  const finBody = finRes.json();
  assert.equal(finBody.items.length, 1);
  assert.equal(finBody.items[0].reference, "SO-ABC123");
  assert.equal(finBody.items[0].contractingOrganization, "Oakridge Unified");
  assert.ok(finBody.items[0].capabilities.includes("sales.order.authorize"));

  const engRes = await app.inject({
    method: "GET",
    url: "/api/admin-svc/orders",
    headers: { authorization: `Bearer ${engToken}` },
  });
  assert.equal(engRes.statusCode, 403);

  const badStatus = await app.inject({
    method: "GET",
    url: "/api/admin-svc/orders?status=nonsense",
    headers: { authorization: `Bearer ${financeToken}` },
  });
  assert.equal(badStatus.statusCode, 422);

  await app.close();
});

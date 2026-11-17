import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  consentSchema, revocationsSchema, tenantSchema, providerTenantsSchema,
  connectionLogsSchema, integrationPostureSchema,
  previewSchema, outcomesSchema, auditSchema,
  getConsent, getRevocations, getTenantIntegrations, getProviderTenants,
  getConnectionLogs, getIntegrationPosture, retryIntegrationConnection,
  getStatusPreview, getTutorOutcomes, getTutorAudit,
} from "../cross-service-reads";

const document = readFileSync(path.resolve(__dirname, "../../../../../../docs/redesign/addendum/ws3-cross-service-reads.md"), "utf8");
const examples = [...document.matchAll(/```json\n([\s\S]*?)\n```/g)].map((match) => JSON.parse(match[1]));
const cases = [
  [consentSchema, () => getConsent("session/id"), "support-consent-state/v1", "identity/api/impersonation/sessions/session%2Fid/consent", true],
  [revocationsSchema, getRevocations, "support-consent-revocations/v1", "identity/api/impersonation/consent-revocations", false],
  [tenantSchema, () => getTenantIntegrations("tenant/id"), "integration-tenant-detail/v1", "integration/api/platform/integrations/tenants/tenant%2Fid", true],
  [providerTenantsSchema, () => getProviderTenants("provider/id"), "integration-provider-tenants/v1", "integration/api/platform/integrations/providers/provider%2Fid/tenants", false],
  [previewSchema, getStatusPreview, "statuspage-preview/v1", "status/api/statuspage/preview", false],
  [outcomesSchema, () => getTutorOutcomes("tutor/id"), "tutor-ops-outcomes/v1", "tutor/api/tutor/agent/ops/tutor%2Fid/outcomes", true],
  [auditSchema, () => getTutorAudit("tutor/id"), "tutor-ops-audit/v1", "tutor/api/tutor/agent/ops/tutor%2Fid/audit", true],
] as const;

afterEach(() => vi.unstubAllGlobals());
describe.each(cases)("%s", (schema, load, contract, route, has404) => {
  const example = examples.find((value) => value.contract === contract);
  it("accepts the server-produced payload and uses the literal BFF route", async () => {
    expect(example).toBeDefined();
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(example)));
    vi.stubGlobal("fetch", fetch);
    expect(await load()).toEqual({ state: "ok", data: schema.parse(example) });
    expect(fetch).toHaveBeenCalledWith("/api/bff/" + route, expect.anything());
  });
  it("rejects missing required fields and unknown contracts", () => {
    for (const key of Object.keys(example)) {
      if (key === "note") continue;
      const invalid = { ...example };
      delete invalid[key];
      expect(schema.safeParse(invalid).success, key).toBe(false);
    }
    expect(schema.safeParse({ ...example, contract: "future/v2" }).success).toBe(false);
  });
  it("keeps authoritative empty reads successful", async () => {
    const empty = structuredClone(example);
    if (empty.items) { empty.items = []; empty.total = 0; empty.nextCursor = null; }
    if (empty.revocations) { empty.revocations = []; empty.consent = null; }
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(empty))));
    expect((await load()).state).toBe("ok");
  });
  it.each([403, 404, 503])("classifies HTTP %s without inventing data", async (status) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: status === 503 ? "temporarily_unavailable" : "refused" }), { status })));
    expect(await load()).toEqual({ state: status === 403 ? "forbidden" : status === 404 && has404 ? "not_found" : "unavailable" });
  });
  it("fails closed on network, malformed JSON and invalid payloads", async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(new Response("not json"))
      .mockResolvedValueOnce(new Response("{}"));
    vi.stubGlobal("fetch", fetch);
    for (let i = 0; i < 3; i++) expect(await load()).toEqual({ state: "unavailable" });
  });
});

it("accepts the documented deleted-actor consent role", () => {
  const example = structuredClone(examples.find((value) => value.contract === "support-consent-state/v1"));
  example.revocations[0].actorRole = null;
  expect(consentSchema.safeParse(example).success).toBe(true);
});

it("accepts an authoritative no-traffic outcome window, not fabricated latencies", () => {
  const empty = structuredClone(examples.find((value) => value.contract === "tutor-ops-outcomes/v1"));
  empty.totals = { turns: 0, accepted: 0, fallback: 0, rejected: 0, skipped: 0 };
  empty.rates = { accepted: 0, fallback: 0, rejected: 0 };
  empty.latency = { avgMs: null, p95Ms: null };
  empty.servingModes = {};
  empty.topFallbackReasons = [];
  empty.topRejectionReasons = [];
  empty.byDay = [];
  empty.sourceAsOf = null;
  empty.note = "no_traffic";
  expect(outcomesSchema.safeParse(empty).success).toBe(true);
  expect(outcomesSchema.safeParse({ ...empty, latency: {} }).success).toBe(false);
});

it("rejects unknown health, freshness and status values instead of calling them healthy", () => {
  const tenant = structuredClone(examples.find((value) => value.contract === "integration-tenant-detail/v1"));
  for (const key of ["health", "freshness"]) {
    const invalid = structuredClone(tenant);
    invalid.items[0][key] = "future";
    expect(tenantSchema.safeParse(invalid).success).toBe(false);
  }
  const preview = structuredClone(examples.find((value) => value.contract === "statuspage-preview/v1"));
  preview.page.overall = "future";
  expect(previewSchema.safeParse(preview).success).toBe(false);
});

describe("I06/I07 integration remediation reads and retry", () => {
  it("fetches integration posture for fleet and encoded tenantId and enforces schema", async () => {
    const payload = {
      contract: "integration-posture/v1",
      scope: "fleet",
      tenantId: null,
      lti: { platforms: 1, tenantsWithPlatform: 1, deployments: 1, registeredDeployments: 1, lastLaunchAt: null, passbackAttempts: { total: 2, pending: 0, posted: 2, failed: 0 } },
      sso: { samlEnabledTenants: 2, oidcEnabledTenants: 1, enforcedTenants: 1 },
      scim: { activeTokens: 3, lastUsedAt: null, unresolvedGroups: 0 },
      sisImport: { totalJobs: 4, succeeded: 4, withErrors: 0, lastRunAt: null },
      edfiSedm: { featureEnabled: false, availability: "feature_disabled", exportRuns: 0, completedRuns: 0, failedRuns: 0, lastExportAt: null },
      readAt: "2026-08-13T10:00:00Z",
    };
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(payload)));
    vi.stubGlobal("fetch", fetch);
    expect(await getIntegrationPosture()).toEqual({ state: "ok", data: integrationPostureSchema.parse(payload) });
    expect(fetch).toHaveBeenCalledWith("/api/bff/integration/api/platform/integrations/posture", expect.anything());

    await getIntegrationPosture("tenant/a");
    expect(fetch).toHaveBeenLastCalledWith(
      "/api/bff/integration/api/platform/integrations/posture?tenantId=tenant%2Fa",
      expect.anything(),
    );
  });

  it("fetches connectionLogs with cursor pagination and classifies 404 as not_found", async () => {
    const payload = {
      contract: "integration-connection-logs/v1",
      connectionId: "conn/1",
      source: "classroom_sync",
      tenantId: "t-1",
      providerId: "clever",
      reauthRequired: true,
      remediationOwner: "district_admin",
      items: [
        {
          id: "log-1",
          syncType: "delta",
          status: "failed",
          recordsSynced: 0,
          recordsFailed: 2,
          recordsSkipped: 0,
          errorCount: 1,
          errorSummaries: [{ code: "token_expired", summary: "Authorization expired" }],
          startedAt: "2026-08-13T09:00:00Z",
          completedAt: "2026-08-13T09:01:00Z",
          durationMs: 1000,
        },
      ],
      nextCursor: "cur-2",
      readAt: "2026-08-13T10:00:00Z",
    };
    const fetch = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(payload)))
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: "not_found" }), { status: 404 }));
    vi.stubGlobal("fetch", fetch);

    expect(await getConnectionLogs("conn/1", "cur 2")).toEqual({
      state: "ok",
      data: connectionLogsSchema.parse(payload),
    });
    expect(fetch).toHaveBeenCalledWith(
      "/api/bff/integration/api/platform/integrations/connections/conn%2F1/logs?cursor=cur%202",
      expect.anything(),
    );
    expect(await getConnectionLogs("conn/1")).toEqual({ state: "not_found" });
  });

  it("passes cursor on getProviderTenants and calls retryIntegrationConnection POST route", async () => {
    const tenantsPayload = structuredClone(examples.find((value) => value.contract === "integration-provider-tenants/v1"));
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(tenantsPayload)))
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: "queued", connectionId: "conn/1", syncId: "sync-1", receiptId: "rcpt-1", startedAt: "2026-08-13T10:00:00Z" })));
    vi.stubGlobal("fetch", fetch);

    expect((await getProviderTenants("provider/id", "cur 2")).state).toBe("ok");
    expect(fetch).toHaveBeenCalledWith(
      "/api/bff/integration/api/platform/integrations/providers/provider%2Fid/tenants?cursor=cur%202",
      expect.anything(),
    );

    const retryRes = await retryIntegrationConnection("conn/1", { syncType: "delta", reason: "manual retry" });
    expect(retryRes.status).toBe("success");
    expect(fetch).toHaveBeenLastCalledWith(
      "/api/bff/integration/api/platform/integrations/connections/conn%2F1/retry",
      expect.objectContaining({ method: "POST" }),
    );
  });
});

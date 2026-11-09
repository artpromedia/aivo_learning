import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  consentSchema, revocationsSchema, tenantSchema, providerTenantsSchema,
  previewSchema, outcomesSchema, auditSchema,
  getConsent, getRevocations, getTenantIntegrations, getProviderTenants,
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

/**
 * T4: billing-svc's document is GENERATED (scripts/dump-openapi.mjs boots its
 * real buildApp()) and carries the responses its routes actually send. The
 * committed billing-svc.json used to be a one-off snapshot that no command
 * reproduced, so the plan-change refusals (404/409/503) never reached it or
 * src/billing-svc.ts; the tutor-svc parent homework route's 503 (audit trail
 * unavailable on a support read) was missing from its response map.
 *
 * `pnpm --filter @aivo/api-client run api:check` is the authoritative
 * regenerate-and-diff gate; this is the fast companion that needs no dist/.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.resolve(HERE, "..", "..");
const read = (...rel: string[]) => readFileSync(path.join(PKG, ...rel), "utf8");
const json = (...rel: string[]) => JSON.parse(read(...rel));

describe("billing-svc and tutor-svc generated contracts", () => {
  it("dump-openapi.mjs generates billing-svc and api:generate / api:check cover it", () => {
    expect(read("scripts", "dump-openapi.mjs")).toMatch(/name:\s*"billing-svc"/);
    const scripts = json("package.json").scripts as Record<string, string>;
    expect(scripts["api:generate"]).toContain("openapi-typescript openapi/billing-svc.json -o src/billing-svc.ts");
    expect(scripts["api:check"]).toContain("src/billing-svc.ts");
  });

  it("the plan change lists its fail-closed refusals with their codes", () => {
    const spec = json("openapi", "billing-svc.json");
    const op = spec.paths["/api/billing/{tenantId}/plan/change"].post;
    expect(op.operationId).toBe("changeBillingPlan");
    // Every status the route sends, the step-up verifier's 502 included.
    expect(Object.keys(op.responses).sort()).toEqual(["200", "400", "401", "403", "404", "409", "502", "503"]);
    const codes = (status: string) =>
      op.responses[status].content["application/json"].schema.properties.code.enum;
    expect(codes("404")).toEqual(["subscription_not_found"]);
    // O20: a store-billed (Apple / Google) row is refused with its own 409 code.
    expect(codes("409")).toEqual(["provider_price_required", "store_billed_subscription"]);
    expect(codes("503")).toEqual(["provider_unconfigured", "provider_update_unconfirmed"]);
    expect(
      op.responses["503"].content["application/json"].schema.properties.reconciliationRequired.type,
    ).toBe("boolean");
    // The generated types carry them too.
    const types = read("src", "billing-svc.ts");
    expect(types).toContain('"provider_price_required"');
    expect(types).toContain('"provider_update_unconfirmed"');
    expect(types).toContain('"store_billed_subscription"');
    expect(op.description).toContain("400 invalid_plan_id");
  });

  it("the tenant billing reads list X27's fail-closed support-read 503", () => {
    const spec = json("openapi", "billing-svc.json");
    for (const p of [
      "/api/billing/subscription/{tenantId}",
      "/api/billing/invoices/{tenantId}",
      "/api/billing/{tenantId}/summary",
      "/api/billing/{tenantId}/pool",
    ]) {
      const schema = spec.paths[p].get.responses["503"].content["application/json"].schema;
      expect(schema.properties.code.enum, p).toEqual(["support_access_audit_failed"]);
    }
  });

  it("the parent homework route lists its 503", () => {
    const spec = json("openapi", "tutor-svc.json");
    const op = spec.paths["/api/tutors/homework/parent/{parentId}"].get;
    expect(Object.keys(op.responses).sort()).toEqual(["200", "401", "403", "503"]);
  });
});

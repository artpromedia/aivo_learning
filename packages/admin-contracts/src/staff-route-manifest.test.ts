import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { DECLARED_STAFF_ROUTES, getDeclaredStaffRoute } from "./staff-route-manifest.js";

describe("declared workforce route contracts", () => {
  it("preserves the approved routes, domain owner, exact verb/template and distinct gate", () => {
    const rows = DECLARED_STAFF_ROUTES.map(route => [
      route.id, route.owner, route.method, route.template, route.gate, route.capabilities,
    ]);
    expect(rows).toHaveLength(97);
    // Fingerprint of the normalized, reviewed Stage 2 API001–API090 declarations.
    expect(createHash("sha256").update(JSON.stringify(rows.slice(0,90))).digest("hex"))
      .toBe("461d1a7a40031c62fa936172e0eee29b872e0ff5f0ef307e28eb9a971d5cf10b");
    expect(new Set(rows.map(row => row[0])).size).toBe(97);
    expect(rows[90]).toEqual(["API091","data-governance-svc","POST","/api/staff/v1/adult-audiences/exports/prepare","capability",["consentContacts.export"]]);
    for (const route of DECLARED_STAFF_ROUTES) {
      expect(getDeclaredStaffRoute(route.method, route.template)).toBe(route);
    }
  });

  it("rejects aliases, wrong verbs, user paths and prefix matches", () => {
    const path = "/api/staff/v1/reports/{reportId}/snapshots";
    expect(getDeclaredStaffRoute("POST", path)?.id).toBe("API052");
    for (const [method, template] of [
      ["post", path], ["GET", path], ["POST", path + "/"], ["POST", path + "?active=1"],
      ["POST", path.replace("{reportId}", "adoption")], ["POST", path.replace("/v1/", "/v2/")],
      ["*", "/api/staff/v1/*"], ["GET", "/api/v1/admin"], ["GET", "/api/staff/v1/me/../me"],
    ]) {
      expect(getDeclaredStaffRoute(method, template)).toBeNull();
    }
  });

  it("keeps compound gates and pre-authentication distinct from single permissions", () => {
    const byId = (id: string) => DECLARED_STAFF_ROUTES.find(row => row.id === id);
    expect(byId("API003")?.gate).toBe("authorize-each-result");
    expect(byId("API007")?.gate).toBe("start-workforce-auth");
    expect(byId("API008")?.gate).toBe("exchange-single-use-challenge");
    expect(byId("API013")?.gate).toBe("verified-invited-identity");
    expect(byId("API021")?.gate).toBe("own-request-or-authorized-review");
    expect(byId("API022")?.gate).toBe("target-bound-capability");
    expect(byId("API022")?.capabilities).toContain("deletionRequests.approve");
    expect(byId("API044")?.capabilities).toEqual(["subscriptions.view", "invoices.view", "payments.view", "contracts.view", "licenses.view"]);
    expect(byId("API061")?.capabilities).toEqual(["consentContacts.export"]);
    expect(byId("API074")?.gate).toBe("underlying-command-authority");
    expect(byId("API080")?.gate).toBe("support-session-and-case");
    expect(byId("API080")?.capabilities).toEqual(["viewAs.view"]);
  });
});

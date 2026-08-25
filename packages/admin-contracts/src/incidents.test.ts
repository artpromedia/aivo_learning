/**
 * Operational-incident derivation + page health (district dashboard
 * redesign WS-A/WS-I). The load-bearing assertions:
 *   - one shared failure domain → exactly ONE parent incident, however
 *     many sources it took down;
 *   - permission limits and genuine setup states are never incidents;
 *   - stale coverage is represented honestly (lastSuccessfulAt, counts);
 *   - page health speaks customer words and ignores optional
 *     not-configured capabilities.
 */
import { describe, expect, it } from "vitest";
import type { AdminSourceResult } from "./dashboard.js";
import {
  causeClassOf,
  customerCategoryOf,
  deriveIncidents,
  isIncidentMember,
  pageHealthOf,
} from "./incidents.js";

const READ_AT = "2026-08-24T12:00:00.000Z";

function result(partial: Partial<AdminSourceResult<unknown>>): AdminSourceResult<unknown> {
  return {
    state: "ok",
    data: {},
    source: "test · source",
    readAt: READ_AT,
    ...partial,
  } as AdminSourceResult<unknown>;
}

function entry(key: string, partial: Partial<AdminSourceResult<unknown>>) {
  return { key, result: result(partial) };
}

const failed = (extra: Partial<AdminSourceResult<unknown>> = {}) =>
  ({
    state: "unavailable" as const,
    data: null,
    reasonCode: "connection_refused",
    retryable: true,
    failureDomain: "service:admin",
    supportReference: "AIVO-DEADBEEF",
    requestId: "req-1",
    ...extra,
  });

describe("isIncidentMember", () => {
  it("counts unavailable and stale, never permission or genuine setup states", () => {
    expect(isIncidentMember(result(failed()))).toBe(true);
    expect(isIncidentMember(result({ state: "stale", snapshotAt: READ_AT }))).toBe(true);
    expect(isIncidentMember(result({ state: "permission_limited", data: null }))).toBe(false);
    expect(isIncidentMember(result({ state: "partial" }))).toBe(false);
    expect(isIncidentMember(result({ state: "ok" }))).toBe(false);
    expect(
      isIncidentMember(result({ state: "not_configured", data: null, reasonCode: "compliance_not_started" })),
    ).toBe(false);
  });

  it("treats deployment-defect not_configured (absent route / kill switch) as operational", () => {
    for (const reasonCode of ["capability_missing", "feature_disabled", "service_url_unset"]) {
      expect(isIncidentMember(result({ state: "not_configured", data: null, reasonCode }))).toBe(true);
    }
  });
});

describe("deriveIncidents", () => {
  it("groups one shared transport failure into exactly ONE parent incident", () => {
    const keys = [
      "organizationSummary",
      "schools",
      "learners",
      "seats",
      "participationTrend",
      "rosterHealth",
      "learnersBySchool",
      "districtSped",
      "setupSignals",
      "auditActivity",
    ];
    const incidents = deriveIncidents(keys.map((k) => entry(k, failed())));
    expect(incidents).toHaveLength(1);
    expect(incidents[0].affectedCount).toBe(10);
    expect(incidents[0].affectedSourceKeys).toContain("learners");
    expect(incidents[0].failureDomain).toBe("service:admin");
    expect(incidents[0].customerCategory).toBe("delayed");
    expect(incidents[0].supportReference).toBe("AIVO-DEADBEEF");
    expect(incidents[0].retryable).toBe(true);
    expect(incidents[0].fullyUnavailable).toBe(true);
  });

  it("keeps independent failure domains as separate incidents", () => {
    const incidents = deriveIncidents([
      entry("learners", failed()),
      entry("districtIep", failed({ failureDomain: "service:iepCanonical" })),
    ]);
    expect(incidents).toHaveLength(2);
    expect(new Set(incidents.map((i) => i.failureDomain))).toEqual(
      new Set(["service:admin", "service:iepCanonical"]),
    );
  });

  it("an isolated failure without a domain becomes its own per-source incident", () => {
    const incidents = deriveIncidents([
      entry("districtIep", failed({ failureDomain: undefined })),
    ]);
    expect(incidents).toHaveLength(1);
    expect(incidents[0].failureDomain).toBe("source:districtIep");
    expect(incidents[0].affectedCount).toBe(1);
  });

  it("a healthy bag yields no incidents", () => {
    expect(
      deriveIncidents([
        entry("learners", { state: "ok" }),
        entry("schools", { state: "empty" }),
        entry("compliance", { state: "not_configured", data: null, reasonCode: "compliance_not_started" }),
        entry("districtIep", { state: "permission_limited", data: null }),
      ]),
    ).toHaveLength(0);
  });

  it("stale coverage carries lastSuccessfulAt and honest stale/unavailable counts", () => {
    const incidents = deriveIncidents([
      entry("learners", {
        state: "stale",
        reasonCode: "statement_timeout",
        retryable: true,
        failureDomain: "district-overview",
        snapshotAt: "2026-08-24T11:15:00.000Z",
      }),
      entry("schools", {
        state: "stale",
        reasonCode: "statement_timeout",
        retryable: true,
        failureDomain: "district-overview",
        snapshotAt: "2026-08-24T10:00:00.000Z",
      }),
      entry("auditActivity", {
        state: "unavailable",
        data: null,
        reasonCode: "statement_timeout",
        retryable: true,
        failureDomain: "district-overview",
      }),
    ]);
    expect(incidents).toHaveLength(1);
    const incident = incidents[0];
    expect(incident.showingStale).toBe(true);
    expect(incident.staleCount).toBe(2);
    expect(incident.unavailableCount).toBe(1);
    expect(incident.fullyUnavailable).toBe(false);
    // Newest verified snapshot wins — the banner claims the freshest true age.
    expect(incident.lastSuccessfulAt).toBe("2026-08-24T11:15:00.000Z");
    expect(incident.causeClass).toBe("upstream");
    expect(incident.customerCategory).toBe("delayed");
  });

  it("keeps a stable id across renders of the same ongoing condition", () => {
    const render = () =>
      deriveIncidents([
        entry("learners", failed({ requestId: `req-${Math.random()}` })),
      ])[0].id;
    expect(render()).toBe(render());
  });

  it("non-retryable capability failures project as 'unavailable' with no retry", () => {
    const incidents = deriveIncidents([
      entry("learners", failed({ reasonCode: "capability_missing", retryable: false, state: "not_configured" })),
    ]);
    expect(incidents[0].customerCategory).toBe("unavailable");
    expect(incidents[0].retryable).toBe(false);
    expect(incidents[0].causeClass).toBe("capability");
  });

  it("propagates the largest Retry-After hint", () => {
    const incidents = deriveIncidents([
      entry("learners", failed({ retryAfterMs: 3000 })),
      entry("schools", failed({ retryAfterMs: 9000 })),
    ]);
    expect(incidents[0].retryAfterMs).toBe(9000);
  });

  it("orders the biggest incident first, stably", () => {
    const incidents = deriveIncidents([
      entry("districtIep", failed({ failureDomain: "service:iepCanonical" })),
      entry("learners", failed()),
      entry("schools", failed()),
    ]);
    expect(incidents[0].failureDomain).toBe("service:admin");
    expect(incidents[0].affectedCount).toBe(2);
  });
});

describe("causeClassOf / customerCategoryOf", () => {
  it("maps machine reasons onto the coarse cause classes", () => {
    expect(causeClassOf("connection_refused")).toBe("network");
    expect(causeClassOf("statement_timeout")).toBe("upstream");
    expect(causeClassOf("db_unreachable")).toBe("upstream");
    expect(causeClassOf("circuit_open")).toBe("upstream");
    expect(causeClassOf("capability_missing")).toBe("capability");
    expect(causeClassOf("feature_disabled")).toBe("capability");
    expect(causeClassOf("contract_mismatch")).toBe("contract");
    expect(causeClassOf("http_403")).toBe("auth");
    expect(causeClassOf(undefined)).toBe("unknown");
    expect(causeClassOf("brand_new_reason")).toBe("unknown");
  });

  it("never lets capability/contract failures read as merely delayed", () => {
    expect(customerCategoryOf("capability", true)).toBe("unavailable");
    expect(customerCategoryOf("contract", true)).toBe("unavailable");
    expect(customerCategoryOf("network", true)).toBe("delayed");
    expect(customerCategoryOf("upstream", false)).toBe("unavailable");
  });
});

describe("pageHealthOf", () => {
  const healthy = [
    entry("learners", { state: "ok" }),
    entry("schools", { state: "empty" }),
  ];

  it("all live → current", () => {
    expect(pageHealthOf(healthy, [])).toBe("current");
  });

  it("optional not-configured capability does NOT degrade a healthy page", () => {
    const entries = [
      ...healthy,
      entry("compliance", { state: "not_configured", data: null, reasonCode: "compliance_not_started" }),
    ];
    expect(pageHealthOf(entries, deriveIncidents(entries))).toBe("current");
  });

  it("permission-limited sources do not degrade health", () => {
    const entries = [...healthy, entry("districtIep", { state: "permission_limited", data: null })];
    expect(pageHealthOf(entries, deriveIncidents(entries))).toBe("current");
  });

  it("one hard-failed domain among live sources → degraded (some data delayed)", () => {
    const entries = [...healthy, entry("auditActivity", failed())];
    expect(pageHealthOf(entries, deriveIncidents(entries))).toBe("degraded");
  });

  it("stale coverage with no hard losses → stale_data (showing earlier data)", () => {
    const entries = [
      ...healthy,
      entry("learners2", {
        state: "stale",
        reasonCode: "statement_timeout",
        failureDomain: "district-overview",
        snapshotAt: READ_AT,
      }),
    ];
    expect(pageHealthOf(entries, deriveIncidents(entries))).toBe("stale_data");
  });

  it("everything operational unreadable → unavailable", () => {
    const entries = [
      entry("learners", failed()),
      entry("schools", failed()),
      // Setup + permission states must not rescue the page into 'degraded'.
      entry("compliance", { state: "not_configured", data: null, reasonCode: "compliance_not_started" }),
    ];
    expect(pageHealthOf(entries, deriveIncidents(entries))).toBe("unavailable");
  });

  it("shared outage WITH stale coverage everywhere → stale_data, not unavailable", () => {
    const entries = [
      entry("learners", {
        state: "stale",
        reasonCode: "db_unreachable",
        failureDomain: "district-overview",
        snapshotAt: READ_AT,
      }),
      entry("schools", {
        state: "stale",
        reasonCode: "db_unreachable",
        failureDomain: "district-overview",
        snapshotAt: READ_AT,
      }),
    ];
    expect(pageHealthOf(entries, deriveIncidents(entries))).toBe("stale_data");
  });
});

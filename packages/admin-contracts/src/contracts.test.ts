import { describe, expect, it } from "vitest";
import {
  DEFAULT_PAGE_SIZE, EMPTY_QUERY, parseQuery, serializeQuery, withQueryChange,
  type GridQueryState,
} from "./grid";
import {
  DOWNLOAD_LINK_TTL_MINUTES, EXPORT_POLICIES, exportPolicyFor, mayExport,
} from "./export-policy";
import { highRiskAllowedAfter, RECEIPT_REQUIRED_FIELDS } from "./receipt";
import {
  DISTRICT_CONTROLS, SCHOOL_CONTROLS, computeScore, effectiveStatus,
  isCustomerVisibleTier, type ComplianceControl,
} from "./compliance";
import { ORG_KINDS, ORG_TERM_REFERENCE, orgTermKey } from "./org";
import {
  ADMIN_READ_STATES,
  freshnessOf,
  isAdminReadState,
  isReadable,
  worstState,
} from "./read-state";

describe("grid query state ↔ URL", () => {
  const query: GridQueryState = {
    cursor: "abc123",
    pageSize: 100,
    sort: { columnKey: "name", dir: "desc" },
    filters: [
      { field: "status", op: "eq", value: "active" },
      { field: "school", op: "in", value: ["lincoln", "roosevelt"] },
    ],
    search: "avery",
    tab: "Flagged",
  };

  it("round-trips every field through the URL", () => {
    expect(parseQuery(serializeQuery(query))).toEqual(query);
  });

  it("omits defaults so a fresh grid has a clean URL", () => {
    expect(serializeQuery(EMPTY_QUERY).toString()).toBe("");
  });

  it("parses garbage into the default state rather than throwing", () => {
    const params = new URLSearchParams("sort=name:sideways&f=broken&f=a:notanop:1&size=7");
    const parsed = parseQuery(params);
    expect(parsed.sort).toBeNull();
    expect(parsed.filters).toEqual([]);
    expect(parsed.pageSize).toBe(DEFAULT_PAGE_SIZE);
  });

  it("drops the cursor whenever the query shape changes", () => {
    // Page position is not portable across a different sort or filter set —
    // holding the cursor would show page 4 of a list that no longer exists.
    expect(withQueryChange(query, { search: "b" }).cursor).toBeNull();
    expect(withQueryChange(query, { sort: null }).cursor).toBeNull();
  });
});

describe("export policy matrix (docs 03 + 10)", () => {
  it("requires a reason path on every dataset and step-up on all PII-bearing ones", () => {
    for (const policy of EXPORT_POLICIES) {
      expect(policy.roles.length, `${policy.dataset} has no eligible role`).toBeGreaterThan(0);
    }
    for (const dataset of ["platform.learners", "org.learners", "sped.caseload"] as const) {
      expect(exportPolicyFor(dataset).requiresStepUp, dataset).toBe(true);
      expect(exportPolicyFor(dataset).retentionNotice, dataset).toBe(true);
    }
  });

  it("names the removing policy for every stripped field", () => {
    for (const policy of EXPORT_POLICIES) {
      for (const removed of policy.removedFields) {
        expect(removed.policy.length, `${policy.dataset}.${removed.field}`).toBeGreaterThan(5);
      }
    }
  });

  it("keeps platform datasets away from customer roles and vice versa", () => {
    expect(mayExport("platform.learners", "district_admin")).toBe(false);
    expect(mayExport("org.learners", "super")).toBe(false);
    expect(mayExport("org.learners", "district_admin")).toBe(true);
    expect(mayExport("sped.caseload", "sped_lead")).toBe(true);
    expect(mayExport("school.reports", "sped_lead")).toBe(true);
  });

  it("excludes Customer Care and Engineering from every export dataset", () => {
    for (const policy of EXPORT_POLICIES) {
      expect(policy.roles, policy.dataset).not.toContain("care");
      expect(policy.roles, policy.dataset).not.toContain("engineering");
    }
  });

  it("keeps download links short-lived", () => {
    expect(DOWNLOAD_LINK_TTL_MINUTES).toBeLessThanOrEqual(15);
  });
});

describe("operation receipts (doc 10)", () => {
  it("declares the invariant fields", () => {
    expect(RECEIPT_REQUIRED_FIELDS).toContain("auditStatus");
    expect(RECEIPT_REQUIRED_FIELDS).toContain("operationId");
  });

  it("blocks further high-risk work after an unacknowledged failed audit", () => {
    expect(highRiskAllowedAfter([{ auditStatus: "confirmed" }, { auditStatus: "delayed" }])).toBe(true);
    expect(highRiskAllowedAfter([{ auditStatus: "confirmed" }, { auditStatus: "failed" }])).toBe(false);
    expect(highRiskAllowedAfter([])).toBe(true);
  });
});

describe("compliance models (docs 05–07)", () => {
  const control = (overrides: Partial<ComplianceControl>): ComplianceControl => ({
    id: "x", tier: "district", labelKey: "k", weight: 1, status: "met",
    evidence: [], missingEvidence: [], remediationHref: null, ...overrides,
  });

  it("computes a weighted score with partial credit", () => {
    const score = computeScore([
      control({ status: "met", weight: 2 }),
      control({ status: "partial", weight: 1 }),
      control({ status: "missing", weight: 1 }),
    ]);
    // (2·1 + 1·0.5 + 1·0) / 4 = 62.5 → 63
    expect(score).toBe(63);
  });

  it("returns null — not zero — when nothing is measurable", () => {
    expect(computeScore([])).toBeNull();
    expect(computeScore([control({ status: "excluded" })])).toBeNull();
  });

  it("never lets a control with missing evidence stay green", () => {
    expect(effectiveStatus(control({ status: "met", missingEvidence: ["DPA copy"] }))).toBe("partial");
    expect(effectiveStatus(control({ status: "met" }))).toBe("met");
    expect(effectiveStatus(control({ status: "excluded", missingEvidence: ["x"] }))).toBe("excluded");
  });

  it("hides the platform tier from customer surfaces", () => {
    expect(isCustomerVisibleTier("platform")).toBe(false);
    expect(isCustomerVisibleTier("district")).toBe(true);
    expect(isCustomerVisibleTier("school")).toBe(true);
  });

  it("keeps the district and school control registries distinct and non-empty", () => {
    expect(DISTRICT_CONTROLS.length).toBeGreaterThanOrEqual(16);
    expect(SCHOOL_CONTROLS.length).toBeGreaterThanOrEqual(9);
    const overlap = DISTRICT_CONTROLS.filter((id) => (SCHOOL_CONTROLS as readonly string[]).includes(id));
    expect(overlap).toEqual([]);
  });
});

describe("sponsor terminology (doc 02)", () => {
  it("fills every term slot for every org kind", () => {
    for (const kind of ORG_KINDS) {
      const terms = ORG_TERM_REFERENCE[kind];
      for (const value of Object.values(terms)) expect(value.length).toBeGreaterThan(0);
    }
  });

  it("never labels a sponsor org a school district", () => {
    expect(ORG_TERM_REFERENCE.nonprofit.org).not.toMatch(/district/i);
    expect(ORG_TERM_REFERENCE.foundation.org).not.toMatch(/district/i);
    expect(ORG_TERM_REFERENCE.nonprofit.units).toBe("Programs");
  });

  it("derives stable i18n keys", () => {
    expect(orgTermKey("nonprofit", "units")).toBe("org.term.nonprofit.units");
  });
});

describe("per-source read states (enterprise-admin SPEC §3)", () => {
  it("ranks failure states strictly above data-bearing states", () => {
    expect(worstState("ok", "empty")).toBe("ok");
    expect(worstState("ok", "stale")).toBe("stale");
    expect(worstState("ok", "partial", "unavailable")).toBe("unavailable");
    expect(worstState("empty", "permission_limited")).toBe("permission_limited");
    expect(worstState()).toBe("ok");
  });

  it("treats a truthful empty as readable and a failed read as not", () => {
    // Honesty rule 1: a failed read never renders as 0 — `unavailable` must
    // never be classified as a state a number may render under.
    expect(isReadable("empty")).toBe(true);
    expect(isReadable("ok")).toBe(true);
    expect(isReadable("unavailable")).toBe(false);
    expect(isReadable("permission_limited")).toBe(false);
    expect(isReadable("not_configured")).toBe(false);
  });

  it("maps every state to a freshness badge word", () => {
    for (const state of ADMIN_READ_STATES) {
      expect(["live", "stale", "partial", "estimated", "unavailable"]).toContain(
        freshnessOf(state),
      );
    }
    expect(freshnessOf("empty")).toBe("live");
    expect(freshnessOf("not_configured")).toBe("unavailable");
  });

  it("guards unknown strings", () => {
    expect(isAdminReadState("ok")).toBe(true);
    expect(isAdminReadState("zeroed")).toBe(false);
  });
});

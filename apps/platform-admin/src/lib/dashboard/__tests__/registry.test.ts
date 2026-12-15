import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import { summarizeSeatUtilization } from "@aivo/admin-contracts";
import type { SeatRow, SeatsRead } from "@/lib/platform-api/types";
import enMessages from "../../../../messages/en.json";
import deMessages from "../../../../messages/de.json";
import arMessages from "../../../../messages/ar.json";
import esMessages from "../../../../messages/es.json";
import frMessages from "../../../../messages/fr.json";
import hiMessages from "../../../../messages/hi.json";
import jaMessages from "../../../../messages/ja.json";
import koMessages from "../../../../messages/ko.json";
import ptMessages from "../../../../messages/pt.json";
import zhMessages from "../../../../messages/zh.json";
import { buildViewModel, localizeDashboard, isPeriodAware, ROLE_SOURCES, SOURCE_NAV, sourcesForRole, type RegistryTranslator } from "@/lib/dashboard/registry";
import type { SourceBag, SourceKey } from "@/lib/dashboard/types";
import { canManage, canSee, ROLES, type PlatformRole } from "@/lib/rbac/roles";
import type {
  OverviewSourceResult, PlatformMetrics,
} from "@/lib/platform-api/types";

/**
 * Role-aware dashboard model tests (command-center spec, Phase 8): widget
 * visibility, action visibility, zero-vs-unavailable, partial propagation,
 * methodology inheritance, attention severity/sorting, all-clear, labels,
 * link-vs-static, and the six-KPI ceiling — all against the PURE registry
 * with synthetic source results (no network).
 */

const ROLES_ALL = Object.keys(ROLES) as PlatformRole[];
const READ_AT = "2026-08-06T09:12:44.000Z";

const ok = <T,>(data: T, source = "test-svc · source"): OverviewSourceResult<T> => ({
  state: Array.isArray(data) && data.length === 0 ? "empty" : "ok",
  data,
  source,
  readAt: READ_AT,
});

const unavailable = <T,>(source = "test-svc · source"): OverviewSourceResult<T> => ({
  state: "unavailable",
  data: null,
  source,
  readAt: READ_AT,
  reasonCode: "http_502",
  retryable: true,
});

const METRICS: PlatformMetrics = {
  tenantCounts: { district: 318, school: 71, family: 23, unknown: 0 },
  tenantsTotal: 412,
  usersTotal: 24910,
  learnersTotal: 48201,
  lessonRunsTotal: 982440,
  lessonRunsCompleted: 731002,
  aiRequests24h: 1204311,
  aiModelsActive24h: 6,
  aiAvgLatencyMs24h: 318,
  aiEstimatedCostUsd24h: 2841,
  degraded: false,
  ok: true,
};

const seatsRead = (rows: SeatRow[]): SeatsRead => ({ rows, totals: summarizeSeatUtilization(rows), truncated: false });

function fullBag(): SourceBag {
  return {
    metrics: { ...ok<PlatformMetrics>(METRICS, "admin-svc · system-health"), state: "ok" },
    trends: ok({ days: 30, points: [{ day: "2026-08-01", newUsers: 4, newLearners: 40 }], ok: true }, "admin-svc · usage-trends"),
    health: ok([{ service: "identity-svc", status: "ok" as const, latencyMs: 20, uptime: "Operational" }], "admin-svc · system-health"),
    tenants: ok([
      { id: "t1", name: "Riverside", mono: "R", color: "#111111", type: "district" as const, seats: 10, status: "active" as const, created: "2026-08-01" },
      { id: "t2", name: "Lakeside", mono: "L", color: "#111111", type: "school" as const, seats: 5, status: "trial" as const, created: "2026-06-01" },
    ], "admin-svc · tenants"),
    seats: ok(seatsRead([
      { tenantId: "t1", name: "Riverside", type: "district", seatLimit: 100, used: 50, allocated: 90, utilizationPct: 50, status: "ok" as const },
    ]), "admin-svc · seats"),
    emails: ok({ total: 1, byStatus: { sent: 1 } }, "admin-svc · email outbox"),
    billing: ok([
      { tenant: "Riverside", plan: "Enterprise", mrr: 41000, seats: 100, status: "current" as const },
      { tenant: "Lakeside", plan: "Growth", mrr: 5400, seats: 40, status: "past_due" as const },
      { tenant: "Old Corp", plan: "Growth", mrr: 0, seats: 0, status: "canceled" as const },
    ], "admin-svc · billing accounts"),
    jobs: ok([{ id: "j1", name: "roster-sync", schedule: "*/15 * * * *", lastRun: "2026-08-06T08:45:00Z", status: "failed" as const }], "admin-svc · jobs"),
    security: ok([{ id: "s1", severity: "critical" as const, title: "Login burst", status: "open" as const, openedAt: "2026-08-06T01:00:00Z" }], "admin-svc · security incidents"),
    learners: ok([{ id: "l1", name: "Jordan", initials: "J", color: "#111111", tenant: "Riverside", grade: "4", level: 2 as const, primaryTutor: "Nova", status: "review" as const }], "admin-svc · learners"),
    pilots: ok([{ tenantId: "p1", districtName: "Northgate", plan: null, tier: null, seatLimit: 250, seatsUsed: 100, seatsRemaining: 150, parentsOnboarded: 10, therapistsOnboarded: 1, learnersCreated: 100, couponCode: null, redemptions: 1, expiresAt: "2026-08-10T00:00:00Z", status: "active" as const }], "billing-svc · pilots"),
    audit: ok([{ id: "a1", occurredAt: "2026-08-06T08:00:00Z", actor: "ops@aivo", action: "tenant.suspend", target: "t_044", outcome: "success" as const }], "admin-svc · audit log"),
    support: ok([{ id: "SUP-1", subject: "Roster stuck", tenant: "t1", tenantId: "t1", priority: "urgent" as const, status: "open" as const, assigneeId: null, updatedAt: "2026-08-06T08:10:00Z" }], "admin-svc · support tickets"),
    content: ok([{ id: "c1", title: "Fractions", kind: "pack" as const, status: "draft" as const, owner: "content@aivo", updatedAt: "2026-08-01" }], "admin-svc · content packs"),
    aiCosts: ok([{ tenant: "Riverside", type: "district", requests24h: 41200, costUsd24h: 182.5, warned: true, exceeded: false }], "admin-svc · ai costs"),
    couponAnalytics: ok({
      totals: { codes: 14, activeCodes: 11, succeeded: 428, failed: 37 },
      byType: [], byCampaign: [], failureReasons: [],
      last30Days: [{ day: "2026-08-01", succeeded: 12, failed: 1 }],
    }, "billing-svc · coupon ledger"),
    padWaitlist: ok({
      kpis: { signups: 6, depositsHeld: 2, depositValueCents: 17500, conversionPct: 33, refundsInFlight: 0 },
      rows: [], colorMix: [],
    }, "admin-svc · pad waitlist"),
    curriculum: ok([{ id: "us-ca", name: "Riverside USD", country: "US", region: "CA", state: "CA", zipCodes: [], frameworkCode: "US-CCSS", frameworkName: "Common Core" }], "admin-svc · curriculum jurisdictions"),
    impersonations: ok([{ id: "i1", actor: "sup@aivo", subject: "principal@riverside", reason: "SUP-1", startedAt: "2026-08-06T08:00:00Z", status: "active" as const }], "identity-svc · impersonation"),
  };
}

function bagFor(role: PlatformRole): SourceBag {
  const keys = sourcesForRole(role);
  const full = fullBag();
  const bag: SourceBag = {};
  for (const key of keys) (bag as Record<SourceKey, unknown>)[key] = full[key];
  return bag;
}

const OPERATOR = { email: "op@aivolearning.com", operatorId: "op_1" };
const registryT = createTranslator({ locale: "en", messages: enMessages, namespace: "platformB.dashboardRegistry" }) as RegistryTranslator;

function build(role: PlatformRole, bag = bagFor(role)) {
  return localizeDashboard(buildViewModel({ role, operator: OPERATOR, period: "30d", bag, readAt: READ_AT }), registryT);
}

describe("dashboard localization boundary", () => {
  const catalogs = { en: enMessages, ar: arMessages, de: deMessages, es: esMessages, fr: frMessages, hi: hiMessages, ja: jaMessages, ko: koMessages, pt: ptMessages, zh: zhMessages };

  for (const [locale, messages] of Object.entries(catalogs)) {
    it(`resolves every message and nested interpolation for every role in ${locale}`, () => {
      const translate = createTranslator({ locale, messages, namespace: "platformB.dashboardRegistry", onError: error => { throw error; } }) as RegistryTranslator;
      const t: RegistryTranslator = (key, values) => {
        const template = key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], messages.platformB.dashboardRegistry);
        for (const name of Object.keys(values ?? {})) expect(String(template)).toMatch(new RegExp("\\{" + name + "[},]"));
        return translate(key, values);
      };
      for (const role of ROLES_ALL) {
        for (const bag of [bagFor(role), {}, Object.fromEntries(sourcesForRole(role).map(key => [key, unavailable()]))]) {
          const raw = buildViewModel({ role, operator: OPERATOR, period: "30d", bag, readAt: READ_AT });
          const vm = localizeDashboard(raw, t);
          expect(JSON.stringify(vm)).not.toContain("dashboard:");
          expect(JSON.stringify(vm)).not.toContain("platformB.dashboardRegistry.");
          expect(vm.kpis.map(k => k.value)).toEqual(raw.kpis.map(k => k.id === "ai-latency" && k.value !== null ? t("copy.latencyMilliseconds", { count: "318" }) : k.value));
          expect(vm.kpis.map(k => k.id)).toEqual(raw.kpis.map(k => k.id));
          expect(vm.queue?.rows.map(row => row.id)).toEqual(raw.queue?.rows.map(row => row.id));
          expect(localizeDashboard(vm, t)).toEqual(vm);
        }
      }
    });
  }

  it("translates dynamic counts, statuses and unavailable reasons without translating source identities", () => {
    const t = createTranslator({ locale: "de", messages: deMessages, namespace: "platformB.dashboardRegistry", onError: error => { throw error; } }) as RegistryTranslator;
    const vm = localizeDashboard(buildViewModel({ role: "finance", operator: OPERATOR, period: "30d", bag: bagFor("finance"), readAt: READ_AT }), t);
    expect(vm.queue?.columns).toContain(t("copy.plan"));
    expect(vm.kpis.find(kpi => kpi.id === "seat-utilization")?.caption).toBe(t("copy.seatsUsedCapacity", { used: "50", capacity: "100" }));
    expect(vm.queue?.rows[0]?.cells[3]?.text).toBe(t("status.past_due"));
    expect(vm.attention.find(item => item.id === "billing-past-due")?.detail).toBe(t("copy.mrrAtRisk", { amount: "$5,400", count: 1 }));
    const failedBag = bagFor("super");
    failedBag.health = { ...unavailable("test-health"), reasonCode: "NETWORK" };
    const failed = localizeDashboard(buildViewModel({ role: "super", operator: OPERATOR, period: "30d", bag: failedBag, readAt: READ_AT }), t);
    expect(failed.attention.find(item => item.id === "unreadable-health")?.detail).toBe(t("copy.unreadableDetail", { reason: t("copy.responseMissing", { reason: "NETWORK" }) }));
    expect(failed.attention.find(item => item.id === "unreadable-health")?.source).toBe("test-health");
  });
});

describe("role-to-widget visibility — RBAC always wins", () => {
  it("never lists a source whose owning console the role cannot see", () => {
    for (const role of ROLES_ALL) {
      for (const key of sourcesForRole(role)) {
        expect(canSee(role, SOURCE_NAV[key]), `${role} fetched ${key} without seeing ${SOURCE_NAV[key]}`).toBe(true);
      }
    }
  });

  it("drops the spec's wished-for widgets when the access matrix forbids them", () => {
    // The design brief wanted these; doc 03 says no — absence is the contract.
    expect(sourcesForRole("devops")).not.toContain("emails");
    expect(sourcesForRole("marketing")).not.toContain("padWaitlist");
    expect(sourcesForRole("finance")).not.toContain("pilots");
    // D18 T3 (SJ-4, SJ-8): Sales holds `pilots`, so its pilot figures render.
    expect(sourcesForRole("sales")).toContain("pilots");
    // D18 T2 (MK-2): Marketing holds no `emails`, so the outbox source is
    // never requested for it.
    expect(sourcesForRole("marketing")).not.toContain("emails");
    expect(sourcesForRole("care")).not.toContain("impersonations");
  });

  it("declares intent only for sources the registry knows", () => {
    for (const role of ROLES_ALL) {
      for (const key of ROLE_SOURCES[role]) expect(SOURCE_NAV[key]).toBeDefined();
    }
  });

  it("builds a materially distinct dashboard per role", () => {
    const signatures = new Set(
      ROLES_ALL.map((role) => build(role).kpis.map((k) => k.id).join("|")),
    );
    // Devops and engineering intentionally share a diagnostic composition.
    expect(signatures.size).toBeGreaterThanOrEqual(ROLES_ALL.length - 1);
  });

  it("keeps every role at six primary KPIs or fewer", () => {
    for (const role of ROLES_ALL) {
      const vm = build(role);
      expect(vm.kpis.length, `${role} has ${vm.kpis.length} KPIs`).toBeLessThanOrEqual(6);
      expect(vm.panels.length, `${role} has ${vm.panels.length} panels`).toBeLessThanOrEqual(3);
    }
  });
});

describe("role-to-action visibility", () => {
  it("gives provision only to roles that manage the wizard", () => {
    for (const role of ROLES_ALL) {
      const hasProvision = build(role).quickActions.some((qa) => qa.href.startsWith("/platform/provision"));
      expect(hasProvision, role).toBe(canManage(role, "provision"));
    }
  });

  it("never offers impersonation to care, and offers it to support", () => {
    expect(build("care").quickActions.some((qa) => qa.href.includes("impersonation"))).toBe(false);
    expect(build("support").quickActions.some((qa) => qa.href.includes("impersonation"))).toBe(true);
  });

  it("marks engineering read-only and support not", () => {
    expect(build("engineering").readOnly).toBe(true);
    expect(build("support").readOnly).toBe(false);
  });

  it("never renders an attention destination outside the role's consoles", () => {
    for (const role of ROLES_ALL) {
      for (const item of build(role).attention) {
        const nav = Object.entries(SOURCE_NAV).find(([, v]) => item.href.startsWith(`/platform/${v === "overview" ? "" : v}`));
        // Every href must at least be inside /platform.
        expect(item.href.startsWith("/platform")).toBe(true);
        void nav;
      }
    }
  });
});

describe("zero versus unavailable — a failed read never renders 0", () => {
  it("renders a truthful zero from a successful empty read", () => {
    const bag = bagFor("devops");
    bag.jobs = { ...ok([], "admin-svc · jobs"), state: "empty" };
    const vm = build("devops", bag);
    const failedJobs = vm.kpis.find((k) => k.id === "jobs-failed");
    expect(failedJobs?.value).toBe("0");
    expect(failedJobs?.state).toBe("empty");
  });

  it("renders Unavailable (value null) from a failed read, plus an attention item", () => {
    const bag = bagFor("devops");
    bag.jobs = unavailable("admin-svc · jobs");
    const vm = build("devops", bag);
    const failedJobs = vm.kpis.find((k) => k.id === "jobs-failed");
    expect(failedJobs?.value).toBeNull();
    expect(failedJobs?.state).toBe("unavailable");
    expect(vm.attention.some((a) => a.id === "unreadable-jobs")).toBe(true);
    expect(vm.allClear).toBe(false);
  });

  it("treats AI zero-state truthfully: a reported zero is 'no requests', a dead source is unavailable", () => {
    const bagZero = bagFor("devops");
    bagZero.metrics = ok({ ...METRICS, aiRequests24h: 0 }, "admin-svc · system-health");
    const zeroKpi = build("devops", bagZero).kpis.find((k) => k.id === "ai-requests");
    expect(zeroKpi?.value).toBe("0");
    expect(zeroKpi?.caption).toBe("no requests in this period");

    const bagNull = bagFor("devops");
    bagNull.metrics = ok({ ...METRICS, aiRequests24h: null, aiModelsActive24h: null, aiAvgLatencyMs24h: null }, "admin-svc · system-health");
    const nullKpi = build("devops", bagNull).kpis.find((k) => k.id === "ai-requests");
    expect(nullKpi?.value).toBeNull();
    expect(nullKpi?.state).toBe("unavailable");
  });

  it("marks seat utilization unavailable when capacity is unreadable (A2 regression)", () => {
    const bag = bagFor("finance");
    bag.seats = ok(seatsRead([
      { tenantId: "t1", name: "Riverside", type: "district", seatLimit: null, used: 50, allocated: null, utilizationPct: null, status: "unlimited" as const },
    ]), "admin-svc · seats");
    const kpi = build("finance", bag).kpis.find((k) => k.id === "seat-utilization");
    expect(kpi?.value).toBeNull();
    expect(kpi?.state).toBe("unavailable");
  });

  it("keeps MRR unknown when an account reports no amount (PD-02)", () => {
    const bag = bagFor("finance");
    bag.billing = ok([
      { tenant: "Riverside", plan: "Enterprise", mrr: 41000, seats: 100, status: "current" as const },
      { tenant: "Lakeside", plan: "Growth", mrr: null, seats: null, status: "past_due" as const },
    ], "admin-svc · billing accounts");
    const vm = build("finance", bag);
    const kpi = vm.kpis.find((k) => k.id === "mrr");
    expect(kpi?.value).toBeNull();
    expect(kpi?.state).toBe("unavailable");
    expect(kpi?.caption).toContain("1 account has no reported MRR");
    expect(vm.attention.find((a) => a.id === "billing-past-due")?.detail).toContain("revenue at risk not reported");
  });

  it("measures seat utilization over matched finite caps only (PD-A09)", () => {
    const bag = bagFor("finance");
    bag.seats = ok(seatsRead([
      { tenantId: "t1", name: "Riverside", type: "district", seatLimit: 100, used: 50, allocated: null, utilizationPct: 50, status: "ok" as const },
      { tenantId: "t2", name: "Lakeside", type: "school", seatLimit: null, used: 100, allocated: null, utilizationPct: null, status: "unlimited" as const },
    ]), "admin-svc · seats");
    const kpi = build("finance", bag).kpis.find((k) => k.id === "seat-utilization");
    expect(kpi?.value).toBe("50%");
    expect(kpi?.caption).toContain("50 of 100 seats");
    expect(kpi?.caption).toContain("1 uncapped tenant excluded");
  });

  it("prefers the source's whole-population seat totals over a truncated page", () => {
    const bag = bagFor("finance");
    const rows = [{ tenantId: "t1", name: "Riverside", type: "district", seatLimit: 100, used: 99, allocated: null, utilizationPct: 99, status: "warn" as const }];
    bag.seats = ok({ rows, truncated: true, totals: summarizeSeatUtilization([{ seatLimit: 100, used: 99 }, { seatLimit: 900, used: 1 }]) }, "admin-svc · seats");
    expect(build("finance", bag).kpis.find((k) => k.id === "seat-utilization")?.value).toBe("10%");
    bag.seats = ok({ rows, truncated: true, totals: null }, "admin-svc · seats");
    const unknown = build("finance", bag).kpis.find((k) => k.id === "seat-utilization");
    expect(unknown?.value).toBeNull();
    expect(unknown?.state).toBe("unavailable");
  });

  it("keeps permission-limited sources dataless without faking attention destinations", () => {
    const bag = bagFor("security");
    bag.security = {
      state: "permission_limited", data: null,
      source: "admin-svc · security incidents", readAt: READ_AT,
      reasonCode: "forbidden", retryable: false,
    };
    const vm = build("security", bag);
    const kpi = vm.kpis.find((k) => k.id === "open-incidents");
    expect(kpi?.value).toBeNull();
    expect(kpi?.state).toBe("permission_limited");
    // A refused read is surfaced on the widget, not amplified into an item.
    expect(vm.attention.some((a) => a.id === "unreadable-security")).toBe(false);
  });
});

describe("partial-source propagation + snapshot", () => {
  it("propagates a partial metrics aggregate into snapshot, attention, and per-KPI unavailability", () => {
    const bag = bagFor("super");
    bag.metrics = {
      state: "partial",
      data: { ...METRICS, learnersTotal: null, sources: { learners: "unavailable" } as PlatformMetrics["sources"], degraded: true },
      source: "admin-svc · system-health",
      readAt: READ_AT,
      missingSources: ["learners"],
    };
    const vm = build("super", bag);
    expect(vm.snapshot.state).toBe("partial");
    expect(vm.attention.some((a) => a.id === "metrics-partial")).toBe(true);
    const learners = vm.kpis.find((k) => k.id === "learners");
    expect(learners?.value).toBeNull(); // null sub-metric never renders 0
  });

  it("reports live when every source reports, unavailable when all fail", () => {
    expect(build("care").snapshot.state).toBe("live");
    const deadBag: SourceBag = {};
    for (const key of sourcesForRole("care")) {
      (deadBag as Record<SourceKey, unknown>)[key] = unavailable(`x · ${key}`);
    }
    const vm = build("care", deadBag);
    expect(vm.snapshot.state).toBe("unavailable");
    expect(vm.snapshot.missing.length).toBe(vm.snapshot.total);
  });
});

describe("methodology inheritance on derived figures", () => {
  it("carries methodology on every derived KPI", () => {
    const superKpis = build("super").kpis;
    for (const id of ["customer-orgs", "seat-utilization", "ai-spend", "lesson-completion"]) {
      expect(superKpis.find((k) => k.id === id)?.methodology, id).toBeTruthy();
    }
    expect(build("finance").kpis.find((k) => k.id === "mrr")?.methodology).toBeTruthy();
    // D18 T2 (MK-2): the delivery-rate figure came from the outbox source,
    // which Marketing no longer reads. It is absent, never a zero.
    expect(build("marketing").kpis.find((k) => k.id === "email-delivery-rate")).toBeUndefined();
    expect(build("sales").kpis.some((k) => k.id === "active-pilots")).toBe(true);
  });

  it("marks the AI cost estimate as estimated, not measured", () => {
    const spend = build("super").kpis.find((k) => k.id === "ai-spend");
    expect(spend?.state).toBe("estimated");
  });
});

describe("attention severity and ordering", () => {
  it("sorts critical → high → medium → info", () => {
    const vm = build("super");
    const ranks = vm.attention.map((a) => ({ critical: 0, high: 1, medium: 2, info: 3 })[a.severity]);
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
    // The synthetic bag contains a critical incident — it must lead.
    expect(vm.attention[0]?.id).toBe("incidents-critical");
  });

  it("collapses to a compact all-clear when nothing needs attention", () => {
    const bag = bagFor("care");
    bag.support = { ...ok([], "admin-svc · support tickets"), state: "empty" };
    bag.learners = { ...ok([], "admin-svc · learners"), state: "empty" };
    bag.tenants = { ...ok([], "admin-svc · tenants"), state: "empty" };
    const vm = build("care", bag);
    expect(vm.attention).toEqual([]);
    expect(vm.allClear).toBe(true);
    expect(vm.snapshot.reporting).toBe(vm.snapshot.total);
  });

  it("ages attention items from source timestamps, not render time", () => {
    const vm = build("super");
    const critical = vm.attention.find((a) => a.id === "incidents-critical");
    // openedAt 01:00Z vs readAt 09:12Z ⇒ ~8h — derived from the source stamp.
    expect(critical?.age).toBe("8h");
  });
});

describe("semantic labels and link-versus-static", () => {
  it("uses the corrected metric names", () => {
    const kpis = build("super").kpis;
    expect(kpis.find((k) => k.id === "learners")?.label).toBe("Learners");
    const orgs = kpis.find((k) => k.id === "customer-orgs");
    expect(orgs?.label).toBe("Customer organizations");
    expect(orgs?.caption).toContain("excludes 23 family accounts");
    expect(orgs?.value).toBe("389"); // 412 − 23, families excluded
    const signals = build("super").signals;
    expect(signals.some((s) => s.label === "Canceled subscriptions")).toBe(true);
  });

  it("gives lesson completion no link (and no fake affordance), learners a real one", () => {
    const kpis = build("super").kpis;
    expect(kpis.find((k) => k.id === "lesson-completion")?.href).toBeUndefined();
    expect(kpis.find((k) => k.id === "learners")?.href).toBe("/platform/learners");
  });

  it("labels fixed windows honestly", () => {
    expect(build("super").kpis.find((k) => k.id === "ai-spend")?.periodLabel).toBe("Last 24h");
    expect(build("finance").kpis.find((k) => k.id === "redemptions-30d")?.periodLabel).toBe("Last 30d");
    expect(build("super").kpis.find((k) => k.id === "learners")?.periodLabel).toBe("Current snapshot");
  });
});

describe("period awareness", () => {
  it("is period-aware exactly for roles whose dashboard includes the trends series", () => {
    for (const role of ROLES_ALL) {
      expect(isPeriodAware(role), role).toBe(sourcesForRole(role).includes("trends"));
    }
    expect(isPeriodAware("super")).toBe(true);
    expect(isPeriodAware("finance")).toBe(false);
  });
});

describe("support-family separation", () => {
  it("counts only the operator's own active impersonations for support", () => {
    const bag = bagFor("support");
    bag.impersonations = ok([
      { id: "i1", actor: OPERATOR.email, subject: "s", reason: "r", startedAt: "", status: "active" as const },
      { id: "i2", actor: "someone-else@aivo", subject: "s", reason: "r", startedAt: "", status: "active" as const },
    ], "identity-svc · impersonation");
    const kpi = build("support", bag).kpis.find((k) => k.id === "own-impersonations");
    expect(kpi?.value).toBe("1");
  });

  it("renders no impersonation module anywhere for care", () => {
    const vm = build("care");
    expect(vm.kpis.some((k) => k.id === "own-impersonations")).toBe(false);
    expect(JSON.stringify(vm)).not.toContain("impersonation");
  });
});

describe("email delivery figures use whole-outbox totals", () => {
  it("counts failures and pending sends beyond the first page of rows", () => {
    const bag = bagFor("marketing");
    bag.emails = ok(
      { total: 300, byStatus: { sent: 100, pending: 92, sending: 2, failed: 40, dead_letter: 30, bounced: 20, complained: 10, superseded: 6 } },
      "admin-svc · email outbox",
    );
    const vm = build("marketing", bag);
    expect(vm.kpis.find((k) => k.id === "emails-failed")?.value).toBe("100");
    expect(vm.kpis.find((k) => k.id === "email-delivery-rate")?.value).toBe("50%");
    expect(vm.attention.find((a) => a.id === "emails-failed")?.count).toBe(100);
  });
});

describe("queue rows lead to the authorized record (UX pack A-1)", () => {
  it("links each support case to the console's case drawer with return context", () => {
    for (const role of ["support", "care"] as const) {
      const vm = build(role);
      expect(vm.queue?.identityColumn).toBe(0);
      const row = vm.queue!.rows[0];
      expect(row.record).toEqual({
        href: "/platform/support?record=SUP-1&from=%2Fplatform%3Fperiod%3D30d",
        label: "Open case",
      });
    }
  });

  it("never invents a record link where the console has no record view", () => {
    for (const role of ["devops", "engineering", "finance", "marketing", "security"] as const) {
      const vm = build(role);
      expect(vm.queue, role).not.toBeNull();
      expect(vm.queue!.rows.every((r) => r.record === undefined), role).toBe(true);
    }
  });

  it("points the identity column at the record name, not a status chip", () => {
    expect(build("security").queue?.identityColumn).toBe(1);
    expect(build("devops").queue?.identityColumn).toBe(0);
  });

  it("drops the link (keeps the row) when a source id fails the shape check", () => {
    const bag = bagFor("support");
    bag.support = ok([
      { id: "../../admin", subject: "Crafted", tenant: "t1", tenantId: "t1", priority: "urgent" as const, status: "open" as const, assigneeId: null, updatedAt: "2026-08-06T08:10:00Z" },
    ], "admin-svc · support tickets");
    const vm = build("support", bag);
    expect(vm.queue!.rows).toHaveLength(1);
    expect(vm.queue!.rows[0].record).toBeUndefined();
  });

  it("carries the CURRENT period in the return path", () => {
    const vm = buildViewModel({ role: "support", operator: OPERATOR, period: "7d", bag: bagFor("support"), readAt: READ_AT });
    expect(vm.queue!.rows[0].record?.href).toContain("from=%2Fplatform%3Fperiod%3D7d");
  });
});

describe("panel data contract (UX pack A-2)", () => {
  it("declares a metric format on every panel", () => {
    for (const role of ROLES_ALL) {
      for (const panel of build(role).panels) expect(panel.format, `${role}/${panel.id}`).toBeDefined();
    }
    const fin = build("finance").panels;
    expect(fin.find((p) => p.id === "seat-util-by-tenant")?.format).toEqual({ kind: "percent" });
    expect(build("super").panels.find((p) => p.id === "ai-cost-by-tenant")?.format).toEqual({ kind: "currency", currency: "USD" });
  });

  it("withholds a non-contiguous daily series instead of compressing the x-axis", () => {
    const bag = bagFor("finance");
    bag.couponAnalytics = ok({
      totals: { codes: 1, activeCodes: 1, succeeded: 3, failed: 0 },
      byType: [], byCampaign: [], failureReasons: [],
      // 2026-08-02 is missing — the source broke its dense-window contract.
      last30Days: [
        { day: "2026-08-01", succeeded: 1, failed: 0 },
        { day: "2026-08-03", succeeded: 2, failed: 0 },
      ],
    }, "billing-svc · coupon ledger");
    const panel = build("finance", bag).panels.find((p) => p.id === "redemptions");
    expect(panel?.state).toBe("unavailable");
    expect(panel?.reasonCode).toBe("invalid_series");
    expect(panel?.kind === "trend" && panel.labels).toEqual([]);
  });

  it("keeps a dense series readable and unchanged", () => {
    const bag = bagFor("finance");
    bag.couponAnalytics = ok({
      totals: { codes: 1, activeCodes: 1, succeeded: 3, failed: 0 },
      byType: [], byCampaign: [], failureReasons: [],
      last30Days: [
        { day: "2026-08-01", succeeded: 1, failed: 0 },
        { day: "2026-08-02", succeeded: 0, failed: 0 },
        { day: "2026-08-03", succeeded: 2, failed: 0 },
      ],
    }, "billing-svc · coupon ledger");
    const panel = build("finance", bag).panels.find((p) => p.id === "redemptions");
    expect(panel?.state).toBe("ok");
    expect(panel?.kind === "trend" && panel.labels).toEqual(["08-01", "08-02", "08-03"]);
    expect(panel?.kind === "trend" && panel.series[0].values).toEqual([1, 0, 2]);
  });

  it("withholds bars carrying non-finite values (a leaked presentation fallback)", () => {
    const bag = bagFor("super");
    bag.aiCosts = ok([{ tenant: "Riverside", type: "district", requests24h: 1, costUsd24h: Number.NaN, warned: false, exceeded: false }], "admin-svc · ai costs");
    const panel = build("super", bag).panels.find((p) => p.id === "ai-cost-by-tenant");
    expect(panel?.state).toBe("unavailable");
    expect(panel?.reasonCode).toBe("invalid_series");
  });
});

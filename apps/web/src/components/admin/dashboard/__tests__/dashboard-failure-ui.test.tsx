// @vitest-environment jsdom
/**
 * Rendered-DOM contract for the redesigned failure model (WS-B/C/D/E/H/I).
 *
 * Renders the REAL AdminDashboardShell (server components resolved, client
 * islands rendered through NextIntlClientProvider) for each scenario and
 * asserts on the HTML the customer receives:
 *   - one shared transport failure → exactly ONE incident banner, zero
 *     warning rows;
 *   - customer DOM never contains internal identifiers (admin-svc,
 *     district_mastery_daily, integration_connections, district_activity_log);
 *   - unreadable panels never say "No observations";
 *   - period=7d stays labeled 7 days during failure;
 *   - successful empty zeros render; failed reads never render zero;
 *   - stale values are visibly stale ("Data from ...");
 *   - optional not-configured compliance leaves a healthy page current.
 */
import { describe, expect, it, vi } from "vitest";
import React, { cloneElement, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../../../../../messages/en.json";
import { buildViewModel } from "@/lib/admin-dashboard/registry";
import type { DistrictSourceBag } from "@/lib/admin-dashboard/sources/district";
import {
  IEP_OK,
  READ_AT,
  liveBag,
  ok,
  orgScope,
  outageBag,
  staleBag,
} from "@/lib/admin-dashboard/__tests__/fixtures";

vi.mock("next-intl/server", async () => {
  const { createTranslator, createFormatter } = await vi.importActual<typeof import("next-intl")>("next-intl");
  const messages = (await import("../../../../../messages/en.json")).default;
  return {
    getLocale: async () => "en",
    getTranslations: async () =>
      createTranslator({
        locale: "en",
        messages: messages as never,
        onError(error: Error) {
          throw error; // a missing key is a build break, not a fallback
        },
      }),
    getFormatter: async () => createFormatter({ locale: "en", timeZone: "UTC" }),
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={typeof href === "string" ? href : "#"} {...rest}>
      {children}
    </a>
  ),
}));

import { AdminDashboardShell } from "../AdminDashboardShell";

/** Recursively invoke async server components so react-dom/server can render the tree. */
async function resolveAsync(node: unknown): Promise<React.ReactNode> {
  if (Array.isArray(node)) {
    return Promise.all(node.map(resolveAsync)) as Promise<React.ReactNode>;
  }
  if (!isValidElement(node)) return node as React.ReactNode;
  const el = node as React.ReactElement<Record<string, unknown>>;
  const type = el.type as unknown;
  if (typeof type === "function" && (type as { constructor: { name: string } }).constructor.name === "AsyncFunction") {
    const rendered = await (type as (props: unknown) => Promise<React.ReactNode>)(el.props);
    return resolveAsync(rendered);
  }
  const children = (el.props as { children?: unknown }).children;
  if (children === undefined) return el;
  const resolved = await resolveAsync(children);
  return cloneElement(el, undefined, resolved);
}

async function renderShell(bag: DistrictSourceBag, period: "7d" | "30d" = "30d"): Promise<string> {
  const vm = buildViewModel({ role: "district_admin", scope: orgScope, period, bag, readAt: READ_AT });
  const tree = await resolveAsync(<AdminDashboardShell vm={vm} />);
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages as never}>
      {tree}
    </NextIntlClientProvider>,
  );
}

const BANNED_INTERNALS = [
  "admin-svc",
  "district_mastery_daily",
  "integration_connections",
  "district_activity_log",
  "iep-svc",
  "service:admin",
  "connection_refused",
];

describe("shared transport failure (period=7d)", () => {
  it("renders ONE incident banner, zero warning rows, no internals, 7-day label intact", async () => {
    const html = await renderShell(outageBag(), "7d");

    // Exactly one operational incident banner.
    const bannerCount = html.split("District data is temporarily unavailable").length - 1;
    expect(bannerCount).toBe(1);
    // No per-source warning wall: the district-priorities region carries the
    // paused-checks note, not warning rows.
    expect(html).not.toContain("unreadable-");
    const warningRows = html.match(/data-severity="(?:critical|warning)"/g)?.length ?? 0;
    expect(warningRows).toBe(0);

    // Customer DOM contains no internal identifiers.
    for (const banned of BANNED_INTERNALS) {
      expect(html, `DOM must not contain ${banned}`).not.toContain(banned);
    }

    // Failed panels never claim "No observations".
    expect(html).not.toContain("No observations");

    // The requested 7-day context survives the failure.
    expect(html).toContain("7 days");

    // Support reference and a REAL retry control are offered.
    expect(html).toContain("AIVO-2481ABCD");
    expect(html).toContain("Retry now");

    // The independent IEP figure stays live with its number.
    expect(html).toContain("5");

    // Failed KPI cards collapse into ONE paused block, not repeated cards.
    expect(html).toContain("Key figures are paused during the interruption.");

    // The header keeps the real district name (identity ≠ analytics).
    expect(html).toContain("Riverbend Unified School District");
  });
});

describe("shared outage with last-known-good data", () => {
  it("stale values render WITH visible stamps and health says earlier data", async () => {
    const html = await renderShell(staleBag());
    expect(html).toContain("12,847"); // the verified value still shows
    expect(html).toContain("Data from"); // visibly stale (WS-D rule 2)
    expect(html).toContain("Showing earlier data");
    expect(html).toContain("Today&#x27;s data is running behind");
    for (const banned of BANNED_INTERNALS) {
      expect(html).not.toContain(banned);
    }
  });
});

describe("all sources live", () => {
  it("no banner, health current, real compliance score, no internals", async () => {
    const html = await renderShell(liveBag());
    expect(html).not.toContain("District data is temporarily unavailable");
    expect(html).toContain("All data current");
    expect(html).toContain("92%");
    const summaries = Array.from(html.matchAll(/<summary\b([^>]*)>(.*?)<\/summary>/gs));
    const labeledSummaries = summaries.filter(([, attributes]) => attributes.includes("aria-label="));
    expect(labeledSummaries.length).toBeGreaterThan(0);
    expect(labeledSummaries.every(([, , body]) => body.includes("lucide-info"))).toBe(true);
    expect(html).not.toContain("ⓘ");
    for (const banned of BANNED_INTERNALS) {
      expect(html).not.toContain(banned);
    }
  });
});

describe("outage with no readable obligation sources", () => {
  it("attention shows honest paused-checks copy instead of a false all-clear", async () => {
    const bag = outageBag();
    bag.districtIep = {
      state: "unavailable",
      data: null,
      source: "iep-svc · district summary",
      readAt: READ_AT,
      reasonCode: "read_failed",
      retryable: true,
      failureDomain: "service:iepCanonical",
      customerSafeCategory: "iep_compliance",
    };
    const html = await renderShell(bag);
    expect(html).toContain("Priority checks are paused");
    expect(html).not.toContain("Nothing needs your attention.");
  });
});

describe("business all-clear on a healthy page", () => {
  it("renders the single green all-clear row", async () => {
    const bag = liveBag();
    bag.districtIep = {
      ...IEP_OK,
      data: { ...IEP_OK.data!, overdue: 0, reviewsDueIn30Days: 0, dueForReview: 0 },
    };
    bag.organizationSummary = ok({ name: "Riverbend Unified School District", orgKind: "district" as const, seatLimit: 100000 });
    const html = await renderShell(bag);
    expect(html).toContain("Nothing needs your attention.");
  });
});

describe("successful empty district", () => {
  it("truthful zeros with positive copy — never 'No data yet' next to a number", async () => {
    const bag = liveBag();
    bag.schools = { ...ok({ total: 0, delta30d: 0 }), state: "empty" };
    bag.learners = { ...ok({ total: 0, delta30d: 0 }), state: "empty" };
    bag.districtIep = { ...IEP_OK, state: "empty", data: { ...IEP_OK.data!, overdue: 0, reviewsDueIn30Days: 0, dueForReview: 0 } };
    const html = await renderShell(bag);
    expect(html).toContain("No IEP reviews are due.");
    expect(html).toContain("Learners appear as schools submit rosters");
    expect(html).not.toContain("No data yet");
    expect(html).not.toContain("District data is temporarily unavailable");
  });
});

describe("permission-limited source", () => {
  it("access copy without counts and without incident chrome", async () => {
    const bag = liveBag();
    bag.districtIep = {
      state: "permission_limited",
      data: null,
      source: "iep-svc · district summary",
      readAt: READ_AT,
      reasonCode: "iep_read_denied",
      retryable: false,
      customerSafeCategory: "iep_compliance",
    };
    const html = await renderShell(bag);
    expect(html).toContain("Limited access");
    expect(html).toContain("Ask your district owner about IEP access");
    expect(html).not.toContain("District data is temporarily unavailable");
    expect(html).not.toContain("iep_read_denied");
    for (const banned of BANNED_INTERNALS) {
      expect(html).not.toContain(banned);
    }
  });
});

describe("optional compliance not configured", () => {
  it("setup treatment; page stays current; page never partial for it", async () => {
    const bag = liveBag();
    bag.compliance = {
      state: "not_configured",
      data: null,
      source: "admin-svc · district compliance evidence",
      readAt: READ_AT,
      reasonCode: "compliance_not_started",
      retryable: false,
      customerSafeCategory: "compliance",
    };
    const html = await renderShell(bag);
    expect(html).toContain("Not set up yet");
    expect(html).toContain("Start setup");
    expect(html).toContain("All data current");
    expect(html).not.toContain("District data is temporarily unavailable");
  });
});

describe("single failed sub-read inside a successful envelope", () => {
  it("names the affected area, keeps every other section live", async () => {
    const bag = liveBag();
    bag.auditActivity = {
      state: "unavailable",
      data: null,
      source: "admin-svc · district_activity_log",
      readAt: READ_AT,
      reasonCode: "statement_timeout",
      retryable: true,
      failureDomain: "district-overview",
      customerSafeCategory: "activity_history",
    };
    const html = await renderShell(bag);
    expect(html).toContain("District activity");
    expect(html).toContain("temporarily unavailable");
    expect(html).toContain("12,847"); // other sections keep their live values
    expect(html).toContain("Everything else on this page is current.");
    for (const banned of BANNED_INTERNALS) {
      expect(html).not.toContain(banned);
    }
  });
});

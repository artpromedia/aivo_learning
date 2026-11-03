import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import messages from "../../../../messages/en.json";
import { CrossServiceRead, SupportConsentRead } from "@/components/platform-admin-b/CrossServiceRead";
import { CrossServiceEvidence } from "@/components/platform-admin-b/CrossServiceEvidence";
import { readFileSync } from "node:fs";
import path from "node:path";

const document = readFileSync(path.resolve(__dirname, "../../../../../../docs/redesign/addendum/ws3-cross-service-reads.md"), "utf8");
const examples = [...document.matchAll(/```json\n([\s\S]*?)\n```/g)].map((match) => JSON.parse(match[1]));
const contracts = {
  revocations: "support-consent-revocations/v1",
  tenant: "integration-tenant-detail/v1",
  provider: "integration-provider-tenants/v1",
  preview: "statuspage-preview/v1",
  outcomes: "tutor-ops-outcomes/v1",
  audit: "tutor-ops-audit/v1",
} as const;
type Kind = keyof typeof contracts;
const example = (kind: Kind) => structuredClone(examples.find((item) => item.contract === contracts[kind]));
function evidence(kind: Kind, data = example(kind), locale: "en" | "de" = "en") {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} timeZone="UTC" messages={messages as AbstractIntlMessages}>
      <CrossServiceEvidence kind={kind} data={data} />
    </NextIntlClientProvider>,
  );
}

describe("structured cross-service evidence", () => {
  it.each(Object.keys(contracts) as Kind[])("renders %s as a labelled table, never raw JSON", (kind) => {
    const html = evidence(kind);
    expect(html).toContain("<table");
    expect(html).toContain('scope="col"');
    expect(html).toContain("Read at");
    expect(html).not.toContain("<pre");
    expect(html).not.toContain("&quot;contract&quot;");
  });
  it("renders revocation dates, actor placeholder, consent and session references and reason", () => {
    const value = example("revocations");
    value.items[0].sessions = [{ id: "support-session-42", actorId: "operator", startedAt: value.readAt, endedAt: null }];
    value.items[0].reason = "Guardian withdrew permission";
    const html = evidence("revocations", value);
    for (const field of ["Nov 2, 2026", "Actor name not recorded", "PARENT", value.items[0].consent.id, "support-session-42", "Guardian withdrew permission"]) {
      expect(html).toContain(field);
    }
    expect(html).not.toContain(value.items[0].actorId);
  });
  it("renders connection status pills and missing sync times without inventing successful syncs", () => {
    const html = evidence("tenant");
    for (const field of ["WS3 integ A", "powerschool", "Connected", "Not tracked", "Last successful sync", "Not recorded", "As of"]) expect(html).toContain(field);
    expect(html).toContain("ring-inset");
  });
  it("renders provider tenant counts, health and unknown last sync as a placeholder", () => {
    const html = evidence("provider");
    for (const field of ["WS3 integ C", "Disconnected", "Connections", "Never synced", "Not recorded", "Read at"]) expect(html).toContain(field);
  });
  it("renders public components, incidents, maintenance and timing summaries", () => {
    const html = evidence("preview");
    for (const field of ["API Gateway", "Operational", "Elevated tutor latency", "Minor", "Database failover drill", "Scheduled", "Public cache: 30 seconds", "Generated at", "As of"]) expect(html).toContain(field);
  });
  it("renders labelled outcome counts, percentages and millisecond units", () => {
    const html = evidence("outcomes");
    for (const field of ["Turns", "Accepted", "Average latency", "642 ms", "2,070 ms", "42.86%", "model_timeout", "Daily outcomes", "Basis"]) expect(html).toContain(field);
  });
  it("keeps labelled empty status lists distinct from an unavailable preview", () => {
    const value = example("preview");
    value.page.components = [];
    value.page.activeIncidents = [];
    value.page.recentIncidents = [];
    value.page.upcomingMaintenances = [];
    const html = evidence("preview", value);
    expect(html).toContain("Components");
    expect(html.match(/No records/g)).toHaveLength(4);
    expect(evidence("preview", {})).toContain("Source unavailable");
  });
  it("renders empty reason and day lists honestly without discarding recorded totals", () => {
    const value = example("outcomes");
    value.servingModes = {};
    value.topFallbackReasons = [];
    value.topRejectionReasons = [];
    value.byDay = [];
    const html = evidence("outcomes", value);
    expect(html.match(/No records/g)).toHaveLength(4);
    expect(html).toContain("642 ms");
    expect(evidence("outcomes", {})).toContain("Source unavailable");
  });
  it("renders null latency as Not recorded, not zero, and keeps real zero traffic counts", () => {
    const value = example("outcomes");
    value.latency = { avgMs: null, p95Ms: null };
    value.sourceAsOf = null;
    value.note = "no_traffic";
    value.totals = { turns: 0, accepted: 0, fallback: 0, rejected: 0, skipped: 0 };
    value.rates = { accepted: 0, fallback: 0, rejected: 0 };
    const html = evidence("outcomes", value);
    expect(html).toMatch(/Average latency<\/td><td[^>]*>Not recorded/);
    expect(html).toMatch(/P95 latency<\/td><td[^>]*>Not recorded/);
    expect(html).toContain("No traffic in this window.");
    expect(html).not.toContain("0 ms");
    expect(html).toMatch(/Turns<\/td><td[^>]*>0/);
  });
  it("renders event time, actor placeholder, action and labelled lifecycle details", () => {
    const value = example("audit");
    const html = evidence("audit", value);
    for (const field of ["Nov 2, 2026", "Actor name not recorded", "PLATFORM_ADMIN", "TUTOR_AGENT_OPS_STAGE_CHANGED", "Previous stage", "shadow", "New stage", "canary", "ws3 reason 4"]) expect(html).toContain(field);
    expect(html).not.toContain(value.items[0].actorId);
  });
  it("renders absent audit role and details honestly", () => {
    const value = example("audit");
    value.items[0].actorId = null;
    value.items[0].callerRole = null;
    value.items[0].details = {};
    const html = evidence("audit", value);
    expect(html).toContain("Actor name not recorded");
    expect(html).toContain("Not recorded");
    expect(html).not.toContain("null");
  });
  it.each(["revocations", "tenant", "provider", "audit"] as const)("distinguishes authoritative empty %s reads from invalid payloads", (kind) => {
    const value = example(kind);
    value.items = [];
    value.total = 0;
    value.nextCursor = null;
    expect(evidence(kind, value)).toContain("No records");
    expect(evidence(kind, {})).toContain("Source unavailable");
    expect(evidence(kind, {})).not.toContain("No records");
  });
  it("formats dates and numbers with the active console locale", () => {
    const html = evidence("outcomes", example("outcomes"), "de");
    expect(html).toContain("02.11.2026");
    expect(html).toContain("2.070 ms");
  });
});

describe("cross-service unavailable panels", () => {
  it.each(["revocations", "tenant", "provider", "preview", "outcomes", "audit"] as const)(
    "renders an honest %s panel with a read-only retry link", (kind) => {
      const html = renderToStaticMarkup(
        <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages as AbstractIntlMessages}>
          <CrossServiceRead kind={kind} id="test" />
        </NextIntlClientProvider>,
      );
      expect(html).toContain("Source unavailable");
      expect(html).toContain("Retry read");
      expect(html).toContain('href="/platform/');
      expect(html).not.toContain("<pre");
      expect(html).not.toContain("<button");
    },
  );
  it("does not turn an unread consent into an absent consent", () => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages as AbstractIntlMessages}>
        <SupportConsentRead session={{ id: "session" }} />
      </NextIntlClientProvider>,
    );
    expect(html).toContain("consent status cannot be confirmed");
    expect(html).toContain("Retry read");
    expect(html).not.toContain("No current consent record");
  });
});

import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup as rawRender } from "react-dom/server";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import messages from "../../../../messages/en.json";
import { clientMessages } from "@/i18n/messages";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
import { ContentActionLoop } from "@/app/platform/content/ContentActionLoop";
import { ContentPackFacts } from "@/app/platform/content/ContentPackFacts";
import { ContentQualificationNotice } from "@/app/platform/content/ContentQualificationNotice";
import { ContentClient } from "@/app/platform/content/ContentClient";
import { adaptContentPacks } from "../content-lifecycle";

const packs = adaptContentPacks({
  packs: [
    {
      id: "pack",
      title: "Fraction models",
      version: "1.0.0",
      status: "published",
      lastValidation: { ok: true, issueCount: 0, ranAt: "today" },
    },
  ],
});
const provenance = {
  source: "admin-svc · content packs",
  readAt: "2026-10-01T00:00:00Z",
};
const renderToStaticMarkup = (node: React.ReactNode) =>
  rawRender(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={clientMessages(messages) as AbstractIntlMessages} onError={error => { throw error; }}>
      {node}
    </NextIntlClientProvider>,
  );
describe("content lifecycle rendering", () => {
  it("shows separate facts without approval, runtime, or qualification stamps", () => {
    const html = renderToStaticMarkup(<ContentPackFacts pack={packs[0]!} />);
    for (const text of [
      "Lifecycle: Published",
      "Validation: ok: true",
      "No review recorded",
      "seeded vs CMS-authored cannot be distinguished",
      "see pack detail for resolver evidence",
      "No qualification evidence source",
      "B02/B09",
      'href="/platform/content/pack"',
    ])
      expect(html).toContain(text);
    expect(html).not.toContain("in_review");
    expect(html).not.toContain("Approved");
  });
  it("renders the packs list and honest empty/unavailable/permission states without nonfunctional tabs", () => {
    expect(
      renderToStaticMarkup(
        <ContentClient
          canManage={false}
          actorId="operator-1"
          source={{ ...provenance, state: "ok", data: packs }}
        />,
      ),
    ).toContain("Fraction models");
    expect(
      renderToStaticMarkup(
        <ContentClient
          canManage={false}
          actorId="operator-1"
          source={{ ...provenance, state: "empty", data: [] }}
        />,
      ),
    ).toContain("No packs returned");
    expect(
      renderToStaticMarkup(
        <ContentClient
          canManage={false}
          actorId="operator-1"
          source={{ ...provenance, state: "unavailable", data: null }}
        />,
      ),
    ).toContain("Content unavailable");
    const refused = renderToStaticMarkup(
      <ContentClient
        canManage={false}
        actorId="operator-1"
        source={{ ...provenance, state: "permission_limited", data: null }}
      />,
    );
    expect(refused).toContain("Permission-limited");
    expect(refused).toContain("In review");
    expect(refused).toContain('role="tablist"');
    expect(refused).not.toContain("Import pack…");
  });
  it("exposes only real navigation in the action loop and explains unavailable stages", () => {
    const html = renderToStaticMarkup(<ContentActionLoop />);
    for (const text of [
      "Content action loop",
      'href="/platform/content/sufficiency"',
      'href="/platform/corrections"',
      "live workflow evidence",
      "import + validate available",
      "not independent approval",
      "server-allowed actions",
      "Legacy publish is not used",
      "resolver evidence",
      "publication is not eligibility or qualification",
    ])
      expect(html).toContain(text);
    expect(html.match(/<a /g)).toHaveLength(2);
    expect(html).not.toContain("<button");
  });
  it("states seed and forecast coverage are not qualification", () => {
    const html = renderToStaticMarkup(<ContentQualificationNotice />);
    expect(html).toContain(
      "Seed coverage and forecast coverage are not curriculum qualification",
    );
    expect(html).toContain("cells outside the declared scope are not assessed");
  });
});

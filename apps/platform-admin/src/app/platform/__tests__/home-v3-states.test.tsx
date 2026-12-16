import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import en from "../../../../messages/en.json";
import ar from "../../../../messages/ar.json";
import { htmlAttrsFor } from "@/i18n/config";
import { buildViewModel } from "@/lib/dashboard/registry";
import type { SourceBag } from "@/lib/dashboard/types";
import PlatformLoading from "../loading";
import PlatformOverviewPage from "../page";

const catalogs = { en, ar };
const hooks = vi.hoisted(() => ({
  locale: "en" as keyof typeof catalogs,
  session: vi.fn(), workforce: vi.fn(), build: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ readWorkforceSession: hooks.workforce }));
vi.mock("@/lib/auth/console", () => ({ requireConsole: hooks.session }));
vi.mock("@/lib/dashboard/build-dashboard", () => ({ buildDashboard: hooks.build }));
vi.mock("@/components/dashboard/CommandHome", () => ({ CommandHome: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace: string) =>
    createTranslator({ locale: hooks.locale, messages: catalogs[hooks.locale], namespace }),
}));

const readAt = "2026-12-15T12:00:00Z";
const operator = { operatorId: "test-operator", email: "operator@example.invalid" };
const bags = {
  empty: { support: { state: "empty", source: "support", readAt, data: [] } },
  partial: {
    support: { state: "unavailable", source: "support", readAt, data: null },
    learners: { state: "empty", source: "learners", readAt, data: [] },
  },
  urgent: {
    support: { state: "ok", source: "support", readAt, data: [{
      id: "case-1", subject: "PRIVATE_SUBJECT", priority: "urgent", assigneeId: null,
      tenant: "Tenant", tenantId: "tenant-1", status: "open", updatedAt: readAt,
    }] },
  },
} satisfies Record<string, SourceBag>;

async function render(state: keyof typeof bags | "loading" | "workforce") {
  const locale = hooks.locale;
  if (state === "workforce") hooks.workforce.mockResolvedValue({ active: true });
  else if (state !== "loading") {
    hooks.build.mockResolvedValue(buildViewModel({ role: "care", bag: bags[state], period: "7d", operator, readAt }));
  }
  const page = state === "loading" ? await PlatformLoading()
    : await PlatformOverviewPage({ searchParams: Promise.resolve({ period: "7d" }) });
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={catalogs[locale]} timeZone="UTC">
      <main {...htmlAttrsFor(locale)} style={{ inlineSize: 320 }}>{page}</main>
    </NextIntlClientProvider>,
  );
}

afterEach(() => { vi.unstubAllEnvs(); });

describe.each(["en", "ar"] as const)("platform home at 320px (%s)", locale => {
  const messages = catalogs[locale];
  const overview = messages.platformOverview;
  const registry = messages.platformB.dashboardRegistry;
  const t = createTranslator({ locale, messages });
  const dir = locale === "ar" ? "rtl" : "ltr";

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("AIVO_PLATFORM_HOME_V3", "true");
    vi.stubEnv("AIVO_PLATFORM_CONTROL_PLANE_V2", "false");
    hooks.locale = locale;
    hooks.session.mockResolvedValue({ role: "care" });
    hooks.workforce.mockResolvedValue(null);
  });

  it("announces a localized loading status without announcing the skeleton", async () => {
    const html = await render("loading");
    expect(html).toContain(`lang="${locale}" dir="${dir}"`);
    expect(html).toContain('role="status" aria-live="polite" aria-busy="true"');
    expect(html).toContain(`<span class="sr-only">${messages.errorBoundary.loading}</span>`);
    expect(html).toContain('aria-hidden="true"');
    expect(hooks.build).not.toHaveBeenCalled();
  });

  it("distinguishes a successful empty queue from an unreadable one", async () => {
    const html = await render("empty");
    expect(html).toContain('data-platform-home="v3"');
    expect(html).toContain(overview.snapshotLive);
    expect(html).toContain(registry.copy.noOpenCasesInThisRead);
    expect(html).toContain(t("platformOverview.allClear", { reporting: 1 }));
    expect(html).not.toContain(overview.queueUnavailable);
    expect(html).not.toContain('data-e2e="attention-item"');
  });

  it("keeps a healthy source visible when support fails and never counts the failure as zero", async () => {
    const html = await render("partial");
    expect(html).toContain('data-platform-home="v3"');
    expect(html).toContain(overview.snapshotPartial);
    expect(html).toContain(t("platformB.dashboardRegistry.attention.unreadable", { source: "support" }));
    expect(html).toContain(overview.queueUnavailable);
    expect(html).not.toContain(registry.copy.noOpenCasesInThisRead);
    expect(html).not.toContain(t("platformOverview.allClear", { reporting: 1 }));
    const cards = html.match(/<article [^>]*data-e2e="kpi-card".*?<\/article>/g) ?? [];
    expect(cards).toHaveLength(5);
    for (const card of cards) {
      if (card.includes(registry.copy.learnersInReview)) {
        expect(card).toMatch(/<bdi>[0٠]<\/bdi>/);
      } else {
        expect(card).toContain(overview.kpiUnavailable);
        expect(card).not.toContain("<strong>");
      }
    }
    expect(html).toContain(registry.copy.learnersInReview);
  });

  it("offers the urgent case without leaking its subject in alerts, cards, table or accessible names", async () => {
    const html = await render("urgent");
    expect(html).toContain('data-platform-home="v3"');
    expect(html).toContain(registry.attention.urgentUnassigned);
    expect(html).not.toContain("PRIVATE_SUBJECT");
    const ordinal = new Intl.NumberFormat(locale).format(1);
    const label = `aria-label="${registry.copy.openCase}: ${registry.copy.case} ${ordinal}"`;
    for (const block of ["dl", "table"]) {
      const queue = html.match(new RegExp(`<${block}\\b.*?</${block}>`))?.[0];
      expect(queue).toContain(label);
      expect(queue).toContain("/platform/support?record=case-1");
    }
    expect(html).not.toContain("/platform/impersonation");
  });

  it.each([true, false])("leaves workforce sessions to their layout before any read (home=%s)", async home => {
    vi.stubEnv("AIVO_PLATFORM_HOME_V3", String(home));
    const html = await render("workforce");
    expect(html).toMatch(/^<main [^>]*><\/main>$/);
    expect(hooks.workforce).toHaveBeenCalledOnce();
    expect(hooks.session).not.toHaveBeenCalled();
    expect(hooks.build).not.toHaveBeenCalled();
  });
});

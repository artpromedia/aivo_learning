/**
 * Shell chrome i18n contract (node env, static markup — the same convention as
 * every PA component suite):
 *   · the drawer sidebar, workflow pills, contextual nav and topbar render TRANSLATED labels for a non-English
 *     locale, resolved from ids via localizeNavGroups — never the raw ids;
 *   · the topbar environment badge renders the translated label while the
 *     compared value stays the "production"/"staging" id;
 *   · html lang/dir propagation: the async root layout applies htmlAttrsFor()
 *     verbatim, which is pinned here (rendering an async RSC layout is not
 *     possible under renderToStaticMarkup, so the helper — the layout's whole
 *     locale logic — is the honest unit under test).
 */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, createTranslator, type AbstractIntlMessages } from "next-intl";
import type { ReactElement } from "react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/platform/system-health",
  useSearchParams: () => new URLSearchParams(""),
}));

import { PLATFORM_NAV, localizeNavGroups } from "@/components/nav/platform-admin-nav";
import { PlatformSidebar } from "@/components/shell/PlatformSidebar";
import { PlatformTopbar } from "@/components/shell/PlatformTopbar";
import { ContextNav } from "@/components/shell/WorkflowNav";
import type { PlatformNotificationFeed } from "@/components/shell/NotificationsMenu";
import { htmlAttrsFor } from "@/i18n/config";
import { loadMessages, scopedClientMessages } from "@/i18n/messages";

const FEED: PlatformNotificationFeed = { status: "ready", items: [], unreadCount: 0, nextCursor: null };
const OPERATOR = { name: "Ada Ops", email: "ada@aivolearning.com", initials: "AO" };

async function frSetup() {
  const messages = await loadMessages("fr");
  const translator = createTranslator({ locale: "fr", messages: messages as never, namespace: "shell" });
  const t = translator as unknown as (key: string, values?: Record<string, unknown>) => string;
  const groups = localizeNavGroups(PLATFORM_NAV, t);
  const render = (el: ReactElement) =>
    renderToStaticMarkup(
      <NextIntlClientProvider locale="fr" timeZone="UTC" messages={scopedClientMessages(messages, []) as AbstractIntlMessages}>
        {el}
      </NextIntlClientProvider>,
    );
  return { t, groups, render };
}

describe("shell chrome renders translated labels (fr)", () => {
  it("uses a localized breadcrumb navigation list with routed root and current-page span", async () => {
    const { t, groups, render } = await frSetup();
    const html = render(<ContextNav groups={groups} title="Fallback" />);
    expect(html).toContain(`<nav aria-label="${t("breadcrumbLabel")}"><ol`);
    expect(html).toMatch(/<li><a href="\/platform">Plan de contrôle<\/a><\/li>/);
    expect(html).toMatch(/<span aria-current="page"[^>]*>État du système<\/span>/);
    expect(html.match(/lucide-chevron-right/g)).toHaveLength(2);
    expect(html.match(/aria-hidden="true"/g)).toHaveLength(2);
    expect(html.match(/<a /g)).toHaveLength(1);
  });

  it("keeps an unmatched location as a current-page span, not an invented link", async () => {
    const { render } = await frSetup();
    const html = render(<ContextNav groups={[]} title="Console inconnue" />);
    expect(html).toContain('aria-current="page"');
    expect(html).toContain(">Console inconnue</span>");
    expect(html.match(/<a /g)).toHaveLength(1);
  });

  it("renders a compact sage dashed fixture chip and a danger-token production chip", async () => {
    const { t, groups, render } = await frSetup();
    const chip = (env: "fixtures" | "production") => render(<PlatformTopbar env={env} envLabel={t(`env.${env}`)} notifications={FEED} navGroups={groups} actions={[]} operator={OPERATOR} role="engineering" />);
    const fixtures = chip("fixtures");
    expect(fixtures).toMatch(/data-env="fixtures" class="[^"]*h-7[^"]*rounded-md[^"]*text-xs font-semibold[^"]*border-dashed border-slate-400 bg-slate-100 text-slate-800/);
    expect(fixtures).not.toContain("border-violet-300");
    expect(fixtures).toContain("linear-gradient(150deg, var(--brand-600), var(--brand-700))");
    expect(chip("production")).toContain("bg-[var(--danger-strong)]");
    expect(t("banner.label")).toBe("Plan de contrôle interne Aivo");
  });

  it("drawer sidebar: translated group and item labels, no raw ids", async () => {
    const { groups, render } = await frSetup();
    expect(groups.flatMap((group) => group.items).find((item) => item.navKey === "corrections")?.label).toBe("Corrections pédagogiques");
    const html = render(<PlatformSidebar groups={groups} role="engineering" operator={OPERATOR} />);
    expect(html).toContain("linear-gradient(150deg, var(--brand-600), var(--brand-700))");
    expect(html).toContain("Confiance et gouvernance"); // Trust & Governance
    expect(html).toContain("État du système"); // System health
    expect(html).toContain("Plan de contrôle interne"); // sidebar tagline
    expect(html).toContain("Espace Ingénierie");
    expect(html).not.toContain("Engineering workspace");
    expect(html).not.toContain("operatorLifecycle.teams.");
    expect(html).toContain("Se déconnecter"); // Sign out
    // Ids never render as visible text.
    expect(html).not.toContain(">commandCenter<");
    expect(html).not.toContain(">trust<");
    expect(html).not.toContain("Trust &amp; Governance"); // no English leakage
  });

  it("grouped left rail + location crumb: translated labels, most specific console current", async () => {
    const { t, groups, render } = await frSetup();
    const html = render(
      <>
        <PlatformSidebar variant="rail" groups={groups} role="engineering" operator={OPERATOR} />
        <ContextNav groups={groups} title={t("nav.items.overview")} />
      </>,
    );
    expect(html).toContain(`aria-label="${t("drawer.navLabel")}"`);
    expect(html).toContain("Confiance et gouvernance"); // group label
    expect(html).not.toContain(">trust<");
    expect(html).toContain("Plan de contrôle"); // breadcrumb root
    expect(html).toMatch(/aria-current="page"[^>]*>(<svg[\s\S]*?<\/svg>)?<span[^>]*>État du système</);
    // The rail carries no horizontal tab strip that could clip (F13).
    expect(html).not.toContain("overflow-x-auto");
  });

  it("topbar: translated palette trigger, env badge label — env id only compared", async () => {
    const { t, groups, render } = await frSetup();
    const html = render(
      <PlatformTopbar
        env="production"
        envLabel={t("env.production")}
        stepUpMinutes={4}
        notifications={FEED}
        navGroups={groups}
        actions={[{ label: t("palette.actions.generateKey"), href: "/platform/settings?new=key" }]}
        operator={OPERATOR}
        role="engineering"
      />,
    );
    expect(html).toContain("Plan de contrôle interne"); // brand tagline
    expect(html).toContain("Aller à une console ou une action"); // palette trigger
    expect(html).toContain("Environnement de production"); // translated env label…
    expect(html).not.toContain(">production<"); // …never the raw id
    expect(html).toContain("Vérification · 4 min"); // step-up chip, translated + interpolated
  });
});

describe("html lang/dir propagation (root layout applies htmlAttrsFor verbatim)", () => {
  it("ar flips to rtl; ltr locales stay ltr", () => {
    expect(htmlAttrsFor("ar")).toEqual({ lang: "ar", dir: "rtl" });
    expect(htmlAttrsFor("fr")).toEqual({ lang: "fr", dir: "ltr" });
    expect(htmlAttrsFor("ko")).toEqual({ lang: "ko", dir: "ltr" });
  });
});

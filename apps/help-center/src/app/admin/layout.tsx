import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SkipLink } from "@/components/SkipLink";
import { ShieldAlert, FileText, LayoutDashboard, BarChart3, Plus, Inbox } from "lucide-react";
import { getSession, canManageHelp } from "@/lib/auth";
import { helpPermissionsFor } from "@/lib/admin/permissions";
import { SIGNIN_URL } from "@/lib/site";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.meta");
  return {
    title: t("title"),
    robots: { index: false, follow: false },
  };
}

/** Admin area: gated to content-management roles. Public/unauthorized users see
 *  an access-required state, never the content tools. Inherits the root layout's
 *  NextIntlClientProvider, so the chrome renders in the viewer's interface language. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();

  if (!canManageHelp(session)) {
    const t = await getTranslations("admin.access");
    const common = await getTranslations("help.common");
    return (
      <>
        <SkipLink label={common("skipToContent")} />
        <main id="main" tabIndex={-1} className="flex min-h-screen items-center justify-center bg-canvas-cool p-6 outline-none">
        <div className="max-w-md rounded-[18px] border border-subtle bg-white p-8 text-center shadow-card">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-surface-hover"><ShieldAlert className="size-7 text-error" aria-hidden /></div>
          <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-muted-strong">{t("body")}</p>
          {session ? (
            <p className="mt-3 text-[13px] text-muted">{t("signedInNoAccess", { role: session.role })}</p>
          ) : (
            <a href={SIGNIN_URL} className="mt-5 inline-block rounded-pill bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-white shadow-purple">{t("signIn")}</a>
          )}
        </div>
        </main>
      </>
    );
  }

  const t = await getTranslations("admin.chrome");
  const common = await getTranslations("help.common");
  const perms = helpPermissionsFor(session!.role);
  const nav = [
    { href: "/admin", label: t("dashboard"), icon: LayoutDashboard },
    { href: "/admin/articles", label: t("articles"), icon: FileText },
    { href: "/admin/reports", label: t("reports"), icon: BarChart3 },
    // Requester data is triage-only: hidden from content editors without the permission.
    ...(perms.includes("help.support.read") ? [{ href: "/admin/requests", label: t("requests"), icon: Inbox }] : []),
  ];

  return (
    <div className="min-h-screen bg-canvas-cool text-ink">
      <SkipLink label={common("skipToContent")} />
      <header className="border-b border-subtle bg-white">
        <div className="mx-auto flex h-[60px] max-w-[1200px] items-center gap-4 px-6">
          <Link href="/admin" className="flex items-center gap-2">
            <img src="/assets/aivo-logo-purple.png" alt="AIVO" className="h-7 w-auto" />
            <span className="text-[15px] font-bold text-muted-strong">{t("brand")}</span>
          </Link>
          <nav aria-label={t("navAria")} className="ms-4 flex items-center gap-1">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className="inline-flex items-center gap-1.5 rounded-pill px-3 py-1.5 text-sm font-bold text-muted-strong hover:bg-surface-hover hover:text-primary">
                <n.icon className="size-4" aria-hidden /> {n.label}
              </Link>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-3">
            {perms.includes("help.article.create") ? (
              <Link href="/admin/articles/new" className="inline-flex items-center gap-1.5 rounded-pill bg-gradient-primary px-4 py-2 text-sm font-semibold text-white shadow-purple">
                <Plus className="size-4" aria-hidden /> {t("newDraft")}
              </Link>
            ) : null}
            <LanguageSwitcher variant="ghost" compact="belowSm" />
            <span className="hidden text-[13px] font-semibold text-muted sm:inline">{session!.role}</span>
            <Link href="/" className="text-[13px] font-bold text-muted-strong hover:text-primary">{t("viewSite")}</Link>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-[1200px] px-6 py-8 outline-none">{children}</main>
    </div>
  );
}

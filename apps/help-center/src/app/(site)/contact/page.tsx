import * as React from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ShieldCheck, Search } from "lucide-react";
import Link from "next/link";
import { Container } from "@/components/ui";
import { PageHeader } from "@/components/page-kit";
import { ContactForm } from "@/components/ContactForm";
import { localizedAlternates, helpOpenGraph } from "@/lib/seo";
import { getSession, roleAudience } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("help.contact");
  return {
    title: t("title"),
    description: t("title"),
    alternates: await localizedAlternates("/contact"),
    openGraph: await helpOpenGraph({ title: t("title"), description: t("title"), path: "/contact" }),
  };
}

export default async function ContactPage() {
  const t = await getTranslations("help.contact");
  const tc = await getTranslations("help.common");
  const d = await getTranslations("help.discover");
  const session = await getSession();
  const audience = session ? roleAudience(session.role) : undefined;

  return (
    <>
      <PageHeader crumbs={[{ name: tc("helpHome"), href: "/" }, { name: t("title") }]} title={t("title")} description={t("intro")} />
      <Container className="py-8">
      <p className="text-center">{d("adult")}</p>
      <nav aria-label={t("beforeTitle")} className="guide-links mb-8">
        <Link href="/privacy">{d("privacy")}</Link>
        <Link href="/safety">{d("safety")}</Link>
      </nav>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <div className="rounded-md border border-default bg-canvas p-5 sm:p-6">
            {audience === "learner" ? (
              <Link href="/" className="guide-reset">{t("searchHelp")}</Link>
            ) : (
              <ContactForm defaults={{ name: session?.name, email: session?.email, role: audience }} />
            )}
          </div>
        </div>

        <aside className="flex flex-col gap-5">
          <div className="rounded-md border border-default bg-surface p-5">
            <div className="mb-2 flex items-center gap-2 font-heading text-base font-bold text-ink"><Search className="size-4 text-primary" aria-hidden /> {t("beforeTitle")}</div>
            <p className="text-sm leading-relaxed text-muted">{t("beforeText")}</p>
            <Link href="/" className="mt-2 inline-block text-sm font-bold text-primary hover:underline">{t("searchHelp")}</Link>
          </div>
          <div className="rounded-md border border-default bg-surface p-5">
            <div className="mb-2 flex items-center gap-2 font-heading text-base font-bold text-ink-2"><ShieldCheck className="size-4" aria-hidden /> {t("privacyTitle")}</div>
            <p className="text-sm leading-relaxed text-muted">{t("privacyText")}</p>
          </div>
        </aside>
      </div>
      </Container>
    </>
  );
}

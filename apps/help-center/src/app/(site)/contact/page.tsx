import * as React from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ShieldCheck, Clock, Search } from "lucide-react";
import Link from "next/link";
import { Container } from "@/components/ui";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { ContactForm } from "@/components/ContactForm";
import { localizedAlternates, helpOpenGraph } from "@/lib/seo";
import { getSession, roleAudience } from "@/lib/auth";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("help.contact");
  return {
    title: t("title"),
    description: t("metaDescription"),
    alternates: await localizedAlternates("/contact"),
    openGraph: await helpOpenGraph({ title: t("title"), description: t("metaDescription"), path: "/contact" }),
  };
}

export default async function ContactPage() {
  const t = await getTranslations("help.contact");
  const tc = await getTranslations("help.common");
  const session = await getSession();
  const audience = session ? roleAudience(session.role) : undefined;

  return (
    <Container className="py-8">
      <Breadcrumbs items={[{ name: tc("helpHome"), href: "/" }, { name: t("title") }]} />
      <div className="mt-4 grid gap-10 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
          <p className="mt-2 max-w-2xl text-base leading-relaxed text-muted">{t("intro")}</p>
          <div className="mt-6">
            <ContactForm defaults={{ name: session?.name, email: session?.email, role: audience }} />
          </div>
        </div>

        <aside className="flex flex-col gap-5">
          <div className="rounded-lg border border-default bg-surface p-5">
            <div className="mb-2 flex items-center gap-2 font-heading text-base font-bold text-ink"><Clock className="size-4 text-primary" aria-hidden /> {t("responseTitle")}</div>
            <p className="text-sm leading-relaxed text-muted">{t("responseText")}</p>
          </div>
          <div className="rounded-lg border border-default bg-surface p-5">
            <div className="mb-2 flex items-center gap-2 font-heading text-base font-bold text-ink"><Search className="size-4 text-primary" aria-hidden /> {t("beforeTitle")}</div>
            <p className="text-sm leading-relaxed text-muted">{t("beforeText")}</p>
            <Link href="/" className="mt-2 inline-block text-sm font-bold text-primary hover:underline">{t("searchHelp")}</Link>
          </div>
          <div className="rounded-lg border border-default bg-surface p-5">
            <div className="mb-2 flex items-center gap-2 font-heading text-base font-bold text-ink-2"><ShieldCheck className="size-4" aria-hidden /> {t("privacyTitle")}</div>
            <p className="text-sm leading-relaxed text-muted">{t("privacyText")}</p>
          </div>
        </aside>
      </div>
    </Container>
  );
}

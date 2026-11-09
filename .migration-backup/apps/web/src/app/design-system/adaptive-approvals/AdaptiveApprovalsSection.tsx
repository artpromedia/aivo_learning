"use client";
import { createTranslator, useLocale } from "next-intl";
import Link from "next/link";
import { catalogs, type GalleryLocale } from "./catalogs";

export default function AdaptiveApprovalsSection() {
  const locale = useLocale() as GalleryLocale;
  const t = createTranslator({ locale, messages: catalogs[locale] ?? catalogs.en, namespace: "demo.adaptiveApprovals" });
  return <section className="mb-10 rounded-panel border border-subtle bg-card p-6">
    <h2 className="font-heading text-2xl font-bold text-ink">{t("title")}</h2>
    <p className="my-3 text-muted">{t("purpose")}</p>
    <Link href="/design-system/adaptive-approvals" className="inline-flex min-h-11 items-center rounded-action bg-action px-4 py-2 font-bold text-action-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
      {t("review")}
    </Link>
  </section>;
}

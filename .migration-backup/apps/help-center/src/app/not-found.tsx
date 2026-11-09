import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Container } from "@/components/ui";
import { CategoryIcon } from "@/components/Icon";
import { SearchBox } from "@/components/SearchBox";
import { FEATURED_CATEGORIES } from "@/content/categories";

/** Branded custom 404. Returns a 404 status (Next sets it for not-found.tsx). */
export default async function NotFound() {
  const t = await getTranslations("help.notFound");
  const tc = await getTranslations("help.common");
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <Header />
      <main id="main" className="flex-1">
        <Container className="py-16 text-center">
          <p className="font-mono text-base font-bold text-primary">404</p>
          <h1 className="mt-2 font-heading text-3xl font-bold text-ink">{t("title")}</h1>
          <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-muted">{t("body")}</p>
          <div className="mx-auto mt-7 max-w-xl"><SearchBox size="lg" /></div>
          <div className="mt-8">
            <h2 className="mb-4 font-heading text-lg font-bold text-ink">{t("browse")}</h2>
            <div className="mx-auto flex max-w-2xl flex-wrap justify-center gap-2.5">
              {FEATURED_CATEGORIES.map((c) => (
                <Link key={c.id} href={`/${c.slug}`} className="rounded-pill border border-default bg-canvas px-4 py-2 text-sm font-bold text-ink-2 hover:border-primary hover:text-primary">
                  <CategoryIcon name={c.icon} className="inline size-5" /> {c.shortTitle ?? c.title}
                </Link>
              ))}
            </div>
          </div>
          <div className="mt-8 flex justify-center gap-3">
            <Link href="/" className="rounded-pill bg-action hover:bg-action-hover px-5 py-2.5 text-sm font-semibold text-action-fg ">{tc("backToHome")}</Link>
            <Link href="/contact" className="rounded-pill border border-default px-5 py-2.5 text-sm font-bold text-ink-2 hover:border-primary hover:text-primary">{tc("contactSupport")}</Link>
          </div>
        </Container>
      </main>
      <Footer />
    </div>
  );
}

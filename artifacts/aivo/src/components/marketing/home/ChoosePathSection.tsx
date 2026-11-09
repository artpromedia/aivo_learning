import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, Home, School } from "lucide-react";
import { Eyebrow } from "../primitives/Editorial";

export async function ChoosePathSection() {
  const t = await getTranslations("marketing.home.audience");
  const paths = [
    { key: "family", href: "/families", Icon: Home },
    { key: "institution", href: "/institutions", Icon: School },
  ] as const;

  return (
    <section className="@container bg-surface" data-testid="home-band-audience">
      <div className="mx-auto max-w-marketing-home px-6 py-section-y">
        <div className="mb-8 max-w-[680px]">
          <Eyebrow>{t("eyebrow")}</Eyebrow>
          <h2 className="mt-4.5 font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>
        </div>
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-5">
          {paths.map(({ key, href, Icon }) => (
            <li key={key}>
              <Link href={href} className="group block rounded-card border border-subtle bg-card p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
                <Icon className="size-6 text-primary" aria-hidden />
                <span className="mt-3 block font-heading text-xl font-bold text-ink">{t(`routes.${key}.title`)}</span>
                <span className="mt-2 block font-body text-base leading-relaxed text-muted">{t(`routes.${key}.job`)}</span>
                <span className="mt-4 inline-flex items-center gap-2 font-body text-sm font-extrabold text-ink">
                  {t(`routes.${key}.explore`)} <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

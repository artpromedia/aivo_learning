import * as React from "react";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Cta } from "../primitives/Cta";
import { Eyebrow } from "../primitives/Editorial";
import { SHOP_URL } from "../nav/nav-model";

/**
 * Band 6 of 8 — AIVO Shop introduction (D01 §1 "Homepage").
 */
export async function ShopBandSection() {
  const t = await getTranslations("marketing.home.shop");

  return (
    <section data-testid="home-band-shop" className="@container bg-surface">
      <div className="mx-auto grid max-w-marketing-home grid-cols-1 items-center gap-8 px-6 py-section-y md:grid-cols-2 md:gap-12">
        <div className="max-w-[600px] text-start">
          <Eyebrow>{t("eyebrow")}</Eyebrow>
          <h2 className="mt-4.5 font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>
          <p className="mt-2.5 font-body text-base leading-relaxed text-muted">{t("body")}</p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2">
            <Cta href={SHOP_URL} external>
              {t("visitShop")}
            </Cta>
            <Cta href="/aivo-pad" variant="tertiary">
              {t("learnPad")}
            </Cta>
          </div>
        </div>

        <div className="rounded-card border border-subtle bg-card p-3 shadow-sm">
          <Image
            src="/assets/shop/aivo-pad-colourways.webp"
            alt={t("imageAlt")}
            width={1600}
            height={536}
            sizes="(min-width: 1280px) 560px, (min-width: 768px) 44vw, calc(100vw - 3rem)"
            loading="lazy"
            className="h-auto w-full rounded-card object-contain"
          />
        </div>
      </div>
    </section>
  );
}

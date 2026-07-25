"use client";

/**
 * Waitlist band: heading + CTA on the left, and the "Your color" mini-card on
 * the right showing the currently selected variant (live via PadColorProvider).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { AIVO_PAD_CONFIG } from "@/lib/aivo-pad";
import { usePadColor } from "./pad-color-context";
import { PadPrimaryCta } from "./PadReserveCta";

export function PadWaitlistBand() {
  const t = useTranslations("marketing.aivoPad");
  const { variant } = usePadColor();
  return (
    <section id="waitlist" aria-labelledby="pad-waitlist-band" className="py-[72px]">
      <div className="mx-auto max-w-[1200px] px-6">
        <div className="grid items-center gap-11 rounded-[30px] border border-[#EFEAF8] bg-[#FBFAFE] px-12 py-11 lg:grid-cols-2">
          <div className="min-w-0">
            <h2 id="pad-waitlist-band" className="mb-3 font-heading text-[34px] font-bold text-[#1C1733]">{t("waitlistBand.title")}</h2>
            <p className="mb-[22px] text-[16.5px] leading-relaxed text-[#5B5470]">{t("waitlistBand.sub")}</p>
            <div className="flex flex-wrap items-center gap-[13px]">
              <PadPrimaryCta placement="waitlist_band" className="px-8 py-[15px] text-[17px]">
                {t("common.cta")}
              </PadPrimaryCta>
              <span className="text-sm font-semibold text-[#8A82A0]">
                {AIVO_PAD_CONFIG.depositEnabled
                  ? t("hero.trustDeposit", { amount: `$${AIVO_PAD_CONFIG.minDeposit}` })
                  : t("hero.trustFree")}
              </span>
            </div>
          </div>
          <div className="min-w-0 rounded-[22px] border border-[#EFEAF8] bg-white p-5 text-center">
            <div
              role="img"
              aria-label={t("gallery.alts.front", { name: variant.name })}
              className="h-[220px] w-full bg-contain bg-center bg-no-repeat"
              style={{ backgroundImage: `url("${variant.images.hero}")` }}
            />
            <div className="mt-2 flex items-center justify-center gap-2.5">
              <span
                aria-hidden
                className="inline-block size-[18px] rounded-full border-2 border-white"
                style={{ background: variant.swatch, boxShadow: "0 0 0 1.5px #E4DDF4" }}
              />
              <span className="text-[14.5px] font-extrabold text-[#1C1733]">{t("waitlistBand.yourColor", { name: variant.name })}</span>
            </div>
            <div className="mt-1.5 text-[13px] text-[#A8A2BC]">{t("waitlistBand.changeNote")}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

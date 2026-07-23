"use client";

/**
 * Sticky mobile CTA (≤800px): product + selected color + price line on the
 * left, the waitlist CTA on the right. Hidden on wider viewports.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { AIVO_PAD_CONFIG, padPriceDisplay } from "@/lib/aivo-pad";
import { usePadColor } from "./pad-color-context";
import { PadReserveLink } from "./PadReserveCta";

export function PadStickyCta() {
  const t = useTranslations("marketing.aivoPad");
  const { variant } = usePadColor();
  const price = padPriceDisplay(AIVO_PAD_CONFIG);
  const priceLine =
    price.status === "unannounced"
      ? t("price.unannounced.line")
      : t(`price.${price.status}.line`, { price: `$${(AIVO_PAD_CONFIG.basePrice ?? 0).toLocaleString("en-US")}` });
  return (
    <div className="fixed inset-x-0 bottom-0 z-[60] flex items-center justify-between gap-3.5 border-t border-[#EFEAF8] bg-white/95 px-[18px] py-3 shadow-[0_-10px_30px_rgba(30,20,60,0.08)] backdrop-blur min-[801px]:hidden">
      <div>
        <div className="font-heading text-base font-bold text-[#1C1733]">AIVO Pad · {variant.name}</div>
        <div className="text-[12.5px] font-bold text-[#8A82A0]">{priceLine}</div>
      </div>
      <PadReserveLink
        placement="sticky"
        className="whitespace-nowrap rounded-pill bg-gradient-primary px-[22px] py-3 font-heading text-[15px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        {t("common.cta")}
      </PadReserveLink>
    </div>
  );
}

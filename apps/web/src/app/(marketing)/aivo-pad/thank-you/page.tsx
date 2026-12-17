import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import { PadThankYouFrame } from "@/components/public-site/PadPages";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import * as React from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PadThankYou } from "@/components/marketing/pad/PadThankYou";

/**
 * AIVO Pad confirmation page. The record arrives via sessionStorage from the
 * reserve flow (no PII in URLs), so the page is client-rendered and noindexed.
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.aivoPad.thankYou");
  return {
    title: { absolute: t("meta.title") },
    robots: { index: false, follow: false },
  };
}

export default async function AivoPadThankYouPage() {
  if (oneProductPublicSiteEnabled()) return await PadThankYouFrame();
  return (
    <MarketingSurface variant="form">
    <div className="bg-[#FBFAFE]">
      <PadThankYou />
    </div>
    </MarketingSurface>
  );
}

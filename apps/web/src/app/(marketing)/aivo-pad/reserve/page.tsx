import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import { PadReserveFrame } from "@/components/public-site/PadPages";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import * as React from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { localizedAlternates } from "@/lib/seo";
import { PadReserveFlow } from "@/components/marketing/pad/PadReserveFlow";

/**
 * AIVO Pad waitlist + reservation flow (design_handoff_aivo_pad). Join free
 * ($0) or reserve with a refundable deposit (≥ $75, country-aware gateway).
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.aivoPad.reserve");
  return {
    title: { absolute: t("meta.title") },
    description: t("meta.description"),
    alternates: await localizedAlternates("/aivo-pad/reserve"),
  };
}

export default async function AivoPadReservePage() {
  if (oneProductPublicSiteEnabled()) return await PadReserveFrame();
  return (
    <MarketingSurface variant="form">
    <div className="bg-[#FBFAFE]">
      {/* useSearchParams (color/plan deep links) requires a Suspense boundary. */}
      <React.Suspense fallback={null}>
        <PadReserveFlow />
      </React.Suspense>
    </div>
    </MarketingSurface>
  );
}

import { getLocale } from "next-intl/server";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { TrustAiGovernance } from "@/components/public-site/TrustPages";
import { Trust } from "@/components/gate3/PublicPages";
import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("aiGovernance", "/trust/ai-governance");

export default async function TrustPage() {
  if (!oneProductPublicSiteEnabled()) return <Trust page="ai" />;
  return <TrustAiGovernance locale={await getLocale()} />;
}

import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { LegalDocument } from "@/components/public-site/LegalDocument";
import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import { LegalPage } from "@/components/marketing/LegalPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("cookie");

export default function CookiePage() {
  if (oneProductPublicSiteEnabled()) return <LegalDocument pageKey="cookie" />;
  return <MarketingSurface variant="legal"><LegalPage pageKey="cookie" /></MarketingSurface>;
}

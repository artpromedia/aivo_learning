import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { LegalDocument } from "@/components/public-site/LegalDocument";
import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import { LegalPage } from "@/components/marketing/LegalPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("ferpa");

export default function FerpaPage() {
  if (oneProductPublicSiteEnabled()) return <LegalDocument pageKey="ferpa" />;
  return <MarketingSurface variant="legal"><LegalPage pageKey="ferpa" /></MarketingSurface>;
}

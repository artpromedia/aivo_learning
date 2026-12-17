import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { LegalDocument } from "@/components/public-site/LegalDocument";
import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import { LegalPage } from "@/components/marketing/LegalPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("delete-account");

export default function DeleteAccountPage() {
  if (oneProductPublicSiteEnabled()) return <LegalDocument pageKey="delete-account" />;
  return <MarketingSurface variant="legal"><LegalPage pageKey="delete-account" /></MarketingSurface>;
}

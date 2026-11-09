import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import { LegalPage } from "@/components/marketing/LegalPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("cookie");

export default function CookiePage() {
  return <MarketingSurface variant="legal"><LegalPage pageKey="cookie" /></MarketingSurface>;
}

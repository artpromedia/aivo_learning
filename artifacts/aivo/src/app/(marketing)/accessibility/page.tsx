import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import { LegalPage } from "@/components/marketing/LegalPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("accessibility");

export default function AccessibilityPage() {
  return <MarketingSurface variant="legal"><LegalPage pageKey="accessibility" /></MarketingSurface>;
}

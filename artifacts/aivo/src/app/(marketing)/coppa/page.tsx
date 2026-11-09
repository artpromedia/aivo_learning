import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import { LegalPage } from "@/components/marketing/LegalPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("coppa");

export default function CoppaPage() {
  return <MarketingSurface variant="legal"><LegalPage pageKey="coppa" /></MarketingSurface>;
}

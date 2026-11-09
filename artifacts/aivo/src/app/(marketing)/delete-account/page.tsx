import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import { LegalPage } from "@/components/marketing/LegalPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("delete-account");

export default function DeleteAccountPage() {
  return <MarketingSurface variant="legal"><LegalPage pageKey="delete-account" /></MarketingSurface>;
}

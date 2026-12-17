import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import { LegalDocument } from "@/components/public-site/LegalDocument";
import { LegalDocumentPage } from "@/components/marketing/inner/LegalDocumentPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("privacy");

export default function PrivacyPage() {
  if (oneProductPublicSiteEnabled()) return <LegalDocument pageKey="privacy" />;
  return <LegalDocumentPage pageKey="privacy" />;
}

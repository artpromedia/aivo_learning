import { LegalDocumentPage } from "@/components/marketing/inner/LegalDocumentPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("privacy");

export default function PrivacyPage() {
  return <LegalDocumentPage pageKey="privacy" />;
}

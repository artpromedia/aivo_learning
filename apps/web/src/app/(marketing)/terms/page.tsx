import { LegalDocumentPage } from "@/components/marketing/inner/LegalDocumentPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("terms");

export default function TermsPage() {
  return <LegalDocumentPage pageKey="terms" />;
}

import { LegalPage } from "@/components/marketing/LegalPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("terms");

export default function TermsPage() {
  return <LegalPage pageKey="terms" />;
}

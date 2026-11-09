import { LegalDocumentPage } from "@/components/marketing/inner/LegalDocumentPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("trust");

export default function TrustPage() {
  return <LegalDocumentPage pageKey="trust" />;
}

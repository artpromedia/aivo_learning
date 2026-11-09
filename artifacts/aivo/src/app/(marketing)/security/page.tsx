import { LegalDocumentPage } from "@/components/marketing/inner/LegalDocumentPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("security");

export default function SecurityPage() {
  return <LegalDocumentPage pageKey="security" />;
}

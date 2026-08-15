import { LegalPage } from "@/components/marketing/LegalPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("security");

export default function SecurityPage() {
  return <LegalPage pageKey="security" />;
}

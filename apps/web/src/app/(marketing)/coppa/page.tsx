import { LegalPage } from "@/components/marketing/LegalPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("coppa");

export default function CoppaPage() {
  return <LegalPage pageKey="coppa" />;
}

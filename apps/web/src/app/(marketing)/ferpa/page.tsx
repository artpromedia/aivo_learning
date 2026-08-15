import { LegalPage } from "@/components/marketing/LegalPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("ferpa");

export default function FerpaPage() {
  return <LegalPage pageKey="ferpa" />;
}

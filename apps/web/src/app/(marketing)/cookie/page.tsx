import { LegalPage } from "@/components/marketing/LegalPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("cookie");

export default function CookiePage() {
  return <LegalPage pageKey="cookie" />;
}

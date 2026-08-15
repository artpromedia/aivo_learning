import { LegalPage } from "@/components/marketing/LegalPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("accessibility");

export default function AccessibilityPage() {
  return <LegalPage pageKey="accessibility" />;
}

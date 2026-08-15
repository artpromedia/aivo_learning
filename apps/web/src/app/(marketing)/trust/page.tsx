import { LegalPage } from "@/components/marketing/LegalPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("trust");

export default function TrustPage() {
  return <LegalPage pageKey="trust" />;
}

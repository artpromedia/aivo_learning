import { LegalPage } from "@/components/marketing/LegalPage";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("delete-account");

export default function DeleteAccountPage() {
  return <LegalPage pageKey="delete-account" />;
}

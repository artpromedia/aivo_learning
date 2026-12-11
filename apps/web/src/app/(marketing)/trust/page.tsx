import { Trust } from "@/components/gate3/PublicPages";
import { legalPageMetadata } from "@/components/marketing/legal-metadata";

export const generateMetadata = () => legalPageMetadata("trust");

export default function TrustPage() {
  return <Trust page="home" />;
}

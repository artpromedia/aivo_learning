import { Trust } from "@/components/gate3/PublicPages";
import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("privacyChildData", "/trust/privacy-child-data");

export default function TrustPage() {
  return <Trust page="privacy" />;
}

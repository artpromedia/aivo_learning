import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("referral", "/partners/referral");

export default function ReferralPartnersPage() {
  return <GtmSubPage ns="referral" path="/partners/referral" audience="partner" surface="dark" />;
}

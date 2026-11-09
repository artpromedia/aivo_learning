import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("referral", "/partners/referral");

export default function ReferralPartnersPage() {
  return <InnerPage ns="referral" path="/partners/referral" audience="partner" surface="dark" />;
}

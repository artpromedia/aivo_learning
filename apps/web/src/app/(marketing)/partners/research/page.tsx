import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("research", "/partners/research");

export default function ResearchPartnersPage() {
  return <GtmSubPage ns="research" path="/partners/research" audience="partner" surface="dark" />;
}

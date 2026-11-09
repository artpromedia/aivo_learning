import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("research", "/partners/research");

export default function ResearchPartnersPage() {
  return <InnerPage ns="research" path="/partners/research" audience="partner" surface="dark" />;
}

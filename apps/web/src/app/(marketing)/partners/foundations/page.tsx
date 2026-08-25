import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("foundations", "/partners/foundations");

export default function FoundationsPage() {
  return (
    <GtmSubPage ns="foundations" path="/partners/foundations" audience="partner" surface="dark" />
  );
}

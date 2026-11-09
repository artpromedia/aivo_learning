import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("foundations", "/partners/foundations");

export default function FoundationsPage() {
  return (
    <InnerPage ns="foundations" path="/partners/foundations" audience="partner" surface="dark" />
  );
}

import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("institutions", "/institutions");

export default function InstitutionsHubPage() {
  return (
    <GtmSubPage ns="institutions" path="/institutions" audience="institution" surface="dark" glow="cyan" />
  );
}

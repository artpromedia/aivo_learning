import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("providers", "/institutions/providers");

export default function ProvidersPage() {
  return (
    <GtmSubPage
      ns="providers"
      path="/institutions/providers"
      audience="institution"
      surface="dark"
      glow="cyan"
    />
  );
}

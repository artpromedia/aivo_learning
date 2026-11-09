import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("providers", "/institutions/providers");

export default function ProvidersPage() {
  return (
    <InnerPage
      ns="providers"
      path="/institutions/providers"
      audience="institution"
      surface="dark"
      glow="cyan"
    />
  );
}

import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("implementation", "/institutions/implementation");

export default function ImplementationPage() {
  return (
    <GtmSubPage
      ns="implementation"
      path="/institutions/implementation"
      audience="institution"
      surface="dark"
      glow="cyan"
    />
  );
}

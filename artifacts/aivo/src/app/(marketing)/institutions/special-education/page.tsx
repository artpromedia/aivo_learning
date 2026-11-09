import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("specialEducation", "/institutions/special-education");

export default function SpecialEducationMtssPage() {
  return (
    <InnerPage
      ns="specialEducation"
      path="/institutions/special-education"
      audience="institution"
      surface="dark"
      glow="cyan"
    />
  );
}

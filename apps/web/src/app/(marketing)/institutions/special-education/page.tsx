import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("specialEducation", "/institutions/special-education");

export default function SpecialEducationMtssPage() {
  return (
    <GtmSubPage
      ns="specialEducation"
      path="/institutions/special-education"
      audience="institution"
      surface="dark"
      glow="cyan"
    />
  );
}

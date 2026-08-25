import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("schoolsDistricts", "/institutions/schools-districts");

export default function SchoolsDistrictsPage() {
  return (
    <GtmSubPage
      ns="schoolsDistricts"
      path="/institutions/schools-districts"
      audience="institution"
      surface="dark"
      glow="cyan"
    />
  );
}

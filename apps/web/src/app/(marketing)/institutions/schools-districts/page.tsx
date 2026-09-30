import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { DistrictRolesAside } from "@/components/marketing/gtm/DistrictRolesAside";
import { DistrictEngagementPath } from "@/components/marketing/gtm/DistrictEngagementPath";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("schoolsDistricts", "/institutions/schools-districts");

export default function SchoolsDistrictsPage() {
  return (
    <GtmSubPage
      ns="schoolsDistricts"
      path="/institutions/schools-districts"
      audience="institution"
      tone="editorial"
      glow="cyan"
      heroAside={<DistrictRolesAside />}
      afterSections={<DistrictEngagementPath />}
    />
  );
}

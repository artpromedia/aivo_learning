import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";
import { DistrictRolesAside } from "@/components/marketing/gtm/DistrictRolesAside";
import { DistrictEngagementPath } from "@/components/marketing/gtm/DistrictEngagementPath";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("schoolsDistricts", "/institutions/schools-districts");

export default function SchoolsDistrictsPage() {
  return (
    <InnerPage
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

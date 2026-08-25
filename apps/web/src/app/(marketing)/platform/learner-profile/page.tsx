import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("learnerProfile", "/platform/learner-profile");

export default function LearnerProfilePage() {
  return (
    <GtmSubPage ns="learnerProfile" path="/platform/learner-profile" audience="platform" />
  );
}

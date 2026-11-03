import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("learnerProfile", "/platform/learner-profile");

export default function LearnerProfilePage() {
  return (
    <InnerPage ns="learnerProfile" path="/platform/learner-profile" audience="platform" />
  );
}

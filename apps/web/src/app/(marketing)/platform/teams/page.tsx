import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

export const generateMetadata = (): Promise<Metadata> => gtmMetadata("teams", "/platform/teams");

export default function TeamsPage() {
  return <InnerPage ns="teams" path="/platform/teams" audience="platform" />;
}

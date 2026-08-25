import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> => gtmMetadata("teams", "/platform/teams");

export default function TeamsPage() {
  return <GtmSubPage ns="teams" path="/platform/teams" audience="platform" />;
}

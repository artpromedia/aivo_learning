import type { Metadata } from "next";
import { AudiencePage, audienceMetadata } from "@/components/marketing/AudiencePage";

export const generateMetadata = (): Promise<Metadata> => audienceMetadata("districts", "/for-districts");

export default function ForDistrictsPage() {
  return <AudiencePage ns="districts" path="/for-districts" />;
}

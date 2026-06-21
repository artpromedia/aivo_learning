import type { Metadata } from "next";
import { AudiencePage, audienceMetadata } from "@/components/marketing/AudiencePage";

export const generateMetadata = (): Promise<Metadata> => audienceMetadata("specialEducation", "/for-special-education");

export default function SpecialEducationPage() {
  return <AudiencePage ns="specialEducation" path="/for-special-education" />;
}

import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> => gtmMetadata("whyAivo", "/why-aivo");

export default function WhyAivoPage() {
  return <GtmSubPage ns="whyAivo" path="/why-aivo" audience="platform" />;
}

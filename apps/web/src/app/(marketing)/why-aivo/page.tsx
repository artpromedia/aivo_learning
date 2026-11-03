import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

export const generateMetadata = (): Promise<Metadata> => gtmMetadata("whyAivo", "/why-aivo");

export default function WhyAivoPage() {
  return <InnerPage ns="whyAivo" path="/why-aivo" audience="platform" />;
}

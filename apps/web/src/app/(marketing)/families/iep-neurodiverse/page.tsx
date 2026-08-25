import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("iepNeurodiverse", "/families/iep-neurodiverse");

export default function IepNeurodiverseFamiliesPage() {
  return (
    <GtmSubPage ns="iepNeurodiverse" path="/families/iep-neurodiverse" audience="family" />
  );
}

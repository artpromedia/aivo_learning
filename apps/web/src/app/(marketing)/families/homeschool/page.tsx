import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("homeschool", "/families/homeschool");

export default function HomeschoolFamiliesPage() {
  return <GtmSubPage ns="homeschool" path="/families/homeschool" audience="family" />;
}

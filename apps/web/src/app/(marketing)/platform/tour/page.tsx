import type { Metadata } from "next";
import { GtmSubPage, gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";

export const generateMetadata = (): Promise<Metadata> => gtmMetadata("tour", "/platform/tour");

/**
 * Product tour — the static alternative IS the page until approved tour media
 * exists (a real recording with captions and a transcript). Shipping an empty
 * player or synthetic footage would violate the handoff's hard-failure list.
 */
export default function TourPage() {
  return <GtmSubPage ns="tour" path="/platform/tour" audience="platform" />;
}

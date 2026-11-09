import type { Metadata } from "next";
import { gtmMetadata } from "@/components/marketing/gtm/GtmSubPage";
import { InnerPage } from "@/components/marketing/inner/InnerPage";

export const generateMetadata = (): Promise<Metadata> =>
  gtmMetadata("government", "/partners/government");

/**
 * Government & strategic partnerships. GCC entry is partner-led and never
 * implies approved contracts or government relationships; Arabic routes stay
 * unpublished until `locale.ar.published` flips.
 */
export default function GovernmentPartnersPage() {
  return (
    <InnerPage ns="government" path="/partners/government" audience="partner" surface="dark" />
  );
}

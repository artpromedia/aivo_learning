import { MARKETING_OG_COPY, marketingOgCard } from "@/lib/marketing/og-card";

export const runtime = "nodejs";
export const alt = "Aivo for schools and districts";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return marketingOgCard(MARKETING_OG_COPY.institutions.title, MARKETING_OG_COPY.institutions.subtitle);
}

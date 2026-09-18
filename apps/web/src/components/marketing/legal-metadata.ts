/**
 * Canonical + hreflang metadata for the public legal / compliance pages.
 *
 * These routes are in the sitemap with locale alternates, so each page must
 * emit a matching canonical tag and hreflang set (previously none did, which
 * left the sitemap and page metadata disagreeing). Descriptions come from the
 * publication registry so page metadata and publication state stay in step.
 */
import type { Metadata } from "next";
import { LEGAL_PUBLICATION, type LegalKey } from "@/content/legal/publication";
import { localizedAlternates, marketingOpenGraph } from "@/lib/seo";

const TITLES: Record<LegalKey, string> = {
  privacy: "Privacy Policy",
  terms: "Terms of Service",
  cookie: "Cookie Policy",
  coppa: "COPPA Notice (Children's Privacy)",
  ferpa: "FERPA Notice (Student Records)",
  accessibility: "Accessibility at AIVO",
  security: "Security at AIVO",
  trust: "AIVO Trust Center",
  "delete-account": "Delete Your Account",
};

export const LEGAL_PATHS: Record<LegalKey, string> = {
  privacy: "/privacy",
  terms: "/terms",
  cookie: "/cookie",
  coppa: "/coppa",
  ferpa: "/ferpa",
  accessibility: "/accessibility",
  security: "/security",
  trust: "/trust",
  "delete-account": "/delete-account",
};

export async function legalPageMetadata(pageKey: LegalKey): Promise<Metadata> {
  const title = TITLES[pageKey];
  const description = LEGAL_PUBLICATION[pageKey].summary;
  const path = LEGAL_PATHS[pageKey];
  return {
    title: `${title} · AIVO Learning`,
    description,
    alternates: await localizedAlternates(path),
    openGraph: await marketingOpenGraph({ title, description, path }),
  };
}

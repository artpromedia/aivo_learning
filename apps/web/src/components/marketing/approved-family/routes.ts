import { appHostUrl } from "@/lib/marketing-links";

/**
 * Verified production route map passed to `ApprovedFamilySite` across all five
 * integrated marketing pages (and `/testimonials` alias).
 *
 * Keeps the approved `.html` links resolving to real Next.js App Router paths
 * and binds auth / institutional destinations to verified first-party routes.
 */
export function approvedFamilyRoutes(): Record<string, string> {
  return {
    "index.html": "/",
    "how-it-works.html": "/how-it-works",
    "family-stories.html": "/family-experiences",
    "pricing.html": "/pricing",
    "educators.html": "/educators",
    "https://app.aivolearning.com/signin": appHostUrl("/signin"),
    "https://app.aivolearning.com/signup": appHostUrl("/signup"),
    "https://aivolearning.com/trust": "/trust",
    "https://aivolearning.com/institutions": "/institutions",
    "https://aivolearning.com/institutions/discovery": "/institutions/discovery",
  };
}

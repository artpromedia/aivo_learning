/**
 * In-app article redirects. When an article is renamed, moved, or consolidated,
 * its old /articles/<slug> URL keeps working via a permanent redirect rather than
 * 404-ing a bookmark. Every `to` must resolve to a real article (broken-link gate).
 *
 * (Cross-domain redirects from the legacy aivolearning.com/help/* paths live in the
 * marketing app's next.config — see apps/web. This map is the help-center's own.)
 */
export interface HelpRedirect { from: string; to: string; permanent: boolean; note?: string }

export const ARTICLE_REDIRECTS: HelpRedirect[] = [
  // Plan articles use product names; keep older/alternate slugs working.
  { from: "pro-plan", to: "aivo-pro", permanent: true, note: "Canonical slug is the product name." },
  { from: "premium-plan", to: "aivo-premium", permanent: true, note: "Canonical slug is the product name." },
  { from: "what-the-family-plan-includes", to: "what-each-plan-includes", permanent: true, note: "Plans are Free/Pro/Premium/Enterprise; the family-specific article was generalized." },
  { from: "cancel-subscription", to: "cancellation", permanent: true },
  { from: "how-to-contact-support", to: "contact-support", permanent: true },
  { from: "forgot-password", to: "reset-a-password", permanent: true },
];

export function resolveArticleRedirect(slug: string): HelpRedirect | undefined {
  return ARTICLE_REDIRECTS.find((r) => r.from === slug);
}

export const REDIRECT_FROM_SLUGS = ARTICLE_REDIRECTS.map((r) => r.from);

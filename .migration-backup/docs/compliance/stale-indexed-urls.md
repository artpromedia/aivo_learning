# Stale indexed URLs — operator removal / reindex list

Generated 2026-08-15 during the host/SEO consolidation (WS3). The apex
`aivolearning.com` is the one canonical public host. `www.aivolearning.com`
permanently redirects (308, path and query preserved) — verified live against
production on 2026-08-15 by `scripts/smoke/smoke-host-routing.sh`.

Search-engine removal is an operator action (Search Console / Bing Webmaster);
code cannot complete it. This list is the input.

## 1. www variants (redirect in place; request reindex so the apex consolidates)

Every indexed `https://www.aivolearning.com/<path>` URL now 308s to
`https://aivolearning.com/<path>`. Submit the apex sitemap
(`https://aivolearning.com/sitemap.xml`) and use "Validate fix" /
URL-inspection on the www property. High-priority paths (from the sitemap):

- https://www.aivolearning.com/
- https://www.aivolearning.com/pricing
- https://www.aivolearning.com/tutors
- https://www.aivolearning.com/features
- https://www.aivolearning.com/how-it-works
- https://www.aivolearning.com/trust
- https://www.aivolearning.com/security
- https://www.aivolearning.com/accessibility
- https://www.aivolearning.com/privacy
- https://www.aivolearning.com/terms
- https://www.aivolearning.com/coppa
- https://www.aivolearning.com/ferpa
- https://www.aivolearning.com/for-families
- https://www.aivolearning.com/for-schools
- https://www.aivolearning.com/for-districts

## 2. Legal pages whose content changed materially (request recrawl on apex)

The following pages previously published placeholder/draft content and have
been rewritten; request recrawl so cached snippets stop showing bracketed
draft text:

- https://aivolearning.com/security
- https://aivolearning.com/trust
- https://aivolearning.com/accessibility
- https://aivolearning.com/cookie
- https://aivolearning.com/privacy
- https://aivolearning.com/coppa

## 3. Hosts needing operator verification before any indexing decision

- teacher.aivolearning.com, parent.aivolearning.com, district.aivolearning.com —
  answer 200 from an origin recorded as "external marketing wildcard" in
  `ci/components.json`. Operator must confirm what serves them and either
  bring them under the routing contract or retire them with redirects.
- status.aivolearning.com — referenced in the help-center pod environment but
  served by no ingress in this repo; the public status page is
  https://help.aivolearning.com/status.

## 4. Robots / sitemap state (for reference)

- One sitemap per host: apps/web (`/sitemap.xml`, apex URLs only, 10-locale
  hreflang) and apps/help-center (its own).
- `apps/web` canonicals/OG/JSON-LD resolve to the apex via
  `NEXT_PUBLIC_WEB_SITE_URL` (default `https://aivolearning.com`); the help
  center keeps `NEXT_PUBLIC_SITE_URL`.
- platform-admin is noindex by middleware header and has no sitemap.

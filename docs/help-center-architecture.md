# AIVO Help Center — Architecture

Production support site served at **help.aivolearning.com**. Independently
deployable Next.js 15 (App Router) app at `apps/help-center`, reusing the AIVO
brand, i18n registry, roles, and backend services.

## 1. Why a dedicated app

`apps/help-center` is its own workspace package (`@aivo/help-center`) with its own
`output: "standalone"` build, Dockerfile, and ingress — so it deploys and rolls back
independently of the marketing/learner apps. It reuses, rather than forks:

- **Brand/design tokens** — a self-contained mirror of the web app's Tailwind config + `globals.css` (same `--aivo-*` CSS variables, fonts, gradients) so it's visually identical to the screenshot. No dependency on the unbuilt `@aivo/brand` dist.
- **i18n** — the same `next-intl` setup and the **same 10-locale registry** (`en, es, fr, de, pt, zh, ja, ko, ar, hi`), default-unprefixed routing, `aivo_locale` cookie, RTL for Arabic.
- **Roles** — reads the shared `aivo_session` cookie; role names mirror `@aivo/security` `Role` (drift-gated).
- **Services** — Contact Support creates tickets via `admin-svc`, sends mail via `comms-svc`, audits via `audit-svc` (all optional; the app degrades gracefully when unset).
- **DB** — canonical Drizzle schema added to `packages/db` (`help_*` tables); a self-contained SQL migration with Postgres FTS ships in the image. When `DATABASE_URL` is set, support requests, feedback, search-failures, and admin drafts/versions persist to Postgres (`src/lib/db`); otherwise a durable file store under `/data` is the fallback. Published public articles always render from the file catalog (no runtime DB on the public path).

## 2. Content model

One canonical model (`src/content/types.ts`):

- `HelpArticle` — id, slug, title, summary, **structured `blocks`** (the authored body), categoryId/subcategoryId, audiences[], productAreas[], tags[], locale, status (`draft|in_review|published|archived`), visibility (`public|authenticated|internal`), owner, reviewer, version, productVersion, publishedAt, lastReviewedAt, **expiresReviewAt** (review deadline), timestamps, related[].
- `HelpCategory` — slug, title, description, icon, emoji, accent, audiences[], featured, groups[].
- `ArticleBlock` union — heading / paragraph / list / **steps** / **callout** (note·tip·warning·privacy) / table / code / image / video. Inline markup is a tiny safe subset (`**bold**`, `` `code` ``, `[label](article:slug | category:slug | contact | url)`) rendered to React nodes (no `dangerouslySetInnerHTML`).

**Content source abstraction** (`src/content/source.ts`) is the only data-access layer.
It currently reads the **file-backed seed catalog** (196 reviewed articles) so published
public pages render **statically** with no runtime DB call (fast, CDN-cacheable). Swapping
to the Postgres store is a change to this module's internals only.

**Canonical registry** (`src/content/registry.ts`) is the single place plan/tutor facts
live; billing and tutor content is **generated from it**, and it is **drift-gated** against
`@aivo/billing-entitlements` + `@aivo/brand` (validated, not hand-maintained).

## 3. Information architecture

16 categories (6 featured matching the screenshot + 10 expansion), each with a populated
landing page (featured articles, grouped lists, audience filters, recently-updated, related
categories, escalation). See `help-center-content-matrix.md`.

Routes use stable readable slugs: `/getting-started`, `/ai-tutors`, `/families-care-teams`,
`/schools-districts`, `/privacy-data`, `/billing-plans`, `/teachers`, `/therapists`,
`/caregivers`, `/accessibility`, `/troubleshooting`, … Articles live at `/articles/[slug]`.

## 4. Search

Self-contained engine (`src/lib/search.ts`) — no external dependency:

- Inverted-ish index over title (×8), tags (×6), summary (×4), category (×3), audience (×2), body (×1).
- **Synonyms** (`src/lib/synonyms.ts`) — child→learner, guardian→parent, cancel plan→cancel subscription, invoice→receipt, AAC→communication device, etc.
- **Typo tolerance** (bounded edit distance), **phrase matching**, exact-title boost, relevance ranking.
- **Locale + audience + role** filters; public viewer only on the public API (internal/draft never searchable).
- Highlighted, **HTML-escaped** excerpts; as-you-type suggestions; recent/popular; **no-result recovery** (suggested categories + contact) with non-PII failure logging.

Production upgrade path: PostgreSQL FTS — the `help_articles.search_vector` generated tsvector
+ GIN index ships in the migration; the search contract stays identical.

## 5. Support workflow

`/contact` → `POST /api/support/requests`:
validate (zod) → rate-limit (IP) → attachment check (type/size/executable guard) → persist
durably → create ticket (admin-svc) → assign request ID → confirmation email (comms-svc) →
notify/audit → confirmation screen (`/contact/success`). Duplicate submissions are
**idempotent** (dedupe key). Authenticated users can view **their own** request at
`/requests/[id]` (cross-user access denied). Collects only what's needed — **no** passwords,
card numbers, medical records, or sensitive disability detail; a honeypot drops bots silently.

## 6. Admin (content management)

`/admin` (gated to PLATFORM_ADMIN / SUPPORT / MARKETING). Draft → in_review → published →
archived lifecycle with **full version history**, **rollback**, deny-by-default **RBAC**
(`help.article.*`, editors create+review but cannot publish; publishers publish), **audit**
on every transition, and **search-index invalidation** on publish. Reports: content-integrity
(broken links, stale, missing owners, drafts-exposed, empty categories), feedback summary,
search no-result report, and the redirect map.

## 7. SEO

Per-page `generateMetadata` (canonical = `help.aivolearning.com`, OG, hreflang for all
locales + x-default); `sitemap.ts` (public published pages only — drafts/internal excluded);
`robots.ts` (disallows /api, /admin, /search, /contact/success, /requests); JSON-LD —
`Organization` + `WebSite` (+ SearchAction) + `FAQPage` (only the visible popular questions)
on the homepage, `TechArticle` + `BreadcrumbList` on articles, `ItemList` on categories.

## 8. i18n

Same `next-intl` request config + locale registry as the web app. UI chrome is fully
localized (English + Spanish shipped; the rest deep-merge over English with a clear
English-only fallback). Article **content** is English in this release; machine-translated
legal/billing/compliance content is **not** auto-published (requires review) — the model's
`help_article_localizations.translated_by` tracks `human|machine` for that gate.

## 9. Security

CSP + secure headers in middleware (no payment origins — tighter than the marketing app);
canonical-host enforcement; HTML-safe rendering (no raw HTML injection; search highlight is
escaped); upload type/size/executable validation; internal articles authorization-gated and
absent from public search/sitemap/metadata; analytics consent-gated and PII-free. See
`help-center-security-review.md` section in the readiness report.

## 10. Performance

Published articles are SSG (static) — no authenticated API on the public path; minimal client
JS (search box, language switcher, feedback, contact form, consent are the only client
components); images lazy-loaded; CDN-cacheable; analytics/support failures degrade gracefully.

## 11. Deployment

Image `ghcr.io/artpromedia/aivo-help-center` (`apps/help-center/Dockerfile`, repo-root
context) → `web-help-center` Deployment/Service/HPA + dedicated Ingress for
`help.aivolearning.com` (`infra/k8s/overlays/hetzner/help-center*.yaml`). Health at
`/api/health`. CI: `.github/workflows/help-center-image.yml`. See `help-center-launch-runbook.md`.

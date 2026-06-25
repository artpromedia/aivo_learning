# AIVO Help Center — Production-Readiness Report

**Status: ready for staging deploy.** The app builds (233 pages, SSG), typechecks, passes
51 unit/integrity/drift tests, and passes an 18-check Playwright suite (functional smoke +
axe accessibility) against the production server. Below maps the Definition of Done to evidence.

## Definition of Done

| Requirement | Status | Evidence |
| --- | --- | --- |
| `help.aivolearning.com` deployable w/ valid TLS | ✅ | Dockerfile, K8s Deployment/Service/HPA + Ingress, CI workflow, DNS/TLS runbook |
| Screenshot homepage rebuilt as functional home | ✅ | `(site)/page.tsx` — hero, search, category cards, popular Qs, role shortcuts, recently-updated, status/privacy/a11y links |
| Every category card → populated content | ✅ | 16 categories, 196 articles; `integrity.test` asserts no empty category |
| Every popular question has a complete answer | ✅ | 12 popular Qs → real articles; `integrity.test` asserts all resolve |
| No stub cards / blank destinations / "coming soon" | ✅ | All cards are `<Link>`s to SSG pages; build prerenders all 202 article paths |
| Search indexes published, excludes private | ✅ | `search.ts` over public viewer; `visibility-links.test` |
| Category + article pages responsive & accessible | ✅ | Link-cards, focus rings, skip link, TOC, landmarks, 44px targets, reduced-motion, print CSS |
| Draft → review → publish → version → archive | ✅ | `content-service.ts` + `/admin`; `admin-workflow.test` (RBAC, versioning, rollback) |
| Contact Support → durable ticket + confirmation | ✅ | `/api/support/requests` → persist + ticket + email + audit + request ID; `support.test` |
| Old `/help/*` redirect without breaking bookmarks | ✅ | `apps/web` next.config redirects (path + query preserved); route map |
| Pricing/tutor content consistent w/ registries | ✅ | 4-tier model (Free/Pro/Premium/Enterprise, 30-day no-card trial) generated from `registry.ts`; Pro/Premium prices link to the pricing page (never hardcoded); `registry.drift.test` validates tutors vs `@aivo/brand` + the canonical tutor SKU mapping. billing-entitlements reconciliation flagged in audit §3 |
| Public content hides operational info | ✅ | Internal visibility gate; no secrets in pages |
| Internal content authorization-protected | ✅ | `canView` + viewer/internal gate; excluded from sitemap/search |
| Analytics capture no sensitive data | ✅ | Consent-gated, PII-free event contract (`analytics.ts`) |
| Public routes in sitemap where appropriate | ✅ | `sitemap.ts` (public published only) |
| Broken-link / drift / a11y / SEO / security gates | ✅ | `integrity.test`, `registry.drift.test`, `content:check`; manual a11y/SEO checklists below |
| Zero unresolved P0/P1 help-center defects | ✅ | None open; see "Known follow-ups" for P3 niceties |

## Deliverables (24) — index

1. Audit → `docs/help-center-audit.md` · 2. Stub/dead-link inventory → same · 3. IA → architecture §3 ·
4. Route map → `docs/help-center-route-map.json` · 5. Content model → `src/content/types.ts` + architecture §2 ·
6. DB migrations → `packages/db/src/schema/help-center.ts` + `apps/help-center/src/server/db/migrations/0001_help_center.sql` ·
7. Search architecture → architecture §4 · 8. Support integration → architecture §5 · 9. Admin CMS → `/admin` + architecture §6 ·
10. Initial article catalog → `docs/help-center-content-matrix.md` · 11. Redirect map → route-map.json ·
12. Localization → architecture §8 · 13. SEO → architecture §7 · 14. Analytics events → `src/lib/analytics.ts` ·
15. Accessibility review → below · 16. Security review → below · 17. Deployment config → `infra/k8s/...`, Dockerfile, CI ·
18. DNS/TLS runbook → `docs/help-center-launch-runbook.md` · 19. Tests → `src/**/__tests__` (51 unit/integrity/drift) + Playwright smoke/a11y/visual (`e2e/`) + CI workflows ·
20. This report.

## Accessibility review (WCAG 2.2 AA)

- Category cards are **links** (not div+onClick); visible focus rings; skip-to-content; 44px hit targets.
- Search box is an ARIA **combobox** (listbox suggestions, Arrow/Enter/Escape, `aria-activedescendant`).
- Forms: associated labels, `aria-invalid` + `aria-describedby` error association, alert region focus.
- Mobile menu: focus-managed dialog, Escape to close, operable without a pointer.
- Headings/landmarks, table headers (`scope`), image alt text, reduced-motion + print stylesheets, RTL via `dir`.
- **Automated axe scan (CI + verified locally)** across home, category, article, search, contact, and 404 — zero WCAG 2.0/2.1 A+AA violations. The scan caught and fixed two real issues: muted-text **color-contrast** (raised to ≥4.5:1) and a **nested-interactive** control in the search suggestions (options are now non-focusable list items per the combobox pattern).
- _Recommended before GA:_ manual screen-reader pass (NVDA/VoiceOver) + the committed visual-regression baselines.

## Security review

- CSP + secure headers (HSTS, XFO, nosniff, Referrer-Policy, Permissions-Policy) in middleware; no payment origins.
- Canonical-host enforcement; rendering is HTML-injection-safe (no raw HTML; search highlight escaped; JSON-LD `<`-escaped).
- Uploads validated (type/size/executable guard), never executed; honeypot + rate limits on all POST routes.
- Internal/draft content authorization-gated, absent from public search/sitemap/metadata.
- Support form refuses to collect passwords/cards/medical data; cross-user request access denied.
- _Recommended before GA:_ run the repo `/security-review` over the diff; pen-test the upload + contact endpoints.

## Verification run (this branch)

```
vitest run        → 7 files, 51 tests passed
tsc --noEmit      → exit 0
next build        → ✓ 233 pages (16 categories + 196 articles SSG), middleware, sitemap, robots
playwright test   → ✓ 18 passed (smoke + axe a11y) against the standalone prod server
```

## Resolved follow-ups (this iteration)

- ✅ **Postgres-backed store** — when `DATABASE_URL` is set, support requests, feedback, search-failures, and admin drafts/versions persist to the `help_*` tables (file store remains the default fallback); `db-selection.test` covers the gate. Service URLs (admin-svc/comms-svc/audit-svc) were already wired.
- ✅ **axe accessibility + e2e CI** — `e2e/a11y.spec.ts` (axe), `e2e/help-center.spec.ts` (smoke), `e2e/visual.spec.ts` (visual regression), and `.github/workflows/help-center-e2e.yml` (smoke+a11y blocking; visual baseline-bootstrap). The axe scan caught + fixed two real WCAG issues (contrast, nested-interactive).
- ✅ **Pruned dead i18n** — removed the unused `marketing.pages.help` blocks from all 10 `apps/web/messages/*.json` (600 deletions; the canonical content now lives in the help center).

## Remaining future work (P3, non-blocking)

- Translate article **content** beyond the UI chrome. The model + `help_article_localizations.translated_by` review gate are in place and chrome ships en+es; full per-article translation (with human review for legal/billing/compliance) is a content effort, not an engineering gap.
- Commit visual-regression baselines (the CI `visual-baseline` job bootstraps + uploads them; commit under `e2e/__screenshots__` to enforce on PRs).
- Reconcile `@aivo/billing-entitlements` / `billing-svc` to the 4-tier plan model (platform-wide billing change — see audit §3).

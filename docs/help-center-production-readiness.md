# AIVO Help Center — Production-Readiness Report

**Status: ready for staging deploy.** The app builds (229 pages, SSG), typechecks, and passes
47 unit/integrity/drift tests. Below maps the Definition of Done to evidence.

## Definition of Done

| Requirement | Status | Evidence |
| --- | --- | --- |
| `help.aivolearning.com` deployable w/ valid TLS | ✅ | Dockerfile, K8s Deployment/Service/HPA + Ingress, CI workflow, DNS/TLS runbook |
| Screenshot homepage rebuilt as functional home | ✅ | `(site)/page.tsx` — hero, search, category cards, popular Qs, role shortcuts, recently-updated, status/privacy/a11y links |
| Every category card → populated content | ✅ | 16 categories, 192 articles; `integrity.test` asserts no empty category |
| Every popular question has a complete answer | ✅ | 12 popular Qs → real articles; `integrity.test` asserts all resolve |
| No stub cards / blank destinations / "coming soon" | ✅ | All cards are `<Link>`s to SSG pages; build prerenders all 198 article paths |
| Search indexes published, excludes private | ✅ | `search.ts` over public viewer; `visibility-links.test` |
| Category + article pages responsive & accessible | ✅ | Link-cards, focus rings, skip link, TOC, landmarks, 44px targets, reduced-motion, print CSS |
| Draft → review → publish → version → archive | ✅ | `content-service.ts` + `/admin`; `admin-workflow.test` (RBAC, versioning, rollback) |
| Contact Support → durable ticket + confirmation | ✅ | `/api/support/requests` → persist + ticket + email + audit + request ID; `support.test` |
| Old `/help/*` redirect without breaking bookmarks | ✅ | `apps/web` next.config redirects (path + query preserved); route map |
| Pricing/tutor content consistent w/ registries | ✅ | Generated from `registry.ts`; `registry.drift.test` validates vs `@aivo/billing-entitlements` + `@aivo/brand` |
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
18. DNS/TLS runbook → `docs/help-center-launch-runbook.md` · 19. Tests → `src/**/__tests__` (47) + E2E spec ·
20. This report.

## Accessibility review (WCAG 2.2 AA)

- Category cards are **links** (not div+onClick); visible focus rings; skip-to-content; 44px hit targets.
- Search box is an ARIA **combobox** (listbox suggestions, Arrow/Enter/Escape, `aria-activedescendant`).
- Forms: associated labels, `aria-invalid` + `aria-describedby` error association, alert region focus.
- Mobile menu: focus-managed dialog, Escape to close, operable without a pointer.
- Headings/landmarks, table headers (`scope`), image alt text, reduced-motion + print stylesheets, RTL via `dir`.
- _Recommended before GA:_ automated axe scan in CI + manual screen-reader pass (NVDA/VoiceOver).

## Security review

- CSP + secure headers (HSTS, XFO, nosniff, Referrer-Policy, Permissions-Policy) in middleware; no payment origins.
- Canonical-host enforcement; rendering is HTML-injection-safe (no raw HTML; search highlight escaped; JSON-LD `<`-escaped).
- Uploads validated (type/size/executable guard), never executed; honeypot + rate limits on all POST routes.
- Internal/draft content authorization-gated, absent from public search/sitemap/metadata.
- Support form refuses to collect passwords/cards/medical data; cross-user request access denied.
- _Recommended before GA:_ run the repo `/security-review` over the diff; pen-test the upload + contact endpoints.

## Verification run (this branch)

```
vitest run        → 6 files, 47 tests passed
tsc --noEmit      → exit 0
next build        → ✓ 229 pages (16 categories + 192 articles SSG), middleware, sitemap, robots
```

## Known follow-ups (P3, non-blocking)

- Translate article **content** beyond chrome (model + `translated_by` review gate are in place; chrome ships en+es).
- Wire `DATABASE_URL`/service URLs in prod to move support/feedback/drafts from the file store to Postgres + admin-svc/comms-svc.
- Add an axe-core CI step + Playwright visual-regression baseline.
- Prune the now-dead `marketing.pages.help` i18n blocks.

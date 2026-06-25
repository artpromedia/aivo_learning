# AIVO Help Center — Launch Runbook (DNS / TLS / Deploy)

Target: **help.aivolearning.com**. Image: `ghcr.io/artpromedia/aivo-help-center`.

## 0. Pre-flight (CI gates — must be green)

```bash
pnpm --filter @aivo/help-center test        # unit + integrity + drift gates (47 tests)
pnpm --filter @aivo/help-center typecheck    # tsc --noEmit
pnpm --filter @aivo/help-center build        # 229 pages, SSG verified
pnpm --filter @aivo/help-center content:check  # broken-link + plan/tutor drift gates
```

## 1. DNS

Add an A/AAAA (or CNAME to the ingress LB) record for `help` in the `aivolearning.com` zone,
proxied through Cloudflare (orange cloud), matching the other web subdomains:

```
help.aivolearning.com  →  <ingress load-balancer IP>   (Cloudflare proxied)
```

## 2. TLS

The dedicated ingress (`infra/k8s/overlays/hetzner/help-center-ingress.yaml`) references the
existing `cloudflare-origin-tls` secret and Cloudflare runs **Full** SSL. Add
`help.aivolearning.com` to the Cloudflare origin certificate's hostnames (or use a wildcard
`*.aivolearning.com` origin cert). No new cert-manager Issuer required — same pattern as the
other subdomains. Verify after deploy:

```bash
curl -svI https://help.aivolearning.com/api/health 2>&1 | grep -E "HTTP|SSL|subject"
```

## 3. Build + push image

CI (`.github/workflows/help-center-image.yml`) builds + pushes on merge to `main`. Manual:

```bash
docker build -f apps/help-center/Dockerfile -t ghcr.io/artpromedia/aivo-help-center:latest .
docker push ghcr.io/artpromedia/aivo-help-center:latest
```

## 4. Deploy

```bash
kubectl apply -f infra/k8s/overlays/hetzner/help-center.yaml          # Deployment + Service + HPA
kubectl apply -f infra/k8s/overlays/hetzner/help-center-ingress.yaml  # Ingress (help.aivolearning.com)
kubectl -n aivo-prod rollout status deploy/web-help-center
```

Env on the Deployment: `NEXT_PUBLIC_SITE_URL=https://help.aivolearning.com`,
`HELP_CANONICAL_HOST=help.aivolearning.com`, main-site/sign-in/status URLs. Optional (wire to
`help-center-secrets`): `DATABASE_URL`, `SUPPORT_SVC_URL`, `COMMS_SVC_URL`, `AUDIT_SVC_URL`,
`INTERNAL_SERVICE_TOKEN`. Without them the public site is fully functional; support/feedback
persist to the writable `/data` volume.

## 5. Managed Postgres (optional, for admin/localization/analytics persistence)

```bash
psql "$DATABASE_URL" -f apps/help-center/src/server/db/migrations/0001_help_center.sql
# (or, platform-wide) pnpm --filter @aivo/db db:migrate  # includes help_* tables
```

## 6. Turn on the legacy redirects

In the marketing app (`apps/web`), the redirects ship **temporary (308)**. After verifying
route parity (step 7), set `HELP_REDIRECTS_PERMANENT=true` and redeploy `web-marketing` to
flip them to **301**. (`NEXT_PUBLIC_HELP_CENTER_URL` defaults to the prod host.)

## 7. Post-deploy verification

- [ ] `https://help.aivolearning.com/` renders the homepage with all category cards.
- [ ] Every category card opens a populated page; spot-check `/getting-started`, `/billing-plans`.
- [ ] An article renders with TOC, breadcrumbs, feedback, related, contact CTA.
- [ ] Search returns results; a typo + synonym query works; no-result shows recovery.
- [ ] Contact Support creates a request, shows a request ID, returns a confirmation.
- [ ] `https://aivolearning.com/help/onboarding` → `https://help.aivolearning.com/getting-started` (query preserved).
- [ ] `https://aivolearning.com/help/billing-plans?x=1` → `…/billing-plans?x=1`.
- [ ] `/sitemap.xml` lists public pages only; `/robots.txt` disallows /admin + /api; a bad URL returns a 404 with the branded page.
- [ ] `/admin` is 403 for anonymous/parent; reachable for SUPPORT/MARKETING/PLATFORM_ADMIN.
- [ ] TLS valid; canonical host enforced (hit the LB IP host → 308 to help.aivolearning.com).

## 8. Monitor (first 48h)

Search no-result report (`/admin/reports`), 404 rate, support-submission errors,
`/api/health` probe, page performance/Core Web Vitals. Rollback = `kubectl rollout undo
deploy/web-help-center` (independent of other apps).

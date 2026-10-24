# [B18] Supply chain: dependency advisories, secret scanning, seed guard

## Gaps closed
- G-038 78 production-dependency advisories, 52 high (P1)
- G-037 gitleaks never scans history, `:latest` image, broad allowlist (P1)
- G-091 (code half) Seeds install `admin@aivo.dev` / `admin123` with no env guard (P2)
- G-080 (optional, if time) Actions pinned by tag, not SHA (P2)

## Prerequisites
B01, B02, B03, B04, B06 (the small P0 hotfixes land first so they are not blocked by a lockfile-wide change). Land this before B05 and B07 to B17, which then rebase on the new lockfile.

## Context
`pnpm audit --prod` on 2026-10-24 reported 78 distinct advisories (3 low, 25 moderate, 52 high findings). Highest-risk, by path:
- `drizzle-orm` SQL identifier injection GHSA-gpj5-g38j-94v9 (apps/web)
- `@fastify/static` route-guard bypass via path traversal GHSA-83w8-p2f5-377r and directory listing traversal GHSA-pr96-94w5-mx2h (identity-svc, admin-svc)
- `fastify` request body replacement GHSA-667r-xxjv-c9mm and schema bypass GHSA-w2qp-rph6-63g4 (admin-svc; check every Fastify service)
- `find-my-way` HTTP/2 DoS GHSA-c96f-x56v-gq3h
- `@xmldom/xmldom` element-name injection GHSA-w2rr-34g9-rvrj and fragment injection GHSA-6gmq-8vp8-gcm6 (packages/sso, SAML)
- `@fastify/busboy` multipart DoS GHSA-xjh9-v7x6-24jw and CRLF injection GHSA-gxm5-99cw-xjw9 (assessment-svc uploads)
- `axios` ReDoS GHSA-c29m-xwm3-cm6r and prototype pollution GHSA-vh66-26gq-q6x8, `follow-redirects` credential leak GHSA-q3jh-wrc6-jgq8 (comms-svc)
- `next-intl` open redirect GHSA-8f24-v5vv-gm5j, `postcss` file read GHSA-6g55-p6wh-862q, `zod` memory exhaustion GHSA-mrhx-c7xc-m3w5 (help-center)
- `sharp` libvips CVEs GHSA-f88m-g3jw-g9cj (identity-svc), `@simplewebauthn/server` registration verification GHSA-6hxq-p678-4hr2 (identity-svc, low but auth-relevant)
- `qs` array-limit bypass (billing-svc), `fast-uri` host confusion, `brace-expansion`, `nanoid`, `image-size`, `browserslist`, `source-map-js`, `baseline-browser-mapping`
`.github/workflows/gitleaks.yml:25-27` runs `zricethezav/gitleaks:latest detect --no-git`. `.gitleaks.toml:9` allowlists `(.*?)(test|spec|fixture|seed|demo)(.*?)`, which matches any path containing those substrings (for example `latest`, `inspect`, `speed`, `assessment`).
`packages/db/src/seed.ts:28-37` and `seed-demo.ts:43-49` create a PLATFORM_ADMIN `admin@aivo.dev` with password `admin123` (the demo seed rehashes with argon2 "so it works against the production login flow") and check no environment.

## Files to read first
1. Root `package.json` `pnpm.overrides` (if any), `pnpm-workspace.yaml`, `renovate.json`
2. `package.json` of apps/web, apps/help-center, services/admin-svc, identity-svc, assessment-svc, comms-svc, billing-svc, packages/sso, packages/stage-ui
3. `.github/workflows/gitleaks.yml`, `.gitleaks.toml`
4. `packages/db/src/seed.ts`, `seed-demo.ts`, `scripts/migrations/migration-preflight.sh` (production-target detection pattern)
5. `zizmor.yml`

## Required changes
1. Upgrade direct dependencies to patched versions for every high advisory above; for transitive ones use `pnpm.overrides` with the minimum patched version. For Fastify, upgrade all services together (same major) and run every Fastify service's suite. Do not take a new major unless the advisory has no patched version in the current major; if you must, say why.
2. Re-run `pnpm audit --prod --audit-level high` and reach zero high findings, or list each remaining one with the reason (no patch available, not reachable) in the report.
3. Add `pnpm audit --prod --audit-level high` as a blocking step in `ci.yml` with an allowlist file `ci/audit-allowlist.json` (advisory id, reason, expiry date ≤ 30 days).
4. gitleaks: pin the image by digest (current stable release), keep `--no-git` for the PR tree scan, add a second job on push to main and nightly that runs `detect` over full history (`fetch-depth: 0`). Replace the allowlist path regex with anchored patterns: `^(.*/)?(__tests__|tests?|fixtures?|e2e)/`, `\.(test|spec)\.[cm]?[jt]sx?$`, `^packages/db/src/seed[^/]*\.ts$`, keep the lockfile and `.dc.html` entries. Run the history scan once now and report findings (do not paste secret values).
5. Seeds: both scripts refuse to run unless `ALLOW_DEMO_SEED=1` and the target database host is not in the production host list (reuse the production detection logic from `migration-preflight.sh`). Replace the fixed password with a random one printed once to stdout. Keep CI and local e2e working by setting `ALLOW_DEMO_SEED=1` where they seed.
6. Optional if time remains: SHA-pin third-party actions using Renovate's `helpers:pinGitHubActionDigests` preset and tighten `zizmor.yml` `unpinned-uses` to `hash-pin`.

## Constraints
- No new dependencies beyond version bumps.
- Lockfile regenerated with `pnpm install`, never hand-edited.
- Every package's typecheck and tests must pass after upgrades.

## Tests to write
- `packages/db/src/__tests__/seed-guard.test.ts`: without `ALLOW_DEMO_SEED` → throws; production-like host → throws.
- gitleaks config self-test: a fake key in `src/latest-config.ts` is detected; one in `src/__tests__/x.test.ts` is not.
- SAML regression: `packages/sso` tests pass on the upgraded xmldom.

## Verification commands
```
pnpm install --frozen-lockfile
pnpm audit --prod --audit-level high
pnpm turbo typecheck
pnpm turbo test
pnpm turbo lint
docker run --rm -v "$PWD:/repo" zricethezav/gitleaks@<digest> detect --source /repo --config /repo/.gitleaks.toml
pnpm e2e:golden-journey
```

## Definition of done
- Zero high advisories or each remaining one justified with expiry; history scan run and findings reported; seeds cannot run against production.
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B18`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working. List major-version bumps and any secret found in history (location only).

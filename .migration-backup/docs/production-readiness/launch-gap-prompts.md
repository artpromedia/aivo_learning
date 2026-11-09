# Launch Gap Prompts — Final Sweep 2026-07-30

**Sweep verdict:** Platform code is production-ready and deployed (`fc114db1` promoted to
`aivo-prod`, all 9 deploy jobs green). Web↔mobile parity is enforced by blocking gates
(release-gate 41/41 on Linux CI, `mobile:parity:strict` zero-tolerance, exception matrix
clean, 375/375 mobile tests, E2E UI journeys green). Store binaries exist for both
platforms (iOS 1.0.0 build 12 `STORE`, Android 1.0.0 versionCode 59 `production`).

**The apps cannot be launched yet.** Three launch-blocking gaps remain — none are
platform-code defects; each is finishable with the prompts below plus operator sign-off.

| # | Gap | Blocks | Kind |
|---|-----|--------|------|
| 1 | ~~Item bank: 309/321 items `pending_human_review`~~ **CLOSED 2026-08-14** — human review signed off by Ofem E. Ofem (Director), recorded per-item with attribution; remaining step is one run of the Import — Assessment bank workflow (v1 + v2) | First-run learner experience | Done (operational import run pending) |
| 2 | Store submission: credentials unprovisioned, no submit lane in CI | App Store / Play launch | Code + operator secrets |
| 3 | App links: prod serves `APPLETEAMID` placeholder AASA + empty assetlinks fingerprints | Universal/app links open browser, not app | Operator env + regression gate |

---

## Gap 1 — Item-bank human review (309 items) — CLOSED 2026-08-14

**Resolution:** human curriculum review of the 309 AI-authored items was completed
and signed off by **Ofem E. Ofem (Director)**; the sign-off is recorded per-item in
`assessment-bank-v2.json` (`review.status: approved` + `reviewedBy`/`reviewedAt`,
with authoring provenance and reviewer rationales retained for audit) and the
importer computes `review_state = approved` from the items. Remaining step is
operational only: run the "Import — Assessment bank" workflow (v1 + v2) against
staging/production. The prompts below are retained for historical context and for
any future review cycle (a v3 bank would re-enter this queue).

**Ground truth (at the time this gap was open):** `packages/item-bank/data/assessment-bank-v2.json` — 321 items, 12
`approved`, 309 `pending_human_review`. The production review gate
(assessment-svc) refuses to serve unreviewed banks: baseline start 5xxs with only
pending banks. Per platform safety rule, **the approval itself must be human** — do not
prompt any model to flip `review.status`.

### Claude-design prompt

```
You are designing the human curriculum-review workflow for AIVO Learning's assessment
item bank. Context: packages/item-bank/data/assessment-bank-v2.json holds 321 K-12
items (6 subjects); 309 are review.status="pending_human_review". Each item carries
stem, options with misconception-targeted distractor rationales, answer key, grade,
skill alignment, authored-provisional IRT targets, and review.rationale. The importer
(pnpm assessment:bank:import:v2) recomputes the bank-level review_state from item
statuses, and production serving flips automatically when the bank is approved —
review.status must NEVER be edited in the database directly.

Design a reviewer experience that lets 1-3 curriculum reviewers clear 309 items
accurately in under a week:
1. Review console information architecture: queue views by subject × grade band,
   item card layout (stem, options, key, rationale, IRT targets, flags), keyboard-first
   approve / needs-changes / reject flow with required attribution + note on any
   non-approve decision.
2. Batch affordances that stay honest: filter by skill, approve-after-review batches,
   but no select-all-approve; every approval records reviewer identity + timestamp.
3. Progress + audit surfaces: per-subject completion, export of the review ledger
   (who approved what, when), and how the final re-validate + re-import step is
   presented so the reviewer can trigger it confidently.
4. Where it lives: platform-admin (admin.aivolearning.com) new /platform/item-review
   console vs. a local-first CLI/TUI workflow — recommend one, considering that the
   bank is a git-versioned JSON file and the source of truth must remain the file
   (PR-based review trail), not a database.
Deliver: user flows, screen states (empty/in-progress/complete/error), copy for every
decision state, and the exact handoff contract to engineering (component list, data
shapes read from the bank file, mutation = file edit + PR).
```

### Claude-code prompt

```
Implement the item-bank review tooling designed for AIVO Learning (repo:
artpromedia/AIVO-LEARNING-ENTERPRISE-READY, pnpm + turbo monorepo, Node 22).

Ground rules:
- Source of truth is packages/item-bank/data/assessment-bank-v2.json. All mutations
  are file edits committed via git; review.status may only move to "approved" with a
  human-supplied --reviewer attribution. Never auto-approve, never touch the database,
  never fabricate review notes.
- pnpm assessment:bank:validate must pass after every mutation (it enforces structure,
  per-grade coverage floors, answer-key validity, letter balance, difficulty ladder,
  and review honesty). The importer recomputes review_state — do not hand-set it.

Build:
1. packages/item-bank/scripts/review-cli.mjs — an interactive TUI (plain node, no new
   heavy deps; use readline) that walks the pending queue filtered by --subject/--grade,
   renders each item (stem, options, key, distractor rationales, IRT targets,
   review.rationale), and on keypress records approve/needs-changes/reject with
   --reviewer "<Name> <email>" attribution and an optional note; writes back to the
   JSON preserving key order and formatting (2-space indent), and prints a session
   summary (approved/flagged counts, remaining per subject).
2. A --report mode that emits the review ledger (item id, status, reviewer, timestamp,
   note) as CSV for audit export.
3. Wire "item-bank:review" and "item-bank:review:report" scripts into package.json.
4. Tests (node:test) covering: refuses approve without --reviewer, JSON round-trip
   preserves untouched items byte-identically, ledger report shape, and validator
   passes on a synthetic post-review bank. Follow the repo's existing test style in
   packages/item-bank. Read files with CRLF-safe patterns and build paths with
   fileURLToPath (Windows checkouts are a supported dev environment).
5. Update docs/production-readiness/release-decision.md Ground-1 "To clear" section to
   reference the CLI workflow.
Definition of done: pnpm -F @aivo/item-bank test green, assessment:bank:validate green,
review of one real item end-to-end documented in the PR description (but leave all 309
statuses untouched — the humans do that part).
```

**Operator step (cannot be prompted away):** curriculum reviewer(s) run the CLI, approve
the 309 items, then `pnpm assessment:bank:validate && pnpm assessment:bank:import:v2`
and promote through the normal pipeline. Production serving flips automatically.

---

## Gap 2 — Store submission lane

**Ground truth:** finished binaries exist (iOS `6e6be369…` build 12 STORE-signed IPA;
Android `e2d9d03f…` vc 59 production AAB). `apps/mobile/eas.json` `submit.production`
is fully parameterized (`$GOOGLE_PLAY_SERVICE_ACCOUNT_KEY_PATH`, `$APPLE_ID`,
`$ASC_APP_ID`, `$APPLE_TEAM_ID`, `$ASC_API_KEY_*`) but the secrets do not exist and no
workflow ever runs `eas submit`. Play listing copy exists
(store assets @ b6071eda); ASC app record must be created under the enrolled Apple
Developer account (bundle id `com.aivolearning.aivo`).

### Claude-code prompt

```
Add a store-submission lane to AIVO Learning's mobile release pipeline (repo:
artpromedia/AIVO-LEARNING-ENTERPRISE-READY; workflow .github/workflows/mobile.yml;
apps/mobile is npm-managed, EAS project id fb7fb48b-4d54-42f5-af77-eeaff23cb2e1,
iOS bundle id com.aivolearning.aivo, Android package com.aivo.mobile).

Requirements:
1. New workflow_dispatch job "submit" in mobile.yml with inputs platform
   {android|ios|all} and build_id (optional — default: latest FINISHED production
   build for each platform, resolved via eas build:list --json). It must run
   eas submit --profile production --id <build-id> --non-interactive per platform.
2. Secrets contract (GitHub Actions secrets, fail-closed preflight step that names
   exactly what is missing and exits 1 BEFORE any submit attempt):
   - GOOGLE_PLAY_SERVICE_ACCOUNT_KEY_JSON (written to a temp file; export
     GOOGLE_PLAY_SERVICE_ACCOUNT_KEY_PATH to it)
   - ASC_API_KEY_P8 (written to temp; export ASC_API_KEY_PATH), ASC_API_KEY_ID,
     ASC_API_KEY_ISSUER_ID, ASC_APP_ID, APPLE_TEAM_ID, APPLE_ID
   Never echo secret values; mask paths in logs.
3. Post-submit verification step: poll eas submit:list (or the submission id from
   stdout) until the submission reaches a terminal state; fail the job on ERRORED and
   surface the store's rejection reason verbatim.
4. Follow the workflow's existing conventions (concurrency groups, permissions:
   read-all default, pinned action SHAs — mirror how existing jobs pin actions).
   Remember the repo lesson: an EAS step with --no-wait proves only submission
   acceptance, so this job must NOT use --no-wait.
5. Docs: extend docs/mobile/store-publishing runbook (or create
   docs/mobile/store-submission.md if absent) with: one-time setup (create ASC app
   record for com.aivolearning.aivo, generate ASC API key with App Manager role,
   create Play service account with release-manager grant, first-submission-manual
   caveat for Play), the exact gh secret set commands (values redacted), and the
   dispatch command: gh workflow run mobile.yml -f submit=true -f platform=all.
6. Validation: workflow must pass zizmor (repo has zizmor.yml) and actionlint if
   configured. No changes to build jobs.
Definition of done: dry-run the preflight polarity both ways by simulating missing
secrets in a fork-safe way (a unit-style bash test or a job-level if guard proven in
the PR), and document that the first real dispatch happens only after the operator
provisions the 7 secrets.
```

**Operator steps:** enroll/confirm Apple Developer account standing; create the ASC app
record (`com.aivolearning.aivo`) + API key; create the Play service account and grant it
release management on `com.aivo.mobile`; upload the first Play AAB manually if Play
requires it (first-ever upload frequently must be via Console); set the 7 GH secrets;
dispatch the submit job.

---

## Gap 3 — Verified app links (AASA / assetlinks)

**Ground truth (verified live post-deploy):**
`https://app.aivolearning.com/.well-known/apple-app-site-association` serves
`"APPLETEAMID.com.aivolearning.aivo"` (placeholder team id — `NEXT_PUBLIC_APPLE_TEAM_ID`
unset in prod) and `assetlinks.json` serves `"sha256_cert_fingerprints": []`
(`ANDROID_SIGNING_FINGERPRINTS` unset). The routes degrade honestly (server-side
warnings, no fabricated values) — but on-device verification will fail, so universal/app
links open the browser instead of the app.

### Claude-code prompt

```
Close the app-link provisioning gap for AIVO Learning (repo:
artpromedia/AIVO-LEARNING-ENTERPRISE-READY). The AASA/assetlinks routes exist
(apps/web/src/app/.well-known/ — app-links.ts reads NEXT_PUBLIC_APPLE_TEAM_ID and
ANDROID_SIGNING_FINGERPRINTS and degrades to a clearly-marked placeholder / empty list
when unset). Production currently serves the placeholder — links won't verify on-device.

Deliver:
1. Release-gate check scripts/check-app-link-artifacts.mjs: fetches
   $APP_LINK_BASE_URL/.well-known/apple-app-site-association and assetlinks.json and
   fails (exit 1, named finding) when the AASA appID contains APPLETEAMID or the
   fingerprint list is empty. Wire it as a post-deploy verification step in
   .github/workflows/deploy-production.yml's smoke stage, env-gated so it WARNS (not
   fails) until APP_LINK_ENFORCE=true — flip the default to enforce in the same PR but
   behind a clearly-named repository variable so the operator controls the cutover.
   Repo conventions: .mjs gates live in scripts/, use fileURLToPath for any path from
   import.meta.url (Windows dev support), no new dependencies (use global fetch).
2. Values plumbing: add NEXT_PUBLIC_APPLE_TEAM_ID and ANDROID_SIGNING_FINGERPRINTS to
   the web-learner env manifests (infra/k8s web overlays and/or the ExternalSecrets
   property list under aivo-<env>/platform — follow how existing NEXT_PUBLIC_* vars
   reach web-learner; check infra/k8s/web/ and infra/external-secrets/). Values stay
   empty-string sentinels until the operator supplies them (repo convention:
   feature-detected OFF, ESO syncs empty strings fine).
3. Unit tests for the checker (pass/fail polarity against fixture JSON).
4. Runbook snippet in docs/mobile/ (extend the existing app-links doc): where the two
   values come from — Apple Team ID from developer.apple.com membership page;
   fingerprints from Play Console → Setup → App signing (BOTH the Play-managed app
   signing key and the upload key SHA-256s, comma-separated) — and the exact vault/
   kubectl steps used for env provisioning in this cluster (Vault kv put
   aivo-prod/platform + ESO refresh, mirroring existing provisioning scripts under
   .localdev/secrets-kit-ops if referenced in docs).
Definition of done: checker green against a mocked correct payload, red against
today's live prod payload (prove both in tests), zizmor-clean workflow change.
```

**Operator steps:** supply the real Apple Team ID + Play signing fingerprints into
Vault (`aivo-prod/platform`) / the env manifests; roll web-learner; flip
`APP_LINK_ENFORCE=true`; re-run the checker; then (iOS) confirm CDN pickup via
Apple's AASA CDN validator and (Android) `adb shell pm verify-app-links`.

---

## Launch checklist (order matters)

1. ☐ Gap 1: human review of 309 items → re-validate → re-import → verify baseline
   start serves approved items in prod.
2. ☐ Gap 3: provision team id + fingerprints → links verify on-device.
3. ☐ Gap 2: provision store credentials → dispatch submit (Android first — Play review
   is faster; iOS App Review typically 1–3 days).
4. ☐ Store review compliance re-check before submit: IAP position (iOS purchases via
   react-native-iap / iap.ios.ts — confirm no Stripe checkout URL reachable inside the
   native iOS purchase flow), privacy nutrition labels, COPPA/kids-category
   declarations, data-safety form (Play).
5. ☐ Post-approval: staged rollout (Play 10% → 100%; iOS phased release), watch
   crash-free sessions + OTA channel health (`eas update` production channel,
   fingerprint runtime policy protects native/JS compatibility).

Everything else — platform web surfaces, backends, migrations 0186–0189, staging
certification, production promotion — is DONE as of `fc114db1` (deploy run
30597153509, all jobs green; edge 200 on apex/app/admin/help).

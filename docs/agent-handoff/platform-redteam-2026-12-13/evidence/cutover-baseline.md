# Cutover baseline (D21), 2026-12-15

What is true today about finishing D0 to D20 and moving production to the new design. Written for the lead's D21 review (`cutover/prompt-claude-code.md`). Every line says where it comes from. Nothing here was run against staging or production: run lists, the ruleset and file contents were read through the GitHub API and git.

**Commits read.**

- `main` at `7eaba0228` (2026-12-14, PR #602).
- `integration/platform-redteam-2026-12-13` at `0c3935488` (2026-12-15).
- What production runs: `8771b9f1a` (Deploy — Production run 125).

## 1. Production today

| Fact | Source |
| --- | --- |
| The last production deploy attempt is run 125 (id 48928001595, `8771b9f1a`, 2026-12-12). It failed at the smoke step after identity-svc and web-learner had rolled out. Runs 120 to 123 (15 Nov to 3 Dec) also failed. | Actions API, `deploy-production.yml` runs; `evidence/integrations.md` IN-1 |
| No production deploy has run since 2026-12-12. | Same run list |
| `main` at `7eaba0228` is staging-certified: Deploy — Staging run 1299 (id 49374586920) succeeded on 2026-12-14. Runs 1296 to 1298 failed. | Actions API, `deploy-staging.yml` runs |
| **The hosted-model window in production ends on 2026-12-16.** Production's ai-svc values at `8771b9f1a` set `AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL: "2026-12-16"`. The comment beside it says: "afterwards ai-svc refuses to boot with these settings and the running pods stop bridge, speech and (D1) legacy-fallback egress". `main` and the integration branch carry `"2026-12-27"` (PR #598), but that value reaches production only with a production deploy. | `infra/helm/aivo-service/values-production-ai-svc.yaml:67-83` at `8771b9f1a`, `main`, integration |
| The rule for the date: extend it before it passes, one reviewed release at a time, at most 14 days ahead of the deploy day. | Same comment; `docs/aivo-model-program/serve-today-2026-11-28/HOSTED_VENDOR_WINDOW_RUNBOOK.md` |
| The unchecked learner instant login (IN-1) is open on `main` and in production. The fix (`40b6dbaa3`) is on the integration branch. On 2026-12-15 the owner told the lead to wait for Devin's work before opening its pull request. | `services/identity-svc/src/routes/learner-sso.ts` on `main`; `lead-status.md` lead log, 2026-12-15 |

## 2. The integration branch and `main`

| Fact | Source |
| --- | --- |
| The integration branch is 595 commits ahead of `main` and 6 behind. | `git rev-list --count` |
| No pull request from the integration branch to `main` is open. Twenty open pull requests target `main` or each other, among them the B-series control-plane stack (#578 to #590). | Pulls API |
| Pushes to the integration branch start no workflow, so no CI run covers its head. | `lead-status.md`, "Base" |
| The `main` ruleset needs 10 checks: `verify`, `release-gate`, `cross-platform-status`, `admin-svc-district-certification`, `migration-cycle / migration-cycle`, `validate`, `api-e2e`, `security-gate`, `gitleaks` and `scan`. It is in strict mode, so the branch must be up to date with `main`. It also needs one approving review and blocks force pushes and deletion. The admin role may bypass it. | Ruleset `main-governance-aivo-dr-0021c` (21429914) |

## 3. What a production deploy requires

From the header of `.github/workflows/deploy-production.yml` on `main`:

- the image for the exact commit, carrying the staging-certified marker for the same digest;
- the post-image agent certification, bound to the commit and the ai-svc and tutor-svc digests;
- the reviewer's approval in the `production` environment;
- the candidate evidence for the exact commit: CI, Security, gitleaks, SBOM, API and UI E2E, real-infra E2E, the release manifest and the staging deployment of the same manifest;
- for mobile scope, real-device certification and store evidence, unless the run is dispatched with `require_mobile=false` and a reason. D9 allows that for web and backend only, until the first green exact-release run and never after 2027-01-10;
- after the rollout, a post-rollout verdict: a rollout no older than 72 hours, with no other production change since.

The P11 production certificate (`production-certificate.yml`) is the only artifact that can declare a production GO.

## 4. The new design is behind switches, all off in production

Values on the integration branch. "Base" is `infra/k8s/web/base/feature-flags-configmap.yaml`; the staging and production overlays are `infra/k8s/web/overlays/*/kustomization.yaml`; the descriptions are from `packages/feature-flags/src/enterprise-flags.ts`. A dash means the overlay does not set it, so the base value holds.

| Switch | What it shows (from its description) | Base | Staging | Production |
| --- | --- | --- | --- | --- |
| `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` | "the age-respectful learner experience and grade-free Studio task projection" (D11 to D13) | false | - | - |
| `AIVO_FEATURE_LEARNER_STAGE_V1` | "Opt-in bounded lesson frame. Kill switch restores the legacy frame" | false | - | - |
| `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` | Unified Learning Studio (web) | not in base | true | - |
| `AIVO_FEATURE_ADULT_EXPERIENCE_V2` | In the ConfigMap; not declared in `enterprise-flags.ts`. Purpose not checked | false | - | - |
| `AIVO_FEATURE_ADMIN_DASHBOARDS_V3` | "the rebuilt shell and Home for district, school and sponsor administrators" (D14) | false | - | - |
| `AIVO_FEATURE_ONE_PRODUCT_ACCESS` | "the rebuilt access frame for sign-in, account entry, recovery, invitations, status pages and onboarding" (D15) | false | - | - |
| `AIVO_FEATURE_ONE_PRODUCT_FAMILY` | "the rebuilt family workspace" (D15) | false | - | - |
| `AIVO_FEATURE_ONE_PRODUCT_EDUCATOR` | "the rebuilt educator workspace and the shared learner record" (D15) | false | - | - |
| `AIVO_FEATURE_ONE_PRODUCT_IEP` | "the rebuilt IEP interface and the adult assessment screens" (D15) | false | - | - |
| `AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE` | "the rebuilt public site shell and pages" (D15) | false | - | - |
| `AIVO_PLATFORM_HOME_V3` | The rebuilt platform home in `apps/platform-admin` (D14 choice 4); server-only | unset | unset | unset |
| `AIVO_PLATFORM_CONTROL_PLANE_V2` | Gates 27 files, both sign-in pages and two layouts; `apps/platform-admin/CONTROL_PLANE.md` says not to enable it on unit tests alone | unset | unset | unset |
| `AIVO_FEATURE_ORG_ADMIN_V2` | The current customer admin shell that D14's V3 replaces | true | - | - |

What this means:

- **A green staging run today certifies the old design.** Of the new-design switches, staging turns on only the Unified Learning Studio.
- **The D14 rule for staging.** A switch's staging `"true"` line arrives in the commit where the lead integrates the rebuilt screens, not before (`lead-status.md`, "D14", "How it ships").
- **The flag-change check.** `check-flag-change-declared` fails a pull request that changes a learner-surface flag unless the same pull request changes a matching flow or spec, or adds a record under `docs/release/flag-evidence/` (`lead-status.md`, Wave 2 lead items).
- **The old D14 files.** Until the removal step they stay as they are: `OrgShell`, `OrgHome` and `components/admin/v2/home/`, `AdminDashboardShell`, `AdminConsoleShell`, `SponsorDashboard.tsx` and `AdminCharts.tsx`. The platform console has two shells, `PlatformShell` and `ControlPlaneShell` (`lead-status.md`, "D14").
- **Other features off in production but on in staging:** classroom sync (four flags), LTI 1.3 and Aivo Focus. Each has its own decision (D16, D17, D20).

## 5. Mobile

| Fact | Source |
| --- | --- |
| The `production` build profile sets `EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO: "false"`; `preview` sets it `"true"`. | `apps/mobile/eas.json` |
| `EXPO_PUBLIC_` values are fixed when a build or update is made, so changing them in production needs a new build or an over-the-air update. | Expo behaviour (inference from the variable prefix and `eas.json` env blocks) |
| The app takes over-the-air updates (`expo-updates`, `runtimeVersion` policy `fingerprint`). | `apps/mobile/app.json` |
| I found no minimum-version or forced-update gate. Searched in `apps/mobile` and `services/*/src` for: minimum supported version, min app version, force update, required version, update required, upgrade required. Installed copies of the old app would keep the old design until their owners update. | git grep on the integration branch |
| The D19 store release is not shipped. The store-release branch is local to the lead, and the owner said to wait before its pull request. | `lead-status.md` lead log, 2026-12-15 |

## 6. Decisions as recorded

From the index of `DECISIONS.md` and the "Owner decisions" table of `lead-status.md` on the integration branch. These are recorded states, not checks of the code.

| ID | Recorded state | Note for the review |
| --- | --- | --- |
| D0 | Decided 2026-12-13 | The production deploy it called for has not happened (section 1) |
| D1, D5, D6, D9, D10 | Decided 2026-12-13 | D9's waiver ends 2027-01-10 |
| D2 | Open | Production AI after 2026-12-27 depends on it or on another extension |
| D3 | Open, needs legal review | AAC work |
| D4 | Open | Crisis resources by locale, clinical sign-off |
| D7 | Open | Gate B. Narrow approvals exist (D14 Option 1 and others) |
| D8 | Open | Branch and pull-request clean-up |
| D11, D12, D13 | Approved or directed 2026-12-13 | Learner surfaces, behind `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` (off) |
| D14 | Phase B open | `AIVO_FEATURE_ADMIN_DASHBOARDS_V3` off. Sponsor role and admission open with the owner |
| D15 | Phase 0 and A open | Design choices 1 to 13 and 28 to 30 open; 10 choices are legal or clinical |
| D16 | "On the branch and not open: no lead session has its prompt" (lead log, 2026-12-14) | Not started, as recorded |
| D17 | Phase 0 and A open | 15 choices open; choice 10 needs a clinical or safety lead |
| D18 | Gate passed 2026-12-14; Phase B step 1 open | |
| D19 | Direction 2026-12-14; 8 choices open | Store release held |
| D20 | Direction 2026-12-14; Phase 0 run; Phase B proposals 1 and 3 on the branch | The lead recorded that "the gate answer for it is not in DECISIONS D20" (lead log, 2026-12-15) |

## 7. Not checked

- Whether `apps/help-center` and `apps/shop` use the new design. D18 records "Help center wired".
- Which services and frontends besides identity-svc and web-learner changed in production in run 125.
- The Vault keys and new components the integration branch needs over `main`, in full. What I did check:
  - it adds eight migrations, `packages/db/drizzle/0512` to `0519` (support tickets and replies, consent requests, external identities, roster upkeep, guardian contacts and family notices, the student match queue);
  - it has no integration-svc worker component: the Helm values for integration-svc are still the two files for staging and production, with no `ROLE` (D20 item N4).
- Whether each new-design switch can be turned on alone, or depends on another.
- Run durations, to estimate how long a pull request takes from merge to staging certification.

# Red-team review: product readiness, promises, competitiveness and documentation drift

Branch reviewed: `release/completeness` at `ea5d1c122`. That includes commit `367984a6e`, which claims to implement WS1-WS9 from the earlier reviews. The review was static: no dependencies were installed and no journey was run against a deployment. Where two audit tracks disagreed, I settled it in the code; both cases are noted below. Companion reports:

- `docs/redteam-adaptive-lesson-generation-2026-11-27.md`
- `docs/redteam-learning-studio-participation-2026-11-27.md`

The file-by-file documentation manifest is `docs/doc-hygiene/doc-manifest-2026-11-27.tsv`.

## 1. Verdict

The platform has deep engineering in places: IEP data and reporting, SIS rostering, billing, safety gates, and model-program governance. As a product, though, it does not yet deliver what it promises. Four facts dominate:

1. **Several live promises are false in production.** These are lessons built for each learner, special-interest lessons, IEP-built lessons, non-English lessons, offline play, speech practice, video, the Focus add-on and Aivo Pad, LMS integrations, and data residency.
2. **Students cannot sign in at school, and teachers cannot assign adaptive content.** Those two gaps block district adoption on their own.
3. **The last remediation commit introduced a release blocker.** It also added a public claim that is false.
4. **There is no release evidence.** `docs/release/2026-11-24-pilot-outcome-report.md` states that no release candidate exists. None of the 672 ledger journeys have been run.

## 2. Release blockers (fix before any deploy or sale)

| # | Blocker | Evidence |
| --- | --- | --- |
| B1 | **Tutoring would have no model after deploying this branch.** Commit 367984a6e makes the Anthropic fallback deny every tenant when `AIVO_ANTHROPIC_FALLBACK_TENANTS` is unset. No infra file sets it, and no owned model has a traffic binding. Unless the list is injected from a secret, every tutoring turn falls to the deterministic fallback. | `services/ai-svc/src/ai_svc/services/anthropic_fallback.py:71-82`; no match for the variable under `infra/` |
| B2 | **Paid add-on sold while switched off.** The Focus add-on is described as working with every plan, and Aivo Pad "Lesson Lock" takes refundable deposits. Every Focus flag is false. | `apps/web/messages/en.json` ~17832, ~19226; `infra/k8s/base/enterprise/feature-flags-configmap.yaml:134-137` |
| B3 | **A false "verified" public claim with a forgeable signature.** The new public-claims record says generated lessons, variants and video clips are checked before serving. Generation is off, there is no video, and `runRedteamReviewPipeline` is only called from tests. Verdicts are signed with a hard-coded development secret when `AIVO_REDTEAM_VERDICT_SECRET` is unset, and it is unset everywhere. | `packages/public-claims-registry/src/records.json`; `services/learning-svc/src/services/redteam-review-agent.ts:222-224` |
| B4 | **Parental consent is a checkbox.** The UI records only `in_app_attestation`, and the server counts it as a verifiable COPPA method. For a product that collects IEP documents, voice and children's data, a checkbox alone is unlikely to satisfy verifiable parental consent. Counsel should confirm the method. | `apps/web/.../parent/privacy/consent/page.tsx:43`; `apps/web/src/server/services/compliance/consent.ts:118-123` |
| B5 | **The subprocessor list is incomplete.** `content/legal/trust.md` lists AWS, Sentry and Expo. It omits Clerk, Hetzner, RunPod, Cloudflare and the hosted model providers whose keys are provisioned. Production object storage is in-cluster MinIO. District data agreements depend on this list being accurate. | `apps/web/src/content/legal/trust.md:34-41`; `infra/helm/aivo-service/values-production.yaml:22` |
| B6 | **iOS in-app purchase may fail at boot.** `APPLE_APP_APPLE_ID: ""`, and billing-svc throws when it is missing in production. This is safe only if Vault supplies the value. | `infra/helm/aivo-service/values-production.yaml:299`; `services/billing-svc/src/lib/apple.ts:227` |
| B7 | **The public-claims gate does not read the marketing pages.** `scripts/check-public-claims.mjs` scans `.md/.json/.ts/.tsx/.html`. The five live marketing pages are `.jsx`, and a planted false claim in `Pricing.jsx` passed. Shop, email templates and mobile copy are not scanned. The gate checks wording, never production flags. | `scripts/check-public-claims.mjs:119`; `apps/web/src/components/marketing/approved-family/pages/*.jsx` |

## 3. Promises against production

| Promise (where) | In production | Evidence |
| --- | --- | --- |
| "Personalized AI lessons" (cancellation copy, `en.json` ~3799) | No | `AIVO_LESSON_SCRIPT_MODE=authored_only`; Learning Studio generation hard-refused (`lesson-studio-generation.ts:181-183`) |
| Lessons adjust pace and reading demand to the learner (`/tutors`, App Store listing) | Partial | Authored lessons only; placement policy v1 misplaces learners |
| Interests such as trains or dinosaurs shape lessons (`en.json` ~16330, `Home.jsx:311`) | No | The interest theme exists only in the unmounted studio path |
| Sessions mapped to IEP goals; IEP-aligned by default | Partial | Goal tracking and reports exist; lessons are not built from the IEP |
| 14 AI tutors, including speech and world languages | Partial | Tutoring runs on a hosted fallback (and see B1); `LEARNER_VOICE` and `STAGE_REAL_SPEECH_CAPTURE` are off |
| Speech practice and "speech fluency" charts | Flag off | Same flags |
| Video and "multimodal micro-sprints" | No | No generated video; explainers off |
| Language switcher says "Ready for menus, lessons and messages" (`en.json` ~788) | No | Every non-English locale is unavailable for lesson content (`packages/content-pack/data/locale-certification`) |
| "No internet, your saved lesson still works" (`en.json` ~7064) | Flag off | `OFFLINE_LEARNING_PACKAGES=false`; reserve inert; mobile disclaims offline |
| Google Classroom, Canvas, LTI 1.3 "available" | Flag off | `CLASSROOM_SYNC*` and `LTI_13` false |
| "Data-residency assurances / residency options" | No | Single US region (`values-production.yaml:208`) |
| SSO and class rostering | Partial | Staff SSO and SIS rostering work; learner SSO is blocked (section 4) |
| Parent IEP report monthly (Pro) or weekly (Premium) | Yes | `services/family-svc/src/lib/parent-iep-reports.ts:391` |
| Homework Helper 2 h on Pro, unlimited on Premium | Yes, on a hosted model | `packages/billing-entitlements/src/offers.ts` |
| 30-day trial with no card | Yes | The default offer is the trial offer. Checked in code: `PLAN_CATALOG_VERSION` equals `FAMILY_TRIAL_OFFER_VERSION`. One audit track said otherwise and was wrong. |
| Uptime and SLA | Honest | Terms make no guarantee |

**Copy drift in email:**

- The `trial_converted` email says "your first charge has been made" for a trial that is sold as no-card and non-renewing.
- The `trial_ending` email still uses the deprecated term "Brain Clone" (`services/comms-svc/src/lib/templates.ts` ~707, ~795).

## 4. End-to-end journey gaps

### Family

- **Onboarding is long.** About 10 screens come before the first lesson.
- **Consent text at checkout is hard-coded English** (`PlanStep.tsx:482`).
- **A learner on a new shared device can only "Add profile".** That risks duplicate learners, and there is no QR or badge login (`LearnerProfileForm.tsx:298`).
- **No general weekly progress email.** A weekly report goes only to IEP learners. The weekly template has no sender.
- **Cancel, export and delete work,** but billing has two entry points.

### District and school

- **Students cannot sign in at school.**
  - SAML and OIDC do not provision learners: `SAML_PROVISIONABLE_ROLES` lists only staff roles (`services/identity-svc/src/routes/sso.ts:56`).
  - Clever and ClassLink are used for rostering, not sign-in.
- **Teachers cannot assign adaptive, standards-aligned content.**
  - The gradebook "Create assignment" is not linked to content.
  - Adaptive assignments can be listed, edited and withdrawn, but not created (`apps/web/src/lib/api/lesson-shell.ts:275-307`).
  - The approval path sits behind `CLASSROOM_LIVE_SESSIONS=false`.
- **No LMS integration is live.**
- **IEP: two writers run side by side.** `IEP_CANONICAL_CUTOVER=false` keeps the legacy and canonical writers running, across about six overlapping IEP surfaces.
- **SIS sync, OneRoster and SCIM work.**
- **Assurance gaps:** SOC 2 is "in progress", the penetration test is "planned" and the accessibility conformance report is "planned".

### High-support learner

- **Scanning stops at the lesson.** Switch scanning works in the lesson shell and the baseline. Today, navigation and Calm are not scannable on web.
- **No link to the learner's own AAC device or vocabulary.**
- **Voice is off.**

### Caregiver and therapist

- **Invites work.**
- **Seats are paywalled.** Caregivers need Pro and therapists need Premium.
- **Email sending is not active.** It depends on SendGrid, which the subprocessor register marks as pending activation.

### Support and operations

- **Help centre, status page, paging and daily database backups exist.**
- **Off-site backup copy is unclear.**
- **Web errors only reach `console.error`.**
- **No Sentry SDK is installed,** although a DSN secret is wired.
- **Mobile captures JS errors only, not native crashes.**

### Mobile release

- **Store listings are ready.**
- **Several release paths depend on unset values:** iOS purchase (B6), `ASC_APP_ID`, and the Apple team id for app links.
- **Offline is off.**

## 5. What would make the product competitive

The ranking is by impact on adoption, retention and revenue. Market comparisons are stated as general patterns in K-12 adaptive learning and special-education products. They were not checked against named competitors today.

### Deliver the core promise (without these, the product is a catalogue of authored lessons)

1. **Lessons generated for each learner on owned models,** with placement and difficulty that actually adapt. This is WS1-WS3 and LS1-LS4 in the companion reports, wired through real pages.
2. **Active learning, not tapping.**
   - Shuffle answer choices. Today 87% of keyed items have the answer first; this fix is cheap and urgent.
   - Require learners to produce work in practice steps.
   - Score constructed work automatically and give specific feedback.

### Remove the district blockers

3. **Learner sign-in at school.**
   - Clever and ClassLink instant login, Google sign-in, and learner roles on SAML and OIDC.
   - QR or badge login for younger and shared-device learners.
4. **Teacher assignment of standards-aligned adaptive content,** with a class mastery dashboard and suggested small groups. Districts expect teachers to be able to steer.
5. **LMS integration turned on and certified:** LTI 1.3 with grade passback, Google Classroom, and Canvas. 1EdTech certification helps procurement.
6. **A trust package:**
   - SOC 2 Type II;
   - an accessibility conformance report (VPAT 2.5, WCAG 2.2 AA);
   - an accurate subprocessor list;
   - state student-data privacy agreements (the SDPC national template);
   - a published security overview.

### Deepen the differentiator

Few products combine IEP goals, functioning levels, special interests and a care team.

7. **IEP progress monitoring that saves case managers time:**
   - goal-linked probes;
   - progress-monitoring graphs with trend lines;
   - meeting-ready reports;
   - one IEP surface (finish the canonical cutover).
8. **Access for high-support learners on every screen:**
   - an AAC symbol board;
   - integration with the learner's own AAC vocabulary;
   - switch and eye-gaze access everywhere;
   - read-aloud for every learner;
   - lessons generated per functioning level (LS3).
9. **Spanish first.** Certify Spanish lesson content before the other nine locales. Make every parent message bilingual. Until a locale is certified, say plainly that lessons are in English.

### Retention and revenue

10. **A weekly family report for every learner, not only IEP learners.** Include what was learned, what is next, and one thing to do at home.
11. **Pricing to fit the market.**
    - At $119 and $149.99 per learner per month, the plans are priced like live tutoring or therapy, well above typical consumer adaptive-learning subscriptions. Either prove that value with outcomes and included human services, or add a lower tier.
    - Turn on annual plans.
    - Do not paywall the first caregiver seat. Care-team collaboration is the differentiator, so it should drive upgrades rather than block adoption.
12. **Outcomes evidence.** Districts buy on evidence. Run a structured pilot with pre and post measures toward an ESSA evidence tier, and publish the results honestly.
13. **Shorter onboarding.** Aim for a first lesson within about 5 minutes. Move the remaining profile steps after the first lesson.
14. **Offline lessons for low-connectivity schools and homes** (WS6).
15. **Learner-facing observability:**
    - Sentry, or an equivalent, on web and mobile, including native crashes;
    - alerts on client errors;
    - off-site backups.

## 6. Documentation drift

### 6.1 What was found

The three documentation audit tracks classified 1,755 files: all docs, the design handoffs, the root README and the service READMEs.

| Category | Files | Meaning |
| --- | --- | --- |
| KEEP | 584 | Matches the code |
| UPDATE | 49 | Current topic, specific false statements |
| ARCHIVE | 1,106 | Dated record (audit, red-team, ledger, handoff, evidence, status) that is no longer current guidance |
| DELETE | 17 | Duplicates or coordination scratch with no record value |

**What the numbers rest on:**

- **40 docs state as current something the code does not do.** All are listed in the manifest with code evidence.
- **495 files are referenced by CI, scripts or code.** 146 of the archive candidates are among them, so moving those blindly would break CI.
- **CI and code also reference about 30 docs that do not exist.** Examples: `docs/adr/0018-secrets-management.md`, `docs/security/rls-rollout.md`, `docs/products/speech-buddy/*`, and ADRs 0020 and 0021.
- **Confidence:** about 120 docs were checked in depth against code. The rest were classified by name, folder and heading, marked med or low confidence. Review a sample before acting on low-confidence rows.

**Most damaging contradictions** (people read these first, or customers see them):

| Doc | Problem |
| --- | --- |
| `README.md` (root) | Wrong counts throughout (says 43 packages, actually 73; 35 workflows, actually 85; Expo 52, actually 54). Implies ten working locales. Points to archival docs as current. |
| `docs/subscription-package-catalog.md`, `docs/parent-signup-plan-selection.md`, `docs/payment-provider-trial-integration.md` | Old $39.99/$59.99 prices and a card-required trial. Web pricing code points readers to the first one. |
| `docs/mobile-app/21-store-review-package.md` | Store AI disclosure says lessons are generated by an LLM on the server. Production is authored only. |
| `docs/release/k12-7-agentic-enablement.md` | Says an unset fallback tenant list allows all tenants. The code denies all (B1). |
| `docs/tutor-model-provider.md` | Describes an Anthropic → Gemini → OpenAI cascade and a LoRA tier, both removed. |
| `docs/adr/0023`, `docs/adr/0024` | ADR 0023 is superseded but not marked. ADR 0024 says the routing flag is disabled; production enables it. |
| `docs/aivo-model-program/MODEL_LINEAGE.md`, `ARCHITECTURE_OWNERSHIP_MAP.md` | Say nothing is approved, and describe a hosted cascade. |
| `docs/lesson-planning-model.md`, `docs/lesson-script-schema.md`, `docs/adaptive-lesson-shell.md` | Wrong generation gate, wrong step-kind count (says 10, actually 16), and explainers described as live. |
| `services/learning-svc/README.md`, `services/speech-eval-svc/README.md`, `apps/mobile/README.md` | Describe generation as on, a mock default that is forbidden in production, and "no real mobile auth". |

### 6.2 How to remove what is out of date without losing anything

The goal: the working tree holds only documents that describe the code as it is, and the history stays recoverable.

1. **Freeze the record first.** Create an annotated tag, `docs-archive-2026-11-27`, on the commit before cleanup. Every removed document stays one `git show docs-archive-2026-11-27:<path>` away. Mention the tag in `docs/README.md`.
2. **Keep the records you are obliged to keep.** Before removing anything, have counsel and the compliance owner review these categories:
   - signed approvals;
   - consent and legal decisions (for example `launch-redteam-2026-10-27/05-human-decisions.md`);
   - SME review attestations cited as curriculum provenance;
   - model-program evidence bound by `MODEL_PROGRAM_TRUTH.json`;
   - release certificates.

   These stay in the tree under `docs/records/`. They are marked as records, not guidance.
3. **Remove 960 archive documents that nothing reads.** These are the manifest rows with `action = remove-from-tree`. Do it in reviewed batches by folder, low-confidence rows last. Delete the 17 DELETE rows.
4. **Archive the 146 CI-referenced documents in place.** Add a banner at the top ("Historical record from <date>. Not current guidance. Current source: <link>") and `status: archived` front matter. Then move each one only in the same change that updates the script, test or truth file that reads it:
   - `scripts/ci/check-model-program-truth.mjs` and the truth file's `canonicalDocs` and evidence paths;
   - `check-serving-coverage-sync.mjs`;
   - `production-certificate.test.mjs`;
   - `check-subject-screen-coverage.mjs`;
   - the generators that write `platform-completion/*` and `production-readiness/*`.

   The `design_handoff_aivo_lms/` folder is excluded by path in about 12 auditors and `.dockerignore`. Moving it means updating those exclusions too.
5. **Fix the 49 UPDATE documents.**
   - Start with the root README, the pricing docs, the store disclosure, the model-provider doc, ADRs 0023 and 0024, and the service READMEs.
   - Mark superseded ADRs `Superseded-by`.
   - Fix or remove the roughly 30 broken references.
6. **One canonical doc per topic.** Merge the duplicate sets the audit found: pricing (5 docs), mobile/web parity (6), lesson shell (4), lesson planning (3), coupons (12), readiness reports and security. Record the canonical doc for each topic in a new `docs/README.md` index. Machine-readable sources outrank prose:
   - `packages/billing-entitlements/src/plans.ts` for prices;
   - the feature-flags configmap and production values for what is on;
   - `MODEL_PROGRAM_TRUTH.json` and `ml/model-registry/owned-role-split.json` for models;
   - `packages/public-claims-registry` for what may be said publicly.
7. **Keep it clean with a gate.** Add `scripts/check-doc-hygiene.mjs` to CI. It checks that:
   - every doc under `docs/` has front matter `status: current | record | archived`, plus `owner` and `last_verified`;
   - current docs contain no broken repository links;
   - no current doc is older than 120 days without re-verification;
   - archived docs are not linked from the index or the README;
   - new dated audit or red-team reports go to `docs/records/` or `docs/reviews/` by default.

## 7. Fix prompts

Each prompt stands alone and can be pasted into a fresh coding-agent session on this repository. The earlier reports carry the prompts for lesson generation (WS1-WS9) and the Learning Studio (LS1-LS5).

### Prompt PR1: release blockers and honest claims

```
You are working in the AIVO monorepo on branch release/completeness. Goal: nothing the product
says publicly is false in production, and deploying this branch does not break tutoring.

Facts established (verify first):
- services/ai-svc/src/ai_svc/services/anthropic_fallback.py ~71-82 denies every tenant when
  AIVO_ANTHROPIC_FALLBACK_TENANTS is unset. No infra file sets it, and no owned model has a traffic
  binding.
- Focus add-on and Aivo Pad "Lesson Lock" and deposits are advertised (apps/web/messages/en.json
  ~17832, ~19226). All AIVO_FEATURE_FOCUS_* flags are false
  (infra/k8s/base/enterprise/feature-flags-configmap.yaml:134-137).
- packages/public-claims-registry/src/records.json has a "verified" record saying generated
  lessons, variants and video are checked before serving. runRedteamReviewPipeline
  (services/learning-svc/src/services/redteam-review-agent.ts) is test-only, and verdicts are signed
  with a hard-coded dev secret when AIVO_REDTEAM_VERDICT_SECRET is unset (~222-224).
- scripts/check-public-claims.mjs scans .md/.json/.ts/.tsx/.html only (~119). Live marketing pages
  are .jsx under apps/web/src/components/marketing/approved-family/pages/. Shop, comms-svc email
  templates and mobile copy are not scanned. The gate never consults production flags.
- False or flag-off copy: "personalized AI lessons", special-interest lessons, "maps each session
  to IEP goals", "Ready for menus, lessons and messages" for non-English locales, offline promises,
  speech practice and fluency charts, video, Google Classroom/Canvas/LTI "available", data-residency
  options. trial_converted email says a charge was made; trial_ending uses "Brain Clone".
- apps/web/src/content/legal/trust.md:34-41 subprocessor list omits Clerk, Hetzner, RunPod,
  Cloudflare and hosted model providers.
- APPLE_APP_APPLE_ID is "" in infra/helm/aivo-service/values-production.yaml:299, and
  services/billing-svc/src/lib/apple.ts:227 throws without it in production.

Do:
1. B1: make ai-svc fail at boot, with a clear message, when the fallback is enabled with an empty
   tenant list and no owned binding exists. This is already done on release/completeness
   (anthropic_fallback.py ~197). Resolve it with the interim Anthropic test bridge: Prompt T0 in
   docs/redteam-adaptive-lesson-generation-2026-11-27.md, with test and pilot tenant ids injected
   from Vault, so ai-svc boots and the platform can be tested until owned models are live. Do not
   invent tenant ids.
2. Claims gate:
   - extend check-public-claims.mjs to .jsx, apps/shop, comms-svc templates and mobile copy;
   - add a "flag-backed claims" table mapping each claim id to the flags it needs;
   - fail the release gate when copy makes a claim whose flags are off in production values.
   Add a test with a planted claim in a .jsx page.
3. Rewrite each false or flag-off claim to what production delivers, or hide it behind the same
   flag as the feature. For the Focus add-on and Aivo Pad: hide the offer and stop taking deposits
   while the flags are off. Escalate any existing deposits to the owner; do not change billing
   data.
4. Downgrade the review-agent registry record from verified to planned until the pipeline runs on
   the serve path. Remove the hard-coded secret: fail closed without AIVO_REDTEAM_VERDICT_SECRET in
   production-like environments.
5. Fix the trial emails and remove "Brain Clone".
6. Draft an accurate subprocessor list from infra and code for the owner to approve. Do not publish
   it without approval.
7. Add a boot-time check listing the required production values (APPLE_APP_APPLE_ID,
   ASC_APP_ID, NEXT_PUBLIC_APPLE_TEAM_ID) with a clear error.

Done when the release gate fails on today's copy, passes after the fixes, and no production flag
changed value.
```

### Prompt PR2: district adoption basics

```
You are working in the AIVO monorepo on branch release/completeness. Goal: a district can roster
students, students can sign in at school on shared devices, and teachers can assign adaptive,
standards-aligned content.

Facts established (verify first):
- services/identity-svc/src/routes/sso.ts:56 SAML_PROVISIONABLE_ROLES excludes learners.
  oidc-rp.ts ~40, ~236 rejects learners too.
- Clever and ClassLink are used only for rostering (district-launch.ts ~37). SIS_SYNC, OneRoster
  and SCIM work.
- Teacher "Create assignment" opens a points gradebook not linked to content. Adaptive
  assignments can list, edit and withdraw, but not create (apps/web/src/lib/api/lesson-shell.ts
  ~275-307). The approval path is behind CLASSROOM_LIVE_SESSIONS=false.
- LTI_13 and CLASSROOM_SYNC* flags are false.
- Learners on a new shared device can only "Add profile"
  (apps/web/.../LearnerProfileForm.tsx ~298).

Do:
1. Learner sign-in: allow district-provisioned learners through Clever and ClassLink instant
   login, Google sign-in and SAML/OIDC, matched to rostered learner records only (never JIT-create
   a learner from an IdP). Add QR/badge login for shared devices and young learners, issued by the
   teacher and revocable. Respect tenant isolation and the learner role's limited capabilities.
2. Shared-device picker: let a learner on a new device find their existing profile (with a PIN or
   badge) instead of creating a new one. Add a duplicate-learner check.
3. Teacher assignment: a create flow that picks standards or skills from the curriculum graph,
   targets a class, group or learner, and feeds the adaptive planner as a priority objective (the
   planner still levels it per learner). Add a class mastery dashboard with suggested small groups.
   Decouple it from CLASSROOM_LIVE_SESSIONS.
4. LMS: prepare LTI 1.3 (launch, deep linking, grade passback) and Google Classroom/Canvas sync for
   enablement. Make sure the forged-launch fix (BX11) is covered by tests, and write the
   certification checklist. Do not flip the flags.
5. e2e: a rostered student signs in on a Chromebook via Clever, then by QR, opens a
   teacher-assigned skill and completes it, and the score reaches the gradebook (LTI in staging).

Done when the e2e passes in staging and an un-rostered IdP identity is refused with a clear
message.
```

### Prompt PR3: documentation cleanup

```
You are working in the AIVO monorepo on branch release/completeness. Goal: the working tree holds
only documentation that describes the code as it is now. History stays recoverable, and CI keeps
passing.

Input: docs/doc-hygiene/doc-manifest-2026-11-27.tsv. Columns: path, category
(KEEP/UPDATE/ARCHIVE/DELETE), action, contradicts, ci_ref, ci_detail, confidence, reason. The plan
is in docs/redteam-product-readiness-2026-11-27.md section 6.2. Classifications are partly
heuristic; verify each batch before acting.

Do, as separate reviewable commits:
1. Ask the user to create and push the annotated tag docs-archive-2026-11-27 on the commit before
   cleanup, or create it yourself if you are allowed to push tags. Add docs/README.md: a
   canonical-doc index and how to read archived docs from the tag.
2. Create docs/records/. Move there the documents that must be kept as records (signed approvals,
   legal and consent decisions, SME review attestations cited as provenance, model-program evidence
   bound by MODEL_PROGRAM_TRUTH.json, release certificates). Update every reference in the same
   commit. List anything you are unsure about for the user instead of deciding.
3. For rows with action "remove-from-tree", run `git rm` in batches by top-level folder. Before each
   batch, grep the whole repo for each path. Any path still referenced moves to step 4. Run
   `pnpm release:gate` and the doc-related CI scripts after each batch. Skip low-confidence rows
   unless you confirm them by reading the file.
4. For rows with action "archive-in-place-banner", add the archived banner and front matter. Move a
   file only together with the script, test or truth file that reads it, updated in the same commit.
   This includes scripts/ci/check-model-program-truth.mjs, check-serving-coverage-sync.mjs,
   production-certificate.test.mjs, check-subject-screen-coverage.mjs, the readiness generators,
   and the design_handoff_aivo_lms exclusions.
5. Fix every UPDATE row against code, starting with README.md, the pricing docs, the store review
   package, tutor-model-provider.md, ADRs 0023/0024 and the service READMEs. Fix or remove the
   broken doc references found by the audit.
6. Merge duplicates into one canonical doc per topic, as listed in section 6.1 of the report.
7. Add scripts/check-doc-hygiene.mjs to CI:
   - front matter status/owner/last_verified on every doc;
   - no broken repository links in current docs;
   - re-verification after 120 days;
   - archived docs never linked from the index.

Done when every remaining doc is current or a record, CI passes, and the index lists one canonical
doc per topic.
```

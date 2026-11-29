# What the store review family needs for AI features to work (CC-2 step 3)

2026-11-29. Read from the code and configuration at `68fca8b2` plus the CC-2 changes. Nothing here was run against production, and production was not changed.

The review family is the parent `testparent@aivolearning.com` with the learner "Alex Review", created by `scripts/ops/provision-review-accounts.mts` in an isolated `B2C_FAMILY` tenant tagged `settings.seedKey = "app-store-review"`.

## Why a reviewer may see no AI today

No owned model serves a learner in production (`activeTrafficBindings` is 0 and the signed ceilings cap `aivo-tutor` and `aivo-reasoner`). Every AI reply a reviewer sees therefore comes from a hosted backup, and ai-svc sends a learner's text to a hosted vendor only when three things hold at once: the tenant is listed, the learner has guardian consent, and, for the test bridge and speech, the hosted window is open. The provisioning script sets up none of the three.

## Requirements, in the order an operator would check them

| # | Requirement | Where it lives | State today | How to confirm |
| --- | --- | --- | --- | --- |
| 1 | The review tenant id is in `AIVO_TEST_BRIDGE_TENANTS` | Vault `aivo-prod/ai`, delivered through `ai-common-secrets` | Unknown: Vault cannot be read from the repository | The operator check below lists the ids ai-svc actually received |
| 2 | Alex Review has an active consent row whose `scope` includes `third_party_ai` | `consents` table of the web database (`aivo_web`), keyed by tenant id and learner id | Not created by the provisioning script, which writes only a `COPPA_PARENTAL` row to `consent_records` in the platform database (`provision-review-accounts.mts:341-353`) | The operator check reports "1 learner, 1 with consent" for the review tenant |
| 3 | The hosted window is open on the day of review | `AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL: "2026-12-05"` in `values-production-ai-svc.yaml` | Open until 2026-12-05 inclusive (UTC). After that the bridge and OpenAI speech stop per request, and ai-svc refuses to boot with the bridge still enabled | Decision D1 |
| 4 | The review tenant is not in `AIVO_TEST_BRIDGE_CUTOVER_TENANTS`, and `AIVO_TEST_BRIDGE_KILL_SWITCH` and `AIVO_AI_KILL_SWITCH` are off | Vault and ai-svc values | Not set in the committed values | The operator check prints the cut-over list |
| 5 | The tenant's hosted spend is under its caps | `AIVO_TEST_BRIDGE_DAILY_CAP_CENTS` (default 5000 per tenant per day) and the tenant budget ledger | Default applies | ai-svc logs a structured alert when the cap degrades a call |
| 6 | The learner has a Premium plan | `learner_plan_assignments`, written by the provisioning script | Provisioned by the script | `provision-review-accounts.md` |

How requirement 2 is met without touching the database by hand: sign in as the parent, open Settings, Privacy, and tick the third-party AI permission for Alex Review (web `AiProcessingConsentControl`, mobile `Privacy` screen). That records the grant with the surface as evidence. The control is disabled until a base consent is active in the web database.

## What each list switches on

| Feature a reviewer may try | Served by | Needs |
| --- | --- | --- |
| Tutor chat, hints, explanations | Test bridge, or the legacy fallback | Requirements 1 to 5 for the bridge. The legacy fallback needs the tenant in `AIVO_ANTHROPIC_FALLBACK_TENANTS` and requirement 2; it has no date check (finding N-01) |
| Generated lessons (`AIVO_LESSON_SCRIPT_MODE: llm_test_bridge`) | Test bridge only | Requirements 1 to 5. Outside them the learner gets reserve, then authored lessons |
| Homework Helper, typed problems | Test bridge, through the homework entry point | Requirements 1 to 5. See CC-1 for the state shown otherwise |
| Homework Helper, photos and scanned PDFs | Nothing | Cannot work in production: no `aivo-vision` model serves, and photos never go to a hosted model (LJ-D4). The store listing still promises it (finding E2E-16, package CX-3) |
| Speech Buddy voice | OpenAI TTS and Whisper inside the window | Requirements 2 and 3 |

## Not verified

- Whether Alex Review has a row in the web database's `learners` table, and whether the learner id ai-svc receives for this learner equals the `learner_id` on the web consent row. The provisioning script writes the platform database; I did not trace the id through tutor-svc. The operator check exposes both cases: a listed tenant with no learner in the consent database, or a consent that names a learner missing from the directory, is reported as a finding.
- The contents of Vault, and whether the review tenant exists in production at all (`docs/release/store-submission-checklist.md` lists the provisioning run as `PENDING-OPERATOR`).

## The check to run (operator, read-only)

```bash
kubectl -n aivo-prod exec deploy/ai-svc -- python -m ai_svc.ops.hosted_tenant_consent_check --environment production --expect-bridge-tenants '<review tenant id>,<other intended ids>' --expect-fallback-tenants '<intended ids>'
```

It prints tenant ids and counts only. `docs/devops/anthropic-fallback.md` describes its findings and exit status. The deployment name is an assumption to confirm with `kubectl -n aivo-prod get deploy`.

## What this means for resubmission (decision D5)

A reviewer who follows the listing will try a homework photo first. That cannot work, so the listing has to change (CX-3) before resubmission whatever happens to the three requirements above. If review is likely to run past 2026-12-05, either D1 extends the window or the reviewer sees authored lessons, the typed "help is unavailable" states and no generated content.

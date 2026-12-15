# Prompt for the lead (Claude Code): district integrations (D20)

Hand this whole file to the lead integration session.

---

You are the lead integration agent on `artpromedia/aivo_learning`. You are the only agent that opens pull requests, starts workflows or touches staging. The owner merges to `main`, approves production deploys and settings, and holds the provider accounts.

**What the owner wants.**

1. **Connecting.** Districts connect Aivo to Clever, Google Classroom and Canvas (and Canva, if the owner confirms it).
2. **Teachers' work steers lessons.** A teacher's assignments there appear in Aivo and steer what Aivo teaches, like uploaded coursework.
3. **Engineering can set it up:** obtain each provider's credentials, put them in the backend, and so let districts connect.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md`
2. `integrations/BRIEF.md` in the same folder
3. `evidence/integrations.md`, above all IN-1, IN-3, IN-4 and IN-5
4. `DECISIONS.md` D15, D16 and D20; `classroom-sync/BRIEF.md`
5. `services/identity-svc/src/routes/learner-sso.ts`, `apps/web/src/lib/services/bff-allowlist.ts`, `services/integration-svc/src/index.ts`, `infra/helm/aivo-service/values-*-integration-svc.yaml`, `infra/vault/README.md`, `scripts/ops/vault-seed-paths.sh`, `docs/integrations/`

Merge `claude/laughing-ritchie-8qm4se` into the integration branch first: it carries this folder and the written N1 fix (`40b6dbaa3`). If the merge conflicts, ask the owner.

## Step 1: close the unchecked learner sign-in (N1, before anything else)

1. **The problem (IN-1).** `POST /api/sso/instant/:provider/login` mints a learner session from a tenant ID and an email or external ID, with no provider check. The web BFF forwards it without a session. Production has run this code since the 2026-12-12 rollout (Deploy — Production run 125). Commit ef4731fa, awaiting the owner's production approval, has it too.
2. **The fix is written: commit `40b6dbaa3` on `claude/laughing-ritchie-8qm4se` (15 Dec).** It applies cleanly to `main` (checked against `7eaba0228`) and to the integration branch.
   - **Route:** answers 403 `provider_assertion_required`, with `cache-control: no-store`, before it reads the body or the database. Badge, OIDC and SAML sign-ins are unchanged.
   - **BFF:** the allowlist entry is removed, and `/api/sso/instant/*` is a hard denial for identity, so the proxy never forwards it.
   - **Tests:** `services/identity-svc/tests/learner-instant-sso-closed.test.ts` (one test with no database, one on Postgres with a real rostered learner) and a new case in `apps/web/src/server/__tests__/bff-allowlist.test.ts`. `district-learner-adoption.spec.ts` expects the refusal; its Clever step is marked as an expected failure, with the reason.
   - **Callers:** no web or mobile code calls the route. The generated client in `packages/api-client` lists the path; the method and path are unchanged, so it needs no regeneration.
   - **Your part:** cherry-pick `40b6dbaa3` onto a new branch from `main` and let CI run. Devin and Antigravity review it; they do not write it again.
3. **Ship it.**
   - Open one narrow pull request into `main` with only these changes, and tell the owner why it is urgent.
   - After the owner merges, ask the owner to approve a production deploy that carries it. If the owner is about to approve ef4731fa, tell them it still contains the route.
   - After the deploy, check the route's refusal on staging only, through the BFF without a session. Record the result in `lead-status.md`.
4. **Assess exposure.** Ask the owner whether to review the identity-svc audit log for `LEARNER_INSTANT_SSO_LOGIN` events since 2026-12-12. Do it only with the owner's word, and report counts, not learner data.

## Step 2: make the service run (N4, N5)

1. **The worker (N4).** Add an `integration-svc-worker` Helm component with `ROLE=worker`, for staging and production. Add a CI lane that starts the API and the worker with Redis, queues a sync against a stubbed provider, and proves the worker consumed it.
2. **Public routes (N5).** Find where `api.<env>.aivolearning.com/api/integrations/oauth/callback`, `/api/lti/*` and `/api/classroom-sync/notifications/google` are routed in staging and production. Helm ingress is off, with a note about Kong; no Kong configuration is in the repository. If a gateway outside the repository routes them, record where and how it is changed. If nothing does, add the routes. Ask the owner before any production change.

## Step 3: the credential list (N6)

Write `integrations/credentials.md` for engineering and the owner. For each provider, say:

- **The account:** what to register, and which account it belongs to (the owner's organisation, never a personal account).
- **The settings:** the exact redirect URIs (from `INTEGRATION_OAUTH_CALLBACK_URL` and `INTEGRATION_OAUTH_REDIRECT_URIS`) and the exact scopes the code requests.
- **Where it goes:** the Vault path and key names, and which environments need them.
- **Before districts can use it:** any review or verification the provider requires.

The providers:

- **Clever.** An app registration with client ID and secret (Vault `aivo-{env}/integration`, `CLEVER_CLIENT_ID` and `CLEVER_CLIENT_SECRET`), and how a district authorizes the app in Clever. Check Clever's current partner and certification requirements on Clever's developer site and cite them.
- **Google Classroom.** Today it uses the Google sign-in OAuth client (`aivo-{env}/identity`). Decide with the owner whether Classroom gets its own client. Cover:
  - the Classroom API;
  - the consent screen with the Classroom scopes, and Google's verification of those scopes;
  - the Pub/Sub topic and push audience (`GC_PUBSUB_TOPIC`, `GC_PUBSUB_PUSH_AUDIENCE`).
- **Canvas.** No Aivo credential for REST. Each district creates a Developer Key in its own Canvas with Aivo's redirect URI. For LTI 1.3, Aivo's `LTI_PRIVATE_KEY` and `LTI_KID` and the dynamic registration URL.
- **ClassLink,** briefly.
- **Canva,** only if the owner chooses it (D20 choice 1).

Then:

- **Staging.** Seed staging Vault when the owner provides the values. Never put a value in the repository or a log.
- **Visibility.** Ask Devin for the "configured" flag per provider in the staff posture view.

## Step 4: Phase 0 integration and Phase A

1. **Merge Phase 0.** Merge Devin's and Antigravity's Phase 0 items (N2, N3, N7, N8, N9) into the integration branch as they land. Run each item's tests, then take them to `main` in narrow pull requests.
2. **Phase A plans.** Write the provider sandbox plan, with the test accounts the owner must create for each provider, and the pilot plan: one district, one provider, flags by tenant override on staging, then production with the owner's approval.
3. **The gate.** Put the samples, the proposals and the D20 choices in front of the owner (the gate). Record each answer in `DECISIONS.md` under D20, with the date and the owner's words.

## Step 5: Phase B and C

1. **Build.** Integrate Phase B in the order of BRIEF 6.4.
2. **Sandbox tests.** For Phase C, run the live sandbox workflows (`lms-connector-live.yml`, `p07-live-classroom.yml`) with the owner's word.
3. **The pilot.** Run the pilot on staging, then in production for the pilot tenant only after the owner approves that line.
4. **Report.** Report each target step in BRIEF section 3 with its evidence: run IDs, screenshots, audit entries.

## Report

Write `report-lead-integrations.md` (sections as in SHARED-BRIEF) and update `lead-status.md`.

## Not yours

- **Devin:** services, routes, schema and proposals.
- **Antigravity:** behaviour and tests.
- **Codex:** design.
- **The owner:** provider accounts, production approvals and counsel questions.

## You are done when

- The instant login refuses every unverified request in production.
- The worker runs in staging and production.
- The credential list lets engineering register every provider without asking.
- The BRIEF section 7 list is met on staging and for the pilot district.

# Platform-admin integration and release evidence review

Source pin: artpromedia/AIVO-LEARNING-ENTERPRISE-READY@0d620ed2113c6ceb23440757a7a759c1f07dd343. This is a bounded source/CI-metadata review and unauthenticated browser observation, not an authenticated deployment certification. No repository or platform mutation was performed.

## Existing safeguards and observed evidence

The platform app is genuinely isolated. Its package describes the dedicated staff host, its middleware enforces host/path boundaries and configured Cloudflare Access, and platform BFF authenticates sealed sessions/claims and allowlists exact service paths. Model-program mutations add capability/step-up and signed human delegation. The build/deployment machinery has a dedicated digest-pinned platform target, static separation/fixture checks and independent public-host login gates. Preserve these protections.

Relevant sources: apps/platform-admin/package.json:5; src/middleware.ts:70–100; src/app/api/bff/[svc]/[...path]/route.ts:195–240,267–311; .github/workflows/platform-admin-image.yml:1–80; infra/k8s/web/platform-admin/{base,overlays/production}; .github/workflows/deploy-production.yml:1331–1383.

The live browser reached https://admin.aivolearning.com/login with the Aivo Platform Admin staff sign-in page. It displayed that SSO is not enabled in that environment and offered work-email/password. No authenticated session was available. This is an observed configuration state, not evidence that SSO is broken or that internal screens are visually complete. Internal live business actions, MFA/password exchange, backend DB/broker/provider and authenticated per-route journeys remain unexecuted in this audit.

Read-only GitHub Actions metadata for the pinned SHA showed successful CI, E2E API/UI, real-infra and staging-deployment runs at capture. These are valuable existing checks. The API metadata does not show each route/action's actual assertions or prove the admin host serves that exact source/image. No claim is made that all existing tests are mocks or that all CI is missing. Do not interpret a successful broad job as disproving the specific source and isolated-probe defects in this audit.

## Findings and evidence limits

### INT-01 — Release evidence gap — fixture/degraded plane tests do not certify production API contracts

The dedicated plane browser harness explicitly starts one fixture-enabled next-dev server and one fixture-disabled server with no backends (e2e/playwright.plane.config.ts:4–24,64–93). It injects locally minted session cookies (e2e/utils/plane-session.ts:43–62). Overview/shell suites correctly exercise role composition, navigation, provenance and responsive behavior (tests/plane/plane-overview.plane.spec.ts:1–28; plane-shell.plane.spec.ts:1–32).

Those are real useful browser tests, but their fixture envelope is not the actual current admin-svc HTTP envelope and they do not prove sign-in, live permission revocation, provider side effects or worker completion. The cross-layer adapter probes reproduced empty rows and zero revenue from actual owning-route shapes despite those tested fixture compositions. Preserve the visual/degraded suites and add production-shaped app→BFF→real-service journeys against discriminating seeded facts.

### INT-02 — Static verification limit — a source-string wiring gate is not an all-route/action completion certificate

scripts/check-admin-e2e-wiring.mjs:20–44 maps customer /admin nav links to existing page.tsx files; :72–130 scans banned strings and looks for named API/settings calls. It does not execute services, mutations, audit/outbox, queues or read-after-write behavior, and its surface is apps/web customer admin rather than the whole isolated platform app. scripts/check-platform-admin-no-fixtures.mjs separately guards fixture flags/config/chrome literals; preserve it, but it cannot detect all false zero/missing-data adaptations or silent filter non-use.

Required: a machine-readable route/control/capability ledger with current role, client/BFF/service contract, canonical persistence, audit/job/consumer and actual reloaded outcome tests. Every required child route/action must meet its declared evidence level. Static, fixture, real-DB/service, actual browser, design/access and deployed verification stay separate. This is a required completion proof, not a claim that every backend test is absent.

### INT-03 — Deployed verification limit — a login/health gate is narrower than complete SaaS readiness

The production workflow explicitly distinguishes login from a health200 and supports a loud pending-fixture-provisioning waiver (.github/workflows/deploy-production.yml:1331–1383). This audit did not inspect the live repository variable or assert that the waiver is currently active. Nor did it authenticate into production or prove served image/config fingerprints. Existing code/config comments and old generated GO evidence do not replace current per-capability execution.

Required: bind evidence to source/dependency fingerprints, served image digest, schema/config, role/tenant scope, provider mode and source data watermark. Preserve appropriate reuse of unchanged signed artifacts rather than require arbitrary image rebuilds for unrelated changes. Record waived/blocked/unexecuted checks explicitly; they cannot count as feature passes. Use a controlled environment for real mutations and nondestructive authenticated smoke where authorized; do not perform production money, access expansion, deletion or messaging to generate audit evidence.

## Integration acceptance additions

- Real nonempty rows/accounts/seats envelopes populate the actual app and retain cursor/total/missingness semantics; malformed successful shape is a contract error, never empty success.
- Every required mutation has canonical result plus audit/job/consumer/read-after-write proof, including ambiguous timeout and retry identity.
- All roles and dynamic routes have legitimate fixtures and direct-load/nav/control/error/access design evidence; test galleries and customer routes are not substituted for operator features.
- Current source checks and broad CI conclusions are supplemented by exact declared case execution, pass/fail/blocked/skip counts and dependency-bound artifacts. No all-skipped or missing-config required gate is green.

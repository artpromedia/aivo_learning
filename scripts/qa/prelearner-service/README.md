# Pre-learner service integration checks

Run these commands from the repository root with Node 22 or later.

```sh
npm install --prefix scripts/qa/prelearner-service --no-package-lock
npm test --prefix scripts/qa/prelearner-service
```

The runner creates an empty in-memory PostgreSQL database through PGlite, applies the preparation migration, loads fictional identities, and exercises the real Fastify handlers over injected HTTP. The package builds a temporary test module and removes it after the run. It never opens a socket or contacts an external account.

The PostgreSQL migration, typed command handlers, draft revisions, readiness gate, notification insertion, receipt persistence and source-based authorization decisions are production code. The authenticated principals, source roster statements, guardian-consent authority, legacy-readiness projection and readiness-event sink use fixture boundaries. The test explicitly denies access after removing a grant or disabling an account. A staged test must still verify the production JWT issuer, real role enrollment, governance ledger, external delivery and independent network-connected clients. Run the repository's assessment-svc test command against a migrated Postgres database to exercise the service in the normal monorepo environment.

The runner accepts the preparation migration at its pinned-main or combined-overlay number. The companion school-seat view and its provisioning tables are covered by the companion test, while the HTTP fixture tests the same preparation tables on either base. This QA-only package is outside the project’s workspace globs.

# AIVO Platform — Release Readiness Report

_Generated 2026-07-31T05:37:52.317Z · Git SHA `0fd7288393d2695d2372846a3ee8e72bbc997122` · by `scripts/ci/generate-readiness-report.mjs` from `.sweep/release-gate-report.json`_

## How to read this report

Reproduce locally with:

```bash
pnpm release:gate    # meta-tests first, then every auditor
node scripts/ci/generate-readiness-report.mjs
```

The gate is **zero-tolerance**: every configured auditor must exit 0, write
fresh schema-valid findings evidence during the run, and report **zero
findings at every severity — P0, P1, P2 and P3 all block**. There is no
allowlist, baseline or waiver layer at the gate, and no severity is
advisory. The engine's failure semantics (nonzero child exit, missing
evidence, stale evidence, malformed JSON, invalid schema, every severity)
are pinned by meta-tests in `scripts/release-gate/__tests__/` which run
before the auditors on every invocation.

## Headline state

| Metric | Value |
|---|---|
| Gates run | **42** |
| Gates passing | **42** |
| Findings (any severity) | **0** |
| Execution errors | 0 |

**Every gate passes with zero findings.** There is no recorded backlog: `p2-p3-backlog.json` is empty by construction, and any new finding at any severity turns the gate red.

## Gate-by-gate result

| Gate | Status | P0 | P1 | P2 | P3 |
|---|---|---|---|---|---|
| check:no-coming-soon | PASS | 0 | 0 | 0 | 0 |
| prod:no-demo | PASS | 0 | 0 | 0 | 0 |
| prod:gaps | PASS | 0 | 0 | 0 | 0 |
| prod:surface-contract | PASS | 0 | 0 | 0 | 0 |
| journeys:inventory | PASS | 0 | 0 | 0 | 0 |
| persistence:stubs | PASS | 0 | 0 | 0 | 0 |
| curriculum:state-claims | PASS | 0 | 0 | 0 | 0 |
| route:audit | PASS | 0 | 0 | 0 | 0 |
| admin:separation | PASS | 0 | 0 | 0 | 0 |
| admin:platform-scope | PASS | 0 | 0 | 0 | 0 |
| rbac:audit | PASS | 0 | 0 | 0 | 0 |
| audit-trail:audit | PASS | 0 | 0 | 0 | 0 |
| forms:audit | PASS | 0 | 0 | 0 | 0 |
| clicks:audit | PASS | 0 | 0 | 0 | 0 |
| backend:parity | PASS | 0 | 0 | 0 | 0 |
| ux:parity | PASS | 0 | 0 | 0 | 0 |
| onboarding:audit | PASS | 0 | 0 | 0 | 0 |
| lessonrun:audit | PASS | 0 | 0 | 0 | 0 |
| billing:audit | PASS | 0 | 0 | 0 | 0 |
| rostering:audit | PASS | 0 | 0 | 0 | 0 |
| comms:audit | PASS | 0 | 0 | 0 | 0 |
| feature-flag:audit | PASS | 0 | 0 | 0 | 0 |
| mobile:audit | PASS | 0 | 0 | 0 | 0 |
| mobile:role-audit | PASS | 0 | 0 | 0 | 0 |
| mobile:parity:strict | PASS | 0 | 0 | 0 | 0 |
| route-intent:contract | PASS | 0 | 0 | 0 | 0 |
| i18n:audit | PASS | 0 | 0 | 0 | 0 |
| adaptive:no-bypass | PASS | 0 | 0 | 0 | 0 |
| platform-admin:no-fixtures | PASS | 0 | 0 | 0 | 0 |
| caregiver:scope-runtime | PASS | 0 | 0 | 0 | 0 |
| mobile:identity-fail-closed | PASS | 0 | 0 | 0 | 0 |
| mobile:store-identity | PASS | 0 | 0 | 0 | 0 |
| no-fabricated-read-fallbacks | PASS | 0 | 0 | 0 | 0 |
| no-placeholder-exports | PASS | 0 | 0 | 0 | 0 |
| no-not-wired-exports | PASS | 0 | 0 | 0 | 0 |
| agentic:release | PASS | 0 | 0 | 0 | 0 |
| reports:production-source-wiring | PASS | 0 | 0 | 0 | 0 |
| mobile:i18n-consumption | PASS | 0 | 0 | 0 | 0 |
| ports:contract | PASS | 0 | 0 | 0 | 0 |
| check:admin-e2e-wiring | PASS | 0 | 0 | 0 | 0 |
| check:mobile-web-parity | PASS | 0 | 0 | 0 | 0 |
| audit:mutation | PASS | 0 | 0 | 0 | 0 |

## Provenance

- This file is generated — do not hand-edit. Historical audit narratives
  live in the sweep-dated documents under `docs/` and are marked as
  superseded records; where they disagree with the live gate, the gate wins.
- Findings evidence for every gate is in `.sweep/findings-*.json`
  (regenerated on every run; staleness itself is a blocking condition).

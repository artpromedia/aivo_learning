# Design remediation evidence index

**Source inventory and plans, not runtime certification. Nothing has been executed at runtime in this effort.** Generated visual/navigation/workflow/evidence fields remain `pending integration`; journey observations remain `unrun`. Host rows are configured/static candidates, not verified DNS, TLS, active deployments or provider transactions.

## Ledgers and inputs

- [Web route ledger](route-ledger.csv): page routes, classification/basis and baseline diff.
- [Native screen ledger](native-screen-ledger.csv): primary mappings, aliases and native-only destinations; iOS/Android evidence remains separate.
- [Host/handoff ledger](host-ledger.csv): origins, entry/return handoffs, external control and source file:line evidence.
- [Inventory summary](inventory-summary.md): counts, separate non-page surfaces, origin inconsistencies, heuristic limitations and SHA policy.
- Verbatim handoff baselines: [web page templates](handoff/web_page_templates.csv) and [native route mappings](handoff/native_route_mappings.csv).

## Hand-written integration plans

- [J01–J19 journeys and inventory-discovered extensions](journeys-J01-J19.md): acceptance, real automation sources, evidence classes, unrun/blocked dependencies and role owners.
- [Measurement plan](measurement-plan.md): cohort definitions, current instrumentation/gaps, privacy/consent, parent testing and sequential experiments.
- [Rollback plan](rollback.md): integration base, visual switches/reverts, separate acquisition controls, preservation and future verification.

The pending foundation-owned [billing offer contract](billing-offer-contract.md) and [native admin assessment](native-admin-assessment.md) are dependencies, not delivered or edited here. They were absent at this documentation inspection. Prices must come from `packages/billing-entitlements`, never from a hand-written table here.

## Re-run source inventory

From repository root (scripts defined in `package.json`; implementation in `scripts/design-remediation/inventory.mjs` and `hosts.mjs`):

```sh
source ~/.nvm/nvm.sh && nvm use 24
pnpm design:inventory
pnpm design:inventory:check
```

Generation replaces the generated ledgers/summary; preserve any future runtime evidence outside regenerated outputs until an explicit merge/import policy exists. `:check` regenerates in memory and exits nonzero on drift; it does not test services, browsers, devices or providers. The three plans and this index are hand-written and are not generator outputs.

`baseline_sha` is the fixed handoff commit `1915c731c11388bd4f6ccb2b15505769e3090196`. `source_sha` on web/native rows is the **last commit touching** `apps/{web,shop,help-center,platform-admin,mobile}`, computed by `git log -1 --format=%H -- <app paths>`, not each docs-only HEAD. It keeps committed `:check` stable across documentation commits. The generator reads the current working tree, so uncommitted app changes are not described by that SHA alone; review `git status` and commit app inputs before treating a source snapshot as reproducible. See [inventory summary](inventory-summary.md) and generator header for classification/diff heuristics. Host rows instead carry source file:line references and source/manual-trace provenance.

The web `canonical_origin` means **production**; choose staging execution targets from the host ledger and journey environment key. In particular runtime staging app routing is `https://staging.aivolearning.com`, not the Helm/env alias `app.staging.aivolearning.com`; authority is `infra/k8s/web/overlays/staging/kustomization.yaml`. Live configuration, nested-host certificate coverage, tenant/secret-driven destinations and actual navigations remain pending integration. No deployment, price activation or push is part of these documents.

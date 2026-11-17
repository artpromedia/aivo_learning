# K12-7 placement policy: effective flag values, the grade window and what the v2 bank can probe

Scope: the flags that change how assessment-svc selects, serves and places a baseline, read from
the configuration committed to this repository at `05478a50857271f63003fa9af4e822aef38bf3bb`
(2026-11-16), and what they mean together with the committed v2 bank
(`packages/item-bank/data/assessment-bank-v2.json`, `baseline-core@v2.0.0`, 321 items).

What this file is **not**: a reading of any running cluster. Nothing here was observed on a staging
or production pod. Each value below is either "set explicitly in a committed file" or "not set in
any committed file, so the code default applies" — and for the second kind there is one place the
repository cannot see (the Vault-backed secret, §1.2).

The facts in §3 are pinned by `services/assessment-svc/test/k12-7-grade-window-policy.test.ts`,
which runs the real selection code over the real v2 bank under both delivery policies.

## 1. Effective values

### 1.1 How an assessment-svc pod gets its environment

`scripts/deploy/deploy-from-manifest.sh:589-609` installs every service from the one chart
`infra/helm/aivo-service` with `-f values-<env>.yaml` and, **only when the file exists**,
`-f values-<env>-<service>.yaml`. In Round 2 (`9c395fe8a`, A5), `values-production-assessment-svc.yaml`
and `values-staging-assessment-svc.yaml` were added to pin `AIVO_BASELINE_ITEM_MODE: "reviewed_bank"`
directly in `env:` (guarded by `scripts/ci/check-assessment-svc-item-mode.mjs`), without overriding
`envFrom`. So an assessment-svc pod gets:

| source | production | staging |
|---|---|---|
| `env:` block | `values-production.yaml:69-70` (`NODE_ENV: production`, …) + `values-production-assessment-svc.yaml:31-32` (`AIVO_BASELINE_ITEM_MODE: "reviewed_bank"`) | `values-staging.yaml:54-55` (`NODE_ENV: staging`, …) + `values-staging-assessment-svc.yaml:24-25` (`AIVO_BASELINE_ITEM_MODE: "reviewed_bank"`) |
| `envFrom` | `values-production.yaml:26-30`: Secret `aivo-common-env`, ConfigMap `aivo-svc-urls` | `values-staging.yaml:29-33`: the same two |

The ConfigMap `aivo-enterprise-flags` (`infra/k8s/base/enterprise/feature-flags-configmap.yaml`) is
**not** mounted by assessment-svc (only admin-svc, ai-svc and tutor-svc mount it; mounting the full
ConfigMap in `values-*-assessment-svc.yaml` is rejected by `check-assessment-svc-item-mode.mjs` so
unrelated flags cannot shift silently). While `AIVO_BASELINE_ITEM_MODE` is now pinned explicitly in
Helm values, `AIVO_FEATURE_ADAPTIVE_BASELINE_V2: "true"` (`:81`) and
`AIVO_FEATURE_BASELINE_LLM_PERSONALIZATION: "true"` (`:89`) still reach assessment-svc from code
defaults rather than that ConfigMap.

### 1.2 What the repository cannot show

`aivo-common-env` is materialised by an ExternalSecret
(`infra/k8s/external-secrets/{production,staging}/externalsecrets.yaml`, `dataFrom: extract` of
the Vault paths `aivo-<env>/{platform,internal-auth,identity,ai,comms,integration,security,observability}`).
Every key under those paths becomes a pod environment variable. The key names are not in the
repository, so a flag set there cannot be ruled out from here. Reading the live value needs
`kubectl exec … env` (or the Vault path listing) on the environment itself; that was not done.

### 1.3 The flags

"Unset" below means: not in either `values-<env>.yaml` `env:` block, not in `aivo-svc-urls`, and
not in any other committed file under `infra/`, `.github/workflows/` or `scripts/deploy/`
(searched for the exact variable names). Production and staging are identical for every row.

| flag | production / staging | effective value | where |
|---|---|---|---|
| `NODE_ENV` | **set explicitly**: `production` in `values-production.yaml:70`; `staging` in `values-staging.yaml:55` | both are "production-like": only frozen, review-approved bank versions serve; the dev seed never does; the adequacy gates fail closed | `isProdLike`, `services/assessment-svc/src/services/assessment-bank-db.ts` |
| `AIVO_BASELINE_GRADE_WINDOW` | unset → code default | window `{ below: 3, above: 3 }` | `services/assessment-svc/src/services/baseline-grade-window.ts:27-41` (default at `:40`) |
| `AIVO_DELIVERY_POLICY` | unset → code default | `1` (`delivery-policy/1`) | `packages/scoring/src/delivery-level.ts:376-380`; read for the window at `baseline-grade-window.ts:34` and for the served bands at `services/assessment-svc/src/services/curriculum-alignment.ts:242` |
| `AIVO_BASELINE_DISCOVERY_SECTIONS` | unset → code default | `legacy` selection for every NEW start (the four-area `discovery-v1` bundle is off) | `services/assessment-svc/src/services/baseline-coverage.ts:55-60` |
| `AIVO_BASELINE_ESTIMATOR` | unset → code default | `sgd` serves; the posterior estimate is recorded as a shadow | `services/assessment-svc/src/routes/baseline-run.ts:527-529` |
| `AIVO_SCALE_ARTIFACT_PINS` | unset → code default | no artifact pinned: every claim is a policy band (never a point or a range) | `services/assessment-svc/src/services/scale-artifacts.ts:124` |
| `AIVO_BASELINE_ITEM_MODE` | **set explicitly**: `reviewed_bank` in `values-production-assessment-svc.yaml:32` and `values-staging-assessment-svc.yaml:25` | `reviewed_bank` | `services/assessment-svc/src/services/baseline-item-mode.ts:120-123` |
| `AIVO_FEATURE_ADAPTIVE_BASELINE_V2` | unset in the pod (same) → code default | `true`: `/api/baseline/*` is served | `packages/feature-flags/src/enterprise-flags.ts:733-740` |
| `AIVO_FEATURE_BASELINE_LLM_PERSONALIZATION` | unset in the pod (same) → code default | `true`, and refused anyway in production/staging: an uncalibrated generated pool never serves there | `packages/feature-flags/src/enterprise-flags.ts:743-750`; `evaluateScoredPoolPersonalization`, `baseline-item-mode.ts` |
| `AIVO_BASELINE_ALLOW_UNCALIBRATED_POOL` | unset → code default | not allowed | `baseline-item-mode.ts:392` |
| `AIVO_BASELINE_BANK_ACCEPT_NARROWER` (new, K12-7) | unset → code default | no narrower bank version is accepted as the default; requires `<bankId>@<version>;approval=<ref>` (missing/blank approval refs are refused and audited) | `services/assessment-svc/src/services/assessment-bank-db.ts:296` |

The only committed place that sets `AIVO_DELIVERY_POLICY` at all is a test harness
(`e2e/utils/ix03-stack/client.ts:194`, value `2`), which is not a deployment.

## 2. What the two window flags change — and what they do not

`baselineGradeWindow` (`baseline-grade-window.ts:27`) resolves:

| configuration | window |
|---|---|
| both unset (production and staging as committed) | 3 below, 3 above |
| `AIVO_DELIVERY_POLICY=2` | 12 below (down to K), 3 above |
| `AIVO_BASELINE_GRADE_WINDOW=n` (1…12) — wins over the policy | n below, min(n, 3) above |

That window has exactly two readers:

1. the **legacy adequacy gate** — `assessBankCoverage`, `baseline-bank-readiness.ts:129-141`
   (`withinBaselineGradeWindow`), which decides whether a legacy start is refused with
   `bank_insufficient`;
2. the offline coverage report (`baseline-coverage-report.ts`).

It does **not** reach either selection:

- the **legacy selection** draws from a fixed ±3 (`assessment-bank-db.ts:720-724`), on purpose: a
  pinned session's pool hash is re-verified on every answer, so the pool must not move when a flag
  does;
- the **discovery-v1 selection** uses the coverage blueprint's own window
  (`discovery-coverage-blueprint.ts:157`, `gradeWindow: GRADE_WINDOW`) plus a prerequisite ladder of
  depth 4 (`:78`). Both are part of the blueprint's content hash; neither reads the environment.

So "delivery policy 2 widens the downward window" is true of the gate's count and false of the
items a learner meets. The test proves it: every snapshot for every grade K–12 and twelve learners
has the same pool hash under policy 1, policy 2 and an explicit window of 6.

### 2.1 A defect this exposed, fixed in K12-7

Because the gate widened and the selection did not, a bank that held only far-below-grade items
passed the gate under `AIVO_DELIVERY_POLICY=2` and the selection then held nothing: with a K–3-only
bank and a Grade 10 learner, production built a snapshot of **0 items** instead of refusing — a run
with nothing to answer. `buildBaselineSnapshotFromDb` now also judges the pool the selection
actually draws from (`assessLegacySelectionPool`, `baseline-bank-readiness.ts:184`; called at
`assessment-bank-db.ts:696`) and refuses with `bank_insufficient`; the coverage answer learning-svc
asks (`baselineCoverageForGrade`) uses the same two checks. With the default window the two checks
are the same one, so nothing changes for the committed configuration, and with the v2 bank every
grade K–12 passes both under either policy. The flag is unset in both environments, so this was
latent, not live.

## 3. Can a working level more than three grades below enrollment be probed with the v2 bank?

Measured over the real v2 bank (25 learners per grade for the survey, 12 in the committed test):

| selection | enrolled K–3 | enrolled 4–5 | enrolled 6–12 |
|---|---|---|---|
| **legacy** — what every new start runs as committed | no | **no** | **no** |
| **discovery-v1** — only with `AIVO_BASELINE_DISCOVERY_SECTIONS=1` | no (nothing exists below K) | math and reading: **one** probe, exactly 4 grades below (K or Grade 1). Writing: none | math, reading and writing: **one** probe each, exactly 4 grades below |

In words:

- **Legacy selection, either delivery policy, any window value: for no enrolled grade.** No item
  more than three grades below enrollment is ever in a legacy snapshot. In practice it reaches less
  far than its window: the nearest-grade-first draw of 6 items per subject bottoms out at 3 below
  only for enrolled grades 6–9, at 2 below for grades 3–5 and 12, and at 1 below for grades 1–2 and
  10–11.
- **discovery-v1: enrolled grades 4–12 for math and reading, 6–12 for writing, one item, at exactly
  four grades below.** Nothing is ever probed five or more grades below. Writing has no probe for
  enrolled grades 4–5 because v2 holds no writing item below Grade 2 (the inventory lists
  `ela.writing` as thin at grades 1–5 for the same reason).
- Science and social studies are outside the Discovery blueprint and are never administered by it
  at any depth; under legacy selection they follow the legacy rule above.

### 3.1 What that means for a far-below-grade learner

- Under **delivery-policy/1** (as committed) the served band is capped at three bands below
  enrollment whatever θ says (`packages/scoring/src/delivery-level.ts`, the open-ended bottom
  class), and the legacy pool never goes below that either. The lowest band a Grade 7 learner can
  be served at is Grade 4, and no item below Grade 4 is asked.
- Under **delivery-policy/2** the band can follow θ down to K on the authored ladder — but the
  legacy pool still holds nothing below three grades under enrollment, so a placement four or more
  grades down is an extrapolation from missed items at or above (enrollment − 3). It is not a
  probed working level. Turning policy 2 on without the discovery-v1 selection therefore changes
  where a learner is placed, not what was measured.
- With discovery-v1 the single probe at (enrollment − 4) is one item per section: it shows whether
  that grade is reachable, it is not enough to place a learner there on its own (a subject estimate
  needs 4 independent items).

None of this is a recommendation to change a flag. The cutover to delivery-policy/2 and to the
discovery-v1 selection are product and psychometric decisions the code deliberately never makes.

## 4. The bank version a new baseline is served from

Not a flag, but it decides placement as much as any of them. The default version is
coverage-monotonic (`selectServingBankVersion`, `assessment-bank-db.ts:296`;
`selectDefaultBankVersionFromDb`, `:393`): over the frozen, review-approved versions of
`baseline-core`, oldest first, a newer version takes over only when it keeps every pool and every
start the current default validly serves; otherwise it is held with the typed reason
`narrower_than_serving_default` (logged at load, listed by `pnpm assessment:bank:inventory`) and
the older default keeps serving. `AIVO_BASELINE_BANK_ACCEPT_NARROWER=baseline-core@<version>;approval=<ref>`
is the one explicit way to accept a deliberate narrowing (`39cb0310`); entries without an approval
reference are refused and audited (`audit_events`: `BASELINE_NARROWER_BANK_REFUSED` /
`BASELINE_NARROWER_BANK_ACCEPTED`). The variable is unset everywhere.

A session never follows the default after it starts: it rebuilds the version it pinned
(`sessionSnapshotParams`, `baseline-bank-provider.ts`).

The serving path reads the bank id `baseline-core` only. A version imported under another bank id
is not served by assessment-svc at all, whatever its review state.

## 5. How to check a deployment

```
DATABASE_URL=<that deployment> pnpm assessment:bank:inventory --require-servable
kubectl -n <namespace> exec deploy/assessment-svc -- env | grep -E 'NODE_ENV|AIVO_(BASELINE|DELIVERY|SCALE|FEATURE_(ADAPTIVE_BASELINE|BASELINE_LLM))'
```

The first names the version that serves, what is held and why, and the eligible item counts. The
second is the only way to see the values §1.2 says the repository cannot.

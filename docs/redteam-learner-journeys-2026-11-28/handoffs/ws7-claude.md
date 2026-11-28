# WS7 handoff: Claude Code (`wip/claude-lj-ws7`)

Workstream: a scrap pad that counts (README section 7, WS7). Evidence:
`evidence/F-scratchpad-turnin-feedback.md`. Base: `96c5678aa`.

Decision LJ-D6 is still OPEN. Everything here is built so it does not depend
on its final wording: the read slot only ever returns a proposal
(`usableForScoring: false`), and the E2E journey asserts that the learner
must confirm an answer before anything is scored.

## Commits and findings

| Commit | Subject | Findings |
| --- | --- | --- |
| `10e802e1d` | fix(infra): configure scratch pad object storage for learning-svc and tutor-svc | INK-03 (infra side closed; service boot check and typed error are Devin's) and the learning-svc half of the INK-04 URL mismatch (values only) |
| `934bae971` | fix(infra): align math-recognizer-svc port and health path with the helm deploy | INK-13 closed (capability probe on the readiness dashboard not done) |
| `fe0ebe33f` | feat(math-recognizer-svc): add an owned handwriting reader slot, off by default | INK-04 partly (provider slot, flag, runbook; no model exists or is bound) |
| `d57924f45` | test(e2e): gated scrap pad turn-in journeys, pen on web and touch on mobile | INK-01, INK-02, INK-07, INK-09, INK-11 acceptance coverage (gated; proves nothing until the UI lands) |
| `46ffaa935` | ci(e2e): collect the gated LJ scrap pad turn-in journey in the E2E workflow | supports the above |
| `4539c1674` | fix(stage-engine): report ink as not assessed instead of confidence 0 | INK-04 (stage ink assessor stub) |
| (this note) | docs(redteam): WS7 Claude Code handoff | |

## What changed

### INK-03 object storage

- `SCRATCH_PAD_S3_BUCKET` / `_ENDPOINT` / `_REGION` / `_FORCE_PATH_STYLE` in
  `values-{staging,production}-learning-svc.yaml` and
  `values-{staging,production}-tutor-svc.yaml`. Buckets
  `aivo-staging-scratch-pad` / `aivo-prod-scratch-pad` on
  `minio.aivo.svc.cluster.local:9000`.
- Credentials: none in values, and no new ExternalSecret remoteRef. Both
  clients (`services/learning-svc/src/lib/scratch-pad-storage.ts`,
  `services/tutor-svc/src/lib/k-artifact-storage.ts`) pass explicit keys only
  when `SCRATCH_PAD_S3_ACCESS_KEY_ID` is set, so they use the AWS SDK default
  chain: `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` from the existing
  `aivo-<env>/storage/app-shared` remoteRefs. Same pattern as
  `SYLLABUS_S3_*` (`values-production.yaml` STORE-012 block). A fleet-wide
  remoteRef to an unseeded field would stall every service's secret sync.
- Terraform `infra/terraform/modules/object-storage/main.tf`: `scratch-pad`
  bucket, KES key `aivo-<env>-scratch-pad-work`, lifecycle (noncurrent
  versions 7 days, abort multipart 1 day, current objects never expired by
  the bucket), and the bucket added to the app-shared consumer policy.
  Not applied (terraform is not installed here, and nothing applies it).
- Operator steps: `infra/terraform/README.md` "Scratch pad artifact bucket
  (INK-03)". **The owner must create** `aivo-staging-scratch-pad` and
  `aivo-prod-scratch-pad` on the live MinIO (versioned, `sse-kms aivo-sse-1`,
  noncurrent expiry 7 days, never an `--expire-days` rule) and attach a
  per-bucket policy to the application user the learning-svc and tutor-svc
  pods authenticate as. Until then a submit fails with `NoSuchBucket`
  instead of `EROFS`.
- CI gate `scripts/ci/check-storage-fallback-config.mjs` now also sees a
  relative string fallback (`|| ".data/scratch-pad"`) and an injected
  `env.X` object, and enforces `SCRATCH_PAD_S3_BUCKET` for both services in
  both environments.
- Also set `MATH_RECOGNIZER_URL: "http://math-recognizer-svc:3000"` in both
  learning-svc values files, so learning-svc reaches the recognizer whichever
  variable it reads. Remove it once learning-svc reads
  `MATH_RECOGNIZER_SVC_URL` (Devin).

### INK-13 math-recognizer-svc shape

The service listens on `PORT` (3062 is only the local default) and serves both
`/health` and `/healthz`. The helm chart sets `PORT=3000` and probes
`/health`, matching `ci/components.json` and the `aivo-svc-urls` ConfigMap
(`:3000`). Only the kustomize base disagreed; it now says 3000 and `/health`.
`scripts/ci/__tests__/math-recognizer-deploy-shape.test.mjs` (wired into
`ci.yml`) holds components, chart, base manifest, ConfigMap and learning-svc's
`MATH_RECOGNIZER_URL` to one shape. `ci/components.json` needed no change.

### Owned handwriting reader slot (math-recognizer-svc)

- Flag `AIVO_HANDWRITING_PROVIDER=none|owned`, default `none`, stated
  `"none"` in new `values-{staging,production}-math-recognizer-svc.yaml`.
- `POST /api/math-recognizer/handwriting/read` (service token). Off: 200
  `{ status: "not_available", reason: "provider_off", provider: "none", needsConfirmation: true, usableForScoring: false }`.
- On: `AIVO_HANDWRITING_MODEL_URL` must be an in-cluster Service
  (single-label name, `*.svc`, `*.svc.cluster.local`). Hosted hosts, IP
  literals, URL credentials and production/staging localhost are refused at
  boot (boot contract) and per request; redirects are not followed.
  `AIVO_HANDWRITING_QUALIFICATION_ID` is required; a half turn-on fails boot.
- Only strokes are sent; never learner id, tenant, prompt or expected answer.
- `GET /api/math-recognizer/capabilities` gains a `handwriting` block.
- Runbook: `docs/runbooks/owned-handwriting-reader.md` (who may turn it on:
  learner-journeys product owner, Privacy/DPO, ML evaluation owner, SRE on
  call; qualification bar: Antigravity's synthetic handwriting eval set, per
  slice, exact revision, stored scorecard id).

### Stage ink assessor (`packages/stage-engine/src/ink.ts`)

`InkAssessment` is now
`{ status: "assessed"; value; confidence: number } | { status: "not_assessed"; reason: "no_recognizer" | "no_ink" | "recognizer_unavailable"; value: null; confidence: 0 }`. `confidence` stays a number (always 0 when not assessed) so `apps/web` callers that compare it against a threshold keep compiling and keep falling back to the pad; `status` is the authority.
`StubInkAssessor` returns `not_assessed` / `no_recognizer`. New helper
`isConfidentInkReading(assessment, threshold)`. No other stage-engine code
used the type. `packages/stage-runtime` does not import it and still
typechecks and passes.

### E2E

- `e2e/tests/lj/scratchpad-turnin.spec.ts` + `e2e/playwright.lj-scratchpad-turnin.config.ts`.
  Pen input is trusted CDP `Input.dispatchMouseEvent` with `pointerType: "pen"`,
  pressure and tilt; the palm step is a CDP touch while the pen is down.
  I checked the technique on a bare page in local Chrome: Chromium delivered
  `pointerdown/pointermove/pointerup` with `pointerType "pen"`,
  `isTrusted true`, pressure 0.45/0.6, tilt 12, pointer capture accepted, and
  the touch arrived as `pointerType "touch"` while the pen was down. That
  probe is not an app run.
- Gating: skipped unless `AIVO_LJ_ACCEPTANCE=1`; the default config's `api`
  project ignores `tests/lj/`; `e2e.yml` lists it (never runs it). Fixtures
  come from `AIVO_LJ_TURNIN_FIXTURES_JSON` (shape in the spec header;
  staging host or loopback only).
- Maestro: `apps/mobile/.maestro/pending-fixture/lj-scratchpad-turnin-touch.yaml`.
  **Deviation from the brief (flows/):** a file in `flows/` is picked up by the
  testID audit (`apps/mobile/scripts/audit-maestro-flows.mjs`), the
  journey-group coverage check (`scripts/e2e-journey-groups.mjs`, every flow
  must be mapped, and that map is outside my lane) and the device lanes. Its
  testIDs do not exist yet, so `flows/` would turn CI red. `pending-fixture/`
  is the repo's existing place for flows waiting on fixtures; the file header
  says how to promote it.

## Contract shapes other lanes must match

**Turn-in UI ids** (web `data-testid`, mobile `testID`; full list in the spec
header): `work-capture` (`data-work-mode`, `data-step-id`), `turnin-canvas`
(`data-stroke-count`, `data-last-pointer-type`), `turnin-submit`,
`turnin-answer`, `turnin-confirm` (disabled while the answer is empty),
`turnin-feedback` (`data-verdict` correct|incorrect|needs_review,
`data-support` supported|independent, `data-scratch-pad-session-id`), and on
adult work pages `work-review-item` (`data-scratch-pad-session-id`) holding
`work-review-preview` (img), `work-review-step`, `work-review-verdict`
(`data-verdict`), `work-review-support`. Mobile also `turnin-stroke-count`
and rows `work-review-item-<id>`.

**Handwriting read** (math-recognizer-svc to an owned model, in-cluster):
request `{ "schema": "aivo.handwriting-read/1", "subject", "locale"?, "strokes": [{ "tool"?, "points": [{ "x", "y", "t"? }] }] }`
with `authorization: Bearer <INTERNAL_SERVICE_TOKEN>`; response
`{ "text", "latex"?, "confidence": 0..1, "model": { "id", "version" } }`.
Callers of `POST /api/math-recognizer/handwriting/read` send
`{ strokes, subject?, locale? }` (a `learnerId` is accepted and ignored) and
get `status: "proposed" | "not_available"`; a proposal only pre-fills the
learner's confirmation. Privacy-minimised strokes (`points` as a count) get
`not_available` / `strokes_minimized`, so a caller wanting a reading must send
real points.

## Commands run (real results)

| Command | Result |
| --- | --- |
| `pnpm install --frozen-lockfile --offline` (worktree) | exit 0 |
| `pnpm --filter @aivo/math-recognizer-svc test` (`vitest run`) | 10 files, 128 tests passed |
| `pnpm exec tsc --noEmit -p .` in `services/math-recognizer-svc` | exit 0, no errors |
| `pnpm test` in `packages/stage-engine` | 6 files, 47 tests passed |
| `pnpm typecheck` and `pnpm build` in `packages/stage-engine` | exit 0 |
| `pnpm --filter @aivo/stage-runtime test` | 208 tests passed |
| `pnpm exec tsc --noEmit -p .` in `packages/stage-runtime` | exit 0 |
| `pnpm exec tsc --noEmit -p .` in `apps/web` (consumer check, after the follow-up commit that keeps `confidence` numeric) | 1 error, pre-existing: `src/app/api/brain/[learnerId]/district-review/route.ts(71,11) TS2353 'metadata' ... 'AuditInput'`. The same error appears at base `96c5678aa`, so this branch neither adds nor fixes it. `StageScene.tsx` compiles. |
| `pnpm ci:helm-validate` | `1 chart(s) linted, 0 chart(s) failed` |
| `helm template` learning-svc, tutor-svc, math-recognizer-svc with staging and production values | renders `SCRATCH_PAD_S3_*`, `MATH_RECOGNIZER_URL`, `AIVO_HANDWRITING_PROVIDER=none`, `PORT=3000` |
| `node scripts/ci/check-storage-fallback-config.mjs` | exit 0; SYLLABUS and SCRATCH_PAD helpers configured in staging and production |
| `node --test scripts/ci/__tests__/check-storage-fallback-config.test.mjs` | 10 passed, 0 failed |
| `node --test scripts/ci/__tests__/math-recognizer-deploy-shape.test.mjs` | 4 passed, 0 failed |
| `kustomize build infra/k8s/base/enterprise` | builds |
| `node scripts/ci/boot-contract-parity.mjs` | PASS |
| `node scripts/ci/check-guardrail-flags-render.mjs` | OK, 0 findings |
| `node scripts/ci/check-learning-svc-lesson-mode.mjs` | passes (modes unchanged) |
| `node scripts/check-audit-trail.mjs`, `node scripts/check-rbac-audit.mjs`, `node scripts/check-feature-flag-audit.mjs` | PASS, 0 findings each |
| learning-svc `tests/lesson-mode-rendered-helm.test.ts tests/lesson-promotion-rendered-helm.test.ts` with `AIVO_REQUIRE_HELM_RENDER=1` | 17 passed, 0 failed |
| `npm install --no-package-lock` in `e2e/`, then `npx tsc --noEmit -p tsconfig.json` and `node typecheck-guards.mjs` | exit 0; guards OK |
| `npx playwright test --config=playwright.lj-scratchpad-turnin.config.ts --list` | 1 test in 1 file |
| same config without `AIVO_LJ_ACCEPTANCE` | 1 skipped |
| `npx playwright test --list --project=api` | 226 tests in 34 files, none from `tests/lj/` |
| `apps/mobile`: `audit-maestro-flows.mjs`, `lint-maestro-tags.mjs`, `e2e-journey-groups.mjs`; `scripts/ci/check-pin-exposure.mjs --source .` | all OK |
| `bash scripts/ci/validate-workflows.sh` | PASS 3, SKIP 5, FAIL 0 |

Not run:
- `actionlint`, `shellcheck`, `yamllint`, `kubeconform`: not installed. YAML
  of `ci.yml` and `e2e.yml` parsed with Python `yaml.safe_load`.
- `pnpm ci:k8s-validate`: needs kubeconform (not installed).
- `terraform fmt/validate/plan`: terraform is not installed. No apply.
- The E2E journeys against any app: the UI and route do not exist yet. No
  E2E receipt exists for this work.
- Maestro on a device: no device; the flow is pending.
- tutor-svc and learning-svc unit suites: no code in either changed (values
  only); the rendered-helm learning-svc tests above were run.

## Requests for other lanes

**Codex (web, mobile)**
1. **Follow-up, not a merge blocker.** `apps/web/src/components/learner/stage/StageScene.tsx:571-575`
   reads `assessment.confidence < 0.5`. It still compiles and still falls back to
   the pad, because a not-assessed result keeps `confidence: 0`. When convenient,
   switch it to `if (!isConfidentInkReading(assessment, 0.5)) { ... }` (import
   from `@aivo/stage-engine`) or branch on `assessment.status`.
2. Expose the turn-in ids listed above on the web pad host and on mobile
   (`apps/mobile/src/components/ScratchPadCanvasNative.tsx`, lesson host),
   including real `pointerType` ("pen" vs "touch") on mobile (INK-11).
3. When the mobile UI lands, move
   `apps/mobile/.maestro/pending-fixture/lj-scratchpad-turnin-touch.yaml`
   into `flows/`, map it in `apps/mobile/scripts/e2e-journey-groups.mjs`, and
   confirm the parent work deep link it opens.
4. `packages/stage-runtime/src/learner/ink.ts:94` comment says
   "StubInkAssessor has zero confidence"; it now reports not assessed.

**Devin (learning-svc)**
1. Boot-time storage check: refuse an empty `SCRATCH_PAD_S3_BUCKET` in
   production/staging (`kind: "s3-bucket"`), and turn the submit failure into
   a typed `artifact_store_unavailable` error (INK-03 service side). Values
   are now set, so the boot check will pass once the bucket name is there.
2. Read `MATH_RECOGNIZER_SVC_URL` in
   `services/learning-svc/src/services/scratch-pad-recognizer.ts`; then I
   (or you) drop `MATH_RECOGNIZER_URL` from the learning-svc values.
3. Turn-in judging route (score the learner-confirmed answer, store strokes
   as evidence, `supported` flag on mastery, INK-10), INK-08, INK-09 adult
   review API serving the preview from learning-svc with step and verdict,
   INK-12 RLS and the retention job that deletes under
   `scratch-pad/<tenant>/<learner>/` (the bucket does not expire current
   objects).
4. If learning-svc should ask for a proposed reading, call
   `POST /api/math-recognizer/handwriting/read` with real stroke points and
   treat every result as a pre-fill only.

**Antigravity**
1. `workMode` contract and scored policy (step 0): the E2E reads
   `data-work-mode` `show_work` | `answer_by_ink`; rename there if the
   contract changes.
2. The synthetic handwriting eval set in `ml/evals` with a scorer that emits a
   stored scorecard id per run; that id is
   `AIVO_HANDWRITING_QUALIFICATION_ID`. The runbook asks for per-slice
   thresholds (age band, script/language, item type).
3. Record LJ-D6.

**Owner / operator**
- Create the two buckets and policies (terraform README section). Name a
  model-serving route for the ink model when one exists; the gateway's
  workload auth may need a token other than `INTERNAL_SERVICE_TOKEN`.

## Still open

- No handwriting model exists, is evaluated or is bound. The flag is off.
- INK-13's "capability probe on the readiness dashboard" was not done.
- The deleted-object path depends on Devin's retention job (INK-12).
- The E2E journeys prove nothing until the UI, the turn-in route and the
  staging fixtures exist and the lead sets `AIVO_LJ_ACCEPTANCE=1`.
- `MATH_RECOGNIZER_URL` in learning-svc values is a bridge; remove it after
  Devin's rename.

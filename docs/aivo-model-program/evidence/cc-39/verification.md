# CC-39 — Dual-Qwen training & production reconciliation

- **Base SHA (audit baseline, and `origin/main` at the time):** `8790309eec299cf0ca070acb1372898be3a1b991`
- **Branch:** `claude/aivo-production-deployment-71s0lw`
- **Scope:** Phase 1 of the dual-Qwen training/deployment mission — verify every
  reported blocker against HEAD, classify it, and fix only verified defects.
  Phases 2–10 (artifact store, image supply chain, acquisition, dataset
  release, training, evaluation, RunPod qualification, deployment, rollout)
  are **not started**: they are credential- and GPU-blocked in this
  environment, and several need human signatures that no agent may supply.
- **Production decision: unchanged — `HOLD`.** Nothing here promotes a model,
  registers a binding, advances a rollout stage or flips a readiness status.

## 1. Environment — what could and could not be executed

| Dependency | State | Consequence |
|---|---|---|
| GPU / CUDA device | absent | No training, no capacity probe, no GPU qualification |
| Docker daemon | absent | No image build, SBOM, scan or signature |
| `AIVO_RUNPOD_API_KEY` | unset | No Pod creation; `provision.mjs` refuses at argv parse |
| `HF_TOKEN` | unset | No snapshot acquisition |
| Object-store credentials (training + model) | unset | No authoritative store round trip |
| Receipt / fingerprint signing keys | unset | Nothing can be signed here |
| `cosign`, `syft`, `trivy`, `crane`, `kubectl`, `helm`, `kustomize`, `gh` | absent | Supply-chain and render gates cannot be re-proven locally |

Every one of these is a genuine `BLOCKED_REAL_ENV`, not a defect, and the
repository's tooling refuses correctly in each case rather than degrading to
a pass. That refusal behaviour was verified by execution, not assumed.

## 2. Test and gate results at HEAD

`ml` suite, CPU torch installed per `ml/requirements.txt`:

| Point | Result |
|---|---|
| Base `8790309e` | **2 failed**, 2431 passed |
| After CC-39 | **0 failed**, 2445 passed |

`services/model-serving-svc`, against a real Postgres 16 with all 265 drizzle
migrations applied (this environment has `psql`, so the schema was stood up
locally rather than assumed):

| Point | Result |
|---|---|
| Whole directory | 833 passed, 2 skipped, 1 failed — the 1 failure is pre-existing test pollution, identical at the audit baseline (828 passed / 1 failed) and in no CI job |
| The exact `model-program-integration` command, with the two files this work adds | **398 passed, 1 skipped** |
| The 22 previously-unrun DB-gated tests | **all pass** |

The two failures at the audit baseline were real and in the file CI runs
(`ml-validate` executes the whole `ml/tests` directory), so `main` was red.

Node gates, all re-run at HEAD and passing: `check-model-program-truth`
(`total=0`), `check-model-serving-manifests` (`total=0`, 49 manifests,
10 RunPod configs), `check-no-hosted-sdk-imports` (`total=0`, 4800 files),
`check-no-mock-inference`, `check-flag-parity`, `check-eso-secret-delivery`.
`check-network-policy-render` fails **tool-missing** (`helm`/`kustomize`
absent) — it fails closed and is unrelated to this change.

`ruff check` and `mypy` are clean on every file touched. `ruff format --check`
reports 47 pre-existing unformatted files under `ml/` at the audit baseline;
none of them is a file this work changed, and the repo's CI gate is
`ruff check`, not `ruff format`.

## 3. What was verified as ALREADY CLOSED (no work done)

These were reported as open and are not:

| Reported concern | Reality at HEAD |
|---|---|
| "No bounded QLoRA smoke runner exists" | `ml/src/aivo_ml/training/adapter_run.py` implements checkpoint-every-N with write-back digest verification, SIGINT/SIGTERM → signed `cancelled` receipt, and digest-verified `--resume-from`, exercised against real torch on a CPU toy model |
| Checkpoint creation / cancel / resume untested | Covered by `test_adapter_training_{loop,checkpoints,stop_conditions,cli}.py` driving the real loop |
| Training Dockerfile base digest is an all-zero placeholder | Closed at `3605d41b`; `docker/Dockerfile.ali-training:42` pins a reviewed digest and `dockerfile_posture()` returns clean |
| Rotation/revocation drill never run | Recorded at `8790309e` with five checks true and four receipt digests; the §9f validator returns PASS |
| Adapter could be attached to both Qwen families | The adapter is bound to a single base (`hf:Qwen/Qwen2.5-7B-Instruct`) and cross-base attachment is refused at training admission by weights-digest **and** architecture-family comparison. **No lineage extension was needed or made.** |
| Per-learner / per-tenant adapters | Refused by name and by whole-config scan, plus the serving config validator |
| Rollout ladder / kill switch | The seven rungs match ADR 0024 exactly and `AIVO_KILL_DUAL_MODEL_ROUTING` is the first branch of `resolve_mode`, beating flag, stage, staff and synthetic |
| Registry → pool manifest drift | None. Both runtime-bounds ConfigMaps equal `pool_profiles.runtime_bounds_configmap()` |

## 4. Defects found and fixed

Each was verified by executing the affected code, and each fix is pinned by a
planted-defect test that fails when the production change is reverted.

1. **`main` was red.** `8790309e` recorded the rotation drill in
   `object-storage-policy.json`, but two tests used that same committed file
   as their "drill NOT recorded" fixture. The §9f gate was correct; the
   fixtures were reading the wrong state, and the HOLD branch they are named
   for had silently stopped being exercised. Fixed by constructing the
   unrecorded case explicitly and asserting that the shipped drill record
   passes.

2. **The k8s serving plane mounted the training MAC keyring.** All nine
   serving-plane sites bound `aivo-model-signing/receiptKeyV1`, while
   `object-storage-policy.json` reserves `AIVO_TRAINING_RECEIPT_KEY_V*` for
   `aivo-receipt-signing` and gives the inference principal its own
   `AIVO_SERVING_RECEIPT_KEY_V*`. The RunPod templates already honoured the
   split; k8s did not, so an operator populating that key from the training
   keyring would have handed every replica — both Qwen pools included — the
   authority to forge training receipts. `RUNPOD_IDENTITIES_AND_STORAGE.md`
   §1a had already recorded this for `inference-replicas.yaml` and prescribed
   the remedy; it is now applied to all nine sites (the six dual-model ones
   post-date the finding) via a distinct `aivo-serving-signing` Secret.

3. **Adapter bundles refused every real approved base.** `_base_snapshot_ref`
   read `doc["revision"]`, but the canonical snapshot emits
   `immutableRevision` and the signed CC-29 approval has no `revision` key at
   all. Exporting an adapter bundle from the only approved base in the program
   always refused. The suite stayed green because the test fixture used a
   shape acquisition never produces.

4. **`deploy.py verify --all` gated 3 of 10 templates.** The glob was not
   recursive, so the four dual-model pool templates and three benchmark
   templates were outside every identity, digest-pinning and drift check.
   `rendered-config-digests.json` was regenerated with `--write-digests`
   (the intended tooling): purely additive, audited `baseSha` preserved, all
   three pre-existing rows byte-identical.

5. **§8 smoke could never PASS.** The step opened its blocker list with an
   unconditional "no repository-owned QLoRA smoke-campaign runner … exists" —
   false since the runner landed. Because it was unconditional, `status` was
   never PASS on any host, and §11 `recovery` requires `smoke:PASS`, so **both
   mandatory gates were unreachable by construction**: qualification could not
   complete even on a perfect Pod, and a regenerated summary would have
   re-emitted the false claim as fresh evidence. The step now derives its
   verdict from the campaign's own signed `adapter-run-receipt/1`.

6. **Two fail-open paths in the qualification workflows.** The GPU probe step
   accepted exit 1 (a real FAIL) via `test "$rc" -le 3`, inside the one lane
   whose purpose is honest measurement; and the runtime-qualification
   preflight told operators to set `AIVO_MODEL_OBJECT_STORE_SECRET_KEY` while
   only ever checking `AIVO_MODEL_OBJECT_STORE_ACCESS_KEY`.

7. **The two-failure-domain rule held in one direction only.**
   `aivo-ali-inference-a` declared no anti-affinity, and the CI check used
   `deployments.some(...)` — one Deployment anywhere satisfied it for all of
   them, so all four ADR 0024 pool Deployments could have lost their rule
   (co-locating the two pools on one GPU host) with the gate still green.
   Verified by stripping all four: the old rule passes, the new one reports
   four named findings.

8. **The ADR 0024 parity gate was unenforced.** `parityGate` was prose no code
   read. `validate_record` now refuses a record that asserts an
   `approvedDeploymentEnvironment` while its serving variant is a lossy
   re-encoding and `evaluation.parityScorecardId` is unset, and refuses a
   quantized serving variant with no declared `parity-reference`. It applies
   to `aivo-tutor` (fp8) and correctly not to `aivo-reasoner` (bf16 — it IS
   the reference). **The gate asserts only that evidence exists; it invents no
   thresholds.** Producing the evidence stays `BLOCKED_REAL_ENV`.

9. **An `approved_stock` binding could never serve.** Reproduced end to end
   against a real migrated Postgres (all 265 drizzle migrations applied): an
   `approved_stock` binding for `aivo-tutor` climbs the full ladder, registers
   at `production` with HTTP 200 and `receipt_status` `verified`, and then
   `traffic_binding_issues` returns `['scorecard-not-in-ledger']` — forever.
   Registration exempts this identity kind from the scorecard authority on
   purpose (the ledger cross-checks *training* evidence an upstream checkpoint
   does not have, and the code says "no model_scorecards ledger row is
   claimed"); serve-time then demanded that row unconditionally. **Both ADR
   0024 pools are `approved_stock`, so the entire dual-Qwen serving path was
   structurally unable to take traffic.** Requiring a row that is never
   written is not a gate, it is a deadlock.

10. **22 tests were written and never run.** `tests/test_approved_stock.py` (7)
   and the 15 `DATABASE_URL`-gated tests in `tests/test_scorecard_authority.py`
   were absent from `model-program-integration`, the only job that provides a
   database — a skip counted as a pass, and the direct reason defect 9 went
   unnoticed. All 22 pass as written; they are now in that job (the exact CI
   command with both files added: 398 passed, 1 skipped).

11. **A mutable tag could reach production.** `reusable-deploy.yml` promises in
   its header to refuse any image not pinned by `@sha256:`, but checked only
   the *inputs*. The base declares `image: aivo/web-learner:latest` as a
   placeholder and the production overlay always contains both web
   Deployments, so an image input that arrived empty — reachable, since
   upstream `digest_of` swallows a failed `imagetools inspect` and
   `gate_image` treats empty as "not built" — left the placeholder in the
   render and `kubectl apply` pushed `:latest` into `aivo-prod`. The rendered
   overlay is now checked. The rollout health gate had the same `&&`
   construction where the second list is the script's last command, so
   `set -e` made the step's exit status the test's: verified in all four
   combinations, it failed a good deploy when one image was empty and, worse,
   silently verified *nothing* in the other ordering.

12. **Stale sweeping negatives corrected** (stale NEGATIVES only — no status was
   flipped green): `supply-chain-record.json`'s status claimed "every digest
   above is null" while the training image has been built and signed since
   2026-09-06 (only the inference image is null); and
   `RUNPOD_IDENTITIES_AND_STORAGE.md` §5a still opened "The drill has never
   been recorded".

## 5. Verified-open blockers — nothing here was closed

### Human governance (no agent may supply these)
- Four **distinct** reviewers must sign security → licence → benchmark →
  `approved_for_adaptation` for **each** of the four Qwen3.5/Qwen3.8 variants.
  `ml/approvals/qwen3.5-35b-a3b-fp8/` and `ml/approvals/qwen3.8-27b/` do not
  exist. Both records stay `metadata_unverified`; `license.reviewed` is
  `false` on both.
- The **egress-posture record** stays `HOLD — egress-posture-not-accepted`
  (verified by running `qualification_steps.py operator-records`). The signed
  record is operator-held, outside the repository.
- Release authority for any adapter run
  (`aivo-ali-pedagogy-v0.1.release-authority.DRAFT.json` is still a DRAFT).
- The 551 source cards carry **0** human rights decisions; the SFT candidate
  corpus has **0** educator approvals.
- The CC-28 distill release `aivo_educore_sft/aivo-educore-sft-distill/0.2.2`
  is the dataset the pedagogy adapter run pins, and it is NOT a counter-example
  to either: it is **synthetic, fixture-scale** (95 records; its single source
  is `dataOrigin: synthetic`, "Synthetic tutoring SFT pairs distilled from
  Ministral-3-8B-Instruct-2512"), its receipt records
  `store: {"authoritative": false, "kind": "local"}`, and its own
  `known-limitations.json` says verbatim "no production-scale, licence-cleared
  corpus exists … every proof of this machinery ran on tiny synthetic
  fixtures". So `DATASET_RELEASE_RUNBOOK.md`'s "No real dataset has been
  released — no rights-cleared production corpus exists" and the truth file's
  `realReleasesSeeded: 0` are **both still true on their own definitions** and
  are NOT stale. What the bundle proves is that the release machinery runs end
  to end, not that a corpus is cleared.

- The one real dataset release (`aivo_educore_sft/aivo-educore-sft-distill/0.2.2`,
  pinned as the training corpus for the first adaptation run) carries an
  `educational_data` approval whose **rationale is an unfilled template** — a
  signed educator sign-off with no judgment recorded. The release-approval
  validator accepts a placeholder rationale and, unlike the acquisition
  ladder, does not refuse a tool identity as approver. A real educator must
  re-approve with their own words.
- All 15 tutor-agent dataset approvals are **delegated** — recorded by the
  automated session pipeline, not by an independent human — covering 8,680
  examples in the shared mixture. Self-disclosed in the repo, not hidden.
- `build_release_inputs.py` hardcodes a named human's email as the
  rights-ledger reviewer with no override: machine-authored attribution of a
  human review, committed inside a released bundle.

### Cloud / operator
- No RunPod resource has ever been created from this environment; the four
  `<set-me:…>` digests in `fleet.json` are the gate working, not an oversight.
- The authoritative object store is declared but not provisioned:
  `provider`, `region`, `versioning.enabled`, `retention.configured`,
  `serverSideEncryption.enabled` and `accessLogging.enabled` are all `null`.
  **Phase 2 cannot start until an operator chooses a provider and region.**
- Rotation-drill checklist steps 3 (restricted Pod-scoped control-plane key)
  and 4 (ghcr PAT rotation) emit no receipt and remain operator-attested.
- `fleet.json` pins all six pods to one data centre (`US-TX-4`) because they
  share one network volume, so **that path does not meet the two-failure-domain
  requirement**. The gated `deployments/dual-model/` path does (US-KS-2 /
  US-TX-3). Recorded in `fleet.json`; closing it needs a per-DC volume and
  confirmed A100 stock in a second DC — a capacity and cost decision.

### Missing automation (in-repo, no credentials — NOT done here)
- **No bf16-vs-FP8 parity evaluator exists.** The enforcement gate now exists;
  the evaluator does not. This is the single largest gap between HEAD and a
  servable FP8 tutor pool.
- **No workflow builds, scans, signs or digest-pins the INFERENCE image.**
  Only the training image has a supply-chain lane, so the serving plane —
  every pool template references `ghcr.io/artpromedia/aivo-ali-inference` — is
  structurally unshippable.
- `ghcr.io/artpromedia/aivo-runtime-proxy` (the sole ingress sidecar, 4 of the
  26 pool digests) has no source, Dockerfile, CI component or supply-chain
  record anywhere in the repository.
- Truth-file counts to correct when those files are next touched: the SFT
  candidate count is **1,874**, not 1,878. The 551/0 discovery figures are
  right, and `trainingApprovedSources: 0` should **stay 0** — see the
  qualification below.
- **The 552nd source card's second signature does not say what it appears to.**
  `ml/distill/source-card-registry.json` holds one card outside the 551
  (`ministral3-instruct-distill-v2@2026-09`, the AIVO-internal synthetic
  distillation source) recorded as decided/TRAINING_CANDIDATE with two
  approvers. Only the first is a rights decision about this source
  (`patrick.ukata`, a licence review of the frozen LICENSE text). The second
  (`nnamdi.admin`) reads "I completed the final platform-administration
  release review for snapshot **snap-5b9bf5ae07ab6056** … advancement from
  benchmark_qualified to approved_for_adaptation" — that is the **Qwen2.5-7B
  base-model acquisition ladder** (the CC-29 snapshot), pasted onto a dataset
  source card whose own teacher snapshot is a different artifact entirely. It
  records no judgment about this data source. Combined with the shared-key
  signing caveat the release itself declares (a signature proves key
  possession, not approver identity), the two-person rights decision on this
  card is **not established**. Do not raise `trainingApprovedSources` on the
  strength of it; carry it as a caveat, which is what this section does.
- No cosign signature, SBOM or provenance is verified anywhere in the deploy
  path, and the 35 platform images are never cosign-signed at all. (The
  TRAINING image does have a real cosign/syft/grype lane in
  `model-intake-gpu-qualification.yml`.)
- `tests/test_dual_model_registry_and_metrics.py::test_model_registry_publishes_derived_state_never_asserted_values`
  fails in a whole-directory run and passes alone. Confirmed identical at the
  audit baseline (1 failed, 828 passed), so pre-existing test pollution, not a
  regression — and it is in no CI job.
- `open-blockers.json`, `MODEL_PROGRAM_TRUTH.json` and `evidence/index.json`
  have **no generator** — they are hand-maintained, and
  `check-model-program-truth.mjs` never reads the first or third, so staleness
  in them is invisible to CI. They stop at CC-36/CC-37 and do not mention the
  dual-model program at all.
- `aivo_egress_denials_total` is declared but never incremented, so both
  model-plane egress alerts are dead (the *preventive* control is real and
  tested; the detective half is blind).
- No manifest delivers `AIVO_KILL_DUAL_MODEL_ROUTING` to the ai-svc pod, so
  the kill switch has no declarative lever — only `kubectl set env`.

## 6. What was deliberately NOT done
- No cloud, registry or RunPod action of any kind — no credential exists, and
  every such step is a mandatory pause point.
- No status flipped to green, no evidence file edited to satisfy a gate, no
  skipped test counted as a pass, no refusal weakened. The one status string
  rewritten (`supply-chain-record.json`) was corrected in the direction of
  *more* disclosure, and preserves the null half verbatim.
- No approval, signature or receipt manufactured.
- No adapter lineage extension: the premise it would have addressed does not
  hold at HEAD (§3).

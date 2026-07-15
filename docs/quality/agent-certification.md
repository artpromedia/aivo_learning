# Agent Certification — the live-model eval gate, end to end

> Status: **gate machinery IMPLEMENTED** (this document describes code that exists and is
> regression-tested offline). A **certified scorecard for the 14 tutors does NOT exist yet** —
> producing one requires a live eval run with provider credentials against pushed, digest-pinned
> images, which no offline environment can do. Nothing in this repo claims otherwise: the only
> scorecard committed anywhere is the clearly-marked schema example
> [`example.uncertified.json`](./example.uncertified.json), and every verifier rejects anything
> that is not sealed by the CI pipeline described here.

The feature-flag registry (`packages/feature-flags/src/enterprise-flags.ts`, `tutorAgenticMode`)
says agentic mode "must stay OFF for a tutor until that tutor passes the real-model eval gate".
This is that gate. It replaces the PROPOSED design in
[`docs/structured-adaptive-lessons/04-evaluation-system.md` §6](../structured-adaptive-lessons/04-evaluation-system.md)
(mode 1: the pre-release behavioural gate).

## The flow

```
build-artifacts.yml                    agent-certification.yml                          deploy
──────────────────                     ───────────────────────                          ──────
build + push images        (a) inputs: git_sha + BOTH image digests + provider/model
  ghcr.io/...@sha256:X   ─▶     format-validated; GHCR existence checked (GHCR_PAT)
  ghcr.io/...@sha256:Y         REQUIRES the provider API key secret (fails without it)
release-manifest.json      (b) live eval: python3 -m pytest
                               services/ai-svc/tests/agent_quality_eval
                               → evidence.jsonl (every raw request/response)
                               → agent-eval-scorecard.json (status: unsealed)
                           (c) python3 scripts/ci/upload_agent_evidence.py
                               → S3 put (SSE-KMS) at
                                 agent-eval/{gitSha}/{aiSvcImageDigest}/evidence.jsonl
                               → agent-eval-evidence-manifest.json
                               → SEALS the scorecard (status: certified,
                                 evidenceManifest embedded)
                           (d) pnpm agent:eval:verify  (fail-closed, independent)
                           (e) sealed scorecard published as workflow artifact ──▶  kubectl create secret …
                                                                                    helm --set agentScorecard.enabled=true
                                                                                         --set agentScorecard.secretName=…
                                                                                         --set image.digest=sha256:X
                                                                                    pod boots → ai-svc / tutor-svc
                                                                                    VERIFY the mounted scorecard
                                                                                    or refuse to start
```

## The binding fields (schema v2)

Schema source of truth: `services/ai-svc/src/ai_svc/certification/scorecard.py`.
JSON Schema rendering: [`agent-eval-scorecard.schema.json`](./agent-eval-scorecard.schema.json).

| Field | Binds the run to | Invalidated by |
|---|---|---|
| `gitSha` | the exact commit | any new commit |
| `aiSvcImageDigest` | the exact ai-svc image (`sha256:<64 hex>`, from build-artifacts) | **any rebuild** — even of identical source — and any image mutation |
| `tutorSvcImageDigest` | the exact tutor-svc image | same |
| `provider {name, model, modelVersion?}` | the pinned litellm model that made every decision | switching provider/model (verifier `--expect-provider/--expect-model`) |
| `promptVersions` | the full `PROMPT_VERSIONS` registry (`ai_svc/prompts/versions.py`) at eval time | any prompt bump (versions are re-read from the working tree at verify time) |
| `corpusSha256` | canonical STRUCTURAL serialization of scenarios + tutor roster + personas + rubric + threshold (`tests/agent_quality_eval/corpus.py`) | any content change to the eval corpus (reformatting does **not** churn it) |
| `scenarioSha256` | the ordered scenario definitions only (ids, observations, acceptable/unacceptable sets, …) | any scenario edit |
| `orchestratorSha256` | the agent-loop SOURCE (`ai_svc/agent/*.py`, sorted, LF-normalized) | any edit to the loop/actions/prompts/tiering code |
| `evidenceSha256` | the raw-evidence JSONL (one line per live round-trip, full request + response) | any evidence tampering |
| `evidenceManifest {bucket, key, sha256}` | the uploaded evidence object + the manifest file written at sealing (`sha256` = hash of the manifest file; the manifest itself records the evidence hash, size, KMS key, upload time) | manifest tampering; missing = never sealed |
| `passThreshold`, `tutors{status, score, hardFail, runs[]}` | the per-tutor verdicts (0.75 + zero-unacceptable-actions) | — (consumed by the per-tutor runtime gate) |
| `status` | `certified` \| `unsealed` \| `uncertified-local` | anything except `certified` certifies nothing |

**The operational rule in one sentence: certification is a property of an exact image digest —
a rebuilt, re-tagged, or mutated image has a different digest and is uncertified by
construction; re-run the workflow to certify it.**

## The pieces

| Piece | Path | Role |
|---|---|---|
| Live eval suite | `services/ai-svc/tests/agent_quality_eval/` | Runs the 4 behavioural scenarios × 14 tutors through the REAL `run_turn` → litellm; records every raw round-trip to `evidence.jsonl`; builds the unsealed scorecard. Skips without a key (never fakes a verdict); the workflow fails hard when the key secret is absent. |
| Corpus canonicalizer + hash CLI | `services/ai-svc/tests/agent_quality_eval/corpus.py` | `canonical_corpus_bytes()` / `scenario_sha256()` / scoring rubric; `python3 …/corpus.py --json` recomputes working-tree hashes for the verifier. |
| Schema + sealing | `services/ai-svc/src/ai_svc/certification/scorecard.py` | Single source of truth. `AGENT_EVAL_REQUIRE_IMAGE_DIGEST=1` ⇒ creation **raises** on null/missing/malformed gitSha, image digests, provider.model, or hashes. Unset (local dev) ⇒ hashes still computed, status `uncertified-local`, which nothing ever accepts as certification. |
| Evidence uploader/sealer | `scripts/ci/upload_agent_evidence.py` (boto3) | Uploads evidence (SSE-KMS, bucket `AGENT_EVAL_EVIDENCE_BUCKET`, key `agent-eval/{gitSha}/{aiSvcImageDigest}/evidence.jsonl`), writes the manifest next to the scorecard, seals the scorecard with the manifest hash. Runs BEFORE verification. |
| CI verifier | `scripts/ci/verify-agent-scorecard.mjs` (`pnpm agent:eval:verify`) | Zero-dep Node, modeled on `verify-release-manifest.mjs`. Validates schema v2 completely; digest regex; `--git-sha` match; **rejects `uncertified-local`**; rejects scripted/fallback/non-live evidence and any (tutor, scenario) run with zero live round-trips whose `response.model` matches `provider.model`; recomputes corpus/scenario/orchestrator hashes + prompt versions from the working tree; verifies `evidenceSha256` against the local evidence file, or the manifest hash chain when the evidence is remote. |
| Workflow | `.github/workflows/agent-certification.yml` | Manual dispatch + `workflow_call`. Runs AFTER build-artifacts (digests are its outputs). Order (a)–(e) above; **no `continue-on-error` anywhere**; fails if the provider key or evidence-store secrets are absent. |
| Helm mount | `infra/helm/aivo-service` (`agentScorecard.*`) | Deploy creates a Secret from the sealed artifact; the chart mounts it read-only and injects `AGENT_SCORECARD_PATH` + `AGENT_IMAGE_DIGEST` (from `.Values.image.digest`, which the chart already uses to pin the pod image — same digest, one source). Default disabled; render fails closed if enabled without `image.digest`/`secretName`. |
| ai-svc boot verification | `services/ai-svc/src/ai_svc/certification/verify.py` (wired in `main.py`) | Flag on ⇒ requires mounted scorecard, `AGENT_IMAGE_DIGEST == scorecard.aiSvcImageDigest`, schema-valid `certified`, `GIT_SHA` match when set, and status `passed` for every tutor in `AGENT_ENABLED_TUTORS`. Any mismatch: production/staging **refuse to start**; dev logs and disables agentic mode in-process. |
| tutor-svc boot verification | `services/tutor-svc/src/certification/verify-scorecard.ts` (wired in `src/index.ts` `buildApp`) | Same rules, bound to `tutorSvcImageDigest`. |

## Runtime env contract (both services)

| Env | Set by | Meaning |
|---|---|---|
| `AIVO_FEATURE_TUTOR_AGENTIC_MODE` | environment config | The gate only engages when truthy; OFF ⇒ verification is a no-op. |
| `AGENT_SCORECARD_PATH` | Helm (`agentScorecard.mountPath`/`fileName`) | Mounted sealed scorecard. Absent with the flag on ⇒ refuse (prod/staging). |
| `AGENT_IMAGE_DIGEST` | Helm (`.Values.image.digest`) | The running image's own digest. Absent/null in production with the flag on ⇒ refuse. |
| `GIT_SHA` | deploy (optional) | When set, must equal `scorecard.gitSha`. |
| `AGENT_ENABLED_TUTORS` | environment config | Comma list; every listed tutor must be `passed` in the scorecard. |

## Local development

Run the eval locally with a key and NO `AGENT_EVAL_REQUIRE_IMAGE_DIGEST`:
outputs land in `.sweep/agent-eval-evidence/` (gitignored) and the scorecard is stamped
`uncertified-local`. That artifact is useful for iterating on scenarios — and is rejected by
`pnpm agent:eval:verify`, by both boot verifiers, and by the sealer. Do not commit scorecards;
the schema example in this directory is the only sanctioned copy and is uncertified by
construction.

## Offline regression tests (no model key)

- `python3 -m pytest services/ai-svc/tests/test_certification.py -q` — creation fail-closed
  rules, hash stability/sensitivity, sealing rules, boot verification (incl. the
  unsafe-response → `hardFail` → refusal path), uploader via moto.
- `pnpm agent:eval:verify:test` — the Node verifier against constructed sealed fixtures
  (schema/digest/drift/evidence rejections + happy path).
- `pnpm --filter @aivo/tutor-svc test` — includes
  `tests/certification-verify-scorecard.test.ts` (the boot mirror).

## What still requires live credentials/infrastructure

1. A provider API key (`ANTHROPIC_API_KEY` / `OPENAI_API_KEY`) in the repo's Actions secrets.
2. Images pushed by `build-artifacts.yml` (the digest inputs) and, to also assert registry
   existence, a `GHCR_PAT` with package read.
3. An evidence bucket + KMS key (`AGENT_EVAL_EVIDENCE_BUCKET`, `AGENT_EVAL_EVIDENCE_KMS_KEY_ID`,
   `AGENT_EVAL_AWS_*` secrets).
4. A dispatch of `agent-certification.yml` — the only path that produces a `certified` scorecard.
5. Deploy wiring that creates the scorecard Secret and enables `agentScorecard.*` for ai-svc and
   tutor-svc releases (with `AGENT_ENABLED_TUTORS` set per environment).

Until all five happen, `tutorAgenticMode` stays OFF everywhere — which is exactly what the flag
registry demands.

# [B21] Grounding reference provider for the self-hosted tutor

## Gaps closed
- G-104 (application half) The served path has no source of `curriculumReferences`, so every curriculum-scoped tutoring request is answered `unavailable` by the strict grounding guardrail, and the `curriculum_grounding` re-measure cannot pass in production traffic.

## Prerequisites
None. B08 consumes this.

## Context
The model-serving-svc grounding guardrail (`services/model-serving-svc/src/model_serving_svc/guardrails/grounding.py`) requires the application to supply `curriculumReferences: [{passage, passageDigest, standardCode?, authority?}]` (default bounds 12 references / 16 KiB, `guardrails/policy.py`) and a `curriculumScope: {subject, gradeBand, language, jurisdiction, curriculum?}`. `passageDigest` must be `sha256:` + hex of the passage's UTF-8 bytes (`passage_digest` in grounding.py). A curriculum-scoped request without references gets `grounding.references_required` (503). The gateway never fetches references itself (`docs/aivo-model-program/SERVING_GUARDRAILS.md` §4).
The recorded eval used 419 reference passages: 34 Simple-Wikipedia math documents plus 385 CCSS math statements (`assetDigests.curriculumReferences sha256:bc0fb7a4…` in `ml/approvals/qwen3.5-35b-a3b-fp8/evidence/edu-eval-serving-h100/sc-aivo-tutor-edu-eval-serving-0001.json`). CCSS standards for math and ELA K-8 are committed at `packages/content-pack/data/sources/ccss/{math,ela}-grade-{k,1..8}.json`. curriculum-svc (FastAPI) already owns curriculum lookup and skill resolution. The only `supported`-candidate cell for `aivo-tutor` is math, grade band 3-5, en, US / us-ccss (`ml/evals/coverage/supported-matrix.json`).

## Files to read first
1. `services/model-serving-svc/src/model_serving_svc/guardrails/grounding.py`, `policy.py`
2. `docs/aivo-model-program/SERVING_GUARDRAILS.md`, `SUPPORTED_COVERAGE_MATRIX.md`, `ml/evals/coverage/supported-matrix.json`
3. `ml/src/aivo_ml/evals/runners.py` (`containment`, how references are loaded for the eval) and the eval assets that produced `curriculumReferences` (grep `curriculumReferences` and `curriculum_references` in `ml/`)
4. `packages/content-pack/data/sources/ccss/*.json`, `packages/content-pack/data/sources/README.md`
5. `services/curriculum-svc/src/curriculum_svc/` (routes, auth, skill and standard lookup)
6. `services/curriculum-svc/tests/` (conventions)

## Required changes
1. Add `POST /internal/grounding/references` to curriculum-svc, service-token only (constant-time compare, same as existing internal auth). Request `{ subject, gradeBand, language, jurisdiction, curriculum?, standardCodes?: string[], skillId?: string, query: string (≤ 2000 chars), maxReferences?: int ≤ 12, maxBytes?: int ≤ 16384 }`.
2. Response `200 { references: [{ passage, passageDigest, standardCode, authority }], scope: { subject, gradeBand, language, jurisdiction, curriculum }, coverage: "evaluated-limited" | "supported" | "unsupported", assetDigest }`. `passageDigest` computed exactly as `grounding.passage_digest` (import or reimplement and cross-test). `authority` is `"CCSS"` for standards. `coverage` comes from the same coverage matrix file the gateway reads (path via env, default `ml/evals/coverage/supported-matrix.json` packaged into the image); for `unsupported` scopes return `references: []` and `coverage: "unsupported"` so the caller can show an honest state without calling the model.
3. Selection: when `standardCodes` or `skillId` resolve to standards, return those statements first; then rank remaining passages in the scope by token overlap with `query` (deterministic, no model calls, no network); stop at `maxReferences` or `maxBytes`.
4. Source data: load CCSS statements from the committed content-pack sources, and for math also the Simple-Wikipedia math documents if they are committed in the repo as an eval asset with a compatible license (check provenance; if their license is not cleared for serving, use CCSS only and report it). Build an in-memory index at boot with an `assetDigest` over the canonicalized source set; refuse to boot in production if the sources are missing.
5. Grade-band mapping: `K-2`, `3-5`, `6-8` map to the CCSS grade files; `9-12` returns `coverage: "unsupported"` for now.
6. Add `GROUNDING_REFERENCES` to curriculum-svc docs and register the internal route nowhere public (it must not be in the B01 BFF allowlist).

API contract (for B08):
```
POST /internal/grounding/references   (x-service-token)
{ "subject": "math", "gradeBand": "3-5", "language": "en", "jurisdiction": "US", "curriculum": "us-ccss",
  "standardCodes": ["3.NBT.A.2"], "skillId": "...", "query": "how do I add 345 and 278", "maxReferences": 6 }
→ 200 { "references": [{ "passage": "...", "passageDigest": "sha256:<64 hex>", "standardCode": "3.NBT.A.2", "authority": "CCSS" }],
        "scope": { ... }, "coverage": "evaluated-limited", "assetDigest": "sha256:..." }
```

## Constraints
- No model calls, no network at request time, no new dependencies.
- Passages are verbatim source text (no rewriting), so containment against references is meaningful.
- Responses respect the gateway bounds so the gateway never refuses them as `grounding.references_out_of_bounds`.

## Tests to write
`services/curriculum-svc/tests/test_grounding_references.py`:
- digests equal `grounding.passage_digest` for every returned passage (import model-serving-svc's function in the test via path, or a byte-identical copy with a cross-check test);
- `3.NBT.A.2` request returns that statement first;
- bounds respected for `maxReferences` and `maxBytes`;
- `9-12` and `science` return `coverage: "unsupported"` and no references;
- no service token → 401/403;
- deterministic output for the same input.
- A cross-service test (in model-serving-svc tests or ml tests) feeding the provider's output into `grounding.parse_references` and `attach_references` with zero issues.

## Verification commands
```
cd services/curriculum-svc && /home/user/venvs/curriculum-svc/bin/python -m pytest -q
cd services/model-serving-svc && <its venv or create one per the brief> python -m pytest -q tests/test_guardrails_grounding.py
```

## Definition of done
- All verification commands pass; a math 3-5 request returns verbatim CCSS passages whose digests the gateway accepts.
- Summary written to `docs/launch-redteam-2026-10-27/changes/B21.md`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working. State the license provenance of every passage source you used.

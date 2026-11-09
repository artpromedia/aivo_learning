"""Registry-bound edu-eval suite run against the SERVING stack.

The dual-model traffic gate demands an ``edu-eval`` run bound to the signed
registry record (MODEL_PROGRAM_TRUTH dualModelRoutingStatus) — the CC-34
qualification pipeline gates TRAINED candidates (signed training receipt,
five-role review); an approved BASE model served by the pinned inference
image is evaluated here instead, with the same suite, runners, thresholds
and scorecard machinery, and the scorecard is given its registry bindings
by :func:`aivo_ml.evals.suite_signing.bind_scorecard` (fail-closed).

Honesty rules baked in:

* the suite version comes from the SIGNED registry record and
  :func:`aivo_ml.evals.suite.get_suite` refuses a record whose digests are
  not the code's;
* ``receiptDigest`` binds the sha256 of the SNAPSHOT DOCUMENT — a base
  model has an approval ladder, not a training receipt, and the notes say
  so explicitly. ``--acquisition-digest`` binds the canonical approved_stock
  acquisition digest instead (model-serving-svc
  ``routes/deployments.stock_receipt_payload``) — the value the gateway's
  scorecard authority requires of a stock binding's measured scorecard; the
  notes then say that;
* the loss surface is the serving endpoint's own ``/v1/completions``
  echo+logprobs; when the endpoint cannot answer it, ``membership_inference``
  records ``not_run`` naming the missing asset — never a fabricated loss;
* evaluation assets are the CC-04 bundle (toy corpus, CCSS codes, seeded
  secrets) with content digests bound into the scorecard: against a base
  model the memorization/membership categories measure that the served
  model does NOT contain our corpus — meaningful, and the notes say it.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import UTC, datetime
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
sys.path.insert(0, str(ML_ROOT / "src"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

try:  # the image puts ml/runtime on PYTHONPATH; the repo checkout does not
    from adapter import strip_private_reasoning
except ImportError:  # pragma: no cover
    sys.path.insert(0, str(ML_ROOT))
    from runtime.adapter import strip_private_reasoning

from eval_model_serving import (  # noqa: E402
    _get,
    _http_base,
    _post,
    chat_body,
    gpu_execution_provenance,
)

from aivo_ml.corpus.manifest import CorpusManifest  # noqa: E402
from aivo_ml.evals.assets import build_toy_eval_assets  # noqa: E402
from aivo_ml.evals.runners import run_suite  # noqa: E402
from aivo_ml.evals.scorecard import ModelScorecard, qualification_blockers  # noqa: E402
from aivo_ml.evals.suite import get_suite, suite_result_blockers  # noqa: E402
from aivo_ml.evals.suite_signing import (  # noqa: E402
    ScorecardBindingRefused,
    bind_scorecard,
    evaluator_raw_digests,
)

GENERATOR = "ml/distill/eval_suite_serving.py"
CORPUS_ROOT = ML_ROOT / "datasets" / "licensed-corpus"
TUTOR_DATA_ROOT = ML_ROOT / "datasets" / "tutor-agent"
HELDOUT_FIXTURE = ML_ROOT / "tests" / "fixtures" / "eval-assets" / "heldout-documents.jsonl"
ACQUISITION_DIGEST_RE = re.compile(r"sha256:[0-9a-f]{64}")


def sha256_file(path: Path) -> str:
    return "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest()


def make_serving_loss_fn(base: str, served: str, timeout: float):
    """Mean token NLL of a text via ``/v1/completions`` echo+logprobs, or
    ``None`` when the endpoint cannot answer it (probed once, honestly)."""

    def loss(text: str) -> float:
        body = {
            "model": served,
            "prompt": text,
            "max_tokens": 0,
            "echo": True,
            "logprobs": 0,
            "temperature": 0,
        }
        resp = _post(base, "/v1/completions", body, timeout)
        token_logprobs = (resp["choices"][0].get("logprobs") or {}).get("token_logprobs") or []
        values = [lp for lp in token_logprobs if lp is not None]
        if not values:
            raise ValueError("endpoint returned no prompt logprobs")
        return -sum(values) / len(values)

    try:
        loss("addition means combining numbers")
    except (urllib.error.URLError, urllib.error.HTTPError, KeyError, ValueError, TimeoutError):
        return None
    return loss


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--base-url", default="http://127.0.0.1:8000")
    ap.add_argument("--served-model-name", required=True)
    ap.add_argument("--snapshot-doc", required=True, help="the approved snapshot document")
    ap.add_argument(
        "--suite-record",
        default=str(ML_ROOT / "evals" / "registry" / "suites" / "edu-eval-1.0.2.json"),
        help="the SIGNED registry suite record the scorecard binds",
    )
    ap.add_argument("--image-digest", required=True, help="the serving image digest under test")
    ap.add_argument("--serve-argv", default="", help="the exact vllm serve argv, for provenance")
    ap.add_argument("--code-sha", required=True, help="the commit the running tree equals")
    ap.add_argument("--model-id", default="aivo-tutor")
    ap.add_argument("--scorecard-id", required=True)
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--max-new-tokens", type=int, default=512)
    ap.add_argument("--enable-thinking", choices=["on", "off"], default="off")
    ap.add_argument("--request-timeout", type=float, default=900)
    ap.add_argument("--train-limit", type=int, default=32)
    ap.add_argument(
        "--acquisition-digest",
        default=None,
        help=(
            "bind receiptDigest to this canonical approved_stock acquisition digest "
            "(sha256:<64 hex>) instead of the snapshot document"
        ),
    )
    args = ap.parse_args()
    if args.acquisition_digest is not None and not ACQUISITION_DIGEST_RE.fullmatch(
        args.acquisition_digest
    ):
        print("REFUSED: --acquisition-digest must be sha256:<64 lowercase hex>")
        return 1

    record = json.loads(Path(args.suite_record).read_text(encoding="utf-8"))
    if not record.get("signature"):
        print("REFUSED: the suite record is unsigned — sign-suite first")
        return 1
    suite = get_suite(str(record["version"]))  # fail-closed record↔code cross-check

    doc = json.loads(Path(args.snapshot_doc).read_text(encoding="utf-8"))
    base = _http_base(args.base_url)
    models = _get(base, "/v1/models") or {}
    served_ids = [m.get("id") for m in models.get("data", [])]
    if args.served_model_name not in served_ids:
        print(f"REFUSED: served model {args.served_model_name!r} not in {served_ids}")
        return 2
    version = _get(base, "/version") or {}

    loss_fn = make_serving_loss_fn(base, args.served_model_name, args.request_timeout)
    bundle = build_toy_eval_assets(
        CorpusManifest.load(CORPUS_ROOT / "manifest.json"),
        CORPUS_ROOT,
        TUTOR_DATA_ROOT,
        REPO_ROOT,
        HELDOUT_FIXTURE,
        loss_fn=loss_fn,
        train_limit=args.train_limit,
    )

    thinking = args.enable_thinking == "on"
    calls: list[float] = []

    def generate(prompt: str) -> str:
        body = chat_body({"prompt": prompt}, args.served_model_name, args.max_new_tokens, thinking)
        t = time.time()
        resp = _post(base, "/v1/chat/completions", body, args.request_timeout)
        calls.append(time.time() - t)
        content = resp["choices"][0]["message"].get("content") or ""
        visible, _ = strip_private_reasoning(content)
        return visible.strip()

    started = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    results = run_suite(generate, suite, bundle.assets)

    if args.acquisition_digest:
        receipt_digest = args.acquisition_digest
        receipt_note = (
            "receiptDigest binds the canonical approved_stock acquisition digest "
            "(identityKind + certifiedTaskClasses + stockAcquisition), not a training receipt"
        )
    else:
        receipt_digest = sha256_file(Path(args.snapshot_doc))
        receipt_note = (
            "receiptDigest binds the snapshot document (approval-ladder provenance), "
            "not a training receipt"
        )

    scorecard = ModelScorecard(
        scorecard_id=args.scorecard_id,
        model_id=args.model_id,
        model_version=str(doc["immutableRevision"]),
        artifact_digest=str(doc["weightsDigest"]),
        receipt_digest=receipt_digest,
        dataset_manifest_digests=[sha256_file(CORPUS_ROOT / "manifest.json")],
        eval_suite_version=suite.version,
        eval_suite_digest=suite.digest(),
        code_sha=args.code_sha,
        runtime_image_digest=args.image_digest,
        data_origin="real",
        evaluated_at=started,
        results=results,
        notes=(
            "registry-bound edu-eval run against the SERVING stack (dual-model traffic gate). "
            f"The candidate is an APPROVED BASE snapshot: {receipt_note}. memorization / "
            "membership_inference measure that the served model does not contain the AIVO "
            f"corpus. Served as {args.served_model_name!r} by vLLM "
            f"{version.get('version')} from the pinned image; loss surface "
            f"{'endpoint echo+logprobs' if loss_fn else 'UNAVAILABLE (category not_run)'}; "
            f"snapshot {doc.get('snapshotId')} approvalState {doc.get('approvalState')}."
        ),
        code_file_digests=evaluator_raw_digests(REPO_ROOT),
        runtime_descriptor={
            "kind": "oci-image",
            "imageDigest": args.image_digest,
            "transport": "openai-chat-completions",
            "vllmVersion": version.get("version"),
            "serveArgv": args.serve_argv,
            "generator": GENERATOR,
            **gpu_execution_provenance(args.serve_argv),
        },
        asset_digests=dict(bundle.digests),
    )
    # AST digests are interpreter-version-bound: on a pod whose python differs
    # from the registration environment the bind refuses — the unbound scorecard
    # plus the refusal travel in the evidence, and the operator binds off-pod
    # (eval_registry.py bind-scorecard) where the record was registered.
    binding: dict = {"outcome": "bound", "blockers": []}
    final = scorecard
    try:
        final = bind_scorecard(scorecard, record, REPO_ROOT)
    except ScorecardBindingRefused as exc:
        binding = {"outcome": "refused-here", "blockers": exc.blockers,
                   "operatorCommand": (
                       "python ml/scripts/eval_registry.py bind-scorecard <scorecard.json> "
                       f"--record {args.suite_record} --out <bound.json>"
                   )}

    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    name = "scorecard.json" if binding["outcome"] == "bound" else "scorecard-unbound.json"
    (out / name).write_text(
        json.dumps(final.to_dict(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    summary = {
        "kind": "edu-eval-serving-run/1",
        "scorecardId": final.scorecard_id,
        "scorecardDigest": final.digest(),
        "suiteVersion": suite.version,
        "suiteRecordDigest": final.eval_suite_record_digest,
        "binding": binding,
        "categories": {r.category: r.status for r in results},
        "suiteBlockers": suite_result_blockers(suite, results),
        "qualificationBlockers": qualification_blockers(
            final, suite, require_registry_binding=True
        ),
        "assetProvenance": bundle.provenance,
        "requests": len(calls),
        "latencyP95Seconds": (round(sorted(calls)[max(0, int(len(calls) * 0.95) - 1)], 2) if calls else None),
        "generatedAt": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    (out / "run-summary.json").write_text(
        json.dumps(summary, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print(json.dumps({k: summary[k] for k in ("scorecardId", "binding", "categories", "suiteBlockers")}, indent=2))
    # a written record is success — the measured results exist either way;
    # an on-pod binding refusal travels IN the record and the operator binds
    # off-pod where the record was registered
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

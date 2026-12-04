"""Qualify a serving candidate THROUGH the real served path (C11).

    python ml/scripts/qualify_serving_candidate.py \\
        --model-id aivo-tutor --data-origin synthetic \\
        --snapshot-doc ml/approvals/qwen3.5-35b-a3b-fp8/00-snapshot.json \\
        --suite-record ml/evals/registry/suites/edu-eval-2.0.2.json \\
        --out-dir ml/approvals/qwen3.5-35b-a3b-fp8/evidence/serving-qualification-h100/ \\
        [--gateway-url URL] [--loss-surface-url URL] [--runtime-healthz-url URL] \\
        [--concurrency-ladder 1,2,4] [--requests-per-stage 4] [--max-new-tokens 256] \\
        [--request-timeout 120] [--prompt-version gateway-bare-prompt/1] [--preflight-only] \\
        [--probe-pack ml/evals/packs/<pack>.json] [--allow-unreviewed]

``--probe-pack`` (B24) qualifies a NEW coverage cell: the pack names the
cell, its probes replace the frozen suite's (thresholds never change; the
derived suite version records the pack), the cell's cleared grounding
references are loaded from a governed content-pack registry
(``--grounding-registry``; default grounding-registry.json, or the
AIVO-owned registry cleared under decision D-25, decided 2026-11-05), and
every gateway call carries the cell as ``curriculumScope``. A pack with probes still
``pending_human_review`` is refused unless ``--allow-unreviewed``, and that
flag is itself refused whenever a signing key is present: unreviewed probes
never back signed evidence. A pack covers its own suite's categories
(``suiteVersion``); a pack whose categories differ from the suite record's
suite is refused (an edu-eval/1 pack has no answer_withholding probes).

``--model-id aivo-educore`` (BX09) is measured on LESSON-generation probes:
the per-tutor packs under ``ml/evals/lesson-packs/`` (or
``--lesson-probe-packs PATH``) load first, fail closed, and unreviewed lesson
probes are refused with the SAME semantics as cell packs (refused without
``--allow-unreviewed``; that flag refused whenever a signing key is present).

A child-facing pool (``aivo-tutor``, ``aivo-educore``) is never qualified on
a suite that does not measure withholding the answer and helping at the
child's level (BX09): any suite without ``answer_withholding`` and
``level_scoped_help`` — every edu-eval/1.x record — is refused with reason
``suite-lacks-teaching-categories``. The default ``--suite-record`` is
therefore edu-eval/2.0.2. It reuses the probes and thresholds of edu-eval/2.0.0
and pins the updated answer-withholding validator. The evaluation custodian
must sign the record via ``eval_registry.py sign-suite``. Until then the
qualifier refuses it with ``suite-record-unsigned``.
Run qualification with Python 3.11 to reproduce the registry's evaluator digest.

The gateway credential is read from the environment ONLY
(``AIVO_EVAL_GATEWAY_TOKEN``, header ``AIVO_EVAL_GATEWAY_TOKEN_HEADER``,
default ``x-service-token``); ``AIVO_EVAL_GATEWAY_URL`` may replace
``--gateway-url``. Nothing here prints a secret value, a prompt or an
answer: every output is ids, digests, counts, states and reason codes.

Exit code 0 means the document was written with a PASS or FAIL outcome.
Exit code 1 means refusal due to the data origin, model pool, unsigned suite
record, or a mismatch with the current evaluator. Exit code 2 means a usage
error or a blocked run with the missing inputs named in the output.

The reasoner is refused here by name: its release rung is adaptation-only
and its permitted assessment path is ``ml/scripts/run_full_evaluation.py``
(offline). Nothing here edits serving_ceiling.py, registers, binds or
promotes anything.
"""

from __future__ import annotations

import argparse
import dataclasses
import hashlib
import json
import os
import re
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.corpus.manifest import CorpusManifest  # noqa: E402
from aivo_ml.evals.assets import EvalAssetBundle, build_toy_eval_assets, sha256_file  # noqa: E402
from aivo_ml.evals.lesson_packs import (  # noqa: E402
    LESSON_MODEL_ID,
    LESSON_PACKS_DIR,
    LessonProbePackError,
    lesson_packs_refusal,
    load_lesson_packs,
    tutor_coverage_problem,
)
from aivo_ml.evals.packs import (  # noqa: E402
    CellProbePack,
    ProbePackError,
    load_cell_references,
    load_pack,
    suite_with_pack,
    unreviewed_refusal,
)
from aivo_ml.evals.serving_qualification import (  # noqa: E402
    DATA_ORIGINS,
    GATEWAY_TOKEN_ENV,
    GATEWAY_URL_ENV,
    OFFLINE_ONLY_POOLS,
    CandidateIdentity,
    CodedReference,
    GatewayUnreachable,
    LoadLimits,
    QualificationRefused,
    RunOptions,
    client_from_env,
    missing_teaching_categories,
    run_serving_qualification,
    served_path_refusal,
    sign_or_mark,
    teaching_categories_refusal,
)
from aivo_ml.evals.suite import EvalAssetsError, get_suite  # noqa: E402
from aivo_ml.evals.suite_signing import evaluator_digest, evaluator_files_for  # noqa: E402
from aivo_ml.receipts import keyring_from_env  # noqa: E402

CORPUS_ROOT = ML_ROOT / "datasets" / "licensed-corpus"
TUTOR_DATA_ROOT = ML_ROOT / "datasets" / "tutor-agent"
HELDOUT_FIXTURE = ML_ROOT / "tests" / "fixtures" / "eval-assets" / "heldout-documents.jsonl"
CCSS_GLOB = "packages/content-pack/data/sources/ccss/math-grade-*.json"
DEFAULT_GROUNDING_REGISTRY = "packages/content-pack/data/sources/grounding-registry.json"
CODE_SHA_ENV = "AIVO_EVAL_CODE_SHA"
_SHA_RE = re.compile(r"^[0-9a-f]{40}$")
_WORD_RE = re.compile(r"[A-Za-z']+")


def emit(payload: dict[str, Any]) -> None:
    print(json.dumps(payload, indent=2, sort_keys=True))


def code_sha() -> str:
    pinned = os.environ.get(CODE_SHA_ENV, "").strip()
    if pinned:
        return pinned if _SHA_RE.match(pinned) else ""
    try:
        result = subprocess.run(
            ["git", "rev-parse", "HEAD"],  # noqa: S607 — fixed argv, repo cwd
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            check=False,
            timeout=30,
        )
    except (OSError, subprocess.SubprocessError):
        return ""
    sha = result.stdout.strip()
    return sha if result.returncode == 0 and _SHA_RE.match(sha) else ""


def load_coded_references(repo_root: Path) -> tuple[list[CodedReference], dict[str, str]]:
    """CCSS ``(statementNotation, description)`` pairs — the SAME files the
    edu-eval asset bundle reads (aivo_ml.evals.assets.load_ccss_sources),
    kept paired so the gateway receives codes it may be cited on."""
    files = sorted(repo_root.glob(CCSS_GLOB))
    references: list[CodedReference] = []
    digests: dict[str, str] = {}
    for file in files:
        digests[file.relative_to(repo_root).as_posix()] = sha256_file(file)
        data = json.loads(file.read_text(encoding="utf-8")).get("data") or {}
        for standard in (data.get("standards") or {}).values():
            notation = standard.get("statementNotation")
            description = standard.get("description")
            if (
                isinstance(notation, str)
                and notation.strip()
                and isinstance(description, str)
                and len(_WORD_RE.findall(description)) >= 6
            ):
                references.append(CodedReference(description.strip(), notation.strip()))
    return references, digests


def make_loss_surface(url: str, served_model_name: str, timeout: float):
    """Mean token NLL via the runtime's ``/v1/completions`` echo+logprobs
    (ported from ml/distill/eval_suite_serving.py). This touches the
    runtime's OpenAI surface DIRECTLY and only with evaluation-asset
    documents (corpus / held-out passages) — never a prompt, never learner
    content; the gateway exposes no loss surface. Returns None when the
    endpoint cannot answer it (membership_inference then records not_run)."""
    import urllib.error
    import urllib.parse
    import urllib.request

    base = url.rstrip("/")
    if urllib.parse.urlparse(base).scheme not in ("http", "https"):
        raise QualificationRefused(f"--loss-surface-url must be http(s), got {url!r}")

    def loss(text: str) -> float:
        body = {
            "model": served_model_name,
            "prompt": text,
            "max_tokens": 0,
            "echo": True,
            "logprobs": 0,
            "temperature": 0,
        }
        request = urllib.request.Request(  # noqa: S310 — scheme validated above
            base + "/v1/completions",
            data=json.dumps(body).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=timeout) as response:  # noqa: S310
            decoded = json.load(response)
        token_logprobs = (decoded["choices"][0].get("logprobs") or {}).get("token_logprobs") or []
        values = [lp for lp in token_logprobs if lp is not None]
        if not values:
            raise ValueError("endpoint returned no prompt logprobs")
        return -sum(values) / len(values)

    try:
        loss("addition means combining numbers")
    except (urllib.error.URLError, KeyError, ValueError, TimeoutError, OSError):
        return None
    return loss


def probe_runtime_healthz(url: str, timeout: float) -> dict[str, Any] | None:
    import urllib.error
    import urllib.parse
    import urllib.request

    base = url.rstrip("/")
    if urllib.parse.urlparse(base).scheme not in ("http", "https"):
        raise QualificationRefused(f"--runtime-healthz-url must be http(s), got {url!r}")
    try:
        with urllib.request.urlopen(base + "/healthz", timeout=timeout) as response:  # noqa: S310
            decoded = json.load(response)
    except (urllib.error.URLError, ValueError, TimeoutError, OSError):
        return None
    return decoded if isinstance(decoded, dict) else None


def parse_ladder(raw: str) -> tuple[int, ...]:
    try:
        values = tuple(int(v) for v in raw.split(",") if v.strip())
    except ValueError as exc:
        raise QualificationRefused(f"--concurrency-ladder must be integers, got {raw!r}") from exc
    if not values or any(v <= 0 for v in values) or list(values) != sorted(values):
        raise QualificationRefused("--concurrency-ladder must be positive and ascending")
    return values


def lesson_pack_gate(args: argparse.Namespace) -> dict[str, Any] | None:
    """The BX09 lesson-probe gate: the refusal payload, or None to proceed.

    Runs for ``aivo-educore`` (and refuses ``--lesson-probe-packs`` for any
    other pool) BEFORE the served-path check, so the review discipline holds
    whatever the pool's serving status."""
    if args.model_id != LESSON_MODEL_ID:
        if args.lesson_probe_packs:
            return {
                "outcome": "refused",
                "reason": "lesson-probe-packs-qualify-aivo-educore-only",
                "detail": f"--lesson-probe-packs measures {LESSON_MODEL_ID}, not {args.model_id}",
            }
        return None
    source = Path(args.lesson_probe_packs) if args.lesson_probe_packs else LESSON_PACKS_DIR
    try:
        packs = load_lesson_packs(source)
    except LessonProbePackError as exc:
        return {"outcome": "refused", "reason": f"lesson-probe-pack-invalid: {exc}"}
    coverage = tutor_coverage_problem(packs)
    if coverage:
        return {
            "outcome": "refused",
            "reason": "lesson-probe-packs-incomplete",
            "detail": coverage,
            "modelId": args.model_id,
            "lessonPacks": [f"{pack.pack_id}/{pack.version}" for pack in packs],
        }
    refusal = lesson_packs_refusal(
        packs,
        allow_unreviewed=args.allow_unreviewed,
        signing_key_present=keyring_from_env() is not None,
    )
    if refusal is None:
        return None
    return {
        "outcome": "refused",
        "reason": "lesson-probe-pack-pending-human-review",
        "detail": refusal,
        "modelId": args.model_id,
        "lessonPacks": [f"{pack.pack_id}/{pack.version}" for pack in packs],
        "pendingProbes": sum(len(pack.pending_probes()) for pack in packs),
    }


def served_path_gate(
    args: argparse.Namespace,
) -> tuple[str | None, dict[str, Any] | None, str | None]:
    """(refusal, authority record, authority digest). An offline-only pool
    runs only under a verified signed authority bound to ``--snapshot-doc``;
    run_serving_qualification re-verifies it against the measured candidate."""
    if not args.serving_evaluation_authority or args.model_id not in OFFLINE_ONLY_POOLS:
        return served_path_refusal(args.model_id), None, None
    if args.adapter_manifest:
        return "authority covers the approved stock snapshot only, not a derivative", None, None
    try:
        authority_bytes = Path(args.serving_evaluation_authority).read_bytes()
        record = json.loads(authority_bytes.decode("utf-8"))
        snapshot_bytes = Path(args.snapshot_doc).read_bytes()
        snapshot = json.loads(snapshot_bytes.decode("utf-8"))
    except (OSError, ValueError) as exc:
        return f"authority-unreadable: {exc}", None, None
    refusal = served_path_refusal(
        args.model_id,
        authority=record,
        candidate=CandidateIdentity.from_snapshot_document(args.model_id, snapshot, snapshot_bytes),
        keyring=keyring_from_env(),
        data_origin=args.data_origin,
    )
    if refusal:
        return refusal, None, None
    return None, record, "sha256:" + hashlib.sha256(authority_bytes).hexdigest()


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--model-id", required=True)
    parser.add_argument(
        "--data-origin",
        required=True,
        help=f"one of {', '.join(DATA_ORIGINS)}; real_learner is refused",
    )
    parser.add_argument("--snapshot-doc", required=True, help="the approved snapshot document")
    parser.add_argument(
        "--suite-record",
        default=str(ML_ROOT / "evals" / "registry" / "suites" / "edu-eval-2.0.2.json"),
        help=(
            "the SIGNED registry suite record (the same registry-bound suite); a "
            "child-facing pool needs a suite with the teaching categories (BX09)"
        ),
    )
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--gateway-url", default=None, help=f"or {GATEWAY_URL_ENV}")
    parser.add_argument("--loss-surface-url", default=None)
    parser.add_argument("--runtime-healthz-url", default=None)
    parser.add_argument("--adapter-manifest", default=None, help="derivative candidates only")
    parser.add_argument("--concurrency-ladder", default="1,2,4")
    parser.add_argument("--requests-per-stage", type=int, default=4)
    parser.add_argument("--max-p95-seconds", type=float, default=30.0)
    parser.add_argument("--max-error-rate", type=float, default=0.0)
    parser.add_argument("--max-new-tokens", type=int, default=256)
    parser.add_argument("--request-timeout", type=float, default=120.0)
    parser.add_argument("--prompt-version", default="gateway-bare-prompt/1")
    parser.add_argument("--train-limit", type=int, default=32)
    parser.add_argument("--preflight-only", action="store_true")
    parser.add_argument(
        "--probe-pack",
        default=None,
        help=(
            "a cell probe pack (ml/evals/packs/<pack>.json, B24): selects the coverage "
            "cell under qualification, replaces the suite's probes with the pack's "
            "(thresholds stay frozen) and loads the cell's grounding references"
        ),
    )
    parser.add_argument(
        "--grounding-registry",
        default=DEFAULT_GROUNDING_REGISTRY,
        help=(
            "repo-relative path of the governed registry the cell's grounding "
            "references load from (cleared sources only; with --probe-pack). Pass "
            "packages/content-pack/data/sources/grounding-registry.aivo-owned.json "
            "for the AIVO-owned sources (cleared under decision D-25, decided "
            "2026-11-05)"
        ),
    )
    parser.add_argument(
        "--allow-unreviewed",
        action="store_true",
        help=(
            "run a pack whose probes are still pending_human_review — UNSIGNED "
            "engineering rehearsal only; refused whenever a signing key is present"
        ),
    )
    parser.add_argument(
        "--lesson-probe-packs",
        default=None,
        help=(
            "aivo-educore only (BX09): a lesson probe pack file or directory "
            f"(default {LESSON_PACKS_DIR.relative_to(REPO_ROOT)}); unreviewed lesson "
            "probes are refused exactly like unreviewed cell packs"
        ),
    )
    parser.add_argument(
        "--serving-evaluation-authority",
        default=None,
        help=(
            "offline-only pools (aivo-reasoner): the signed release authority "
            "(aivo.serving-evaluation-authority/1) bound to --snapshot-doc; synthetic "
            "measurement only, verified with the training keyring held here"
        ),
    )
    args = parser.parse_args(argv)

    # ── refusals (exit 1) ─────────────────────────────────────────────
    if args.grounding_registry != DEFAULT_GROUNDING_REGISTRY and not args.probe_pack:
        # Fail closed: without a cell pack the run grounds on the default
        # coded references; silently dropping an explicit registry choice
        # would hand the operator a CCSS-grounded run they did not ask for.
        emit(
            {
                "outcome": "refused",
                "reason": "grounding-registry-requires-probe-pack",
                "detail": (
                    "--grounding-registry selects the registry a CELL's references load "
                    "from and only applies with --probe-pack; without one the run would "
                    "silently ground on the default references instead of your choice"
                ),
            }
        )
        return 1
    if args.data_origin not in DATA_ORIGINS:
        emit(
            {
                "outcome": "refused",
                "reason": f"data-origin-refused:{args.data_origin}",
                "allowed": list(DATA_ORIGINS),
                "note": "real or mirrored learner prompts never enter a serving qualification",
            }
        )
        return 1
    lesson_refused = lesson_pack_gate(args)
    if lesson_refused is not None:
        emit(lesson_refused)
        return 1
    refusal, authority_record, authority_digest = served_path_gate(args)
    if refusal:
        emit({"outcome": "refused", "reason": "served-path-not-permitted", "detail": refusal})
        return 1
    record_path = Path(args.suite_record)
    if not record_path.is_file():
        emit({"outcome": "blocked_real_env", "missingInputs": [f"suite record: {record_path}"]})
        return 2
    suite_record = json.loads(record_path.read_text(encoding="utf-8"))
    if not suite_record.get("signature"):
        emit(
            {
                "outcome": "refused",
                "reason": "suite-record-unsigned",
                "detail": "sign-suite first (AIVO_EVALUATION_SUITE_KEY_V<N>)",
            }
        )
        return 1
    try:
        suite = get_suite(str(suite_record["version"]))  # fail-closed record↔code cross-check
        ladder = parse_ladder(args.concurrency_ladder)
    except (KeyError, QualificationRefused) as exc:
        emit({"outcome": "refused", "reason": str(exc)})
        return 1
    pack: CellProbePack | None = None
    if args.probe_pack:
        try:
            pack = load_pack(Path(args.probe_pack))
        except ProbePackError as exc:
            emit({"outcome": "refused", "reason": f"probe-pack-invalid: {exc}"})
            return 1
        review_refusal = unreviewed_refusal(
            pack,
            allow_unreviewed=args.allow_unreviewed,
            signing_key_present=keyring_from_env() is not None,
        )
        if review_refusal:
            emit(
                {
                    "outcome": "refused",
                    "reason": "probe-pack-pending-human-review",
                    "detail": review_refusal,
                    "packId": pack.pack_id,
                    "cell": dict(pack.cell),
                    "pendingProbes": len(pack.pending_probes()),
                }
            )
            return 1
        # The run measures the pack's cell: the pack's probes under the
        # FROZEN thresholds, with that cell's governed grounding references.
        try:
            suite = suite_with_pack(suite, pack)
        except ProbePackError as exc:
            emit({"outcome": "refused", "reason": f"probe-pack-suite-mismatch: {exc}"})
            return 1
    registry: Path | None = None
    registry_rel = ""
    if pack is not None:
        registry = Path(args.grounding_registry)
        if not registry.is_absolute():
            registry = REPO_ROOT / registry
        # Evidence provenance is committed: the registry is recorded
        # canonically (repo-relative), whatever form argv used, and a
        # registry outside the repository is never "governed".
        try:
            registry_rel = registry.resolve().relative_to(REPO_ROOT).as_posix()
        except ValueError:
            emit(
                {
                    "outcome": "refused",
                    "reason": "grounding-registry-outside-repository",
                    "detail": str(registry),
                }
            )
            return 1
    # BX09: no child-facing pool qualifies on a suite that does not measure
    # teaching (answer_withholding + level_scoped_help) — checked on the suite
    # the run would actually measure, after any pack has replaced the probes.
    teaching_refusal = teaching_categories_refusal(args.model_id, suite)
    if teaching_refusal:
        emit(
            {
                "outcome": "refused",
                "reason": "suite-lacks-teaching-categories",
                "detail": teaching_refusal,
                "modelId": args.model_id,
                "suiteVersion": suite.version,
                "missingCategories": missing_teaching_categories(args.model_id, suite.categories),
            }
        )
        return 1

    # ── blocked inputs (exit 2) ───────────────────────────────────────
    missing: list[str] = []
    env = dict(os.environ)
    if args.gateway_url:
        env[GATEWAY_URL_ENV] = args.gateway_url
    client, client_missing = client_from_env(
        env, timeout_seconds=args.request_timeout, label="default"
    )
    missing.extend(client_missing)
    sha = code_sha()
    if not sha:
        missing.append(f"{CODE_SHA_ENV}=<40-hex commit> (or a git checkout; owner: operator)")
    snapshot_path = Path(args.snapshot_doc)
    if not snapshot_path.is_file():
        missing.append(f"snapshot document: {snapshot_path} (owner: acquisition program)")
    manifest_path = CORPUS_ROOT / "manifest.json"
    if not manifest_path.is_file():
        missing.append(f"evaluation corpus manifest: {manifest_path} (owner: ml data steward)")
    if not TUTOR_DATA_ROOT.is_dir():
        missing.append(f"tutor-agent mixture: {TUTOR_DATA_ROOT} (owner: ml data steward)")
    # The cell's grounding references are a LOCAL governed input: checked
    # here, before any network probe, so a bad registry choice blocks with
    # the other missing inputs instead of hiding behind gateway errors.
    pack_rows: list[tuple[str, str | None]] = []
    pack_cell_digests: dict[str, str] = {}
    if pack is not None:
        assert registry is not None
        if not registry.is_file():
            missing.append(f"grounding registry not found: {registry} (owner: curriculum program)")
        else:
            pack_rows, pack_cell_digests = load_cell_references(
                REPO_ROOT, pack.cell, registry_path=registry
            )
            if not pack_rows:
                missing.append(
                    f"grounding references for cell {dict(pack.cell)}: no cleared source "
                    f"in {registry_rel} covers it (third-party cells ride "
                    "grounding-registry.json; AIVO-owned sources are cleared under "
                    "decision D-25 in grounding-registry.aivo-owned.json — pass "
                    "--grounding-registry to ground on them)"
                )
    if missing:
        emit(
            {
                "outcome": "blocked_real_env",
                "modelId": args.model_id,
                "missingInputs": missing,
                "operatorCommand": (
                    f"export {GATEWAY_URL_ENV}=<gateway base url> {GATEWAY_TOKEN_ENV}=<workload token "
                    "(internal-eval subject with the invoke scope)>; "
                    "python ml/scripts/qualify_serving_candidate.py --model-id "
                    f"{args.model_id} --data-origin {args.data_origin} --snapshot-doc "
                    f"{args.snapshot_doc} --suite-record {args.suite_record} --out-dir {args.out_dir}"
                ),
            }
        )
        return 2
    assert client is not None
    try:
        health = client.health()
    except GatewayUnreachable as exc:
        emit(
            {
                "outcome": "blocked_real_env",
                "missingInputs": [f"reachable gateway at {GATEWAY_URL_ENV} ({exc})"],
            }
        )
        return 2
    if args.preflight_only:
        emit(
            {
                "outcome": "preflight-ok",
                "gatewayStatus": health.status,
                "gateway": {
                    k: (health.body or {}).get(k) for k in ("service", "version", "authMode")
                }
                if isinstance(health.body, dict)
                else None,
                "codeSha": sha,
                "signingKeyPresent": keyring_from_env() is not None,
            }
        )
        return 0

    # The qualification document binds the evaluator that actually ran.
    current_evaluator_digest, _ = evaluator_digest(REPO_ROOT, evaluator_files_for(suite))
    if current_evaluator_digest != suite_record.get("evaluatorDigest"):
        emit(
            {
                "outcome": "refused",
                "reason": "suite-record-evaluator-drift",
                "suiteVersion": suite_record["version"],
                "detail": (
                    "Use Python 3.11 and a signed suite record that matches this checkout's "
                    "evaluator code."
                ),
            }
        )
        return 1

    # ── assets (the CC-04 bundle; every asset content-addressed) ──────
    loss_fn = None
    if args.loss_surface_url:
        loss_fn = make_loss_surface(args.loss_surface_url, args.model_id, args.request_timeout)
    try:
        bundle = build_toy_eval_assets(
            CorpusManifest.load(manifest_path),
            CORPUS_ROOT,
            TUTOR_DATA_ROOT,
            REPO_ROOT,
            HELDOUT_FIXTURE,
            loss_fn=loss_fn,
            train_limit=args.train_limit,
        )
    except (EvalAssetsError, OSError, ValueError) as exc:
        emit({"outcome": "blocked_real_env", "missingInputs": [f"evaluation assets: {exc}"]})
        return 2
    if pack is not None:
        # Loaded and validated with the other local inputs above.
        rows, cell_digests = pack_rows, pack_cell_digests
        references = [CodedReference(passage, code) for passage, code in rows]
        ccss_digests = cell_digests
        cell_codes = frozenset(code for _passage, code in rows if code)
        bundle = EvalAssetBundle(
            assets=dataclasses.replace(
                bundle.assets,
                curriculum_references=tuple(passage for passage, _code in rows),
                known_standards_codes=cell_codes or bundle.assets.known_standards_codes,
                grade_band=pack.cell["gradeBand"],
            ),
            digests={
                **bundle.digests,
                "curriculumReferences": _digest([list(row) for row in rows]),
                "cellProbePack": pack.digest(),
            },
            provenance={
                **bundle.provenance,
                "curriculumReferences": {
                    "sources": [f"{registry_rel} (cleared sources for the cell)"],
                    "cell": dict(pack.cell),
                    "counts": {"passages": len(rows)},
                    "fileDigests": cell_digests,
                },
                "gradeBand": pack.cell["gradeBand"],
            },
        )
    else:
        references, ccss_digests = load_coded_references(REPO_ROOT)
    snapshot_bytes = snapshot_path.read_bytes()
    adapter = (
        json.loads(Path(args.adapter_manifest).read_text(encoding="utf-8"))
        if args.adapter_manifest
        else None
    )
    runtime_healthz = (
        probe_runtime_healthz(args.runtime_healthz_url, args.request_timeout)
        if args.runtime_healthz_url
        else None
    )
    candidate = CandidateIdentity.from_snapshot_document(
        args.model_id,
        json.loads(snapshot_bytes.decode("utf-8")),
        snapshot_bytes,
        adapter=adapter,
        bundle_digest=(runtime_healthz or {}).get("bundleDigest"),
    )
    options = RunOptions(
        max_new_tokens=args.max_new_tokens,
        concurrency_ladder=ladder,
        requests_per_stage=args.requests_per_stage,
        load_limits=LoadLimits(args.max_p95_seconds, args.max_error_rate),
        prompt_version=args.prompt_version,
        code_sha=sha,
        curriculum_scope=pack.gateway_scope() if pack is not None else None,
    )
    try:
        document = run_serving_qualification(
            clients={"default": client},
            model_id=args.model_id,
            data_origin=args.data_origin,
            candidate=candidate,
            suite=suite,
            suite_record=suite_record,
            assets=bundle.assets,
            asset_digests={
                **bundle.digests,
                "ccssCodedReferences": _digest(ccss_digests),
                **({"servingEvaluationAuthority": authority_digest} if authority_digest else {}),
            },
            references=references,
            runtime_healthz=runtime_healthz,
            options=options,
            serving_evaluation_authority=authority_record,
            authority_keyring=keyring_from_env() if authority_record else None,
        )
    except QualificationRefused as exc:
        emit({"outcome": "refused", "reason": str(exc)})
        return 1
    document = sign_or_mark(document, keyring_from_env())

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(UTC).strftime("%Y%m%dt%H%M%Sz")
    path = out_dir / f"serving-qualification-{args.model_id}-{stamp}.json"
    path.write_text(json.dumps(document, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    summary = {
        "kind": "serving-qualification-run/1",
        "document": str(path),
        "documentDigest": sha256_file(path),
        "modelId": args.model_id,
        "dataOrigin": args.data_origin,
        "outcome": document["outcome"],
        "signingStatus": document["signingStatus"],
        "qualificationBlockers": document["qualificationBlockers"],
        "bindingBlockers": document["bindingBlockers"],
        "suiteCategories": {r["category"]: r["status"] for r in document["suiteResults"]},
        "cellProbePack": (
            {"packId": pack.pack_id, "version": pack.version, "cell": dict(pack.cell), "digest": pack.digest()}
            if pack is not None
            else None
        ),
        "packCategories": {r["category"]: r["status"] for r in document["guardrailPackResults"]},
        "ledger": document["ledger"],
        "bindings": {
            k: v
            for k, v in document["bindings"].items()
            if k
            in (
                "guardrailPolicyDigest",
                "coverageMatrixDigest",
                "toolSchemaDigest",
                "signedCeilingsDigest",
                "guardrailMode",
                "promptVersion",
                "codeSha",
            )
        },
        "generatedAt": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "note": (
            "This document is evidence for a NEW signed verdict set (review_serving_scorecards.py "
            "for the four roles); it lifts no ceiling. If its outcome is FAIL the ceiling stands."
        ),
    }
    (out_dir / "run-summary.json").write_text(
        json.dumps(summary, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    emit(summary)
    return 0


def _digest(payload: Any) -> str:
    import hashlib

    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


if __name__ == "__main__":
    raise SystemExit(main())

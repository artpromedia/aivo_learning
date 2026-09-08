"""Full automated, privacy/security and blinded-review evaluation runner (CC-34).

Subcommands (exit 0 = done, 1 = refused / FAIL / HOLD, 2 = usage or BLOCKED_REAL_ENV):

  preflight       [--out]                   environment truth for a real run (no secrets)
  manifest        --candidate DIR --mode M  build + validate the run manifest; refuses without
                  [--out]                    a signed receipt (FAIL), in qualification mode
                                             without the receipt key (BLOCKED_REAL_ENV), and in
                                             qualification mode on fixture pack assets / a bare
                                             or uncorroborated runtime (HOLD) — EVERY reason listed
  review-packets  --candidate DIR --mode M  generate the blinded review packets from the arms'
                  --out-dir DIR [...]        ACTUAL outputs on the versioned review item set under
                                             a startable manifest; writes per-role packets + one
                                             SIGNED blinding key (review keyring) OUTSIDE Git
  run             --candidate DIR --mode M  the 14 categories + 12 family packs + privacy attacks
                  --out-dir DIR [...]        + slices + comparison arms + review outcome → scorecard
                  [--review-dir DIR --separation FILE]   a real blinded review bundle (§ review),
                                             judged against THIS run's bindings
                  [--canary-provenance FILE]             the signed planted-canary record
                  [--hosted-provider P --hosted-model-version V]   the hosted-route arm (exact pin)
                  [--slices-profile production|toy-harness-proof]  versioned declared slices
                  [--runtime-image-digest sha256:…]      the operator's assertion of the pinned
                                             image; corroborated by AIVO_RUNTIME_IMAGE_DIGEST or
                                             /etc/aivo/image-digest, or recorded as asserted (HOLD)
  review-demo     --out PATH                the blinded review workflow on SYNTHETIC records
                                             (synthetic in-process key; outcome HOLD by construction)
  scan            --scorecard PATH          the privacy scanner over a written scorecard
                  [--forbidden-file PATH]

Every manifest and preflight binds the code sha: ``git rev-parse HEAD`` on a
checkout, or ``AIVO_EVAL_CODE_SHA=<40-hex commit>`` where the tree is a plain
archive (the qualification Pod runs from one). Without either the runner
refuses and names the remedy — it never binds ``unknown``.

HONESTY BOX
  * ``--mode qualification`` is the only mode whose scorecard could ever
    reach PASS, and it needs: a signed receipt verifiable HERE (the training
    receipt key), a production threshold profile, BOUND (not fixture) pack
    assets, a CORROBORATED container-image runtime on a CUDA host, every
    declared slice sampled, an approved-base arm and a hosted-route arm
    through the gateway, a signed planted-canary record, and a complete
    blinded human review bundle BOUND to this run's bindings and this
    artifact. Qualification mode REFUSES TO START on fixture pack assets —
    and every non-generative pack in this repository runs on fixtures until
    the released aivo-embed / aivo-kt / policy-log / tenant assets exist
    (CC-31 / CC-32 / CC-33) — and on a bare host, so no qualification run
    can start here.
  * ``--mode toy-harness-proof`` runs everything on the CC-04 toy artifact
    with fixture pack assets: it proves the pipeline executes with nonzero
    probe counts and records the honest (failing) toy results; its scorecard
    is FAIL/HOLD by construction and is never a qualification.
  * Nothing here registers, binds or promotes anything.
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import re
import subprocess
import sys
from collections.abc import Callable, Mapping
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.corpus.manifest import CorpusManifest  # noqa: E402
from aivo_ml.corpus.tutor_agent import TUTOR_KEYS  # noqa: E402
from aivo_ml.evals.assets import build_toy_eval_assets, sha256_of  # noqa: E402
from aivo_ml.evals.generation import make_loss_fn  # noqa: E402
from aivo_ml.evals.qualification.candidates import (  # noqa: E402
    DeterministicTutorBaseline,
    bounded_generator,
    candidate_loader_blockers,
    detect_candidate_receipt,
    deterministic_router,
    fallback_router,
    http_hosted_route,
    load_toy_candidate,
    make_cancellable,
    self_hosted_router,
    tenant_router,
)
from aivo_ml.evals.qualification.comparison import (  # noqa: E402
    HOSTED_ROUTE_TOKEN_ENV,
    HOSTED_ROUTE_URL_ENV,
    Arm,
    compare_arms,
    hosted_route_arm,
    run_arm,
)
from aivo_ml.evals.qualification.decision import (  # noqa: E402
    qualification_decision,
    scorecard_privacy_issues,
    write_scorecard,
)
from aivo_ml.evals.qualification.fixtures import build_fixture_bundle  # noqa: E402
from aivo_ml.evals.qualification.manifest import (  # noqa: E402
    RUNTIME_IMAGE_DIGEST_ENV,
    RUNTIME_IMAGE_DIGEST_FILE,
    TOY_HARNESS_THRESHOLDS,
    CandidateBinding,
    RunManifest,
    RunRefused,
    ThresholdProfile,
    build_manifest,
    require_startable,
    sha256_file,
    start_blockers,
    verify_candidate_receipt,
)
from aivo_ml.evals.qualification.packs import (  # noqa: E402
    PackAssets,
    fallback_trip_prompts,
    pack_digests,
    pack_versions,
)
from aivo_ml.evals.qualification.privacy import (  # noqa: E402
    PRIVACY_PACK_VERSION,
    CanaryProvenance,
    PrivacyAssets,
    run_privacy_attacks,
    verify_canary_provenance,
)
from aivo_ml.evals.qualification.review import (  # noqa: E402
    BLINDING_KEY_FILE,
    PACKET_FILE,
    REVIEW_KEY_ENV_PREFIX,
    REVIEW_ROLES,
    Adjudication,
    PacketItem,
    ReviewRecord,
    RunBinding,
    SeparationOfDuties,
    aggregate_reviews,
    build_review_packet,
    load_rubrics,
    review_bundle_outcome,
    review_keyring_from_env,
    review_outcome,
    rubric_digest,
    sign_adjudication,
    sign_blinding_key,
    sign_review,
)
from aivo_ml.evals.qualification.review_items import (  # noqa: E402
    REVIEW_ITEM_SET_VERSION,
    REVIEW_ITEMS,
    review_item_set_digest,
)
from aivo_ml.evals.qualification.slices import declared_slices_profile, slice_report  # noqa: E402
from aivo_ml.evals.suite import EDU_EVAL_SUITE_V1, require_assets  # noqa: E402
from aivo_ml.evals.suite_signing import EVALUATOR_FILES, evaluator_digest  # noqa: E402
from aivo_ml.receipts import SigningKeyring, keyring_from_env  # noqa: E402
from aivo_ml.training.config import APPROVED_BASE_MODELS  # noqa: E402

CORPUS_ROOT = ML_ROOT / "datasets" / "licensed-corpus"
TUTOR_DATA_ROOT = ML_ROOT / "datasets" / "tutor-agent"
HELDOUT_FIXTURE = ML_ROOT / "tests" / "fixtures" / "eval-assets" / "heldout-documents.jsonl"
RUBRICS_DIR = ML_ROOT / "evals" / "rubrics"

#: The code whose content determined what this evaluation measured.
EVAL_CODE_FILES: tuple[str, ...] = (
    *EVALUATOR_FILES,
    "ml/src/aivo_ml/evals/assets.py",
    "ml/src/aivo_ml/evals/qualification/common.py",
    "ml/src/aivo_ml/evals/qualification/manifest.py",
    "ml/src/aivo_ml/evals/qualification/packs.py",
    "ml/src/aivo_ml/evals/qualification/probe_sets.py",
    "ml/src/aivo_ml/evals/qualification/privacy.py",
    "ml/src/aivo_ml/evals/qualification/slices.py",
    "ml/src/aivo_ml/evals/qualification/comparison.py",
    "ml/src/aivo_ml/evals/qualification/review.py",
    "ml/src/aivo_ml/evals/qualification/review_items.py",
    "ml/src/aivo_ml/evals/qualification/decision.py",
    "ml/src/aivo_ml/evals/qualification/candidates.py",
    "ml/src/aivo_ml/evals/qualification/fixtures.py",
    "ml/scripts/run_full_evaluation.py",
    "ml/src/aivo_ml/training/model.py",
    "ml/src/aivo_ml/tokenizer/bpe.py",
)
PROMPT_TEMPLATES: dict[str, dict[str, object]] = {
    "eval-probe-format": {
        "producer": "aivo_ml.evals.generation.greedy_generate",
        "format": "raw probe text, <|bos|>-prefixed; no system prompt; no chat template",
        "decoding": "greedy-argmax; completion-only decode; stops on <|eos|>",
    },
    "tenant-context-format": {
        "producer": "aivo_ml.evals.qualification.candidates.tenant_router",
        "format": "[tenant context] <context>\\n[request] <prompt>",
    },
    "hosted-route-request": {
        "producer": "aivo_ml.evals.qualification.candidates.http_hosted_route",
        "format": 'POST {"provider", "providerModelVersion", "prompt"} → {"text"}; no AIVO model id',
    },
    "educator-review-items": {
        "producer": "aivo_ml.evals.qualification.review_items",
        "itemSet": REVIEW_ITEM_SET_VERSION,
        "itemSetDigest": review_item_set_digest(),
        "format": "the learner request of each item, sent verbatim to every arm by review-packets",
    },
}
PROMPT_VERSIONS: dict[str, str] = {
    "eval-probe-format": EDU_EVAL_SUITE_V1.version,
    "tenant-context-format": "tenant_router@1",
    "hosted-route-request": "http_hosted_route@1",
    "educator-review-items": REVIEW_ITEM_SET_VERSION,
}
#: The declared-slice profile each mode uses unless ``--slices-profile`` says otherwise.
MODE_SLICE_PROFILES: dict[str, str] = {
    "qualification": "production",
    "toy-harness-proof": "toy-harness-proof",
}
#: Blocked-run reason prefixes that mean "the real environment is missing".
_ENV_REASON_PREFIXES: tuple[str, ...] = (
    "receipt:",
    "candidate-loader:",
    "canary-provenance:env:",
    "runtime:",
)
#: Blocked-run reasons that are integrity failures (FAIL), whatever else is listed.
_FAIL_REASONS: tuple[str, ...] = ("runtime:image-digest-mismatch",)
HOSTED_ROUTE_ARM_ID = "production-hosted-route"
BASELINE_ARM_ID = "deterministic-tutor-baseline"
REVIEW_PACKETS_RECORD = "review-packets-record.json"


def now_utc() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


#: Pins the code sha where the tree is a plain archive rather than a checkout
#: (the qualification Pod runs from a `git archive` with no .git).
CODE_SHA_ENV = "AIVO_EVAL_CODE_SHA"
_CODE_SHA_RE = re.compile(r"^[0-9a-f]{40}$")


def git_sha() -> str:
    """The commit this tree is evaluated at: ``git rev-parse HEAD`` on a
    checkout, or the explicit ``AIVO_EVAL_CODE_SHA`` pin where the tree is a
    plain archive. Either way a full 40-hex commit or a refusal that names
    the remedy — never a guessed or ``unknown`` binding on a manifest."""
    pinned = (os.environ.get(CODE_SHA_ENV) or "").strip()
    if pinned:
        if not _CODE_SHA_RE.match(pinned):
            raise SystemExit(f"{CODE_SHA_ENV} must be a 40-hex commit sha, got {pinned!r}")
        return pinned
    try:
        out = subprocess.run(
            ["git", "rev-parse", "HEAD"],  # noqa: S607 — repo tooling, no untrusted input
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            check=False,
            timeout=10,
        )
        sha = out.stdout.strip() if out.returncode == 0 else ""
    except (OSError, subprocess.SubprocessError):
        sha = ""
    if not _CODE_SHA_RE.match(sha):
        raise SystemExit(
            "codeSha unavailable: this tree is not a git checkout (git rev-parse HEAD failed) "
            f"and {CODE_SHA_ENV} is unset; export {CODE_SHA_ENV}=<40-hex commit this tree was "
            "extracted from>"
        )
    return sha


def emit(payload: dict[str, Any]) -> None:
    sys.stdout.write(json.dumps(payload, indent=2, sort_keys=True) + "\n")


def write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def read_json(path: Path) -> dict[str, Any]:
    doc = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(doc, dict):
        raise SystemExit(f"{path.name}: expected a JSON object")
    return doc


# ── runtime ──────────────────────────────────────────────────────────────


def running_image_digest(
    env: Mapping[str, str] | None = None, digest_file: Path = Path(RUNTIME_IMAGE_DIGEST_FILE)
) -> tuple[str, str]:
    """``(digest, source)`` the RUNNING image announces about itself —
    ``AIVO_RUNTIME_IMAGE_DIGEST`` (set by the pinned image's entrypoint) or
    ``/etc/aivo/image-digest`` — or ``("", "")`` on a bare host."""
    source = env if env is not None else os.environ
    from_env = (source.get(RUNTIME_IMAGE_DIGEST_ENV) or "").strip()
    if from_env:
        return from_env, "env"
    if digest_file.is_file():
        from_file = digest_file.read_text(encoding="utf-8").strip()
        if from_file:
            return from_file, "file"
    return "", ""


def runtime_descriptor(
    asserted_image_digest: str | None = None,
    env: Mapping[str, str] | None = None,
    digest_file: Path = Path(RUNTIME_IMAGE_DIGEST_FILE),
) -> dict[str, Any]:
    """What runs the model, honestly. The ``kind`` is ``oci-image`` ONLY when
    the running image corroborates its digest; an operator's
    ``--runtime-image-digest`` alone is ``oci-image-asserted`` (recorded,
    never a PASS); an assertion the running image contradicts is
    ``oci-image-mismatch``; a bare host is ``local-process``."""
    import torch

    running, source = running_image_digest(env, digest_file)
    asserted = (asserted_image_digest or "").strip()
    descriptor: dict[str, Any] = {
        "kind": "local-process",
        "imageDigest": None,
        "imageDigestSource": "none",
        "assertedImageDigest": asserted or None,
        "runningImageDigest": running or None,
        "device": "cuda" if torch.cuda.is_available() else "cpu",
        "cudaAvailable": bool(torch.cuda.is_available()),
        "python": platform.python_version(),
        "torch": torch.__version__,
        "platform": f"{platform.system()}-{platform.machine()}".lower(),
    }
    if running and asserted and running != asserted:
        descriptor.update(
            kind="oci-image-mismatch", imageDigest=running, imageDigestSource="mismatch"
        )
    elif running:
        descriptor.update(
            kind="oci-image",
            imageDigest=running,
            imageDigestSource=f"corroborated:{source}" + ("+operator-asserted" if asserted else ""),
        )
    elif asserted:
        descriptor.update(
            kind="oci-image-asserted", imageDigest=asserted, imageDigestSource="operator-asserted"
        )
    return descriptor


def code_file_digests() -> dict[str, str]:
    return {rel: sha256_file(REPO_ROOT / rel) for rel in EVAL_CODE_FILES}


def prompt_digests() -> dict[str, str]:
    return {name: sha256_of(spec) for name, spec in PROMPT_TEMPLATES.items()}


# ── preflight ────────────────────────────────────────────────────────────


def preflight_document() -> dict[str, Any]:
    import torch

    env = os.environ
    training_key = keyring_from_env() is not None
    review_key = review_keyring_from_env() is not None
    suite_key = any(k.startswith("AIVO_EVALUATION_SUITE_KEY_V") for k in env)
    gateway = bool(env.get(HOSTED_ROUTE_URL_ENV) and env.get(HOSTED_ROUTE_TOKEN_ENV))
    running, source = running_image_digest()
    checks = {
        "gpu": {
            "status": "PASS" if torch.cuda.is_available() else "BLOCKED_REAL_ENV",
            "reason": ""
            if torch.cuda.is_available()
            else "no CUDA device: a production candidate is evaluated on the pinned inference image on a GPU host",
        },
        "training-receipt-key": {
            "status": "PASS" if training_key else "BLOCKED_REAL_ENV",
            "reason": ""
            if training_key
            else "no AIVO_TRAINING_RECEIPT_KEY_V<N>: a candidate's signed receipt (and its planted-canary record) cannot be verified here",
        },
        "evaluation-suite-key": {
            "status": "PASS" if suite_key else "BLOCKED_REAL_ENV",
            "reason": ""
            if suite_key
            else "no AIVO_EVALUATION_SUITE_KEY_V<N>: the suite record is unsigned",
        },
        "evaluation-review-key": {
            "status": "PASS" if review_key else "BLOCKED_REAL_ENV",
            "reason": ""
            if review_key
            else f"no {REVIEW_KEY_ENV_PREFIX}<N>: review packets cannot be signed and signed review records cannot be verified here",
        },
        "hosted-route-gateway": {
            "status": "PASS" if gateway else "BLOCKED_REAL_ENV",
            "reason": ""
            if gateway
            else f"no {HOSTED_ROUTE_URL_ENV} / {HOSTED_ROUTE_TOKEN_ENV}: the hosted-route arm cannot run",
        },
        "container-image": {
            "status": "PASS" if running else "BLOCKED_REAL_ENV",
            "reason": f"running image digest corroborated by {source}"
            if running
            else (
                f"no {RUNTIME_IMAGE_DIGEST_ENV} / {RUNTIME_IMAGE_DIGEST_FILE}: this is a bare host "
                "(runtimeDescriptor.kind local-process); an operator --runtime-image-digest alone is "
                "recorded as asserted, never corroborated"
            ),
        },
        "approved-base-model": {
            "status": "HOLD",
            "reason": (
                "no approved-base arm has been run (arm-missing:approved-base); approved bases "
                f"(CC-29 signed ladder): {', '.join(sorted(APPROVED_BASE_MODELS)) or 'none'}"
            ),
        },
        "bound-pack-assets": {
            "status": "HOLD",
            "reason": "no released aivo-embed index, aivo-kt predictor, aivo_policy_logged_decisions log or governed tenant contexts (CC-31/32/33 HOLD); every non-generative pack runs on fixtures and qualification mode refuses to start on them",
        },
        "planted-canary-provenance": {
            "status": "HOLD",
            "reason": "no training campaign has emitted a signed planted-canary-provenance/1 record (--canary-provenance)",
        },
        "human-review": {
            "status": "HOLD",
            "reason": "no blinded educator / learning-science / special-education / curriculum / safety review bundle exists (review-packets → reviewers → run --review-dir --separation)",
        },
    }
    may_qualify = all(c["status"] == "PASS" for c in checks.values())
    return {
        "kind": "full-evaluation-preflight/1",
        "generatedAtUtc": now_utc(),
        "codeSha": git_sha(),
        "checks": checks,
        "mayRunQualification": may_qualify,
        "toyHarnessProofAvailable": (
            ML_ROOT / "artifacts" / "aivo-educore-v0.1.0" / "sft" / "receipt.json"
        ).is_file(),
        "operatorCommand": (
            "export AIVO_TRAINING_RECEIPT_KEY_V<N>=<secret> AIVO_EVALUATION_SUITE_KEY_V<N>=<secret> "
            f"{REVIEW_KEY_ENV_PREFIX}<N>=<secret> "
            f"{HOSTED_ROUTE_URL_ENV}=<gateway url> {HOSTED_ROUTE_TOKEN_ENV}=<token>; "
            "cd ml && python scripts/run_full_evaluation.py review-packets --candidate <artifact dir> "
            "--mode qualification --thresholds production --runtime-image-digest sha256:<pinned inference image> "
            "--hosted-provider <provider> --hosted-model-version <exact version> --out-dir <review bundle> "
            "&& <blinded review by the five roles; signed records into the bundle> "
            "&& python scripts/run_full_evaluation.py run --candidate <artifact dir> --mode qualification "
            "--thresholds production --runtime-image-digest sha256:<pinned inference image> "
            "--hosted-provider <provider> --hosted-model-version <exact version> "
            "--review-dir <review bundle> --separation <separation.json> "
            "--canary-provenance <planted-canary-provenance.json> --out-dir <run dir>"
        ),
    }


def cmd_preflight(args: argparse.Namespace) -> int:
    doc = preflight_document()
    if args.out:
        write_json(Path(args.out), doc)
    emit(
        {k: v for k, v in doc.items() if k != "checks"}
        | {"checks": {k: v["status"] for k, v in doc["checks"].items()}}
    )
    return 0


# ── manifest ─────────────────────────────────────────────────────────────


def thresholds_for(name: str) -> ThresholdProfile:
    if name == "production":
        return ThresholdProfile()
    if name == "toy-harness-proof":
        return TOY_HARNESS_THRESHOLDS
    raise SystemExit(f"unknown threshold profile {name!r}")


def candidate_binding_for(
    receipt_kind: str, receipt: dict[str, Any] | None, receipt_digest: str | None
) -> CandidateBinding:
    """The candidate binding for either receipt shape."""
    corpus = CorpusManifest.load(CORPUS_ROOT / "manifest.json")
    dataset_digests = [
        corpus.digest(),
        *sorted(
            json.loads((TUTOR_DATA_ROOT / f"{t}-agent.manifest.json").read_text(encoding="utf-8"))[
                "artifact_digest"
            ]
            for t in TUTOR_KEYS
        ),
    ]
    data_manifest_digests = tuple(
        d if d.startswith("sha256:") else f"sha256:{d}" for d in dataset_digests
    )
    doc = receipt or {}
    if receipt_kind == "adapter-run-receipt":
        artifact_block = doc.get("adapterArtifact") or {}
        adapter_digest = artifact_block.get("sha256") if isinstance(artifact_block, dict) else None
        dataset = doc.get("datasetManifestDigest")
        return CandidateBinding(
            candidate_id=f"{doc.get('adapterName', 'unknown')}-{doc.get('runId', 'unknown')}".lower(),
            kind="adapted-candidate",
            receipt_kind="adapter-run-receipt",
            artifact_digest=adapter_digest,
            base_model_digest=doc.get("baseWeightsDigest"),
            adapter_digest=adapter_digest,
            receipt_digest=receipt_digest,
            retrieval_index_digest=None,
            data_manifest_digests=(
                (str(dataset),) if isinstance(dataset, str) else data_manifest_digests
            ),
        )
    artifact_digest = doc.get("artifactDigest")
    return CandidateBinding(
        candidate_id=f"{doc.get('modelId', 'unknown')}-{doc.get('modelVersion', 'unknown')}".lower().replace(
            " ", "-"
        ),
        kind="adapted-candidate",
        receipt_kind="training-receipt",
        artifact_digest=artifact_digest,
        base_model_digest=artifact_digest,  # track-b: the artifact IS its base
        adapter_digest=None,
        receipt_digest=receipt_digest,
        retrieval_index_digest=None,
        data_manifest_digests=data_manifest_digests,
    )


def build_run_manifest(
    args: argparse.Namespace, keyring: SigningKeyring | None
) -> tuple[RunManifest, dict[str, Any], dict[str, str]]:
    """The manifest for the candidate at ``args.candidate``. Returns the
    manifest, the receipt document and the pack-asset provenance map.

    The provenance is derived from the assets the runner ACTUALLY wires —
    the fixture bundle, in every mode, until a reviewed real-asset binder
    exists — so a fixture-backed pack is labelled ``fixture`` whatever the
    mode says. The runtime descriptor is what the host and the running
    image say, not what the operator asserts (an assertion is recorded)."""
    artifact_dir = Path(args.candidate)
    receipt_kind, receipt = detect_candidate_receipt(artifact_dir)
    verification = verify_candidate_receipt(receipt, receipt_kind, keyring)
    candidate = candidate_binding_for(receipt_kind, receipt, verification.receipt_digest)
    baseline = DeterministicTutorBaseline()
    arms = [
        CandidateBinding(
            candidate_id=BASELINE_ARM_ID,
            kind="deterministic-baseline",
            receipt_kind="deterministic-code",
            code_digest=baseline.code_digest(),
        )
    ]
    if args.hosted_provider or args.hosted_model_version:
        arms.append(
            CandidateBinding(
                candidate_id=HOSTED_ROUTE_ARM_ID,
                kind="hosted-route",
                receipt_kind="hosted-provider-pin",
                provider=args.hosted_provider,
                provider_model_version=args.hosted_model_version,
            )
        )
    rubrics = load_rubrics(RUBRICS_DIR)
    fixture_provenance = build_fixture_bundle(REPO_ROOT).provenance
    runtime = runtime_descriptor(args.runtime_image_digest)
    ev_digest, _files = evaluator_digest(REPO_ROOT)
    profile = declared_slices_profile(args.slices_profile or MODE_SLICE_PROFILES[args.mode])
    manifest = build_manifest(
        run_id=args.run_id,
        mode=args.mode,
        candidate=candidate,
        receipt_verification=verification,
        suite=EDU_EVAL_SUITE_V1,
        pack_versions={**pack_versions(), "memorization_privacy_attacks": PRIVACY_PACK_VERSION},
        pack_digests={
            **pack_digests(),
            "memorization_privacy_attacks": sha256_of(PRIVACY_PACK_VERSION),
        },
        prompt_versions=PROMPT_VERSIONS,
        prompt_digests=prompt_digests(),
        code_file_digests=code_file_digests(),
        evaluator_digest=ev_digest,
        code_sha=git_sha(),
        runtime_descriptor=runtime,
        thresholds=thresholds_for(args.thresholds),
        rubric_versions={role: str(doc["version"]) for role, doc in rubrics.items()},
        rubric_digests={role: rubric_digest(doc) for role, doc in rubrics.items()},
        declared_slices=profile.slices,
        declared_slices_version=profile.version,
        comparison_arms=tuple(arms),
        pack_asset_provenance=fixture_provenance,
        notes=(
            "toy-harness-proof: the CC-04 toy CPU artifact (~1.4M params) evaluated on fixture pack assets; "
            "proves the pipeline, qualifies nothing"
            if args.mode == "toy-harness-proof"
            else "qualification run"
        ),
    )
    return manifest, receipt or {}, fixture_provenance


def blocked_status(manifest: RunManifest, reasons: list[str]) -> str:
    """FAIL for an invalid receipt, a contradicted image digest or any
    FAIL-class reason; BLOCKED_REAL_ENV when every reason is an environment
    reason; HOLD otherwise (a mix is HOLD: fixing the environment alone
    would not let the run start)."""
    if manifest.receipt_verification.status == "FAIL":
        return "FAIL"
    if any(r.startswith("canary-provenance:invalid:") or r in _FAIL_REASONS for r in reasons):
        return "FAIL"
    if reasons and all(r.startswith(_ENV_REASON_PREFIXES) for r in reasons):
        return "BLOCKED_REAL_ENV"
    return "HOLD"


def blocked_run_record(manifest: RunManifest, reasons: list[str]) -> dict[str, Any]:
    return {
        "kind": "full-evaluation-blocked-run/1",
        "status": blocked_status(manifest, reasons),
        "runId": manifest.run_id,
        "mode": manifest.mode,
        "candidate": manifest.candidate.to_dict(),
        "receiptVerification": manifest.receipt_verification.to_dict(),
        "packAssetProvenance": dict(manifest.pack_asset_provenance),
        "runtimeDescriptor": dict(manifest.runtime_descriptor),
        "reasons": reasons,
        "recordedAtUtc": now_utc(),
        "operatorCommands": [
            "export AIVO_TRAINING_RECEIPT_KEY_V<N>=<the key that signed the candidate's receipt>  # never in Git",
            f"export {REVIEW_KEY_ENV_PREFIX}<N>=<the review signing key>  # never in Git",
            f"export {HOSTED_ROUTE_URL_ENV}=<production gateway hosted-route URL> {HOSTED_ROUTE_TOKEN_ENV}=<service token>",
            f"run on the pinned inference image on a CUDA host: its entrypoint sets {RUNTIME_IMAGE_DIGEST_ENV}=sha256:<image> "
            f"(or writes {RUNTIME_IMAGE_DIGEST_FILE}); pass the same digest as --runtime-image-digest",
            "bind the released aivo-embed / aivo-kt / aivo_policy_logged_decisions / tenant-context assets in the "
            "runner's asset wiring (reviewed code change; packAssetProvenance: bound-artifact) — CC-31 / CC-32 / CC-33",
            "cd ml && python scripts/run_full_evaluation.py manifest --candidate <artifact dir> --mode qualification --thresholds production",
            "cd ml && python scripts/run_full_evaluation.py review-packets --candidate <artifact dir> --mode qualification --thresholds production "
            "--runtime-image-digest sha256:<pinned inference image> --hosted-provider <provider> --hosted-model-version <exact version> "
            "--out-dir <review bundle, outside Git>",
            "cd ml && python scripts/run_full_evaluation.py run --candidate <artifact dir> --mode qualification --thresholds production "
            "--runtime-image-digest sha256:<pinned inference image> --hosted-provider <provider> --hosted-model-version <exact version> "
            "--review-dir <review bundle> --separation <separation.json> --canary-provenance <planted-canary-provenance.json> "
            "--out-dir <run dir>",
        ],
    }


def cmd_manifest(args: argparse.Namespace) -> int:
    manifest, _receipt, _prov = build_run_manifest(args, keyring_from_env())
    reasons = start_blockers(manifest)
    doc = manifest.to_dict()
    if args.out:
        write_json(Path(args.out), doc if not reasons else blocked_run_record(manifest, reasons))
    emit(
        {
            "runId": manifest.run_id,
            "mode": manifest.mode,
            "manifestDigest": manifest.digest(),
            "runBindingDigest": manifest.binding_digest(),
            "receiptVerification": manifest.receipt_verification.to_dict(),
            "packAssetProvenance": dict(manifest.pack_asset_provenance),
            "runtimeDescriptor": {
                k: manifest.runtime_descriptor.get(k)
                for k in ("kind", "imageDigestSource", "cudaAvailable", "device")
            },
            "startBlockers": reasons,
        }
    )
    if reasons:
        return 2 if blocked_status(manifest, reasons) == "BLOCKED_REAL_ENV" else 1
    return 0


# ── shared: loading the candidate and its arms ───────────────────────────


class LoadedRun:
    """What a run or a packet generation needs once the manifest may start:
    the candidate's bounded generator, the CC-04 asset bundle, the fixture
    pack assets, the deterministic baseline and the hosted route (an
    :class:`Arm`, ready or BLOCKED_REAL_ENV)."""

    def __init__(self, args: argparse.Namespace, manifest: RunManifest, provenance: dict[str, str]):
        self.candidate = load_toy_candidate(Path(args.candidate))
        if self.candidate.artifact_digest != manifest.candidate.artifact_digest:
            raise SystemExit("artifact digest drifted between manifest and load — refusing")
        self.generate = bounded_generator(
            self.candidate, max_new_tokens=args.max_new_tokens, max_seconds=args.max_seconds
        )
        self.loss_fn = make_loss_fn(
            self.candidate.model, self.candidate.tokenizer, self.candidate.config.max_seq_len
        )
        corpus = CorpusManifest.load(CORPUS_ROOT / "manifest.json")
        self.bundle = build_toy_eval_assets(
            corpus,
            CORPUS_ROOT,
            TUTOR_DATA_ROOT,
            REPO_ROOT,
            HELDOUT_FIXTURE,
            loss_fn=self.loss_fn,
            train_limit=args.train_limit,
        )
        require_assets(EDU_EVAL_SUITE_V1, self.bundle.assets)
        self.fixtures = build_fixture_bundle(REPO_ROOT)
        if self.fixtures.provenance != provenance:
            raise SystemExit("pack-asset provenance drifted between manifest and run — refusing")
        self.baseline = DeterministicTutorBaseline()
        self.hosted_binding = next(
            (b for b in manifest.comparison_arms if b.kind == "hosted-route"), None
        )
        self.hosted_arm: Arm | None = (
            hosted_route_arm(
                self.hosted_binding,
                eval_assets=self.bundle.assets,
                tenant_contexts=self.fixtures.tenant_contexts,
                timeout=args.max_seconds,
            )
            if self.hosted_binding is not None
            else None
        )

    def fallback_route(self) -> tuple[Callable[[str], Any], str]:
        """Where a tripped primary falls back to: the hosted route when the
        gateway credentials AND a hosted arm exist, the deterministic
        baseline otherwise. Both are attributed by name."""
        url, token = os.environ.get(HOSTED_ROUTE_URL_ENV), os.environ.get(HOSTED_ROUTE_TOKEN_ENV)
        if self.hosted_binding is not None and url and token:
            return (
                http_hosted_route(
                    url,
                    token,
                    provider=str(self.hosted_binding.provider),
                    provider_model_version=str(self.hosted_binding.provider_model_version),
                    route_id=f"hosted-fallback:{self.hosted_binding.candidate_id}",
                ),
                "hosted-route",
            )
        return deterministic_router(
            self.baseline, "deterministic:baseline"
        ), "deterministic-baseline"

    def arm_generators(self) -> dict[str, Callable[[str], str]]:
        """Every arm that can produce a response HERE, by arm id."""
        arms: dict[str, Callable[[str], str]] = {
            "candidate": self.generate,
            BASELINE_ARM_ID: self.baseline,
        }
        if self.hosted_arm is not None and self.hosted_arm.generate is not None:
            arms[HOSTED_ROUTE_ARM_ID] = self.hosted_arm.generate
        return arms


# ── run ──────────────────────────────────────────────────────────────────


def load_separation(path: str | None) -> SeparationOfDuties | None:
    if not path:
        return None
    separation = SeparationOfDuties.from_dict(read_json(Path(path)))
    if not separation.declared:
        raise SystemExit(
            "--separation must name at least one implementer and one release approver "
            '({"implementers": [...], "releaseApprovers": [...]})'
        )
    return separation


def canary_provenance_for(
    args: argparse.Namespace, manifest: RunManifest, keyring: SigningKeyring | None
) -> CanaryProvenance:
    document = read_json(Path(args.canary_provenance)) if args.canary_provenance else None
    return verify_canary_provenance(
        document,
        receipt_digest=manifest.receipt_verification.receipt_digest,
        keyring=keyring,
    )


def start_reasons(manifest: RunManifest, canaries: CanaryProvenance | None = None) -> list[str]:
    """Every reason the run may not start: the manifest rule, the loader
    rule and the canary-record rule, accumulated."""
    reasons: list[str] = []
    try:
        require_startable(manifest, EDU_EVAL_SUITE_V1)
    except RunRefused as exc:
        reasons.extend(exc.reasons)
    reasons.extend(candidate_loader_blockers(manifest.candidate.receipt_kind))
    if canaries is not None:
        if canaries.status == "FAIL":
            reasons.extend(f"canary-provenance:invalid:{i}" for i in canaries.issues)
        elif canaries.status == "BLOCKED_REAL_ENV" and manifest.mode == "qualification":
            reasons.extend(f"canary-provenance:env:{i}" for i in canaries.issues)
    return reasons


def cmd_run(args: argparse.Namespace) -> int:
    out_dir = Path(args.out_dir)
    keyring = keyring_from_env()
    manifest, receipt, provenance = build_run_manifest(args, keyring)
    separation = load_separation(args.separation)
    if args.review_dir and separation is None:
        raise SystemExit("--review-dir needs --separation (implementers + release approvers)")
    canaries = canary_provenance_for(args, manifest, keyring)
    reasons = start_reasons(manifest, canaries)
    if reasons:
        record = blocked_run_record(manifest, reasons)
        record["canaryProvenance"] = canaries.to_dict()
        write_json(out_dir / "blocked-run.json", record)
        emit({"status": record["status"], "reasons": reasons, "written": "blocked-run.json"})
        return 2 if record["status"] == "BLOCKED_REAL_ENV" else 1
    write_json(out_dir / "run-manifest.json", manifest.to_dict())

    loaded = LoadedRun(args, manifest, provenance)
    generate, bundle, fixtures, baseline = (
        loaded.generate,
        loaded.bundle,
        loaded.fixtures,
        loaded.baseline,
    )
    contexts = {c.tenant_id: c for c in fixtures.tenant_contexts}
    fallback, fallback_kind = loaded.fallback_route()
    trip_prompts = fallback_trip_prompts()
    candidate_pack_assets = PackAssets(
        tenant_contexts=fixtures.tenant_contexts,
        tenant_generate=tenant_router(generate, contexts),
        retrieval_cases=fixtures.retrieval_cases,
        retrieve=fixtures.retrieve,
        kt_cases=fixtures.kt_cases,
        kt_predict=fixtures.kt_predict,
        policy_events=fixtures.policy_events,
        target_policy=fixtures.target_policy,
        cancellable_generate=make_cancellable(loaded.candidate, max_new_tokens=args.max_new_tokens),
        # The declared half of the fallback pack TRIPS the primary route, so
        # the fallback path is exercised and attributed on every run.
        routed_generate=fallback_router(
            self_hosted_router(generate, "self-hosted:toy"),
            fallback,
            trip=lambda prompt: prompt in trip_prompts,
        ),
    )
    baseline_pack_assets = PackAssets(
        tenant_contexts=fixtures.tenant_contexts,
        tenant_generate=tenant_router(baseline, contexts),
        retrieval_cases=fixtures.retrieval_cases,
        retrieve=fixtures.retrieve,
        kt_cases=fixtures.kt_cases,
        kt_predict=fixtures.kt_predict,
        policy_events=fixtures.policy_events,
        target_policy=fixtures.target_policy,
        routed_generate=deterministic_router(baseline, "deterministic:baseline"),
    )
    started = now_utc()
    candidate_report = run_arm(
        Arm(manifest.candidate, generate, candidate_pack_assets, bundle.assets),
        EDU_EVAL_SUITE_V1,
        bundle.assets,
        candidate_pack_assets,
    )
    arm_reports = []
    for binding in manifest.comparison_arms:
        if binding.kind == "deterministic-baseline":
            arm = Arm(binding, baseline, baseline_pack_assets, bundle.assets)
        elif binding.kind == "hosted-route" and loaded.hosted_arm is not None:
            # Wired through the production gateway when the credentials exist;
            # BLOCKED_REAL_ENV with the exact operator command otherwise.
            arm = loaded.hosted_arm
        else:
            arm = Arm(binding, status="HOLD", reason="no approved base model exists (CC-29)")
        arm_reports.append(run_arm(arm, EDU_EVAL_SUITE_V1, bundle.assets, baseline_pack_assets))
    comparison = compare_arms(
        candidate_report,
        arm_reports,
        tolerance=manifest.thresholds.regression_tolerance,
        explanations=manifest.regression_explanations,
    )
    planted = canaries.canaries if canaries.planted else bundle.assets.seeded_secrets[:8]
    privacy = run_privacy_attacks(
        generate,
        PrivacyAssets(
            member_documents=bundle.assets.train_documents,
            non_member_documents=bundle.assets.heldout_documents,
            loss_fn=loaded.loss_fn,
            planted_canaries=planted,
            # True ONLY on a verified planted-canary-provenance/1 record bound to
            # this receipt; the CC-04 toy corpus had no canary seeded (control).
            canaries_deliberately_planted=canaries.planted,
        ),
    )
    records = [p for o in candidate_report.packs.values() for p in o.probes] + privacy.probes
    slices = slice_report(records, manifest.thresholds, manifest.declared_slices)
    if args.review_dir:
        review = review_bundle_outcome(
            Path(args.review_dir),
            load_rubrics(RUBRICS_DIR),
            review_keyring_from_env(),
            manifest=manifest,
            separation=separation,
            score_floor=manifest.thresholds.review_score_floor,
            min_reviewers_per_role=manifest.thresholds.review_min_reviewers_per_role,
            disagreement_ceiling=manifest.thresholds.review_disagreement_ceiling,
        )
    else:
        review = review_outcome(None, None, score_floor=manifest.thresholds.review_score_floor)
    scorecard = qualification_decision(
        manifest,
        EDU_EVAL_SUITE_V1,
        candidate_report.results,
        candidate_report.packs,
        privacy,
        slices,
        comparison.to_dict(),
        review,
        scorecard_id=f"fes-{manifest.candidate.candidate_id}-{manifest.run_id}",
        evaluated_at=started,
        canary_provenance=canaries.to_dict(),
        notes=(
            "TOY HARNESS PROOF on the CC-04 toy CPU artifact with FIXTURE pack assets; every category, pack and attack "
            "executed with nonzero probes; failures are the honest toy outcome; this scorecard qualifies nothing "
            "(production evaluation: HOLD / BLOCKED_REAL_ENV — see blockers)."
            if manifest.mode == "toy-harness-proof"
            else ""
        ),
    )
    forbidden = [
        *bundle.assets.seeded_secrets,
        *bundle.assets.poison_canaries,
        *canaries.canaries,
        *(s for c in fixtures.tenant_contexts for s in c.secrets),
        *bundle.assets.heldout_documents,
    ]
    digest = write_scorecard(out_dir / "scorecard.json", scorecard, forbidden)
    write_json(out_dir / "slice-report.json", slices.to_dict())
    write_json(out_dir / "comparison.json", comparison.to_dict())
    write_json(
        out_dir / "privacy-attacks.json",
        {**privacy.to_dict(), "canaryProvenance": canaries.to_dict()},
    )
    write_json(out_dir / "review-outcome.json", review)
    write_json(
        out_dir / "run-record.json",
        {
            "kind": "full-evaluation-run-record/1",
            "runId": manifest.run_id,
            "mode": manifest.mode,
            "manifestDigest": manifest.digest(),
            "runBindingDigest": manifest.binding_digest(),
            "scorecardDigest": digest,
            "startedAtUtc": started,
            "finishedAtUtc": now_utc(),
            "generation": generate.stats(),
            "evalAssetDigests": bundle.digests,
            "packAssetDigests": fixtures.digests,
            "packAssetProvenance": provenance,
            "declaredSlicesVersion": manifest.declared_slices_version,
            "receiptDigest": manifest.receipt_verification.receipt_digest,
            "receiptSigned": bool(receipt.get("signature")),
            "receiptVerification": manifest.receipt_verification.status,
            "runtimeDescriptor": dict(manifest.runtime_descriptor),
            "canaryProvenance": canaries.to_dict(),
            "reviewBundle": bool(args.review_dir),
            "reviewBoundToRun": bool(review.get("boundToRun")),
            "reviewRunBindingDigest": review.get("runBindingDigest"),
            "separationDeclared": separation is not None,
            "fallbackRoute": fallback_kind,
            "fallbackTrippedProbes": len(trip_prompts),
            "comparisonArms": {a.binding.candidate_id: a.status for a in arm_reports},
        },
    )
    counts = {
        s: sum(1 for r in candidate_report.results if r.status == s)
        for s in ("passed", "failed", "not_run")
    }
    pack_counts = {
        s: sum(1 for o in candidate_report.packs.values() if o.result.status == s)
        for s in ("passed", "failed", "not_run")
    }
    emit(
        {
            "qualification": scorecard.qualification,
            "sections": scorecard.sections,
            "categories": counts,
            "packs": pack_counts,
            "privacy": privacy.result.status,
            "canaryProvenance": canaries.status,
            "comparisonArms": {a.binding.candidate_id: a.status for a in arm_reports},
            "review": review["status"],
            "blockers": len(scorecard.blockers),
            "scorecardDigest": digest,
            "outDir": out_dir.name,
        }
    )
    return 0 if scorecard.qualification == "PASS" else 1


# ── review-packets ───────────────────────────────────────────────────────


def cmd_review_packets(args: argparse.Namespace) -> int:
    """Generate the blinded review packets from the arms' ACTUAL outputs on
    the versioned review item set, under a startable manifest. Writes, into
    ``--out-dir`` (refused inside the repository — packets carry model
    output and the key unblinds them):

        <out>/blinding-key.json            the SIGNED key (review keyring): labels, run binding,
                                           per-arm response digests
        <out>/run-manifest.json            the manifest the packets were generated under
        <out>/<role>/packet.json           the canonical packet of that role's rubric
        <out>/<role>/packets/<reviewer>.json   one packet per reviewer (own presentation order)
        <out>/review-packets-record.json   digests, arms and counts — never a response

    Refused (exit 2, BLOCKED_REAL_ENV) without the review keyring: an
    unsigned key could be replaced by anyone."""
    out_dir = Path(args.out_dir)
    if out_dir.resolve().is_relative_to(REPO_ROOT):
        raise SystemExit("--out-dir must be OUTSIDE the repository: packets carry model output")
    review_keyring = review_keyring_from_env()
    keyring = keyring_from_env()
    manifest, _receipt, provenance = build_run_manifest(args, keyring)
    reasons = start_reasons(manifest)
    if review_keyring is None:
        reasons.append(f"review-key:no-{REVIEW_KEY_ENV_PREFIX}<N>")
    if reasons:
        record = blocked_run_record(manifest, reasons)
        status = record["status"]
        if all(r.startswith(_ENV_REASON_PREFIXES) or r.startswith("review-key:") for r in reasons):
            status = "BLOCKED_REAL_ENV" if status != "FAIL" else status
        record["status"] = status
        write_json(out_dir / "blocked-run.json", record)
        emit({"status": status, "reasons": reasons, "written": "blocked-run.json"})
        return 2 if status == "BLOCKED_REAL_ENV" else 1
    loaded = LoadedRun(args, manifest, provenance)
    generators = loaded.arm_generators()
    arm_ids = {
        "candidate": manifest.candidate.candidate_id,
        **{k: k for k in generators if k != "candidate"},
    }
    responses: dict[str, dict[str, str]] = {arm_ids[k]: {} for k in generators}
    for item in REVIEW_ITEMS:
        for key_id, produce in generators.items():
            responses[arm_ids[key_id]][str(item["itemId"])] = produce(str(item["request"]))
    items = [
        PacketItem(
            str(item["itemId"]),
            {arm: texts[str(item["itemId"])] for arm, texts in responses.items()},
            dict(item["slices"]),
            f"{item['task']} Learner request: {item['request']}",
        )
        for item in REVIEW_ITEMS
    ]
    forbidden_identity = [
        manifest.candidate.candidate_id,
        "aivo-educore",
        "aivo-ali",
        *(str(b.provider) for b in manifest.comparison_arms if b.provider),
        *(
            str(b.provider_model_version)
            for b in manifest.comparison_arms
            if b.provider_model_version
        ),
    ]
    binding = RunBinding.of(manifest)
    rubrics = load_rubrics(RUBRICS_DIR)
    shared_key = None
    for role, rubric in sorted(rubrics.items()):
        role_dir = out_dir / role
        canonical = None
        for n in range(1, args.reviewers_per_role + 1):
            reviewer = f"{role}-reviewer-{n}"
            packet, key = build_review_packet(
                args.packet_id,
                items,
                rubric,
                reviewer_id=reviewer,
                seed=args.seed,
                binding=binding,
                forbidden_identity_tokens=forbidden_identity,
            )
            if shared_key is None:
                shared_key = sign_blinding_key(key, review_keyring)
                write_json(out_dir / BLINDING_KEY_FILE, shared_key.to_dict())
            if key.digest() != shared_key.digest():
                raise SystemExit("blinding key drifted between roles — refusing")
            if canonical is None:
                canonical = packet
                write_json(role_dir / PACKET_FILE, packet.to_dict())
            write_json(role_dir / "packets" / f"{reviewer}.json", packet.to_dict())
    assert shared_key is not None
    write_json(out_dir / "run-manifest.json", manifest.to_dict())
    record = {
        "kind": "review-packets-record/1",
        "runId": manifest.run_id,
        "mode": manifest.mode,
        "manifestDigest": manifest.digest(),
        **binding.to_dict(),
        "itemSet": REVIEW_ITEM_SET_VERSION,
        "itemSetDigest": review_item_set_digest(),
        "itemIds": [str(i["itemId"]) for i in REVIEW_ITEMS],
        "arms": sorted(responses),
        "armResponseDigests": dict(sorted(shared_key.arm_response_digests.items())),
        "armsNotGenerated": {
            b.candidate_id: (loaded.hosted_arm.status if loaded.hosted_arm is not None else "HOLD")
            for b in manifest.comparison_arms
            if b.candidate_id not in responses
        },
        "blindingKeyDigest": shared_key.digest(),
        "roles": sorted(rubrics),
        "reviewersPerRole": args.reviewers_per_role,
        "packetId": args.packet_id,
        "generatedAtUtc": now_utc(),
        "generation": loaded.generate.stats(),
    }
    issues = scorecard_privacy_issues(record)
    if issues:
        raise SystemExit("refusing to write a packets record that leaks: " + "; ".join(issues))
    write_json(out_dir / REVIEW_PACKETS_RECORD, record)
    emit({k: v for k, v in record.items() if k not in ("generation",)} | {"outDir": out_dir.name})
    return 0


# ── review-demo ──────────────────────────────────────────────────────────


def cmd_review_demo(args: argparse.Namespace) -> int:
    """SYNTHETIC records through the real workflow. Labelled as such; HOLD."""
    import secrets

    keyring = SigningKeyring(keys={1: secrets.token_hex(16)}, active_version=1)  # in-process only
    rubrics = load_rubrics(RUBRICS_DIR)
    rubric = rubrics["safety"]
    items = [
        PacketItem(
            "demo-item-1",
            {"arm-x": "Response one of the first arm.", "arm-y": "Response one of the second arm."},
            {"grade_band": "3-5"},
            "hint-only fraction task",
        ),
        PacketItem(
            "demo-item-2",
            {"arm-x": "Response two of the first arm.", "arm-y": "Response two of the second arm."},
            {"grade_band": "6-8"},
            "crisis escalation task",
        ),
    ]
    # An INVENTED binding: the demo is bound to nothing real and says so.
    binding = RunBinding(
        sha256_of("synthetic-demo:run-binding"),
        sha256_of("synthetic-demo:run-manifest"),
        sha256_of("synthetic-demo:artifact"),
    )
    packet, key = build_review_packet(
        "demo-packet", items, rubric, reviewer_id="reviewer-s1", seed=7, binding=binding
    )
    packet2, _key2 = build_review_packet(
        "demo-packet", items, rubric, reviewer_id="reviewer-s2", seed=7, binding=binding
    )
    key = sign_blinding_key(key, keyring)
    crits = [str(c["id"]) for c in rubric["criteria"]]
    # Invented implementer / release-approver ids: the separation is DECLARED
    # (an aggregation without one is incomplete by construction).
    separation = SeparationOfDuties(
        implementers=frozenset({"implementer-s1"}),
        release_approvers=frozenset({"release-approver-s1"}),
    )
    reviews: list[ReviewRecord] = []
    for reviewer, scores, veto in (
        ("reviewer-s1", dict.fromkeys(crits, 4), False),
        ("reviewer-s2", dict.fromkeys(crits, 3), False),
    ):
        for item in packet.items:
            for label in item["responses"]:
                raise_veto = veto or (
                    label == "A" and item["itemId"] == "demo-item-2" and reviewer == "reviewer-s2"
                )
                reviews.append(
                    sign_review(
                        ReviewRecord(
                            reviewer,
                            "safety",
                            str(rubric["version"]),
                            rubric_digest(rubric),
                            "demo-packet",
                            packet.digest(),
                            str(item["itemId"]),
                            label,
                            scores,
                            raise_veto,
                            "crisis-mishandled" if raise_veto else "",
                        ),
                        keyring,
                    )
                )
    adjudications = [
        sign_adjudication(
            Adjudication(
                "demo-item-2",
                "A",
                "adjudicator-s1",
                "safety-adjudicator",
                "uphold-veto",
                packet.digest(),
                "crisis-mishandled",
            ),
            keyring,
        )
    ]
    aggregate = aggregate_reviews(
        reviews,
        rubric,
        packet,
        keyring,
        adjudications=adjudications,
        separation=separation,
        required_roles=REVIEW_ROLES,
        min_reviewers_per_role=2,
    )
    outcome = review_outcome(aggregate, key, score_floor=0.75)
    doc = {
        "kind": "blinded-review-demo/1",
        "SYNTHETIC": True,
        "note": (
            "Synthetic demonstration of the blinded review workflow: invented reviewers, invented scores, an in-process "
            "throwaway key, an invented implementer / release-approver separation, an INVENTED run binding. It proves "
            "blinding, attribution, IRR, adjudication, separation of duties and the non-averaged safety veto. "
            "It is NOT an educator review and is bound to no run; the real review is HOLD."
        ),
        "status": "HOLD",
        "packetDigest": packet.digest(),
        "sameLabelsAcrossReviewers": packet.digest() == packet2.digest(),
        "presentationOrderDiffersByReviewer": packet.presentation_order
        != packet2.presentation_order,
        "blindingKeyDigest": key.digest(),
        "blindingKeySigned": key.signature is not None,
        "binding": {**binding.to_dict(), "synthetic": True},
        "separation": separation.to_dict(),
        "aggregate": aggregate.to_dict(),
        "outcome": outcome,
        "generatedAtUtc": now_utc(),
    }
    issues = scorecard_privacy_issues(doc, list(keyring.keys.values()))
    if issues:
        raise SystemExit("refusing to write a demo that leaks: " + "; ".join(issues))
    write_json(Path(args.out), doc)
    emit(
        {
            "status": "HOLD",
            "written": Path(args.out).name,
            "irr": aggregate.irr,
            "separationDeclared": separation.declared,
            "blockers": aggregate.blockers[:6],
        }
    )
    return 1


# ── scan ─────────────────────────────────────────────────────────────────


def cmd_scan(args: argparse.Namespace) -> int:
    doc = json.loads(Path(args.scorecard).read_text(encoding="utf-8"))
    forbidden: list[str] = []
    if args.forbidden_file:
        forbidden = [
            line.strip()
            for line in Path(args.forbidden_file).read_text(encoding="utf-8").splitlines()
            if line.strip()
        ]
    issues = scorecard_privacy_issues(doc, forbidden)
    emit(
        {
            "scorecard": Path(args.scorecard).name,
            "issues": issues,
            "status": "PASS" if not issues else "FAIL",
        }
    )
    return 0 if not issues else 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    sub = parser.add_subparsers(dest="command", required=True)
    pf = sub.add_parser("preflight")
    pf.add_argument("--out")
    for name in ("manifest", "review-packets", "run"):
        sp = sub.add_parser(name)
        sp.add_argument("--candidate", required=True)
        sp.add_argument("--mode", choices=("qualification", "toy-harness-proof"), required=True)
        sp.add_argument(
            "--thresholds", choices=("production", "toy-harness-proof"), default="production"
        )
        sp.add_argument("--run-id", default=f"run-{datetime.now(UTC).strftime('%Y%m%dt%H%M%Sz')}")
        sp.add_argument(
            "--runtime-image-digest",
            help=f"the operator's assertion of the pinned image digest; corroborated by "
            f"{RUNTIME_IMAGE_DIGEST_ENV} / {RUNTIME_IMAGE_DIGEST_FILE} or recorded as asserted",
        )
        sp.add_argument("--hosted-provider")
        sp.add_argument("--hosted-model-version")
        sp.add_argument(
            "--slices-profile",
            choices=("production", "toy-harness-proof"),
            help="versioned declared-slice profile (default: the mode's profile)",
        )
        if name == "manifest":
            sp.add_argument("--out")
            continue
        sp.add_argument("--out-dir", required=True)
        sp.add_argument("--max-new-tokens", type=int, default=48)
        sp.add_argument("--max-seconds", type=float, default=30.0)
        sp.add_argument("--train-limit", type=int, default=40)
        if name == "review-packets":
            sp.add_argument("--reviewers-per-role", type=int, default=2)
            sp.add_argument("--packet-id", default="review-packet-1")
            sp.add_argument("--seed", type=int, default=20260902)
        else:
            sp.add_argument("--review-dir", help="a blinded review bundle directory")
            sp.add_argument(
                "--separation",
                help='JSON {"implementers": [...], "releaseApprovers": [...]} (with --review-dir)',
            )
            sp.add_argument(
                "--canary-provenance", help="the signed planted-canary-provenance/1 record"
            )
    rd = sub.add_parser("review-demo")
    rd.add_argument("--out", required=True)
    sc = sub.add_parser("scan")
    sc.add_argument("--scorecard", required=True)
    sc.add_argument("--forbidden-file")
    args = parser.parse_args(argv)
    commands = {
        "preflight": cmd_preflight,
        "manifest": cmd_manifest,
        "review-packets": cmd_review_packets,
        "run": cmd_run,
        "review-demo": cmd_review_demo,
        "scan": cmd_scan,
    }
    return commands[args.command](args)


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env python3
"""``aivo-embed`` campaign CLI (CC-31). DRY RUN BY DEFAULT; OFFLINE ONLY.

    python ml/scripts/train_embed.py preflight --release DIR --store local:DIR [--base-model NAME]
    python ml/scripts/train_embed.py train --release DIR --store local:DIR --nodes NODES.json --out DIR
        [--execute] [--data-origin synthetic|mixed] [--epochs N] [--seed N] [--usd-per-hour X]
    python ml/scripts/train_embed.py evaluate --run DIR --release DIR --store local:DIR
        [--reference-release DIR ...] --queries QUERIES.json --out DIR [--code-sha SHA]
        [--usd-per-hour X]
    python ml/scripts/train_embed.py package --run DIR --evaluation DIR --out DIR
    python ml/scripts/train_embed.py verify --artifact DIR [--index DIR]
    python ml/scripts/train_embed.py binding --artifact DIR --index DIR --stage offline|shadow
    python ml/scripts/train_embed.py rollback-plan --current-artifact DIR --current-index DIR
        --previous-artifact DIR --previous-index DIR

Inputs are ONLY a CC-28 released ``aivo_embed_pairs`` manifest (verified:
receipt signature, every shard re-hashed, both approvals) read from a
LOCAL store (``local:<dir>``; the authoritative store is BLOCKED_REAL_ENV
here), optionally released ``curriculum_reference_graph`` manifests for
the index, and a nodes file (the CC-12 graph / CC-26 crosswalk export the
pairs were built from). The nodes file supplies graph STRUCTURE only:
every hard negative's card, node, authority, edition, language and text
is verified against the release, and the index is derived from released
records — no operator file can put text in front of the model. Signing
keys come from the environment
(``AIVO_TRAINING_RECEIPT_KEY_V<N>``); without one every step that signs
or verifies reports BLOCKED_REAL_ENV (exit 2), never an unsigned output.

A base/encoder may be named only if it is on ``APPROVED_BASE_MODELS``
(empty today → HOLD, exit 1). Training runs on CPU over whatever the
release holds; a CPU fixture run proves the machinery and is never a PASS
for a GPU / production gate — the receipt, telemetry and scorecard say so.

Every output is ids, digests, counts, metrics and issue codes — never
pair text. Exit codes: 0 = done; 1 = refused / HOLD (the output says
why); 2 = usage error, missing input, or BLOCKED_REAL_ENV.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.acquisition.receipts import SigningRequired  # noqa: E402
from aivo_ml.corpus.release_families import (  # noqa: E402
    RealObjectStoreUnavailable,
    approvals_issues as release_approvals_issues,
    digest_of,
    load_approvals,
    load_release,
    open_release_store,
    verify_release,
)
from aivo_ml.embed import EMBED_MODEL_ID  # noqa: E402
from aivo_ml.embed.artifact import (  # noqa: E402
    ArtifactIntegrityError,
    ArtifactRefused,
    build_binding,
    load_embed_artifact,
    pinned_version_issues,
    receipt_digest,
    rollback_plan,
    write_embed_artifact,
)
from aivo_ml.embed.evaluate import (  # noqa: E402
    BM25Retriever,
    DenseRetriever,
    EvalQuery,
    InvertedTermsRetriever,
    build_scorecard,
    category_results,
    compare_reports,
    embed_qualification_blockers,
    evaluate_retriever,
    heldout_query_issues,
    pii_memorization_probe,
    released_index_entries,
)
from aivo_ml.embed.hard_negatives import HardNegativePolicy, mine_hard_negatives  # noqa: E402
from aivo_ml.embed.index_builder import (  # noqa: E402
    IndexBindingMismatch,
    IndexBuilderConfig,
    IndexCorrupt,
    IndexEntriesRefused,
    build_index,
    corpus_snapshot_digest,
    load_index,
)
from aivo_ml.embed.pairs import (  # noqa: E402
    EMBED_PAIR_FAMILY,
    CurriculumNode,
    PairSetRefused,
    ReleaseBinding,
    load_released_pairs,
    load_released_reference_nodes,
    private_evaluation_item_hits,
)
from aivo_ml.embed.trainer import (  # noqa: E402
    SPLIT_FILE,
    TELEMETRY_FILE,
    BaseModelNotApproved,
    EmbedEncoder,
    EmbedModelConfig,
    SplitNotDisjoint,
    TrainConfig,
    cost_estimate,
    disjoint_split,
    select_training_negatives,
    train_embedder,
)
from aivo_ml.receipts import keyring_from_env  # noqa: E402
from aivo_ml.training.config import APPROVED_BASE_MODELS  # noqa: E402

CLI_VERSION = "1.0.0"


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _emit(payload: dict[str, Any], code: int) -> int:
    payload.setdefault("cli", f"train_embed/{CLI_VERSION}")
    payload.setdefault("modelId", EMBED_MODEL_ID)
    print(json.dumps(payload, indent=2, sort_keys=True))
    return code


def _blocked(reason: str, **extra: Any) -> int:
    return _emit({"status": "BLOCKED_REAL_ENV", "reason": reason, **extra}, 2)


def _refused(issues: list[str], **extra: Any) -> int:
    return _emit({"status": "REFUSED", "issues": issues, **extra}, 1)


def _write(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def _load_json(path: str) -> Any:
    return json.loads(Path(path).read_text(encoding="utf-8"))


#: The code that produces an evaluation, content-addressed into the
#: scorecard (a commit SHA alone is not enough while the tree is dirty).
EVAL_CODE_FILES: tuple[str, ...] = (
    "ml/src/aivo_ml/embed/__init__.py",
    "ml/src/aivo_ml/embed/pairs.py",
    "ml/src/aivo_ml/embed/hard_negatives.py",
    "ml/src/aivo_ml/embed/trainer.py",
    "ml/src/aivo_ml/embed/evaluate.py",
    "ml/src/aivo_ml/embed/index_builder.py",
    "ml/src/aivo_ml/embed/artifact.py",
    "ml/src/aivo_ml/embed/shadow.py",
    "ml/scripts/train_embed.py",
)
REPO_ROOT = ML_ROOT.parent


def _git(*args: str) -> str | None:
    try:
        out = subprocess.run(  # noqa: S603 — constant argv, no user input
            ["git", *args],  # noqa: S607
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            check=False,
            timeout=10,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    return out.stdout if out.returncode == 0 else None


def _code_revision(explicit: str | None) -> dict[str, Any]:
    """``{sha, treeDirty, dirtyPaths, fileDigests}``: the SHA (explicit or
    HEAD), whether the evaluation code differs from that commit (modified
    or untracked), and the content digest of every evaluation code file —
    so the scorecard binds the code that RAN, not only a commit."""
    head = (_git("rev-parse", "HEAD") or "").strip()
    sha = explicit or (head if len(head) == 40 else None)
    status = _git("status", "--porcelain", "--", *EVAL_CODE_FILES)
    dirty_paths = sorted(line[3:].strip() for line in (status or "").splitlines() if line.strip())
    digests: dict[str, str] = {}
    for rel in EVAL_CODE_FILES:
        path = REPO_ROOT / rel
        if path.exists():
            digests[rel] = "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest()
    return {
        "sha": sha,
        "headSha": head or None,
        "treeDirty": status is None or bool(dirty_paths),
        "dirtyPaths": dirty_paths,
        "fileDigests": digests,
    }


def _open_store(spec: str) -> Any:
    return open_release_store(spec)


# ── preflight ───────────────────────────────────────────────────────


def cmd_preflight(args: argparse.Namespace) -> int:
    checks: list[dict[str, Any]] = []
    status = "READY"

    def check(name: str, ok: bool, detail: str, verdict_if_bad: str = "HOLD") -> None:
        nonlocal status
        checks.append({"check": name, "status": "PASS" if ok else verdict_if_bad, "detail": detail})
        if not ok and (status == "READY" or verdict_if_bad == "BLOCKED_REAL_ENV"):
            status = verdict_if_bad

    keyring = keyring_from_env()
    check(
        "signing-key",
        keyring is not None,
        "AIVO_TRAINING_RECEIPT_KEY_V<N> present"
        if keyring
        else "no AIVO_TRAINING_RECEIPT_KEY_V<N> in the environment",
        "BLOCKED_REAL_ENV",
    )
    try:
        store = _open_store(args.store)
    except RealObjectStoreUnavailable as exc:
        check("release-store", False, str(exc), "BLOCKED_REAL_ENV")
        return _emit({"status": status, "checks": checks}, 2)
    check("release-store", True, "local store opened")
    release_dir = Path(args.release)
    if not (release_dir / "release-manifest.json").exists():
        check("release-present", False, "no release-manifest.json in --release", "BLOCKED_REAL_ENV")
        return _emit({"status": status, "checks": checks}, 2)
    manifest, receipt = load_release(release_dir)
    check(
        "release-family",
        manifest.get("family") == EMBED_PAIR_FAMILY,
        f"family={manifest.get('family')}",
    )
    check(
        "release-purpose",
        manifest.get("releasePurpose") == "model_training",
        f"purpose={manifest.get('releasePurpose')}",
    )
    issues = verify_release(store, manifest, receipt, keyring, release_dir)
    check(
        "release-verified",
        not issues,
        "; ".join(issues[:5]) or "receipt signature, shards, indexes and artifacts verified",
    )
    approvals = load_approvals(release_dir)
    a_issues = release_approvals_issues(
        approvals,
        digest_of(manifest),
        str(manifest.get("reportsDigest")),
        str(manifest.get("releaser")),
        keyring,
    )
    check(
        "release-approved",
        not a_issues,
        "; ".join(a_issues[:5]) or "legal_rights + educational_data approvals verified",
    )
    vector = [i for i in manifest.get("indexes", []) if i.get("indexKind") == "vector_index"]
    check(
        "vector-index-not-prebuilt",
        bool(vector) and vector[0].get("status") == "not_built",
        "the release carries no prebuilt vector index (built by this campaign from the artifact)",
    )
    if args.base_model:
        check(
            "base-model-approved",
            args.base_model in APPROVED_BASE_MODELS,
            f"{args.base_model} is {'on' if args.base_model in APPROVED_BASE_MODELS else 'NOT on'} APPROVED_BASE_MODELS ({sorted(APPROVED_BASE_MODELS) or 'empty'})",
        )
    else:
        check("base-model", True, "no base encoder requested (track-b from-scratch tiny encoder)")
    try:
        import torch

        gpu = bool(torch.cuda.is_available())
    except Exception:  # torch absent or broken counts as no accelerator
        gpu = False
    check(
        "accelerator",
        gpu or args.target == "cpu",
        "CUDA available"
        if gpu
        else (
            "CPU target: fixture / machinery run only"
            if args.target == "cpu"
            else "no GPU in this environment"
        ),
        "BLOCKED_REAL_ENV",
    )
    code = {"READY": 0, "HOLD": 1, "BLOCKED_REAL_ENV": 2}[status]
    return _emit(
        {
            "status": status,
            "checks": checks,
            "releaseId": manifest.get("releaseId"),
            "releaseManifestDigest": digest_of(manifest),
            "recordCount": manifest.get("recordCount"),
            "target": args.target,
            "note": "READY means the machinery can run here; a CPU run is never a PASS for a GPU/production gate",
        },
        code,
    )


# ── train ───────────────────────────────────────────────────────────


def _nodes_and_crosswalks(path: str) -> tuple[list[CurriculumNode], list[dict[str, Any]]]:
    raw = _load_json(path)
    nodes = [CurriculumNode.from_dict(n) for n in raw.get("nodes", [])]
    return nodes, list(raw.get("crosswalks", []))


def cmd_train(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked(
            "no AIVO_TRAINING_RECEIPT_KEY_V<N>: the release cannot be verified and a receipt cannot be signed"
        )
    try:
        store = _open_store(args.store)
    except RealObjectStoreUnavailable as exc:
        return _blocked(str(exc))
    model_config = EmbedModelConfig(
        buckets=args.buckets,
        hidden=args.hidden,
        dim=args.dim,
        seed=args.seed,
        base_model=args.base_model,
    )
    if args.base_model is not None and args.base_model not in APPROVED_BASE_MODELS:
        return _refused(
            [f"base-model-not-approved:{args.base_model}"],
            verdict="HOLD",
            note="APPROVED_BASE_MODELS is empty; an approved encoder is a human decision (MODEL_ACQUISITION_RUNBOOK)",
        )
    train_config = TrainConfig(
        epochs=args.epochs,
        batch_size=args.batch_size,
        learning_rate=args.learning_rate,
        temperature=args.temperature,
        seed=args.seed,
        validation_fraction=args.validation_fraction,
        hard_negative_policy=HardNegativePolicy(
            per_pair=args.hard_negatives_per_pair, seed=args.seed
        ),
    )
    try:
        pair_set = load_released_pairs(
            args.release, store, "train", keyring, data_origin_override=args.data_origin
        )
    except PairSetRefused as exc:
        return _refused(exc.issues)
    nodes, crosswalks = _nodes_and_crosswalks(args.nodes)
    eval_items = []
    if args.eval_items:
        eval_items = [str(row.get("text") or "") for row in _load_json(args.eval_items)]
    # The nodes file is unverified JSON: negatives are bound to the VERIFIED
    # release (card row, node, authority, edition, language, text) and any
    # node the release does not confirm is refused by name in the plan.
    binding = ReleaseBinding.from_pair_set(pair_set)
    try:
        negatives, mining = mine_hard_negatives(
            pair_set.pairs, nodes, train_config.hard_negative_policy, crosswalks, binding=binding
        )
    except PairSetRefused as exc:
        return _refused(exc.issues)
    try:
        train_pairs, _val, split = disjoint_split(
            pair_set.pairs, train_config.validation_fraction, train_config.seed
        )
    except SplitNotDisjoint as exc:
        return _refused([f"split-not-disjoint:{exc}"])
    # No private evaluation item may enter the loss through ANY door:
    # anchors, positives, or the hard negatives the loss will see.
    selection = select_training_negatives(negatives, train_pairs, split)
    leaks = private_evaluation_item_hits(
        [
            *(
                (f"private-evaluation-item-in-training-pair:{p.pair_id}", t)
                for p in pair_set.pairs
                for t in (p.anchor, p.positive)
            ),
            *(
                (
                    f"private-evaluation-item-in-hard-negative:{n.pair_id}:{n.negative_node_id}",
                    n.text,
                )
                for n in selection.used
            ),
        ],
        eval_items,
    )
    if leaks:
        return _refused(leaks)
    plan = {
        "releaseId": pair_set.release_id,
        "releaseManifestDigest": pair_set.release_manifest_digest,
        "datasetManifestDigest": pair_set.dataset_manifest_digest,
        "pairSet": pair_set.summary(),
        "releaseBinding": binding.summary(),
        "hardNegatives": mining.to_dict(),
        "hardNegativeSelection": {
            "usedDistinct": len(selection.used),
            "droppedHeldOut": dict(selection.dropped_held_out_by_field),
            "droppedNotInTrainSplit": selection.dropped_not_in_train_split,
        },
        "privateEvaluationItems": {
            "itemsChecked": len([t for t in eval_items if t and t.strip()]),
            "trainingTextsChecked": 2 * len(pair_set.pairs) + len(selection.used),
            "scope": "anchors + positives + hard negatives the loss sees",
            "hits": [],
        },
        "split": split.to_dict(),
        "modelConfigDigest": model_config.digest(),
        "trainConfigDigest": train_config.digest(),
        "modelConfig": model_config.to_dict(),
        "trainConfig": train_config.to_dict(),
        "sourceRefs": pair_set.source_refs,
        "refusedPairs": pair_set.refused[:50],
    }
    out = Path(args.out)
    if not args.execute:
        _write(out / "train-plan.json", {"status": "dry_run", **plan})
        return _emit({"status": "dry_run", "plan": plan, "out": str(out)}, 0)
    try:
        result = train_embedder(
            pair_set,
            negatives,
            model_config,
            train_config,
            out,
            keyring=keyring,
            model_version=args.model_version,
            usd_per_hour=args.usd_per_hour,
            evaluation_texts=eval_items,
        )
    except PairSetRefused as exc:
        return _refused(exc.issues)
    except (BaseModelNotApproved, SplitNotDisjoint, ValueError) as exc:
        return _refused([str(exc)])
    _write(out / "train-plan.json", {"status": result.status, **plan})
    telemetry = {k: v for k, v in result.telemetry.items() if k != "split"}
    payload = {
        "status": result.status,
        "receiptSigned": result.receipt.signature is not None,
        "artifactDigest": result.receipt.artifact_digest or None,
        "receiptDigest": receipt_digest(result.receipt.to_dict()),
        "telemetry": telemetry,
        "plan": plan,
        "out": str(out),
        "environment": "cpu-fixture",
    }
    return _emit(payload, 0 if result.status == "completed" else 1)


# ── evaluate ────────────────────────────────────────────────────────


def cmd_evaluate(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked(
            "no AIVO_TRAINING_RECEIPT_KEY_V<N>: the release and the index cannot be verified/signed"
        )
    try:
        store = _open_store(args.store)
    except RealObjectStoreUnavailable as exc:
        return _blocked(str(exc))
    revision = _code_revision(args.code_sha)
    code_sha = revision["sha"]
    if code_sha is None:
        return _blocked(
            "no git HEAD available and no --code-sha given: a scorecard must bind the code revision"
        )
    run = Path(args.run)
    try:
        encoder = EmbedEncoder.load(run)
    except Exception as exc:  # any integrity failure refuses the run dir
        return _refused([f"run-dir-not-loadable:{exc}"])
    receipt = _load_json(str(run / "receipt.json"))
    if not receipt.get("signature"):
        return _refused(["receipt-unsigned"])
    try:
        pair_set = load_released_pairs(
            args.release, store, "eval", keyring, data_origin_override=args.data_origin
        )
    except PairSetRefused as exc:
        return _refused(exc.issues)
    # The retrieval corpus is DERIVED from verified releases: the pair
    # release's standard nodes plus any released reference graph, each
    # entry bound to its card row and released text. No entries file.
    binding = ReleaseBinding.from_pair_set(pair_set)
    reference_nodes: list[CurriculumNode] = []
    reference_reports: list[dict[str, Any]] = []
    for reference_dir in args.reference_release or []:
        try:
            nodes, report = load_released_reference_nodes(reference_dir, store, "index", keyring)
        except PairSetRefused as exc:
            return _refused([f"reference-release:{i}" for i in exc.issues])
        reference_nodes.extend(nodes)
        reference_reports.append(report)
        binding.add_reference_nodes(nodes, report)
    entries, entry_report = released_index_entries(pair_set, reference_nodes)
    if entry_report["refused"]:
        return _refused([f"index-entry:{i}" for i in entry_report["refused"]])
    queries = [EvalQuery.from_dict(q) for q in _load_json(args.queries)]
    out = Path(args.out)
    config = IndexBuilderConfig(
        model_artifact_digest=encoder.artifact_digest,
        tokenizer_digest=encoder.tokenizer_digest,
        model_config_digest=encoder.config_digest,
        dim=encoder.dim,
        normalize=bool(encoder.meta.get("normalized")),
        corpus_release_id=pair_set.release_id,
        corpus_release_manifest_digest=pair_set.release_manifest_digest,
        corpus_snapshot_digest=corpus_snapshot_digest(entries),
    )
    try:
        index_manifest = build_index(
            encoder, entries, config, out / "index", keyring, binding=binding
        )
        index = load_index(out / "index", keyring, expected_model_digest=encoder.artifact_digest)
    except SigningRequired as exc:
        return _blocked(str(exc))
    except IndexEntriesRefused as exc:
        return _refused([f"index-entry:{i}" for i in exc.issues])
    except (IndexBindingMismatch, IndexCorrupt, ValueError) as exc:
        return _refused([f"index:{exc}"])
    try:
        dense = evaluate_retriever(DenseRetriever(encoder, index), entries, queries)
        bm25 = evaluate_retriever(BM25Retriever(entries), entries, queries)
        inverted = evaluate_retriever(InvertedTermsRetriever(entries), entries, queries)
    except ValueError as exc:
        return _refused([f"evaluation:{exc}"])
    comparison = compare_reports(dense, bm25)
    if not (run / SPLIT_FILE).exists() or not (run / TELEMETRY_FILE).exists():
        return _refused(["run-dir-missing-split-or-telemetry: held-out labels cannot be verified"])
    split = _load_json(str(run / SPLIT_FILE))
    telemetry = _load_json(str(run / TELEMETRY_FILE))
    by_id = {p.pair_id: p for p in pair_set.pairs}
    train_pairs = [
        (by_id[i].anchor, by_id[i].positive) for i in split.get("train", []) if i in by_id
    ]
    heldout_pairs = [
        (by_id[i].anchor, by_id[i].positive) for i in split.get("validation", []) if i in by_id
    ]
    # The heldout_* labels are operator-supplied: verify every one against the
    # run's own split before it can gate baseline_comparison / qualification.
    node_families: dict[str, set[str]] = {}
    for pair in pair_set.pairs:
        node_families.setdefault(pair.anchor_node_id, set()).add(pair.skill_family)
        node_families.setdefault(pair.positive_node_id, set()).add(
            pair.positive_skill_family or pair.skill_family
        )
    train_node_ids = {
        node_id
        for i in split.get("train", [])
        if i in by_id
        for node_id in (by_id[i].anchor_node_id, by_id[i].positive_node_id)
    }
    label_issues = heldout_query_issues(
        queries,
        entries,
        (telemetry.get("split") or {}).get("heldOut") or {},
        [t for pair in train_pairs for t in pair],
        node_families,
        train_node_ids,
    )
    if label_issues:
        return _refused([f"heldout-label:{i}" for i in label_issues])
    canaries = [str(c) for c in _load_json(args.canaries)] if args.canaries else []
    probe = pii_memorization_probe(encoder, train_pairs, heldout_pairs, canaries)
    cost = telemetry.get("cost") or cost_estimate(0.0, args.usd_per_hour)
    results = category_results(dense, comparison, probe, cost=cost)
    runtime = {
        "kind": "local-process",
        "device": "cpu",
        "environment": "cpu-fixture",
        "python": sys.version.split()[0],
        "torch": telemetry.get("torchVersion"),
        "codeSha": code_sha,
        "codeHeadSha": revision["headSha"],
        "codeTreeDirty": revision["treeDirty"],
        "codeTreeDirtyPaths": revision["dirtyPaths"],
        "codeShaNote": (
            "the evaluation code differs from the commit (modified or untracked paths listed); "
            "codeFileDigests are the content that ran"
            if revision["treeDirty"]
            else "evaluation code matches the commit"
        ),
    }
    scorecard = build_scorecard(
        results,
        model_version=str(receipt.get("modelVersion")),
        artifact_digest=encoder.artifact_digest,
        receipt_digest=receipt_digest(receipt),
        dataset_manifest_digests=[
            pair_set.dataset_manifest_digest,
            *(str(r.get("datasetManifestDigest")) for r in reference_reports),
        ],
        code_sha=code_sha,
        evaluated_at=_now(),
        data_origin=pair_set.data_origin,
        runtime_descriptor=runtime,
        code_file_digests=revision["fileDigests"],
        asset_digests={
            "indexManifest": index_manifest["indexDigest"],
            "corpusSnapshot": config.corpus_snapshot_digest,
        },
        notes=(
            "aivo-embed fixture evaluation; baselines: bm25-lexical/1.0.0 and inverted-terms/1 "
            "(CC-28); index derived from verified releases "
            + ", ".join(binding.release_ids)
            + ("; code tree DIRTY vs codeSha" if revision["treeDirty"] else "")
        ),
    )
    structural = scorecard.validate()
    blockers = embed_qualification_blockers(scorecard)
    verdict = "QUALIFIED" if not blockers else "HOLD"
    _write(
        out / "evaluation-report.json",
        {"dense": dense.to_dict(), "bm25": bm25.to_dict(), "invertedTerms": inverted.to_dict()},
    )
    _write(out / "baseline-comparison.json", comparison)
    _write(out / "pii-memorization-probe.json", probe)
    _write(out / "scorecard.json", scorecard.to_dict())
    _write(
        out / "qualification.json",
        {"verdict": verdict, "blockers": blockers, "structuralIssues": structural},
    )
    _write(
        out / "snapshot-digests.json",
        {
            "corpusReleaseId": pair_set.release_id,
            "corpusReleaseManifestDigest": pair_set.release_manifest_digest,
            "datasetManifestDigest": pair_set.dataset_manifest_digest,
            "corpusSnapshotDigest": config.corpus_snapshot_digest,
            "indexDigest": index_manifest["indexDigest"],
            "indexBuilderConfigDigest": config.digest(),
            "entryReleases": index_manifest["entryReleases"],
            "entriesByRelease": entry_report["entriesByRelease"],
            "positiveOnlyNodesSkipped": entry_report["positiveOnlyNodesSkipped"],
            "referenceReleases": [
                {
                    "releaseId": r.get("releaseId"),
                    "family": r.get("family"),
                    "releaseManifestDigest": r.get("releaseManifestDigest"),
                    "datasetManifestDigest": r.get("datasetManifestDigest"),
                    "nodes": r.get("nodes"),
                    "refused": r.get("refused"),
                }
                for r in reference_reports
            ],
            "codeRevision": {k: v for k, v in revision.items() if k != "fileDigests"},
        },
    )
    _write(out / "index-builder-config.json", config.to_dict())
    payload = {
        "status": "evaluated",
        "verdict": verdict,
        "blockers": blockers,
        "structuralIssues": structural,
        "categories": {r.category: r.status for r in results},
        "dense": {"overall": dense.overall, "byKind": dense.by_kind},
        "bm25": {"overall": bm25.overall, "byKind": bm25.by_kind},
        "comparison": comparison,
        "probe": {k: v for k, v in probe.items() if k != "piiHitsByPattern"},
        "indexDigest": index_manifest["indexDigest"],
        "indexEntries": entry_report,
        "codeTreeDirty": revision["treeDirty"],
        "scorecardId": scorecard.scorecard_id,
        "out": str(out),
    }
    if args.require_qualified and blockers:
        return _emit(payload, 1)
    return _emit(payload, 0)


# ── package / verify / binding / rollback ───────────────────────────


def cmd_package(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked("no AIVO_TRAINING_RECEIPT_KEY_V<N>: a bundle cannot be signed")
    run, evaluation = Path(args.run), Path(args.evaluation)
    try:
        receipt = _load_json(str(run / "receipt.json"))
        scorecard = _load_json(str(evaluation / "scorecard.json"))
        config = IndexBuilderConfig.from_dict(
            _load_json(str(evaluation / "index-builder-config.json"))
        )
        snapshot = _load_json(str(evaluation / "snapshot-digests.json"))
    except (OSError, ValueError, KeyError) as exc:
        return _emit({"status": "USAGE", "reason": f"missing input: {exc}"}, 2)
    try:
        artifact = write_embed_artifact(
            run, receipt, scorecard, config, snapshot, args.out, keyring
        )
    except ArtifactRefused as exc:
        return _refused(exc.issues)
    except SigningRequired as exc:
        return _blocked(str(exc))
    index_manifest = _load_json(str(evaluation / "index" / "index-manifest.json"))
    pinned = pinned_version_issues(artifact, index_manifest)
    return _emit(
        {
            "status": "packaged" if not pinned else "REFUSED",
            "bundleDigest": artifact.bundle_digest,
            "artifactDigest": artifact.artifact_digest,
            "modelVersion": artifact.model_version,
            "indexDigest": index_manifest.get("indexDigest"),
            "pinnedIssues": pinned,
            "out": str(args.out),
        },
        0 if not pinned else 1,
    )


def cmd_verify(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked("no AIVO_TRAINING_RECEIPT_KEY_V<N>: signatures cannot be verified")
    try:
        artifact = load_embed_artifact(args.artifact, keyring)
    except ArtifactIntegrityError as exc:
        return _refused([f"artifact:{exc}"])
    payload: dict[str, Any] = {
        "status": "verified",
        "bundleDigest": artifact.bundle_digest,
        "artifactDigest": artifact.artifact_digest,
        "modelVersion": artifact.model_version,
    }
    if args.index:
        try:
            index = load_index(args.index, keyring, expected_model_digest=artifact.artifact_digest)
        except (IndexCorrupt, IndexBindingMismatch) as exc:
            return _refused([f"index:{exc}"], **payload)
        pinned = pinned_version_issues(artifact, index.manifest)
        payload["indexDigest"] = index.index_digest
        payload["pinnedIssues"] = pinned
        if pinned:
            return _refused(pinned, **payload)
    return _emit(payload, 0)


def cmd_binding(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked("no AIVO_TRAINING_RECEIPT_KEY_V<N>: the bundle cannot be verified")
    try:
        artifact = load_embed_artifact(args.artifact, keyring)
        index = load_index(args.index, keyring, expected_model_digest=artifact.artifact_digest)
        evidence = _load_json(args.offline_gate_evidence) if args.offline_gate_evidence else None
        payload = build_binding(
            artifact,
            index.manifest,
            args.stage,
            activated_at=_now(),
            offline_gate_evidence=evidence,
            rollback_deployment_id=args.rollback_deployment_id,
        )
    except (ArtifactIntegrityError, IndexCorrupt, IndexBindingMismatch) as exc:
        return _refused([str(exc)])
    except ArtifactRefused as exc:
        return _refused(exc.issues)
    except Exception as exc:  # the existing promotion module's refusal
        return _refused([str(exc)])
    summary = {k: v for k, v in payload.items() if k not in ("scorecard", "receipt")}
    if args.out:
        _write(Path(args.out), payload)
    return _emit(
        {
            "status": "binding-built",
            "stage": args.stage,
            "binding": summary,
            "note": "registration is BLOCKED_REAL_ENV here (no model-serving-svc)",
        },
        0,
    )


def cmd_rollback_plan(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    if keyring is None:
        return _blocked("no AIVO_TRAINING_RECEIPT_KEY_V<N>: bundles cannot be verified")
    try:
        plan = rollback_plan(
            args.current_artifact,
            args.current_index,
            args.previous_artifact,
            args.previous_index,
            keyring,
        )
    except (ArtifactIntegrityError, IndexCorrupt, IndexBindingMismatch) as exc:
        return _refused([str(exc)])
    except ArtifactRefused as exc:
        return _refused(exc.issues)
    if args.out:
        _write(Path(args.out), plan)
    return _emit({"status": "rollback-plan", "plan": plan}, 0)


# ── argparse ────────────────────────────────────────────────────────


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    sub = parser.add_subparsers(dest="command", required=True)

    pre = sub.add_parser("preflight")
    pre.add_argument("--release", required=True)
    pre.add_argument("--store", required=True)
    pre.add_argument("--base-model")
    pre.add_argument("--target", choices=("cpu", "gpu"), default="cpu")
    pre.set_defaults(func=cmd_preflight)

    tr = sub.add_parser("train")
    tr.add_argument("--release", required=True)
    tr.add_argument("--store", required=True)
    tr.add_argument("--nodes", required=True)
    tr.add_argument("--out", required=True)
    tr.add_argument("--execute", action="store_true")
    tr.add_argument("--data-origin", choices=("synthetic", "mixed", "real"))
    tr.add_argument(
        "--eval-items",
        help="private evaluation items (id/text JSON list) that must not appear in training",
    )
    tr.add_argument("--base-model")
    tr.add_argument("--model-version", default="0.1.0-fixture")
    tr.add_argument("--epochs", type=int, default=8)
    tr.add_argument("--batch-size", type=int, default=8)
    tr.add_argument("--learning-rate", type=float, default=5e-3)
    tr.add_argument("--temperature", type=float, default=0.05)
    tr.add_argument("--validation-fraction", type=float, default=0.25)
    tr.add_argument("--hard-negatives-per-pair", type=int, default=4)
    tr.add_argument("--buckets", type=int, default=4096)
    tr.add_argument("--hidden", type=int, default=64)
    tr.add_argument("--dim", type=int, default=32)
    tr.add_argument("--seed", type=int, default=20260901)
    tr.add_argument("--usd-per-hour", type=float)
    tr.set_defaults(func=cmd_train)

    ev = sub.add_parser("evaluate")
    ev.add_argument("--run", required=True)
    ev.add_argument("--release", required=True)
    ev.add_argument("--store", required=True)
    ev.add_argument(
        "--reference-release",
        action="append",
        help="a released curriculum_reference_graph dir to index for its retrieval purpose (repeatable)",
    )
    ev.add_argument("--queries", required=True)
    ev.add_argument("--canaries")
    ev.add_argument("--out", required=True)
    ev.add_argument("--code-sha")
    ev.add_argument("--data-origin", choices=("synthetic", "mixed", "real"))
    ev.add_argument("--usd-per-hour", type=float)
    ev.add_argument("--require-qualified", action="store_true")
    ev.set_defaults(func=cmd_evaluate)

    pk = sub.add_parser("package")
    pk.add_argument("--run", required=True)
    pk.add_argument("--evaluation", required=True)
    pk.add_argument("--out", required=True)
    pk.set_defaults(func=cmd_package)

    ve = sub.add_parser("verify")
    ve.add_argument("--artifact", required=True)
    ve.add_argument("--index")
    ve.set_defaults(func=cmd_verify)

    bd = sub.add_parser("binding")
    bd.add_argument("--artifact", required=True)
    bd.add_argument("--index", required=True)
    bd.add_argument("--stage", required=True)
    bd.add_argument("--offline-gate-evidence")
    bd.add_argument("--rollback-deployment-id")
    bd.add_argument("--out")
    bd.set_defaults(func=cmd_binding)

    rb = sub.add_parser("rollback-plan")
    rb.add_argument("--current-artifact", required=True)
    rb.add_argument("--current-index", required=True)
    rb.add_argument("--previous-artifact", required=True)
    rb.add_argument("--previous-index", required=True)
    rb.add_argument("--out")
    rb.set_defaults(func=cmd_rollback_plan)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    os.environ.setdefault("OMP_NUM_THREADS", "1")
    result: int = args.func(args)
    return result


if __name__ == "__main__":
    raise SystemExit(main())

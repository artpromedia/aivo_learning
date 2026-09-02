"""CC-31 — the signed, model-bound vector index and the signed artifact
bundle; model+index pinning; the binding into the EXISTING ladder
(offline / shadow only); rollback to a prior pinned pair.

Planted defects: a flipped bit in ``vectors.bin``, a tampered entry
table, a tampered manifest, an index built by another model, a tampered
scorecard, an unsigned receipt, a bundle for another artifact, a rollback
target whose index is not its own.
"""

from __future__ import annotations

import json
import sys
from dataclasses import replace
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "embed"))

from embed_testkit import (
    KEYRING,
    canaries,
    eval_queries,
    index_material,
    release_embed_pairs,
    released_pair_set,
)

from aivo_ml.acquisition.receipts import SigningRequired
from aivo_ml.embed.artifact import (
    BUNDLE_FILES,
    ArtifactIntegrityError,
    ArtifactRefused,
    build_binding,
    load_embed_artifact,
    pinned_version_issues,
    receipt_digest,
    rollback_plan,
    write_embed_artifact,
)
from aivo_ml.embed.evaluate import (
    BM25Retriever,
    DenseRetriever,
    build_scorecard,
    category_results,
    compare_reports,
    evaluate_retriever,
    pii_memorization_probe,
)
from aivo_ml.embed.hard_negatives import HardNegativePolicy, mine_hard_negatives
from aivo_ml.embed.index_builder import (
    IndexBindingMismatch,
    IndexBuilderConfig,
    IndexCorrupt,
    IndexEntriesRefused,
    build_index,
    corpus_snapshot_digest,
    load_index,
    reindex_issues,
)
from aivo_ml.embed.pairs import ReleaseBinding
from aivo_ml.embed.trainer import (
    EmbedEncoder,
    EmbedModelConfig,
    TrainConfig,
    train_embedder,
)
from aivo_ml.promotion import PromotionRefused

CODE_SHA = "1118c73a3d206b7e4e6f977187fa5679efc1ab5e"
SMALL = EmbedModelConfig(buckets=2048, hidden=32, dim=16)


def _config(encoder, pair_set, entries) -> IndexBuilderConfig:
    return IndexBuilderConfig(
        model_artifact_digest=encoder.artifact_digest,
        tokenizer_digest=encoder.tokenizer_digest,
        model_config_digest=encoder.config_digest,
        dim=encoder.dim,
        normalize=True,
        corpus_release_id=pair_set.release_id,
        corpus_release_manifest_digest=pair_set.release_manifest_digest,
        corpus_snapshot_digest=corpus_snapshot_digest(entries),
    )


def _evaluation(fx, encoder, index, index_manifest, config, receipt):
    entries, pair_set = fx["entries"], fx["pair_set"]
    queries = eval_queries(fx["nodes"])
    dense = evaluate_retriever(DenseRetriever(encoder, index), entries, queries)
    bm25 = evaluate_retriever(BM25Retriever(entries), entries, queries)
    probe = pii_memorization_probe(
        encoder,
        [(p.anchor, p.positive) for p in pair_set.pairs if p.authority_id != "auth-C"],
        [(p.anchor, p.positive) for p in pair_set.pairs if p.authority_id == "auth-C"],
        canaries(pair_set.pairs)[1],
    )
    results = category_results(dense, compare_reports(dense, bm25), probe)
    scorecard = build_scorecard(
        results,
        model_version=str(receipt["modelVersion"]),
        artifact_digest=encoder.artifact_digest,
        receipt_digest=receipt_digest(receipt),
        dataset_manifest_digests=[pair_set.dataset_manifest_digest],
        code_sha=CODE_SHA,
        evaluated_at="2026-09-02T00:00:00Z",
        data_origin=pair_set.data_origin,
        runtime_descriptor={"kind": "local-process", "device": "cpu", "environment": "cpu-fixture"},
    ).to_dict()
    snapshot = {
        "corpusReleaseManifestDigest": config.corpus_release_manifest_digest,
        "corpusSnapshotDigest": config.corpus_snapshot_digest,
        "indexDigest": index_manifest["indexDigest"],
    }
    return scorecard, snapshot


@pytest.fixture(scope="module")
def world(tmp_path_factory):
    root = tmp_path_factory.mktemp("embed-index")
    fx = release_embed_pairs(root)
    pair_set = released_pair_set(fx)
    negatives, _ = mine_hard_negatives(
        pair_set.pairs,
        fx["nodes"],
        HardNegativePolicy(),
        fx["crosswalks"],
        binding=ReleaseBinding.from_pair_set(pair_set),
    )
    fx.update(pair_set=pair_set, negatives=negatives, root=root, **index_material(root, pair_set))
    versions = {}
    for version, seed in (("v1", 1), ("v2", 2)):
        run = root / f"run-{version}"
        result = train_embedder(
            pair_set,
            negatives,
            SMALL,
            TrainConfig(epochs=3, seed=seed),
            run,
            keyring=KEYRING,
            model_version=f"0.1.{seed}-fixture",
        )
        encoder = EmbedEncoder.load(run)
        config = _config(encoder, pair_set, fx["entries"])
        manifest = build_index(
            encoder,
            fx["entries"],
            config,
            root / f"index-{version}",
            KEYRING,
            binding=fx["binding"],
        )
        index = load_index(
            root / f"index-{version}", KEYRING, expected_model_digest=encoder.artifact_digest
        )
        receipt = result.receipt.to_dict()
        scorecard, snapshot = _evaluation(fx, encoder, index, manifest, config, receipt)
        artifact = write_embed_artifact(
            run, receipt, scorecard, config, snapshot, root / f"bundle-{version}", KEYRING
        )
        versions[version] = {
            "run": run,
            "encoder": encoder,
            "config": config,
            "index_dir": root / f"index-{version}",
            "index": index,
            "manifest": manifest,
            "receipt": receipt,
            "scorecard": scorecard,
            "snapshot": snapshot,
            "bundle_dir": root / f"bundle-{version}",
            "artifact": artifact,
        }
    fx["versions"] = versions
    return fx


# ── Index ───────────────────────────────────────────────────────────


def test_index_is_signed_bound_to_the_model_and_searchable(world):
    v1 = world["versions"]["v1"]
    manifest, index = v1["manifest"], v1["index"]
    assert manifest["indexKind"] == "aivo.embed-index/1"
    assert manifest["modelArtifactDigest"] == v1["encoder"].artifact_digest
    assert manifest["signature"]["alg"] == "hmac-sha256"
    assert manifest["count"] == len(world["entries"]) and manifest["dim"] == 16
    assert set(manifest["files"]) == {"vectors.bin", "entries.json"}
    entry = next(e for e in world["entries"] if e.entry_id == "auth-A@2024#S.frac-compare")
    top = index.search(v1["encoder"].encode([entry.text])[0], 3)
    assert top[0][0] == entry.entry_id and top[0][1] == pytest.approx(1.0, abs=1e-4)
    assert index.search([0.0] * 16, 0) == []
    with pytest.raises(ValueError, match="query dimension"):
        index.search([0.1] * 4, 3)
    table = json.loads((v1["index_dir"] / "entries.json").read_text())
    assert all("text" not in row for row in table)  # ids + digests + metadata only
    assert any(row["duplicateOf"] for row in table)
    # every row names the verified release, card and RELEASED classification it came from
    assert all(row["releaseId"] and row["sourceCardId"] and row["classification"] for row in table)
    assert set(manifest["entryReleases"]) == set(world["binding"].release_ids)
    assert sum(r["entries"] for r in manifest["entryReleases"].values()) == manifest["count"]


def test_reindex_is_reproducible_and_a_different_model_is_not_comparable(world, tmp_path):
    v1 = world["versions"]["v1"]
    again = build_index(
        v1["encoder"],
        world["entries"],
        v1["config"],
        tmp_path / "again",
        KEYRING,
        binding=world["binding"],
    )
    assert reindex_issues(v1["manifest"], again) == []
    assert again["files"] == v1["manifest"]["files"]
    assert again["indexDigest"] == v1["manifest"]["indexDigest"]
    v2 = world["versions"]["v2"]
    assert reindex_issues(v1["manifest"], v2["manifest"]) == [
        "config-digest-differs: builds are not comparable"
    ]


def test_a_corrupted_index_is_refused_bit_flip_table_manifest_and_wrong_model(world, tmp_path):
    v1 = world["versions"]["v1"]
    import shutil

    for planted in ("vectors", "entries", "manifest"):
        target = tmp_path / planted
        shutil.copytree(v1["index_dir"], target)
        if planted == "vectors":
            blob = bytearray((target / "vectors.bin").read_bytes())
            blob[7] ^= 0x01
            (target / "vectors.bin").write_bytes(bytes(blob))
            expected = "index file tampered: vectors.bin"
        elif planted == "entries":
            table = json.loads((target / "entries.json").read_text())
            table[0]["authorityId"] = "auth-Z"
            (target / "entries.json").write_text(
                json.dumps(table, sort_keys=True, separators=(",", ":")) + "\n"
            )
            expected = "index file tampered: entries.json"
        else:
            manifest = json.loads((target / "index-manifest.json").read_text())
            manifest["count"] = manifest["count"] - 1
            (target / "index-manifest.json").write_text(
                json.dumps(manifest, indent=2, sort_keys=True)
            )
            expected = "signature invalid"
        with pytest.raises(IndexCorrupt, match=expected):
            load_index(target, KEYRING)
    with pytest.raises(IndexCorrupt, match="unverifiable"):
        load_index(v1["index_dir"], None)
    v2 = world["versions"]["v2"]
    with pytest.raises(IndexBindingMismatch, match="was built by"):
        load_index(v1["index_dir"], KEYRING, expected_model_digest=v2["encoder"].artifact_digest)


def test_build_refuses_a_config_bound_to_another_model_or_corpus_and_needs_a_key(world, tmp_path):
    v1, v2 = world["versions"]["v1"], world["versions"]["v2"]
    binding = world["binding"]
    with pytest.raises(IndexBindingMismatch, match="not the configured model"):
        build_index(
            v2["encoder"], world["entries"], v1["config"], tmp_path / "x", KEYRING, binding=binding
        )
    wrong_corpus = replace(v1["config"], corpus_snapshot_digest="sha256:" + "0" * 64)
    with pytest.raises(IndexBindingMismatch, match="corpus snapshot"):
        build_index(
            v1["encoder"], world["entries"], wrong_corpus, tmp_path / "y", KEYRING, binding=binding
        )
    with pytest.raises(SigningRequired):
        build_index(
            v1["encoder"], world["entries"], v1["config"], tmp_path / "z", None, binding=binding
        )
    with pytest.raises(ValueError, match="empty"):
        build_index(v1["encoder"], [], v1["config"], tmp_path / "e", KEYRING, binding=binding)
    # an entry the verified release does not confirm refuses the build by name
    forged = replace(
        world["entries"][0],
        entry_id="fx-forged#S.secret",
        text="SECRET TEXT THAT WAS NEVER RELEASED OR RIGHTS-CLEARED",
        source_card_id="fx-not-in-any-manifest",
        source_card_digest="sha256:" + "ab" * 32,
        rights_source_id="nobody.granted",
    )
    with_forged = [*world["entries"], forged]
    cfg = replace(v1["config"], corpus_snapshot_digest=corpus_snapshot_digest(with_forged))
    with pytest.raises(IndexEntriesRefused, match="card-not-in-release:fx-not-in-any-manifest"):
        build_index(v1["encoder"], with_forged, cfg, tmp_path / "forged", KEYRING, binding=binding)
    assert not (tmp_path / "forged").exists()
    # and a loaded index refuses a table whose rows lost their binding
    import shutil

    shutil.copytree(v1["index_dir"], tmp_path / "stripped")
    table = json.loads((tmp_path / "stripped" / "entries.json").read_text())
    for row in table:
        row["releaseId"] = ""
    (tmp_path / "stripped" / "entries.json").write_text(
        json.dumps(table, sort_keys=True, separators=(",", ":"), ensure_ascii=False) + "\n"
    )
    with pytest.raises(IndexCorrupt, match=r"tampered: entries\.json"):
        load_index(tmp_path / "stripped", KEYRING)
    assert (
        "invalid:model_artifact_digest"
        in replace(v1["config"], model_artifact_digest="nope").validate()
    )


# ── Artifact bundle ─────────────────────────────────────────────────


def test_bundle_is_signed_complete_and_loads_only_when_every_binding_holds(world):
    v1 = world["versions"]["v1"]
    artifact = load_embed_artifact(v1["bundle_dir"], KEYRING)
    assert artifact.model_id == "aivo-embed"
    assert artifact.artifact_digest == v1["encoder"].artifact_digest
    assert artifact.receipt_digest == receipt_digest(v1["receipt"])
    assert set(artifact.manifest["files"]) == set(BUNDLE_FILES)
    assert artifact.manifest["signature"]["signer"] == "aivo_ml.embed.artifact"
    assert artifact.manifest["dataOrigin"] == "synthetic"
    assert artifact.index_builder_config() == v1["config"]
    assert pinned_version_issues(artifact, v1["manifest"]) == []
    with pytest.raises(ArtifactIntegrityError, match="unverifiable"):
        load_embed_artifact(v1["bundle_dir"], None)


def test_a_tampered_bundle_file_or_manifest_is_never_loaded(world, tmp_path):
    import shutil

    v1 = world["versions"]["v1"]
    for planted, expected in (
        ("scorecard.json", "tampered: scorecard.json"),
        ("model.bin", "tampered: model.bin"),
        ("bundle.json", "signature invalid"),
    ):
        target = tmp_path / planted.replace(".", "-")
        shutil.copytree(v1["bundle_dir"], target)
        if planted == "bundle.json":
            manifest = json.loads((target / planted).read_text())
            manifest["modelVersion"] = "9.9.9"
            (target / planted).write_text(json.dumps(manifest, indent=2, sort_keys=True))
        elif planted == "model.bin":
            blob = bytearray((target / planted).read_bytes())
            blob[3] ^= 0x10
            (target / planted).write_bytes(bytes(blob))
        else:
            doc = json.loads((target / planted).read_text())
            doc["results"][0]["status"] = "passed"
            (target / planted).write_text(json.dumps(doc, indent=2, sort_keys=True))
        with pytest.raises(ArtifactIntegrityError, match=expected):
            load_embed_artifact(target, KEYRING)


def test_write_refuses_an_unsigned_receipt_or_a_scorecard_for_another_artifact(world, tmp_path):
    v1, v2 = world["versions"]["v1"], world["versions"]["v2"]
    unsigned = {**v1["receipt"], "signature": None}
    with pytest.raises(ArtifactRefused, match="receipt-unsigned"):
        write_embed_artifact(
            v1["run"],
            unsigned,
            v1["scorecard"],
            v1["config"],
            v1["snapshot"],
            tmp_path / "a",
            KEYRING,
        )
    with pytest.raises(ArtifactRefused, match="scorecard-artifact-digest-differs-from-weights"):
        write_embed_artifact(
            v1["run"],
            v1["receipt"],
            v2["scorecard"],
            v1["config"],
            v1["snapshot"],
            tmp_path / "b",
            KEYRING,
        )
    with pytest.raises(ArtifactRefused, match="index-config-model-digest-differs-from-weights"):
        write_embed_artifact(
            v1["run"],
            v1["receipt"],
            v1["scorecard"],
            v2["config"],
            v1["snapshot"],
            tmp_path / "c",
            KEYRING,
        )
    with pytest.raises(SigningRequired):
        write_embed_artifact(
            v1["run"],
            v1["receipt"],
            v1["scorecard"],
            v1["config"],
            v1["snapshot"],
            tmp_path / "d",
            None,
        )
    failed = json.loads(json.dumps(v1["receipt"]))
    failed["run"]["status"] = "failed"
    with pytest.raises(ArtifactRefused, match="receipt:payload-digest-mismatch"):
        write_embed_artifact(
            v1["run"],
            failed,
            v1["scorecard"],
            v1["config"],
            v1["snapshot"],
            tmp_path / "e",
            KEYRING,
        )


# ── Pinning, binding, rollback ──────────────────────────────────────


def test_model_and_index_versions_are_pinned_together(world):
    v1, v2 = world["versions"]["v1"], world["versions"]["v2"]
    assert pinned_version_issues(v1["artifact"], v1["manifest"]) == []
    issues = pinned_version_issues(v1["artifact"], v2["manifest"])
    assert "index-model-artifact-digest-differs" in issues
    assert "index-builder-config-digest-differs" in issues
    assert "index-unsigned" in pinned_version_issues(
        v1["artifact"], {**v1["manifest"], "signature": None}
    )


def test_binding_goes_through_the_existing_ladder_and_never_reaches_a_traffic_stage(world):
    v1, v2 = world["versions"]["v1"], world["versions"]["v2"]
    payload = build_binding(
        v1["artifact"], v1["manifest"], "offline", activated_at="2026-09-02T00:00:00Z"
    )
    assert payload["stage"] == "offline" and payload["modelId"] == "aivo-embed"
    assert payload["gatewayRoute"] == "/v1/aivo-embed/vectors"
    assert payload["indexManifestDigest"] == v1["manifest"]["indexDigest"]
    assert payload["indexBuilderConfigDigest"] == v1["artifact"].index_builder_config_digest
    assert payload["receipt"]["signature"] and payload["scorecard"]["modelId"] == "aivo-embed"
    for stage in ("canary", "production", "staging"):
        with pytest.raises((ArtifactRefused, PromotionRefused)):
            build_binding(
                v1["artifact"], v1["manifest"], stage, activated_at="2026-09-02T00:00:00Z"
            )
    with pytest.raises(PromotionRefused, match="shadow-requires-offline-gate-evidence"):
        build_binding(v1["artifact"], v1["manifest"], "shadow", activated_at="2026-09-02T00:00:00Z")
    with pytest.raises(PromotionRefused, match="offline-gate-not-passed"):
        build_binding(
            v1["artifact"],
            v1["manifest"],
            "shadow",
            activated_at="2026-09-02T00:00:00Z",
            offline_gate_evidence=[{"gate": "retrieval_quality", "status": "HOLD"}],
        )
    with pytest.raises(ArtifactRefused, match="index-model-artifact-digest-differs"):
        build_binding(
            v1["artifact"], v2["manifest"], "offline", activated_at="2026-09-02T00:00:00Z"
        )


def test_rollback_only_to_a_prior_artifact_whose_index_is_its_own(world):
    v1, v2 = world["versions"]["v1"], world["versions"]["v2"]
    plan = rollback_plan(
        v2["bundle_dir"], v2["index_dir"], v1["bundle_dir"], v1["index_dir"], KEYRING
    )
    assert plan["from"]["artifactDigest"] == v2["encoder"].artifact_digest
    assert plan["to"] == {
        "modelVersion": "0.1.1-fixture",
        "artifactDigest": v1["encoder"].artifact_digest,
        "bundleDigest": v1["artifact"].bundle_digest,
        "indexDigest": v1["manifest"]["indexDigest"],
    }
    assert plan["pinned"] is True and len(plan["steps"]) == 4
    with pytest.raises(IndexBindingMismatch):
        rollback_plan(v2["bundle_dir"], v2["index_dir"], v1["bundle_dir"], v2["index_dir"], KEYRING)
    with pytest.raises(ArtifactRefused, match="previous-is-current"):
        rollback_plan(v1["bundle_dir"], v1["index_dir"], v1["bundle_dir"], v1["index_dir"], KEYRING)
    with pytest.raises(ArtifactIntegrityError):
        rollback_plan(v2["bundle_dir"], v2["index_dir"], v1["bundle_dir"], v1["index_dir"], None)

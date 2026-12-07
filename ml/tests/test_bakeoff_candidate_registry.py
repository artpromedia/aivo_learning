"""CC-29 — candidate registry validation, closed architecture / target-module
allowlists, coverage from index metadata, and the upstream recheck (offline,
static client; no network, no weights)."""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from aivo_ml.acquisition.approvals import APPROVAL_STATES
from aivo_ml.acquisition.candidate_registry import (
    LORA_TARGET_MODULE_ALLOWLIST,
    MODEL_TYPE_ARCHITECTURES,
    VISION_SUBTREE_MARKERS,
    load_registry,
    load_snapshot_document,
    pinned_manifest_digest,
    target_module_coverage,
    validate_candidate_record,
    validate_registry,
    validate_target_modules,
    validate_upstream_recheck_block,
)
from aivo_ml.acquisition.upstream_recheck import (
    APACHE_2_0_NORMALIZED_SHA256,
    StaticHubMetadataClient,
    WeightDownloadRefused,
    apache2_text_match,
    normalize_license_text,
    recheck_candidate,
    refuse_weight_download,
)
from aivo_ml.acquisition.video_layout import VIDEO_ARTIFACTS, video_layout_for_record
from aivo_ml.training.qlora import (
    ARCHITECTURE_TARGET_MODULE_CANDIDATES,
    VISION_SUBTREE_MARKERS as QLORA_VISION_MARKERS,
)

ML_ROOT = Path(__file__).resolve().parents[1]
REGISTRY = ML_ROOT / "acquisition-candidates"
THIRD_COMPARATOR_DRAFT = (
    ML_ROOT.parent
    / "docs/aivo-model-program/evidence/cc-29/third-comparator/qwen3-8b-base.candidate-draft.json"
)
REVISION = "b" * 40


# ── Committed registry ────────────────────────────────────────────────


def test_committed_registry_validates_clean():
    report = validate_registry(REGISTRY)
    assert report["valid"], report
    assert report["rejectedCandidates"] == []
    # 4 bake-off records (CC-29 pairs), 4 CC-38 records, and the OmniEdu challenger.
    assert len(report["records"]) == 9 + len(VIDEO_ARTIFACTS)
    # The evidence path is repo-relative, never a host directory.
    assert report["registryDir"] == "ml/acquisition-candidates"


def test_committed_records_are_paired_across_stages():
    records, issues = load_registry(REGISTRY)
    assert issues == []
    for slug, record in records.items():
        if record.get("pairedCandidate") is None:
            # Serving-track checkpoints and challengers are not one half
            # of a base/instruct pair.
            assert record["servingIntent"]["familyId"] in SERVING_FAMILIES, slug
            continue
        paired = records[record["pairedCandidate"]]
        assert paired["pairedCandidate"] == slug
        assert paired["trainingStage"] != record["trainingStage"]
        assert paired["architectureFamily"] == record["architectureFamily"]


SERVING_FAMILIES = {"aivo-tutor", "aivo-reasoner", "aivo-video"}
SERVING_RECORDS = {
    "qwen3.5-35b-a3b": ("aivo-tutor", "default-tutoring", "bf16", "qwen3_5_moe"),
    "qwen3.5-35b-a3b-fp8": ("aivo-tutor", "default-tutoring", "fp8", "qwen3_5_moe"),
    "qwen3.8-27b": ("aivo-reasoner", "advanced-reasoning", "bf16", "qwen3_5"),
    "qwen3.8-27b-fp8": ("aivo-reasoner", "advanced-reasoning", "fp8", "qwen3_5"),
}


def test_committed_serving_track_records_are_pinned_unverified_and_unsigned():
    """CC-38 / ADR 0024: the four dual-model serving candidates are registered
    with pinned revisions and LFS-pinned weight digests, carry an explicit
    servingIntent, and assert NOTHING a human has not signed. Three snapshots
    were acquired through the receipted rails on 2026-09-09 (tutor FP8, the
    reasoner, and the bf16 parity reference). The committed RECORD always
    stays metadata_unverified — the ladder lives in the signed snapshot, whose
    state is whatever its verified rungs support (qwen3.8-27b: security +
    legal signed 2026-09-13). The fp8 reasoner variant was not acquired at all."""
    records, issues = load_registry(REGISTRY)
    assert issues == []
    for slug, (family, pool, precision, arch) in SERVING_RECORDS.items():
        record = records[slug]
        assert record["pairedCandidate"] is None, slug
        assert record["trainingStage"] == "post_trained", slug
        assert record["architectureFamily"] == arch, slug
        assert record["approvalState"] == "metadata_unverified", slug
        assert record["metadataVerified"] is False, slug
        assert record["licenseIdentifier"] == "unverified", slug
        intent = record["servingIntent"]
        assert intent == {
            "familyId": family,
            "pool": pool,
            "precision": precision,
            "role": intent["role"],
            "identityKind": "approved_stock",
        }, slug
        assert record["upstreamWeightFormat"] == precision, slug
        assert re.fullmatch(r"[0-9a-f]{40}", record["revision"]), slug
        recheck = record["upstreamRecheck"]
        assert recheck["status"] == "PASS", slug
        assert recheck["weightsDownloaded"] is False, slug
        assert recheck["weightFilesDigestPinned"] is True, slug
        assert recheck["config"]["quantizationConfig"] is (
            None if precision == "bf16" else recheck["config"]["quantizationConfig"]
        ), slug
        if precision == "fp8":
            assert recheck["config"]["quantizationConfig"]["quantMethod"] == "fp8", slug
        # the record asserts nothing: the snapshot's state is exactly what its
        # signed rungs support (structurally: one rung per state advanced,
        # distinct reviewers), never more
        snapshot = load_snapshot_document(slug)
        if slug == "qwen3.8-27b-fp8":
            assert snapshot is None, slug  # deliberately not acquired
        else:
            assert snapshot is not None, slug
            rungs = snapshot.get("approvals") or []
            assert snapshot["approvalState"] == APPROVAL_STATES[len(rungs)], slug
            assert len({r["reviewer"] for r in rungs}) == len(rungs), slug
            assert snapshot["upstreamCommit"] == record["revision"], slug


def test_committed_records_pin_every_weight_shard_from_lfs_metadata():
    """The recheck pins upstream weight digests WITHOUT downloading them."""
    records, _ = load_registry(REGISTRY)
    for slug, record in records.items():
        if video_layout_for_record(record) is not None and record.get("revision") is None:
            assert "upstreamRecheck" not in record
            continue
        block = record["upstreamRecheck"]
        assert block["weightsDownloaded"] is False, slug
        assert block["weightFilesDigestPinned"] is True, slug
        assert block["pinnedRevision"] == record["revision"]
        assert isinstance(block["pinnedRevisionIsHead"], bool)
        rows = block["fileManifestPinned"]
        shards = [r for r in rows if r["path"].endswith(".safetensors")]
        assert shards, slug
        for row in shards:
            assert row["digestSource"] == "lfs-pointer", (slug, row["path"])
            assert len(row["sha256"]) == 64
        assert block["pinnedManifestDigest"] == pinned_manifest_digest(rows)
        assert validate_upstream_recheck_block(block, record) == []


def test_recheck_cross_check_matches_the_acquired_snapshots_byte_for_byte():
    """Every file the Prompt-02 acquisition froze hashes to what upstream
    metadata now pins at the same revision — no drift, no mismatch."""
    records, _ = load_registry(REGISTRY)
    checked = 0
    for slug, record in records.items():
        snapshot = load_snapshot_document(slug)
        if snapshot is None:
            continue
        cross = record["upstreamRecheck"]["snapshotCrossCheck"]
        assert cross["revisionMatches"] is True
        assert cross["filesMismatched"] == [], slug
        assert cross["snapshotFilesWithoutUpstreamDigest"] == [], slug
        assert set(cross["filesMatched"]) == {r["path"] for r in snapshot["fileManifest"]}
        checked += 1
    # the two Prompt-02 bake-off bases + the three ADR 0024 serving snapshots
    # + the omni-edu-9b evaluation-only challenger
    assert checked == 6


def test_committed_rechecks_record_the_material_findings():
    records, _ = load_registry(REGISTRY)
    qwen = records["qwen3.5-9b-base"]["upstreamRecheck"]
    coverage = qwen["safetensorsIndex"]["targetModuleCoverage"]
    assert coverage["verdict"] == "partial"
    assert coverage["languageLayersTotal"] == 32
    assert coverage["layersWithAttentionTargets"] == 8
    assert len(coverage["linearAttentionLayers"]) == 24
    assert "linear_attn.in_proj_qkv" in coverage["unadaptedLanguageProjectionKinds"]
    assert coverage["auxiliaryModulesExcluded"] > 0  # the mtp head
    ministral = records["ministral-3-8b-base-2512"]["upstreamRecheck"]
    assert ministral["safetensorsIndex"]["targetModuleCoverage"]["verdict"] == "full"
    assert ministral["safetensorsIndex"]["targetModuleCoverage"]["languageLayersTotal"] == 34
    instruct = records["ministral-3-8b-instruct-2512"]["upstreamRecheck"]
    assert instruct["config"]["quantizationConfig"]["quantMethod"] == "fp8"
    assert instruct["safetensorsIndex"]["weightScaleTensors"] > 0
    assert instruct["tokenizer"]["chatTemplateLocation"] == "chat_template.jinja"
    assert instruct["tokenizer"]["chatTemplateFileAcquirableUnderPolicy"] is False
    assert instruct["tokenizer"]["mistralNativeTokenizerPresent"] is True
    assert instruct["tokenizer"]["tokenizerClass"] == "TokenizersBackend"
    assert instruct["tokenizer"]["tokenizerClassReviewed"] is True
    qwen_instruct = records["qwen3.5-9b"]["upstreamRecheck"]
    assert qwen_instruct["tokenizer"]["chatTemplateIdenticalInBothLocations"] is True
    for slug in ("qwen3.5-9b-base", "qwen3.5-9b"):
        lic = records[slug]["upstreamRecheck"]["license"]["licenseFile"]
        assert lic["matchesCanonicalApache2"] is True, slug
        assert lic["copyrightLine"].startswith("Copyright 2026 Alibaba Cloud")
    for slug in ("ministral-3-8b-base-2512", "ministral-3-8b-instruct-2512"):
        lic = records[slug]["upstreamRecheck"]["license"]
        assert lic["licenseFile"] is None
        assert lic["licenseRoleSatisfiedBy"] == "model-card-front-matter-declaration"


def test_committed_snapshot_listings_classify_into_the_runtime_file_set():
    """CC-10's runtime classifier over the REAL acquired listings: before CC-29
    the Qwen shard naming (model.safetensors-NNNNN-of-NNNNN.safetensors) and the
    VLM processor configs were 'unexpected' and the Pod gate would have refused
    the very snapshot the ladder cleared."""
    from aivo_ml.acquisition.weights_validation import classify_runtime_file

    # weight-shard census per acquired snapshot (from each fileManifest)
    expected_shards = {
        "qwen3.5-9b-base": 4,
        "ministral-3-8b-base-2512": 4,
        "qwen3.5-35b-a3b-fp8": 14,
        "qwen3.5-35b-a3b": 14,
        "qwen3.8-27b": 18,
        "omni-edu-9b": 1,
    }
    records, _ = load_registry(REGISTRY)
    checked = 0
    for slug in records:
        snapshot = load_snapshot_document(slug)
        if snapshot is None:
            continue
        roles = {
            row["path"]: classify_runtime_file(row["path"]) for row in snapshot["fileManifest"]
        }
        assert "unexpected" not in roles.values(), {
            p: r for p, r in roles.items() if r == "unexpected"
        }
        assert sum(r == "weight" for r in roles.values()) == expected_shards[slug], slug
        if expected_shards[slug] > 1:
            assert roles["model.safetensors.index.json"] == "weight-index"
        else:
            # a single unsharded model.safetensors ships no index
            assert roles["model.safetensors"] == "weight", slug
            assert "model.safetensors.index.json" not in roles, slug
        checked += 1
    assert checked == 6
    # The widening is exactly the optional `.safetensors` infix; nothing else.
    assert classify_runtime_file("model.safetensors-00001-of-00004.safetensors") == "weight"
    assert classify_runtime_file("weights-00001-of-00004.safetensors") == "unexpected"
    assert classify_runtime_file("model.safetensors-1-of-4.safetensors") == "unexpected"
    assert classify_runtime_file("chat_template.jinja") == "tokenizer"
    assert classify_runtime_file("custom_template.jinja") == "unexpected"


# ── Closed allowlists ─────────────────────────────────────────────────


def test_target_module_allowlist_is_in_parity_with_the_training_map():
    assert LORA_TARGET_MODULE_ALLOWLIST == ARCHITECTURE_TARGET_MODULE_CANDIDATES
    assert VISION_SUBTREE_MARKERS == QLORA_VISION_MARKERS
    assert set(MODEL_TYPE_ARCHITECTURES) == set(LORA_TARGET_MODULE_ALLOWLIST)


def test_the_reviewed_qwen3_entry_unblocks_the_deferred_third_comparator():
    """CC-29 owner decision: ``Qwen/Qwen3-8B-Base`` (model_type ``qwen3``,
    ``Qwen3ForCausalLM``, dense text-only) was deferred solely for want of
    a reviewed map entry. Both maps now carry it, in parity, and the draft
    record CC-29 left beside its evaluation validates against them."""
    dense = ("q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj")
    assert MODEL_TYPE_ARCHITECTURES["qwen3"] == ("Qwen3ForCausalLM",)
    assert LORA_TARGET_MODULE_ALLOWLIST["qwen3"] == dense
    assert ARCHITECTURE_TARGET_MODULE_CANDIDATES["qwen3"] == dense
    assert validate_target_modules("qwen3", dense) == []
    draft = json.loads(THIRD_COMPARATOR_DRAFT.read_text())
    assert draft["architectureFamily"] == "qwen3"
    assert draft["architectureFamilyProvenance"]["architectures"] == ["Qwen3ForCausalLM"]
    assert validate_candidate_record(draft, "qwen3-8b-base.json") == []
    # still a draft: nothing here registers it — the committed registry is unchanged
    assert not (REGISTRY / "qwen3-8b-base.json").exists()
    # a Qwen3 checkpoint presented under another family, or a Qwen2/Qwen3.5
    # class under `qwen3`, is still refused
    assert any(
        i.startswith("unsupported-architecture:'Qwen2ForCausalLM'")
        for i in validate_candidate_record(
            {
                **draft,
                "architectureFamilyProvenance": {
                    **draft["architectureFamilyProvenance"],
                    "architectures": ["Qwen2ForCausalLM"],
                },
            }
        )
    )


@pytest.mark.parametrize("family", ["ministral_3", "qwen3.5", "QWEN3_5", "gemma3", ""])
def test_invented_architecture_family_is_refused(family):
    record = json.loads((REGISTRY / "qwen3.5-9b-base.json").read_text())
    record["architectureFamily"] = family
    issues = validate_candidate_record(record, "qwen3.5-9b-base.json")
    assert any(i.startswith("unknown-architecture-family") for i in issues), issues


def test_unsupported_architecture_class_is_refused():
    record = json.loads((REGISTRY / "ministral-3-8b-base-2512.json").read_text())
    record["architectureFamilyProvenance"]["architectures"] = ["Ministral3ForCausalLM"]
    issues = validate_candidate_record(record, "ministral-3-8b-base-2512.json")
    assert any(i.startswith("unsupported-architecture:'Ministral3ForCausalLM'") for i in issues)


def test_family_must_match_the_declared_model_type():
    record = json.loads((REGISTRY / "qwen3.5-9b.json").read_text())
    record["architectureFamilyProvenance"]["declaredModelType"] = "qwen2"
    issues = validate_candidate_record(record, "qwen3.5-9b.json")
    assert any("!=declaredModelType" in i for i in issues)


def test_target_modules_outside_the_allowlist_are_refused():
    assert (
        validate_target_modules(
            "qwen3_5", ["q_proj", "model.language_model.layers.3.self_attn.k_proj"]
        )
        == []
    )
    issues = validate_target_modules("qwen3_5", ["q_proj", "lora_magic"])
    assert any("target-module-not-allowlisted:qwen3_5:lora_magic" in i for i in issues)
    assert validate_target_modules("ministral_3", ["q_proj"])[0].startswith(
        "unknown-architecture-family"
    )
    assert validate_target_modules("llama", []) == ["no-target-modules-requested"]


def test_record_level_target_modules_and_vision_flag_are_gated():
    record = json.loads((REGISTRY / "qwen3.5-9b-base.json").read_text())
    record["qloraTargetModules"] = ["q_proj", "in_proj_qkv"]
    record["adaptVisionTower"] = True
    issues = validate_candidate_record(record, "qwen3.5-9b-base.json")
    assert any("target-module-not-allowlisted:qwen3_5:in_proj_qkv" in i for i in issues)
    assert any(i.startswith("adaptVisionTower:true") for i in issues)


def test_committed_record_never_asserts_an_acquisition_or_a_reviewed_licence():
    record = json.loads((REGISTRY / "qwen3.5-9b-base.json").read_text())
    record["capturedFromSnapshot"]["snapshotId"] = "snap-forged"
    record["licenseIdentifier"] = "apache-2.0"
    record["approvalState"] = "approved_for_adaptation"
    record["metadataVerified"] = True
    issues = validate_candidate_record(record, "qwen3.5-9b-base.json")
    assert any("capturedFromSnapshot.snapshotId:asserted" in i for i in issues)
    assert any(i.startswith("licenseIdentifier:asserted") for i in issues)
    assert any(i.startswith("approvalState:'approved_for_adaptation'") for i in issues)
    assert any(i.startswith("metadataVerified") for i in issues)


@pytest.mark.parametrize(
    "bad", ["main", "v1", "68c46c4b", "68C46C4B3498877F3EF123C856ECFDE50C39F404"]
)
def test_unpinned_revision_in_a_record_is_refused(bad):
    record = json.loads((REGISTRY / "qwen3.5-9b-base.json").read_text())
    record["revision"] = bad
    record["upstreamRecheck"]["pinnedRevision"] = bad
    issues = validate_candidate_record(record, "qwen3.5-9b-base.json")
    assert any("mutable-revision" in i or "missing-revision" in i for i in issues)


def test_rejected_registry_state_is_a_valid_terminal_state_and_reported():
    record = json.loads((REGISTRY / "qwen3.5-9b-base.json").read_text())
    record["approvalState"] = "rejected"
    assert validate_candidate_record(record, "qwen3.5-9b-base.json") == []


def test_upstream_recheck_block_refuses_gating_taint_and_tamper():
    record = json.loads((REGISTRY / "ministral-3-8b-base-2512.json").read_text())
    block = json.loads(json.dumps(record["upstreamRecheck"]))
    block["gated"] = "manual"
    block["fileManifestPinned"].append(
        {
            "path": "original/consolidated.00.pth",
            "byteSize": 1,
            "sha256": None,
            "digestSource": "not-obtainable-without-download",
        }
    )
    issues = validate_upstream_recheck_block(block, record)
    assert any(i.startswith("upstreamRecheck:gated-repository") for i in issues)
    assert any("pinned-listing-taints-acquisition" in i for i in issues)
    assert "upstreamRecheck:pinnedManifestDigest-mismatch" in issues
    tampered = json.loads(json.dumps(record["upstreamRecheck"]))
    tampered["fileManifestPinned"][0]["sha256"] = "0" * 64
    assert "upstreamRecheck:pinnedManifestDigest-mismatch" in validate_upstream_recheck_block(
        tampered, record
    )


def test_pairing_must_be_reciprocal_and_cross_stage(tmp_path):
    records, _ = load_registry(REGISTRY)
    base = records["qwen3.5-9b-base"]
    other = records["ministral-3-8b-base-2512"]
    base = json.loads(json.dumps(base))
    base["pairedCandidate"] = "ministral-3-8b-base-2512"
    other = json.loads(json.dumps(other))
    other["pairedCandidate"] = "ministral-3-8b-instruct-2512"
    (tmp_path / "qwen3.5-9b-base.json").write_text(json.dumps(base))
    (tmp_path / "ministral-3-8b-base-2512.json").write_text(json.dumps(other))
    report = validate_registry(tmp_path)
    assert not report["valid"]
    cross = " ".join(report["crossRecordIssues"])
    assert "pairedCandidate-same-stage" in cross
    assert "pairedCandidate-not-reciprocal" in cross
    assert "pairedCandidate-missing:ministral-3-8b-instruct-2512" in cross


# ── Coverage from tensor names ────────────────────────────────────────


def _dense_names(layers=3, prefix="model.language_model.layers"):
    names = []
    for layer in range(layers):
        for proj in ("q_proj", "k_proj", "v_proj", "o_proj"):
            names.append(f"{prefix}.{layer}.self_attn.{proj}.weight")
        for proj in ("gate_proj", "up_proj", "down_proj"):
            names.append(f"{prefix}.{layer}.mlp.{proj}.weight")
        names.append(f"{prefix}.{layer}.input_layernorm.weight")
    return names


def test_target_module_coverage_dense_checkpoint_is_full():
    report = target_module_coverage(_dense_names(), "mistral3")
    assert report["verdict"] == "full", report["issues"]
    assert report["languageLayersTotal"] == 3
    assert report["layersWithoutAttentionTargets"] == []
    assert all("." in n for n in report["targetModules"])


def test_target_module_coverage_hybrid_linear_attention_is_partial():
    """Shaped like Qwen3.5: attention every 4th layer, Gated DeltaNet
    elsewhere, an mtp head reusing the projection names, a vision tower."""
    names = []
    for layer in range(4):
        prefix = f"model.language_model.layers.{layer}"
        if layer == 3:
            for proj in ("q_proj", "k_proj", "v_proj", "o_proj"):
                names.append(f"{prefix}.self_attn.{proj}.weight")
        else:
            for proj in ("in_proj_qkv", "in_proj_z", "in_proj_a", "in_proj_b", "out_proj"):
                names.append(f"{prefix}.linear_attn.{proj}.weight")
            names.append(f"{prefix}.linear_attn.conv1d.weight")
            names.append(f"{prefix}.linear_attn.A_log")
        for proj in ("gate_proj", "up_proj", "down_proj"):
            names.append(f"{prefix}.mlp.{proj}.weight")
    names += ["mtp.layers.0.self_attn.q_proj.weight", "mtp.layers.0.mlp.up_proj.weight"]
    names += ["model.visual.blocks.0.attn.q_proj.weight", "model.visual.merger.up_proj.weight"]
    report = target_module_coverage(names, "qwen3_5")
    assert report["verdict"] == "partial"
    assert report["languageLayersTotal"] == 4
    assert report["layersWithAttentionTargets"] == 1
    assert report["layersWithoutAttentionTargets"] == [0, 1, 2]
    assert report["linearAttentionLayers"] == [0, 1, 2]
    assert "linear_attn.in_proj_qkv" in report["unadaptedLanguageProjectionKinds"]
    assert report["auxiliaryModulesExcluded"] == 2
    assert report["visionModulesExcluded"] == 2
    assert not any("mtp" in n or "visual" in n for n in report["targetModules"])
    assert any("layers-without-attention-target:3/4" in i for i in report["issues"])


def test_vision_tower_is_excluded_by_default_and_opt_in_is_recorded():
    names = [*_dense_names(1), "model.visual.blocks.0.attn.q_proj.weight"]
    default = target_module_coverage(names, "qwen3_5")
    assert default["visionModulesExcluded"] == 1 and default["visionTowerAdapted"] is False
    opted = target_module_coverage(names, "qwen3_5", adapt_vision_tower=True)
    assert opted["visionModulesExcluded"] == 0 and opted["visionTowerAdapted"] is True
    assert any("visual" in n for n in opted["targetModules"])


def test_unknown_family_has_no_coverage():
    report = target_module_coverage(_dense_names(), "ministral_3")
    assert report["verdict"] == "none" and report["targetModules"] == []


# ── Upstream recheck (static client, no network) ──────────────────────

REPO = "Acme/Tiny"
LFS_SHA = "a" * 64


def _client(**overrides):
    info = {
        REPO: {
            "sha": REVISION,
            "gated": False,
            "private": False,
            "disabled": False,
            "lastModified": "2026-01-01T00:00:00.000Z",
            "cardData": {"license": "apache-2.0"},
            "tags": ["license:apache-2.0"],
            "safetensors": {"parameters": {"BF16": 10}, "total": 10},
        }
    }
    config = {
        "architectures": ["MistralForCausalLM"],
        "model_type": "mistral",
        "max_position_embeddings": 32768,
        "num_hidden_layers": 1,
        "hidden_size": 8,
        "num_attention_heads": 2,
        "num_key_value_heads": 1,
        "vocab_size": 16,
        "transformers_version": "4.57.0",
    }
    tok_cfg = {"tokenizer_class": "LlamaTokenizerFast", "chat_template": "{{ messages }}"}
    index = {
        "metadata": {"total_size": 10},
        "weight_map": {
            "model.layers.0.self_attn.q_proj.weight": "model-00001-of-00001.safetensors",
            "model.layers.0.mlp.up_proj.weight": "model-00001-of-00001.safetensors",
        },
    }
    readme = "---\nlicense: apache-2.0\n---\n# Tiny\nThis model is licensed under the Apache 2.0 License.\n"
    files = {
        (REPO, REVISION, "config.json"): json.dumps(config).encode(),
        (REPO, REVISION, "tokenizer_config.json"): json.dumps(tok_cfg).encode(),
        (REPO, REVISION, "model.safetensors.index.json"): json.dumps(index).encode(),
        (REPO, REVISION, "README.md"): readme.encode(),
    }
    tree = [
        {
            "type": "file",
            "path": "config.json",
            "size": len(files[(REPO, REVISION, "config.json")]),
            "oid": "1",
        },
        {
            "type": "file",
            "path": "tokenizer_config.json",
            "size": len(files[(REPO, REVISION, "tokenizer_config.json")]),
            "oid": "2",
        },
        {
            "type": "file",
            "path": "model.safetensors.index.json",
            "size": len(files[(REPO, REVISION, "model.safetensors.index.json")]),
            "oid": "3",
        },
        {"type": "file", "path": "README.md", "size": len(readme.encode()), "oid": "4"},
        {
            "type": "file",
            "path": "tokenizer.json",
            "size": 5000,
            "oid": "5",
            "lfs": {"oid": "c" * 64, "size": 5000},
        },
        {
            "type": "file",
            "path": "model-00001-of-00001.safetensors",
            "size": 10**9,
            "oid": "6",
            "lfs": {"oid": LFS_SHA, "size": 10**9},
        },
    ]
    if overrides.get("extra_tree"):
        tree.extend(overrides["extra_tree"])
    if overrides.get("info"):
        info[REPO].update(overrides["info"])
    if overrides.get("files"):
        files.update({(REPO, REVISION, k): v for k, v in overrides["files"].items()})
    return StaticHubMetadataClient(info, {(REPO, REVISION): tree}, files)


def _record(**overrides):
    record = {
        "specVersion": 2,
        "candidateSlug": "tiny",
        "modelRef": f"hf:{REPO}",
        "provider": "huggingface",
        "revision": REVISION,
        "displayName": "Tiny",
        "architectureFamily": "mistral",
        "modelType": "dense_causal_lm",
        "trainingStage": "base",
        "evaluationTrack": "base_bakeoff",
        "parameterCountM": None,
        "contextLength": 32768,
        "tokenizerRef": "LlamaTokenizerFast",
        "licenseIdentifier": "unverified",
        "approvalState": "metadata_unverified",
        "metadataVerified": False,
        "upstreamDeclaredLicense": "apache-2.0",
        "revisionProvenance": {"resolvedFrom": "https://huggingface.co/api/models/Acme/Tiny"},
        "architectureFamilyProvenance": {
            "declaredModelType": "mistral",
            "architectures": ["MistralForCausalLM"],
        },
    }
    record.update(overrides)
    return record


def test_recheck_pins_weights_from_lfs_and_hashes_metadata_without_downloading():
    client = _client()
    result = recheck_candidate(_record(), client, now=lambda: "2026-09-02T00:00:00Z")
    assert result["status"] == "PASS", result["issues"]
    assert result["weightsDownloaded"] is False
    assert result["pinnedRevisionIsHead"] is True
    rows = {r["path"]: r for r in result["fileManifestPinned"]}
    assert rows["model-00001-of-00001.safetensors"]["sha256"] == LFS_SHA
    assert rows["model-00001-of-00001.safetensors"]["digestSource"] == "lfs-pointer"
    assert rows["config.json"]["digestSource"] == "fetched-metadata-file"
    assert rows["tokenizer.json"]["digestSource"] == "lfs-pointer"
    assert "model-00001-of-00001.safetensors" not in client.fetched
    assert result["weightFilesDigestPinned"] is True
    assert result["config"]["modelType"] == "mistral"
    assert result["safetensorsIndex"]["targetModuleCoverage"]["verdict"] == "full"
    assert result["tokenizer"]["chatTemplateLocation"] == "tokenizer_config.json"
    assert result["license"]["licenseRoleSatisfiedBy"] == "model-card-front-matter-declaration"
    assert result["driftFindings"] == []
    assert result["pinnedManifestDigest"] == pinned_manifest_digest(result["fileManifestPinned"])


def test_recheck_reports_drift_head_movement_and_gating():
    client = _client(info={"sha": "f" * 40, "gated": "manual"})
    result = recheck_candidate(
        _record(architectureFamily="llama", contextLength=4096, tokenizerRef="Qwen2Tokenizer"),
        client,
        now=lambda: "2026-09-02T00:00:00Z",
    )
    assert result["status"] == "FAIL"
    assert result["pinnedRevisionIsHead"] is False
    assert any(i.startswith("gated-repository") for i in result["issues"])
    drift = " ".join(result["driftFindings"])
    assert "architectureFamily:'llama'!=model_type:'mistral'" in drift
    assert "contextLength:4096!=max_position_embeddings:32768" in drift
    assert "tokenizerRef:'Qwen2Tokenizer'!='LlamaTokenizerFast'" in drift
    assert "upstream-head-moved" in drift


def test_recheck_refuses_tainting_listing_and_remote_code():
    client = _client(
        extra_tree=[
            {"type": "file", "path": "original/consolidated.00.pth", "size": 1, "oid": "9"}
        ],
        files={
            "config.json": json.dumps(
                {"model_type": "mistral", "auto_map": {"AutoModel": "x.Y"}}
            ).encode()
        },
    )
    result = recheck_candidate(_record(), client, now=lambda: "2026-09-02T00:00:00Z")
    assert result["status"] == "FAIL"
    assert any("listing-taints-acquisition" in i and "pth" in i for i in result["issues"])
    assert any(i.startswith("remote-code-required:config.json") for i in result["issues"])


def test_recheck_client_structurally_refuses_weight_downloads():
    client = _client()
    with pytest.raises(WeightDownloadRefused):
        client.raw_file(REPO, REVISION, "model-00001-of-00001.safetensors", 10**9)
    with pytest.raises(WeightDownloadRefused):
        refuse_weight_download("weights.zip")
    with pytest.raises(WeightDownloadRefused):
        refuse_weight_download("pytorch_model.bin")
    refuse_weight_download("config.json")  # metadata is fine


def test_recheck_cross_checks_an_acquired_snapshot_and_detects_a_mismatch():
    client = _client()
    good = {
        "snapshotId": "snap-x",
        "immutableRevision": REVISION,
        "fileManifest": [{"path": "model-00001-of-00001.safetensors", "sha256": LFS_SHA}],
    }
    result = recheck_candidate(_record(), client, now=lambda: "2026-09-02T00:00:00Z", snapshot=good)
    assert result["status"] == "PASS"
    assert result["snapshotCrossCheck"]["filesMatched"] == ["model-00001-of-00001.safetensors"]
    bad = {
        **good,
        "fileManifest": [{"path": "model-00001-of-00001.safetensors", "sha256": "d" * 64}],
    }
    result = recheck_candidate(_record(), client, now=lambda: "2026-09-02T00:00:00Z", snapshot=bad)
    assert result["status"] == "FAIL"
    assert "snapshot-file-digest-mismatch:model-00001-of-00001.safetensors" in result["issues"]


def test_recheck_unreachable_revision_fails_closed():
    client = StaticHubMetadataClient({REPO: {"sha": REVISION}}, {}, {})
    result = recheck_candidate(_record(), client, now=lambda: "2026-09-02T00:00:00Z")
    assert result["status"] == "FAIL"
    assert any(i.startswith("pinned-revision-unreachable") for i in result["issues"])


def test_license_normalisation_is_crlf_and_copyright_insensitive():
    a = "   Apache License\n   Version 2.0\n\n   Copyright [yyyy] [name of copyright owner]\n   text  \n\n"
    b = "   Apache License\r\n   Version 2.0\r\n\r\n   Copyright 2026 Alibaba Cloud\r\n   text\r\n"
    assert normalize_license_text(a) == normalize_license_text(b)
    match = apache2_text_match(b)
    assert match["copyrightLine"] == "Copyright 2026 Alibaba Cloud"
    assert match["matchesCanonicalApache2"] is False  # a fragment is not the licence
    assert match["canonicalNormalizedSha256"] == APACHE_2_0_NORMALIZED_SHA256

"""Release-family identity (CC-28): six families that cannot be confused by
manifest kind, storage prefix, principal or record kind; type-level
refusal of incompatible requests; the local object store's rules.

Every fixture is SYNTHETIC (tests/fixtures/release).
"""

from __future__ import annotations

import hashlib
import sys
from dataclasses import replace
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "release"))

from release_testkit import fixture_request

from aivo_ml.corpus.manifest import CORPUS_MANIFEST_KIND, CorpusManifest
from aivo_ml.corpus.release_families import (
    INTERACTION_RESEARCH_IDENTITY,
    RELEASE_FAMILIES,
    RELEASE_FAMILY_IDS,
    RELEASE_STORE_IDENTITIES,
    CrossFamilyRefused,
    IncompatibleRelease,
    LocalReleaseObjectStore,
    RealObjectStoreUnavailable,
    ReleasePrincipal,
    ShardCorrupt,
    compatibility_issues,
    family_for_key,
    family_key,
    family_separation_issues,
    open_release_store,
    principal_for_family,
    validate_family_key,
)
from aivo_ml.evals.registry import STORE_IDENTITIES, store_kind_for_key

SHA = hashlib.sha256(b"shard").hexdigest()
MSHA = hashlib.sha256(b"manifest").hexdigest()


# ── Identity separation ──────────────────────────────────────────────


def test_six_families_with_distinct_manifest_kinds_prefixes_record_kinds_and_principals():
    assert set(RELEASE_FAMILY_IDS) == {
        "curriculum_reference_graph",
        "aivo_educore_sft",
        "aivo_embed_pairs",
        "aivo_kt_event_sequences",
        "aivo_policy_logged_decisions",
        "evaluation_only_suites",
    }
    assert family_separation_issues() == []
    kinds = {f.manifest_kind for f in RELEASE_FAMILIES.values()}
    assert len(kinds) == 6 and CORPUS_MANIFEST_KIND not in kinds
    prefixes = {f.key_prefix for f in RELEASE_FAMILIES.values()}
    assert len(prefixes) == 6
    by_class = {f.purpose_class: f.principal_rw for f in RELEASE_FAMILIES.values()}
    assert len(set(by_class.values())) == 4


def test_reference_training_interaction_and_evaluation_data_live_behind_different_principals():
    reference = RELEASE_FAMILIES["curriculum_reference_graph"]
    training = RELEASE_FAMILIES["aivo_educore_sft"]
    interaction = RELEASE_FAMILIES["aivo_kt_event_sequences"]
    evaluation = RELEASE_FAMILIES["evaluation_only_suites"]
    principals = {
        reference.principal_rw,
        training.principal_rw,
        interaction.principal_rw,
        evaluation.principal_rw,
    }
    assert len(principals) == 4
    # The generative training principal can never read interaction data; the
    # interaction prefix belongs to the fifth store, declared upstream.
    assert store_kind_for_key(interaction.key_prefix + "x") == "interaction_research"
    assert INTERACTION_RESEARCH_IDENTITY is STORE_IDENTITIES["interaction_research"]
    assert training.principal_rw not in (
        INTERACTION_RESEARCH_IDENTITY.principal_rw,
        INTERACTION_RESEARCH_IDENTITY.principal_ro,
    )
    # The CC-22 store kinds keep their identities; the fifth is disjoint.
    assert set(RELEASE_STORE_IDENTITIES) == set(STORE_IDENTITIES)
    for kind, identity in STORE_IDENTITIES.items():
        assert RELEASE_STORE_IDENTITIES[kind] is identity
        if kind == "interaction_research":
            continue
        assert not set(identity.credential_env) & set(INTERACTION_RESEARCH_IDENTITY.credential_env)


def test_a_reference_graph_manifest_and_a_training_manifest_differ_by_digest_not_convention():
    request = fixture_request("aivo_educore_sft")
    training = request.manifest
    as_reference = replace(
        training, manifest_kind=RELEASE_FAMILIES["curriculum_reference_graph"].manifest_kind
    )
    assert training.digest() != as_reference.digest()
    assert training.to_dict()["manifestKind"] == training.manifest_kind
    # The default kind is not serialised: historical digests are unchanged.
    plain = CorpusManifest(name="x", version="1", sources=training.sources)
    assert "manifestKind" not in plain.to_dict()
    assert CorpusManifest.from_dict(plain.to_dict()).manifest_kind == CORPUS_MANIFEST_KIND
    assert CorpusManifest.from_dict(training.to_dict()).manifest_kind == training.manifest_kind
    assert any(
        i.startswith("invalid-manifest-kind") for i in replace(plain, manifest_kind="").validate()
    )


# ── Keys and principals ──────────────────────────────────────────────


@pytest.mark.parametrize("family_id", RELEASE_FAMILY_IDS)
def test_family_keys_are_content_addressed_under_their_own_prefix(family_id):
    family = RELEASE_FAMILIES[family_id]
    key = family_key(family, "fx-ds", MSHA, SHA, "train-00000.jsonl")
    assert key.startswith(family.key_prefix)
    assert validate_family_key(key, family) == []
    assert family_for_key(key) is family
    for other_id in RELEASE_FAMILY_IDS:
        if other_id != family_id:
            issues = validate_family_key(key, RELEASE_FAMILIES[other_id])
            assert issues and issues[0].startswith("key-belongs-to-family:" + family_id)


def test_family_keys_refuse_mutable_segments_and_missing_digests():
    family = RELEASE_FAMILIES["aivo_educore_sft"]
    assert "no-content-digest-in-key" in validate_family_key(
        f"{family.key_prefix}fx-ds/{MSHA}/notadigest/train.jsonl", family
    )
    assert "mutable-segment:latest" in validate_family_key(
        f"{family.key_prefix}latest/{MSHA}/{SHA}/train.jsonl", family
    )
    assert validate_family_key("released-shards/other/x/y/z", family)[0].startswith(
        "key-outside-every-family"
    )
    with pytest.raises(ValueError, match="invalid key"):
        family_key(family, "Bad Name", MSHA, SHA, "x")


def test_principals_are_the_store_identities_and_nothing_else():
    training = RELEASE_FAMILIES["aivo_educore_sft"]
    assert principal_for_family(training, "rw").principal_id == "aivo-model-training-rw"
    # The training store has no ro principal: reads go through rw, never invented.
    assert principal_for_family(training, "ro").access == "rw"
    with pytest.raises(ValueError, match="not the rw principal"):
        ReleasePrincipal("aivo-model-training-rw", "evaluation", "rw")
    with pytest.raises(ValueError, match="unknown store kind"):
        ReleasePrincipal("x", "nope", "rw")


# ── Local store rules ────────────────────────────────────────────────


def test_local_store_refuses_cross_family_access_read_only_writes_and_tampered_bytes(tmp_path):
    store = LocalReleaseObjectStore(tmp_path)
    training = RELEASE_FAMILIES["aivo_educore_sft"]
    reference = RELEASE_FAMILIES["curriculum_reference_graph"]
    data = b'{"recordKind":"sft_example"}\n'
    digest = hashlib.sha256(data).hexdigest()
    key = family_key(training, "fx-ds", MSHA, digest, "train-00000.jsonl")
    rw = principal_for_family(training, "rw")
    assert store.put(rw, key, data) == digest
    assert store.put(rw, key, data) == digest  # idempotent re-put
    # Bytes that do not hash to the key are refused before anything else.
    with pytest.raises(ValueError, match="key digest"):
        store.put(rw, key, data + b"x")
    with pytest.raises(ValueError, match="key digest"):
        store.put(rw, family_key(training, "fx-ds", MSHA, SHA, "x.jsonl"), data)
    # The retrieval principal cannot read training shards; ro cannot write.
    with pytest.raises(CrossFamilyRefused):
        store.get(principal_for_family(reference, "rw"), key)
    ro = principal_for_family(reference, "ro")
    ref_key = family_key(reference, "fx-ref", MSHA, digest, "reference-00000.jsonl")
    with pytest.raises(CrossFamilyRefused, match="read-only"):
        store.put(ro, ref_key, data)
    with pytest.raises(CrossFamilyRefused):
        store.list_keys(rw, reference.key_prefix + "fx-ref/")
    # A planted bit flip is refused on read and left in place as evidence.
    path = store.root / Path(*key.split("/"))
    raw = bytearray(path.read_bytes())
    raw[3] ^= 0x01
    path.write_bytes(bytes(raw))
    with pytest.raises(ShardCorrupt):
        store.get(rw, key)
    assert path.exists()
    # …and write-once means the tampered object is never quietly repaired.
    with pytest.raises(ValueError, match="write-once"):
        store.put(rw, key, data)


def test_the_authoritative_store_is_blocked_real_env_here():
    with pytest.raises(RealObjectStoreUnavailable, match="BLOCKED_REAL_ENV"):
        open_release_store("s3://aivo-release-store")
    assert isinstance(open_release_store("local:/tmp/x-never-created"), LocalReleaseObjectStore)


# ── Type-level compatibility ─────────────────────────────────────────


def test_records_of_another_family_are_refused_before_any_gate():
    sft = fixture_request("aivo_educore_sft")
    embed = fixture_request("aivo_embed_pairs")
    mixed = replace(sft, records=[*sft.records, *embed.records[:1]])
    issues = compatibility_issues(mixed)
    assert any(i.startswith("record-kind-incompatible:embed_pair") for i in issues)
    with pytest.raises(IncompatibleRelease):
        from aivo_ml.corpus.release_families import release_family

        release_family(mixed, LocalReleaseObjectStore(Path("/tmp/never")), "/tmp/never")


def test_a_manifest_of_another_family_and_a_foreign_purpose_are_refused():
    sft = fixture_request("aivo_educore_sft")
    foreign_kind = replace(
        sft.manifest, manifest_kind=RELEASE_FAMILIES["evaluation_only_suites"].manifest_kind
    )
    issues = compatibility_issues(replace(sft, manifest=foreign_kind))
    assert any("manifest-kind-incompatible" in i and "evaluation_only_suites" in i for i in issues)
    wrong_purpose = [dict(r, releasePurpose="evaluation") for r in sft.records]
    issues = compatibility_issues(replace(sft, records=wrong_purpose))
    assert any(i.startswith("record-purpose-incompatible:evaluation") for i in issues)
    with pytest.raises(IncompatibleRelease):
        replace(sft, family_id="aivo_generic").family  # noqa: B018 — property raises


def test_request_validation_refuses_mutable_versions_empty_records_and_bad_caps():
    sft = fixture_request("aivo_educore_sft")
    assert "dataset-version-mutable:latest" in replace(sft, dataset_version="latest").validate()
    assert "records-empty" in replace(sft, records=[]).validate()
    assert any(
        i.startswith("cap-out-of-range") for i in replace(sft, caps={"source": 1.5}).validate()
    )
    assert any(
        i.startswith("record-id-duplicated")
        for i in compatibility_issues(replace(sft, records=[sft.records[0], sft.records[0]]))
    )

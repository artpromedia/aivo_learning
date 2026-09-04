"""CC-32 — sequences reach ``aivo-kt`` ONLY through a verified CC-28
``aivo_kt_event_sequences`` release: receipt signature, every shard
re-hashed, the record index, both approvals. A corrupted shard, a missing
approval, no keyring, a wrong family or purpose, a record outside the
contract, or a widened data origin loads nothing.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "kt"))

from kt_testkit import (
    KEYRING,
    SKILL_GRAPH_VERSION,
    approve_release,
    fixture_ledger,
    kt_records,
    kt_release_request,
    release_kt_sequences,
    synthetic_sequences,
)
from release_testkit import fixture_request

from aivo_ml.corpus.release_families import LocalReleaseObjectStore, release_family
from aivo_ml.kt.dataset import (
    KT_FAMILY,
    KT_RELEASE_PURPOSE,
    KtDatasetRefused,
    load_released_kt_sequences,
    narrow_data_origin,
    sequence_from_record,
)
from aivo_ml.kt.features import MAX_SEQUENCE_LEN


@pytest.fixture(scope="module")
def released(tmp_path_factory):
    return release_kt_sequences(tmp_path_factory.mktemp("kt-dataset"))


def test_a_verified_release_loads_with_its_binding_facts(released):
    ds = load_released_kt_sequences(released["release_dir"], released["store"], KEYRING)
    assert ds.family == KT_FAMILY and ds.release_purpose == KT_RELEASE_PURPOSE
    assert ds.skill_graph_version == SKILL_GRAPH_VERSION
    assert len(ds.sequences) == len(released["records"])
    assert ds.release_manifest_digest.startswith("sha256:")
    assert ds.dataset_manifest_digest.startswith("sha256:")
    assert ds.dataset_receipt_digest.startswith("sha256:")
    assert ds.record_index_digest.startswith("sha256:")
    assert {s.release_split for s in ds.sequences} == {"train", "validation"}
    assert all(len(s.events) <= MAX_SEQUENCE_LEN for s in ds.sequences)
    summary = ds.summary()
    assert summary["sequenceCount"] == len(ds.sequences)
    assert summary["learnerCount"] == len({s.learner_surrogate for s in ds.sequences})
    assert summary["tenantCount"] == 4
    assert summary["datasetDigest"] == ds.digest()
    assert summary["containsDeletedRecords"] is False
    # Loading twice is the same dataset (content identity, not instance identity).
    again = load_released_kt_sequences(released["release_dir"], released["store"], KEYRING)
    assert again.digest() == ds.digest()


def test_data_origin_can_only_narrow(released):
    narrowed = load_released_kt_sequences(
        released["release_dir"], released["store"], KEYRING, data_origin_override="mixed"
    )
    assert narrowed.data_origin == "mixed"
    assert narrow_data_origin("real", "synthetic") == "synthetic"
    assert narrow_data_origin("synthetic", None) == "synthetic"
    with pytest.raises(KtDatasetRefused):
        narrow_data_origin("synthetic", "real")
    with pytest.raises(KtDatasetRefused):
        narrow_data_origin("mixed", "synthetic")
    with pytest.raises(KtDatasetRefused):
        narrow_data_origin("real", "bogus")


def test_no_keyring_a_missing_approval_and_a_corrupted_shard_load_nothing(
    released, tmp_path_factory
):
    with pytest.raises(KtDatasetRefused) as exc:
        load_released_kt_sequences(released["release_dir"], released["store"], None)
    assert any("release-not-verified" in i for i in exc.value.issues)

    unapproved = release_kt_sequences(tmp_path_factory.mktemp("kt-unapproved"), approve=False)
    with pytest.raises(KtDatasetRefused) as exc:
        load_released_kt_sequences(unapproved["release_dir"], unapproved["store"], KEYRING)
    assert any("release-not-approved" in i for i in exc.value.issues)

    corrupted = release_kt_sequences(tmp_path_factory.mktemp("kt-corrupt"))
    shard = next(p for p in Path(corrupted["store_dir"]).rglob("train-00000.jsonl"))
    data = bytearray(shard.read_bytes())
    data[len(data) // 2] ^= 0x01
    shard.write_bytes(bytes(data))
    with pytest.raises(KtDatasetRefused) as exc:
        load_released_kt_sequences(corrupted["release_dir"], corrupted["store"], KEYRING)
    # CC-28 re-hashes every shard on read: the corruption is named by storage key.
    assert any("train-00000.jsonl" in i and "corrupt" in i for i in exc.value.issues)


def test_a_release_of_another_family_is_refused_by_name(tmp_path):
    request = fixture_request("aivo_policy_logged_decisions")
    store = LocalReleaseObjectStore(tmp_path / "store")
    release = release_family(request, store, tmp_path / "releases", keyring=KEYRING)
    approve_release(release.out_dir, release.release_manifest)
    with pytest.raises(KtDatasetRefused) as exc:
        load_released_kt_sequences(release.out_dir, store, KEYRING)
    assert any(i.startswith("family-not-kt:aivo_policy_logged_decisions") for i in exc.value.issues)


def test_every_record_is_checked_against_the_contract():
    ledger = fixture_ledger()
    record = kt_records(synthetic_sequences(tenants=1, learners_per_tenant=1)[:1], ledger)[0]
    good = sequence_from_record(record, split="train")
    assert good.learner_surrogate == record["learnerSurrogate"]
    assert good.anchor_day is not None and good.release_split == "train"

    def refused(mutate, needle):
        bad = {**record, "content": {**record["content"]}}
        mutate(bad)
        with pytest.raises(KtDatasetRefused) as exc:
            sequence_from_record(bad)
        assert any(needle in i for i in exc.value.issues), exc.value.issues

    refused(lambda r: r.update(recordKind="policy_logged_decision"), "record-kind")
    refused(lambda r: r.update(releasePurpose="generative_training"), "release-purpose")
    refused(lambda r: r.update(learnerSurrogate=""), "missing-partition-key:learnerSurrogate")
    refused(lambda r: r.update(tenantSurrogate=""), "missing-partition-key:tenantSurrogate")
    refused(lambda r: r.pop("eventTime"), "missing:eventTime")
    refused(lambda r: r.update(eventTime="not-a-time"), "invalid-event-time")
    refused(lambda r: r["content"].pop("skillGraphVersion"), "missing:skillGraphVersion")
    refused(lambda r: r["content"].update(events=[]), "events-missing-or-empty")
    refused(lambda r: r["content"].update(notes="free text here"), "denylisted-field:notes")
    refused(lambda r: r.update(content="nope"), "content-missing")

    def leak(r):
        r["content"]["events"] = [{**e, "nextCorrect": True} for e in r["content"]["events"]]

    refused(leak, "future-leaking-field:nextCorrect")

    def denied(r):
        r["content"]["events"] = [{**e, "supportLevel": 2} for e in r["content"]["events"]]

    refused(denied, "denylisted-field:supportLevel")

    def reorder(r):
        events = [dict(e) for e in r["content"]["events"]]
        events[0], events[1] = events[1], events[0]
        r["content"]["events"] = events

    refused(reorder, "seq-index-not-strictly-increasing")


def test_a_release_with_a_duplicate_learner_subject_or_two_skill_graph_versions_is_refused(
    tmp_path,
):
    ledger = fixture_ledger()
    seqs = synthetic_sequences(tenants=2, learners_per_tenant=3)
    records = kt_records(seqs, ledger)
    # Two records for the same (learner surrogate, subject).
    records[1] = {
        **records[1],
        "learnerSurrogate": records[0]["learnerSurrogate"],
        "subject": records[0]["subject"],
        "content": {**records[1]["content"], "subject": records[0]["content"]["subject"]},
    }
    request = kt_release_request(records, ledger)
    store = LocalReleaseObjectStore(tmp_path / "store")
    release = release_family(request, store, tmp_path / "releases", keyring=KEYRING)
    approve_release(release.out_dir, release.release_manifest)
    with pytest.raises(KtDatasetRefused) as exc:
        load_released_kt_sequences(release.out_dir, store, KEYRING)
    assert "duplicate-learner-subject-sequence" in exc.value.issues

    records = kt_records(seqs, ledger)
    records[2] = {
        **records[2],
        "content": {**records[2]["content"], "skillGraphVersion": "sha256:" + "cd" * 32},
    }
    request = kt_release_request(records, ledger, version="1.0.1")
    store2 = LocalReleaseObjectStore(tmp_path / "store2")
    release = release_family(request, store2, tmp_path / "releases2", keyring=KEYRING)
    approve_release(release.out_dir, release.release_manifest)
    with pytest.raises(KtDatasetRefused) as exc:
        load_released_kt_sequences(release.out_dir, store2, KEYRING)
    assert any(i.startswith("skill-graph-version-not-unique") for i in exc.value.issues)

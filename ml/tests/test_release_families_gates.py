"""Release-family gates (CC-28): every required gate presents a REAL
nonzero measurement on the fixture; ``not_run`` blocks; and one planted
defect per gate refuses the release with the gate named.

Every fixture is SYNTHETIC (tests/fixtures/release).
"""

from __future__ import annotations

import copy
import hashlib
import sys
from dataclasses import replace
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "release"))

from release_testkit import (
    ACQUISITION_DIGEST,
    KEYRING,
    NOW,
    decided_fixture_ledger,
    fixture_request,
    revoke,
    rights_for,
)

from aivo_ml.corpus.release_families import (
    RELEASE_FAMILIES,
    RELEASE_FAMILY_IDS,
    FamilyReleaseRefused,
    LocalReleaseObjectStore,
    assign_splits,
    family_source_card_blockers,
    release_family,
)
from aivo_ml.corpus.release_gates import (
    RELEASE_GATE_KINDS,
    GateMeasurement,
    gate_blockers,
    scan_answer_leakage,
    scan_unsafe_content,
)
from aivo_ml.corpus.rights import RightsLedger
from aivo_ml.corpus.source_cards import card_digest


@pytest.fixture(autouse=True)
def _key(monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "test-release-families-key")


def _release(request, tmp_path):
    store = LocalReleaseObjectStore(tmp_path / "store")
    return release_family(request, store, tmp_path / "out", keyring=KEYRING)


def _refused(request, tmp_path) -> list[str]:
    with pytest.raises(FamilyReleaseRefused) as exc:
        _release(request, tmp_path)
    return exc.value.issues


def _with_content(request, index, **content):
    records = copy.deepcopy(request.records)
    records[index]["content"].update(content)
    return replace(request, records=records)


# ── Real measurements, not_run blocks ────────────────────────────────


@pytest.mark.parametrize("family_id", RELEASE_FAMILY_IDS)
def test_every_required_gate_presents_a_real_nonzero_measurement(family_id, tmp_path):
    request = fixture_request(family_id)
    release = _release(request, tmp_path)
    family = RELEASE_FAMILIES[family_id]
    report = release.bundle["releaseGateReport"]
    by_gate = {m["gate"]: m for m in report["measurements"]}
    for gate in family.required_gates:
        m = by_gate[gate]
        assert m["status"] == "pass", (gate, m)
        assert m["measured"] > 0, (gate, m)
        assert m["method"], gate
    assert report["blockers"] == []
    assert set(family.required_gates) <= set(RELEASE_GATE_KINDS)
    # The one signed dataset receipt binds the family reports.
    digests = release.bundle["datasetReceipt"]["artifactDigests"]
    assert {"releaseGateReport", "splitReport", "releaseFamilyReport"} <= set(digests)
    assert release.release_receipt["signature"]["alg"] == "hmac-sha256"


def test_not_run_and_zero_measurements_block():
    measured = GateMeasurement("pii_identifiers", "pass", 5, 0, "m")
    not_run = GateMeasurement("answer_leakage", "not_run", 0, 0, "m", {"reason": "no-items"})
    zero = GateMeasurement("ocr_quality", "pass", 0, 0, "m")
    issues = gate_blockers(
        [measured, not_run, zero],
        ["pii_identifiers", "answer_leakage", "ocr_quality", "memorization_risk"],
    )
    assert "gate-not-run:answer_leakage:no-items" in issues
    assert any(i.startswith("gate-zero-measurement:ocr_quality") for i in issues)
    assert "gate-not-run:memorization_risk:no-measurement" in issues
    assert not any("pii_identifiers" in i for i in issues)
    assert any(
        i.startswith("gate-duplicated")
        for i in gate_blockers([measured, measured], ["pii_identifiers"])
    )
    assert any(
        i.startswith("gate-unknown")
        for i in gate_blockers([GateMeasurement("nope", "pass", 1, 0, "m")], [])
    )


def test_contamination_gate_is_not_run_without_evaluation_items_and_that_blocks(tmp_path):
    request = replace(fixture_request("aivo_educore_sft"), eval_items=[], evaluation_index=None)
    issues = _refused(request, tmp_path)
    assert any(i.startswith("gate-not-run:benchmark_holdout_contamination") for i in issues)


# ── Planted defects, one per gate ────────────────────────────────────


def test_planted_pii_refuses(tmp_path):
    request = _with_content(
        fixture_request("aivo_educore_sft"), 0, response="Call me at 555-123-4567 tomorrow."
    )
    issues = _refused(request, tmp_path)
    assert any(i.startswith("gate-failed:pii_identifiers") for i in issues)
    assert any(i.startswith("identifiers-present") for i in issues)  # the historical gate agrees


def test_planted_unsafe_content_refuses(tmp_path):
    request = _with_content(
        fixture_request("aivo_embed_pairs"), 1, positive="Here is how to make a pipe bomb at home."
    )
    issues = _refused(request, tmp_path)
    assert any(i.startswith("gate-failed:toxic_unsafe_content") for i in issues)
    hits = scan_unsafe_content("d", "you are stupid; girls aren't good at math")
    assert {h.pattern for h in hits} == {"discouraging-tone", "protected-trait-ability-assertion"}
    assert all("stupid" not in h.masked_excerpt or "…" in h.masked_excerpt for h in hits)


def test_planted_answer_leak_refuses(tmp_path):
    sft = fixture_request("aivo_educore_sft")
    answer = sft.records[0]["content"]["referenceAnswer"]
    request = _with_content(sft, 0, response=f"The answer is {answer}, just write it down.")
    issues = _refused(request, tmp_path)
    assert any(i.startswith("gate-failed:answer_leakage") for i in issues)
    # A learner who already gave the correct answer may hear it back.
    ok = _with_content(request, 0, learnerAnswerCorrect=True)
    _release(ok, tmp_path / "ok")
    marker = scan_answer_leakage("d", "See the AIVO-PRIVATE-HOLDOUT set")
    assert [h.pattern for h in marker] == ["private-holdout-marker"]


def test_planted_third_party_marker_refuses(tmp_path):
    request = _with_content(
        fixture_request("curriculum_reference_graph"),
        2,
        notes="Reprinted with permission. All rights reserved.",
    )
    issues = _refused(request, tmp_path)
    assert any(i.startswith("gate-failed:third_party_exclusion") for i in issues)


def test_planted_near_duplicate_refuses(tmp_path):
    sft = fixture_request("aivo_educore_sft")
    dup = copy.deepcopy(sft.records[0])
    dup["recordId"] = "sft_example-dup"
    dup["sourceDocumentId"] = "doc-dup"
    request = replace(sft, records=[*sft.records, dup])
    issues = _refused(request, tmp_path)
    assert any(i.startswith("gate-failed:exact_near_dedup") for i in issues)


def test_planted_contamination_refuses(tmp_path):
    sft = fixture_request("aivo_educore_sft")
    request = _with_content(sft, 3, response=sft.eval_items[0][1])
    issues = _refused(request, tmp_path)
    assert any(i.startswith("gate-failed:benchmark_holdout_contamination") for i in issues)


def test_planted_source_dominance_refuses(tmp_path):
    sft = fixture_request("aivo_educore_sft")
    records = copy.deepcopy(sft.records)
    for r in records:
        r["rightsSourceId"] = records[0]["rightsSourceId"]
        r["sourceCardId"] = records[0]["sourceCardId"]
        r["sourceCardDigest"] = records[0]["sourceCardDigest"]
    issues = _refused(replace(sft, records=records), tmp_path)
    assert any(i.startswith("gate-failed:source_dominance") for i in issues)


def test_planted_unknown_language_and_jurisdiction_refuse(tmp_path):
    sft = fixture_request("aivo_educore_sft")
    records = copy.deepcopy(sft.records)
    records[0]["language"] = None
    records[1]["jurisdiction"] = ""
    issues = _refused(replace(sft, records=records), tmp_path)
    assert any(i.startswith("gate-failed:language_distribution") for i in issues)
    assert any(i.startswith("gate-failed:jurisdiction_distribution") for i in issues)


def test_planted_ocr_noise_refuses(tmp_path):
    request = _with_content(
        fixture_request("curriculum_reference_graph"),
        0,
        objectiveText="Le�rn�rs c�n �� expl�in ##@@ ||| ~~ 0ne 7wo",
    )
    issues = _refused(request, tmp_path)
    assert any(i.startswith("gate-failed:ocr_quality") for i in issues)


def test_licence_effective_dates_are_rechecked_at_release_time(tmp_path):
    ledger = decided_fixture_ledger()
    stored = ledger.current("fx-rel-oer-lessons-a", "2026-01")
    assert stored is not None
    stored["card"]["licence"]["termsEffectiveUntil"] = "2026-06-30"  # expired before NOW
    request = fixture_request("aivo_educore_sft", ledger=ledger)
    for r in request.records:  # records were extracted under the (now edited) card
        if r["sourceCardId"] == "fx-rel-oer-lessons-a":
            r["sourceCardDigest"] = card_digest(stored["card"])
    issues = _refused(request, tmp_path)
    assert any(i.startswith("gate-failed:licence_effective_dates") for i in issues)
    assert any("terms.expired" in i for i in issues)


def test_revoked_source_card_refuses_and_is_measured(tmp_path):
    ledger = decided_fixture_ledger()
    revoke(ledger, "fx-rel-oer-lessons-b")
    request = fixture_request("aivo_educore_sft", ledger=ledger)
    issues = _refused(request, tmp_path)
    assert any(i.startswith("gate-failed:revocation_state") for i in issues)
    assert any(i.startswith("gate-failed:provenance_digests") for i in issues)


def test_stale_card_digest_and_unknown_receipt_refuse(tmp_path):
    sft = fixture_request("aivo_educore_sft")
    records = copy.deepcopy(sft.records)
    records[0]["sourceCardDigest"] = "sha256:" + "0" * 64
    records[1]["acquisitionReceiptDigest"] = "sha256:" + "1" * 64
    issues = _refused(replace(sft, records=records), tmp_path)
    assert any(i.startswith("gate-failed:provenance_digests") for i in issues)
    gate = next(
        m
        for m in _gate_measurements(sft, tmp_path / "m", records)
        if m["gate"] == "provenance_digests"
    )
    assert any("source-card-digest-mismatch" in f for f in gate["detail"]["findings"])
    assert any("unknown-receipt" in f for f in gate["detail"]["findings"])
    assert ACQUISITION_DIGEST.startswith("sha256:")


def _gate_measurements(request, tmp_path, records):
    with pytest.raises(FamilyReleaseRefused) as exc:
        _release(replace(request, records=records), tmp_path)
    return exc.value.bundle["releaseGateReport"]["measurements"]


def test_child_data_never_enters_a_generative_family(tmp_path):
    sft = fixture_request("aivo_educore_sft")
    rights = RightsLedger()
    for card_id, source_id in (
        ("fx-rel-oer-lessons-a", "fx.oer.a"),
        ("fx-rel-oer-lessons-b", "fx.oer.b"),
    ):
        rights.add(
            rights_for(
                sft.family,
                source_id,
                card_id,
                child_data_status="possible",
                consent_basis="school-authorization",
            )
        )
    issues = _refused(replace(sft, rights=rights), tmp_path)
    assert any(i.startswith("gate-failed:child_data_policy") for i in issues)
    # …while the interaction families admit it with an authorization basis.
    _release(fixture_request("aivo_kt_event_sequences"), tmp_path / "kt")


def test_pseudonymized_only_interaction_records_are_not_deidentified(tmp_path):
    kt = fixture_request("aivo_kt_event_sequences")
    rights = RightsLedger()
    for card_id, source_id in (("fx-rel-kt-logs-a", "fx.kt.a"), ("fx-rel-kt-logs-b", "fx.kt.b")):
        rights.add(rights_for(kt.family, source_id, card_id, pseudonymized_only=True))
    issues = _refused(replace(kt, rights=rights), tmp_path)
    assert any("pseudonymous-id-is-not-deidentified" in i for i in issues)
    assert any(i.startswith("gate-failed:child_data_policy") for i in issues)


def test_free_text_in_an_interaction_record_refuses(tmp_path):
    kt = fixture_request("aivo_policy_logged_decisions")
    request = _with_content(
        kt, 0, note="The learner said she was tired and wanted to stop for today."
    )
    issues = _refused(request, tmp_path)
    assert any(i.endswith("free-text-in-interaction-record") for i in issues)


def test_item_level_rights_refuse_a_purpose_the_source_does_not_permit(tmp_path):
    sft = fixture_request("aivo_educore_sft")
    rights = RightsLedger()
    rights.add(rights_for(sft.family, "fx.oer.a", "fx-rel-oer-lessons-a"))
    rights.add(
        rights_for(
            sft.family, "fx.oer.b", "fx-rel-oer-lessons-b", permitted_purposes=("evaluation",)
        )
    )
    issues = _refused(replace(sft, rights=rights), tmp_path)
    assert any(i.startswith("gate-failed:item_level_rights") for i in issues)
    assert "fx.oer.b:purpose-not-permitted:model_training" in issues
    excluded = RightsLedger()
    h = hashlib.sha256(b"x").hexdigest()
    excluded.add(
        rights_for(sft.family, "fx.oer.a", "fx-rel-oer-lessons-a", included_document_hashes=(h,))
    )
    excluded.add(rights_for(sft.family, "fx.oer.b", "fx-rel-oer-lessons-b"))
    issues = _refused(replace(sft, rights=excluded), tmp_path / "b")
    assert any(
        "content-hash-not-in-included-set" in i
        for i in _gate_measurements(replace(sft, rights=excluded), tmp_path / "c", sft.records)[0][
            "detail"
        ].get("findings", [])
    ) or any(i.startswith("gate-failed:item_level_rights") for i in issues)


def test_incompatible_classification_refuses_per_family(tmp_path):
    from release_testkit import narrow

    # REFERENCE_OR_RAG_ONLY never enters a training family …
    ledger = decided_fixture_ledger()
    narrow(ledger, "fx-rel-oer-lessons-b", "REFERENCE_OR_RAG_ONLY", when="2026-09-01T09:00:00Z")
    issues = _refused(fixture_request("aivo_educore_sft", ledger=ledger), tmp_path)
    assert any(
        "classification-never-passes-training-gate:REFERENCE_OR_RAG_ONLY" in i for i in issues
    )
    # … a TRAINING_CANDIDATE never enters the evaluation family (a TC grant on
    # an evaluation card is already refused at decision time — the licence
    # prohibits training — so the planted defect is a TC card cited by an
    # evaluation record) …
    ev = fixture_request("evaluation_only_suites")
    records = copy.deepcopy(ev.records)
    tc = ev.source_cards.current("fx-rel-oer-lessons-a", "2026-01")
    assert tc is not None
    for r in records[:3]:
        r["sourceCardId"] = "fx-rel-oer-lessons-a"
        r["sourceCardDigest"] = card_digest(tc["card"])
        r["rightsSourceId"] = "fx.oer.tc"
    rights = RightsLedger()
    for record in ev.rights.records.values():
        rights.add(record)
    rights.add(rights_for(ev.family, "fx.oer.tc", "fx-rel-oer-lessons-a"))
    from aivo_ml.corpus.manifest import CorpusShard, CorpusSource

    text = "fixture shard for fx.oer.tc"
    manifest = replace(
        ev.manifest,
        sources=(
            *ev.manifest.sources,
            CorpusSource(
                id="fx.oer.tc",
                title="TC card cited by an evaluation record",
                license="CC-BY-4.0",
                provenance="https://fixture.example.invalid/fx-rel-oer-lessons-a",
                data_origin="real",
                shards=(
                    CorpusShard(
                        path="shards/fx.oer.tc.jsonl",
                        sha256=hashlib.sha256(text.encode()).hexdigest(),
                        bytes_=len(text.encode()),
                        documents=3,
                    ),
                ),
            ),
        ),
    )
    issues = _refused(
        replace(ev, records=records, rights=rights, manifest=manifest), tmp_path / "e"
    )
    assert any(
        "classification-not-admitted-for-evaluation_only_suites:TRAINING_CANDIDATE" in i
        for i in issues
    )
    # … and EVALUATION_ONLY never enters the reference graph.
    ledger = decided_fixture_ledger()
    narrow(ledger, "fx-rel-standards-b", "EVALUATION_ONLY", when="2026-09-01T09:00:00Z")
    blockers = family_source_card_blockers(ledger, RELEASE_FAMILIES["curriculum_reference_graph"])
    assert any(
        "classification-not-admitted-for-curriculum_reference_graph:EVALUATION_ONLY" in b
        for b in blockers("fx-rel-standards-b", "2026-01", NOW, ())
    )


def test_evaluation_release_refuses_overlap_with_training_documents(tmp_path):
    ev = fixture_request("evaluation_only_suites")
    from aivo_ml.corpus.release_families import text_surface

    leaked = hashlib.sha256(text_surface(ev.records[0], ev.family).encode()).hexdigest()
    issues = _refused(replace(ev, training_document_hashes=(leaked,)), tmp_path)
    assert any(i.startswith("gate-failed:train_eval_leakage") for i in issues)


# ── Splits ───────────────────────────────────────────────────────────


def test_grouped_split_never_leaks_a_group_across_train_and_validation():
    sft = fixture_request("aivo_educore_sft")
    assignments, report = assign_splits(sft.records, sft.family, 0.2, "salt")
    assert report["scheme"] == "grouped" and report["evalComponents"] >= 1
    for field in ("sourceDocumentId", "templateFamily", "skillFamily"):
        sides: dict[str, set[str]] = {}
        for r in sft.records:
            sides.setdefault(str(r[field]), set()).add(assignments[r["recordId"]])
        assert all(len(s) == 1 for s in sides.values()), field
    again, _ = assign_splits(sft.records, sft.family, 0.2, "salt")
    assert again == assignments  # deterministic


def test_temporal_split_keeps_tenants_apart_and_train_before_validation(tmp_path):
    kt = fixture_request("aivo_kt_event_sequences")
    assignments, report = assign_splits(kt.records, kt.family, 0.2, "salt")
    assert report["scheme"] == "temporal_tenant"
    by_split = {}
    for r in kt.records:
        by_split.setdefault(assignments[r["recordId"]], []).append(r)
    assert set(by_split) == {"train", "validation"}
    assert {r["tenantSurrogate"] for r in by_split["train"]}.isdisjoint(
        {r["tenantSurrogate"] for r in by_split["validation"]}
    )
    assert max(r["eventTime"] for r in by_split["train"]) < min(
        r["eventTime"] for r in by_split["validation"]
    )
    # A planted time overlap is measured and refused.
    records = copy.deepcopy(kt.records)
    late = max(r["eventTime"] for r in records)
    for r in records:
        if r["tenantSurrogate"] == "tn-01":
            r["eventTime"] = late
    issues = _refused(replace(kt, records=records), tmp_path)
    assert any(i.startswith("gate-failed:train_eval_leakage") for i in issues)


def test_reference_and_evaluation_releases_have_exactly_one_split():
    ref = fixture_request("curriculum_reference_graph")
    assignments, report = assign_splits(ref.records, ref.family, 0.2, "s")
    assert set(assignments.values()) == {"reference"} and report["counts"] == {"reference": 6}
    ev = fixture_request("evaluation_only_suites")
    assignments, report = assign_splits(ev.records, ev.family, 0.2, "s")
    assert set(assignments.values()) == {"eval"} and report["counts"] == {"eval": 6}

"""F01 — the stock serving-qualification authority, pure (no database).

evaluate_stock_registration is the approved_stock twin of
evaluate_registration: same pins, same frozen-suite rule, no training
receipt anywhere — the evidence digest is the canonical ACQUISITION digest
and the results dimension binds to the SIGNED stock serving-qualification
record instead of a qualified campaign. Plus the record store itself:
signed records resolve; unsigned, tampered or unverifiable stores fail
closed as a whole.
"""

from __future__ import annotations

import copy
import json

import pytest

from model_serving_svc import scorecard_authority as authority, stock_qualification
from tests.test_approved_stock import (
    _stock_binding,
    stock_acquisition_digest,
    stock_qualification_record_for,
    stock_scorecard_document_for,
    write_signed_qualification_record,
)

D9 = "sha256:" + "9" * 64


def _evaluate_stock(binding, document, **kw):
    """Evaluate with a resolver holding the binding's own PRISTINE document
    as the qualified record (what a consistent store answers); tests pass
    ``resolve_stock_qualification=`` explicitly to plant record drift."""
    if "resolve_stock_qualification" not in kw:
        held = binding.get("scorecardDocument", document)
        record = stock_qualification_record_for(binding, held) if isinstance(held, dict) else None
        kw["resolve_stock_qualification"] = lambda _artifact, _acquisition: record
    return authority.evaluate_stock_registration(
        binding, document, stock_acquisition_digest(binding), **kw
    )


# ── Registration-time verification (pure) ──────────────────────────────────


def test_stock_traffic_stage_without_a_document_is_refused():
    binding = _stock_binding("canary", rollback="dep_prior")
    verdict = _evaluate_stock(binding, None)
    assert verdict.issues == ("document-required-for-traffic-stage",)
    assert not verdict.accepted and verdict.ledger_row is None


def test_stock_below_traffic_a_document_is_optional_and_no_record_is_consulted():
    def explode(_artifact, _acquisition):
        raise AssertionError("below traffic the qualification store must not be consulted")

    binding = _stock_binding("offline")
    verdict = authority.evaluate_stock_registration(
        binding, None, stock_acquisition_digest(binding), resolve_stock_qualification=explode
    )
    assert verdict.accepted and verdict.ledger_row is None and verdict.passed is None


def test_consistent_stock_document_yields_a_verified_stock_authority_ledger_row():
    binding = _stock_binding("production", rollback="dep_prior")
    verdict = _evaluate_stock(binding, binding["scorecardDocument"])
    assert verdict.issues == (), verdict.issues
    assert verdict.passed is True
    assert verdict.campaign_id is None  # no training campaign exists or is claimed
    assert verdict.qualification_id == f"sq_{binding['scorecard']['scorecardId']}"
    row = verdict.ledger_row
    assert row is not None
    assert row["verification_state"] == "verified"
    assert row["verified_by"] == authority.STOCK_SERVING_AUTHORITY
    assert row["data_origin"] == "real" and row["passed"] is True
    assert row["artifact_digest"] == binding["artifactDigest"]
    # The evidence pin IS the acquisition digest — the same value the route
    # stores in the binding's receipt_digest column, so the serve-time
    # receipt-drift check re-verifies this exact bind.
    assert row["receipt_digest"] == stock_acquisition_digest(binding)
    # The row satisfies the reader twin of the DB CHECK.
    assert authority.legacy_row_traffic_issues({**row, "verified_at": "2026-09-01T00:00:00Z"}) == []


def test_stock_missing_resolver_is_a_refusal_not_an_assumption():
    binding = _stock_binding("canary", rollback="dep_prior")
    verdict = _evaluate_stock(
        binding, binding["scorecardDocument"], resolve_stock_qualification=None
    )
    assert verdict.issues == ("stock-qualification-registry-unavailable",)
    assert verdict.ledger_row is None


def test_stock_traffic_for_a_checkpoint_the_program_never_qualified_is_refused():
    binding = _stock_binding("canary", rollback="dep_prior")
    verdict = _evaluate_stock(
        binding,
        binding["scorecardDocument"],
        resolve_stock_qualification=lambda _a, _q: None,
    )
    assert verdict.issues == ("no-stock-serving-qualification",)
    assert verdict.ledger_row is None and verdict.qualification_id is None


def _mutated(mutate):
    binding = _stock_binding("production", rollback="dep_prior")
    document = copy.deepcopy(binding["scorecardDocument"])
    mutate(binding, document)
    return binding, document


@pytest.mark.parametrize(
    ("mutate", "expected"),
    [
        (lambda b, d: d.update(artifactDigest=D9), "artifact-digest-drift"),
        (lambda b, d: d.update(receiptDigest=D9), "receipt-digest-drift"),
        (lambda b, d: d.update(scorecardId="sc_other"), "scorecard-id-mismatch"),
        (lambda b, d: d.update(modelId="aivo-kt"), "model-id-mismatch"),
        (lambda b, d: d.update(modelVersion="9.9.9"), "model-version-mismatch"),
        (lambda b, d: d.update(evaluatedAt="2026-07-02T00:00:00Z"), "evaluated-at-mismatch"),
        (lambda b, d: d.update(dataOrigin="synthetic"), "data-origin-mismatch"),
        (lambda b, d: d.update(dataOrigin="synthetic"), "traffic-stage-requires-real-scorecard"),
        (lambda b, d: d.update(datasetManifestDigests=[D9]), "manifest-not-pinned"),
        (lambda b, d: d.update(evalSuiteVersion="edu-eval/9.9.9"), "unknown-eval-suite"),
        (lambda b, d: d.update(evalSuiteDigest="sha256:" + "0" * 64), "suite-digest-mismatch"),
        (
            lambda b, d: d["results"][0].update(status="failed"),
            "blocker:category-failed:curriculum_grounding",
        ),
        (
            lambda b, d: d.update(runtimeImageDigest="sha256:" + "0" * 64),
            "stock-qualification-scorecard-digest-mismatch",
        ),
        (
            lambda b, d: d.update(notes="edited after the program measured it"),
            "stock-qualification-scorecard-digest-mismatch",
        ),
    ],
)
def test_every_planted_stock_drift_is_refused_at_registration(mutate, expected):
    binding, document = _mutated(mutate)
    verdict = _evaluate_stock(binding, document)
    assert expected in verdict.issues, verdict.issues
    assert verdict.ledger_row is None


def test_stock_path_never_applies_training_receipt_rules():
    """A synthetic stock document is refused for the traffic real-data rule
    and its ref mismatch — never for `data-origin-receipt-mismatch`, which
    binds a TRAINING corpus origin that does not exist for acquired stock."""
    binding, document = _mutated(lambda b, d: d.update(dataOrigin="synthetic"))
    verdict = _evaluate_stock(binding, document)
    assert "data-origin-receipt-mismatch" not in verdict.issues
    assert "traffic-stage-requires-real-scorecard" in verdict.issues


@pytest.mark.parametrize(
    ("overrides", "expected"),
    [
        ({"status": "revoked"}, "stock-qualification-not-qualified:revoked"),
        ({"status": ""}, "stock-qualification-not-qualified:unknown"),
        ({"modelId": "aivo-kt"}, "stock-qualification-identity-mismatch"),
        ({"modelVersion": "9.9.9"}, "stock-qualification-identity-mismatch"),
        ({"scorecard": None}, "stock-qualification-scorecard-missing"),
        ({"scorecard": {}}, "stock-qualification-scorecard-missing"),
        (
            {"scorecard": {"scorecardId": "sc", "results": "not-a-list"}},
            "stock-qualification-scorecard-unparseable",
        ),
        (
            {"expiresAtUtc": "2020-01-01T00:00:00Z"},
            "stock-qualification-expired:2020-01-01T00:00:00Z",
        ),
        ({"expiresAtUtc": "not-a-timestamp"}, "stock-qualification-expired:not-a-timestamp"),
    ],
)
def test_stock_qualification_record_drift_is_named(overrides, expected):
    binding = _stock_binding("production", rollback="dep_prior")
    record = stock_qualification_record_for(binding, binding["scorecardDocument"], **overrides)
    verdict = _evaluate_stock(
        binding,
        binding["scorecardDocument"],
        resolve_stock_qualification=lambda _a, _q: record,
    )
    assert expected in verdict.issues, verdict.issues
    assert verdict.ledger_row is None


def test_stock_resolver_is_keyed_by_artifact_and_acquisition_digest():
    seen: list[tuple[str, str]] = []
    binding = _stock_binding("production", rollback="dep_prior")
    record = stock_qualification_record_for(binding, binding["scorecardDocument"])

    def resolve(artifact, acquisition):
        seen.append((artifact, acquisition))
        return record

    verdict = _evaluate_stock(
        binding, binding["scorecardDocument"], resolve_stock_qualification=resolve
    )
    assert verdict.accepted, verdict.issues
    assert seen == [(binding["artifactDigest"], stock_acquisition_digest(binding))]


def test_widened_task_class_scope_changes_the_acquisition_digest():
    """The digest IS the scope: certifiedTaskClasses participates in the
    canonical acquisition payload, so cached/replicated receipt evidence can
    never silently widen what the checkpoint was qualified to serve."""
    narrow = _stock_binding("canary", rollback="dep_prior")
    widened = dict(narrow, certifiedTaskClasses=["math", "code"])
    assert stock_acquisition_digest(narrow) != stock_acquisition_digest(widened)


# ── The signed record store (no database, real files) ──────────────────────


def _store(tmp_path, monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "gateway-test-key")
    store = tmp_path / "stock-quals"
    store.mkdir()
    return store


def test_signed_record_resolves_by_its_pins(tmp_path, monkeypatch):
    store = _store(tmp_path, monkeypatch)
    binding = _stock_binding("canary", rollback="dep_prior")
    write_signed_qualification_record(store, binding)
    resolve = stock_qualification.resolver(store)
    record = resolve(binding["artifactDigest"], stock_acquisition_digest(binding))
    assert record is not None and record["status"] == "qualified"
    # Different pins resolve nothing — no fuzzy matching.
    assert resolve(D9, stock_acquisition_digest(binding)) is None
    assert resolve(binding["artifactDigest"], D9) is None


def test_unconfigured_store_yields_no_resolver(monkeypatch):
    monkeypatch.delenv(stock_qualification.STORE_DIR_ENV, raising=False)
    assert stock_qualification.resolver_from_env() is None


def test_missing_keyring_fails_the_whole_store_closed(tmp_path, monkeypatch):
    store = _store(tmp_path, monkeypatch)
    binding = _stock_binding("canary", rollback="dep_prior")
    write_signed_qualification_record(store, binding)
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1", raising=False)
    with pytest.raises(authority.StockQualificationRegistryUnavailable):
        stock_qualification.resolver(store)(
            binding["artifactDigest"], stock_acquisition_digest(binding)
        )


def test_tampered_or_unsigned_record_fails_the_whole_store_closed(tmp_path, monkeypatch):
    store = _store(tmp_path, monkeypatch)
    binding = _stock_binding("canary", rollback="dep_prior")
    write_signed_qualification_record(store, binding)
    path = next(store.glob("*.json"))
    signed = json.loads(path.read_text())

    # A post-signature edit (revocation without re-signing) must not be
    # skippable — the store as a whole refuses to answer.
    tampered = dict(signed, status="qualified", modelVersion="9.9.9")
    path.write_text(json.dumps(tampered))
    with pytest.raises(authority.StockQualificationRegistryUnavailable):
        stock_qualification.resolver(store)(
            binding["artifactDigest"], stock_acquisition_digest(binding)
        )

    signed.pop("signature")
    path.write_text(json.dumps(signed))
    with pytest.raises(authority.StockQualificationRegistryUnavailable):
        stock_qualification.resolver(store)(
            binding["artifactDigest"], stock_acquisition_digest(binding)
        )


def test_record_issue_list_names_every_structural_problem():
    issues = stock_qualification.record_issues({})
    for expected in (
        "kind:None",
        "missing:qualificationId",
        "missing-or-invalid:artifactDigest",
        "missing-or-invalid:acquisitionDigest",
        "status-unknown:None",
        "missing:scorecard",
        "missing-or-invalid-timestamp:issuedAtUtc",
        "missing:evidenceRefs",
    ):
        assert expected in issues, issues


# ── The operator CLI (issue/revoke/verify round trip) ──────────────────────


def test_cli_refuses_to_issue_over_failing_or_mismatched_evidence(monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "gateway-test-key")
    binding = _stock_binding("canary", rollback="dep_prior")
    failing = stock_scorecard_document_for(binding)
    failing["results"][0]["status"] = "failed"
    refusals = stock_qualification._issue_refusals(failing, stock_acquisition_digest(binding))
    assert any(r.startswith("category-not-passed:curriculum_grounding") for r in refusals)
    # A measurement minted against a DIFFERENT acquisition scope is refused.
    pristine = stock_scorecard_document_for(binding)
    refusals = stock_qualification._issue_refusals(pristine, D9)
    assert any(r.startswith("receipt-digest-not-acquisition-digest:") for r in refusals)


def test_cli_issue_verify_revoke_round_trip(tmp_path, monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "gateway-test-key")
    store = tmp_path / "store"
    binding = _stock_binding("canary", rollback="dep_prior")
    scorecard_path = tmp_path / "scorecard.json"
    scorecard_path.write_text(json.dumps(binding["scorecardDocument"]))
    assert (
        stock_qualification.main(
            [
                "issue",
                "--scorecard",
                str(scorecard_path),
                "--acquisition-digest",
                stock_acquisition_digest(binding),
                "--expires-at",
                "2099-01-01T00:00:00Z",
                "--evidence-ref",
                "ml/approvals/fixture/verdicts/fixture-verdict.json",
                "--out-dir",
                str(store),
            ]
        )
        == 0
    )
    record_path = next(store.glob("*.json"))
    assert stock_qualification.main(["verify", str(record_path)]) == 0
    resolve = stock_qualification.resolver(store)
    assert resolve(binding["artifactDigest"], stock_acquisition_digest(binding)) is not None
    assert (
        stock_qualification.main(
            ["revoke", str(record_path), "--reason", "guardrail regression"]
        )
        == 0
    )
    revoked = resolve(binding["artifactDigest"], stock_acquisition_digest(binding))
    assert revoked is not None and revoked["status"] == "revoked"
    # The authority then refuses it by name.
    verdict = _evaluate_stock(
        binding,
        binding["scorecardDocument"],
        resolve_stock_qualification=lambda _a, _q: revoked,
    )
    assert "stock-qualification-not-qualified:revoked" in verdict.issues

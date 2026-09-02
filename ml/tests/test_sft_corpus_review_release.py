"""Educator review ledger, rights attestation and release candidacy (CC-27).

Only reviewer-approved items with passing verdicts can enter a release
candidate, approvals bind to the exact content digest, a reviewer block is
never trusted without the verified ledger row behind it (a pre-stamped or
forged approval is reset and refused), the rights basis is derived from a
signed owner attestation, and the dataset-release gate
(release_gates.release_dataset — CC-22/CC-28) refuses a manifest whose rights
basis is not attested, and the build manifest's own release blockers are
binding on the projection (waivable only by a named person with a reason, and
never for the rights basis, safety / privacy findings or an unrun
contamination pass). No library call ever picks up an ambient signing key.
Every keyring, reviewer handle and attestation here is a test fixture.
"""

from __future__ import annotations

import copy
import json
import os
from pathlib import Path

import pytest

from aivo_ml.acquisition.receipts import sign_document
from aivo_ml.corpus.release_gates import DatasetReleaseRefused, release_dataset
from aivo_ml.corpus.sft_corpus.balance import measure_coverage
from aivo_ml.corpus.sft_corpus.example_contract import (
    example_digest,
    load_example_schema,
    validate_example,
)
from aivo_ml.corpus.sft_corpus.generator import generate_tutor
from aivo_ml.corpus.sft_corpus.review import (
    NON_WAIVABLE_BLOCKER_PREFIXES,
    ReviewRefused,
    apply_reviews,
    apply_waivers,
    build_release_candidate_manifest,
    corpus_manifest_for_release,
    load_ledger,
    record_decision,
    release_candidate_issues,
    release_candidates,
)
from aivo_ml.corpus.sft_corpus.seeds import (
    ATTESTATION_REFERENCE,
    ATTESTATION_SIGNER_ROLE,
    attestation_payload,
    load_seeds,
    rights_basis_status,
)
from aivo_ml.corpus.sft_corpus.verification import verifier_sids, verify_corpus
from aivo_ml.evals.fingerprints import FingerprintIndex
from aivo_ml.receipts import SigningKeyring

KEYRING = SigningKeyring(keys={1: "test-sft-review-key"}, active_version=1)
OTHER_KEYRING = SigningKeyring(keys={1: "some-other-key"}, active_version=1)
NOW = "2026-09-01T21:00:00Z"
HELDOUT = Path(__file__).resolve().parent / "fixtures" / "eval-assets" / "heldout-documents.jsonl"
WAIVED_BY = "release-manager: test fixture"


@pytest.fixture(autouse=True)
def _no_ambient_signing_keys(monkeypatch):
    """These suites prove keyring handling; an operator's or CI's ambient
    AIVO_TRAINING_RECEIPT_KEY_V<N> must never leak into them."""
    for name in list(os.environ):
        if name.startswith("AIVO_TRAINING_RECEIPT_KEY_V"):
            monkeypatch.delenv(name, raising=False)


@pytest.fixture(scope="module")
def bundle():
    return load_seeds()


@pytest.fixture(scope="module")
def schema():
    return load_example_schema()


@pytest.fixture(scope="module")
def verified(bundle, schema):
    result = verify_corpus(generate_tutor(bundle, "nova"), bundle, [], schema)
    assert len(result.accepted) >= 50
    return result


@pytest.fixture(scope="module")
def heldout():
    rows = [json.loads(line) for line in HELDOUT.read_text().splitlines() if line.strip()]
    return [(row["id"], row["text"]) for row in rows]


@pytest.fixture(scope="module")
def verified_with_firewall(bundle, schema, heldout):
    """The same nova sample verified with evaluation items AND a fingerprint
    index (a FIXTURE index: enough to exercise the release path, never a claim
    about the real private evaluations)."""
    index = FingerprintIndex.from_items(heldout, source_family="aivo-private-holdouts")
    result = verify_corpus(
        generate_tutor(bundle, "nova"), bundle, heldout, schema, evaluation_index=index
    )
    assert result.reports["contamination"]["firewallStatus"] == "scanned"
    return result


def _waivers(blockers):
    return [
        {"blocker": b, "reason": "initial experiment: partial release", "waivedBy": WAIVED_BY}
        for b in blockers
    ]


def _write_attestation(path: Path, bundle, keyring=KEYRING, tamper: str | None = None) -> None:
    payload = attestation_payload(bundle, "rights-owner: test fixture", "test attestation", NOW)
    if tamper == "document":
        payload["documentDigest"] = "sha256:" + "0" * 64
    signature = sign_document(payload, ATTESTATION_SIGNER_ROLE, keyring, signed_at=NOW)
    if tamper == "signer":
        signature = sign_document(payload, "someone-else", keyring, signed_at=NOW)
    path.write_text(json.dumps({**payload, "signature": signature}) + "\n")


# ── Rights basis: derived from a signed attestation, never asserted ──


def test_rights_basis_is_awaiting_without_rows(bundle, tmp_path):
    status = rights_basis_status(bundle, KEYRING, tmp_path / "none.jsonl")
    assert status["status"] == "awaiting_human_attestation"
    assert status["reasons"] == ["no-attestation-rows"]
    assert status["reference"] == ATTESTATION_REFERENCE


def test_signed_current_attestation_is_in_force(bundle, tmp_path):
    path = tmp_path / "sig.jsonl"
    _write_attestation(path, bundle)
    status = rights_basis_status(bundle, KEYRING, path)
    assert status["status"] == "attested" and len(status["verifiedRows"]) == 1


@pytest.mark.parametrize(
    ("tamper", "keyring", "reason"),
    [
        ("document", KEYRING, "attestation-document-changed-since-signature"),
        ("signer", KEYRING, f"signer-not-{ATTESTATION_SIGNER_ROLE}"),
        (None, OTHER_KEYRING, "signature-mismatch"),
    ],
)
def test_tampered_or_foreign_attestations_do_not_count(bundle, tmp_path, tamper, keyring, reason):
    path = tmp_path / "sig.jsonl"
    _write_attestation(path, bundle, tamper=tamper)
    status = rights_basis_status(bundle, keyring, path)
    assert status["status"] == "awaiting_human_attestation"
    assert any(reason in r for r in status["reasons"]), status["reasons"]


def test_attestation_without_a_keyring_is_unverifiable(bundle, tmp_path, monkeypatch):
    path = tmp_path / "sig.jsonl"
    _write_attestation(path, bundle)
    status = rights_basis_status(bundle, None, path)
    assert status["status"] == "awaiting_human_attestation"
    assert any("signature-unverifiable" in r for r in status["reasons"])
    # An ambient key matching the signature changes nothing: keyring=None means None.
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "test-sft-review-key")
    assert rights_basis_status(bundle, None, path)["status"] == "awaiting_human_attestation"


# ── Recording decisions ──────────────────────────────────────────────


def test_record_decision_refuses_bad_roles_refs_and_unverified_items(verified, tmp_path):
    ledger = tmp_path / "ledger.jsonl"
    item = verified.accepted[0]
    with pytest.raises(ReviewRefused) as role:
        record_decision(ledger, item, "approved", "automation", "r-1", keyring=KEYRING)
    assert any("reviewer-role-not-accepted" in i for i in role.value.issues)
    with pytest.raises(ReviewRefused) as ref:
        record_decision(ledger, item, "approved", "educator", "  ", keyring=KEYRING)
    assert any("reviewer-ref-empty" in i for i in ref.value.issues)
    with pytest.raises(ReviewRefused) as unsigned:
        record_decision(ledger, item, "approved", "educator", "r-1", keyring=None)
    assert any("signing-unavailable" in i for i in unsigned.value.issues)
    unverified = copy.deepcopy(item)
    unverified["verdicts"]["safety"] = "not-evaluated"
    with pytest.raises(ReviewRefused) as notpass:
        record_decision(ledger, unverified, "approved", "educator", "r-1", keyring=KEYRING)
    assert any("cannot-approve-unverified-item" in i for i in notpass.value.issues)
    assert not ledger.exists()


def test_library_calls_never_sign_or_verify_with_an_ambient_key(verified, tmp_path, monkeypatch):
    """A set AIVO_TRAINING_RECEIPT_KEY_V1 (same value as the fixture keyring)
    must not turn keyring=None into a signature or a verification."""
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "test-sft-review-key")
    ledger = tmp_path / "ledger.jsonl"
    item = verified.accepted[0]
    with pytest.raises(ReviewRefused) as refused:
        record_decision(ledger, item, "approved", "educator", "r-1", keyring=None)
    assert any("signing-unavailable" in i for i in refused.value.issues)
    assert not ledger.exists()
    record_decision(ledger, item, "approved", "educator", "r-1", keyring=KEYRING, now=NOW)
    rows = load_ledger(ledger)
    stamped, report = apply_reviews([item], rows, None)
    assert stamped[0]["reviewer"]["state"] == "pending"
    assert any("signature-unverifiable" in r for i in report["ignored"] for r in i["reasons"])
    assert "no-verified-ledger-row" in release_candidate_issues(item, rows, None)
    assert release_candidates(stamped, rows, None) == []
    stamped, _ = apply_reviews([item], rows, KEYRING)
    assert stamped[0]["reviewer"]["state"] == "approved", "the explicit keyring verifies"


def test_decisions_are_signed_digest_bound_and_latest_wins(verified, tmp_path):
    ledger = tmp_path / "ledger.jsonl"
    items = verified.accepted[:3]
    record_decision(ledger, items[0], "approved", "educator", "r-1", keyring=KEYRING, now=NOW)
    record_decision(
        ledger,
        items[1],
        "rejected",
        "child_safety_reviewer",
        "r-2",
        keyring=KEYRING,
        now=NOW,
        notes="too long",
    )
    record_decision(ledger, items[2], "approved", "educator", "r-1", keyring=KEYRING, now=NOW)
    record_decision(
        ledger,
        items[2],
        "rejected",
        "curriculum_sme",
        "r-3",
        keyring=KEYRING,
        now="2026-09-01T22:00:00Z",
    )
    rows = load_ledger(ledger)
    assert len(rows) == 4 and all(r["signature"]["alg"] == "hmac-sha256" for r in rows)
    assert rows[0]["exampleDigest"] == example_digest(items[0])

    stamped, report = apply_reviews(items, rows, KEYRING)
    assert report["applied"] == 3 and report["ignored"] == []
    assert stamped[0]["reviewer"]["state"] == "approved"
    assert stamped[0]["reviewer"]["role"] == "educator"
    assert stamped[0]["reviewer"]["decisionDigest"].startswith("sha256:")
    assert (
        stamped[1]["reviewer"]["state"] == "rejected"
        and stamped[1]["reviewer"]["notes"] == "too long"
    )
    assert stamped[2]["reviewer"]["state"] == "rejected", "the later decision wins"
    assert [e["exampleId"] for e in release_candidates(stamped, rows, KEYRING)] == [
        items[0]["exampleId"]
    ]
    assert release_candidates(stamped, rows, OTHER_KEYRING) == []
    assert release_candidates(stamped, [], KEYRING) == [], "no rows: nothing is a candidate"


def test_a_changed_item_silently_loses_its_approval(verified, tmp_path):
    ledger = tmp_path / "ledger.jsonl"
    item = verified.accepted[0]
    record_decision(ledger, item, "approved", "educator", "r-1", keyring=KEYRING, now=NOW)
    tampered = copy.deepcopy(item)
    tampered["selected"]["responseText"] += " Also, the answer is 42."
    stamped, report = apply_reviews([tampered], load_ledger(ledger), KEYRING)
    assert stamped[0]["reviewer"]["state"] == "pending"
    assert report["ignored"][0]["reasons"] == ["digest-mismatch"]


def test_unsigned_or_foreign_key_rows_are_ignored(verified, tmp_path):
    ledger = tmp_path / "ledger.jsonl"
    item = verified.accepted[0]
    record_decision(ledger, item, "approved", "educator", "r-1", keyring=KEYRING, now=NOW)
    record_decision(
        ledger, item, "rejected", "educator", "r-1", allow_unsigned=True, now="2026-09-01T23:00:00Z"
    )
    rows = load_ledger(ledger)
    stamped, report = apply_reviews([item], rows, KEYRING)
    assert stamped[0]["reviewer"]["state"] == "approved"
    assert any("unsigned" in i["reasons"] for i in report["ignored"])
    stamped, report = apply_reviews([item], rows, OTHER_KEYRING)
    assert stamped[0]["reviewer"]["state"] == "pending"
    assert any("signature-mismatch" in i["reasons"] for i in report["ignored"])


# ── Release candidacy and the dataset-release gate ───────────────────


def test_manifest_is_honest_about_every_blocker(verified, bundle, tmp_path):
    items = verified.accepted
    coverage = measure_coverage(items, bundle, verifier_sids())
    rights = rights_basis_status(bundle, KEYRING, tmp_path / "none.jsonl")
    manifest = build_release_candidate_manifest(
        items, items, items, bundle, coverage, verified.reports, rights, 1, "0.0.0-test", now=NOW
    )
    assert manifest["status"] == "built-pending-review"
    blockers = manifest["releaseBlockers"]
    assert any(b.startswith("rights-basis:awaiting_human_attestation") for b in blockers)
    assert any(b.startswith("unreviewed-items:") for b in blockers)
    assert "no-approved-items" in blockers
    assert any(b.startswith("coverage:HOLD") for b in blockers)
    assert "contamination-firewall:BLOCKED_REAL_ENV:no-fingerprint-index" in blockers
    assert "contamination-ngram:no-evaluation-items" in blockers
    assert manifest["reports"]["contamination"]["firewallStatus"] == "BLOCKED_REAL_ENV"
    assert manifest["approvedArtifactDigest"] is None
    assert manifest["counts"]["releaseCandidates"] == 0


def test_the_projection_enforces_the_manifests_release_blockers(verified, bundle, tmp_path):
    """The build manifest's blockers are binding on corpus_manifest_for_release:
    absent → refused; standing → refused; waived by a named person with a
    reason → passes and the waiver is recorded; the non-waivable ones (rights
    basis, nothing approved, safety/privacy findings, contamination pass not
    run) refuse even when a waiver names them."""
    ledger = tmp_path / "ledger.jsonl"
    items = verified.accepted[:3]
    for item in items:
        record_decision(ledger, item, "approved", "educator", "r-1", keyring=KEYRING, now=NOW)
    rows = load_ledger(ledger)
    stamped, _ = apply_reviews(items, rows, KEYRING)
    sig = tmp_path / "sig.jsonl"
    _write_attestation(sig, bundle)
    attested = rights_basis_status(bundle, KEYRING, sig)
    coverage = measure_coverage(stamped, bundle, verifier_sids())
    manifest = build_release_candidate_manifest(
        verified.accepted,
        verified.accepted,
        stamped,
        bundle,
        coverage,
        verified.reports,
        attested,
        1,
        "0.0.0-test",
        now=NOW,
        rows=rows,
        keyring=KEYRING,
    )
    blockers = manifest["releaseBlockers"]
    assert any(b.startswith("coverage:HOLD") for b in blockers)
    assert "contamination-firewall:BLOCKED_REAL_ENV:no-fingerprint-index" in blockers
    common = {"rows": rows, "keyring": KEYRING}
    args = (stamped, bundle, attested, "s.jsonl", "0", "r", "2026-09-01")

    with pytest.raises(ReviewRefused) as absent:
        corpus_manifest_for_release(*args, **common)
    assert any(i.startswith("release-blockers-not-supplied") for i in absent.value.issues)

    with pytest.raises(ReviewRefused) as standing:
        corpus_manifest_for_release(*args, **common, release_blockers=blockers)
    assert any(i.startswith("release-blocker:coverage:HOLD") for i in standing.value.issues)

    with pytest.raises(ReviewRefused) as unwaivable:
        corpus_manifest_for_release(
            *args, **common, release_blockers=blockers, waivers=_waivers(blockers)
        )
    assert any(
        i == "blocker-not-waivable:contamination-firewall:BLOCKED_REAL_ENV:no-fingerprint-index"
        for i in unwaivable.value.issues
    ), unwaivable.value.issues

    waivable = [b for b in blockers if not b.startswith(NON_WAIVABLE_BLOCKER_PREFIXES)]
    assert waivable, blockers
    for bad in (
        {"blocker": waivable[0], "reason": "", "waivedBy": WAIVED_BY},
        {"blocker": waivable[0], "reason": "ok", "waivedBy": " "},
        {"blocker": "something-else", "reason": "ok", "waivedBy": WAIVED_BY},
    ):
        remaining, problems, accepted = apply_waivers(waivable, [bad])
        assert problems and accepted == [] and remaining == waivable, bad
    remaining, problems, accepted = apply_waivers(waivable, _waivers(waivable))
    assert remaining == [] and problems == [] and len(accepted) == len(waivable)
    manifest_out, _, _ = corpus_manifest_for_release(
        *args, **common, release_blockers=waivable, waivers=_waivers(waivable)
    )
    notes = manifest_out.sources[0].notes
    assert all(f"waived blocker {b}" in notes and WAIVED_BY in notes for b in waivable)


def test_release_gate_accepts_approved_attested_items_and_refuses_otherwise(
    verified_with_firewall, bundle, tmp_path, monkeypatch
):
    """End to end on the nova sample verified WITH evaluation items and a
    (fixture) fingerprint index: twelve signed approvals, an attested rights
    basis, the remaining waivable blockers (coverage HOLD, unreviewed items)
    waived by a named person → the dataset-release gate releases; the same
    projection with the rights basis unattested is refused at BOTH layers."""
    verified = verified_with_firewall
    ledger = tmp_path / "ledger.jsonl"
    items = verified.accepted[:12]
    for item in items:
        record_decision(ledger, item, "approved", "educator", "r-1", keyring=KEYRING, now=NOW)
    rows = load_ledger(ledger)
    stamped, _ = apply_reviews(verified.accepted, rows, KEYRING)
    approved = release_candidates(stamped, rows, KEYRING)
    assert len(approved) == 12

    sig = tmp_path / "sig.jsonl"
    _write_attestation(sig, bundle)
    attested = rights_basis_status(bundle, KEYRING, sig)
    coverage = measure_coverage(stamped, bundle, verifier_sids())
    build = build_release_candidate_manifest(
        verified.accepted,
        verified.accepted,
        stamped,
        bundle,
        coverage,
        verified.reports,
        attested,
        1,
        "0.0.0-test",
        now=NOW,
        rows=rows,
        keyring=KEYRING,
    )
    blockers = build["releaseBlockers"]
    assert not any(b.startswith("contamination-") for b in blockers), blockers
    assert not any(b.startswith(NON_WAIVABLE_BLOCKER_PREFIXES) for b in blockers), blockers
    manifest, ledger_obj, docs = corpus_manifest_for_release(
        approved,
        bundle,
        attested,
        "shards/aivo-pedagogy-sft.jsonl",
        "0.0.0-test",
        "r-1",
        "2026-09-01",
        rows=rows,
        keyring=KEYRING,
        release_blockers=blockers,
        waivers=_waivers(blockers),
    )
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", "test-sft-review-key")
    bundle_out = release_dataset(
        manifest, ledger_obj, docs, [], "aivo-pedagogy-sft", "0.0.0-test", keyring=KEYRING, now=NOW
    )
    assert bundle_out["datasetReceipt"]["outcome"] == "released"
    assert bundle_out["datasetManifest"]["documentCount"] == 12
    assert bundle_out["datasetManifest"]["dataOrigin"] == "synthetic"
    assert all(WAIVED_BY in s.notes for s in manifest.sources)

    unattested = rights_basis_status(bundle, KEYRING, tmp_path / "none.jsonl")
    unattested_build = build_release_candidate_manifest(
        verified.accepted,
        verified.accepted,
        stamped,
        bundle,
        coverage,
        verified.reports,
        unattested,
        1,
        "0.0.0-test",
        now=NOW,
        rows=rows,
        keyring=KEYRING,
    )
    with pytest.raises(ReviewRefused) as projection_refused:
        corpus_manifest_for_release(
            approved,
            bundle,
            unattested,
            "shards/aivo-pedagogy-sft.jsonl",
            "0.0.0-test",
            "r-1",
            "2026-09-01",
            rows=rows,
            keyring=KEYRING,
            release_blockers=unattested_build["releaseBlockers"],
            waivers=_waivers(unattested_build["releaseBlockers"]),
        )
    assert any(
        i.startswith("blocker-not-waivable:rights-basis:awaiting_human_attestation")
        for i in projection_refused.value.issues
    )
    # Defence in depth: a caller that lies about the blockers still hits the
    # dataset-release gate's own rights check.
    manifest2, ledger2, docs2 = corpus_manifest_for_release(
        approved,
        bundle,
        unattested,
        "shards/aivo-pedagogy-sft.jsonl",
        "0.0.0-test",
        "r-1",
        "2026-09-01",
        rows=rows,
        keyring=KEYRING,
        release_blockers=[],
    )
    with pytest.raises(DatasetReleaseRefused) as refused:
        release_dataset(
            manifest2,
            ledger2,
            docs2,
            [],
            "aivo-pedagogy-sft",
            "0.0.0-test",
            keyring=KEYRING,
            now=NOW,
        )
    assert any(
        "commercial-training-permission-not-granted:unclear" in i for i in refused.value.issues
    )


def test_pending_or_rejected_items_can_never_be_projected_into_a_release(
    verified, bundle, tmp_path
):
    attested_path = tmp_path / "sig.jsonl"
    _write_attestation(attested_path, bundle)
    attested = rights_basis_status(bundle, KEYRING, attested_path)
    pending = verified.accepted[:2]
    with pytest.raises(ReviewRefused) as refused:
        corpus_manifest_for_release(
            pending,
            bundle,
            attested,
            "s.jsonl",
            "0",
            "r",
            "2026-09-01",
            rows=[],
            keyring=KEYRING,
            release_blockers=[],
        )
    assert any(i.startswith("not-releasable:") for i in refused.value.issues)
    rejected = copy.deepcopy(pending[0])
    rejected["reviewer"] = {
        "state": "rejected",
        "role": "educator",
        "reviewedAt": NOW,
        "reviewerRef": "r-1",
        "notes": None,
        "decisionDigest": "sha256:" + "1" * 64,
    }
    assert release_candidates([rejected], [], KEYRING) == []
    approved_but_failing = copy.deepcopy(pending[0])
    approved_but_failing["reviewer"] = {**rejected["reviewer"], "state": "approved"}
    approved_but_failing["verdicts"]["privacy"] = "fail"
    assert release_candidates([approved_but_failing], [], KEYRING) == []


# ── Tamper: a reviewer block is never trusted without its ledger row ─


def _forged_approval(item: dict) -> dict:
    forged = copy.deepcopy(item)
    forged["reviewer"] = {
        "state": "approved",
        "role": "educator",
        "reviewedAt": NOW,
        "reviewerRef": "x",
        "notes": None,
        "decisionDigest": "sha256:" + "a" * 64,
    }
    return forged


def test_pre_stamped_approval_without_a_ledger_row_is_reset_and_refused(verified, bundle, tmp_path):
    """The contract alone cannot tell a forged block from a real one (any
    well-formed digest validates); the module-level gate must."""
    forged = _forged_approval(verified.accepted[0])
    assert validate_example(forged) == []
    stamped, report = apply_reviews([forged], [], KEYRING)
    assert stamped[0]["reviewer"]["state"] == "pending"
    assert stamped[0]["reviewer"]["decisionDigest"] is None
    assert report == {"applied": 0, "ignored": []}
    assert release_candidates([forged], [], KEYRING) == []
    assert "no-verified-ledger-row" in release_candidate_issues(forged, [], KEYRING)
    sig = tmp_path / "sig.jsonl"
    _write_attestation(sig, bundle)
    attested = rights_basis_status(bundle, KEYRING, sig)
    with pytest.raises(ReviewRefused) as refused:
        corpus_manifest_for_release(
            [forged],
            bundle,
            attested,
            "s.jsonl",
            "0",
            "r",
            "2026-09-01",
            rows=[],
            keyring=KEYRING,
            release_blockers=[],
        )
    assert any(
        i.startswith("not-releasable:") and "no-verified-ledger-row" in i
        for i in refused.value.issues
    )
    coverage = measure_coverage([forged], bundle, verifier_sids())
    rights = rights_basis_status(bundle, KEYRING, tmp_path / "none.jsonl")
    manifest = build_release_candidate_manifest(
        [forged], [forged], [forged], bundle, coverage, {}, rights, 1, "0.0.0-test", now=NOW
    )
    assert (
        manifest["counts"]["releaseCandidates"] == 0
        and "no-approved-items" in (manifest["releaseBlockers"])
    )


def test_release_candidacy_requires_the_verified_row_behind_the_reviewer_block(verified, tmp_path):
    ledger = tmp_path / "ledger.jsonl"
    item = verified.accepted[0]
    record_decision(ledger, item, "approved", "educator", "r-1", keyring=KEYRING, now=NOW)
    rows = load_ledger(ledger)
    stamped, _ = apply_reviews([item], rows, KEYRING)
    assert release_candidate_issues(stamped[0], rows, KEYRING) == []
    assert len(release_candidates(stamped, rows, KEYRING)) == 1

    digest_tampered = copy.deepcopy(stamped[0])
    digest_tampered["reviewer"]["decisionDigest"] = "sha256:" + "b" * 64
    assert "decision-digest-mismatch" in release_candidate_issues(digest_tampered, rows, KEYRING)

    assert "no-verified-ledger-row" in release_candidate_issues(stamped[0], rows, OTHER_KEYRING)
    assert "no-verified-ledger-row" in release_candidate_issues(stamped[0], rows, None)

    other_bytes = copy.deepcopy(stamped[0])
    other_bytes["selected"]["responseText"] += " x"
    assert "no-verified-ledger-row" in release_candidate_issues(other_bytes, rows, KEYRING)

    borrowed = copy.deepcopy(verified.accepted[1])
    borrowed["reviewer"] = copy.deepcopy(stamped[0]["reviewer"])
    assert "no-verified-ledger-row" in release_candidate_issues(borrowed, rows, KEYRING)

    # A later rejection supersedes the approval even if a block still says approved.
    record_decision(
        ledger,
        item,
        "rejected",
        "curriculum_sme",
        "r-3",
        keyring=KEYRING,
        now="2026-09-01T22:00:00Z",
    )
    rows2 = load_ledger(ledger)
    issues = release_candidate_issues(stamped[0], rows2, KEYRING)
    assert "latest-verified-decision:rejected" in issues
    assert "decision-digest-mismatch" in issues
    assert release_candidates(stamped, rows2, KEYRING) == []
    restamped, _ = apply_reviews([item], rows2, KEYRING)
    assert restamped[0]["reviewer"]["state"] == "rejected"

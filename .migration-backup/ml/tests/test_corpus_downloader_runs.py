"""CC-24 — end-to-end acquisition runs against a loopback fixture server.

Every planted attack / failure the prompt names is exercised here through the
full path (signed plan → card gate → URL policy → connector → archive guard →
landing zone → signed receipt + exclusion ledger): unapproved source or
version, budget exhaustion, wrong checksum, changed bytes versus the approved
snapshot, terms drift, partial runs, cancellation + resume, idempotent re-runs,
concurrency, credential hygiene, redirect-to-private, oversized bodies, gzip
bombs, tombstones and revocation propagation. No external network.
"""

from __future__ import annotations

import copy
import io
import json
import logging
import socket
import sys
import threading
from pathlib import Path
from urllib.parse import parse_qs

import pytest

from aivo_ml.acquisition import corpus_downloader
from aivo_ml.acquisition.corpus_downloader import (
    CorpusAcquisitionRefused,
    RunOptions,
    acquire_corpus,
)
from aivo_ml.acquisition.landing_zone import LandingZone, LocalRawObjectStore, raw_object_key
from aivo_ml.acquisition.receipts import payload_digest
from aivo_ml.acquisition.receipts_corpus import CorpusAcquisitionReceipt, load_corpus_receipt
from aivo_ml.acquisition.url_policy import PinnedHTTPConnection
from aivo_ml.corpus.normalize.pipeline import RawSnapshotManifest
from aivo_ml.corpus.source_cards import raw_zone_download_blockers

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "downloader"))
import harness as hx

BODY_A = b"Programme of study A (fixture)\n" * 40
BODY_B = b"Programme of study B (fixture)\n" * 40
TOKEN = "hf_FIXTUREtoken0123456789abcdefXYZ"  # synthetic, token-SHAPED on purpose


@pytest.fixture
def server():
    with hx.FixtureServer() as srv:
        srv.add("/asset", BODY_A, headers={"ETag": '"fx-a"'})
        srv.add("/b.txt", BODY_B)
        yield srv


@pytest.fixture
def zone(tmp_path):
    return LandingZone(LocalRawObjectStore(tmp_path / "zone"))


def options(mapping=None, **kw) -> RunOptions:
    base = {
        "fixture_mode": True,
        "fixture_overrides": hx.fixture_overrides(mapping),
        "sleep": lambda s: None,
    }
    base.update(kw)
    return RunOptions(**base)


def ledger_for(server, classification="TRAINING_CANDIDATE"):
    card = hx.bind_card_to_server(
        hx.load_card("gb-nc-2014-collection"), server, "/asset", BODY_A, etag='"fx-a"'
    )
    return hx.make_ledger([card], {hx.COLLECTION: classification})


def two_object_plan(server, ledger, **entry_kwargs):
    objects = entry_kwargs.pop(
        "objects",
        [hx.bulk_object(server, "asset", "/asset"), hx.bulk_object(server, "b", "/b.txt")],
    )
    entry = hx.entry_for(
        ledger, hx.COLLECTION, hx.COLLECTION_VERSION, server, objects=objects, **entry_kwargs
    )
    return hx.make_plan([entry])


def run(
    plan, digest, ledger, zone, tmp_path, run_id=None, keyring=hx.KEYRING, opts=None, name="run"
):
    return acquire_corpus(
        plan,
        digest,
        ledger,
        zone,
        tmp_path / name,
        run_id=run_id,
        keyring=keyring,
        options=opts or options(),
    )


# ── Happy path ───────────────────────────────────────────────────────


def test_completed_run_lands_content_addressed_objects_and_writes_signed_evidence(
    server, zone, tmp_path
):
    ledger = ledger_for(server)
    plan, digest = two_object_plan(server, ledger)
    result = run(plan, digest, ledger, zone, tmp_path)
    receipt = result.receipt
    assert receipt.outcome == "completed" and receipt.verify(hx.KEYRING) == []
    entry = receipt.entries[0]
    assert entry["outcome"] == "landed" and entry["counts"] == {
        "planned": 2,
        "landed": 2,
        "excluded": 0,
    }
    keys = {o["objectKey"] for o in entry["objects"]}
    assert keys == {
        raw_object_key(hx.COLLECTION, hx.COLLECTION_VERSION, hx.sha256_hex(b))
        for b in (BODY_A, BODY_B)
    }
    for key in keys:
        assert zone.store.exists(key)
    asset = next(o for o in entry["objects"] if o["objectRef"] == "asset")
    assert (
        asset["etag"] == '"fx-a"'
        and asset["httpStatus"] == 200
        and asset["mediaType"] == "text/plain"
    )
    assert (
        asset["finalUrl"] == server.url("/asset")
        and asset["isCardAsset"] is True
        and asset["attempts"] == 1
    )
    assert asset["connectorVersion"] == "1.0.0" and asset["checksumVerification"] == {
        "method": "none",
        "status": "not-declared",
    }
    assert entry["divergence"] == [] and entry["reviewState"] == "awaiting_review"
    assert (
        receipt.plan_digest == digest
        and receipt.fixture_mode
        and receipt.landing_zone["authoritative"] is False
    )
    assert receipt.budgets_consumed["requests"] == 3  # robots.txt + 2 objects
    assert (
        receipt.budgets_consumed["bytes"] == len(BODY_A) + len(BODY_B)
        and receipt.budgets_consumed["documents"] == 2
    )
    # evidence on disk: receipt (digest convention = CC-28), ledger, checkpoint, snapshot (CC-25 shape)
    on_disk = json.loads(result.receipt_path.read_text())
    assert payload_digest(on_disk) == receipt.digest()
    assert load_corpus_receipt(result.receipt_path).verify(hx.KEYRING) == []
    assert result.ledger_path.read_text() == "" and receipt.exclusion_count == 0
    checkpoint = hx.load_json(tmp_path / "run" / "checkpoint.json")
    assert set(checkpoint["entries"]["e-gb-dfe-nc-2014"]["landed"]) == {"asset", "b"}
    snapshot = result.snapshots["e-gb-dfe-nc-2014"]
    manifest = RawSnapshotManifest.from_dict(snapshot)
    assert (
        manifest.acquisition_plan_digest == digest
        and manifest.acquisition_receipt_digest == receipt.digest()
    )
    assert {o.sha256 for o in manifest.objects} == {hx.sha256_hex(BODY_A), hx.sha256_hex(BODY_B)}
    assert manifest.objects[0].authority_id == hx.COLLECTION and manifest.objects[
        0
    ].path.startswith("raw/")
    assert zone.list_snapshot_ids(hx.COLLECTION, hx.COLLECTION_VERSION) == [snapshot["snapshotId"]]
    assert list((tmp_path / "zone" / "receipts" / receipt.run_id).glob("*.json"))
    assert not (tmp_path / "run" / "staging").exists()
    # the local store root reads as CC-25's --snapshot-root: object path == key
    assert (tmp_path / "zone" / Path(*manifest.objects[0].path.split("/"))).read_bytes() in (
        BODY_A,
        BODY_B,
    )


# ── Refusals BEFORE any network request ──────────────────────────────


def test_plan_problems_refuse_before_any_network_request(server, zone, tmp_path):
    ledger = ledger_for(server)
    plan, digest = two_object_plan(server, ledger)
    tampered = copy.deepcopy(plan)
    tampered["entries"][0]["budgets"]["maxBytes"] += 1
    with pytest.raises(CorpusAcquisitionRefused) as exc:
        run(tampered, digest, ledger, zone, tmp_path, name="tampered")
    assert (
        any("plan-digest-mismatch" in i for i in exc.value.issues)
        and exc.value.receipt.outcome == "failed"
    )
    with pytest.raises(CorpusAcquisitionRefused) as exc:
        run(plan, digest, ledger, zone, tmp_path, keyring=None, name="nokey")
    assert any("signature-unverifiable" in i for i in exc.value.issues)
    with pytest.raises(CorpusAcquisitionRefused) as exc:
        acquire_corpus(
            plan,
            digest,
            ledger,
            zone,
            tmp_path / "prod",
            keyring=hx.KEYRING,
            options=RunOptions(fixture_overrides=hx.fixture_overrides()),
        )
    assert any("landing-zone-not-authoritative" in i for i in exc.value.issues)
    with pytest.raises(CorpusAcquisitionRefused) as exc:
        run(plan, None, ledger, zone, tmp_path, name="unpinned")
    assert any("plan-digest-not-pinned" in i for i in exc.value.issues)
    assert server.requests == []  # NOTHING was fetched
    failed = load_corpus_receipt(tmp_path / "tampered" / "receipt.json")
    assert failed.outcome == "failed" and failed.issues and failed.verify(hx.KEYRING) == []


@pytest.mark.parametrize(
    "classification",
    ["REFERENCE_OR_RAG_ONLY", "EVALUATION_ONLY", "HOLD_RIGHTS_UNCLEAR", "REJECTED"],
)
def test_training_acquisition_of_non_training_cards_is_refused_without_a_request(
    server, zone, tmp_path, classification
):
    ledger = ledger_for(server, classification)
    plan, digest = two_object_plan(server, ledger)
    result = run(plan, digest, ledger, zone, tmp_path)
    assert result.receipt.outcome == "failed" and result.receipt.entries[0]["outcome"] == "refused"
    assert result.exclusions[0].kind == "refused" and result.exclusions[0].reason.startswith(
        "source-card-gate:"
    )
    assert server.requests == [] and zone.store.list_keys("raw/") == []


def test_unapproved_version_and_stale_card_digest_are_refused_while_the_approved_entry_lands(
    server, zone, tmp_path
):
    ledger = ledger_for(server)
    good = hx.entry_for(
        ledger,
        hx.COLLECTION,
        hx.COLLECTION_VERSION,
        server,
        objects=[hx.bulk_object(server, "asset", "/asset")],
        entry_id="e-good",
    )
    unapproved = dict(good, entryId="e-unapproved", sourceCardVersion="2020-01-01")
    stale = dict(
        good,
        entryId="e-stale",
        sourceCardDigest="sha256:" + "1" * 64,
        purpose="reference_retrieval",
    )
    plan, digest = hx.make_plan([good, unapproved, stale])
    result = run(plan, digest, ledger, zone, tmp_path)
    by_id = {e["entryId"]: e for e in result.receipt.entries}
    assert by_id["e-good"]["outcome"] == "landed"
    assert (
        by_id["e-unapproved"]["outcome"] == "refused"
        and "source-card-missing-or-ambiguous" in by_id["e-unapproved"]["blockers"][0]
    )
    assert (
        by_id["e-stale"]["outcome"] == "refused"
        and "source-card-digest-mismatch" in by_id["e-stale"]["blockers"][0]
    )
    assert result.receipt.outcome == "partial" and server.count("/asset") == 1


def test_reference_only_card_may_be_acquired_for_reference_purpose(server, zone, tmp_path):
    ledger = ledger_for(server, "REFERENCE_OR_RAG_ONLY")
    plan, digest = two_object_plan(server, ledger, purpose="reference_retrieval")
    result = run(plan, digest, ledger, zone, tmp_path)
    assert (
        result.receipt.outcome == "completed"
        and result.snapshots["e-gb-dfe-nc-2014"]["purpose"] == "reference_retrieval"
    )


# ── Budgets ──────────────────────────────────────────────────────────


def test_signed_byte_budget_cannot_be_exceeded(server, zone, tmp_path):
    ledger = ledger_for(server)
    budgets = dict(
        hx.DEFAULT_ENTRY_BUDGETS, maxBytes=len(BODY_A) + 10, maxObjectBytes=len(BODY_A) + 10
    )
    plan, digest = two_object_plan(server, ledger, budgets=budgets)
    result = run(plan, digest, ledger, zone, tmp_path)
    assert result.receipt.outcome == "partial"
    entry = result.receipt.entries[0]
    assert entry["counts"]["landed"] == 1 and entry["outcome"] == "partial"
    assert any(r.reason.startswith("budget-exceeded:bytes") for r in result.exclusions)
    assert not zone.store.exists(
        raw_object_key(hx.COLLECTION, hx.COLLECTION_VERSION, hx.sha256_hex(BODY_B))
    )
    assert result.receipt.budgets_consumed["bytes"] <= budgets["maxBytes"]


def test_document_request_and_spend_budgets_stop_the_run(server, zone, tmp_path):
    ledger = ledger_for(server)
    plan, digest = two_object_plan(
        server, ledger, budgets=dict(hx.DEFAULT_ENTRY_BUDGETS, maxDocuments=1)
    )
    result = run(plan, digest, ledger, zone, tmp_path, name="docs")
    assert (
        any(r.reason.startswith("budget-exceeded:documents:2>1") for r in result.exclusions)
        and result.receipt.outcome == "partial"
    )
    plan, digest = two_object_plan(
        server, ledger, budgets=dict(hx.DEFAULT_ENTRY_BUDGETS, maxRequests=2)
    )  # robots + 1 object
    result = run(plan, digest, ledger, zone, tmp_path, name="reqs")
    assert any(r.reason.startswith("budget-exceeded:requests:3>2") for r in result.exclusions)
    spend = dict(
        hx.DEFAULT_PLAN_BUDGETS,
        spend={"maxUnits": 1.5, "unitsPerRequest": 1.0, "unitsPerMebibyte": 0.0},
    )
    entry = hx.entry_for(
        ledger,
        hx.COLLECTION,
        hx.COLLECTION_VERSION,
        server,
        objects=[hx.bulk_object(server, "asset", "/asset"), hx.bulk_object(server, "b", "/b.txt")],
    )
    plan, digest = hx.make_plan([entry], budgets=spend)
    result = run(plan, digest, ledger, zone, tmp_path, name="spend")
    assert (
        any(r.reason.startswith("budget-exceeded:spend") for r in result.exclusions)
        and result.receipt.budgets_consumed["spendUnits"] <= 1.5
    )
    plan_total, digest_total = hx.make_plan(
        [entry], budgets=dict(hx.DEFAULT_PLAN_BUDGETS, maxTotalBytes=len(BODY_A) + 1)
    )
    entry_ok = copy.deepcopy(entry)
    entry_ok["budgets"]["maxBytes"] = len(BODY_A) + 1
    entry_ok["budgets"]["maxObjectBytes"] = len(BODY_A) + 1
    plan_total, digest_total = hx.make_plan(
        [entry_ok], budgets=dict(hx.DEFAULT_PLAN_BUDGETS, maxTotalBytes=len(BODY_A) + 1)
    )
    result = run(plan_total, digest_total, ledger, zone, tmp_path, name="total")
    assert (
        result.receipt.outcome == "partial"
        and result.receipt.budgets_consumed["bytes"] <= len(BODY_A) + 1
    )


# ── Checksums, signatures, archives, hostile network ─────────────────


def test_wrong_declared_checksum_refuses_the_object_and_stops_the_entry(server, zone, tmp_path):
    ledger = ledger_for(server)
    objects = [
        hx.bulk_object(server, "asset", "/asset", expectedSha256="0" * 64),
        hx.bulk_object(server, "b", "/b.txt"),
    ]
    plan, digest = two_object_plan(server, ledger, objects=objects)
    result = run(plan, digest, ledger, zone, tmp_path)
    assert result.receipt.outcome == "failed"
    reasons = [r.reason for r in result.exclusions]
    assert "checksum-mismatch:plan" in reasons and "stopped:stop-condition" in reasons
    assert zone.store.list_keys("raw/") == []  # mismatching bytes are never landed
    assert server.count("/b.txt") == 0  # stopOnChecksumMismatch halted the entry
    ok = [hx.bulk_object(server, "asset", "/asset", expectedSha256=hx.sha256_hex(BODY_A))]
    plan, digest = two_object_plan(server, ledger, objects=ok)
    result = run(plan, digest, ledger, zone, tmp_path, name="ok")
    assert result.receipt.entries[0]["objects"][0]["checksumVerification"] == {
        "method": "plan",
        "status": "verified",
    }


def test_checksum_sidecar_and_ed25519_signature_are_verified_or_refused(server, zone, tmp_path):
    ledger = ledger_for(server)
    server.add("/asset.sha256", f"{hx.sha256_hex(BODY_A)}  asset\n".encode())
    server.add("/wrong.sha256", b"deadbeef" * 8 + b"  asset\n")
    plan, digest = two_object_plan(
        server,
        ledger,
        objects=[
            hx.bulk_object(server, "asset", "/asset", checksumUrl=server.url("/asset.sha256"))
        ],
    )
    result = run(plan, digest, ledger, zone, tmp_path, name="sidecar")
    assert result.receipt.entries[0]["objects"][0]["checksumVerification"] == {
        "method": "sidecar",
        "status": "verified",
    }
    plan, digest = two_object_plan(
        server,
        ledger,
        objects=[
            hx.bulk_object(server, "asset", "/asset", checksumUrl=server.url("/wrong.sha256"))
        ],
    )
    result = run(plan, digest, ledger, zone, tmp_path, name="sidecar-wrong")
    assert next(r.reason for r in result.exclusions) == "checksum-mismatch:sidecar"
    try:
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
    except ImportError:
        Ed25519PrivateKey = None
    if Ed25519PrivateKey is not None:
        from cryptography.hazmat.primitives import serialization

        key = Ed25519PrivateKey.generate()
        pub = (
            key.public_key()
            .public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
            .hex()
        )
        sig = key.sign(BODY_A).hex()
        spec = {"alg": "ed25519", "publicKeyHex": pub, "signatureHex": sig}
        plan, digest = two_object_plan(
            server, ledger, objects=[hx.bulk_object(server, "asset", "/asset", signature=spec)]
        )
        result = run(plan, digest, ledger, zone, tmp_path, name="sig-ok")
        assert result.receipt.entries[0]["objects"][0]["signatureVerification"] == {
            "alg": "ed25519",
            "status": "verified",
        }
        bad = dict(spec, signatureHex=key.sign(BODY_B).hex())
        plan, digest = two_object_plan(
            server, ledger, objects=[hx.bulk_object(server, "asset", "/asset", signature=bad)]
        )
        result = run(plan, digest, ledger, zone, tmp_path, name="sig-bad")
        assert (
            result.exclusions[0].reason == "signature-mismatch"
            and result.receipt.outcome == "failed"
        )
    else:
        spec = {"alg": "ed25519", "publicKeyHex": "0" * 64, "signatureHex": "0" * 128}
        plan, digest = two_object_plan(
            server, ledger, objects=[hx.bulk_object(server, "asset", "/asset", signature=spec)]
        )
        result = run(plan, digest, ledger, zone, tmp_path, name="sig-unavailable")
        assert result.exclusions[0].reason == "signature-unavailable"  # a BLOCKER, never a warning


def test_hostile_payloads_and_redirects_fail_closed_end_to_end(server, zone, tmp_path):
    ledger = ledger_for(server)
    server.add("/bomb.gz", hx.gzip_bomb(64), content_type="application/gzip")
    server.add("/huge.txt", b"h" * (3 * 1024 * 1024))
    server.redirect("/priv", "https://internal.test/x")
    server.add("/bad-type", b"<html>", content_type="text/x-unexpected")
    server.add("/tar-bad", hx.zip_bytes({"../../escape": b"x"}), content_type="application/zip")
    objects = [
        hx.bulk_object(server, "bomb", "/bomb.gz"),
        hx.bulk_object(server, "huge", "/huge.txt"),
        hx.bulk_object(server, "priv", "/priv"),
        hx.bulk_object(server, "type", "/bad-type"),
        hx.bulk_object(server, "zip", "/tar-bad"),
        hx.bulk_object(server, "asset", "/asset"),
    ]
    budgets = dict(
        hx.DEFAULT_ENTRY_BUDGETS, maxObjectBytes=2 * 1024 * 1024, maxBytes=8 * 1024 * 1024
    )
    network = hx.network_for(server, hosts=(hx.FIXTURE_HOST,))
    network["allowedHosts"].append("internal.test")
    plan, digest = two_object_plan(
        server,
        ledger,
        objects=objects,
        budgets=budgets,
        network=network,
        archiveBounds={
            "maxDecompressedBytes": 1024 * 1024,
            "maxRatio": 100.0,
            "maxMembers": 100,
            "maxNestingDepth": 1,
        },
        stopConditions={
            "maxFailures": 0,
            "maxConsecutiveFailures": 0,
            "stopOnChecksumMismatch": True,
            "stopOnTermsChange": True,
        },
    )
    result = run(
        plan,
        digest,
        ledger,
        zone,
        tmp_path,
        opts=options({**hx.default_mapping(), "internal.test": ["10.0.0.5"]}),
    )
    reasons = {r.object_ref: r.reason for r in result.exclusions}
    assert reasons["bomb"].startswith("archive-refused:archive-bomb:decompressed-exceeds")
    assert reasons["huge"] == "fetch:body_too_large"
    assert reasons["priv"] == "fetch:private_address_blocked"
    assert reasons["type"] == "fetch:media_type_mismatch"
    assert reasons["zip"].startswith("archive-refused:archive-member-unsafe")
    assert "asset" not in reasons and result.receipt.entries[0]["counts"]["landed"] == 1
    assert result.receipt.outcome == "partial"
    assert zone.store.list_keys("raw/") == [
        raw_object_key(hx.COLLECTION, hx.COLLECTION_VERSION, hx.sha256_hex(BODY_A))
    ]
    assert not list((tmp_path / "run").glob("**/*.part"))


# ── Snapshots: divergence, approvals, idempotency ────────────────────


def test_changed_bytes_after_approval_create_a_new_snapshot_that_reenters_review(
    server, zone, tmp_path
):
    ledger = ledger_for(server)
    plan, digest = two_object_plan(
        server, ledger, objects=[hx.bulk_object(server, "asset", "/asset")]
    )
    first = run(plan, digest, ledger, zone, tmp_path, name="run1")
    snap1 = first.snapshots["e-gb-dfe-nc-2014"]["snapshotId"]
    sid, ver = hx.COLLECTION, hx.COLLECTION_VERSION
    zone.record_approval(sid, ver, snap1, "legal_rights", hx.LEGAL_A, "ok", hx.NOW, hx.KEYRING)
    zone.record_approval(sid, ver, snap1, "educational_data", hx.ADMIN_C, "ok", hx.NOW, hx.KEYRING)
    assert zone.approved_snapshot_ids(sid, ver, hx.KEYRING) == [snap1]
    approved_bytes = zone.store.get(f"snapshots/{sid}/{ver}/{snap1}.json")
    # the publisher silently changes the document (bytes AND ETag)
    server.add("/asset", BODY_A + b"changed\n", headers={"ETag": '"fx-a2"'})
    second = run(plan, digest, ledger, zone, tmp_path, name="run2")
    entry = second.receipt.entries[0]
    snap2 = entry["snapshotId"]
    assert (
        snap2 != snap1
        and entry["reviewState"] == "awaiting_review"
        and entry["supersedesSnapshotId"] == snap1
    )
    assert entry["outcome"] == "landed_review_required" and second.receipt.outcome == "partial"
    assert set(entry["divergence"]) == {
        "content-sha256-changed:asset",
        "etag-changed:asset",
        f"differs-from-approved-snapshot:{snap1}",
    }
    assert (
        zone.store.get(f"snapshots/{sid}/{ver}/{snap1}.json") == approved_bytes
    )  # never overwritten
    assert sorted(zone.list_snapshot_ids(sid, ver)) == sorted([snap1, snap2])
    assert zone.approved_snapshot_ids(sid, ver, hx.KEYRING) == [snap1]
    assert second.receipt.verify(hx.KEYRING) == []
    # a redirect to a different host than the reviewers saw is divergence too
    server.add("/asset", BODY_A, headers={"ETag": '"fx-a"'})
    server.redirect("/asset", server.url("/moved", hx.OTHER_HOST))
    server.add("/moved", BODY_A, headers={"ETag": '"fx-a"'})
    net = hx.network_for(server, hosts=(hx.FIXTURE_HOST, hx.OTHER_HOST))
    plan3, digest3 = two_object_plan(
        server, ledger, objects=[hx.bulk_object(server, "asset", "/asset")], network=net
    )
    third = run(plan3, digest3, ledger, zone, tmp_path, name="run3")
    div = third.receipt.entries[0]["divergence"]
    assert "final-url-changed:asset" in div and "redirect-host-changed:asset" in div


def test_identical_rerun_is_idempotent_and_reacquisition_of_approved_material_is_recorded(
    server, zone, tmp_path
):
    ledger = ledger_for(server)
    plan, digest = two_object_plan(server, ledger)
    first = run(plan, digest, ledger, zone, tmp_path, name="run1")
    sid, ver = hx.COLLECTION, hx.COLLECTION_VERSION
    snap = first.snapshots["e-gb-dfe-nc-2014"]["snapshotId"]
    second = run(plan, digest, ledger, zone, tmp_path, name="run2")
    assert (
        second.snapshots["e-gb-dfe-nc-2014"]["snapshotId"] == snap
        and second.receipt.outcome == "completed"
    )
    audit_ops = [a["op"] for a in zone.store.audit if a["key"].startswith("raw/")]
    assert audit_ops == ["put", "put", "put-idempotent", "put-idempotent"]
    assert (
        zone.list_snapshot_ids(sid, ver) == [snap] and second.receipt.run_id != first.receipt.run_id
    )
    zone.record_approval(sid, ver, snap, "legal_rights", hx.LEGAL_A, "ok", hx.NOW, hx.KEYRING)
    zone.record_approval(sid, ver, snap, "educational_data", hx.ADMIN_C, "ok", hx.NOW, hx.KEYRING)
    third = run(plan, digest, ledger, zone, tmp_path, name="run3")
    assert (
        third.receipt.entries[0]["reviewState"] == "approved"
        and third.receipt.outcome == "completed"
    )
    assert "idempotent-reacquisition-of-approved-snapshot" in third.receipt.notes


# ── Partial runs, retries, cancellation, resume, concurrency ─────────


def test_partial_run_cannot_report_complete_and_retries_are_bounded_and_recorded(
    server, zone, tmp_path
):
    ledger = ledger_for(server)
    server.add("/flaky", BODY_B, fail_times=1, fail_status=503)
    server.add("/down", b"", fail_times=99, fail_status=500)
    objects = [
        hx.bulk_object(server, "asset", "/asset"),
        hx.bulk_object(server, "flaky", "/flaky"),
        hx.bulk_object(server, "down", "/down"),
    ]
    plan, digest = two_object_plan(server, ledger, objects=objects)
    result = run(plan, digest, ledger, zone, tmp_path)
    assert result.receipt.outcome == "partial" and result.receipt.entries[0]["outcome"] == "partial"
    flaky = next(o for o in result.receipt.entries[0]["objects"] if o["objectRef"] == "flaky")
    assert flaky["attempts"] == 2 and flaky["retryHistory"][0]["code"] == "http_status"
    down = next(r for r in result.exclusions if r.object_ref == "down")
    assert (
        down.kind == "failed" and down.reason == "fetch:http_status" and "status=500" in down.detail
    )
    assert server.count("/down") == 1 + hx.DEFAULT_ENTRY_BUDGETS["maxRetries"]  # bounded
    doc = json.loads(result.receipt_path.read_text())
    doc["outcome"] = "completed"
    assert (
        "outcome-overstated:completed>partial" in CorpusAcquisitionReceipt.from_dict(doc).validate()
    )


def test_cancellation_mid_stream_then_resume_from_checkpoint(server, zone, tmp_path):
    ledger = ledger_for(server)
    server.add("/slow", chunks=[b"s" * 4096] * 40, chunk_delay_s=0.02)
    objects = [
        hx.bulk_object(server, "asset", "/asset"),
        hx.bulk_object(server, "slow", "/slow"),
        hx.bulk_object(server, "b", "/b.txt"),
    ]
    plan, digest = two_object_plan(server, ledger, objects=objects)
    cancel = threading.Event()
    threading.Timer(0.15, cancel.set).start()
    first = run(
        plan,
        digest,
        ledger,
        zone,
        tmp_path,
        run_id="acqrun-" + "c" * 16,
        opts=options(cancel=cancel),
    )
    assert first.receipt.outcome == "cancelled" and first.receipt.cancelled
    kinds = {r.object_ref: r.kind for r in first.exclusions}
    assert kinds["slow"] == "cancelled" and kinds.get("b") == "cancelled"
    assert first.receipt.entries[0]["counts"]["landed"] == 1
    assert not list((tmp_path / "run").glob("**/*.part"))
    checkpoint = hx.load_json(tmp_path / "run" / "checkpoint.json")
    assert (
        list(checkpoint["entries"]["e-gb-dfe-nc-2014"]["landed"]) == ["asset"]
        and checkpoint["cancelled"] is True
    )
    server.routes["/slow"] = hx.Route(body=b"s" * 4096)
    second = run(plan, digest, ledger, zone, tmp_path, run_id="acqrun-" + "c" * 16)
    assert second.receipt.outcome == "completed" and second.receipt.resumed
    assert server.count("/asset") == 1  # not re-fetched
    assert {o["objectRef"]: o["resumed"] for o in second.receipt.entries[0]["objects"]} == {
        "asset": True,
        "b": False,
        "slow": False,
    }
    other_entry = hx.entry_for(
        ledger,
        hx.COLLECTION,
        hx.COLLECTION_VERSION,
        server,
        objects=[hx.bulk_object(server, "asset", "/asset")],
    )
    other_plan, other_digest = hx.make_plan([other_entry], plan_id="acq-plan-other")
    with pytest.raises(CorpusAcquisitionRefused) as exc:
        run(other_plan, other_digest, ledger, zone, tmp_path, run_id="acqrun-" + "c" * 16)
    assert any("checkpoint-plan-digest-mismatch" in i for i in exc.value.issues)


def test_concurrency_cap_is_honoured_and_budgets_stay_consistent(server, zone, tmp_path):
    ledger = ledger_for(server)
    for i in range(6):
        server.add(f"/p{i}.txt", f"part {i}\n".encode() * 50)
    objects = [hx.bulk_object(server, f"p{i}", f"/p{i}.txt") for i in range(6)]
    plan, digest = two_object_plan(
        server, ledger, objects=objects, budgets=dict(hx.DEFAULT_ENTRY_BUDGETS, concurrency=3)
    )
    result = run(plan, digest, ledger, zone, tmp_path)
    assert (
        result.receipt.outcome == "completed" and result.receipt.entries[0]["counts"]["landed"] == 6
    )
    assert (
        result.receipt.budgets_consumed["requests"] == 7
        and result.receipt.budgets_consumed["documents"] == 6
    )
    assert result.receipt.budgets_consumed["bytes"] == sum(
        len(f"part {i}\n".encode()) * 50 for i in range(6)
    )
    assert len(zone.store.list_keys("raw/")) == 6
    plan, digest = two_object_plan(
        server,
        ledger,
        objects=objects,
        budgets=dict(hx.DEFAULT_ENTRY_BUDGETS, concurrency=3, maxDocuments=4),
    )
    result = run(plan, digest, ledger, zone, tmp_path, name="capped")
    assert (
        result.receipt.entries[0]["counts"]["landed"] <= 4
        and result.receipt.budgets_consumed["documents"] <= 4
    )
    assert result.receipt.outcome == "partial"


# ── API connector ────────────────────────────────────────────────────


def test_api_json_pages_are_landed_and_bounded_by_pages_and_documents(server, zone, tmp_path):
    ledger = ledger_for(server)
    pages = {
        None: {"items": [{"id": 1}, {"id": 2}], "next": "c2"},
        "c2": {"items": [{"id": 3}, {"id": 4}], "next": "c3"},
        "c3": {"items": [{"id": 5}], "next": "c4"},
        "c4": {"items": [{"id": 6}], "next": None},
    }
    server.add(
        "/api",
        variants={cursor: json.dumps(page).encode() for cursor, page in pages.items()},
        variant_param="cursor",
        content_type="application/json",
    )
    connector = {
        "kind": "api_json",
        "version": "1.0.0",
        "config": {
            "endpoint": server.url("/api"),
            "query": {"action": "query", "format": "json"},
            "itemsPath": "items",
            "cursorPath": "next",
            "cursorParam": "cursor",
            "maxPages": 3,
        },
    }
    entry = hx.entry_for(
        ledger, hx.COLLECTION, hx.COLLECTION_VERSION, server, connector=connector, entry_id="e-api"
    )
    plan, digest = hx.make_plan([entry])
    result = run(plan, digest, ledger, zone, tmp_path)
    assert result.receipt.outcome == "completed"
    objs = result.receipt.entries[0]["objects"]
    assert [o["objectRef"] for o in objs] == [
        "page-00000",
        "page-00001",
        "page-00002",
    ]  # maxPages bounds it
    assert [o["items"] for o in objs] == [2, 2, 1] and result.receipt.budgets_consumed[
        "documents"
    ] == 5
    assert objs[0]["parserVersion"] == "api-json-cursor@1.0.0" and objs[0]["queryDigest"]
    assert "cursor" not in objs[0]["requestedUrl"] and objs[1]["requestedUrl"] == server.url("/api")
    queries = [parse_qs(r["query"]) for r in server.requests_for("/api")]
    assert queries[0] == {"action": ["query"], "format": ["json"]}
    # the cursor goes ONLY into the named query parameter of the SAME endpoint
    assert queries[1]["cursor"] == ["c2"] and queries[2]["cursor"] == ["c3"] and len(queries) == 3
    assert {o["sha256"] for o in objs} == {
        hx.sha256_hex(json.dumps(pages[c]).encode()) for c in (None, "c2", "c3")
    }


def test_api_json_document_budget_and_unsafe_cursor_stop_pagination(server, zone, tmp_path):
    ledger = ledger_for(server)
    server.add(
        "/api",
        variants={
            None: json.dumps({"items": [1, 2, 3], "next": "c2"}).encode(),
            "c2": json.dumps({"items": [4], "next": "../../etc"}).encode(),
        },
        variant_param="cursor",
        content_type="application/json",
    )
    connector = {
        "kind": "api_json",
        "version": "1.0.0",
        "config": {
            "endpoint": server.url("/api"),
            "query": {},
            "itemsPath": "items",
            "cursorPath": "next",
            "cursorParam": "cursor",
            "maxPages": 5,
        },
    }
    entry = hx.entry_for(
        ledger,
        hx.COLLECTION,
        hx.COLLECTION_VERSION,
        server,
        connector=connector,
        entry_id="e-api",
        budgets=dict(hx.DEFAULT_ENTRY_BUDGETS, maxDocuments=2),
    )
    plan, digest = hx.make_plan([entry])
    result = run(plan, digest, ledger, zone, tmp_path)
    reasons = {r.object_ref: r.reason for r in result.exclusions}
    assert reasons == {"page-00000": "budget-exceeded:documents:3>2"}
    # The page is parsed and charged BEFORE it lands: over the signed document
    # budget means NOT in the zone, NOT in a snapshot, nothing landed at all.
    assert result.receipt.outcome == "failed" and result.receipt.entries[0]["outcome"] == "refused"
    assert result.receipt.entries[0]["counts"] == {"planned": 1, "landed": 0, "excluded": 1}
    assert zone.store.list_keys("raw/") == [] and result.snapshots == {}
    assert server.count("/api") == 1  # page 2 was never requested once the budget was gone
    entry2 = dict(entry, budgets=dict(hx.DEFAULT_ENTRY_BUDGETS, maxDocuments=50))
    plan, digest = hx.make_plan([entry2])
    result = run(plan, digest, ledger, zone, tmp_path, name="cursor")
    assert any(r.reason == "parser:api-page-cursor-unsafe" for r in result.exclusions)
    assert result.receipt.outcome == "partial"  # a parser refusal is never "complete"
    assert server.count("/api") == 3  # pages 1 and 2 only: the unsafe cursor was never requested
    # the page whose cursor was hostile is refused as a whole — it never lands
    assert [o["objectRef"] for o in result.receipt.entries[0]["objects"]] == ["page-00000"]


# ── Terms, robots, tombstones, revocation, exclusions ────────────────


def test_live_terms_drift_and_robots_rules_refuse_the_entry(server, zone, tmp_path):
    ledger = ledger_for(server)
    server.add("/licence", b"CC BY 4.0 legal code (fixture)\n", content_type="text/html")
    good_terms = {
        "url": server.url("/licence"),
        "expectedSha256": hx.sha256_hex(b"CC BY 4.0 legal code (fixture)\n"),
    }
    plan, digest = two_object_plan(
        server, ledger, objects=[hx.bulk_object(server, "asset", "/asset")], termsCheck=good_terms
    )
    result = run(plan, digest, ledger, zone, tmp_path, name="terms-ok")
    assert (
        result.receipt.outcome == "completed"
        and result.receipt.entries[0]["termsLiveCheck"]["status"] == "verified"
    )
    drift = dict(good_terms, expectedSha256="9" * 64)
    plan, digest = two_object_plan(
        server, ledger, objects=[hx.bulk_object(server, "asset", "/asset")], termsCheck=drift
    )
    result = run(plan, digest, ledger, zone, tmp_path, name="terms-drift")
    assert (
        result.receipt.outcome == "failed"
        and result.exclusions[0].reason == "terms-changed:licence-snapshot-sha256"
    )
    assert server.count("/asset") == 1  # nothing fetched after the terms changed
    server.add("/robots.txt", b"User-agent: *\nDisallow: /asset\n")
    plan, digest = two_object_plan(
        server,
        ledger,
        objects=[hx.bulk_object(server, "asset", "/asset"), hx.bulk_object(server, "b", "/b.txt")],
    )
    result = run(plan, digest, ledger, zone, tmp_path, name="robots")
    reasons = {r.object_ref: r.reason for r in result.exclusions}
    assert (
        reasons == {"asset": "robots-disallows-live"}
        and result.receipt.entries[0]["counts"]["landed"] == 1
    )
    assert result.receipt.entries[0]["robots"][server.hostport()]["status"] == "parsed"
    plan, digest = two_object_plan(
        server,
        ledger,
        objects=[hx.bulk_object(server, "b", "/b.txt")],
        robotsSnapshotSha256="0129cd2f8fbed65504a8d5bfc1e0d1f2c4083cef58e05c402c294e7a0ffe3fcc",
    )
    result = run(plan, digest, ledger, zone, tmp_path, name="robots-drift")
    assert result.exclusions[0].reason == "terms-changed:robots-snapshot-sha256"


def test_tombstoned_and_revoked_sources_are_refused_and_expected_exclusions_are_ledgered(
    server, zone, tmp_path
):
    collection = hx.bind_card_to_server(
        hx.load_card("gb-nc-2014-collection"), server, "/asset", BODY_A, etag='"fx-a"'
    )
    figure = hx.load_card("gb-nc-2014-maths-ks1-figure")
    doc = hx.load_card("gb-nc-2014-maths-ks1")
    ledger = hx.make_ledger(
        [collection, doc, figure],
        {
            hx.COLLECTION: "TRAINING_CANDIDATE",
            hx.DOCUMENT: "TRAINING_CANDIDATE",
            hx.FIGURE: "REJECTED",
        },
    )
    entry = hx.entry_for(
        ledger,
        hx.COLLECTION,
        hx.COLLECTION_VERSION,
        server,
        objects=[hx.bulk_object(server, "asset", "/asset")],
        expectedExclusions=[hx.FIGURE],
    )
    plan, digest = hx.make_plan([entry])
    result = run(plan, digest, ledger, zone, tmp_path, name="excl")
    assert result.receipt.outcome == "completed"
    assert [(r.kind, r.reason) for r in result.exclusions] == [
        ("excluded", f"expected-exclusion:{hx.FIGURE}")
    ]
    sid, ver = hx.COLLECTION, hx.COLLECTION_VERSION
    ledger.decide(
        sid,
        ver,
        hx.LEGAL_A,
        "legal-compliance",
        "rights withdrawn",
        hx.NOW,
        kind="revoke",
        keyring=hx.KEYRING,
    )
    assert zone.propagate_revocations(ledger, "u-ops", hx.NOW, hx.KEYRING)
    result = run(plan, digest, ledger, zone, tmp_path, name="revoked")
    blockers = result.receipt.entries[0]["blockers"]
    assert any(b.startswith("revoked:") for b in blockers) and any(
        b.startswith("tombstoned:") for b in blockers
    )
    assert server.count("/asset") == 1 and result.receipt.outcome == "failed"


# ── Secrets never in logs, receipts, ledger, snapshots ───────────────


def test_credentials_and_payloads_never_enter_logs_or_evidence(
    server, zone, tmp_path, monkeypatch, caplog
):
    monkeypatch.setenv("AIVO_TEST_ACQ_TOKEN", TOKEN)
    ledger = ledger_for(server)
    server.redirect("/hop", server.url("/landed", hx.OTHER_HOST))
    server.add("/landed", b"secret-looking payload body 0xDEADBEEF\n")
    server.add("/broken", b"", fail_times=99, fail_status=500)
    network = hx.network_for(
        server,
        hosts=(hx.FIXTURE_HOST, hx.OTHER_HOST),
        auth={"headerName": "Authorization", "envVar": "AIVO_TEST_ACQ_TOKEN"},
    )
    objects = [
        hx.bulk_object(server, "asset", "/asset"),
        hx.bulk_object(server, "hop", "/hop"),
        hx.bulk_object(server, "broken", "/broken"),
    ]
    plan, digest = two_object_plan(server, ledger, objects=objects, network=network)
    with caplog.at_level(logging.DEBUG, logger="aivo_ml.acquisition"):
        result = run(plan, digest, ledger, zone, tmp_path)
    assert server.requests_for("/hop")[0]["headers"]["authorization"] == TOKEN
    assert "authorization" not in server.requests_for("/landed")[0]["headers"]
    evidence = "\n".join(
        [
            caplog.text,
            result.receipt_path.read_text(),
            result.ledger_path.read_text(),
            json.dumps(result.snapshots),
            *(p.read_text() for p in (tmp_path / "zone").rglob("*.json")),
            (tmp_path / "run" / "checkpoint.json").read_text(),
        ]
    )
    assert (
        TOKEN not in evidence and "AIVO_TEST_ACQ_TOKEN" in result.receipt_path.read_text()
    )  # by NAME only
    assert "secret-looking payload" not in evidence and "DEADBEEF" not in evidence
    assert "?" not in json.dumps(
        [o["finalUrl"] for e in result.receipt.entries for o in e["objects"]]
    )
    assert result.receipt.verify(hx.KEYRING) == []
    assert caplog.records and all("Authorization" not in r.getMessage() for r in caplog.records)


# ── Planted-defect guard: the gate is wired ──────────────────────────


def test_planted_defect_downloader_is_wired_through_the_cc11_raw_zone_gate(server):
    assert corpus_downloader.RAW_ZONE_GATE is raw_zone_download_blockers
    from aivo_ml.acquisition.plan_verification import PlanEntry, entry_card_blockers

    ledger = hx.make_ledger(
        [hx.bind_card_to_server(hx.load_card("gb-nc-2014-collection"), server, "/asset", BODY_A)]
    )
    entry = PlanEntry.from_dict(
        hx.entry_for(
            ledger,
            hx.COLLECTION,
            hx.COLLECTION_VERSION,
            server,
            objects=[hx.bulk_object(server, "a", "/asset")],
        )
    )
    blockers, _ = entry_card_blockers(entry, ledger, hx.NOW)
    assert "raw-zone:self:no-policy-decision:awaiting_review" in blockers
    source = Path(corpus_downloader.__file__).read_text(encoding="utf-8")
    assert "raw_zone_download_blockers" in source


# ── Review-fix round: crafted archives, unexpected errors, production posture ──


@pytest.mark.parametrize("concurrency", [1, 3])
def test_corrupt_archives_from_upstream_fail_closed_with_receipt_and_ledger(
    server, zone, tmp_path, concurrency
):
    """Planted defect: a zip with a zeroed CRC used to crash `acquire_corpus`
    with `BadZipFile` after 1-2 objects had landed — no receipt, no ledger,
    `.part` files left behind. Every crafted archive is now a `failed` row."""
    ledger = ledger_for(server)
    server.add("/bad-crc.zip", hx.zip_bad_crc(), content_type="application/zip")
    server.add("/forged.zip", hx.zip_forged_sizes(), content_type="application/zip")
    server.add("/mismatch.zip", hx.zip_name_mismatch(), content_type="application/zip")
    server.add("/trunc.tar", hx.tar_truncated(), content_type="application/octet-stream")
    server.add("/trunc.tar.gz", hx.targz_truncated(), content_type="application/gzip")
    objects = [
        hx.bulk_object(server, "asset", "/asset"),
        hx.bulk_object(server, "bad-crc", "/bad-crc.zip"),
        hx.bulk_object(server, "forged", "/forged.zip"),
        hx.bulk_object(server, "mismatch", "/mismatch.zip"),
        hx.bulk_object(server, "trunc", "/trunc.tar"),
        hx.bulk_object(server, "truncgz", "/trunc.tar.gz"),
        hx.bulk_object(server, "b", "/b.txt"),
    ]
    plan, digest = two_object_plan(
        server,
        ledger,
        objects=objects,
        budgets=dict(hx.DEFAULT_ENTRY_BUDGETS, concurrency=concurrency),
    )
    name = f"run-c{concurrency}"
    result = run(plan, digest, ledger, zone, tmp_path, name=name)
    receipt = result.receipt
    assert receipt.outcome == "partial" and receipt.verify(hx.KEYRING) == []
    reasons = {r.object_ref: r.reason for r in result.exclusions}
    assert set(reasons) == {"bad-crc", "forged", "mismatch", "trunc", "truncgz"}
    for ref, reason in reasons.items():
        assert reason.startswith("archive-refused:archive-corrupt:"), (ref, reason)
    assert all(r.kind == "failed" for r in result.exclusions)
    entry = receipt.entries[0]
    assert entry["outcome"] == "partial"
    assert entry["counts"] == {"planned": 7, "landed": 2, "excluded": 5}
    run_dir = tmp_path / name
    assert result.receipt_path.is_file() and result.ledger_path.is_file()
    assert len(result.ledger_path.read_text().splitlines()) == 5
    assert not list(run_dir.glob("**/*.part")) and not (run_dir / "staging").exists()
    assert zone.store.list_keys(f"receipts/{receipt.run_id}/")
    assert zone.store.list_keys(f"ledgers/{receipt.run_id}/")
    assert zone.store.list_keys("raw/") == sorted(
        raw_object_key(hx.COLLECTION, hx.COLLECTION_VERSION, hx.sha256_hex(b))
        for b in (BODY_A, BODY_B)
    )
    checkpoint = hx.load_json(run_dir / "checkpoint.json")
    assert set(checkpoint["entries"]["e-gb-dfe-nc-2014"]["landed"]) == {"asset", "b"}
    assert checkpoint["consumed"] == receipt.budgets_consumed
    doc = json.loads(result.receipt_path.read_text())
    doc["outcome"] = "completed"
    assert "outcome-overstated:completed>partial" in (
        CorpusAcquisitionReceipt.from_dict(doc).validate()
    )


def test_unexpected_processing_errors_are_ledgered_and_the_run_still_writes_evidence(
    server, zone, tmp_path, monkeypatch, caplog
):
    ledger = ledger_for(server)
    plan, digest = two_object_plan(server, ledger)

    def explode(*_args, **_kwargs):
        raise RuntimeError("payload-fragment-that-must-not-leak")

    monkeypatch.setattr(corpus_downloader, "inspect_archive", explode)
    with caplog.at_level(logging.WARNING, logger="aivo_ml.acquisition.corpus_downloader"):
        result = run(plan, digest, ledger, zone, tmp_path, name="object-error")
    receipt = result.receipt
    assert receipt.outcome == "failed" and receipt.verify(hx.KEYRING) == []
    rows = [r for r in result.exclusions if r.reason == "object-processing-error:RuntimeError"]
    assert {r.object_ref for r in rows} == {"asset", "b"} and all(r.kind == "failed" for r in rows)
    evidence = result.receipt_path.read_text() + result.ledger_path.read_text() + caplog.text
    assert "payload-fragment-that-must-not-leak" not in evidence  # type only, never the message
    assert "acquisition.object-error" in caplog.text
    assert zone.store.list_keys("raw/") == []  # refused before landing
    assert zone.store.list_keys(f"receipts/{receipt.run_id}/")
    assert not list((tmp_path / "object-error").glob("**/*.part"))
    assert not (tmp_path / "object-error" / "staging").exists()

    class ExplodingConnector:
        kind = "http_bulk"
        version = "1.0.0"

        def initial_requests(self, _config, _card):
            raise KeyError("connector bug nobody planned for")

    monkeypatch.setattr(corpus_downloader, "connector_for", lambda _kind: ExplodingConnector())
    second = run(plan, digest, ledger, zone, tmp_path, name="entry-error")
    assert second.receipt.outcome == "failed" and second.receipt.verify(hx.KEYRING) == []
    entry = second.receipt.entries[0]
    assert entry["outcome"] == "failed" and entry["counts"] == {
        "planned": 0,
        "landed": 0,
        "excluded": 1,
    }
    assert entry["exclusions"][0]["reason"] == "entry-processing-error:KeyError"
    assert [r.reason for r in second.exclusions] == ["entry-processing-error:KeyError"]
    assert "nobody planned for" not in second.receipt_path.read_text()
    assert not (tmp_path / "entry-error" / "staging").exists()
    assert zone.store.list_keys(f"receipts/{second.receipt.run_id}/")
    assert server.count("/asset") == 1  # only the first run fetched; the entry error came first


def test_fixture_mode_and_unsigned_output_are_refused_in_production_like_environments(
    server, zone, tmp_path, monkeypatch
):
    """Planted defect: `RunOptions(fixture_mode=True)` against the local test
    double ran under NODE_ENV=production and could have produced a signed
    `completed` receipt whose bytes live on the Pod filesystem."""
    ledger = ledger_for(server)
    plan, digest = two_object_plan(server, ledger)
    monkeypatch.setenv("NODE_ENV", "production")
    with pytest.raises(CorpusAcquisitionRefused) as info:
        run(plan, digest, ledger, zone, tmp_path, opts=options(allow_unsigned=True), name="prod")
    issues = info.value.issues
    assert any(
        i.startswith("fixture-mode-forbidden-in-production-like-environment") for i in issues
    )
    assert "unsigned-output-forbidden-in-production-like-environment" in issues
    assert "fixture-overrides-forbidden-in-production-like-environment" in issues
    assert server.requests == []
    refused = load_corpus_receipt(tmp_path / "prod" / "receipt.json")
    assert refused.outcome == "failed" and refused.entries == [] and refused.fixture_mode is True
    assert zone.store.list_keys("raw/") == []
    # no relaxation at all: the local double is still not authoritative
    with pytest.raises(CorpusAcquisitionRefused) as plain:
        run(plan, digest, ledger, zone, tmp_path, opts=RunOptions(), name="prod-plain")
    assert any(i.startswith("landing-zone-not-authoritative") for i in plain.value.issues)
    assert server.requests == []
    for marker in ("ENV", "AIVO_ENV"):
        monkeypatch.setenv("NODE_ENV", "development")
        monkeypatch.setenv(marker, "staging")
        with pytest.raises(CorpusAcquisitionRefused):
            run(plan, digest, ledger, zone, tmp_path, name=f"staging-{marker}")
        monkeypatch.delenv(marker)
    assert server.requests == []
    monkeypatch.delenv("NODE_ENV")
    assert run(plan, digest, ledger, zone, tmp_path, name="dev").receipt.outcome == "completed"


# ── API connector: resume + idempotent re-run (review-round-2 P0) ────

THREE_PAGES = {
    None: {"items": [{"id": 1}, {"id": 2}], "next": "c2"},
    "c2": {"items": [{"id": 3}, {"id": 4}], "next": "c3"},
    "c3": {"items": [{"id": 5}], "next": None},
}


def api_pages_plan(server, ledger, pages, entry_id="e-api", **entry_kwargs):
    server.add(
        "/api",
        variants={cursor: json.dumps(page).encode() for cursor, page in pages.items()},
        variant_param="cursor",
        content_type="application/json",
    )
    connector = {
        "kind": "api_json",
        "version": "1.0.0",
        "config": {
            "endpoint": server.url("/api"),
            "query": {"action": "query"},
            "itemsPath": "items",
            "cursorPath": "next",
            "cursorParam": "cursor",
            "maxPages": 5,
        },
    }
    entry = hx.entry_for(
        ledger,
        hx.COLLECTION,
        hx.COLLECTION_VERSION,
        server,
        connector=connector,
        entry_id=entry_id,
        **entry_kwargs,
    )
    return hx.make_plan([entry])


def test_api_json_cancelled_mid_pagination_resumes_the_cursor_chain_and_lands_every_page(
    server, zone, tmp_path
):
    """Planted defect (review P0): a resumed api_json run stopped at the first
    checkpointed page and reported `completed` with ONE page (a verifying
    receipt). The resumed page is now read back from the zone, parsed again
    and the cursor chain continues: every page lands, nothing is re-fetched
    or re-charged, and the snapshot equals an uninterrupted run's."""
    ledger = ledger_for(server)
    plan, digest = api_pages_plan(server, ledger, THREE_PAGES)
    cancel = threading.Event()
    route = server.routes["/api"]

    def cancel_when_the_second_page_is_requested(request):
        if parse_qs(request["query"]).get("cursor") == ["c2"]:
            cancel.set()

    route.on_request = cancel_when_the_second_page_is_requested
    rid = "acqrun-" + "a" * 16
    first = run(plan, digest, ledger, zone, tmp_path, run_id=rid, opts=options(cancel=cancel))
    assert first.receipt.outcome == "cancelled" and first.receipt.cancelled
    entry = first.receipt.entries[0]
    assert entry["outcome"] == "cancelled"
    assert [o["objectRef"] for o in entry["objects"]] == ["page-00000"]
    assert {r.object_ref: r.kind for r in first.exclusions} == {"page-00001": "cancelled"}
    checkpoint = hx.load_json(tmp_path / "run" / "checkpoint.json")
    assert checkpoint["entries"]["e-api"]["landed"]["page-00000"]["items"] == 2
    assert checkpoint["entries"]["e-api"]["consumed"]["documents"] == 2
    route.on_request = None
    requests_before = server.count("/api")
    second = run(plan, digest, ledger, zone, tmp_path, run_id=rid)
    assert second.receipt.outcome == "completed" and second.receipt.resumed
    assert second.receipt.verify(hx.KEYRING) == []
    entry = second.receipt.entries[0]
    assert entry["outcome"] == "landed"
    assert entry["counts"] == {"planned": 3, "landed": 3, "excluded": 0}
    assert {o["objectRef"]: o["resumed"] for o in entry["objects"]} == {
        "page-00000": True,
        "page-00001": False,
        "page-00002": False,
    }
    assert [o["items"] for o in entry["objects"]] == [2, 2, 1]
    # the resumed page came from the zone: only the two later pages were fetched
    assert server.count("/api") - requests_before == 2
    queries = [parse_qs(r["query"]) for r in server.requests_for("/api")[requests_before:]]
    assert [q.get("cursor") for q in queries] == [["c2"], ["c3"]]
    # budgets restored from the checkpoint, never double-counted
    assert second.receipt.budgets_consumed["documents"] == 5
    assert entry["budgetsConsumed"]["documents"] == 5
    other_zone = LandingZone(LocalRawObjectStore(tmp_path / "zone2"))
    whole = run(plan, digest, ledger, other_zone, tmp_path, name="whole")
    assert whole.receipt.outcome == "completed"
    assert whole.snapshots["e-api"]["snapshotId"] == second.snapshots["e-api"]["snapshotId"]
    # the cancelled attempt's one-page snapshot and the complete one both sit in
    # the zone (write-once, awaiting review); the complete one is what a whole
    # run produces, so an approval of it is never spuriously superseded
    ids = zone.list_snapshot_ids(hx.COLLECTION, hx.COLLECTION_VERSION)
    assert len(ids) == 2 and second.snapshots["e-api"]["snapshotId"] in ids
    assert first.snapshots["e-api"]["snapshotId"] in ids
    assert first.snapshots["e-api"]["snapshotId"] != second.snapshots["e-api"]["snapshotId"]


def test_api_json_rerun_of_a_completed_run_with_the_same_run_id_is_idempotent(
    server, zone, tmp_path
):
    """Planted defect (review P0): re-running a COMPLETED 3-page run under its
    run id reported `completed` with one page and a DIFFERENT snapshot id
    (an approved api snapshot would have been spuriously superseded)."""
    ledger = ledger_for(server)
    plan, digest = api_pages_plan(server, ledger, THREE_PAGES)
    rid = "acqrun-" + "b" * 16
    first = run(plan, digest, ledger, zone, tmp_path, run_id=rid)
    assert first.receipt.outcome == "completed"
    raw_puts = [a for a in zone.store.audit if a["op"] == "put" and a["key"].startswith("raw/")]
    requests_before = server.count("/api")
    second = run(plan, digest, ledger, zone, tmp_path, run_id=rid)
    assert second.receipt.outcome == "completed" and second.receipt.resumed
    entry = second.receipt.entries[0]
    assert entry["counts"] == {"planned": 3, "landed": 3, "excluded": 0}
    assert len(entry["objects"]) == 3 and all(o["resumed"] for o in entry["objects"])
    assert server.count("/api") == requests_before  # not one request
    assert [
        a for a in zone.store.audit if a["op"] == "put" and a["key"].startswith("raw/")
    ] == raw_puts  # not one new byte
    assert second.snapshots["e-api"]["snapshotId"] == first.snapshots["e-api"]["snapshotId"]
    assert second.receipt.budgets_consumed == first.receipt.budgets_consumed
    assert zone.list_snapshot_ids(hx.COLLECTION, hx.COLLECTION_VERSION) == [
        first.snapshots["e-api"]["snapshotId"]
    ]


# ── Byte / spend budget on the wire (review-round-2 P1) ──────────────


class _CountingSocket:
    """Counts every byte the client pulls from the kernel (recv / recv_into,
    including through the response's buffered reader)."""

    def __init__(self, sock, counter):
        self._sock = sock
        self._counter = counter

    def recv_into(self, buffer, nbytes=0, flags=0):
        n = self._sock.recv_into(buffer, nbytes, flags)
        self._counter["bytes"] += n
        return n

    def recv(self, bufsize, flags=0):
        data = self._sock.recv(bufsize, flags)
        self._counter["bytes"] += len(data)
        return data

    def makefile(self, mode="r", buffering=None, **_kw):
        # Mirror socket.makefile: the real socket defers its close while a
        # file object is open on it (http.client closes the connection first).
        self._sock._io_refs += 1
        raw = socket.SocketIO(self, mode)  # type: ignore[arg-type]
        return io.BufferedReader(raw, 8192) if "r" in mode else io.BufferedWriter(raw, 8192)

    def __getattr__(self, name):
        return getattr(self._sock, name)


def counting_factory(counter):
    def factory(scheme, hostname, address, port, timeout):
        conn = PinnedHTTPConnection(hostname, address, port, timeout)
        real_connect = conn.connect

        def connect():
            real_connect()
            conn.sock = _CountingSocket(conn.sock, counter)

        conn.connect = connect  # type: ignore[method-assign]
        return conn

    return factory


def test_concurrent_workers_share_one_byte_budget_on_the_wire(server, zone, tmp_path):
    """Planted defect (review P1): N workers each saw the whole remaining byte
    budget, the fixture served every object and the refused bytes were never
    charged to the byte or spend meter. The byte budget is now RESERVED
    (atomically, entry then plan) before a request and settled to what the
    wire carried: two workers hold grants, two never ask, the refused stream
    stops at its grant and is charged, spend reflects every wire byte."""
    ledger = ledger_for(server)
    size = 256 * 1024
    for i in range(4):
        # close-delimited: the client must STREAM to learn the size
        server.add(f"/big{i}", bytes([65 + i]) * size, omit_content_length=True)
    objects = [hx.bulk_object(server, f"big{i}", f"/big{i}") for i in range(4)]
    budgets = dict(
        hx.DEFAULT_ENTRY_BUDGETS, concurrency=4, maxBytes=384 * 1024, maxObjectBytes=size
    )
    spend = dict(
        hx.DEFAULT_PLAN_BUDGETS,
        spend={"maxUnits": 100.0, "unitsPerRequest": 1.0, "unitsPerMebibyte": 4.0},
    )
    entry = hx.entry_for(
        ledger, hx.COLLECTION, hx.COLLECTION_VERSION, server, objects=objects, budgets=budgets
    )
    plan, digest = hx.make_plan([entry], budgets=spend)
    counter = {"bytes": 0}
    result = run(
        plan,
        digest,
        ledger,
        zone,
        tmp_path,
        opts=options(connection_factory=counting_factory(counter)),
    )
    consumed = result.receipt.budgets_consumed
    entry_doc = result.receipt.entries[0]
    assert result.receipt.outcome == "partial" and entry_doc["counts"]["landed"] == 1
    # 256 KiB landed + the 128 KiB the refused stream accepted before it was
    # stopped at its grant — charged, and exactly the signed budget
    assert consumed["bytes"] == budgets["maxBytes"]
    assert entry_doc["budgetsConsumed"]["bytes"] == budgets["maxBytes"]
    # pulled from the kernel: the budget plus one 8 KiB reader block and the
    # headers per response — never the 1 MiB four unbudgeted workers would take
    assert counter["bytes"] <= budgets["maxBytes"] + 24 * 1024
    assert len(result.exclusions) == 3
    assert any(
        row.reason == "budget-exceeded:bytes"
        and row.detail == f"grant={budgets['maxBytes'] - size}"
        for row in result.exclusions
    )
    for row in result.exclusions:
        assert row.kind == "refused"
        assert row.reason in {"budget-exceeded:bytes", "stopped:stop-condition"}
        if row.reason == "stopped:stop-condition":
            assert server.count(f"/{row.object_ref}") == 0
    assert sum(server.count(f"/big{i}") for i in range(4)) == 2  # two grants, two never asked
    assert consumed["requests"] == 3  # robots + the two requests that were sent
    assert consumed["documents"] == 2  # reserved before each request that was sent
    assert consumed["spendUnits"] == round(3 * 1.0 + consumed["bytes"] / (1024 * 1024) * 4.0, 6)
    assert result.receipt.verify(hx.KEYRING) == []


def test_refused_stream_bytes_are_charged_and_spend_bounds_the_grant(server, zone, tmp_path):
    ledger = ledger_for(server)
    server.add("/one", b"1" * 1000, omit_content_length=True)
    server.add("/two", b"2" * 1000, omit_content_length=True)
    objects = [hx.bulk_object(server, "one", "/one"), hx.bulk_object(server, "two", "/two")]
    plan, digest = two_object_plan(
        server,
        ledger,
        objects=objects,
        budgets=dict(hx.DEFAULT_ENTRY_BUDGETS, maxBytes=1500, maxObjectBytes=1000),
    )
    result = run(plan, digest, ledger, zone, tmp_path, name="bytes")
    consumed = result.receipt.budgets_consumed
    assert result.receipt.entries[0]["counts"]["landed"] == 1
    # the second stream got a 500-byte grant, accepted 500 bytes, was refused
    # at the grant — and those 500 bytes stay charged
    assert consumed["bytes"] == 1500 and consumed["requests"] == 3
    row = next(r for r in result.exclusions if r.object_ref == "two")
    assert (
        row.kind == "refused"
        and row.reason == "budget-exceeded:bytes"
        and row.detail == "grant=500"
    )
    # spend as the binding constraint: 0.3 units at 1 unit/MiB = 314 572 bytes
    size = 256 * 1024
    server.add("/big0", b"a" * size, omit_content_length=True)
    server.add("/big1", b"b" * size, omit_content_length=True)
    objects = [hx.bulk_object(server, "big0", "/big0"), hx.bulk_object(server, "big1", "/big1")]
    entry = hx.entry_for(
        ledger,
        hx.COLLECTION,
        hx.COLLECTION_VERSION,
        server,
        objects=objects,
        budgets=dict(hx.DEFAULT_ENTRY_BUDGETS, maxObjectBytes=size),
    )
    plan, digest = hx.make_plan(
        [entry],
        budgets=dict(
            hx.DEFAULT_PLAN_BUDGETS,
            spend={"maxUnits": 0.3, "unitsPerRequest": 0.0, "unitsPerMebibyte": 1.0},
        ),
    )
    result = run(plan, digest, ledger, zone, tmp_path, name="spend")
    consumed = result.receipt.budgets_consumed
    assert result.receipt.entries[0]["counts"]["landed"] == 1
    assert consumed["spendUnits"] <= 0.3
    assert consumed["bytes"] == size + int(0.05 * 1024 * 1024)  # the grant the spend room allowed
    assert any(r.reason == "budget-exceeded:bytes" for r in result.exclusions)

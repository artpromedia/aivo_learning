"""Re-signing after a key rotation refreshes HMACs and can change nothing else."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

ML_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ML_ROOT / "scripts"))

import resign_governance as rg  # noqa: E402

from aivo_ml.acquisition.approvals import (  # noqa: E402
    APPROVAL_STATES,
    ApprovalRecord,
    verify_ladder,
)
from aivo_ml.acquisition.receipts import (  # noqa: E402
    sign_document,
    verify_document_signature,
)
from aivo_ml.acquisition.service import CAPTURED_BY  # noqa: E402
from aivo_ml.receipts import SigningKeyring  # noqa: E402

V1 = {"AIVO_TRAINING_RECEIPT_KEY_V1": "retired-key"}
V2 = {"AIVO_TRAINING_RECEIPT_KEY_V2": "active-key"}
RING_V1 = SigningKeyring(keys={1: "retired-key"}, active_version=1)
RING_V2 = SigningKeyring(keys={2: "active-key"}, active_version=2)
SNAP = "snap-test"
WEIGHTS = "sha256:" + "a" * 64
REVIEWS = (
    ("security", "sec@example.org"),
    ("legal", "legal@example.org"),
    ("educational", "edu@example.org"),
    ("release", "release@example.org"),
)


def _fixture_tree(root: Path, *, snapshot_signed: bool = False) -> tuple[Path, list[dict]]:
    """A V1-signed ladder (4 rungs + embedded copies), two release approvals and
    two tool receipts, laid out like the real repository under ``root``."""
    approvals_dir = root / "ml/approvals/cand"
    approvals_dir.mkdir(parents=True)
    rungs = []
    state = APPROVAL_STATES[0]
    for i, (kind, reviewer) in enumerate(REVIEWS, start=1):
        record = ApprovalRecord(
            snapshot_id=SNAP,
            weights_digest=WEIGHTS,
            from_state=state,
            to_state=APPROVAL_STATES[i],
            review_kind=kind,
            reviewer=reviewer,
            decided_at="2026-09-01T00:00:00Z",
            rationale=f"{kind} reviewed",
        )
        record.sign(RING_V1)
        state = record.to_state
        rungs.append(record.to_dict())
        (approvals_dir / f"0{i}-{kind}.json").write_text(json.dumps(record.to_dict(), indent=2))
    snapshot = {
        "snapshotId": SNAP,
        "weightsDigest": WEIGHTS,
        "candidateId": "cand",
        "capturedBy": CAPTURED_BY,
        "approvalState": state,
        "approvals": rungs,
    }
    if snapshot_signed:
        payload = {k: v for k, v in snapshot.items() if k not in ("signature", "approvals")}
        payload["approvalState"] = APPROVAL_STATES[0]
        snapshot["signature"] = sign_document(payload, CAPTURED_BY, RING_V1)
    (approvals_dir / "00-snapshot.json").write_text(json.dumps(snapshot, indent=2))
    release = root / "ml/distill/releases/rel"
    (release / "approvals").mkdir(parents=True)
    (release / "bundle").mkdir()
    for kind, approver in (("legal_rights", "legal"), ("educational_data", "edu")):
        payload = {
            "approvalKind": "aivo.release-approval/1",
            "releaseId": "fam/rel/0.1",
            "kind": kind,
            "approver": approver,
            "decidedAt": "2026-09-02T00:00:00Z",
            "rationale": "approved",
            "releaseManifestDigestSeen": "sha256:" + "b" * 64,
            "reportsDigestSeen": "sha256:" + "c" * 64,
        }
        (release / "approvals" / f"{kind}.json").write_text(
            json.dumps({**payload, "signature": sign_document(payload, approver, RING_V1)})
        )
    ds = {"datasetName": "d", "datasetVersion": "0.1", "outcome": "released", "issues": []}
    (release / "bundle/datasetReceipt.json").write_text(
        json.dumps({**ds, "signature": sign_document(ds, "aivo_ml.corpus.release_gates", RING_V1)})
    )
    rr = {"releaseId": "fam/rel/0.1", "outcome": "released", "unsignedAllowed": False}
    payload = {k: v for k, v in rr.items() if k != "unsignedAllowed"}
    (release / "release-receipt.json").write_text(
        json.dumps(
            {**rr, "signature": sign_document(payload, "aivo_ml.corpus.release_families", RING_V1)}
        )
    )
    docs = [
        {
            "path": f"ml/approvals/cand/0{i}-{k}.json",
            "kind": "ladder-rung",
            "reconfirmation": f"ticket-{k}-2026-09-11",
        }
        for i, (k, _) in enumerate(REVIEWS, start=1)
    ]
    docs.append({"path": "ml/approvals/cand/00-snapshot.json", "kind": "snapshot-root"})
    docs += [
        {
            "path": f"ml/distill/releases/rel/approvals/{k}.json",
            "kind": "release-approval",
            "reconfirmation": f"mail-{k}-2026-09-11",
        }
        for k in ("legal_rights", "educational_data")
    ]
    docs += [
        {"path": "ml/distill/releases/rel/bundle/datasetReceipt.json", "kind": "tool-receipt"},
        {"path": "ml/distill/releases/rel/release-receipt.json", "kind": "tool-receipt"},
    ]
    plan = {"kind": rg.PLAN_KIND, "retireKeyVersion": 1, "documents": docs}
    plan_path = root / "plan.json"
    plan_path.write_text(json.dumps(plan))
    return plan_path, docs


@pytest.fixture
def tree(tmp_path, monkeypatch):
    root = tmp_path / "repo"
    root.mkdir()
    monkeypatch.setattr(rg, "REPO_ROOT", root)
    plan, docs = _fixture_tree(root)
    archive = tmp_path / "outside"
    return root, plan, docs, archive


def _all_docs(root, docs):
    return {d["path"]: json.loads((root / d["path"]).read_text()) for d in docs}


def test_dry_run_changes_nothing_and_reports_every_document(tree):
    root, plan, docs, archive = tree
    before = _all_docs(root, docs)
    record = rg.run(plan, archive, execute=False, environ=V2)
    assert record["executed"] is False and len(record["documents"]) == len(docs)
    assert _all_docs(root, docs) == before and not archive.exists()


def test_execute_refreshes_only_the_signature_blocks(tree):
    root, plan, docs, archive = tree
    before = _all_docs(root, docs)
    record = rg.run(plan, archive, execute=True, environ=V2)
    after = _all_docs(root, docs)
    for path in before:
        b, a = before[path], after[path]
        assert {k: v for k, v in a.items() if k not in ("signature", "approvals")} == {
            k: v for k, v in b.items() if k not in ("signature", "approvals")
        }
        assert a["signature"]["keyVersion"] == 2
        if b.get("signature"):
            assert a["signature"]["payloadSha256"] == b["signature"]["payloadSha256"]
            assert a["signature"]["signer"] == b["signature"]["signer"]
    snapshot = after["ml/approvals/cand/00-snapshot.json"]
    assert all(r["signature"]["keyVersion"] == 2 for r in snapshot["approvals"])
    verdict = verify_ladder(snapshot, RING_V2)
    assert verdict.verified_state == APPROVAL_STATES[4] and not verdict.structural_issues
    # V1 no longer verifies anything; the archive holds every superseded block
    assert verify_document_signature(
        {
            k: v
            for k, v in after["ml/distill/releases/rel/bundle/datasetReceipt.json"].items()
            if k != "signature"
        },
        after["ml/distill/releases/rel/bundle/datasetReceipt.json"]["signature"],
        RING_V1,
    ) == ["unknown-key-version:2"]
    archived = json.loads(Path(record["archive"]).read_text())
    assert sum(1 for d in archived["documents"] if d["supersededSignature"]) == len(docs) - 1
    assert Path(record["archive"]).stat().st_mode & 0o777 == 0o600


def test_refuses_human_documents_without_written_reconfirmation(tree):
    root, plan, docs, archive = tree
    p = json.loads(plan.read_text())
    p["documents"][1]["reconfirmation"] = None
    plan.write_text(json.dumps(p))
    with pytest.raises(rg.ResignRefused, match="missing-written-reconfirmation:02-legal"):
        rg.run(plan, archive, execute=True, environ=V2)
    assert _all_docs(root, docs)["ml/approvals/cand/02-legal.json"]["signature"]["keyVersion"] == 1


def test_refuses_if_any_payload_was_edited(tree):
    root, plan, docs, archive = tree
    target = root / "ml/approvals/cand/03-educational.json"
    doc = json.loads(target.read_text())
    doc["rationale"] = "edited after signing"
    target.write_text(json.dumps(doc))
    with pytest.raises(rg.ResignRefused, match="payload-digest-mismatch:03-educational"):
        rg.run(plan, archive, execute=True, environ=V2)
    # all-or-nothing: the other documents are untouched too
    assert (
        _all_docs(root, docs)["ml/approvals/cand/01-security.json"]["signature"]["keyVersion"] == 1
    )


@pytest.mark.parametrize(
    ("environ", "reason"),
    [
        ({}, "no-active-receipt-keyring"),
        (V1, "is-not-newer-than-retired"),
        ({**V1, **V2}, None),
    ],
)
def test_active_key_must_be_newer_than_the_retired_one(tree, environ, reason):
    _, plan, _, archive = tree
    if reason:
        with pytest.raises(rg.ResignRefused, match=reason):
            rg.run(plan, archive, execute=False, environ=environ)
    else:
        assert rg.run(plan, archive, execute=False, environ=environ)["activeKeyVersion"] == 2


def test_refuses_documents_not_signed_by_the_retired_key(tree):
    root, plan, _, archive = tree
    target = root / "ml/distill/releases/rel/bundle/datasetReceipt.json"
    doc = json.loads(target.read_text())
    payload = {k: v for k, v in doc.items() if k != "signature"}
    doc["signature"] = sign_document(payload, "aivo_ml.corpus.release_gates", RING_V2)
    target.write_text(json.dumps(doc))
    with pytest.raises(
        rg.ResignRefused, match=r"not-signed-by-retired-key:datasetReceipt\.json:v2"
    ):
        rg.run(plan, archive, execute=False, environ=V2)


def test_refuses_unexpected_tool_signer_and_archive_inside_repo(tree):
    root, plan, _, archive = tree
    with pytest.raises(rg.ResignRefused, match="archive-dir-must-be-outside-repository"):
        rg.run(plan, root / "evidence", execute=False, environ=V2)
    target = root / "ml/distill/releases/rel/release-receipt.json"
    doc = json.loads(target.read_text())
    payload = {k: v for k, v in doc.items() if k not in ("signature", "unsignedAllowed")}
    doc["signature"] = sign_document(payload, "someone-else", RING_V1)
    target.write_text(json.dumps(doc))
    with pytest.raises(rg.ResignRefused, match=r"unexpected-signer:release-receipt\.json"):
        rg.run(plan, archive, execute=False, environ=V2)


def test_already_signed_snapshot_root_is_refreshed_like_any_other_document(tmp_path, monkeypatch):
    root = tmp_path / "repo"
    root.mkdir()
    monkeypatch.setattr(rg, "REPO_ROOT", root)
    plan, _ = _fixture_tree(root, snapshot_signed=True)
    rg.run(plan, tmp_path / "outside", execute=True, environ=V2)
    snapshot = json.loads((root / "ml/approvals/cand/00-snapshot.json").read_text())
    assert snapshot["signature"]["keyVersion"] == 2
    assert not verify_ladder(snapshot, RING_V2).structural_issues


def test_embedded_rung_must_match_exactly_once(tree):
    root, plan, _, archive = tree
    target = root / "ml/approvals/cand/00-snapshot.json"
    snapshot = json.loads(target.read_text())
    snapshot["approvals"][2]["rationale"] = "drifted copy"
    target.write_text(json.dumps(snapshot))
    with pytest.raises(rg.ResignRefused, match="embedded-rung-not-found-once:03-educational"):
        rg.run(plan, archive, execute=True, environ=V2)


def test_committed_plan_was_applied_and_every_document_now_carries_v2():
    plan = json.loads((ML_ROOT / "approvals/qwen2.5-7b-instruct/resign-plan.json").read_text())
    assert plan["kind"] == rg.PLAN_KIND and plan["retireKeyVersion"] == 1
    assert len(plan["documents"]) == 9
    for entry in plan["documents"]:
        doc = json.loads((ML_ROOT.parent / entry["path"]).read_text())
        sig = doc["signature"]
        assert sig["keyVersion"] == 2, entry["path"]
        item = rg.Item(Path(entry["path"]), entry["kind"], None, document=doc)
        payload, signer = rg.signed_payload(item)
        assert sig["signer"] == signer, entry["path"]
        assert sig["payloadSha256"] == rg.payload_digest(payload), entry["path"]
    humans = [d for d in plan["documents"] if d["kind"] in ("ladder-rung", "release-approval")]
    assert len(humans) == 6
    # each human-attributed document records who re-confirmed and when
    for d in humans:
        assert rg._REF_RE.match(d["reconfirmation"]), d["path"]
    # a V1 plan can never be applied twice: nothing is signed by the retired key any more
    with pytest.raises(rg.ResignRefused, match="not-signed-by-retired-key"):
        rg.run(
            ML_ROOT / "approvals/qwen2.5-7b-instruct/resign-plan.json",
            Path("/nonexistent/outside"),
            execute=False,
            environ=V2,
        )


# ── same-version re-key: the key VALUE rotated under one version number ──

STALE_V2 = SigningKeyring(keys={2: "pre-rotation-value"}, active_version=2)


def _rekey_tree(root: Path, *, with_human_rung: bool = False) -> Path:
    """Three tool-signed roots signed with the OLD V2 value; optionally one
    human rung signed with the active V2 (must be left alone)."""
    docs = []
    for slug in ("a", "b", "c"):
        d = root / f"ml/approvals/{slug}"
        d.mkdir(parents=True)
        snapshot = {
            "snapshotId": f"snap-{slug}",
            "weightsDigest": WEIGHTS,
            "candidateId": slug,
            "capturedBy": CAPTURED_BY,
            "approvalState": APPROVAL_STATES[0],
        }
        snapshot["signature"] = sign_document(dict(snapshot), CAPTURED_BY, STALE_V2)
        if with_human_rung and slug == "a":
            record = ApprovalRecord(
                snapshot_id="snap-a",
                weights_digest=WEIGHTS,
                from_state=APPROVAL_STATES[0],
                to_state=APPROVAL_STATES[1],
                review_kind="security",
                reviewer="sec@example.org",
                decided_at="2026-09-13T00:00:00Z",
                rationale="verified",
            )
            record.sign(RING_V2)
            snapshot["approvals"] = [record.to_dict()]
            snapshot["approvalState"] = APPROVAL_STATES[1]
            (d / "01-security.json").write_text(json.dumps(record.to_dict()))
        (d / "00-snapshot.json").write_text(json.dumps(snapshot, indent=2))
        docs.append({"path": f"ml/approvals/{slug}/00-snapshot.json", "kind": "snapshot-root"})
    plan = {
        "kind": rg.PLAN_KIND,
        "retireKeyVersion": 2,
        "sameVersionRekey": True,
        "reason": "acquisition pod held the pre-rotation V2 value",
        "documents": docs,
    }
    path = root / "rekey-plan.json"
    path.write_text(json.dumps(plan))
    return path


def test_same_version_rekey_refreshes_stale_tool_roots_and_keeps_human_rungs(tmp_path, monkeypatch):
    root = tmp_path / "repo"
    root.mkdir()
    monkeypatch.setattr(rg, "REPO_ROOT", root)
    plan = _rekey_tree(root, with_human_rung=True)
    before = json.loads((root / "ml/approvals/a/00-snapshot.json").read_text())
    assert verify_ladder(before, RING_V2).structural_issues == [
        "snapshot-document-signature:signature-mismatch"
    ]
    record = rg.run(plan, tmp_path / "outside", execute=True, environ=V2)
    assert record["sameVersionRekey"] is True and record["retiredKeyVersion"] == 2
    for slug in ("a", "b", "c"):
        after = json.loads((root / f"ml/approvals/{slug}/00-snapshot.json").read_text())
        assert after["signature"]["keyVersion"] == 2
        assert (
            after["signature"]["payloadSha256"] == before["signature"]["payloadSha256"]
            or slug != "a"
        )
        verdict = verify_ladder(after, RING_V2)
        assert verdict.structural_issues == [] and verdict.signature_issues == []
    # the human rung's block is byte-identical: only the tool root moved
    after_a = json.loads((root / "ml/approvals/a/00-snapshot.json").read_text())
    assert after_a["approvals"] == before["approvals"]
    assert after_a["approvalState"] == APPROVAL_STATES[1]
    # a second run is a no-op that hides nothing -> refused
    with pytest.raises(rg.ResignRefused, match="already-verifies-under-active-key"):
        rg.run(plan, tmp_path / "outside2", execute=False, environ=V2)


def test_same_version_rekey_refuses_human_documents_and_version_drift(tmp_path, monkeypatch):
    root = tmp_path / "repo"
    root.mkdir()
    monkeypatch.setattr(rg, "REPO_ROOT", root)
    plan_path = _rekey_tree(root, with_human_rung=True)
    plan = json.loads(plan_path.read_text())
    human = {
        **plan,
        "documents": [
            {
                "path": "ml/approvals/a/01-security.json",
                "kind": "ladder-rung",
                "reconfirmation": "ticket-1",
            }
        ],
    }
    (root / "human.json").write_text(json.dumps(human))
    with pytest.raises(rg.ResignRefused, match="same-version-rekey-refused-for-human-document"):
        rg.run(root / "human.json", tmp_path / "o", execute=False, environ=V2)
    (root / "noreason.json").write_text(json.dumps({**plan, "reason": ""}))
    with pytest.raises(rg.ResignRefused, match="same-version-rekey-needs-reason"):
        rg.run(root / "noreason.json", tmp_path / "o", execute=False, environ=V2)
    (root / "v3.json").write_text(json.dumps({**plan, "retireKeyVersion": 1}))
    with pytest.raises(rg.ResignRefused, match="same-version-rekey-requires-active-v2==retired-v1"):
        rg.run(root / "v3.json", tmp_path / "o", execute=False, environ=V2)
    (root / "notbool.json").write_text(json.dumps({**plan, "sameVersionRekey": "yes"}))
    with pytest.raises(rg.ResignRefused, match="plan-sameVersionRekey-must-be-boolean"):
        rg.run(root / "notbool.json", tmp_path / "o", execute=False, environ=V2)


def test_committed_root_rekey_plan_was_applied_and_the_ladders_verify():
    plan = json.loads((ML_ROOT / "approvals/dual-model-root-rekey-plan.json").read_text())
    assert plan["kind"] == rg.PLAN_KIND and plan["sameVersionRekey"] is True
    assert plan["retireKeyVersion"] == 2 and plan["reason"].strip()
    assert {d["kind"] for d in plan["documents"]} == {"snapshot-root"}
    for entry in plan["documents"]:
        doc = json.loads((ML_ROOT.parent / entry["path"]).read_text())
        sig = doc["signature"]
        payload, signer = rg.signed_payload(
            rg.Item(Path(entry["path"]), "snapshot-root", None, document=doc)
        )
        assert sig["keyVersion"] == 2 and sig["signer"] == signer == CAPTURED_BY, entry["path"]
        assert sig["payloadSha256"] == rg.payload_digest(payload), entry["path"]

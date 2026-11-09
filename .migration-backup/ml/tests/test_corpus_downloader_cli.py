"""CC-24 — the governed CLI (``ml/scripts/acquire_licensed_corpus.py``) as a
subprocess against a loopback fixture server. The legacy registry fetch is
proven GATED (never run: it would reach the public internet)."""

from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

from aivo_ml.acquisition.receipts_corpus import load_corpus_receipt

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "downloader"))
import harness as hx

ML_ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ML_ROOT / "scripts" / "acquire_licensed_corpus.py"
BODY = b"Programme of study (CLI fixture)\n" * 20
SIGNING_ENV = {"AIVO_TRAINING_RECEIPT_KEY_V1": "test-cc24-downloader-key"}


def cli(*args: str, env: dict[str, str] | None = None, key: bool = True, timeout: int = 180):
    merged = {k: v for k, v in os.environ.items() if k not in ("NODE_ENV", "ENV", "AIVO_ENV")}
    merged.pop("AIVO_TRAINING_RECEIPT_KEY_V1", None)
    if key:
        merged.update(SIGNING_ENV)
    merged.update(env or {})
    return subprocess.run(
        [sys.executable, str(SCRIPT), "--json", *args],
        capture_output=True,
        text=True,
        env=merged,
        timeout=timeout,
        check=False,
    )


def out(proc: subprocess.CompletedProcess[str]) -> dict:
    return json.loads(proc.stdout)


@pytest.fixture
def setup(tmp_path):
    with hx.FixtureServer() as server:
        server.add("/asset", BODY, headers={"ETag": '"cli"'})
        card = hx.bind_card_to_server(
            hx.load_card("gb-nc-2014-collection"), server, "/asset", BODY, etag='"cli"'
        )
        ledger = hx.make_ledger([card], {hx.COLLECTION: "TRAINING_CANDIDATE"})
        registry = tmp_path / "registry.json"
        ledger.save(registry)
        entry = hx.entry_for(
            ledger,
            hx.COLLECTION,
            hx.COLLECTION_VERSION,
            server,
            objects=[hx.bulk_object(server, "asset", "/asset")],
        )
        plan, digest = hx.make_plan([entry])
        plan_path = tmp_path / "plan.json"
        plan_path.write_text(json.dumps(plan, indent=2), encoding="utf-8")
        yield SimpleNamespace(
            server=server,
            registry=registry,
            plan=plan_path,
            digest=digest,
            landing=f"local:{tmp_path / 'zone'}",
            out=tmp_path / "run",
            fixture=["--fixture-mode", "--fixture-host-address", f"{hx.FIXTURE_HOST}=127.0.0.1"],
        )


def plan_args(s, **overrides) -> list[str]:
    values = {
        "--plan": str(s.plan),
        "--plan-digest": s.digest,
        "--registry": str(s.registry),
        "--landing": s.landing,
        "--out": str(s.out),
    }
    values.update(overrides)
    args: list[str] = ["plan"]
    for key, value in values.items():
        args += [key, value]
    return args


def test_verify_plan_exit_codes(setup):
    ok = cli("verify-plan", "--plan", str(setup.plan), "--plan-digest", setup.digest)
    assert (
        ok.returncode == 0
        and out(ok)["outcome"] == "valid"
        and out(ok)["planDigest"] == setup.digest
    )
    wrong = cli("verify-plan", "--plan", str(setup.plan), "--plan-digest", "sha256:" + "0" * 64)
    assert wrong.returncode == 1 and any("plan-digest-mismatch" in i for i in out(wrong)["issues"])
    no_key = cli("verify-plan", "--plan", str(setup.plan), "--plan-digest", setup.digest, key=False)
    assert no_key.returncode == 1 and any("unverifiable" in i for i in out(no_key)["issues"])


def test_plan_run_verify_receipt_approve_and_tombstone(setup):
    run = cli(*plan_args(setup), *setup.fixture)
    assert run.returncode == 0, run.stderr
    summary = out(run)
    assert summary["outcome"] == "completed" and summary["signed"] is True
    assert (
        summary["entries"][0]["landed"] == 1
        and summary["entries"][0]["reviewState"] == "awaiting_review"
    )
    receipt_path = Path(summary["receipt"])
    receipt = load_corpus_receipt(receipt_path)
    assert receipt.plan_digest == setup.digest and summary["receiptDigest"] == receipt.digest()
    evidence = run.stdout + receipt_path.read_text() + run.stderr
    assert "test-cc24-downloader-key" not in evidence  # the signing key value never leaves the env
    assert (
        "127.0.0.1" not in receipt_path.read_text()
    )  # the fixture seam records a count, not an IP
    assert "AIVO_TRAINING_RECEIPT_KEY" not in run.stdout
    verified = cli("verify-receipt", str(receipt_path))
    assert verified.returncode == 0 and out(verified)["verification"] == "valid"
    tampered = receipt_path.with_name("tampered.json")
    doc = json.loads(receipt_path.read_text())
    doc["outcome"] = "partial"
    tampered.write_text(json.dumps(doc), encoding="utf-8")
    bad = cli("verify-receipt", str(tampered))
    assert bad.returncode == 1 and "payload-digest-mismatch" in out(bad)["issues"]
    snapshot_id = summary["entries"][0]["snapshotId"]
    common = [
        "--landing",
        setup.landing,
        "--source-card-id",
        hx.COLLECTION,
        "--version",
        hx.COLLECTION_VERSION,
    ]
    first = cli(
        "approve-snapshot",
        *common,
        "--snapshot-id",
        snapshot_id,
        "--kind",
        "legal_rights",
        "--approver",
        hx.LEGAL_A,
        "--rationale",
        "Reviewed the licence snapshot.",
    )
    assert first.returncode == 0 and out(first)["snapshotApproved"] is False
    second = cli(
        "approve-snapshot",
        *common,
        "--snapshot-id",
        snapshot_id,
        "--kind",
        "educational_data",
        "--approver",
        hx.ADMIN_C,
        "--rationale",
        "Reviewed the educational content.",
    )
    assert second.returncode == 0 and out(second)["snapshotApproved"] is True
    rerun = cli(*plan_args(setup, **{"--out": str(setup.out.with_name("run2"))}), *setup.fixture)
    assert rerun.returncode == 0 and out(rerun)["entries"][0]["reviewState"] == "approved"
    assert out(rerun)["entries"][0]["snapshotId"] == snapshot_id  # idempotent identity
    stone = cli("tombstone", *common, "--reason", "rights withdrawn", "--actor", "u-ops")
    assert stone.returncode == 0 and out(stone)["key"].startswith("tombstones/")
    after = cli(*plan_args(setup, **{"--out": str(setup.out.with_name("run3"))}), *setup.fixture)
    assert after.returncode == 1 and out(after)["entries"][0]["outcome"] == "refused"
    assert (
        setup.server.count("/asset") == 2
    )  # runs 1 and 2 only; the tombstoned run fetched nothing
    propagate = cli(
        "propagate-revocations",
        "--landing",
        setup.landing,
        "--registry",
        str(setup.registry),
        "--actor",
        "u-ops",
    )
    assert (
        propagate.returncode == 0 and out(propagate)["tombstones"] == []
    )  # nothing revoked in the registry


def test_plan_refusals_never_touch_the_network(setup):
    not_fixture = cli(*plan_args(setup), "--fixture-host-address", f"{hx.FIXTURE_HOST}=127.0.0.1")
    assert not_fixture.returncode == 1
    assert any("landing-zone-not-authoritative" in i for i in out(not_fixture)["issues"])
    # production-like environments refuse BOTH test relaxations before anything loads
    prod = cli(*plan_args(setup), *setup.fixture, env={"NODE_ENV": "production"})
    assert prod.returncode == 2 and "fixture mode is forbidden" in prod.stderr
    seam_only = cli(
        *plan_args(setup),
        "--fixture-host-address",
        f"{hx.FIXTURE_HOST}=127.0.0.1",
        env={"AIVO_ENV": "staging"},
    )
    assert seam_only.returncode == 2 and "fixture overrides are forbidden" in seam_only.stderr
    mode_only = cli(*plan_args(setup), "--fixture-mode", env={"ENV": "prod"})
    assert mode_only.returncode == 2 and "fixture mode is forbidden" in mode_only.stderr
    assert not (setup.out / "checkpoint.json").exists()  # nothing ever started
    no_registry = cli(
        *plan_args(setup, **{"--registry": str(setup.registry.with_name("missing.json"))}),
        *setup.fixture,
    )
    assert no_registry.returncode == 2 and "does not exist" in no_registry.stderr
    real_store = cli(*plan_args(setup, **{"--landing": "s3"}), *setup.fixture)
    assert real_store.returncode == 2 and "BLOCKED_REAL_ENV" in real_store.stderr
    assert "AIVO_RAW_ZONE_BUCKET" in real_store.stderr
    unsigned = cli(*plan_args(setup), *setup.fixture, key=False)
    assert unsigned.returncode == 1 and any("unverifiable" in i for i in out(unsigned)["issues"])
    assert setup.server.requests == []


def test_legacy_fetch_is_gated_and_bare_invocation_refuses():
    legacy = cli("legacy")
    assert legacy.returncode == 2 and "UNGOVERNED" in legacy.stderr and "plan" in legacy.stderr
    bare = subprocess.run(
        [sys.executable, str(SCRIPT)], capture_output=True, text=True, check=False
    )
    assert bare.returncode == 2
    source = SCRIPT.read_text(encoding="utf-8")
    assert "AIVO_ACQUISITION_ALLOW_LEGACY_UNGOVERNED" in source
    assert 'os.environ.get(LEGACY_OPT_IN_ENV) != "1"' in source


def test_register_run_renders_an_idempotent_guarded_sql_script_and_refuses_tamper(setup):
    """The ingestion path into the 0255 ledger: RUN_DIR → one idempotent,
    single-transaction SQL script (dollar-quoted under a tag proven absent
    from the data; ON CONFLICT DO NOTHING on every natural key; snapshots
    inserted awaiting_review, the approved transition only with both
    verified approval kinds in the zone). A tampered receipt, a foreign plan
    and a tampered ledger are refused BEFORE anything is rendered. The
    script's application against a real database is proven by
    docs/aivo-model-program/evidence/cc-24/register-run-proof.sh."""
    run = cli(*plan_args(setup), *setup.fixture)
    assert run.returncode == 0, run.stderr
    summary = out(run)
    snapshot_id = summary["entries"][0]["snapshotId"]
    common = [
        "--landing",
        setup.landing,
        "--source-card-id",
        hx.COLLECTION,
        "--version",
        hx.COLLECTION_VERSION,
        "--snapshot-id",
        snapshot_id,
    ]
    first = cli(
        "approve-snapshot",
        *common,
        "--kind",
        "legal_rights",
        "--approver",
        hx.LEGAL_A,
        "--rationale",
        "Reviewed the licence snapshot.",
    )
    assert first.returncode == 0
    register = [
        "register-run",
        "--run-dir",
        str(setup.out),
        "--plan",
        str(setup.plan),
        "--registered-by",
        "cli:test-operator",
    ]
    rendered = cli(*register, "--landing", setup.landing)
    assert rendered.returncode == 0, rendered.stderr
    payload = out(rendered)
    assert payload["outcome"] == "rendered" and payload["receiptOutcome"] == "completed"
    assert payload["runId"] == summary["runId"] and payload["planDigest"] == setup.digest
    assert payload["snapshots"] == [
        {
            "snapshotId": snapshot_id,
            "sourceCardId": hx.COLLECTION,
            "sourceCardVersion": hx.COLLECTION_VERSION,
            "objects": 1,
            "approvals": 1,
            "approvedInZone": False,
            "manifestSource": "run-dir",  # the first run's manifest IS the zone's
        }
    ]
    sql_path = Path(payload["sql"])
    assert sql_path == setup.out / "register-run.sql"
    sql = sql_path.read_text(encoding="utf-8")
    assert hashlib.sha256(sql.encode("utf-8")).hexdigest() == payload["sqlSha256"]
    lines = sql.splitlines()
    assert lines[3] == "BEGIN;" and lines[-2] == "COMMIT;" and lines[-1].endswith("statement(s)")
    for clause in (
        "ON CONFLICT (plan_digest) DO NOTHING",
        "IF v_run IS NULL THEN",
        "ON CONFLICT (source_card_id, source_card_version, snapshot_id) DO NOTHING",
        "ON CONFLICT (snapshot_id, object_key) DO NOTHING",
        "ON CONFLICT (snapshot_id, kind, approver) DO NOTHING",
        "awaiting_review",
    ):
        assert clause in sql, clause
    assert "review_state = 'approved'" not in sql  # one approval kind: stays awaiting review
    assert payload["receiptDigest"] in sql and summary["runId"] in sql and setup.digest in sql
    assert f"raw/{hx.COLLECTION}/{hx.COLLECTION_VERSION}/" in sql
    # dollar quoting: one value tag and one body tag, both balanced
    value_tags = set(re.findall(r"\$q[0-9a-f]{12}\$", sql))
    body_tags = set(re.findall(r"\$do[0-9a-f]{12}\$", sql))
    assert len(value_tags) == 1 and sql.count(next(iter(value_tags))) % 2 == 0
    assert len(body_tags) == 1 and sql.count(next(iter(body_tags))) == 2
    assert "'" not in sql.replace(
        "review_state = 'approved'", ""
    )  # no single-quoted literal at all
    # never a payload, a secret or an address
    assert BODY.decode() not in sql and "test-cc24-downloader-key" not in sql
    assert "127.0.0.1" not in sql and "AIVO_TRAINING_RECEIPT_KEY" not in sql
    # without the zone: same rows, no approvals
    plain = cli(*register, "--out", str(setup.out / "plain.sql"))
    assert plain.returncode == 0 and out(plain)["snapshots"][0]["approvals"] == 0
    assert "raw_snapshot_approvals" not in (setup.out / "plain.sql").read_text(encoding="utf-8")
    # both kinds from two reviewers → the approved transition is emitted
    second = cli(
        "approve-snapshot",
        *common,
        "--kind",
        "educational_data",
        "--approver",
        hx.ADMIN_C,
        "--rationale",
        "Reviewed the educational content.",
    )
    assert second.returncode == 0 and out(second)["snapshotApproved"] is True
    approved = cli(*register, "--landing", setup.landing)
    assert approved.returncode == 0
    assert out(approved)["snapshots"][0] == {
        **payload["snapshots"][0],
        "approvals": 2,
        "approvedInZone": True,
    }
    sql2 = sql_path.read_text(encoding="utf-8")
    assert sql2.count("INSERT INTO raw_snapshot_approvals") == 2
    assert "review_state = 'approved'" in sql2
    # an identical re-acquisition lands the SAME snapshot id: its own manifest
    # (other receipt digest) is not a second snapshot — the zone's write-once
    # manifest, the one the approvals name, is what gets registered
    rerun = cli(*plan_args(setup, **{"--out": str(setup.out.with_name("run2"))}), *setup.fixture)
    assert rerun.returncode == 0 and out(rerun)["entries"][0]["snapshotId"] == snapshot_id
    again = cli(
        "register-run",
        "--run-dir",
        str(setup.out.with_name("run2")),
        "--plan",
        str(setup.plan),
        "--registered-by",
        "cli:test-operator",
        "--landing",
        setup.landing,
    )
    assert again.returncode == 0, again.stderr
    assert out(again)["snapshots"][0]["manifestSource"] == "zone"
    assert out(again)["snapshots"][0]["approvedInZone"] is True
    sql_again = (setup.out.with_name("run2") / "register-run.sql").read_text(encoding="utf-8")
    assert "INSERT INTO raw_snapshot_approvals" in sql_again
    approval_digest = re.search(r"raw_snapshot_approvals[\s\S]*?(sha256:[0-9a-f]{64})", sql_again)
    assert approval_digest and approval_digest.group(1) in sql2  # names the registered manifest
    # a manifest whose identity was edited is refused before anything is rendered:
    # the snapshot id is DERIVED from the identity (source edition, object and terms
    # digests), so an edited manifest is caught by the manifest validation itself —
    # the zone-identity comparison behind it is defence in depth
    forged_manifest_dir = setup.out.with_name("run2") / "snapshots"
    manifest_path = next(forged_manifest_dir.glob("*.json"))
    manifest_doc = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest_doc["termsSnapshotSha256"] = "0" * 64
    manifest_original = manifest_path.read_text(encoding="utf-8")
    manifest_path.write_text(json.dumps(manifest_doc), encoding="utf-8")
    twisted = cli(
        "register-run",
        "--run-dir",
        str(setup.out.with_name("run2")),
        "--plan",
        str(setup.plan),
        "--registered-by",
        "cli:test-operator",
        "--landing",
        setup.landing,
    )
    assert twisted.returncode == 1 and out(twisted)["issues"] == [
        "snapshot:e-gb-dfe-nc-2014:snapshot.snapshotId:not-derived-from-content"
    ]
    manifest_path.write_text(manifest_original, encoding="utf-8")
    # tamper: an edited receipt no longer verifies
    receipt_path = setup.out / "receipt.json"
    original = receipt_path.read_text(encoding="utf-8")
    doc = json.loads(original)
    doc["outcome"] = "partial"
    receipt_path.write_text(json.dumps(doc), encoding="utf-8")
    bad = cli(*register)
    assert bad.returncode == 1 and any("payload-digest-mismatch" in i for i in out(bad)["issues"])
    receipt_path.write_text(original, encoding="utf-8")
    # a plan the receipt did not obey
    other = setup.plan.with_name("other-plan.json")
    plan_doc = json.loads(setup.plan.read_text(encoding="utf-8"))
    plan_doc["planId"] = "acq-plan-other"
    other.write_text(json.dumps(plan_doc), encoding="utf-8")
    foreign = cli(*register[:3], "--plan", str(other), "--registered-by", "cli:test-operator")
    assert foreign.returncode == 1 and any(
        i.startswith("plan-digest-mismatch") for i in out(foreign)["issues"]
    )
    # a ledger that is not the one the receipt signed
    ledger_path = setup.out / "exclusions.jsonl"
    ledger_original = ledger_path.read_text(encoding="utf-8") if ledger_path.exists() else ""
    ledger_path.write_text(
        ledger_original
        + json.dumps(
            {
                "runId": summary["runId"],
                "entryId": "e-x",
                "sourceCardId": hx.COLLECTION,
                "sourceCardVersion": hx.COLLECTION_VERSION,
                "objectRef": None,
                "kind": "refused",
                "reason": "forged",
                "detail": "",
                "atUtc": hx.NOW,
            }
        )
        + "\n",
        encoding="utf-8",
    )
    forged = cli(*register)
    assert forged.returncode == 1 and any(
        i.startswith("ledger-digest-mismatch") for i in out(forged)["issues"]
    )
    ledger_path.write_text(ledger_original, encoding="utf-8")
    # an email-shaped operator id never lands on a row
    email = cli(*register[:5], "--registered-by", "someone@example.test")
    assert email.returncode == 1 and out(email)["issues"] == ["registered-by:must-be-an-opaque-id"]

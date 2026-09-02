"""CLI contract of ml/scripts/release_dataset.py and seed_canonical_stores.py
(CC-28): exit codes, refusals, BLOCKED_REAL_ENV without keys / real stores,
and no record text in any output."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "release"))

from release_testkit import KEY_ENV, fixture_request, write_request_files

ML_ROOT = Path(__file__).resolve().parents[1]
RELEASE_CLI = ML_ROOT / "scripts" / "release_dataset.py"
SEED_CLI = ML_ROOT / "scripts" / "seed_canonical_stores.py"
NO_KEY_ENV = {"PATH": "/usr/bin:/bin"}
KEYED_ENV = {"PATH": "/usr/bin:/bin", **KEY_ENV}


def run(cli: Path, *args: str, env: dict[str, str] | None = None) -> tuple[int, dict, str]:
    proc = subprocess.run(
        [sys.executable, str(cli), *args],
        capture_output=True,
        text=True,
        env=env if env is not None else KEYED_ENV,
        check=False,
    )
    payload: dict = {}
    if proc.stdout.strip().startswith("{"):
        payload = json.loads(proc.stdout)
    return proc.returncode, payload, proc.stderr


@pytest.fixture()
def materialised(tmp_path):
    request = fixture_request("aivo_educore_sft")
    paths = write_request_files(request, tmp_path / "in")
    return request, paths, tmp_path


def _release_args(paths, tmp_path, store="store", out="releases"):
    return (
        "release",
        "--request",
        str(paths["request"]),
        "--records",
        str(paths["records"]),
        "--rights",
        str(paths["rights"]),
        "--manifest",
        str(paths["manifest"]),
        "--cards",
        str(paths["cards"]),
        "--receipts",
        str(paths["receipts"]),
        "--eval-items",
        str(paths["eval"]),
        "--store",
        f"local:{tmp_path / store}",
        "--out",
        str(tmp_path / out),
    )


def test_families_are_valid_and_distinct():
    code, payload, _ = run(RELEASE_CLI, "families")
    assert code == 0 and payload["outcome"] == "valid"
    assert len(payload["families"]) == 6
    assert len({f["manifestKind"] for f in payload["families"].values()}) == 6


def test_release_verify_approve_seed_activate_and_restore_end_to_end(materialised):
    request, paths, tmp_path = materialised
    code, payload, err = run(RELEASE_CLI, *_release_args(paths, tmp_path))
    assert code == 0 and payload["outcome"] == "released", (payload, err)
    release_dir = Path(payload["releaseDir"])
    assert release_dir.is_relative_to(tmp_path)
    assert payload["signed"] is True
    assert payload["clockSource"] == "wall-clock"  # the system clock, nothing in request.json
    assert all(v["status"] == "pass" for v in payload["gateSummary"].values())
    # Immutable: the same version cannot be released twice.
    code, payload, _ = run(RELEASE_CLI, *_release_args(paths, tmp_path))
    assert code == 1 and any("release-already-exists" in i for i in payload["issues"])

    code, payload, _ = run(
        RELEASE_CLI,
        "verify",
        "--release",
        str(release_dir),
        "--store",
        f"local:{tmp_path / 'store'}",
    )
    assert code == 0 and payload["outcome"] == "verified"

    code, payload, _ = run(RELEASE_CLI, "check-approvals", "--release", str(release_dir))
    assert code == 1 and "approval-missing:legal_rights" in payload["issues"]
    code, payload, _ = run(
        RELEASE_CLI,
        "approve",
        "--release",
        str(release_dir),
        "--kind",
        "legal_rights",
        "--approver",
        "u-releaser",
        "--rationale",
        "self",
        "--yes",
    )
    assert code == 1 and any("self-approval" in i for i in payload["issues"])
    code, payload, _ = run(
        RELEASE_CLI,
        "approve",
        "--release",
        str(release_dir),
        "--kind",
        "legal_rights",
        "--approver",
        "u-legal",
        "--rationale",
        "Reviewed.",
        "--yes",
    )
    assert code == 0 and payload["outcome"] == "approved"
    code, payload, _ = run(
        RELEASE_CLI,
        "approve",
        "--release",
        str(release_dir),
        "--kind",
        "educational_data",
        "--approver",
        "u-legal",
        "--rationale",
        "same person",
        "--yes",
    )
    assert code == 1 and any("approvers-not-distinct" in i for i in payload["issues"])
    code, payload, _ = run(
        RELEASE_CLI,
        "approve",
        "--release",
        str(release_dir),
        "--kind",
        "educational_data",
        "--approver",
        "u-edu",
        "--rationale",
        "Reviewed.",
        "--yes",
    )
    assert code == 0
    code, payload, _ = run(RELEASE_CLI, "check-approvals", "--release", str(release_dir))
    assert code == 0 and payload["outcome"] == "approved"

    canonical = f"local:{tmp_path / 'canonical'}"
    code, payload, _ = run(
        SEED_CLI, "seed", "--release", str(release_dir), "--canonical", canonical, "--dry-run"
    )
    assert (
        code == 0
        and payload["outcome"] == "dry-run"
        and payload["plan"]["approvals"] == ["educational_data", "legal_rights"]
    )
    code, payload, _ = run(
        SEED_CLI,
        "seed",
        "--release",
        str(release_dir),
        "--canonical",
        canonical,
        "--actor",
        "u-seeder",
    )
    assert code == 0 and payload["outcome"] == "seeded"
    code, payload, _ = run(
        SEED_CLI,
        "seed",
        "--release",
        str(release_dir),
        "--canonical",
        canonical,
        "--actor",
        "u-seeder",
    )
    assert code == 0 and payload["outcome"] == "idempotent"
    rid = request.release_id
    code, payload, _ = run(
        SEED_CLI, "activate", "--release-id", rid, "--canonical", canonical, "--actor", "u-ops"
    )
    assert code == 0 and payload["result"]["activated"] is True
    code, payload, _ = run(SEED_CLI, "status", "--canonical", canonical)
    assert (
        payload["releases"][0]["status"] == "active"
        and payload["releases"][0]["approvalState"] == "approved"
    )

    code, payload, _ = run(
        RELEASE_CLI,
        "restore",
        "--receipt",
        str(release_dir / "release-receipt.json"),
        "--store",
        f"local:{tmp_path / 'store'}",
        "--out",
        str(tmp_path / "restored"),
    )
    assert code == 0 and payload["verifiedShards"] == 2 and payload["verifiedArtifacts"] == 5

    # No record text in any CLI output or seeded state; no workstation path
    # in the signed receipt.
    texts = [r["content"]["response"] for r in request.records]
    ledger = (tmp_path / "canonical" / "canonical.json").read_text()
    assert not any(t in ledger for t in texts)
    receipt = json.loads((release_dir / "release-receipt.json").read_text())
    assert str(tmp_path) not in json.dumps(receipt)

    # Tombstone every edition of a card and its descendants (from the cards dir).
    code, payload, _ = run(
        SEED_CLI,
        "tombstone-source",
        "--source-card-id",
        "fx-rel-oer-lessons-a",
        "--version",
        "*",
        "--cards",
        str(paths["cards"]),
        "--reason",
        "rights holder withdrew permission for every edition",
        "--canonical",
        canonical,
        "--actor",
        "u-legal",
    )
    assert code == 0 and payload["outcome"] == "tombstoned", payload
    assert payload["affectedReleases"] == [rid]
    assert payload["targets"][0] == {"sourceCardId": "fx-rel-oer-lessons-a", "version": "*"}
    code, payload, _ = run(SEED_CLI, "status", "--canonical", canonical)
    assert payload["releases"][0]["status"] == "revoked"

    # A bound artifact edited in the release directory no longer verifies.
    bill = release_dir / "bill-of-data.json"
    doc = json.loads(bill.read_text())
    doc["licence"] = "PROPRIETARY-ALL-RIGHTS-RESERVED"
    bill.write_text(json.dumps(doc))
    code, payload, _ = run(
        RELEASE_CLI,
        "verify",
        "--release",
        str(release_dir),
        "--store",
        f"local:{tmp_path / 'store'}",
    )
    assert code == 1 and payload["outcome"] == "failed"
    assert "bill-of-data.json:artifact-digest-mismatch-in-release-dir" in payload["issues"]


def test_the_release_clock_is_the_system_clock_unless_explicitly_overridden(materialised):
    """`now` in the request document is refused (exit 2, nothing released);
    an explicit --clock-override (or AIVO_RELEASE_CLOCK_OVERRIDE) is recorded
    as clockSource=override in the signed manifest, receipt and known
    limitations; the local ledger refuses to seed such a release without
    --allow-clock-override and seeds it with the flag."""
    _request, paths, tmp_path = materialised
    doc = json.loads(paths["request"].read_text())
    paths["request"].write_text(json.dumps({**doc, "now": "2020-01-01T00:00:00Z"}))
    code, payload, _ = run(RELEASE_CLI, *_release_args(paths, tmp_path))
    assert code == 2 and payload["outcome"] == "usage-error", payload
    assert "request.now is not honoured" in payload["reason"]
    assert not (tmp_path / "releases").exists()
    paths["request"].write_text(json.dumps(doc))

    code, payload, err = run(
        RELEASE_CLI, *_release_args(paths, tmp_path), "--clock-override", "2026-09-02T00:00:00Z"
    )
    assert code == 0 and payload["outcome"] == "released", (payload, err)
    assert payload["clockSource"] == "override"
    assert payload["releasedAt"] == "2026-09-02T00:00:00Z"
    release_dir = Path(payload["releaseDir"])
    manifest = json.loads((release_dir / "release-manifest.json").read_text())
    receipt = json.loads((release_dir / "release-receipt.json").read_text())
    assert manifest["clockSource"] == receipt["clockSource"] == "override"
    limitations = json.loads((release_dir / "known-limitations.json").read_text())
    assert {"release-clock-override", "approval-signing-shared-key"} <= {
        i["id"] for i in limitations["items"]
    }
    canonical = f"local:{tmp_path / 'canonical'}"
    code, payload, _ = run(
        SEED_CLI, "seed", "--release", str(release_dir), "--canonical", canonical, "--actor", "u"
    )
    assert code == 1 and payload["outcome"] == "refused", payload
    assert any(
        i.startswith("clock-source:override-refused-without-dev-posture") for i in payload["issues"]
    )
    code, payload, _ = run(
        SEED_CLI,
        "seed",
        "--release",
        str(release_dir),
        "--canonical",
        canonical,
        "--actor",
        "u",
        "--allow-clock-override",
    )
    assert code == 0 and payload["outcome"] == "seeded", payload
    assert payload["plan"]["clockSource"] == "override"
    # The same override through the environment name (never a request field).
    code, payload, _ = run(
        RELEASE_CLI,
        *_release_args(paths, tmp_path, store="store-env", out="releases-env"),
        env={**KEYED_ENV, "AIVO_RELEASE_CLOCK_OVERRIDE": "2026-09-02T00:00:00Z"},
    )
    assert code == 0 and payload["clockSource"] == "override", payload


def test_a_planted_defect_refuses_with_exit_one(materialised):
    _request, paths, tmp_path = materialised
    records = [json.loads(line) for line in paths["records"].read_text().splitlines()]
    records[0]["content"]["response"] += " Email me at learner@example.invalid."
    paths["records"].write_text("".join(json.dumps(r, sort_keys=True) + "\n" for r in records))
    code, payload, _ = run(RELEASE_CLI, *_release_args(paths, tmp_path))
    assert code == 1 and payload["outcome"] == "refused"
    assert any(i.startswith("gate-failed:pii_identifiers") for i in payload["issues"])
    refused = list((tmp_path / "releases").rglob("issues.json"))
    assert refused, "the failure bundle is written"
    assert "learner@example.invalid" not in json.dumps(payload)


def test_no_key_and_real_stores_are_blocked_real_env(materialised):
    _request, paths, tmp_path = materialised
    code, payload, _ = run(RELEASE_CLI, *_release_args(paths, tmp_path), env=NO_KEY_ENV)
    assert code == 2 and payload["outcome"] == "BLOCKED_REAL_ENV"
    # A signed release exists, but the local ledger cannot VERIFY its receipt
    # without the key: BLOCKED_REAL_ENV, never an unverified seed.
    code, payload, _ = run(RELEASE_CLI, *_release_args(paths, tmp_path, out="keyed"))
    assert code == 0, payload
    code, payload, _ = run(
        SEED_CLI,
        "seed",
        "--release",
        payload["releaseDir"],
        "--canonical",
        f"local:{tmp_path / 'unkeyed-canonical'}",
        env=NO_KEY_ENV,
    )
    assert code == 2 and payload["outcome"] == "BLOCKED_REAL_ENV", payload
    assert not (tmp_path / "unkeyed-canonical" / "canonical.json").exists() or (
        "releases" in json.loads((tmp_path / "unkeyed-canonical" / "canonical.json").read_text())
        and json.loads((tmp_path / "unkeyed-canonical" / "canonical.json").read_text())["releases"]
        == {}
    )
    code, payload, _ = run(
        RELEASE_CLI, *_release_args(paths, tmp_path, store="ignored"), env=NO_KEY_ENV
    )
    assert code == 2
    args = list(_release_args(paths, tmp_path))
    args[args.index("--store") + 1] = "s3://aivo-authoritative-store"
    code, payload, _ = run(RELEASE_CLI, *args)
    assert (
        code == 2
        and payload["outcome"] == "BLOCKED_REAL_ENV"
        and "credentials" in payload["reason"]
    )
    code, payload, _ = run(SEED_CLI, "status", "--canonical", "model-serving", env=NO_KEY_ENV)
    assert code == 2 and payload["outcome"] == "BLOCKED_REAL_ENV"
    code, payload, _ = run(
        RELEASE_CLI,
        "approve",
        "--release",
        str(tmp_path),
        "--kind",
        "legal_rights",
        "--approver",
        "u",
        "--rationale",
        "x",
        "--yes",
        env=NO_KEY_ENV,
    )
    assert code == 2 and payload["outcome"] == "BLOCKED_REAL_ENV"

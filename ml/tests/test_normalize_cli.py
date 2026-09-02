"""`ml/scripts/normalize_snapshot.py` — run / verify / diff / schemas exit codes (CC-25)."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

FIX = Path(__file__).resolve().parent / "fixtures" / "normalize"
sys.path.insert(0, str(FIX))

from testkit import KEY_ENV, NOW, decided_fixture_ledger, fixture_manifest  # noqa: E402

ML_ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ML_ROOT / "scripts" / "normalize_snapshot.py"

# No PDF object is used here: the CLI suite runs with or without pypdf.


def cli(*args: str, key: bool = True) -> subprocess.CompletedProcess[str]:
    env = {k: v for k, v in os.environ.items() if not k.startswith("AIVO_TRAINING_RECEIPT_KEY_V")}
    if key:
        env.update(KEY_ENV)
    return subprocess.run(
        [sys.executable, str(SCRIPT), "--json", *args],
        capture_output=True,
        text=True,
        env=env,
        check=False,
    )


@pytest.fixture(scope="module")
def inputs(tmp_path_factory):
    root = tmp_path_factory.mktemp("cli")
    ledger = decided_fixture_ledger()
    registry = root / "registry.json"
    ledger.save(registry)
    manifest = fixture_manifest(("gutenberg-style.txt", "standards.json"), snapshot_id="snap-cli")
    manifest_path = root / "snapshot.json"
    manifest_path.write_text(json.dumps(manifest.to_dict(), indent=2), encoding="utf-8")
    return {"root": root, "registry": registry, "manifest": manifest_path, "out": root / "derived"}


def test_schemas_check_is_in_sync():
    proc = cli("schemas", "--check")
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert json.loads(proc.stdout)["drift"] == []


def test_run_verify_diff_round_trip(inputs):
    args = [
        "run",
        "--snapshot-root",
        str(FIX),
        "--manifest",
        str(inputs["manifest"]),
        "--registry",
        str(inputs["registry"]),
        "--out",
        str(inputs["out"]),
        "--now",
        NOW,
    ]
    first = cli(*args)
    assert first.returncode == 0, first.stdout + first.stderr
    payload = json.loads(first.stdout)
    assert (
        payload["outcome"] == "completed"
        and payload["signed"] is True
        and payload["reused"] is False
    )
    run_dir = Path(payload["runDir"])
    assert (run_dir / "run-receipt.json").exists()
    assert {o["outcome"] for o in payload["objects"]} == {"normalized"}

    second = cli(*args)
    assert second.returncode == 0 and json.loads(second.stdout)["reused"] is True

    verified = cli("verify", str(run_dir))
    assert verified.returncode == 0, verified.stdout
    assert json.loads(verified.stdout)["verified"] is True

    unverifiable = cli("verify", str(run_dir), key=False)
    assert unverifiable.returncode == 1
    assert any("unverifiable-no-keyring" in i for i in json.loads(unverifiable.stdout)["issues"])
    skipped = cli("verify", str(run_dir), "--skip-signature", key=False)
    assert skipped.returncode == 0

    same = cli("diff", str(run_dir), str(run_dir))
    assert same.returncode == 0 and json.loads(same.stdout)["identical"] is True


def test_run_refuses_without_a_key_unless_allowed(inputs, tmp_path):
    args = [
        "run",
        "--snapshot-root",
        str(FIX),
        "--manifest",
        str(inputs["manifest"]),
        "--registry",
        str(inputs["registry"]),
        "--out",
        str(tmp_path / "out"),
        "--now",
        NOW,
    ]
    refused = cli(*args, key=False)
    assert refused.returncode == 1
    assert any("signing-unavailable" in i for i in json.loads(refused.stdout)["issues"])
    assert not (tmp_path / "out").exists()
    allowed = cli(*args, "--allow-unsigned", key=False)
    assert allowed.returncode == 0 and json.loads(allowed.stdout)["signed"] is False


def test_run_with_a_refused_object_exits_one_and_missing_registry_exits_two(inputs, tmp_path):
    manifest = json.loads(inputs["manifest"].read_text(encoding="utf-8"))
    manifest["objects"][0]["sha256"] = "1" * 64
    bad = tmp_path / "bad.json"
    bad.write_text(json.dumps(manifest), encoding="utf-8")
    proc = cli(
        "run",
        "--snapshot-root",
        str(FIX),
        "--manifest",
        str(bad),
        "--registry",
        str(inputs["registry"]),
        "--out",
        str(tmp_path / "out"),
        "--now",
        NOW,
    )
    assert proc.returncode == 1
    payload = json.loads(proc.stdout)
    assert payload["outcome"] == "refused" and payload["counts"]["objectsRefused"] == 1
    missing = cli(
        "run",
        "--snapshot-root",
        str(FIX),
        "--manifest",
        str(inputs["manifest"]),
        "--registry",
        str(tmp_path / "nope.json"),
        "--out",
        str(tmp_path / "out2"),
    )
    assert missing.returncode == 2 and "does not exist" in missing.stderr
    unknown_config = tmp_path / "config.json"
    unknown_config.write_text('{"max_object_bytes": 10, "mood": "x"}', encoding="utf-8")
    proc = cli(
        "run",
        "--snapshot-root",
        str(FIX),
        "--manifest",
        str(inputs["manifest"]),
        "--registry",
        str(inputs["registry"]),
        "--out",
        str(tmp_path / "out3"),
        "--config",
        str(unknown_config),
    )
    assert proc.returncode == 2 and "config:unknown-keys" in proc.stderr


def test_verify_detects_tampering_and_diff_detects_change(inputs, tmp_path):
    out = tmp_path / "out"
    base = cli(
        "run",
        "--snapshot-root",
        str(FIX),
        "--manifest",
        str(inputs["manifest"]),
        "--registry",
        str(inputs["registry"]),
        "--out",
        str(out),
        "--now",
        NOW,
    )
    run_dir = Path(json.loads(base.stdout)["runDir"])
    target = run_dir / "training" / "units.jsonl"
    assert "river" in target.read_text(encoding="utf-8")
    target.write_text(
        target.read_text(encoding="utf-8").replace("river", "RIVER", 1), encoding="utf-8"
    )
    proc = cli("verify", str(run_dir))
    assert (
        proc.returncode == 1
        and "output:training:digest-mismatch" in json.loads(proc.stdout)["issues"]
    )
    tiny = tmp_path / "tiny.json"
    tiny.write_text(
        json.dumps(
            {
                **json.loads(inputs["manifest"].read_text()),
                "objects": json.loads(inputs["manifest"].read_text())["objects"][:1],
                "snapshotId": "snap-tiny",
            }
        ),
        encoding="utf-8",
    )
    other = cli(
        "run",
        "--snapshot-root",
        str(FIX),
        "--manifest",
        str(tiny),
        "--registry",
        str(inputs["registry"]),
        "--out",
        str(out),
        "--now",
        NOW,
    )
    other_dir = Path(json.loads(other.stdout)["runDir"])
    diff = cli("diff", str(run_dir), str(other_dir))
    assert diff.returncode == 1 and json.loads(diff.stdout)["identical"] is False

"""`ml/scripts/normalize_snapshot.py` — run / verify / diff / schemas exit codes (CC-25)."""

from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

FIX = Path(__file__).resolve().parent / "fixtures" / "normalize"
sys.path.insert(0, str(FIX))

from testkit import KEY_ENV, NOW, decided_fixture_ledger, fixture_manifest  # noqa: E402

from aivo_ml.corpus.normalize.pipeline import NormalizationConfig  # noqa: E402
from aivo_ml.corpus.normalize.schemas import NORMALIZATION_SCHEMA_VERSION  # noqa: E402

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


def test_config_overrides_are_typed_and_range_checked(inputs, tmp_path):
    """A string threshold or a boolean page cap is refused BEFORE a derived
    version id is minted (exit 2, nothing on disk) instead of becoming part
    of the config digest and failing later inside the pipeline."""
    assert NormalizationConfig.from_mapping({}) == NormalizationConfig()
    coerced = NormalizationConfig.from_mapping({"dedup_threshold": 1})
    assert coerced.dedup_threshold == 1.0 and isinstance(coerced.dedup_threshold, float)
    assert coerced.digest() == NormalizationConfig.from_mapping({"dedup_threshold": 1.0}).digest()
    for raw, code in (
        ({"dedup_threshold": "0.8"}, "config:invalid-type:dedup_threshold:expected:float:got:str"),
        ({"max_pdf_pages": "10"}, "config:invalid-type:max_pdf_pages:expected:int:got:str"),
        ({"max_pdf_pages": True}, "config:invalid-type:max_pdf_pages:expected:int:got:bool"),
        ({"max_pdf_pages": 2.5}, "config:invalid-type:max_pdf_pages:expected:int:got:float"),
        ({"dedup_threshold": 1.5}, "config:invalid-value:dedup_threshold:must-be-within-0-and-1"),
        ({"dedup_num_perm": 0}, "config:invalid-value:dedup_num_perm:must-be-at-least-1"),
        ({"mood": "x"}, "config:unknown-keys:['mood']"),
        ([1], "config:not-an-object"),
    ):
        with pytest.raises(ValueError, match=re.escape(code)):
            NormalizationConfig.from_mapping(raw)
    for body, code in (
        ('{"dedup_threshold": "0.8"}', "config:invalid-type:dedup_threshold"),
        ('{"max_pdf_pages": "10"}', "config:invalid-type:max_pdf_pages"),
        ('{"dedup_threshold": 1.5}', "config:invalid-value:dedup_threshold"),
        ("[1, 2]", "config:not-an-object"),
        ("{not json", "config:invalid-json"),
    ):
        config_path = tmp_path / "config.json"
        config_path.write_text(body, encoding="utf-8")
        proc = cli(
            "run",
            "--snapshot-root",
            str(FIX),
            "--manifest",
            str(inputs["manifest"]),
            "--registry",
            str(inputs["registry"]),
            "--out",
            str(tmp_path / "out"),
            "--config",
            str(config_path),
        )
        assert proc.returncode == 2 and code in proc.stderr, (body, proc.stderr)
        assert not (tmp_path / "out").exists()


def test_verify_validates_every_record_and_run_refuses_a_tampered_derived_version(inputs, tmp_path):
    """The reviewer's probes: (1) a receipt whose ``outputs[].sha256`` was
    rewritten to match an edited output was REUSED by ``run``; (2) ``verify``
    accepted output rows that no longer validate (a stale schema or a hand
    edit) as long as the receipt was intact. Now every JSONL row is
    validated against the CURRENT schema, an older ``schemaVersion`` is a
    mismatch unless ``--allow-old-schema`` (which reports that records were
    not validated), and reuse verifies the receipt's signature."""
    out = tmp_path / "out"
    args = [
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
    ]
    base = cli(*args)
    assert base.returncode == 0, base.stdout + base.stderr
    run_dir = Path(json.loads(base.stdout)["runDir"])
    receipt_path = run_dir / "run-receipt.json"
    pristine_receipt = receipt_path.read_text(encoding="utf-8")
    spans_path = run_dir / "ledgers" / "removed-spans.jsonl"
    pristine_spans = spans_path.read_bytes()
    rows = [json.loads(line) for line in pristine_spans.decode("utf-8").splitlines() if line]
    assert rows, "gutenberg-style.txt yields project-boilerplate spans"

    # (2) a row that is invalid under the current RemovedSpan schema, with
    # the receipt digest rewritten so the file re-hashes
    rows[0].pop("redacted")
    spans_path.write_text(
        "".join(json.dumps(r, sort_keys=True, separators=(",", ":")) + "\n" for r in rows),
        encoding="utf-8",
    )
    receipt = json.loads(pristine_receipt)
    for output in receipt["outputs"]:
        if output["name"] == "removed_spans":
            output["sha256"] = hashlib.sha256(spans_path.read_bytes()).hexdigest()
    receipt_path.write_text(json.dumps(receipt, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    proc = cli("verify", str(run_dir), "--skip-signature")
    payload = json.loads(proc.stdout)
    assert (
        proc.returncode == 1 and "record:removed_spans[0]:$.redacted:required" in payload["issues"]
    )
    assert not any(i.startswith("output:") for i in payload["issues"]), "digests agree"
    assert payload["recordsValidated"] is True
    with_signature = cli("verify", str(run_dir))
    assert with_signature.returncode == 1 and any(
        i.startswith("signature:") for i in json.loads(with_signature.stdout)["issues"]
    ), "the rewritten receipt no longer verifies against the key either"

    # (1) `run` over the same inputs must NOT reuse the tampered derived version
    again = cli(*args)
    assert again.returncode == 1
    issues = json.loads(again.stdout)["issues"]
    assert any(i.startswith("derived-version-exists-with-invalid-signature") for i in issues), (
        issues
    )
    assert "HALF" not in spans_path.read_text(encoding="utf-8") and spans_path.exists()

    # a record count that disagrees with the receipt is a finding too
    spans_path.write_bytes(pristine_spans + pristine_spans.splitlines(keepends=True)[0])
    receipt = json.loads(pristine_receipt)
    for output in receipt["outputs"]:
        if output["name"] == "removed_spans":
            output["sha256"] = hashlib.sha256(spans_path.read_bytes()).hexdigest()
    receipt_path.write_text(json.dumps(receipt, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    proc = cli("verify", str(run_dir), "--skip-signature")
    assert proc.returncode == 1 and any(
        i.startswith("record:removed_spans:record-count-mismatch:")
        for i in json.loads(proc.stdout)["issues"]
    )

    # an older schemaVersion: refused unless explicitly allowed, and then
    # the records are reported as NOT validated
    spans_path.write_bytes(pristine_spans)
    receipt = json.loads(pristine_receipt)
    receipt["schemaVersion"] = "0.9.0"
    receipt_path.write_text(json.dumps(receipt, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    proc = cli("verify", str(run_dir), "--skip-signature")
    payload = json.loads(proc.stdout)
    assert proc.returncode == 1 and any(
        i.startswith(
            f"schema-version-mismatch:receipt:0.9.0:current:{NORMALIZATION_SCHEMA_VERSION}"
        )
        for i in payload["issues"]
    )
    proc = cli("verify", str(run_dir), "--skip-signature", "--allow-old-schema")
    payload = json.loads(proc.stdout)
    assert proc.returncode == 0 and payload["recordsValidated"] is False
    assert payload["schemaVersion"] == "0.9.0" and payload["verified"] is True

    # restored, the derived version verifies (records validated) and is reused
    receipt_path.write_text(pristine_receipt, encoding="utf-8")
    proc = cli("verify", str(run_dir))
    payload = json.loads(proc.stdout)
    assert proc.returncode == 0 and payload["recordsValidated"] is True and payload["verified"]
    reused = cli(*args)
    assert reused.returncode == 0 and json.loads(reused.stdout)["reused"] is True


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

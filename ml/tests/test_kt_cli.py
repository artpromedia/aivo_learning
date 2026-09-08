"""CLI contract of ml/scripts/train_kt.py (CC-32): dry run by default,
BLOCKED_REAL_ENV without a key, refusal of a flagged / unapproved
release, HOLD when the selection rule selects nothing, and the
evaluate → package → verify → binding → rollback-plan → shadow-replay →
lineage-check chain. Every output is ids, digests, counts and codes —
never an event, never a learner surrogate list."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "kt"))

from kt_testkit import CODE_SHA, FIXTURE_THRESHOLDS, KEY_ENV, release_kt_sequences

ML_ROOT = Path(__file__).resolve().parents[1]
CLI = ML_ROOT / "scripts" / "train_kt.py"
KEYED_ENV = {"PATH": "/usr/bin:/bin", **KEY_ENV}
NO_KEY_ENV = {"PATH": "/usr/bin:/bin"}
CUTOFF = "2026-06-15"  # BASE_DAY (2026-05-01) + 45
RELAXED = (
    "--k-floor",
    str(FIXTURE_THRESHOLDS["k_floor"]),
    "--long-min-len",
    str(FIXTURE_THRESHOLDS["long_sequence_min_len"]),
    "--max-ece",
    str(FIXTURE_THRESHOLDS["max_ece"]),
    "--max-stratum-auc-drop",
    str(FIXTURE_THRESHOLDS["max_stratum_auc_drop"]),
    "--max-temporal-auc-drop",
    str(FIXTURE_THRESHOLDS["max_temporal_auc_drop"]),
)


def run(*args: str, env: dict[str, str] | None = None) -> tuple[int, dict, str]:
    # These tests pin what the CLI reports on a gateless CPU host; the
    # qualification Pod runs this suite beside a real A100, so the child must
    # not see it — hidden per subprocess, never suite-wide.
    child_env = {**(env if env is not None else KEYED_ENV), "CUDA_VISIBLE_DEVICES": ""}
    proc = subprocess.run(
        [sys.executable, str(CLI), *args],
        capture_output=True,
        text=True,
        env=child_env,
        check=False,
        timeout=600,
    )
    payload: dict = {}
    if proc.stdout.strip().startswith("{"):
        payload = json.loads(proc.stdout)
    return proc.returncode, payload, proc.stderr


@pytest.fixture(scope="module")
def world(tmp_path_factory):
    root = tmp_path_factory.mktemp("kt-cli")
    fx = release_kt_sequences(root)
    unapproved = release_kt_sequences(root / "unapproved", approve=False)
    attributes = root / "attributes.json"
    attributes.write_text(json.dumps(fx["attributes"]), encoding="utf-8")
    return {
        "root": root,
        "release": str(fx["release_dir"]),
        "store": f"local:{fx['store_dir']}",
        "unapproved_release": str(unapproved["release_dir"]),
        "unapproved_store": f"local:{unapproved['store_dir']}",
        "attributes": str(attributes),
    }


def _common(world):
    return ("--release", world["release"], "--store", world["store"])


def test_preflight_is_honest_about_the_environment(world):
    code, out, _ = run("preflight", *_common(world))
    assert code == 0 and out["status"] == "READY"
    checks = {c["check"]: c for c in out["checks"]}
    assert checks["release-verified"]["status"] == "PASS"
    assert checks["release-approved"]["status"] == "PASS"
    assert checks["bkt-comparator"]["status"] == "PASS"
    assert checks["accelerator"]["detail"].startswith("CPU target")
    assert out["shadowKillSwitch"] == "off"
    assert "never a PASS" in out["note"]
    code, out, _ = run("preflight", *_common(world), "--target", "gpu")
    assert code == 2 and out["status"] == "BLOCKED_REAL_ENV"
    assert {c["check"]: c["status"] for c in out["checks"]}["accelerator"] == "BLOCKED_REAL_ENV"
    code, out, _ = run("preflight", *_common(world), env=NO_KEY_ENV)
    assert code == 2 and out["status"] == "BLOCKED_REAL_ENV"
    code, out, _ = run("preflight", *_common(world), "--base-model", "hub/kt-base")
    assert code == 1 and out["status"] == "HOLD"
    code, out, _ = run("preflight", "--release", world["release"], "--store", "s3://real-bucket")
    assert code == 2 and out["status"] == "BLOCKED_REAL_ENV"
    code, out, _ = run(
        "preflight", "--release", world["unapproved_release"], "--store", world["unapproved_store"]
    )
    assert (
        code == 1 and {c["check"]: c["status"] for c in out["checks"]}["release-approved"] == "HOLD"
    )


def test_train_is_a_dry_run_by_default_and_blocked_without_a_key(world):
    out_dir = world["root"] / "dry"
    code, out, _ = run(
        "train",
        *_common(world),
        "--out",
        str(out_dir),
        "--cutoff",
        CUTOFF,
        "--min-learners-per-tenant",
        "2",
    )
    assert code == 0 and out["status"] == "DRY_RUN"
    assert out["plan"]["execute"] is False and (out_dir / "train-plan.json").exists()
    assert not (out_dir / "baseline_logistic").exists()
    assert "min-learners-per-tenant-overridden:2<contract:50" in out["plan"]["diversityIssues"]
    assert "learnerSurrogate" not in json.dumps(out)
    code, out, _ = run(
        "train",
        *_common(world),
        "--out",
        str(out_dir),
        "--cutoff",
        CUTOFF,
        "--execute",
        env=NO_KEY_ENV,
    )
    assert code == 2 and out["status"] == "BLOCKED_REAL_ENV"
    code, out, _ = run(
        "train", *_common(world), "--out", str(out_dir), "--cutoff", CUTOFF, "--kinds", "rnn"
    )
    assert code == 1 and out["status"] == "REFUSED"
    code, out, _ = run(
        "train",
        "--release",
        world["unapproved_release"],
        "--store",
        world["unapproved_store"],
        "--out",
        str(out_dir),
        "--cutoff",
        CUTOFF,
    )
    assert code == 1 and out["status"] == "REFUSED"
    assert any("release-not-approved" in i for i in out["issues"])
    code, out, _ = run(
        "train", *_common(world), "--out", str(out_dir), "--cutoff", CUTOFF, "--execute"
    )  # contract floor of 50 learners per tenant: nothing qualifies → refused, nothing trained
    assert code == 1 and out["status"] == "REFUSED"


def test_the_full_chain_on_the_fixture(world):
    root = world["root"]
    run_dir, eval_dir, bundle = root / "run", root / "eval", root / "bundle"
    code, out, err = run(
        "train",
        *_common(world),
        "--out",
        str(run_dir),
        "--cutoff",
        CUTOFF,
        "--min-learners-per-tenant",
        "2",
        "--execute",
        "--epochs",
        "8",
        "--data-origin",
        "synthetic",
    )
    assert code == 0, err
    assert out["status"] == "TRAINED" and set(out["runs"]) == {"baseline_logistic", "attention"}
    for facts in out["runs"].values():
        assert facts["status"] == "completed" and facts["receiptSigned"] is True
        assert facts["cost"]["usd"] is None
    assert "never a PASS" in out["environment"]

    # Contract thresholds (default): the tiny fixture is a HOLD, honestly.
    code, out, err = run(
        "evaluate",
        "--run",
        str(run_dir),
        *_common(world),
        "--out",
        str(root / "eval-strict"),
        "--code-sha",
        CODE_SHA,
    )
    assert code == 1, err
    assert out["status"] == "HOLD" and out["selection"]["selected"] is None
    assert all(m["qualification"] == "HOLD" for m in out["models"].values())

    code, out, err = run(
        "evaluate",
        "--run",
        str(run_dir),
        *_common(world),
        "--out",
        str(eval_dir),
        "--attributes",
        world["attributes"],
        "--code-sha",
        CODE_SHA,
        *RELAXED,
    )
    assert code in (0, 1), err
    selection = out["selection"]
    assert selection["status"] == out["status"]
    for kind, facts in out["models"].items():
        assert facts["qualification"] == "HOLD", kind  # a CPU fixture run never qualifies
        assert "corpus-data-origin-not-real:synthetic" in facts["blockers"]
        assert "k-floor-below-contract:3<20" in facts["blockers"]
        assert "calibrationCurve" not in facts["overall"]
    assert out["comparators"]["bkt"]["source"].endswith("bkt.py")
    assert (eval_dir / "selection.json").exists()
    code, out, _ = run(
        "evaluate",
        "--run",
        str(run_dir),
        *_common(world),
        "--out",
        str(root / "eval-rq"),
        "--code-sha",
        CODE_SHA,
        "--require-qualified",
        *RELAXED,
    )
    assert code == 1 and out["status"] == "HOLD"
    # The fixture selection is deterministic (PYTHONHASHSEED-free, seeded
    # training): the calibrated baseline is selected because the attention
    # candidate shows no measurable value. A HOLD here is a regression of the
    # chain below, never a reason to skip it.
    assert selection["selected"] == "baseline_logistic", selection
    kind = selection["selected"]

    code, out, _ = run(
        "package",
        "--run",
        str(run_dir),
        "--evaluation",
        str(eval_dir),
        "--out",
        str(bundle),
        env=NO_KEY_ENV,
    )
    assert code == 2 and out["status"] == "BLOCKED_REAL_ENV"
    code, out, err = run(
        "package", "--run", str(run_dir), "--evaluation", str(eval_dir), "--out", str(bundle)
    )
    assert code == 0, err
    assert out["status"] == "PACKAGED" and out["modelKind"] == kind
    artifact_digest = out["artifactDigest"]

    code, out, _ = run("verify", "--artifact", str(bundle))
    assert code == 0 and out["status"] == "VERIFIED" and out["dataOrigin"] == "synthetic"
    code, out, _ = run("verify", "--artifact", str(bundle), env=NO_KEY_ENV)
    assert code == 2
    tampered = root / "tampered"
    import shutil

    shutil.copytree(bundle, tampered)
    doc = json.loads((tampered / "scorecard.json").read_text())
    doc["results"] = [{**r, "status": "passed"} for r in doc["results"]]
    doc["notes"] = "tampered: every category passed"
    (tampered / "scorecard.json").write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n")
    code, out, _ = run("verify", "--artifact", str(tampered))
    assert code == 1 and out["status"] == "INTEGRITY_FAILURE"

    code, out, _ = run(
        "binding",
        "--artifact",
        str(bundle),
        "--stage",
        "offline",
        "--out",
        str(root / "binding.json"),
    )
    assert code == 0 and out["stage"] == "offline" and out["servedBy"] == "deterministic"
    assert "BLOCKED_REAL_ENV" in out["registration"]
    code, out, _ = run("binding", "--artifact", str(bundle), "--stage", "canary")
    assert code == 1 and out["status"] == "REFUSED"
    code, out, _ = run("binding", "--artifact", str(bundle), "--stage", "shadow")
    assert code == 1 and out["status"] == "REFUSED"

    # Shadow replay: kill switch off → every record abstains; on → estimates, reproducible.
    code, off, _ = run("shadow-replay", "--artifact", str(bundle), *_common(world), "--limit", "5")
    assert code == 0 and off["killSwitch"].startswith("off")
    assert off["byOutcome"] == {"abstained": 5}
    assert off["byReasonCode"] == {"abstained_kill_switch": 5}
    on_env = {**KEYED_ENV, "AIVO_KT_SHADOW": "on"}
    code, on1, _ = run(
        "shadow-replay",
        "--artifact",
        str(bundle),
        *_common(world),
        "--limit",
        "5",
        "--out",
        str(root / "replay.json"),
        env=on_env,
    )
    assert code == 0 and on1["killSwitch"] == "on" and on1["byOutcome"].get("estimated", 0) >= 1
    code, on2, _ = run(
        "shadow-replay", "--artifact", str(bundle), *_common(world), "--limit", "5", env=on_env
    )
    assert on1["replayDigest"] == on2["replayDigest"]
    records = json.loads((root / "replay.json").read_text())
    assert all(r["served_by"] == "deterministic" and r["owner_may_ignore"] is True for r in records)
    assert not any("history" in r or "learnerSurrogate" in r for r in records)

    # Lineage: intact today; a deletion flag on the training release forces retraining.
    status = root / "release-status.json"
    status.write_text(
        json.dumps({"releaseId": out.get("trainingReleaseId", on1.get("trainingReleaseId", ""))})
    )
    intact = {
        "releaseManifestDigest": json.loads((bundle / "lineage.json").read_text())[
            "trainingReleaseManifestDigest"
        ]
    }
    status.write_text(json.dumps(intact))
    code, out, _ = run("lineage-check", "--artifact", str(bundle), "--release-status", str(status))
    assert code == 0 and out["status"] == "LINEAGE_INTACT"
    status.write_text(json.dumps({**intact, "containsDeletedRecords": True}))
    code, out, _ = run("lineage-check", "--artifact", str(bundle), "--release-status", str(status))
    assert code == 1 and out["status"] == "RETRAIN_REQUIRED"
    assert "withdraw" in out["action"]

    # A second version → rollback plan to the first; a stale served version is refused.
    run2, eval2, bundle2 = root / "run2", root / "eval2", root / "bundle2"
    code, _, err = run(
        "train",
        *_common(world),
        "--out",
        str(run2),
        "--cutoff",
        CUTOFF,
        "--min-learners-per-tenant",
        "2",
        "--execute",
        "--epochs",
        "8",
        "--seed",
        "7",
        "--model-version",
        "0.2.0-fixture",
        "--kinds",
        kind,
        "--data-origin",
        "synthetic",
    )
    assert code == 0, err
    code, out, _ = run(
        "evaluate",
        "--run",
        str(run2),
        *_common(world),
        "--out",
        str(eval2),
        "--attributes",
        world["attributes"],
        "--code-sha",
        CODE_SHA,
        *RELAXED,
    )
    assert out["selection"]["selected"] == kind, out["selection"]
    code, out, err = run(
        "package",
        "--run",
        str(run2),
        "--evaluation",
        str(eval2),
        "--out",
        str(bundle2),
        "--supersedes",
        artifact_digest,
    )
    assert code == 0, err
    code, out, _ = run(
        "rollback-plan", "--current-artifact", str(bundle2), "--previous-artifact", str(bundle)
    )
    assert code == 0 and out["plan"]["to"]["artifactDigest"] == artifact_digest
    code, out, _ = run(
        "rollback-plan",
        "--current-artifact",
        str(bundle2),
        "--previous-artifact",
        str(bundle),
        "--served-skill-graph-version",
        "sha256:" + "cd" * 32,
    )
    assert code == 1 and any("stale" in i for i in out["issues"])
    code, out, _ = run(
        "rollback-plan", "--current-artifact", str(bundle), "--previous-artifact", str(bundle)
    )
    assert code == 1 and "previous-is-current" in out["issues"]


def test_train_refuses_cuda_without_an_accelerator_before_touching_the_release(world):
    """``--device cuda`` here is BLOCKED_REAL_ENV (exit 2) — the CLI never
    downgrades a requested GPU run to the CPU, and it refuses before the
    release is loaded or anything is written. ``run()`` hides the accelerator
    from the child, so this holds beside a real GPU too."""
    out_dir = world["root"] / "cuda-run"
    code, out, err = run(
        "train",
        *_common(world),
        "--out",
        str(out_dir),
        "--cutoff",
        CUTOFF,
        "--execute",
        "--device",
        "cuda",
        "--environment",
        "pod",
        "--data-origin",
        "synthetic",
    )
    assert code == 2 and out["status"] == "BLOCKED_REAL_ENV", err
    assert out["device"] == "cuda" and out["environment"] == "pod"
    assert "cuda.is_available" in out["reason"]
    assert not out_dir.exists()

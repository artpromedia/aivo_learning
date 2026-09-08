"""CLI contract of ml/scripts/train_policy.py (CC-33): dry run by default,
BLOCKED_REAL_ENV without a key, HOLD for an unapproved reward config or a
non-synthetic run under a SYNTHETIC_TEST config, HOLD (exploration) on a
deterministic-only log, and the train → evaluate → package → verify →
binding → rollback-plan → shadow-replay chain with the kill switch. Every
output is ids, digests, counts and codes — never a decision row."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "policy"))

from policy_testkit import (
    KEY_ENV,
    PLANNER_VERSION,
    approved_reward_config,
    release_policy_log,
    synthetic_reward_config,
)

ML_ROOT = Path(__file__).resolve().parents[1]
CLI = ML_ROOT / "scripts" / "train_policy.py"
KEYED_ENV = {"PATH": "/usr/bin:/bin", **KEY_ENV}
NO_KEY_ENV = {"PATH": "/usr/bin:/bin"}
FAST = ("--epochs", "12", "--hidden", "4", "--gap-days", "0")
EVAL = ("--k-floor", "5", "--min-ess", "10", "--bootstrap", "40")
SHA = "1118c73a3d206b7e4e6f977187fa5679efc1ab5e"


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
    root = tmp_path_factory.mktemp("policy-cli")
    fx = release_policy_log(root / "release")
    deterministic = release_policy_log(root / "deterministic", deterministic=True)
    unapproved = release_policy_log(root / "unapproved", approve=False)
    # PLANTED real-posture control (records stamped real, dataset name says
    # so): exists only to prove the real-posture refusals fire.
    planted_real = release_policy_log(root / "planted-real", data_origin="real", n=24)
    synthetic = root / "reward-synthetic.json"
    synthetic.write_text(json.dumps(synthetic_reward_config().to_dict()), encoding="utf-8")
    approved = root / "reward-approved.json"
    approved.write_text(json.dumps(approved_reward_config().to_dict()), encoding="utf-8")
    banned = root / "reward-banned.json"
    doc = synthetic_reward_config().to_dict()
    doc["weights"] = {"mastery-gain": 0.5, "seat-time": 0.5}
    banned.write_text(json.dumps(doc), encoding="utf-8")
    return {
        "root": root,
        "fx": fx,
        "store": f"local:{fx['store_dir']}",
        "release": str(fx["release_dir"]),
        "deterministic": deterministic,
        "unapproved": unapproved,
        "planted_real": planted_real,
        "planted_real_release": str(planted_real["release_dir"]),
        "planted_real_store": f"local:{planted_real['store_dir']}",
        "synthetic": str(synthetic),
        "approved": str(approved),
        "banned": str(banned),
    }


def test_reward_config_template_is_pending_and_preflight_reports_honestly(world, tmp_path):
    code, out, _ = run("reward-config-template", "--out", str(tmp_path / "t.json"))
    assert code == 0 and out["approval"] == "PENDING_HUMAN_REVIEW"
    template = json.loads((tmp_path / "t.json").read_text())
    assert template["kind"] == "aivo-policy-reward-config/1"

    code, out, _ = run(
        "preflight", "--release", world["release"], "--store", world["store"], env=NO_KEY_ENV
    )
    assert code == 2 and out["status"] == "BLOCKED_REAL_ENV"
    assert out["checks"][0] == {
        "check": "signing-key",
        "status": "BLOCKED_REAL_ENV",
        "detail": "no AIVO_TRAINING_RECEIPT_KEY_V<N> in the environment",
    }

    code, out, _ = run(
        "preflight",
        "--release",
        world["release"],
        "--store",
        world["store"],
        "--reward-config",
        str(tmp_path / "t.json"),
    )
    assert code == 1 and out["status"] == "HOLD"
    checks = {c["check"]: c for c in out["checks"]}
    assert checks["release-verified"]["status"] == "PASS"
    assert checks["release-approved"]["status"] == "PASS"
    assert checks["contract-rows"]["status"] == "PASS"
    assert checks["exploration-present"]["status"] == "PASS"
    assert checks["reward-config-approved"]["status"] == "HOLD"
    assert checks["data-origin-real"]["status"] == "HOLD"
    assert out["exploration"]["sharePropensityOne"] < 1.0
    assert out["exploration"]["dataOrigin"] == "synthetic" and out["dataOrigin"] == "synthetic"

    # An APPROVED config on the SYNTHETIC fixture: every per-check entry
    # passes, but the overall verdict is HOLD — a fixture is never a PASS
    # for a real-environment gate (review round 3 P1). The approval detail
    # names the (fictional) approver + reference so the evidence is honest.
    for extra in ((), ("--data-origin", "synthetic")):
        code, out, _ = run(
            "preflight",
            "--release",
            world["release"],
            "--store",
            world["store"],
            "--reward-config",
            world["approved"],
            *extra,
        )
        assert code == 1 and out["status"] == "HOLD"
        checks = {c["check"]: c for c in out["checks"]}
        assert [c["check"] for c in out["checks"] if c["status"] != "PASS"] == ["data-origin-real"]
        assert "fixture / machinery run" in checks["data-origin-real"]["detail"]
        assert checks["reward-config-approved"]["detail"] == (
            "approval=APPROVED by fx-learning-science-approver "
            "(fixture://approval/not-a-real-approval)"
        )
        assert out["dataOrigin"] == "synthetic"
    # Widening a synthetic log towards real is refused by the loader itself.
    code, out, _ = run(
        "preflight",
        "--release",
        world["release"],
        "--store",
        world["store"],
        "--data-origin",
        "mixed",
    )
    assert code == 1 and out["dataOrigin"] == "mixed"
    assert {c["check"]: c for c in out["checks"]}["data-origin-real"]["status"] == "HOLD"

    # Only a log whose RECORDS are stamped real can reach the overall PASS
    # (the planted real-posture control — a planted posture, not real data).
    code, out, _ = run(
        "preflight",
        "--release",
        world["planted_real_release"],
        "--store",
        world["planted_real_store"],
        "--reward-config",
        world["approved"],
    )
    assert code == 0 and out["status"] == "PASS" and out["dataOrigin"] == "real"
    assert all(c["status"] == "PASS" for c in out["checks"])

    code, out, _ = run(
        "preflight",
        "--release",
        world["release"],
        "--store",
        world["store"],
        "--reward-config",
        world["approved"],
        "--target",
        "gpu",
    )
    assert code == 2 and out["status"] == "BLOCKED_REAL_ENV"

    det = world["deterministic"]
    code, out, _ = run(
        "preflight",
        "--release",
        str(det["release_dir"]),
        "--store",
        f"local:{det['store_dir']}",
        "--reward-config",
        world["approved"],
    )
    assert code == 1 and out["status"] == "HOLD"
    checks = {c["check"]: c for c in out["checks"]}
    assert checks["exploration-present"]["status"] == "HOLD"
    assert out["exploration"]["sharePropensityOne"] == 1.0

    un = world["unapproved"]
    code, out, _ = run(
        "preflight",
        "--release",
        str(un["release_dir"]),
        "--store",
        f"local:{un['store_dir']}",
        "--reward-config",
        world["approved"],
    )
    assert code == 1
    assert {c["check"]: c for c in out["checks"]}["release-approved"]["status"] == "HOLD"

    code, out, _ = run("preflight", "--release", world["release"], "--store", "s3://real-bucket")
    assert code == 2 and out["status"] == "BLOCKED_REAL_ENV"


def test_train_is_a_dry_run_by_default_and_execute_is_gated_by_the_reward_approval(world, tmp_path):
    base = ("train", "--release", world["release"], "--store", world["store"], *FAST)
    code, out, _ = run(*base, "--out", str(tmp_path / "dry"), "--reward-config", world["synthetic"])
    assert code == 0 and out["status"] == "DRY_RUN"
    assert (tmp_path / "dry" / "train-plan.json").exists()
    assert not (tmp_path / "dry" / "run").exists()
    # The fixture is synthetic at the source: a SYNTHETIC_TEST config is admissible on it.
    assert out["plan"]["executePosture"] == "admissible"
    assert out["plan"]["dataOrigin"] == "synthetic"
    # On the PLANTED real-posture control the same config is HOLD (dry run reports it).
    planted = (
        "train",
        "--release",
        world["planted_real_release"],
        "--store",
        world["planted_real_store"],
        *FAST,
    )
    code, out, _ = run(
        *planted, "--out", str(tmp_path / "dry-real"), "--reward-config", world["synthetic"]
    )
    assert code == 0 and out["status"] == "DRY_RUN" and out["plan"]["dataOrigin"] == "real"
    assert out["plan"]["executePosture"].startswith("reward-config-synthetic-test-on-non-synthetic")

    code, out, _ = run(
        *base,
        "--out",
        str(tmp_path / "nokey"),
        "--reward-config",
        world["synthetic"],
        env=NO_KEY_ENV,
    )
    assert code == 2 and out["status"] == "BLOCKED_REAL_ENV"

    # SYNTHETIC_TEST config on the planted real-posture control → HOLD, nothing trained.
    code, out, _ = run(
        *planted,
        "--out",
        str(tmp_path / "hold1"),
        "--reward-config",
        world["synthetic"],
        "--execute",
    )
    assert code == 1 and out["status"] == "HOLD"
    assert not (tmp_path / "hold1" / "run").exists()

    # PENDING template → HOLD even on synthetic data.
    template = tmp_path / "pending.json"
    run("reward-config-template", "--out", str(template))
    code, out, _ = run(
        *base,
        "--out",
        str(tmp_path / "hold2"),
        "--reward-config",
        str(template),
        "--execute",
        "--data-origin",
        "synthetic",
    )
    assert code == 1 and out["status"] == "HOLD" and "not-approved" in out["reason"]

    # Banned proxy → REFUSED before anything is read.
    code, out, _ = run(
        *base, "--out", str(tmp_path / "ref"), "--reward-config", world["banned"], "--execute"
    )
    assert (
        code == 1
        and out["status"] == "REFUSED"
        and "banned-reward-proxy:seat-time" in out["issues"]
    )

    # Unapproved release → REFUSED by the verified loader.
    un = world["unapproved"]
    code, out, _ = run(
        "train",
        "--release",
        str(un["release_dir"]),
        "--store",
        f"local:{un['store_dir']}",
        *FAST,
        "--out",
        str(tmp_path / "un"),
        "--reward-config",
        world["synthetic"],
    )
    assert code == 1 and out["status"] == "REFUSED"
    assert any(i.startswith("release-not-approved") for i in out["issues"])


def test_the_full_chain_on_the_synthetic_fixture_ends_hold_and_never_serves(world, tmp_path):
    root, release, store = tmp_path, world["release"], world["store"]
    code, out, _ = run(
        "train",
        "--release",
        release,
        "--store",
        store,
        *FAST,
        "--out",
        str(root / "a"),
        "--reward-config",
        world["synthetic"],
        "--execute",
        "--data-origin",
        "synthetic",
    )
    assert code == 0 and out["status"] == "TRAINED", out
    assert out["receiptSigned"] is True and out["epochsCompleted"] == 12
    assert out["cost"]["usd"] is None

    code, out, _ = run(
        "evaluate",
        "--run",
        str(root / "a"),
        "--release",
        release,
        "--store",
        store,
        "--out",
        str(root / "a-eval"),
        *EVAL,
        "--code-sha",
        SHA,
    )
    assert code == 0 and out["status"] == "HOLD", out
    assert out["opeStatus"] == "valid"
    assert "runtime-not-container-image:local-process" in out["blockers"]
    assert "log-data-origin-not-real:synthetic" in out["blockers"]
    assert "category-failed:reward_objective" in out["blockers"]
    assert set(out["estimates"]) == {"ips", "snips", "dm", "dr"}
    assert out["support"]["ess"] is not None
    assert (root / "a-eval" / "qualification.json").exists()
    code, out, _ = run(
        "evaluate",
        "--run",
        str(root / "a"),
        "--release",
        release,
        "--store",
        store,
        "--out",
        str(root / "a-eval-rq"),
        *EVAL,
        "--code-sha",
        SHA,
        "--require-qualified",
    )
    assert code == 1 and out["status"] == "HOLD"

    code, out, _ = run(
        "package",
        "--run",
        str(root / "a"),
        "--evaluation",
        str(root / "a-eval"),
        "--out",
        str(root / "a-bundle"),
        "--planner-version",
        PLANNER_VERSION,
    )
    assert code == 0 and out["status"] == "PACKAGED", out
    assert out["qualification"]["verdict"] == "HOLD"
    assert out["stageCeiling"] == "shadow"
    sha = out["shadowExportSha256"]

    code, out, _ = run(
        "package",
        "--run",
        str(root / "a"),
        "--evaluation",
        str(root / "a-eval"),
        "--out",
        str(root / "x"),
        "--planner-version",
        PLANNER_VERSION,
        env=NO_KEY_ENV,
    )
    assert code == 2 and out["status"] == "BLOCKED_REAL_ENV"

    code, out, _ = run("verify", "--artifact", str(root / "a-bundle"))
    assert code == 0 and out["status"] == "VERIFIED" and out["shadowExportSha256"] == sha
    assert out["dataOrigin"] == "synthetic"

    tampered = root / "a-bundle" / "models.json"
    doc = json.loads(tampered.read_text())
    doc["models"]["mlp"]["outputBias"] = 5.0
    original = tampered.read_text()
    tampered.write_text(json.dumps(doc))
    code, out, _ = run("verify", "--artifact", str(root / "a-bundle"))
    assert code == 1 and out["status"] == "INTEGRITY_FAILURE"
    tampered.write_text(original)

    code, out, _ = run("binding", "--artifact", str(root / "a-bundle"), "--stage", "offline")
    assert code == 0 and out["status"] == "BINDING_BUILT"
    assert out["policyShadow"]["executesDecisions"] is False
    assert out["policyShadow"]["killSwitch"] == "AIVO_POLICY_RANKER=off"
    code, out, _ = run("binding", "--artifact", str(root / "a-bundle"), "--stage", "canary")
    assert code == 1 and out["status"] == "REFUSED"
    code, out, _ = run("binding", "--artifact", str(root / "a-bundle"), "--stage", "shadow")
    assert code == 1 and any("offline-gate-evidence" in i for i in out["issues"])
    gates = root / "gates.json"
    gates.write_text(json.dumps([{"gate": "policy-offline", "status": "PASS"}]))
    code, out, _ = run(
        "binding",
        "--artifact",
        str(root / "a-bundle"),
        "--stage",
        "shadow",
        "--offline-gate-evidence",
        str(gates),
    )
    assert code == 0 and out["stage"] == "shadow"

    # A second bundle (other seed) → rollback plan; the same bundle → refused.
    code, out, _ = run(
        "train",
        "--release",
        release,
        "--store",
        store,
        *FAST,
        "--seed",
        "3",
        "--out",
        str(root / "b"),
        "--reward-config",
        world["synthetic"],
        "--execute",
        "--data-origin",
        "synthetic",
    )
    assert code == 0
    code, out, _ = run(
        "evaluate",
        "--run",
        str(root / "b"),
        "--release",
        release,
        "--store",
        store,
        "--out",
        str(root / "b-eval"),
        *EVAL,
        "--code-sha",
        SHA,
    )
    assert code == 0
    code, out, _ = run(
        "package",
        "--run",
        str(root / "b"),
        "--evaluation",
        str(root / "b-eval"),
        "--out",
        str(root / "b-bundle"),
        "--planner-version",
        PLANNER_VERSION,
    )
    assert code == 0
    code, out, _ = run(
        "rollback-plan",
        "--current-artifact",
        str(root / "b-bundle"),
        "--previous-artifact",
        str(root / "a-bundle"),
    )
    assert code == 0 and out["plan"]["servedDecisionsAffected"] == 0
    code, out, _ = run(
        "rollback-plan",
        "--current-artifact",
        str(root / "a-bundle"),
        "--previous-artifact",
        str(root / "a-bundle"),
    )
    assert code == 1 and "rollback-target-is-current" in out["issues"]

    # A scorecard from another run cannot be packaged with this run.
    code, out, _ = run(
        "package",
        "--run",
        str(root / "a"),
        "--evaluation",
        str(root / "b-eval"),
        "--out",
        str(root / "mismatch"),
        "--planner-version",
        PLANNER_VERSION,
    )
    assert code == 1 and "scorecard-not-bound-to-these-models" in out["issues"]

    # Shadow replay: counterfactual comparison only; the kill switch abstains.
    code, out, _ = run(
        "shadow-replay",
        "--artifact",
        str(root / "a-bundle"),
        "--release",
        release,
        "--store",
        store,
        "--limit",
        "30",
        "--out",
        str(root / "replay.json"),
    )
    assert code == 0 and out["status"] == "REPLAYED"
    assert out["killSwitch"] == "on" and out["ranked"] == 30 and out["executes"] is False
    records = json.loads((root / "replay.json").read_text())
    assert len(records) == 30 and all(r["servedBy"] == "deterministic" for r in records)
    assert not any("learner" in json.dumps(r).lower() for r in records)
    code, out, _ = run(
        "shadow-replay",
        "--artifact",
        str(root / "a-bundle"),
        "--release",
        release,
        "--store",
        store,
        "--limit",
        "5",
        env={**KEYED_ENV, "AIVO_POLICY_RANKER": "off"},
    )
    assert code == 0 and out["killSwitch"].startswith("off")
    assert out["byReasonCode"] == {"kill-switch-off": 5}


def test_a_deterministic_only_log_trains_but_its_off_policy_estimates_are_not_applicable(
    world, tmp_path
):
    det = world["deterministic"]
    release, store = str(det["release_dir"]), f"local:{det['store_dir']}"
    code, out, _ = run(
        "train",
        "--release",
        release,
        "--store",
        store,
        *FAST,
        "--out",
        str(tmp_path / "d"),
        "--reward-config",
        world["synthetic"],
        "--execute",
        "--data-origin",
        "synthetic",
    )
    assert code == 0 and out["status"] == "TRAINED"
    code, out, _ = run(
        "evaluate",
        "--run",
        str(tmp_path / "d"),
        "--release",
        release,
        "--store",
        store,
        "--out",
        str(tmp_path / "d-eval"),
        *EVAL,
        "--code-sha",
        SHA,
    )
    assert code == 0 and out["status"] == "HOLD"
    assert out["opeStatus"] == "NOT_APPLICABLE"
    assert out["estimates"]["ips"]["status"] == "NOT_APPLICABLE"
    assert out["estimates"]["dr"]["value"] is None
    assert out["categories"]["ope_validity"] == "failed"
    assert out["categories"]["ope_uplift"] == "failed"
    assert out["support"]["sharePropensityOne"] == 1.0

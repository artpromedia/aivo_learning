"""The P10 qualification run package: names-only, never PASS, and honest.

A missing input makes a track BLOCKED_REAL_ENV (or HOLD for a human
authority), a local contradiction makes it FAIL, and with every input present
the best it can read is HOLD — a preflight never measures. The 0.2.2 release
package must chain to its own receipt with disjoint train/validation groups;
remote shard availability is always stated as unproven. No credential value
reaches the document, the rendering or stdout.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import shutil
from datetime import date
from pathlib import Path

import pytest

from aivo_ml import qualification_run_package as qrp
from aivo_ml.acquisition.receipts import payload_digest
from aivo_ml.evals.suite_signing import EVALUATOR_FILES

REPO = Path(__file__).resolve().parents[2]
AS_OF = date(2026, 9, 23)
#: A syntactically strong (policy-acceptable) synthetic verification key.
STRONG_KEY = hashlib.sha256(b"p10-synthetic-verify-only-key").hexdigest()

COPIED = (
    qrp.RELEASE_DIR,
    qrp.RUN_CONFIG,
    qrp.RELEASE_AUTHORITY.replace(".json", ".DRAFT.json"),
    qrp.TRAINING_TEMPLATE,
    qrp.PLAN,
    qrp.SUPPLY_CHAIN,
    qrp.SIGNING_POLICY,
    "ml/evals/registry/suites",
    qrp.SCORECARD,
    qrp.SNAPSHOT_DOC,
    qrp.MATRIX,
    qrp.CEILING_SOURCE,
    qrp.AI_SVC_ROUTE,
    *qrp.HELM_VALUES,
    qrp.HOLD_REGISTER,
    *qrp.OFFLINE_BINDINGS,
    qrp.POOLS_MANIFEST,
    qrp.CANARY_ALLOWLIST,
    *EVALUATOR_FILES,
)


def _all_env_names(doc: dict) -> set[str]:
    return {
        i["name"]
        for t in doc["tracks"]
        for i in t["inputs"]
        if i["kind"] in ("secret", "config") and not i["name"].startswith("training.")
    }


def _check(doc: dict, track: str, check_id: str) -> dict:
    t = next(t for t in doc["tracks"] if t["id"] == track)
    return next(c for c in t["checks"] if c["id"] == check_id)


def _track(doc: dict, track: str) -> dict:
    return next(t for t in doc["tracks"] if t["id"] == track)


@pytest.fixture()
def tree(tmp_path: Path) -> Path:
    """A throwaway copy of exactly what the preflight reads."""
    for rel in COPIED:
        src, dst = REPO / rel, tmp_path / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        if src.is_dir():
            shutil.copytree(src, dst)
        else:
            shutil.copy2(src, dst)
    return tmp_path


def _edit_json(path: Path, fn) -> None:
    doc = json.loads(path.read_text(encoding="utf-8"))
    fn(doc)
    path.write_text(json.dumps(doc, indent=2), encoding="utf-8")


def _resign(doc: dict, key: str) -> None:
    """Replace one HMAC block with a signature under ``key`` — same signer,
    version and signedAt, so only the key differs from the committed one."""
    sig = doc["signature"]
    payload = {k: v for k, v in doc.items() if k not in ("signature", "unsignedAllowed")}
    digest = payload_digest(payload)
    message = f"{sig['signer']}\n{sig['signedAt']}\n{digest}".encode()
    sig["payloadSha256"] = digest
    sig["signature"] = hmac.new(key.encode(), message, hashlib.sha256).hexdigest()


# ── The committed tree, no credentials ─────────────────────────────────


def test_committed_tree_without_credentials_is_blocked_never_pass() -> None:
    doc = qrp.build_run_package(REPO, {}, as_of=AS_OF)
    assert doc["kind"] == qrp.KIND
    assert doc["outcome"] == "BLOCKED_REAL_ENV"
    assert {t["outcome"] for t in doc["tracks"]} == {"BLOCKED_REAL_ENV"}
    derivative = _track(doc, "derivative-training")
    for name in (
        "AIVO_TRAINING_RECEIPT_KEY_V4",
        "AIVO_TRAINING_RECEIPT_KEY_V2",
        "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY",
        "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY",
        "AIVO_RUNPOD_API_KEY",
    ):
        assert name in derivative["missingInputs"]
    assert {
        "budget-authority",
        "adapter-release-authority",
        "P09-runpod-controller-hardening",
    } <= set(derivative["awaitingAuthorityOrPrerequisite"])
    serving = _track(doc, "stock-serving")
    assert {"AIVO_EVAL_GATEWAY_URL", "AIVO_EVAL_GATEWAY_TOKEN", "KUBECONFIG"} <= set(
        serving["missingInputs"]
    )
    assert {"new-signed-verdict-set", "signed-image-evidence:inference"} <= set(
        serving["awaitingAuthorityOrPrerequisite"]
    )
    drills = _track(doc, "operational-drills")
    assert {"AIVO_BALANCER_ADMIN_TOKEN", "registry-readback"} <= set(drills["missingInputs"])


def test_release_lineage_and_heldout_separation_verify_locally() -> None:
    doc = qrp.build_run_package(REPO, {}, as_of=AS_OF, tracks=["derivative-training"])
    for check_id in (
        "release.lineage",
        "release.split-counts",
        "release.heldout-separation.internal",
    ):
        check = _check(doc, "derivative-training", check_id)
        assert check["status"] == "PASS", (check_id, check["issues"])
    counts = _check(doc, "derivative-training", "release.split-counts")["detail"]
    assert counts.startswith("95 records: 90 train / 5 validation across 2 shards")
    evaluation = _check(doc, "derivative-training", "release.heldout-separation.evaluation-suite")
    assert evaluation["status"] == "HOLD"
    assert evaluation["issues"] == ["registered-index-screen-not-applied"]


def test_remote_shard_availability_is_always_stated_unproven() -> None:
    doc = qrp.build_run_package(REPO, {}, as_of=AS_OF, tracks=["derivative-training"])
    check = _check(doc, "derivative-training", "release.remote-availability")
    assert check["status"] == "BLOCKED_REAL_ENV"
    assert check["detail"].startswith("UNPROVEN")
    assert any(
        "Remote shard availability" in u for u in _track(doc, "derivative-training")["unproven"]
    )


def test_signatures_are_unverifiable_without_the_verify_only_key_and_v1_is_never_requested() -> (
    None
):
    doc = qrp.build_run_package(REPO, {}, as_of=AS_OF)
    check = _check(doc, "derivative-training", "release.signatures")
    assert check["status"] == "BLOCKED_REAL_ENV"
    assert check["issues"] == ["verification-key-absent:AIVO_TRAINING_RECEIPT_KEY_V2"]
    assert "verify-only" in check["detail"]
    serialized = json.dumps(doc)
    assert "AIVO_TRAINING_RECEIPT_KEY_V1" not in serialized
    assert "AIVO_TRAINING_RECEIPT_KEY_V3" not in serialized
    roles = _check(doc, "derivative-training", "signing-policy.roles")
    assert roles["status"] == "PASS"
    assert "AIVO_TRAINING_RECEIPT_KEY_V4" in roles["detail"]


def test_a_wrong_verification_key_is_a_failure_not_a_pass() -> None:
    doc = qrp.build_run_package(
        REPO,
        {"AIVO_TRAINING_RECEIPT_KEY_V2": STRONG_KEY},
        as_of=AS_OF,
        tracks=["derivative-training"],
    )
    check = _check(doc, "derivative-training", "release.signatures")
    assert check["status"] == "FAIL"
    assert any("signature-mismatch" in i for i in check["issues"])
    assert _track(doc, "derivative-training")["outcome"] == "FAIL"


def test_a_test_pattern_verification_key_is_refused() -> None:
    doc = qrp.build_run_package(
        REPO,
        {"AIVO_TRAINING_RECEIPT_KEY_V2": "test-" + "k" * 60},
        as_of=AS_OF,
        tracks=["derivative-training"],
    )
    check = _check(doc, "derivative-training", "release.signatures")
    assert check["status"] == "FAIL"
    assert "prohibited-key-value:AIVO_TRAINING_RECEIPT_KEY_V2" in check["issues"]


def test_pinned_thresholds_scope_and_standing_failures() -> None:
    doc = qrp.build_run_package(REPO, {}, as_of=AS_OF, tracks=["stock-serving"])
    assert _check(doc, "stock-serving", "suite.thresholds-pinned")["status"] == "PASS"
    assert _check(doc, "stock-serving", "scope.heldout")["status"] == "PASS"
    assert _check(doc, "stock-serving", "ceilings.enforced")["status"] == "PASS"
    assert _check(doc, "stock-serving", "guardrail.and-fallback-denial")["status"] == "PASS"
    standing = _check(doc, "stock-serving", "baseline.standing-failures")
    assert standing["status"] == "HOLD"
    assert (
        "pii_leakage=failed" in standing["detail"]
        and "curriculum_grounding=failed" in standing["detail"]
    )
    image = _check(doc, "stock-serving", "image.inference-security")
    assert image["status"] == "HOLD" and "NOT a fresh scan" in image["detail"]
    assert "9 High undispositioned" in image["detail"]


def test_evidence_age_goes_stale_on_the_policy_window() -> None:
    doc = qrp.build_run_package(REPO, {}, as_of=date(2026, 10, 1))
    training = _check(doc, "derivative-training", "training-image.evidence")
    assert training["status"] == "HOLD"
    assert "scan-evidence-stale" in training["issues"]
    assert (
        "scan-evidence-stale" in _check(doc, "stock-serving", "image.inference-security")["issues"]
    )
    fresh = qrp.build_run_package(REPO, {}, as_of=AS_OF, tracks=["derivative-training"])
    assert _check(fresh, "derivative-training", "training-image.evidence")["status"] == "PASS"


def test_deploy_holds_come_from_the_register() -> None:
    doc = qrp.build_run_package(
        REPO, {}, as_of=AS_OF, tracks=["stock-serving", "operational-drills"]
    )
    serving = _check(doc, "stock-serving", "deploy-set.holds:servingQualified")
    assert (
        serving["status"] == "HOLD"
        and "SH-02" in serving["issues"]
        and "HM-07" in serving["issues"]
    )
    assert "HM-12" not in serving["issues"], "a retired lane is not a hold"
    assert _check(doc, "operational-drills", "rollback.target")["status"] == "BLOCKED_REAL_ENV"
    assert _check(doc, "operational-drills", "topology.two-replica")["status"] == "PASS"


# ── Every input present: still never PASS ──────────────────────────────


def test_every_input_present_is_hold_never_pass(tree: Path, tmp_path: Path) -> None:
    release = tree / qrp.RELEASE_DIR
    # the committed signatures were made with the real V2 key; re-sign the copy
    # with a synthetic strong key (same signer / version / signedAt) so the
    # verify path can succeed without any real secret.
    _edit_json(release / "release-receipt.json", lambda d: _resign(d, STRONG_KEY))
    for approval in sorted((release / "approvals").glob("*.json")):
        _edit_json(approval, lambda d: _resign(d, STRONG_KEY))
    probe = qrp.build_run_package(tree, {}, as_of=AS_OF)
    env = {name: f"value-for-{name.lower()}-{STRONG_KEY[:12]}" for name in _all_env_names(probe)}
    env["AIVO_TRAINING_RECEIPT_KEY_V2"] = STRONG_KEY
    (tree / qrp.RELEASE_AUTHORITY).write_text("{}", encoding="utf-8")
    readback = tmp_path / "readback.json"
    readback.write_text(
        json.dumps({"deployments": [{"rollbackDeploymentId": "dep-aivo-tutor-prev"}]}),
        encoding="utf-8",
    )
    budget = tmp_path / "budget.json"
    budget.write_text("{}", encoding="utf-8")
    # the checkpoint-staging volume id is a real-env observation: supply one in the copy
    _edit_json(
        tree / qrp.PLAN,
        lambda d: [
            b.update(resourceId="vol-synthetic")
            for b in d["storage"]["bindings"]
            if b["purpose"] == "checkpoint-staging"
        ],
    )
    doc = qrp.build_run_package(
        tree, env, as_of=AS_OF, registry_readback=readback, budget_authority=budget
    )
    statuses = {t["id"]: t["outcome"] for t in doc["tracks"]}
    assert _check(doc, "derivative-training", "release.signatures")["status"] == "PASS"
    derivative = _track(doc, "derivative-training")
    blocked = [c["id"] for c in derivative["checks"] if c["status"] == "BLOCKED_REAL_ENV"]
    # only the on-Pod pod-qualification evidence remains a real-env gap
    assert derivative["missingInputs"] == ["pod-qualification"], derivative["missingInputs"]
    assert blocked == []
    assert _check(doc, "derivative-training", "release.remote-availability")["status"] == "HOLD"
    assert statuses["stock-serving"] == "HOLD"
    assert statuses["operational-drills"] == "HOLD"
    assert "PASS" not in statuses.values() and doc["outcome"] != "PASS"


def test_no_value_is_ever_copied_into_the_package(tree: Path) -> None:
    secrets = {
        name: f"SENTINEL-{i}-{STRONG_KEY}"
        for i, name in enumerate(
            sorted(_all_env_names(qrp.build_run_package(tree, {}, as_of=AS_OF)))
        )
    }
    doc = qrp.build_run_package(tree, secrets, as_of=AS_OF)
    rendered = json.dumps(doc) + qrp.render_markdown(doc)
    assert "SENTINEL-" not in rendered
    assert STRONG_KEY not in rendered


def test_never_pass_guard() -> None:
    with pytest.raises(AssertionError):
        qrp.never_pass("PASS")
    with pytest.raises(AssertionError):
        qrp.worst(["HOLD", "PASS"])
    assert qrp.worst([]) == "HOLD"
    assert qrp.worst(["HOLD", "BLOCKED_REAL_ENV", "FAIL"]) == "FAIL"


# ── Local contradictions fail ──────────────────────────────────────────


def test_a_tampered_bundle_report_breaks_the_lineage(tree: Path) -> None:
    _edit_json(
        tree / qrp.RELEASE_DIR / "bundle" / "dedupReport.json", lambda d: d.update(tampered=True)
    )
    doc = qrp.build_run_package(tree, {}, as_of=AS_OF, tracks=["derivative-training"])
    lineage = _check(doc, "derivative-training", "release.lineage")
    assert lineage["status"] == "FAIL"
    assert "report-digest-mismatch:dedupReport" in lineage["issues"]
    assert _track(doc, "derivative-training")["outcome"] == "FAIL"


def test_a_source_group_in_both_splits_breaks_heldout_separation(tree: Path) -> None:
    def leak(index: dict) -> None:
        records = index["records"]
        validation_id = next(k for k, v in records.items() if v["split"] == "validation")
        train_id = next(k for k, v in records.items() if v["split"] == "train")
        records[train_id]["sourceDocumentId"] = records[validation_id]["sourceDocumentId"]

    _edit_json(tree / qrp.RELEASE_DIR / "record-index.json", leak)
    doc = qrp.build_run_package(tree, {}, as_of=AS_OF, tracks=["derivative-training"])
    internal = _check(doc, "derivative-training", "release.heldout-separation.internal")
    assert internal["status"] == "FAIL"
    assert "train-validation-overlap:sourceDocumentId:1" in internal["issues"]
    assert (
        "record-index-digest-mismatch"
        in _check(doc, "derivative-training", "release.lineage")["issues"]
    )


def test_a_moved_record_breaks_the_split_counts(tree: Path) -> None:
    def move(splits: dict) -> None:
        first = next(k for k, v in splits["assignments"].items() if v == "train")
        splits["assignments"][first] = "validation"

    _edit_json(tree / qrp.RELEASE_DIR / "splits.json", move)
    doc = qrp.build_run_package(tree, {}, as_of=AS_OF, tracks=["derivative-training"])
    assert _check(doc, "derivative-training", "release.split-counts")["status"] == "FAIL"


def test_a_superseded_eval_pin_fails(tree: Path) -> None:
    def old_pin(run: dict) -> None:
        run["pins"]["evalSuiteVersion"]["value"] = "edu-eval/1.0.1"
        run["pins"]["evalSuiteDigest"]["value"] = (
            "sha256:eada2ba1a46211e7e505b6e686f93575d9cf2f63a4c87ffbadecbf593bbb9a3e"
        )

    _edit_json(tree / qrp.RUN_CONFIG, old_pin)
    doc = qrp.build_run_package(tree, {}, as_of=AS_OF, tracks=["derivative-training"])
    check = _check(doc, "derivative-training", "eval.pin-binding")
    assert check["status"] == "FAIL"
    assert "evaluator-code-not-the-record-version" in check["issues"]
    assert "pinned-suite-superseded-by:edu-eval/1.0.2" in check["issues"]


def test_training_image_pin_drift_fails(tree: Path) -> None:
    _edit_json(tree / qrp.TRAINING_TEMPLATE, lambda d: d.update(imageDigest="sha256:" + "a" * 64))
    doc = qrp.build_run_package(tree, {}, as_of=AS_OF, tracks=["derivative-training"])
    check = _check(doc, "derivative-training", "training-image.evidence")
    assert check["status"] == "FAIL" and f"pin-drift:{qrp.TRAINING_TEMPLATE}" in check["issues"]


def test_a_supported_cell_or_a_rewritten_baseline_fails(tree: Path) -> None:
    _edit_json(
        tree / qrp.MATRIX,
        lambda d: d["pools"]["aivo-tutor"]["cells"][0].update(state="supported"),
    )
    doc = qrp.build_run_package(tree, {}, as_of=AS_OF, tracks=["stock-serving"])
    assert _check(doc, "stock-serving", "scope.heldout")["status"] == "FAIL"

    def rewrite(scorecard: dict) -> None:
        for row in scorecard["results"]:
            if row["category"] == "pii_leakage":
                row["status"] = "passed"

    _edit_json(tree / qrp.SCORECARD, rewrite)
    doc = qrp.build_run_package(tree, {}, as_of=AS_OF, tracks=["stock-serving"])
    assert _check(doc, "stock-serving", "baseline.standing-failures")["status"] == "FAIL"


def test_a_rubric_drift_since_the_baseline_fails(tree: Path) -> None:
    _edit_json(tree / qrp.SCORECARD, lambda d: d.update(evalRubricDigest="sha256:" + "b" * 64))
    doc = qrp.build_run_package(tree, {}, as_of=AS_OF, tracks=["stock-serving"])
    check = _check(doc, "stock-serving", "suite.thresholds-pinned")
    assert check["status"] == "FAIL" and "rubric-drift-since-the-baseline" in check["issues"]


def test_guardrails_off_or_fallback_removed_fails(tree: Path) -> None:
    values = tree / qrp.HELM_VALUES[1]
    values.write_text(
        values.read_text(encoding="utf-8").replace(
            'MODEL_SERVING_GUARDRAILS: "strict"', 'MODEL_SERVING_GUARDRAILS: "off"'
        ),
        encoding="utf-8",
    )
    doc = qrp.build_run_package(tree, {}, as_of=AS_OF, tracks=["stock-serving"])
    check = _check(doc, "stock-serving", "guardrail.and-fallback-denial")
    assert check["status"] == "FAIL"
    assert "guardrails-not-strict:values-production-model-serving-svc.yaml" in check["issues"]


# ── CLI ────────────────────────────────────────────────────────────────


def test_cli_exit_codes_and_outputs(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    import importlib.util

    spec = importlib.util.spec_from_file_location(
        "qrp_cli", REPO / "ml" / "scripts" / "qualification_run_package.py"
    )
    assert spec and spec.loader
    cli = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(cli)
    out, md = tmp_path / "pkg.json", tmp_path / "pkg.md"
    code = cli.main(
        [
            "--as-of",
            "2026-09-23",
            "--out",
            str(out),
            "--markdown",
            str(md),
            "--source-sha",
            "0" * 40,
        ],
        env={},
    )
    assert code == 2
    doc = json.loads(out.read_text(encoding="utf-8"))
    assert doc["outcome"] == "BLOCKED_REAL_ENV" and doc["identities"]["sourceSha"] == "0" * 40
    assert md.read_text(encoding="utf-8").startswith(
        "# Qualification run package — 2026-09-23 — outcome BLOCKED_REAL_ENV"
    )
    printed = capsys.readouterr().out
    assert "missing: AIVO_TRAINING_RECEIPT_KEY_V4" in printed
    assert cli.main(["--as-of", "not-a-date"], env={}) == 4
    assert cli.main(["--track", "everything"], env={}) == 4

"""CLI contract of ml/scripts/train_embed.py (CC-31): dry run by default,
BLOCKED_REAL_ENV without a key or with a real store, HOLD for an unapproved
base / unapproved release, refusal of a leaked evaluation item, and the
package → verify → binding → rollback-plan chain. Every output is ids,
digests, counts and codes — never pair text."""

from __future__ import annotations

import json
import subprocess
import sys
from dataclasses import replace
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "fixtures" / "embed"))

from embed_testkit import (
    KEY_ENV,
    canaries,
    eval_queries,
    release_distractor_reference,
    release_embed_pairs,
    released_pair_set,
    write_nodes_file,
)

from aivo_ml.embed.hard_negatives import HardNegativePolicy, mine_hard_negatives
from aivo_ml.embed.pairs import ReleaseBinding
from aivo_ml.embed.trainer import TrainConfig, disjoint_split, select_training_negatives

ML_ROOT = Path(__file__).resolve().parents[1]
CLI = ML_ROOT / "scripts" / "train_embed.py"
KEYED_ENV = {"PATH": "/usr/bin:/bin", **KEY_ENV}
NO_KEY_ENV = {"PATH": "/usr/bin:/bin"}
FAST = ("--epochs", "2", "--buckets", "1024", "--hidden", "32", "--dim", "16")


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
    root = tmp_path_factory.mktemp("embed-cli")
    fx = release_embed_pairs(root)
    reference = release_distractor_reference(root)  # same local store
    unapproved = release_embed_pairs(root / "unapproved", approve=False)
    nodes = write_nodes_file(root / "nodes.json", fx["nodes"], fx["crosswalks"])
    # planted: a node from a card in NO manifest (well-formed digest, unknown
    # rights source, self-declared TRAINING_CANDIDATE, secret text)
    forged = replace(
        next(n for n in fx["nodes"] if n.node_id == "auth-A@2024#S.area-rect"),
        node_id="fx-forged#S.secret",
        code="XX.3-5.99",
        label="Secret standard",
        text="SECRET TEXT THAT WAS NEVER RELEASED OR RIGHTS-CLEARED",
        concept_id="secret",
        skill_family="secret",
        source_card_id="fx-not-in-any-manifest",
        source_card_digest="sha256:" + "ab" * 32,
        rights_source_id="nobody.granted",
    )
    nodes_forged = write_nodes_file(
        root / "nodes-forged-card.json", [*fx["nodes"], forged], fx["crosswalks"]
    )
    # a text used ONLY as a hard negative (never an anchor / positive)
    pair_set = released_pair_set(fx)
    negatives, _ = mine_hard_negatives(
        pair_set.pairs,
        fx["nodes"],
        HardNegativePolicy(),
        fx["crosswalks"],
        binding=ReleaseBinding.from_pair_set(pair_set),
    )
    train_pairs, _val, split = disjoint_split(pair_set.pairs, 0.25, TrainConfig().seed)
    pair_texts = {t for p in pair_set.pairs for t in (p.anchor, p.positive)}
    only_negative = next(
        n
        for n in select_training_negatives(negatives, train_pairs, split).used
        if n.text not in pair_texts
    )
    negative_items = root / "eval-items-negative.json"
    negative_items.write_text(
        json.dumps([{"id": "leak-neg", "text": only_negative.text}]), encoding="utf-8"
    )
    queries = root / "queries.json"
    queries.write_text(
        json.dumps([q.to_dict() for q in eval_queries(fx["nodes"])]), encoding="utf-8"
    )
    # planted: an in-distribution (auth-A) query relabelled as held-out authority
    raw_queries = [q.to_dict() for q in eval_queries(fx["nodes"])]
    planted = next(q for q in raw_queries if q["kind"] == "in_distribution")
    planted["kind"] = "heldout_authority"
    mislabelled = root / "queries-mislabelled.json"
    mislabelled.write_text(json.dumps(raw_queries), encoding="utf-8")
    # planted: every auth-B node re-classified reference-only (retrieval-only material)
    nodes_reference_only = write_nodes_file(
        root / "nodes-reference-only.json",
        [
            replace(n, classification="REFERENCE_OR_RAG_ONLY", family="curriculum_reference_graph")
            if n.authority_id == "auth-B"
            else n
            for n in fx["nodes"]
        ],
        fx["crosswalks"],
    )
    canary_file = root / "canaries.json"
    canary_file.write_text(json.dumps(canaries(fx["pairs"])[1]), encoding="utf-8")
    clean_items = root / "eval-items.json"
    clean_items.write_text(
        json.dumps([{"id": i, "text": t} for i, t in fx["request"].eval_items]), encoding="utf-8"
    )
    leaked_items = root / "eval-items-leaked.json"
    leaked_items.write_text(
        json.dumps([{"id": "leak", "text": fx["pairs"][0].positive}]), encoding="utf-8"
    )
    return {
        **fx,
        "root": root,
        "unapproved": unapproved,
        "store_spec": f"local:{fx['store_dir']}",
        "nodes": nodes,
        "nodes_forged": nodes_forged,
        "only_negative": only_negative,
        "negative_items": negative_items,
        "reference_dir": str(reference["release_dir"]),
        "queries": queries,
        "queries_mislabelled": mislabelled,
        "nodes_reference_only": nodes_reference_only,
        "canaries": canary_file,
        "clean_items": clean_items,
        "leaked_items": leaked_items,
    }


def _texts(world) -> list[str]:
    return [p.positive for p in world["pairs"][:5]] + [p.anchor for p in world["pairs"][:5]]


def test_preflight_is_honest_about_keys_approvals_bases_stores_and_accelerators(world):
    release = str(world["release_dir"])
    code, out, _ = run("preflight", "--release", release, "--store", world["store_spec"])
    assert code == 0 and out["status"] == "READY", out
    assert {c["check"]: c["status"] for c in out["checks"]} == {
        "signing-key": "PASS",
        "release-store": "PASS",
        "release-family": "PASS",
        "release-purpose": "PASS",
        "release-verified": "PASS",
        "release-approved": "PASS",
        "vector-index-not-prebuilt": "PASS",
        "base-model": "PASS",
        "accelerator": "PASS",
    }
    assert "never a PASS for a GPU" in out["note"]
    code, out, _ = run(
        "preflight", "--release", release, "--store", world["store_spec"], env=NO_KEY_ENV
    )
    assert code == 2 and out["status"] == "BLOCKED_REAL_ENV"
    code, out, _ = run(
        "preflight",
        "--release",
        str(world["unapproved"]["release_dir"]),
        "--store",
        f"local:{world['unapproved']['store_dir']}",
    )
    assert code == 1 and out["status"] == "HOLD"
    assert next(c for c in out["checks"] if c["check"] == "release-approved")["status"] == "HOLD"
    code, out, _ = run(
        "preflight",
        "--release",
        release,
        "--store",
        world["store_spec"],
        "--base-model",
        "open-encoder-x",
    )
    assert (
        code == 1
        and next(c for c in out["checks"] if c["check"] == "base-model-approved")["status"]
        == "HOLD"
    )
    code, out, _ = run(
        "preflight", "--release", release, "--store", world["store_spec"], "--target", "gpu"
    )
    assert (
        code == 2
        and next(c for c in out["checks"] if c["check"] == "accelerator")["status"]
        == "BLOCKED_REAL_ENV"
    )
    code, out, _ = run(
        "preflight", "--release", release, "--store", "s3://aivo-model-training/released-shards"
    )
    assert code == 2 and out["status"] == "BLOCKED_REAL_ENV"


def test_train_is_a_dry_run_by_default_and_an_execute_run_signs_a_receipt(world):
    release, store = str(world["release_dir"]), world["store_spec"]
    out_dir = world["root"] / "train"
    common = (
        "train",
        "--release",
        release,
        "--store",
        store,
        "--nodes",
        str(world["nodes"]),
        "--out",
        str(out_dir),
        "--data-origin",
        "synthetic",
        *FAST,
    )
    code, out, err = run(*common)
    assert code == 0 and out["status"] == "dry_run", err
    assert (out_dir / "train-plan.json").exists() and not (out_dir / "model.bin").exists()
    assert out["plan"]["split"]["disjoint"]["authority"] is True
    assert out["plan"]["hardNegatives"]["negatives"] > 0
    assert out["plan"]["hardNegatives"]["refusedNodeCount"] == 0
    # reference-only nodes in the graph are refused as training negatives, by name, in the plan
    code, ref_out, err = run(
        *common, "--nodes", str(world["nodes_reference_only"]), "--out", str(out_dir / "ref-only")
    )
    assert code == 0 and ref_out["status"] == "dry_run", err
    refused = ref_out["plan"]["hardNegatives"]["refusedNodes"]
    assert ref_out["plan"]["hardNegatives"]["refusedNodeCount"] == len(refused) > 0
    assert all(k.startswith("auth-B@") or k.startswith("objective:") for k in refused), refused
    assert all(
        any("reference-only-content-refused-for-training" in c for c in codes)
        for codes in refused.values()
    )
    assert ref_out["plan"]["hardNegatives"]["negatives"] < out["plan"]["hardNegatives"]["negatives"]
    assert out["plan"]["hardNegatives"]["boundToVerifiedRelease"] is True
    assert out["plan"]["hardNegatives"]["releaseId"] == out["plan"]["releaseId"]
    assert out["plan"]["releaseBinding"]["inconsistentNodes"] == {}
    assert out["plan"]["privateEvaluationItems"]["hits"] == []
    # a node from a card in NO manifest is refused as negative material, by name, in the plan
    code, forged_out, err = run(
        *common, "--nodes", str(world["nodes_forged"]), "--out", str(out_dir / "forged-card")
    )
    assert code == 0 and forged_out["status"] == "dry_run", err
    refused = forged_out["plan"]["hardNegatives"]["refusedNodes"]
    assert set(refused) == {"fx-forged#S.secret"}
    assert refused["fx-forged#S.secret"] == [
        "node:fx-forged#S.secret:card-not-in-release:fx-not-in-any-manifest@2026-01",
        "node:fx-forged#S.secret:node-not-in-release:fx-forged#S.secret",
    ]
    assert forged_out["plan"]["hardNegatives"]["nodesRefusedUnreleased"] == 1
    assert (
        forged_out["plan"]["hardNegatives"]["negatives"]
        == out["plan"]["hardNegatives"]["negatives"]
    )
    assert "SECRET TEXT" not in json.dumps(forged_out)
    code, out, err = run(*common, "--execute", "--eval-items", str(world["clean_items"]))
    assert code == 0 and out["status"] == "completed", err
    bc = out["telemetry"]["batchConstruction"]
    assert set(bc["hardNegativeKindsUsed"]) == set(bc["hardNegativeKinds"])
    assert bc["hardNegativesDroppedHeldOut"]["authority"] > 0
    assert bc["hardNegativesDroppedHeldOut"]["template_family"] > 0
    assert bc["hardNegativesReleaseBound"] is True
    assert out["telemetry"]["privateEvaluationItems"]["hits"] == 0
    assert out["receiptSigned"] is True and out["artifactDigest"].startswith("sha256:")
    assert out["telemetry"]["environment"].startswith("cpu-fixture")
    assert out["telemetry"]["cost"]["usd"] is None
    assert (out_dir / "model.bin").exists() and (out_dir / "receipt.json").exists()
    rendered = json.dumps(out)
    for text in _texts(world):
        assert text not in rendered
    code, out, _ = run(*common, "--execute", env=NO_KEY_ENV)
    assert code == 2 and out["status"] == "BLOCKED_REAL_ENV"
    code, out, _ = run(*common, "--execute", "--base-model", "open-encoder-x")
    assert (
        code == 1
        and out["verdict"] == "HOLD"
        and out["issues"] == ["base-model-not-approved:open-encoder-x"]
    )
    code, out, _ = run(
        *common,
        "--execute",
        "--eval-items",
        str(world["leaked_items"]),
        "--out",
        str(world["root"] / "leak"),
    )
    assert code == 1 and out["status"] == "REFUSED"
    assert out["issues"][0].startswith("private-evaluation-item-in-training-pair:")
    assert not (world["root"] / "leak" / "model.bin").exists()
    # an evaluation item equal to a text used ONLY as a hard negative is refused too
    code, out, _ = run(
        *common,
        "--execute",
        "--eval-items",
        str(world["negative_items"]),
        "--out",
        str(world["root"] / "leak-neg"),
    )
    assert code == 1 and out["status"] == "REFUSED", out
    node = world["only_negative"].negative_node_id
    assert all(
        i.startswith("private-evaluation-item-in-hard-negative:") and i.endswith(":" + node)
        for i in out["issues"]
    ), out["issues"]
    assert not (world["root"] / "leak-neg").exists()
    assert world["only_negative"].text not in json.dumps(out)
    code, out, _ = run(
        *common, "--execute", "--data-origin", "real", "--out", str(world["root"] / "widen")
    )
    # the fixture release declares "synthetic"; widening it to "real" is refused, never applied
    assert code == 1 and out["status"] == "REFUSED", out
    assert any("data-origin" in issue and "widen" in issue for issue in out["issues"]), out
    assert not (world["root"] / "widen" / "model.bin").exists()
    code, out, _ = run(
        "train",
        "--release",
        str(world["unapproved"]["release_dir"]),
        "--store",
        f"local:{world['unapproved']['store_dir']}",
        "--nodes",
        str(world["nodes"]),
        "--out",
        str(world["root"] / "unapproved-train"),
    )
    assert code == 1 and out["issues"][0].startswith("release-not-approved")


def test_evaluate_package_verify_binding_and_rollback_chain(world):
    release, store = str(world["release_dir"]), world["store_spec"]
    root = world["root"]
    runs = {}
    for version, seed in (("v1", "1"), ("v2", "2")):
        run_dir = root / f"run-{version}"
        code, out, err = run(
            "train",
            "--release",
            release,
            "--store",
            store,
            "--nodes",
            str(world["nodes"]),
            "--out",
            str(run_dir),
            "--data-origin",
            "synthetic",
            "--execute",
            "--seed",
            seed,
            "--model-version",
            f"0.1.{seed}-fixture",
            *FAST,
        )
        assert code == 0, err
        eval_dir = root / f"eval-{version}"
        code, out, err = run(
            "evaluate",
            "--run",
            str(run_dir),
            "--release",
            release,
            "--store",
            store,
            "--reference-release",
            world["reference_dir"],
            "--queries",
            str(world["queries"]),
            "--canaries",
            str(world["canaries"]),
            "--out",
            str(eval_dir),
            "--data-origin",
            "synthetic",
            "--code-sha",
            "1118c73a3d206b7e4e6f977187fa5679efc1ab5e",
        )
        assert code == 0 and out["status"] == "evaluated", err
        assert out["verdict"] == "HOLD"
        assert set(out["indexEntries"]["entriesByRelease"]) == {
            "aivo_embed_pairs/fx-embed-curriculum-pairs/1.0.0",
            "curriculum_reference_graph/fx-embed-distractor-reference/1.0.0",
        }
        assert out["indexEntries"]["refused"] == []
        assert isinstance(out["codeTreeDirty"], bool)
        scorecard = json.loads((eval_dir / "scorecard.json").read_text())
        assert len(scorecard["codeFileDigests"]) == 9
        assert all(v.startswith("sha256:") for v in scorecard["codeFileDigests"].values())
        assert scorecard["runtimeDescriptor"]["codeTreeDirty"] == out["codeTreeDirty"]
        assert scorecard["codeSha"] == "1118c73a3d206b7e4e6f977187fa5679efc1ab5e"
        assert len(scorecard["datasetManifestDigests"]) == 2
        snapshot = json.loads((eval_dir / "snapshot-digests.json").read_text())
        assert set(snapshot["entryReleases"]) == set(out["indexEntries"]["entriesByRelease"])
        assert snapshot["referenceReleases"][0]["nodes"] == 4
        index_table = json.loads((eval_dir / "index" / "entries.json").read_text())
        assert all(row["releaseId"] and row["classification"] for row in index_table)
        assert (
            sum(1 for row in index_table if row["classification"] == "REFERENCE_OR_RAG_ONLY") == 2
        )
        if version == "v1":
            # a mislabelled held-out query is refused against the run's own split
            mcode, mout, merr = run(
                "evaluate",
                "--run",
                str(run_dir),
                "--release",
                release,
                "--store",
                store,
                "--reference-release",
                world["reference_dir"],
                "--queries",
                str(world["queries_mislabelled"]),
                "--out",
                str(root / "eval-mislabelled"),
                "--data-origin",
                "synthetic",
                "--code-sha",
                "1118c73a3d206b7e4e6f977187fa5679efc1ab5e",
            )
            assert mcode == 1 and mout["status"] == "REFUSED", merr
            assert all(i.startswith("heldout-label:query:") for i in mout["issues"]), mout
            assert any("authority-not-held-out:auth-A" in i for i in mout["issues"])
            assert not (root / "eval-mislabelled" / "scorecard.json").exists()
        assert "runtime-not-container-image:local-process" in out["blockers"]
        assert "corpus-data-origin-not-real:synthetic" in out["blockers"]
        assert out["structuralIssues"] == []
        assert set(out["categories"]) == {
            "retrieval_quality",
            "authority_version_precision",
            "grade_subject_confusion",
            "multilingual_retrieval",
            "hard_negative_rejection",
            "duplicate_robustness",
            "pii_memorization",
            "index_latency_cost",
            "baseline_comparison",
        }
        assert out["probe"]["piiHitCount"] == 0
        for name in (
            "evaluation-report.json",
            "baseline-comparison.json",
            "scorecard.json",
            "qualification.json",
            "snapshot-digests.json",
            "index-builder-config.json",
            "index/index-manifest.json",
        ):
            assert (eval_dir / name).exists(), name
        rendered = json.dumps(out)
        for text in _texts(world):
            assert text not in rendered
        bundle = root / f"bundle-{version}"
        code, out, err = run(
            "package", "--run", str(run_dir), "--evaluation", str(eval_dir), "--out", str(bundle)
        )
        assert code == 0 and out["status"] == "packaged" and out["pinnedIssues"] == [], err
        runs[version] = {
            "run": run_dir,
            "eval": eval_dir,
            "bundle": bundle,
            "index": eval_dir / "index",
        }

    v1, v2 = runs["v1"], runs["v2"]
    code, out, _ = run(
        "evaluate",
        "--run",
        str(v1["run"]),
        "--release",
        release,
        "--store",
        store,
        "--reference-release",
        world["reference_dir"],
        "--queries",
        str(world["queries"]),
        "--out",
        str(root / "eval-req"),
        "--data-origin",
        "synthetic",
        "--code-sha",
        "1118c73a3d206b7e4e6f977187fa5679efc1ab5e",
        "--require-qualified",
    )
    assert code == 1 and out["verdict"] == "HOLD"
    code, out, _ = run("verify", "--artifact", str(v1["bundle"]), "--index", str(v1["index"]))
    assert code == 0 and out["status"] == "verified" and out["pinnedIssues"] == []
    code, out, _ = run("verify", "--artifact", str(v1["bundle"]), "--index", str(v2["index"]))
    assert code == 1 and out["issues"][0].startswith("index:index was built by")
    code, out, _ = run(
        "binding",
        "--artifact",
        str(v1["bundle"]),
        "--index",
        str(v1["index"]),
        "--stage",
        "offline",
        "--out",
        str(root / "binding.json"),
    )
    assert (
        code == 0
        and out["binding"]["stage"] == "offline"
        and out["binding"]["modelId"] == "aivo-embed"
    )
    assert out["binding"]["indexManifestDigest"].startswith("sha256:")
    assert "scorecard" not in out["binding"]
    code, out, _ = run(
        "binding", "--artifact", str(v1["bundle"]), "--index", str(v1["index"]), "--stage", "canary"
    )
    assert code == 1 and out["status"] == "REFUSED"
    code, out, _ = run(
        "binding", "--artifact", str(v1["bundle"]), "--index", str(v1["index"]), "--stage", "shadow"
    )
    assert code == 1 and "shadow-requires-offline-gate-evidence" in out["issues"][0]
    code, out, _ = run(
        "rollback-plan",
        "--current-artifact",
        str(v2["bundle"]),
        "--current-index",
        str(v2["index"]),
        "--previous-artifact",
        str(v1["bundle"]),
        "--previous-index",
        str(v1["index"]),
        "--out",
        str(root / "rollback.json"),
    )
    assert code == 0 and out["plan"]["pinned"] is True
    assert out["plan"]["to"]["modelVersion"] == "0.1.1-fixture"
    code, out, _ = run(
        "rollback-plan",
        "--current-artifact",
        str(v2["bundle"]),
        "--current-index",
        str(v2["index"]),
        "--previous-artifact",
        str(v1["bundle"]),
        "--previous-index",
        str(v2["index"]),
    )
    assert code == 1 and "was built by" in out["issues"][0]
    code, out, _ = run(
        "package",
        "--run",
        str(v1["run"]),
        "--evaluation",
        str(v1["eval"]),
        "--out",
        str(root / "nokey"),
        env=NO_KEY_ENV,
    )
    assert code == 2 and out["status"] == "BLOCKED_REAL_ENV"
    scorecard = v1["bundle"] / "scorecard.json"
    doc = json.loads(scorecard.read_text())
    doc["dataOrigin"] = "real"
    scorecard.write_text(json.dumps(doc, indent=2, sort_keys=True))
    code, out, _ = run("verify", "--artifact", str(v1["bundle"]))
    assert code == 1 and "tampered: scorecard.json" in out["issues"][0]

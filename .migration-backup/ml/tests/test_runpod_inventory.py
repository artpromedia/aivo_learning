"""Executable-target inventory (C01): every unresolved field on an
executable path is classified with a consumer, environment, producer,
current evidence and required action; secret references, fixtures and
retired examples are never placeholders; output is deterministic and
repository-relative."""

from __future__ import annotations

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
for extra in (REPO_ROOT / "infra" / "runpod", REPO_ROOT / "infra" / "runpod" / "scripts"):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

import release_target as release_target_cli  # noqa: E402
from aivo_runpod.config import PLACEHOLDER_DIGEST  # noqa: E402
from aivo_runpod.inventory import (  # noqa: E402
    CLASSES,
    ENVIRONMENTS,
    INVENTORY_KIND,
    UNRESOLVED_CLASSES,
    build_inventory,
    check_inventory,
    scan_fleet,
    scan_k8s_manifests,
    scan_runpod_templates,
)


def _by(rows, **match):
    return [
        r
        for r in rows
        if all(
            str(r.get(k)) == str(v) if not callable(v) else v(r.get(k)) for k, v in match.items()
        )
    ]


def test_inventory_is_deterministic_and_repository_relative():
    first = build_inventory(REPO_ROOT, source_sha="a" * 40)
    second = build_inventory(REPO_ROOT, source_sha="a" * 40)
    assert first["kind"] == INVENTORY_KIND and first["entries"] == second["entries"]
    assert first["contentDigest"] == second["contentDigest"]
    assert first["classes"] == list(CLASSES)
    for row in first["entries"]:
        assert not row["path"].startswith("/") and "\\" not in row["path"]
        assert row["class"] in CLASSES and row["environment"] in ENVIRONMENTS
        assert row["consumer"]
    paths = [(r["path"], r["locator"], r["field"]) for r in first["entries"]]
    assert paths == sorted(paths)
    assert first["summary"]["entries"] == len(first["entries"])


def test_every_unresolved_executable_field_has_an_owner():
    doc = build_inventory(REPO_ROOT)
    assert doc["issues"] == [], doc["issues"]
    unresolved = [r for r in doc["entries"] if r["class"] in UNRESOLVED_CLASSES]
    assert unresolved, "the inventory must report the repo's honest HOLD state, not greenness"
    for row in unresolved:
        assert row["producer"] and row["requiredAction"], row
    assert doc["summary"]["unresolvedExecutable"] == len(unresolved)


def test_classification_of_known_repository_entries():
    rows = build_inventory(REPO_ROOT)["entries"]
    # legacy fleet: <set-me:…> examples are NOT placeholders; fromEnv is a secret reference
    fleet = _by(rows, path="infra/runpod/fleet.json")
    set_me = [r for r in fleet if (r.get("value") or "").startswith("<set-me:")]
    assert set_me and all(r["class"] == "example-only-template" for r in set_me)
    assert all("retired" in r["tags"] for r in set_me)
    from_env = [r for r in fleet if (r.get("value") or "").startswith('{"fromEnv"')]
    assert from_env and all(r["class"] == "supported-secret-reference" for r in from_env)
    serverless = [r for r in fleet if r["locator"].startswith("$.serverless[")]
    images = [r for r in serverless if r["field"] == "template.imageName"]
    assert images and all(r["class"] == "example-only-template" for r in images)
    assert all("mutable-tag" in r["tags"] and "retired" in r["tags"] for r in images)
    assert all(
        r["class"] == "supported-secret-reference"
        for r in serverless
        if r["field"].startswith("env.")
    )
    # templates: RUNPOD_SECRET references are supported; null storage ids are placeholders with an owner
    templates = _by(
        rows, environment="runpod", path=lambda p: p.startswith("infra/runpod/deployments/")
    )
    refs = [r for r in templates if r["field"] == "secretRefs.secretName"]
    assert refs and all(
        r["class"] == "supported-secret-reference" and "known" in r["tags"] for r in refs
    )
    storage = [
        r
        for r in templates
        if r["field"].startswith("storageBindings.") and "benchmarks" not in r["path"]
    ]
    assert storage and any(
        r["class"] == "placeholder" and "storage-binding-resource-not-pinned" in r["requiredAction"]
        for r in storage
    )
    assert all(
        r["class"] == "resolved"
        for r in templates
        if r["field"] == "imageDigest" and "benchmarks" not in r["path"]
    )
    bench = [
        r for r in templates if "benchmarks" in r["path"] and r["field"] == "modelSnapshotDigest"
    ]
    assert bench and all(r["class"] == "fixture" for r in bench)
    # k8s: the F02 HOLD markers are hold-markers; the runner image is a placeholder
    k8s = _by(rows, environment="k8s")
    dep_ids = [r for r in k8s if r["field"].endswith(":data.deploymentId")]
    assert dep_ids and all(
        r["class"] == "hold-marker" and "readback" in r["producer"] for r in dep_ids
    )
    zero = [r for r in k8s if (r.get("value") or "").endswith("@" + PLACEHOLDER_DIGEST)]
    assert zero and all(r["class"] == "hold-marker" for r in zero)
    runner = [
        r
        for r in k8s
        if r["path"] == "infra/k8s/training-campaign-job.yaml"
        and "REPLACE_WITH" in (r.get("value") or "")
    ]
    assert (
        runner and runner[0]["class"] == "placeholder" and "supply-chain" in runner[0]["producer"]
    )
    assert any(
        r["class"] == "supported-secret-reference" and "secretKeyRef" in r["field"] for r in k8s
    )
    url = [r for r in k8s if r["field"].endswith("env.value(url)")]
    assert url and any("scope:staging" in r["tags"] for r in url)
    # dockerfiles / adapter runs / truth
    inference_arg = _by(rows, path="docker/Dockerfile.ali-inference")
    assert (
        inference_arg
        and inference_arg[0]["class"] == "hold-marker"
        and "supply-chain-record.json" in inference_arg[0]["currentEvidence"]
    )
    training_arg = _by(rows, path="docker/Dockerfile.ali-training")
    assert training_arg and training_arg[0]["class"] == "resolved"
    drafts = [r for r in rows if r["path"].endswith(".release-authority.DRAFT.json")]
    assert drafts and all(
        r["class"] == "hold-marker" and "signed release authority" in r["producer"] for r in drafts
    )
    truth = _by(rows, path="docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json")
    assert truth and all(r["class"] == "resolved" for r in truth)


def test_scanners_never_emit_secret_values_or_absolute_paths(tmp_path):
    for scanner in (scan_runpod_templates, scan_fleet, scan_k8s_manifests):
        for entry in scanner(REPO_ROOT):
            text = json.dumps(entry.to_dict())
            assert "rpa_" not in text and "hf_" + "a" * 16 not in text
            assert not entry.path.startswith("/")
    # a planted template carrying a credential VALUE is a defect the check refuses
    root = tmp_path / "repo"
    (root / "infra" / "runpod" / "deployments").mkdir(parents=True)
    (root / "infra" / "k8s" / "model-serving").mkdir(parents=True)
    (root / "infra" / "runpod" / "deployments" / "bad.json").write_text(
        json.dumps(
            {
                "workload": "inference",
                "imageDigest": None,
                "env": {"X": "rpa_ABCDEFGHIJKLMNOPQRSTUVWXYZ"},
            }
        )
    )
    doc = build_inventory(root)
    assert any(
        i.startswith("secret-value-in-executable-target:infra/runpod/deployments/bad.json")
        for i in doc["issues"]
    )


def test_check_inventory_refuses_unowned_unresolved_fields_and_machine_paths():
    base = {
        "path": "infra/x.json",
        "locator": "$.a",
        "field": "a",
        "environment": "runpod",
        "consumer": "c",
    }
    clean = {
        "entries": [
            {**base, "class": "placeholder", "producer": "p", "requiredAction": "do x"},
            {**base, "class": "resolved"},
        ]
    }
    assert check_inventory(clean) == []
    unowned = {
        "entries": [{**base, "class": "hold-marker", "producer": None, "requiredAction": None}]
    }
    assert check_inventory(unowned) == ["unclassified-unresolved:infra/x.json:$.a"]
    absolute = {"entries": [{**base, "class": "resolved", "path": "/home/user/repo/infra/x.json"}]}
    assert check_inventory(absolute) == [
        "absolute-path-in-inventory:/home/user/repo/infra/x.json:$.a:path"
    ]
    bad_class = {"entries": [{**base, "class": "made-up"}]}
    assert check_inventory(bad_class) == ["unknown-class:infra/x.json:$.a:made-up"]


def test_cli_inventory_check_and_write(tmp_path, capsys):
    out = tmp_path / "inventory.json"
    assert (
        release_target_cli.main(["inventory", "--check", "--write", str(out), "--summary-only"])
        == 0
    )
    printed = json.loads(capsys.readouterr().out)
    assert printed["kind"] == INVENTORY_KIND and printed["issues"] == []
    written = json.loads(out.read_text())
    assert (
        written["contentDigest"] == printed["contentDigest"]
        and len(written["entries"]) == written["summary"]["entries"]
    )
    assert not any(r["path"].startswith("/") for r in written["entries"])

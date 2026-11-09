"""Volume artifacts: committed facts in, HOLD plan out, nothing authorized."""

import importlib.util
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "infra/runpod"))


def _load(name: str):
    path = ROOT / "infra/runpod/scripts" / f"{name}.py"
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


artifacts = _load("serverless_volume_artifacts")
publish = _load("serverless_artifacts_publish")

RECORD_DIGEST = json.loads((ROOT / "infra/k8s/model-serving/supply-chain-record.json").read_text())[
    "image"
]["imageDigest"]
SOURCE = "172dd080df0b52c491a070c6fa8827ffa1c2fcbe"
SHADOW = {
    "aivo-tutor": "dep_tutor_shadow_snap-96d162d6e5fee7b0",
    "aivo-reasoner": "dep_reasoner_shadow_snap-9f501f45adbd4c67",
}


@pytest.mark.parametrize("model", sorted(SHADOW))
def test_build_is_committed_facts_plus_shadow_id_and_planner_holds(tmp_path, capsys, model):
    code = artifacts.main(
        [
            "--model",
            model,
            "--deployment-id",
            SHADOW[model],
            "--image-digest",
            RECORD_DIGEST,
            "--source-sha",
            SOURCE,
            "--out",
            str(tmp_path),
        ]
    )
    assert code == 0
    result = json.loads(capsys.readouterr().out)
    assert result["status"] == "ARTIFACTS_BUILT_NOT_PUBLISHED"
    assert result["servingAuthorized"] is False
    short = model.removeprefix("aivo-")
    target = json.loads((tmp_path / short / "release-target.json").read_text())
    snapshot = json.loads((tmp_path / short / "snapshot.approved.json").read_text())
    approval = json.loads(
        (
            ROOT
            / "ml/approvals"
            / {"tutor": "qwen3.5-35b-a3b-fp8", "reasoner": "qwen3.8-27b"}[short]
            / "00-snapshot.json"
        ).read_text()
    )
    assert snapshot == approval
    assert target["stage"] == "shadow"
    assert target["modelId"] == model
    assert target["digests"]["weights"] == approval["weightsDigest"]
    assert target["digests"]["manifest"] == approval["fileManifestDigest"]
    assert (
        target["snapshotPath"]
        == f"snapshots/{approval['candidateId']}/{approval['immutableRevision']}"
    )
    assert target["image"]["digest"] == RECORD_DIGEST
    [binding] = target["storageBindings"]
    assert (binding["resourceId"], binding["mountPath"], binding["accessMode"]) == (
        "zwm555gmyp",
        "/runpod-volume",
        "ro",
    )
    assert target["bounds"]["AIVO_POOL"] == target["pool"]
    assert "AIVO_RUNTIME_EGRESS_DISABLED" in target["bounds"]
    assert result["workerCommand"][-2:] == ["--serverless-health-port", "9091"]
    assert f"/runpod-volume/{target['snapshotPath']}" in result["workerCommand"]
    assert "secret" not in json.dumps(target).lower()


@pytest.mark.parametrize(
    "args,issue",
    [
        (["--deployment-id", "dep_tutor_offline_snap-96d162d6e5fee7b0"], "shadow-rung"),
        (["--deployment-id", "dep_tutor_shadow_snap-0000000000000000"], "shadow-rung"),
        (["--deployment-id", "dep_reasoner_shadow_snap-9f501f45adbd4c67"], "shadow-rung"),
        (["--image-digest", "sha256:" + "a" * 64], "supply-chain-record"),
        (["--image-digest", "ghcr.io/x:latest"], "image-digest-invalid"),
        (["--source-sha", "main"], "source-sha-invalid"),
        (["--gpu-profile", "l40s-48gb"], "gpu-profile-not-admitted"),
    ],
)
def test_build_refuses_without_writing(tmp_path, capsys, args, issue):
    base = {
        "--model": "aivo-tutor",
        "--deployment-id": SHADOW["aivo-tutor"],
        "--image-digest": RECORD_DIGEST,
        "--source-sha": SOURCE,
    }
    for i in range(0, len(args), 2):
        base[args[i]] = args[i + 1]
    argv = [item for pair in base.items() for item in pair] + ["--out", str(tmp_path)]
    assert artifacts.main(argv) == 2
    assert issue in json.loads(capsys.readouterr().out)["issues"][0]
    assert not list(tmp_path.iterdir())


@pytest.mark.parametrize("model", sorted(SHADOW))
def test_build_declares_the_chosen_admitted_gpu_profile(tmp_path, capsys, model):
    argv = [
        "--model", model, "--deployment-id", SHADOW[model], "--image-digest", RECORD_DIGEST,
        "--source-sha", SOURCE, "--out", str(tmp_path), "--gpu-profile", "a100-sxm-80gb",
    ]  # fmt: skip
    assert artifacts.main(argv) == 0
    capsys.readouterr()
    short = model.removeprefix("aivo-")
    target = json.loads((tmp_path / short / "release-target.json").read_text())
    assert target["gpu"] == {"profile": "a100-sxm-80gb", "dataCenterId": "US-KS-2"}


class FakeS3:
    def __init__(self, objects=None):
        self.objects = dict(objects or {})
        self.puts = []

    def get_object(self, Bucket, Key):
        if Key not in self.objects:
            from botocore.exceptions import ClientError

            raise ClientError({"Error": {"Code": "NoSuchKey"}}, "GetObject")
        import io

        return {"Body": io.BytesIO(self.objects[Key])}

    def put_object(self, Bucket, Key, Body, ContentType):
        self.puts.append(Key)
        self.objects[Key] = Body


def _built(tmp_path):
    for model, deployment_id in SHADOW.items():
        artifacts.main(
            [
                "--model",
                model,
                "--deployment-id",
                deployment_id,
                "--image-digest",
                RECORD_DIGEST,
                "--source-sha",
                SOURCE,
                "--out",
                str(tmp_path),
            ]
        )
    return tmp_path


def test_publish_creates_then_is_idempotent_then_refuses_silent_replace(tmp_path, monkeypatch):
    pytest.importorskip("botocore")
    built = _built(tmp_path / "built")
    fake = FakeS3()
    monkeypatch.setattr(publish, "client", lambda host: fake)
    monkeypatch.setenv("AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY", "k")
    monkeypatch.setenv("AIVO_TRAINING_OBJECT_STORE_SECRET_KEY", "s")
    argv = [
        "--built",
        str(built),
        "--bucket",
        "zwm555gmyp",
        "--endpoint-host",
        "s3api-us-ks-2.runpod.io",
    ]
    assert publish.main(argv) == 0
    assert sorted(fake.puts) == sorted(
        f"aivo-serverless/{m}/{f}" for m in ("tutor", "reasoner") for f in publish.FILES
    )
    fake.puts.clear()
    assert publish.main(argv) == 0
    assert fake.puts == []
    fake.objects["aivo-serverless/tutor/release-target.json"] = b"{}"
    assert publish.main(argv) == 2
    assert fake.puts == []
    assert publish.main([*argv, "--replace"]) == 0
    assert fake.puts == ["aivo-serverless/tutor/release-target.json"]


def test_publish_refuses_non_shadow_or_foreign_dirs_and_missing_credentials(
    tmp_path, monkeypatch, capsys
):
    built = _built(tmp_path / "built")
    for name in ("AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY", "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY"):
        monkeypatch.delenv(name, raising=False)
    argv = [
        "--built",
        str(built),
        "--bucket",
        "zwm555gmyp",
        "--endpoint-host",
        "s3api-us-ks-2.runpod.io",
    ]
    capsys.readouterr()
    assert publish.main(argv) == 2
    assert "credentials" in json.loads(capsys.readouterr().out)["issue"]
    fake = FakeS3()
    monkeypatch.setattr(publish, "client", lambda host: fake)
    target = built / "tutor" / "release-target.json"
    doc = json.loads(target.read_text())
    doc["stage"] = "canary"
    target.write_text(json.dumps(doc))
    assert publish.main(argv) == 2
    assert fake.puts == []
    (built / "other").mkdir()
    (built / "other" / "release-target.json").write_text("{}")
    assert publish.main(argv) == 2
    assert fake.puts == []


def test_workflow_wires_builder_before_publisher_and_main_only():
    workflow = (ROOT / ".github/workflows/model-serverless-artifacts-publish.yml").read_text()
    assert "refs/heads/main" in workflow
    assert workflow.index("serverless_volume_artifacts.py") < workflow.index(
        "serverless_artifacts_publish.py"
    )
    assert (
        "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY: ${{ secrets.AIVO_TRAINING_OBJECT_STORE_SECRET_KEY }}"
        in workflow
    )
    assert "if: inputs.publish" in workflow

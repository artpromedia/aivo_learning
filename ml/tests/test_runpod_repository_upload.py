"""Operator archive transfers are resumable and never trust metadata alone."""

from __future__ import annotations

import hashlib
import io
import json
import random
import sys
import tarfile
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "infra/runpod/scripts"))

import upload_repository as uploader  # noqa: E402


class ProviderError(Exception):
    def __init__(self, code):
        self.response = {"Error": {"Code": code}}


class SSLError(Exception):
    pass


class FakeS3:
    def __init__(self):
        self.object = None
        self.parts = {}
        self.uploads = []
        self.creates = 0
        self.fail_part = None
        self.fail_count = 0
        self.lose_completion = False
        self.corrupt_download = False
        self.head_error = None
        self.aborted = False

    def head_object(self, **kwargs):
        if self.head_error:
            raise ProviderError(self.head_error)
        if self.object is None:
            raise ProviderError("404")
        return {"ContentLength": len(self.object)}

    def get_object(self, **kwargs):
        content = b"corrupt" if self.corrupt_download else self.object
        return {"Body": io.BytesIO(content)}

    def create_multipart_upload(self, **kwargs):
        self.creates += 1
        return {"UploadId": "private-upload-id"}

    def list_parts(self, PartNumberMarker, **kwargs):
        remaining = sorted(number for number in self.parts if number > PartNumberMarker)
        selected = remaining[:1]
        return {
            "Parts": [
                {
                    "PartNumber": number,
                    "ETag": hashlib.sha256(self.parts[number]).hexdigest(),
                    "Size": len(self.parts[number]),
                }
                for number in selected
            ],
            "IsTruncated": len(remaining) > 1,
            "NextPartNumberMarker": selected[0] if selected else PartNumberMarker,
        }

    def upload_part(self, PartNumber, Body, **kwargs):
        self.uploads.append(PartNumber)
        if PartNumber == self.fail_part and self.fail_count:
            self.fail_count -= 1
            raise SSLError("secret-provider-details-must-not-be-printed")
        self.parts[PartNumber] = Body
        return {"ETag": hashlib.sha256(Body).hexdigest()}

    def complete_multipart_upload(self, MultipartUpload, **kwargs):
        self.object = b"".join(self.parts[part["PartNumber"]] for part in MultipartUpload["Parts"])
        if self.lose_completion:
            self.lose_completion = False
            raise SSLError("response-lost-after-server-completed")
        return {}

    def abort_multipart_upload(self, **kwargs):
        self.aborted = True
        self.parts.clear()


@pytest.fixture
def transfer(tmp_path):
    archive = tmp_path / "revision.tar.gz"
    content = random.Random(42).randbytes(4096)
    with tarfile.open(archive, "w:gz", pax_headers={"comment": "a" * 40}) as bundle:
        member = tarfile.TarInfo("example.txt")
        member.size = len(content)
        bundle.addfile(member, io.BytesIO(content))
        marker = ("a" * 40 + "\n").encode()
        member = tarfile.TarInfo("REVISION")
        member.size = len(marker)
        bundle.addfile(member, io.BytesIO(marker))
    state = tmp_path / "private" / "upload.json"
    client = FakeS3()

    def run(**kwargs):
        return uploader.upload_archive(
            client,
            archive,
            "test-volume",
            "https://s3api-us-ks-2.runpod.io",
            state,
            part_size=512,
            **kwargs,
        )

    return client, archive, state, run


def test_interruption_resumes_completed_parts(transfer):
    client, archive, state, run = transfer
    client.fail_part = 2
    client.fail_count = 3
    with pytest.raises(SSLError):
        run()
    assert client.uploads == [1, 2, 2, 2]
    assert state.stat().st_mode & 0o777 == 0o600
    assert json.loads(state.read_text())["parts"].keys() == {"1"}
    result = run()
    assert client.creates == 1
    assert client.uploads.count(1) == 1
    assert client.object == archive.read_bytes()
    assert result["verifiedFromDownloadedBytes"] is True
    assert not state.exists()
    assert "private-upload-id" not in json.dumps(result)


def test_transient_tls_failure_retries_same_part(transfer):
    client, _, _, run = transfer
    client.fail_part = 2
    client.fail_count = 1
    assert run()["outcome"] == "uploaded"
    assert client.uploads[:3] == [1, 2, 2]


def test_lost_completion_response_reconciles_existing_object(transfer):
    client, _, state, run = transfer
    client.lose_completion = True
    with pytest.raises(SSLError):
        run()
    assert state.exists()
    uploads = list(client.uploads)
    assert run()["outcome"] == "already-present-identical"
    assert client.uploads == uploads
    assert client.creates == 1
    assert not state.exists()


def test_download_corruption_never_reports_success(transfer):
    client, _, state, run = transfer
    client.corrupt_download = True
    with pytest.raises(uploader.UploadRefused, match="downloaded-object-digest-mismatch"):
        run()
    assert state.exists()


def test_existing_different_object_is_not_overwritten(transfer):
    client, _, _, run = transfer
    client.object = b"existing data"
    with pytest.raises(uploader.UploadRefused, match="existing-object-size-mismatch"):
        run()
    assert client.creates == 0
    assert not client.uploads
    assert client.object == b"existing data"


def test_auth_error_is_not_treated_as_missing_object(transfer):
    client, _, _, run = transfer
    client.head_error = "AccessDenied"
    with pytest.raises(ProviderError):
        run()
    assert client.creates == 0


def test_changed_state_binding_is_refused(transfer):
    client, _, state, run = transfer
    client.fail_part = 2
    client.fail_count = 3
    with pytest.raises(SSLError):
        run()
    saved = json.loads(state.read_text())
    saved["bucket"] = "another-volume"
    state.write_text(json.dumps(saved))
    with pytest.raises(uploader.UploadRefused, match="resume-state-does-not-match"):
        run()
    assert client.creates == 1


def test_explicit_abort_removes_only_the_pending_upload(transfer):
    client, _, state, run = transfer
    client.fail_part = 2
    client.fail_count = 3
    with pytest.raises(SSLError):
        run()
    assert run(abort=True)["outcome"] == "aborted"
    assert client.aborted
    assert not state.exists()
    assert client.object is None


def test_cli_blocks_missing_credentials_without_printing_values(transfer, capsys):
    _, archive, state, _ = transfer
    assert uploader.main(["--archive", str(archive), "--state", str(state)]) == 2
    assert json.loads(capsys.readouterr().out)["outcome"] == "blocked_real_env"


def test_state_inside_repository_is_refused(transfer):
    client, archive, _, _ = transfer
    with pytest.raises(uploader.UploadRefused, match="state-must-be-outside-repository"):
        uploader.upload_archive(client, archive, "bucket", "endpoint", REPO_ROOT / "state.json")
    assert not client.uploads


def test_archive_revision_file_must_agree_with_its_commit(tmp_path):
    archive = tmp_path / "mismatch.tar.gz"
    with tarfile.open(archive, "w:gz", pax_headers={"comment": "a" * 40}) as bundle:
        marker = ("b" * 40 + "\n").encode()
        member = tarfile.TarInfo("REVISION")
        member.size = len(marker)
        bundle.addfile(member, io.BytesIO(marker))
    client = FakeS3()
    with pytest.raises(uploader.UploadRefused, match="revision-file-disagrees"):
        uploader.upload_archive(
            client, archive, "bucket", "endpoint", tmp_path / "private" / "state.json"
        )
    assert client.creates == 0 and not client.uploads


def test_resume_reconciles_all_pages_and_missing_parts(transfer):
    client, _, _, run = transfer
    client.fail_part = 5
    client.fail_count = 3
    with pytest.raises(SSLError):
        run()
    del client.parts[2]
    assert run()["outcome"] == "uploaded"
    assert client.uploads.count(1) == 1
    assert client.uploads.count(2) == 2
    assert client.uploads.count(3) == 1
    assert client.uploads.count(4) == 1


def test_cli_redacts_provider_errors(transfer, monkeypatch, capsys):
    client, archive, state, _ = transfer
    client.fail_part = 1
    client.fail_count = 3
    monkeypatch.setattr(
        uploader, "configured_client", lambda config: (client, "test-volume", "test-endpoint")
    )
    assert uploader.main(["--archive", str(archive), "--state", str(state)]) == 1
    output = capsys.readouterr().out
    assert "secret-provider-details" not in output
    assert "private-upload-id" not in output
    assert json.loads(output) == {
        "outcome": "failed",
        "reason": "SSLError",
        "resumeStateRetained": True,
    }


def test_upload_workflow_is_manual_cpu_only_and_secret_scoped():
    import re

    import yaml

    workflow = yaml.load(
        (REPO_ROOT / ".github/workflows/runpod-repository-upload.yml").read_text(),
        Loader=yaml.BaseLoader,
    )
    assert set(workflow["on"]) == {"workflow_dispatch"}
    assert workflow["permissions"] == {"contents": "read", "actions": "read"}
    assert workflow["concurrency"]["cancel-in-progress"] == "false"
    job = workflow["jobs"]["upload"]
    assert job["runs-on"] == "ubuntu-latest"
    assert int(job["timeout-minutes"]) <= 30
    for step in job["steps"]:
        if "uses" in step:
            assert re.search(r"@[0-9a-f]{40}$", step["uses"])
        secrets = {name for name in step.get("env", {}) if name.startswith("AIVO_")}
        if step.get("id") == "transfer":
            assert secrets == {
                "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY",
                "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY",
            }
        else:
            assert not secrets

"""Evidence downloads fetch exactly one sealed bundle and trust only its digest."""

from __future__ import annotations

import hashlib
import io
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO_ROOT / "infra/runpod/scripts"))

import download_evidence as downloader  # noqa: E402

NAME = "edu-eval-serving-20261031T170000Z"


class FakeS3:
    def __init__(self, objects):
        self.objects = objects
        self.keys = []

    def get_object(self, Bucket, Key):
        assert Bucket == "zwm555gmyp"
        self.keys.append(Key)
        return {"Body": io.BytesIO(self.objects[Key])}


def _objects(bundle: bytes, digest: str | None = None) -> dict[str, bytes]:
    digest = digest or hashlib.sha256(bundle).hexdigest()
    return {
        f"evidence/{NAME}.tar.gz": bundle,
        f"evidence/{NAME}.tar.gz.sha256": f"{digest}  /workspace/evidence/{NAME}.tar.gz\n".encode(),
    }


def test_downloads_and_verifies_the_named_bundle(tmp_path):
    client = FakeS3(_objects(b"sealed evidence bytes"))
    result = downloader.download_bundle(client, "zwm555gmyp", NAME, tmp_path)
    assert result["outcome"] == "downloaded"
    assert result["sha256"] == "sha256:" + hashlib.sha256(b"sealed evidence bytes").hexdigest()
    assert (tmp_path / f"{NAME}.tar.gz").read_bytes() == b"sealed evidence bytes"
    assert client.keys == [f"evidence/{NAME}.tar.gz.sha256", f"evidence/{NAME}.tar.gz"]


def test_refuses_a_bundle_that_does_not_match_its_digest(tmp_path):
    client = FakeS3(_objects(b"tampered", digest="0" * 64))
    with pytest.raises(downloader.DownloadRefused, match="bundle-digest-mismatch"):
        downloader.download_bundle(client, "zwm555gmyp", NAME, tmp_path)
    assert not (tmp_path / f"{NAME}.tar.gz").exists()


@pytest.mark.parametrize("name", ["../ops/repository/x", "edu-eval-serving-latest", ""])
def test_refuses_anything_but_an_evidence_run_name(tmp_path, name):
    with pytest.raises(downloader.DownloadRefused, match="bundle-name-not-an-evidence-run"):
        downloader.download_bundle(FakeS3({}), "zwm555gmyp", name, tmp_path)

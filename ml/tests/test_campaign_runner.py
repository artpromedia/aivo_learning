"""Campaign runner against a stub campaign service (Phase 4).

The stub speaks the real runner protocol (claim / heartbeat / complete /
fail) and VERIFIES the submitted receipt exactly the way the real service
does — so these tests prove the runner executes the pinned pipeline and
cannot complete a campaign with mismatched pins.
"""

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from aivo_ml.corpus.manifest import CorpusManifest, CorpusSource, shard_from_file
from aivo_ml.receipts import SigningKeyring, TrainingReceipt, verify_receipt

torch = pytest.importorskip("torch")

from aivo_ml.campaign import CampaignClient, run_once  # noqa: E402
from aivo_ml.training.config import ModelConfig, TrainingConfig  # noqa: E402

KEY = "runner-test-key"
KEYRING = SigningKeyring(keys={1: KEY}, active_version=1)

LESSONS = [
    "Adding two whole numbers means combining their quantities into a total.",
    "Subtraction finds the difference between two whole numbers.",
    "A fraction represents a part of a whole with a numerator and a denominator.",
    "Place value tells us what each digit in a number is worth.",
    "The equals sign means both sides of an equation have the same value.",
]


@pytest.fixture(autouse=True)
def _signing_key(monkeypatch):
    monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", KEY)


def _write_corpus(corpus_dir):
    corpus_dir.mkdir(parents=True, exist_ok=True)
    shard_path = corpus_dir / "lessons.jsonl"
    shard_path.write_text(
        "".join(json.dumps({"text": t}) + "\n" for t in LESSONS), encoding="utf-8"
    )
    manifest = CorpusManifest(
        name="runner-lessons",
        version="1",
        sources=(
            CorpusSource(
                id="runner-authored",
                title="Runner test prose",
                license="CC-BY-4.0",
                provenance="https://example.org/runner",
                data_origin="synthetic",
                shards=(shard_from_file(corpus_dir, shard_path),),
            ),
        ),
    )
    manifest.save(corpus_dir / "corpus.json")
    return manifest


def _config():
    return TrainingConfig(
        run_name="runner-proof",
        model=ModelConfig(
            vocab_size=400, hidden_size=32, num_layers=2, num_heads=4, max_seq_len=64
        ),
        batch_size=2,
        seq_len=16,
        max_steps=6,
        checkpoint_every=5,
        log_every=5,
    )


def _campaign_doc(corpus_dir, manifest, config, **overrides):
    doc = {
        "id": "11111111-2222-4333-8444-555555555555",
        "campaign_name": "runner-proof",
        "family_member": "aivo-educore",
        "model_version": "0.0.1-runner-test",
        "track": "track-b",
        "config": config.to_dict(),
        "config_digest": config.digest(),
        "status": "running",
        "manifests": [
            {
                "role": "pretrain",
                "manifest_id": "m-1",
                "dataset_name": "runner-lessons",
                "version": 1,
                "manifest_digest": manifest.digest(),
                "data_origin": "synthetic",
                "storage_uri": corpus_dir.as_uri(),
            }
        ],
    }
    doc.update(overrides)
    return doc


class _StubService:
    """Real runner protocol + real receipt verification."""

    def __init__(self, campaign_doc):
        self.campaign_doc = campaign_doc
        self.claimed = False
        self.heartbeats = 0
        self.completed: dict | None = None
        self.failed_reason: str | None = None
        stub = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                pass

            def do_POST(self):
                length = int(self.headers.get("content-length", 0))
                body = json.loads(self.rfile.read(length) or b"{}")
                if self.headers.get("x-runner-token") != "runner-token":
                    self._reply(401, {"detail": "runner token required"})
                    return
                path = self.path
                if path.endswith("/campaigns/claim"):
                    if stub.claimed or stub.campaign_doc is None:
                        self._reply(200, {"claimed": False})
                    else:
                        stub.claimed = True
                        self._reply(200, {"claimed": True, "campaign": stub.campaign_doc})
                elif path.endswith("/heartbeat"):
                    stub.heartbeats += 1
                    self._reply(200, {"extended": True})
                elif path.endswith("/complete"):
                    receipt = TrainingReceipt.from_dict(body["receipt"])
                    issues = verify_receipt(receipt, KEYRING)
                    doc = stub.campaign_doc
                    if (
                        receipt.inputs.corpus_manifest_digest
                        != doc["manifests"][0]["manifest_digest"]
                    ):
                        issues.append("receipt-corpus-manifest-not-pinned-by-campaign")
                    if receipt.inputs.config_digest != doc["config_digest"]:
                        issues.append("receipt-config-digest-mismatch")
                    if issues:
                        self._reply(409, {"detail": {"issues": issues}})
                    else:
                        stub.completed = body
                        self._reply(200, {"completed": True})
                elif path.endswith("/fail"):
                    stub.failed_reason = body.get("reason")
                    self._reply(200, {"failed": True})
                else:
                    self._reply(404, {"detail": "unknown"})

            def _reply(self, status, payload):
                data = json.dumps(payload).encode()
                self.send_response(status)
                self.send_header("content-type", "application/json")
                self.send_header("content-length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)

    def __enter__(self):
        self.thread.start()
        return self

    def __exit__(self, *_exc):
        self.server.shutdown()
        self.server.server_close()

    @property
    def url(self):
        host, port = self.server.server_address
        return f"http://{host}:{port}"


def _client(stub):
    return CampaignClient(base_url=stub.url, runner_token="runner-token", runner_id="runner-t1")


def test_runner_completes_a_campaign_with_a_verifiable_receipt(tmp_path):
    corpus_dir = tmp_path / "corpora" / "runner-lessons-v1"
    manifest = _write_corpus(corpus_dir)
    doc = _campaign_doc(corpus_dir, manifest, _config())
    with _StubService(doc) as stub:
        outcome = run_once(_client(stub), tmp_path / "corpora", tmp_path / "work")
    assert outcome == "completed"
    assert stub.failed_reason is None
    assert stub.completed is not None
    receipt = TrainingReceipt.from_dict(stub.completed["receipt"])
    assert verify_receipt(receipt, KEYRING) == []
    assert receipt.model_id == "aivo-educore"
    assert receipt.inputs.data_origin == "synthetic"
    assert receipt.inputs.dedup_report_digest is not None
    # The artifact exists on disk and matches the receipt's digest.
    artifact = tmp_path / "work" / doc["id"] / "model.pt"
    assert artifact.exists()
    from aivo_ml.training.pretrain import artifact_digest

    assert artifact_digest(artifact) == receipt.artifact_digest
    # Token shards were content-addressed (MTO-3 exercised in the real path).
    assert list((tmp_path / "work" / doc["id"] / "token-shards").glob("*.tokens"))


def test_runner_uploads_pretrain_artifacts_before_completion(tmp_path):
    corpus_dir = tmp_path / "corpora" / "runner-lessons-v1"
    manifest = _write_corpus(corpus_dir)
    doc = _campaign_doc(corpus_dir, manifest, _config())

    class Store:
        def __init__(self):
            self.objects = []

        def identity(self):
            return "test-store"

        def put(self, key, source):
            self.objects.append((key, source.name, source.read_bytes()))
            return {"outcome": "stored", "key": key}

    store = Store()
    with _StubService(doc) as stub:
        outcome = run_once(
            _client(stub), tmp_path / "corpora", tmp_path / "work", artifact_store=store
        )
    assert outcome == "completed"
    assert [name for _key, name, _bytes in store.objects] == ["model.pt", "tokenizer.json"]
    assert all(
        key.startswith("pretrain-models/aivo-educore/0.0.1-runner-test/")
        for key, _, _ in store.objects
    )


def test_runner_fails_closed_on_config_digest_mismatch(tmp_path):
    corpus_dir = tmp_path / "corpora" / "c1"
    manifest = _write_corpus(corpus_dir)
    doc = _campaign_doc(corpus_dir, manifest, _config(), config_digest="sha256:" + "0" * 64)
    with _StubService(doc) as stub:
        outcome = run_once(_client(stub), tmp_path / "corpora", tmp_path / "work")
    assert outcome == "failed"
    assert "config digest mismatch" in stub.failed_reason


def test_runner_fails_closed_on_corpus_digest_mismatch(tmp_path):
    corpus_dir = tmp_path / "corpora" / "c1"
    manifest = _write_corpus(corpus_dir)
    doc = _campaign_doc(corpus_dir, manifest, _config())
    doc["manifests"][0]["manifest_digest"] = "sha256:" + "9" * 64
    with _StubService(doc) as stub:
        outcome = run_once(_client(stub), tmp_path / "corpora", tmp_path / "work")
    assert outcome == "failed"
    assert "does not match the campaign's pinned" in stub.failed_reason


def test_runner_refuses_a_storage_uri_outside_the_corpus_root(tmp_path):
    corpus_dir = tmp_path / "elsewhere" / "c1"
    manifest = _write_corpus(corpus_dir)
    doc = _campaign_doc(corpus_dir, manifest, _config())
    with _StubService(doc) as stub:
        outcome = run_once(_client(stub), tmp_path / "corpora", tmp_path / "work")
    assert outcome == "failed"
    assert "escapes corpus root" in stub.failed_reason


def test_runner_is_idle_when_the_queue_is_empty(tmp_path):
    with _StubService(None) as stub:
        outcome = run_once(_client(stub), tmp_path, tmp_path / "work")
    assert outcome == "idle"


def test_runner_cannot_sign_without_the_key_and_reports_it(tmp_path, monkeypatch):
    monkeypatch.delenv("AIVO_TRAINING_RECEIPT_KEY_V1", raising=False)
    corpus_dir = tmp_path / "corpora" / "c1"
    manifest = _write_corpus(corpus_dir)
    doc = _campaign_doc(corpus_dir, manifest, _config())
    with _StubService(doc) as stub:
        outcome = run_once(_client(stub), tmp_path / "corpora", tmp_path / "work")
    assert outcome == "failed"
    assert "signing unavailable" in stub.failed_reason

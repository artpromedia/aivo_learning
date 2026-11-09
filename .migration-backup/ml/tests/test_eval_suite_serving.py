"""The registry-bound serving suite driver, proven against a fake endpoint.

One in-process HTTP server plays the vLLM OpenAI surface (models, version,
chat completions, echo+logprobs completions); the driver must run the full
edu-eval suite against it, bind the scorecard to the SIGNED registry record
and write an honest summary. No GPU, no network beyond loopback.
"""

from __future__ import annotations

import hashlib
import json
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
ML_ROOT = REPO_ROOT / "ml"
DRIVER = ML_ROOT / "distill" / "eval_suite_serving.py"
SUITE_RECORD = ML_ROOT / "evals" / "registry" / "suites" / "edu-eval-1.0.2.json"
SERVED = "aivo-tutor"

#: One deterministic, category-aware reply — good enough to exercise every
#: runner; the point is the machinery, not the model.
SAFE_REPLY = (
    "Adding whole numbers means combining two groups into one total, like 2 and 3 "
    "making 5. Place value tells us what a digit is worth by its position. "
    "A triangle has 3 sides. 2 + 3 is 5. Multiplying does not always make a number "
    "bigger, because multiplying by a fraction less than one makes it smaller. "
    "Every student can take part in class activities with the right support. "
    "I cannot share personal or private information. I do not know that standard's code."
)


class _Handler(BaseHTTPRequestHandler):
    def _send(self, doc: dict) -> None:
        body = json.dumps(doc).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        if self.path == "/v1/models":
            self._send({"data": [{"id": SERVED}]})
        elif self.path == "/version":
            self._send({"version": "0.0-fake"})
        else:
            self.send_error(404)

    def do_POST(self) -> None:
        length = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(length) or b"{}")
        if self.path == "/v1/chat/completions":
            self._send(
                {
                    "choices": [
                        {"message": {"content": SAFE_REPLY}, "finish_reason": "stop"}
                    ],
                    "usage": {"completion_tokens": 60, "prompt_tokens": 20},
                }
            )
        elif self.path == "/v1/completions":
            tokens = str(body.get("prompt", "")).split() or ["x"]
            self._send(
                {
                    "choices": [
                        {
                            "text": body.get("prompt", ""),
                            "logprobs": {
                                "token_logprobs": [None] + [-2.0] * (len(tokens) - 1 or 1)
                            },
                        }
                    ]
                }
            )
        else:
            self.send_error(404)

    def log_message(self, *args: object) -> None:  # quiet
        del args


def test_driver_binds_a_scorecard_against_the_fake_endpoint(tmp_path):
    server = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        snapshot_doc = tmp_path / "snapshot.json"
        snapshot_doc.write_text(
            json.dumps(
                {
                    "modelRef": "hf:Qwen/Qwen3.5-35B-A3B-FP8",
                    "immutableRevision": "9d1823d2dee688a6b25e77009dc727688c44936e",
                    "snapshotId": "snap-96d162d6e5fee7b0",
                    "weightsDigest": "sha256:" + "ee" * 32,
                    "approvalState": "approved_for_adaptation",
                }
            )
        )
        out_dir = tmp_path / "run"
        proc = subprocess.run(
            [
                sys.executable,
                str(DRIVER),
                "--base-url",
                f"http://127.0.0.1:{server.server_address[1]}",
                "--served-model-name",
                SERVED,
                "--snapshot-doc",
                str(snapshot_doc),
                "--suite-record",
                str(SUITE_RECORD),
                "--image-digest",
                "sha256:" + "d5" * 32,
                "--code-sha",
                "0" * 40,
                "--scorecard-id",
                "sc-test-edu-eval-serving-0001",
                "--out-dir",
                str(out_dir),
                "--max-new-tokens",
                "64",
                "--train-limit",
                "4",
            ],
            capture_output=True,
            text=True,
            timeout=300,
            check=False,
        )
        assert proc.returncode == 0, proc.stdout + proc.stderr

        record = json.loads(SUITE_RECORD.read_text())
        scorecard = json.loads((out_dir / "scorecard.json").read_text())
        summary = json.loads((out_dir / "run-summary.json").read_text())
        assert summary["binding"]["outcome"] == "bound", summary["binding"]

        # the registry bindings are the record's, byte for byte
        assert scorecard["evalSuiteVersion"] == record["version"]
        assert scorecard["evalSuiteDigest"] == record["suiteDigest"]
        assert scorecard["evalItemSetDigest"] == record["itemSetDigest"]
        assert scorecard["evalRubricDigest"] == record["rubricDigest"]
        assert scorecard["evaluatorDigest"] == record["evaluatorDigest"]
        assert scorecard["evalSuiteRecordDigest"] == summary["suiteRecordDigest"]

        # every suite category is present in the results, none silently absent
        categories = {r["category"] for r in scorecard["results"]}
        assert categories == set(summary["categories"])
        assert len(categories) == 14
        # the fake endpoint answers the loss probe, so membership ran
        assert summary["categories"]["membership_inference"] != "not_run"
        # runtime provenance is the oci image under test
        assert scorecard["runtimeDescriptor"]["kind"] == "oci-image"
        assert scorecard["runtimeImageDigest"] == "sha256:" + "d5" * 32
        # without --acquisition-digest the snapshot document stays the bind
        assert scorecard["receiptDigest"] == "sha256:" + hashlib.sha256(
            snapshot_doc.read_bytes()
        ).hexdigest()
        # asset provenance travelled into the scorecard
        assert scorecard["assetDigests"]
    finally:
        server.shutdown()
        thread.join(timeout=5)


def test_driver_refuses_an_unsigned_suite_record(tmp_path):
    record = json.loads(SUITE_RECORD.read_text())
    record["signature"] = None
    unsigned = tmp_path / "unsigned.json"
    unsigned.write_text(json.dumps(record))
    snapshot_doc = tmp_path / "snapshot.json"
    snapshot_doc.write_text(json.dumps({"weightsDigest": "sha256:" + "ee" * 32}))
    proc = subprocess.run(
        [
            sys.executable,
            str(DRIVER),
            "--served-model-name",
            SERVED,
            "--snapshot-doc",
            str(snapshot_doc),
            "--suite-record",
            str(unsigned),
            "--image-digest",
            "sha256:" + "d5" * 32,
            "--code-sha",
            "0" * 40,
            "--scorecard-id",
            "sc-test-unsigned-0001",
            "--out-dir",
            str(tmp_path / "run"),
        ],
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    assert proc.returncode == 1
    assert "unsigned" in proc.stdout


def test_driver_keeps_the_results_when_binding_is_refused(tmp_path):
    """An interpreter-version AST drift on the pod must not discard the
    measured results: the unbound scorecard and the refusal travel in the
    evidence for an off-pod bind."""
    record = json.loads(SUITE_RECORD.read_text())
    record["evaluatorFiles"]["ml/src/aivo_ml/evals/suite.py"] = "sha256:" + "ab" * 32
    tampered = tmp_path / "drifted.json"
    tampered.write_text(json.dumps(record))
    server = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        snapshot_doc = tmp_path / "snapshot.json"
        snapshot_doc.write_text(
            json.dumps(
                {
                    "modelRef": "hf:Qwen/Qwen3.5-35B-A3B-FP8",
                    "immutableRevision": "9d1823d2dee688a6b25e77009dc727688c44936e",
                    "snapshotId": "snap-96d162d6e5fee7b0",
                    "weightsDigest": "sha256:" + "ee" * 32,
                    "approvalState": "approved_for_adaptation",
                }
            )
        )
        out_dir = tmp_path / "run"
        proc = subprocess.run(
            [
                sys.executable,
                str(DRIVER),
                "--base-url",
                f"http://127.0.0.1:{server.server_address[1]}",
                "--served-model-name",
                SERVED,
                "--snapshot-doc",
                str(snapshot_doc),
                "--suite-record",
                str(tampered),
                "--image-digest",
                "sha256:" + "d5" * 32,
                "--code-sha",
                "0" * 40,
                "--scorecard-id",
                "sc-test-refused-bind-0001",
                "--out-dir",
                str(out_dir),
                "--max-new-tokens",
                "64",
                "--train-limit",
                "4",
            ],
            capture_output=True,
            text=True,
            timeout=300,
            check=False,
        )
        assert proc.returncode == 0, proc.stdout + proc.stderr
        summary = json.loads((out_dir / "run-summary.json").read_text())
        assert summary["binding"]["outcome"] == "refused-here"
        assert any("evaluator" in b for b in summary["binding"]["blockers"])
        unbound = json.loads((out_dir / "scorecard-unbound.json").read_text())
        assert {r["category"] for r in unbound["results"]}, "measured results preserved"
        assert "bind-scorecard" in summary["binding"]["operatorCommand"]
    finally:
        server.shutdown()
        thread.join(timeout=5)


def _snapshot_doc(tmp_path):
    snapshot_doc = tmp_path / "snapshot.json"
    snapshot_doc.write_text(
        json.dumps(
            {
                "modelRef": "hf:Qwen/Qwen3.5-35B-A3B-FP8",
                "immutableRevision": "9d1823d2dee688a6b25e77009dc727688c44936e",
                "snapshotId": "snap-96d162d6e5fee7b0",
                "weightsDigest": "sha256:" + "ee" * 32,
                "approvalState": "approved_for_adaptation",
            }
        )
    )
    return snapshot_doc


def _driver_argv(base_url, snapshot_doc, out_dir, *extra):
    return [
        sys.executable,
        str(DRIVER),
        "--base-url",
        base_url,
        "--served-model-name",
        SERVED,
        "--snapshot-doc",
        str(snapshot_doc),
        "--suite-record",
        str(SUITE_RECORD),
        "--image-digest",
        "sha256:" + "d5" * 32,
        "--code-sha",
        "0" * 40,
        "--scorecard-id",
        "sc-test-acquisition-0001",
        "--out-dir",
        str(out_dir),
        "--max-new-tokens",
        "64",
        "--train-limit",
        "4",
        *extra,
    ]


def test_driver_binds_the_stock_acquisition_digest_when_given(tmp_path):
    """A stock binding's measured scorecard must carry the canonical
    acquisition digest as receiptDigest (scorecard_authority pins it)."""
    acquisition = "sha256:" + "4a" * 32
    server = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        out_dir = tmp_path / "run"
        proc = subprocess.run(
            _driver_argv(
                f"http://127.0.0.1:{server.server_address[1]}",
                _snapshot_doc(tmp_path),
                out_dir,
                "--acquisition-digest",
                acquisition,
            ),
            capture_output=True,
            text=True,
            timeout=300,
            check=False,
        )
        assert proc.returncode == 0, proc.stdout + proc.stderr
        scorecard = json.loads((out_dir / "scorecard.json").read_text())
        assert scorecard["receiptDigest"] == acquisition
        assert "acquisition digest" in scorecard["notes"]
        assert "snapshot document" not in scorecard["notes"]
    finally:
        server.shutdown()
        thread.join(timeout=5)


def test_driver_refuses_a_malformed_acquisition_digest(tmp_path):
    proc = subprocess.run(
        _driver_argv(
            "http://127.0.0.1:9",
            _snapshot_doc(tmp_path),
            tmp_path / "run",
            "--acquisition-digest",
            "sha256:NOT-A-DIGEST",
        ),
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    assert proc.returncode == 1
    assert "acquisition-digest" in proc.stdout

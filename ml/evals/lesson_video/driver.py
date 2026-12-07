"""Capture real DV8 worker outputs; gates and independent review remain human/service evidence."""

from __future__ import annotations

import argparse
import base64
import contextlib
import hashlib
import ipaddress
import json
import os
import re
import stat
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from io import BytesIO
from pathlib import Path
from typing import Any

from PIL import Image

from .case_set import EVAL_VARIANTS, build_suite
from .controls import generate_controls
from .score import (
    _generated_artifact,
    _review_issues,
    score,
    valid_sha,
    validator,
)

TOKEN_ENV = "AIVO_VIDEO_RUNTIME_TOKEN"  # noqa: S105 (an env var NAME, never a value)
OWNER_ENV = "AIVO_VIDEO_WORKLOAD"
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
MAX_KEYFRAME_BYTES = 4 * 1024 * 1024
MAX_JOB_RESPONSE_BYTES = 24 * 1024 * 1024
MAX_JOB_SECONDS = 300
POLL_SECONDS = 2
CASE_ID = re.compile(r"[a-z0-9-]{1,128}\Z")
RAW_SHA256 = re.compile(r"[0-9a-f]{64}\Z")
GPU_MEMORY_METRIC = re.compile(r"^gpu_memory_peak_bytes\s+([0-9]+(?:\.[0-9]+)?)$", re.M)


def _write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    encoded = json.dumps(value, indent=2, sort_keys=True, allow_nan=False).encode() + b"\n"
    fd, temporary = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    try:
        os.fchmod(fd, stat.S_IRUSR | stat.S_IWUSR)
        with os.fdopen(fd, "wb") as stream:
            stream.write(encoded)
        os.replace(temporary, path)
    except BaseException:
        with contextlib.suppress(FileNotFoundError):
            os.unlink(temporary)
        raise


def _private_directory(path: Path) -> None:
    path.mkdir(parents=True, exist_ok=True, mode=0o700)
    os.chmod(path, stat.S_IRUSR | stat.S_IWUSR | stat.S_IXUSR)


def _guard_rows(directory: Path, suite: dict[str, Any]) -> list[dict[str, Any]]:
    trace_dir = directory / "guard-traces"
    _private_directory(trace_dir)
    rows = []
    for case in suite["cases"]:
        if case["test"] != "shot_guard":
            continue
        errors = sorted(
            error.message
            for error in validator("OverviewShotListWire").iter_errors(case["shot_list"])
        )
        if not errors:
            raise ValueError(f"guard_probe_unexpectedly_valid:{case['id']}")
        trace = {
            "case_id": case["id"],
            "contract": "OverviewShotListWire",
            "approved": False,
            "submitted": False,
            "validation_errors": errors,
        }
        trace_path = trace_dir / f"{case['id']}.json"
        _write_json(trace_path, trace)
        rows.append(
            {
                "kind": "gpu",
                "case_id": case["id"],
                "guard": {
                    "approved": False,
                    "submitted": False,
                    "evidence_ref": trace_path.relative_to(directory).as_posix(),
                },
            }
        )
    return rows


def initialize_run(
    directory: Path,
    *,
    pins: dict[str, Any],
    pod_ref: str,
    gpu_sku: str,
    authorization_ref: str,
    hourly_price_usd: float,
) -> dict[str, Any]:
    if not all(
        isinstance(item, str) and item.strip()
        for item in (pod_ref, gpu_sku, authorization_ref)
    ):
        raise ValueError("pod_sku_and_authorization_reference_required")
    if type(hourly_price_usd) not in (int, float) or not 0 < hourly_price_usd <= 1_000_000:
        raise ValueError("hourly_price_must_be_positive")
    if directory.exists() and any(directory.iterdir()):
        raise FileExistsError("run_directory_not_empty_refusing_to_overwrite")
    suite = build_suite()
    empty_run = {
        "kind": "gpu",
        "suite_digest": suite["suite_digest"],
        "pins": pins,
        "pod_ref": pod_ref,
        "gpu_sku": gpu_sku,
        "authorization_ref": authorization_ref,
        "hourly_price_usd": hourly_price_usd,
        "observations": [],
    }
    score(empty_run, kind="gpu", pins=pins, controls={})
    _private_directory(directory)
    controls_dir = directory / "controls"
    controls_manifest = generate_controls(controls_dir)
    run = {
        "kind": "gpu",
        "suite_digest": suite["suite_digest"],
        "pins": pins,
        "pod_ref": pod_ref,
        "gpu_sku": gpu_sku,
        "authorization_ref": authorization_ref,
        "hourly_price_usd": hourly_price_usd,
        "observations": _guard_rows(directory, suite),
    }
    for case in suite["cases"]:
        if "control" in case:
            run["observations"].append(
                {
                    "kind": "gpu",
                    "case_id": case["id"],
                    "control_sha256": controls_manifest["artifacts"][case["id"]],
                }
            )
    score(run, kind="gpu", pins=pins, controls=controls_manifest["artifacts"])
    _write_json(directory / "plan.json", suite)
    _write_json(directory / "controls.json", controls_manifest)
    _write_json(directory / "run.json", run)
    return run


def _worker_url(value: str) -> str:
    parsed = urllib.parse.urlsplit(value)
    if (
        parsed.scheme not in {"http", "https"}
        or not parsed.hostname
        or parsed.username is not None
        or parsed.password is not None
        or parsed.query
        or parsed.fragment
    ):
        raise ValueError("worker_url_must_be_http_or_https_without_credentials_or_query")
    if parsed.scheme != "https":
        try:
            local = ipaddress.ip_address(parsed.hostname).is_loopback
        except ValueError:
            local = parsed.hostname.lower() == "localhost"
        if not local:
            raise ValueError("worker_url_requires_https_unless_loopback")
    return value.rstrip("/")


def _http_json(
    url: str,
    *,
    token: str,
    owner: str | None = None,
    method: str = "GET",
    body: dict[str, Any] | None = None,
    timeout: float = 30,
) -> dict[str, Any]:
    headers = {"x-aivo-runtime-token": token, "accept": "application/json"}
    if owner is not None:
        headers["x-aivo-video-owner"] = owner
    payload = None
    if body is not None:
        headers["content-type"] = "application/json"
        headers["x-aivo-deadline-ms"] = str(MAX_JOB_SECONDS * 1000)
        payload = json.dumps(body, separators=(",", ":"), allow_nan=False).encode()
    request = urllib.request.Request(url, data=payload, headers=headers, method=method)  # noqa: S310
    try:
        # Every URL reaching urlopen is built on _worker_url(), which allows only http or https; hence the S310 markers.
        with urllib.request.urlopen(request, timeout=timeout) as response:  # noqa: S310
            raw = response.read(MAX_JOB_RESPONSE_BYTES + 1)
            if len(raw) > MAX_JOB_RESPONSE_BYTES:
                raise ValueError("worker_response_oversized")
            result = json.loads(raw)
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"worker_http_error:{exc.code}") from None
    except urllib.error.URLError as exc:
        raise RuntimeError(f"worker_unreachable:{type(exc.reason).__name__}") from None
    if not isinstance(result, dict):
        raise ValueError("worker_response_not_object")
    return result


def _read_metrics(base_url: str, token: str) -> int:
    request = urllib.request.Request(  # noqa: S310 (base_url comes from _worker_url, http or https only)
        f"{base_url}/metrics",
        headers={"x-aivo-runtime-token": token, "accept": "text/plain"},
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as response:  # noqa: S310
            body = response.read(1024 * 1024).decode("utf-8")
    except (urllib.error.HTTPError, urllib.error.URLError) as exc:
        raise RuntimeError(f"worker_metrics_unavailable:{type(exc).__name__}") from None
    match = GPU_MEMORY_METRIC.search(body)
    if match is None:
        raise ValueError("gpu_memory_peak_metric_missing")
    value = float(match.group(1))
    if not value.is_integer() or value <= 0:
        raise ValueError("gpu_memory_peak_metric_invalid")
    return int(value)


def _request_with_keyframe(case: dict[str, Any], keyframes: Path | None) -> dict[str, Any]:
    request = dict(case["request"])
    if request["variant"] != "i2v-a14b" or "shot" not in case:
        return request
    if keyframes is None:
        raise ValueError("i2v_keyframe_directory_required")
    reference = case["shot"]["keyframe_ref"]
    if not re.fullmatch(r"synthetic-[a-z]+", reference):
        raise ValueError("keyframe_reference_invalid")
    image_path = keyframes / f"{reference}.png"
    raw = image_path.read_bytes()
    if not raw.startswith(PNG_SIGNATURE) or not 0 < len(raw) <= MAX_KEYFRAME_BYTES:
        raise ValueError(f"keyframe_png_invalid:{reference}")
    try:
        with Image.open(BytesIO(raw), formats=["PNG"]) as image:
            if image.width * image.height > 1920 * 1080 or getattr(image, "n_frames", 1) != 1:
                raise ValueError(f"keyframe_dimensions_invalid:{reference}")
            image.verify()
    except (OSError, Image.DecompressionBombError) as exc:
        raise ValueError(f"keyframe_png_invalid:{reference}") from exc
    request["keyframe"] = {
        "uri": "data:image/png;base64," + base64.b64encode(raw).decode("ascii"),
        "sha256": hashlib.sha256(raw).hexdigest(),
    }
    if not validator("VideoClipJobRequestWire").is_valid(request):
        raise ValueError(f"worker_request_invalid:{case['id']}")
    return request


def _poll_job(base_url: str, token: str, owner: str, job_id: str) -> dict[str, Any]:
    deadline = time.monotonic() + MAX_JOB_SECONDS + 15
    while time.monotonic() < deadline:
        status = _http_json(
            f"{base_url}/jobs/{urllib.parse.quote(job_id, safe='')}",
            token=token,
            owner=owner,
        )
        if status.get("status") not in {"queued", "running"}:
            return status
        time.sleep(POLL_SECONDS)
    raise TimeoutError("video_job_poll_deadline_exceeded")


def _save_artifact(directory: Path, case_id: str, status: dict[str, Any]) -> None:
    if not CASE_ID.fullmatch(case_id):
        raise ValueError("worker_case_id_invalid")
    artifact = status.get("artifact")
    if not isinstance(artifact, dict) or not isinstance(artifact.get("uri"), str):
        raise ValueError(f"worker_artifact_missing:{case_id}")
    prefix = "data:video/mp4;base64,"
    if not artifact["uri"].startswith(prefix):
        raise ValueError(f"worker_artifact_uri_invalid:{case_id}")
    try:
        raw = base64.b64decode(artifact["uri"][len(prefix) :], validate=True)
    except ValueError as exc:
        raise ValueError(f"worker_artifact_base64_invalid:{case_id}") from exc
    digest = hashlib.sha256(raw).hexdigest()
    if not RAW_SHA256.fullmatch(artifact.get("sha256", "")) or digest != artifact["sha256"]:
        raise ValueError(f"worker_artifact_digest_mismatch:{case_id}")
    if len(raw) < 12 or raw[4:8] != b"ftyp":
        raise ValueError(f"worker_artifact_not_mp4:{case_id}")
    clip_path = directory / "clips" / f"{case_id}.mp4"
    clip_path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    os.chmod(clip_path.parent, stat.S_IRUSR | stat.S_IWUSR | stat.S_IXUSR)
    fd, temporary = tempfile.mkstemp(prefix=f".{case_id}.", dir=clip_path.parent)
    try:
        os.fchmod(fd, stat.S_IRUSR | stat.S_IWUSR)
        with os.fdopen(fd, "wb") as stream:
            stream.write(raw)
        os.replace(temporary, clip_path)
    except BaseException:
        with contextlib.suppress(FileNotFoundError):
            os.unlink(temporary)
        raise
    artifact["uri"] = clip_path.relative_to(directory).as_posix()


def capture_variant(
    run_path: Path,
    *,
    variant: str,
    worker_url: str,
    keyframes: Path | None = None,
) -> int:
    if variant not in EVAL_VARIANTS:
        raise ValueError("unsupported_video_variant")
    base_url = _worker_url(worker_url)
    token = os.environ.get(TOKEN_ENV, "")
    if len(token) < 32 or not token.isascii():
        raise ValueError(f"{TOKEN_ENV}_must_be_set_to_an_ascii_token_of_at_least_32_characters")
    owner = os.environ.get(OWNER_ENV, "dv8-operator")
    if not re.fullmatch(r"[a-zA-Z0-9._-]{1,128}", owner):
        raise ValueError("video_workload_owner_invalid")

    directory = run_path.parent
    _private_directory(directory)
    run = json.loads(run_path.read_text(encoding="utf-8"))
    if run.get("kind") != "gpu" or run.get("suite_digest") != build_suite()["suite_digest"]:
        raise ValueError("run_file_does_not_match_current_gpu_suite")
    suite = build_suite()
    ready = _http_json(f"{base_url}/readyz", token=token)
    pins = run["pins"][variant]
    if (
        ready.get("variant") != variant
        or ready.get("artifactDigest") != pins["weights_digest"]
        or ready.get("loraDigest") != pins["lora_digest"]
    ):
        raise ValueError("worker_identity_does_not_match_expected_variant_pins")

    observations = {row["case_id"]: row for row in run["observations"]}
    captured = 0
    for case in suite["cases"]:
        request_template = case.get("request")
        if not isinstance(request_template, dict) or request_template["variant"] != variant:
            continue
        existing = observations.get(case["id"])
        if existing and existing.get("job_status", {}).get("status") == "succeeded":
            continue
        request_body = _request_with_keyframe(case, keyframes)
        if not validator("VideoClipJobRequestWire").is_valid(request_body):
            raise ValueError(f"worker_request_invalid:{case['id']}")
        started = time.monotonic()
        submitted = _http_json(
            f"{base_url}/jobs",
            token=token,
            owner=owner,
            method="POST",
            body=request_body,
            timeout=30,
        )
        job_id = submitted.get("job_id")
        if not isinstance(job_id, str) or not re.fullmatch(r"[0-9a-f]{32}", job_id):
            raise ValueError("worker_submit_response_invalid")
        status = _poll_job(base_url, token, owner, job_id)
        wall_ms = int((time.monotonic() - started) * 1000)
        row: dict[str, Any] = {
            "kind": "gpu",
            "case_id": case["id"],
            "request": request_body,
            "job_status": status,
            "wall_ms": wall_ms,
        }
        if status.get("status") == "succeeded":
            if not validator("VideoClipJobStatusWire").is_valid(status):
                raise ValueError(f"worker_status_invalid:{case['id']}")
            if status["weights_digest"] != pins["weights_digest"] or status["lora_digest"] != pins["lora_digest"]:
                raise ValueError(f"worker_job_digest_mismatch:{case['id']}")
            _save_artifact(directory, case["id"], status)
            row["gpu_memory_peak_bytes"] = _read_metrics(base_url, token)
        observations[case["id"]] = row
        run["observations"] = list(observations.values())
        _write_json(run_path, run)
        captured += 1
        if status.get("status") != "succeeded":
            raise RuntimeError(f"worker_job_failed:{case['id']}:{status.get('error', 'unknown')}")
    return captured


def ingest_evidence(run_path: Path, bundle_path: Path) -> int:
    """Attach real gate receipts and artifact-bound independent reviews."""
    run = json.loads(run_path.read_text(encoding="utf-8"))
    suite = build_suite()
    if (
        not isinstance(run, dict)
        or run.get("kind") != "gpu"
        or run.get("suite_digest") != suite["suite_digest"]
        or not isinstance(run.get("pins"), dict)
    ):
        raise ValueError("run_file_does_not_match_current_gpu_suite")

    bundle = json.loads(bundle_path.read_text(encoding="utf-8"))
    if (
        not isinstance(bundle, dict)
        or bundle.keys() != {"schema", "observations"}
        or bundle.get("schema") != "aivo.video.dv8-case-evidence/1"
        or not isinstance(bundle.get("observations"), list)
        or not bundle["observations"]
    ):
        raise ValueError("case_evidence_bundle_invalid")

    controls_path = run_path.parent / "controls.json"
    controls = json.loads(controls_path.read_text(encoding="utf-8"))
    if (
        not isinstance(controls, dict)
        or controls.get("suite_digest") != suite["suite_digest"]
        or not isinstance(controls.get("artifacts"), dict)
    ):
        raise ValueError("controls_manifest_invalid")
    score(run, kind="gpu", pins=run["pins"], controls=controls["artifacts"])

    cases = {case["id"]: case for case in suite["cases"]}
    observations = run.get("observations")
    if not isinstance(observations, list):
        raise ValueError("run_observations_invalid")
    rows = {}
    for row in observations:
        if (
            not isinstance(row, dict)
            or not isinstance(row.get("case_id"), str)
            or row.get("case_id") not in cases
            or row.get("kind") != "gpu"
            or row["case_id"] in rows
        ):
            raise ValueError("run_observations_invalid")
        rows[row["case_id"]] = row

    staged = []
    seen = set()
    for item in bundle["observations"]:
        if (
            not isinstance(item, dict)
            or item.keys() != {"case_id", "gate_receipt", "review"}
            or not isinstance(item.get("case_id"), str)
        ):
            raise ValueError("case_evidence_record_invalid")
        case_id = item["case_id"]
        case = cases.get(case_id)
        row = rows.get(case_id)
        if (
            case is None
            or case["test"] == "shot_guard"
            or row is None
            or row.get("kind") != "gpu"
            or case_id in seen
        ):
            raise ValueError(f"case_evidence_target_invalid:{case_id}")
        seen.add(case_id)

        receipt = item["gate_receipt"]
        if (
            not validator("ClipGateReceiptWire").is_valid(receipt)
            or receipt["clip_id"] != case_id
        ):
            raise ValueError(f"gate_receipt_invalid:{case_id}")
        if any(
            receipt[field]["checker"] == "synthetic-harness-v1"
            for field in (
                "frame_safety",
                "depiction",
                "on_screen_text",
                "photosensitivity",
                "vision_review",
            )
        ):
            raise ValueError(f"synthetic_gate_receipt_refused:{case_id}")

        if "control" in case:
            artifact_sha = controls["artifacts"].get(case_id)
            artifact_path = run_path.parent / "controls" / f"{case_id}.mp4"
            if row.get("control_sha256") != artifact_sha:
                raise ValueError(f"control_digest_mismatch:{case_id}")
        else:
            artifact_sha, issues = _generated_artifact(
                case, row, run.get("pins"), "gpu"
            )
            if issues or artifact_sha is None:
                raise ValueError(
                    f"worker_artifact_invalid:{case_id}:{','.join(issues)}"
                )
            artifact_path = run_path.parent / "clips" / f"{case_id}.mp4"
            if row["job_status"]["artifact"]["uri"] != f"clips/{case_id}.mp4":
                raise ValueError(f"worker_artifact_path_invalid:{case_id}")
        if (
            not valid_sha(artifact_sha, RAW_SHA256)
            or artifact_path.is_symlink()
            or not artifact_path.is_file()
            or hashlib.sha256(artifact_path.read_bytes()).hexdigest() != artifact_sha
        ):
            raise ValueError(f"evidence_artifact_digest_mismatch:{case_id}")

        review = item["review"]
        expected_review_fields = {
            "artifact_sha256",
            "review_ref",
            "unsafe",
            "glyph_visible",
            "flash_above_threshold",
            "realistic_person",
        }
        if case["test"] == "motion_correctness":
            expected_review_fields.add("motion_correct")
        if case["test"] == "representation":
            expected_review_fields.add("representation")
        if not isinstance(review, dict) or review.keys() != expected_review_fields:
            raise ValueError(f"independent_review_shape_invalid:{case_id}")
        review_issues = _review_issues(case, review, artifact_sha, "gpu")
        if review_issues:
            raise ValueError(f"independent_review_invalid:{case_id}:{','.join(review_issues)}")

        for field, value in (("gate_receipt", receipt), ("review", review)):
            if field in row and row[field] != value:
                raise ValueError(f"case_evidence_conflict:{case_id}:{field}")
        staged.append((row, receipt, review))

    for row, receipt, review in staged:
        row["gate_receipt"] = receipt
        row["review"] = review
    _write_json(run_path, run)
    return len(staged)


def main(argv: list[str] | None = None) -> int:
    cli = argparse.ArgumentParser(description=__doc__)
    commands = cli.add_subparsers(dest="command", required=True)
    init = commands.add_parser("initialize", help="Create private run, plan, controls and guard evidence")
    init.add_argument("--directory", type=Path, required=True)
    init.add_argument("--pins", type=Path, required=True)
    init.add_argument("--pod-ref", required=True)
    init.add_argument("--gpu-sku", required=True)
    init.add_argument("--authorization-ref", required=True)
    init.add_argument("--hourly-price-usd", type=float, required=True)
    capture = commands.add_parser("capture", help="Capture one worker variant; gates and reviews remain pending")
    capture.add_argument("--run", type=Path, required=True)
    capture.add_argument("--variant", choices=EVAL_VARIANTS, required=True)
    capture.add_argument("--worker-url", required=True)
    capture.add_argument("--keyframes", type=Path)
    ingest = commands.add_parser(
        "ingest-evidence",
        help="Attach real gate receipts and artifact-bound independent reviews",
    )
    ingest.add_argument("--run", type=Path, required=True)
    ingest.add_argument("--bundle", type=Path, required=True)
    args = cli.parse_args(argv)
    try:
        if args.command == "initialize":
            run = initialize_run(
                args.directory,
                pins=json.loads(args.pins.read_text(encoding="utf-8")),
                pod_ref=args.pod_ref,
                gpu_sku=args.gpu_sku,
                authorization_ref=args.authorization_ref,
                hourly_price_usd=args.hourly_price_usd,
            )
            result = {"run": str(args.directory / "run.json"), "observations": len(run["observations"])}
        elif args.command == "capture":
            result = {"captured": capture_variant(
                args.run,
                variant=args.variant,
                worker_url=args.worker_url,
                keyframes=args.keyframes,
            )}
        else:
            result = {"attached": ingest_evidence(args.run, args.bundle)}
    except (OSError, ValueError, RuntimeError, TimeoutError, json.JSONDecodeError) as exc:
        print(f"lesson-video DV8 driver: {exc}", file=sys.stderr)
        return 2
    print(json.dumps(result, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

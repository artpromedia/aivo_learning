"""Digest-pinned, offline Wan video inference and fixed-seed smoke check."""

from __future__ import annotations

import hashlib
import hmac
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.approvals import verify_ladder
from aivo_ml.acquisition.cache import canonicalize
from aivo_ml.acquisition.inspection import MAX_JSON_DEPTH, json_depth
from aivo_ml.acquisition.video_layout import (
    VIDEO_ARTIFACTS,
    VideoArtifactLayout,
    inspect_video_document,
)
from aivo_ml.acquisition.weights_validation import load_snapshot_document, validate_snapshot_digests
from aivo_ml.video_jobs import DIGEST, FIXED_NEGATIVE_PROMPT, FPS, FRAMES, MODEL_ID, STEPS

MAX_KEYFRAME_BYTES = 4 * 1024 * 1024
MAX_DOCUMENT_BYTES = 4 * 1024 * 1024
MAX_ARTIFACT_BYTES = 16 * 1024 * 1024
MAX_SNAPSHOT_BYTES = 150 * 1024**3
MAX_ADAPTER_BYTES = 2 * 1024**3

# TI2V-5B remains unroutable until a compatible four-step adapter is qualified.
MODEL_PROFILES = {
    "i2v-a14b": ("wan-video", "i2v"),
    "t2v-a14b": ("wan-video-t2v", "t2v"),
}


EVALUATION_STATES = frozenset(
    {"license_reviewed", "benchmark_qualified", "approved_for_adaptation"}
)


@dataclass(frozen=True)
class SnapshotPin:
    directory: Path
    document: Path
    digest: str
    # SHA-256 of the approval document bytes whose signatures were verified off the pod.
    document_digest: str = ""

    @classmethod
    def from_env(cls, prefix: str, *, digest_env: str | None = None) -> SnapshotPin:
        directory = os.environ.get(prefix + "_DIR", "")
        document = os.environ.get(prefix + "_DOCUMENT", "")
        digest = os.environ.get(digest_env or prefix + "_DIGEST", "")
        if not directory or not document or not _real_digest(digest):
            raise ValueError("video_snapshot_pins_required")
        document_digest = os.environ.get(prefix + "_DOCUMENT_DIGEST", "")
        return cls(Path(directory), Path(document), digest, document_digest)


@dataclass(frozen=True)
class VerifiedVideo:
    variant: str
    model_version: str
    directory: Path
    weights_digest: str
    high_lora: Path
    low_lora: Path
    lora_digest: str
    high_lora_digest: str
    low_lora_digest: str


def _real_digest(digest: Any) -> bool:
    return (
        isinstance(digest, str)
        and DIGEST.fullmatch(digest) is not None
        and digest != "sha256:" + "0" * 64
    )


def _attested_document(pin: SnapshotPin) -> dict[str, Any]:
    """Hash and parse one bounded read, so the parsed bytes are the attested bytes."""
    with pin.document.open("rb") as handle:
        raw = handle.read(MAX_DOCUMENT_BYTES + 1)
    attested = "sha256:" + hashlib.sha256(raw).hexdigest()
    if (
        len(raw) > MAX_DOCUMENT_BYTES
        or not _real_digest(pin.document_digest)
        or not hmac.compare_digest(attested, pin.document_digest)
    ):
        raise ValueError("video_snapshot_document_attestation_mismatch")
    try:
        document = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, ValueError, RecursionError) as exc:
        raise ValueError("video_snapshot_document_invalid") from exc
    if not isinstance(document, dict) or json_depth(document) > MAX_JSON_DEPTH:
        raise ValueError("video_snapshot_document_invalid")
    return document


def _verified_snapshot(
    pin: SnapshotPin,
    candidate: str,
    *,
    max_bytes: int,
    evaluation_only: bool,
) -> tuple[dict[str, Any], dict[str, Any]]:
    if not _real_digest(pin.digest) or pin.directory.is_symlink() or pin.document.is_symlink():
        raise ValueError("video_snapshot_pins_invalid")
    if evaluation_only:
        document = _attested_document(pin)
    else:
        loaded, issues = load_snapshot_document(pin.document)
        if loaded is None or issues:
            raise ValueError("video_snapshot_document_invalid")
        document = loaded
    file_manifest_digest = document.get("fileManifestDigest")
    if (
        document.get("candidateId") != candidate
        or not document.get("snapshotId")
        or not _real_digest(file_manifest_digest)
        or not hmac.compare_digest(str(document.get("weightsDigest", "")), pin.digest)
    ):
        raise ValueError("video_snapshot_document_mismatch")
    ladder = verify_ladder(document)
    if evaluation_only:
        # The pod holds no signing key: signatures were verified off the pod for
        # exactly these document bytes, so only the chain's structure is rechecked.
        qualified = (
            not ladder.signature_verifiable
            and not ladder.structural_issues
            and ladder.provisional_state in EVALUATION_STATES
        )
    else:
        qualified = (
            ladder.signature_verifiable
            and not ladder.issues
            and ladder.verified_state == "approved_for_adaptation"
        )
    if not qualified:
        raise ValueError("video_snapshot_ladder_not_qualified")
    manifest, issues = validate_snapshot_digests(
        pin.directory, pin.digest, file_manifest_digest, max_total_bytes=max_bytes
    )
    if manifest is None or issues or manifest.get("revision") != document.get("immutableRevision"):
        raise ValueError("video_snapshot_digest_mismatch")
    return document, manifest


def _adapter_path(pin: SnapshotPin, manifest: dict[str, Any], candidate: str) -> Path:
    files = [row["path"] for row in manifest["files"] if row["path"].endswith(".safetensors")]
    if files != [VIDEO_ARTIFACTS[candidate].adapter_path]:
        raise ValueError("video_lora_variant_mismatch")
    return pin.directory / files[0]


def _verify_pipeline_index(directory: Path, layout: VideoArtifactLayout) -> None:
    index = directory / "model_index.json"
    if not index.is_file() or index.stat().st_size > 64 * 1024:
        raise ValueError("video_pipeline_index_missing_or_oversized")
    if inspect_video_document(layout, index.name, json.loads(index.read_bytes())):
        raise ValueError("video_pipeline_index_invalid")


def verify_video(
    variant: str,
    model_version: str,
    base: SnapshotPin,
    high: SnapshotPin,
    low: SnapshotPin,
    *,
    evaluation_only: bool = False,
) -> VerifiedVideo:
    if variant not in MODEL_PROFILES or not model_version.strip():
        raise ValueError("video_variant_not_qualified")
    if evaluation_only and any("RECEIPT_KEY" in name for name in os.environ):
        raise ValueError("video_evaluation_signing_key_present")
    base_candidate, lora_variant = MODEL_PROFILES[variant]
    base_document, _ = _verified_snapshot(
        base, base_candidate, max_bytes=MAX_SNAPSHOT_BYTES, evaluation_only=evaluation_only
    )
    _verify_pipeline_index(base.directory, VIDEO_ARTIFACTS[base_candidate])
    dependency = {
        key: base_document[key]
        for key in (
            "candidateId",
            "snapshotId",
            "immutableRevision",
            "weightsDigest",
            "fileManifestDigest",
        )
    }
    adapters = []
    for noise, pin in (("high", high), ("low", low)):
        candidate = f"wan-video-lora-{lora_variant}-{noise}"
        document, manifest = _verified_snapshot(
            pin,
            candidate,
            max_bytes=MAX_ADAPTER_BYTES,
            evaluation_only=evaluation_only,
        )
        if document.get("dependentOn") != dependency:
            raise ValueError("video_lora_dependency_mismatch")
        adapters.append(_adapter_path(pin, manifest, candidate))
    lora_digest = (
        "sha256:"
        + hashlib.sha256(
            canonicalize({"high": high.digest, "low": low.digest}).encode("utf-8")
        ).hexdigest()
    )
    return VerifiedVideo(
        variant,
        model_version,
        base.directory,
        base.digest,
        adapters[0],
        adapters[1],
        lora_digest,
        high.digest,
        low.digest,
    )


def disable_egress() -> None:
    """Refuse Python outbound network operations in the worker process."""

    def deny(event: str, _args: tuple[Any, ...]) -> None:
        if event in {
            "socket.connect",
            "socket.getaddrinfo",
            "socket.gethostbyname",
            "socket.gethostbyaddr",
            "socket.sendto",
            "socket.sendmsg",
        }:
            raise PermissionError("video_worker_egress_refused")

    sys.addaudithook(deny)
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "1"
    os.environ["HF_DATASETS_OFFLINE"] = "1"
    os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
    os.environ["CUBLAS_WORKSPACE_CONFIG"] = ":4096:8"


def _remaining(deadline_at: float) -> float:
    seconds = deadline_at - time.monotonic()
    if seconds <= 0:
        raise TimeoutError("video_deadline_exceeded")
    return seconds


def _image(raw: bytes):
    from PIL import Image

    with Image.open(io.BytesIO(raw), formats=["PNG"]) as image:
        if image.width * image.height > 1920 * 1080 or getattr(image, "n_frames", 1) != 1:
            raise ValueError("video_keyframe_dimensions_invalid")
        return image.convert("RGB")


def _tool(name: str) -> str:
    path = shutil.which(name)
    if path is None:
        raise ValueError(f"video_tool_missing:{name}")
    return str(Path(path).resolve())


def _mp4(frames: list, width: int, height: int, deadline_at: float) -> bytes:
    if len(frames) != FRAMES or any(frame.size != (width, height) for frame in frames):
        raise ValueError("video_frame_shape_invalid")
    with tempfile.TemporaryDirectory(prefix="aivo-shot-") as directory:
        path = Path(directory) / "shot.mp4"
        subprocess.run(  # noqa: S603 — fixed encoder arguments and a private output path
            [
                _tool("ffmpeg"),
                "-nostdin",
                "-loglevel",
                "error",
                "-f",
                "rawvideo",
                "-pix_fmt",
                "rgb24",
                "-s",
                f"{width}x{height}",
                "-r",
                str(FPS),
                "-i",
                "pipe:0",
                "-an",
                "-c:v",
                "libx264",
                "-preset",
                "fast",
                "-crf",
                "23",
                "-threads",
                "1",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                "-map_metadata",
                "-1",
                str(path),
            ],
            input=b"".join(frame.convert("RGB").tobytes() for frame in frames),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=_remaining(deadline_at),
            check=True,
        )
        if not 0 < path.stat().st_size <= MAX_ARTIFACT_BYTES:
            raise ValueError("video_encoded_size_invalid")
        return path.read_bytes()


class WanBackend:
    def __init__(self, snapshot: VerifiedVideo):
        self.snapshot = snapshot
        self.pipeline: Any = None
        self.torch: Any = None
        self.peak_memory = 0

    def load(self) -> None:
        import torch
        from diffusers import AutoencoderKLWan, WanImageToVideoPipeline, WanPipeline

        if not torch.cuda.is_available():
            raise RuntimeError("video_gpu_required")
        torch.use_deterministic_algorithms(True)
        pipeline_cls = (
            WanImageToVideoPipeline if self.snapshot.variant == "i2v-a14b" else WanPipeline
        )
        vae = AutoencoderKLWan.from_pretrained(
            str(self.snapshot.directory / "vae"),
            local_files_only=True,
            use_safetensors=True,
            torch_dtype=torch.float32,
        )
        pipeline = pipeline_cls.from_pretrained(
            str(self.snapshot.directory),
            vae=vae,
            local_files_only=True,
            use_safetensors=True,
            trust_remote_code=False,
            torch_dtype=torch.bfloat16,
        )
        for path, adapter_name, low_noise in (
            (self.snapshot.high_lora, "lightx2v-high", False),
            (self.snapshot.low_lora, "lightx2v-low", True),
        ):
            pipeline.load_lora_weights(
                str(path.parent),
                weight_name=path.name,
                adapter_name=adapter_name,
                load_into_transformer_2=low_noise,
                local_files_only=True,
                use_safetensors=True,
            )
        pipeline.set_adapters(["lightx2v-high", "lightx2v-low"], adapter_weights=[1.0, 1.0])
        # A14B contains two transformers. Keep their offloaded modules on the
        # host and move only the active component to this worker's one GPU.
        pipeline.enable_model_cpu_offload(gpu_id=0)
        pipeline.vae.enable_tiling()
        pipeline.set_progress_bar_config(disable=True)
        self.pipeline = pipeline
        self.torch = torch

    def render(self, request: dict[str, Any], keyframe: bytes | None, deadline_at: float) -> bytes:
        if self.pipeline is None:
            raise RuntimeError("video_worker_not_loaded")
        _remaining(deadline_at)
        width, height = (int(part) for part in request["resolution"].split("x"))
        options: dict[str, Any] = {}
        if keyframe is not None:
            options["image"] = _image(keyframe)

        def check_deadline(_pipeline, _index, _timestep, tensors):
            _remaining(deadline_at)
            return tensors

        torch = self.torch
        self.peak_memory = 0
        torch.cuda.reset_peak_memory_stats(0)
        try:
            with torch.inference_mode():
                result = self.pipeline(
                    prompt=request["prompt"],
                    negative_prompt=FIXED_NEGATIVE_PROMPT,
                    width=width,
                    height=height,
                    num_inference_steps=STEPS,
                    num_frames=FRAMES,
                    guidance_scale=1.0,
                    guidance_scale_2=1.0,
                    generator=torch.Generator(device="cuda:0").manual_seed(request["seed"]),
                    callback_on_step_end=check_deadline,
                    output_type="pil",
                    **options,
                )
            if len(result.frames) != 1:
                raise ValueError("video_result_count_invalid")
            return _mp4(result.frames[0], width, height, deadline_at)
        finally:
            self.peak_memory = torch.cuda.max_memory_allocated(0)


def self_check(backend: WanBackend, timeout_seconds: float = 300.0) -> dict[str, Any]:
    """Run the same fixed shot twice and verify the encoded frames and hash."""
    from PIL import Image, ImageDraw

    request = {
        "prompt": "Simple clay animation of a blue ball rolling down a wooden ramp. Plain backdrop.",
        "resolution": "832x480",
        "seed": 20261205,
    }
    keyframe = None
    if backend.snapshot.variant == "i2v-a14b":
        image = Image.new("RGB", (832, 480), "#eaf5f2")
        draw = ImageDraw.Draw(image)
        draw.polygon(((165, 180), (675, 420), (165, 420)), fill="#a67047")
        draw.ellipse((159, 125, 218, 184), fill="#2463ae")
        out = io.BytesIO()
        image.save(out, format="PNG")
        keyframe = out.getvalue()
    first = backend.render(request, keyframe, time.monotonic() + timeout_seconds)
    second = backend.render(request, keyframe, time.monotonic() + timeout_seconds)
    first_digest = hashlib.sha256(first).hexdigest()
    if first_digest != hashlib.sha256(second).hexdigest():
        raise ValueError("video_self_check_hash_unstable")
    probe = subprocess.run(  # noqa: S603 — fixed probe arguments, in-memory input
        [
            _tool("ffprobe"),
            "-v",
            "error",
            "-count_frames",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=nb_read_frames,width,height,r_frame_rate",
            "-of",
            "json",
            "-i",
            "pipe:0",
        ],
        input=first,
        capture_output=True,
        timeout=30,
        check=True,
    )
    (stream,) = json.loads(probe.stdout)["streams"]
    if (
        int(stream["nb_read_frames"]) != FRAMES
        or stream["width"] != 832
        or stream["height"] != 480
        or stream["r_frame_rate"] != f"{FPS}/1"
    ):
        raise ValueError("video_self_check_artifact_invalid")
    return {
        "status": "passed",
        "model": MODEL_ID,
        "variant": backend.snapshot.variant,
        "frames": FRAMES,
        "fps": FPS,
        "sha256": first_digest,
        "weights_digest": backend.snapshot.weights_digest,
        "lora_digest": backend.snapshot.lora_digest,
        "high_lora_digest": backend.snapshot.high_lora_digest,
        "low_lora_digest": backend.snapshot.low_lora_digest,
    }

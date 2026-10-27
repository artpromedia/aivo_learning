"""Offline-loaded owned ASR, TTS and image worker for model-serving-svc.

No checkpoint is downloaded at startup or request time. The operator mounts
a reviewed bundle and pins the manifest digest; the model gateway remains
responsible for workload authentication, qualification and serving ceilings.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import hmac
import io
import json
import os
import threading
import time
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool

MAX_REQUEST_BYTES = 8 * 1024 * 1024
MAX_AUDIO_SECONDS = 60
TASKS = {"aivo-asr": "transcription", "aivo-tts": "speech", "aivo-image": "image_generation"}


def verified_bundle(root: Path, expected_digest: str) -> tuple[dict, str]:
    if root.is_symlink():
        raise ValueError("media_symlink_refused")
    root = root.resolve()
    manifest_path = root / "media-manifest.json"
    raw = manifest_path.read_bytes()
    digest = "sha256:" + hashlib.sha256(raw).hexdigest()
    if not hmac.compare_digest(digest, expected_digest):
        raise ValueError("media_manifest_digest_mismatch")
    manifest = json.loads(raw)
    if (
        manifest.get("modelId") not in TASKS
        or not manifest.get("modelVersion")
        or not isinstance(manifest.get("files"), dict)
        or not manifest["files"]
    ):
        raise ValueError("media_manifest_invalid")
    if not isinstance(manifest.get("supportedLocales"), list) or not manifest["supportedLocales"]:
        raise ValueError("media_locales_required")
    actual = set()
    for file in root.rglob("*"):
        if file.is_symlink():
            raise ValueError("media_symlink_refused")
        if file.is_file() and file != manifest_path:
            actual.add(file.relative_to(root).as_posix())
    if actual != set(manifest["files"]):
        raise ValueError("media_unlisted_or_missing_file")
    for name, wanted in manifest["files"].items():
        path = (root / name).resolve()
        if not path.is_relative_to(root) or not path.is_file():
            raise ValueError("media_bundle_path_invalid")
        value = hashlib.sha256()
        with path.open("rb") as handle:
            while chunk := handle.read(1024 * 1024):
                value.update(chunk)
        if not hmac.compare_digest(value.hexdigest(), str(wanted).removeprefix("sha256:")):
            raise ValueError("media_bundle_file_tampered")
    return manifest, digest


class MediaWorker:
    def __init__(self, root: Path, expected_digest: str):
        self.root = root.resolve()
        self.manifest, self.digest = verified_bundle(self.root, expected_digest)
        self.lock = threading.Lock()
        self.backend: Any = None
        # Libraries also enforce offline operation, including any nested loader.
        os.environ["HF_HUB_OFFLINE"] = "1"
        os.environ["TRANSFORMERS_OFFLINE"] = "1"

    def identity(self):
        return {
            "modelId": self.manifest["modelId"],
            "modelVersion": self.manifest["modelVersion"],
            "artifactDigest": self.digest,
            "bundleDigest": self.digest,
        }

    def load(self):
        model_id = self.manifest["modelId"]
        if model_id == "aivo-asr":
            from faster_whisper import WhisperModel

            self.backend = WhisperModel(
                str(self.root / "model"),
                device=os.environ.get("AIVO_MEDIA_DEVICE", "cpu"),
                compute_type=os.environ.get("AIVO_ASR_COMPUTE_TYPE", "int8"),
                local_files_only=True,
            )
        elif model_id == "aivo-tts":
            from transformers import SpeechT5ForTextToSpeech, SpeechT5HifiGan, SpeechT5Processor

            processor = SpeechT5Processor.from_pretrained(
                str(self.root / "model"), local_files_only=True
            )
            model = SpeechT5ForTextToSpeech.from_pretrained(
                str(self.root / "model"), local_files_only=True, use_safetensors=True
            ).eval()
            vocoder = SpeechT5HifiGan.from_pretrained(
                str(self.root / "vocoder"), local_files_only=True, use_safetensors=True
            ).eval()
            self.backend = processor, model, vocoder
        else:
            import torch
            from diffusers import StableDiffusionPipeline

            self.backend = StableDiffusionPipeline.from_pretrained(
                str(self.root / "model"),
                local_files_only=True,
                use_safetensors=True,
                torch_dtype=torch.float32,
            )
            self.backend.to(os.environ.get("AIVO_MEDIA_DEVICE", "cpu"))
            if self.backend.safety_checker is None or self.backend.feature_extractor is None:
                raise ValueError("media_image_safety_checker_required")

    def invoke(self, body: dict, deadline: float | None = None) -> dict:
        model = self.manifest["modelId"]
        if self.backend is None:
            raise RuntimeError("media_worker_not_ready")
        if body.get("task") != TASKS[model]:
            raise ValueError("media_task_mismatch")
        locale = str(body.get("locale", "en")).split("-")[0].lower()
        if locale not in self.manifest["supportedLocales"]:
            raise ValueError("media_locale_not_qualified")
        if not self.lock.acquire(blocking=False):
            raise RuntimeError("media_worker_busy")
        try:
            if deadline is not None and time.monotonic() >= deadline:
                raise TimeoutError("media_deadline_exceeded")
            if model == "aivo-asr":
                output = self.transcribe(body, locale)
            elif model == "aivo-tts":
                output = self.speak(body)
            else:
                output = self.image(body, deadline)
            if deadline is not None and time.monotonic() >= deadline:
                raise TimeoutError("media_deadline_exceeded")
            return {**self.identity(), **output}
        finally:
            self.lock.release()

    def transcribe(self, body: dict, locale: str) -> dict:
        import av
        import numpy as np

        audio = body.get("audio", {})
        data = base64.b64decode(audio.get("base64", ""), validate=True)
        if not data or len(data) > 5 * 1024 * 1024:
            raise ValueError("media_audio_invalid")
        # Stop decoding at the duration ceiling; checking only after a full
        # decode lets a small, highly compressed upload exhaust memory/CPU.
        chunks = []
        count = 0
        resampler = av.AudioResampler(format="s16", layout="mono", rate=16000)
        with av.open(io.BytesIO(data)) as container:
            for frame in container.decode(audio=0):
                for output in resampler.resample(frame):
                    count += output.samples
                    if count > MAX_AUDIO_SECONDS * 16000:
                        raise ValueError("media_audio_duration_exceeded")
                    chunks.append(output.to_ndarray().reshape(-1).astype(np.float32) / 32768.0)
            for output in resampler.resample(None):
                count += output.samples
                if count > MAX_AUDIO_SECONDS * 16000:
                    raise ValueError("media_audio_duration_exceeded")
                chunks.append(output.to_ndarray().reshape(-1).astype(np.float32) / 32768.0)
        if not count:
            raise ValueError("media_audio_empty")
        samples = np.concatenate(chunks)
        segments, info = self.backend.transcribe(
            samples, language=locale, beam_size=1, vad_filter=True
        )
        text = " ".join(segment.text.strip() for segment in segments)
        if len(text) > 16000:
            raise ValueError("media_transcript_too_large")
        return {"text": text, "durationSeconds": info.duration}

    def speak(self, body: dict) -> dict:
        import numpy as np
        import soundfile as sf
        import torch

        processor, model, vocoder = self.backend
        text = body.get("prompt")
        if not isinstance(text, str) or not text.strip() or len(text) > 1000:
            raise ValueError("media_speech_text_invalid")
        voices = self.manifest.get("voices", {})
        file = voices.get(body.get("voice"))
        if not file or file not in self.manifest["files"]:
            raise ValueError("media_voice_not_qualified")
        embeddings = np.load(self.root / file, allow_pickle=False)
        if embeddings.shape != (1, 512) or not np.isfinite(embeddings).all():
            raise ValueError("media_speaker_embedding_invalid")
        inputs = processor(text=text, return_tensors="pt")
        if inputs["input_ids"].shape[-1] > 400:
            raise ValueError("media_speech_tokens_exceeded")
        with torch.inference_mode():
            wave = (
                model.generate_speech(
                    inputs["input_ids"], torch.from_numpy(embeddings).float(), vocoder=vocoder
                )
                .cpu()
                .numpy()
            )
        if len(wave) > MAX_AUDIO_SECONDS * 16000:
            raise ValueError("media_speech_duration_exceeded")
        buffer = io.BytesIO()
        if body.get("slowTalk") is True:
            import librosa

            wave = librosa.effects.time_stretch(wave, rate=0.8)
        if len(wave) > MAX_AUDIO_SECONDS * 16000:
            raise ValueError("media_speech_duration_exceeded")
        sf.write(buffer, wave, 16000, format="WAV", subtype="PCM_16")
        return {
            "audioBase64": base64.b64encode(buffer.getvalue()).decode(),
            "mimeType": "audio/wav",
        }

    def image(self, body: dict, deadline: float | None = None) -> dict:
        if self.backend.safety_checker is None or self.backend.feature_extractor is None:
            raise ValueError("media_image_safety_checker_required")
        prompt = body.get("prompt")
        if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > 4000:
            raise ValueError("media_image_prompt_invalid")

        def step_callback(_pipeline, _step, _timestep, tensors):
            if deadline is not None and time.monotonic() >= deadline:
                raise TimeoutError("media_deadline_exceeded")
            return tensors

        result = self.backend(
            prompt,
            height=512,
            width=512,
            num_inference_steps=25,
            callback_on_step_end=step_callback,
        )
        if result.nsfw_content_detected != [False]:
            raise ValueError("media_image_safety_denied_or_unknown")
        checker = {
            name: value
            for name, value in self.manifest["files"].items()
            if name.startswith("model/safety_checker/")
        }
        if not checker:
            raise ValueError("media_image_safety_files_missing")
        checker_digest = (
            "sha256:"
            + hashlib.sha256(
                json.dumps(checker, sort_keys=True, separators=(",", ":")).encode()
            ).hexdigest()
        )
        buffer = io.BytesIO()
        result.images[0].save(buffer, format="PNG")
        return {
            "imageBase64": base64.b64encode(buffer.getvalue()).decode(),
            "imageSafety": {"allowed": True, "checkerDigest": checker_digest},
        }


def build_app(worker: MediaWorker, runtime_token: str) -> FastAPI:
    if len(runtime_token) < 32:
        raise ValueError("media_runtime_token_required")
    app = FastAPI(docs_url=None, redoc_url=None)

    def authorized(request: Request):
        presented = request.headers.get("x-aivo-runtime-token", "")
        if not hmac.compare_digest(presented, runtime_token):
            raise HTTPException(401, "unauthorized")

    @app.get("/healthz")
    async def health(request: Request):
        authorized(request)
        if worker.backend is None:
            raise HTTPException(503, "media_worker_not_ready")
        return {"status": "ok", **worker.identity()}

    @app.post("/invoke")
    async def invoke(request: Request):
        authorized(request)
        data = bytearray()
        async for chunk in request.stream():
            data.extend(chunk)
            if len(data) > MAX_REQUEST_BYTES:
                raise HTTPException(413, "media_request_too_large")
        try:
            body = json.loads(data)
            if not isinstance(body, dict):
                raise ValueError("media_object_required")
            remaining_ms = float(request.headers.get("x-aivo-deadline-ms", "30000"))
            if not 0 < remaining_ms <= 60000:
                raise ValueError("media_deadline_invalid")
            return await run_in_threadpool(
                worker.invoke, body, time.monotonic() + remaining_ms / 1000
            )
        except TimeoutError:
            raise HTTPException(504, "media_deadline_exceeded") from None
        except RuntimeError:
            raise HTTPException(503, "media_worker_unavailable") from None
        except (ValueError, KeyError, TypeError):
            raise HTTPException(422, "media_request_or_artifact_invalid") from None

    return app


def main():
    import uvicorn

    parser = argparse.ArgumentParser()
    parser.add_argument("--bundle", required=True)
    parser.add_argument("--artifact-digest", required=True)
    parser.add_argument("--port", type=int, default=8091)
    args = parser.parse_args()
    worker = MediaWorker(Path(args.bundle), args.artifact_digest)
    worker.load()
    uvicorn.run(
        build_app(worker, os.environ.get("AIVO_MEDIA_RUNTIME_TOKEN", "")),
        host="0.0.0.0",
        port=args.port,
    )


if __name__ == "__main__":
    main()

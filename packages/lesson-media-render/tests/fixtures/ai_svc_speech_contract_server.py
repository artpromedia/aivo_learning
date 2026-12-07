"""Serve ai-svc's real `/api/ai/v1/speech/synthesize` route for the S9
contract test. Only the governed gateway call (`invoke_owned_media`) is
replaced: it returns a RIFF/WAVE clip and echoes the locale it was asked for
in a response header so the test can prove the language reached ai-svc.

usage: python ai_svc_speech_contract_server.py <ai-svc dir> <port>
"""

from __future__ import annotations

import io
import math
import struct
import sys
import wave
from pathlib import Path

sys.path.insert(0, str(Path(sys.argv[1]).resolve() / "src"))

import uvicorn  # noqa: E402
from fastapi import FastAPI, Request  # noqa: E402

from ai_svc.routes import speech_tts  # noqa: E402
from ai_svc.services.media_gateway import MediaOutput, MediaResult  # noqa: E402

SEEN: list[str] = []


def _wav(freq: float) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(16000)
        frames = b"".join(
            struct.pack("<h", int(8000 * math.sin(2 * math.pi * freq * i / 16000))) for i in range(4800)
        )
        out.writeframes(frames)
    return buf.getvalue()


async def _fake_invoke_owned_media(**kwargs):
    locale = kwargs["locale"]
    SEEN.append(locale)
    data = _wav(440.0 if locale == "en" else 523.0)
    return MediaResult(
        modality="speech",
        model="aivo-tts",
        provider="owned",
        receipt_id=f"contract-{locale}",
        cost_cents=1,
        input_bytes=0,
        input_chars=len(kwargs["text"]),
        output_bytes=len(data),
        duration_ms=300,
        output=MediaOutput(audio_bytes=data, language=locale, mime_type="audio/wav"),
    )


speech_tts.invoke_owned_media = _fake_invoke_owned_media

app = FastAPI()
app.include_router(speech_tts.router)


@app.middleware("http")
async def _echo_locale(request: Request, call_next):
    before = len(SEEN)
    response = await call_next(request)
    if len(SEEN) > before:
        response.headers["x-contract-gateway-locale"] = SEEN[-1]
    return response


@app.get("/healthz")
async def _healthz():
    return {"ok": True}


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=int(sys.argv[2]), log_level="warning")

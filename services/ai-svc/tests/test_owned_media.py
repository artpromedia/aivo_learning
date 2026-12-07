"""Transport contracts only: these fixtures do not qualify a real model."""

import asyncio
import base64
import hashlib
import json
from types import SimpleNamespace

import httpx
import pytest

from ai_svc.services import owned_media as media
from ai_svc.services.media_gateway import MediaEgressFailed

DIGEST = "sha256:" + "a" * 64
PNG = b"\x89PNG\r\n\x1a\nfixture-only"
WAV = b"RIFF" + b"\0" * 4 + b"WAVE" + b"fixture-only"


@pytest.fixture
def harness(monkeypatch):
    charges, receipts, calls = [], [], []

    async def check(_tenant):
        pass

    async def record(tenant, cost):
        charges.append((tenant, cost))

    monkeypatch.setattr(media, "get_ledger", lambda: SimpleNamespace(check=check, record=record))
    monkeypatch.setattr(media, "should_try_self_hosted", lambda model, tenant: True)
    monkeypatch.setattr(
        media, "gateway_auth_headers", lambda: ({"authorization": "Bearer fixture"}, None)
    )
    monkeypatch.setattr(media, "capacity_headers", lambda model, body, tenant, headers: headers)
    monkeypatch.setattr(media, "gateway_url", lambda: "https://owned.test")
    monkeypatch.setattr(media, "emit_media_receipt", lambda **kw: receipts.append(kw) or "receipt")
    monkeypatch.setenv("AIVO_MEDIA_SAFETY_MODEL_DIGEST", DIGEST)
    monkeypatch.setenv("AIVO_IMAGE_SAFETY_CHECKER_DIGEST", DIGEST)

    def response(request):
        model = request.url.path.split("/")[-2]
        body = json.loads(request.content)
        calls.append((model, body))
        if model == "aivo-safety":
            output = {
                "allowed": True,
                "policyVersion": "child-media/v1",
                "contentDigest": body["contentDigest"],
                "checks": dict.fromkeys(body["requiredChecks"], False),
            }
        elif model == "aivo-asr":
            output = {"text": "hello"}
        elif model == "aivo-tts":
            output = {"audioBase64": base64.b64encode(WAV).decode(), "language": "es-419"}
        else:
            output = {
                "imageBase64": base64.b64encode(PNG).decode(),
                "imageSafety": {"allowed": True, "checkerDigest": DIGEST},
            }
        return httpx.Response(
            200,
            json={
                "modelId": model,
                "deploymentId": "qualified-fixture",
                "artifactDigest": DIGEST,
                "runtimeArtifactDigest": DIGEST,
                "identityVerified": True,
                "output": output,
            },
        )

    return charges, receipts, calls, response


@pytest.mark.parametrize("modality", ["transcription", "speech", "image_generation"])
def test_owned_transport_checks_identity_safety_and_emits_only_accounting(modality, harness):
    charges, receipts, calls, response = harness
    result = asyncio.run(
        media.invoke_owned_media(
            modality=modality,
            tenant_id="tenant",
            purpose="fixture",
            audio_bytes=b"audio",
            text="an apple",
            transport=httpx.MockTransport(response),
        )
    )
    assert result.provider == "aivo-owned"
    assert charges == [("tenant", 1)] and len(receipts) == 1
    assert "an apple" not in json.dumps(receipts)
    if modality == "image_generation":
        assert [m for m, _ in calls] == ["aivo-safety", "aivo-image", "aivo-safety"]
        assert calls[-1][1]["contentDigest"] == "sha256:" + hashlib.sha256(PNG).hexdigest()
    elif modality == "speech":
        assert [m for m, _ in calls] == ["aivo-safety", "aivo-tts"]
        assert calls[-1][1]["locale"] == "en"
        assert result.output.language == "es-419"


@pytest.mark.parametrize("language", [None, "und", "es 419"])
def test_owned_speech_refuses_audio_with_an_unverified_language(language, harness):
    charges, receipts, _, response = harness

    def unverified(request):
        result = response(request)
        body = result.json()
        if body["modelId"] == "aivo-tts":
            body["output"]["language"] = language
        return httpx.Response(200, json=body)

    with pytest.raises(MediaEgressFailed) as error:
        asyncio.run(
            media.invoke_owned_media(
                modality="speech",
                tenant_id="tenant",
                purpose="fixture",
                text="Listo.",
                locale="es",
                transport=httpx.MockTransport(unverified),
            )
        )
    assert str(error.value.last_error) == "owned_media_speech_language_unverified"
    assert not charges and not receipts


@pytest.mark.parametrize(
    "failure",
    ["missing-check", "wrong-digest", "wrong-content", "identity", "unsafe-image", "redirect"],
)
def test_owned_media_never_serves_unknown_or_unsafe_output(failure, harness):
    charges, receipts, _, response = harness

    def invalid(request):
        result = response(request)
        body = result.json()
        model = body["modelId"]
        if failure == "redirect":
            return httpx.Response(302, headers={"location": "https://external.test"})
        if failure == "identity":
            body["runtimeArtifactDigest"] = "sha256:" + "b" * 64
        elif model == "aivo-safety":
            if failure == "missing-check":
                body["output"]["checks"].pop("violence")
            elif failure == "wrong-digest":
                body["artifactDigest"] = body["runtimeArtifactDigest"] = "sha256:" + "b" * 64
            elif failure == "wrong-content":
                body["output"]["contentDigest"] = DIGEST
        elif model == "aivo-image" and failure == "unsafe-image":
            body["output"]["imageSafety"]["allowed"] = False
        return httpx.Response(200, json=body)

    with pytest.raises(MediaEgressFailed):
        asyncio.run(
            media.invoke_owned_media(
                modality="image_generation",
                tenant_id="tenant",
                purpose="fixture",
                text="an apple",
                transport=httpx.MockTransport(invalid),
            )
        )
    assert not charges and not receipts


def test_absent_owned_binding_cannot_fall_back_to_a_vendor(harness, monkeypatch):
    monkeypatch.setattr(media, "should_try_self_hosted", lambda *_: False)
    with pytest.raises(MediaEgressFailed):
        asyncio.run(
            media.invoke_owned_media(
                modality="transcription",
                tenant_id="tenant",
                purpose="fixture",
                audio_bytes=b"audio",
            )
        )

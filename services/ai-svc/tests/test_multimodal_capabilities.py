"""C2C-004 — multimodal capability discovery.

The rule under test: everything in the payload is DETECTED or read from
enforced configuration — nothing is declared. A missing engine is an
UNAVAILABLE with its reason; a present engine reports its real version and
real language packs; hosted fallbacks disclose their vendor egress; voice
and camera carry their consent requirement.
"""
import pytest

from ai_svc.services import multimodal_capabilities as caps


@pytest.fixture(autouse=True)
def _fresh_cache():
    caps.reset_detection_cache_for_tests()
    yield
    caps.reset_detection_cache_for_tests()


def test_missing_engine_is_unavailable_with_a_reason(monkeypatch):
    monkeypatch.setattr(caps.shutil, "which", lambda _name: None)
    result = caps.detect_local_ocr()
    assert result["state"] == "UNAVAILABLE"
    assert result["reasonCodes"] == ["no-local-engine-installed"]


def test_present_engine_reports_its_real_version_and_language_packs(monkeypatch):
    monkeypatch.setattr(caps.shutil, "which", lambda _name: "/usr/bin/tesseract")

    def fake_run(cmd):
        if "--version" in cmd:
            return "tesseract 5.3.0\n  libgif 5.2.1"
        if "--list-langs" in cmd:
            return "List of available languages in ...\neng\nspa\nfra"
        return None

    monkeypatch.setattr(caps, "_run", fake_run)
    result = caps.detect_local_ocr()
    assert result["state"] == "AVAILABLE_LOCAL"
    assert result["engine"] == "tesseract"
    assert result["version"] == "tesseract 5.3.0"
    assert result["languagePacks"] == ["eng", "fra", "spa"]
    assert result["offlineCapable"] is True


def test_a_binary_that_cannot_report_its_version_is_not_a_capability(monkeypatch):
    monkeypatch.setattr(caps.shutil, "which", lambda _name: "/usr/bin/tesseract")
    monkeypatch.setattr(caps, "_run", lambda _cmd: None)
    result = caps.detect_local_ocr()
    assert result["state"] == "UNAVAILABLE"
    assert result["reasonCodes"] == ["engine-not-executable"]


def test_todays_honest_payload_shape(monkeypatch):
    # Simulate this deployment's reality: tesseract present, nothing else.
    def which(name):
        return "/usr/bin/tesseract" if name == "tesseract" else None

    monkeypatch.setattr(caps.shutil, "which", which)

    def fake_run(cmd):
        if "--version" in cmd:
            return "tesseract 5.3.0"
        if "--list-langs" in cmd:
            return "List of available languages\neng"
        return None

    monkeypatch.setattr(caps, "_run", fake_run)
    payload = caps.capabilities_payload()
    modalities = payload["modalities"]

    # OCR: real local engine; B08 — no hosted fallback in self_hosted_only.
    assert modalities["ocr"]["local"]["state"] == "AVAILABLE_LOCAL"
    assert modalities["ocr"]["hosted"]["egress"] is None
    assert modalities["ocr"]["consentPurpose"] == "camera-document-capture"

    # ASR: no local engine and (B08) no hosted whisper cascade either.
    assert modalities["asr"]["local"]["state"] == "UNAVAILABLE"
    assert modalities["asr"]["hosted"]["inUse"] is False
    assert modalities["asr"]["hosted"]["models"] == []
    assert modalities["asr"]["consentRequired"] is True
    assert modalities["asr"]["consentPurpose"] == "voice-capture"

    # TTS: nothing local, nothing hosted — the honest empty, not a
    # plausible-looking list.
    assert modalities["tts"]["local"]["state"] == "UNAVAILABLE"
    assert modalities["tts"]["hosted"]["inUse"] is False
    assert modalities["tts"]["hosted"]["egress"] is None

    # B08: self_hosted_only — no hosted vision vendor is in use, and vision is
    # self-hosted only once an operator binds an image-capable AIVO model.
    assert modalities["vision"]["hosted"] == {"inUse": False, "models": [], "egress": None}
    assert modalities["vision"]["selfHosted"] == {"inUse": False, "models": []}
    assert modalities["ocr"]["hosted"]["inUse"] is False
    assert modalities["asr"]["hosted"]["inUse"] is False

    assert payload["clientPolicy"] == "governed-apis-only-no-raw-runtimes"
    assert payload["observedAt"]


def test_local_engines_light_up_when_actually_installed(monkeypatch):
    # The day piper ships in the image, detection reports it — no code
    # change, no declaration.
    def which(name):
        return f"/usr/bin/{name}" if name == "piper" else None

    monkeypatch.setattr(caps.shutil, "which", which)
    monkeypatch.setattr(caps, "_run", lambda _cmd: "piper 1.2.0")
    result = caps._detect_absent("tts", ("piper", "espeak-ng", "espeak"))
    assert result["state"] == "AVAILABLE_LOCAL"
    assert result["engine"] == "piper"
    assert result["version"] == "piper 1.2.0"


def test_the_real_environment_detection_does_not_crash():
    # Unmocked smoke: whatever this machine actually has, the payload is
    # well-formed and every modality lands in a defined state.
    payload = caps.capabilities_payload()
    for name in ("ocr", "vision", "asr", "tts"):
        assert payload["modalities"][name]["local"]["state"] in {
            "AVAILABLE_LOCAL",
            "UNAVAILABLE",
        }


def test_gateway_error_reason_names_the_cause_and_redacts_keys():
    # The certify run reduced "credentials rejected" to gateway_error:Exception.
    from ai_svc.services.gateway_error import gateway_error_reason

    exc = Exception("All models failed. Last error: AuthenticationError x")
    assert (
        gateway_error_reason(exc)
        == "gateway_error:Exception:All models failed. Last error: AuthenticationError x"
    )
    # Empty message keeps the bare-class contract.
    assert gateway_error_reason(TimeoutError()) == "gateway_error:TimeoutError"
    # Anything key-shaped never reaches a log or an eval evidence file.
    leaked = Exception("401 for key sk-ant-abcdefgh1234567890")
    assert "sk-ant" not in gateway_error_reason(leaked)
    assert "sk-***" in gateway_error_reason(leaked)
    # Long provider dumps are truncated, not forwarded wholesale.
    assert len(gateway_error_reason(Exception("x " * 500))) < 260

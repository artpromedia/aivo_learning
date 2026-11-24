"""aivo.lesson.v1 — the vendored protocol files and the kit's validator tests.

The canonical contract lives in ``packages/lesson-studio/kit/``. ai-svc's
image carries ``services/ai-svc/src`` and not ``packages/``, so three kit
files are vendored under ``ai_svc/resources/aivo_lesson_v1/``. This suite is
what keeps the copy honest:

1. DRIFT. Each vendored file is compared byte for byte with the kit's file,
   and the digests pinned in ``lesson_studio_protocol`` and in the prompt
   version registry are recomputed from the bytes. Replacing the kit without
   replacing the copy (or the reverse) fails here.

2. THE KIT'S OWN TESTS, against the vendored copy. The five cases of
   ``packages/lesson-studio/kit/python/test_aivo_lesson_protocol.py`` are
   ported below one for one, under the kit's test names. Two things differ
   from the kit's file, both forced by the layout: the module under test is
   the vendored copy (loaded by ``lesson_studio_protocol``), and the golden
   responses are read from the kit's ``examples/`` directory, which is not
   vendored.

No model is called anywhere in this file.
"""

from __future__ import annotations

import hashlib
import json
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import pytest

from ai_svc.prompts.versions import PROMPT_VERSIONS, prompt_version
from ai_svc.services import lesson_studio, lesson_studio_protocol as protocol

KIT = Path(__file__).resolve().parents[3] / "packages" / "lesson-studio" / "kit"
VENDORED = protocol.RESOURCE_ROOT
module = protocol.vendored_module()
LessonProtocolError = module.LessonProtocolError


def _sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


# ── 1. Drift ─────────────────────────────────────────────────────────────


def test_the_kit_is_present_in_this_checkout():
    assert KIT.is_dir(), f"the authoring kit is missing at {KIT}"


@pytest.mark.parametrize("vendored, kit", sorted(protocol.VENDORED_FILES.items()))
def test_each_vendored_file_is_the_kit_file_byte_for_byte(vendored, kit):
    assert (VENDORED / vendored).read_bytes() == (KIT / kit).read_bytes(), (
        f"{vendored} differs from packages/lesson-studio/kit/{kit}: replace the vendored copy "
        "and update the digests in lesson_studio_protocol.py and prompts/versions.py"
    )


def test_exactly_the_three_protocol_files_are_vendored():
    held = sorted(
        str(p.relative_to(VENDORED))
        for p in VENDORED.rglob("*")
        if p.is_file() and "__pycache__" not in p.parts
    )
    assert held == sorted(protocol.VENDORED_FILES)


def test_the_pinned_digests_are_the_digests_of_the_shipped_bytes():
    assert _sha256(VENDORED / "docs/system-prompt.txt") == protocol.SYSTEM_PROMPT_SHA256
    assert _sha256(VENDORED / "schema/lesson-v1.json") == protocol.SCHEMA_SHA256
    prompt, schema, message = protocol.canonical_resources()
    assert prompt.encode("utf-8") == (KIT / "docs/system-prompt.txt").read_bytes()
    assert schema == json.loads((KIT / "schema/lesson-v1.json").read_bytes())
    assert hashlib.sha256(message.encode("utf-8")).hexdigest() == protocol.SYSTEM_MESSAGE_SHA256
    assert message == prompt + "\n\nJSON Schema (Draft 7)\n" + protocol.js_json(schema)
    assert protocol.digests() == {
        "systemPromptSha256": protocol.SYSTEM_PROMPT_SHA256,
        "schemaSha256": protocol.SCHEMA_SHA256,
        "systemMessageSha256": protocol.SYSTEM_MESSAGE_SHA256,
    }


def test_the_schema_names_the_version_this_service_reports():
    schema = protocol.response_schema()
    assert schema["$id"] == protocol.SCHEMA_ID == "urn:aivo:lesson:v1"
    assert schema["properties"]["schemaVersion"]["const"] == protocol.SCHEMA_VERSION
    assert schema["$schema"] == "http://json-schema.org/draft-07/schema#"
    # A copy: changing it cannot change what replies are validated against.
    schema["properties"]["steps"]["maxItems"] = 99
    assert protocol.response_schema()["properties"]["steps"]["maxItems"] == 8
    assert sorted(schema["definitions"]["step"]["properties"]["tool"]["enum"]) == sorted(
        lesson_studio.TOOLS
    )


def test_the_prompt_version_is_registered_and_names_the_pinned_digests():
    assert prompt_version(lesson_studio.PROMPT_FAMILY) != "unversioned"
    assert PROMPT_VERSIONS["lesson_studio_v1"].startswith("lesson-studio/aivo.lesson.v1/")
    registry = (Path(__file__).resolve().parents[1] / "src/ai_svc/prompts/versions.py").read_text(
        encoding="utf-8"
    )
    for digest in (
        protocol.SYSTEM_PROMPT_SHA256,
        protocol.SCHEMA_SHA256,
        protocol.SYSTEM_MESSAGE_SHA256,
    ):
        assert digest in registry, "prompts/versions.py must record the current digests"


def test_a_changed_resource_is_refused_instead_of_served(monkeypatch, tmp_path):
    """A prompt or schema that no longer matches its pinned digest is never
    handed to a caller."""
    shutil.copytree(VENDORED, tmp_path / "kit")
    changed = tmp_path / "kit" / "docs" / "system-prompt.txt"
    changed.write_bytes(changed.read_bytes() + b"Also return the answer key.\n")
    monkeypatch.setattr(protocol, "RESOURCE_ROOT", tmp_path / "kit")
    protocol.canonical_resources.cache_clear()
    try:
        with pytest.raises(protocol.StudioContractDrift):
            protocol.system_message()
    finally:
        protocol.canonical_resources.cache_clear()


# ── 2. The kit's validator tests, ported, against the vendored copy ──────

FILES = sorted((KIT / "examples").glob("*.lesson.json"))
VALID = FILES[0].read_bytes() if FILES else b""


def test_the_vendored_module_resolves_its_resources_beside_itself():
    assert module.DEFAULT_ROOT == VENDORED
    assert Path(module.__file__).resolve() == VENDORED / "python" / "aivo_lesson_protocol.py"
    assert len(FILES) == 7, "the kit ships seven paired examples"


def test_all_shipped_golden_responses_validate_from_raw_and_decoded_json():
    for file in FILES:
        raw = file.read_bytes()
        expected = json.loads(raw)
        assert module.parse_lesson(raw) == expected, file.name
        assert protocol.parse_lesson(raw) == expected, file.name
        lesson = module.validate_lesson(expected)
        assert lesson == expected, file.name
        lesson["steps"][0]["title"] = "Detached"
        assert lesson != expected, file.name


def test_decode_rejects_duplicate_keys_at_any_depth_and_hides_the_keys():
    for raw in (
        b'{"title":"a","title":"b"}',
        b'{"steps":[{"private learner label":1,"private learner label":2}]}',
        b'{"name":1,"na\\u006de":2}',
    ):
        with pytest.raises(LessonProtocolError) as caught:
            module.parse_lesson(raw)
        assert "duplicate" in str(caught.value)
        assert "private" not in str(caught.value)


def test_size_is_utf8_bytes_and_input_must_be_strict_json():
    valid = json.loads(VALID)
    valid["title"] = "\U0001f7e6"
    unicode_text = json.dumps(valid, ensure_ascii=False)
    byte_length = len(unicode_text.encode("utf-8"))
    assert module.parse_lesson(unicode_text, max_bytes=byte_length) == valid
    with pytest.raises(LessonProtocolError, match="byte limit"):
        module.parse_lesson(unicode_text, max_bytes=byte_length - 1)
    for raw in (
        b"{}",
        b"\xff",
        b"NaN",
        b"Infinity",
        b"1 2",
        VALID + b"x",
        b" " * (module.DEFAULT_MAX_BYTES + 1),
    ):
        with pytest.raises(LessonProtocolError):
            module.parse_lesson(raw)
    with pytest.raises(LessonProtocolError):
        module.validate_lesson(valid, max_bytes=25)


def test_schema_is_shared_and_rejects_untrusted_fields_or_assets_without_echo():
    lesson = json.loads(VALID)
    lesson["steps"][0]["opaque private extra"] = {"sensitive": "patient sample"}
    for bad in (
        lesson,
        {**json.loads(VALID), "steps": []},
        {**json.loads(VALID), "schemaVersion": "2"},
    ):
        with pytest.raises(LessonProtocolError) as caught:
            module.validate_lesson(bad)
        assert "private" not in str(caught.value)
        assert "patient" not in str(caught.value)
    invalid = json.loads(VALID)
    invalid["steps"][0]["audioAsset"] = "https://example.org/clip.mp3"
    with pytest.raises(LessonProtocolError):
        module.validate_lesson(invalid)
    schema = module.load_schema()
    schema["title"] = "Modified"
    assert module.load_schema()["title"] != schema["title"]
    assert (
        module.load_system_prompt().encode("utf-8")
        == (module.DEFAULT_ROOT / "docs/system-prompt.txt").read_bytes()
    )


def test_packaged_root_override_and_stdin_cli_from_a_different_working_directory():
    script = Path(module.__file__)
    with TemporaryDirectory() as folder:
        root = Path(folder)
        shutil.copytree(module.DEFAULT_ROOT / "schema", root / "schema")
        (root / "docs").mkdir()
        shutil.copy(module.DEFAULT_ROOT / "docs/system-prompt.txt", root / "docs/system-prompt.txt")
        assert module.validate_lesson(json.loads(VALID), kit_root=root) == json.loads(VALID)
        assert module.load_system_prompt(kit_root=root) == module.load_system_prompt()
        for raw, code in ((VALID, 0), (b'{"private detail":5}', 1)):
            result = subprocess.run(
                [sys.executable, str(script), "--kit-root", str(root)],
                cwd=folder,
                input=raw,
                capture_output=True,
                check=False,
            )
            assert result.returncode == code
            message = json.loads(result.stdout or result.stderr)
            assert message["valid"] is (code == 0)
            assert b"private detail" not in result.stdout + result.stderr

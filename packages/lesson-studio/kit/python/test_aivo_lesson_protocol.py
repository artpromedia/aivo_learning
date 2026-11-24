"""Run with: python -m unittest discover -s model-kit/python -p 'test_*.py'."""

import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

from aivo_lesson_protocol import (
    DEFAULT_MAX_BYTES,
    DEFAULT_ROOT,
    LessonProtocolError,
    load_schema,
    load_system_prompt,
    parse_lesson,
    validate_lesson,
)


class ProtocolTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.files = sorted((DEFAULT_ROOT / "examples").glob("*.lesson.json"))
        if not cls.files:
            raise AssertionError("No shipped golden lesson responses found.")
        cls.valid = cls.files[0].read_bytes()

    def test_all_shipped_golden_responses_validate_from_raw_and_decoded_json(self):
        for file in self.files:
            with self.subTest(file=file.name):
                raw = file.read_bytes()
                expected = json.loads(raw)
                self.assertEqual(parse_lesson(raw), expected)
                lesson = validate_lesson(expected)
                self.assertEqual(lesson, expected)
                lesson["steps"][0]["title"] = "Detached"
                self.assertNotEqual(lesson, expected)

    def test_decode_rejects_duplicate_keys_at_any_depth_and_hides_the_keys(self):
        for raw in (
            b'{"title":"a","title":"b"}',
            b'{"steps":[{"private learner label":1,"private learner label":2}]}',
            b'{"name":1,"na\\u006de":2}',
        ):
            with self.subTest(raw=raw), self.assertRaises(LessonProtocolError) as caught:
                parse_lesson(raw)
            self.assertIn("duplicate", str(caught.exception))
            self.assertNotIn("private", str(caught.exception))

    def test_size_is_utf8_bytes_and_input_must_be_strict_json(self):
        valid = json.loads(self.valid)
        valid["title"] = "🟦"
        unicode_text = json.dumps(valid, ensure_ascii=False)
        byte_length = len(unicode_text.encode("utf-8"))
        self.assertEqual(parse_lesson(unicode_text, max_bytes=byte_length), valid)
        with self.assertRaisesRegex(LessonProtocolError, "byte limit"):
            parse_lesson(unicode_text, max_bytes=byte_length - 1)
        for raw in (b"{}", b"\xff", b"NaN", b"Infinity", b"1 2", self.valid+b"x", b" "*(DEFAULT_MAX_BYTES+1)):
            with self.subTest(raw=raw[:10]), self.assertRaises(LessonProtocolError):
                parse_lesson(raw)
        with self.assertRaises(LessonProtocolError):
            validate_lesson(valid, max_bytes=25)

    def test_schema_is_shared_and_rejects_untrusted_fields_or_assets_without_echo(self):
        lesson = json.loads(self.valid)
        lesson["steps"][0]["opaque private extra"] = {"sensitive": "patient sample"}
        for bad in (
            lesson,
            {**json.loads(self.valid), "steps": []},
            {**json.loads(self.valid), "schemaVersion": "2"},
        ):
            with self.assertRaises(LessonProtocolError) as caught:
                validate_lesson(bad)
            self.assertNotIn("private", str(caught.exception))
            self.assertNotIn("patient", str(caught.exception))
        invalid = json.loads(self.valid)
        invalid["steps"][0]["audioAsset"] = "https://example.org/clip.mp3"
        with self.assertRaises(LessonProtocolError):
            validate_lesson(invalid)
        schema = load_schema()
        schema["title"] = "Modified"
        self.assertNotEqual(load_schema()["title"], schema["title"])
        self.assertEqual(load_system_prompt().encode("utf-8"),(DEFAULT_ROOT/"docs/system-prompt.txt").read_bytes())

    def test_packaged_root_override_and_stdin_cli_from_a_different_working_directory(self):
        module = Path(__file__).with_name("aivo_lesson_protocol.py")
        with TemporaryDirectory() as folder:
            root = Path(folder)
            shutil.copytree(DEFAULT_ROOT/"schema", root/"schema")
            (root/"docs").mkdir()
            shutil.copy(DEFAULT_ROOT/"docs/system-prompt.txt", root/"docs/system-prompt.txt")
            self.assertEqual(validate_lesson(json.loads(self.valid),kit_root=root),json.loads(self.valid))
            self.assertEqual(load_system_prompt(kit_root=root),load_system_prompt())
            for raw, code in ((self.valid,0),(b'{"private detail":5}',1)):
                result = subprocess.run([sys.executable,str(module),"--kit-root",str(root)],cwd=folder,input=raw,capture_output=True)
                self.assertEqual(result.returncode, code)
                message = json.loads(result.stdout or result.stderr)
                self.assertIs(message["valid"],code==0)
                self.assertNotIn(b"private detail",result.stdout+result.stderr)


if __name__ == "__main__":
    unittest.main()

"""Validate generated AIVO lesson content at a Python provider boundary.

Requires Python 3.10+ and jsonschema>=4.20. No HTTP, JS, model, or credentials.
Use parse_lesson on raw replies to detect duplicate object keys before decoding.
"""

from __future__ import annotations

import argparse
from copy import deepcopy
from functools import lru_cache
from itertools import islice
import json
from pathlib import Path
import sys
from typing import Any

from jsonschema import Draft7Validator

DEFAULT_MAX_BYTES = 1024 * 1024
DEFAULT_ROOT = Path(__file__).resolve().parent.parent


class LessonProtocolError(ValueError):
    """Safe to log without recording learner or model text."""

    def __init__(self, *issues: str):
        self.issues = tuple(issues)
        super().__init__(" ".join(issues))


def _root(kit_root: str | Path | None) -> Path:
    return DEFAULT_ROOT if kit_root is None else Path(kit_root).resolve()


@lru_cache(maxsize=8)
def _validator(root: Path) -> Draft7Validator:
    document = json.loads((root / "schema" / "lesson-v1.json").read_text("utf-8"))
    Draft7Validator.check_schema(document)
    return Draft7Validator(document)


def load_schema(*, kit_root: str | Path | None = None) -> dict:
    """Read the shipped schema. Modifying the returned copy cannot affect validation."""
    return deepcopy(_validator(_root(kit_root)).schema)


def load_system_prompt(*, kit_root: str | Path | None = None) -> str:
    """Exact canonical system text. Caller supplies an already-redacted user message."""
    return (_root(kit_root) / "docs" / "system-prompt.txt").read_bytes().decode("utf-8")


def _bounded(max_bytes: int) -> None:
    if type(max_bytes) is not int or max_bytes <= 0:
        raise ValueError("max_bytes must be a positive integer.")


def _size_error() -> LessonProtocolError:
    return LessonProtocolError("Model response exceeds the configured byte limit.")


def _issue(error) -> str:
    path = "$"
    for segment in error.absolute_path:
        # Declared schema properties are the only possible string path segments.
        # additionalProperties failures report the containing object.
        path += f"[{segment}]" if isinstance(segment, int) else f".{segment}"
    return f"{path} failed {error.validator}."


def _validate(decoded: Any, root: Path) -> dict:
    try:
        issues = tuple(_issue(e) for e in islice(_validator(root).iter_errors(decoded), 8))
    except (TypeError, RecursionError, OverflowError):
        raise LessonProtocolError("Response is not a supported JSON value.") from None
    if issues:
        raise LessonProtocolError(*issues)
    return deepcopy(decoded)


def validate_lesson(
    decoded: Any, *, kit_root: str | Path | None = None, max_bytes: int = DEFAULT_MAX_BYTES
) -> dict:
    """Validate decoded JSON content. For raw replies, parse_lesson also checks duplicate keys."""
    _bounded(max_bytes)
    try:
        encoder = json.JSONEncoder(ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        total = 0
        for chunk in encoder.iterencode(decoded):
            total += len(chunk.encode("utf-8"))
            if total > max_bytes:
                raise _size_error()
    except LessonProtocolError:
        raise
    except (TypeError, ValueError, UnicodeError, RecursionError, OverflowError):
        raise LessonProtocolError("Response is not a supported JSON value.") from None
    return _validate(decoded, _root(kit_root))


def _unique_object(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise LessonProtocolError("Model response contains a duplicate JSON property.")
        obj[key] = value
    return obj


def _reject_constant(_value):
    raise LessonProtocolError("Model response contains a non-JSON number.")


def parse_lesson(
    raw: str | bytes, *, kit_root: str | Path | None = None, max_bytes: int = DEFAULT_MAX_BYTES
) -> dict:
    """Validate size, strict UTF-8 JSON, duplicate keys, and the full versioned schema."""
    _bounded(max_bytes)
    if not isinstance(raw, (str, bytes)):
        raise LessonProtocolError("Model response must be UTF-8 JSON.")
    if len(raw) > max_bytes:
        raise _size_error()
    try:
        if isinstance(raw, bytes):
            raw = raw.decode("utf-8", errors="strict")
        elif len(raw.encode("utf-8")) > max_bytes:
            raise _size_error()
        decoded = json.loads(raw, object_pairs_hook=_unique_object, parse_constant=_reject_constant)
    except LessonProtocolError:
        raise
    except (ValueError, UnicodeError, RecursionError):
        raise LessonProtocolError("Model response must be valid UTF-8 JSON.") from None
    return _validate(decoded, _root(kit_root))


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate a raw AIVO model response from standard input.")
    parser.add_argument("--kit-root", type=Path, help="Directory containing schema/ and docs/.")
    parser.add_argument("--max-bytes", type=int, default=DEFAULT_MAX_BYTES)
    args = parser.parse_args()
    try:
        _bounded(args.max_bytes)
        raw = sys.stdin.buffer.read(args.max_bytes + 1)
        lesson = parse_lesson(raw, kit_root=args.kit_root, max_bytes=args.max_bytes)
    except (LessonProtocolError, ValueError) as exc:
        print(json.dumps({"valid": False, "issues": [str(exc)]}), file=sys.stderr)
        return 1
    print(json.dumps({"valid": True, "stepCount": len(lesson["steps"])}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

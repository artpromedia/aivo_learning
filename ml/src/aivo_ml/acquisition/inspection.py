"""Metadata inspection — config/tokenizer/processor/generation JSON gates.

Runs AFTER bytes are staged and BEFORE a snapshot is accepted. Every JSON
document in the staged snapshot must parse, fit the policy's JSON size
ceiling, and be free of remote-code requirements:

  * ``auto_map`` anywhere in config/tokenizer/processor JSON means the
    repo expects its own Python classes — an unreviewed custom
    architecture/tokenizer/processor. REFUSED.
  * any key or value requiring ``trust_remote_code`` — REFUSED (the
    constant is False and not configurable; see policy.TRUST_REMOTE_CODE).
  * ``custom_pipelines`` — REFUSED (unreviewed plugin code).
  * a config.json without a ``model_type`` cannot be loaded by a stock
    transformers class without custom code — REFUSED.
  * tokenizer files pointing at non-standard tokenizer classes outside
    the reviewed set are flagged for review.

Stdlib-only; issue-list convention (empty list = acceptable).
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

#: JSON files that get the deep remote-code inspection when present.
INSPECTED_JSON_FILES: tuple[str, ...] = (
    "config.json",
    "tokenizer_config.json",
    "generation_config.json",
    "processor_config.json",
    "preprocessor_config.json",
    "special_tokens_map.json",
    "chat_template.json",
)

#: Keys whose PRESENCE means the repo requires unreviewed custom code.
REMOTE_CODE_KEYS: tuple[str, ...] = ("auto_map", "custom_pipelines")

#: Tokenizer classes a stock transformers install provides; anything else
#: is flagged (not silently accepted) for human review.
REVIEWED_TOKENIZER_CLASSES: tuple[str, ...] = (
    "PreTrainedTokenizer",
    "PreTrainedTokenizerFast",
    "LlamaTokenizer",
    "LlamaTokenizerFast",
    "Qwen2Tokenizer",
    "Qwen2TokenizerFast",
    "GPT2Tokenizer",
    "GPT2TokenizerFast",
    # CC-29: transformers v5's generic fast tokenizer class (the pinned
    # mistralai/Ministral-3-8B-Instruct-2512 revision declares it). It is a
    # stock class over the `tokenizers` library — no custom code.
    "TokenizersBackend",
)


def _find_keys(payload: Any, targets: tuple[str, ...], path: str = "$") -> list[str]:
    """Every location where a target key appears, anywhere in the tree."""
    hits: list[str] = []
    if isinstance(payload, dict):
        for key, value in payload.items():
            if key in targets:
                hits.append(f"{path}.{key}")
            hits.extend(_find_keys(value, targets, f"{path}.{key}"))
    elif isinstance(payload, list):
        for i, value in enumerate(payload):
            hits.extend(_find_keys(value, targets, f"{path}[{i}]"))
    return hits


def _find_trust_remote_code(payload: Any, path: str = "$") -> list[str]:
    """Every location that sets or requires trust_remote_code truthily."""
    hits: list[str] = []
    if isinstance(payload, dict):
        for key, value in payload.items():
            if key == "trust_remote_code" and bool(value):
                hits.append(f"{path}.{key}")
            hits.extend(_find_trust_remote_code(value, f"{path}.{key}"))
    elif isinstance(payload, list):
        for i, value in enumerate(payload):
            hits.extend(_find_trust_remote_code(value, f"{path}[{i}]"))
    return hits


#: Nesting ceiling for any inspected JSON document (CC-10). config /
#: tokenizer / index documents are shallow; a deeply nested document is
#: either corrupt or crafted to exhaust a recursive parser — refused.
MAX_JSON_DEPTH = 32


def json_depth(payload: Any, depth: int = 0) -> int:
    """Nesting depth of a parsed JSON value (scalars = 0)."""
    if isinstance(payload, dict):
        return max([depth + 1] + [json_depth(v, depth + 1) for v in payload.values()])
    if isinstance(payload, list):
        return max([depth + 1] + [json_depth(v, depth + 1) for v in payload])
    return depth


def load_json_guarded(path: Path, max_bytes: int) -> tuple[Any | None, list[str]]:
    """Parse one JSON file under a size AND nesting ceiling. (payload, issues).

    Symlinks are refused before the read — an inspected document must be
    a regular file inside the staged snapshot.
    """
    if path.is_symlink():
        return None, [f"json-symlink-refused:{path.name}"]
    size = path.stat().st_size
    if size > max_bytes:
        return None, [f"json-too-large:{path.name}:{size}>{max_bytes}"]
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except UnicodeDecodeError as exc:
        return None, [f"json-not-utf8:{path.name}: {exc.reason}"]
    except json.JSONDecodeError as exc:
        return None, [f"json-invalid:{path.name}: line {exc.lineno}: {exc.msg}"]
    except RecursionError:
        return None, [f"json-too-deep:{path.name}: nesting exceeds the parser"]
    if json_depth(payload) > MAX_JSON_DEPTH:
        return None, [f"json-too-deep:{path.name}: nesting>{MAX_JSON_DEPTH}"]
    return payload, []


def inspect_json_document(
    name: str,
    payload: Any,
    *,
    require_model_type: bool = True,
    tokenizer_classes: tuple[str, ...] = REVIEWED_TOKENIZER_CLASSES,
) -> list[str]:
    """Remote-code / custom-code gates for one parsed JSON document."""
    issues: list[str] = []
    for hit in _find_keys(payload, REMOTE_CODE_KEYS):
        issues.append(
            f"remote-code-required:{name}:{hit}: unreviewed custom "
            "architecture/tokenizer/processor code is refused"
        )
    for hit in _find_trust_remote_code(payload):
        issues.append(
            f"trust-remote-code-required:{name}:{hit}: trust_remote_code is "
            "False by constant and never configurable"
        )
    base = name.rsplit("/", 1)[-1]
    if require_model_type and base == "config.json" and isinstance(payload, dict):
        model_type = payload.get("model_type")
        if not isinstance(model_type, str) or not model_type.strip():
            issues.append(
                "config-missing-model-type:config.json: a config without "
                "model_type needs custom code to load — refused"
            )
    if base == "tokenizer_config.json" and isinstance(payload, dict):
        cls = payload.get("tokenizer_class")
        if isinstance(cls, str) and cls and cls not in tokenizer_classes:
            issues.append(
                f"unreviewed-tokenizer-class:{cls}: not in the reviewed set — "
                "requires human review before adaptation"
            )
    return issues


def inspect_snapshot_metadata(directory: Path, max_json_bytes: int) -> list[str]:
    """Inspect every staged JSON document. Issue list; empty = acceptable.

    ALL ``*.json`` files must parse and fit the ceiling; the files in
    INSPECTED_JSON_FILES additionally get the remote-code inspection.
    """
    directory = Path(directory)
    issues: list[str] = []
    for path in sorted(directory.rglob("*.json")):
        if not path.is_file():
            continue
        rel = path.relative_to(directory).as_posix()
        payload, load_issues = load_json_guarded(path, max_json_bytes)
        issues.extend(load_issues)
        if payload is None:
            continue
        if path.name in INSPECTED_JSON_FILES:
            issues.extend(inspect_json_document(rel, payload))
    return issues

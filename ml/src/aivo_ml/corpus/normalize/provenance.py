"""Provenance hooks (CC-25): raw-byte verification, content-addressed
ids, derived-version ids, document-text assembly, output verification
and reproducible run diffs.

The invariants these functions carry:

  * a normalized record maps back to EXACT approved bytes — the pipeline
    only reads an object after ``verify_raw_object`` proved its sha256,
    and the same digest is stamped on every record;
  * a unit id is a function of (kind, raw digest, locator, content), so
    two runs over the same bytes with the same parsers mint the same ids;
  * a derived-version id is a function of every version that shapes the
    output (pipeline, schema, parsers, detectors, config) and of the
    inputs (snapshot manifest digest, source-card ledger digest) — a
    parser bump yields a NEW derived version, never an overwrite;
  * ``diff_runs`` compares two runs by STABLE locator identity (raw
    digest + item path + offsets + kind) so a content change shows as
    "changed" rather than as one removal plus one addition.
"""

from __future__ import annotations

import hashlib
import json
import unicodedata
from collections.abc import Callable, Sequence
from pathlib import Path
from typing import Any

from .parsers.base import ParsedBlock, ParsedDocument
from .schemas import (
    Detector,
    Locator,
    ParserIdentity,
    canonical_json,
    digest_of,
    record_issues,
    unit_schema_name,
)

BLOCK_SEPARATOR = "\n\n"


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def text_sha256(text: str) -> str:
    return sha256_hex(text.encode("utf-8"))


def stable_id(prefix: str, *parts: Any, width: int = 24) -> str:
    return f"{prefix}-" + hashlib.sha256(canonical_json(list(parts)).encode()).hexdigest()[:width]


def unit_id(unit_kind: str, raw_sha256: str, locator: Locator, content_sha256: str) -> str:
    return stable_id(
        "nu",
        unit_kind,
        raw_sha256,
        locator.item_path,
        locator.char_start,
        locator.char_end,
        content_sha256,
    )


def derived_version_id(
    pipeline_version: str,
    schema_version: str,
    parsers: Sequence[ParserIdentity],
    detectors: Sequence[Detector],
    config_digest: str,
    snapshot_manifest_digest: str,
    source_card_ledger_digest: str,
) -> str:
    payload = {
        "pipelineVersion": pipeline_version,
        "schemaVersion": schema_version,
        "parsers": sorted((p.name, p.version) for p in parsers),
        "detectors": sorted((d.name, d.version) for d in detectors),
        "configDigest": config_digest,
        "snapshotManifestDigest": snapshot_manifest_digest,
        "sourceCardLedgerDigest": source_card_ledger_digest,
    }
    return "dv-" + hashlib.sha256(canonical_json(payload).encode()).hexdigest()[:32]


def verify_raw_object(
    path: Path, expected_sha256: str, max_bytes: int
) -> tuple[bytes | None, list[str]]:
    """Read the bytes ONLY if they are the approved bytes. Issue list."""
    if not path.exists():
        return None, [f"raw-object-missing:{path.name}"]
    size = path.stat().st_size
    if size > max_bytes:
        return None, [f"object-too-large:{size}>{max_bytes}"]
    data = path.read_bytes()
    actual = sha256_hex(data)
    if actual != expected_sha256:
        return None, [f"raw-digest-mismatch:expected:{expected_sha256[:16]}…:actual:{actual[:16]}…"]
    return data, []


def assemble_document_text(doc: ParsedDocument) -> str:
    """NFC-normalize every block IN PLACE, join them, and stamp offsets.

    The result is the BEFORE text every locator refers to. Deterministic:
    the same parsed document always assembles identically.
    """
    parts: list[str] = []
    cursor = 0
    for block in doc.blocks:
        block.text = unicodedata.normalize("NFC", block.text)
        block.char_start = cursor
        block.char_end = cursor + len(block.text)
        parts.append(block.text)
        cursor = block.char_end + len(BLOCK_SEPARATOR)
    return BLOCK_SEPARATOR.join(parts)


def slice_at_locator(before_text: str, locator: Locator) -> str:
    return before_text[locator.char_start : locator.char_end]


def block_locator(block: ParsedBlock) -> Locator:
    return Locator(block.page, block.item_path, block.char_start, block.char_end)


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def verify_outputs(run_dir: Path, receipt: dict[str, Any]) -> list[str]:
    """Every output file named by the receipt must still hash the same."""
    issues: list[str] = []
    for output in receipt.get("outputs", []):
        target = run_dir / output["path"]
        if not target.exists():
            issues.append(f"{output['name']}:missing:{output['path']}")
            continue
        actual = file_sha256(target)
        if actual != output["sha256"]:
            issues.append(f"{output['name']}:digest-mismatch")
    return issues


#: The record schema behind each non-unit JSONL output; unit channels
#: (training, reference_text, quarantine, embedded_assets) carry an
#: envelope and are validated per row through ``unit_schema_name``.
OUTPUT_RECORD_SCHEMAS: dict[str, str] = {
    "reference_graph_nodes": "ReferenceGraphNode",
    "reference_graph_edges": "ReferenceGraphEdge",
    "exclusions": "ExclusionRecord",
    "removed_spans": "RemovedSpan",
    "review_queue": "ReviewQueueRecord",
    "ocr_hooks": "OcrHookRecord",
}


def verify_output_records(
    run_dir: Path, receipt: dict[str, Any], max_issues_per_output: int = 20
) -> list[str]:
    """Every row of every JSONL output must parse, validate against the
    CURRENT schema of its kind and add up to the receipt's record count —
    so a stale or hand-edited derived version cannot pass ``verify`` on an
    intact receipt alone. Issues are ``<output>[<row>]:<schema issue>``
    (capped per output) or ``<output>:record-count-mismatch:…``."""
    issues: list[str] = []
    for output in receipt.get("outputs", []):
        name, rel = str(output.get("name")), str(output.get("path", ""))
        target = run_dir / rel
        if not rel.endswith(".jsonl") or not target.exists():
            continue  # reports are unschema'd; a missing file is verify_outputs' finding
        found: list[str] = []
        rows = 0
        for line_no, line in enumerate(target.read_text(encoding="utf-8").splitlines()):
            if not line.strip():
                continue
            rows += 1
            try:
                row = json.loads(line)
            except json.JSONDecodeError as exc:
                found.append(f"{name}[{line_no}]:invalid-json:{exc.msg}")
                continue
            if not isinstance(row, dict):
                found.append(f"{name}[{line_no}]:not-an-object")
                continue
            schema = OUTPUT_RECORD_SCHEMAS.get(name)
            if schema is None:
                try:
                    schema = unit_schema_name(row)
                except ValueError as exc:
                    found.append(f"{name}[{line_no}]:{exc}")
                    continue
            found.extend(f"{name}[{line_no}]:{i}" for i in record_issues(schema, row))
        expected = output.get("records")
        if isinstance(expected, int) and expected != rows:
            found.append(f"{name}:record-count-mismatch:receipt:{expected}:actual:{rows}")
        if len(found) > max_issues_per_output:
            found = [*found[:max_issues_per_output], f"{name}:…{len(found)} issues in total"]
        issues.extend(found)
    return issues


# ── Run diffs ────────────────────────────────────────────────────────


def _read_jsonl(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    out: list[dict[str, Any]] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            out.append(json.loads(line))
    return out


def _unit_key(record: dict[str, Any]) -> str:
    env = record["envelope"]
    loc = env["locator"]
    return (
        f"{env['rawObjectSha256']}|{env['unitKind']}|{loc['itemPath']}|"
        f"{loc['charStart']}-{loc['charEnd']}"
    )


def _index_units(run_dir: Path, receipt: dict[str, Any], channel: str) -> dict[str, dict[str, Any]]:
    for output in receipt.get("outputs", []):
        if output["name"] == channel:
            records = _read_jsonl(run_dir / output["path"])
            return {_unit_key(r): r for r in records if "envelope" in r}
    return {}


def _load_receipt(run_dir: Path) -> dict[str, Any]:
    receipt = run_dir / "run-receipt.json"
    if not receipt.exists():
        raise FileNotFoundError(f"run receipt missing: {receipt}")
    data = json.loads(receipt.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("run receipt is not an object")
    return data


DIFF_CHANNELS: tuple[str, ...] = (
    "training",
    "reference_text",
    "reference_graph_nodes",
    "quarantine",
)


def _node_content(record: dict[str, Any]) -> str:
    return digest_of({k: v for k, v in record.items() if k not in ("derivedVersionId", "unitId")})


def _unit_content(record: dict[str, Any]) -> str:
    return str(record["envelope"]["contentSha256"])


def diff_runs(run_a: Path, run_b: Path, channels: Sequence[str] = DIFF_CHANNELS) -> dict[str, Any]:
    """Reproducible, JSON-able diff between two derived versions."""
    receipt_a = _load_receipt(run_a)
    receipt_b = _load_receipt(run_b)
    parsers_a = {p["name"]: p["version"] for p in receipt_a.get("parserVersions", [])}
    parsers_b = {p["name"]: p["version"] for p in receipt_b.get("parserVersions", [])}
    parser_changes = [
        {"name": name, "from": parsers_a.get(name), "to": parsers_b.get(name)}
        for name in sorted(set(parsers_a) | set(parsers_b))
        if parsers_a.get(name) != parsers_b.get(name)
    ]
    channel_diffs: dict[str, Any] = {}
    identical = not parser_changes
    for channel in channels:
        content: Callable[[dict[str, Any]], str]
        if channel == "reference_graph_nodes":
            a = {r["nodeId"]: r for r in _graph_nodes(run_a, receipt_a)}
            b = {r["nodeId"]: r for r in _graph_nodes(run_b, receipt_b)}
            content = _node_content
        else:
            a = _index_units(run_a, receipt_a, channel)
            b = _index_units(run_b, receipt_b, channel)
            content = _unit_content
        added = sorted(set(b) - set(a))
        removed = sorted(set(a) - set(b))
        changed = sorted(k for k in set(a) & set(b) if content(a[k]) != content(b[k]))
        unchanged = len(set(a) & set(b)) - len(changed)
        if added or removed or changed:
            identical = False
        channel_diffs[channel] = {
            "added": added,
            "removed": removed,
            "changed": changed,
            "unchanged": unchanged,
        }
    return {
        "runA": _summary(receipt_a),
        "runB": _summary(receipt_b),
        "parserVersionChanges": parser_changes,
        "channels": channel_diffs,
        "identical": identical,
    }


def _graph_nodes(run_dir: Path, receipt: dict[str, Any]) -> list[dict[str, Any]]:
    for output in receipt.get("outputs", []):
        if output["name"] == "reference_graph_nodes":
            return _read_jsonl(run_dir / output["path"])
    return []


def _summary(receipt: dict[str, Any]) -> dict[str, Any]:
    return {
        "derivedVersionId": receipt.get("derivedVersionId"),
        "pipelineVersion": receipt.get("pipelineVersion"),
        "schemaVersion": receipt.get("schemaVersion"),
        "snapshotManifestDigest": receipt.get("snapshotManifestDigest"),
        "sourceCardLedgerDigest": receipt.get("sourceCardLedgerDigest"),
        "outcome": receipt.get("outcome"),
        "counts": receipt.get("counts"),
    }

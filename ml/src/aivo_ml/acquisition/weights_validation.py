"""Streaming validation of a served weight set (CC-10, weights supply chain).

The Pod startup gate (``ml/runtime/startup_validation.py``) and any
operator tooling call :func:`validate_weights_supply_chain` on a
content-addressed snapshot directory BEFORE a runtime is allowed to open
it. Every check is fail-closed and stdlib-only (the ``safetensors``
library is used as a second, independent parser when installed; its
absence is reported, never ignored):

  * **Accepted file set** — exactly: one unsharded ``<stem>.safetensors``
    OR ``<stem>-NNNNN-of-NNNNN.safetensors`` shards with their
    ``<stem>.safetensors.index.json``; ``config.json`` (required),
    ``generation_config.json``/``params.json``; the closed tokenizer file
    allowlist; license/notice/model-card text; the two cache sidecars.
    Anything else — a pickle (``*.bin``/``*.pt``/``*.pth``/``*.ckpt``), an
    archive, a ``*.py``/``*.so``, a Jinja template, an ``adapter_*``
    file, a nested directory — is an ``unexpected-file`` refusal.
  * **Path safety** — relative names only (no absolute paths, ``..``,
    backslashes, NUL); no symlinks, hard links or special files; files
    live at the snapshot root (the flat Hub layout the cache produces).
  * **Size and count limits** — per file, aggregate, file count, shard
    count, tensors per file and in total, header bytes, tensor rank and
    element count — checked from ``stat`` and the header BEFORE any data
    is read.
  * **safetensors header sanity** — 8-byte little-endian length within
    bounds; header JSON is a flat object; each tensor has an allowlisted
    dtype, a sane shape and ``data_offsets`` that are contiguous, non-
    overlapping and cover the data region EXACTLY (no gaps, no trailing
    bytes, no declared size that differs from the bytes on disk — the
    "bomb"/smuggling defence for an uncompressed container).
  * **Shard index consistency** — every shard the index names exists and
    only those; the union of tensor names across shards equals the
    index's ``weight_map`` exactly (no duplicates, no strays).
  * **No custom code** — ``config.json`` has ``model_type``, no
    ``auto_map``/``custom_pipelines``, and ``trust_remote_code`` absent or
    false (reuses :mod:`aivo_ml.acquisition.inspection`).
  * **Exact digests** — per-file sha256 (streamed once, while the header
    is parsed) equals the acquisition manifest row; the recomputed role
    ``weightsDigest`` equals the expected pin; the manifest's own digest
    equals the expected ``fileManifestDigest`` when one is given.
  * **Signed approval** — the snapshot document's acquisition signature
    verifies, its ``weightsDigest``/``fileManifestDigest`` bind to THESE
    bytes, and its ``approvals`` chain of signed
    :class:`~aivo_ml.acquisition.approvals.ApprovalRecord` entries
    advances one rung at a time from ``metadata_unverified`` to the
    document's ``approvalState``, which must reach the required rung
    (default ``approved_for_adaptation``). No document = no approval =
    refusal.

Issue-list convention throughout (empty = acceptable).
"""

from __future__ import annotations

import fnmatch
import hashlib
import json
import re
import stat as stat_mod
import struct
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.approvals import APPROVAL_STATES, ApprovalRecord
from aivo_ml.acquisition.cache import (
    build_manifest,
    manifest_digest,
    read_manifest,
    verify_cache,
)
from aivo_ml.acquisition.inspection import inspect_json_document, json_depth, load_json_guarded
from aivo_ml.acquisition.policy import (
    DEFAULT_MAX_SAFETENSORS_HEADER_BYTES,
    DEFAULT_MAX_TENSOR_ELEMENTS,
    DEFAULT_MAX_TENSOR_RANK,
    DEFAULT_MAX_TENSORS_PER_FILE,
    DEFAULT_MAX_TENSORS_TOTAL,
    DEFAULT_MAX_WEIGHT_SHARDS,
    RUNTIME_CONFIG_FILES,
    RUNTIME_DOC_FILE_PATTERNS,
    RUNTIME_SIDECAR_FILES,
    RUNTIME_TOKENIZER_FILES,
    SAFETENSORS_DTYPE_BYTES,
    WEIGHT_FILE_STEMS,
    WEIGHT_INDEX_SUFFIX,
    WEIGHT_SHARD_RE,
    AcquisitionPolicy,
    check_listed_path,
)
from aivo_ml.acquisition.receipts import verify_document_signature
from aivo_ml.acquisition.video_layout import (
    SHARD_SUFFIX,
    VideoArtifactLayout,
    inspect_video_document,
)
from aivo_ml.receipts import SigningKeyring

SAFETENSORS_LENGTH_BYTES = 8
_MAX_HEADER_JSON_DEPTH = 3
_CHUNK = 1 << 20


# ── Limits ────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class WeightsLimits:
    """Every ceiling the validator enforces, in one digest-able record."""

    max_file_bytes: int
    max_total_bytes: int
    max_file_count: int
    max_json_bytes: int
    max_shards: int = DEFAULT_MAX_WEIGHT_SHARDS
    max_tensors_per_file: int = DEFAULT_MAX_TENSORS_PER_FILE
    max_tensors_total: int = DEFAULT_MAX_TENSORS_TOTAL
    max_header_bytes: int = DEFAULT_MAX_SAFETENSORS_HEADER_BYTES
    max_tensor_rank: int = DEFAULT_MAX_TENSOR_RANK
    max_tensor_elements: int = DEFAULT_MAX_TENSOR_ELEMENTS

    @classmethod
    def from_policy(
        cls, policy: AcquisitionPolicy | None = None, **overrides: int
    ) -> WeightsLimits:
        pol = policy if policy is not None else AcquisitionPolicy()
        base: dict[str, int] = {
            "max_file_bytes": pol.max_file_bytes,
            "max_total_bytes": pol.max_total_bytes,
            "max_file_count": pol.max_file_count,
            "max_json_bytes": pol.max_json_bytes,
        }
        base.update(overrides)
        return cls(**base)

    def validate(self) -> list[str]:
        issues: list[str] = []
        for name, value in self.__dict__.items():
            if not isinstance(value, int) or value <= 0:
                issues.append(f"non-positive-limit:{name}")
        if self.max_header_bytes <= SAFETENSORS_LENGTH_BYTES:
            issues.append("max_header_bytes-too-small")
        return issues

    def to_dict(self) -> dict[str, int]:
        return dict(self.__dict__)


# ── File classification ───────────────────────────────────────────────

FILE_ROLES: tuple[str, ...] = (
    "weight",
    "weight-index",
    "config",
    "tokenizer",
    "doc",
    "sidecar",
    "unexpected",
)


def classify_runtime_file(name: str) -> str:
    """Role of ONE top-level file name in the accepted runtime set."""
    base = name.rsplit("/", 1)[-1]
    if "/" in name:
        return "unexpected"
    if base in RUNTIME_SIDECAR_FILES:
        return "sidecar"
    if base in RUNTIME_CONFIG_FILES:
        return "config"
    if base in RUNTIME_TOKENIZER_FILES:
        return "tokenizer"
    if any(base == f"{stem}.safetensors" for stem in WEIGHT_FILE_STEMS) or WEIGHT_SHARD_RE.match(
        base
    ):
        return "weight"
    if any(base == f"{stem}{WEIGHT_INDEX_SUFFIX}" for stem in WEIGHT_FILE_STEMS):
        return "weight-index"
    if any(fnmatch.fnmatch(base, pattern) for pattern in RUNTIME_DOC_FILE_PATTERNS):
        # A doc pattern must never smuggle an executable/pickle/archive
        # through a double extension (``notes.md.py``); the acquisition
        # policy's suffix-chain check decides.
        if AcquisitionPolicy().check_filename(base) == []:
            return "doc"
        return "unexpected"
    return "unexpected"


# ── safetensors header ────────────────────────────────────────────────


@dataclass(frozen=True)
class SafetensorsSummary:
    """What one weight file declares, after the streamed pass."""

    path: str
    byte_size: int
    sha256: str | None
    header_bytes: int
    tensor_names: tuple[str, ...]
    dtypes: tuple[str, ...]
    data_bytes: int

    def to_dict(self) -> dict[str, Any]:
        return {
            "path": self.path,
            "byteSize": self.byte_size,
            "sha256": self.sha256,
            "headerBytes": self.header_bytes,
            "tensorCount": len(self.tensor_names),
            "dtypes": list(self.dtypes),
            "dataBytes": self.data_bytes,
        }


def _check_tensor_entry(
    name: str, entry: Any, data_size: int, limits: WeightsLimits, label: str
) -> tuple[tuple[int, int] | None, list[str]]:
    """Validate one header entry; returns (data_offsets, issues)."""
    issues: list[str] = []
    if not isinstance(name, str) or not name or len(name) > 512:
        return None, [f"safetensors-bad-tensor-name:{label}"]
    if not isinstance(entry, dict):
        return None, [f"safetensors-tensor-not-object:{label}:{name}"]
    unknown = set(entry) - {"dtype", "shape", "data_offsets"}
    if unknown:
        issues.append(f"safetensors-unknown-tensor-field:{label}:{name}:{sorted(unknown)}")
    dtype = entry.get("dtype")
    if not isinstance(dtype, str) or dtype not in SAFETENSORS_DTYPE_BYTES:
        issues.append(f"safetensors-dtype-refused:{label}:{name}:{dtype!r}")
        return None, issues
    shape = entry.get("shape")
    if not isinstance(shape, list) or len(shape) > limits.max_tensor_rank:
        issues.append(f"safetensors-bad-shape:{label}:{name}")
        return None, issues
    elements = 1
    for dim in shape:
        if not isinstance(dim, int) or isinstance(dim, bool) or dim < 0 or dim > (1 << 31):
            issues.append(f"safetensors-bad-dim:{label}:{name}:{dim!r}")
            return None, issues
        elements *= dim
        if elements > limits.max_tensor_elements:
            issues.append(f"safetensors-tensor-too-large:{label}:{name}:{elements}")
            return None, issues
    offsets = entry.get("data_offsets")
    if (
        not isinstance(offsets, list)
        or len(offsets) != 2
        or not all(isinstance(o, int) and not isinstance(o, bool) for o in offsets)
    ):
        issues.append(f"safetensors-bad-offsets:{label}:{name}")
        return None, issues
    begin, end = offsets
    if begin < 0 or end < begin or end > data_size:
        issues.append(f"safetensors-offsets-out-of-range:{label}:{name}:{begin}-{end}/{data_size}")
        return None, issues
    expected = elements * SAFETENSORS_DTYPE_BYTES[dtype]
    if end - begin != expected:
        issues.append(
            f"safetensors-size-mismatch:{label}:{name}: declared {end - begin} bytes, "
            f"shape x dtype requires {expected}"
        )
        return None, issues
    return (begin, end), issues


def validate_safetensors_file(
    path: Path,
    limits: WeightsLimits,
    expected_sha256: str | None = None,
    *,
    header_only: bool = False,
) -> tuple[SafetensorsSummary | None, list[str]]:
    """Stream ONE weight file once: bounds → header → offsets → sha256.

    The header is only parsed after its declared length passes the bound
    checks; the JSON is depth-limited; every byte is hashed exactly once.
    """
    if header_only and expected_sha256 is not None:
        raise ValueError("header-only validation cannot attest a payload digest")
    path = Path(path)
    label = path.name
    issues: list[str] = []
    try:
        st = path.lstat()
    except OSError as exc:
        return None, [f"weight-unreadable:{label}:{type(exc).__name__}"]
    if stat_mod.S_ISLNK(st.st_mode) or not stat_mod.S_ISREG(st.st_mode) or st.st_nlink > 1:
        return None, [f"weight-special-file:{label}"]
    size = st.st_size
    if size > limits.max_file_bytes:
        return None, [f"weight-too-large:{label}:{size}>{limits.max_file_bytes}"]
    if size < SAFETENSORS_LENGTH_BYTES + 2:
        return None, [f"safetensors-truncated:{label}:{size}"]

    digest = hashlib.sha256()
    with path.open("rb") as handle:
        prefix = handle.read(SAFETENSORS_LENGTH_BYTES)
        if len(prefix) != SAFETENSORS_LENGTH_BYTES:
            return None, [f"safetensors-truncated:{label}"]
        digest.update(prefix)
        (header_len,) = struct.unpack("<Q", prefix)
        if header_len < 2:
            return None, [f"safetensors-header-too-small:{label}:{header_len}"]
        if header_len > limits.max_header_bytes:
            return None, [
                f"safetensors-header-too-large:{label}:{header_len}>{limits.max_header_bytes}"
            ]
        if SAFETENSORS_LENGTH_BYTES + header_len > size:
            return None, [f"safetensors-header-exceeds-file:{label}:{header_len}+8>{size}"]
        raw_header = handle.read(header_len)
        if len(raw_header) != header_len:
            return None, [f"safetensors-truncated:{label}"]
        digest.update(raw_header)
        try:
            header = json.loads(raw_header.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            return None, [f"safetensors-header-invalid:{label}:{type(exc).__name__}"]
        # The remainder is hashed in chunks — the data region is never held.
        remaining = 0
        if not header_only:
            while chunk := handle.read(_CHUNK):
                digest.update(chunk)
                remaining += len(chunk)

    data_size = size - SAFETENSORS_LENGTH_BYTES - header_len
    if not header_only and remaining != data_size:
        return None, [f"safetensors-size-changed-during-read:{label}"]
    if not isinstance(header, dict):
        return None, [f"safetensors-header-not-object:{label}"]
    if json_depth(header) > _MAX_HEADER_JSON_DEPTH:
        return None, [f"safetensors-header-too-deep:{label}"]

    metadata = header.get("__metadata__")
    if metadata is not None and (
        not isinstance(metadata, dict) or not all(isinstance(v, str) for v in metadata.values())
    ):
        issues.append(f"safetensors-metadata-not-string-map:{label}")
    tensors = {k: v for k, v in header.items() if k != "__metadata__"}
    if not tensors:
        issues.append(f"safetensors-empty:{label}: no tensors in header")
    if len(tensors) > limits.max_tensors_per_file:
        issues.append(
            f"safetensors-too-many-tensors:{label}:{len(tensors)}>{limits.max_tensors_per_file}"
        )
        return None, issues

    spans: list[tuple[int, int, str]] = []
    dtypes: set[str] = set()
    for name, entry in tensors.items():
        span, entry_issues = _check_tensor_entry(name, entry, data_size, limits, label)
        issues.extend(entry_issues)
        if span is not None:
            spans.append((span[0], span[1], name))
            dtypes.add(str(entry["dtype"]))
    if issues:
        return None, issues

    # Offsets must tile the data region exactly: sorted, contiguous, no
    # gaps, no overlap, ending at the last byte. Anything else is either a
    # corrupt file or bytes smuggled where no tensor claims them.
    spans.sort()
    cursor = 0
    for begin, end, name in spans:
        if begin != cursor:
            issues.append(
                f"safetensors-offset-gap-or-overlap:{label}:{name}: expected {cursor}, got {begin}"
            )
            break
        cursor = end
    if not issues and cursor != data_size:
        issues.append(f"safetensors-trailing-bytes:{label}:{data_size - cursor}")
    if issues:
        return None, issues

    actual = None if header_only else digest.hexdigest()
    if expected_sha256 is not None and actual != expected_sha256:
        issues.append(f"sha256-mismatch:{label}")
        return None, issues
    summary = SafetensorsSummary(
        path=label,
        byte_size=size,
        sha256=actual,
        header_bytes=header_len,
        tensor_names=tuple(sorted(tensors)),
        dtypes=tuple(sorted(dtypes)),
        data_bytes=data_size,
    )
    return summary, []


def library_parse_issues(path: Path) -> list[str]:
    """Second, independent parser: the ``safetensors`` library, when present.

    Unavailability is REPORTED (``safetensors-library-unavailable``) so the
    caller can decide honestly — never silently skipped.
    """
    try:
        from safetensors import safe_open  # lazy optional
    except ImportError:
        return [f"safetensors-library-unavailable:{Path(path).name}"]
    last_error: str | None = None
    for framework in ("np", "pt"):
        try:
            with safe_open(str(path), framework=framework) as handle:
                list(handle.keys())
            return []
        except ImportError:
            last_error = f"no {framework} backend"
            continue
        except Exception as exc:  # the library rejecting the file IS the finding
            return [f"safetensors-library-rejected:{Path(path).name}:{type(exc).__name__}"]
    return [f"safetensors-library-unavailable:{Path(path).name}:{last_error}"]


# ── Directory-level checks ────────────────────────────────────────────


def validate_snapshot_files(
    directory: Path, limits: WeightsLimits
) -> tuple[dict[str, str], list[str]]:
    """Path safety, accepted set, counts and sizes for EVERY entry in the dir.

    Returns ``({relative_name: role}, issues)``. Directories, symlinks,
    special files, nested files and non-allowlisted names are all issues.
    """
    directory = Path(directory)
    issues: list[str] = []
    roles: dict[str, str] = {}
    if not directory.is_dir():
        return roles, [f"snapshot-dir-missing:{directory}"]
    total = 0
    count = 0
    for path in sorted(directory.rglob("*")):
        rel = path.relative_to(directory).as_posix()
        st = path.lstat()
        if stat_mod.S_ISLNK(st.st_mode):
            issues.append(f"symlink-refused:{rel}")
            continue
        if stat_mod.S_ISDIR(st.st_mode):
            issues.append(f"nested-directory-refused:{rel}")
            continue
        if not stat_mod.S_ISREG(st.st_mode):
            issues.append(f"special-file-refused:{rel}")
            continue
        if st.st_nlink > 1:
            issues.append(f"hard-link-refused:{rel}")
            continue
        path_issues = check_listed_path(rel)
        if path_issues:
            issues.extend(path_issues)
            continue
        count += 1
        total += st.st_size
        if st.st_size > limits.max_file_bytes:
            issues.append(f"file-too-large:{rel}:{st.st_size}>{limits.max_file_bytes}")
        role = classify_runtime_file(rel)
        roles[rel] = role
        if role == "unexpected":
            issues.append(f"unexpected-file:{rel}: not in the accepted runtime file set")
    if count > limits.max_file_count:
        issues.append(f"too-many-files:{count}>{limits.max_file_count}")
    if total > limits.max_total_bytes:
        issues.append(f"total-too-large:{total}>{limits.max_total_bytes}")
    if "config.json" not in roles:
        issues.append("config-missing:config.json is required for a stock load")
    return roles, issues


def _load_index(
    directory: Path, name: str, limits: WeightsLimits, shard_pattern: re.Pattern[str]
) -> tuple[dict[str, str] | None, list[str]]:
    payload, issues = load_json_guarded(directory / name, limits.max_json_bytes)
    if payload is None:
        return None, issues
    if not isinstance(payload, dict) or not isinstance(payload.get("weight_map"), dict):
        return None, [f"weight-index-invalid:{name}: no weight_map object"]
    weight_map: dict[str, str] = {}
    for tensor, shard in payload["weight_map"].items():
        if not isinstance(tensor, str) or not isinstance(shard, str):
            return None, [f"weight-index-invalid:{name}: non-string entry"]
        if check_listed_path(shard) or "/" in shard or not shard_pattern.fullmatch(shard):
            return None, [f"weight-index-unsafe-shard:{name}:{shard!r}"]
        weight_map[tensor] = shard
    return weight_map, []


def validate_weight_set(
    directory: Path,
    roles: dict[str, str],
    limits: WeightsLimits,
    manifest_rows: dict[str, dict[str, Any]] | None = None,
    *,
    weight_stem: str | None = None,
    header_only: bool = False,
) -> tuple[list[SafetensorsSummary], list[str]]:
    """Shard/index consistency + per-file streamed validation + exact digests."""
    directory = Path(directory)
    issues: list[str] = []
    weights = sorted(name for name, role in roles.items() if role == "weight")
    indexes = sorted(name for name, role in roles.items() if role == "weight-index")
    if not weights:
        return [], ["no-weights: no accepted *.safetensors file in the snapshot"]
    if len(weights) > limits.max_shards:
        return [], [f"too-many-shards:{len(weights)}>{limits.max_shards}"]

    stems = {name.split("-", 1)[0].removesuffix(".safetensors") for name in weights}
    if len(stems) != 1:
        issues.append(f"mixed-weight-stems:{sorted(stems)}: one weight set per snapshot")
    stem = sorted(stems)[0]
    shard_pattern = (
        re.compile(rf"^({re.escape(weight_stem)}){SHARD_SUFFIX}$")
        if weight_stem
        else WEIGHT_SHARD_RE
    )
    sharded = [name for name in weights if shard_pattern.match(name)]
    single = [name for name in weights if not shard_pattern.match(name)]
    if sharded and single:
        issues.append("sharded-and-unsharded-weights-together")
    expected_index = f"{stem}{WEIGHT_INDEX_SUFFIX}"
    weight_map: dict[str, str] | None = None
    if sharded:
        if expected_index not in indexes:
            issues.append(f"weight-index-missing:{expected_index}")
        else:
            weight_map, idx_issues = _load_index(directory, expected_index, limits, shard_pattern)
            issues.extend(idx_issues)
        # Shard numbering must be the complete 1..N set of one declared total.
        totals = {int(shard_pattern.match(n).group(3)) for n in sharded}  # type: ignore[union-attr]
        numbers = sorted(int(shard_pattern.match(n).group(2)) for n in sharded)  # type: ignore[union-attr]
        if len(totals) != 1 or numbers != list(range(1, sorted(totals)[0] + 1)):
            issues.append(f"shard-numbering-inconsistent:{sharded}")
    elif indexes:
        issues.append(f"weight-index-without-shards:{indexes}")
    for extra in indexes:
        if extra != expected_index:
            issues.append(f"weight-index-unexpected:{extra}")
    if issues:
        return [], issues

    summaries: list[SafetensorsSummary] = []
    seen: dict[str, str] = {}
    total_tensors = 0
    for name in weights:
        expected = (
            manifest_rows[name]["sha256"] if manifest_rows and name in manifest_rows else None
        )
        summary, file_issues = validate_safetensors_file(
            directory / name, limits, expected, header_only=header_only
        )
        issues.extend(file_issues)
        if summary is None:
            continue
        if not header_only:
            issues.extend(library_parse_issues(directory / name))
        summaries.append(summary)
        total_tensors += len(summary.tensor_names)
        for tensor in summary.tensor_names:
            if tensor in seen:
                issues.append(f"duplicate-tensor-across-shards:{tensor}:{seen[tensor]}+{name}")
            seen[tensor] = name
    if total_tensors > limits.max_tensors_total:
        issues.append(f"too-many-tensors-total:{total_tensors}>{limits.max_tensors_total}")
    if weight_map is not None and not issues:
        referenced = set(weight_map.values())
        present = set(sharded)
        for missing in sorted(referenced - present):
            issues.append(f"weight-index-references-missing-shard:{missing}")
        for stray in sorted(present - referenced):
            issues.append(f"shard-not-in-index:{stray}")
        for tensor, shard in sorted(weight_map.items()):
            actual = seen.get(tensor)
            if actual is None:
                issues.append(f"index-tensor-missing:{tensor}")
            elif actual != shard:
                issues.append(f"index-tensor-wrong-shard:{tensor}:{shard}!={actual}")
        for tensor in sorted(set(seen) - set(weight_map)):
            issues.append(f"tensor-not-in-index:{tensor}")
    return summaries, issues


def validate_config_files(
    directory: Path, roles: dict[str, str], limits: WeightsLimits
) -> list[str]:
    """config/generation/tokenizer JSON: parseable, bounded, no custom code."""
    issues: list[str] = []
    for name, role in sorted(roles.items()):
        if role not in ("config", "tokenizer") or not name.endswith(".json"):
            continue
        payload, load_issues = load_json_guarded(Path(directory) / name, limits.max_json_bytes)
        issues.extend(load_issues)
        if payload is None:
            continue
        issues.extend(inspect_json_document(name, payload))
        if (
            name == "config.json"
            and isinstance(payload, dict)
            and payload.get("trust_remote_code")
            not in (
                None,
                False,
            )
        ):
            issues.append("config-trust-remote-code-not-false:config.json")
    return issues


def validate_video_snapshot(
    directory: Path,
    layout: VideoArtifactLayout,
    limits: WeightsLimits,
    *,
    headers_only: bool,
    metadata_only: bool = False,
) -> tuple[list[str], list[SafetensorsSummary], list[str]]:
    """Inspect only recorded components. Metadata-only mode runs before any shard fetch."""
    issues = limits.validate()
    if directory.is_symlink() or not directory.is_dir():
        return [], [], [*issues, f"snapshot-dir-not-regular:{directory.name}"]
    dirs = layout.permitted_directories()
    policy = AcquisitionPolicy()
    paths: dict[str, str] = {}
    total = 0
    for path in sorted(directory.rglob("*")):
        rel = path.relative_to(directory).as_posix()
        st = path.lstat()
        issues.extend(check_listed_path(rel))
        if stat_mod.S_ISDIR(st.st_mode):
            if rel not in dirs:
                issues.append(f"unreviewed-video-subfolder:{rel}")
            continue
        if not stat_mod.S_ISREG(st.st_mode) or st.st_nlink > 1:
            issues.append(f"special-file-refused:{rel}")
            continue
        role = layout.classify(rel)
        issues.extend(
            problem
            for problem in policy.check_filename(rel)
            if not problem.startswith("file-not-allowlisted")
        )
        if role == "unexpected":
            issues.append(f"unexpected-file:{rel}")
        if st.st_size > limits.max_file_bytes:
            issues.append(f"file-too-large:{rel}")
        paths[rel] = role
        total += st.st_size
    if len(paths) > limits.max_file_count:
        issues.append(f"too-many-files:{len(paths)}")
    if total > limits.max_total_bytes:
        issues.append(f"total-too-large:{total}")
    if issues:
        return [], [], issues

    configs = sorted(name for name in layout.required_metadata() if name.endswith(".json"))
    if metadata_only:
        required = layout.required_metadata()
        issues.extend(f"missing-required-file:{name}" for name in sorted(required - paths.keys()))
    else:
        issues.extend(layout.missing_file_issues(set(paths)))
    for name in configs:
        if name not in paths:
            continue
        payload, findings = load_json_guarded(directory / name, limits.max_json_bytes)
        issues.extend(findings or inspect_video_document(layout, name, payload))
    if issues or metadata_only:
        return configs, [], issues

    summaries: list[SafetensorsSummary] = []
    for folder, stem in layout.weight_stems().items():
        prefix = folder + "/"
        roles = {
            name.removeprefix(prefix): role
            for name, role in paths.items()
            if name.startswith(prefix)
        }
        component, findings = validate_weight_set(
            directory / folder, roles, limits, weight_stem=stem, header_only=headers_only
        )
        summaries.extend(component)
        issues.extend(f"{folder}/{issue}" for issue in findings)
    for name, role in paths.items():
        if role == "single-adapter":
            summary, findings = validate_safetensors_file(
                directory / name, limits, header_only=headers_only
            )
            issues.extend(findings)
            if summary is not None:
                summaries.append(summary)
    if len(summaries) > limits.max_shards:
        issues.append(f"too-many-shards:{len(summaries)}>{limits.max_shards}")
    count = sum(len(item.tensor_names) for item in summaries)
    if count > limits.max_tensors_total:
        issues.append(f"too-many-tensors-total:{count}>{limits.max_tensors_total}")
    return configs, summaries, issues


# ── Digests + approval ────────────────────────────────────────────────


def validate_snapshot_digests(
    directory: Path,
    expected_weights_digest: str,
    expected_manifest_digest: str | None = None,
    max_total_bytes: int | None = None,
) -> tuple[dict[str, Any] | None, list[str]]:
    """Manifest present, every file byte-identical (``verify_cache``), the
    weights role digest equals the pin, and the manifest digest equals the
    pin when given. Returns ``(manifest, issues)``."""
    directory = Path(directory)
    issues = verify_cache(directory, max_total_bytes=max_total_bytes)
    if issues:
        return None, issues
    manifest = read_manifest(directory)
    recomputed = build_manifest(
        files=manifest.get("files", []),
        provider=manifest.get("provider", ""),
        revision=manifest.get("revision", ""),
        retrieved_at=manifest.get("retrievedAt", ""),
        policy_digest=manifest.get("policyDigest", ""),
    )
    actual_weights = recomputed["digests"].get("weightsDigest")
    if actual_weights != expected_weights_digest:
        issues.append(f"weights-digest-mismatch:{actual_weights}!={expected_weights_digest}")
    actual_manifest = manifest_digest(manifest)
    if expected_manifest_digest and actual_manifest != expected_manifest_digest:
        issues.append(f"manifest-digest-mismatch:{actual_manifest}!={expected_manifest_digest}")
    return manifest, issues


_RECORD_FIELDS = {
    "snapshotId": "snapshot_id",
    "weightsDigest": "weights_digest",
    "fromState": "from_state",
    "toState": "to_state",
    "reviewKind": "review_kind",
    "reviewer": "reviewer",
    "decidedAt": "decided_at",
    "rationale": "rationale",
}


def _record_from_dict(doc: Any) -> ApprovalRecord | None:
    if not isinstance(doc, dict):
        return None
    kwargs: dict[str, Any] = {}
    for key, attr in _RECORD_FIELDS.items():
        value = doc.get(key)
        if not isinstance(value, str):
            return None
        kwargs[attr] = value
    signature = doc.get("signature")
    kwargs["signature"] = dict(signature) if isinstance(signature, dict) else None
    return ApprovalRecord(**kwargs)


def verify_snapshot_approval(
    snapshot_document: dict[str, Any],
    *,
    weights_digest: str,
    manifest_digest_value: str | None,
    required_state: str = "approved_for_adaptation",
    keyring: SigningKeyring | None = None,
) -> tuple[str | None, list[str]]:
    """Signed acquisition document + signed approval chain → (state, issues).

    Fail-closed on every ambiguity: an unsigned document, a signature that
    does not verify, a digest that binds other bytes, a chain that skips a
    rung, lacks a signature, is bound to another snapshot, or does not
    reach ``required_state``.
    """
    issues: list[str] = []
    if required_state not in APPROVAL_STATES:
        return None, [f"unknown-required-state:{required_state!r}"]
    if not isinstance(snapshot_document, dict):
        return None, ["snapshot-document-not-object"]
    snapshot_id = snapshot_document.get("snapshotId")
    if not isinstance(snapshot_id, str) or not snapshot_id.strip():
        issues.append("snapshot-document-missing-snapshotId")
    if snapshot_document.get("weightsDigest") != weights_digest:
        issues.append(
            "snapshot-document-weights-digest-mismatch: approval bound to different bytes"
        )
    if (
        manifest_digest_value
        and snapshot_document.get("fileManifestDigest") != manifest_digest_value
    ):
        issues.append("snapshot-document-manifest-digest-mismatch")
    signature = snapshot_document.get("signature")
    if not isinstance(signature, dict):
        issues.append("snapshot-document-unsigned")
    else:
        # The acquisition signed the document at the bottom rung, before any
        # approval was appended; everything else must be byte-identical.
        payload = {
            k: v for k, v in snapshot_document.items() if k not in ("signature", "approvals")
        }
        payload["approvalState"] = "metadata_unverified"
        for problem in verify_document_signature(payload, signature, keyring):
            issues.append(f"snapshot-document-signature:{problem}")
    state = snapshot_document.get("approvalState")
    if state not in APPROVAL_STATES:
        issues.append(f"snapshot-document-unknown-state:{state!r}")
        return None, issues
    approvals = snapshot_document.get("approvals", [])
    if not isinstance(approvals, list):
        return None, [*issues, "snapshot-document-approvals-not-list"]
    expected_from = "metadata_unverified"
    for i, doc in enumerate(approvals):
        record = _record_from_dict(doc)
        if record is None:
            issues.append(f"approval[{i}]-malformed")
            break
        for problem in record.validate(keyring):
            issues.append(f"approval[{i}]:{problem}")
        if record.snapshot_id != snapshot_id:
            issues.append(f"approval[{i}]:snapshot-mismatch")
        if record.weights_digest != weights_digest:
            issues.append(
                f"approval[{i}]:weights-digest-mismatch: approval bound to different bytes"
            )
        if record.from_state != expected_from:
            issues.append(f"approval[{i}]:chain-break:{record.from_state!r}!={expected_from!r}")
        expected_from = record.to_state
    if expected_from != state:
        issues.append(f"approval-chain-does-not-reach-state:{expected_from!r}!={state!r}")
    if APPROVAL_STATES.index(state) < APPROVAL_STATES.index(required_state):
        issues.append(f"approval-insufficient:{state}<{required_state}")
    return state, issues


# ── The one entry point ───────────────────────────────────────────────


@dataclass
class WeightsValidationReport:
    issues: list[str] = field(default_factory=list)
    file_roles: dict[str, str] = field(default_factory=dict)
    weights: list[SafetensorsSummary] = field(default_factory=list)
    weights_digest: str | None = None
    manifest_digest: str | None = None
    approval_state: str | None = None
    library_available: bool = True

    @property
    def ok(self) -> bool:
        return not self.issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "ok": self.ok,
            "issues": list(self.issues),
            "fileRoles": dict(self.file_roles),
            "weights": [w.to_dict() for w in self.weights],
            "weightsDigest": self.weights_digest,
            "manifestDigest": self.manifest_digest,
            "approvalState": self.approval_state,
            "libraryAvailable": self.library_available,
        }


def validate_weights_supply_chain(
    directory: Path,
    *,
    expected_weights_digest: str,
    expected_manifest_digest: str | None = None,
    snapshot_document: dict[str, Any] | None = None,
    required_state: str = "approved_for_adaptation",
    limits: WeightsLimits | None = None,
    keyring: SigningKeyring | None = None,
) -> WeightsValidationReport:
    """Everything, in order, fail-closed. See the module docstring."""
    report = WeightsValidationReport()
    lim = limits if limits is not None else WeightsLimits.from_policy()
    limit_issues = lim.validate()
    if limit_issues:
        report.issues.extend(limit_issues)
        return report
    directory = Path(directory)

    roles, file_issues = validate_snapshot_files(directory, lim)
    report.file_roles = roles
    report.issues.extend(file_issues)

    manifest, digest_issues = validate_snapshot_digests(
        directory, expected_weights_digest, expected_manifest_digest, lim.max_total_bytes
    )
    report.issues.extend(digest_issues)
    manifest_rows: dict[str, dict[str, Any]] | None = None
    if manifest is not None:
        manifest_rows = {row["path"]: row for row in manifest.get("files", []) if "path" in row}
        report.manifest_digest = manifest_digest(manifest)
        report.weights_digest = manifest.get("digests", {}).get("weightsDigest")

    if not file_issues:
        summaries, weight_issues = validate_weight_set(directory, roles, lim, manifest_rows)
        report.weights = summaries
        report.issues.extend(weight_issues)
        report.issues.extend(validate_config_files(directory, roles, lim))
    report.library_available = not any(
        i.startswith("safetensors-library-unavailable") for i in report.issues
    )

    if snapshot_document is None:
        report.issues.append(
            "approval-missing: no signed snapshot document supplied — unapproved weights are refused"
        )
    else:
        state, approval_issues = verify_snapshot_approval(
            snapshot_document,
            weights_digest=expected_weights_digest,
            manifest_digest_value=report.manifest_digest,
            required_state=required_state,
            keyring=keyring,
        )
        report.approval_state = state
        report.issues.extend(approval_issues)
    # Deterministic, de-duplicated order for receipts and tests.
    report.issues = sorted(dict.fromkeys(report.issues))
    return report


def load_snapshot_document(
    path: Path, max_bytes: int = 4 * 1024 * 1024
) -> tuple[dict[str, Any] | None, list[str]]:
    """Read the signed snapshot document (approval evidence) under a size cap."""
    payload, issues = load_json_guarded(Path(path), max_bytes)
    if payload is None:
        return None, [f"snapshot-document:{i}" for i in issues]
    if not isinstance(payload, dict):
        return None, ["snapshot-document-not-object"]
    return payload, []


__all__ = [
    "FILE_ROLES",
    "SafetensorsSummary",
    "WeightsLimits",
    "WeightsValidationReport",
    "classify_runtime_file",
    "library_parse_issues",
    "load_snapshot_document",
    "validate_config_files",
    "validate_safetensors_file",
    "validate_snapshot_digests",
    "validate_snapshot_files",
    "validate_weight_set",
    "validate_weights_supply_chain",
    "verify_snapshot_approval",
]

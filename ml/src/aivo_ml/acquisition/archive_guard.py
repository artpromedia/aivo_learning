"""Archive-bomb guard for landed raw objects (CC-24).

The downloader stores bulk exports AS SERVED (content-addressed bytes);
it never extracts them. But an archive that would explode when a later
stage opens it is refused HERE, before it becomes a snapshot:

  * gzip / bzip2 / xz streams are decompressed through a BOUNDED
    streaming decompressor — output is counted and the object is refused
    the moment it exceeds ``max_decompressed_bytes`` (a gzip trailer's
    ISIZE is mod 2^32 and forgeable, so declared sizes are never trusted);
    every member of a concatenated (multi-member) stream is counted, a
    truncated stream or trailing garbage is ``archive-corrupt``;
  * the compression ratio is bounded (``max_ratio``);
  * zip members are counted and their DECLARED sizes summed under the same
    ceilings; member names may not be absolute, traverse (``..``), carry
    drive letters, backslashes or control characters; encrypted members
    are refused;
  * tar (plain or inside gzip/bz2/xz) members: bounded count and size,
    no symlinks / hard links / devices / FIFOs, no traversal;
  * NESTING is bounded: an archive member that is itself an archive (by
    magic bytes, not by name) counts one level, and depth beyond
    ``max_nesting_depth`` is refused — nested inspection spools at most
    ``max_decompressed_bytes`` of the inner stream;
  * zstd / 7z / rar and anything else unrecognised are refused outright —
    an archive format this guard cannot bound is not landed.

Memory is bounded independently of the plan's ``max_decompressed_bytes``:
decompressed streams and nested members are spooled (in memory up to
``_SPOOL_MEMORY_BYTES``, then to a temporary file bounded by the budget),
tar archives are iterated from their file handle, and only a 512-byte
probe is read from a member to detect nesting.

Corrupt, forged or hostile archives FAIL CLOSED: every stdlib error a bad
central directory, a wrong CRC, a forged size, a name mismatch or a
truncated header can raise is reported as an ``archive-corrupt:…`` issue,
and :func:`inspect_archive` is the last line of defence — it never lets
an exception escape into the run (the object is refused, the run goes on
to its receipt and ledger).

Stdlib-only; issue-list convention (empty list = acceptable).
"""

from __future__ import annotations

import bz2
import lzma
import re
import tarfile
import tempfile
import zipfile
import zlib
from dataclasses import dataclass
from pathlib import Path
from typing import IO, Any

ARCHIVE_GUARD_VERSION = "1.1.0"

_GZIP_MAGIC = b"\x1f\x8b"
_ZIP_MAGIC = b"PK\x03\x04"
_ZIP_EMPTY_MAGIC = b"PK\x05\x06"
_BZ2_MAGIC = b"BZh"
_XZ_MAGIC = b"\xfd7zXZ\x00"
_ZSTD_MAGIC = b"\x28\xb5\x2f\xfd"
_SEVENZ_MAGIC = b"7z\xbc\xaf\x27\x1c"
_RAR_MAGIC = b"Rar!\x1a\x07"
_TAR_MAGIC_OFFSET = 257
_TAR_MAGIC = (b"ustar\x00", b"ustar ")
_STREAM_MAGIC: dict[str, bytes] = {"gzip": _GZIP_MAGIC, "bzip2": _BZ2_MAGIC, "xz": _XZ_MAGIC}

ARCHIVE_MEDIA_TYPES: frozenset[str] = frozenset(
    {
        "application/gzip",
        "application/x-gzip",
        "application/zip",
        "application/x-zip-compressed",
        "application/x-bzip2",
        "application/x-xz",
        "application/x-tar",
        "application/x-gtar",
        "application/zstd",
        "application/x-7z-compressed",
        "application/vnd.rar",
        "application/x-rar-compressed",
    }
)

_CONTROL_RE = re.compile(r"[\x00-\x1f\x7f]")
_READ_CHUNK = 64 * 1024
#: Bytes read from a member / stream head to detect nesting by magic.
_PROBE_BYTES = 512
#: Spooled decompression output stays in memory up to this size, then spills to
#: a temporary file whose size is bounded by ``max_decompressed_bytes``.
_SPOOL_MEMORY_BYTES = 8 * 1024 * 1024
#: Everything the stdlib archive readers raise on corrupt / forged / hostile
#: input. Reported as ``archive-corrupt``, never propagated.
_CORRUPT_EXC: tuple[type[BaseException], ...] = (
    zipfile.BadZipFile,
    zipfile.LargeZipFile,
    tarfile.TarError,
    OSError,
    EOFError,
    ValueError,
    zlib.error,
    lzma.LZMAError,
    RuntimeError,
    NotImplementedError,
)


@dataclass(frozen=True)
class ArchiveBounds:
    max_decompressed_bytes: int = 1024 * 1024 * 1024
    max_ratio: float = 100.0
    max_members: int = 100_000
    max_nesting_depth: int = 1

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.max_decompressed_bytes <= 0:
            issues.append("archiveBounds.maxDecompressedBytes:non-positive")
        if self.max_ratio <= 1.0:
            issues.append("archiveBounds.maxRatio:must-exceed-1")
        if self.max_members <= 0:
            issues.append("archiveBounds.maxMembers:non-positive")
        if not 0 <= self.max_nesting_depth <= 4:
            issues.append("archiveBounds.maxNestingDepth:out-of-range(0..4)")
        return issues

    def to_dict(self) -> dict[str, Any]:
        return {
            "archiveGuardVersion": ARCHIVE_GUARD_VERSION,
            "maxDecompressedBytes": self.max_decompressed_bytes,
            "maxRatio": self.max_ratio,
            "maxMembers": self.max_members,
            "maxNestingDepth": self.max_nesting_depth,
        }


def detect_archive_kind(head: bytes, tar_probe: bytes = b"") -> str | None:
    """Archive kind by MAGIC BYTES (never by file name or media type)."""
    if head.startswith(_GZIP_MAGIC):
        return "gzip"
    if head.startswith(_ZIP_MAGIC) or head.startswith(_ZIP_EMPTY_MAGIC):
        return "zip"
    if head.startswith(_BZ2_MAGIC):
        return "bzip2"
    if head.startswith(_XZ_MAGIC):
        return "xz"
    if head.startswith(_ZSTD_MAGIC):
        return "zstd"
    if head.startswith(_SEVENZ_MAGIC):
        return "7z"
    if head.startswith(_RAR_MAGIC):
        return "rar"
    if (
        len(tar_probe) >= _TAR_MAGIC_OFFSET + 6
        and tar_probe[_TAR_MAGIC_OFFSET : _TAR_MAGIC_OFFSET + 6] in _TAR_MAGIC
    ):
        return "tar"
    return None


def _member_name_issue(name: str) -> str | None:
    if not name or _CONTROL_RE.search(name):
        return "empty-or-control"
    if "\\" in name:
        return "backslash"
    if name.startswith("/") or re.match(r"^[A-Za-z]:", name):
        return "absolute"
    if any(part == ".." for part in name.split("/")):
        return "traversal"
    return None


class _Budget:
    """Decompressed-byte meter shared across nesting levels."""

    def __init__(self, bounds: ArchiveBounds) -> None:
        self.bounds = bounds
        self.produced = 0

    def add(self, n: int, label: str) -> str | None:
        self.produced += n
        if self.produced > self.bounds.max_decompressed_bytes:
            return f"archive-bomb:decompressed-exceeds:{label}:{self.bounds.max_decompressed_bytes}"
        return None


# ── Bounded spools ───────────────────────────────────────────────────


def _spool() -> IO[bytes]:
    return tempfile.SpooledTemporaryFile(max_size=_SPOOL_MEMORY_BYTES)


def _size_of(handle: IO[bytes]) -> int:
    handle.seek(0, 2)
    size = handle.tell()
    handle.seek(0)
    return size


def _new_decompressor(kind: str) -> Any:
    if kind == "gzip":
        return zlib.decompressobj(16 + zlib.MAX_WBITS)
    if kind == "bzip2":
        return bz2.BZ2Decompressor()
    if kind == "xz":
        return lzma.LZMADecompressor()
    raise ValueError(f"no bounded decompressor for {kind!r}")


def _decompress_into(
    kind: str, source: IO[bytes], out: IO[bytes], budget: _Budget, label: str, compressed_size: int
) -> list[str]:
    """Stream every member of a gzip / bzip2 / xz stream into ``out`` under
    the budget. A stream that ends mid-member is truncated; bytes after the
    last member that are not another member are trailing data (Python's own
    readers refuse both, so a later stage would fail on them anyway)."""
    magic = _STREAM_MAGIC[kind]
    cap = budget.bounds.max_decompressed_bytes
    decomp = _new_decompressor(kind)
    pending = b""
    produced = 0
    while True:
        # ``max_length`` is always >= 1 here (produced <= cap, else we returned):
        # a zero would mean UNLIMITED for zlib and defeat the guard.
        room = cap - produced + 1
        if kind == "gzip":
            if not pending:
                pending = source.read(_READ_CHUNK)
                if not pending:
                    return [f"archive-corrupt:{label}:{kind}:truncated"]
            chunk = decomp.decompress(pending, room)
            pending = decomp.unconsumed_tail
        elif decomp.needs_input:
            if not pending:
                pending = source.read(_READ_CHUNK)
                if not pending:
                    return [f"archive-corrupt:{label}:{kind}:truncated"]
            chunk = decomp.decompress(pending, room)
            pending = b""
        else:
            chunk = decomp.decompress(b"", room)
        produced += len(chunk)
        issue = budget.add(len(chunk), label)
        if issue:
            return [issue]
        out.write(chunk)
        if not decomp.eof:
            continue
        # End of one member: a following member restarts the decompressor
        # (concatenated gzip / bz2 / xz are ONE logical stream to a reader).
        tail = decomp.unused_data + pending
        while len(tail) < len(magic):
            more = source.read(_READ_CHUNK)
            if not more:
                break
            tail += more
        if not tail:
            break
        if not tail.startswith(magic):
            return [f"archive-corrupt:{label}:{kind}:trailing-data"]
        decomp = _new_decompressor(kind)
        pending = tail
    if compressed_size > 0 and produced / compressed_size > budget.bounds.max_ratio:
        return [
            f"archive-bomb:ratio-exceeds:{label}:{produced / compressed_size:.1f}>{budget.bounds.max_ratio}"
        ]
    return []


def _bounded_decompress(
    kind: str, source: IO[bytes], budget: _Budget, label: str, compressed_size: int
) -> tuple[IO[bytes] | None, list[str]]:
    """Stream-decompress ``source`` under the budget into a bounded spool.
    Returns the spool positioned at 0 (for nested inspection) or issues."""
    out = _spool()
    try:
        issues = _decompress_into(kind, source, out, budget, label, compressed_size)
    except _CORRUPT_EXC as exc:
        issues = [f"archive-corrupt:{label}:{kind}:{type(exc).__name__}"]
    if issues:
        out.close()
        return None, issues
    out.seek(0)
    return out, []


def _spool_member(
    handle: IO[bytes], head: bytes, budget: _Budget, label: str
) -> tuple[IO[bytes] | None, list[str]]:
    """Copy one nested-archive member into a bounded spool (its bytes were
    already budgeted by the enclosing archive; the spool itself is capped)."""
    cap = budget.bounds.max_decompressed_bytes
    out = _spool()
    out.write(head)
    try:
        while True:
            chunk = handle.read(_READ_CHUNK)
            if not chunk:
                break
            out.write(chunk)
            if out.tell() > cap:
                out.close()
                return None, [f"archive-bomb:member-exceeds:{label}:{cap}"]
    except _CORRUPT_EXC as exc:
        out.close()
        return None, [f"archive-corrupt:{label}:{type(exc).__name__}"]
    out.seek(0)
    return out, []


def _inspect_nested(
    handle: IO[bytes],
    head: bytes,
    inner_kind: str,
    bounds: ArchiveBounds,
    budget: _Budget,
    label: str,
    depth: int,
) -> list[str]:
    if depth + 1 > bounds.max_nesting_depth:
        return [f"archive-bomb:nesting-exceeds:{label}:{bounds.max_nesting_depth}"]
    spool, issues = _spool_member(handle, head, budget, label)
    if issues or spool is None:
        return issues
    try:
        return _inspect_stream(inner_kind, spool, _size_of(spool), bounds, budget, label, depth + 1)
    finally:
        spool.close()


# ── Inspectors ───────────────────────────────────────────────────────


def _inspect_tar(
    source: IO[bytes], bounds: ArchiveBounds, budget: _Budget, label: str, depth: int
) -> list[str]:
    issues: list[str] = []
    try:
        # Opened outside the `with` below on purpose: a header that will not
        # even open is reported as `archive-corrupt`, distinct from member
        # findings; the handle is closed by the `with tar:` block.
        tar = tarfile.open(fileobj=source, mode="r:")  # noqa: SIM115
    except _CORRUPT_EXC as exc:
        return [f"archive-corrupt:{label}:tar:{type(exc).__name__}"]
    try:
        with tar:
            count = 0
            declared = 0
            for member in tar:
                count += 1
                if count > bounds.max_members:
                    issues.append(f"archive-bomb:members-exceed:{label}:{bounds.max_members}")
                    break
                name_issue = _member_name_issue(member.name)
                if name_issue:
                    issues.append(f"archive-member-unsafe:{label}:{name_issue}")
                    continue
                if member.issym() or member.islnk() or member.isdev() or member.isfifo():
                    issues.append(f"archive-member-special:{label}:{member.name[:80]}")
                    continue
                declared += max(member.size, 0)
                if declared > bounds.max_decompressed_bytes:
                    issues.append(
                        f"archive-bomb:declared-exceeds:{label}:{bounds.max_decompressed_bytes}"
                    )
                    break
                if member.isfile() and member.size >= 8:
                    handle = tar.extractfile(member)
                    if handle is None:
                        continue
                    head = handle.read(_PROBE_BYTES)
                    inner_kind = detect_archive_kind(head[:8], head)
                    if inner_kind is None:
                        continue
                    issues.extend(
                        _inspect_nested(
                            handle,
                            head,
                            inner_kind,
                            bounds,
                            budget,
                            f"{label}/{member.name[:80]}",
                            depth,
                        )
                    )
    except _CORRUPT_EXC as exc:
        issues.append(f"archive-corrupt:{label}:tar:{type(exc).__name__}")
    return issues


def _inspect_zip(
    source: IO[bytes], bounds: ArchiveBounds, budget: _Budget, label: str, depth: int
) -> list[str]:
    issues: list[str] = []
    try:
        archive = zipfile.ZipFile(source)
    except _CORRUPT_EXC as exc:
        return [f"archive-corrupt:{label}:zip:{type(exc).__name__}"]
    try:
        with archive:
            infos = archive.infolist()
            if len(infos) > bounds.max_members:
                return [f"archive-bomb:members-exceed:{label}:{bounds.max_members}"]
            declared = 0
            compressed = 0
            for info in infos:
                name_issue = _member_name_issue(info.filename)
                if name_issue:
                    issues.append(f"archive-member-unsafe:{label}:{name_issue}")
                    continue
                if info.flag_bits & 0x1:
                    issues.append(f"archive-member-encrypted:{label}:{info.filename[:80]}")
                    continue
                declared += info.file_size
                compressed += info.compress_size
                if declared > bounds.max_decompressed_bytes:
                    issues.append(
                        f"archive-bomb:declared-exceeds:{label}:{bounds.max_decompressed_bytes}"
                    )
                    break
                if (
                    info.compress_size > 0
                    and info.file_size / info.compress_size > bounds.max_ratio
                ):
                    issues.append(f"archive-bomb:member-ratio-exceeds:{label}:{info.filename[:80]}")
                    break
            if not issues and compressed > 0 and declared / compressed > bounds.max_ratio:
                issues.append(
                    f"archive-bomb:ratio-exceeds:{label}:{declared / compressed:.1f}>{bounds.max_ratio}"
                )
            if issues:
                return issues
            budget_issue = budget.add(declared, label)
            if budget_issue:
                return [budget_issue]
            for info in infos:
                if info.is_dir() or info.file_size < 8:
                    continue
                member_label = f"{label}/{info.filename[:80]}"
                try:
                    with archive.open(info) as handle:
                        head = handle.read(_PROBE_BYTES)
                        inner_kind = detect_archive_kind(head[:8], head)
                        if inner_kind is None:
                            continue
                        issues.extend(
                            _inspect_nested(
                                handle, head, inner_kind, bounds, budget, member_label, depth
                            )
                        )
                except _CORRUPT_EXC as exc:
                    # A member the reader itself refuses (bad CRC, forged
                    # size, local/central name mismatch, unsupported method).
                    issues.append(f"archive-corrupt:{member_label}:zip:{type(exc).__name__}")
    except _CORRUPT_EXC as exc:
        issues.append(f"archive-corrupt:{label}:zip:{type(exc).__name__}")
    return issues


def _inspect_stream(
    kind: str,
    source: IO[bytes],
    compressed_size: int,
    bounds: ArchiveBounds,
    budget: _Budget,
    label: str,
    depth: int,
) -> list[str]:
    if kind in ("zstd", "7z", "rar"):
        return [f"archive-unsupported:{label}:{kind}: no bounded inspector — refused"]
    if kind == "zip":
        return _inspect_zip(source, bounds, budget, label, depth)
    if kind == "tar":
        return _inspect_tar(source, bounds, budget, label, depth)
    inner, issues = _bounded_decompress(kind, source, budget, label, compressed_size)
    if issues or inner is None:
        return issues
    try:
        # The decompressed stream may itself be an archive (tar.gz, zip-in-gz…).
        head = inner.read(_PROBE_BYTES)
        inner.seek(0)
        inner_kind = detect_archive_kind(head[:8], head)
        if inner_kind is None:
            return []
        if inner_kind == "tar":
            # .tar.gz is the ordinary bulk-export shape: same nesting level as
            # its wrapper (one logical archive), members still fully bounded.
            return _inspect_tar(inner, bounds, budget, f"{label}/tar", depth)
        if depth + 1 > bounds.max_nesting_depth:
            return [f"archive-bomb:nesting-exceeds:{label}/{inner_kind}:{bounds.max_nesting_depth}"]
        return _inspect_stream(
            inner_kind,
            inner,
            _size_of(inner),
            bounds,
            budget,
            f"{label}/{inner_kind}",
            depth + 1,
        )
    finally:
        inner.close()


def inspect_archive(path: str | Path, bounds: ArchiveBounds, label: str | None = None) -> list[str]:
    """Bounded inspection of ONE landed object. Empty list = not an archive,
    or an archive whose every bound holds. Never extracts to disk, never
    raises: a hostile or corrupt archive is an ``archive-corrupt`` issue."""
    bound_issues = bounds.validate()
    if bound_issues:
        return [f"archive-bounds-invalid:{i}" for i in bound_issues]
    target = Path(path)
    name = label or target.name
    try:
        with target.open("rb") as handle:
            head = handle.read(_PROBE_BYTES)
            kind = detect_archive_kind(head[:8], head)
            if kind is None:
                return []
            handle.seek(0)
            size = target.stat().st_size
            return _inspect_stream(kind, handle, size, bounds, _Budget(bounds), name, 0)
    except Exception as exc:
        # Last line of defence: whatever a crafted upstream file makes the
        # stdlib raise, the object is refused and the run reaches its receipt.
        return [f"archive-corrupt:{name}:unexpected:{type(exc).__name__}"]


def is_archive_media_type(media_type: str) -> bool:
    return media_type.lower() in ARCHIVE_MEDIA_TYPES

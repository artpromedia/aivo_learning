"""Reproduce the review-round P0: crafted / corrupt archives against the guard.

    cd ml && PYTHONPATH=src:tests/fixtures/downloader python \
        ../docs/aivo-model-program/evidence/cc-24/archive-guard-planted-defects.py

Before the fix `inspect_archive()` let `zipfile.BadZipFile` / `tarfile.ReadError`
escape for these bytes and `acquire_corpus` died without receipt or ledger. Every
row below must print an ``archive-corrupt`` / ``archive-bomb`` issue and "raised"
must never appear. Synthetic bytes only; nothing touches the network.
"""

from __future__ import annotations

import gzip
import sys
import tempfile
from pathlib import Path

import harness as hx
from aivo_ml.acquisition.archive_guard import ARCHIVE_GUARD_VERSION, ArchiveBounds, inspect_archive

CASES = {
    "bad-crc.zip": hx.zip_bad_crc,
    "forged-size.zip": hx.zip_forged_sizes,
    "name-mismatch.zip": hx.zip_name_mismatch,
    "truncated.tar": hx.tar_truncated,
    "truncated.tar.gz": hx.targz_truncated,
    "multi-member-bomb.gz": hx.gzip_multi_member_bomb,
    "nested-bad-crc.zip": lambda: hx.zip_bytes({"inner.zip": hx.zip_bad_crc()}),
    "trailing-garbage.gz": lambda: gzip.compress(b"fine") + b"garbage",
    "garbage-after-magic.zip": lambda: b"PK\x03\x04" + b"\x00" * 100,
    "magic-only.gz": lambda: b"\x1f\x8b",
    "legit-two-member.gz": lambda: gzip.compress(b"member one\n") + gzip.compress(b"member two\n"),
}


def main() -> int:
    print(
        f"archive guard {ARCHIVE_GUARD_VERSION}; bounds: maxDecompressedBytes=1 MiB, maxRatio=1000"
    )
    raised = 0
    with tempfile.TemporaryDirectory() as tmp:
        for name, builder in CASES.items():
            target = Path(tmp) / name
            target.write_bytes(builder())
            try:
                issues = inspect_archive(
                    target, ArchiveBounds(max_decompressed_bytes=1024 * 1024, max_ratio=1000.0)
                )
            except Exception as exc:  # the defect being guarded against
                raised += 1
                print(f"{name:26s} raised {type(exc).__name__}")
                continue
            print(f"{name:26s} -> {issues if issues else 'accepted (no issue)'}")
    print("RESULT:", "FAIL (exception escaped)" if raised else "PASS (no exception escaped)")
    return 1 if raised else 0


if __name__ == "__main__":
    sys.exit(main())

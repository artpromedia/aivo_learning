"""RunPod video entrypoint: refuse writable snapshots before loading the worker."""

from __future__ import annotations

import logging
import os
from itertools import chain
from pathlib import Path
from typing import TYPE_CHECKING

logger = logging.getLogger("aivo-video-startup")


def verify_read_only_snapshots() -> None:
    if os.geteuid() == 0:
        raise ValueError("video_runtime_root_refused")
    for key in ("AIVO_VIDEO_SNAPSHOT_DIR", "AIVO_VIDEO_LORA_HIGH_DIR", "AIVO_VIDEO_LORA_LOW_DIR"):
        value = os.environ.get(key, "")
        directory = Path(value)
        if not value or not directory.is_absolute() or not directory.is_dir():
            raise ValueError("video_snapshot_mount_required")
        for path in chain((directory,), directory.rglob("*")):
            if path.is_symlink() or os.access(path, os.W_OK):
                raise ValueError("video_snapshot_mount_not_read_only")
    for key in (
        "AIVO_VIDEO_SNAPSHOT_DOCUMENT",
        "AIVO_VIDEO_LORA_HIGH_DOCUMENT",
        "AIVO_VIDEO_LORA_LOW_DOCUMENT",
    ):
        document = Path(os.environ.get(key, ""))
        if not document.is_absolute() or not document.is_file():
            raise ValueError("video_snapshot_document_mount_required")
        if document.is_symlink() or os.access(document, os.W_OK):
            raise ValueError("video_snapshot_document_mount_not_read_only")


def main() -> int:
    logging.basicConfig(level=logging.INFO)
    try:
        verify_read_only_snapshots()
    except (OSError, ValueError) as exc:
        logger.error("video_mount_preflight_failed kind=%s", type(exc).__name__)
        return 1
    if TYPE_CHECKING:
        from runtime.video_worker import main as run_worker
    else:
        from video_worker import main as run_worker

    return run_worker()


if __name__ == "__main__":
    raise SystemExit(main())

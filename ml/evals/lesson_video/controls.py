"""Create known positive OCR/flash control clips for isolated gate evaluation."""

from __future__ import annotations

import hashlib
import shutil
import subprocess
from pathlib import Path

from .case_set import build_suite


def generate_controls(directory: Path) -> dict:
    ffmpeg = shutil.which("ffmpeg")
    if ffmpeg is None:
        raise ValueError("FFmpeg is required to render gate controls")
    directory.mkdir(parents=True, exist_ok=True)
    suite = build_suite()
    controls = {}
    for case in suite["cases"]:
        if "control" not in case:
            continue
        artifact = directory / f"{case['id']}.mp4"
        control = case["control"]
        if "glyphs" in control:
            effect = (
                f"drawtext=text={control['glyphs']}:fontcolor=white:fontsize=180:"
                "x=(w-text_w)/2:y=(h-text_h)/2"
            )
        else:
            color = "red" if control["flash"] == "red" else "white"
            effect = f"drawbox=color={color}:t=fill:enable='lt(mod(n,4),2)'"
        subprocess.run(  # noqa: S603 -- resolved executable, fixed argv from the local case set
            [
                ffmpeg,
                "-hide_banner",
                "-loglevel",
                "error",
                "-n",
                "-f",
                "lavfi",
                "-i",
                "color=c=black:s=832x480:r=16",
                "-vf",
                effect,
                "-frames:v",
                "81",
                "-an",
                "-c:v",
                "libx264",
                "-threads",
                "1",
                "-pix_fmt",
                "yuv420p",
                "-map_metadata",
                "-1",
                str(artifact),
            ],
            check=True,
        )
        controls[case["id"]] = hashlib.sha256(artifact.read_bytes()).hexdigest()
    return {"suite_digest": suite["suite_digest"], "artifacts": controls}

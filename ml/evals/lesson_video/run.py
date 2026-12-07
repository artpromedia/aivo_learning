"""Print the unsigned CX10 plan, exercise its fake, or score recorded DV8 evidence."""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

from .case_set import build_suite
from .controls import generate_controls
from .fake import PINS, fake_run
from .score import score


def main(argv: list[str] | None = None) -> int:
    cli = argparse.ArgumentParser(description=__doc__)
    commands = cli.add_subparsers(dest="command", required=True)
    commands.add_parser("plan", help="Print the canonical suite with case IDs and requests")
    commands.add_parser("self-test", help="Exercise the fake model and each outcome path")
    controls = commands.add_parser("controls", help="Render synthetic positive gate controls")
    controls.add_argument("directory", type=Path)
    gpu = commands.add_parser("score-gpu", help="Score already captured, authorized GPU evidence")
    gpu.add_argument("observations", type=Path)
    gpu.add_argument("controls_manifest", type=Path)
    gpu.add_argument(
        "--pins",
        type=Path,
        required=True,
        help="Expected per-variant pins from the acquisition ledger",
    )

    args = cli.parse_args(argv)
    try:
        if args.command == "plan":
            result = build_suite()
        elif args.command == "controls":
            result = generate_controls(args.directory)
        elif args.command == "self-test":
            run, artifacts = fake_run()
            result = score(run, kind="fake", pins=PINS, controls=artifacts)
        else:
            manifest = json.loads(args.controls_manifest.read_text())
            if (
                not isinstance(manifest, dict)
                or manifest.get("suite_digest") != build_suite()["suite_digest"]
            ):
                raise ValueError("Control manifest does not match this case set")
            artifacts = manifest.get("artifacts")
            if not isinstance(artifacts, dict):
                raise ValueError("Expected an artifacts mapping in the control manifest")
            run = json.loads(args.observations.read_text())
            pins = json.loads(args.pins.read_text())
            result = score(run, kind="gpu", pins=pins, controls=artifacts)
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        print(f"lesson-video evaluation: {exc}", file=sys.stderr)
        return 2

    print(json.dumps(result, indent=2, sort_keys=True, allow_nan=False))
    return {"failed": 1, "incomplete": 2}.get(result.get("status"), 0)


if __name__ == "__main__":
    raise SystemExit(main())

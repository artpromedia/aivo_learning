#!/usr/bin/env python3
"""Names-only preflight + run package for the exact model build (P10).

    python ml/scripts/qualification_run_package.py \\
        [--track derivative-training|stock-serving|operational-drills ...] \\
        [--as-of YYYY-MM-DD] [--out RUN-PACKAGE.json] [--markdown RUN-PACKAGE.md] \\
        [--registry-readback READBACK.json] [--budget-authority FILE] [--source-sha SHA]

Reports which NAMED inputs each real-environment track is missing (signer
key refs, dataset store, budget authority, image digests, stage authority,
credentials), validates the committed records locally (the 0.2.2 release's
lineage and held-out separation, the pinned edu-eval/1.0.2 thresholds and
scope, the eval pin, image evidence age, the deployable hold register) and
emits the exact run package (commands/workflows, needed input names,
expected evidence). Environment variables are read for PRESENCE only — a
value, its length or prefix never reaches stdout or the documents; a
verify-only release key, when present, verifies the historical signatures
in memory and nothing is signed.

Exit codes (house vocabulary; a preflight never measures, so never 0):
  1 FAIL              a local record contradicts itself or its pins
  2 BLOCKED_REAL_ENV  a credential / configuration / real-env input is absent
  3 HOLD              inputs are present; the run (or a human decision) is pending
  4 refused           usage error
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from datetime import date
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[1]
if str(ML_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.qualification_run_package import (  # noqa: E402
    EXIT_BY_OUTCOME,
    REPO_ROOT,
    TRACKS,
    build_run_package,
    render_markdown,
)

EXIT_REFUSED = 4


class _Parser(argparse.ArgumentParser):
    def error(self, message: str) -> None:  # type: ignore[override]
        raise ValueError(message)


def _source_sha() -> str | None:
    try:
        out = subprocess.run(
            ["git", "rev-parse", "HEAD"],  # noqa: S607 — fixed argv, read-only, repo cwd
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            check=False,
            timeout=30,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    sha = out.stdout.strip()
    return sha if out.returncode == 0 and len(sha) == 40 else None


def main(argv: list[str] | None = None, env: dict[str, str] | None = None) -> int:
    parser = _Parser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--track", action="append", choices=TRACKS, default=None)
    parser.add_argument(
        "--as-of", default=None, help="evidence-age reference date (default: today, UTC)"
    )
    parser.add_argument(
        "--out", default=None, help="write the aivo.qualification-run-package/1 JSON here"
    )
    parser.add_argument("--markdown", default=None, help="write the rendered run package here")
    parser.add_argument("--registry-readback", default=None)
    parser.add_argument("--budget-authority", default=None)
    parser.add_argument("--source-sha", default=None)
    try:
        args = parser.parse_args(argv)
        as_of = date.fromisoformat(args.as_of) if args.as_of else None
    except ValueError as exc:
        print(f"refused: {exc}", file=sys.stderr)
        return EXIT_REFUSED
    doc = build_run_package(
        REPO_ROOT,
        env if env is not None else dict(os.environ),
        as_of=as_of,
        tracks=args.track or TRACKS,
        registry_readback=Path(args.registry_readback) if args.registry_readback else None,
        budget_authority=Path(args.budget_authority) if args.budget_authority else None,
        source_sha=args.source_sha or _source_sha(),
    )
    if args.out:
        Path(args.out).write_text(
            json.dumps(doc, indent=2, sort_keys=True) + "\n", encoding="utf-8"
        )
    if args.markdown:
        Path(args.markdown).write_text(render_markdown(doc) + "\n", encoding="utf-8")
    print(f"qualification run package ({doc['asOf']}): {doc['outcome']}")
    for track in doc["tracks"]:
        print(f"  {track['id']}: {track['outcome']}")
        if track["missingInputs"]:
            print(f"    missing: {', '.join(track['missingInputs'])}")
        if track["awaitingAuthorityOrPrerequisite"]:
            print(f"    awaiting: {', '.join(track['awaitingAuthorityOrPrerequisite'])}")
        for check in track["checks"]:
            if check["status"] != "PASS":
                print(
                    f"    {check['status']:<16} {check['id']} {' '.join(check['issues'])}".rstrip()
                )
    return EXIT_BY_OUTCOME[doc["outcome"]]


if __name__ == "__main__":
    sys.exit(main())

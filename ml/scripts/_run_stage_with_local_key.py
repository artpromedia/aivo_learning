"""Session-local stage runner: loads the DEV receipt-signing key from the
session scratchpad (never from the repo, never onto a shell command line)
and executes one campaign stage. Production runs get their key from the
deployment's secret store instead; this wrapper exists only so a local
demonstration campaign can sign its receipts without shell-level secret
handling."""
from __future__ import annotations

import os
import sys
from pathlib import Path

KEY_FILE = Path(
    "/tmp/claude-0/-home-user-AIVO-LEARNING-ENTERPRISE-READY/"
    "33e5bf5f-d462-52d7-8be7-5c413a246490/scratchpad/receipt-key-v1.txt"
)

if __name__ == "__main__":
    if not KEY_FILE.exists():
        raise SystemExit("dev signing key file not found in session scratchpad")
    os.environ["AIVO_TRAINING_RECEIPT_KEY_V1"] = KEY_FILE.read_text().strip()
    sys.argv = ["run_tutor_engine_campaign.py", *sys.argv[1:]]
    exec(compile(Path(__file__).with_name("run_tutor_engine_campaign.py").read_text(),
                 "run_tutor_engine_campaign.py", "exec"))

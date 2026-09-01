"""Safe on-Pod environment probe CLI (CC-02 §3).

Writes ``environment-probe.redacted.json``: UTC time, kernel/OS release,
repository SHA + dirty count, nvidia-smi (name/count/VRAM/driver; UUIDs
redacted), torch/CUDA, CPU, RAM, disks, mount types for /workspace and
/models, resource limits, and the REQUIRED ENVIRONMENT NAMES WITH
PRESENCE-ONLY BOOLEANS. It never reads an environment value into the
document, REFUSES to run under shell tracing (set -x), and refuses to
write an output in which any secret value or credential-shaped string
appears.

Usage:
  python3 infra/runpod/scripts/qualify_pod.py --out /workspace/evidence/environment-probe.redacted.json \
      [--host-role pod|local-rehearsal] [--cwd REPO] [--workspace /workspace --workspace /models]

Exit: 0 PASS · 1 FAIL · 2 BLOCKED_REAL_ENV · 3 HOLD · 4 refused (tracing / leak).
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aivo_runpod.probe import (
    ProbeRefused,
    default_host_role,
    leak_checked,
    probe_environ,
    run_probe,
    subprocess_runner,
    write_probe,
)
from aivo_runpod.qualification import EXIT_CODES, sign_if_possible


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--out", required=True)
    parser.add_argument("--host-role", choices=("pod", "local-rehearsal"))
    parser.add_argument("--cwd", default=str(Path(__file__).resolve().parents[3]))
    parser.add_argument(
        "--workspace", action="append", default=None, help="mount points to inspect (repeatable)"
    )
    args = parser.parse_args(argv)

    environ = probe_environ()
    host_role = args.host_role or default_host_role(environ)
    workspaces = tuple(args.workspace) if args.workspace else ("/workspace", "/models")
    try:
        document = run_probe(
            subprocess_runner,
            environ,
            Path(args.cwd),
            host_role=host_role,
            workspace_paths=workspaces,
        )
        document.update(
            step="probe",
            checklistSection="§3",
            detail="; ".join(document["statusReasons"]) or "every mandatory measurement succeeded",
            command="python3 infra/runpod/scripts/qualify_pod.py --out "
            f"{args.out} --host-role {host_role}",
        )
        # Leak-check FIRST (this appends the leakScan block), sign the
        # finished document, then write: the signature covers everything on
        # disk, and the write's guard scan adds nothing.
        checked = leak_checked(document, environ)
        write_probe(sign_if_possible(checked, "infra.runpod.qualify_pod"), Path(args.out), environ)
    except ProbeRefused as exc:
        print(
            json.dumps(
                {"kind": "runpod-environment-probe", "status": "REFUSED", "detail": str(exc)},
                indent=2,
            )
        )
        return 4
    summary = {
        "status": document["status"],
        "statusReasons": document["statusReasons"],
        "gpuCount": document["gpu"].get("count"),
        "out": args.out,
    }
    print(json.dumps(summary, indent=2, sort_keys=True))
    return EXIT_CODES[document["status"]]


if __name__ == "__main__":
    raise SystemExit(main())

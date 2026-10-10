"""Test driver for ``ml/runtime/supervisor.py`` (TESTS ONLY).

Runs the REAL supervisor CLI in a subprocess with the two seams that need
a GPU host replaced by fixtures: the static preflight (its real steps need
transformers + a verified snapshot; ``test_runtime_and_runpod.py`` covers
them) and the sealed-cache verifier (``freeze_snapshot`` semantics, covered
by the cache-sync tests). Everything else — the engine child, the ingress
child, the live verification through the real listener, signals, drain —
is the production code path.

    python supervisor_driver.py <mode> -- <supervisor argv…>

modes: ``ok`` | ``static-fail`` | ``cache-fail``
"""

from __future__ import annotations

import faulthandler
import json
import signal
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[0] / "runtime"))
sys.path.insert(0, str(HERE))

import runtime_testkit as tk  # noqa: E402
import startup_validation as sv  # noqa: E402
import supervisor  # noqa: E402


def main() -> int:
    faulthandler.register(signal.SIGUSR1, all_threads=True)
    mode = sys.argv[1]
    argv = sys.argv[2:]
    if argv and argv[0] == "--":
        argv = argv[1:]
    target_path = argv[argv.index("--release-target") + 1]
    target = json.loads(Path(target_path).read_text())

    def fake_static(inputs: sv.StartupInputs, _env: dict[str, str]) -> sv.StartupReport:
        failing = (
            {"model_snapshot_hashes": "weights digest mismatch (planted)"}
            if mode == "static-fail"
            else None
        )
        return sv.StartupReport.from_dict(
            tk.static_report_document(target, inputs.replica_name, failing=failing)
        )

    def fake_seal(
        _snapshot_dir: str, _digest: str, _report: sv.StartupReport, **_kw: str
    ) -> tuple[str, str]:
        if mode == "cache-fail":
            return "failed", "cache-not-sealed:directory-writable (planted)"
        return "ok", "fixture: verified + sealed"

    supervisor.static_preflight = fake_static
    supervisor.verify_sealed_cache = fake_seal
    return supervisor.main(argv)


if __name__ == "__main__":
    sys.exit(main())

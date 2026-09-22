"""Hermetic ambient environment for the aivo-ml suite (CC-02 §6 repo-tests).

The suite runs on three kinds of host and must reach the SAME verdicts on
every one of them:

* a developer laptop that holds no program secrets,
* Linux CI (``ml-validate``), which installs only the pinned toolchain and
  carries no ``AIVO_*`` configuration at all,
* a qualified training Pod, which legitimately carries the program's
  rotated receipt key (``AIVO_TRAINING_RECEIPT_KEY_V4`` since the
  2026-09-20 rotation; V3 (compromised) and V2 are verification-only, V1
  retired — ml/approvals/signing-policy.json), the
  object-store credentials, the pinned image digest and the RunPod
  identity variables.

Every test that needs a signing key sets its OWN synthetic key
(``monkeypatch.setenv("AIVO_TRAINING_RECEIPT_KEY_V1", ...)``), and the
fail-closed tests delete it again to prove "no keyring" is refused. Both
assume the process holds no OTHER key: ``keyring_from_env`` signs with the
highest version present, so an ambient ``_V2`` beside a test's ``_V1``
signs documents the test's verifying keyring cannot check
(``unknown-key-version:2``), and a test that deletes ``_V1`` to simulate
"no keyring" still verifies happily against ``_V2``. The CC-02 repo-tests
gate saw exactly that on the Pod: dozens of failures that never reproduce
on a laptop, and that a hard-coded ``_V2`` would only move to the next
rotation.

So the ambient PROGRAM configuration is removed from ``os.environ`` before
collection — ``pytest_configure`` runs before any test module is imported,
so import-time reads and every subprocess a test builds from ``os.environ``
see the same clean environment — and restored when the session ends. What
is stripped is configuration, never toolchain:

* ``AIVO_*`` — receipt / fingerprint / review / suite signing keys,
  object-store credentials and pins, image and snapshot digests, Pod
  identity, hosted-route credentials, private evidence directories;
* ``RUNPOD_*`` — the Pod identity that flips ``host_role`` to ``pod``.

``CUDA_VISIBLE_DEVICES``, ``HF_HUB_OFFLINE``, ``PYTHONPATH`` and the rest
of the toolchain environment are left alone: a test whose assertions pin a
gateless CPU host hides the accelerator for ITS OWN subprocess (the CLI
helpers set ``CUDA_VISIBLE_DEVICES=""`` per child) or opts its module into
the ``no_cuda`` fixture below, rather than hiding a real GPU from the tests
that measure it. Likewise the evaluation runner's code sha: a checkout
answers ``git rev-parse``, the Pod's archive does not, so the toy-run
helper pins ``AIVO_EVAL_CODE_SHA`` per child instead of asking the host.

The stripped NAMES (never values) are printed in the pytest header so the
Pod's repo-tests log records what the suite refused to inherit.

ONE toolchain exception, applied only when measured and reported in the
same header line: on client CPUs whose oneDNN selects bf16 kernels that
cannot run backward (``avx2_vnni_2`` — Core Ultra class), the session pins
``ONEDNN_MAX_CPU_ISA=AVX2`` so the bf16 toy-training tests reach the same
verdicts as CI and the Pod instead of failing on a kernel-selection quirk.
An operator's own ``ONEDNN_MAX_CPU_ISA`` is never overridden.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys
from collections.abc import MutableMapping
from pathlib import Path

import pytest

#: Ambient program configuration the suite never inherits. Prefixes, not an
#: allowlist of names: the next rotated key or store pin must be covered on
#: the day it is added to the Pod template, not after the next red gate.
AMBIENT_PROGRAM_ENV = re.compile(r"^(AIVO_|RUNPOD_)")

_stripped: dict[str, str] = {}
_onednn_cap: dict[str, str] = {}


def strip_ambient_program_env(environ: MutableMapping[str, str]) -> dict[str, str]:
    """Remove every ambient program variable from ``environ`` IN PLACE and
    return what was removed (name → value) so it can be restored."""
    return {name: environ.pop(name) for name in list(environ) if AMBIENT_PROGRAM_ENV.match(name)}


def _onednn_bf16_backward_gap() -> bool:
    """True when this host's oneDNN selects bf16 kernels it cannot run
    BACKWARD (``avx2_vnni_2`` client CPUs, e.g. Core Ultra): the bf16 toy
    training runs would fail on a kernel-selection quirk the suite is not
    measuring. Probed in a SUBPROCESS because oneDNN reads
    ``ONEDNN_MAX_CPU_ISA`` once, at its first primitive creation."""
    try:
        cpuinfo = Path("/proc/cpuinfo").read_text(encoding="ascii", errors="replace")
    except OSError:
        return False
    flags = next((line for line in cpuinfo.splitlines() if line.startswith("flags")), "")
    # only the client-VNNI family without AVX-512 takes the avx2_vnni_2 path
    if " avx_vnni" not in flags or " avx512f" in flags:
        return False
    probe = (
        "import torch, torch.nn as nn;"
        "c = nn.Conv1d(2, 2, 3).to(torch.bfloat16);"
        "c(torch.randn(1, 2, 8, dtype=torch.bfloat16)).sum().backward()"
    )
    try:
        result = subprocess.run(
            [sys.executable, "-c", probe],
            capture_output=True,
            text=True,
            timeout=120,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return False
    return result.returncode != 0 and "DNNL" in (result.stderr or "")


def pytest_configure(config: pytest.Config) -> None:
    _stripped.update(strip_ambient_program_env(os.environ))
    if "ONEDNN_MAX_CPU_ISA" not in os.environ and _onednn_bf16_backward_gap():
        # reference-AVX2 kernels support bf16 backward; the cap reaches CLI
        # subprocesses through the inherited environment
        os.environ["ONEDNN_MAX_CPU_ISA"] = "AVX2"
        _onednn_cap["ONEDNN_MAX_CPU_ISA"] = "AVX2"


def _hermetic_env_line() -> str:
    if not _stripped:
        line = "hermetic env: no ambient AIVO_*/RUNPOD_* variables were present"
    else:
        names = ", ".join(sorted(_stripped))
        line = (
            f"hermetic env: stripped {len(_stripped)} ambient variable(s) for the session: {names}"
        )
    if _onednn_cap:
        line += " | ONEDNN_MAX_CPU_ISA=AVX2 (this CPU's oneDNN lacks bf16 backward on avx2_vnni_2)"
    return line


def pytest_report_header(config: pytest.Config) -> list[str]:
    return [_hermetic_env_line()]


def pytest_terminal_summary(terminalreporter: pytest.TerminalReporter) -> None:
    # The Pod's repo-tests step runs ``pytest -q`` (no header) and records the
    # log, so the stripped NAMES are repeated where ``-q`` still prints; the
    # step's count parser reads only the final "N passed" line.
    terminalreporter.write_line(_hermetic_env_line())


def pytest_unconfigure(config: pytest.Config) -> None:
    os.environ.update(_stripped)
    _stripped.clear()
    if _onednn_cap:
        os.environ.pop("ONEDNN_MAX_CPU_ISA", None)
        _onednn_cap.clear()


@pytest.fixture
def no_cuda(monkeypatch: pytest.MonkeyPatch) -> None:
    """Pin ``torch.cuda.is_available()`` to False for a test whose receipts
    prove the CPU-toy MACHINERY (``gpuEvidence`` BLOCKED_REAL_ENV with null
    fields, never numbers). Opt-in per module (``pytest.mark.usefixtures``),
    never autouse: the tests that measure a real accelerator keep seeing it.
    The production no-CUDA branch still runs — nothing is stubbed with a
    canned record."""
    torch = pytest.importorskip("torch")
    monkeypatch.setattr(torch.cuda, "is_available", lambda: False)

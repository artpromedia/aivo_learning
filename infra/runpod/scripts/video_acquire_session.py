#!/usr/bin/env python3
"""Prompt privately for acquisition credentials and run the canonical acquisition CLI."""

from __future__ import annotations

import argparse
import getpass
import os
import subprocess
import sys
import warnings
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "ml/src"))

from aivo_ml.signing_policy import (  # noqa: E402
    SigningPolicy,
    SigningPolicyViolation,
    policy_keyring,
)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("acquire_args", nargs=argparse.REMAINDER)
    args = parser.parse_args(argv)
    forwarded = args.acquire_args
    if forwarded[:1] == ["--"]:
        forwarded = forwarded[1:]
    if not forwarded:
        parser.error("supply acquisition arguments after --")
    policy = SigningPolicy.load()
    key_name = policy.keyrings["training-receipt"].active_env
    env = dict(os.environ)
    for name in tuple(env):
        if name.startswith("AIVO_TRAINING_RECEIPT_KEY_V") and name != key_name:
            env.pop(name)
    for name in ("AIVO_RUNPOD_API_KEY", "RUNPOD_API_KEY"):
        env.pop(name, None)
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", getpass.GetPassWarning)
            for name in ("HF_TOKEN", key_name):
                if not env.get(name):
                    env[name] = getpass.getpass(f"{name} (hidden; session only): ")
                if not env[name].strip():
                    raise ValueError("empty acquisition credential")
        policy_keyring(env, "training-receipt", policy, execution_context="real")
    except (
        getpass.GetPassWarning,
        EOFError,
        KeyboardInterrupt,
        ValueError,
        SigningPolicyViolation,
    ) as exc:
        print(f"acquisition credential prompt refused: {type(exc).__name__}", file=sys.stderr)
        return 2
    try:
        return subprocess.call(  # noqa: S603 -- fixed acquisition executable; no shell
            [sys.executable, str(ROOT / "ml/scripts/acquire_base_model.py"), "acquire", *forwarded],
            cwd=ROOT,
            env=env,
        )
    except OSError as exc:
        print(f"acquisition process unavailable: {type(exc).__name__}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())

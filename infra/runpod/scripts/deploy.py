"""RunPod deployment CLI (Prompt 03 WS1; CC-03 adds ``verify`` / ``sync``).

plan / create / inspect / update / drain / terminate / verify / sync over a
typed deployment config.

  * ``plan``   — pure dry run (validate + render); never touches the network.
  * ``verify`` — render + validate one template or ``--all`` of them, check
    the cross-deployment identity invariants and (optionally) diff the
    rendered digests against ``--expected-digests``; ``--write-digests``
    regenerates that record. Never touches the network.
  * ``sync``   — diff DESIRED (rendered) vs ACTUAL (control plane, by
    idempotency key). Without ``--execute`` it is a pure diff. With
    ``--execute`` it is REFUSED unless execute-mode validation is clean
    (pinned, non-placeholder digests; approved registry; snapshot object
    key; principal + secrets consistent) AND ``AIVO_RUNPOD_API_KEY`` is
    present; then it creates the Pod when absent and is a no-op when in
    sync. Run it twice: one Pod.
  * ``create`` enforces the cost ceiling and replica cap before any
    control-plane call and is idempotent by the config's idempotency key.

Without AIVO_RUNPOD_API_KEY every real operation reports blocked_real_env
(exit 2) with the exact operator command — never a silent skip, never
invented evidence. ``--fake`` drives the same lifecycle against the
in-memory control plane (CI and rehearsals). A template carrying a secret
VALUE, an unknown key or a malformed field is refused at load (exit 1).

Receipts are PRIVATE Pod evidence and never live in the repository tree:
they go to ``--receipts-dir`` or ``$AIVO_PRIVATE_EVIDENCE_DIR/runpod-receipts``
(either must be OUTSIDE the repository, else exit 4); a network-free
operation (plan, verify, sync without --execute, anything --fake) without
one uses a temporary directory; a real control-plane operation without one
is refused (exit 4). Output and receipts carry only the allowlist
projection of a Pod record — never its id, address or ports.

Usage:
  python3 infra/runpod/scripts/deploy.py plan      --config <deployment.json>
  python3 infra/runpod/scripts/deploy.py verify    --config <deployment.json> | --all
                                                    [--expected-digests FILE] [--write-digests FILE]
  python3 infra/runpod/scripts/deploy.py sync      --config <deployment.json> [--execute] [--fake]
  python3 infra/runpod/scripts/deploy.py create    --config <deployment.json> [--fake]
  python3 infra/runpod/scripts/deploy.py inspect   --config <deployment.json> --pod-id <id> [--fake]
  python3 infra/runpod/scripts/deploy.py drain     --config <deployment.json> --pod-id <id> [--fake]
  python3 infra/runpod/scripts/deploy.py terminate --config <deployment.json> --pod-id <id> [--fake]
      [--receipts-dir <outside-the-repo>]   # or export AIVO_PRIVATE_EVIDENCE_DIR=<outside-the-repo>
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aivo_runpod.client import FakeRunPodClient, RunPodClient, RunPodSdkClient
from aivo_runpod.config import DeploymentConfig
from aivo_runpod.lifecycle import DeploymentLifecycle
from aivo_runpod.sync import (
    ConfigLoadError,
    load_config_file,
    rendered_digest_record,
    sync_deployment,
    verify_configs,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
PRIVATE_EVIDENCE_ENV = "AIVO_PRIVATE_EVIDENCE_DIR"
RECEIPTS_SUBDIR = "runpod-receipts"
DEPLOYMENTS_DIR = Path(__file__).resolve().parents[1] / "deployments"
EXIT_REFUSED_RECEIPTS_DIR = 4


def _inside_repo(path: Path) -> bool:
    try:
        path.expanduser().resolve().relative_to(REPO_ROOT.resolve())
    except ValueError:
        return False
    return True


def resolve_receipts_dir(
    operation: str,
    explicit: str | None,
    execute: bool,
    fake: bool,
    environ: dict[str, str] | None = None,
) -> tuple[Path | None, str | None]:
    """``(directory, refusal)``. Never inside the repository tree."""
    env = os.environ if environ is None else environ
    private = (env.get(PRIVATE_EVIDENCE_ENV) or "").strip()
    candidate: Path | None = None
    if explicit:
        candidate = Path(explicit).expanduser()
    elif private:
        candidate = Path(private).expanduser() / RECEIPTS_SUBDIR
    if candidate is not None:
        if _inside_repo(candidate):
            return None, (
                "receipts-dir-inside-repository: lifecycle receipts are private Pod evidence; "
                f"point --receipts-dir / {PRIVATE_EVIDENCE_ENV} OUTSIDE the repository"
            )
        return candidate, None
    network_free = operation in ("plan", "verify") or (operation == "sync" and not execute) or fake
    if network_free:
        return Path(tempfile.mkdtemp(prefix="aivo-runpod-receipts-")), None
    return None, (
        f"receipts-dir-required: set {PRIVATE_EVIDENCE_ENV} (or --receipts-dir) to a directory "
        "OUTSIDE the repository before a real control-plane operation; receipts hold Pod evidence"
    )


OPERATIONS: tuple[str, ...] = (
    "plan",
    "create",
    "inspect",
    "update",
    "drain",
    "terminate",
    "verify",
    "sync",
)
EXIT_BY_OUTCOME = {"ok": 0, "refused": 1, "failed": 1, "blocked_real_env": 2}


def load_config(path: str) -> DeploymentConfig:
    """Strict loader (see :func:`aivo_runpod.sync.load_config_file`)."""
    return load_config_file(path)


def _base_sha() -> str:
    try:
        out = subprocess.run(
            ["git", "rev-parse", "HEAD"],  # noqa: S607 — git resolved from PATH by design
            check=False,
            capture_output=True,
            text=True,
            timeout=10,
        )
        return out.stdout.strip() if out.returncode == 0 else "unknown"
    except (OSError, subprocess.TimeoutExpired):
        return "unknown"


def _verify(args: argparse.Namespace, lifecycle: DeploymentLifecycle) -> int:
    # rglob, not glob: the ADR 0024 pool templates live in
    # deployments/dual-model/ and the benchmark templates in
    # deployments/benchmarks/. A non-recursive glob left 7 of the 10
    # committed templates outside every identity, digest-pinning and
    # drift check — including the four this program deploys.
    paths = sorted(DEPLOYMENTS_DIR.rglob("*.json")) if args.all else [Path(args.config)]
    expected = None
    if args.expected_digests:
        expected = json.loads(Path(args.expected_digests).read_text(encoding="utf-8"))
    report = verify_configs(paths, lifecycle, expected, allow_unpinned=args.allow_unpinned)
    if args.write_digests:
        head = _base_sha()
        record = rendered_digest_record(paths, lifecycle, args.base_sha or head, head)
        target = Path(args.write_digests)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(record, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        report["digestsWrittenTo"] = str(target)
    print(json.dumps(report, indent=2, sort_keys=True))
    return 0 if report["outcome"] == "ok" else 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("operation", choices=OPERATIONS)
    parser.add_argument("--config", help="deployment template JSON")
    parser.add_argument(
        "--all", action="store_true", help="verify every infra/runpod/deployments/**/*.json"
    )
    parser.add_argument(
        "--expected-digests", help="verify: rendered-config-digests.json to diff against"
    )
    parser.add_argument(
        "--write-digests", help="verify: regenerate the rendered-config-digests record here"
    )
    parser.add_argument(
        "--base-sha",
        help="verify --write-digests: the AUDITED base SHA the record is evidence for "
        "(git HEAD is recorded separately as runHeadSha; defaults to HEAD)",
    )
    parser.add_argument(
        "--allow-unpinned",
        action="store_true",
        help="verify: the CI template gate; null digests alone do not refuse, anything else does",
    )
    parser.add_argument("--pod-id")
    parser.add_argument("--changes", help="JSON object of changes (update only)")
    parser.add_argument(
        "--fake", action="store_true", help="in-memory control plane (CI/rehearsal)"
    )
    parser.add_argument(
        "--execute",
        action="store_true",
        help="sync: apply (create when absent); refused unless pinned + credentialed",
    )
    parser.add_argument(
        "--receipts-dir",
        help="where signed lifecycle receipts go (OUTSIDE the repository; default "
        f"${PRIVATE_EVIDENCE_ENV}/{RECEIPTS_SUBDIR}; a temp dir for network-free operations)",
    )
    args = parser.parse_args(argv)

    if not args.config and not (args.operation == "verify" and args.all):
        parser.error("--config is required (or `verify --all`)")

    receipts_dir, refusal = resolve_receipts_dir(
        args.operation, args.receipts_dir, args.execute, args.fake
    )
    if receipts_dir is None:
        print(
            json.dumps(
                {"operation": args.operation, "outcome": "refused", "detail": refusal}, indent=2
            )
        )
        return EXIT_REFUSED_RECEIPTS_DIR

    client: RunPodClient = FakeRunPodClient() if args.fake else RunPodSdkClient()
    lifecycle = DeploymentLifecycle(client, receipts_dir)

    if args.operation == "verify":
        return _verify(args, lifecycle)

    try:
        config = load_config(args.config)
    except ConfigLoadError as exc:
        print(
            json.dumps(
                {"operation": args.operation, "outcome": "refused", "detail": str(exc)}, indent=2
            )
        )
        return 1

    if args.operation == "sync":
        result_doc = sync_deployment(config, client, lifecycle, execute=args.execute)
        result_doc["receiptsDir"] = str(receipts_dir)
        print(json.dumps(result_doc, indent=2, sort_keys=True))
        return EXIT_BY_OUTCOME[result_doc["outcome"]]

    if args.operation == "plan":
        result = lifecycle.plan(config)
    elif args.operation == "create":
        result = lifecycle.create(config)
    elif args.operation == "update":
        if not args.pod_id or not args.changes:
            parser.error("update requires --pod-id and --changes")
        result = lifecycle.update(config, args.pod_id, json.loads(args.changes))
    else:
        if not args.pod_id:
            parser.error(f"{args.operation} requires --pod-id")
        result = getattr(lifecycle, args.operation)(config, args.pod_id)

    print(
        json.dumps({**result.to_dict(), "receiptsDir": str(receipts_dir)}, indent=2, sort_keys=True)
    )
    return EXIT_BY_OUTCOME[result.outcome]


if __name__ == "__main__":
    raise SystemExit(main())

"""Release-target CLI (C01): inventory | compile | check | render | observe.

  inventory  walk every executable training/serving entrypoint and classify
             each unresolved field (consumer / environment / producer /
             current evidence / required action / class). ``--check`` exits
             non-zero only when an unresolved executable field has no owner,
             a target carries a secret VALUE, or a machine path leaked.
  compile    one template + the signed evidence + the operator's REAL
             observations → one ``aivo.release-target/1`` document. Never
             touches the network. Exit 1 when validation refuses; with
             ``--deployable`` also when anything is unresolved.
  check      compile every committed template (``--all``) or one
             (``--template``) with the committed evidence. The default lane
             (``--allow-unpinned``) tolerates a template whose snapshot is
             still null and reports unresolved external inputs; the apply
             lane (``--deployable``) refuses anything short of resolved —
             the F02 split of check-model-serving-manifests.mjs.
             ``--secrets-present`` reports referenced secret NAMES as
             present/missing in this environment (never values).
  render     a resolved target → the RunPod create spec / v2 request, the
             per-replica Kubernetes binding ConfigMap, or the gateway env.
  observe    READ-ONLY RunPod readbacks (GPU catalog availability/price;
             network volumes) written to a file the compiler consumes.
             Needs AIVO_RUNPOD_API_KEY; without it exit 2 (blocked_real_env)
             with the exact operator command.

Generated files go under infra/runpod/release-targets/<env>/<name>/ (git-
ignored). The source examples in deployments/ are never edited.

Exit codes: 0 ok · 1 refused · 2 blocked_real_env · 3 usage/input error.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aivo_runpod.client import RUNPOD_API_KEY_ENV, RunPodUnavailable
from aivo_runpod.config import GPU_PROFILES
from aivo_runpod.inventory import build_inventory, check_inventory
from aivo_runpod.release_target import (
    ENVIRONMENTS,
    RELEASE_TARGETS_DIR,
    ReleaseTargetError,
    ReleaseTargetUnresolved,
    compile_release_target,
    git_head_sha,
    is_unpinned_only,
    load_json,
    load_template,
    render_gateway_env,
    render_k8s_binding_configmap,
    render_runpod_create_request,
    render_runpod_create_spec,
    repo_relative,
    secrets_presence,
    snapshot_document_path_for,
    write_release_target,
)

REPO_ROOT = Path(__file__).resolve().parents[3]
DEPLOYMENTS_DIR = REPO_ROOT / "infra" / "runpod" / "deployments"
DEFAULT_IMAGE_EVIDENCE = REPO_ROOT / "infra" / "k8s" / "model-serving" / "supply-chain-record.json"
EXIT_OK, EXIT_REFUSED, EXIT_BLOCKED, EXIT_USAGE = 0, 1, 2, 3


def _print(doc: Any) -> None:
    print(json.dumps(doc, indent=2, sort_keys=True))


def _optional_json(path: str | None) -> Any:
    return load_json(path) if path else None


def committed_templates() -> list[Path]:
    """Every release template — the benchmark profile records are fixtures."""
    return sorted(p for p in DEPLOYMENTS_DIR.rglob("*.json") if "benchmarks" not in p.parts)


def _compile_one(args: argparse.Namespace, template: Path) -> dict[str, Any]:
    snapshot_path = args.snapshot_document
    if not snapshot_path:
        _raw, config, _ext = load_template(template)
        found = snapshot_document_path_for(config)
        snapshot_path = str(found) if found else None
    image_evidence = _optional_json(args.image_evidence or str(DEFAULT_IMAGE_EVIDENCE))
    return compile_release_target(
        template,
        image_evidence=image_evidence,
        snapshot_document=_optional_json(snapshot_path),
        bundle_manifest=_optional_json(getattr(args, "bundle_manifest", None)),
        registry_readback=_optional_json(getattr(args, "registry_readback", None)),
        storage_observations=_optional_json(getattr(args, "storage_observations", None)),
        gpu_observation=_optional_json(getattr(args, "gpu_observation", None)),
        environment=args.environment,
        source_sha=args.source_sha or git_head_sha(),
    )


def cmd_inventory(args: argparse.Namespace) -> int:
    doc = build_inventory(REPO_ROOT, source_sha=git_head_sha())
    issues = check_inventory(doc)
    if args.write:
        target = Path(args.write)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        doc["writtenTo"] = (
            repo_relative(target)
            if str(target.resolve()).startswith(str(REPO_ROOT.resolve()))
            else target.name
        )
    if args.summary_only:
        _print(
            {
                k: doc[k]
                for k in ("kind", "generatedAt", "sourceSha", "summary", "issues", "contentDigest")
            }
        )
    else:
        _print(doc)
    return EXIT_REFUSED if (args.check and issues) else EXIT_OK


def cmd_compile(args: argparse.Namespace) -> int:
    template = Path(args.template)
    try:
        doc = _compile_one(args, template)
    except ReleaseTargetError as exc:
        _print({"outcome": "refused", "detail": str(exc)})
        return EXIT_USAGE
    if args.secrets_present:
        doc["secretsPresent"] = secrets_presence(doc)
    if args.out_dir or args.write:
        written = write_release_target(
            doc, Path(args.out_dir) if args.out_dir else RELEASE_TARGETS_DIR
        )
        doc["writtenTo"] = [repo_relative(Path(w)) for w in written]
    _print(doc)
    if not doc["validation"]["passed"]:
        return EXIT_REFUSED
    if args.deployable and not doc["resolved"]:
        return EXIT_REFUSED
    return EXIT_OK


def cmd_check(args: argparse.Namespace) -> int:
    if not args.template and not args.all:
        print("check requires --template or --all", file=sys.stderr)
        return EXIT_USAGE
    templates = committed_templates() if args.all else [Path(args.template)]
    rows: list[dict[str, Any]] = []
    for template in templates:
        rel = repo_relative(template)
        try:
            _raw, config, _ext = load_template(template)
        except ReleaseTargetError as exc:
            rows.append({"path": rel, "status": "refused", "issues": [str(exc)], "unresolved": []})
            continue
        if not config.model_snapshot_digest or not config.snapshot_object_key:
            rows.append(
                {
                    "path": rel,
                    "name": config.name,
                    "workload": config.workload,
                    "status": "unpinned",
                    "issues": [],
                    "unresolved": [
                        {
                            "field": "model.snapshot",
                            "producer": "operator pin from the approved_for_adaptation snapshot document",
                            "requiredAction": f"pin modelSnapshotDigest/snapshotObjectKey in {rel}, then re-run check",
                        }
                    ],
                }
            )
            continue
        try:
            doc = _compile_one(args, template)
        except ReleaseTargetError as exc:
            rows.append(
                {
                    "path": rel,
                    "name": config.name,
                    "status": "refused",
                    "issues": [str(exc)],
                    "unresolved": [],
                }
            )
            continue
        issues = doc["validation"]["issues"]
        if doc["resolved"]:
            status = "resolved"
        elif not issues:
            status = "unresolved"
        elif is_unpinned_only(issues):
            status = "unpinned"  # only unpinned external inputs: tolerated by --allow-unpinned
        else:
            status = "refused"
        row: dict[str, Any] = {
            "path": rel,
            "name": doc["name"],
            "workload": doc["workload"],
            "status": status,
            "issues": doc["validation"]["issues"],
            "unresolved": doc["unresolved"],
            "approval": doc["approval"]["status"],
            "imageReference": doc["image"]["reference"],
            "contentDigest": doc["contentDigest"],
        }
        if args.secrets_present:
            row["secretsPresent"] = secrets_presence(doc)
        rows.append(row)
    refused = any(r["status"] == "refused" for r in rows)
    unpinned = any(r["status"] == "unpinned" for r in rows)
    not_resolved = any(r["status"] != "resolved" for r in rows)
    outcome = "ok"
    if refused or (unpinned and not args.allow_unpinned) or (args.deployable and not_resolved):
        outcome = "refused"
    _print(
        {
            "kind": "aivo.release-target-check/1",
            "environment": args.environment,
            "deployable": bool(args.deployable),
            "allowUnpinned": bool(args.allow_unpinned),
            "outcome": outcome,
            "rows": rows,
            "note": (
                "check is pure: it compiles templates against the committed evidence and never "
                "calls the control plane; --deployable refuses any unresolved external input"
            ),
        }
    )
    return EXIT_OK if outcome == "ok" else EXIT_REFUSED


def cmd_render(args: argparse.Namespace) -> int:
    target = load_json(args.target)
    try:
        if args.what == "runpod-spec":
            _print(render_runpod_create_spec(target, allow_unresolved=args.allow_unresolved))
        elif args.what == "runpod-request":
            _print(render_runpod_create_request(target, allow_unresolved=args.allow_unresolved))
        elif args.what == "k8s-binding":
            sys.stdout.write(
                render_k8s_binding_configmap(
                    target, args.replica, allow_unresolved=args.allow_unresolved
                )
            )
        else:
            env = render_gateway_env(target, allow_unresolved=args.allow_unresolved)
            sys.stdout.write("".join(f"{k}={v}\n" for k, v in sorted(env.items())))
    except ReleaseTargetUnresolved as exc:
        _print({"outcome": "refused", "detail": str(exc)})
        return EXIT_REFUSED
    except ReleaseTargetError as exc:
        _print({"outcome": "refused", "detail": str(exc)})
        return EXIT_USAGE
    return EXIT_OK


def cmd_observe(args: argparse.Namespace) -> int:
    from aivo_runpod.restv2 import RunPodProviderError, RunPodRestV2Client

    if not os.environ.get(RUNPOD_API_KEY_ENV, "").strip():
        _print(
            {
                "outcome": "blocked_real_env",
                "detail": f"{RUNPOD_API_KEY_ENV} is not configured; observe needs the deployment-control credential (read-only calls)",
                "operatorCommand": f"export {RUNPOD_API_KEY_ENV}=… && python3 infra/runpod/scripts/release_target.py observe "
                + (
                    "--volumes"
                    if args.volumes
                    else f"--gpu-profile {args.gpu_profile} --data-center {args.data_center}"
                )
                + f" --out {args.out}",
            }
        )
        return EXIT_BLOCKED
    client = RunPodRestV2Client()
    try:
        if args.volumes:
            doc: Any = {
                "kind": "aivo.runpod-volume-observations/1",
                "volumes": client.list_network_volumes(),
            }
        else:
            profile = GPU_PROFILES.get(args.gpu_profile)
            if profile is None:
                print(f"unknown gpu profile {args.gpu_profile}", file=sys.stderr)
                return EXIT_USAGE
            doc = client.gpu_availability(profile["runpodId"], args.data_center, args.cloud)
            doc["gpuProfile"] = args.gpu_profile
    except RunPodUnavailable as exc:
        _print({"outcome": "blocked_real_env", "detail": str(exc)})
        return EXIT_BLOCKED
    except RunPodProviderError as exc:
        _print({"outcome": "failed", "detail": exc.to_dict()})
        return EXIT_REFUSED
    Path(args.out).write_text(json.dumps(doc, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    _print({"outcome": "ok", "writtenTo": args.out, "observation": doc})
    return EXIT_OK


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    sub = parser.add_subparsers(dest="command", required=True)

    inv = sub.add_parser("inventory", help="classify every unresolved executable field")
    inv.add_argument("--write", help="also write the inventory JSON here")
    inv.add_argument(
        "--check", action="store_true", help="exit 1 when an unresolved field has no owner"
    )
    inv.add_argument("--summary-only", action="store_true", help="print the summary block only")
    inv.set_defaults(func=cmd_inventory)

    def add_inputs(p: argparse.ArgumentParser) -> None:
        p.add_argument("--environment", choices=ENVIRONMENTS, default="production")
        p.add_argument(
            "--image-evidence",
            help="aivo.image-evidence/1 or supply-chain-record.json (default: the committed record)",
        )
        p.add_argument(
            "--snapshot-document",
            help="ml/approvals/<candidate>/00-snapshot.json (default: derived from the template pin)",
        )
        p.add_argument("--bundle-manifest")
        p.add_argument(
            "--registry-readback",
            help="GET /api/model-serving/deployments?modelId=…&active=true response",
        )
        p.add_argument("--storage-observations", help="release_target.py observe --volumes output")
        p.add_argument("--gpu-observation", help="release_target.py observe --gpu-profile … output")
        p.add_argument(
            "--source-sha", help="40-hex commit the target compiles from (default: git HEAD)"
        )
        p.add_argument("--deployable", action="store_true", help="refuse any unresolved field")
        p.add_argument(
            "--secrets-present",
            action="store_true",
            help="report referenced secret NAMES present/missing (never values)",
        )

    comp = sub.add_parser("compile", help="compile one template into a release target")
    comp.add_argument("--template", required=True)
    add_inputs(comp)
    comp.add_argument(
        "--out-dir",
        help="write the target + renderings here (default: infra/runpod/release-targets)",
    )
    comp.add_argument(
        "--write",
        action="store_true",
        help="write under infra/runpod/release-targets/<env>/<name>/",
    )
    comp.set_defaults(func=cmd_compile)

    chk = sub.add_parser("check", help="compile the committed templates and report")
    chk.add_argument("--template")
    chk.add_argument("--all", action="store_true")
    chk.add_argument(
        "--allow-unpinned",
        action="store_true",
        help="the CI template gate: a null snapshot pin is reported, not refused",
    )
    add_inputs(chk)
    chk.set_defaults(func=cmd_check)

    ren = sub.add_parser("render", help="render one artifact from a compiled target")
    ren.add_argument("--target", required=True)
    ren.add_argument(
        "--what",
        choices=("runpod-spec", "runpod-request", "k8s-binding", "gateway-env"),
        required=True,
    )
    ren.add_argument("--replica", default="a")
    ren.add_argument(
        "--allow-unresolved",
        action="store_true",
        help="review only: render from an unresolved target",
    )
    ren.set_defaults(func=cmd_render)

    obs = sub.add_parser("observe", help="read-only RunPod readbacks for the compiler")
    obs.add_argument("--volumes", action="store_true")
    obs.add_argument("--gpu-profile", choices=sorted(GPU_PROFILES))
    obs.add_argument("--data-center")
    obs.add_argument("--cloud", default="SECURE")
    obs.add_argument("--out", required=True)
    obs.set_defaults(func=cmd_observe)
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    if (
        args.command == "observe"
        and not args.volumes
        and not (args.gpu_profile and args.data_center)
    ):
        parser.error("observe needs --volumes or --gpu-profile + --data-center")
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())

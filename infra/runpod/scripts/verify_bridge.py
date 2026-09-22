#!/usr/bin/env python3
"""Verify the Hetzner → RunPod inference bridge (C09), read-only.

Cluster side (run from the balancer container or an operator host that
sits where the balancer does):

    AIVO_BALANCER_UPSTREAM_TOKEN_A=… python3 infra/runpod/scripts/verify_bridge.py \\
        --url https://<podId>-9090.proxy.runpod.net \\
        --expected-artifact-digest sha256:… --expected-model-id aivo-tutor \\
        --expected-model-version <version> --expected-stage shadow \\
        --token-env AIVO_BALANCER_UPSTREAM_TOKEN_A [--ca-file …] \\
        [--client-cert-file … --client-key-file …] [--out record.json]

Pod side (inside the Pod, beside the supervisor):

    python3 /opt/aivo/ml/runtime/../../infra/runpod/scripts/verify_bridge.py \\
        --pod-side --ingress-port 9090 --raw-port 8000

Prints an ``aivo.bridge-verification/1`` record: check names and statuses
only (never the token, never a body). Exit 0 = pass, 1 = fail,
2 = blocked_real_env (the environment could not be reached; the record
names what to run once it exists).
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

_HERE = Path(__file__).resolve()
for candidate in (_HERE.parents[2] / "ml" / "runtime", Path("/opt/aivo/ml/runtime")):
    if candidate.is_dir() and str(candidate) not in sys.path:
        sys.path.insert(0, str(candidate))

import bridge  # noqa: E402


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--url", default="", help="the ingress origin (https://<podId>-9090.proxy.runpod.net)"
    )
    parser.add_argument(
        "--pod-id",
        default="",
        help="alternative to --url: the RunPod pod id (proxy hostname derived)",
    )
    parser.add_argument("--ingress-port", type=int, default=bridge.DEFAULT_INGRESS_PORT)
    parser.add_argument("--expected-artifact-digest", default="")
    parser.add_argument("--expected-model-id", default="")
    parser.add_argument("--expected-model-version", default="")
    parser.add_argument("--expected-stage", default="")
    parser.add_argument("--expected-bundle-digest", default="")
    parser.add_argument(
        "--token-env",
        default="AIVO_BALANCER_UPSTREAM_TOKEN",
        help="NAME of the env var holding the token",
    )
    parser.add_argument("--ca-file", default="")
    parser.add_argument("--client-cert-file", default="")
    parser.add_argument("--client-key-file", default="")
    parser.add_argument("--timeout-seconds", type=float, default=5.0)
    parser.add_argument(
        "--pod-side", action="store_true", help="run the Pod-side binding checks instead"
    )
    parser.add_argument("--raw-port", type=int, default=8000)
    parser.add_argument(
        "--loopback-ingress",
        action="store_true",
        help="pod side: the ingress is expected on loopback (k8s topology)",
    )
    parser.add_argument("--out", default="", help="write the record here as well as stdout")
    args = parser.parse_args(argv)

    if args.pod_side:
        record = bridge.pod_side_binding(
            args.ingress_port, args.raw_port, expect_public_ingress=not args.loopback_ingress
        )
    else:
        url = args.url or (
            bridge.runpod_proxy_url(args.pod_id, args.ingress_port) if args.pod_id else ""
        )
        if not url:
            parser.error("--url or --pod-id is required (or --pod-side)")
        if not args.expected_artifact_digest:
            parser.error("--expected-artifact-digest is required on the cluster side")
        token = os.environ.get(args.token_env, "").strip()
        record = bridge.verify_bridge(
            bridge.BridgeTarget(
                url=url,
                expected_artifact_digest=args.expected_artifact_digest,
                expected_model_id=args.expected_model_id,
                expected_model_version=args.expected_model_version,
                expected_stage=args.expected_stage,
                expected_bundle_digest=args.expected_bundle_digest,
                token=token,
                ca_file=args.ca_file,
                client_cert_file=args.client_cert_file,
                client_key_file=args.client_key_file,
                timeout_seconds=args.timeout_seconds,
            )
        )
        record["tokenEnv"] = args.token_env
    rendered = json.dumps(record, indent=2, sort_keys=True)
    if args.out:
        Path(args.out).write_text(rendered + "\n", encoding="utf-8")
    print(rendered)
    return {"pass": 0, "fail": 1}.get(record["status"], 2)


if __name__ == "__main__":
    sys.exit(main())

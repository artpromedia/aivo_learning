#!/usr/bin/env python3
"""Export, sign, verify, sync and register an immutable runtime bundle (CC-35).

Every subcommand prints ONE JSON document and exits ``0`` (PASS /
completed), ``1`` (FAIL / refused) or ``2`` (``BLOCKED_REAL_ENV`` — the
document carries the exact operator command). Nothing here talks to a
network unless told to (``sync``/``restore`` with a bucket, ``register``
with a gateway URL), and nothing here can register a stage beyond
``shadow``.

    # 1. build (the production mode; the toy engineering proof is --mode engineering-proof)
    python ml/scripts/export_bundle.py build --run-dir <artifact dir> --out <bundle dir> \\
        --mode qualification --scorecard <cc34 scorecard.json> --attribution-dir <dir> \\
        --versions <versions.json> --runtime vllm --image-digest sha256:<pinned image> \\
        --snapshot-dir /models/<entry> [--base-snapshot-document <snapshot.approved.json>]
    # 2. verify from bytes (before upload, and again on any copy)
    python ml/scripts/export_bundle.py verify --bundle <bundle dir> --expected-digest sha256:… \\
        [--revocations <revocations.json>]
    # 3. upload to the authoritative store and re-verify the cache copy (digest pinned)
    python ml/scripts/export_bundle.py sync --bundle <bundle dir> --cache-dir <cache entry> \\
        (--local-store-root <dir> | --bucket <bucket> --endpoint-url <url>)
    # 4. restore a PRIOR bundle from the store into a cache entry (rollback path)
    python ml/scripts/export_bundle.py restore --locator <bundle.locator.json> --cache-dir <entry> …
    # 5. the registry payload (offline first; shadow only from a qualification PASS bundle)
    python ml/scripts/export_bundle.py registration --bundle <dir> --stage offline \\
        --gateway-route model-serving-svc:/v1/aivo-educore/invoke --activated-at <RFC3339> \\
        [--post-sync-verification <verification.json>] --out <payload.json>
    # 6. POST it to the canonical deployment API under a workload identity
    python ml/scripts/export_bundle.py register --payload <payload.json> \\
        --gateway-url https://<gateway>/api/model-serving --token-file <projected token>
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
for extra in (ML_ROOT / "src", ML_ROOT / "runtime", REPO_ROOT / "infra" / "runpod"):
    if str(extra) not in sys.path:
        sys.path.insert(0, str(extra))

from aivo_ml.acquisition.service import (  # noqa: E402
    acquiring_build_sha,
    acquiring_container_digest,
)
from aivo_ml.bundle import (  # noqa: E402
    BundleInputs,
    BundleLocator,
    BundleVerification,
    RevocationList,
    build_bundle,
    cpu_runtime_posture,
    offline_gate_evidence,
    read_locator,
    registration_payload,
    sync_bundle_to_cache,
    upload_bundle,
    verify_bundle_dir,
    write_locator,
)
from aivo_ml.promotion import PromotionRefused  # noqa: E402
from aivo_ml.receipts import keyring_from_env  # noqa: E402

EXIT_PASS = 0
EXIT_FAIL = 1
EXIT_BLOCKED = 2
_PRODUCTION_ENV_KEYS = ("AIVO_ENV", "APP_ENV", "ENVIRONMENT", "NODE_ENV", "DEPLOY_ENV")


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _emit(document: dict[str, Any], out: str | None = None) -> None:
    text = json.dumps(document, indent=2, sort_keys=True)
    if out:
        Path(out).parent.mkdir(parents=True, exist_ok=True)
        Path(out).write_text(text + "\n", encoding="utf-8")
    print(text)


def _load_json(path: str | None) -> dict[str, Any] | None:
    if not path:
        return None
    doc = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(doc, dict):
        raise SystemExit(f"{path}: expected a JSON object")
    return doc


def _revocations(path: str | None) -> RevocationList:
    return RevocationList.load(Path(path)) if path else RevocationList()


def _is_production_like() -> bool:
    return any(
        os.environ.get(key, "").strip().lower() in ("production", "prod")
        for key in _PRODUCTION_ENV_KEYS
    )


def _exit_for(status: str) -> int:
    if status in ("PASS", "completed", "ok"):
        return EXIT_PASS
    if status in ("BLOCKED_REAL_ENV", "blocked_real_env"):
        return EXIT_BLOCKED
    return EXIT_FAIL


# ── build ────────────────────────────────────────────────────────────────


def _runtime_posture(args: argparse.Namespace) -> dict[str, Any]:
    if args.runtime == "aivo-cpu-runtime":
        return cpu_runtime_posture()
    import vllm_config  # ml/runtime — the ONLY approved vLLM posture

    if not args.snapshot_dir or not args.served_model_name:
        raise SystemExit("--runtime vllm needs --snapshot-dir and --served-model-name")
    config = vllm_config.VllmRuntimeConfig(
        model_snapshot_dir=args.snapshot_dir,
        served_model_name=args.served_model_name,
        weights_digest=args.weights_digest or "",
        model_id=args.served_model_name,
    )
    posture = vllm_config.runtime_posture_report(config)
    posture["kind"] = "vllm"
    posture["imageDigest"] = args.image_digest or None
    posture["argv"] = config.to_args()
    posture["env"] = config.to_env()
    return posture


def cmd_build(args: argparse.Namespace) -> int:
    scorecard = _load_json(args.scorecard)
    base_snapshot = _load_json(args.base_snapshot_document)
    versions = _load_json(args.versions) or {}
    inputs = BundleInputs(
        run_dir=Path(args.run_dir),
        mode=args.mode,
        scorecard=scorecard,
        runtime_posture=_runtime_posture(args),
        versions=versions,
        base_snapshot=base_snapshot,
        attribution_dir=Path(args.attribution_dir) if args.attribution_dir else None,
        revocations=_revocations(args.revocations),
        code_sha=acquiring_build_sha(),
        container_digest=acquiring_container_digest(),
    )
    keyring = keyring_from_env()
    result = build_bundle(inputs, args.out, keyring=keyring)
    document: dict[str, Any] = {
        "command": "build",
        "outcome": result.outcome,
        "issues": result.issues,
        "proofLimitations": result.proof_limitations,
        "bundleDir": str(result.bundle_dir) if result.bundle_dir else None,
        "bundleDigest": (result.manifest or {}).get("bundleDigest"),
        "registrableStages": (result.manifest or {}).get("registrableStages"),
        "exportReceipt": result.export_receipt,
        "signingKeyHeld": keyring is not None,
    }
    if keyring is None:
        document["operatorCommand"] = (
            "export AIVO_TRAINING_RECEIPT_KEY_V<N>=… on the export host and re-run "
            "`python ml/scripts/export_bundle.py build …` so the receipt verifies and "
            "the bundle is signed"
        )
    _emit(document, args.report)
    return _exit_for(result.outcome)


# ── verify ───────────────────────────────────────────────────────────────


def cmd_verify(args: argparse.Namespace) -> int:
    verification = verify_bundle_dir(
        args.bundle,
        keyring=keyring_from_env(),
        expected_bundle_digest=args.expected_digest or None,
        revocations=_revocations(args.revocations),
    )
    document = {"command": "verify", **verification.to_dict()}
    if verification.blocked and not verification.issues:
        document["operatorCommand"] = (
            "hold AIVO_TRAINING_RECEIPT_KEY_V<N> on the verifying host (signature) and run "
            "`grype sbom:<bundle>/sbom.json -o json` (vulnerability scan), then re-verify"
        )
    _emit(document, args.report)
    return _exit_for(verification.status)


# ── sync / restore ───────────────────────────────────────────────────────


def _store(args: argparse.Namespace, principal: str) -> Any:
    from aivo_runpod.storage import LocalDirArtifactStore, S3ArtifactStore

    if args.local_store_root:
        return LocalDirArtifactStore(Path(args.local_store_root), principal=principal)
    if not args.bucket:
        raise SystemExit("sync/restore needs --local-store-root or --bucket")
    return S3ArtifactStore(
        bucket=args.bucket, endpoint_url=args.endpoint_url or None, principal=principal
    )


def cmd_sync(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    revocations = _revocations(args.revocations)
    upload = upload_bundle(_store(args, "aivo-model-training-rw"), Path(args.bundle))
    document: dict[str, Any] = {"command": "sync", "upload": upload}
    if upload["status"] != "PASS":
        document["outcome"] = upload["status"]
        if upload["status"] == "BLOCKED_REAL_ENV":
            document["operatorCommand"] = upload.get("operatorCommand")
        _emit(document, args.report)
        return _exit_for(upload["status"])
    locator = BundleLocator.from_dict(upload["locator"])
    locator_path = Path(
        args.locator_out or (Path(args.bundle).parent / f"{Path(args.bundle).name}.locator.json")
    )
    write_locator(locator_path, locator)
    document["locatorFile"] = str(locator_path)
    receipt = sync_bundle_to_cache(
        _store(args, "aivo-model-inference-ro"),
        locator,
        Path(args.cache_dir),
        keyring=keyring,
        revocations=revocations,
    )
    document["cacheSync"] = receipt
    document["outcome"] = receipt["outcome"]
    if receipt["outcome"] == "blocked_real_env":
        document["operatorCommand"] = (
            "hold AIVO_TRAINING_RECEIPT_KEY_V<N> on the cache synchronizer host so the bundle "
            "signature verifies after sync (and run the vulnerability scan)"
        )
    _emit(document, args.report)
    return _exit_for(receipt["outcome"])


def cmd_restore(args: argparse.Namespace) -> int:
    locator = read_locator(Path(args.locator))
    receipt = sync_bundle_to_cache(
        _store(args, "aivo-model-inference-ro"),
        locator,
        Path(args.cache_dir),
        keyring=keyring_from_env(),
        revocations=_revocations(args.revocations),
    )
    document = {"command": "restore", "outcome": receipt["outcome"], "cacheSync": receipt}
    _emit(document, args.report)
    return _exit_for(receipt["outcome"])


# ── registration ─────────────────────────────────────────────────────────


def cmd_registration(args: argparse.Namespace) -> int:
    keyring = keyring_from_env()
    pre = verify_bundle_dir(
        args.bundle, keyring=keyring, revocations=_revocations(args.revocations)
    )
    post: BundleVerification | None = None
    post_doc = _load_json(args.post_sync_verification)
    if post_doc is not None:
        post = BundleVerification(
            bundle_dir=str(post_doc.get("bundleDir")),
            issues=list(post_doc.get("issues") or []),
            blocked=list(post_doc.get("blocked") or []),
            checks=dict(post_doc.get("checks") or {}),
            manifest=None,
            bundle_digest=post_doc.get("bundleDigest"),
        )
        if post.bundle_digest != pre.bundle_digest:
            pre.issues.append("post-sync-verification-is-for-another-bundle")
    document: dict[str, Any] = {
        "command": "registration",
        "stage": args.stage,
        "preUploadVerification": pre.to_dict(),
    }
    if pre.issues or pre.manifest is None:
        document.update(outcome="FAIL", issues=list(pre.issues))
        _emit(document, args.out)
        return EXIT_FAIL
    receipt = json.loads((Path(args.bundle) / "receipt.json").read_text(encoding="utf-8"))
    rows = offline_gate_evidence(pre.manifest, pre, post)
    try:
        payload = registration_payload(
            pre.manifest,
            receipt,
            stage=args.stage,
            gateway_route=args.gateway_route,
            activated_at=args.activated_at or _now(),
            offline_gate_evidence_rows=rows if args.stage == "shadow" else None,
            rollback_deployment_id=args.rollback_deployment_id or None,
        )
    except PromotionRefused as exc:
        document.update(outcome="FAIL", issues=list(exc.issues), offlineGateEvidence=rows)
        _emit(document, args.out)
        return EXIT_FAIL
    document.update(outcome="PASS", payload=payload, offlineGateEvidence=rows)
    _emit(document, args.out)
    return EXIT_PASS


def cmd_register(args: argparse.Namespace) -> int:
    payload_doc = _load_json(args.payload) or {}
    payload = payload_doc.get("payload") if "payload" in payload_doc else payload_doc
    if not isinstance(payload, dict) or payload.get("stage") not in ("offline", "shadow"):
        _emit(
            {"command": "register", "outcome": "FAIL", "issues": ["payload-stage-not-registrable"]}
        )
        return EXIT_FAIL
    headers = {"content-type": "application/json"}
    if args.token_file:
        token = Path(args.token_file).read_text(encoding="utf-8").strip()
        if not token:
            _emit({"command": "register", "outcome": "FAIL", "issues": ["token-file-empty"]})
            return EXIT_FAIL
        headers["authorization"] = f"Bearer {token}"
    elif os.environ.get("INTERNAL_SERVICE_TOKEN") and not _is_production_like():
        headers["x-service-token"] = os.environ["INTERNAL_SERVICE_TOKEN"]
    else:
        _emit(
            {
                "command": "register",
                "outcome": "BLOCKED_REAL_ENV",
                "issues": [
                    "no-workload-identity: a projected model-serving:binding.register token is required"
                ],
                "operatorCommand": (
                    "python ml/scripts/export_bundle.py register --payload <payload.json> "
                    "--gateway-url https://<gateway>/api/model-serving "
                    "--token-file /var/run/secrets/aivo/model-serving-binding-register/token"
                ),
            },
            args.report,
        )
        return EXIT_BLOCKED
    url = f"{args.gateway_url.rstrip('/')}/internal/deployments"
    if not url.startswith(("http://127.0.0.1", "http://localhost", "https://")):
        _emit({"command": "register", "outcome": "FAIL", "issues": ["gateway-url-not-https"]})
        return EXIT_FAIL
    request = urllib.request.Request(  # noqa: S310 — scheme checked above
        url, data=json.dumps(payload).encode("utf-8"), headers=headers, method="POST"
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:  # noqa: S310
            status = response.status
            body = json.loads(response.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as exc:
        status = exc.code
        try:
            body = json.loads(exc.read().decode("utf-8") or "{}")
        except ValueError:
            body = {"raw": "unparseable"}
    except urllib.error.URLError as exc:
        _emit(
            {
                "command": "register",
                "outcome": "FAIL",
                "issues": [f"gateway-unreachable:{type(exc.reason).__name__}"],
            },
            args.report,
        )
        return EXIT_FAIL
    outcome = "PASS" if status == 200 and body.get("registered") else "FAIL"
    _emit(
        {
            "command": "register",
            "outcome": outcome,
            "httpStatus": status,
            "stage": payload.get("stage"),
            "deploymentId": payload.get("deploymentId"),
            "bundleDigest": payload.get("bundleDigest"),
            "response": body,
        },
        args.report,
    )
    return EXIT_PASS if outcome == "PASS" else EXIT_FAIL


# ── CLI ──────────────────────────────────────────────────────────────────


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("build", help="build + sign + self-verify a bundle")
    p.add_argument("--run-dir", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--mode", choices=("qualification", "engineering-proof"), required=True)
    p.add_argument("--scorecard", help="the CC-34 full-evaluation scorecard.json")
    p.add_argument("--runtime", choices=("vllm", "aivo-cpu-runtime"), default="aivo-cpu-runtime")
    p.add_argument("--image-digest", default="", help="pinned inference image digest (vllm)")
    p.add_argument(
        "--snapshot-dir", default="", help="local snapshot path the runtime loads (vllm)"
    )
    p.add_argument("--served-model-name", default="", help="model id served (vllm)")
    p.add_argument("--weights-digest", default="", help="served weights digest (vllm posture)")
    p.add_argument("--versions", help="prompt/schema/tool versions JSON")
    p.add_argument("--attribution-dir", help="licence / attribution documents directory")
    p.add_argument("--base-snapshot-document", help="signed base snapshot document (adapter)")
    p.add_argument("--revocations", help="operator revocation list JSON")
    p.add_argument("--report", help="write the command report here as well")
    p.set_defaults(func=cmd_build)

    p = sub.add_parser("verify", help="verify a bundle from bytes")
    p.add_argument("--bundle", required=True)
    p.add_argument("--expected-digest", default="")
    p.add_argument("--revocations")
    p.add_argument("--report")
    p.set_defaults(func=cmd_verify)

    for name, func in (("sync", cmd_sync), ("restore", cmd_restore)):
        p = sub.add_parser(name, help=f"{name} a bundle through the immutable store")
        if name == "sync":
            p.add_argument("--bundle", required=True)
            p.add_argument("--locator-out")
        else:
            p.add_argument("--locator", required=True)
        p.add_argument("--cache-dir", required=True)
        p.add_argument(
            "--local-store-root", help="tests/offline: a directory standing in for the store"
        )
        p.add_argument("--bucket", default="")
        p.add_argument("--endpoint-url", default="")
        p.add_argument("--revocations")
        p.add_argument("--report")
        p.set_defaults(func=func)

    p = sub.add_parser("registration", help="the registry payload for a bundle")
    p.add_argument("--bundle", required=True)
    p.add_argument("--stage", choices=("offline", "shadow"), required=True)
    p.add_argument("--gateway-route", required=True)
    p.add_argument("--activated-at", default="")
    p.add_argument("--rollback-deployment-id", default="")
    p.add_argument("--post-sync-verification", help="verification JSON from the cache copy")
    p.add_argument("--revocations")
    p.add_argument("--out")
    p.set_defaults(func=cmd_registration)

    p = sub.add_parser("register", help="POST a payload to the canonical deployment API")
    p.add_argument("--payload", required=True)
    p.add_argument("--gateway-url", required=True)
    p.add_argument("--token-file", help="projected workload token (model-serving:binding.register)")
    p.add_argument("--report")
    p.set_defaults(func=cmd_register)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    raise SystemExit(main())

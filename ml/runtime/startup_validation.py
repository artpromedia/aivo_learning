"""Pod startup validation — the 15 steps before READY (Prompt 03).

A replica publishes readiness ONLY after every step passes. A failed step
prevents readiness; there is no "warn and serve". The final step publishes
the immutable deployment receipt, so a serving Pod always has attributable
provenance.

Steps (the charter's order, each an explicit result):

  1. container identity          9. hint-only smoke
  2. model snapshot hashes      10. math-tool smoke
  3. adapter hashes             11. multimodal smoke (when vision enabled)
  4. offline load (no network)  12. no hosted-provider egress
  5. tokenizer/processor        13. dynamic LoRA endpoints disabled
  6. safetensors                14. raw public runtime access blocked
  7. deterministic schema smoke 15. publish deployment receipt
  8. tutor explanation smoke

Steps 4-6 reuse the PROMPT-02 machinery (`aivo_ml.acquisition`) rather
than re-implementing verification: one verifier, one truth.

CC-35 adds step 15, ``bundle_verification`` (the deployment receipt is
now step 16): when the replica serves an AIVO runtime BUNDLE
(``--bundle-dir`` + ``--bundle-digest``), the bundle is re-verified from
bytes with ``aivo_ml.bundle.verify`` — the SAME verifier that ran before
upload and after cache sync — with the bundle digest pinned, the operator's
revocation list applied, and the replica's attribution environment
(``AIVO_SERVED_MODEL_DIGEST`` / ``AIVO_SERVED_BUNDLE_DIGEST`` /
``AIVO_SERVED_MODEL_VERSION`` / served model name) bound to the bundle's
identity; egress and runtime LoRA updates must be disabled and the output
bound set. Tampering, a missing or extra file, digest drift, a revoked
artifact / base / source, a mutable reference or a posture mismatch FAILS;
a signature this host cannot verify or an unscanned vulnerability record is
``blocked_real_env``. A deployment that declares no bundle reports
``not_applicable`` (base-snapshot serving) unless ``--require-bundle`` /
``AIVO_REQUIRE_RUNTIME_BUNDLE=1`` makes the absence a FAIL.

CC-10 (weights supply chain): step 2 additionally pins the acquisition
manifest digest, and step 6 is the full streaming weight-set validation
(``aivo_ml.acquisition.weights_validation``): accepted file set, path
safety, size/shard/tensor/header limits, safetensors header sanity, exact
per-file digests, no custom code, AND a signed approval chain read from
the snapshot document (``--snapshot-document``). Tampered, unapproved, or
extra files withhold readiness; a missing approval document is a FAIL,
not a blocked step — approval evidence is a deployment input.

Deploy wiring (the gate is only as good as its inputs): every production
invocation MUST pass ``--manifest-digest``, ``--snapshot-document`` and
``--required-approval-state`` and mount the signed snapshot document
read-only from a ConfigMap/Secret OUTSIDE the ``/models`` mirror. An
invocation that omits them (the pre-CC-10 init-container args) fails
step 6 on every Pod — approved or not — by design; the checked-in
``infra/k8s/model-serving/inference-replicas.yaml`` is asserted by
``ml/tests/test_startup_gate_deploy_wiring.py`` (HOLD until the infra
owner lands the delta recorded in INFERENCE_SECURITY_RUNBOOK.md §11).

F02 adds step 0, ``binding_pins_resolved`` (17 steps total): the gate
now refuses the BINDING itself when its pins are the repo's deliberate
HOLD markers — a ``deployment_id`` carrying PLACEHOLDER (a real id is
minted only by an ADR 0018 traffic-stage binding) or an expected image /
weights / manifest digest equal to the all-zero placeholder (the "no
signed build exists" pin; twin of ``PLACEHOLDER_DIGEST`` in
``infra/runpod/aivo_runpod/config.py``). Without this step the educore
replicas' step 1 self-validates (env and ``--image-digest`` are wired
from the SAME ConfigMap key) and the placeholder deployment_id would
flow into the SIGNED deployment receipt; the pool pods failed closed
only by accident (an unpullable sidecar image). Readiness is withheld
by POLICY, before any hash is computed.

Outcomes are honest: a step that cannot run in this environment reports
``blocked_real_env`` and readiness is still withheld — an unverifiable
step never passes.
"""

from __future__ import annotations

import json
import os
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

STEP_RESULTS: tuple[str, ...] = ("pass", "fail", "blocked_real_env", "not_applicable")

#: F02: the repo's "no signed artifact exists yet" digest pin — mirrors
#: PLACEHOLDER_DIGEST in infra/runpod/aivo_runpod/config.py. Valid hex,
#: evidence of nothing; a binding pinned to it must never become READY.
PLACEHOLDER_DIGEST: str = "sha256:" + "0" * 64

STEP_NAMES: tuple[str, ...] = (
    "binding_pins_resolved",
    "container_identity",
    "model_snapshot_hashes",
    "adapter_hashes",
    "offline_load",
    "tokenizer_processor",
    "safetensors",
    "schema_smoke",
    "tutor_explanation_smoke",
    "hint_only_smoke",
    "math_tool_smoke",
    "multimodal_smoke",
    "no_hosted_egress",
    "dynamic_lora_disabled",
    "public_access_blocked",
    "bundle_verification",
    "deployment_receipt_published",
)


@dataclass
class StepResult:
    name: str
    result: str
    detail: str = ""

    def to_dict(self) -> dict[str, str]:
        return {"step": self.name, "result": self.result, "detail": self.detail}


@dataclass
class StartupReport:
    steps: list[StepResult] = field(default_factory=list)
    receipt: dict[str, Any] | None = None

    @property
    def ready(self) -> bool:
        """Ready ONLY when every applicable step passed."""
        return bool(self.steps) and all(s.result in ("pass", "not_applicable") for s in self.steps)

    def blockers(self) -> list[str]:
        return [
            f"{s.name}:{s.result}:{s.detail}"
            for s in self.steps
            if s.result not in ("pass", "not_applicable")
        ]

    def to_dict(self) -> dict[str, Any]:
        return {
            "ready": self.ready,
            "steps": [s.to_dict() for s in self.steps],
            "blockers": self.blockers(),
            "receipt": self.receipt,
        }


@dataclass(frozen=True)
class StartupInputs:
    """Everything the validation needs, all digest-pinned."""

    deployment_id: str
    replica_name: str
    snapshot_dir: str
    expected_weights_digest: str
    expected_image_digest: str
    served_model_name: str
    adapters: tuple[tuple[str, str, str], ...] = ()  # (name, path, digest)
    vision_enabled: bool = False
    runtime_host: str = "127.0.0.1"
    #: CC-10: pin of the acquisition manifest (``fileManifestDigest``); when
    #: given, a manifest that hashes differently withholds readiness.
    expected_manifest_digest: str = ""
    #: CC-10: path to the SIGNED snapshot document carrying the approval
    #: chain (outside the read-only mirror). Empty = no approval evidence =
    #: step 6 FAILS.
    snapshot_document_path: str = ""
    #: CC-10: the approval rung the weights must have reached.
    required_approval_state: str = "approved_for_adaptation"
    #: CC-35: the runtime bundle this replica serves (directory in the
    #: read-only cache) and its PINNED digest; both or neither.
    bundle_dir: str = ""
    expected_bundle_digest: str = ""
    #: CC-35: operator revocation list (artifact / bundle / base / source);
    #: unreadable = FAIL, never "no revocations".
    revocation_list_path: str = ""
    #: CC-35: the model version the replica attributes (must equal the bundle's).
    served_model_version: str = ""
    #: CC-35: refuse to become READY without a bundle at all.
    require_bundle: bool = False


def _running_image_digest(env: dict[str, str]) -> str:
    return env.get("AIVO_RUNTIME_IMAGE_DIGEST", "").strip()


def validate_startup(
    inputs: StartupInputs,
    env: dict[str, str] | None = None,
    smoke_runner: Callable[[str], tuple[str, str]] | None = None,
    egress_probe: Callable[[], tuple[str, str]] | None = None,
    public_access_probe: Callable[[], tuple[str, str]] | None = None,
    receipt_signer: Callable[[dict[str, Any]], dict[str, Any]] | None = None,
) -> StartupReport:
    """Run every step in STEP_NAMES (17: binding pins + the charter's 15 +
    the CC-35 bundle step). Injectable probes keep this testable with local
    fakes; on a real Pod the injected probes are the real ones."""
    source = dict(env) if env is not None else dict(os.environ)
    report = StartupReport()
    snapshot = Path(inputs.snapshot_dir)

    def step(name: str, result: str, detail: str = "") -> None:
        report.steps.append(StepResult(name, result, detail))

    # 0. binding pins resolved (F02) — the binding's own inputs must be real
    #    before anything is verified against them. A PLACEHOLDER deployment_id
    #    or an all-zero expected digest is the repo's HOLD marker: it names no
    #    signed artifact, so readiness is withheld on the BINDING itself
    #    (step 1 cannot catch this: env and --image-digest are wired from the
    #    same ConfigMap key, so a placeholder self-validates).
    unresolved: list[str] = []
    if "placeholder" in inputs.deployment_id.lower():
        unresolved.append(f"deployment-id-placeholder:{inputs.deployment_id}")
    for pin_name, pin in (
        ("image-digest", inputs.expected_image_digest),
        ("weights-digest", inputs.expected_weights_digest),
        ("manifest-digest", inputs.expected_manifest_digest),
    ):
        if pin == PLACEHOLDER_DIGEST:
            unresolved.append(f"{pin_name}-placeholder")
    if unresolved:
        step(
            "binding_pins_resolved",
            "fail",
            "; ".join(unresolved) + " — only a signed build / real ADR 0018 binding resolves it",
        )
    else:
        step("binding_pins_resolved", "pass", "no placeholder pins in the binding")

    # 1. container identity
    running = _running_image_digest(source)
    if not running:
        step(
            "container_identity",
            "blocked_real_env",
            "AIVO_RUNTIME_IMAGE_DIGEST not set; container identity unverifiable",
        )
    elif running != inputs.expected_image_digest:
        step("container_identity", "fail", f"{running}!={inputs.expected_image_digest}")
    else:
        step("container_identity", "pass", running)

    # 2. model snapshot hashes (Prompt-02 verifier — one truth) + manifest pin
    try:
        from aivo_ml.acquisition.cache import manifest_digest, read_manifest, verify_cache

        if not snapshot.is_dir():
            step("model_snapshot_hashes", "fail", f"snapshot dir missing: {snapshot}")
        else:
            issues = verify_cache(
                snapshot, expected_manifest_digest=inputs.expected_manifest_digest or None
            )
            if issues:
                step("model_snapshot_hashes", "fail", "; ".join(issues[:5]))
            else:
                manifest = read_manifest(snapshot)
                actual = manifest.get("digests", {}).get("weightsDigest")
                if actual != inputs.expected_weights_digest:
                    step(
                        "model_snapshot_hashes",
                        "fail",
                        f"weights digest {actual} != expected {inputs.expected_weights_digest}",
                    )
                else:
                    step(
                        "model_snapshot_hashes",
                        "pass",
                        f"{actual}; manifest {manifest_digest(manifest)}",
                    )
    except ImportError as exc:
        step("model_snapshot_hashes", "blocked_real_env", f"verifier unavailable: {exc}")

    # 3. adapter hashes
    if not inputs.adapters:
        step("adapter_hashes", "not_applicable", "no adapters preloaded")
    else:
        import hashlib

        bad: list[str] = []
        for name, path, digest in inputs.adapters:
            file = Path(path)
            if not file.is_file():
                bad.append(f"{name}:missing")
                continue
            actual = "sha256:" + hashlib.sha256(file.read_bytes()).hexdigest()
            if actual != digest:
                bad.append(f"{name}:digest-mismatch")
        step("adapter_hashes", "fail" if bad else "pass", "; ".join(bad))

    # 4. offline load (no network) — Prompt-02 subprocess harness
    try:
        from aivo_ml.acquisition.offline_load import verify_offline_load

        offline_result = verify_offline_load(snapshot)
        step(
            "offline_load",
            {"PASS": "pass", "FAIL": "fail", "BLOCKED_REAL_ENV": "blocked_real_env"}[
                offline_result.outcome
            ],
            offline_result.error or ",".join(offline_result.steps),
        )
    except ImportError as exc:
        step("offline_load", "blocked_real_env", f"harness unavailable: {exc}")

    # 5. tokenizer/processor — covered by the offline load's tokenizer step
    tokenizer_ok = any(
        s.name == "offline_load" and s.result == "pass" and "tokenizer" in s.detail
        for s in report.steps
    )
    if tokenizer_ok:
        step("tokenizer_processor", "pass", "verified during offline load")
    else:
        offline = next((s for s in report.steps if s.name == "offline_load"), None)
        step(
            "tokenizer_processor",
            "blocked_real_env" if offline and offline.result == "blocked_real_env" else "fail",
            "tokenizer/processor not verified offline",
        )

    # 6. safetensors — CC-10 full weight supply-chain validation: accepted
    #    file set, path safety, limits, header sanity, exact digests, no
    #    custom code, signed approval chain. Tampered / unapproved / extra
    #    files FAIL; only a missing validation library is blocked_real_env.
    approval_state: str | None = None
    try:
        from aivo_ml.acquisition.weights_validation import (
            load_snapshot_document,
            validate_weights_supply_chain,
        )
        from aivo_ml.receipts import keyring_from_env

        snapshot_document: dict[str, Any] | None = None
        doc_issues: list[str] = []
        if inputs.snapshot_document_path:
            snapshot_document, doc_issues = load_snapshot_document(
                Path(inputs.snapshot_document_path)
            )
        weights_report = validate_weights_supply_chain(
            snapshot,
            expected_weights_digest=inputs.expected_weights_digest,
            expected_manifest_digest=inputs.expected_manifest_digest or None,
            snapshot_document=snapshot_document,
            required_state=inputs.required_approval_state,
            keyring=keyring_from_env(source),
        )
        approval_state = weights_report.approval_state
        problems = [*doc_issues, *weights_report.issues]
        if not weights_report.library_available and len(problems) == sum(
            1 for p in problems if p.startswith("safetensors-library-unavailable")
        ):
            step("safetensors", "blocked_real_env", "; ".join(problems[:3]))
        elif problems:
            step("safetensors", "fail", "; ".join(problems[:5]))
        else:
            step(
                "safetensors",
                "pass",
                f"{len(weights_report.weights)} weight file(s) validated; "
                f"approval={approval_state}",
            )
    except ImportError as exc:
        step("safetensors", "blocked_real_env", f"validator unavailable: {exc}")

    # 7-11. smoke tests against the local runtime
    smokes = [
        ("schema_smoke", True),
        ("tutor_explanation_smoke", True),
        ("hint_only_smoke", True),
        ("math_tool_smoke", True),
        ("multimodal_smoke", inputs.vision_enabled),
    ]
    for name, applicable in smokes:
        if not applicable:
            step(name, "not_applicable", "vision disabled for this deployment")
            continue
        if smoke_runner is None:
            step(name, "blocked_real_env", "no runtime endpoint available to smoke-test")
            continue
        result, detail = smoke_runner(name)
        step(name, result if result in STEP_RESULTS else "fail", detail)

    # 12. no hosted-provider egress
    if egress_probe is None:
        step("no_hosted_egress", "blocked_real_env", "no egress probe available")
    else:
        result, detail = egress_probe()
        step("no_hosted_egress", result, detail)

    # 13. dynamic LoRA endpoints disabled
    lora_env = source.get("VLLM_ALLOW_RUNTIME_LORA_UPDATING", "0").strip().lower()
    if lora_env not in ("", "0", "false", "off", "no"):
        step("dynamic_lora_disabled", "fail", f"VLLM_ALLOW_RUNTIME_LORA_UPDATING={lora_env!r}")
    else:
        step("dynamic_lora_disabled", "pass", "runtime LoRA updating off")

    # 14. raw public runtime access blocked
    if inputs.runtime_host not in ("127.0.0.1", "localhost", "::1"):
        step(
            "public_access_blocked", "fail", f"runtime bound to {inputs.runtime_host}, not loopback"
        )
    elif public_access_probe is None:
        step("public_access_blocked", "pass", "bound to loopback; proxy is the only ingress")
    else:
        result, detail = public_access_probe()
        step("public_access_blocked", result, detail)

    # 15. runtime bundle (CC-35): the replica serves ONLY a verified,
    #     digest-pinned, non-revoked immutable bundle whose identity the
    #     attribution environment names.
    bundle_record = _verify_runtime_bundle(inputs, source, step)

    # 16. publish the immutable deployment receipt
    payload: dict[str, Any] = {
        "kind": "replica-deployment-receipt",
        "deploymentId": inputs.deployment_id,
        "replica": inputs.replica_name,
        "servedModelName": inputs.served_model_name,
        "servedModelVersion": inputs.served_model_version or None,
        "imageDigest": inputs.expected_image_digest,
        "weightsDigest": inputs.expected_weights_digest,
        "manifestDigest": inputs.expected_manifest_digest or None,
        "approvalState": approval_state,
        "requiredApprovalState": inputs.required_approval_state,
        "adapters": [{"name": n, "digest": d} for n, _, d in inputs.adapters],
        "visionEnabled": inputs.vision_enabled,
        "bundle": bundle_record,
        "steps": [s.to_dict() for s in report.steps],
    }
    if receipt_signer is None:
        try:
            from aivo_ml.acquisition.receipts import SigningRequired, sign_document

            try:
                payload["signature"] = sign_document(payload, "ml.runtime.startup_validation")
                step("deployment_receipt_published", "pass", "signed")
            except SigningRequired:
                step(
                    "deployment_receipt_published",
                    "blocked_real_env",
                    "no AIVO_TRAINING_RECEIPT_KEY_V<N> configured to sign the receipt",
                )
        except ImportError as exc:
            step("deployment_receipt_published", "blocked_real_env", f"signer unavailable: {exc}")
    else:
        payload = receipt_signer(payload)
        step("deployment_receipt_published", "pass", "signed by injected signer")
    report.receipt = payload
    return report


_FALSEY_ENV: frozenset[str] = frozenset({"", "0", "false", "off", "no"})
_TRUTHY_ENV: frozenset[str] = frozenset({"1", "true", "on", "yes"})


def _verify_runtime_bundle(
    inputs: StartupInputs,
    source: dict[str, str],
    step: Callable[[str, str, str], None],
) -> dict[str, Any] | None:
    """Step 15 (CC-35). Returns the bundle record for the deployment
    receipt (None when no bundle is declared)."""
    require = inputs.require_bundle or (
        source.get("AIVO_REQUIRE_RUNTIME_BUNDLE", "").strip().lower() in _TRUTHY_ENV
    )
    if not inputs.bundle_dir and not inputs.expected_bundle_digest:
        if require:
            step(
                "bundle_verification",
                "fail",
                "no runtime bundle declared but a bundle is required "
                "(--require-bundle / AIVO_REQUIRE_RUNTIME_BUNDLE=1)",
            )
        else:
            step(
                "bundle_verification",
                "not_applicable",
                "no runtime bundle declared (base-snapshot serving); pass --bundle-dir and "
                "--bundle-digest, or set AIVO_REQUIRE_RUNTIME_BUNDLE=1 to require one",
            )
        return None
    if not (inputs.bundle_dir and inputs.expected_bundle_digest):
        step(
            "bundle_verification",
            "fail",
            "a bundle needs BOTH --bundle-dir and --bundle-digest (an unpinned bundle is "
            "never served)",
        )
        return {"bundleDir": inputs.bundle_dir or None, "verdict": "FAIL"}
    try:
        from aivo_ml.bundle.verify import RevocationList, readiness_verdict, verify_bundle_dir
        from aivo_ml.receipts import keyring_from_env
    except ImportError as exc:
        step("bundle_verification", "blocked_real_env", f"bundle verifier unavailable: {exc}")
        return {"bundleDir": inputs.bundle_dir, "verdict": "BLOCKED_REAL_ENV"}
    revocations = None
    if inputs.revocation_list_path:
        try:
            revocations = RevocationList.load(Path(inputs.revocation_list_path))
        except (OSError, ValueError) as exc:
            step(
                "bundle_verification",
                "fail",
                f"revocation list unreadable ({type(exc).__name__}); refusing to assume "
                "nothing is revoked",
            )
            return {"bundleDir": inputs.bundle_dir, "verdict": "FAIL"}
    verification = verify_bundle_dir(
        inputs.bundle_dir,
        keyring=keyring_from_env(source),
        expected_bundle_digest=inputs.expected_bundle_digest,
        revocations=revocations,
    )
    verdict, blockers = readiness_verdict(verification)
    manifest = verification.manifest or {}
    posture: list[str] = []
    if manifest:
        if manifest.get("modelId") != inputs.served_model_name:
            posture.append(
                f"served-model-name-mismatch:{inputs.served_model_name}!={manifest.get('modelId')}"
            )
        if (
            inputs.served_model_version
            and manifest.get("modelVersion") != inputs.served_model_version
        ):
            posture.append(
                f"served-model-version-mismatch:{inputs.served_model_version}"
                f"!={manifest.get('modelVersion')}"
            )
        env_pins = (
            ("AIVO_SERVED_MODEL_DIGEST", manifest.get("artifactDigest")),
            ("AIVO_SERVED_BUNDLE_DIGEST", verification.bundle_digest),
            ("AIVO_SERVED_MODEL_VERSION", manifest.get("modelVersion")),
        )
        for var, expected in env_pins:
            declared = source.get(var, "").strip()
            if declared and declared != expected:
                posture.append(f"attribution-env-drift:{var}")
            elif not declared:
                posture.append(f"attribution-env-missing:{var}")
    if source.get("AIVO_RUNTIME_EGRESS_DISABLED", "").strip().lower() in _FALSEY_ENV:
        posture.append("egress-not-disabled:AIVO_RUNTIME_EGRESS_DISABLED")
    if source.get("VLLM_ALLOW_RUNTIME_LORA_UPDATING", "0").strip().lower() not in _FALSEY_ENV:
        posture.append("runtime-lora-updating-enabled")
    if source.get("AIVO_RUNTIME_LORA_UPDATES_DISABLED", "").strip().lower() in _FALSEY_ENV:
        posture.append("runtime-lora-updates-not-disabled:AIVO_RUNTIME_LORA_UPDATES_DISABLED")
    max_out = source.get("AIVO_MAX_OUTPUT_TOKENS", "").strip()
    if not max_out.isdigit() or int(max_out) <= 0:
        posture.append("output-bound-missing:AIVO_MAX_OUTPUT_TOKENS")
    record: dict[str, Any] = {
        "bundleDir": inputs.bundle_dir,
        "bundleDigest": verification.bundle_digest,
        "expectedBundleDigest": inputs.expected_bundle_digest,
        "artifactDigest": manifest.get("artifactDigest"),
        "modelVersion": manifest.get("modelVersion"),
        "registrableStages": list(manifest.get("registrableStages") or []),
        "checks": dict(verification.checks),
        "verdict": "FAIL" if (verdict == "FAIL" or posture) else verdict,
        "blockers": [*blockers, *posture],
    }
    if verdict == "FAIL" or posture:
        step("bundle_verification", "fail", "; ".join([*blockers, *posture][:6]))
    elif verdict == "BLOCKED_REAL_ENV":
        step("bundle_verification", "blocked_real_env", "; ".join(blockers[:4]))
    else:
        step(
            "bundle_verification",
            "pass",
            f"bundle {verification.bundle_digest} verified from bytes; attribution bound",
        )
    return record


def main(argv: list[str] | None = None) -> int:
    """CLI entry for the Pod's readiness gate: non-zero blocks readiness."""
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--deployment-id", required=True)
    parser.add_argument("--replica", required=True)
    parser.add_argument("--snapshot-dir", required=True)
    parser.add_argument("--weights-digest", required=True)
    parser.add_argument("--image-digest", required=True)
    parser.add_argument("--served-model-name", required=True)
    parser.add_argument("--vision", action="store_true")
    parser.add_argument(
        "--manifest-digest",
        default="",
        help="CC-10: expected acquisition manifest digest (sha256:…); mismatch withholds readiness",
    )
    parser.add_argument(
        "--snapshot-document",
        default="",
        help="CC-10: path to the SIGNED snapshot document carrying the approval chain; "
        "absent = unapproved = not ready",
    )
    parser.add_argument(
        "--required-approval-state",
        default="approved_for_adaptation",
        help="CC-10: approval rung the weights must have reached",
    )
    parser.add_argument(
        "--bundle-dir",
        default="",
        help="CC-35: the runtime bundle directory in the read-only cache (with --bundle-digest)",
    )
    parser.add_argument(
        "--bundle-digest",
        default="",
        help="CC-35: the PINNED bundle digest (sha256:…); drift withholds readiness",
    )
    parser.add_argument(
        "--revocation-list",
        default="",
        help="CC-35: operator revocation list JSON (artifact/bundle/base/source); unreadable = FAIL",
    )
    parser.add_argument(
        "--served-model-version",
        default="",
        help="CC-35: the model version attributed on every response (must equal the bundle's)",
    )
    parser.add_argument(
        "--require-bundle",
        action="store_true",
        help="CC-35: refuse readiness when no runtime bundle is declared",
    )
    args = parser.parse_args(argv)

    report = validate_startup(
        StartupInputs(
            deployment_id=args.deployment_id,
            replica_name=args.replica,
            snapshot_dir=args.snapshot_dir,
            expected_weights_digest=args.weights_digest,
            expected_image_digest=args.image_digest,
            served_model_name=args.served_model_name,
            vision_enabled=args.vision,
            expected_manifest_digest=args.manifest_digest,
            snapshot_document_path=args.snapshot_document,
            required_approval_state=args.required_approval_state,
            bundle_dir=args.bundle_dir,
            expected_bundle_digest=args.bundle_digest,
            revocation_list_path=args.revocation_list,
            served_model_version=args.served_model_version,
            require_bundle=args.require_bundle,
        )
    )
    print(json.dumps(report.to_dict(), indent=2, sort_keys=True))
    return 0 if report.ready else 1


if __name__ == "__main__":
    raise SystemExit(main())

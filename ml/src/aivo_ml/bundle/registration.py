"""Registration payloads for a verified bundle (CC-35).

This module creates NO registration mechanism: it feeds the EXISTING one
(:func:`aivo_ml.promotion.build_candidate_registration` → the registry's
``POST /internal/deployments`` behind the ADR-0018 receipt gate, the stage
ladder, the scorecard authority and the CC-05 scopes). It adds exactly two
structural rules of its own, both derived from the bundle:

* a stage must be one the bundle's manifest names as registrable — the
  manifest is signed and its ``registrableStages`` are recomputed by the
  verifier, so ``shadow`` cannot be reached from an engineering-proof or a
  non-PASS bundle by editing a field;
* a ``shadow`` registration must carry the offline gate evidence rows the
  bundle actually produced (pre-upload verification, post-sync
  verification, signature, scorecard, vulnerability scan, attribution) and
  every row must be ``PASS`` — the promotion module refuses otherwise.
"""

from __future__ import annotations

from typing import Any

from aivo_ml.bundle.verify import BundleVerification
from aivo_ml.promotion import PromotionRefused, build_candidate_registration


def _as_dict(value: Any) -> dict[str, Any]:
    """A JSON object or an empty one — never None, never a non-object."""
    return value if isinstance(value, dict) else {}


def scorecard_ref(manifest: dict[str, Any], receipt: dict[str, Any]) -> dict[str, Any]:
    """The ``ModelScorecardRef`` a binding embeds, from the bundle's
    qualification block and the receipt's honest data origin. Dataset
    manifests are the receipt's corpus manifest digest (the registry
    accepts content digests)."""
    qualification = _as_dict(manifest.get("qualification"))
    inputs = _as_dict(receipt.get("inputs"))
    data_origin = inputs.get("data_origin") or receipt.get("dataOrigin") or "synthetic"
    manifests = [
        d
        for d in (
            inputs.get("corpus_manifest_digest"),
            receipt.get("datasetManifestDigest"),
        )
        if isinstance(d, str) and d.startswith("sha256:")
    ]
    return {
        "scorecardId": str(
            qualification.get("scorecardId") or f"bundle-{manifest['bundleDigest']}"
        ),
        "modelId": manifest["modelId"],
        "modelVersion": manifest["modelVersion"],
        "evaluatedAt": str(qualification.get("evaluatedAt") or manifest.get("createdAt")),
        "dataOrigin": data_origin,
        "datasetManifestIds": manifests,
    }


def offline_gate_evidence(
    manifest: dict[str, Any],
    pre_upload: BundleVerification | None,
    post_sync: BundleVerification | None,
) -> list[dict[str, Any]]:
    """The gate rows a shadow registration must present — every one derived
    from a real verification, none asserted."""
    rows: list[dict[str, Any]] = []
    for gate, verification in (
        ("bundle-verification-pre-upload", pre_upload),
        ("bundle-verification-post-sync", post_sync),
    ):
        if verification is None:
            rows.append({"gate": gate, "status": "HOLD", "detail": "not run"})
        else:
            rows.append(
                {
                    "gate": gate,
                    "status": verification.status,
                    "detail": "; ".join(verification.issues + verification.blocked)[:400],
                    "bundleDigest": verification.bundle_digest,
                }
            )
    signature_status = (post_sync.checks.get("signature") if post_sync is not None else None) or (
        pre_upload.checks.get("signature") if pre_upload is not None else None
    )
    rows.append(
        {
            "gate": "bundle-signature",
            "status": signature_status or "HOLD",
            "detail": "signature verified from bytes" if signature_status == "PASS" else "",
        }
    )
    qualification = _as_dict(manifest.get("qualification"))
    rows.append(
        {
            "gate": "full-evaluation-scorecard",
            "status": str(qualification.get("status") or "HOLD"),
            "detail": str(qualification.get("scorecardId") or "no scorecard"),
        }
    )
    vulnerability = (_as_dict(manifest.get("vulnerability"))).get("status")
    rows.append(
        {
            "gate": "vulnerability-scan",
            "status": str(vulnerability or "HOLD"),
            "detail": "grype findings recorded" if vulnerability == "PASS" else "",
        }
    )
    attribution = (_as_dict(manifest.get("attribution"))).get("status")
    rows.append(
        {
            "gate": "attribution-bundle",
            "status": "PASS" if attribution == "present" else "HOLD",
            "detail": str(attribution or "absent"),
        }
    )
    return rows


def registration_payload(
    manifest: dict[str, Any],
    receipt: dict[str, Any],
    *,
    stage: str,
    gateway_route: str,
    activated_at: str,
    offline_gate_evidence_rows: list[dict[str, Any]] | None = None,
    rollback_deployment_id: str | None = None,
) -> dict[str, Any]:
    """The registry payload for a bundle at ``stage``, or refusal."""
    registrable = manifest.get("registrableStages") or []
    if stage not in registrable:
        raise PromotionRefused(
            [
                f"stage-not-registrable-for-bundle:{stage}: the signed manifest names "
                f"{list(registrable)}"
            ]
        )
    payload = build_candidate_registration(
        model_id=str(manifest["modelId"]),
        model_version=str(manifest["modelVersion"]),
        artifact_digest=str(manifest["artifactDigest"]),
        stage=stage,
        scorecard=scorecard_ref(manifest, receipt),
        training_receipt=receipt,
        gateway_route=gateway_route,
        activated_at=activated_at,
        offline_gate_evidence=offline_gate_evidence_rows,
        rollback_deployment_id=rollback_deployment_id,
    )
    # The bundle identity rides with the registration so the shadow
    # controller can bind the candidate deployment to the exact bundle. The
    # registry stores what its contract knows; the shadow campaign holds the
    # rest (see model_serving_svc.shadow_compare).
    payload["bundleDigest"] = manifest["bundleDigest"]
    payload["exportMode"] = manifest.get("exportMode")
    return payload


__all__ = [
    "PromotionRefused",
    "offline_gate_evidence",
    "registration_payload",
    "scorecard_ref",
]

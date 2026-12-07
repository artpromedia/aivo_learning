"""Machine-readable LEGAL REVIEW REQUESTS per base-model candidate (CC-29).

A model-card licence string is not a legal decision. This module turns
what the recheck and the acquisition captured (declared licence, frozen
licence text digest, model-card statements, NOTICE presence, upstream
quantization, naming) into a request a legal reviewer answers — the
operative terms quoted verbatim from the canonical licence text, the
obligations they create for AIVO's intended uses, and the questions the
legal rung must answer before ``license_reviewed`` can be signed by a
reviewer DISTINCT from the security reviewer.

It records NO decision. ``decision`` is always ``null`` here and is filled
only by the signed legal ApprovalRecord in ``ml/approvals/<slug>/``.

Stdlib-only.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping
from datetime import UTC, datetime
from typing import Any

from aivo_ml.acquisition.approvals import LadderVerdict
from aivo_ml.acquisition.candidate_registry import canonical_digest
from aivo_ml.acquisition.video_layout import video_layout_for_record

LEGAL_REVIEW_REQUEST_VERSION = "1.0.0"

#: Operative terms of the Apache License, Version 2.0 — quoted verbatim
#: from https://www.apache.org/licenses/LICENSE-2.0.txt (sha256
#: cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30),
#: whitespace normalised to single spaces. The text bake-off candidates
#: declare this licence; the frozen text of each repository is compared
#: with the canonical text by ``upstream_recheck.apache2_text_match``.
APACHE_2_0_OPERATIVE_TERMS: tuple[dict[str, str], ...] = (
    {
        "section": "2",
        "title": "Grant of Copyright License",
        "quote": (
            "each Contributor hereby grants to You a perpetual, worldwide, non-exclusive, "
            "no-charge, royalty-free, irrevocable copyright license to reproduce, prepare "
            "Derivative Works of, publicly display, publicly perform, sublicense, and "
            "distribute the Work and such Derivative Works in Source or Object form."
        ),
        "aivoRelevance": "Fine-tuning (QLoRA adapters, merged weights) and hosted inference are "
        "'prepare Derivative Works of' and 'publicly perform' — covered by the grant.",
    },
    {
        "section": "3",
        "title": "Grant of Patent License",
        "quote": (
            "each Contributor hereby grants to You a perpetual, worldwide, non-exclusive, "
            "no-charge, royalty-free, irrevocable (except as stated in this section) patent "
            "license to make, have made, use, offer to sell, sell, import, and otherwise "
            "transfer the Work"
        ),
        "aivoRelevance": "Patent grant terminates on patent litigation against the Work.",
    },
    {
        "section": "4(a)",
        "title": "Redistribution — copy of the License",
        "quote": "You must give any other recipients of the Work or Derivative Works a copy of this License",
        "aivoRelevance": "Any redistribution of adapters or merged weights must ship the licence text.",
    },
    {
        "section": "4(b)",
        "title": "Redistribution — notice of changes",
        "quote": "You must cause any modified files to carry prominent notices stating that You changed the files",
        "aivoRelevance": "A redistributed derived checkpoint must state that it was modified.",
    },
    {
        "section": "4(c)",
        "title": "Redistribution — retain notices",
        "quote": (
            "You must retain, in the Source form of any Derivative Works that You distribute, "
            "all copyright, patent, trademark, and attribution notices from the Source form of "
            "the Work"
        ),
        "aivoRelevance": "Copyright line of the frozen LICENSE / model card must be retained in any "
        "redistributed derivative and its model card.",
    },
    {
        "section": "4(d)",
        "title": "Redistribution — NOTICE file",
        "quote": (
            'If the Work includes a "NOTICE" text file as part of its distribution, then any '
            "Derivative Works that You distribute must include a readable copy of the "
            "attribution notices contained within such NOTICE file"
        ),
        "aivoRelevance": "Applies only when the upstream repository ships a NOTICE file "
        "(recorded per candidate below).",
    },
    {
        "section": "6",
        "title": "Trademarks",
        "quote": (
            "This License does not grant permission to use the trade names, trademarks, service "
            "marks, or product names of the Licensor, except as required for reasonable and "
            "customary use in describing the origin of the Work and reproducing the content of "
            "the NOTICE file."
        ),
        "aivoRelevance": "AIVO artefacts are named aivo-* (closed family, model-serving-svc "
        "contract); the upstream product name may appear only in origin statements.",
    },
    {
        "section": "7",
        "title": "Disclaimer of Warranty",
        "quote": (
            "Licensor provides the Work (and each Contributor provides its Contributions) on an "
            '"AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND'
        ),
        "aivoRelevance": "No upstream warranty of safety or fitness for a product serving minors.",
    },
    {
        "section": "9",
        "title": "Accepting Warranty or Additional Liability",
        "quote": (
            "in accepting such obligations, You may act only on Your own behalf and on Your sole "
            "responsibility, not on behalf of any other Contributor"
        ),
        "aivoRelevance": "AIVO's customer commitments are AIVO's alone.",
    },
)

#: The uses the legal rung must clear, each with the review question it must answer.
REVIEW_QUESTIONS: tuple[dict[str, str], ...] = (
    {
        "id": "fine-tuned-adapters",
        "use": "Shared task/domain QLoRA adapters (aivo-ali-<task>-v<semver>) trained over the "
        "base snapshot; adapters stored as separate safetensors, never merged by default.",
        "reviewQuestion": "Are adapters 'Derivative Works' under §1/§2, and which §4 conditions attach "
        "if an adapter is ever redistributed (customer-hosted deployment)?",
    },
    {
        "id": "derived-weights",
        "use": "Merged or re-quantized derived weights (nf4/int8/fp8) produced for serving.",
        "reviewQuestion": "Confirm §4(a)-(d) obligations for any redistribution and that internal "
        "deployment (no distribution) creates no notice obligation.",
    },
    {
        "id": "hosted-service-use",
        "use": "Inference behind model-serving-svc for learners, families, educators (commercial).",
        "reviewQuestion": "Apache-2.0 has no network-use or field-of-use clause — confirm no additional "
        "upstream terms (model card, vendor terms page, privacy-policy reference) apply to hosted use.",
    },
    {
        "id": "downstream-model-cards",
        "use": "AIVO model cards / scorecards naming the base checkpoint and its licence.",
        "reviewQuestion": "Required origin statement wording under §4(c)/§6 (copyright line, licence name, "
        "no implied endorsement); trademark use limited to describing origin.",
    },
    {
        "id": "acceptable-use-and-minors",
        "use": "Product serving minors under FERPA/COPPA-style obligations.",
        "reviewQuestion": "Confirm the frozen model card and licence carry no acceptable-use policy or "
        "restriction that conflicts with the intended use; record any vendor policy that does.",
    },
    {
        "id": "export-and-jurisdiction",
        "use": "Weights stored in the authoritative object store and RunPod Secure Cloud (US).",
        "reviewQuestion": "Any export-control or jurisdictional constraint on the checkpoint's origin "
        "(Alibaba Cloud / Mistral AI) relevant to AIVO's storage and serving regions.",
    },
)


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def build_legal_review_request(
    record: Mapping[str, Any],
    recheck: Mapping[str, Any] | None,
    snapshot: Mapping[str, Any] | None,
    ladder: LadderVerdict | None,
    now: Callable[[], str] = _now,
) -> dict[str, Any]:
    """Build an Apache text-bake-off request. The decision stays null."""
    if video_layout_for_record(record) is not None:
        raise ValueError("video artifacts require their own legal review packet")
    license_info = (recheck or {}).get("license") if recheck else None
    license_info = license_info if isinstance(license_info, Mapping) else {}
    license_file = (
        license_info.get("licenseFile")
        if isinstance(license_info.get("licenseFile"), Mapping)
        else None
    )
    config = (recheck or {}).get("config") if recheck else None
    config = config if isinstance(config, Mapping) else {}
    tokenizer = (recheck or {}).get("tokenizer") if recheck else None
    tokenizer = tokenizer if isinstance(tokenizer, Mapping) else {}
    existing_legal = None
    if ladder is not None:
        for rung in ladder.rungs:
            if rung.get("reviewKind") == "legal":
                existing_legal = {
                    "toState": rung.get("toState"),
                    "decidedAt": rung.get("decidedAt"),
                    "reviewerDigest": rung.get("reviewerDigest"),
                    "structurallyValid": rung.get("structurallyValid"),
                    "signatureVerified": rung.get("signatureVerified"),
                    "issues": rung.get("issues"),
                }
    open_findings: list[str] = []
    if snapshot is None:
        open_findings.append(
            "no-frozen-snapshot: legal review must run over the FROZEN licence text"
        )
    elif snapshot.get("licenseTextDigest") is None:
        open_findings.append(
            "no-standalone-license-file-in-snapshot: the licence role was satisfied by the frozen "
            "model card's front-matter declaration; review basis is the canonical SPDX text plus "
            "the frozen card"
        )
    if license_file is not None and license_file.get("matchesCanonicalApache2") is False:
        open_findings.append(
            "license-text-differs-from-canonical-apache-2.0: diff must be reviewed line by line"
        )
    if license_info.get("noticeFile") is None:
        open_findings.append("no-NOTICE-file-upstream: §4(d) does not attach unless one appears")
    if license_info.get("modelCardDeclaresExtraGatedDescription"):
        open_findings.append(
            "model-card-front-matter-carries-extra_gated_description: a privacy-policy reference "
            "without gating — confirm no click-through terms apply"
        )
    quant = (
        config.get("quantizationConfig")
        if isinstance(config.get("quantizationConfig"), Mapping)
        else None
    )
    if quant:
        open_findings.append(
            f"upstream-weights-are-quantized:{quant.get('quantMethod')}: the redistributed form "
            "of any derived weights is itself a Derivative Work of a quantized Work"
        )
    if ladder is not None and not ladder.distinct_reviewers:
        open_findings.append(
            "ladder-reviewers-not-distinct: the existing legal rung was signed by the security "
            "reviewer; a DISTINCT legal reviewer must sign for license_reviewed to stand"
        )
    if ladder is not None and not ladder.signature_verifiable:
        open_findings.append(
            "ladder-signatures-unverifiable-here: BLOCKED_REAL_ENV (no program key in this environment)"
        )
    request: dict[str, Any] = {
        "requestKind": "base-model-legal-review-request",
        "requestVersion": LEGAL_REVIEW_REQUEST_VERSION,
        "candidateSlug": record.get("candidateSlug"),
        "modelRef": record.get("modelRef"),
        "pinnedRevision": record.get("revision"),
        "trainingStage": record.get("trainingStage"),
        "requestedAtUtc": now(),
        "licenseEvidence": {
            "upstreamDeclaredLicense": (recheck or {}).get("upstreamDeclaredLicense")
            if recheck
            else record.get("upstreamDeclaredLicense"),
            "upstreamLicenseLink": (recheck or {}).get("upstreamLicenseLink") if recheck else None,
            "licenseRoleSatisfiedBy": license_info.get("licenseRoleSatisfiedBy"),
            "licenseFile": license_file,
            "noticeFile": license_info.get("noticeFile"),
            "modelCardFrontMatter": license_info.get("modelCardFrontMatter"),
            "modelCardLicenseStatements": license_info.get("modelCardLicenseStatements"),
            "modelCardSha256": license_info.get("modelCardSha256"),
            "frozenSnapshot": (
                {
                    "snapshotId": snapshot.get("snapshotId"),
                    "licenseTextDigest": snapshot.get("licenseTextDigest"),
                    "licenseDeclaration": snapshot.get("licenseDeclaration"),
                    "modelCardDigest": snapshot.get("modelCardDigest"),
                    "noticeDigest": snapshot.get("noticeDigest"),
                    "acceptableUsePolicyDigest": snapshot.get("acceptableUsePolicyDigest"),
                }
                if snapshot is not None
                else None
            ),
        },
        "checkpointFacts": {
            "architectures": config.get("architectures"),
            "modelType": config.get("modelType"),
            "visionTowerPresent": config.get("visionConfigPresent"),
            "upstreamQuantization": quant,
            "tokenizerClass": tokenizer.get("tokenizerClass"),
            "chatTemplateLocation": tokenizer.get("chatTemplateLocation"),
        },
        "operativeTerms": [dict(t) for t in APACHE_2_0_OPERATIVE_TERMS],
        "obligationsChecklist": {
            "attribution": "Retain the copyright line and licence name in every AIVO model card "
            "that names this base (§4(c)); reproduce NOTICE content only if a NOTICE file exists (§4(d)).",
            "trademark": "Use the upstream product name only to describe origin (§6); AIVO artefacts "
            "keep the closed aivo-* family names.",
            "redistribution": "Ship the licence text and a change notice with any redistributed "
            "adapter or derived weights (§4(a),(b)); internal serving is not distribution.",
            "acceptableUse": "No acceptable-use policy ships with the licence; record any vendor "
            "policy found on the frozen card.",
            "warranty": "AS IS (§7); AIVO's own safety gates are the only safety assurance.",
        },
        "reviewQuestions": [dict(q) for q in REVIEW_QUESTIONS],
        "existingLegalRung": existing_legal,
        "openFindings": open_findings,
        "decisionRequired": True,
        "decision": None,
        "decisionPath": (
            "Author ml/approvals/<slug>/02-legal.json as a DISTINCT legal reviewer; sign with "
            "ml/scripts/sign_approval.py in your own shell; apply with "
            "`python3 ml/scripts/acquire_base_model.py approve` (governed: separation of duties)."
        ),
    }
    request["requestDigest"] = canonical_digest(
        {k: v for k, v in request.items() if k != "requestedAtUtc"}
    )
    return request


__all__ = [
    "APACHE_2_0_OPERATIVE_TERMS",
    "LEGAL_REVIEW_REQUEST_VERSION",
    "REVIEW_QUESTIONS",
    "build_legal_review_request",
]

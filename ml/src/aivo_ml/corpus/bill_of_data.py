"""Release-side artifacts (CC-28): bill of data, attribution / share-alike
bundle, dataset card, known limitations, excluded-source ledger.

Every artifact is derived from the release manifest, the release bundle
and the ledgers — counted, never asserted — and BOUND to the release:
:func:`build_release_artifacts` runs inside ``release_family()`` BEFORE
the release manifest is finalised and the receipt is signed, so each
artifact's digest sits in the release manifest (``artifacts`` — covered by
the manifest digest the two approvers sign) and in the signed receipt, and
the canonical bytes of every artifact are content-addressed into the
family's store next to the shards. ``verify_release`` re-hashes them (in
the store and in the release directory) and ``restore_release`` rebuilds
them from the store. None of them carries record text: ids, digests,
counts, licence facts and attribution strings only (the attribution text is
the licence's own required notice).
"""

from __future__ import annotations

import json
from collections import Counter
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any

from aivo_ml.corpus.release_families import (
    FamilyRelease,
    FamilyReleaseRequest,
    ReleaseFamily,
    canonical_json,
    digest_of,
    record_content_hash,
    sha256_hex,
)
from aivo_ml.corpus.source_cards import card_digest, derived_state, effective_rights

BILL_OF_DATA_VERSION = "aivo.bill-of-data/1"
DATASET_CARD_VERSION = "aivo.dataset-card/1"

#: The five bound artifacts, in build order. Each is stored under the
#: family prefix as ``…/<sha256 of its canonical bytes>/<name>``.
ARTIFACT_NAMES: tuple[str, ...] = (
    "bill-of-data.json",
    "attribution-bundle.json",
    "known-limitations.json",
    "excluded-source-ledger.json",
    "dataset-card.json",
)

PROHIBITED_USES: tuple[str, ...] = (
    "learner-, family-, tenant-, school- or district-specific weights or adapters",
    "generative text training from learner-interaction data (aivo-kt / aivo-policy families "
    "feed knowledge-tracing and shadow-policy research only)",
    "training on a reference-graph or evaluation-only release (their manifest kinds, prefixes "
    "and principals are distinct so a training loader cannot open them)",
    "production decisions by a learned policy (the deterministic planner remains authority)",
    "use outside the permitted purposes recorded on each source's rights record",
)


def _binding(manifest: Mapping[str, Any]) -> dict[str, Any]:
    """The digests an artifact binds to. Never the release-manifest digest:
    the manifest lists the artifacts' own digests, so the binding runs the
    other way (manifest → artifact), and the approvals cover both."""
    return {
        "releaseId": manifest["releaseId"],
        "corpusManifestDigest": manifest["corpusManifestDigest"],
        "datasetManifestDigest": manifest["datasetManifestDigest"],
        "datasetReceiptDigest": manifest["datasetReceiptDigest"],
        "reportsDigest": manifest["reportsDigest"],
    }


def bill_of_data(
    manifest: Mapping[str, Any], family: ReleaseFamily, request: FamilyReleaseRequest
) -> dict[str, Any]:
    """Per-source accounting of what the release contains and under what
    licence — every row counted from the records."""
    now = str(manifest["releasedAt"])
    counts = Counter(str(r.get("rightsSourceId")) for r in request.records)
    bytes_by_source: Counter[str] = Counter()
    for r in request.records:
        bytes_by_source[str(r.get("rightsSourceId"))] += len(
            json.dumps(r, sort_keys=True, ensure_ascii=False).encode("utf-8")
        )
    total = sum(counts.values()) or 1
    rows: list[dict[str, Any]] = []
    for source in request.manifest.sources:
        rights = request.rights.get(source.id)
        card = None
        if rights and rights.source_card_id:
            stored = request.source_cards.current(rights.source_card_id, rights.source_card_version)
            card = stored["card"] if stored else None
        licence = (card or {}).get("licence") or {}
        state = derived_state(card, now) if card else None
        rows.append(
            {
                "rightsSourceId": source.id,
                "title": source.title,
                "licence": source.license,
                "licenceRef": source.license_ref,
                "dataOrigin": source.data_origin,
                "sourceCardId": rights.source_card_id if rights else None,
                "sourceCardVersion": rights.source_card_version if rights else None,
                "sourceCardDigest": card_digest(card) if card else None,
                "classification": state.effective_classification if state else None,
                "rightsOwner": (card or {}).get("rightsOwner")
                or (rights.owner if rights else None),
                "jurisdiction": rights.jurisdiction if rights else None,
                "permittedPurposes": list(rights.permitted_purposes) if rights else [],
                "attributionRequired": licence.get("attribution") == "required",
                "shareAlike": licence.get("shareAlike") == "applies",
                "termsEffectiveFrom": licence.get("termsEffectiveFrom"),
                "termsEffectiveUntil": licence.get("termsEffectiveUntil"),
                "revoked": bool(rights.revoked) if rights else None,
                "recordCount": counts.get(source.id, 0),
                "recordShare": round(counts.get(source.id, 0) / total, 6),
                "approxBytes": bytes_by_source.get(source.id, 0),
                "retentionRule": rights.retention_rule if rights else None,
                "deletionRule": rights.deletion_rule if rights else None,
            }
        )
    return {
        "billOfDataKind": BILL_OF_DATA_VERSION,
        **_binding(manifest),
        "family": family.family_id,
        "manifestKind": family.manifest_kind,
        "recordCount": len(request.records),
        "sources": rows,
        "rightsLedgerDigest": request.rights.digest(),
        "sourceCardLedgerDigest": request.source_cards.digest(),
        "generatedAt": now,
    }


def attribution_bundle(
    manifest: Mapping[str, Any], request: FamilyReleaseRequest
) -> dict[str, Any]:
    """Every attribution the licences demand, plus share-alike obligations
    that must propagate to derived artifacts and the model card."""
    now = str(manifest["releasedAt"])
    attributions: list[dict[str, Any]] = []
    share_alike: list[dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()
    for r in request.records:
        key = (str(r.get("sourceCardId")), str(r.get("sourceCardVersion")))
        if key in seen:
            continue
        seen.add(key)
        stored = request.source_cards.current(*key)
        if stored is None:
            continue
        card = stored["card"]
        eff = effective_rights(card, request.source_cards.ancestors(card), now)
        licence = card.get("licence") or {}
        entry = {
            "sourceCardId": key[0],
            "sourceCardVersion": key[1],
            "rightsOwner": card.get("rightsOwner"),
            "authority": (card.get("authority") or {}).get("name"),
            "licenceIdentifier": licence.get("identifier"),
            "licenceUrl": licence.get("url"),
            "sourceUrl": card.get("sourceUrl"),
            "attributionText": licence.get("attributionText"),
            "attributionRequired": eff.get("attribution") == "required",
        }
        if eff.get("attribution") == "required":
            attributions.append(entry)
        if eff.get("shareAlike") == "applies":
            share_alike.append(
                {
                    **entry,
                    "obligation": "derived artifacts and the model card carry the same licence",
                }
            )
    return {
        "attributionBundleKind": "aivo.attribution-bundle/1",
        **_binding(manifest),
        "attributions": sorted(attributions, key=lambda a: a["sourceCardId"]),
        "shareAlike": sorted(share_alike, key=lambda a: a["sourceCardId"]),
        "note": "attribution strings are the licences' own required notices; a source whose "
        "licence requires attribution but records no text is a release blocker upstream "
        "(source-card validation)",
    }


def render_attribution_markdown(bundle: Mapping[str, Any]) -> str:
    lines = [f"# Attribution — {bundle['releaseId']}", ""]
    if not bundle["attributions"]:
        lines.append("No source in this release requires attribution.")
    for a in bundle["attributions"]:
        lines.append(
            f"- **{a['rightsOwner'] or a['authority']}** — {a['licenceIdentifier']} "
            f"({a['licenceUrl']}) — {a['attributionText'] or a['sourceUrl']}"
        )
    if bundle["shareAlike"]:
        lines += ["", "## Share-alike obligations", ""]
        for a in bundle["shareAlike"]:
            lines.append(f"- {a['sourceCardId']}@{a['sourceCardVersion']}: {a['obligation']}")
    return "\n".join(lines) + "\n"


def known_limitations(manifest: Mapping[str, Any]) -> dict[str, Any]:
    items: list[dict[str, str]] = [
        {
            "id": "approval-signing-shared-key",
            "statement": "the two release approvals are HMAC-signed with the SAME shared "
            "receipt key (AIVO_TRAINING_RECEIPT_KEY_V<N>) the releaser and the registry use; "
            "an approval signature proves possession of that key and the integrity of the "
            "digests seen, not the approver's identity — approver ids are attested by the "
            "operator process / proxying surface that runs the approve command, and "
            "distinctness and no-self-approval are enforced on those ids (per-approver "
            "signing keys are a follow-up)",
        },
        {
            "id": "memorization-heuristic",
            "statement": "the memorization-risk gate is a repeated-long-line heuristic; the "
            "membership-inference and extraction evaluation categories measure the trained artifact",
        },
        {
            "id": "unsafe-content-lexicon",
            "statement": "the unsafe-content gate is a deterministic lexicon (auditable by pattern), "
            "not a classifier; it catches explicit instruction / hate / harassment phrasing only",
        },
        {
            "id": "ocr-quality-scorer",
            "statement": "OCR/quality is a deterministic text-quality score; scanned sources still "
            "need the CC-25 OCR review queue",
        },
        {
            "id": "fixture-scale",
            "statement": "no production-scale, licence-cleared corpus exists (truth file HOLD); "
            "every proof of this machinery ran on tiny synthetic fixtures",
        },
    ]
    for index in manifest.get("indexes", []):
        if index.get("status") == "not_built":
            items.append(
                {
                    "id": f"index-not-built:{index['indexKind']}",
                    "statement": str(index.get("reason")),
                }
            )
    caps = manifest.get("caps") or {}
    uncapped = sorted(k for k, v in caps.items() if float(v) >= 1.0)
    if uncapped:
        items.append(
            {
                "id": "slices-measured-not-capped",
                "statement": f"slices {uncapped} are measured and reported but not capped "
                "(cap 1.0); set a cap in the request to enforce one",
            }
        )
    if manifest.get("clockSource") == "override":
        items.append(
            {
                "id": "release-clock-override",
                "statement": "the release clock was an explicit override (dev / replay "
                "posture): releasedAt, the licence effective-date re-check, the card-state "
                "derivation and the split salt used the override instant, not the wall "
                "clock; canonical stores refuse this release unless their own dev posture "
                "is set",
            }
        )
    if manifest.get("splits", {}).get("evalComponents") == 0:
        items.append(
            {
                "id": "no-validation-split",
                "statement": "a single connected component: no validation split could be carved",
            }
        )
    shares = manifest.get("gateSummary", {})
    if shares.get("benchmark_holdout_contamination", {}).get("status") == "pass":
        items.append(
            {
                "id": "contamination-scope",
                "statement": "contamination was screened against the evaluation items and index "
                "supplied to this release only; the keyed registered index is BLOCKED_REAL_ENV "
                "without AIVO_EVALUATION_FINGERPRINT_KEY_V<N>",
            }
        )
    return {
        "limitationsKind": "aivo.known-limitations/1",
        **_binding(manifest),
        "items": items,
    }


def excluded_source_ledger(
    manifest: Mapping[str, Any], bundle: Mapping[str, Any], request: FamilyReleaseRequest
) -> dict[str, Any]:
    """Every source or record the release did NOT carry, with its reason:
    revoked/tombstoned manifest sources, rights-excluded document hashes,
    gate-excluded documents, and rights-record exclusions by card id."""
    rows: list[dict[str, Any]] = []
    for source in request.manifest.revoked_sources:
        rows.append(
            {"kind": "source", "id": source.id, "reason": f"revoked-at:{source.revoked_at}"}
        )
    for source_id, rights in sorted(request.rights.records.items()):
        for h in rights.excluded_document_hashes:
            rows.append(
                {
                    "kind": "document-hash",
                    "id": h,
                    "source": source_id,
                    "reason": "excluded-by-rights-record",
                }
            )
        for excluded in rights.excluded_source_ids:
            rows.append(
                {
                    "kind": "source-card",
                    "id": excluded,
                    "source": source_id,
                    "reason": "descendant-excluded-at-extraction",
                }
            )
    exclusion = bundle.get("exclusionManifest", {}).get("excluded", [])
    for row in exclusion:
        rows.append({"kind": "record", "id": row["docId"], "reason": ",".join(row["reasons"])})
    present = {record_content_hash(r) for r in request.records}
    for source_id, rights in sorted(request.rights.records.items()):
        for h in rights.included_document_hashes:
            if h not in present:
                rows.append(
                    {
                        "kind": "document-hash",
                        "id": h,
                        "source": source_id,
                        "reason": "included-by-rights-record-but-absent-from-release",
                    }
                )
    return {
        "ledgerKind": "aivo.excluded-source-ledger/1",
        **_binding(manifest),
        "rows": rows,
    }


def dataset_card(
    manifest: Mapping[str, Any],
    family: ReleaseFamily,
    bundle: Mapping[str, Any],
    bill: Mapping[str, Any],
    limitations: Mapping[str, Any],
) -> dict[str, Any]:
    dist = {}
    for gate in (
        "language_distribution",
        "grade_distribution",
        "subject_distribution",
        "jurisdiction_distribution",
    ):
        m = next(
            (x for x in bundle["releaseGateReport"]["measurements"] if x["gate"] == gate),
            None,
        )
        if m:
            dist[gate] = m["detail"].get("counts", {})
    return {
        "datasetCardKind": DATASET_CARD_VERSION,
        **_binding(manifest),
        "family": family.family_id,
        "manifestKind": family.manifest_kind,
        "purposeClass": family.purpose_class,
        "releasePurpose": family.release_purpose,
        "familyMember": family.family_member,
        "intendedUse": {
            "reference": "retrieval / RAG grounding and curriculum alignment; never training",
            "training": f"supervised training of {family.family_member} under the training principal",
            "interaction_research": f"{family.family_member} knowledge-tracing / shadow-policy research; opaque surrogates only",
            "evaluation": "held-out evaluation; never a training input",
        }[family.purpose_class],
        "prohibitedUses": list(PROHIBITED_USES),
        "composition": {
            "recordCount": manifest["recordCount"],
            "recordKind": family.record_kind,
            "splits": manifest["splits"].get("counts", manifest["splits"]),
            "distributions": dist,
            "sources": [
                {
                    "rightsSourceId": s["rightsSourceId"],
                    "licence": s["licence"],
                    "recordShare": s["recordShare"],
                }
                for s in bill["sources"]
            ],
        },
        "gates": manifest["gateSummary"],
        "caps": manifest["caps"],
        "storage": {
            "storeKind": manifest["storeKind"],
            "principal": manifest["principal"],
            "prefix": manifest["storagePrefix"],
        },
        "provenance": {
            "corpusManifestDigest": manifest["corpusManifestDigest"],
            "datasetManifestDigest": manifest["datasetManifestDigest"],
            "rightsLedgerDigest": manifest["rightsLedgerDigest"],
            "sourceCardLedgerDigest": manifest["sourceCardLedgerDigest"],
            "reportsDigest": manifest["reportsDigest"],
        },
        "knownLimitations": [i["id"] for i in limitations["items"]],
        "releasedAt": manifest["releasedAt"],
    }


def render_dataset_card_markdown(card: Mapping[str, Any]) -> str:
    lines = [
        f"# Dataset card — {card['releaseId']}",
        "",
        f"- Family: `{card['family']}` (manifest kind `{card['manifestKind']}`)",
        f"- Purpose: {card['purposeClass']} / rights purpose `{card['releasePurpose']}`",
        f"- Intended use: {card['intendedUse']}",
        f"- Records: {card['composition']['recordCount']} ({card['composition']['recordKind']})",
        f"- Storage: {card['storage']['storeKind']} store, principal `{card['storage']['principal']}`, prefix `{card['storage']['prefix']}`",
        "",
        "## Prohibited uses",
        "",
    ]
    lines += [f"- {u}" for u in card["prohibitedUses"]]
    lines += ["", "## Gates", ""]
    for gate, row in card["gates"].items():
        lines.append(
            f"- `{gate}`: {row['status']} (measured {row['measured']}, findings {row['findings']})"
        )
    lines += ["", "## Known limitations", ""]
    lines += [f"- {i}" for i in card["knownLimitations"]]
    return "\n".join(lines) + "\n"


# ── Building, binding, writing ───────────────────────────────────────


def build_release_artifacts(
    manifest: Mapping[str, Any],
    family: ReleaseFamily,
    bundle: Mapping[str, Any],
    request: FamilyReleaseRequest,
) -> dict[str, dict[str, Any]]:
    """The five artifacts (name → document) from the release-manifest CORE
    (everything but ``artifacts``), the release bundle and the request."""
    bill = bill_of_data(manifest, family, request)
    attribution = attribution_bundle(manifest, request)
    limitations = known_limitations(manifest)
    excluded = excluded_source_ledger(manifest, bundle, request)
    card = dataset_card(manifest, family, bundle, bill, limitations)
    return {
        "bill-of-data.json": bill,
        "attribution-bundle.json": attribution,
        "known-limitations.json": limitations,
        "excluded-source-ledger.json": excluded,
        "dataset-card.json": card,
    }


def artifact_bytes(payload: Mapping[str, Any]) -> bytes:
    """The canonical bytes an artifact is stored and hashed as: sha256 of
    these bytes IS ``digest_of(payload)``, so the store key, the manifest
    entry, the receipt entry and the release-directory file agree on one
    digest."""
    return canonical_json(payload).encode("utf-8")


def artifact_digest(payload: Mapping[str, Any]) -> str:
    return "sha256:" + sha256_hex(artifact_bytes(payload))


def write_artifact_files(
    out_dir: str | Path, artifacts: Mapping[str, Mapping[str, Any]]
) -> dict[str, str]:
    """Write the human-readable copies (pretty JSON + markdown) and the
    ``artifact-digests.json`` index under the release dir; return name →
    digest (identical to the manifest / receipt entries)."""
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    digests: dict[str, str] = {}
    for name, payload in artifacts.items():
        (out / name).write_text(
            json.dumps(payload, indent=2, sort_keys=True, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        digests[name] = digest_of(payload)
    if "attribution-bundle.json" in artifacts:
        (out / "ATTRIBUTION.md").write_text(
            render_attribution_markdown(artifacts["attribution-bundle.json"]), encoding="utf-8"
        )
    if "dataset-card.json" in artifacts:
        (out / "DATASET_CARD.md").write_text(
            render_dataset_card_markdown(artifacts["dataset-card.json"]), encoding="utf-8"
        )
    (out / "artifact-digests.json").write_text(
        json.dumps(digests, indent=2, sort_keys=True) + "\n", encoding="utf-8"
    )
    return digests


def write_release_artifacts(
    release: FamilyRelease, request: FamilyReleaseRequest | None = None
) -> dict[str, str]:
    """Re-write the artifacts ``release_family()`` already bound into the
    manifest and receipt (idempotent; never regenerates — a regenerated
    artifact would not be the one the approvers signed). Kept for callers
    that wrote artifacts as a separate step."""
    del request  # the bound artifacts are the release's own
    if not release.artifacts:
        raise ValueError(f"{release.request_id}: release carries no bound artifacts")
    return write_artifact_files(release.out_dir, release.artifacts)


def artifact_paths(release_dir: str | Path) -> Sequence[Path]:
    base = Path(release_dir)
    return [
        base / n
        for n in (
            "release-manifest.json",
            "release-receipt.json",
            "gate-report.json",
            *ARTIFACT_NAMES,
        )
    ]

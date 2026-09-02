"""Conflicting licence claims — recorded with both pieces of evidence, the
NARROWER permission chosen until an authorized reviewer decides (CC-23).

Five places a claim about the same source can disagree:

  ``matrix-vs-evidence``   the prompt pack's TRAINING_DATA_SOURCE_MATRIX
                           initial classification vs what the card's
                           retrieved evidence supports;
  ``mission-vs-automation`` the discovery mission's recommended human
                           classification vs the CC-11 automation suggestion;
  ``sibling-claims``       cards on one canonical source / asset URL whose
                           licence identifiers or rights facts differ;
  ``wrapper-vs-item``      a card's own licence facts vs the effective
                           (chain-narrowed) facts of its ancestors;
  ``retry-of-held-source`` a card whose fingerprints (bytes, asset location,
                           or authority + edition / title) match a source
                           the ledger holds or rejects — in this run or in
                           the previous ledger — so the held twin's
                           classification caps the proposal.

Resolution is mechanical and one-directional: the narrowest classification
(``CLASSIFICATION_NARROWNESS``) / narrowest fact governs the PROPOSED
decision; a conflict that needs the publisher's word carries
``returnToPublisher`` and the outreach packet that asks it. Nothing here
widens anything.
"""

from __future__ import annotations

import csv
import hashlib
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from aivo_ml.corpus.decision_ledger.dedup import canonical_host, canonical_url
from aivo_ml.corpus.source_cards import CLASSIFICATION_NARROWNESS, SOURCE_CARD_CLASSIFICATIONS

CONFLICT_KINDS: tuple[str, ...] = (
    "matrix-vs-evidence",
    "mission-vs-automation",
    "sibling-claims",
    "wrapper-vs-item",
    "retry-of-held-source",
)
_CLASS_TOKEN_RE = re.compile("|".join(sorted(SOURCE_CARD_CLASSIFICATIONS, key=len, reverse=True)))
_DOMAIN_RE = re.compile(r"[a-z0-9][a-z0-9.-]*\.[a-z]{2,}", re.IGNORECASE)
_RANK_FIELDS: dict[str, dict[str, int]] = {
    "commercialUse": {"prohibited": 0, "unclear": 1, "permitted": 2},
    "modelTraining": {"prohibited": 0, "unclear": 1, "permitted": 2},
    "redistribution": {"prohibited": 0, "unclear": 1, "permitted": 2},
    "noDerivatives": {"applies": 0, "unclear": 1, "does_not_apply": 2},
    "shareAlike": {"applies": 0, "unclear": 1, "does_not_apply": 2},
    "trademarkRestrictions": {"applies": 0, "unclear": 1, "does_not_apply": 2},
}


def _narrowest_value(field_name: str, values: list[str]) -> str:
    """The narrowest value of one tri-state rights field (unknown values rank lowest)."""
    rank = _RANK_FIELDS[field_name]

    def key(value: str) -> int:
        return rank.get(value, -1)

    return min(values, key=key)


def narrower(a: str | None, b: str | None) -> str | None:
    """The narrower of two classifications (``None`` = no claim)."""
    if a is None:
        return b
    if b is None:
        return a
    if a not in CLASSIFICATION_NARROWNESS or b not in CLASSIFICATION_NARROWNESS:
        raise ValueError(f"unknown classification in narrowing: {a!r} / {b!r}")
    return min(a, b, key=CLASSIFICATION_NARROWNESS.index)


def narrowest(values: Iterable[str | None]) -> str | None:
    out: str | None = None
    for v in values:
        out = narrower(out, v)
    return out


def classification_token(text: Any) -> str | None:
    """The FIRST closed-vocabulary classification named in free text
    (``"HOLD_RIGHTS_UNCLEAR → REFERENCE_OR_RAG_ONLY at most until …"`` →
    ``HOLD_RIGHTS_UNCLEAR``)."""
    match = _CLASS_TOKEN_RE.search(str(text or ""))
    return match.group(0) if match else None


@dataclass(frozen=True)
class Claim:
    origin: str
    classification: str | None
    evidence: dict[str, Any]

    def to_dict(self) -> dict[str, Any]:
        return {
            "origin": self.origin,
            "classification": self.classification,
            "evidence": dict(self.evidence),
        }


@dataclass
class Conflict:
    kind: str
    source_ids: tuple[str, ...]
    claims: tuple[Claim, ...]
    resolution: str | None
    resolution_rule: str
    return_to_publisher: bool
    pending_reviewer_role: str = "legal-compliance"
    facts: dict[str, Any] = field(default_factory=dict)

    @property
    def conflict_id(self) -> str:
        seed = "\n".join([self.kind, *self.source_ids, *(c.origin for c in self.claims)])
        return "conflict-" + hashlib.sha256(seed.encode("utf-8")).hexdigest()[:16]

    def to_dict(self) -> dict[str, Any]:
        return {
            "conflictId": self.conflict_id,
            "kind": self.kind,
            "sourceIds": list(self.source_ids),
            "claims": [c.to_dict() for c in self.claims],
            "resolution": self.resolution,
            "resolutionRule": self.resolution_rule,
            "returnToPublisher": self.return_to_publisher,
            "pendingReviewerRole": self.pending_reviewer_role,
            "status": "PENDING_HUMAN_REVIEW",
            "facts": dict(self.facts),
        }


# ── Inputs: the source matrix and the discovery missions' recommendations ──


@dataclass(frozen=True)
class MatrixRow:
    source_id: str
    name: str
    fanout: str
    initial_classification: str | None
    domains: tuple[str, ...]
    row_digest: str

    def matches(self, card: Mapping[str, Any], mission: str | None = None) -> bool:
        """The row names one of the card's hosts AND (when both are known) the
        discovery mission the matrix fanned the source out to — a generic host
        (``github.com``) never binds a row to another mission's cards."""
        if mission and self.fanout and self.fanout.strip().lower() != mission.strip().lower():
            return False
        hosts = {
            canonical_host(str(card.get("sourceUrl", ""))),
            canonical_host(str(card.get("assetUrl") or "")),
        }
        hosts.discard("")
        return any(h == d or h.endswith("." + d) for h in hosts for d in self.domains)


def load_matrix(path: str | Path) -> list[MatrixRow]:
    """Rows of ``TRAINING_DATA_SOURCE_MATRIX.csv`` with the DOMAINS named in
    ``evidence_domain`` (rows without a concrete domain match nothing)."""
    rows: list[MatrixRow] = []
    with Path(path).open(encoding="utf-8", newline="") as fh:
        for raw in csv.DictReader(fh):
            domains = tuple(
                sorted({d.lower() for d in _DOMAIN_RE.findall(raw.get("evidence_domain", ""))})
            )
            payload = "\x1f".join(f"{k}={v}" for k, v in sorted(raw.items()))
            rows.append(
                MatrixRow(
                    source_id=raw.get("source_id", ""),
                    name=raw.get("source_name", ""),
                    fanout=raw.get("fanout_prompt", ""),
                    initial_classification=classification_token(raw.get("initial_classification")),
                    domains=domains,
                    row_digest="sha256:" + hashlib.sha256(payload.encode("utf-8")).hexdigest(),
                )
            )
    return rows


@dataclass(frozen=True)
class MissionRecommendation:
    mission: str
    source_id: str
    recommended: str | None
    text: str
    path: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "mission": self.mission,
            "sourceId": self.source_id,
            "recommended": self.recommended,
            "text": self.text[:400],
            "path": self.path,
        }


_RECOMMENDATION_FIELDS: tuple[str, ...] = (
    "recommendedHumanClassification",
    "recommendedHumanDisposition",
    "humanDecision",
    "humanDecisionState",
    "humanDecisionStatus",
    "resolutionPath",
    "detail",
    "blocker",
)


def load_mission_recommendations(
    blockers_doc: Mapping[str, Any], mission: str, path: str
) -> dict[str, MissionRecommendation]:
    """``sourceId → recommendation`` from one mission's ``rights-blockers.json``
    (the missions use several shapes; every one is a dict of source id →
    record, under ``blockers`` or ``sources``)."""
    table = blockers_doc.get("blockers") or blockers_doc.get("sources") or {}
    out: dict[str, MissionRecommendation] = {}
    if not isinstance(table, Mapping):
        return out
    for sid, record in table.items():
        if not isinstance(record, Mapping):
            continue
        text = ""
        token: str | None = None
        for fld in _RECOMMENDATION_FIELDS:
            value = record.get(fld)
            if value and classification_token(value):
                text = str(value)
                token = classification_token(value)
                break
        out[str(sid)] = MissionRecommendation(mission, str(sid), token, text, path)
    return out


# ── Conflict detection ────────────────────────────────────────────────


def _snapshot(card: Mapping[str, Any]) -> dict[str, Any]:
    lic = card.get("licence") or {}
    return {
        "cardFile": card.get("__file"),
        "licenceIdentifier": lic.get("identifier"),
        "licenceSnapshotSha256": (lic.get("snapshot") or {}).get("sha256"),
        "contentSha256": (card.get("retrievalEvidence") or {}).get("contentSha256"),
        "facts": {k: lic.get(k) for k in _RANK_FIELDS},
    }


def matrix_conflicts(
    card: Mapping[str, Any],
    suggestion: str,
    matrix: Iterable[MatrixRow],
    mission: str | None = None,
) -> list[Conflict]:
    out: list[Conflict] = []
    sid = str(card.get("sourceId"))
    for row in matrix:
        if row.initial_classification is None or not row.matches(card, mission):
            continue
        if row.initial_classification == suggestion:
            continue
        resolution = narrower(row.initial_classification, suggestion)
        out.append(
            Conflict(
                kind="matrix-vs-evidence",
                source_ids=(sid,),
                claims=(
                    Claim(
                        f"matrix:{row.source_id}",
                        row.initial_classification,
                        {
                            "matrixRow": row.source_id,
                            "name": row.name,
                            "rowDigest": row.row_digest,
                            "fanout": row.fanout,
                        },
                    ),
                    Claim("evidence:automation", suggestion, _snapshot(card)),
                ),
                resolution=resolution,
                resolution_rule="narrower-classification-wins-pending-authorized-reviewer",
                return_to_publisher=resolution in ("HOLD_RIGHTS_UNCLEAR", "REJECTED"),
            )
        )
    return out


def mission_conflict(
    card: Mapping[str, Any], suggestion: str, rec: MissionRecommendation | None
) -> Conflict | None:
    if rec is None or rec.recommended is None or rec.recommended == suggestion:
        return None
    resolution = narrower(rec.recommended, suggestion)
    return Conflict(
        kind="mission-vs-automation",
        source_ids=(str(card.get("sourceId")),),
        claims=(
            Claim(f"mission:{rec.mission}", rec.recommended, rec.to_dict()),
            Claim("evidence:automation", suggestion, _snapshot(card)),
        ),
        resolution=resolution,
        resolution_rule="narrower-classification-wins-pending-authorized-reviewer",
        return_to_publisher=resolution in ("HOLD_RIGHTS_UNCLEAR", "REJECTED"),
        facts={
            "missionWiderThanEvidence": CLASSIFICATION_NARROWNESS.index(rec.recommended)
            > CLASSIFICATION_NARROWNESS.index(suggestion)
        },
    )


def _unrelated(members: list[Mapping[str, Any]]) -> list[Mapping[str, Any]]:
    """Drop hierarchy relatives from a bucket: a card whose parent is in the
    bucket (the wrapper-vs-item rule governs that pair) and cards that share
    one parent (distinct items of one collection carry distinct licences by
    design). What remains are INDEPENDENT cards describing the same bytes or
    the same URL at the same edition — the only genuine sibling claims."""
    ids = {str(m.get("sourceId")) for m in members}
    by_parent: dict[str, int] = {}
    for m in members:
        parent = m.get("parentSourceId")
        if parent:
            by_parent[str(parent)] = by_parent.get(str(parent), 0) + 1
    out: list[Mapping[str, Any]] = []
    for m in members:
        parent = str(m.get("parentSourceId") or "")
        if parent and (parent in ids or by_parent.get(parent, 0) > 1):
            continue
        if str(m.get("sourceId")) in by_parent:
            continue  # an ancestor of another member
        out.append(m)
    return out


def sibling_conflicts(
    cards: Iterable[Mapping[str, Any]], suggestions: Mapping[str, str]
) -> list[Conflict]:
    """Cards that describe the SAME source — one canonical source / asset URL
    at one edition (``version``), or one retrieved content digest — with
    different licence identifiers / rights facts. Different editions on one
    landing page are different sources, not a conflict. Resolution: narrowest
    classification and narrowest fact per field, for EVERY member, pending
    review."""
    buckets: dict[str, list[Mapping[str, Any]]] = {}
    for card in cards:
        version = str(card.get("version") or "")
        for url in (
            canonical_url(str(card.get("sourceUrl", ""))),
            canonical_url(str(card.get("assetUrl") or "")),
        ):
            if url:
                buckets.setdefault(f"url:{url}@{version}", []).append(card)
        content = str((card.get("retrievalEvidence") or {}).get("contentSha256") or "").lower()
        if content:
            buckets.setdefault(f"content:{content}", []).append(card)
    out: list[Conflict] = []
    seen: set[tuple[str, ...]] = set()
    for url, bucket in sorted(buckets.items()):
        members = _unrelated(bucket)
        if len(members) < 2:
            continue
        ids = tuple(sorted({str(m.get("sourceId")) for m in members}))
        if len(ids) < 2 or ids in seen:
            continue
        snaps = {str(m.get("sourceId")): _snapshot(m) for m in members}
        identifiers = {s["licenceIdentifier"] for s in snaps.values()}
        facts_differ = any(
            len({s["facts"][fld] for s in snaps.values()}) > 1 for fld in _RANK_FIELDS
        )
        if len(identifiers) < 2 and not facts_differ:
            continue
        seen.add(ids)
        narrow_facts = {
            fld: _narrowest_value(fld, [str(s["facts"][fld]) for s in snaps.values()])
            for fld in _RANK_FIELDS
        }
        resolution = narrowest(suggestions.get(sid) for sid in ids)
        out.append(
            Conflict(
                kind="sibling-claims",
                source_ids=ids,
                claims=tuple(Claim(f"card:{sid}", suggestions.get(sid), snaps[sid]) for sid in ids),
                resolution=resolution,
                resolution_rule="narrowest-classification-and-narrowest-fact-per-field-govern-every-sibling",
                return_to_publisher=True,
                facts={"sharedUrl": url, "narrowestFacts": narrow_facts},
            )
        )
    return out


def wrapper_conflict(
    card: Mapping[str, Any], effective: Mapping[str, Any], ancestors: Iterable[Mapping[str, Any]]
) -> Conflict | None:
    """The card's own licence facts are WIDER than the chain-effective facts."""
    lic = card.get("licence") or {}
    narrowed: dict[str, dict[str, Any]] = {}
    for fld, rank in _RANK_FIELDS.items():
        own, eff = str(lic.get(fld)), str(effective.get(fld))
        if rank.get(eff, -1) < rank.get(own, -1):
            narrowed[fld] = {"own": own, "effective": eff}
    if not narrowed:
        return None
    chain = [str(a.get("sourceId")) for a in ancestors]
    return Conflict(
        kind="wrapper-vs-item",
        source_ids=(str(card.get("sourceId")), *chain),
        claims=(
            Claim(f"card:{card.get('sourceId')}", None, _snapshot(card)),
            *(Claim(f"ancestor:{a.get('sourceId')}", None, _snapshot(a)) for a in ancestors),
        ),
        resolution=None,
        resolution_rule="effective-rights-of-the-chain-govern (narrowest applicable licence wins)",
        return_to_publisher=False,
        facts={"narrowedFields": narrowed},
    )


def retry_conflict(
    card: Mapping[str, Any], proposed: str, links: Iterable[Mapping[str, Any]]
) -> Conflict | None:
    """The card is (possibly) a RETRY of one or more held / rejected sources
    (``links``: ``{holder, classification, fingerprintKinds, strength,
    origin}`` from :class:`dedup.RetryIndex`). Both sides are recorded; the
    narrowest of the card's own proposal and every held twin's classification
    governs until an authorized reviewer decides. Nothing here widens."""
    link_list = [dict(link) for link in links]
    if not link_list:
        return None
    sid = str(card.get("sourceId"))
    holders = sorted({str(link["holder"]) for link in link_list})
    holder_sids = sorted({h.rsplit("@", 1)[0] for h in holders})
    capping = [link for link in link_list if link.get("caps")]
    resolution = (
        narrowest([proposed, *(str(link["classification"]) for link in capping)])
        if capping
        else None
    )
    claims = [Claim(f"card:{sid}", proposed, _snapshot(card))]
    for link in sorted(link_list, key=lambda x: (str(x["holder"]), str(x.get("strength")))):
        claims.append(
            Claim(
                f"held:{link['holder']}",
                str(link["classification"]),
                {
                    "fingerprintKinds": list(link.get("fingerprintKinds") or []),
                    "strength": link.get("strength"),
                    "caps": bool(link.get("caps")),
                    "origin": link.get("origin"),
                },
            )
        )
    return Conflict(
        kind="retry-of-held-source",
        source_ids=tuple(dict.fromkeys([sid, *holder_sids])),
        claims=tuple(claims),
        resolution=resolution,
        resolution_rule=(
            "held-twin-classification-caps-the-proposal-pending-authorized-reviewer"
            if capping
            else "authority-and-edition-match-only: not first-wave until a reviewer confirms whether it is the held work"
        ),
        return_to_publisher=resolution in ("HOLD_RIGHTS_UNCLEAR", "REJECTED"),
        facts={
            "links": link_list,
            "hard": any(link.get("strength") == "hard" for link in link_list),
            "soft": any(link.get("strength") == "soft" for link in link_list),
            "caps": bool(capping),
        },
    )

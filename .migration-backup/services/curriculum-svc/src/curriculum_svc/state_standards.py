"""
BX10 phase 1 — state standards: honest CCSS labelling + the terms gate.

Two things live here.

1. **What a US learner's served standards really are.** The bundled
   catalogue serves the official CCSS text (CC BY 3.0 US) to every US
   district. For a state whose own standards ARE the CCSS that is the
   state's curriculum; for a state that never adopted them (Texas, Virginia,
   Alaska, Nebraska), replaced them (Indiana, Oklahoma, South Carolina,
   Florida) or whose current relationship to them this repository has not
   verified, CCSS is a STAND-IN. :func:`standards_provenance` says which, in
   words an adult can read: ``provenance = "ccss"`` only where adoption is
   evidenced, ``"ccss_proxy_for_<st>"`` everywhere else (D-30). Content is
   unchanged — this is labelling plus a seam: a state pack that clears the
   gate below supersedes the proxy (see ``Catalogue.list_packs``).

   The authority graph deliberately does NOT assert CCSS adoption (us-ccss
   notes: "Adoption is a per-state fact this graph does not assert"), so the
   per-state relationship is recorded HERE, every row with its evidence:
   ``cc13_fetched_page`` (the CC-13 official-page evidence in
   ``docs/aivo-model-program/evidence/cc-13/us-authority-coverage.csv``),
   ``cc12_graph_family_name`` (the state's framework family name in the
   authority graph), or ``public_record`` (a widely documented adoption /
   withdrawal fact). A state with no such evidence is ``unverified`` and is
   labelled a proxy — never assumed to follow CCSS.

2. **The fail-closed terms gate (D-30).** State standards text is ingested
   only under that state's RECORDED terms of use: a source card in the CC-23
   registry (``docs/aivo-model-program/evidence/cc-23/source-card-registry.json``)
   whose registry state is ``decided`` with a classification that permits
   serving and a licence that permits commercial redistribution. Anything
   else — no card, a card awaiting review (every card today, Texas's
   ``us-tx-tea-standards-portal`` included), a revoked card, a narrow
   classification, a synthetic card outside a test — is REFUSED, and the
   snapshot compiler refuses to build a catalogue carrying such a state's
   packs. The TypeScript twin is ``packages/curriculum-sync/src/adapters/
   us-state-standards.ts`` (``stateTermsVerdict``); the rules are identical.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

# ── 1. CCSS relationship per state ────────────────────────────────────

#: Relationship vocabulary. Only ``adopted`` keeps the plain "ccss"
#: provenance; every other value is served as ``ccss_proxy_for_<st>``.
CCSS_RELATIONSHIPS: tuple[str, ...] = ("adopted", "never_adopted", "withdrawn", "unverified")

_CC13 = "docs/aivo-model-program/evidence/cc-13/us-authority-coverage.csv"


@dataclass(frozen=True)
class CcssRelationship:
    relationship: str
    evidence: str


def _rel(relationship: str, evidence: str) -> CcssRelationship:
    assert relationship in CCSS_RELATIONSHIPS, relationship
    return CcssRelationship(relationship, evidence)


#: (state, subject) → relationship. ``"*"`` covers ela and math alike. A
#: state absent from this table is ``unverified``.
_CCSS_RELATIONSHIP: dict[str, dict[str, CcssRelationship]] = {
    # ── adopted: the repository holds evidence the state's ELA/math
    #    standards are the CCSS.
    "CA": {
        "*": _rel(
            "adopted",
            f"cc13_fetched_page:{_CC13} us-ca-cde — 'CCSS for ELA adopted August 2010'; "
            "'CCSS for Mathematics adopted August 2010, modified January 2013'",
        )
    },
    "CO": {
        "*": _rel(
            "adopted",
            f"cc13_fetched_page:{_CC13} us-co-cde — 'State Board adopted CCSS August 2010; "
            "... incorporating the entire CCSS'",
        )
    },
    "CT": {
        "*": _rel(
            "adopted",
            f"cc13_fetched_page:{_CC13} us-ct-csde — 'Connecticut Core Standards (CCSS) adopted "
            "by the State Board of Education in 2010'",
        )
    },
    "VT": {
        "*": _rel(
            "adopted",
            f"cc13_fetched_page:{_CC13} us-vt-aoe — 'Common Core State Standards: ELA (listed)', "
            "'Common Core State Standards: Math (listed)'",
        )
    },
    "DC": {
        "*": _rel(
            "adopted",
            "cc12_graph_family_name:us-dc-osse 'DC Common Core State Standards' (cc-13 links the "
            "us-ccss-2010 national card)",
        )
    },
    "HI": {
        "*": _rel(
            "adopted",
            "cc12_graph_family_name:us-hi-hidoe 'Hawaii Common Core' (cc-13 links the us-ccss-2010 "
            "national card)",
        )
    },
    # ── never adopted the CCSS.
    "TX": {
        "*": _rel(
            "never_adopted",
            "public_record: Texas did not adopt the CCSS; its standards are the Texas Essential "
            "Knowledge and Skills (cc12_graph_family_name:us-tx-tea)",
        )
    },
    "VA": {
        "*": _rel(
            "never_adopted",
            "public_record: Virginia did not adopt the CCSS; its standards are the Virginia "
            "Standards of Learning (cc12_graph_family_name:us-va-vdoe)",
        )
    },
    "AK": {
        "*": _rel(
            "never_adopted",
            "public_record: Alaska did not adopt the CCSS; "
            f"cc13_fetched_page:{_CC13} us-ak-deed lists Alaska's own 'English Language Arts "
            "Standards (2012)' and 'Mathematics Standards (2012)'",
        )
    },
    "NE": {
        "*": _rel(
            "never_adopted",
            "public_record: Nebraska did not adopt the CCSS; its standards are Nebraska's own "
            "(cc12_graph_family_name:us-ne-nde 'Nebraska College and Career Ready')",
        )
    },
    "MN": {
        "math": _rel(
            "never_adopted",
            "public_record: Minnesota adopted the CCSS for English language arts only, never for "
            "mathematics (cc12_graph_family_name:us-mn-mde 'Minnesota Academic Standards')",
        ),
        "ela": _rel(
            "unverified",
            "public_record: Minnesota adopted the CCSS for ELA in 2010; whether its CURRENT ELA "
            "standards are still the CCSS is not evidenced in this repository",
        ),
    },
    # ── adopted, then withdrew and replaced them with the state's own.
    "IN": {
        "*": _rel(
            "withdrawn",
            "public_record: Indiana adopted the CCSS in 2010 and withdrew in 2014; "
            f"cc13_fetched_page:{_CC13} us-in-idoe lists 'Indiana Academic Standards "
            "Mathematics (2023)'",
        )
    },
    "OK": {
        "*": _rel(
            "withdrawn",
            "public_record: Oklahoma repealed the CCSS in 2014; its standards are the Oklahoma "
            "Academic Standards (cc12_graph_family_name:us-ok-osde)",
        )
    },
    "SC": {
        "*": _rel(
            "withdrawn",
            "public_record: South Carolina replaced the CCSS with its own College- and "
            "Career-Ready Standards in 2015 (cc12_graph_family_name:us-sc-scde)",
        )
    },
    "FL": {
        "*": _rel(
            "withdrawn",
            "public_record: Florida replaced its CCSS-based standards with the B.E.S.T. "
            "Standards (adopted 2020) (cc12_graph_family_name:us-fl-fdoe)",
        )
    },
}

_UNVERIFIED = CcssRelationship(
    "unverified",
    "not_evidenced: this repository holds no evidence of whether this state's current "
    "ELA/mathematics standards are the CCSS",
)

#: Subjects the CCSS covers. Other subjects are never CCSS content.
CCSS_SUBJECTS: tuple[str, ...] = ("ela", "math")


def ccss_relationship(state: str, subject: str | None) -> CcssRelationship:
    row = _CCSS_RELATIONSHIP.get((state or "").upper(), {})
    if subject and subject in row:
        return row[subject]
    return row.get("*", _UNVERIFIED)


def proxy_provenance(state: str) -> str:
    return f"ccss_proxy_for_{state.lower()}"


def _state_display(state: str) -> tuple[str | None, str | None, str | None]:
    """(subdivision name, state authority id, state framework family name)."""
    from curriculum_svc.authority_graph import get_graph

    graph = get_graph()
    sub = graph.subdivision(f"US-{state}")
    if sub is None:
        return None, None, None
    authority = graph.get_authority(sub.default_authority_id) if sub.default_authority_id else None
    return (
        sub.name,
        authority.authority_id if authority else None,
        authority.framework_family_name if authority else None,
    )


def _ingested_state_pack(catalogue: Any, district_id: str | None, subject: str | None) -> bool:
    if catalogue is None or not district_id:
        return False
    return any(
        p.standards_role == "state_standards" and (subject is None or p.subject == subject)
        for p in catalogue.list_packs(subject=subject, district_id=district_id)
    )


def standards_provenance(
    *,
    authority_id: str | None,
    country: str | None,
    state: str | None,
    subject: str | None = None,
    catalogue: Any = None,
    district_id: str | None = None,
) -> dict[str, Any] | None:
    """The adult-readable provenance of what a US learner is taught.

    ``None`` outside the US or when no state is known. ``provenance`` is
    ``"ccss"`` only for a CCSS state (evidenced adoption), ``"state_standards"``
    when a gate-cleared state pack serves the district, and
    ``"ccss_proxy_for_<st>"`` otherwise.
    """
    st = (state or "").strip().upper()
    if (country or "").upper() != "US" or len(st) != 2:
        return None
    state_name, state_authority_id, family_name = _state_display(st)
    subjects = [subject] if subject else list(CCSS_SUBJECTS)
    by_subject: dict[str, dict[str, str]] = {}
    for s in subjects:
        rel = ccss_relationship(st, s)
        by_subject[s] = {"ccssRelationship": rel.relationship, "evidence": rel.evidence}
    ingested = _ingested_state_pack(catalogue, district_id, subject)

    display = state_name or st
    standards_name = family_name or f"{display}'s state standards"
    if ingested:
        provenance = "state_standards"
        notice = (
            f"AIVO teaches {display}'s own published standards ({standards_name}) here, loaded "
            "under that state's recorded terms of use."
        )
    elif authority_id == "us-ccss":
        relationships = {v["ccssRelationship"] for v in by_subject.values()}
        if relationships == {"adopted"}:
            provenance = "ccss"
            notice = (
                f"{display} uses the Common Core State Standards, and AIVO teaches their "
                "official text."
            )
        else:
            provenance = proxy_provenance(st)
            if relationships & {"never_adopted", "withdrawn"}:
                why = f"{display} sets its own standards ({standards_name})"
            else:
                why = (
                    f"AIVO has not verified whether {display}'s current standards "
                    f"({standards_name}) are the Common Core"
                )
            notice = (
                f"AIVO is teaching the Common Core State Standards here as a stand-in: {why}, "
                f"and AIVO has not loaded {display}'s own standards yet. Topics and their order "
                "may differ from what the child's school teaches."
            )
    else:
        return None
    rel_values = sorted({v["ccssRelationship"] for v in by_subject.values()})
    return {
        "framework": authority_id,
        "provenance": provenance,
        "stateCode": st,
        "stateName": state_name,
        "stateAuthorityId": state_authority_id,
        "stateFrameworkName": family_name,
        "stateStandardsIngested": ingested,
        "ccssRelationship": rel_values[0] if len(rel_values) == 1 else "mixed",
        "bySubject": by_subject,
        "adultNotice": notice,
    }


# ── 2. The terms gate ─────────────────────────────────────────────────

_REGISTRY_RELATIVE = Path("docs/aivo-model-program/evidence/cc-23/source-card-registry.json")

#: Classifications whose recorded decision permits SERVING the text to
#: learners. EVALUATION_ONLY / KT research / holds / rejections do not.
SERVING_CLASSIFICATIONS: frozenset[str] = frozenset({"REFERENCE_OR_RAG_ONLY", "TRAINING_CANDIDATE"})

#: ISO-3166-2 user-assigned code — never a real state. Cards and catalogues
#: under it are synthetic test fixtures and are refused outside tests.
SYNTHETIC_SUBDIVISIONS: frozenset[str] = frozenset({"US-ZZ"})

TERMS_REFUSAL_REASONS: tuple[str, ...] = (
    "registry_unavailable",
    "no_source_card",
    "synthetic_card_refused",
    "card_revoked",
    "terms_pending_review",
    "classification_forbids_serving",
    "licence_not_permitting",
)


class StateTermsRefused(RuntimeError):
    def __init__(self, verdict: TermsVerdict) -> None:
        super().__init__(
            f"state standards refused: source card '{verdict.source_card_id}' — "
            f"{verdict.reason}: {verdict.detail}"
        )
        self.verdict = verdict


@dataclass(frozen=True)
class TermsVerdict:
    source_card_id: str
    cleared: bool
    reason: str | None = None
    detail: str = ""
    classification: str | None = None
    synthetic: bool = False

    def require(self) -> TermsVerdict:
        if not self.cleared:
            raise StateTermsRefused(self)
        return self


def find_registry_path(start: Path | None = None) -> Path | None:
    """Walk ancestors for the repo-relative CC-23 registry (source checkout).
    The service image does not ship it — the gate then refuses everything."""
    here = (start or Path(__file__)).resolve()
    for parent in [here, *here.parents]:
        candidate = parent / _REGISTRY_RELATIVE
        if candidate.is_file():
            return candidate
    return None


def load_source_card_registry(path: Path | None = None) -> dict | None:
    target = path or find_registry_path()
    if target is None or not Path(target).is_file():
        return None
    return json.loads(Path(target).read_text(encoding="utf-8"))


def card_is_synthetic(card: dict) -> bool:
    path = {str(p) for p in card.get("jurisdictionPath") or []}
    return bool(path & SYNTHETIC_SUBDIVISIONS) or str(card.get("title", "")).startswith("SYNTHETIC")


def terms_verdict(
    registry: dict | None, source_card_id: str, *, allow_synthetic: bool = False
) -> TermsVerdict:
    """Whether ``source_card_id``'s terms of use are RECORDED as cleared for
    serving. Fail closed on every path; first failing rule wins."""
    if not registry or not isinstance(registry.get("revisions"), list):
        return TermsVerdict(
            source_card_id,
            False,
            "registry_unavailable",
            "the CC-23 source-card registry is absent",
        )
    rows = [
        r
        for r in registry["revisions"]
        if (r.get("registry") or {}).get("sourceId") == source_card_id
        and (r.get("registry") or {}).get("state") != "superseded"
    ]
    if not rows:
        return TermsVerdict(
            source_card_id, False, "no_source_card", "no source card records this state's terms"
        )
    row = max(rows, key=lambda r: int((r.get("registry") or {}).get("revision") or 0))
    card, reg = row.get("card") or {}, row.get("registry") or {}
    synthetic = card_is_synthetic(card)
    if synthetic and not allow_synthetic:
        return TermsVerdict(
            source_card_id,
            False,
            "synthetic_card_refused",
            "a synthetic fixture card is test-only and never clears a served catalogue",
            synthetic=True,
        )
    state = str(reg.get("state") or "")
    if state == "revoked" or any(
        isinstance(d, dict) and d.get("kind") == "revoke" for d in card.get("decisions") or []
    ):
        return TermsVerdict(
            source_card_id, False, "card_revoked", "the card was revoked", synthetic=synthetic
        )
    if state != "decided":
        suggested = (card.get("automation") or {}).get("suggestedClassification")
        return TermsVerdict(
            source_card_id,
            False,
            "terms_pending_review",
            f"registry state '{state or 'missing'}' (suggested {suggested or 'none'}); no human "
            "rights decision is recorded",
            synthetic=synthetic,
        )
    classification = reg.get("classification")
    if classification not in SERVING_CLASSIFICATIONS:
        return TermsVerdict(
            source_card_id,
            False,
            "classification_forbids_serving",
            f"classification {classification!r} does not permit serving standards text",
            classification=classification,
            synthetic=synthetic,
        )
    licence = card.get("licence") or {}
    if (
        licence.get("identifier") in (None, "", "rights-not-established")
        or licence.get("commercialUse") != "permitted"
        or licence.get("redistribution") != "permitted"
    ):
        return TermsVerdict(
            source_card_id,
            False,
            "licence_not_permitting",
            f"licence {licence.get('identifier')!r}: commercialUse={licence.get('commercialUse')!r}, "
            f"redistribution={licence.get('redistribution')!r} — both must be 'permitted'",
            classification=classification,
            synthetic=synthetic,
        )
    return TermsVerdict(
        source_card_id, True, None, "cleared", classification=classification, synthetic=synthetic
    )


def is_synthetic_state_catalogue(data: dict) -> bool:
    meta = data.get("stateStandards") or {}
    return bool(data.get("synthetic") or meta.get("synthetic"))

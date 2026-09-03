"""Authority outreach packets for blocked high-value sources (CC-23).

A packet is a DRAFT request, generated from the ledger, that asks the
rights holder precisely for what the program needs and nothing less:
commercial model training, adaptation, derived weights, evaluation,
storage, retention, attribution, revocation and jurisdiction — for the
exact editions/versions the discovery missions carded. It records channel
TYPES only (never a person, address or number) and it implies no approval.

Targets are selected by rule, not by hand: the named high-value
authorities (ministries and standards bodies the program depends on) plus
every official-kind authority in the ledger with blocked cards.
"""

from __future__ import annotations

import json
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from aivo_ml.corpus.decision_ledger.dedup import canonical_host, normalize_authority

_EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
#: Telephone numbers only — an international ``+…`` number or a 3-3-4 grouped
#: number. ISO dates / versions (``2026-09-01``, ``1442H-S2``) are never redacted.
_PHONE_RE = re.compile(
    r"(?<![\w-])(?:\+\d[\d\s().-]{7,}\d|\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4})(?![\w-])"
)

#: ``(packet id, display name, host suffixes, authority-name needles)``.
NAMED_TARGETS: tuple[tuple[str, str, tuple[str, ...], tuple[str, ...]], ...] = (
    (
        "sa-moe",
        "Saudi Arabia Ministry of Education",
        ("moe.gov.sa", "ien.edu.sa"),
        ("saudi arabia ministry of education", "وزارة التعليم"),
    ),
    (
        "qa-moehe",
        "Qatar Ministry of Education and Higher Education",
        ("edu.gov.qa",),
        ("qatar ministry of education",),
    ),
    (
        "in-ncert",
        "NCERT (India)",
        ("ncert.nic.in",),
        ("national council of educational research and training",),
    ),
    (
        "in-cbse",
        "CBSE (India)",
        ("cbseacademic.nic.in", "cbse.gov.in"),
        ("central board of secondary education",),
    ),
    (
        "sg-moe",
        "Singapore Ministry of Education",
        ("moe.gov.sg",),
        ("singapore ministry of education",),
    ),
    (
        "ph-deped",
        "Philippines Department of Education (DepEd)",
        ("deped.gov.ph",),
        ("department of education, republic of the philippines", "deped"),
    ),
    ("jp-mext", "MEXT (Japan)", ("mext.go.jp",), ("mext",)),
    ("de-kmk", "KMK and the Länder (Germany)", ("kmk.org",), ("kultusministerkonferenz",)),
    (
        "fr-men-eduscol",
        "Ministère de l'Éducation nationale / Éduscol (France)",
        ("eduscol.education.fr", "education.gouv.fr"),
        ("éduscol", "education nationale", "éducation nationale"),
    ),
    (
        "mx-sep",
        "Secretaría de Educación Pública (Mexico)",
        ("sep.gob.mx",),
        ("secretaría de educación pública",),
    ),
    ("br-mec", "Ministério da Educação (Brazil)", ("mec.gov.br",), ("ministério da educação",)),
    ("ng-nerdc", "NERDC (Nigeria)", ("nerdc.gov.ng",), ("nerdc",)),
    ("ke-kicd", "KICD (Kenya)", ("kicd.ac.ke",), ("kicd",)),
    (
        "za-dbe",
        "Department of Basic Education (South Africa)",
        ("education.gov.za",),
        ("department of basic education",),
    ),
    (
        "us-ccss",
        "Common Core State Standards (NGA Center / CCSSO)",
        ("corestandards.org", "thecorestandards.org"),
        ("common core",),
    ),
    (
        "us-ngss",
        "Next Generation Science Standards (NGSS Lead States)",
        ("nextgenscience.org",),
        ("ngss",),
    ),
)
OFFICIAL_KINDS_ALWAYS: frozenset[str] = frozenset(
    {"national_ministry", "curriculum_agency", "standards_consortium", "examination_board"}
)
STATE_KIND = "state_education_agency"
STATE_MIN_BLOCKED_CARDS = 2
BLOCKED_OPTIONS: frozenset[str] = frozenset({"hold", "rejection"})

GRANT_DIMENSIONS: tuple[tuple[str, str], ...] = (
    (
        "Commercial model training",
        "Explicit written permission to use the exact editions listed below as training data for AIVO's commercially deployed generative and embedding models (instructional / reference use is NOT what is requested and confers nothing).",
    ),
    (
        "Adaptation",
        "Permission to segment, normalise, de-identify, translate for internal alignment (never republished as authoritative) and create derived instructional items from the material.",
    ),
    (
        "Derived weights",
        "Confirmation that model weights derived in part from the material are owned by AIVO, are not themselves subject to attribution / share-alike obligations beyond a model-card attribution, and may be deployed commercially.",
    ),
    (
        "Evaluation",
        "Permission to build private, training-excluded evaluation items from the material and to keep a keyed contamination fingerprint index of it.",
    ),
    (
        "Storage",
        "Permission to hold an immutable, content-addressed raw-zone copy and the verbatim licence snapshot in AIVO's governed object store.",
    ),
    (
        "Retention",
        "Retention period for raw and derived copies (AIVO proposes: the life of any model trained on it plus 7 years, for audit and revocation); deletion obligations on revocation.",
    ),
    (
        "Attribution",
        "Exact attribution wording and where it must appear (dataset card, model card, product notices, API responses); whether attribution may be omitted in model outputs.",
    ),
    (
        "Revocation",
        "Notice channel, notice period, and whether revocation reaches already-trained models or only future manifests (AIVO executes revocation through the tombstone path: DATA_RIGHTS_PLAN §4).",
    ),
    (
        "Jurisdiction",
        "Governing law; whether the grant is worldwide; confirmation of the authority's ownership of the text versus embedded third-party or contractor material AIVO must exclude or license separately.",
    ),
    (
        "Versions",
        "The exact editions / versions and language editions the grant covers (listed below), how new editions are notified, and whether machine-readable bulk copies or an official API are available.",
    ),
    (
        "Automated access",
        "Permission for a low-rate, identified fetcher against the named URLs, or delivery of an official bulk copy; any robots.txt / content-signal exception the authority grants in writing.",
    ),
)


def scrub_contacts(text: str) -> str:
    """No addresses or numbers ever leave a packet."""
    return _PHONE_RE.sub("[phone-redacted]", _EMAIL_RE.sub("[email-redacted]", str(text or "")))


def _slug(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", str(value).lower()).strip("-")[:48] or "authority"


@dataclass
class OutreachTarget:
    packet_id: str
    display_name: str
    jurisdiction: str
    named: bool
    rows: list[Mapping[str, Any]] = field(default_factory=list)
    antecedents: list[str] = field(default_factory=list)
    channel_types: list[str] = field(default_factory=list)

    @property
    def blocked_rows(self) -> list[Mapping[str, Any]]:
        return [
            r
            for r in self.rows
            if (r.get("proposedDecision") or {}).get("option") in BLOCKED_OPTIONS
        ]


def _row_hosts(row: Mapping[str, Any]) -> set[str]:
    return {
        h
        for h in (
            str(row.get("canonicalHost") or ""),
            canonical_host(str(row.get("canonicalAssetUrl") or "")),
        )
        if h
    }


def _matches_named(
    row: Mapping[str, Any], hosts: tuple[str, ...], needles: tuple[str, ...]
) -> bool:
    name = normalize_authority(str((row.get("authority") or {}).get("name", "")))
    for needle in needles:
        if normalize_authority(needle) in name:
            return True
    for h in _row_hosts(row):
        for suffix in hosts:
            if h == suffix or h.endswith("." + suffix):
                return True
    return False


def select_targets(
    rows: Iterable[Mapping[str, Any]],
    antecedents: Mapping[str, list[str]] | None = None,
    channel_types: Mapping[str, str] | None = None,
) -> list[OutreachTarget]:
    """Named targets first (every card of that authority, blocked or not),
    then every official-kind authority with blocked cards (state agencies
    only from ``STATE_MIN_BLOCKED_CARDS`` blocked cards; the single-card US
    state packets already exist in the CC-13 bundle and are indexed as
    antecedents instead of regenerated)."""
    rows = list(rows)
    targets: list[OutreachTarget] = []
    taken: set[str] = set()
    for packet_id, display, hosts, needles in NAMED_TARGETS:
        hit = [r for r in rows if _matches_named(r, hosts, needles)]
        if not hit:
            continue
        jur = str((hit[0].get("jurisdictionPath") or ["?"])[0])
        target = OutreachTarget(packet_id, display, jur, True, hit)
        targets.append(target)
        taken.update(f"{r.get('sourceId')}@{r.get('version')}" for r in hit)
    groups: dict[tuple[str, str], list[Mapping[str, Any]]] = {}
    for r in rows:
        if f"{r.get('sourceId')}@{r.get('version')}" in taken:
            continue
        kind = str((r.get("authority") or {}).get("kind", ""))
        if kind not in OFFICIAL_KINDS_ALWAYS and kind != STATE_KIND:
            continue
        key = (
            str((r.get("jurisdictionPath") or ["?"])[0]),
            normalize_authority(str((r.get("authority") or {}).get("name", ""))),
        )
        groups.setdefault(key, []).append(r)
    for (jur, name), members in sorted(groups.items()):
        blocked = [
            m for m in members if (m.get("proposedDecision") or {}).get("option") in BLOCKED_OPTIONS
        ]
        if not blocked:
            continue
        kinds = {str((m.get("authority") or {}).get("kind", "")) for m in members}
        if kinds <= {STATE_KIND} and len(blocked) < STATE_MIN_BLOCKED_CARDS:
            continue
        display = str((members[0].get("authority") or {}).get("name", name))
        targets.append(OutreachTarget(f"{jur.lower()}-{_slug(name)}", display, jur, False, members))
    for t in targets:
        ids = [f"{r.get('sourceId')}" for r in t.rows]
        if antecedents:
            t.antecedents = sorted({p for sid in ids for p in antecedents.get(sid, [])})
        if channel_types:
            t.channel_types = sorted(
                {scrub_contacts(channel_types[sid]) for sid in ids if channel_types.get(sid)}
            )
    return targets


def render_packet(
    target: OutreachTarget,
    ledger_digest: str,
    base_sha: str,
    generated_at: str,
    conflicts: Iterable[Mapping[str, Any]] = (),
) -> str:
    rows = sorted(target.rows, key=lambda r: (str(r.get("sourceId")), str(r.get("version"))))
    blocked = target.blocked_rows
    lines: list[str] = [
        f"# Authority outreach packet — {scrub_contacts(target.display_name)} (`{target.packet_id}`)",
        "",
        f"**Status:** DRAFT REQUEST — not sent, not approved, no reply recorded. Generated by CC-23 consolidation "
        f"on {generated_at} from source-decision ledger `{ledger_digest}` (base SHA `{base_sha}`). "
        "No approval or grant is implied by this packet; every source below stays HOLD / REJECTED until the "
        "authority answers in writing AND two authorized reviewers sign a decision.",
        "",
        f"**Jurisdiction:** {target.jurisdiction} · **cards in the ledger:** {len(rows)} · **blocked (HOLD / REJECTED proposed):** {len(blocked)}"
        + (" · **named high-value authority**" if target.named else ""),
        "",
        "## Editions / versions covered (exact source cards)",
        "",
        "| sourceId | version | level | language | licence evidence | proposed | blockers |",
        "|---|---|---|---|---|---|---|",
    ]
    for r in rows:
        pd = r.get("proposedDecision") or {}
        rights = (r.get("checks") or {}).get("rights") or {}
        codes = ", ".join(sorted(rights.get("hardBlockers", []) + rights.get("unclearFacts", [])))[
            :160
        ]
        lines.append(
            f"| `{r.get('sourceId')}` | {scrub_contacts(str(r.get('version')))[:60]} | {r.get('level')} | {r.get('language')} | "
            f"{r.get('licenceIdentifier')} (snapshot `{str(r.get('licenceSnapshotSha256') or '')[:12]}…`) | "
            f"{pd.get('cardClassification')} | {codes or '—'} |"
        )
    conflict_rows = [
        c
        for c in conflicts
        if set(c.get("sourceIds") or []) & {str(r.get("sourceId")) for r in rows}
    ]
    if conflict_rows:
        lines += [
            "",
            "## Conflicting licence claims on record (both pieces of evidence kept; the narrower governs until you answer)",
            "",
        ]
        for c in conflict_rows:
            claims = "; ".join(
                f"{cl.get('origin')} → {cl.get('classification')}" for cl in c.get("claims") or []
            )
            lines.append(
                f"- `{c.get('conflictId')}` ({c.get('kind')}): {claims} ⇒ narrower = **{c.get('resolution')}**"
            )
    lines += [
        "",
        "## Requested grant scope (each item must be answered in writing)",
        "",
        "| Dimension | Request |",
        "|---|---|",
    ]
    lines += [f"| {dim} | {text} |" for dim, text in GRANT_DIMENSIONS]
    lines += [
        "",
        "## Intended uses (and what is NOT requested)",
        "",
        "- Reference / RAG grounding of standards codes and statements for learners in this jurisdiction (curriculum sync — governed separately; confers no training right).",
        "- Generative model training and embedding-pair construction ONLY under an explicit grant covering the editions above; no learner-, family-, tenant-, school- or district-specific weights; the deterministic planner remains decision authority.",
        "- Private, training-excluded evaluation items; a keyed contamination fingerprint index.",
        "",
        "## What AIVO commits to",
        "",
        "- Immutable licence snapshot and retrieval digests recorded BEFORE any use (CC-11 training-source cards); a changed instrument is a new evidence revision that re-opens two-person review.",
        "- Bounded, identified, low-rate acquisition of exactly the URLs a signed plan names; nothing is crawled.",
        "- Attribution as specified; revocation executed through the tombstone path (DATA_RIGHTS_PLAN §4) with propagation to manifests, campaigns and released datasets.",
        "- Language editions kept distinct; machine translation never presented as authoritative.",
        "",
        "## Contact channel (TYPE only — no addresses or numbers are recorded in evidence)",
        "",
    ]
    lines += [f"- {c}" for c in target.channel_types] or [
        "- Authority's official permissions / legal-affairs channel (to be confirmed by the legal reviewer)"
    ]
    if target.antecedents:
        lines += [
            "",
            "## Antecedent discovery packets (superseded by this consolidated packet)",
            "",
        ]
        lines += [f"- `{p}`" for p in target.antecedents]
    return scrub_contacts("\n".join(lines)) + "\n"


def write_packets(
    out_dir: Path,
    targets: Iterable[OutreachTarget],
    ledger_digest: str,
    base_sha: str,
    generated_at: str,
    conflicts: Iterable[Mapping[str, Any]] = (),
    not_regenerated: Mapping[str, list[str]] | None = None,
) -> dict[str, Any]:
    out_dir.mkdir(parents=True, exist_ok=True)
    conflicts = list(conflicts)
    index: dict[str, Any] = {
        "kind": "authority-outreach-index",
        "generatedAtUtc": generated_at,
        "sourceDecisionLedgerDigest": ledger_digest,
        "status": "DRAFT — no packet has been sent; no reply or grant exists",
        "packets": [],
        "notRegenerated": dict(not_regenerated or {}),
    }
    for t in sorted(targets, key=lambda x: (not x.named, x.packet_id)):
        text = render_packet(t, ledger_digest, base_sha, generated_at, conflicts)
        path = out_dir / f"{t.packet_id}.md"
        path.write_text(text, encoding="utf-8")
        index["packets"].append(
            {
                "packetId": t.packet_id,
                "file": path.name,
                "authority": scrub_contacts(t.display_name),
                "jurisdiction": t.jurisdiction,
                "named": t.named,
                "cards": [f"{r.get('sourceId')}@{r.get('version')}" for r in t.rows],
                "blockedCards": len(t.blocked_rows),
                "antecedents": list(t.antecedents),
            }
        )
    (out_dir / "index.json").write_text(
        json.dumps(index, indent=2, sort_keys=True, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    return index

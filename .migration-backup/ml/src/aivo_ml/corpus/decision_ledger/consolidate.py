"""Consolidation — every discovery card, through the CC-11 validator, into
one source decision ledger and one NOT_APPROVED plan draft (CC-23).

Pipeline (pure functions over files; nothing fetched, nothing decided):

  1. load every ``*.json`` card under the discovery bundles (CC-13 … CC-22)
     and import it through :class:`SourceCardLedger.import_card` — the same
     schema artifact + cross-field rules + idempotent (sourceId, version,
     evidenceDigest) registry the console and the DB use; an invalid card is
     recorded as ``rejected`` with its issues, never dropped silently;
  2. duplicate groups, shared-asset groups and the retry index (dedup.py):
     every accepted card is checked against every source this run — or the
     previous ledger (``--previous-ledger``) — holds or rejects; a match by
     bytes / asset location / authority + edition / authority + title is a
     ``retry-of-held-source`` conflict on the row (``retryOf``) and the held
     twin's classification caps the proposal — never a silent fresh start;
  3. the ten automated checks per card — rights, privacy, third-party,
     trademark, quality, language, coverage, duplication, contamination
     (CC-22 evaluation registry: identity screen now, content screen
     BLOCKED_REAL_ENV until bytes and a keyed index exist), maintenance;
  4. conflicting licence claims with both pieces of evidence; the narrower
     permission governs the PROPOSED decision (conflict_resolution.py);
  5. reviewer routing by risk (routing.py);
  6. the seven explicit decision options → one PROPOSED option per
     (source, version), ``decisionStatus: PENDING_HUMAN_REVIEW``,
     ``effectivePermittedUses: []``;
  7. the bounded first wave, budgets with their basis, the CC-24 plan draft,
     its entry-gate evaluation against the live registry, empty signature
     slots, coverage rows and outreach packets.

The output is evidence for humans and input for the CC-24 downloader — which
refuses it exactly as emitted (no approvals, no signature, no pinned digest,
no decided card).
"""

from __future__ import annotations

import csv
import hashlib
import json
import re
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.plan_verification import PlanEntry, entry_card_blockers
from aivo_ml.acquisition.receipts import find_credential_material, payload_digest
from aivo_ml.corpus.decision_ledger import conflict_resolution as cr
from aivo_ml.corpus.decision_ledger.dedup import (
    CAPPING_SOFT_FINGERPRINT_KINDS,
    HELD_CLASSIFICATIONS,
    DuplicateGroup,
    RetryIndex,
    SharedAssetGroup,
    canonical_host,
    canonical_url,
    group_duplicates,
    group_shared_assets,
    hierarchy_relatives,
    parent_map,
    retry_identity,
)
from aivo_ml.corpus.decision_ledger.outreach import select_targets, write_packets
from aivo_ml.corpus.decision_ledger.plan_builder import (
    COVERAGE_COLUMNS,
    DECISION_OPTIONS,
    PLAN_STATUS_NOT_APPROVED,
    Candidate,
    Deferral,
    build_entry,
    build_plan_draft,
    coverage_digest,
    coverage_row,
    coverage_summary_rows,
    domains_from_text,
    draft_structural_issues,
    grade_bands_from_text,
    option_for_classification,
    plan_envelope,
    select_first_wave,
)
from aivo_ml.corpus.decision_ledger.routing import RoutingDecision, route, union_required_roles
from aivo_ml.corpus.decision_ledger.signatures import empty_slot
from aivo_ml.corpus.source_cards import (
    HARD_BLOCKER_ISSUE_CODES,
    RIGHTS_REVIEWER_ROLES,
    TRAINING_GRANT_REQUIRED_APPROVALS,
    UNCLEAR_ISSUE_CODES,
    SourceCardLedger,
    card_digest,
    card_issues,
    decision_blockers,
    effective_rights,
    evidence_digest,
    load_card_schema,
    load_cards_from_path,
    raw_zone_download_blockers,
    suggest_classification,
)
from aivo_ml.evals.registry import (
    EvaluationRegistry,
    evaluation_only_source_blockers,
    registered_fingerprint_indexes,
)

LEDGER_VERSION = "1.0.0"
CONSOLIDATOR_ID = "cc-23-consolidate-source-decisions/1.0.0"
DEFAULT_IMPORTER = "cli:consolidate_source_decisions"
DECISION_STATUS_PENDING = "PENDING_HUMAN_REVIEW"
DECISION_STATUS_DECIDED = "DECIDED"
CHECK_NAMES: tuple[str, ...] = (
    "rights",
    "privacy",
    "thirdParty",
    "trademark",
    "quality",
    "language",
    "coverage",
    "duplication",
    "contamination",
    "maintenance",
)
CHECK_STATUSES: tuple[str, ...] = ("PASS", "FAIL", "HOLD", "BLOCKED_REAL_ENV", "NOT_APPLICABLE")
#: Facts that hold for EVERY row (stated once, not 588 times).
CHECK_NOTES: dict[str, str] = {
    "rights": "PASS means the EVIDENCE carries no blocker; it is never a decision",
    "quality.contentQuality": "BLOCKED_REAL_ENV: no corpus bytes acquired in this environment; CC-25 normalization quality reports run after a signed acquisition",
    "coverage.neurodiversitySafePedagogy": "HOLD: curriculum + special-education reviewer placement required before any pedagogy use",
    "contamination.contentScreen": "BLOCKED_REAL_ENV: no corpus bytes acquired and no keyed fingerprint index registered; the CC-22 firewall runs at release time on acquired bytes",
    "maintenance.revocationPath": "DATA_RIGHTS_PLAN §4 tombstones via SourceCardLedger.decide(kind='revoke') — edition-exact",
}


def _blocker_kind(blocker: str) -> str:
    """``raw-zone:self:no-policy-decision:awaiting_review`` → ``raw-zone:self``;
    ``no-effective-classification:<id>@<ver>`` → ``no-effective-classification``."""
    parts = blocker.split(":")
    if parts[0] in ("raw-zone", "training-gate") and len(parts) > 1:
        return f"{parts[0]}:{parts[1]}"
    return parts[0]


#: Primary language subtags of the CC-22 holdout SPEC (evidence/cc-22/holdout-spec.json).
PRIORITY_LANGUAGES: tuple[str, ...] = ("en", "es", "fr", "de", "pt", "hi", "ar", "ja", "ko")
#: Evidence object stores that hold bytes an operator can re-verify.
DURABLE_EVIDENCE_SCHEMES: tuple[str, ...] = ("s3", "gs", "repo-evidence")
STALE_EVIDENCE_DAYS = 90
DISCOVERY_MISSIONS: tuple[str, ...] = tuple(f"cc-{n}" for n in range(13, 23))
_MISSION_RE = re.compile(r"(?i)\bcc-(\d{2})\b")
_SOURCE_ID_RE = re.compile(r"`([a-z0-9][a-z0-9._:-]{2,63})`")
_ID_SPLIT_RE = re.compile(r"[;,\s]+")
_ID_COLUMNS: tuple[str, ...] = (
    "source_card_id",
    "source_card_ids",
    "source_id",
    "sourceId",
    "card_ref",
)
_GRADE_COLUMNS: tuple[str, ...] = (
    "grades",
    "grades_stages",
    "grades_or_stages",
    "school_levels",
    "grade_fit_k12",
    "stage_or_phase",
)
_SUBJECT_COLUMNS: tuple[str, ...] = (
    "aivo_domains",
    "subjects",
    "subject",
    "subject_family",
    "subject_areas_or_campos",
    "domain",
)
_CHANNEL_FIELDS: tuple[str, ...] = ("authorityContactChannelType", "contactChannelType")
_BAND_ORDER: tuple[str, ...] = ("K-2", "3-5", "6-8", "9-12")


def _now_iso() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _parse(value: str) -> datetime | None:
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None


def _sha256_file(path: Path) -> str:
    return "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest()


def infer_mission(path: Path, card: Mapping[str, Any]) -> str:
    """The discovery mission a card file belongs to: the DEEPEST ``cc-NN``
    segment of its resolved path (``…/evidence/cc-13/source-cards/x.json``),
    else the card's ``automation.discoveredBy``."""
    for part in reversed(path.resolve().parts):
        m = _MISSION_RE.search(part)
        if m:
            return f"cc-{m.group(1)}"
    disc = str((card.get("automation") or {}).get("discoveredBy") or "")
    m = _MISSION_RE.search(disc)
    return f"cc-{m.group(1)}" if m else "unknown"


@dataclass(frozen=True)
class CardRecord:
    card: dict[str, Any]
    path: Path
    mission: str

    @property
    def member(self) -> str:
        return f"{self.card.get('sourceId')}@{self.card.get('version')}"


def load_cards(
    roots: Iterable[str | Path],
) -> tuple[list[CardRecord], list[dict[str, Any]], list[tuple[Path, int]]]:
    """Every parseable card under ``roots`` (sorted), every unparseable file,
    and ``(root, number of card files seen under it)`` per root."""
    records: list[CardRecord] = []
    broken: list[dict[str, Any]] = []
    counts: list[tuple[Path, int]] = []
    for root in roots:
        seen = 0
        for path, card in load_cards_from_path(root):
            seen += 1
            if not isinstance(card, dict):
                broken.append({"file": str(path), "issue": "json:not-an-object"})
                continue
            if "__unparseable__" in card:
                broken.append({"file": str(path), "issue": f"json:{card['__unparseable__']}"})
                continue
            records.append(CardRecord(card, path, infer_mission(path, card)))
        counts.append((Path(root), seen))
    records.sort(
        key=lambda r: (str(r.card.get("sourceId")), str(r.card.get("version")), str(r.path))
    )
    return records, broken, counts


# ── Discovery context (matrix, recommendations, coverage hints, estimates) ──


@dataclass
class DiscoveryContext:
    matrix: list[cr.MatrixRow] = field(default_factory=list)
    recommendations: dict[str, cr.MissionRecommendation] = field(default_factory=dict)
    coverage: dict[str, dict[str, Any]] = field(default_factory=dict)
    estimates: dict[str, dict[str, Any]] = field(default_factory=dict)
    antecedent_packets: dict[str, list[str]] = field(default_factory=dict)
    channel_types: dict[str, str] = field(default_factory=dict)
    inputs: list[dict[str, str]] = field(default_factory=list)

    @classmethod
    def load(
        cls,
        discovery_root: str | Path | None,
        matrix_path: str | Path | None,
        missions: Iterable[str] = DISCOVERY_MISSIONS,
        repo_root: str | Path | None = None,
    ) -> DiscoveryContext:
        ctx = cls()
        repo = Path(repo_root) if repo_root else None

        def rel(p: Path) -> str:
            if repo is not None:
                try:
                    return p.resolve().relative_to(repo.resolve()).as_posix()
                except ValueError:
                    return p.as_posix()
            return p.as_posix()

        if matrix_path and Path(matrix_path).exists():
            ctx.matrix = cr.load_matrix(matrix_path)
            ctx.inputs.append(
                {"path": rel(Path(matrix_path)), "sha256": _sha256_file(Path(matrix_path))}
            )
        if not discovery_root:
            return ctx
        root = Path(discovery_root)
        for mission in missions:
            mdir = root / mission
            if not mdir.is_dir():
                continue
            blockers = mdir / "rights-blockers.json"
            if blockers.exists():
                doc = json.loads(blockers.read_text(encoding="utf-8"))
                ctx.inputs.append({"path": rel(blockers), "sha256": _sha256_file(blockers)})
                ctx.recommendations.update(
                    cr.load_mission_recommendations(doc, mission, rel(blockers))
                )
                table = doc.get("blockers") or doc.get("sources") or {}
                if isinstance(table, Mapping):
                    for sid, rec in table.items():
                        if isinstance(rec, Mapping):
                            for fld in _CHANNEL_FIELDS:
                                if rec.get(fld):
                                    ctx.channel_types[str(sid)] = str(rec[fld])
                                    break
            for csv_path in sorted(mdir.glob("*coverage*.csv")):
                ctx.inputs.append({"path": rel(csv_path), "sha256": _sha256_file(csv_path)})
                ctx._absorb_coverage_csv(csv_path, mission, rel(csv_path))
            plan = mdir / "recommended-acquisition-plan.json"
            if plan.exists():
                ctx.inputs.append({"path": rel(plan), "sha256": _sha256_file(plan)})
                ctx._absorb_plan(json.loads(plan.read_text(encoding="utf-8")), mission, rel(plan))
            packets = mdir / "authority-outreach"
            if packets.is_dir():
                for packet in sorted(packets.glob("*.md")):
                    for sid in set(_SOURCE_ID_RE.findall(packet.read_text(encoding="utf-8"))):
                        ctx.antecedent_packets.setdefault(sid, []).append(rel(packet))
        return ctx

    def _absorb_coverage_csv(self, path: Path, mission: str, label: str) -> None:
        with path.open(encoding="utf-8", newline="") as fh:
            reader = csv.DictReader(fh)
            fields = reader.fieldnames or []
            id_col = next((c for c in _ID_COLUMNS if c in fields), None)
            grade_col = next((c for c in _GRADE_COLUMNS if c in fields), None)
            subject_col = next((c for c in _SUBJECT_COLUMNS if c in fields), None)
            if id_col is None:
                return
            for row in reader:
                ids = [
                    t
                    for t in _ID_SPLIT_RE.split(str(row.get(id_col) or ""))
                    if re.match(r"^[a-z0-9][a-z0-9._:-]{2,63}$", t)
                ]
                bands = grade_bands_from_text(str(row.get(grade_col) or "")) if grade_col else []
                domains = domains_from_text(str(row.get(subject_col) or "")) if subject_col else []
                for sid in ids:
                    hint = self.coverage.setdefault(
                        sid, {"gradeBands": [], "domains": [], "basis": ""}
                    )
                    hint["gradeBands"] = sorted(
                        set(hint["gradeBands"]) | set(bands), key=_BAND_ORDER.index
                    )
                    hint["domains"] = sorted(set(hint["domains"]) | set(domains))
                    hint["basis"] = (
                        f"{mission} coverage CSV ({label}) columns {grade_col}/{subject_col}"
                    )

    def _absorb_plan(self, doc: Mapping[str, Any], mission: str, label: str) -> None:
        waves = list(doc.get("waves") or [])
        for key in ("firstWave", "waveZeroAivoOwned", "firstWaveExternal", "wave0"):
            if isinstance(doc.get(key), Mapping):
                waves.append(doc[key])
        for key in ("laterWaves", "conditionalWaves"):
            waves.extend(w for w in (doc.get(key) or []) if isinstance(w, Mapping))
        for wave in waves:
            ids = [str(x) for x in (wave.get("cards") or wave.get("sourceIds") or [])]
            est = wave.get("estimatedBytes", wave.get("sizeEstimateBytes"))
            basis = (
                wave.get("estimateLabel")
                or wave.get("estimateBasis")
                or wave.get("totalBasis")
                or ""
            )
            band_text = (
                wave.get("gradeBandBalance")
                if isinstance(wave.get("gradeBandBalance"), Mapping)
                else {}
            )
            # Domains are NEVER inferred from a wave's name / kind / purpose: a
            # wave called "literature and science" would tag every novel in it
            # as science. Only per-card evidence (a coverage CSV row naming the
            # card, or a gradeBandBalance entry naming the item) places a card;
            # everything else stays UNASSIGNED for the curriculum reviewer.
            for sid in ids:
                self.estimates.setdefault(
                    sid,
                    {
                        "mission": mission,
                        "wave": wave.get("name") or wave.get("wave") or wave.get("scope") or "",
                        "priority": wave.get("priority"),
                        "estimatedBytes": est,
                        "basis": str(basis)[:400],
                        "rateLimit": str(wave.get("rateLimit") or wave.get("rateLimits") or "")[
                            :300
                        ],
                        "stopConditions": wave.get("stopConditions"),
                        "path": label,
                    },
                )
                tail = sid.rsplit("-", 1)[-1]
                if tail.isdigit() and band_text:
                    bands: list[str] = []
                    for band_key, text in band_text.items():
                        if f"({tail})" in str(text) or f"({tail} " in str(text):
                            bands.extend(grade_bands_from_text(str(band_key)))
                    if bands:
                        hint = self.coverage.setdefault(
                            sid, {"gradeBands": [], "domains": [], "basis": ""}
                        )
                        hint["gradeBands"] = sorted(
                            set(hint["gradeBands"]) | set(bands), key=_BAND_ORDER.index
                        )
                        hint["basis"] = (
                            hint["basis"] + "; " if hint["basis"] else ""
                        ) + f"{mission} recommended-acquisition-plan gradeBandBalance ({label})"


# ── Checks ────────────────────────────────────────────────────────────


def _check(status: str, issues: Iterable[str] = (), **facts: Any) -> dict[str, Any]:
    if status not in CHECK_STATUSES:
        raise ValueError(f"unknown check status {status!r}")
    return {"status": status, "issues": list(dict.fromkeys(issues)), **facts}


def rights_check(
    card: dict[str, Any], ancestors: list[dict[str, Any]], registry: SourceCardLedger, now: str
) -> dict[str, Any]:
    codes = card_issues(card, now)
    hard = [c for c in codes if c in HARD_BLOCKER_ISSUE_CODES]
    unclear = [c for c in codes if c in UNCLEAR_ISSUE_CODES]
    obligations = [c for c in codes if c not in hard and c not in unclear]
    eff = effective_rights(card, ancestors, now)
    suggestion = suggest_classification(card, now)
    grant = decision_blockers(
        card,
        "TRAINING_CANDIDATE",
        "hypothetical-rights-reviewer",
        RIGHTS_REVIEWER_ROLES[0],
        card_digest(card),
        now,
        ancestors=ancestors,
    )
    raw_zone = raw_zone_download_blockers(card, now, ancestors, schema=registry.schema)
    status = (
        "FAIL"
        if suggestion == "REJECTED"
        else "HOLD"
        if suggestion == "HOLD_RIGHTS_UNCLEAR"
        else "PASS"
    )
    return _check(
        status,
        [*hard, *unclear],
        suggestedClassification=suggestion,
        hardBlockers=hard,
        unclearFacts=unclear,
        obligations=obligations,
        effective={
            k: eff[k]
            for k in (
                "commercialUse",
                "modelTraining",
                "redistribution",
                "attribution",
                "shareAlike",
                "noDerivatives",
                "trademarkRestrictions",
                "robotsOrApiTerms",
            )
        },
        grantBlockersToday=grant,
        rawZoneBlockersToday=raw_zone,
    )


def privacy_check(card: dict[str, Any], eff: Mapping[str, Any]) -> dict[str, Any]:
    priv = card.get("privacy") or {}
    child, personal = str(eff.get("childData")), str(eff.get("personalData"))
    issues: list[str] = []
    if personal == "present":
        issues.append("privacy.personal_data_present")
    elif personal == "possible":
        issues.append("privacy.personal_data_possible")
    if child != "none":
        issues.append(f"privacy.child_data_{child}")
    status = "FAIL" if personal == "present" else "HOLD" if issues else "PASS"
    return _check(
        status,
        issues,
        own={"childData": priv.get("childData"), "personalData": priv.get("personalData")},
        effective={"childData": child, "personalData": personal},
        note=str(priv.get("note") or "")[:300],
        generativeTrainingAllowedIfDecided=(child == "none" and personal == "none"),
        ktPolicyResearchNeedsPrivacyReviewer=(child != "none" or personal != "none"),
    )


def third_party_check(card: dict[str, Any], eff: Mapping[str, Any]) -> dict[str, Any]:
    entries = list(card.get("thirdPartyExclusions") or [])
    unresolved = [e for e in entries if e.get("status") == "unresolved"]
    chain_unresolved = list(eff.get("unresolvedThirdParty") or [])
    issues = ["third_party.unresolved"] if unresolved or chain_unresolved else []
    return _check(
        "HOLD" if issues else "PASS",
        issues,
        declared=len(entries),
        excluded=len(entries) - len(unresolved),
        unresolved=len(unresolved),
        unresolvedInChain=chain_unresolved,
        scopes=[str(e.get("scope") or "")[:80] for e in entries][:10],
    )


def trademark_check(card: dict[str, Any], eff: Mapping[str, Any]) -> dict[str, Any]:
    own = str((card.get("licence") or {}).get("trademarkRestrictions"))
    effective = str(eff.get("trademarkRestrictions"))
    issues = (
        ["licence.trademark_restricted"]
        if effective == "applies"
        else ["licence.trademark_unclear"]
        if effective == "unclear"
        else []
    )
    return _check(
        "HOLD" if issues else "PASS",
        issues,
        own=own,
        effective=effective,
        strippingRequired=(effective == "applies"),
    )


def quality_check(card: dict[str, Any], descendants: int) -> dict[str, Any]:
    ev = card.get("retrievalEvidence") or {}
    lic = card.get("licence") or {}
    issues: list[str] = []
    status_code = ev.get("httpStatus")
    if not isinstance(status_code, int) or not 200 <= status_code < 300:
        issues.append(f"quality.retrieval_http_{status_code}")
    if int(ev.get("contentLength") or 0) <= 0:
        issues.append("quality.content_length_unmeasured")
    if not ev.get("mediaType"):
        issues.append("quality.media_type_missing")
    ref_scheme = str((ev.get("evidenceObjectRef") or {}).get("uri", "")).split(":", 1)[0]
    lic_scheme = str(
        ((lic.get("snapshot") or {}).get("evidenceObjectRef") or {}).get("uri", "")
    ).split(":", 1)[0]
    durable = ref_scheme in DURABLE_EVIDENCE_SCHEMES and lic_scheme in DURABLE_EVIDENCE_SCHEMES
    if not durable:
        issues.append("quality.evidence_object_not_in_durable_store")
    level = str(card.get("level"))
    if level in ("document", "page_or_item", "embedded_asset") and not card.get("assetUrl"):
        issues.append("quality.asset_url_missing_for_item_level")
    version = str(card.get("version") or "")
    if not re.search(r"\d", version):
        issues.append("quality.version_not_pinned_to_edition_or_date")
    asset_pinned = bool(card.get("assetUrl")) and canonical_url(
        str(card.get("assetUrl"))
    ) == canonical_url(str(ev.get("finalUrl") or ""))
    return _check(
        "HOLD" if issues else "PASS",
        issues,
        httpStatus=status_code,
        contentLength=ev.get("contentLength"),
        mediaType=ev.get("mediaType"),
        evidenceStore="PASS" if durable else "BLOCKED_REAL_ENV",
        evidenceStoreSchemes=f"{ref_scheme}/{lic_scheme}",
        assetBytesFingerprinted=asset_pinned,
        descendants=descendants,
    )


def language_check(card: dict[str, Any]) -> dict[str, Any]:
    tag = str(card.get("language") or "")
    primary = tag.split("-", 1)[0].lower()
    extra = [str(x) for x in card.get("additionalLanguages") or []]
    issues: list[str] = []
    if primary == "mul":
        issues.append("language.multilingual_needs_per_language_cards")
    if not primary or not re.match(r"^[a-z]{2,3}$", primary):
        issues.append("language.tag_invalid")
    return _check(
        "HOLD" if issues else "PASS",
        issues,
        tag=tag,
        primary=primary,
        additional=extra,
        priorityLanguage=primary in PRIORITY_LANGUAGES,
        originalLanguageAuthoritative=True,
    )


def coverage_check(sid: str, ctx: DiscoveryContext) -> dict[str, Any]:
    hint = ctx.coverage.get(sid) or {}
    bands = list(hint.get("gradeBands") or [])
    domains = list(hint.get("domains") or [])
    issues: list[str] = []
    if not bands:
        issues.append("coverage.grade_band_unassigned")
    if not domains:
        issues.append("coverage.domain_unassigned")
    return _check(
        "HOLD" if issues else "PASS",
        issues,
        gradeBands=bands,
        domains=domains,
        basis=hint.get("basis")
        or "no grade/subject evidence in the discovery bundle — curriculum reviewer places it",
    )


def duplication_check(
    record: CardRecord, dup_groups: Mapping[str, Any], asset_groups: Mapping[str, Any]
) -> dict[str, Any]:
    member = record.member
    group = dup_groups.get(member)
    asset = asset_groups.get(member)
    issues: list[str] = []
    if group and group["canonical"] != member:
        issues.append(f"duplication.duplicate_of:{group['canonical']}")
    if asset and asset["members"][0] != member:
        issues.append(f"duplication.shared_asset_fetched_once_by:{asset['members'][0]}")
    return _check(
        "HOLD" if issues else "PASS",
        issues,
        duplicateGroupId=(group or {}).get("groupId"),
        sharedAssetGroupId=(asset or {}).get("groupId"),
    )


def contamination_check(
    card: dict[str, Any],
    eval_registry: EvaluationRegistry,
    family_rules: Mapping[str, Any],
    registered_indexes: list[dict[str, Any]],
) -> dict[str, Any]:
    sid = str(card.get("sourceId"))
    identity_hits = list(evaluation_only_source_blockers(sid, "TRAINING_CANDIDATE", eval_registry))
    identifiers = [
        sid,
        str(card.get("version") or ""),
        canonical_url(str(card.get("sourceUrl") or "")),
        canonical_url(str(card.get("assetUrl") or "")),
    ]
    family_hits: list[str] = []
    for family, rule in sorted(family_rules.items()):
        for ident in identifiers:
            if ident and rule.matches(ident):
                family_hits.append(f"evaluation-source-family-overlap:{ident}:{family}")
    hit = bool(identity_hits or family_hits)
    return _check(
        "FAIL" if hit else "PASS",
        [*identity_hits, *family_hits],
        identityScreen="FAIL" if hit else "PASS",
        forcedClassificationIfHit="EVALUATION_ONLY" if hit else None,
        contentScreen="BLOCKED_REAL_ENV",
        contentScreenReason=f"BLOCKED_REAL_ENV: no bytes; registeredIndexes={len(registered_indexes)}",
    )


def maintenance_check(
    card: dict[str, Any], now: str, rec: cr.MissionRecommendation | None
) -> dict[str, Any]:
    ev = card.get("retrievalEvidence") or {}
    lic = card.get("licence") or {}
    now_dt = _parse(now)
    retrieved = _parse(str(ev.get("retrievedAtUtc") or ""))
    issues: list[str] = []
    age_days: int | None = None
    reverify_by: str | None = None
    if retrieved is not None and now_dt is not None:
        age_days = (now_dt - retrieved).days
        reverify_by = (retrieved + timedelta(days=STALE_EVIDENCE_DAYS)).strftime(
            "%Y-%m-%dT%H:%M:%SZ"
        )
        if age_days > STALE_EVIDENCE_DAYS:
            issues.append("maintenance.evidence_stale_reverify")
    else:
        issues.append("maintenance.retrieved_at_unparseable")
    until = lic.get("termsEffectiveUntil")
    if until and str(until) < now[:10]:
        issues.append("terms.expired")
    review_exp = (card.get("review") or {}).get("expiresAtUtc")
    review_exp_dt = _parse(str(review_exp)) if review_exp else None
    if review_exp_dt is not None and now_dt is not None and review_exp_dt < now_dt:
        issues.append("maintenance.review_expired")
    if not lic.get("termsEffectiveFrom"):
        issues.append("terms.no_effective_from")
    return _check(
        "HOLD" if issues else "PASS",
        issues,
        retrievedAtUtc=ev.get("retrievedAtUtc"),
        evidenceAgeDays=age_days,
        reverifyBy=reverify_by,
        termsEffectiveFrom=lic.get("termsEffectiveFrom"),
        termsEffectiveUntil=until,
        reviewExpiresAtUtc=review_exp,
        updateCadence=(rec.text[:200] if rec and "cadence" in rec.text.lower() else None),
    )


# ── Consolidation ─────────────────────────────────────────────────────


@dataclass
class ConsolidationResult:
    now: str
    registry: SourceCardLedger
    ledger: dict[str, Any]
    ledger_digest: str
    plan: dict[str, Any] | None
    envelope: dict[str, Any] | None
    coverage_rows: list[dict[str, Any]]
    slots: list[dict[str, Any]]
    outreach_targets: list[Any]
    conflicts: list[dict[str, Any]]
    required_roles: tuple[str, ...]
    deferred: list[Deferral]
    summary: dict[str, Any]


def ledger_digest(doc: Mapping[str, Any]) -> str:
    return payload_digest(dict(doc))


def _proposed_decision(
    suggestion: str,
    rec: cr.MissionRecommendation | None,
    conflicts: list[cr.Conflict],
    contamination_hit: bool,
) -> tuple[str, list[dict[str, Any]]]:
    """The PROPOSED classification: narrowest of every claim on record."""
    narrowed: list[dict[str, Any]] = []
    current = suggestion
    if rec is not None and rec.recommended is not None:
        candidate = cr.narrower(current, rec.recommended)
        if candidate != current:
            narrowed.append(
                {
                    "from": current,
                    "to": candidate,
                    "by": f"mission:{rec.mission}",
                    "text": rec.text[:200],
                }
            )
            current = str(candidate)
    for conflict in conflicts:
        if conflict.resolution is None:
            continue
        candidate = cr.narrower(current, conflict.resolution)
        if candidate != current:
            narrowed.append(
                {
                    "from": current,
                    "to": candidate,
                    "by": f"conflict:{conflict.conflict_id}",
                    "kind": conflict.kind,
                }
            )
            current = str(candidate)
    if contamination_hit:
        candidate = cr.narrower(current, "EVALUATION_ONLY")
        if candidate != current:
            narrowed.append(
                {
                    "from": current,
                    "to": candidate,
                    "by": "contamination:evaluation-registry-identity-screen",
                }
            )
            current = str(candidate)
    return current, narrowed


def _retry_links(
    card: Mapping[str, Any],
    current_cls: str,
    relatives: Iterable[str],
    run_index: RetryIndex,
    previous_index: RetryIndex | None,
) -> list[dict[str, Any]]:
    """The held sources ``card`` would be a retry of, as recorded on its row.

    A link CAPS the proposal when it rests on a hard fingerprint (same bytes,
    same asset location, same source id at another URL) or on
    ``authority + title`` / ``source host + title`` — the same work,
    re-fetched; such a link is recorded only when the twin's classification
    is narrower than the card's current proposal (a held card linked to
    another held card protects nothing). An ``authority + edition`` match
    alone is too weak to cap (distinct works of one authority share a
    snapshot date): it is recorded — and keeps the card out of the first
    wave — only while the card is a fetchable candidate, and a reviewer
    confirms whether it is the same work.
    """
    links: list[dict[str, Any]] = []
    by_key: dict[tuple[str, str], dict[str, Any]] = {}
    current_rank = cr.CLASSIFICATION_NARROWNESS.index(current_cls)
    for origin, index in (("this-run", run_index), ("previous-ledger", previous_index)):
        if index is None:
            continue
        for m in index.matches(card, exclude=relatives):
            capping_kind = m.strength == "hard" or m.kind in CAPPING_SOFT_FINGERPRINT_KINDS
            holder_rank = (
                cr.CLASSIFICATION_NARROWNESS.index(m.classification)
                if m.classification in cr.CLASSIFICATION_NARROWNESS
                else -1
            )
            if capping_kind:
                if holder_rank >= current_rank:
                    continue
            elif current_cls in HELD_CLASSIFICATIONS:
                continue
            link_key = (m.holder, origin)
            link = by_key.get(link_key)
            if link is None:
                link = {
                    "holder": m.holder,
                    "classification": m.classification,
                    "fingerprintKinds": [],
                    "strength": m.strength,
                    "caps": False,
                    "origin": origin,
                }
                by_key[link_key] = link
                links.append(link)
            if m.kind not in link["fingerprintKinds"]:
                link["fingerprintKinds"].append(m.kind)
            if m.strength == "hard":
                link["strength"] = "hard"
            if capping_kind:
                link["caps"] = True
    return links


def consolidate(
    card_roots: Iterable[str | Path],
    *,
    now: str | None = None,
    context: DiscoveryContext | None = None,
    eval_registry: EvaluationRegistry | None = None,
    base_sha: str = "",
    imported_by: str = DEFAULT_IMPORTER,
    consolidator: str = CONSOLIDATOR_ID,
    plan_id: str | None = None,
    validity_days: int = 90,
    require_pinned: bool = True,
    repo_root: str | Path | None = None,
    previous_ledger: Mapping[str, Any] | None = None,
    previous_ledger_ref: Mapping[str, str] | None = None,
) -> ConsolidationResult:
    """Consolidate every card under ``card_roots``. ``previous_ledger`` (the
    last committed ``source-decision-ledger.json``) seeds the retry index
    with every source it held or rejected, so a source held THEN cannot come
    back as a fresh candidate NOW under another id / URL / re-fetched bytes."""
    now_iso = now or _now_iso()
    ctx = context or DiscoveryContext()
    schema = load_card_schema()
    registry = SourceCardLedger(schema=schema)
    evals = eval_registry if eval_registry is not None else EvaluationRegistry.load()
    family_rules = evals.family_rules()
    registered_indexes = registered_fingerprint_indexes(evals)
    repo = Path(repo_root) if repo_root else None

    def rel(p: Path) -> str:
        if repo is not None:
            try:
                return p.resolve().relative_to(repo.resolve()).as_posix()
            except ValueError:
                return p.as_posix()
        return p.as_posix()

    records, broken, root_counts = load_cards(card_roots)
    imports: list[dict[str, Any]] = []
    accepted: list[CardRecord] = []
    rejected: list[dict[str, Any]] = [
        {"file": b["file"], "outcome": "rejected", "issues": [b["issue"]]} for b in broken
    ]
    for r in records:
        outcome = registry.import_card(r.card, imported_by, now_iso)
        row = {
            "file": rel(r.path),
            "mission": r.mission,
            **{k: v for k, v in outcome.to_dict().items() if v not in (None, [])},
        }
        imports.append(row)
        if outcome.outcome == "rejected":
            rejected.append(row)
        else:
            accepted.append(r)
    cards_by_member = {r.member: r.card for r in accepted}
    dup_groups_list = group_duplicates(r.card for r in accepted)
    dup_by_member = {m: g.to_dict() for g in dup_groups_list for m in g.members}
    asset_groups_list = group_shared_assets(r.card for r in accepted)
    asset_by_member = {m: g.to_dict() for g in asset_groups_list for m in g.members}
    suggestions = {
        str(r.card["sourceId"]): suggest_classification(r.card, now_iso) for r in accepted
    }
    sibling = cr.sibling_conflicts([r.card for r in accepted], suggestions)
    conflicts_by_sid: dict[str, list[cr.Conflict]] = {}
    for c in sibling:
        for sid in c.source_ids:
            conflicts_by_sid.setdefault(sid, []).append(c)

    rows: list[dict[str, Any]] = []
    routings: list[RoutingDecision] = []
    all_conflicts: list[cr.Conflict] = list(sibling)
    tool_identities: set[str] = {consolidator, imported_by}
    previous_rows = list((previous_ledger or {}).get("rows") or [])
    previous_index = RetryIndex.from_recorded_rows(previous_rows) if previous_rows else None
    parents = parent_map([*(r.card for r in accepted), *previous_rows])

    # ── pass 1: checks, recorded conflicts, preliminary proposal per card ──
    prelim: dict[str, dict[str, Any]] = {}
    for r in accepted:
        card = r.card
        sid, ver = str(card["sourceId"]), str(card["version"])
        stored = registry.current(sid, ver)
        ancestors = registry.ancestors(card) if stored else []
        descendants = registry.descendants(sid, ver)
        eff = effective_rights(card, ancestors, now_iso)
        rec = ctx.recommendations.get(sid)
        card_for_conflicts = dict(card)
        card_for_conflicts["__file"] = rel(r.path)
        own_conflicts: list[cr.Conflict] = list(conflicts_by_sid.get(sid, []))
        own_conflicts.extend(
            cr.matrix_conflicts(card_for_conflicts, suggestions[sid], ctx.matrix, r.mission)
        )
        mc = cr.mission_conflict(card_for_conflicts, suggestions[sid], rec)
        if mc is not None:
            own_conflicts.append(mc)
        wc = cr.wrapper_conflict(card_for_conflicts, eff, ancestors)
        if wc is not None:
            own_conflicts.append(wc)
        checks: dict[str, dict[str, Any]] = {
            "rights": rights_check(card, ancestors, registry, now_iso),
            "privacy": privacy_check(card, eff),
            "thirdParty": third_party_check(card, eff),
            "trademark": trademark_check(card, eff),
            "quality": quality_check(card, len(descendants)),
            "language": language_check(card),
            "coverage": coverage_check(sid, ctx),
            "duplication": duplication_check(r, dup_by_member, asset_by_member),
            "contamination": contamination_check(card, evals, family_rules, registered_indexes),
            "maintenance": maintenance_check(card, now_iso, rec),
        }
        contamination_hit = checks["contamination"]["status"] == "FAIL"
        proposed_cls, narrowed = _proposed_decision(
            suggestions[sid], rec, own_conflicts, contamination_hit
        )
        prelim[r.member] = {
            "stored": stored,
            "ancestors": ancestors,
            "eff": eff,
            "rec": rec,
            "card_for_conflicts": card_for_conflicts,
            "own_conflicts": own_conflicts,
            "checks": checks,
            "contamination_hit": contamination_hit,
            "proposed_cls": proposed_cls,
            "narrowed": narrowed,
        }
    # ── pass 2: retry links against the held set(s), to a fixed point ──
    # A card that matches a held / rejected source — by bytes, asset location or
    # authority + title — is capped at the twin's classification; a capped card
    # is itself held now, so the index is rebuilt and the links re-evaluated
    # until nothing narrows further (proposals only ever narrow: terminates).
    final_cls: dict[str, str] = {m: str(pre["proposed_cls"]) for m, pre in prelim.items()}
    links_by_member: dict[str, list[dict[str, Any]]] = {m: [] for m in prelim}
    relatives_by_sid: dict[str, set[str]] = {}
    for _round in range(len(accepted) + 1):
        run_index = RetryIndex()
        for r in accepted:
            run_index.add(r.card, final_cls[r.member])
        changed = False
        for r in accepted:
            sid = str(r.card["sourceId"])
            relatives = relatives_by_sid.setdefault(sid, hierarchy_relatives(sid, parents))
            # links are judged against the card's OWN (pre-link) proposal, so a
            # capped card keeps the links that capped it; only the index of
            # what the OTHER cards are proposed as moves between rounds
            own_cls = str(prelim[r.member]["proposed_cls"])
            links = _retry_links(r.card, own_cls, relatives, run_index, previous_index)
            links_by_member[r.member] = links
            capped = cr.narrowest(
                [own_cls, *(str(x["classification"]) for x in links if x["caps"])]
            )
            if capped is not None and capped != final_cls[r.member]:
                final_cls[r.member] = capped
                changed = True
        if not changed:
            break

    # ── pass 3: final proposal, routing, rows ──
    for r in accepted:
        card = r.card
        sid, ver = str(card["sourceId"]), str(card["version"])
        pre = prelim[r.member]
        links = links_by_member[r.member]
        own_conflicts = list(pre["own_conflicts"])
        rc = cr.retry_conflict(pre["card_for_conflicts"], pre["proposed_cls"], links)
        if rc is not None:
            own_conflicts.append(rc)
        for c in own_conflicts:
            if c not in all_conflicts:
                all_conflicts.append(c)
        proposed_cls, narrowed = _proposed_decision(
            suggestions[sid], pre["rec"], own_conflicts, pre["contamination_hit"]
        )
        if proposed_cls != final_cls[r.member]:  # pragma: no cover - invariant
            raise AssertionError(
                f"retry capping diverged for {r.member}: {proposed_cls} != {final_cls[r.member]}"
            )
        checks = pre["checks"]
        option = option_for_classification(proposed_cls)
        routing = route(
            card,
            option.key,
            checks["rights"]["issues"],
            pre["contamination_hit"],
            len(own_conflicts),
            pre["eff"],
        )
        routings.append(routing)
        auto = card.get("automation") or {}
        for key in ("discoveredBy", "extractor"):
            if auto.get(key):
                tool_identities.add(str(auto[key]))
        reg = (pre["stored"] or {}).get("registry") or {}
        previously_held = (
            previous_index.classifications.get(r.member) if previous_index is not None else None
        )
        rows.append(
            {
                "sourceId": sid,
                "version": ver,
                "level": card.get("level"),
                "title": str(card.get("title") or "")[:120],
                "authority": dict(card.get("authority") or {}),
                "rightsOwner": card.get("rightsOwner"),
                "jurisdictionPath": list(card.get("jurisdictionPath") or []),
                "language": card.get("language"),
                "additionalLanguages": list(card.get("additionalLanguages") or []),
                "parentSourceId": card.get("parentSourceId"),
                "parentVersion": card.get("parentVersion"),
                "mission": r.mission,
                "cardFile": rel(r.path),
                "cardDigest": card_digest(card),
                "evidenceDigest": evidence_digest(card),
                "licenceIdentifier": (card.get("licence") or {}).get("identifier"),
                "licenceSnapshotSha256": ((card.get("licence") or {}).get("snapshot") or {}).get(
                    "sha256"
                ),
                "contentSha256": (card.get("retrievalEvidence") or {}).get("contentSha256"),
                "canonicalHost": canonical_host(str(card.get("sourceUrl", ""))),
                "canonicalSourceUrl": canonical_url(str(card.get("sourceUrl", ""))),
                "canonicalAssetUrl": canonical_url(str(card.get("assetUrl") or "")),
                "registry": {
                    "state": reg.get("state"),
                    "revision": reg.get("revision"),
                    "importedBy": reg.get("importedBy"),
                    "classification": reg.get("classification"),
                    "trainingEligible": reg.get("trainingEligible"),
                },
                "automation": {
                    "suggestedClassification": auto.get("suggestedClassification"),
                    "discoveredBy": auto.get("discoveredBy"),
                    "extractor": auto.get("extractor"),
                    "agreesWithEvidence": auto.get("suggestedClassification") == suggestions[sid]
                    and sorted(auto.get("issues") or []) == card_issues(card, now_iso),
                },
                "checks": checks,
                "conflicts": [c.conflict_id for c in own_conflicts],
                "routing": routing.to_dict(),
                "proposedDecision": {
                    **option.to_dict(),
                    "exactVersion": ver,
                    "narrowedFrom": narrowed,
                    "automationSuggestion": suggestions[sid],
                    "grantCeiling": "EVALUATION_ONLY" if pre["contamination_hit"] else None,
                    "alternativeNarrowerOptions": [
                        k
                        for k, o in DECISION_OPTIONS.items()
                        if k != option.key and o.card_classification == option.card_classification
                    ]
                    if option.card_classification == "TRAINING_CANDIDATE"
                    else [],
                    "basis": "automation PROPOSAL from the card evidence, the discovery mission's recommendation, recorded conflicts, retry links to held sources and the CC-22 identity screen — never a decision",
                },
                "decisionStatus": DECISION_STATUS_PENDING,
                "humanDecision": None,
                "effectivePermittedUses": [],
                "effectiveModelFamilies": [],
                "firstWave": {"included": False, "entryId": None, "reason": "pending selection"},
                "outreachPacket": None,
                "retryIdentity": list(retry_identity(card)),
                "retryOf": links,
                "previouslyHeldAs": previously_held,
            }
        )
    # the ledger's retry index reflects the FINAL proposals (a card capped by a
    # held twin is itself held now)
    retry_index = RetryIndex()
    for r in accepted:
        retry_index.add(r.card, final_cls[r.member])

    # ── first wave ──
    candidates: list[Candidate] = []
    row_by_member = {f"{row['sourceId']}@{row['version']}": row for row in rows}
    for row in rows:
        member = f"{row['sourceId']}@{row['version']}"
        card = cards_by_member[member]
        dup = dup_by_member.get(member)
        asset = asset_by_member.get(member)
        ancestor_held: str | None = None
        for a in prelim[member]["ancestors"]:
            a_member = f"{a.get('sourceId')}@{a.get('version')}"
            a_cls = final_cls.get(a_member)
            if a_cls in HELD_CLASSIFICATIONS:
                ancestor_held = f"{a_member}:{a_cls}"
                break
        candidates.append(
            Candidate(
                source_id=row["sourceId"],
                version=row["version"],
                card=card,
                option=row["proposedDecision"]["option"],
                mission=row["mission"],
                descendants=len(registry.descendants(row["sourceId"], row["version"])),
                duplicate_of=(dup["canonical"] if dup and dup["canonical"] != member else None),
                shared_asset_canonical=(asset is None or asset["members"][0] == member),
                contamination_hit=row["checks"]["contamination"]["status"] == "FAIL",
                coverage=row["checks"]["coverage"],
                ancestor_held=ancestor_held,
                retry_of=tuple(str(link["holder"]) for link in row["retryOf"]),
            )
        )
    included, deferred = select_first_wave(candidates, require_pinned=require_pinned)
    entries: list[dict[str, Any]] = []
    entry_by_member: dict[str, dict[str, Any]] = {}
    for cand, url in included:
        # A collection / document cannot launder an ineligible item: every
        # descendant the ledger does NOT propose as TRAINING_CANDIDATE is
        # excluded by id in the signed plan (CC-11 training gate rule).
        excluded = sorted(
            str(d["sourceId"])
            for d in registry.descendants(cand.source_id, cand.version)
            if (
                row_by_member.get(f"{d['sourceId']}@{d['version']}", {})
                .get("proposedDecision", {})
                .get("cardClassification")
            )
            != "TRAINING_CANDIDATE"
        )
        entry = build_entry(cand, url, excluded)
        entries.append(entry)
        entry_by_member[f"{cand.source_id}@{cand.version}"] = entry
        row_by_member[f"{cand.source_id}@{cand.version}"]["firstWave"] = {
            "included": True,
            "entryId": entry["entryId"],
            "reason": "pinned asset; fetchable option proposed; decision still pending",
        }
    for d in deferred:
        row_by_member[f"{d.source_id}@{d.version}"]["firstWave"] = {
            "included": False,
            "entryId": None,
            "reason": d.reason,
        }

    # ── outreach targets (ids only; packets are rendered by write_bundle) ──
    targets = select_targets(rows, ctx.antecedent_packets, ctx.channel_types)
    for t in targets:
        for r_ in t.rows:
            row_by_member[f"{r_['sourceId']}@{r_['version']}"]["outreachPacket"] = t.packet_id

    required_roles = union_required_roles(routings)
    conflict_docs = [c.to_dict() for c in all_conflicts]
    summary = _summary(
        rows,
        imports,
        rejected,
        conflict_docs,
        dup_groups_list,
        asset_groups_list,
        deferred,
        entries,
        required_roles,
        retry_index,
    )
    # ── the live CC-24 entry gate, evaluated against THIS registry (no decisions yet) ──
    entry_gate: dict[str, Any] = {
        "evaluatedAtUtc": now_iso,
        "entries": len(entries),
        "blocked": 0,
        "fetchable": 0,
        "blockerKinds": {},
    }
    if entries:
        kinds: dict[str, int] = {}
        blocked = 0
        for e in entries:
            blockers, _card = entry_card_blockers(PlanEntry.from_dict(e), registry, now_iso)
            if blockers:
                blocked += 1
            for b in blockers:
                key = _blocker_kind(b)
                kinds[key] = kinds.get(key, 0) + 1
        entry_gate.update(
            {
                "blocked": blocked,
                "fetchable": len(entries) - blocked,
                "blockerKinds": dict(sorted(kinds.items())),
            }
        )
    coverage_rows: list[dict[str, Any]] = []
    for cand in sorted(candidates, key=lambda c: (c.source_id, c.version)):
        member = f"{cand.source_id}@{cand.version}"
        entry_doc = entry_by_member.get(member)
        fw = row_by_member[member]["firstWave"]
        est = ctx.estimates.get(cand.source_id)
        est_text = (
            f"{est['mission']} {est.get('priority') or ''} estimatedBytes={est.get('estimatedBytes')} basis={est.get('basis')}"
            if est
            else ""
        )
        wave = (
            "first"
            if entry_doc
            else "deferred"
            if cand.option in ("generative_training", "embedding_pairs", "reference_rag")
            else "none"
        )
        coverage_rows.append(coverage_row(cand, entry_doc, wave, fw["reason"], est_text[:400]))
    coverage_rows.extend(coverage_summary_rows(coverage_rows))
    summary["coverageDigest"] = coverage_digest(coverage_rows)
    summary["entryGate"] = entry_gate

    ledger_doc: dict[str, Any] = {
        "ledgerVersion": LEDGER_VERSION,
        "kind": "source-decision-ledger",
        "generatedAtUtc": now_iso,
        "baseSha": base_sha,
        "consolidator": consolidator,
        "importedBy": imported_by,
        "status": "PENDING_HUMAN_REVIEW — every decision below is a PROPOSAL; no source is approved for any use",
        "inputs": {
            "cardRoots": [{"path": rel(root), "cardFiles": n} for root, n in root_counts],
            "discovery": list(ctx.inputs),
            "evaluationRegistryDigest": evals.digest(),
            "sourceCardSchemaDigest": payload_digest(schema),
            # "first-ledger": no predecessor was offered (the CLI only allows this
            # with an explicit --first-ledger and refuses to overwrite an existing
            # ledger); "previous-ledger": seeded with the ledger named below.
            "chainMode": "previous-ledger" if previous_ledger is not None else "first-ledger",
            "previousLedger": (
                {
                    **dict(previous_ledger_ref or {}),
                    "ledgerDigest": ledger_digest(previous_ledger),
                    "rows": len(previous_rows),
                    "heldSources": len(previous_index.classifications) if previous_index else 0,
                }
                if previous_ledger is not None
                else None
            ),
        },
        "registryDigest": registry.digest(),
        "decisionOptions": {k: o.to_dict() for k, o in DECISION_OPTIONS.items()},
        "checkNotes": CHECK_NOTES,
        "evaluationRegistry": {
            "digest": evals.digest(),
            "registeredFingerprintIndexes": registered_indexes,
            "identityScreenBasis": "sourceCardId match (evaluation_only_source_blockers) + SourceFamilyRule over sourceId / version / URLs",
        },
        "reviewerRoles": {
            "rightsReviewerRoles": list(RIGHTS_REVIEWER_ROLES),
            "trainingGrantRequiredApprovals": TRAINING_GRANT_REQUIRED_APPROVALS,
            "requiredForThisPlan": list(required_roles),
        },
        "toolIdentities": sorted(tool_identities),
        "imports": imports,
        "rejectedCards": rejected,
        "duplicateGroups": [g.to_dict() for g in dup_groups_list],
        "sharedAssetGroups": [g.to_dict() for g in asset_groups_list],
        "conflicts": conflict_docs,
        "retryIndex": {
            **retry_index.to_dict(),
            "previousLedgerHeldSources": (
                len(previous_index.classifications) if previous_index is not None else 0
            ),
        },
        "summary": summary,
        "rows": rows,
    }
    leaks = find_credential_material(ledger_doc)
    if leaks:
        raise ValueError(
            "refusing to emit a ledger with credential-shaped material: " + "; ".join(leaks[:5])
        )
    digest = ledger_digest(ledger_doc)

    plan: dict[str, Any] | None = None
    envelope: dict[str, Any] | None = None
    slots: list[dict[str, Any]] = []
    if entries:
        pid = plan_id or f"acq-plan-first-wave-{now_iso[:10]}"
        notes = (
            f"STATUS: {PLAN_STATUS_NOT_APPROVED}. Draft emitted by {consolidator} from source-decision ledger {digest}. "
            "No approvals, no signature, no pinned digest: the CC-24 downloader refuses this document as emitted. "
            f"Required approval roles: {', '.join(required_roles)}; training entries need {TRAINING_GRANT_REQUIRED_APPROVALS} distinct rights reviewers. "
            f"Every entry also needs a signed two-person decision on its card (and ancestors) before entry_card_blockers passes. "
            f"Held-out policy: 20% of first-wave documents per grade band and domain reserved at release time (CC-28 evaluation family)."
        )
        plan = build_plan_draft(entries, digest, now_iso, consolidator, pid, validity_days, notes)
        structural = draft_structural_issues(plan)
        if structural:
            raise ValueError("plan draft is not CC-24 schema-valid: " + "; ".join(structural[:10]))
        slots = [empty_slot(plan, role, i) for i, role in enumerate(required_roles)]
        envelope = plan_envelope(
            plan,
            status=PLAN_STATUS_NOT_APPROVED,
            status_reason="no human approval exists in this environment; approvals and the issuer signature are added by consolidate_source_decisions.py approve/finalize under the reviewers' own keys",
            generated_at=now_iso,
            base_sha=base_sha,
            consolidator=consolidator,
            registry_digest=registry.digest(),
            required_roles=required_roles,
            distinct_rights_reviewers=TRAINING_GRANT_REQUIRED_APPROVALS,
            slots=[f"review-signatures/slots/{pid}.{role}.json" for role in required_roles],
            deferred=deferred,
            entry_gate=entry_gate,
        )
    return ConsolidationResult(
        now_iso,
        registry,
        ledger_doc,
        digest,
        plan,
        envelope,
        coverage_rows,
        slots,
        targets,
        conflict_docs,
        required_roles,
        deferred,
        summary,
    )


def _summary(
    rows: list[dict[str, Any]],
    imports: list[dict[str, Any]],
    rejected: list[dict[str, Any]],
    conflicts: list[dict[str, Any]],
    dup_groups: list[DuplicateGroup],
    asset_groups: list[SharedAssetGroup],
    deferred: list[Deferral],
    entries: list[dict[str, Any]],
    required_roles: tuple[str, ...],
    retry_index: RetryIndex,
) -> dict[str, Any]:
    def count(key_fn: Callable[[Mapping[str, Any]], Any]) -> dict[str, int]:
        out: dict[str, int] = {}
        for row in rows:
            k = str(key_fn(row))
            out[k] = out.get(k, 0) + 1
        return dict(sorted(out.items()))

    retry_links: dict[str, int] = {"rows": 0, "hard": 0, "soft": 0, "previousLedger": 0}
    for row in rows:
        links = list(row.get("retryOf") or [])
        if not links:
            continue
        retry_links["rows"] += 1
        retry_links["hard"] += int(any(link.get("strength") == "hard" for link in links))
        retry_links["soft"] += int(all(link.get("strength") == "soft" for link in links))
        retry_links["previousLedger"] += int(
            any(link.get("origin") == "previous-ledger" for link in links)
        )

    checks: dict[str, dict[str, int]] = {}
    for row in rows:
        for name, res in row["checks"].items():
            bucket = checks.setdefault(name, {})
            bucket[res["status"]] = bucket.get(res["status"], 0) + 1
    deferred_reasons: dict[str, int] = {}
    for d in deferred:
        head = d.reason.split(":", 1)[0]
        deferred_reasons[head] = deferred_reasons.get(head, 0) + 1
    return {
        "cardsSeen": len(imports)
        + len([r for r in rejected if r.get("outcome") == "rejected" and "sourceId" not in r]),
        "cardsImported": len(
            [i for i in imports if i["outcome"] in ("created", "superseded-previous")]
        ),
        "cardsDuplicateOnImport": len([i for i in imports if i["outcome"] == "duplicate"]),
        "cardsRejected": len(rejected),
        "rows": len(rows),
        "byMission": count(lambda r: r["mission"]),
        "byAutomationSuggestion": count(lambda r: r["proposedDecision"]["automationSuggestion"]),
        "byProposedOption": count(lambda r: r["proposedDecision"]["option"]),
        "byProposedClassification": count(lambda r: r["proposedDecision"]["cardClassification"]),
        "byRiskTier": count(lambda r: r["routing"]["riskTier"]),
        "byDecisionStatus": count(lambda r: r["decisionStatus"]),
        "requiredRoleCounts": {
            role: len([r for r in rows if role in r["routing"]["requiredRoles"]])
            for role in required_roles
        },
        "checkStatusCounts": {k: dict(sorted(v.items())) for k, v in sorted(checks.items())},
        "conflictsByKind": {
            k: len([c for c in conflicts if c["kind"] == k]) for k in cr.CONFLICT_KINDS
        },
        "duplicateGroups": len(dup_groups),
        "sharedAssetGroups": len(asset_groups),
        "retryIndexHeldSources": len(retry_index.classifications),
        "retryLinks": retry_links,
        "firstWaveEntries": len(entries),
        "deferred": len(deferred),
        "deferredReasons": dict(sorted(deferred_reasons.items())),
        "humanDecisionsRecorded": 0,
        "approvedForAnyUse": 0,
    }


# ── Writing the bundle ────────────────────────────────────────────────


def _dump(path: Path, doc: Any, indent: int | None = 2) -> None:
    """Pretty JSON, or COMPACT canonical-style JSON when ``indent`` is None (the
    ledger: hundreds of rows must stay well under the 5 MiB tracked-file gate)."""
    path.parent.mkdir(parents=True, exist_ok=True)
    separators = (",", ":") if indent is None else (",", ": ")
    path.write_text(
        json.dumps(doc, indent=indent, sort_keys=True, ensure_ascii=False, separators=separators)
        + "\n",
        encoding="utf-8",
    )


SIGNATURES_README = """# review-signatures — approval slots for the acquisition plan

Every file under `slots/` is an EMPTY slot: `"signature": null`, `"approver": null`,
status `EMPTY — awaiting a human reviewer; NOT an approval`. Nothing in this directory
approves anything. There is no signing key in the environment that produced it and no
human has reviewed the plan; a slot is a statement of WHICH SEAT must be filled.

A slot becomes an approval only when a human reviewer, in their own shell with
`AIVO_TRAINING_RECEIPT_KEY_V<N>` exported, runs

    python ml/scripts/consolidate_source_decisions.py approve \\
        --plan docs/aivo-model-program/evidence/cc-23/approved-acquisition-plan.json \\
        --approver <opaque reviewer id> --role <legal-compliance|platform-admin|curriculum|privacy|ml-data> \\
        --rationale "<what was reviewed>" --out review-signatures/signed/<planId>.<role>.<reviewer>.json

and the file lands under `signed/`. The command refuses: a discovery / import / consolidation
identity (`CC-13`, `cc13-discovery-extractor/1`, `cli:*`, the consolidator, the plan issuer),
an unknown role, an empty rationale, an e-mail as an id, and it fails closed without a key.

`approve`, `finalize` and `verify` BIND the plan to its source-decision ledger: the ledger
next to the plan (or `--ledger <path>`) must have the digest the plan names in
`sourceDecisionLedgerDigest` (inside the signed payload) — no ledger, another ledger or a
ledger with no routed seats is a refusal, never a fallback to "no roles required".

`finalize` (run by the plan issuer, a different person from every approver) attaches the
signed approvals, enforces separation of duties (one person = one seat; two distinct rights
reviewers for any training entry; every routed role signed), signs the plan and prints the
pinned digest the CC-24 downloader must be handed out of band. Until then the plan envelope
stays `NOT_APPROVED` and `pinnedDigest: null`.

What a signature proves: `AIVO_TRAINING_RECEIPT_KEY_V<N>` is a SHARED program key, not a
per-reviewer key. A signed approval proves that a holder of the program key vouched for
`(planId, entriesDigest)` under the self-declared approver id and role; the person behind
the id is bound by key custody and by the governed console path (the session's real role),
not by the signature itself. Two-person approval and separation of duties are therefore
policy over declared identities enforced at `finalize` / `verify`, not a cryptographic
proof of two distinct people.

Required roles for this plan: see `approved-acquisition-plan.json` → `requiredApprovalRoles`
(the same seats as the ledger's `reviewerRoles.requiredForThisPlan`; the union is enforced).
"""


def write_bundle(
    result: ConsolidationResult, out_dir: str | Path, base_sha: str = ""
) -> dict[str, str]:
    """Write the deliverables; returns ``{repo-relative-ish path: sha256}`` of every file."""
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []
    _dump(out / "source-decision-ledger.json", result.ledger, indent=None)
    written.append(out / "source-decision-ledger.json")
    result.registry.save(out / "source-card-registry.json")
    written.append(out / "source-card-registry.json")
    if result.envelope is not None:
        _dump(out / "approved-acquisition-plan.json", result.envelope)
        written.append(out / "approved-acquisition-plan.json")
    with (out / "coverage-budget.csv").open("w", encoding="utf-8", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=list(COVERAGE_COLUMNS), extrasaction="ignore")
        writer.writeheader()
        for row in result.coverage_rows:
            writer.writerow({c: row.get(c, "") for c in COVERAGE_COLUMNS})
    written.append(out / "coverage-budget.csv")
    sig_dir = out / "review-signatures"
    (sig_dir / "slots").mkdir(parents=True, exist_ok=True)
    (sig_dir / "signed").mkdir(parents=True, exist_ok=True)
    (sig_dir / "README.md").write_text(SIGNATURES_README, encoding="utf-8")
    written.append(sig_dir / "README.md")
    (sig_dir / "signed" / ".gitkeep").write_text("", encoding="utf-8")
    written.append(sig_dir / "signed" / ".gitkeep")
    plan_id = str((result.plan or {}).get("planId") or "no-plan")
    for slot in result.slots:
        p = sig_dir / "slots" / f"{plan_id}.{slot['role']}.json"
        _dump(p, slot)
        written.append(p)
    index = write_packets(
        out / "authority-outreach",
        result.outreach_targets,
        result.ledger_digest,
        base_sha,
        result.now,
        result.conflicts,
        not_regenerated={
            "single-card-state-agency-packets": sorted(
                {p for paths in _antecedent_paths(result) for p in paths}
            )
        },
    )
    for entry in index["packets"]:
        written.append(out / "authority-outreach" / entry["file"])
    written.append(out / "authority-outreach" / "index.json")
    digests: dict[str, str] = {}
    for p in sorted(set(written)):
        digests[p.as_posix()] = _sha256_file(p)
    return digests


def _antecedent_paths(result: ConsolidationResult) -> list[list[str]]:
    return [list(t.antecedents) for t in result.outreach_targets if not t.named]

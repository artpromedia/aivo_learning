"""Dataset release FAMILIES (CC-28).

Six families, each with its own manifest kind, storage prefix, principal,
record kind, rights purpose and admitted source-card classifications:

    curriculum_reference_graph   → retrieval store   (REFERENCE_OR_RAG_ONLY / TRAINING_CANDIDATE)
    aivo_educore_sft             → training store    (TRAINING_CANDIDATE only)
    aivo_embed_pairs             → training store    (TRAINING_CANDIDATE only)
    aivo_kt_event_sequences      → interaction store (KT_POLICY_RESEARCH_CANDIDATE / TRAINING_CANDIDATE)
    aivo_policy_logged_decisions → interaction store (KT_POLICY_RESEARCH_CANDIDATE / TRAINING_CANDIDATE)
    evaluation_only_suites       → evaluation store  (EVALUATION_ONLY only)

Incompatible rights and purposes never combine: a request names exactly ONE
family, every record must carry that family's record kind (a type-level
refusal, :class:`IncompatibleRelease`, before any gate runs), the corpus
manifest carries the family's manifest kind, and the storage key of every
shard lies under the family's prefix behind the family's principal. The
reference, training, interaction-research and evaluation data therefore
cannot be confused by API or storage identity — the identity is in the
digest-covered manifest kind, in the key prefix, and in the principal.

The release itself REUSES :func:`aivo_ml.corpus.release_gates.release_dataset`
(rights ledger, source-card gate, de-identification, dedup, contamination +
CC-22 firewall, memorization, signed dataset receipt) and adds the family
gates of ``release_gates`` — provenance digests, revocation state, licence
effective dates re-checked at release time, child-data policy, item-level
rights, third-party exclusion, answer leakage, unsafe content, slice
distributions, source-dominance caps, OCR/quality and train/eval leakage —
each a REAL measurement folded into the one signed receipt. ``not_run``
blocks. Splits are assigned by connected component over source document,
template family, skill family and learner/tenant surrogate (never random
rows), and by time for interaction data.

Stdlib-only; the local object store is the test/offline implementation of
the store interface — the authoritative store needs credentials this
environment does not have (``RealObjectStoreUnavailable`` → BLOCKED_REAL_ENV).
"""

from __future__ import annotations

import hashlib
import json
import math
import re
import shutil
from collections import Counter
from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import dataclass, field, replace
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Protocol

from aivo_ml.acquisition.receipts import (
    SigningRequired,
    find_credential_material,
    sign_document,
    verify_document_signature,
)
from aivo_ml.corpus.contamination import scan_contamination
from aivo_ml.corpus.dedup import deduplicate
from aivo_ml.corpus.manifest import CORPUS_MANIFEST_KIND, CorpusManifest
from aivo_ml.corpus.provenance import envelope_issues, provenance_chain_issues
from aivo_ml.corpus.release_gates import (
    RELEASE_GATE_KINDS,
    DatasetReleaseRefused,
    GateMeasurement,
    answer_leakage_measurement,
    distribution_measurement,
    gate_report,
    licence_effective_date_measurement,
    memorization_measurement,
    ocr_quality_measurement,
    pii_measurement,
    release_dataset,
    revocation_state_measurement,
    source_dominance_measurement,
    third_party_measurement,
    train_eval_leakage_measurement,
    unsafe_content_measurement,
)
from aivo_ml.corpus.rights import (
    EVALUATION_PURPOSE,
    KT_POLICY_PURPOSE,
    REFERENCE_PURPOSE,
    TRAINING_PURPOSE,
    RightsLedger,
    rights_policy_for,
)
from aivo_ml.corpus.shards import (
    RecordShardRef,
    build_record_shards,
    verify_record_shard_bytes,
)
from aivo_ml.corpus.source_cards import (
    HARD_BLOCKER_ISSUE_CODES,
    SourceCardLedger,
    card_digest,
    card_issues,
    derived_state,
    effective_rights,
)
from aivo_ml.evals.fingerprints import FingerprintIndex, content_field_leaks
from aivo_ml.evals.firewall import DEFAULT_THRESHOLDS, FirewallThresholds, check_documents
from aivo_ml.evals.registry import (
    MUTABLE_SEGMENTS,
    STORE_IDENTITIES,
    StoreIdentity,
    store_separation_issues,
)
from aivo_ml.receipts import SigningKeyring, keyring_from_env

RELEASE_FAMILIES_VERSION = "1.0.0"
RELEASE_SIGNER = "aivo_ml.corpus.release_families"

PURPOSE_CLASSES: tuple[str, ...] = ("reference", "training", "interaction_research", "evaluation")
SPLIT_SCHEMES: tuple[str, ...] = ("reference", "grouped", "temporal_tenant", "evaluation")
SPLIT_NAMES: tuple[str, ...] = ("train", "validation", "eval", "reference")
INDEX_KINDS: tuple[str, ...] = ("record_index", "search_index", "vector_index", "graph_index")
RELEASE_STATUSES: tuple[str, ...] = (
    "released",
    "active",
    "superseded",
    "rolled_back",
    "revoked",
    "deleted",
)
APPROVAL_KINDS: tuple[str, ...] = ("legal_rights", "educational_data")
#: How the release clock was obtained. ``wall-clock`` is the system clock
#: at release time — the licence effective-date re-check, the card-state
#: derivation, ``releasedAt`` and the split salt all use it; ``override``
#: is a caller-supplied instant (a dev / replay posture) that is RECORDED
#: in the signed manifest and receipt and that a canonical store refuses
#: to seed or activate unless its own dev posture is set. A ``wall-clock``
#: claim is checked against the system clock (``clock_issues``), so a
#: back-dated release can never pass as a wall-clock one.
CLOCK_SOURCES: tuple[str, ...] = ("wall-clock", "override")
#: Environment NAME (never a value) the release CLI reads for an override.
CLOCK_OVERRIDE_ENV = "AIVO_RELEASE_CLOCK_OVERRIDE"
#: A ``wall-clock`` ``now`` may differ from the system clock by at most this.
WALL_CLOCK_TOLERANCE_SECONDS = 900

_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_SEGMENT_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._@+-]{0,127}$")
_DATASET_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{2,63}$")
_VERSION_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse_utc_instant(value: str) -> datetime | None:
    """An ISO-8601 UTC instant (``Z`` or ``+00:00``), else ``None``."""
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        return None
    return parsed.astimezone(UTC)


def clock_issues(now_iso: str, clock_source: str, system_now: datetime | None = None) -> list[str]:
    """Why ``now_iso`` may not be presented under ``clock_source``: an
    unparsable instant, or a ``wall-clock`` claim that differs from the
    system clock by more than WALL_CLOCK_TOLERANCE_SECONDS — a back- or
    forward-dated release must be an explicit, recorded ``override``."""
    if clock_source not in CLOCK_SOURCES:
        return [f"clock-source-unknown:{clock_source}"]
    parsed = parse_utc_instant(now_iso)
    if parsed is None:
        return [f"clock-now-not-a-utc-instant:{now_iso}"]
    if clock_source != "wall-clock":
        return []
    reference = system_now if system_now is not None else datetime.now(UTC)
    drift = abs((parsed - reference).total_seconds())
    if drift > WALL_CLOCK_TOLERANCE_SECONDS:
        return [
            f"clock-override-unmarked:now-differs-from-the-system-clock-by-{int(drift)}s:"
            "a replay or back-dated release must be an explicit clock override"
        ]
    return []


def previous_release_id_issues(
    previous_id: Any, family_id: str, dataset_name: str, release_id: str
) -> list[str]:
    """Why ``previous_id`` may not be this release's predecessor / rollback
    target: it must name a release of the SAME family and dataset
    (``<family>/<dataset>/<version>``) and never the release itself — a
    rollback never crosses families or datasets."""
    if not isinstance(previous_id, str) or not previous_id.strip():
        return [f"previousReleaseId:invalid:{previous_id!r}"]
    if previous_id == release_id:
        return [f"previousReleaseId:names-itself:{previous_id}"]
    expected = f"{family_id}/{dataset_name}/"
    tail = previous_id[len(expected) :]
    if not previous_id.startswith(expected) or not _VERSION_RE.match(tail):
        return [f"previousReleaseId:not-the-same-family-and-dataset:{previous_id}"]
    return []


def canonical_json(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def digest_of(payload: Any) -> str:
    return "sha256:" + hashlib.sha256(canonical_json(payload).encode("utf-8")).hexdigest()


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


# ── Storage identities ───────────────────────────────────────────────

#: The FIFTH store: learner-interaction research data (aivo-kt / aivo-policy).
#: DATA_RIGHTS_PLAN §2.5 — never eligible for generative text training, so it
#: must not live behind the generative training principal. Disjoint from
#: every CC-22 / CC-03 identity by principal, prefix and credential NAME.
INTERACTION_RESEARCH_IDENTITY = StoreIdentity(
    kind="interaction_research",
    principal_rw="aivo-interaction-research-rw",
    principal_ro="aivo-interaction-research-ro",
    key_prefixes=("interaction-research/",),
    credential_env=(
        "AIVO_INTERACTION_OBJECT_STORE_ACCESS_KEY",
        "AIVO_INTERACTION_OBJECT_STORE_SECRET_KEY",
    ),
    signing_key_env_pattern=None,
    purpose="de-identified learner-interaction event sequences and logged policy "
    "decisions/outcomes for aivo-kt / aivo-policy research; opaque surrogates only, "
    "no free text; never readable by the generative training principal",
)

RELEASE_STORE_IDENTITIES: dict[str, StoreIdentity] = {
    **STORE_IDENTITIES,
    "interaction_research": INTERACTION_RESEARCH_IDENTITY,
}


# ── Families ─────────────────────────────────────────────────────────


@dataclass(frozen=True)
class ReleaseFamily:
    family_id: str
    manifest_kind: str
    purpose_class: str
    release_purpose: str
    record_kind: str
    store_kind: str
    key_prefix: str
    passing_classifications: tuple[str, ...]
    #: ``generative_training`` / ``kt_policy_research`` → the CC-11 ledger
    #: rule; None → this module's family rule (reference / evaluation).
    source_card_purpose: str | None
    family_member: str | None
    split_scheme: str
    required_gates: tuple[str, ...]
    free_text_allowed: bool
    text_fields: tuple[str, ...]
    answer_field: str | None
    learner_facing_fields: tuple[str, ...]

    @property
    def identity(self) -> StoreIdentity:
        return RELEASE_STORE_IDENTITIES[self.store_kind]

    @property
    def principal_rw(self) -> str:
        return self.identity.principal_rw

    @property
    def principal_ro(self) -> str | None:
        return self.identity.principal_ro

    def to_dict(self) -> dict[str, Any]:
        return {
            "familyId": self.family_id,
            "manifestKind": self.manifest_kind,
            "purposeClass": self.purpose_class,
            "releasePurpose": self.release_purpose,
            "recordKind": self.record_kind,
            "storeKind": self.store_kind,
            "keyPrefix": self.key_prefix,
            "principalRw": self.principal_rw,
            "principalRo": self.principal_ro,
            "passingClassifications": list(self.passing_classifications),
            "sourceCardPurpose": self.source_card_purpose,
            "familyMember": self.family_member,
            "splitScheme": self.split_scheme,
            "requiredGates": list(self.required_gates),
            "freeTextAllowed": self.free_text_allowed,
            "textFields": list(self.text_fields),
            "answerField": self.answer_field,
        }


_COMMON_GATES: tuple[str, ...] = (
    "provenance_digests",
    "revocation_state",
    "licence_effective_dates",
    "pii_identifiers",
    "child_data_policy",
    "item_level_rights",
    "third_party_exclusion",
    "exact_near_dedup",
    "language_distribution",
    "grade_distribution",
    "subject_distribution",
    "jurisdiction_distribution",
    "source_dominance",
    "train_eval_leakage",
)
_TEXT_GATES: tuple[str, ...] = (
    "answer_leakage",
    "toxic_unsafe_content",
    "memorization_risk",
    "ocr_quality",
)

RELEASE_FAMILIES: dict[str, ReleaseFamily] = {
    "curriculum_reference_graph": ReleaseFamily(
        family_id="curriculum_reference_graph",
        manifest_kind="aivo.release.curriculum-reference-graph/1",
        purpose_class="reference",
        release_purpose=REFERENCE_PURPOSE,
        record_kind="reference_graph_node",
        store_kind="retrieval",
        key_prefix="retrieval-index/reference-graph/",
        passing_classifications=("TRAINING_CANDIDATE", "REFERENCE_OR_RAG_ONLY"),
        source_card_purpose=None,
        family_member=None,
        split_scheme="reference",
        required_gates=(*_COMMON_GATES, *_TEXT_GATES, "benchmark_holdout_contamination"),
        free_text_allowed=True,
        text_fields=("label", "objectiveText", "notes"),
        answer_field=None,
        learner_facing_fields=("label", "objectiveText"),
    ),
    "aivo_educore_sft": ReleaseFamily(
        family_id="aivo_educore_sft",
        manifest_kind="aivo.release.aivo-educore-sft/1",
        purpose_class="training",
        release_purpose=TRAINING_PURPOSE,
        record_kind="sft_example",
        store_kind="training",
        key_prefix="released-shards/aivo-educore-sft/",
        passing_classifications=("TRAINING_CANDIDATE",),
        source_card_purpose="generative_training",
        family_member="aivo-educore",
        split_scheme="grouped",
        required_gates=(*_COMMON_GATES, *_TEXT_GATES, "benchmark_holdout_contamination"),
        free_text_allowed=True,
        text_fields=("prompt", "response"),
        answer_field="referenceAnswer",
        learner_facing_fields=("response",),
    ),
    "aivo_embed_pairs": ReleaseFamily(
        family_id="aivo_embed_pairs",
        manifest_kind="aivo.release.aivo-embed-pairs/1",
        purpose_class="training",
        release_purpose=TRAINING_PURPOSE,
        record_kind="embed_pair",
        store_kind="training",
        key_prefix="released-shards/aivo-embed-pairs/",
        passing_classifications=("TRAINING_CANDIDATE",),
        source_card_purpose="generative_training",
        family_member="aivo-embed",
        split_scheme="grouped",
        required_gates=(*_COMMON_GATES, *_TEXT_GATES, "benchmark_holdout_contamination"),
        free_text_allowed=True,
        text_fields=("anchor", "positive"),
        answer_field=None,
        learner_facing_fields=("anchor", "positive"),
    ),
    "aivo_kt_event_sequences": ReleaseFamily(
        family_id="aivo_kt_event_sequences",
        manifest_kind="aivo.release.aivo-kt-event-sequences/1",
        purpose_class="interaction_research",
        release_purpose=KT_POLICY_PURPOSE,
        record_kind="kt_event_sequence",
        store_kind="interaction_research",
        key_prefix="interaction-research/kt-event-sequences/",
        passing_classifications=("TRAINING_CANDIDATE", "KT_POLICY_RESEARCH_CANDIDATE"),
        source_card_purpose="kt_policy_research",
        family_member="aivo-kt",
        split_scheme="temporal_tenant",
        required_gates=_COMMON_GATES,
        free_text_allowed=False,
        text_fields=(),
        answer_field=None,
        learner_facing_fields=(),
    ),
    "aivo_policy_logged_decisions": ReleaseFamily(
        family_id="aivo_policy_logged_decisions",
        manifest_kind="aivo.release.aivo-policy-logged-decisions/1",
        purpose_class="interaction_research",
        release_purpose=KT_POLICY_PURPOSE,
        record_kind="policy_logged_decision",
        store_kind="interaction_research",
        key_prefix="interaction-research/policy-logged-decisions/",
        passing_classifications=("TRAINING_CANDIDATE", "KT_POLICY_RESEARCH_CANDIDATE"),
        source_card_purpose="kt_policy_research",
        family_member="aivo-policy",
        split_scheme="temporal_tenant",
        required_gates=_COMMON_GATES,
        free_text_allowed=False,
        text_fields=(),
        answer_field=None,
        learner_facing_fields=(),
    ),
    "evaluation_only_suites": ReleaseFamily(
        family_id="evaluation_only_suites",
        manifest_kind="aivo.release.evaluation-only-suite/1",
        purpose_class="evaluation",
        release_purpose=EVALUATION_PURPOSE,
        record_kind="evaluation_item",
        store_kind="evaluation",
        key_prefix="evaluation/released-suites/",
        passing_classifications=("EVALUATION_ONLY",),
        source_card_purpose=None,
        family_member=None,
        split_scheme="evaluation",
        required_gates=(*_COMMON_GATES, *_TEXT_GATES),
        free_text_allowed=True,
        text_fields=("item", "answer"),
        answer_field="answer",
        learner_facing_fields=("item",),
    ),
}

RELEASE_FAMILY_IDS: tuple[str, ...] = tuple(RELEASE_FAMILIES)
MANIFEST_KIND_TO_FAMILY: dict[str, str] = {
    f.manifest_kind: f.family_id for f in RELEASE_FAMILIES.values()
}


class IncompatibleRelease(TypeError):
    """A request mixes families / purposes / kinds — refused before any gate."""

    def __init__(self, issues: list[str]):
        super().__init__("incompatible release: " + "; ".join(issues[:20]))
        self.issues = issues


def family_for(family_id: str) -> ReleaseFamily:
    try:
        return RELEASE_FAMILIES[family_id]
    except KeyError:
        raise IncompatibleRelease([f"family-unknown:{family_id}"]) from None


def family_separation_issues() -> list[str]:
    """Prove the six families cannot be confused by identity."""
    issues: list[str] = []
    issues.extend(store_separation_issues())
    extra = INTERACTION_RESEARCH_IDENTITY
    for kind, identity in STORE_IDENTITIES.items():
        for principal in (identity.principal_rw, identity.principal_ro):
            if principal in (extra.principal_rw, extra.principal_ro):
                issues.append(f"shared-principal:{principal}:{kind}+interaction_research")
        for prefix in identity.key_prefixes:
            for mine in extra.key_prefixes:
                if prefix.startswith(mine) or mine.startswith(prefix):
                    issues.append(f"nested-prefix:{mine}({kind})~{prefix}")
        for env in identity.credential_env:
            if env in extra.credential_env:
                issues.append(f"shared-credential-name:{env}:{kind}+interaction_research")
    kinds = [f.manifest_kind for f in RELEASE_FAMILIES.values()]
    if len(set(kinds)) != len(kinds):
        issues.append("manifest-kinds-not-distinct")
    if CORPUS_MANIFEST_KIND in kinds:
        issues.append("family-manifest-kind-equals-plain-corpus-kind")
    record_kinds = [f.record_kind for f in RELEASE_FAMILIES.values()]
    if len(set(record_kinds)) != len(record_kinds):
        issues.append("record-kinds-not-distinct")
    prefixes = {f.family_id: f.key_prefix for f in RELEASE_FAMILIES.values()}
    for a, pa in prefixes.items():
        if not pa.endswith("/") or pa.startswith("/"):
            issues.append(f"{a}:prefix-shape:{pa}")
        for b, pb in prefixes.items():
            if a != b and pb.startswith(pa):
                issues.append(f"nested-family-prefix:{b}-under-{a}")
    by_class: dict[str, set[str]] = {}
    for fam in RELEASE_FAMILIES.values():
        if fam.purpose_class not in PURPOSE_CLASSES:
            issues.append(f"{fam.family_id}:purpose-class-unknown:{fam.purpose_class}")
        if fam.split_scheme not in SPLIT_SCHEMES:
            issues.append(f"{fam.family_id}:split-scheme-unknown:{fam.split_scheme}")
        store_identity = RELEASE_STORE_IDENTITIES.get(fam.store_kind)
        if store_identity is None:
            issues.append(f"{fam.family_id}:store-kind-unknown:{fam.store_kind}")
            continue
        if not any(fam.key_prefix.startswith(p) for p in store_identity.key_prefixes):
            issues.append(f"{fam.family_id}:prefix-outside-store:{fam.key_prefix}")
        by_class.setdefault(fam.purpose_class, set()).add(store_identity.principal_rw)
        for gate in fam.required_gates:
            if gate not in RELEASE_GATE_KINDS:
                issues.append(f"{fam.family_id}:required-gate-unknown:{gate}")
        if not fam.free_text_allowed and fam.text_fields:
            issues.append(f"{fam.family_id}:text-fields-on-no-free-text-family")
    principals = [next(iter(p)) for p in by_class.values()]
    if len(set(principals)) != len(PURPOSE_CLASSES) or any(len(p) != 1 for p in by_class.values()):
        issues.append("purpose-classes-do-not-map-to-distinct-principals")
    if (
        RELEASE_FAMILIES["aivo_educore_sft"].principal_rw
        == INTERACTION_RESEARCH_IDENTITY.principal_rw
    ):
        issues.append("generative-training-principal-can-read-interaction-data")
    return issues


# ── Keys and principals ──────────────────────────────────────────────


def family_for_key(key: str) -> ReleaseFamily | None:
    matches = [f for f in RELEASE_FAMILIES.values() if key.startswith(f.key_prefix)]
    if len(matches) != 1:
        return None
    return matches[0]


def validate_family_key(key: str, family: ReleaseFamily) -> list[str]:
    issues: list[str] = []
    if not key or key != key.strip() or "\\" in key or ".." in key.split("/"):
        return ["key-shape"]
    owner = family_for_key(key)
    if owner is None:
        return [f"key-outside-every-family:{key}"]
    if owner.family_id != family.family_id:
        return [f"key-belongs-to-family:{owner.family_id}:not:{family.family_id}"]
    rest = key[len(family.key_prefix) :]
    segments = rest.split("/")
    if len(segments) != 4:
        issues.append("key-not-in-family-class:<dataset>/<manifest_sha256>/<sha256>/<filename>")
        return issues
    dataset, manifest_sha, sha, filename = segments
    if not _DATASET_RE.match(dataset):
        issues.append(f"segment-shape:dataset:{dataset!r}")
    if not _SHA256_RE.match(manifest_sha):
        issues.append("no-manifest-digest-in-key")
    if not _SHA256_RE.match(sha):
        issues.append("no-content-digest-in-key")
    if not _SEGMENT_RE.match(filename):
        issues.append(f"segment-shape:filename:{filename!r}")
    for segment in segments:
        if segment.casefold() in MUTABLE_SEGMENTS:
            issues.append(f"mutable-segment:{segment}")
    return issues


def family_key(
    family: ReleaseFamily, dataset: str, manifest_sha256: str, sha256: str, filename: str
) -> str:
    key = f"{family.key_prefix}{dataset}/{manifest_sha256}/{sha256}/{filename}"
    issues = validate_family_key(key, family)
    if issues:
        raise ValueError(f"invalid key for {family.family_id}: {key!r}: {issues}")
    return key


def key_content_digest(key: str) -> str | None:
    segments = key.split("/")
    return segments[-2] if len(segments) >= 2 and _SHA256_RE.match(segments[-2]) else None


class CrossFamilyRefused(PermissionError):
    """A principal of one store touched another family's keys, or a
    read-only principal tried to write."""


@dataclass(frozen=True)
class ReleasePrincipal:
    principal_id: str
    store_kind: str
    access: str

    def __post_init__(self) -> None:
        identity = RELEASE_STORE_IDENTITIES.get(self.store_kind)
        if identity is None:
            raise ValueError(f"unknown store kind {self.store_kind!r}")
        if self.access not in ("rw", "ro"):
            raise ValueError(f"unknown access {self.access!r}")
        expected = identity.principal_rw if self.access == "rw" else identity.principal_ro
        if expected is None or expected != self.principal_id:
            raise ValueError(
                f"principal {self.principal_id!r} is not the {self.access} principal of the "
                f"{self.store_kind} store"
            )


def principal_for_family(family: ReleaseFamily, access: str = "rw") -> ReleasePrincipal:
    identity = family.identity
    principal = identity.principal_rw if access == "rw" else identity.principal_ro
    if principal is None:
        # A store without a read-only principal reads through its rw principal.
        principal, access = identity.principal_rw, "rw"
    return ReleasePrincipal(principal, family.store_kind, access)


# ── Object store interface + local implementation ───────────────────


class ShardCorrupt(RuntimeError):
    """Bytes read from the store do not hash to their key. Refused, never
    repaired or silently skipped; the object is left in place as evidence."""


class RealObjectStoreUnavailable(RuntimeError):
    """The authoritative store needs credentials this environment lacks."""


class ReleaseObjectStore(Protocol):
    def put(self, principal: ReleasePrincipal, key: str, data: bytes) -> str: ...

    def get(self, principal: ReleasePrincipal, key: str) -> bytes: ...

    def exists(self, principal: ReleasePrincipal, key: str) -> bool: ...

    def list_keys(self, principal: ReleasePrincipal, prefix: str) -> list[str]: ...

    def describe(self) -> dict[str, Any]: ...


class LocalReleaseObjectStore:
    """Filesystem store with the authoritative store's rules: family-prefix
    keys only, the family's principal only (``ro`` cannot write, another
    store's principal cannot touch the key), digest-in-key == bytes digest,
    write-once (identical re-put is a no-op), verified reads."""

    def __init__(self, root: str | Path) -> None:
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)
        self.audit: list[dict[str, str]] = []

    def describe(self) -> dict[str, Any]:
        # Never the absolute path: a signed receipt (and the evidence built
        # from it) must not carry a workstation location. The root is named
        # by the digest of its resolved path, enough to tell two stores apart.
        return {
            "kind": "local",
            "rootDigest": "sha256:" + sha256_hex(str(self.root.resolve()).encode("utf-8")),
            "authoritative": False,
        }

    def _authorize(self, principal: ReleasePrincipal, write: bool, key: str) -> ReleaseFamily:
        family = family_for_key(key)
        if family is None:
            raise CrossFamilyRefused(f"key {key!r} belongs to no release family")
        if principal.store_kind != family.store_kind:
            raise CrossFamilyRefused(
                f"principal {principal.principal_id} ({principal.store_kind} store) may not "
                f"access {family.family_id} keys ({family.store_kind} store)"
            )
        if write and principal.access != "rw":
            raise CrossFamilyRefused(f"{principal.principal_id} is read-only")
        issues = validate_family_key(key, family)
        if issues:
            raise ValueError(f"invalid {family.family_id} key {key!r}: {issues}")
        return family

    def _path(self, key: str) -> Path:
        return self.root / Path(*key.split("/"))

    def put(self, principal: ReleasePrincipal, key: str, data: bytes) -> str:
        self._authorize(principal, True, key)
        digest = sha256_hex(data)
        if key_content_digest(key) != digest:
            raise ValueError(f"key digest {key_content_digest(key)} != content digest {digest}")
        path = self._path(key)
        if path.exists():
            if path.read_bytes() == data:
                self.audit.append(
                    {"op": "put-idempotent", "key": key, "principal": principal.principal_id}
                )
                return digest
            raise ValueError(f"write-once violation: {key!r} exists with different bytes")
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_name(path.name + ".tmp")
        tmp.write_bytes(data)
        tmp.replace(path)
        self.audit.append({"op": "put", "key": key, "principal": principal.principal_id})
        return digest

    def get(self, principal: ReleasePrincipal, key: str) -> bytes:
        self._authorize(principal, False, key)
        path = self._path(key)
        if not path.is_file():
            raise FileNotFoundError(key)
        data = path.read_bytes()
        if sha256_hex(data) != key_content_digest(key):
            raise ShardCorrupt(f"{key}:digest-mismatch-on-read")
        self.audit.append({"op": "get", "key": key, "principal": principal.principal_id})
        return data

    def exists(self, principal: ReleasePrincipal, key: str) -> bool:
        self._authorize(principal, False, key)
        return self._path(key).is_file()

    def list_keys(self, principal: ReleasePrincipal, prefix: str) -> list[str]:
        family = family_for_key(prefix)
        if family is None or principal.store_kind != family.store_kind:
            raise CrossFamilyRefused(
                f"prefix {prefix!r} is not readable by {principal.principal_id}"
            )
        base = self._path(prefix)
        if not base.exists():
            return []
        return sorted(p.relative_to(self.root).as_posix() for p in base.rglob("*") if p.is_file())


def open_release_store(spec: str) -> ReleaseObjectStore:
    """``local:<dir>`` → the local store. Anything else is the authoritative
    object store, which needs per-store credentials (names in
    :data:`RELEASE_STORE_IDENTITIES`) that this environment does not hold."""
    if spec.startswith("local:"):
        return LocalReleaseObjectStore(spec[len("local:") :])
    names = sorted({e for i in RELEASE_STORE_IDENTITIES.values() for e in i.credential_env})
    raise RealObjectStoreUnavailable(
        f"authoritative object store {spec!r} is BLOCKED_REAL_ENV here: it requires the "
        f"per-store credentials {names} and the RunPod object-store endpoint; run the release "
        "from the operator workstation that holds them"
    )


# ── Requests ─────────────────────────────────────────────────────────

#: Default per-slice caps. ``1.0`` measures and reports without capping.
DEFAULT_CAPS: dict[str, float] = {
    "source": 0.6,
    "authority": 0.6,
    "templateFamily": 0.5,
    "generator": 0.8,
    "tutor": 0.6,
    "language": 1.0,
    "gradeBand": 1.0,
    "subject": 1.0,
    "jurisdiction": 1.0,
}

GROUP_FIELDS: tuple[str, ...] = (
    "sourceDocumentId",
    "templateFamily",
    "skillFamily",
    "learnerSurrogate",
    "tenantSurrogate",
)


@dataclass
class FamilyReleaseRequest:
    family_id: str
    dataset_name: str
    dataset_version: str
    records: list[dict[str, Any]]
    manifest: CorpusManifest
    rights: RightsLedger
    source_cards: SourceCardLedger
    #: Digests of the acquisition (CC-24) and extraction (CC-25) receipts
    #: the records may cite — verified from the receipt files by the CLI.
    known_receipt_digests: tuple[str, ...] = ()
    eval_items: list[tuple[str, str]] = field(default_factory=list)
    evaluation_index: FingerprintIndex | None = None
    firewall_thresholds: FirewallThresholds = DEFAULT_THRESHOLDS
    #: Content hashes of every TRAINING release this evaluation release must
    #: stay apart from (evaluation family only).
    training_document_hashes: tuple[str, ...] = ()
    caps: dict[str, float] = field(default_factory=lambda: dict(DEFAULT_CAPS))
    eval_share: float = 0.2
    releaser: str = "aivo-release-cli"
    previous_release_id: str | None = None
    now: str | None = None
    #: ``wall-clock`` (``now`` is None or within tolerance of the system
    #: clock) or ``override`` (an explicit, recorded replay / dev instant).
    clock_source: str = "wall-clock"
    shard_byte_target: int = 8 << 20
    min_quality_score: float = 0.6

    @property
    def family(self) -> ReleaseFamily:
        return family_for(self.family_id)

    @property
    def release_id(self) -> str:
        return f"{self.family_id}/{self.dataset_name}/{self.dataset_version}"

    def validate(self) -> list[str]:
        issues: list[str] = []
        if self.family_id not in RELEASE_FAMILIES:
            issues.append(f"family-unknown:{self.family_id}")
        if not _DATASET_RE.match(self.dataset_name or ""):
            issues.append(f"dataset-name-invalid:{self.dataset_name!r}")
        if not _VERSION_RE.match(self.dataset_version or ""):
            issues.append(f"dataset-version-invalid:{self.dataset_version!r}")
        if self.dataset_version.casefold() in MUTABLE_SEGMENTS:
            issues.append(f"dataset-version-mutable:{self.dataset_version}")
        if not self.records:
            issues.append("records-empty")
        if not 0 < self.eval_share < 1:
            issues.append(f"eval-share-out-of-range:{self.eval_share}")
        for name, cap in self.caps.items():
            if not 0 < cap <= 1:
                issues.append(f"cap-out-of-range:{name}:{cap}")
        if not self.releaser.strip():
            issues.append("releaser-missing")
        if self.clock_source not in CLOCK_SOURCES:
            issues.append(f"clock-source-unknown:{self.clock_source}")
        elif self.now is not None:
            issues.extend(clock_issues(self.now, self.clock_source))
        if self.previous_release_id is not None:
            issues.extend(
                previous_release_id_issues(
                    self.previous_release_id, self.family_id, self.dataset_name, self.release_id
                )
            )
        return issues


# ── Type-level compatibility ─────────────────────────────────────────


def compatibility_issues(request: FamilyReleaseRequest) -> list[str]:
    """Family / kind / purpose mismatches — refused BEFORE any gate."""
    issues = list(request.validate())
    if request.family_id not in RELEASE_FAMILIES:
        return issues
    family = request.family
    kinds = Counter(str(r.get("recordKind")) for r in request.records)
    for kind, count in sorted(kinds.items()):
        if kind != family.record_kind:
            issues.append(
                f"record-kind-incompatible:{kind}:{count}-record(s):family-expects:{family.record_kind}"
            )
    purposes = Counter(str(r["releasePurpose"]) for r in request.records if "releasePurpose" in r)
    for purpose, count in sorted(purposes.items()):
        if purpose != family.release_purpose:
            issues.append(
                f"record-purpose-incompatible:{purpose}:{count}-record(s):family:{family.release_purpose}"
            )
    kind = request.manifest.manifest_kind
    if kind not in (CORPUS_MANIFEST_KIND, family.manifest_kind):
        other = MANIFEST_KIND_TO_FAMILY.get(kind, "unknown")
        issues.append(f"manifest-kind-incompatible:{kind}:belongs-to:{other}")
    ids = Counter(str(r.get("recordId")) for r in request.records)
    for record_id, count in sorted(ids.items()):
        if count > 1:
            issues.append(f"record-id-duplicated:{record_id}:{count}")
    return issues


# ── Family source-card rule (reference / evaluation) ────────────────

_NON_TRAINING_HARD_BLOCKERS: frozenset[str] = frozenset(HARD_BLOCKER_ISSUE_CODES) - {
    "licence.model_training_prohibited",
    "licence.no_derivatives",
}


def family_source_card_blockers(
    source_cards: SourceCardLedger, family: ReleaseFamily
) -> Callable[[str, str | None, str, tuple[str, ...]], list[str]]:
    """The inclusion rule for a family whose purpose is not training."""

    def blockers(sid: str, ver: str | None, now_iso: str, excluded: tuple[str, ...]) -> list[str]:
        stored = source_cards.current(sid, ver)
        if stored is None:
            return [f"source-card-missing-or-ambiguous:{sid}@{ver or '*'}"]
        if stored["registry"]["state"] == "revoked":
            return [f"self:revoked:{stored['registry'].get('revokedViaAncestor') or sid}"]
        card = stored["card"]
        ancestors = source_cards.ancestors(card)
        out: list[str] = []
        for member in [card, *ancestors]:
            who = "self" if member is card else f"ancestor:{member.get('sourceId')}"
            state = derived_state(member, now_iso)
            if state.state == "revoked":
                out.append(f"{who}:revoked")
            elif state.effective_classification is None:
                out.append(f"{who}:no-effective-decision:{state.state}")
            elif state.effective_classification not in family.passing_classifications:
                out.append(
                    f"{who}:classification-not-admitted-for-{family.family_id}:"
                    f"{state.effective_classification}"
                )
            for code in card_issues(member, now_iso):
                if code in _NON_TRAINING_HARD_BLOCKERS:
                    out.append(f"{who}:{code}")
        eff = effective_rights(card, ancestors, now_iso)
        if eff["personalData"] != "none":
            out.append(f"effective:personal-data-{eff['personalData']}")
        if family.purpose_class == "reference" and eff["redistribution"] == "prohibited":
            out.append("effective:redistribution-prohibited")
        if eff["robotsOrApiTerms"] != "does_not_apply":
            out.append(f"effective:robots-or-api-terms-{eff['robotsOrApiTerms']}")
        for third in eff["unresolvedThirdParty"]:
            out.append(f"effective:third-party-unresolved:{third}")
        for child in source_cards.descendants(sid, card["version"]):
            child_id = str(child.get("sourceId"))
            if child_id in set(excluded):
                continue
            child_state = derived_state(child, now_iso)
            if (
                child_state.state == "revoked"
                or child_state.effective_classification not in family.passing_classifications
            ):
                out.append(f"descendant-ineligible-not-excluded:{child_id}")
        return list(dict.fromkeys(out))

    return blockers


# ── Text surfaces ────────────────────────────────────────────────────

_FREE_TEXT_RE = re.compile(r"[^\W\d_]{3,}(?:\s+[^\W\d_]{2,}){3,}")


def _content(record: Mapping[str, Any]) -> dict[str, Any]:
    content = record.get("content")
    return content if isinstance(content, dict) else {}


def text_surface(record: Mapping[str, Any], family: ReleaseFamily) -> str:
    """What the text gates scan for one record. Text families: the family's
    text fields; no-free-text families: the canonical content JSON (so an
    identifier hidden in ANY field is still caught)."""
    content = _content(record)
    if family.text_fields:
        parts = [str(content.get(f, "") or "") for f in family.text_fields]
        return "\n".join(p for p in parts if p)
    return canonical_json(content)


def _strings(value: Any, out: list[str]) -> None:
    if isinstance(value, str):
        out.append(value)
    elif isinstance(value, dict):
        for v in value.values():
            _strings(v, out)
    elif isinstance(value, (list, tuple)):
        for v in value:
            _strings(v, out)


def free_text_issues(record: Mapping[str, Any], family: ReleaseFamily) -> list[str]:
    """Interaction records may carry opaque surrogates and enums only."""
    if family.free_text_allowed:
        return []
    leaves: list[str] = []
    _strings(_content(record), leaves)
    return [
        f"{record.get('recordId')}:free-text-in-interaction-record"
        for s in leaves
        if _FREE_TEXT_RE.search(s)
    ][:1]


def record_content_hash(record: Mapping[str, Any]) -> str:
    return sha256_hex(canonical_json(_content(record)).encode("utf-8"))


# ── Splits ───────────────────────────────────────────────────────────


class _UnionFind:
    def __init__(self) -> None:
        self.parent: dict[str, str] = {}

    def find(self, x: str) -> str:
        self.parent.setdefault(x, x)
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def union(self, a: str, b: str) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.parent[rb] = ra


TEMPORAL_GROUP_FIELDS: tuple[str, ...] = ("learnerSurrogate", "tenantSurrogate", "sourceDocumentId")


def split_group_fields(family: ReleaseFamily) -> tuple[str, ...]:
    """The fields a family's split groups on — and therefore the fields the
    train/eval leakage gate checks. Interaction data groups by learner,
    tenant and source document and splits by time; skill families
    legitimately recur across time."""
    return TEMPORAL_GROUP_FIELDS if family.split_scheme == "temporal_tenant" else GROUP_FIELDS


def assign_splits(
    records: Sequence[Mapping[str, Any]], family: ReleaseFamily, eval_share: float, salt: str
) -> tuple[dict[str, str], dict[str, Any]]:
    """Group-aware, deterministic split assignment.

    ``grouped``: records that share ANY of source document, template family,
    skill family, learner or tenant surrogate are one connected component;
    components go to train / validation by a salted hash. ``temporal_tenant``:
    components over learner / tenant / source document, ordered by their
    latest event time; the latest components form validation so train
    strictly precedes it. ``reference`` / ``evaluation``: one split.
    """
    ids = [str(r.get("recordId")) for r in records]
    if family.split_scheme in ("reference", "evaluation"):
        split = "reference" if family.split_scheme == "reference" else "eval"
        return dict.fromkeys(ids, split), {
            "scheme": family.split_scheme,
            "groupFields": list(GROUP_FIELDS),
            "components": len(ids),
            "evalComponents": 0,
            "counts": {split: len(ids)} if ids else {},
        }
    uf = _UnionFind()
    fields = split_group_fields(family)
    for record in records:
        rid = f"r:{record.get('recordId')}"
        uf.find(rid)
        for name in fields:
            value = record.get(name)
            if value not in (None, ""):
                uf.union(rid, f"{name}:{value}")
    components: dict[str, list[Mapping[str, Any]]] = {}
    for record in records:
        components.setdefault(uf.find(f"r:{record.get('recordId')}"), []).append(record)
    assignments: dict[str, str] = {}
    n = len(components)
    n_eval = min(n - 1, max(1, math.ceil(eval_share * n))) if n >= 2 else 0
    if family.split_scheme == "grouped":
        ordered = sorted(
            components.items(),
            key=lambda kv: sha256_hex(f"{salt}|{kv[0]}".encode()),
        )
    else:
        ordered = sorted(
            components.items(),
            key=lambda kv: (
                max(str(r.get("eventTime") or "") for r in kv[1]),
                sha256_hex(f"{salt}|{kv[0]}".encode()),
            ),
        )
    for i, (_, members) in enumerate(ordered):
        split = "validation" if i >= n - n_eval else "train"
        for record in members:
            assignments[str(record.get("recordId"))] = split
    return assignments, {
        "scheme": family.split_scheme,
        "groupFields": list(fields),
        "components": n,
        "evalComponents": n_eval,
        "counts": dict(sorted(Counter(assignments.values()).items())),
    }


# ── The release ──────────────────────────────────────────────────────


@dataclass(frozen=True)
class FamilyRelease:
    request_id: str
    family: ReleaseFamily
    out_dir: Path
    release_manifest: dict[str, Any]
    release_receipt: dict[str, Any]
    bundle: dict[str, Any]
    shard_refs: tuple[RecordShardRef, ...]
    assignments: dict[str, str]
    #: The five bound artifacts (name → document) and their store refs
    #: (name → {digest, storageKey}) — the same refs the manifest and the
    #: signed receipt carry.
    artifacts: dict[str, dict[str, Any]] = field(default_factory=dict)
    artifact_refs: dict[str, dict[str, str]] = field(default_factory=dict)


class FamilyReleaseRefused(DatasetReleaseRefused):
    """The family layer's refusal: the failure bundle is on disk."""


def _measurements(
    request: FamilyReleaseRequest,
    family: ReleaseFamily,
    docs: list[tuple[str, str]],
    assignments: dict[str, str],
    keyring: SigningKeyring | None,
    now_iso: str,
) -> tuple[list[GateMeasurement], list[str]]:
    records = request.records
    cards = request.source_cards
    ledger = request.rights
    issues: list[str] = []

    # provenance digests (envelope + chain)
    chain_findings = 0
    chain_detail: list[str] = []
    for r in records:
        where = f"record:{r.get('recordId')}"
        problems = envelope_issues(r, where)
        if not problems:
            problems = provenance_chain_issues(
                r, cards, request.known_receipt_digests, where, keyring
            )
        if problems:
            chain_findings += 1
            chain_detail.extend(problems[:3])
    measurements: list[GateMeasurement] = [
        GateMeasurement(
            "provenance_digests",
            "fail" if chain_findings else ("pass" if records else "not_run"),
            len(records),
            chain_findings,
            "aivo-provenance-chain/1 (card digest, decision signatures, receipts)",
            {"findings": chain_detail[:200], "knownReceipts": len(request.known_receipt_digests)},
        )
    ]

    refs = sorted({(str(r.get("sourceCardId")), str(r.get("sourceCardVersion"))) for r in records})
    card_rows: list[tuple[str, str, Mapping[str, Any]]] = []
    unresolved_third: list[str] = []
    for sid, ver in refs:
        stored = cards.current(sid, ver)
        if stored is not None:
            card_rows.append((sid, ver, stored["card"]))
            for x in stored["card"].get("thirdPartyExclusions") or []:
                if x.get("status") == "unresolved":
                    unresolved_third.append(f"{sid}@{ver}:{x.get('description', '')[:40]}")
    measurements.append(revocation_state_measurement(cards, refs, ledger, request.manifest))
    measurements.append(licence_effective_date_measurement(card_rows, now_iso))
    measurements.append(pii_measurement(docs))

    # child-data policy
    child_findings: list[str] = []
    for source in request.manifest.sources:
        rights = ledger.get(source.id)
        if rights is None:
            continue
        if family.purpose_class in ("training", "reference", "evaluation") and (
            rights.child_data_status != "none"
        ):
            child_findings.append(
                f"{source.id}:child-data-{rights.child_data_status}-not-admitted-for-{family.purpose_class}"
            )
        if rights.child_data_status != "none" and rights.consent_basis not in (
            "verified-parental-consent",
            "school-authorization",
        ):
            child_findings.append(f"{source.id}:child-data-without-authorization-basis")
        if family.purpose_class == "interaction_research" and rights.pseudonymized_only:
            child_findings.append(f"{source.id}:pseudonymized-only-is-not-deidentified")
    for sid, ver, card in card_rows:
        eff = effective_rights(dict(card), cards.ancestors(dict(card)), now_iso)
        if family.purpose_class != "interaction_research" and eff["childData"] != "none":
            child_findings.append(f"{sid}@{ver}:card-child-data-{eff['childData']}")
    for r in records:
        issues.extend(free_text_issues(r, family))
    measurements.append(
        GateMeasurement(
            "child_data_policy",
            "fail" if child_findings else ("pass" if request.manifest.sources else "not_run"),
            len(request.manifest.sources) + len(card_rows),
            len(child_findings),
            "aivo-child-data-policy/1 (DATA_RIGHTS_PLAN §2.5)",
            {"findings": child_findings[:200], "purposeClass": family.purpose_class},
        )
    )

    # item-level rights
    item_findings: list[str] = []
    manifest_ids = {s.id for s in request.manifest.sources}
    for r in records:
        rid = str(r.get("recordId"))
        source_id = str(r.get("rightsSourceId"))
        rights = ledger.get(source_id)
        if source_id not in manifest_ids or rights is None:
            item_findings.append(f"{rid}:rights-source-not-in-manifest:{source_id}")
            continue
        if family.release_purpose not in rights.permitted_purposes:
            item_findings.append(f"{rid}:purpose-not-permitted:{family.release_purpose}")
        h = record_content_hash(r)
        if h in set(rights.excluded_document_hashes):
            item_findings.append(f"{rid}:content-hash-excluded-by-rights-record")
        if rights.included_document_hashes and h not in set(rights.included_document_hashes):
            item_findings.append(f"{rid}:content-hash-not-in-included-set")
        if (rights.source_card_id, rights.source_card_version) != (
            r.get("sourceCardId"),
            r.get("sourceCardVersion"),
        ):
            item_findings.append(f"{rid}:record-card-differs-from-rights-record-card")
        cls = r.get("licenceClassification")
        if cls is not None and cls not in family.passing_classifications:
            item_findings.append(f"{rid}:classification-not-admitted:{cls}")
    measurements.append(
        GateMeasurement(
            "item_level_rights",
            "fail" if item_findings else ("pass" if records else "not_run"),
            len(records),
            len(item_findings),
            "aivo-item-level-rights/1",
            {"findings": item_findings[:200]},
        )
    )
    measurements.append(third_party_measurement(docs, unresolved_third))

    # dedup: exact + MinHash near-duplicates over text; interaction records
    # (no free text) are compared by exact content hash only — two event
    # sequences with the same shape and different values are not duplicates.
    if family.free_text_allowed:
        dedup = deduplicate(docs)
        pairs = [(p.kept_id, p.duplicate_id) for p in dedup.pairs]
        dedup_total, dedup_dups = dedup.total, len(dedup.duplicate_ids)
        dedup_detail: dict[str, Any] = {
            "exactDuplicates": dedup.exact_duplicates,
            "nearDuplicates": dedup.near_duplicates,
            "pairs": pairs[:200],
        }
        dedup_method = f"aivo-dedup-minhash/threshold={dedup.threshold}"
    else:
        seen_hashes: dict[str, str] = {}
        pairs = []
        for r in records:
            h = record_content_hash(r)
            rid = str(r.get("recordId"))
            if h in seen_hashes:
                pairs.append((seen_hashes[h], rid))
            else:
                seen_hashes[h] = rid
        dedup_total, dedup_dups = len(records), len(pairs)
        dedup_detail = {"exactDuplicates": len(pairs), "nearDuplicates": 0, "pairs": pairs[:200]}
        dedup_method = "aivo-dedup-exact-content-hash/1 (no free text: exact only)"
    measurements.append(
        GateMeasurement(
            "exact_near_dedup",
            "fail" if dedup_dups else ("pass" if docs else "not_run"),
            dedup_total,
            dedup_dups,
            dedup_method,
            dedup_detail,
        )
    )

    # contamination: eval items + registered index (training/reference)
    if family.purpose_class != "evaluation":
        contaminated: set[str] = set()
        methods: list[str] = []
        if request.eval_items:
            report = scan_contamination(docs, request.eval_items)
            contaminated.update(report.contaminated_document_ids)
            methods.append(f"ngram/{report.ngram}")
            adhoc = FingerprintIndex()
            for eval_id, text in request.eval_items:
                try:
                    adhoc.add(_fingerprint(text, eval_id))
                except ValueError:
                    continue
            if len(adhoc):
                fw = check_documents(adhoc, docs, request.firewall_thresholds)
                contaminated.update(fw.blocked_document_ids)
                methods.append("firewall/adhoc")
        if request.evaluation_index is not None:
            try:
                bound = request.evaluation_index.resolve_key()
            except Exception as exc:
                measurements.append(
                    GateMeasurement(
                        "benchmark_holdout_contamination",
                        "not_run",
                        len(docs),
                        0,
                        "aivo-contamination-firewall/registered-index",
                        {"reason": f"fingerprint-key-unavailable:BLOCKED_REAL_ENV:{exc}"},
                    )
                )
                bound = None
            if bound is not None:
                fw = check_documents(bound, docs, request.firewall_thresholds)
                contaminated.update(fw.blocked_document_ids)
                methods.append("firewall/registered")
        if not any(m.gate == "benchmark_holdout_contamination" for m in measurements):
            measurements.append(
                GateMeasurement(
                    "benchmark_holdout_contamination",
                    "not_run"
                    if not methods
                    else ("fail" if contaminated else ("pass" if docs else "not_run")),
                    len(docs) if methods else 0,
                    len(contaminated),
                    "+".join(methods) or "none",
                    {
                        "contaminatedDocuments": sorted(contaminated)[:200],
                        "reason": None if methods else "no-evaluation-items-or-index-supplied",
                    },
                )
            )

    # answer leakage / unsafe / memorization / ocr (text families)
    if family.text_fields:
        surfaces: list[tuple[str, str, str | None]] = []
        for r in records:
            content = _content(r)
            facing = "\n".join(str(content.get(f, "") or "") for f in family.learner_facing_fields)
            answer = str(content.get(family.answer_field) or "") if family.answer_field else None
            if (
                family.family_id == "aivo_educore_sft"
                and content.get("learnerAnswerCorrect") is True
            ):
                answer = None
            surfaces.append((str(r.get("recordId")), facing, answer or None))
        measurements.append(answer_leakage_measurement(surfaces))
        measurements.append(unsafe_content_measurement(docs))
        measurements.append(memorization_measurement(docs))
        measurements.append(ocr_quality_measurement(docs, request.min_quality_score))

    # distributions + dominance
    caps = {**DEFAULT_CAPS, **request.caps}
    for gate, key_name, cap_key in (
        ("language_distribution", "language", "language"),
        ("grade_distribution", "gradeBand", "gradeBand"),
        ("subject_distribution", "subject", "subject"),
        ("jurisdiction_distribution", "jurisdiction", "jurisdiction"),
    ):
        values = [r.get(key_name) for r in records]
        measurements.append(distribution_measurement(gate, values, caps[cap_key], key_name))
    slices: dict[str, list[str | None]] = {}
    for slice_name in ("authority", "templateFamily", "generator", "tutor"):
        key_name = "authorityId" if slice_name == "authority" else slice_name
        values = [r.get(key_name) for r in records]
        if any(v not in (None, "") for v in values):
            slices[slice_name] = values
    dominance = source_dominance_measurement(
        [str(r.get("rightsSourceId")) for r in records], caps["source"], slices
    )
    # each slice has its own cap
    slice_findings = 0
    slice_detail: dict[str, Any] = {}
    for slice_name, values in slices.items():
        m = distribution_measurement(
            "source_dominance", values, caps.get(slice_name, 1.0), slice_name
        )
        slice_findings += len(m.detail["overCap"])
        slice_detail[slice_name] = m.detail
    base_over = len(dominance.detail["slices"]["source"]["overCap"])
    measurements.append(
        GateMeasurement(
            "source_dominance",
            "fail" if (base_over + slice_findings) else ("pass" if records else "not_run"),
            len(records),
            base_over + slice_findings,
            dominance.method,
            {"caps": caps, "source": dominance.detail["slices"]["source"], "slices": slice_detail},
        )
    )

    # train/eval leakage (over the fields the split grouped on)
    group_fields = {
        name: {
            str(r.get("recordId")): (str(r[name]) if r.get(name) not in (None, "") else None)
            for r in records
        }
        for name in split_group_fields(family)
    }
    times = (
        {
            str(r.get("recordId")): (str(r.get("eventTime")) if r.get("eventTime") else None)
            for r in records
        }
        if family.split_scheme == "temporal_tenant"
        else None
    )
    leakage = train_eval_leakage_measurement(assignments, group_fields, pairs, times)
    if family.purpose_class == "evaluation" and request.training_document_hashes:
        known = set(request.training_document_hashes)
        overlap = [rid for rid, text in docs if sha256_hex(text.encode("utf-8")) in known]
        detail = {**leakage.detail, "trainingOverlap": overlap[:200]}
        leakage = GateMeasurement(
            leakage.gate,
            "fail" if (overlap or leakage.findings) else leakage.status,
            leakage.measured,
            leakage.findings + len(overlap),
            leakage.method + "+training-hash-overlap",
            detail,
        )
    measurements.append(leakage)
    return measurements, issues


def _fingerprint(text: str, eval_id: str) -> Any:
    from aivo_ml.evals.fingerprints import fingerprint

    return fingerprint(text, fingerprint_id=eval_id, kind="item")


def _write_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(payload, indent=2, sort_keys=True, ensure_ascii=False) + "\n", encoding="utf-8"
    )


def release_dir_for(out_root: str | Path, request: FamilyReleaseRequest) -> Path:
    return Path(out_root) / request.family_id / request.dataset_name / request.dataset_version


def release_family(
    request: FamilyReleaseRequest,
    store: ReleaseObjectStore,
    out_root: str | Path,
    keyring: SigningKeyring | None = None,
    allow_unsigned: bool = False,
) -> FamilyRelease:
    """Run the family release end to end. Fail closed at every step; the
    failure bundle (when the gates ran) is written under ``out_root``."""
    ring = keyring if keyring is not None else keyring_from_env()
    type_issues = compatibility_issues(request)
    if type_issues:
        raise IncompatibleRelease(sorted(type_issues))
    family = request.family
    now_iso = request.now or _now()
    out_dir = release_dir_for(out_root, request)
    if (out_dir / "release-receipt.json").exists():
        raise FamilyReleaseRefused(
            [f"release-already-exists:{request.release_id}: a release version is immutable"], {}
        )
    manifest = request.manifest
    if manifest.manifest_kind == CORPUS_MANIFEST_KIND:
        manifest = replace(manifest, manifest_kind=family.manifest_kind)

    records = sorted(request.records, key=lambda r: str(r.get("recordId")))
    docs = [(str(r.get("recordId")), text_surface(r, family)) for r in records]
    assignments, split_report = assign_splits(
        records, family, request.eval_share, request.release_id
    )
    measurements, extra_issues = _measurements(request, family, docs, assignments, ring, now_iso)
    report = gate_report(measurements, family.required_gates)
    extra_reports: dict[str, Any] = {
        "releaseGateReport": report,
        "splitReport": {**split_report, "assignments": dict(sorted(assignments.items()))},
        "releaseFamilyReport": {
            "family": family.to_dict(),
            "releaseId": request.release_id,
            "recordCount": len(records),
            "recordKind": family.record_kind,
            "caps": {**DEFAULT_CAPS, **request.caps},
            "releaser": request.releaser,
            "previousReleaseId": request.previous_release_id,
            "clockSource": request.clock_source,
        },
    }
    blockers = [*report["blockers"], *extra_issues]
    policy = rights_policy_for(family.release_purpose)
    card_blockers = (
        None
        if family.source_card_purpose is not None
        else family_source_card_blockers(request.source_cards, family)
    )
    try:
        bundle = release_dataset(
            manifest,
            request.rights,
            docs,
            request.eval_items if family.purpose_class != "evaluation" else [],
            dataset_name=request.dataset_name,
            dataset_version=request.dataset_version,
            keyring=ring,
            allow_unsigned=allow_unsigned,
            now=now_iso,
            source_cards=request.source_cards,
            training_purpose=family.source_card_purpose or "generative_training",
            evaluation_index=request.evaluation_index
            if family.purpose_class != "evaluation"
            else None,
            firewall_thresholds=request.firewall_thresholds,
            rights_policy=policy,
            source_card_blockers=card_blockers,
            extra_reports=extra_reports,
            extra_issues=blockers,
        )
    except DatasetReleaseRefused as exc:
        failure_dir = out_dir / "refused" / now_iso.replace(":", "")
        _write_json(failure_dir / "bundle.json", exc.bundle)
        _write_json(
            failure_dir / "issues.json", {"issues": exc.issues, "releaseId": request.release_id}
        )
        raise FamilyReleaseRefused(exc.issues, exc.bundle) from None

    # ── Storage: immutable shards + indexes under the family prefix ──
    manifest_sha = bundle["datasetReceipt"]["datasetManifestDigest"].removeprefix("sha256:")
    principal = principal_for_family(family, "rw")
    staging = out_dir / "shards"
    shard_rows: list[dict[str, Any]] = []
    shard_refs: list[RecordShardRef] = []
    record_index: dict[str, dict[str, Any]] = {}
    for split in sorted(set(assignments.values())):
        members = [r for r in records if assignments[str(r.get("recordId"))] == split]
        lines = [(str(r.get("recordId")), canonical_json(r)) for r in members]
        refs = build_record_shards(lines, staging / split, request.shard_byte_target)
        for index, ref in enumerate(refs):
            key = family_key(
                family, request.dataset_name, manifest_sha, ref.sha256, f"{split}-{index:05d}.jsonl"
            )
            data = (staging / split / ref.storage_key).read_bytes()
            store.put(principal, key, data)
            shard_refs.append(ref)
            shard_rows.append(
                {**ref.to_dict(), "split": split, "shardIndex": len(shard_rows), "storageKey": key}
            )
        line_no = 0
        for ref, chunk in zip(refs, _chunks(lines, refs), strict=True):
            for offset, (rid, _line) in enumerate(chunk):
                record = next(r for r in members if str(r.get("recordId")) == rid)
                record_index[rid] = {
                    "shardSha256": ref.sha256,
                    "line": offset,
                    "split": split,
                    "contentSha256": record_content_hash(record),
                    "sourceCardId": record.get("sourceCardId"),
                    "sourceCardVersion": record.get("sourceCardVersion"),
                    "rightsSourceId": record.get("rightsSourceId"),
                    "sourceDocumentId": record.get("sourceDocumentId"),
                }
                line_no += 1
    # The store is authoritative: the staging copy is removed once every
    # shard was put (and re-read) there. A release directory never doubles
    # as a second corpus.
    shutil.rmtree(staging, ignore_errors=True)
    indexes: list[dict[str, Any]] = []
    index_payload = {
        "indexKind": "record_index",
        "releaseId": request.release_id,
        "records": record_index,
    }
    indexes.append(
        _put_index(
            store,
            principal,
            family,
            request.dataset_name,
            manifest_sha,
            index_payload,
            "record-index.json",
        )
    )
    if family.family_id == "curriculum_reference_graph":
        search = _search_index(records)
        indexes.append(
            _put_index(
                store,
                principal,
                family,
                request.dataset_name,
                manifest_sha,
                search,
                "search-index.json",
            )
        )
        graph = _graph_index(records)
        indexes.append(
            _put_index(
                store,
                principal,
                family,
                request.dataset_name,
                manifest_sha,
                graph,
                "graph-index.json",
            )
        )
    if family.family_id == "aivo_embed_pairs":
        indexes.append(
            {
                "indexKind": "vector_index",
                "status": "not_built",
                "reason": "no-approved-embedding-model:BLOCKED_REAL_ENV (the vector index is built by "
                "the aivo-embed campaign runner from an approved artifact; none exists)",
                "digest": None,
                "storageKey": None,
            }
        )

    source_refs = _source_refs(records, request)
    reports_digest = digest_of(bundle["datasetReceipt"]["artifactDigests"])
    release_manifest: dict[str, Any] = {
        "manifestKind": family.manifest_kind,
        "releaseFamiliesVersion": RELEASE_FAMILIES_VERSION,
        "family": family.family_id,
        "purposeClass": family.purpose_class,
        "releasePurpose": family.release_purpose,
        "recordKind": family.record_kind,
        "familyMember": family.family_member,
        "releaseId": request.release_id,
        "datasetName": request.dataset_name,
        "datasetVersion": request.dataset_version,
        "corpusManifestDigest": manifest.digest(),
        "datasetManifestDigest": bundle["datasetReceipt"]["datasetManifestDigest"],
        "datasetReceiptDigest": digest_of(
            {k: v for k, v in bundle["datasetReceipt"].items() if k != "signature"}
        ),
        "rightsLedgerDigest": request.rights.digest(),
        "sourceCardLedgerDigest": request.source_cards.digest(),
        "reportDigests": dict(bundle["datasetReceipt"]["artifactDigests"]),
        "reportsDigest": reports_digest,
        "storeKind": family.store_kind,
        "principal": principal.principal_id,
        "storagePrefix": f"{family.key_prefix}{request.dataset_name}/{manifest_sha}/",
        "shards": shard_rows,
        "indexes": indexes,
        "splits": split_report,
        "recordCount": len(records),
        "gateSummary": {
            m["gate"]: {"status": m["status"], "measured": m["measured"], "findings": m["findings"]}
            for m in report["measurements"]
        },
        "requiredGates": list(family.required_gates),
        "sourceRefs": source_refs,
        "caps": {**DEFAULT_CAPS, **request.caps},
        "releasedAt": now_iso,
        "clockSource": request.clock_source,
        "releaser": request.releaser,
        "previousReleaseId": request.previous_release_id,
    }
    # ── Bound artifacts: bill of data, attribution / share-alike bundle,
    # known limitations, excluded-source ledger, dataset card. Built from
    # the manifest CORE above, content-addressed into the store next to the
    # shards, and listed in the manifest — so the manifest digest the two
    # approvers sign covers them — and in the signed receipt below.
    from aivo_ml.corpus.bill_of_data import build_release_artifacts, write_artifact_files

    artifacts = build_release_artifacts(release_manifest, family, bundle, request)
    artifact_refs: dict[str, dict[str, str]] = {}
    for name, payload in artifacts.items():
        data = canonical_json(payload).encode("utf-8")
        key = family_key(family, request.dataset_name, manifest_sha, sha256_hex(data), name)
        store.put(principal, key, data)
        artifact_refs[name] = {"digest": "sha256:" + sha256_hex(data), "storageKey": key}
    release_manifest["artifacts"] = artifact_refs
    manifest_bytes = (
        json.dumps(release_manifest, indent=2, sort_keys=True, ensure_ascii=False) + "\n"
    ).encode("utf-8")
    manifest_key = family_key(
        family,
        request.dataset_name,
        manifest_sha,
        sha256_hex(manifest_bytes),
        "release-manifest.json",
    )
    store.put(principal, manifest_key, manifest_bytes)
    manifest_digest = digest_of(release_manifest)

    receipt_payload: dict[str, Any] = {
        "receiptKind": "aivo.release-receipt/1",
        "releaseId": request.release_id,
        "family": family.family_id,
        "manifestKind": family.manifest_kind,
        "releaseManifestDigest": manifest_digest,
        "releaseManifestKey": manifest_key,
        "releaseManifestBytesSha256": sha256_hex(manifest_bytes),
        "datasetReceiptDigest": release_manifest["datasetReceiptDigest"],
        "reportsDigest": reports_digest,
        "shards": [
            {
                "sha256": s["sha256"],
                "storageKey": s["storageKey"],
                "byteSize": s["byteSize"],
                "recordCount": s["recordCount"],
                "split": s["split"],
            }
            for s in shard_rows
        ],
        "indexes": [
            {
                "indexKind": i["indexKind"],
                "digest": i.get("digest"),
                "storageKey": i.get("storageKey"),
                "status": i.get("status", "built"),
            }
            for i in indexes
        ],
        "storagePrefix": release_manifest["storagePrefix"],
        "artifacts": artifact_refs,
        "store": store.describe(),
        "releasedAt": now_iso,
        "clockSource": request.clock_source,
        "releaser": request.releaser,
        "outcome": "released",
    }
    leaks = find_credential_material(receipt_payload)
    if leaks:
        raise FamilyReleaseRefused([f"credential-material-in-receipt:{p}" for p in leaks], bundle)
    try:
        signature = sign_document(receipt_payload, RELEASE_SIGNER, ring, now_iso)
    except SigningRequired:
        if not allow_unsigned:
            raise FamilyReleaseRefused(
                [
                    "signing-unavailable: no AIVO_TRAINING_RECEIPT_KEY_V<N> configured and unsigned release was not permitted"
                ],
                bundle,
            ) from None
        signature = None
    receipt = {
        **receipt_payload,
        "signature": signature,
        "unsignedAllowed": allow_unsigned and signature is None,
    }

    _write_json(out_dir / "release-manifest.json", release_manifest)
    _write_json(out_dir / "release-receipt.json", receipt)
    _write_json(out_dir / "gate-report.json", report)
    _write_json(out_dir / "splits.json", extra_reports["splitReport"])
    for name, doc in bundle.items():
        _write_json(out_dir / "bundle" / f"{name}.json", doc)
    _write_json(out_dir / "record-index.json", index_payload)
    write_artifact_files(out_dir, artifacts)
    return FamilyRelease(
        request_id=request.release_id,
        family=family,
        out_dir=out_dir,
        release_manifest=release_manifest,
        release_receipt=receipt,
        bundle=bundle,
        shard_refs=tuple(shard_refs),
        assignments=assignments,
        artifacts=artifacts,
        artifact_refs=artifact_refs,
    )


def _chunks(
    lines: Sequence[tuple[str, str]], refs: Sequence[RecordShardRef]
) -> list[list[tuple[str, str]]]:
    out: list[list[tuple[str, str]]] = []
    position = 0
    for ref in refs:
        out.append(list(lines[position : position + ref.record_count]))
        position += ref.record_count
    return out


def _put_index(
    store: ReleaseObjectStore,
    principal: ReleasePrincipal,
    family: ReleaseFamily,
    dataset: str,
    manifest_sha: str,
    payload: dict[str, Any],
    filename: str,
) -> dict[str, Any]:
    leaks = content_field_leaks(payload) if family.purpose_class == "evaluation" else []
    if leaks:
        raise FamilyReleaseRefused([f"index-carries-content:{p}" for p in leaks], {})
    data = (canonical_json(payload) + "\n").encode("utf-8")
    key = family_key(family, dataset, manifest_sha, sha256_hex(data), filename)
    store.put(principal, key, data)
    return {
        "indexKind": payload["indexKind"],
        "status": "built",
        "digest": "sha256:" + sha256_hex(data),
        "storageKey": key,
        "entries": len(
            payload.get("records") or payload.get("terms") or payload.get("nodes") or []
        ),
    }


_TERM_RE = re.compile(r"[^\W_]{2,}", re.UNICODE)


def _search_index(records: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    terms: dict[str, list[str]] = {}
    for r in records:
        content = _content(r)
        text = " ".join(str(content.get(f) or "") for f in ("code", "label", "objectiveText"))
        for term in sorted({t.casefold() for t in _TERM_RE.findall(text)}):
            terms.setdefault(term, []).append(str(r.get("recordId")))
    return {
        "indexKind": "search_index",
        "method": "inverted-terms/1",
        "terms": dict(sorted(terms.items())),
    }


def _graph_index(records: Sequence[Mapping[str, Any]]) -> dict[str, Any]:
    nodes = sorted(str(_content(r).get("nodeId") or r.get("recordId")) for r in records)
    edges = sorted(
        f"{_content(r).get('parentNodeId')}->{_content(r).get('nodeId') or r.get('recordId')}"
        for r in records
        if _content(r).get("parentNodeId")
    )
    return {"indexKind": "graph_index", "method": "parent-edges/1", "nodes": nodes, "edges": edges}


def _source_refs(
    records: Sequence[Mapping[str, Any]], request: FamilyReleaseRequest
) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()
    counts = Counter((str(r.get("sourceCardId")), str(r.get("sourceCardVersion"))) for r in records)
    for r in records:
        key = (str(r.get("sourceCardId")), str(r.get("sourceCardVersion")))
        if key in seen:
            continue
        seen.add(key)
        stored = request.source_cards.current(*key)
        rights = request.rights.get(str(r.get("rightsSourceId")))
        state = derived_state(stored["card"], request.now or _now()) if stored else None
        out.append(
            {
                "sourceCardId": key[0],
                "sourceCardVersion": key[1],
                "cardDigest": card_digest(stored["card"]) if stored else None,
                "classification": state.effective_classification if state else None,
                "rightsSourceId": r.get("rightsSourceId"),
                "rightsRecordDigest": rights.digest() if rights else None,
                "recordCount": counts[key],
            }
        )
    return sorted(out, key=lambda x: (x["sourceCardId"], x["sourceCardVersion"]))


# ── Verification ─────────────────────────────────────────────────────


def artifact_issues(
    store: ReleaseObjectStore,
    family: ReleaseFamily,
    release_manifest: Mapping[str, Any],
    receipt: Mapping[str, Any],
    release_dir: str | Path | None = None,
) -> tuple[list[str], dict[str, bytes]]:
    """Re-hash the bound artifacts (bill of data, attribution bundle, known
    limitations, excluded-source ledger, dataset card): the manifest and
    the receipt must list the same refs, every stored object must hash to
    the digest they name, and — when a release directory is given — every
    artifact file in it must too. Returns (issues, name → verified bytes)."""
    issues: list[str] = []
    fetched: dict[str, bytes] = {}
    refs = release_manifest.get("artifacts")
    if not isinstance(refs, dict) or not refs:
        return ["artifacts-missing-from-manifest"], fetched
    if receipt.get("artifacts") != refs:
        issues.append("artifacts-differ-between-manifest-and-receipt")
    principal = principal_for_family(family, "ro")
    for name, ref in sorted(refs.items()):
        if not isinstance(ref, dict):
            issues.append(f"{name}:artifact-ref-shape")
            continue
        key = str(ref.get("storageKey") or "")
        digest = str(ref.get("digest") or "")
        key_issues = validate_family_key(key, family)
        if key_issues or not _DIGEST_RE.match(digest):
            issues.extend(f"{name}:{i}" for i in key_issues or ["artifact-digest-shape"])
            continue
        try:
            data = store.get(principal, key)
        except ShardCorrupt as exc:
            issues.append(f"{name}:corrupt:{exc}")
            continue
        except FileNotFoundError:
            issues.append(f"{name}:missing-in-store")
            continue
        if "sha256:" + sha256_hex(data) != digest:
            issues.append(f"{name}:artifact-digest-mismatch-in-store")
            continue
        fetched[name] = data
        if release_dir is None:
            continue
        path = Path(release_dir) / name
        if not path.is_file():
            issues.append(f"{name}:artifact-missing-in-release-dir")
            continue
        try:
            local = json.loads(path.read_text(encoding="utf-8"))
        except (ValueError, UnicodeDecodeError):
            issues.append(f"{name}:artifact-unreadable-in-release-dir")
            continue
        if digest_of(local) != digest:
            issues.append(f"{name}:artifact-digest-mismatch-in-release-dir")
    return issues, fetched


def verify_release(
    store: ReleaseObjectStore,
    release_manifest: Mapping[str, Any],
    receipt: Mapping[str, Any],
    keyring: SigningKeyring | None = None,
    release_dir: str | Path | None = None,
) -> list[str]:
    """Every shard, index and bound artifact re-read from the store and
    re-hashed against the manifest AND the signed receipt (empty =
    verified). With ``release_dir``, the artifact files in the release
    directory are re-hashed against the same digests."""
    issues: list[str] = []
    ring = keyring if keyring is not None else keyring_from_env()
    signature = receipt.get("signature")
    payload = {k: v for k, v in receipt.items() if k not in ("signature", "unsignedAllowed")}
    if signature is None:
        issues.append("receipt-unsigned")
    elif ring is None:
        issues.append("receipt-unverifiable:no-keyring")
    else:
        issues.extend(
            f"receipt-signature:{i}"
            for i in verify_document_signature(payload, dict(signature), ring)
        )
    if receipt.get("releaseManifestDigest") != digest_of(release_manifest):
        issues.append("release-manifest-digest-mismatch")
    family = RELEASE_FAMILIES.get(str(release_manifest.get("family")))
    if family is None:
        return [*issues, f"family-unknown:{release_manifest.get('family')}"]
    if release_manifest.get("manifestKind") != family.manifest_kind:
        issues.append(f"manifest-kind-mismatch:{release_manifest.get('manifestKind')}")
    principal = principal_for_family(family, "ro")
    receipt_shards = {s["storageKey"]: s for s in receipt.get("shards", [])}
    for row in release_manifest.get("shards", []):
        key = str(row["storageKey"])
        issues.extend(f"{key}:{i}" for i in validate_family_key(key, family))
        if key not in receipt_shards or receipt_shards[key]["sha256"] != row["sha256"]:
            issues.append(f"{key}:not-bound-by-receipt")
        ref = RecordShardRef.from_dict(row)
        try:
            data = store.get(principal, key)
        except ShardCorrupt as exc:
            issues.append(f"{key}:corrupt:{exc}")
            continue
        except FileNotFoundError:
            issues.append(f"{key}:missing-in-store")
            continue
        issues.extend(verify_record_shard_bytes(data, ref))
    for index in release_manifest.get("indexes", []):
        key = index.get("storageKey")
        if not key:
            if index.get("status") == "not_built":
                continue
            issues.append(f"index-without-key:{index.get('indexKind')}")
            continue
        try:
            data = store.get(principal, str(key))
        except ShardCorrupt as exc:
            issues.append(f"{key}:corrupt:{exc}")
            continue
        except FileNotFoundError:
            issues.append(f"{key}:missing-in-store")
            continue
        if "sha256:" + sha256_hex(data) != index.get("digest"):
            issues.append(f"{key}:index-digest-mismatch")
    artifact_problems, _ = artifact_issues(store, family, release_manifest, receipt, release_dir)
    issues.extend(artifact_problems)
    return issues


# ── Approvals ────────────────────────────────────────────────────────


@dataclass
class ReleaseApproval:
    """One dated, attributable, SIGNED release approval over the exact
    release-manifest and reports digests the approver reviewed."""

    release_id: str
    kind: str
    approver: str
    decided_at: str
    rationale: str
    release_manifest_digest_seen: str
    reports_digest_seen: str
    signature: dict[str, Any] | None = None

    def payload(self) -> dict[str, Any]:
        return {
            "approvalKind": "aivo.release-approval/1",
            "releaseId": self.release_id,
            "kind": self.kind,
            "approver": self.approver,
            "decidedAt": self.decided_at,
            "rationale": self.rationale,
            "releaseManifestDigestSeen": self.release_manifest_digest_seen,
            "reportsDigestSeen": self.reports_digest_seen,
        }

    def to_dict(self) -> dict[str, Any]:
        doc = self.payload()
        if self.signature is not None:
            doc["signature"] = dict(self.signature)
        return doc

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any]) -> ReleaseApproval:
        return cls(
            release_id=str(raw.get("releaseId", "")),
            kind=str(raw.get("kind", "")),
            approver=str(raw.get("approver", "")),
            decided_at=str(raw.get("decidedAt", "")),
            rationale=str(raw.get("rationale", "")),
            release_manifest_digest_seen=str(raw.get("releaseManifestDigestSeen", "")),
            reports_digest_seen=str(raw.get("reportsDigestSeen", "")),
            signature=dict(raw["signature"]) if isinstance(raw.get("signature"), dict) else None,
        )

    def sign(self, keyring: SigningKeyring | None = None) -> None:
        if self.signature is not None:
            raise ValueError("approval already signed — refusing to re-sign")
        self.signature = sign_document(self.payload(), self.approver, keyring)

    def validate(
        self,
        release_manifest_digest: str,
        reports_digest: str,
        releaser: str,
        keyring: SigningKeyring | None = None,
    ) -> list[str]:
        issues: list[str] = []
        if self.kind not in APPROVAL_KINDS:
            issues.append(f"approval-kind-unknown:{self.kind}")
        if not self.approver.strip():
            issues.append("approver-missing")
        if "@" in self.approver:
            issues.append("approver-must-be-an-opaque-id-not-an-email")
        if self.approver.strip() == releaser.strip():
            issues.append("self-approval:approver-is-the-releaser")
        if not self.rationale.strip():
            issues.append("rationale-missing")
        if not self.decided_at.strip():
            issues.append("decided-at-missing")
        if self.release_manifest_digest_seen != release_manifest_digest:
            issues.append("release-manifest-digest-seen-mismatch")
        if self.reports_digest_seen != reports_digest:
            issues.append("reports-digest-seen-mismatch")
        if self.signature is None:
            issues.append("unsigned-approval")
        else:
            issues.extend(
                f"approval-signature:{i}"
                for i in verify_document_signature(self.payload(), self.signature, keyring)
            )
        return issues


def approvals_issues(
    approvals: Iterable[ReleaseApproval],
    release_manifest_digest: str,
    reports_digest: str,
    releaser: str,
    keyring: SigningKeyring | None = None,
) -> list[str]:
    """Why the release is NOT approved: both kinds present, each valid,
    distinct approvers, nobody approves their own release."""
    issues: list[str] = []
    by_kind: dict[str, ReleaseApproval] = {}
    for approval in approvals:
        issues.extend(
            f"{approval.kind}:{i}"
            for i in approval.validate(release_manifest_digest, reports_digest, releaser, keyring)
        )
        if approval.kind in by_kind:
            issues.append(f"approval-kind-duplicated:{approval.kind}")
        by_kind[approval.kind] = approval
    for kind in APPROVAL_KINDS:
        if kind not in by_kind:
            issues.append(f"approval-missing:{kind}")
    if len(by_kind) == len(APPROVAL_KINDS):
        approvers = {a.approver.strip() for a in by_kind.values()}
        if len(approvers) < len(APPROVAL_KINDS):
            issues.append(
                "approvers-not-distinct:legal_rights-and-educational_data-need-two-people"
            )
    return sorted(dict.fromkeys(issues))


def load_release(release_dir: str | Path) -> tuple[dict[str, Any], dict[str, Any]]:
    base = Path(release_dir)
    manifest = json.loads((base / "release-manifest.json").read_text(encoding="utf-8"))
    receipt = json.loads((base / "release-receipt.json").read_text(encoding="utf-8"))
    return manifest, receipt


def load_approvals(release_dir: str | Path) -> list[ReleaseApproval]:
    base = Path(release_dir) / "approvals"
    if not base.exists():
        return []
    return [
        ReleaseApproval.from_dict(json.loads(p.read_text(encoding="utf-8")))
        for p in sorted(base.glob("*.json"))
    ]

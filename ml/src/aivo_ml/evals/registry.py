"""Evaluation-only registry and store separation (CC-22).

Two things live here, and both are enforced rather than described:

1. **Store identities.** Training, synthetic generation, retrieval,
   evaluation and de-identified learner-interaction research content live
   behind DISTINCT principals, DISTINCT key prefixes and DISTINCT credential
   names (:data:`STORE_IDENTITIES` — the single upstream definition of all
   five; ``aivo_ml.corpus.release_families`` re-exports the fifth).
   :func:`store_separation_issues` proves nothing is shared;
   :func:`validate_evaluation_key` refuses a key outside the evaluation
   prefix or with a mutable segment; :class:`LocalEvaluationStore` is the
   access-controlled, write-once, content-addressed store abstraction the
   holdout and benchmark tooling writes through — a training principal
   cannot read or write it (:class:`CrossStoreRefused`), an ``ro``
   principal cannot write, and a key from another store is refused even
   under the evaluation principal. The RunPod object-store layout
   (``infra/runpod/aivo_runpod/config.py``, CC-03) keeps its four model
   principals; the evaluation classes here are ADDITIONAL and disjoint.

2. **Registry manifests** (``ml/evals/registry/``): suite version records,
   public-benchmark entries, private-holdout SPECS and the store
   separation document. They carry digests, identities and rights state —
   never questions, answers, rubrics or holdout items
   (:func:`aivo_ml.evals.fingerprints.content_field_leaks` fails closed on
   any content-shaped key). A benchmark is ADMITTED only when its training-
   source card is a decided, unrevoked ``EVALUATION_ONLY`` card AND its
   fingerprint index is registered; until then the entry is a candidate.
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from aivo_ml.evals.fingerprints import FingerprintKey, SourceFamilyRule, content_field_leaks

STORE_KINDS: tuple[str, ...] = (
    "training",
    "generation",
    "retrieval",
    "evaluation",
    "interaction_research",
)
STORE_ACCESS: tuple[str, ...] = ("rw", "ro")

#: Segments that would make a key mutable — refused everywhere (as in CC-03).
MUTABLE_SEGMENTS: frozenset[str] = frozenset(
    {"latest", "current", "main", "head", "master", "newest", "stable", "dev", "tmp"}
)

_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
_SEGMENT_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._@+-]{0,127}$")
_TEMPLATE_VAR_RE = re.compile(r"\{([a-z0-9_]+)\}")


@dataclass(frozen=True)
class StoreIdentity:
    """One store's identity: who may touch it, where its keys live, which
    credential NAMES it holds (values are never in code)."""

    kind: str
    principal_rw: str
    principal_ro: str | None
    key_prefixes: tuple[str, ...]
    credential_env: tuple[str, ...]
    signing_key_env_pattern: str | None
    purpose: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "kind": self.kind,
            "principalRw": self.principal_rw,
            "principalRo": self.principal_ro,
            "keyPrefixes": list(self.key_prefixes),
            "credentialEnv": list(self.credential_env),
            "signingKeyEnvPattern": self.signing_key_env_pattern,
            "purpose": self.purpose,
        }


STORE_IDENTITIES: dict[str, StoreIdentity] = {
    "training": StoreIdentity(
        kind="training",
        principal_rw="aivo-model-training-rw",
        principal_ro=None,
        key_prefixes=(
            "raw-sources/",
            "released-shards/",
            "checkpoints/",
            "adapters/",
            "export-bundles/",
        ),
        credential_env=(
            "AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY",
            "AIVO_TRAINING_OBJECT_STORE_SECRET_KEY",
        ),
        signing_key_env_pattern="AIVO_TRAINING_RECEIPT_KEY_V<N>",
        purpose="released training shards, raw rights-gated sources, checkpoints, adapters, "
        "export bundles (CC-03 layout)",
    ),
    "generation": StoreIdentity(
        kind="generation",
        principal_rw="aivo-synthetic-generation-rw",
        principal_ro=None,
        key_prefixes=("synthetic-generation/",),
        credential_env=(
            "AIVO_GENERATION_OBJECT_STORE_ACCESS_KEY",
            "AIVO_GENERATION_OBJECT_STORE_SECRET_KEY",
        ),
        signing_key_env_pattern=None,
        purpose="teacher-model prompts, generation batches and review queues (CC-27); "
        "prompt payloads pass the contamination firewall before any teacher call",
    ),
    "retrieval": StoreIdentity(
        kind="retrieval",
        principal_rw="aivo-retrieval-index-rw",
        principal_ro="aivo-retrieval-index-ro",
        key_prefixes=("retrieval-index/",),
        credential_env=(
            "AIVO_RETRIEVAL_OBJECT_STORE_ACCESS_KEY",
            "AIVO_RETRIEVAL_OBJECT_STORE_SECRET_KEY",
        ),
        signing_key_env_pattern=None,
        purpose="REFERENCE_OR_RAG_ONLY documents and their indexes; fingerprinted so "
        "retrieved passages are checked against the evaluation index",
    ),
    "evaluation": StoreIdentity(
        kind="evaluation",
        principal_rw="aivo-evaluation-registry-rw",
        principal_ro="aivo-evaluation-registry-ro",
        key_prefixes=("evaluation/",),
        credential_env=(
            "AIVO_EVALUATION_OBJECT_STORE_ACCESS_KEY",
            "AIVO_EVALUATION_OBJECT_STORE_SECRET_KEY",
        ),
        signing_key_env_pattern="AIVO_EVALUATION_SUITE_KEY_V<N>",
        purpose="public benchmark items (redistribution-restricted), private AIVO holdouts, "
        "suite manifests, keyed fingerprint indexes (AIVO_EVALUATION_FINGERPRINT_KEY_V<N> is "
        "held by this principal and the firewall runtime only), isolated attack assets "
        "(canaries), contamination reports",
    ),
    "interaction_research": StoreIdentity(
        kind="interaction_research",
        principal_rw="aivo-interaction-research-rw",
        principal_ro="aivo-interaction-research-ro",
        key_prefixes=("interaction-research/",),
        credential_env=(
            "AIVO_INTERACTION_OBJECT_STORE_ACCESS_KEY",
            "AIVO_INTERACTION_OBJECT_STORE_SECRET_KEY",
        ),
        signing_key_env_pattern=None,
        purpose="de-identified learner interaction research store (aivo-kt / aivo-policy "
        "event sequences and logged policy decisions, CC-28; opaque surrogates only, no "
        "free text); never a training, generation, retrieval or evaluation store",
    ),
}

#: Evaluation object classes: every key embeds a content digest, is
#: write-once and lives under the evaluation prefix.
EVALUATION_OBJECT_CLASSES: dict[str, str] = {
    "public-benchmarks": "evaluation/public-benchmarks/{benchmark_id}/{version}/{sha256}/{filename}",
    "private-holdouts": "evaluation/private-holdouts/{holdout_set_id}/{sha256}/{filename}",
    "suite-manifests": "evaluation/suites/{suite_id}/{version}/{sha256}.json",
    "fingerprint-indexes": "evaluation/fingerprints/{index_id}/{sha256}.json",
    "attack-assets": "evaluation/attack-assets/{asset_id}/{sha256}/{filename}",
    "contamination-reports": "evaluation/contamination-reports/{subject_kind}/{sha256}.json",
}

#: The only object class a canary may live under.
CANARY_OBJECT_CLASS = "attack-assets"


def store_separation_issues(identities: dict[str, StoreIdentity] | None = None) -> list[str]:
    """Prove that no principal, prefix or credential name is shared and that
    no store's prefix nests inside another's."""
    stores = identities if identities is not None else STORE_IDENTITIES
    issues: list[str] = []
    if set(stores) != set(STORE_KINDS):
        issues.append(f"store-kinds-mismatch:{sorted(stores)}")
    principals: dict[str, str] = {}
    prefixes: dict[str, str] = {}
    envs: dict[str, str] = {}
    signing: dict[str, str] = {}
    for kind, identity in stores.items():
        if identity.kind != kind:
            issues.append(f"{kind}:identity-kind-mismatch:{identity.kind}")
        for principal in (identity.principal_rw, identity.principal_ro):
            if principal is None:
                continue
            if principal in principals and principals[principal] != kind:
                issues.append(f"shared-principal:{principal}:{principals[principal]}+{kind}")
            principals[principal] = kind
        if identity.principal_ro == identity.principal_rw:
            issues.append(f"{kind}:ro-principal-equals-rw-principal")
        for prefix in identity.key_prefixes:
            if not prefix.endswith("/") or prefix.startswith("/"):
                issues.append(f"{kind}:prefix-shape:{prefix}")
            if prefix in prefixes and prefixes[prefix] != kind:
                issues.append(f"shared-prefix:{prefix}:{prefixes[prefix]}+{kind}")
            prefixes[prefix] = kind
        for env in identity.credential_env:
            if env in envs and envs[env] != kind:
                issues.append(f"shared-credential-name:{env}:{envs[env]}+{kind}")
            envs[env] = kind
        if identity.signing_key_env_pattern:
            pattern = identity.signing_key_env_pattern
            if pattern in signing and signing[pattern] != kind:
                issues.append(f"shared-signing-key:{pattern}:{signing[pattern]}+{kind}")
            signing[pattern] = kind
    for prefix, kind in prefixes.items():
        for other, other_kind in prefixes.items():
            if kind != other_kind and other.startswith(prefix):
                issues.append(f"nested-prefix:{other}({other_kind})-under-{prefix}({kind})")
    for name, template in EVALUATION_OBJECT_CLASSES.items():
        if not template.startswith("evaluation/"):
            issues.append(f"evaluation-class-outside-prefix:{name}")
        if "{sha256}" not in template:
            issues.append(f"evaluation-class-not-content-addressed:{name}")
    return issues


def store_kind_for_key(key: str) -> str | None:
    """Which store a key belongs to by prefix; None when it belongs to none."""
    for kind, identity in STORE_IDENTITIES.items():
        if any(key.startswith(prefix) for prefix in identity.key_prefixes):
            return kind
    return None


def _class_pattern(template: str) -> str:
    """Anchored regex for a key-class template: literals escaped, every
    ``{var}`` one non-empty path segment."""
    parts = re.split(r"(\{[a-z0-9_]+\})", template)
    body = "".join("[^/]+" if _TEMPLATE_VAR_RE.fullmatch(p) else re.escape(p) for p in parts)
    return f"^{body}$"


def validate_evaluation_key(key: str, object_class: str | None = None) -> list[str]:
    """Every problem with an evaluation object key (issue-list convention)."""
    issues: list[str] = []
    if not key or key != key.strip() or "\\" in key or ".." in key.split("/"):
        issues.append("key-shape")
        return issues
    kind = store_kind_for_key(key)
    if kind != "evaluation":
        issues.append(f"key-outside-evaluation-store:{kind or 'none'}")
        return issues
    segments = key.split("/")
    for segment in segments:
        if not _SEGMENT_RE.match(segment):
            issues.append(f"segment-shape:{segment!r}")
        if segment.casefold() in MUTABLE_SEGMENTS:
            issues.append(f"mutable-segment:{segment}")
    if not any(_SHA256_RE.match(s) or _SHA256_RE.match(s.removesuffix(".json")) for s in segments):
        issues.append("no-content-digest-in-key")
    if object_class is not None:
        template = EVALUATION_OBJECT_CLASSES.get(object_class)
        if template is None:
            issues.append(f"unknown-object-class:{object_class}")
        elif not re.match(_class_pattern(template), key):
            issues.append(f"key-not-in-class:{object_class}")
    return issues


def key_digest(key: str) -> str | None:
    """The sha256 embedded in an evaluation key, if any."""
    for segment in key.split("/"):
        candidate = segment.removesuffix(".json")
        if _SHA256_RE.match(candidate):
            return candidate
    return None


def evaluation_key(object_class: str, **fields: str) -> str:
    """Render a key for an evaluation object class; validates the result."""
    template = EVALUATION_OBJECT_CLASSES.get(object_class)
    if template is None:
        raise ValueError(f"unknown evaluation object class {object_class!r}")
    missing = [v for v in _TEMPLATE_VAR_RE.findall(template) if v not in fields]
    if missing:
        raise ValueError(f"{object_class}: missing key fields {missing}")
    key = template.format(**fields)
    issues = validate_evaluation_key(key, object_class)
    if issues:
        raise ValueError(f"{object_class}: invalid key {key!r}: {issues}")
    return key


# ── Principals and the local store ──────────────────────────────────────


class CrossStoreRefused(PermissionError):
    """A principal of one store touched another store's keys, or a read-only
    principal tried to write. Structural, never a warning."""


@dataclass(frozen=True)
class StorePrincipal:
    principal_id: str
    kind: str
    access: str

    def __post_init__(self) -> None:
        if self.kind not in STORE_KINDS:
            raise ValueError(f"unknown store kind {self.kind!r}")
        if self.access not in STORE_ACCESS:
            raise ValueError(f"unknown access {self.access!r}")
        identity = STORE_IDENTITIES[self.kind]
        expected = identity.principal_rw if self.access == "rw" else identity.principal_ro
        if expected is None or self.principal_id != expected:
            raise ValueError(
                f"principal {self.principal_id!r} is not the {self.access} principal of the "
                f"{self.kind} store"
            )


def principal_for(kind: str, access: str = "rw") -> StorePrincipal:
    identity = STORE_IDENTITIES[kind]
    principal = identity.principal_rw if access == "rw" else identity.principal_ro
    if principal is None:
        raise ValueError(f"the {kind} store has no {access} principal")
    return StorePrincipal(principal, kind, access)


class LocalEvaluationStore:
    """Filesystem-backed evaluation object store with the real store's rules.

    Used by tests and by the offline CLI against a directory that is NEVER
    inside the repository. Rules (each a refusal, not a log line):

    * only an ``evaluation`` principal may read or write; ``ro`` cannot write;
    * every key must validate (:func:`validate_evaluation_key`) — a key of
      another store is :class:`CrossStoreRefused`, not merely invalid;
    * the digest embedded in the key must equal the bytes' SHA-256;
    * write-once: a re-put with identical bytes is a no-op, different bytes
      are refused; ``get`` verifies the digest of what it read — a mismatch
      is refused and audited (``tamper-detected``) and the object is LEFT
      IN PLACE: a reader, the ``ro`` principal included, never deletes;
      only the ``rw`` principal may :meth:`quarantine` a tampered object
      (an intact object can never be removed);
    * a canary object may only live under the ``attack-assets`` class.
    """

    def __init__(self, root: Path) -> None:
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)
        self.audit: list[dict[str, str]] = []

    def _authorize(self, principal: StorePrincipal, write: bool, key: str) -> None:
        if principal.kind != "evaluation":
            raise CrossStoreRefused(
                f"principal {principal.principal_id} ({principal.kind} store) may not access "
                f"the evaluation store"
            )
        if write and principal.access != "rw":
            raise CrossStoreRefused(f"{principal.principal_id} is read-only")
        kind = store_kind_for_key(key)
        if kind != "evaluation":
            raise CrossStoreRefused(
                f"key {key!r} belongs to the {kind or 'unknown'} store, not the evaluation store"
            )
        issues = validate_evaluation_key(key)
        if issues:
            raise ValueError(f"invalid evaluation key {key!r}: {issues}")

    def _path(self, key: str) -> Path:
        return self.root / Path(*key.split("/"))

    def put(
        self,
        principal: StorePrincipal,
        key: str,
        data: bytes,
        *,
        object_class: str | None = None,
        is_canary: bool = False,
    ) -> str:
        self._authorize(principal, True, key)
        if object_class is not None:
            issues = validate_evaluation_key(key, object_class)
            if issues:
                raise ValueError(f"key {key!r} not in class {object_class}: {issues}")
        if is_canary and object_class != CANARY_OBJECT_CLASS:
            raise ValueError(
                f"canary content may only be stored under {CANARY_OBJECT_CLASS!r} "
                f"(got {object_class!r})"
            )
        digest = hashlib.sha256(data).hexdigest()
        embedded = key_digest(key)
        if embedded != digest:
            raise ValueError(f"key digest {embedded} does not match content digest {digest}")
        path = self._path(key)
        if path.exists():
            if path.read_bytes() == data:
                self.audit.append(
                    {"op": "put-idempotent", "key": key, "principal": principal.principal_id}
                )
                return digest
            raise ValueError(f"write-once violation: {key!r} exists with different bytes")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        self.audit.append({"op": "put", "key": key, "principal": principal.principal_id})
        return digest

    def get(self, principal: StorePrincipal, key: str) -> bytes:
        self._authorize(principal, False, key)
        path = self._path(key)
        if not path.is_file():
            raise FileNotFoundError(key)
        data = path.read_bytes()
        if hashlib.sha256(data).hexdigest() != key_digest(key):
            self.audit.append(
                {"op": "tamper-detected", "key": key, "principal": principal.principal_id}
            )
            raise ValueError(
                f"digest mismatch on read of {key!r}: refused; the object is left in place "
                "(only the rw principal may quarantine it)"
            )
        self.audit.append({"op": "get", "key": key, "principal": principal.principal_id})
        return data

    def quarantine(self, principal: StorePrincipal, key: str) -> str:
        """Move a TAMPERED object (digest mismatch) out of the key namespace
        into ``.quarantine/`` — the ``rw`` principal only. An intact object
        is never removed (write-once store). Returns the observed digest."""
        self._authorize(principal, True, key)
        path = self._path(key)
        if not path.is_file():
            raise FileNotFoundError(key)
        observed = hashlib.sha256(path.read_bytes()).hexdigest()
        if observed == key_digest(key):
            raise ValueError(
                f"{key!r} is intact; a write-once store never removes an intact object"
            )
        target = self.root / ".quarantine" / Path(*key.split("/"))
        target.parent.mkdir(parents=True, exist_ok=True)
        path.replace(target)
        self.audit.append(
            {
                "op": "quarantine",
                "key": key,
                "principal": principal.principal_id,
                "observedSha256": observed,
            }
        )
        return observed

    def exists(self, principal: StorePrincipal, key: str) -> bool:
        self._authorize(principal, False, key)
        return self._path(key).is_file()

    def list_keys(self, principal: StorePrincipal, prefix: str) -> list[str]:
        self._authorize(principal, False, prefix.rstrip("/") + "/x/" + "0" * 64)
        base = self._path(prefix)
        if not base.exists():
            return []
        return sorted(p.relative_to(self.root).as_posix() for p in base.rglob("*") if p.is_file())


# ── The committed store-separation document ─────────────────────────────


def stores_config_document() -> dict[str, Any]:
    """The canonical ``ml/evals/registry/stores.json`` body (parity-checked)."""
    return {
        "recordKind": "store-separation",
        "version": 1,
        "$comment": "Distinct identities and access paths for the training, generation, "
        "retrieval, evaluation and interaction-research stores. Parity with "
        "aivo_ml.evals.registry.STORE_IDENTITIES is enforced by stores_config_issues(); "
        "credential values never appear anywhere.",
        "stores": {kind: STORE_IDENTITIES[kind].to_dict() for kind in STORE_KINDS},
        "evaluationObjectClasses": dict(EVALUATION_OBJECT_CLASSES),
        "canaryObjectClass": CANARY_OBJECT_CLASS,
        "mutableSegmentsRefused": sorted(MUTABLE_SEGMENTS),
    }


def stores_config_issues(document: dict[str, Any]) -> list[str]:
    issues: list[str] = []
    expected = stores_config_document()
    for key in ("stores", "evaluationObjectClasses", "canaryObjectClass", "mutableSegmentsRefused"):
        if document.get(key) != expected[key]:
            issues.append(f"stores-config-drift:{key}")
    if document.get("recordKind") != "store-separation":
        issues.append("stores-config-record-kind")
    return issues


# ── Registry manifests ──────────────────────────────────────────────────

REGISTRY_RECORD_KINDS: tuple[str, ...] = (
    "evaluation-suite-version",
    "public-benchmark",
    "private-holdout-spec",
    "store-separation",
)
SUITE_STATUSES: tuple[str, ...] = ("registered", "superseded", "revoked")
ITEM_BANK_KINDS: tuple[str, ...] = (
    "committed-probes",
    "synthetic-seed",
    "public-benchmark",
    "private-holdout",
)
BENCHMARK_ADMISSION_STATES: tuple[str, ...] = (
    "candidate",
    "awaiting_rights_decision",
    "admitted",
    "rejected",
)
#: What a registry entry may RECOMMEND to the human rights reviewer.
#: ``TRAINING_CANDIDATE`` is deliberately absent: a benchmark is never a
#: training candidate, whatever its wrapper licence says.
RECOMMENDED_DECISIONS: tuple[str, ...] = ("EVALUATION_ONLY", "HOLD_RIGHTS_UNCLEAR", "REJECTED")
RIGHTS_TRI_STATE: tuple[str, ...] = ("permitted", "prohibited", "unclear")
PRESENCE_TRI_STATE: tuple[str, ...] = ("none", "possible", "present")
CITATION_STATES: tuple[str, ...] = ("required", "recommended", "not_required")

SUITE_RECORD_REQUIRED: tuple[str, ...] = (
    "recordKind",
    "suiteId",
    "version",
    "suiteDigest",
    "itemSetDigest",
    "rubricDigest",
    "evaluatorDigest",
    "evaluatorFiles",
    "itemBankKind",
    "status",
    "signature",
)
BENCHMARK_ENTRY_REQUIRED: tuple[str, ...] = (
    "recordKind",
    "benchmarkId",
    "displayName",
    "exactVersion",
    "publisher",
    "sourceCardId",
    "sourceCardVersion",
    "sourceCardPath",
    "licenceIdentifier",
    "itemLevelRights",
    "citation",
    "storeKeyTemplate",
    "fingerprintIndexDigest",
    "fingerprintKeyId",
    "admissionState",
    "recommendedDecision",
)
HOLDOUT_SPEC_REQUIRED: tuple[str, ...] = (
    "recordKind",
    "holdoutSetId",
    "version",
    "specDigest",
    "tutors",
    "domains",
    "dimensions",
    "curricula",
    "minItemsPerCell",
    "authoringRoles",
    "storeKeyTemplate",
    "fingerprintIndexDigest",
    "fingerprintKeyId",
    "status",
)
SOURCE_FAMILY_MATCH_RULES: tuple[str, ...] = ("segment", "exact")

_ID_RE = re.compile(r"^[a-z0-9][a-z0-9._:-]{1,63}$")


def _digest_ok(value: Any, allow_null: bool = False) -> bool:
    if value is None:
        return allow_null
    return isinstance(value, str) and bool(_DIGEST_RE.match(value))


def _fingerprint_index_issues(record: dict[str, Any]) -> list[str]:
    """A registered fingerprint index must be KEYED: a digest without a
    key id would describe an unkeyed (brute-forceable) index."""
    issues: list[str] = []
    key_id = record.get("fingerprintKeyId")
    if key_id is not None and not FingerprintKey.valid_id(key_id):
        issues.append("fingerprintKeyId:invalid")
    if record.get("fingerprintIndexDigest") is not None and key_id is None:
        issues.append("fingerprint-index-registered-without-key-id")
    return issues


def family_rule_for_entry(entry: dict[str, Any]) -> SourceFamilyRule:
    """The :class:`SourceFamilyRule` a benchmark entry declares
    (``sourceFamilyMatch`` / ``sourceFamilyAliases``; default ``segment``)."""
    return SourceFamilyRule(
        family=str(entry.get("benchmarkId", "")),
        match=str(entry.get("sourceFamilyMatch") or "segment"),
        aliases=tuple(str(a) for a in (entry.get("sourceFamilyAliases") or ())),
    )


def _family_rule_issues(entry: dict[str, Any]) -> list[str]:
    issues: list[str] = []
    match = entry.get("sourceFamilyMatch")
    if match is not None and match not in SOURCE_FAMILY_MATCH_RULES:
        issues.append(f"sourceFamilyMatch:{match!r}")
    aliases = entry.get("sourceFamilyAliases")
    if aliases is not None and not isinstance(aliases, list):
        issues.append("sourceFamilyAliases:shape")
    if not issues and _ID_RE.match(str(entry.get("benchmarkId", ""))):
        try:
            family_rule_for_entry(entry)
        except ValueError as exc:
            issues.append(f"sourceFamilyRule:{exc}")
    return issues


def suite_record_issues(record: dict[str, Any]) -> list[str]:
    issues = [f"missing:{k}" for k in SUITE_RECORD_REQUIRED if k not in record]
    if record.get("recordKind") != "evaluation-suite-version":
        issues.append("recordKind")
    for key in ("suiteDigest", "itemSetDigest", "rubricDigest", "evaluatorDigest"):
        if key in record and not _digest_ok(record[key]):
            issues.append(f"invalid-digest:{key}")
    version = str(record.get("version", ""))
    suite_id = str(record.get("suiteId", ""))
    if suite_id and not version.startswith(f"{suite_id}/"):
        issues.append("version-must-be-<suiteId>/<semver>")
    if record.get("status") not in SUITE_STATUSES:
        issues.append(f"status:{record.get('status')!r}")
    if record.get("itemBankKind") not in ITEM_BANK_KINDS:
        issues.append(f"itemBankKind:{record.get('itemBankKind')!r}")
    files = record.get("evaluatorFiles")
    if not isinstance(files, dict) or not files:
        issues.append("evaluatorFiles:empty")
    elif not all(_digest_ok(v) for v in files.values()):
        issues.append("evaluatorFiles:invalid-digest")
    signature = record.get("signature")
    if signature is not None and not isinstance(signature, dict):
        issues.append("signature:shape")
    issues.extend(f"content-field:{p}" for p in content_field_leaks(record))
    return issues


def benchmark_entry_issues(entry: dict[str, Any]) -> list[str]:
    issues = [f"missing:{k}" for k in BENCHMARK_ENTRY_REQUIRED if k not in entry]
    if entry.get("recordKind") != "public-benchmark":
        issues.append("recordKind")
    if not _ID_RE.match(str(entry.get("benchmarkId", ""))):
        issues.append("benchmarkId:shape")
    if entry.get("admissionState") not in BENCHMARK_ADMISSION_STATES:
        issues.append(f"admissionState:{entry.get('admissionState')!r}")
    if not _digest_ok(entry.get("fingerprintIndexDigest"), allow_null=True):
        issues.append("fingerprintIndexDigest:invalid")
    if entry.get("admissionState") == "admitted" and entry.get("fingerprintIndexDigest") is None:
        issues.append("admitted-without-fingerprint-index")
    issues.extend(_fingerprint_index_issues(entry))
    issues.extend(_family_rule_issues(entry))
    rights = entry.get("itemLevelRights")
    if not isinstance(rights, dict):
        issues.append("itemLevelRights:shape")
    else:
        for key in ("evaluationUse", "redistribution", "commercialUse"):
            if rights.get(key) not in RIGHTS_TRI_STATE:
                issues.append(f"itemLevelRights.{key}:{rights.get(key)!r}")
        if rights.get("privacy") not in PRESENCE_TRI_STATE:
            issues.append(f"itemLevelRights.privacy:{rights.get('privacy')!r}")
        if rights.get("citation") not in CITATION_STATES:
            issues.append(f"itemLevelRights.citation:{rights.get('citation')!r}")
    template = str(entry.get("storeKeyTemplate", ""))
    if template != EVALUATION_OBJECT_CLASSES["public-benchmarks"].replace(
        "{benchmark_id}", str(entry.get("benchmarkId", ""))
    ):
        issues.append("storeKeyTemplate:not-the-public-benchmark-class")
    if entry.get("recommendedDecision") not in RECOMMENDED_DECISIONS:
        # A benchmark may be recommended for evaluation, held for rights
        # review or rejected — never recommended for training.
        issues.append(f"recommendedDecision:{entry.get('recommendedDecision')!r}")
    issues.extend(f"content-field:{p}" for p in content_field_leaks(entry))
    return issues


def holdout_spec_issues(spec: dict[str, Any]) -> list[str]:
    issues = [f"missing:{k}" for k in HOLDOUT_SPEC_REQUIRED if k not in spec]
    if spec.get("recordKind") != "private-holdout-spec":
        issues.append("recordKind")
    if not _digest_ok(spec.get("specDigest")):
        issues.append("specDigest:invalid")
    if not _digest_ok(spec.get("fingerprintIndexDigest"), allow_null=True):
        issues.append("fingerprintIndexDigest:invalid")
    issues.extend(_fingerprint_index_issues(spec))
    if spec.get("status") not in ("HOLD", "PASS", "BLOCKED_REAL_ENV"):
        issues.append(f"status:{spec.get('status')!r}")
    template = str(spec.get("storeKeyTemplate", ""))
    if template != EVALUATION_OBJECT_CLASSES["private-holdouts"]:
        issues.append("storeKeyTemplate:not-the-private-holdout-class")
    issues.extend(f"content-field:{p}" for p in content_field_leaks(spec))
    return issues


def benchmark_admission_blockers(
    entry: dict[str, Any],
    card_state: str | None,
    card_classification: str | None,
    card_revoked: bool = False,
) -> list[str]:
    """Why a benchmark may NOT be admitted to the evaluation registry now.

    Only a decided, unrevoked ``EVALUATION_ONLY`` card admits; any other
    classification — including ``TRAINING_CANDIDATE`` — is refused, because
    a benchmark that may be trained on is not a benchmark.
    """
    blockers = [f"entry-invalid:{i}" for i in benchmark_entry_issues(entry)]
    if card_revoked:
        blockers.append("source-card-revoked")
    if card_state != "decided":
        blockers.append(f"source-card-not-decided:{card_state or 'none'}")
    if card_classification != "EVALUATION_ONLY":
        blockers.append(f"source-card-classification-not-evaluation-only:{card_classification}")
    if entry.get("fingerprintIndexDigest") is None:
        blockers.append("fingerprint-index-not-registered")
    return blockers


def default_registry_dir() -> Path:
    return Path(__file__).resolve().parents[3] / "evals" / "registry"


def registered_fingerprint_indexes(
    registry: EvaluationRegistry | None = None,
) -> list[dict[str, Any]]:
    """Every fingerprint index the committed registry REGISTERS: admitted
    public benchmarks and holdout sets that carry a registered index digest
    (ids, digests and key ids — never content).

    The release gate consults this when it is handed no ``evaluation_index``:
    with nothing registered the registered-index screen is honestly
    ``NOT_APPLICABLE`` (there is nothing to screen against, and the report
    says so); with anything registered a training release that was not
    screened against it is ``HOLD`` and refused — the caller must load the
    registered indexes from the evaluation store and pass them.
    """
    loaded = registry if registry is not None else EvaluationRegistry.load()
    out: list[dict[str, Any]] = []
    for benchmark_id, entry in sorted(loaded.benchmarks.items()):
        if entry.get("admissionState") == "admitted" and entry.get("fingerprintIndexDigest"):
            out.append(
                {
                    "id": benchmark_id,
                    "kind": "public-benchmark",
                    "indexDigest": entry.get("fingerprintIndexDigest"),
                    "fingerprintKeyId": entry.get("fingerprintKeyId"),
                }
            )
    for holdout_set_id, spec in sorted(loaded.holdout_specs.items()):
        if spec.get("fingerprintIndexDigest"):
            out.append(
                {
                    "id": holdout_set_id,
                    "kind": "private-holdout-set",
                    "indexDigest": spec.get("fingerprintIndexDigest"),
                    "fingerprintKeyId": spec.get("fingerprintKeyId"),
                }
            )
    return out


#: Classifications a source-card decision may NOT give a registered benchmark.
_TRAINING_GRANT_CLASSIFICATIONS: tuple[str, ...] = (
    "TRAINING_CANDIDATE",
    "KT_POLICY_RESEARCH_CANDIDATE",
)


def evaluation_only_source_blockers(
    source_id: str,
    classification: str,
    registry: EvaluationRegistry | None = None,
) -> list[str]:
    """Twin of :func:`benchmark_admission_blockers` on the SOURCE-CARD side.

    A training-source card whose ``sourceId`` is registered as a public
    benchmark in the evaluation registry can never be decided
    ``TRAINING_CANDIDATE`` (or any other training grant), whatever its
    wrapper licence says: a benchmark that may be trained on is not a
    benchmark. The source-card ledger's ``decision_blockers`` consults this
    before a grant-like decision is signed.
    """
    if classification not in _TRAINING_GRANT_CLASSIFICATIONS:
        return []
    loaded = registry if registry is not None else EvaluationRegistry.load()
    for benchmark_id, entry in sorted(loaded.benchmarks.items()):
        if str(entry.get("sourceCardId", "")) == source_id:
            return [
                "evaluation-registry:benchmark-source-never-a-training-grant:"
                f"{source_id}:{benchmark_id}:{classification}"
            ]
    return []


@dataclass
class EvaluationRegistry:
    """Loaded, validated registry manifests."""

    root: Path
    suites: dict[str, dict[str, Any]]
    benchmarks: dict[str, dict[str, Any]]
    holdout_specs: dict[str, dict[str, Any]]
    stores: dict[str, Any] | None
    issues: list[str]

    @classmethod
    def load(cls, root: Path | None = None) -> EvaluationRegistry:
        base = Path(root) if root is not None else default_registry_dir()
        suites: dict[str, dict[str, Any]] = {}
        benchmarks: dict[str, dict[str, Any]] = {}
        holdouts: dict[str, dict[str, Any]] = {}
        stores: dict[str, Any] | None = None
        issues: list[str] = []
        if not base.is_dir():
            return cls(base, suites, benchmarks, holdouts, stores, [f"registry-dir-missing:{base}"])
        for file in sorted(base.rglob("*.json")):
            rel = file.relative_to(base).as_posix()
            try:
                doc = json.loads(file.read_text(encoding="utf-8"))
            except json.JSONDecodeError as exc:
                issues.append(f"{rel}:json:{exc}")
                continue
            if not isinstance(doc, dict):
                issues.append(f"{rel}:not-an-object")
                continue
            kind = doc.get("recordKind")
            if kind == "evaluation-suite-version":
                problems = suite_record_issues(doc)
                key = str(doc.get("version"))
                if key in suites:
                    problems.append("duplicate-suite-version")
                suites[key] = doc
            elif kind == "public-benchmark":
                problems = benchmark_entry_issues(doc)
                key = str(doc.get("benchmarkId"))
                if key in benchmarks:
                    problems.append("duplicate-benchmark")
                benchmarks[key] = doc
            elif kind == "private-holdout-spec":
                problems = holdout_spec_issues(doc)
                key = str(doc.get("holdoutSetId"))
                if key in holdouts:
                    problems.append("duplicate-holdout-spec")
                holdouts[key] = doc
            elif kind == "store-separation":
                problems = stores_config_issues(doc)
                if stores is not None:
                    problems.append("duplicate-stores-config")
                stores = doc
            else:
                problems = [f"unknown-record-kind:{kind!r}"]
            issues.extend(f"{rel}:{p}" for p in problems)
        if stores is None:
            issues.append("stores.json:missing")
        for version, record in suites.items():
            previous = record.get("supersedes")
            if (
                previous is not None
                and previous not in suites
                and not str(previous).startswith(str(record.get("suiteId", "")) + "/")
            ):
                issues.append(f"{version}:supersedes-another-suite:{previous}")
            derived_from = record.get("derivedFromCodeSuite")
            if derived_from is not None and derived_from == version:
                issues.append(f"{version}:derived-from-itself")
        issues.extend(store_separation_issues())
        return cls(base, suites, benchmarks, holdouts, stores, issues)

    def superseded_versions(self) -> set[str]:
        """Versions another registered record names in ``supersedes``. The
        superseded record itself is never edited (its signature stays
        valid); the registry derives the state."""
        return {
            str(record["supersedes"])
            for record in self.suites.values()
            if record.get("supersedes") is not None and record.get("status") == "registered"
        }

    def effective_status(self, version: str) -> str | None:
        record = self.suites.get(version)
        if record is None:
            return None
        if record.get("status") == "registered" and version in self.superseded_versions():
            return "superseded"
        return str(record.get("status"))

    def family_rules(self) -> dict[str, SourceFamilyRule]:
        """Every benchmark's source-family rule (for the firewall index)."""
        rules: dict[str, SourceFamilyRule] = {}
        for benchmark_id, entry in self.benchmarks.items():
            try:
                rules[benchmark_id] = family_rule_for_entry(entry)
            except ValueError:
                continue  # already reported as an issue by benchmark_entry_issues
        return rules

    def digest(self) -> str:
        body = {
            "suites": self.suites,
            "benchmarks": self.benchmarks,
            "holdoutSpecs": self.holdout_specs,
            "stores": self.stores,
        }
        canonical = json.dumps(body, sort_keys=True, separators=(",", ":"))
        return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    def summary(self) -> dict[str, Any]:
        return {
            "root": str(self.root),
            "registryDigest": self.digest(),
            "suites": sorted(self.suites),
            "signedSuites": sorted(v for v, r in self.suites.items() if r.get("signature")),
            "supersededSuites": sorted(self.superseded_versions() & set(self.suites)),
            "benchmarks": {
                k: {
                    "admissionState": v.get("admissionState"),
                    "licenceIdentifier": v.get("licenceIdentifier"),
                    "recommendedDecision": v.get("recommendedDecision"),
                    "fingerprintKeyId": v.get("fingerprintKeyId"),
                    "sourceFamilyMatch": v.get("sourceFamilyMatch") or "segment",
                }
                for k, v in sorted(self.benchmarks.items())
            },
            "holdoutSpecs": {
                k: {"status": v.get("status"), "cells": v.get("cellCount")}
                for k, v in sorted(self.holdout_specs.items())
            },
            "issues": list(self.issues),
        }

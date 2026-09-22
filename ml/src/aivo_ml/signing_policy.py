"""Versioned signing policy — current authority vs historical verification (C10).

The program signs receipts, approvals and evidence with HMAC-SHA256 under
versioned keyrings (``AIVO_TRAINING_RECEIPT_KEY_V<N>`` and friends). Until
this module the only policy was *implicit*: ``keyring_from_env`` signed with
``max(keys)`` and every present version verified. That made the workflow's
``KEY_V1``-only preflight silently wrong after two rotations, and it gave no
place to say "V3 is compromised: verify old records, never sign again".

``ml/approvals/signing-policy.json`` (``aivo.signing-policy/1``) is that
place. It carries NAMES, versions and dates only — never key material — and
this module turns it into a :class:`aivo_ml.receipts.SigningKeyring` whose
``active_version`` is the POLICY's active version, not the highest key that
happens to be in the environment.

Two things are kept deliberately separate:

* **Current signing authority** — exactly one ``activeVersion`` per keyring.
  A missing active key in real execution is a violation, never a fallback
  to an older key.
* **Historical verification** — ``verifyOnlyVersions`` and
  ``retiredVersions`` may verify records signed while they were active
  (retired ones only when ``historicalVerification.allowRetiredForVerification``
  says so). They never sign. A signature dated after a version's
  ``verifyOnlySince`` is refused as well.

HONESTY ABOUT HMAC
------------------
An HMAC *verification* key IS a signing key: whoever can verify can also
mint. "Verify-only" is therefore a POLICY fact — enforced here by refusing
to sign with such a version and by projecting each keyring only into the
workloads that need it (``PRINCIPALS`` in ``infra/runpod/aivo_runpod/config.py``:
training holds training keys, serving holds serving keys, the evaluator
holds the suite key) — and NOT a cryptographic one. The recommended next
step for verifier-only consumers is asymmetric ES256 detached signatures
verified by ``services/model-serving-svc/jws_verify.py``; the policy
records that design as ``verifierOnlyDesign.status: not-implemented``.

Diagnostics (:func:`signing_identity_report`) expose version, NAME, presence
and status only — never a value, never a length.

Stdlib-only.
"""

from __future__ import annotations

import json
import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any

from aivo_ml.receipts import SigningKeyring

POLICY_KIND = "aivo.signing-policy/1"
#: ml/approvals/signing-policy.json, relative to this file (ml/src/aivo_ml/).
DEFAULT_POLICY_PATH = Path(__file__).resolve().parents[2] / "approvals" / "signing-policy.json"
EXECUTION_CONTEXTS: tuple[str, ...] = ("real", "ci", "test")
#: Report statuses, in refusal priority order (the first that applies wins).
KEYRING_STATUSES: tuple[str, ...] = (
    "empty",
    "active-absent",
    "retired-only",
    "test-key",
    "short-key",
    "unknown-version",
    "ok",
)
_ENV_PREFIX_RE = re.compile(r"^[A-Z][A-Z0-9_]*_V$")
_VERSION_ENV_RE = re.compile(r"^([A-Z][A-Z0-9_]*_V)(\d+)$")
#: A JSON value under a key shaped like a versioned secret NAME is key material.
_MATERIAL_KEY_RE = re.compile(r"^AIVO_[A-Z0-9_]+_KEY_V\d+$")
_RFC3339_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$"
)


class SigningPolicyViolation(RuntimeError):
    """A real-execution refusal (``<code>:<NAME>``); the message never carries a value."""


class SigningPolicyInvalid(ValueError):
    """The policy document itself is malformed (issue list in ``args[0]``)."""


def _to_instant(value: str) -> datetime | None:
    """RFC3339 (or a bare date, taken as its start) → aware datetime; None if unparseable."""
    text = (value or "").strip()
    if not _RFC3339_RE.match(text):
        return None
    if "T" not in text:
        text += "T00:00:00Z"
    try:
        return datetime.fromisoformat(text.replace("Z", "+00:00"))
    except ValueError:
        return None


@dataclass(frozen=True)
class KeyringPolicy:
    """One keyring's authority (active) and its historical-verification set."""

    name: str
    env_prefix: str
    active_version: int
    verify_only_versions: frozenset[int] = frozenset()
    retired_versions: frozenset[int] = frozenset()
    rotated_at: str | None = None
    principal: str | None = None
    exposure: tuple[str, ...] = ()
    #: version → RFC3339 instant after which a signature under it is refused.
    verify_only_since: Mapping[int, str] = field(default_factory=dict)
    note: str = ""

    def env_name(self, version: int) -> str:
        return f"{self.env_prefix}{version}"

    @property
    def active_env(self) -> str:
        return self.env_name(self.active_version)

    def known_versions(self) -> frozenset[int]:
        return frozenset({self.active_version, *self.verify_only_versions, *self.retired_versions})

    def classify(self, version: int) -> str:
        if version == self.active_version:
            return "active"
        if version in self.verify_only_versions:
            return "verify-only"
        if version in self.retired_versions:
            return "retired"
        return "unknown"

    def versions_in(self, env: Mapping[str, str]) -> dict[int, str]:
        """``version → NAME`` for every non-empty ``<prefix><N>`` in ``env`` (names only)."""
        found: dict[int, str] = {}
        for name, value in env.items():
            match = _VERSION_ENV_RE.match(name)
            if match and match.group(1) == self.env_prefix and value:
                found[int(match.group(2))] = name
        return found


@dataclass(frozen=True)
class SigningPolicy:
    kind: str
    policy_version: int
    keyrings: Mapping[str, KeyringPolicy]
    allow_retired_for_verification: bool = True
    verify_only_refuses_after_cutoff: bool = True
    real_execution_refusals: tuple[str, ...] = ()
    test_key_patterns: tuple[re.Pattern[str], ...] = ()
    minimum_key_length: int = 32
    source_path: str | None = None

    # ── Loading / validation ─────────────────────────────────────────

    @classmethod
    def from_dict(cls, raw: Mapping[str, Any], source_path: str | None = None) -> SigningPolicy:
        issues = validate_policy_document(raw)
        if issues:
            raise SigningPolicyInvalid(issues)
        keyrings: dict[str, KeyringPolicy] = {}
        for name, spec in raw["keyrings"].items():
            since: dict[int, str] = {}
            for entry in spec.get("history") or []:
                if isinstance(entry, dict) and entry.get("verifyOnlySince"):
                    since[int(entry["version"])] = str(entry["verifyOnlySince"])
            keyrings[name] = KeyringPolicy(
                name=name,
                env_prefix=spec["envPrefix"],
                active_version=int(spec["activeVersion"]),
                verify_only_versions=frozenset(int(v) for v in spec.get("verifyOnlyVersions", [])),
                retired_versions=frozenset(int(v) for v in spec.get("retiredVersions", [])),
                rotated_at=spec.get("rotatedAt"),
                principal=spec.get("principal"),
                exposure=tuple(spec.get("exposure") or ()),
                verify_only_since=since,
                note=str(spec.get("note") or ""),
            )
        historical = raw.get("historicalVerification") or {}
        return cls(
            kind=raw["kind"],
            policy_version=int(raw["policyVersion"]),
            keyrings=keyrings,
            allow_retired_for_verification=bool(
                historical.get("allowRetiredForVerification", True)
            ),
            verify_only_refuses_after_cutoff=bool(
                historical.get("verifyOnlyRefusesSignaturesAfterCutoff", True)
            ),
            real_execution_refusals=tuple(raw.get("realExecutionRefusals") or ()),
            test_key_patterns=tuple(re.compile(p) for p in raw.get("testKeyPatterns") or ()),
            minimum_key_length=int(raw.get("minimumKeyLength", 32)),
            source_path=source_path,
        )

    @classmethod
    def load(cls, path: str | Path | None = None) -> SigningPolicy:
        target = Path(path) if path is not None else DEFAULT_POLICY_PATH
        raw = json.loads(target.read_text(encoding="utf-8"))
        return cls.from_dict(raw, source_path=str(target))

    # ── Value classification (the value never leaves this method) ────

    def is_test_key(self, value: str) -> bool:
        return any(p.search(value) for p in self.test_key_patterns)

    def is_short_key(self, value: str) -> bool:
        return len(value) < self.minimum_key_length


def validate_policy_document(raw: Any) -> list[str]:
    """Issue list over the raw policy JSON; empty = valid. Refuses key material."""
    issues: list[str] = []
    if not isinstance(raw, dict):
        return ["policy-not-an-object"]
    if raw.get("kind") != POLICY_KIND:
        issues.append(f"policy-kind:{raw.get('kind')!r}!={POLICY_KIND}")
    policy_version = raw.get("policyVersion")
    if not isinstance(policy_version, int) or policy_version < 1:
        issues.append("policy-version-not-a-positive-int")
    keyrings = raw.get("keyrings")
    if not isinstance(keyrings, dict) or not keyrings:
        issues.append("policy-keyrings-missing")
        keyrings = {}
    for name, spec in keyrings.items():
        if not isinstance(spec, dict):
            issues.append(f"keyring-not-an-object:{name}")
            continue
        prefix = spec.get("envPrefix")
        if not isinstance(prefix, str) or not _ENV_PREFIX_RE.match(prefix):
            issues.append(f"keyring-env-prefix-invalid:{name}")
        active = spec.get("activeVersion")
        if not isinstance(active, int) or active < 1:
            issues.append(f"keyring-active-version-invalid:{name}")
            active = None
        sets: dict[str, set[int]] = {}
        for key in ("verifyOnlyVersions", "retiredVersions"):
            values = spec.get(key, [])
            if not isinstance(values, list) or any(not isinstance(v, int) or v < 1 for v in values):
                issues.append(f"keyring-{key}-invalid:{name}")
                sets[key] = set()
            else:
                sets[key] = set(values)
        overlap = sets["verifyOnlyVersions"] & sets["retiredVersions"]
        if overlap:
            issues.append(f"keyring-version-both-verify-only-and-retired:{name}:{sorted(overlap)}")
        if active is not None and (
            active in sets["verifyOnlyVersions"] or active in sets["retiredVersions"]
        ):
            issues.append(f"keyring-active-version-not-current:{name}:{active}")
        for entry in spec.get("history") or []:
            if not isinstance(entry, dict) or not isinstance(entry.get("version"), int):
                issues.append(f"keyring-history-entry-invalid:{name}")
                continue
            for date_key in ("activeFrom", "verifyOnlySince", "retiredSince"):
                value = entry.get(date_key)
                if value is not None and _to_instant(str(value)) is None:
                    issues.append(
                        f"keyring-history-date-invalid:{name}:{entry['version']}:{date_key}"
                    )
    patterns = raw.get("testKeyPatterns", [])
    if not isinstance(patterns, list):
        issues.append("test-key-patterns-not-a-list")
    else:
        for pattern in patterns:
            try:
                re.compile(str(pattern))
            except re.error:
                issues.append(f"test-key-pattern-invalid:{pattern!r}")
    issues.extend(_key_material_issues(raw, "$"))
    return issues


def _key_material_issues(node: Any, path: str) -> list[str]:
    """A policy must never carry secret VALUES: refuse any string under a
    versioned-secret-shaped key, or any string that looks like a raw hex key."""
    issues: list[str] = []
    if isinstance(node, dict):
        for key, value in node.items():
            if _MATERIAL_KEY_RE.match(str(key)) and isinstance(value, str) and value:
                issues.append(f"policy-contains-key-material:{path}.{key}")
            issues.extend(_key_material_issues(value, f"{path}.{key}"))
    elif isinstance(node, list):
        for i, value in enumerate(node):
            issues.extend(_key_material_issues(value, f"{path}[{i}]"))
    elif isinstance(node, str) and re.fullmatch(r"[0-9a-f]{64,}", node):
        issues.append(f"policy-contains-hex-secret-shaped-value:{path}")
    return issues


# ── Keyring construction under policy ────────────────────────────────


def policy_keyring(
    env: Mapping[str, str] | None,
    keyring_name: str,
    policy: SigningPolicy | None = None,
    execution_context: str = "real",
) -> SigningKeyring | None:
    """Build the keyring the POLICY prescribes from ``env`` (names → values).

    * ``active_version`` is the policy's active version, never ``max(keys)``.
    * ``real`` / ``ci``: a missing active key, a present key whose value
      matches a test pattern (or is shorter than the policy minimum), an
      unknown version, or an active version that the policy also lists as
      verify-only/retired all raise :class:`SigningPolicyViolation` naming
      the env NAME only.
    * ``test``: test-pattern and short keys are allowed; an absent active key
      yields ``None``; unknown versions are left out of the keyring.
    * Retired versions are loaded for VERIFICATION only when
      ``historicalVerification.allowRetiredForVerification`` is true; a
      verify-only or retired version can never sign (``SigningKeyring``
      refuses), and signatures dated after ``verifyOnlySince`` are refused
      when the policy says so.
    """
    if execution_context not in EXECUTION_CONTEXTS:
        raise ValueError(f"unknown-execution-context:{execution_context}")
    active_policy = policy if policy is not None else SigningPolicy.load()
    ring_policy = active_policy.keyrings.get(keyring_name)
    if ring_policy is None:
        raise ValueError(f"unknown-keyring:{keyring_name}")
    source: Mapping[str, str] = env if env is not None else _os_environ()
    present = ring_policy.versions_in(source)
    strict = execution_context in ("real", "ci")

    if ring_policy.active_version not in present:
        if strict:
            raise SigningPolicyViolation(f"active-key-absent:{ring_policy.active_env}")
        return None

    keys: dict[int, str] = {}
    for version, name in sorted(present.items()):
        kind = ring_policy.classify(version)
        value = source[name]
        if kind == "unknown":
            if strict:
                raise SigningPolicyViolation(f"unknown-key-version-present:{name}")
            continue
        if kind == "retired" and not active_policy.allow_retired_for_verification:
            continue
        if strict and active_policy.is_test_key(value):
            raise SigningPolicyViolation(f"test-key-in-real-execution:{name}")
        if strict and active_policy.is_short_key(value):
            raise SigningPolicyViolation(f"short-key-in-real-execution:{name}")
        keys[version] = value

    not_after = (
        dict(ring_policy.verify_only_since)
        if active_policy.verify_only_refuses_after_cutoff
        else {}
    )
    return SigningKeyring(
        keys=keys,
        active_version=ring_policy.active_version,
        verify_only_versions=ring_policy.verify_only_versions,
        retired_versions=ring_policy.retired_versions,
        not_after=not_after,
    )


def _os_environ() -> dict[str, str]:
    import os

    return dict(os.environ)


# ── Diagnostics: names and status only ───────────────────────────────


def keyring_identity_report(
    env: Mapping[str, str], ring_policy: KeyringPolicy, policy: SigningPolicy
) -> dict[str, Any]:
    """One keyring's report. Contains env NAMES, versions and statuses — no
    values, no lengths."""
    present = ring_policy.versions_in(env)
    known = ring_policy.known_versions()
    test_names = sorted(name for version, name in present.items() if policy.is_test_key(env[name]))
    short_names = sorted(
        name for version, name in present.items() if policy.is_short_key(env[name])
    )
    unknown_names = sorted(
        name for version, name in present.items() if ring_policy.classify(version) == "unknown"
    )
    issues: list[str] = []
    active_present = ring_policy.active_version in present
    if not present:
        status = "empty"
        issues.append(f"active-key-absent:{ring_policy.active_env}")
    elif not active_present:
        legacy_only = all(v in known for v in present)
        status = "retired-only" if legacy_only else "active-absent"
        issues.append(f"active-key-absent:{ring_policy.active_env}")
    else:
        status = "ok"
    if test_names:
        status = "test-key" if status == "ok" else status
        issues.extend(f"test-key-in-real-execution:{n}" for n in test_names)
    if short_names:
        status = "short-key" if status == "ok" else status
        issues.extend(f"short-key-in-real-execution:{n}" for n in short_names)
    if unknown_names:
        status = "unknown-version" if status == "ok" else status
        issues.extend(f"unknown-key-version-present:{n}" for n in unknown_names)
    return {
        "envPrefix": ring_policy.env_prefix,
        "principal": ring_policy.principal,
        "exposure": list(ring_policy.exposure),
        "activeVersion": ring_policy.active_version,
        "activeEnv": ring_policy.active_env,
        "activePresent": active_present,
        "present": sorted(present),
        "missing": sorted(known - set(present)),
        "verifyOnlyPresent": sorted(v for v in present if v in ring_policy.verify_only_versions),
        "retiredPresent": sorted(v for v in present if v in ring_policy.retired_versions),
        "unknownPresent": unknown_names,
        "testKeyNames": test_names,
        "shortKeyNames": short_names,
        "status": status,
        "issues": issues,
        "operatorCommand": (
            None
            if active_present
            else f"gh secret set {ring_policy.active_env}   # value never in argv/logs"
        ),
    }


def signing_identity_report(
    env: Mapping[str, str] | None = None,
    policy: SigningPolicy | None = None,
    keyring_names: list[str] | tuple[str, ...] | None = None,
) -> dict[str, dict[str, Any]]:
    """``{keyringName: report}`` for every (or the named) policy keyring(s).

    Safe to print anywhere: NAMES and statuses only — a value or its length
    never appears (``test_signing_policy.py`` proves it against the CLI).
    """
    active_policy = policy if policy is not None else SigningPolicy.load()
    source: Mapping[str, str] = env if env is not None else _os_environ()
    names = list(keyring_names) if keyring_names else list(active_policy.keyrings)
    report: dict[str, dict[str, Any]] = {}
    for name in names:
        ring_policy = active_policy.keyrings.get(name)
        if ring_policy is None:
            raise ValueError(f"unknown-keyring:{name}")
        report[name] = keyring_identity_report(source, ring_policy, active_policy)
    return report


def blocking_issues(report: Mapping[str, Mapping[str, Any]]) -> list[str]:
    """Every issue across a report, prefixed by keyring name."""
    return [f"{name}:{issue}" for name, entry in report.items() for issue in entry["issues"]]


def report_verdict(report: Mapping[str, Mapping[str, Any]]) -> str:
    """``PASS`` when every keyring is ``ok``; ``BLOCKED_REAL_ENV`` when the
    only problem is an absent active key; ``FAIL`` for any prohibited key."""
    statuses = {entry["status"] for entry in report.values()}
    if statuses <= {"ok"}:
        return "PASS"
    if any(
        entry["testKeyNames"] or entry["shortKeyNames"] or entry["unknownPresent"]
        for entry in report.values()
    ):
        return "FAIL"
    return "BLOCKED_REAL_ENV"

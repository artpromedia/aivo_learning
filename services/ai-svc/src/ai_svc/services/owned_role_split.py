"""Loader and validator for the canonical owned role split config (WS3).

Reads ``ml/model-registry/owned-role-split.json`` (Qwen + Omni-Edu role split,
Decision D1) and validates that lesson-generation chains name only owned roles
from that split — never hosted vendor model IDs.
"""

from __future__ import annotations

import json
import os
from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

OWNED_ROLE_SPLIT_SCHEMA = "aivo.owned-role-split/1"
OWNED_ROLE_SPLIT_ENV = "AIVO_OWNED_ROLE_SPLIT_PATH"
_RELATIVE_CONFIG_PATH = Path("ml") / "model-registry" / "owned-role-split.json"

DEFAULT_FORBIDDEN_HOSTED_PREFIXES: tuple[str, ...] = (
    "anthropic/",
    "openai/",
    "gemini/",
    "groq/",
    "mistral/",
    "cohere/",
)


@dataclass(frozen=True)
class OwnedRole:
    role_id: str
    family: str
    upstream_model: str
    model_ref: str
    pool: str
    canonical_model_id: str
    readiness_status: str
    serving_ceiling: str
    responsibilities: tuple[str, ...]


@dataclass(frozen=True)
class OwnedRoleSplit:
    schema_version: str
    decision: str
    speech_route: str
    roles: dict[str, OwnedRole]
    lesson_script_roles: tuple[str, ...]
    content_leveling_roles: tuple[str, ...]
    tutoring_roles: tuple[str, ...]
    lesson_generation_allowed_role_ids: frozenset[str]
    forbidden_hosted_prefixes: tuple[str, ...]
    raw: dict[str, Any]

    def role_ids_for_pool(self, pool: str) -> tuple[str, ...]:
        return tuple(r.role_id for r in self.roles.values() if r.pool == pool)


def find_owned_role_split_path(path: Path | str | None = None) -> Path:
    if path is not None:
        return Path(path)
    override = os.environ.get(OWNED_ROLE_SPLIT_ENV, "").strip()
    if override:
        return Path(override)
    here = Path(__file__).resolve()
    for ancestor in here.parents:
        candidate = ancestor / _RELATIVE_CONFIG_PATH
        if candidate.is_file():
            return candidate
    raise FileNotFoundError(f"Could not locate {_RELATIVE_CONFIG_PATH} from {here}")


def load_owned_role_split(path: Path | str | None = None) -> OwnedRoleSplit:
    """Load and structurally validate ``ml/model-registry/owned-role-split.json``."""
    resolved = find_owned_role_split_path(path)
    doc = json.loads(resolved.read_text(encoding="utf-8"))
    if not isinstance(doc, dict) or doc.get("schemaVersion") != OWNED_ROLE_SPLIT_SCHEMA:
        raise ValueError(
            f"Invalid owned role split schema in {resolved}: {doc.get('schemaVersion')!r}"
        )

    roles_raw = doc.get("roles")
    if not isinstance(roles_raw, dict) or not roles_raw:
        raise ValueError(f"Owned role split {resolved} must declare non-empty roles")

    roles: dict[str, OwnedRole] = {}
    for role_id, entry in roles_raw.items():
        if not isinstance(entry, dict):
            raise ValueError(f"Role entry {role_id!r} must be an object")
        roles[role_id] = OwnedRole(
            role_id=str(entry.get("roleId") or role_id),
            family=str(entry.get("family") or ""),
            upstream_model=str(entry.get("upstreamModel") or ""),
            model_ref=str(entry.get("modelRef") or ""),
            pool=str(entry.get("pool") or ""),
            canonical_model_id=str(entry.get("canonicalModelId") or ""),
            readiness_status=str(entry.get("readinessStatus") or ""),
            serving_ceiling=str(entry.get("servingCeiling") or ""),
            responsibilities=tuple(str(r) for r in (entry.get("responsibilities") or ())),
        )

    assignments = doc.get("taskRoleAssignments") or {}
    lesson_gen = assignments.get("lessonScriptGeneration") or {}
    leveling = assignments.get("contentLeveling") or {}
    tutoring = assignments.get("tutoring") or {}

    lesson_script_roles = tuple(
        dict.fromkeys(
            [
                *(lesson_gen.get("primary") or ()),
                *(lesson_gen.get("challengers") or ()),
            ]
        )
    )
    content_leveling_roles = tuple(
        dict.fromkeys(
            [
                *(leveling.get("primary") or ()),
                *(leveling.get("challengers") or ()),
                *(leveling.get("escalation") or ()),
            ]
        )
    )
    tutoring_roles = tuple(
        dict.fromkeys(
            [
                *(tutoring.get("routine") or ()),
                *(tutoring.get("deeperTeaching") or ()),
            ]
        )
    )

    allowed_ids = frozenset(
        str(m).strip() for m in (doc.get("lessonGenerationAllowedRoleIds") or roles.keys()) if str(m).strip()
    )
    forbidden_prefixes = tuple(
        str(p).lower()
        for p in (doc.get("forbiddenHostedPrefixes") or DEFAULT_FORBIDDEN_HOSTED_PREFIXES)
    )

    return OwnedRoleSplit(
        schema_version=OWNED_ROLE_SPLIT_SCHEMA,
        decision=str(doc.get("decision") or ""),
        speech_route=str(doc.get("speechRoute") or ""),
        roles=roles,
        lesson_script_roles=lesson_script_roles,
        content_leveling_roles=content_leveling_roles,
        tutoring_roles=tutoring_roles,
        lesson_generation_allowed_role_ids=allowed_ids,
        forbidden_hosted_prefixes=forbidden_prefixes,
        raw=doc,
    )


def is_hosted_model_id(
    model_id: str,
    *,
    forbidden_prefixes: tuple[str, ...] = DEFAULT_FORBIDDEN_HOSTED_PREFIXES,
) -> bool:
    """True if ``model_id`` names a hosted vendor model (e.g. anthropic/*, openai/*, gemini/*)."""
    normalized = (model_id or "").strip().lower()
    return any(normalized.startswith(prefix) for prefix in forbidden_prefixes)


def validate_lesson_generation_chain(
    chain: Iterable[str],
    split: OwnedRoleSplit | None = None,
) -> list[str]:
    """Return a list of policy violations for ``chain`` (empty = valid).

    Every entry must be a non-hosted owned role declared in ``owned-role-split.json``.
    """
    loaded = split if split is not None else load_owned_role_split()
    entries = [str(m).strip() for m in chain if str(m).strip()]
    issues: list[str] = []
    if not entries:
        return ["lesson-generation-chain-empty"]
    for model_id in entries:
        if is_hosted_model_id(model_id, forbidden_prefixes=loaded.forbidden_hosted_prefixes):
            issues.append(f"hosted-model-forbidden-in-lesson-chain:{model_id}")
        elif model_id not in loaded.lesson_generation_allowed_role_ids:
            issues.append(f"unknown-owned-role-in-lesson-chain:{model_id}")
    return issues


__all__ = [
    "DEFAULT_FORBIDDEN_HOSTED_PREFIXES",
    "OWNED_ROLE_SPLIT_ENV",
    "OWNED_ROLE_SPLIT_SCHEMA",
    "OwnedRole",
    "OwnedRoleSplit",
    "find_owned_role_split_path",
    "is_hosted_model_id",
    "load_owned_role_split",
    "validate_lesson_generation_chain",
]

"""Skill-id registry validation (Workstream A6, GL-A6-5).

Until now any string arriving at POST /observe silently created a
learner_skill_mastery row — a typo'd or retired skill id became a permanent
phantom skill. This module checks new skill ids against the exported
skill-graphs catalogue (packages/skill-graphs/data/catalogue.generated.json,
the Workstream A4 authority artifact).

Modes (AIVO_MASTERY_SKILL_REGISTRY):
  warn (default) — unknown ids are logged + counted but still tracked, so
                   live learning never breaks on a catalogue lag;
  enforce        — unknown ids are rejected (422 validation-failed envelope);
  off            — no checking (registry rollback lever).

An unavailable registry NEVER blocks learning, even in enforce mode — that
would take every learner down on a packaging mistake. It degrades loudly to
warn behavior with a per-call error log instead.

Ids are normalized the way curriculum-svc normalizes them (lowercase, first
hyphen → dot) so `MATH-K.CC.1`-style legacy senders match the catalogue's
`math.k.cc.1`-style ids.
"""
from __future__ import annotations

import json
import logging
import os
from pathlib import Path
from typing import Any

logger = logging.getLogger("mastery-svc.skill_registry")

_state: dict[str, Any] = {"ids": None, "path": None, "reading_components": {}}

_CATALOGUE_REL = Path("packages") / "skill-graphs" / "data" / "catalogue.generated.json"


def _default_catalogue(module_file: str | None = None) -> Path:
    """First ancestor carrying the catalogue artifact — the repo root in a
    checkout, /app in the docker image (Dockerfile.python-service ships the
    artifact there). Searched by walking, never by a fixed parents[N] index:
    the image mounts this file at /app/src/mastery_svc/services/ with only
    five ancestors, where parents[5] raises IndexError AT IMPORT — exactly
    the total outage this module promises never to cause. No ancestor has
    the artifact → a root-anchored path that cannot exist, so _known_ids
    degrades to the documented skill_registry_unavailable behavior at read
    time instead."""
    here = Path(module_file or __file__).resolve()
    for ancestor in here.parents:
        candidate = ancestor / _CATALOGUE_REL
        if candidate.is_file():
            return candidate
    return here.parents[-1] / _CATALOGUE_REL


_DEFAULT_CATALOGUE = _default_catalogue()


def normalize_skill_id(skill_id: str) -> str:
    """Lowercase + first hyphen → dot (mirrors skill-graphs
    normalizeCurriculumSkillId). Idempotent on already-canonical ids."""
    lowered = skill_id.strip().lower()
    return lowered.replace("-", ".", 1) if "-" in lowered else lowered


def registry_mode() -> str:
    mode = os.environ.get("AIVO_MASTERY_SKILL_REGISTRY", "warn").strip().lower()
    return mode if mode in {"warn", "enforce", "off"} else "warn"


def _catalogue_path() -> Path:
    override = os.environ.get("AIVO_SKILL_CATALOGUE_PATH", "").strip()
    return Path(override) if override else _DEFAULT_CATALOGUE


def _known_ids() -> frozenset[str] | None:
    """Catalogue ids, cached per path; None when the artifact is unreadable."""
    path = _catalogue_path()
    if _state["ids"] is not None and _state["path"] == str(path):
        return _state["ids"]
    try:
        doc = json.loads(path.read_text())
        ids = frozenset(normalize_skill_id(s["id"]) for s in doc["skills"])
        components = {
            normalize_skill_id(skill["id"]): _READING_SUBDOMAINS[skill["subDomain"]]
            for skill in doc["skills"]
            if skill.get("subject") == "reading" and skill.get("subDomain") in _READING_SUBDOMAINS
        }
    except Exception as exc:
        logger.error(
            json.dumps(
                {"event": "skill_registry_unavailable", "path": str(path), "error": str(exc)}
            )
        )
        return None
    _state["ids"] = ids
    _state["path"] = str(path)
    _state["reading_components"] = components
    return ids


_READING_SUBDOMAINS = {
    "phonics-word-recognition": "decoding",
    "literature": "comprehension",
    "informational-text": "comprehension",
}


def reading_component(skill_id: str) -> str | None:
    """Use the catalogue's explicit domains. Leave generic reading, fluency,
    and phonological awareness outside these two measures."""
    if _known_ids() is None:
        return None
    return _state["reading_components"].get(normalize_skill_id(skill_id))


class UnknownSkillId(Exception):
    """Raised in enforce mode for a skill id the catalogue does not know."""

    def __init__(self, skill_id: str) -> None:
        self.skill_id = skill_id
        super().__init__(f"unknown skill id: {skill_id}")


def check_new_skill(skill_id: str) -> str:
    """Gate for a skill id about to create a NEW mastery row.

    Returns the verdict ("known" | "unknown" | "unchecked"). Raises
    UnknownSkillId only in enforce mode with a loaded registry.
    """
    mode = registry_mode()
    if mode == "off":
        return "unchecked"
    ids = _known_ids()
    if ids is None:
        # Registry unavailable: never block learning — degrade loudly.
        return "unchecked"
    if normalize_skill_id(skill_id) in ids:
        return "known"
    logger.warning(
        json.dumps(
            {"event": "unknown_skill_id", "skill_id": skill_id, "mode": mode}
        )
    )
    if mode == "enforce":
        raise UnknownSkillId(skill_id)
    return "unknown"


def _reset_for_tests() -> None:
    _state["ids"] = None
    _state["path"] = None
    _state["reading_components"] = {}

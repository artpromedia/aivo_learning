"""AIVO-owned seed sources for the SFT corpus, loaded content-addressed (CC-27).

Every source an example is generated from is loaded HERE, hashed HERE, and
recorded on the example as a ``sourceReferences`` entry; the rights basis
(the owner attestation, DATA_RIGHTS_PLAN §2.2) is resolved HERE and its
status is derived from signed attestation rows — never asserted.

Seed sources (all repository-owned):

* the skill catalogue ``packages/skill-graphs/data/catalogue.generated.json``
  (skill ids, labels, prerequisites, grade bands);
* the curriculum authority graph
  ``services/curriculum-svc/.../curriculum_authorities.json`` (authority ids,
  editions, languages, evidenced subjects);
* the authored scenario banks in :mod:`aivo_ml.corpus.trajectory_generator`
  (reused, not duplicated) plus the data-only ``extraScenarios`` of the seed
  bank for the K-12 cells the scenario banks do not cover;
* the pedagogy seed bank and the coverage matrix under
  ``ml/datasets/tutor-agent/sft-seeds/``.

The seed bank also carries the MISCONCEPTION BINDINGS: for every authored
scenario, either the misconception code its ``wrong`` distractor evidences
(with the rationale) or an explicit reason it evidences none. Loading fails
closed on a scenario that is neither bound nor unbound, on a binding to a
code outside the scenario's subject catalogue, and on a sid that is both.
Verification re-identifies the scenario an item was drawn from by
re-rendering prompt templates, so loading also refuses two scenarios of one
tutor and band that share a prompt template.

Nothing here reads learner data, evaluation sets, or private holdouts.
"""

from __future__ import annotations

import hashlib
import json
import random
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from aivo_ml.acquisition.receipts import verify_document_signature
from aivo_ml.corpus.sft_corpus.example_contract import (
    SUBJECT_TO_TUTOR,
    TUTOR_SUBJECTS,
    canonical_line,
    repo_root,
)
from aivo_ml.corpus.trajectory_generator import TUTOR_SCENARIOS, Scenario, _draw_params
from aivo_ml.corpus.tutor_agent import TUTOR_KEYS
from aivo_ml.receipts import SigningKeyring

SEEDS_DIR = Path("ml/datasets/tutor-agent/sft-seeds")
SEED_BANK_FILE = SEEDS_DIR / "pedagogy-seed-bank.v1.json"
COVERAGE_MATRIX_FILE = SEEDS_DIR / "coverage-matrix.v1.json"
ATTESTATION_FILE = SEEDS_DIR / "OWNER_ATTESTATION.md"
ATTESTATION_SIGNATURES_FILE = SEEDS_DIR / "owner-attestation.signatures.jsonl"
CATALOGUE_FILE = Path("packages/skill-graphs/data/catalogue.generated.json")
AUTHORITY_GRAPH_FILE = Path(
    "services/curriculum-svc/src/curriculum_svc/data/curriculum_authorities.json"
)
SCENARIO_BANK_FILE = Path("ml/src/aivo_ml/corpus/trajectory_generator.py")

ATTESTATION_REFERENCE = "AIVO-SFT-OWNER-ATTEST-2026-001"
ATTESTATION_SIGNER_ROLE = "rights-owner"

#: Catalogue grade labels → agent grade bands (tutor_agent.TUTOR_AGENT_GRADE_BANDS).
GRADE_TO_BAND: dict[str, str] = {
    "PRE_K": "pre-k",
    "K": "k-2",
    "1": "k-2",
    "2": "k-2",
    "3": "3-5",
    "4": "3-5",
    "5": "3-5",
    "6": "6-8",
    "7": "6-8",
    "8": "6-8",
    "9": "9-12",
    "10": "9-12",
    "11": "9-12",
    "12": "9-12",
    "ADULT": "adult",
}
K12_BANDS: tuple[str, ...] = ("k-2", "3-5", "6-8", "9-12")


class SeedError(RuntimeError):
    """A seed source is missing, malformed, or fails its own invariants."""


@dataclass(frozen=True)
class SeedSource:
    """One content-addressed seed source."""

    kind: str
    source_id: str
    version: str
    path: str
    content_sha256: str

    def reference(self) -> dict[str, str]:
        return {
            "kind": self.kind,
            "sourceId": self.source_id,
            "version": self.version,
            "contentSha256": self.content_sha256,
        }


@dataclass(frozen=True)
class ScenarioSeed:
    """A normalized, data-only view of one authored task scenario."""

    sid: str
    skill: str
    band: str
    subject: str
    modality: str
    prompt: str
    correct: str
    wrong: str
    expected: str
    #: Authored ``Scenario`` (trajectory_generator) when the seed comes from
    #: the scenario banks; None for data-only extra scenarios.
    scenario: Scenario | None = None
    ints: dict[str, tuple[int, int]] = field(default_factory=dict)
    bundles: tuple[dict[str, Any], ...] = ()
    #: Name → safe arithmetic expression template (evaluated by verification).
    derive: dict[str, str] = field(default_factory=dict)
    #: Deterministic verification hook: expression template + answer slot.
    verify: dict[str, str] | None = None

    @property
    def tutor(self) -> str:
        return SUBJECT_TO_TUTOR[self.subject]


@dataclass
class SeedBundle:
    """Every seed source, loaded once, content-addressed."""

    root: Path
    catalogue: dict[str, dict[str, Any]]
    catalogue_source: SeedSource
    authorities: dict[str, dict[str, Any]]
    authority_source: SeedSource
    seed_bank: dict[str, Any]
    seed_bank_source: SeedSource
    coverage_matrix: dict[str, Any]
    matrix_source: SeedSource
    scenario_source: SeedSource
    attestation_digest: str
    scenarios: dict[str, list[ScenarioSeed]]
    #: sid -> misconception code its distractor evidences (bound scenarios only).
    misconception_bindings: dict[str, str]

    # ── Skill / curriculum pins ───────────────────────────────────────

    def skill_pin(self, skill_id: str) -> dict[str, Any]:
        skill = self.catalogue.get(skill_id)
        if skill is None:
            raise SeedError(f"skill {skill_id!r} is not in the catalogue")
        return {
            "skillId": skill_id,
            "prerequisiteSkillIds": sorted(str(p) for p in skill.get("prerequisites") or []),
            "catalogueDigest": "sha256:" + self.catalogue_source.content_sha256,
        }

    def skill_label(self, skill_id: str) -> str:
        return str(self.catalogue[skill_id].get("label") or skill_id)

    def skill_band(self, skill_id: str) -> str:
        grade = str(self.catalogue[skill_id].get("gradeBand"))
        if grade not in GRADE_TO_BAND:
            raise SeedError(f"skill {skill_id!r} has an unmapped grade label {grade!r}")
        return GRADE_TO_BAND[grade]

    def catalogue_bands(self, subject: str) -> set[str]:
        return {
            GRADE_TO_BAND[str(s["gradeBand"])]
            for s in self.catalogue.values()
            if s.get("subject") == subject and str(s.get("gradeBand")) in GRADE_TO_BAND
        }

    def generated_curricula(self) -> list[dict[str, Any]]:
        return [
            c for c in self.coverage_matrix["priorityCurricula"] if c.get("status") == "generated"
        ]

    def curricula_for(self, subject: str, skill_id: str) -> list[dict[str, Any]]:
        """The generated curricula this (subject, skill) may be pinned to.

        A curriculum outside the platform baseline is only applicable when the
        authority graph evidences the subject AND the skill id carries the
        curriculum's own coding (``skillIdPrefixes``) — anything else would be
        fabricated curriculum grounding.
        """
        out: list[dict[str, Any]] = []
        for cur in self.generated_curricula():
            subjects = cur.get("subjects")
            if subjects != "all":
                if not isinstance(subjects, list) or subject not in subjects:
                    continue
                if not self._authority_evidences(cur["authorityId"], subject):
                    continue
            prefixes = cur.get("skillIdPrefixes") or []
            if prefixes and not any(skill_id.startswith(p) for p in prefixes):
                continue
            out.append(
                {
                    "authorityId": cur["authorityId"],
                    "curriculumVersionId": cur["curriculumVersionId"],
                    "language": cur["language"],
                    "jurisdictionPath": list(cur["jurisdictionPath"]),
                }
            )
        return out

    def _authority_evidences(self, authority_id: str, subject: str) -> bool:
        authority = self.authorities.get(authority_id)
        if authority is None:
            return False
        evidenced = set(authority.get("subjects") or [])
        if "ela" in evidenced:
            evidenced |= {"reading", "writing"}
        return subject in evidenced

    # ── Scenarios ─────────────────────────────────────────────────────

    def scenarios_for(self, tutor: str, band: str) -> list[ScenarioSeed]:
        return [s for s in self.scenarios.get(tutor, []) if s.band == band]

    # ── Misconception bindings ────────────────────────────────────────

    def misconception_entry(self, subject: str, code: str) -> dict[str, Any] | None:
        """The catalogued misconception ``code`` of ``subject``, or None."""
        domain = self.seed_bank["domains"].get(subject) or {}
        for entry in domain.get("misconceptions") or []:
            if entry.get("code") == code:
                return dict(entry)
        return None

    def misconception_for(self, seed: ScenarioSeed) -> dict[str, Any] | None:
        """The misconception the scenario's ``wrong`` distractor evidences, or
        None when the seed bank records the scenario as unbound. A diagnosis
        is only ever generated from a bound scenario."""
        code = self.misconception_bindings.get(seed.sid)
        if code is None:
            return None
        return self.misconception_entry(seed.subject, code)

    def bound_scenarios_for(self, tutor: str, band: str) -> list[ScenarioSeed]:
        return [s for s in self.scenarios_for(tutor, band) if s.sid in self.misconception_bindings]

    # ── Source references / rights ────────────────────────────────────

    def source_references(self, *extra: SeedSource) -> list[dict[str, str]]:
        refs = [
            self.catalogue_source,
            self.seed_bank_source,
            self.scenario_source,
            self.authority_source,
            *extra,
        ]
        return [r.reference() for r in refs]

    def rights_basis(self) -> dict[str, str]:
        return {
            "kind": "aivo_owner_attestation",
            "reference": ATTESTATION_REFERENCE,
            "evidenceDigest": self.attestation_digest,
        }

    def source_digests(self) -> dict[str, str]:
        return {
            s.source_id: s.content_sha256
            for s in (
                self.catalogue_source,
                self.seed_bank_source,
                self.scenario_source,
                self.authority_source,
                self.matrix_source,
            )
        }


# ── Loading ───────────────────────────────────────────────────────────


def _sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _load_json(path: Path, label: str) -> Any:
    if not path.exists():
        raise SeedError(f"{label} missing at {path}")
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise SeedError(f"{label} is not valid JSON: {exc}") from exc


def _extra_scenario(raw: Mapping[str, Any]) -> ScenarioSeed:
    for key in ("sid", "skill", "band", "subject", "prompt", "correct", "wrong", "expected"):
        if not raw.get(key):
            raise SeedError(f"extra scenario {raw.get('sid')!r} lacks {key}")
    ints = {
        name: (int(bounds[0]), int(bounds[1])) for name, bounds in (raw.get("ints") or {}).items()
    }
    return ScenarioSeed(
        sid=str(raw["sid"]),
        skill=str(raw["skill"]),
        band=str(raw["band"]),
        subject=str(raw["subject"]),
        modality=str(raw.get("modality") or "visual"),
        prompt=str(raw["prompt"]),
        correct=str(raw["correct"]),
        wrong=str(raw["wrong"]),
        expected=str(raw["expected"]),
        ints=ints,
        bundles=tuple(dict(b) for b in raw.get("bundles") or ()),
        derive={k: str(v) for k, v in (raw.get("derive") or {}).items()},
        verify=dict(raw["verify"]) if raw.get("verify") else None,
    )


def _authored_scenario(sc: Scenario) -> ScenarioSeed:
    return ScenarioSeed(
        sid=sc.sid,
        skill=sc.skill,
        band=sc.band,
        subject=sc.subject,
        modality=sc.modality,
        prompt=sc.prompt,
        correct=sc.correct,
        wrong=sc.wrong,
        expected=sc.expected,
        scenario=sc,
    )


def load_seeds(root: str | Path | None = None) -> SeedBundle:
    """Load every seed source, fail closed on any missing or inconsistent one."""
    base = Path(root) if root is not None else repo_root()

    catalogue_path = base / CATALOGUE_FILE
    raw_catalogue = _load_json(catalogue_path, "skill catalogue")
    skills = raw_catalogue.get("skills")
    if not isinstance(skills, list) or not skills:
        raise SeedError("skill catalogue carries no skills")
    catalogue = {str(s["id"]): s for s in skills}
    catalogue_source = SeedSource(
        "skill_graph",
        "aivo-skill-catalogue",
        str(raw_catalogue.get("framework") or "AIVO"),
        str(CATALOGUE_FILE),
        _sha256_file(catalogue_path),
    )

    authority_path = base / AUTHORITY_GRAPH_FILE
    raw_graph = _load_json(authority_path, "curriculum authority graph")
    authorities = {str(a["authorityId"]): a for a in raw_graph.get("authorities") or []}
    if not authorities:
        raise SeedError("curriculum authority graph carries no authorities")
    authority_source = SeedSource(
        "curriculum_authority_graph",
        "aivo-curriculum-authority-graph",
        str(raw_graph.get("graphVersion") or "unversioned"),
        str(AUTHORITY_GRAPH_FILE),
        _sha256_file(authority_path),
    )

    bank_path = base / SEED_BANK_FILE
    seed_bank = _load_json(bank_path, "pedagogy seed bank")
    for key in (
        "domains",
        "interactionFrames",
        "scaffolds",
        "counterexamples",
        "toneDenylists",
        "misconceptionBindings",
    ):
        if key not in seed_bank:
            raise SeedError(f"pedagogy seed bank lacks {key}")
    missing_domains = {s for subs in TUTOR_SUBJECTS.values() for s in subs} - set(
        seed_bank["domains"]
    )
    if missing_domains:
        raise SeedError("seed bank lacks domains: " + ", ".join(sorted(missing_domains)))
    seed_bank_source = SeedSource(
        "pedagogy_seed_bank",
        str(seed_bank["seedBankId"]),
        str(seed_bank["version"]),
        str(SEED_BANK_FILE),
        _sha256_file(bank_path),
    )

    matrix_path = base / COVERAGE_MATRIX_FILE
    coverage_matrix = _load_json(matrix_path, "coverage matrix")
    matrix_source = SeedSource(
        "policy",
        str(coverage_matrix["matrixId"]),
        str(coverage_matrix["version"]),
        str(COVERAGE_MATRIX_FILE),
        _sha256_file(matrix_path),
    )

    scenario_path = base / SCENARIO_BANK_FILE
    if not scenario_path.exists():
        raise SeedError(f"scenario bank missing at {scenario_path}")
    scenario_source = SeedSource(
        "pedagogy_seed_bank",
        "aivo-authored-trajectory-scenarios",
        "1",
        str(SCENARIO_BANK_FILE),
        _sha256_file(scenario_path),
    )

    attestation_path = base / ATTESTATION_FILE
    if not attestation_path.exists():
        raise SeedError(f"owner attestation missing at {attestation_path}")
    attestation_digest = "sha256:" + _sha256_file(attestation_path)

    scenarios: dict[str, list[ScenarioSeed]] = {t: [] for t in TUTOR_KEYS}
    for tutor in TUTOR_KEYS:
        for sc in TUTOR_SCENARIOS[tutor]:
            scenarios[tutor].append(_authored_scenario(sc))
    for raw in seed_bank.get("extraScenarios") or []:
        seed = _extra_scenario(raw)
        scenarios[seed.tutor].append(seed)
    for tutor, seeds in scenarios.items():
        for seed in seeds:
            if seed.skill not in catalogue:
                raise SeedError(f"{tutor}:{seed.sid}: skill {seed.skill!r} is not in the catalogue")
            if seed.subject not in TUTOR_SUBJECTS[tutor]:
                raise SeedError(f"{tutor}:{seed.sid}: subject {seed.subject!r} not taught by tutor")
    check_prompt_templates_identify_scenarios(scenarios)
    bindings = _misconception_bindings(seed_bank, scenarios)

    return SeedBundle(
        root=base,
        catalogue=catalogue,
        catalogue_source=catalogue_source,
        authorities=authorities,
        authority_source=authority_source,
        seed_bank=seed_bank,
        seed_bank_source=seed_bank_source,
        coverage_matrix=coverage_matrix,
        matrix_source=matrix_source,
        scenario_source=scenario_source,
        attestation_digest=attestation_digest,
        scenarios=scenarios,
        misconception_bindings=bindings,
    )


def check_prompt_templates_identify_scenarios(
    scenarios: Mapping[str, list[ScenarioSeed]],
) -> None:
    """Refuse two scenarios of one tutor and band with the same prompt template.

    The verifier re-identifies the scenario an item came from by re-rendering
    prompt templates over recovered draws (``verification.recover_draws``);
    a shared template would make a distractor binding or a deterministic
    verdict ambiguous, so it is a seed error, not a runtime guess.
    """
    seen: dict[tuple[str, str, str], str] = {}
    for tutor, seeds in scenarios.items():
        for seed in seeds:
            key = (tutor, seed.band, seed.prompt)
            if key in seen:
                raise SeedError(
                    f"{tutor}:{seed.sid} and {seen[key]} share a prompt template in band "
                    f"{seed.band}; scenarios must be identifiable from their prompt"
                )
            seen[key] = seed.sid


def _misconception_bindings(
    seed_bank: Mapping[str, Any], scenarios: Mapping[str, list[ScenarioSeed]]
) -> dict[str, str]:
    """Validate the seed bank's misconception bindings against the scenarios.

    Every scenario must be classified exactly once (bound to a code of its own
    subject catalogue, or unbound with a reason); anything else is a seed
    error, so no scenario can slip into misconception diagnosis unclassified.
    """
    raw = seed_bank.get("misconceptionBindings")
    if not isinstance(raw, Mapping):
        raise SeedError("pedagogy seed bank misconceptionBindings must be an object")
    bound = raw.get("bound") or {}
    unbound = raw.get("unbound") or {}
    by_sid = {seed.sid: seed for seeds in scenarios.values() for seed in seeds}
    bindings: dict[str, str] = {}
    for sid, spec in bound.items():
        seed = by_sid.get(str(sid))
        if seed is None:
            raise SeedError(f"misconception binding names an unknown scenario {sid!r}")
        code = str((spec or {}).get("code") or "")
        domain = seed_bank["domains"].get(seed.subject) or {}
        if not any(m.get("code") == code for m in domain.get("misconceptions") or []):
            raise SeedError(
                f"{sid}: bound misconception {code!r} is not in the {seed.subject} catalogue"
            )
        if not str((spec or {}).get("rationale") or "").strip():
            raise SeedError(f"{sid}: a misconception binding must state its rationale")
        if sid in unbound:
            raise SeedError(f"{sid}: listed as both bound and unbound")
        bindings[str(sid)] = code
    for sid, reason in unbound.items():
        if str(sid) not in by_sid:
            raise SeedError(f"unbound entry names an unknown scenario {sid!r}")
        if not str(reason or "").strip():
            raise SeedError(f"{sid}: an unbound scenario must state why")
    unclassified = sorted(set(by_sid) - set(bindings) - {str(s) for s in unbound})
    if unclassified:
        raise SeedError(
            "scenarios without a misconception classification: " + ", ".join(unclassified)
        )
    return bindings


# ── Scenario rendering ───────────────────────────────────────────────


def draw_scenario(
    seed: ScenarioSeed,
    rng: random.Random,
    seen: set[tuple[Any, ...]],
    evaluate: Any,
) -> dict[str, Any]:
    """Draw slot values for one scenario, deterministically from ``rng``.

    ``evaluate`` is the safe-expression evaluator (verification.safe_eval)
    used for data-only ``derive`` expressions — never ``eval``.
    """
    if seed.scenario is not None:
        return _draw_params(rng, seed.scenario, seen)
    params: dict[str, Any] = {}
    for _ in range(50):
        params = {}
        for name, (lo, hi) in seed.ints.items():
            params[name] = rng.randint(lo, hi)
        if seed.bundles:
            params.update(seed.bundles[rng.randrange(len(seed.bundles))])
        key = tuple(params[k] for k in sorted(params))
        if key not in seen:
            seen.add(key)
            break
    for name, expression in seed.derive.items():
        params[name] = evaluate(expression.format(**params))
    return params


def render(template: str, params: Mapping[str, Any]) -> str:
    return template.format(**params)


# ── Rights basis status (owner attestation) ──────────────────────────


def attestation_payload(
    bundle: SeedBundle, attested_by: str, statement: str, attested_at: str
) -> dict[str, Any]:
    """The canonical attestation row body a rights owner signs."""
    return {
        "reference": ATTESTATION_REFERENCE,
        "attestedBy": attested_by,
        "statement": statement,
        "attestedAt": attested_at,
        "documentDigest": bundle.attestation_digest,
        "sourceDigests": bundle.source_digests(),
    }


def rights_basis_status(
    bundle: SeedBundle,
    keyring: SigningKeyring | None = None,
    signatures_path: Path | None = None,
) -> dict[str, Any]:
    """Derive — never assert — whether the owner attestation is in force.

    ``attested`` requires at least one row whose signature verifies against
    the keyring, whose ``documentDigest`` is the CURRENT attestation document
    and whose ``sourceDigests`` match the CURRENT seed bytes. Anything else is
    ``awaiting_human_attestation`` with the reasons listed. The keyring is
    what the caller passes: with ``None`` every signed row is unverifiable —
    an ambient ``AIVO_TRAINING_RECEIPT_KEY_V<N>`` is never picked up here.
    """
    path = signatures_path or (bundle.root / ATTESTATION_SIGNATURES_FILE)
    reasons: list[str] = []
    verified_rows: list[dict[str, Any]] = []
    if not path.exists():
        reasons.append("no-attestation-rows")
    else:
        for line_no, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
            line = raw.strip()
            if not line:
                continue
            try:
                row = json.loads(line)
            except json.JSONDecodeError:
                reasons.append(f"row-{line_no}:unparseable")
                continue
            signature = row.get("signature")
            payload = {k: v for k, v in row.items() if k != "signature"}
            if not isinstance(signature, dict):
                reasons.append(f"row-{line_no}:unsigned")
                continue
            problems = (
                ["signature-unverifiable: no keyring supplied"]
                if keyring is None
                else verify_document_signature(payload, signature, keyring)
            )
            if signature.get("signer") != ATTESTATION_SIGNER_ROLE:
                problems.append(f"signer-not-{ATTESTATION_SIGNER_ROLE}")
            if payload.get("reference") != ATTESTATION_REFERENCE:
                problems.append("reference-mismatch")
            if payload.get("documentDigest") != bundle.attestation_digest:
                problems.append("attestation-document-changed-since-signature")
            if payload.get("sourceDigests") != bundle.source_digests():
                problems.append("seed-sources-changed-since-signature")
            if not str(payload.get("attestedBy") or "").strip():
                problems.append("attestedBy-missing")
            if problems:
                reasons.extend(f"row-{line_no}:{p}" for p in problems)
                continue
            verified_rows.append(payload)
    status = "attested" if verified_rows else "awaiting_human_attestation"
    return {
        "status": status,
        "reference": ATTESTATION_REFERENCE,
        "documentDigest": bundle.attestation_digest,
        "verifiedRows": verified_rows,
        "reasons": sorted(reasons),
        "rule": "a rights basis is approved only by a signed, current, attributable owner "
        "attestation; automation never mints one (DATA_RIGHTS_PLAN §2.2, §5)",
    }


def seed_digest(bundle: SeedBundle) -> str:
    """One digest over every seed source, for manifests and receipts."""
    return "sha256:" + hashlib.sha256(canonical_line(bundle.source_digests()).encode()).hexdigest()

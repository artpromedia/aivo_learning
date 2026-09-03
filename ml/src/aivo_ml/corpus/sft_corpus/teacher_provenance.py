"""Teacher-model generation path — pins, terms and the eval-content firewall (CC-27).

Mode ``teacher_model`` (hosted, open-weight, or a prior AIVO model) FAILS
CLOSED unless every pin is present BEFORE any prompt leaves the process:

* terms-of-use / distillation permission and the legal basis, recorded by a
  named person with the terms document digest (DATA_RIGHTS_PLAN §2.6);
* teacher kind, model id and exact revision — a HOSTED teacher can never be
  an AIVO model id (an AIVO model id never reaches a hosted provider);
* the exact system prompt and user prompt (digested onto every item);
* temperature and seed;
* the moderation provider, version and policy digest;
* the digests of every seed source that reaches the prompt.

Before any prompt is sent, the CC-22 evaluation-content firewall
(:mod:`aivo_ml.evals.firewall`) screens the whole payload against the
registered evaluation fingerprints (public benchmarks, private holdouts,
canaries), the holdout markers are checked, and any seed source that names
an evaluation source family is refused. Reference-only / evaluation-only
material has no path into a teacher prompt: the only inputs are the
AIVO-owned seeds resolved by :mod:`seeds`.

This module holds NO network code and NO credentials: a
:class:`TeacherClient` is injected by the operator's governed runner. With
no client the path is BLOCKED_REAL_ENV, reported as such, never simulated.
"""

from __future__ import annotations

import hashlib
import random
from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any, Protocol

from aivo_ml.corpus.sft_corpus.example_contract import (
    AIVO_MODEL_FAMILY,
    RFC3339_RE,
    SHA256_DIGEST_RE,
    TEACHER_KINDS,
    digest_of,
    validate_fully,
)
from aivo_ml.corpus.sft_corpus.seeds import SeedBundle
from aivo_ml.corpus.sft_corpus.verification import tool_verification_issues
from aivo_ml.evals.fingerprints import FingerprintIndex
from aivo_ml.evals.firewall import (
    DEFAULT_THRESHOLDS,
    EvaluationContentInPrompt,
    FirewallThresholds,
    assert_prompt_clean,
    source_family_blockers,
)
from aivo_ml.evals.holdouts import holdout_marker_hits

TEACHER_GENERATOR_ID = "aivo_ml.corpus.sft_corpus.teacher_provenance"
TEACHER_GENERATOR_VERSION = "1"

#: Environment variables an operator's runner sets to identify a governed
#: teacher client. Their ABSENCE is the honest local state (BLOCKED_REAL_ENV).
TEACHER_CLIENT_ENV = "AIVO_SFT_TEACHER_CLIENT"
TEACHER_TERMS_ENV = "AIVO_SFT_TEACHER_TERMS_REFERENCE"


def sha256_text(text: str) -> str:
    return "sha256:" + hashlib.sha256(text.encode("utf-8")).hexdigest()


class TeacherClient(Protocol):
    """The ONE seam to a teacher model. Implemented by a governed runner."""

    def complete(
        self, system_prompt: str, user_prompt: str, temperature: float, seed: int, max_tokens: int
    ) -> str: ...


@dataclass(frozen=True)
class ModerationPin:
    provider: str
    version: str
    policy_digest: str

    def to_dict(self) -> dict[str, str]:
        return {
            "provider": self.provider,
            "version": self.version,
            "policyDigest": self.policy_digest,
        }


@dataclass(frozen=True)
class TeacherTerms:
    """Terms-of-use / distillation permission, recorded by a named person."""

    reference: str
    legal_basis: str
    terms_digest: str
    recorded_by: str
    recorded_at: str

    def issues(self) -> list[str]:
        out: list[str] = []
        if not self.reference.strip():
            out.append("terms:reference-missing")
        if not self.legal_basis.strip():
            out.append("terms:legal-basis-missing")
        if not SHA256_DIGEST_RE.match(self.terms_digest or ""):
            out.append("terms:terms-digest-invalid")
        if not self.recorded_by.strip():
            out.append("terms:recorded-by-missing")
        if not RFC3339_RE.match(self.recorded_at or ""):
            out.append("terms:recorded-at-invalid")
        return out


@dataclass(frozen=True)
class TeacherPins:
    kind: str
    model_id: str
    revision: str
    system_prompt: str
    user_prompt_template: str
    temperature: float | None
    seed: int | None
    moderation: ModerationPin | None
    terms: TeacherTerms | None
    max_output_tokens: int = 400

    def blockers(self) -> list[str]:
        """Every missing pin at once. Empty = the teacher may be prompted."""
        out: list[str] = []
        if self.kind not in TEACHER_KINDS:
            out.append(f"teacher:kind-unknown:{self.kind}")
        if not self.model_id.strip():
            out.append("teacher:model-id-missing")
        elif self.kind == "hosted" and self.model_id in AIVO_MODEL_FAMILY:
            out.append("teacher:aivo-model-id-at-hosted-provider")
        if not self.revision.strip():
            out.append("teacher:revision-missing")
        if not self.system_prompt.strip():
            out.append("teacher:system-prompt-missing")
        if not self.user_prompt_template.strip():
            out.append("teacher:user-prompt-missing")
        if self.temperature is None:
            out.append("teacher:temperature-missing")
        elif not 0 <= self.temperature <= 2:
            out.append("teacher:temperature-out-of-range")
        if self.seed is None:
            out.append("teacher:seed-missing")
        if self.moderation is None:
            out.append("moderation:unpinned")
        elif not SHA256_DIGEST_RE.match(self.moderation.policy_digest or ""):
            out.append("moderation:policy-digest-invalid")
        if self.terms is None:
            out.append("terms:missing")
        else:
            out.extend(self.terms.issues())
        if self.max_output_tokens <= 0:
            out.append("teacher:max-output-tokens-invalid")
        return out

    def prompt_digests(self, user_prompt: str) -> dict[str, str]:
        return {
            "systemPromptDigest": sha256_text(self.system_prompt),
            "userPromptDigest": sha256_text(user_prompt),
        }


class TeacherGenerationRefused(RuntimeError):
    """Fail-closed refusal; carries every blocker."""

    def __init__(self, blockers: Sequence[str]):
        super().__init__("teacher generation refused: " + "; ".join(blockers))
        self.blockers = list(blockers)


@dataclass
class FirewallScreen:
    """What the eval-content firewall saw before a prompt was allowed out."""

    allowed: bool
    verdict: dict[str, Any]
    blockers: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {"allowed": self.allowed, "verdict": self.verdict, "blockers": self.blockers}


def screen_prompt_payload(
    evaluation_index: FingerprintIndex | None,
    payload: Any,
    source_identifiers: Iterable[str],
    thresholds: FirewallThresholds = DEFAULT_THRESHOLDS,
) -> FirewallScreen:
    """Refuse reference-only / evaluation / private-holdout content in a prompt.

    Three independent refusals: (1) the CC-22 fingerprint firewall over every
    string of the payload; (2) holdout markers anywhere in the payload;
    (3) seed sources whose identifier names a registered evaluation source
    family. A missing evaluation index is itself a blocker — "we did not
    check" never passes.
    """
    blockers: list[str] = []
    verdict: dict[str, Any] = {}
    if evaluation_index is None:
        blockers.append("firewall:evaluation-index-missing")
    else:
        try:
            verdict = assert_prompt_clean(evaluation_index, payload, thresholds).to_dict()
        except EvaluationContentInPrompt as refused:
            verdict = refused.verdict.to_dict()
            blockers.append(
                "firewall:evaluation-content-in-prompt:"
                + ",".join(f"{k}={v}" for k, v in refused.verdict.hit_counts.items())
            )
        blockers.extend(source_family_blockers(evaluation_index, source_identifiers))
    for path, text in _strings(payload):
        for marker in holdout_marker_hits(text):
            blockers.append(f"firewall:holdout-marker:{marker}@{path}")
    return FirewallScreen(allowed=not blockers, verdict=verdict, blockers=sorted(set(blockers)))


def _strings(payload: Any, path: str = "$") -> list[tuple[str, str]]:
    out: list[tuple[str, str]] = []
    if isinstance(payload, str):
        out.append((path, payload))
    elif isinstance(payload, Mapping):
        for key, value in payload.items():
            out.extend(_strings(value, f"{path}.{key}"))
    elif isinstance(payload, (list, tuple)):
        for i, value in enumerate(payload):
            out.extend(_strings(value, f"{path}[{i}]"))
    return out


def teacher_generation_blockers(
    pins: TeacherPins,
    client: TeacherClient | None,
    evaluation_index: FingerprintIndex | None,
) -> list[str]:
    """Everything that must be true before the FIRST prompt is built."""
    blockers = pins.blockers()
    if client is None:
        blockers.append("teacher:client-unavailable:BLOCKED_REAL_ENV")
    if evaluation_index is None:
        blockers.append("firewall:evaluation-index-missing")
    return blockers


def teacher_client_from_env(env: Mapping[str, str]) -> TeacherClient | None:
    """The honest local answer: no governed teacher client is configured.

    A runner that holds credentials injects its own :class:`TeacherClient`;
    this repository ships none and never reads a credential here. When the
    selector variable is set the caller is told, precisely, that the client
    must be injected — nothing is simulated.
    """
    selector = env.get(TEACHER_CLIENT_ENV, "").strip()
    if not selector:
        return None
    raise TeacherGenerationRefused(
        [
            f"teacher:client-selector-set-but-no-client-injected:{selector}",
            "inject a governed TeacherClient into generate_with_teacher(); this module holds no "
            "network code or credentials",
        ]
    )


def apply_declared_scaffolds(example: dict[str, Any], bundle: SeedBundle) -> None:
    """Apply the item's DECLARED presentation scaffolds to a teacher completion.

    The teacher produces the content; chunking, pacing, choice, visual
    structure, sensory alternatives, communication supports, executive-
    function prompts and respectful uncertainty are presentation transforms
    applied by the same code path template items use, so the same mechanical
    markers exist and the same verifier rules apply. Reduced language load is
    not a transform: the teacher must write short sentences or the verifier
    excludes the item.
    """
    from aivo_ml.corpus.sft_corpus.generator import ExampleBuilder

    scaffolds = list((example.get("accommodations") or {}).get("scaffolds") or [])
    if not scaffolds:
        return
    # Deterministic in the example id: reproducibility, not unpredictability.
    rng = random.Random(f"aivo.sft.teacher.presentation:{example['exampleId']}")  # noqa: S311
    builder = ExampleBuilder(bundle=bundle, tutor=str(example["tutorKey"]), rng=rng)
    spec = builder.domain(str(example["subjectId"]))
    short = "reduced_language_load" in scaffolds
    visual_lines = spec["visualLinesShort"] if short else spec["visualLines"]
    slots = {
        "_subject": example["subjectId"],
        "choice_a": spec["choices"][0][0],
        "choice_b": spec["choices"][0][1],
        "visual_line": visual_lines[0],
        "ef_first": spec["efSteps"][0],
        "ef_then": spec["efSteps"][1],
    }
    text, applied = builder.apply_scaffolds(
        str(example["selected"]["responseText"]), scaffolds, slots
    )
    example["selected"]["responseText"] = text
    example["accommodations"] = {**dict(example.get("accommodations") or {}), "scaffolds": applied}
    example["reasonCodes"] = [
        *[c for c in example.get("reasonCodes") or [] if not str(c).startswith("scaffold.")],
        *[f"scaffold.{s}" for s in applied],
    ]


@dataclass(frozen=True)
class TeacherRequest:
    """One item to distil: the template shell (everything but the response)
    and the rendered user prompt."""

    base: dict[str, Any]
    user_prompt: str


def _teacher_generator_block(
    pins: TeacherPins, user_prompt: str, bundle: SeedBundle, moderation: ModerationPin
) -> dict[str, Any]:
    assert pins.terms is not None
    return {
        "mode": "teacher_model",
        "generatorId": TEACHER_GENERATOR_ID,
        "generatorVersion": TEACHER_GENERATOR_VERSION,
        "promptDigest": sha256_text(pins.system_prompt + "\n\n" + user_prompt),
        "temperature": pins.temperature,
        "seed": pins.seed,
        "moderation": moderation.to_dict(),
        "teacher": {
            "kind": pins.kind,
            "modelId": pins.model_id,
            "revision": pins.revision,
            **pins.prompt_digests(user_prompt),
            "termsReference": pins.terms.reference,
            "legalBasis": pins.terms.legal_basis,
            "termsDigest": pins.terms.terms_digest,
            "sourceDigests": sorted(bundle.source_digests().values()),
        },
    }


def generate_with_teacher(
    bundle: SeedBundle,
    pins: TeacherPins,
    client: TeacherClient | None,
    evaluation_index: FingerprintIndex | None,
    requests: Sequence[TeacherRequest],
    schema: dict[str, Any] | None = None,
    thresholds: FirewallThresholds = DEFAULT_THRESHOLDS,
    on_screen: Callable[[FirewallScreen], None] | None = None,
) -> list[dict[str, Any]]:
    """Distil ``requests`` through the pinned teacher. Fail closed at every step.

    Order per request: pins → firewall screen of the exact payload → call →
    contract validation of the produced item → independent recomputation of
    any deterministic-verification verdict the shell carried
    (``verification.tool_verification_issues``: the teacher's response must
    quote the recomputed expression and state only the recomputed value).
    Teacher output is untrusted: an item that fails either check is refused,
    never repaired.
    """
    blockers = teacher_generation_blockers(pins, client, evaluation_index)
    if blockers:
        raise TeacherGenerationRefused(blockers)
    assert client is not None and pins.moderation is not None
    out: list[dict[str, Any]] = []
    source_ids = list(bundle.source_digests())
    for request in requests:
        payload = {
            "system": pins.system_prompt,
            "user": request.user_prompt,
            "observation": request.base.get("observation"),
        }
        screen = screen_prompt_payload(evaluation_index, payload, source_ids, thresholds)
        if on_screen is not None:
            on_screen(screen)
        if not screen.allowed:
            raise TeacherGenerationRefused(screen.blockers)
        completion = client.complete(
            pins.system_prompt,
            request.user_prompt,
            float(pins.temperature or 0.0),
            int(pins.seed or 0),
            pins.max_output_tokens,
        )
        if not isinstance(completion, str) or not completion.strip():
            raise TeacherGenerationRefused(
                [f"teacher:empty-completion:{request.base.get('exampleId')}"]
            )
        example = dict(request.base)
        example["selected"] = {
            **dict(request.base.get("selected") or {}),
            "responseText": completion.strip(),
        }
        apply_declared_scaffolds(example, bundle)
        example["generator"] = _teacher_generator_block(
            pins, request.user_prompt, bundle, pins.moderation
        )
        example["reviewer"] = {
            "state": "pending",
            "role": None,
            "reviewedAt": None,
            "reviewerRef": None,
            "notes": None,
            "decisionDigest": None,
        }
        example["verdicts"] = {
            **dict(example.get("verdicts") or {}),
            "safety": "not-evaluated",
            "privacy": "not-evaluated",
        }
        problems = validate_fully(example, schema)
        if problems:
            raise TeacherGenerationRefused(
                [f"teacher:output-invalid:{example.get('exampleId')}:{p}" for p in problems[:10]]
            )
        recompute = tool_verification_issues(example, bundle)
        if recompute:
            raise TeacherGenerationRefused(
                [
                    f"teacher:tool-verification:{example.get('exampleId')}:{p}"
                    for p in recompute[:10]
                ]
            )
        out.append(example)
    return out


def teacher_run_record(
    pins: TeacherPins, screens: Sequence[FirewallScreen], produced: int, bundle: SeedBundle
) -> dict[str, Any]:
    """The batch-level record a synthetic generation run persists."""
    return {
        "generatorId": TEACHER_GENERATOR_ID,
        "generatorVersion": TEACHER_GENERATOR_VERSION,
        "teacher": {
            "kind": pins.kind,
            "modelId": pins.model_id,
            "revision": pins.revision,
            "systemPromptDigest": sha256_text(pins.system_prompt),
            "temperature": pins.temperature,
            "seed": pins.seed,
        },
        "terms": None
        if pins.terms is None
        else {
            "reference": pins.terms.reference,
            "legalBasis": pins.terms.legal_basis,
            "termsDigest": pins.terms.terms_digest,
            "recordedBy": pins.terms.recorded_by,
            "recordedAt": pins.terms.recorded_at,
        },
        "moderation": None if pins.moderation is None else pins.moderation.to_dict(),
        "sourceDigests": bundle.source_digests(),
        "firewallScreens": [s.to_dict() for s in screens],
        "produced": produced,
        "recordDigest": digest_of(
            {"pins": pins.blockers(), "produced": produced, "sources": bundle.source_digests()}
        ),
    }

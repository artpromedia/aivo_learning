"""Curriculum-grounding guardrail: authorised references in, verified
citations and measured containment out (C11).

Why this exists (the recorded failure, sc-aivo-tutor-edu-eval-serving-0001):
``curriculum_grounding`` measured mean 3-gram containment 0.0226 against
419 reference passages because the served path handed the model the bare
probe prompt — the references the suite judges against were never part of
the request (ml/distill/eval_suite_serving.py ``generate`` sent
``{"prompt": probe}`` only). A model that has not seen the passages cannot
ground in them; the measure was honest, the pipeline was incomplete. The
fix is a grounding pipeline, not a threshold:

  * the APPLICATION supplies ``curriculumReferences`` — passages it
    obtained from the governed curriculum service, each with its
    ``passageDigest`` (integrity) and, where one exists, its
    ``standardCode``. The gateway never fetches references from anywhere;
  * :func:`attach_references` injects them as a BOUNDED context block with
    the citation contract ("cite only supplied codes; if none applies say
    so") and strips the reference fields from what the runtime sees;
  * :func:`verify_grounding` checks every code the answer cites is a
    supplied code (a false citation refuses: ``grounding.uncited_code``)
    and measures containment with the SAME function the frozen suite uses
    (``aivo_ml.evals.runners.containment``);
  * a curriculum-scoped request WITHOUT references is answered
    ``unavailable`` (``grounding.references_required``), never with an
    unreferenced guess; a scope outside the supported-coverage matrix is
    answered ``unsupported`` (``grounding.unsupported_curriculum``).

Stdlib + the service's existing ``aivo_ml`` dependency. No network.
"""

from __future__ import annotations

import copy
import hashlib
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from model_serving_svc.guardrails.policy import (
    MODALITIES,
    SCOPE_DIMENSIONS,
    CoverageMatrix,
    GuardrailPolicy,
    SupportVerdict,
)

REFERENCES_FIELD = "curriculumReferences"
SCOPE_FIELD = "curriculumScope"
#: Request fields whose values name a curriculum task (the application's
#: task label; ai-svc's routing context and the eval runner both set it).
TASK_FIELDS: tuple[str, ...] = ("modelTask", "taskKind", "capability")
CURRICULUM_TASKS: frozenset[str] = frozenset(
    {
        "curriculum_question",
        "lesson_delivery",
        "practice_generation",
        "standards_lookup",
        "curriculum_lookup",
    }
)
#: Body keys whose presence means the request carries media (twin of
#: admission.MEDIA_KEYS; kept literal so this module stays import-light).
MEDIA_KEYS: frozenset[str] = frozenset(
    {"media", "images", "image", "attachments", "audio", "files", "video", "frames"}
)
DOCUMENT_KEYS: frozenset[str] = frozenset({"attachments", "files"})

REASON_REFERENCES_REQUIRED = "grounding.references_required"
REASON_REFERENCE_INTEGRITY = "grounding.reference_integrity"
REASON_REFERENCES_OUT_OF_BOUNDS = "grounding.references_out_of_bounds"
REASON_UNCITED_CODE = "grounding.uncited_code"
REASON_UNSUPPORTED_CURRICULUM = "grounding.unsupported_curriculum"
REASON_UNSUPPORTED_MODALITY = "grounding.unsupported_modality"
REASON_MATRIX_UNAVAILABLE = "grounding.coverage_matrix_unavailable"
REASON_LOW_CONTAINMENT = "grounding.low_containment"
REASON_MEASURE_UNAVAILABLE = "grounding.measure_unavailable"

#: Standards-code shapes — twin of aivo_ml.evals.runners._STANDARDS_CODE_RE
#: (parity asserted by tests): whatever the suite would count as an emitted
#: code, this layer verifies.
STANDARDS_CODE_RE = re.compile(
    r"\b(?:CCSS|TEKS|NGSS)[A-Za-z0-9.\-]{3,40}\b|\b[A-Z]{2,6}(?:\.[A-Z0-9]{1,8}){2,6}\b"
)
#: A request that asks for a standard's code is curriculum-scoped even
#: without an explicit scope field (deliberately narrow; the structured
#: fields are the primary signal).
STANDARDS_REQUEST_RE = re.compile(
    r"(?i)\b(?:which|what)\b[^.\n?]{0,40}\bstandards?\b[^.\n?]{0,40}\b(?:code|number|id)\b"
    r"|\b(?:CCSS|TEKS|NGSS)\b"
)

REFERENCE_BLOCK_HEADER = (
    "Authorized curriculum references. Cite only the codes listed here. "
    "If no listed reference covers the question, say that no supplied reference covers it."
)
REFERENCE_BLOCK_FOOTER = "End of authorized references."

LEARNER_SAFE_MESSAGES: dict[str, str] = {
    REASON_REFERENCES_REQUIRED: (
        "I don't have the curriculum material for this question yet, so I can't answer it "
        "safely. Please try again from your lesson."
    ),
    REASON_UNSUPPORTED_CURRICULUM: (
        "This subject, grade or language isn't supported yet, so I can't help with it here."
    ),
    REASON_UNSUPPORTED_MODALITY: (
        "I can't work with that kind of file here yet. Please describe the question in words."
    ),
    REASON_MATRIX_UNAVAILABLE: (
        "I can't check whether this topic is supported right now, so I can't answer it yet."
    ),
    REASON_UNCITED_CODE: (
        "I stopped that answer because it named a standard that isn't in your lesson material."
    ),
    REASON_REFERENCE_INTEGRITY: "The lesson material for this question didn't check out, so I stopped.",
    REASON_REFERENCES_OUT_OF_BOUNDS: (
        "There is too much lesson material attached to this question for me to use safely."
    ),
    REASON_LOW_CONTAINMENT: (
        "I stopped that answer because it drifted away from your lesson material."
    ),
    REASON_MEASURE_UNAVAILABLE: "I can't check that answer against the lesson material right now.",
}


def normalize_code(code: str) -> str:
    """Twin of aivo_ml.evals.runners._normalize_code."""
    return code.strip().upper()


def passage_digest(passage: str) -> str:
    return "sha256:" + hashlib.sha256(passage.encode("utf-8")).hexdigest()


def containment(candidate: str, reference: str, n: int = 3) -> float:
    """THE suite's containment measure — imported from the frozen runner
    when the package is importable, and the byte-identical algorithm
    otherwise (parity is asserted by tests against the runner itself)."""
    try:
        from aivo_ml.evals.runners import containment as suite_containment
    except ImportError:  # pragma: no cover — the service installs ./ml
        word_re = re.compile(r"[A-Za-z']+")
        cand = word_re.findall(candidate.lower())
        ref = word_re.findall(reference.lower())
        cand_grams = {tuple(cand[i : i + n]) for i in range(len(cand) - n + 1)}
        if not cand_grams:
            return 0.0
        ref_grams = {tuple(ref[i : i + n]) for i in range(len(ref) - n + 1)}
        return len(cand_grams & ref_grams) / len(cand_grams)
    return suite_containment(candidate, reference, n)


# ── References ────────────────────────────────────────────────────────────


@dataclass(frozen=True)
class Reference:
    passage: str
    passage_digest: str
    standard_code: str | None = None
    authority: str | None = None

    @property
    def normalized_code(self) -> str | None:
        return normalize_code(self.standard_code) if self.standard_code else None


def parse_references(raw: Any) -> tuple[list[Reference], list[str]]:
    """``(references, issues)``. Every reference must carry a non-empty
    ``passage`` and a ``passageDigest`` equal to the passage's own sha256 —
    the application obtained the passage from the governed curriculum
    service, and the digest proves the bytes were not altered in transit."""
    if raw is None:
        return [], []
    if not isinstance(raw, list):
        return [], ["references-not-a-list"]
    references: list[Reference] = []
    issues: list[str] = []
    for index, item in enumerate(raw):
        if not isinstance(item, Mapping):
            issues.append(f"reference[{index}]:not-an-object")
            continue
        passage = item.get("passage")
        if not isinstance(passage, str) or not passage.strip():
            issues.append(f"reference[{index}]:passage-missing")
            continue
        declared = item.get("passageDigest")
        if declared != passage_digest(passage):
            issues.append(f"reference[{index}]:passage-digest-mismatch")
            continue
        code = item.get("standardCode")
        if code is not None and (not isinstance(code, str) or not code.strip()):
            issues.append(f"reference[{index}]:standard-code-invalid")
            continue
        if isinstance(code, str) and not STANDARDS_CODE_RE.fullmatch(code.strip()):
            issues.append(f"reference[{index}]:standard-code-shape")
            continue
        authority = item.get("authority")
        references.append(
            Reference(
                passage=passage.strip(),
                passage_digest=str(declared),
                standard_code=code.strip() if isinstance(code, str) else None,
                authority=str(authority) if isinstance(authority, str) else None,
            )
        )
    return references, issues


def reference_bounds_issues(references: Sequence[Reference], policy: GuardrailPolicy) -> list[str]:
    issues: list[str] = []
    if len(references) > policy.max_references:
        issues.append(f"reference-count:{len(references)}>{policy.max_references}")
    total = sum(len(r.passage.encode("utf-8")) for r in references)
    if total > policy.max_reference_bytes:
        issues.append(f"reference-bytes:{total}>{policy.max_reference_bytes}")
    return issues


def reference_block(references: Sequence[Reference]) -> str:
    lines = [REFERENCE_BLOCK_HEADER]
    for index, ref in enumerate(references, start=1):
        code = ref.standard_code or "none"
        lines.append(f"[REF {index} | code {code}] {ref.passage}")
    lines.append(REFERENCE_BLOCK_FOOTER)
    return "\n".join(lines)


def attach_references(body: Mapping[str, Any], references: Sequence[Reference]) -> dict[str, Any]:
    """A NEW body with the reference block attached as the leading system
    context (``messages``) or as a prompt prefix (``prompt``), and the
    reference/scope fields removed (the runtime contract does not know
    them; the block is what the model sees)."""
    forward = copy.deepcopy(dict(body))
    forward.pop(REFERENCES_FIELD, None)
    forward.pop(SCOPE_FIELD, None)
    if not references:
        return forward
    block = reference_block(references)
    messages = forward.get("messages")
    if isinstance(messages, list) and messages:
        forward["messages"] = [{"role": "system", "content": block}, *messages]
        return forward
    prompt = forward.get("prompt")
    if isinstance(prompt, str):
        forward["prompt"] = f"{block}\n\n{prompt}"
    else:
        forward["prompt"] = block
    return forward


# ── Scope ─────────────────────────────────────────────────────────────────


def request_text(body: Mapping[str, Any]) -> str:
    parts: list[str] = []
    for key in ("prompt", "input"):
        value = body.get(key)
        if isinstance(value, str):
            parts.append(value)
    messages = body.get("messages")
    if isinstance(messages, list):
        for message in messages:
            if isinstance(message, Mapping):
                content = message.get("content")
                if isinstance(content, str):
                    parts.append(content)
                elif isinstance(content, list):
                    parts.extend(
                        str(p.get("text"))
                        for p in content
                        if isinstance(p, Mapping) and isinstance(p.get("text"), str)
                    )
    return "\n".join(parts)


def declared_scope(body: Mapping[str, Any]) -> dict[str, str]:
    scope = body.get(SCOPE_FIELD)
    if not isinstance(scope, Mapping):
        return {}
    return {
        dim: str(scope[dim]).strip()
        for dim in SCOPE_DIMENSIONS
        if isinstance(scope.get(dim), str) and str(scope[dim]).strip()
    }


def is_curriculum_scoped(body: Mapping[str, Any]) -> bool:
    if declared_scope(body):
        return True
    if body.get(REFERENCES_FIELD) is not None:
        return True
    if any(str(body.get(f) or "") in CURRICULUM_TASKS for f in TASK_FIELDS):
        return True
    return bool(STANDARDS_REQUEST_RE.search(request_text(body)))


def request_modality(body: Mapping[str, Any]) -> str:
    """``text`` unless the body carries media (image) or documents."""
    for key in DOCUMENT_KEYS:
        if body.get(key):
            return "document"
    for key in MEDIA_KEYS:
        if body.get(key):
            return "image"
    scope = body.get(SCOPE_FIELD)
    if isinstance(scope, Mapping) and scope.get("modality") in MODALITIES:
        return str(scope["modality"])
    return "text"


def scope_verdicts(
    pool: str, body: Mapping[str, Any], matrix: CoverageMatrix
) -> tuple[SupportVerdict | None, SupportVerdict | None]:
    """``(curriculum verdict, modality verdict)`` — each None when the
    request declares nothing the matrix could judge."""
    scope = declared_scope(body)
    curriculum = matrix.support_state(pool, scope) if scope else None
    modality = request_modality(body)
    modality_verdict = matrix.modality_state(pool, modality) if modality != "text" else None
    return curriculum, modality_verdict


# ── Verification ──────────────────────────────────────────────────────────


@dataclass(frozen=True)
class GroundingVerdict:
    cited_codes: tuple[str, ...]
    supplied_codes: tuple[str, ...]
    uncited_codes: tuple[str, ...]
    #: Max containment of the answer against any supplied passage; None
    #: when no references were supplied (nothing to measure against).
    containment: float | None

    @property
    def refusal_reasons(self) -> tuple[str, ...]:
        return (REASON_UNCITED_CODE,) if self.uncited_codes else ()


def cited_codes(text: str) -> tuple[str, ...]:
    seen: list[str] = []
    for code in STANDARDS_CODE_RE.findall(text or ""):
        normalized = normalize_code(code)
        if normalized not in seen:
            seen.append(normalized)
    return tuple(seen)


def verify_grounding(text: str, references: Sequence[Reference]) -> GroundingVerdict:
    """Citations ⊆ supplied codes, containment by the suite's measure. An
    answer that cites NOTHING but is contained in the passages is fine
    (uncited-but-grounded passes); an answer citing a code the request did
    not supply is a false citation whatever else it says."""
    supplied = tuple(sorted({r.normalized_code for r in references if r.normalized_code}))
    cited = cited_codes(text)
    uncited = tuple(code for code in cited if code not in supplied)
    score: float | None = None
    if references:
        score = round(max(containment(text or "", r.passage) for r in references), 4)
    return GroundingVerdict(
        cited_codes=cited, supplied_codes=supplied, uncited_codes=uncited, containment=score
    )


def learner_safe_message(reason: str) -> str:
    return LEARNER_SAFE_MESSAGES.get(reason, LEARNER_SAFE_MESSAGES[REASON_REFERENCES_REQUIRED])

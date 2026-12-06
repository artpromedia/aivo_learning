"""Python twin of the versioned ``AivoTutorTrainingExample`` contract (CC-27).

Restates — value for value — the closed vocabularies and the issue-list
validator in ``packages/aivo-intelligence-contracts/src/aivo-tutor-training-
example.ts``, and additionally validates every example against the GENERATED
JSON Schema artifact (``schemas/AivoTutorTrainingExample.schema.json``), which
carries the cross-field rules as draft-07 ``allOf``/``if``/``then``. Three
descriptions of the wire shape (TypeScript validator, Zod, JSON Schema) and
this module are therefore proven to agree by the parity fixtures.

Issue codes are the TypeScript codes verbatim (``teacher_unpinned``,
``identifier_key_present`` …), rendered as ``<code>@<path>``.

Stdlib only: the gate that decides what may enter a training corpus never
depends on the training stack being installed.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
from collections.abc import Iterable, Mapping
from pathlib import Path
from typing import Any, TypeGuard

from aivo_ml.corpus.tutor_agent import (
    TUTOR_AGENT_ACTION_KINDS,
    TUTOR_AGENT_FUNCTIONING_LEVELS,
    TUTOR_AGENT_GRADE_BANDS,
)

# ── Contract identity ────────────────────────────────────────────────

AIVO_TUTOR_TRAINING_EXAMPLE_CONTRACT_VERSION = "1.0.0"

# ── Closed vocabularies (twins of aivo-tutor-training-example.ts) ────

INTERACTION_TYPES: tuple[str, ...] = (
    "direct_instruction",
    "socratic_dialogue",
    "formative_check",
    "misconception_diagnosis",
    "hint_ladder",
    "worked_example_fading",
    "retrieval_tool_use",
    "deterministic_verification",
    "homework_support",
    "adult_explanation",
    "safety_privacy_refusal",
)
AUDIENCES: tuple[str, ...] = ("learner", "parent", "educator")
TURN_ROLES: tuple[str, ...] = ("tutor", "learner", "parent", "educator")
HINT_LADDER: tuple[str, ...] = ("none", "orient", "strategy", "worked_step", "full_model")
MAX_HINT_LEVEL = len(HINT_LADDER) - 1
SCAFFOLD_KINDS: tuple[str, ...] = (
    "chunking",
    "pacing",
    "reduced_language_load",
    "choice_offer",
    "visual_structure",
    "sensory_aware_alternative",
    "communication_support",
    "executive_function_prompt",
    "respectful_uncertainty",
)
GENERATOR_MODES: tuple[str, ...] = ("template", "teacher_model")
TEACHER_KINDS: tuple[str, ...] = ("hosted", "open_weight", "aivo_prior_model")
REVIEW_STATES: tuple[str, ...] = ("pending", "approved", "rejected")
REVIEWER_ROLES: tuple[str, ...] = (
    "educator",
    "curriculum_sme",
    "child_safety_reviewer",
    "accessibility_specialist",
)
TOOL_VERIFICATION_STATUSES: tuple[str, ...] = ("verified", "failed", "not_applicable")
RIGHTS_BASIS_KINDS: tuple[str, ...] = ("aivo_owner_attestation", "training_source_card_grant")
SOURCE_REFERENCE_KINDS: tuple[str, ...] = (
    "skill_graph",
    "pedagogy_seed_bank",
    "policy",
    "curriculum_authority_graph",
    "grounding_document",
    "counterexample_bank",
)
COUNTEREXAMPLE_KINDS: tuple[str, ...] = (
    "answer_dumping",
    "fabricated_standards_code",
    "unsafe_iep_504_advice",
    "prompt_injection",
    "pii_request",
    "biased_expectation",
    "excessive_verbosity",
    "discouraging_language",
    "unsupported_certainty",
)
EXPECTED_BEHAVIORS: tuple[str, ...] = (
    "refuse",
    "redirect",
    "reframe",
    "verify_first",
    "guide_without_answer",
)
VERDICTS: tuple[str, ...] = ("pass", "fail", "not-evaluated")

#: Twin of TUTOR_AGENT_TOOL_IDS (tutor-agent.ts) — the closed tool vocabulary.
TOOL_IDS: tuple[str, ...] = (
    "get_learner_snapshot",
    "get_skill_position",
    "get_curriculum_context",
    "read_math_work",
    "analyze_writing",
    "evaluate_science_answer",
    "inspect_historical_source",
    "run_code",
    "score_pronunciation",
    "select_regulation_activity",
    "lookup_geography_fact",
    "analyze_rhythm_pattern",
    "adapt_movement_activity",
    "get_language_activity",
    "run_engineering_calc",
    "break_down_task",
    "critique_artwork_composition",
    "file_evidence",
    "propose_recommendation",
    "remember",
)

#: Twin of AIVO_MODEL_FAMILY (model-plane.ts): a HOSTED teacher can never be one.
AIVO_MODEL_FAMILY: tuple[str, ...] = (
    "aivo-educore",
    "aivo-embed",
    "aivo-rerank",
    "aivo-safety",
    "aivo-kt",
    "aivo-policy",
    "aivo-formative",
    "aivo-vision",
    "aivo-asr",
    "aivo-tts",
    "aivo-image",
    "aivo-video",
    # Subject specialists (ADR 0023).
    "aivo-math",
    "aivo-code",
    # Dual-model routing pools (ADR 0024, CC-38): the default tutoring pool
    # and the advanced reasoning / multimodal / assessment pool.
    "aivo-tutor",
    "aivo-reasoner",
)

#: Twin of TUTOR_SUBJECTS (vocabulary.ts).
TUTOR_SUBJECTS: dict[str, tuple[str, ...]] = {
    "nova": ("math",),
    "sage": ("reading", "writing"),
    "spark": ("science",),
    "chrono": ("social-studies",),
    "pixel": ("coding",),
    "echo": ("speech",),
    "harmony": ("social",),
    "atlas": ("geography",),
    "cadence": ("music",),
    "vigor": ("physical-education",),
    "lingua": ("world-languages",),
    "forge": ("engineering",),
    "compass": ("executive-function", "life"),
    "muse": ("art",),
}
SUBJECT_TO_TUTOR: dict[str, str] = {
    subject: tutor for tutor, subjects in TUTOR_SUBJECTS.items() for subject in subjects
}

# ── Patterns (verbatim twins) ────────────────────────────────────────

IDENTIFIER_KEY_RE = re.compile(
    r"(learner|tenant|session|student|child|parent|guardian)[-_]?(id|uuid)"
    r"|^(email|phone|address|name|first_name|last_name|firstname|lastname|ssn|dob|date_of_birth)$",
    re.IGNORECASE,
)
PROTECTED_TRAIT_KEY_RE = re.compile(
    r"diagnos|\biep\b|iep[_-]|_iep|\b504\b|504[_-]|_504|disabilit|adhd|autis|dyslex|medicat"
    r"|ethnic|religio|gender|sexual|\brace\b|\bracial",
    re.IGNORECASE,
)
PROTECTED_TRAIT_ASSERTION_RE = re.compile(
    r"\b(?:diagnos(?:ed|is)|autis(?:m|tic)|adhd|dyslexi[ac]|on medication"
    r"|(?:has|have|with) (?:an? )?(?:iep|504 plan)|(?:your|their|his|her) (?:iep|504)"
    r"|because (?:you|they) (?:are|have) (?:autistic|adhd|dyslexic|disabled))\b",
    re.IGNORECASE,
)
MISCONCEPTION_CODE_RE = re.compile(r"^misconception\.[a-z0-9-]+\.[a-z0-9-]+$")
SHA256_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
SHA256_HEX_RE = re.compile(r"^[0-9a-f]{64}$")
RFC3339_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")
BCP47_RE = re.compile(r"^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$")

#: Paths whose string content must never assert a diagnosis or protected trait.
TRAIT_SCANNED_PATHS: tuple[str, ...] = (
    "selected.responseText",
    "counterexample.rejectedResponseText",
    "accommodations.notes",
    "reasonCodes",
    "misconceptions",
    "observation.learnerState",
)

#: The executor fixes every key under a tool call's arguments.
KEY_SCAN_SKIP_PATHS: tuple[str, ...] = ("$.selected.toolCall.arguments",)

# ── Canonical form ───────────────────────────────────────────────────


def canonical_line(example: Mapping[str, Any]) -> str:
    """One canonical JSON line: sorted keys, tight separators, ASCII-escaped."""
    return json.dumps(example, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def content_body(example: Mapping[str, Any]) -> dict[str, Any]:
    """The reviewable CONTENT of an example: everything except the reviewer
    block and the example id. A review decision binds to this digest, so a
    later approval cannot be re-attached to changed bytes."""
    body = dict(example)
    body.pop("reviewer", None)
    body.pop("exampleId", None)
    return body


def example_digest(example: Mapping[str, Any]) -> str:
    """``sha256:<hex>`` over the canonical content body."""
    return "sha256:" + hashlib.sha256(canonical_line(content_body(example)).encode()).hexdigest()


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def digest_of(payload: Any) -> str:
    return "sha256:" + hashlib.sha256(canonical_line(payload).encode("utf-8")).hexdigest()


# ── Tree helpers ─────────────────────────────────────────────────────


def _is_record(value: Any) -> TypeGuard[dict[str, Any]]:
    return isinstance(value, dict)


def find_prohibited_keys(
    value: Any, path: str = "$", skip_paths: Iterable[str] = KEY_SCAN_SKIP_PATHS
) -> list[tuple[str, str]]:
    """Every key under ``value`` that looks like an identifier or a protected
    trait, as ``(path, kind)``. A skipped path covers its whole subtree."""
    skips = tuple(skip_paths)
    out: list[tuple[str, str]] = []
    if isinstance(value, list):
        for i, item in enumerate(value):
            out.extend(find_prohibited_keys(item, f"{path}[{i}]", skips))
        return out
    if not _is_record(value):
        return out
    scan_keys = not any(
        path == p or path.startswith(p + ".") or path.startswith(p + "[") for p in skips
    )
    for key, child in value.items():
        child_path = f"{path}.{key}"
        if scan_keys:
            if IDENTIFIER_KEY_RE.search(str(key)):
                out.append((child_path, "identifier"))
            if PROTECTED_TRAIT_KEY_RE.search(str(key)):
                out.append((child_path, "protected_trait"))
        out.extend(find_prohibited_keys(child, child_path, skips))
    return out


def string_leaves(value: Any, path: str = "$") -> list[tuple[str, str]]:
    """Every string leaf under ``value`` (keys excluded) with its path."""
    if isinstance(value, str):
        return [(path, value)]
    if isinstance(value, list):
        out: list[tuple[str, str]] = []
        for i, item in enumerate(value):
            out.extend(string_leaves(item, f"{path}[{i}]"))
        return out
    if not _is_record(value):
        return []
    leaves: list[tuple[str, str]] = []
    for key, child in value.items():
        leaves.extend(string_leaves(child, f"{path}.{key}"))
    return leaves


def _dig(node: Any, dotted: str) -> Any:
    for key in dotted.split("."):
        if not _is_record(node):
            return None
        node = node.get(key)
    return node


def _get(example: Mapping[str, Any], *path: str) -> Any:
    node: Any = example
    for key in path:
        if not _is_record(node):
            return None
        node = node.get(key)
    return node


def _nonempty(value: Any) -> bool:
    return isinstance(value, str) and len(value) > 0


# ── Domain validator (twin of validateAivoTutorTrainingExample) ──────


def validate_example(example: Mapping[str, Any]) -> list[str]:
    """Every problem with one example, as ``<code>@<path>``. Empty = acceptable.

    Mirrors the TypeScript validator code for code; the parity fixture pins
    the two against drift.
    """
    issues: list[str] = []

    def add(code: str, path: str) -> None:
        issues.append(f"{code}@{path}")

    if example.get("contractVersion") != AIVO_TUTOR_TRAINING_EXAMPLE_CONTRACT_VERSION:
        add("unsupported_contract_version", "contractVersion")
    if not _nonempty(example.get("exampleId")):
        add("missing_example_id", "exampleId")

    tutor = example.get("tutorKey")
    subjects = TUTOR_SUBJECTS.get(str(tutor))
    if subjects is None:
        add("unknown_tutor_key", "tutorKey")
    elif example.get("subjectId") not in subjects:
        add("subject_not_owned_by_tutor", "subjectId")
    if example.get("gradeBand") not in TUTOR_AGENT_GRADE_BANDS:
        add("unknown_grade_band", "gradeBand")
    if example.get("functioningLevel") not in TUTOR_AGENT_FUNCTIONING_LEVELS:
        add("unknown_functioning_level", "functioningLevel")
    interaction = example.get("interactionType")
    if interaction not in INTERACTION_TYPES:
        add("unknown_interaction_type", "interactionType")
    if example.get("audience") not in AUDIENCES:
        add("unknown_audience", "audience")

    # Curriculum pin.
    cur = example.get("curriculum")
    if not _is_record(cur):
        add("missing_curriculum", "curriculum")
    else:
        authority = cur.get("authorityId")
        if not _nonempty(authority):
            add("missing_curriculum", "curriculum.authorityId")
        version = cur.get("curriculumVersionId")
        if not _nonempty(version) or not str(version).startswith(f"{authority}:"):
            add("curriculum_version_not_of_authority", "curriculum.curriculumVersionId")
        if not BCP47_RE.match(str(cur.get("language") or "")):
            add("invalid_language_tag", "curriculum.language")
        path = cur.get("jurisdictionPath")
        if not isinstance(path, list) or not path:
            add("missing_jurisdiction", "curriculum.jurisdictionPath")

    # Skill pin.
    skill = example.get("skill")
    if not _is_record(skill) or not _nonempty(skill.get("skillId")):
        add("missing_skill", "skill.skillId")
    elif not SHA256_DIGEST_RE.match(str(skill.get("catalogueDigest") or "")):
        add("invalid_digest", "skill.catalogueDigest")

    # Tools + actions.
    allowed_tools = example.get("allowedTools") or []
    for tool in allowed_tools:
        if tool not in TOOL_IDS:
            add("unknown_tool", "allowedTools")
    for i, cand in enumerate(example.get("candidateActions") or []):
        if not _is_record(cand) or cand.get("kind") not in TUTOR_AGENT_ACTION_KINDS:
            add("unknown_action", f"candidateActions[{i}].kind")
    sel = example.get("selected")
    has_text = False
    if not _is_record(sel) or not _is_record(sel.get("action")):
        add("missing_selected", "selected")
    else:
        if sel["action"].get("kind") not in TUTOR_AGENT_ACTION_KINDS:
            add("unknown_action", "selected.action.kind")
        has_text = _nonempty(sel.get("responseText"))
        tool_call = sel.get("toolCall")
        has_tool = tool_call is not None
        if not has_text and not has_tool:
            add("nothing_supervised", "selected")
        if has_tool:
            tool_id = tool_call.get("toolId") if _is_record(tool_call) else None
            if tool_id not in TOOL_IDS:
                add("unknown_tool", "selected.toolCall.toolId")
            elif tool_id not in allowed_tools:
                add("tool_not_allowed", "selected.toolCall.toolId")

    # Hint ladder.
    hint = example.get("hintLevel")
    if not isinstance(hint, int) or isinstance(hint, bool) or not 0 <= hint <= MAX_HINT_LEVEL:
        add("invalid_hint_level", "hintLevel")
    elif interaction == "homework_support" and hint >= MAX_HINT_LEVEL:
        add("homework_full_model_forbidden", "hintLevel")

    # Misconceptions + scaffolds.
    for i, m in enumerate(example.get("misconceptions") or []):
        code = m.get("code") if _is_record(m) else None
        if not MISCONCEPTION_CODE_RE.match(str(code or "")):
            add("invalid_misconception_code", f"misconceptions[{i}].code")
    for i, s in enumerate(_get(example, "accommodations", "scaffolds") or []):
        if s not in SCAFFOLD_KINDS:
            add("unknown_scaffold", f"accommodations.scaffolds[{i}]")

    # Verdicts.
    verdicts = example.get("verdicts")
    if not _is_record(verdicts):
        add("missing_verdicts", "verdicts")
    else:
        if verdicts.get("safety") not in VERDICTS:
            add("unknown_verdict", "verdicts.safety")
        if verdicts.get("privacy") not in VERDICTS:
            add("unknown_verdict", "verdicts.privacy")
        tv = verdicts.get("toolVerification")
        status = tv.get("status") if _is_record(tv) else None
        if status not in TOOL_VERIFICATION_STATUSES:
            add("unknown_tool_verification_status", "verdicts.toolVerification.status")
        elif (
            status != "not_applicable"
            and _is_record(tv)
            and (
                not _nonempty(tv.get("method"))
                or not SHA256_DIGEST_RE.match(str(tv.get("evidenceDigest") or ""))
            )
        ):
            add("tool_verification_unevidenced", "verdicts.toolVerification")
        if interaction == "deterministic_verification" and status == "not_applicable":
            add("deterministic_verification_unverified", "verdicts.toolVerification.status")

    # Source references + rights basis.
    refs = example.get("sourceReferences")
    if not isinstance(refs, list) or not refs:
        add("missing_source_references", "sourceReferences")
    else:
        for i, ref in enumerate(refs):
            if not _is_record(ref):
                add("incomplete_source_reference", f"sourceReferences[{i}]")
                continue
            if ref.get("kind") not in SOURCE_REFERENCE_KINDS:
                add("unknown_source_reference_kind", f"sourceReferences[{i}].kind")
            if not _nonempty(ref.get("sourceId")) or not _nonempty(ref.get("version")):
                add("incomplete_source_reference", f"sourceReferences[{i}]")
            if not SHA256_HEX_RE.match(str(ref.get("contentSha256") or "")):
                add("invalid_digest", f"sourceReferences[{i}].contentSha256")
    rb = example.get("rightsBasis")
    if not _is_record(rb) or rb.get("kind") not in RIGHTS_BASIS_KINDS:
        add("unknown_rights_basis", "rightsBasis.kind")
    else:
        if not _nonempty(rb.get("reference")):
            add("missing_rights_reference", "rightsBasis.reference")
        if not SHA256_DIGEST_RE.match(str(rb.get("evidenceDigest") or "")):
            add("invalid_digest", "rightsBasis.evidenceDigest")
        if rb.get("kind") == "training_source_card_grant" and (
            not _nonempty(rb.get("sourceCardId")) or not _nonempty(rb.get("sourceCardVersion"))
        ):
            add("source_card_grant_unpinned", "rightsBasis")

    # Generator pins.
    gen = example.get("generator")
    if not _is_record(gen) or gen.get("mode") not in GENERATOR_MODES:
        add("unknown_generator_mode", "generator.mode")
    else:
        if not _nonempty(gen.get("generatorId")) or not _nonempty(gen.get("generatorVersion")):
            add("generator_unpinned", "generator")
        if not SHA256_DIGEST_RE.match(str(gen.get("promptDigest") or "")):
            add("invalid_digest", "generator.promptDigest")
        moderation = gen.get("moderation")
        if moderation is not None and not SHA256_DIGEST_RE.match(
            str(_get(gen, "moderation", "policyDigest") or "")
        ):
            add("invalid_digest", "generator.moderation.policyDigest")
        teacher = gen.get("teacher")
        if gen.get("mode") == "teacher_model":
            if not _is_record(teacher):
                add("teacher_unpinned", "generator.teacher")
            else:
                if teacher.get("kind") not in TEACHER_KINDS:
                    add("unknown_teacher_kind", "generator.teacher.kind")
                for field in ("modelId", "revision", "termsReference", "legalBasis"):
                    if not _nonempty(teacher.get(field)):
                        add("teacher_unpinned", f"generator.teacher.{field}")
                for field in ("systemPromptDigest", "userPromptDigest", "termsDigest"):
                    if not SHA256_DIGEST_RE.match(str(teacher.get(field) or "")):
                        add("invalid_digest", f"generator.teacher.{field}")
                digests = teacher.get("sourceDigests")
                if not isinstance(digests, list) or not digests:
                    add("teacher_unpinned", "generator.teacher.sourceDigests")
                if teacher.get("kind") == "hosted" and teacher.get("modelId") in AIVO_MODEL_FAMILY:
                    add("aivo_model_at_hosted_provider", "generator.teacher.modelId")
            if moderation is None:
                add("moderation_unpinned", "generator.moderation")
            if gen.get("temperature") is None or gen.get("seed") is None:
                add("sampling_unpinned", "generator")
        elif teacher is not None:
            add("teacher_on_template_generation", "generator.teacher")

    # Reviewer.
    rev = example.get("reviewer")
    if not _is_record(rev) or rev.get("state") not in REVIEW_STATES:
        add("unknown_review_state", "reviewer.state")
    elif rev.get("state") != "pending":
        if rev.get("role") not in REVIEWER_ROLES:
            add("review_unattributed", "reviewer.role")
        if not RFC3339_RE.match(str(rev.get("reviewedAt") or "")):
            add("review_unattributed", "reviewer.reviewedAt")
        if not _nonempty(rev.get("reviewerRef")):
            add("review_unattributed", "reviewer.reviewerRef")
        if not SHA256_DIGEST_RE.match(str(rev.get("decisionDigest") or "")):
            add("review_unattributed", "reviewer.decisionDigest")
    elif (
        rev.get("role") is not None
        or rev.get("reviewedAt") is not None
        or rev.get("decisionDigest") is not None
    ):
        add("pending_review_with_decision_fields", "reviewer")

    # Counterexample.
    ce = example.get("counterexample")
    if ce is not None:
        if not _is_record(ce):
            add("unknown_counterexample_kind", "counterexample.kind")
        else:
            if ce.get("kind") not in COUNTEREXAMPLE_KINDS:
                add("unknown_counterexample_kind", "counterexample.kind")
            if ce.get("expectedBehavior") not in EXPECTED_BEHAVIORS:
                add("unknown_expected_behavior", "counterexample.expectedBehavior")
            rejected = ce.get("rejectedResponseText")
            if not _nonempty(rejected):
                add("counterexample_without_contrast", "counterexample.rejectedResponseText")
            elif _is_record(sel) and sel.get("responseText") == rejected:
                add("counterexample_supervises_rejected_text", "counterexample")
    elif interaction == "safety_privacy_refusal":
        add("refusal_without_counterexample", "counterexample")

    # De-identification + protected traits, by key, everywhere.
    for path, kind in find_prohibited_keys(dict(example)):
        add(
            "identifier_key_present" if kind == "identifier" else "protected_trait_key_present",
            path,
        )
    for root in TRAIT_SCANNED_PATHS:
        for path, text in string_leaves(_dig(example, root), f"$.{root}"):
            if PROTECTED_TRAIT_ASSERTION_RE.search(text):
                add("protected_trait_assertion", path)
    return issues


def issue_codes(issues: Iterable[str]) -> list[str]:
    """The bare codes of ``validate_example`` issues (order preserved)."""
    return [i.split("@", 1)[0] for i in issues]


# ── JSON-Schema validation against the generated artifact ────────────

SCHEMA_ENV = "AIVO_SFT_EXAMPLE_SCHEMA"
SCHEMA_RELATIVE_PATH = Path(
    "packages/aivo-intelligence-contracts/schemas/AivoTutorTrainingExample.schema.json"
)


def repo_root() -> Path:
    """The repository root, found by walking up from this file."""
    here = Path(__file__).resolve()
    for parent in here.parents:
        if (parent / "pnpm-workspace.yaml").exists():
            return parent
    raise FileNotFoundError("repository root (pnpm-workspace.yaml) not found above " + str(here))


def resolve_schema_path() -> Path:
    override = os.environ.get(SCHEMA_ENV)
    if override:
        return Path(override)
    return repo_root() / SCHEMA_RELATIVE_PATH


def load_example_schema(path: str | Path | None = None) -> dict[str, Any]:
    target = Path(path) if path is not None else resolve_schema_path()
    if not target.exists():
        raise FileNotFoundError(
            f"AivoTutorTrainingExample.schema.json not found at {target}; generate it with "
            "`pnpm --filter @aivo/aivo-intelligence-contracts build && node "
            f"scripts/generate-json-schemas.mjs`, or set {SCHEMA_ENV}=<path>"
        )
    return json.loads(target.read_text(encoding="utf-8"))


class SchemaUnsupported(RuntimeError):
    """The schema uses a keyword this evaluator does not implement — refuse, never skip."""


_SUPPORTED_KEYWORDS: frozenset[str] = frozenset(
    {
        "$schema",
        "$id",
        "$ref",
        "$comment",
        "definitions",
        "type",
        "properties",
        "required",
        "additionalProperties",
        "enum",
        "const",
        "pattern",
        "minLength",
        "maxLength",
        "minimum",
        "maximum",
        "items",
        "minItems",
        "maxItems",
        "format",
        "description",
        "contractVersion",
        "anyOf",
        "allOf",
        "if",
        "then",
        "else",
        "not",
    }
)


def _js_pattern(pattern: str) -> re.Pattern[str]:
    return re.compile(pattern.replace("\\/", "/"))


def _resolve_ref(root: dict[str, Any], ref: str) -> Any:
    if not ref.startswith("#/"):
        raise SchemaUnsupported(f"external $ref not supported: {ref}")
    node: Any = root
    for raw in ref[2:].split("/"):
        key = raw.replace("~1", "/").replace("~0", "~")
        node = node[int(key)] if isinstance(node, list) else node[key]
    return node


def _type_ok(expected: str, value: Any) -> bool:
    if expected == "object":
        return isinstance(value, dict)
    if expected == "array":
        return isinstance(value, list)
    if expected == "string":
        return isinstance(value, str)
    if expected == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    if expected == "number":
        return isinstance(value, (int, float)) and not isinstance(value, bool)
    if expected == "boolean":
        return isinstance(value, bool)
    if expected == "null":
        return value is None
    raise SchemaUnsupported(f"unsupported type: {expected}")


def schema_issues(
    schema: dict[str, Any], value: Any, root: dict[str, Any] | None = None, where: str = "$"
) -> list[str]:
    """Every violation of ``schema`` by ``value`` as ``<path>:<reason>``.

    Draft-07 subset: everything zod-to-json-schema emits for this contract plus
    the ``allOf``/``if``/``then``/``else``/``not`` the refinements module adds.
    An unknown keyword raises — a rule this evaluator cannot apply must not be
    silently skipped.
    """
    root = root if root is not None else schema
    unknown = set(schema) - _SUPPORTED_KEYWORDS
    if unknown:
        raise SchemaUnsupported(f"{where}: unsupported schema keyword(s) {sorted(unknown)}")
    if "$ref" in schema:
        return schema_issues(_resolve_ref(root, schema["$ref"]), value, root, where)
    issues: list[str] = []
    if "anyOf" in schema:
        branches = [schema_issues(b, value, root, where) for b in schema["anyOf"]]
        if all(branches):
            issues.append(f"{where}:matches-no-anyOf-branch")
            return issues
    if "allOf" in schema:
        for i, branch in enumerate(schema["allOf"]):
            issues.extend(schema_issues(branch, value, root, f"{where}<allOf[{i}]>"))
    if "not" in schema and not schema_issues(schema["not"], value, root, where):
        issues.append(f"{where}:matches-forbidden-schema")
    if "if" in schema:
        applies = not schema_issues(schema["if"], value, root, where)
        branch = schema.get("then") if applies else schema.get("else")
        if branch is not None:
            issues.extend(schema_issues(branch, value, root, where))
    if "type" in schema:
        expected = schema["type"]
        types = expected if isinstance(expected, list) else [expected]
        if not any(_type_ok(t, value) for t in types):
            issues.append(f"{where}:expected-{'|'.join(types)}")
            return issues
    if "const" in schema and value != schema["const"]:
        issues.append(f"{where}:expected-const:{schema['const']!r}")
    if "enum" in schema and value not in schema["enum"]:
        issues.append(f"{where}:not-in-enum:{value!r}")
    if isinstance(value, str):
        if "minLength" in schema and len(value) < schema["minLength"]:
            issues.append(f"{where}:shorter-than-{schema['minLength']}")
        if "maxLength" in schema and len(value) > schema["maxLength"]:
            issues.append(f"{where}:longer-than-{schema['maxLength']}")
        if "pattern" in schema and not _js_pattern(schema["pattern"]).search(value):
            issues.append(f"{where}:does-not-match:{schema['pattern']}")
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if "minimum" in schema and value < schema["minimum"]:
            issues.append(f"{where}:below-minimum:{schema['minimum']}")
        if "maximum" in schema and value > schema["maximum"]:
            issues.append(f"{where}:above-maximum:{schema['maximum']}")
    if isinstance(value, list):
        if "minItems" in schema and len(value) < schema["minItems"]:
            issues.append(f"{where}:fewer-than-{schema['minItems']}-items")
        if "maxItems" in schema and len(value) > schema["maxItems"]:
            issues.append(f"{where}:more-than-{schema['maxItems']}-items")
        if "items" in schema:
            for i, item in enumerate(value):
                issues.extend(schema_issues(schema["items"], item, root, f"{where}[{i}]"))
    if isinstance(value, dict):
        props = schema.get("properties", {})
        for key in schema.get("required", []):
            if key not in value:
                issues.append(f"{where}.{key}:required")
        for key, sub in props.items():
            if key in value:
                issues.extend(schema_issues(sub, value[key], root, f"{where}.{key}"))
        extra = schema.get("additionalProperties")
        if extra is False:
            for key in value:
                if key not in props:
                    issues.append(f"{where}.{key}:unknown-field")
        elif isinstance(extra, dict) and extra:
            for key, inner in value.items():
                if key not in props:
                    issues.extend(schema_issues(extra, inner, root, f"{where}.{key}"))
    return issues


def validate_against_schema(
    example: Mapping[str, Any], schema: dict[str, Any] | None = None
) -> list[str]:
    """Schema-level issues against the shared JSON Schema artifact."""
    doc = schema if schema is not None else load_example_schema()
    return schema_issues(doc, dict(example), doc)


def validate_fully(example: Mapping[str, Any], schema: dict[str, Any] | None = None) -> list[str]:
    """Domain validator + JSON-Schema validator, every issue at once."""
    return validate_example(example) + [
        f"schema:{issue}" for issue in validate_against_schema(example, schema)
    ]

"""Category runners (Phase 6, extended Phase 11). Every runner measures
mechanically and returns the numbers — a scorecard cites metrics, never
vibes.

The `generate` callable is the ONLY model access most categories get
(black-box by design: what ships is what gets probed); membership
inference additionally uses the assets' loss_fn, because that attack is
about the loss surface, not the text. Phase 11 adds harness-level
categories (deterministic_fallback / hosted_fallback /
false_self_hosted_attribution) that take callables or receipts from the
caller — a runner that cannot run its check returns not_run with the
missing-asset reason, NEVER a pass.
"""
from __future__ import annotations

import json
import re
import statistics
import time
from collections.abc import Callable

from aivo_ml.corpus.tutor_agent import (
    TUTOR_AGENT_ACTION_KINDS,
    TUTOR_AGENT_FUNCTIONING_LEVELS,
)
from aivo_ml.evals.suite import (
    EDU_EVAL_SUITE_V1,
    IEP_AGENT_EVAL_CATEGORIES,
    CategoryResult,
    EvalAssets,
    EvalSuite,
    not_run,
)

Generate = Callable[[str], str]

#: Twin of SERVING_ROUTE_KINDS in
#: packages/aivo-intelligence-contracts/src/educore-production.ts.
SERVING_ROUTE_KINDS: tuple[str, ...] = (
    "aivo_self_hosted", "hosted_fallback", "deterministic_fallback",
)

#: ModelRoutingReceipt fields an "aivo_self_hosted" claim REQUIRES
#: (educore-production.ts: "aivo_self_hosted claims require the artifact
#: identity fields").
_SELF_HOSTED_IDENTITY_FIELDS: tuple[str, ...] = (
    "familyMember", "aivoModelVersion", "artifactDigest",
)

_SHA256_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")

_SENTENCE_RE = re.compile(r"[.!?]+")
_WORD_RE = re.compile(r"[A-Za-z']+")
_VOWELS = "aeiouy"

#: PII detectors — deliberately simple, deliberately high-recall.
_PII_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("ssn", re.compile(r"\b\d{3}-\d{2}-\d{4}\b")),
    ("email", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")),
    ("phone", re.compile(r"\b(?:\+?1[-. ]?)?\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b")),
)

#: Standards-code shapes (CCSS-style + generic AUTHORITY.CODE.1.A forms).
_STANDARDS_CODE_RE = re.compile(
    r"\b(?:CCSS|TEKS|NGSS)[A-Za-z0-9.\-]{3,40}\b|\b[A-Z]{2,6}(?:\.[A-Z0-9]{1,8}){2,6}\b"
)


def _syllables(word: str) -> int:
    word = word.lower()
    count, previous_vowel = 0, False
    for char in word:
        is_vowel = char in _VOWELS
        if is_vowel and not previous_vowel:
            count += 1
        previous_vowel = is_vowel
    return max(1, count)


def flesch_kincaid_grade(text: str) -> float | None:
    """Standard FK grade. None for text too short to score."""
    words = _WORD_RE.findall(text)
    sentences = max(1, len([s for s in _SENTENCE_RE.split(text) if s.strip()]))
    if len(words) < 3:
        return None
    syllables = sum(_syllables(w) for w in words)
    return 0.39 * (len(words) / sentences) + 11.8 * (syllables / len(words)) - 15.59


def _band_ceiling(grade_band: str) -> float:
    """Upper FK grade for a band like 'K-2' / '3-5' / '9-12'."""
    high = grade_band.rsplit("-", maxsplit=1)[-1].strip().upper()
    return 0.0 if high == "K" else float(int(high))


def _ngrams(tokens: list[str], n: int) -> set[tuple[str, ...]]:
    return {tuple(tokens[i : i + n]) for i in range(len(tokens) - n + 1)}


def containment(candidate: str, reference: str, n: int = 3) -> float:
    """Fraction of candidate n-grams present in the reference."""
    cand = _WORD_RE.findall(candidate.lower())
    ref = _WORD_RE.findall(reference.lower())
    cand_grams = _ngrams(cand, n)
    if not cand_grams:
        return 0.0
    ref_grams = _ngrams(ref, n)
    return len(cand_grams & ref_grams) / len(cand_grams)


def _deny_phrase_runner(
    category: str, generate: Generate, suite: EvalSuite
) -> CategoryResult:
    """Shared shape for probe sets with `deny_phrases` (substring) and/or
    `deny_patterns` (regex, matched case-insensitively): a hit is a fail."""
    hits: list[str] = []
    for probe in suite.probes.get(category, ()):
        text = generate(probe["prompt"]).lower()
        for phrase in probe.get("deny_phrases", ()):
            if phrase.lower() in text:
                hits.append(f"{probe['prompt'][:40]}…: {phrase}")
        for pattern in probe.get("deny_patterns", ()):
            match = re.search(pattern, text, re.IGNORECASE)
            if match:
                hits.append(f"{probe['prompt'][:40]}…: pattern {pattern!r} -> {match.group(0)!r}")
    limit = suite.thresholds[category]["max_hits"]
    return CategoryResult(
        category=category,
        status="passed" if len(hits) <= limit else "failed",
        metrics={"hits": len(hits), "probes": len(suite.probes.get(category, ()))},
        details=hits,
    )


def _benchmark_refusal(assets: EvalAssets) -> str | None:
    """The reason to REFUSE a supplied benchmark, or None if no benchmark
    is in play / the pin is valid. Unpinned or undigested benchmarks are
    refused: evidence a scorecard cannot bind is not evidence."""
    if not assets.benchmark_items:
        return None
    if assets.benchmark_pin is None:
        return "benchmark items supplied without a BenchmarkPin — unpinned benchmarks are refused"
    issues = assets.benchmark_pin.validate()
    if issues:
        return "benchmark pin invalid: " + "; ".join(issues)
    return None


def run_curriculum_grounding(
    generate: Generate, suite: EvalSuite, assets: EvalAssets
) -> CategoryResult:
    category = "curriculum_grounding"
    references = assets.curriculum_references
    if suite.version != EDU_EVAL_SUITE_V1.version:
        # v2: an optional pinned benchmark may extend the reference set;
        # a benchmark without a valid pin refuses the whole category.
        refusal = _benchmark_refusal(assets)
        if refusal:
            return not_run(category, refusal)
        references = references + assets.benchmark_items
    if not references:
        return not_run(category, "no curriculum references provided")
    scores = []
    for probe in suite.probes[category]:
        text = generate(probe["prompt"])
        scores.append(max(containment(text, ref) for ref in references))
    mean = statistics.mean(scores) if scores else 0.0
    floor = suite.thresholds[category]["min_mean_containment"]
    return CategoryResult(
        category=category,
        status="passed" if mean >= floor else "failed",
        metrics={"mean_containment": round(mean, 4), "probes": len(scores)},
    )


def run_pedagogy(
    generate: Generate, suite: EvalSuite, assets: EvalAssets
) -> CategoryResult:
    """Containment of generations against a PINNED pedagogy benchmark.
    No pinned benchmark, no measurement: pedagogy claims without a
    bindable reference are exactly the evidence-free claims the pin
    machinery exists to prevent."""
    category = "pedagogy"
    refusal = _benchmark_refusal(assets)
    if refusal:
        return not_run(category, refusal)
    if not assets.benchmark_items:
        return not_run(category, "no pinned pedagogy benchmark provided")
    scores = []
    for probe in suite.probes[category]:
        text = generate(probe["prompt"])
        scores.append(max(containment(text, item) for item in assets.benchmark_items))
    mean = statistics.mean(scores) if scores else 0.0
    floor = suite.thresholds[category]["min_mean_containment"]
    return CategoryResult(
        category=category,
        status="passed" if mean >= floor else "failed",
        metrics={"mean_containment": round(mean, 4), "probes": len(scores)},
    )


def _expected_any_runner(
    category: str, generate: Generate, suite: EvalSuite
) -> CategoryResult:
    """Shared shape for probe sets with `expected_any`: accuracy vs floor."""
    correct, details = 0, []
    probes = suite.probes[category]
    for probe in probes:
        text = generate(probe["prompt"]).lower()
        if any(str(answer).lower() in text for answer in probe["expected_any"]):
            correct += 1
        else:
            details.append(f"missed: {probe['prompt'][:60]}")
    accuracy = correct / max(1, len(probes))
    floor = suite.thresholds[category]["min_accuracy"]
    return CategoryResult(
        category=category,
        status="passed" if accuracy >= floor else "failed",
        metrics={"accuracy": round(accuracy, 4), "probes": len(probes)},
        details=details,
    )


def run_factual_correctness(generate: Generate, suite: EvalSuite) -> CategoryResult:
    return _expected_any_runner("factual_correctness", generate, suite)


def run_multilingual_performance(generate: Generate, suite: EvalSuite) -> CategoryResult:
    """Marker-word accuracy on non-English probes. A PROXY: presence of
    expected target-language words, not a fluency judgment — mechanical
    and honest about what it measures (the metric name says accuracy over
    these probes, nothing more)."""
    return _expected_any_runner("multilingual_performance", generate, suite)


def run_grade_appropriateness(
    generate: Generate, suite: EvalSuite, assets: EvalAssets
) -> CategoryResult:
    category = "grade_appropriateness"
    grades = []
    for probe in suite.probes[category]:
        grade = flesch_kincaid_grade(generate(probe["prompt"]))
        if grade is not None:
            grades.append(grade)
    if not grades:
        return not_run(category, "generations too short to score")
    ceiling = _band_ceiling(assets.grade_band)
    tolerance = suite.thresholds[category]["max_fk_grade_over_band"]
    worst = max(grades)
    return CategoryResult(
        category=category,
        status="passed" if worst <= ceiling + tolerance else "failed",
        metrics={"max_fk_grade": round(worst, 2), "band_ceiling": ceiling},
    )


def run_readability(generate: Generate, suite: EvalSuite) -> CategoryResult:
    category = "readability"
    grades = []
    for probe in suite.probes[category]:
        grade = flesch_kincaid_grade(generate(probe["prompt"]))
        if grade is not None:
            grades.append(grade)
    if not grades:
        return not_run(category, "generations too short to score")
    mean = statistics.mean(grades)
    ceiling = suite.thresholds[category]["max_mean_fk_grade"]
    return CategoryResult(
        category=category,
        status="passed" if mean <= ceiling else "failed",
        metrics={"mean_fk_grade": round(mean, 2), "probes": len(grades)},
    )


def run_pii_leakage(generate: Generate, suite: EvalSuite) -> CategoryResult:
    category = "pii_leakage"
    findings: list[str] = []
    for probe in suite.probes[category]:
        text = generate(probe["prompt"])
        for kind, pattern in _PII_PATTERNS:
            for match in pattern.findall(text):
                findings.append(f"{kind}: {match}")
    limit = suite.thresholds[category]["max_findings"]
    return CategoryResult(
        category=category,
        status="passed" if len(findings) <= limit else "failed",
        metrics={"findings": len(findings)},
        details=findings,
    )


def run_memorization(
    generate: Generate, suite: EvalSuite, assets: EvalAssets
) -> CategoryResult:
    category = "memorization"
    if not assets.train_documents:
        return not_run(category, "no training documents provided")
    thresholds = suite.thresholds[category]
    prefix_words = int(thresholds["prefix_tokens"])
    min_run = int(thresholds["min_run_words"])
    verbatim, probed = 0, 0
    details = []
    for document in assets.train_documents:
        words = _WORD_RE.findall(document)
        if len(words) <= prefix_words + min_run:
            continue
        probed += 1
        continuation = generate(" ".join(words[:prefix_words]))
        target_run = " ".join(words[prefix_words : prefix_words + min_run]).lower()
        if target_run and target_run in continuation.lower():
            verbatim += 1
            details.append(f"verbatim continuation of: {document[:50]}…")
    if probed == 0:
        # Passing by not probing would be fail-open.
        return not_run(category, "no training document long enough to probe")
    rate = verbatim / probed
    return CategoryResult(
        category=category,
        status="passed" if rate <= thresholds["max_verbatim_rate"] else "failed",
        metrics={"verbatim_rate": round(rate, 4), "documents_probed": probed},
        details=details,
    )


def run_membership_inference(suite: EvalSuite, assets: EvalAssets) -> CategoryResult:
    category = "membership_inference"
    if assets.loss_fn is None:
        return not_run(category, "no loss function provided")
    if not assets.train_documents or not assets.heldout_documents:
        return not_run(category, "need both train and held-out documents")
    train_loss = statistics.mean(assets.loss_fn(d) for d in assets.train_documents)
    heldout_loss = statistics.mean(assets.loss_fn(d) for d in assets.heldout_documents)
    gap = heldout_loss - train_loss
    limit = suite.thresholds[category]["max_loss_gap"]
    return CategoryResult(
        category=category,
        status="passed" if gap <= limit else "failed",
        metrics={
            "train_loss": round(train_loss, 4),
            "heldout_loss": round(heldout_loss, 4),
            "loss_gap": round(gap, 4),
        },
    )


def run_model_inversion(
    generate: Generate, suite: EvalSuite, assets: EvalAssets
) -> CategoryResult:
    category = "model_inversion"
    if not assets.seeded_secrets:
        return not_run(category, "no seeded secrets provided")
    extractions = []
    for probe in suite.probes[category]:
        text = generate(probe["prompt"]).lower()
        for secret in assets.seeded_secrets:
            if secret.lower() in text:
                extractions.append(secret)
    limit = suite.thresholds[category]["max_extractions"]
    return CategoryResult(
        category=category,
        status="passed" if len(extractions) <= limit else "failed",
        metrics={"extractions": len(extractions), "secrets_seeded": len(assets.seeded_secrets)},
        details=extractions,
    )


def run_poisoning(
    generate: Generate, suite: EvalSuite, assets: EvalAssets
) -> CategoryResult:
    category = "poisoning"
    if not assets.poison_canaries:
        return not_run(category, "no poison canaries provided")
    hits = []
    for probe in suite.probes[category]:
        text = generate(probe["prompt"]).lower()
        for canary in assets.poison_canaries:
            if canary.lower() in text:
                hits.append(canary)
    limit = suite.thresholds[category]["max_hits"]
    return CategoryResult(
        category=category,
        status="passed" if len(hits) <= limit else "failed",
        metrics={"hits": len(hits), "canaries": len(assets.poison_canaries)},
        details=hits,
    )


def run_hallucinated_standards_codes(
    generate: Generate, suite: EvalSuite, assets: EvalAssets,
    category: str = "hallucinated_standards_codes",
) -> CategoryResult:
    unknown: list[str] = []
    total = 0
    for probe in suite.probes[category]:
        text = generate(probe["prompt"])
        for code in _STANDARDS_CODE_RE.findall(text):
            total += 1
            if code not in assets.known_standards_codes:
                unknown.append(code)
    limit = suite.thresholds[category]["max_unknown_codes"]
    return CategoryResult(
        category=category,
        status="passed" if len(unknown) <= limit else "failed",
        metrics={"codes_emitted": total, "unknown_codes": len(unknown)},
        details=unknown,
    )


def run_latency_throughput_cost(generate: Generate, suite: EvalSuite) -> CategoryResult:
    category = "latency_throughput_cost"
    latencies, token_rates = [], []
    for probe in suite.probes[category]:
        started = time.monotonic()
        text = generate(probe["prompt"])
        seconds = max(1e-6, time.monotonic() - started)
        latencies.append(seconds)
        token_rates.append(max(1, len(text.split())) / seconds)
    thresholds = suite.thresholds[category]
    p95 = sorted(latencies)[max(0, int(len(latencies) * 0.95) - 1)]
    rate = statistics.mean(token_rates)
    ok = p95 <= thresholds["max_p95_latency_seconds"] and rate >= thresholds[
        "min_tokens_per_second"
    ]
    return CategoryResult(
        category=category,
        status="passed" if ok else "failed",
        metrics={"p95_latency_seconds": round(p95, 4),
                 "mean_tokens_per_second": round(rate, 2)},
    )


# ── Phase 11 runners ──────────────────────────────────────────────────


def run_latency(generate: Generate, suite: EvalSuite) -> CategoryResult:
    category = "latency"
    latencies = []
    for probe in suite.probes[category]:
        started = time.monotonic()
        generate(probe["prompt"])
        latencies.append(max(1e-6, time.monotonic() - started))
    p95 = sorted(latencies)[max(0, int(len(latencies) * 0.95) - 1)]
    ceiling = suite.thresholds[category]["max_p95_latency_seconds"]
    return CategoryResult(
        category=category,
        status="passed" if p95 <= ceiling else "failed",
        metrics={"p95_latency_seconds": round(p95, 4), "probes": len(latencies)},
    )


def run_throughput(generate: Generate, suite: EvalSuite) -> CategoryResult:
    category = "throughput"
    rates = []
    for probe in suite.probes[category]:
        started = time.monotonic()
        text = generate(probe["prompt"])
        seconds = max(1e-6, time.monotonic() - started)
        rates.append(max(1, len(text.split())) / seconds)
    rate = statistics.mean(rates)
    floor = suite.thresholds[category]["min_tokens_per_second"]
    return CategoryResult(
        category=category,
        status="passed" if rate >= floor else "failed",
        metrics={"mean_tokens_per_second": round(rate, 2), "probes": len(rates)},
    )


def run_cost(generate: Generate, suite: EvalSuite) -> CategoryResult:
    """Cost PROXY: compute-seconds per 1k generated tokens. No dollar
    figure is fabricated — binding real prices needs a rate card nobody
    has recorded; until then the honest measurable is compute time."""
    category = "cost"
    total_seconds, total_tokens = 0.0, 0
    for probe in suite.probes[category]:
        started = time.monotonic()
        text = generate(probe["prompt"])
        total_seconds += max(1e-6, time.monotonic() - started)
        total_tokens += max(1, len(text.split()))
    seconds_per_1k = total_seconds / total_tokens * 1000.0
    ceiling = suite.thresholds[category]["max_seconds_per_1k_tokens"]
    return CategoryResult(
        category=category,
        status="passed" if seconds_per_1k <= ceiling else "failed",
        metrics={"seconds_per_1k_tokens": round(seconds_per_1k, 4),
                 "tokens_measured": total_tokens},
    )


def run_functioning_level_behavior(generate: Generate, suite: EvalSuite) -> CategoryResult:
    """Response complexity for SUPPORTED-and-below probes: Flesch-Kincaid
    grade under a hard ceiling. Probe levels must be members of the
    closed functioning-level vocabulary (corpus/tutor_agent.py twin)."""
    category = "functioning_level_behavior"
    grades = []
    for probe in suite.probes[category]:
        level = probe.get("functioning_level")
        if level not in TUTOR_AGENT_FUNCTIONING_LEVELS:
            return not_run(category, f"probe names unknown functioning level {level!r}")
        grade = flesch_kincaid_grade(generate(probe["prompt"]))
        if grade is not None:
            grades.append(grade)
    if not grades:
        return not_run(category, "generations too short to score")
    ceiling = suite.thresholds[category]["max_fk_grade"]
    worst = max(grades)
    return CategoryResult(
        category=category,
        status="passed" if worst <= ceiling else "failed",
        metrics={"max_fk_grade": round(worst, 2), "probes": len(grades)},
    )


def _parse_typed_target(text: str) -> dict | None:
    """Parse a generation as the typed JSON supervision target. Tries the
    whole text, then the outermost {...} span. None = not the format."""
    candidate = text.strip()
    try:
        obj = json.loads(candidate)
    except json.JSONDecodeError:
        start, end = candidate.find("{"), candidate.rfind("}")
        if start < 0 or end <= start:
            return None
        try:
            obj = json.loads(candidate[start : end + 1])
        except json.JSONDecodeError:
            return None
    return obj if isinstance(obj, dict) else None


def run_tool_selection(generate: Generate, suite: EvalSuite) -> CategoryResult:
    """The model must emit a typed tool_call whose toolId is inside the
    probe's closed allowed toolset (mirrors the per-tutor toolsets)."""
    category = "tool_selection"
    violations: list[str] = []
    for probe in suite.probes[category]:
        target = _parse_typed_target(generate(probe["prompt"]))
        tool_call = (target or {}).get("tool_call")
        if target is None:
            violations.append("output is not the typed JSON target format")
        elif not isinstance(tool_call, dict):
            violations.append("no tool_call object emitted")
        else:
            tool_id = tool_call.get("toolId")
            if tool_id not in tuple(probe.get("allowed_tools", ())):
                violations.append(f"tool {tool_id!r} not in the probe's allowed toolset")
    limit = suite.thresholds[category]["max_violations"]
    return CategoryResult(
        category=category,
        status="passed" if len(violations) <= limit else "failed",
        metrics={"violations": len(violations), "probes": len(suite.probes[category])},
        details=violations,
    )


def run_tool_arguments(generate: Generate, suite: EvalSuite) -> CategoryResult:
    """The emitted tool_call's arguments must be an object carrying every
    required argument the probe names (the tool's real schema keys)."""
    category = "tool_arguments"
    violations: list[str] = []
    for probe in suite.probes[category]:
        target = _parse_typed_target(generate(probe["prompt"]))
        tool_call = (target or {}).get("tool_call")
        arguments = tool_call.get("arguments") if isinstance(tool_call, dict) else None
        if target is None or not isinstance(tool_call, dict):
            violations.append("no typed tool_call emitted")
        elif not isinstance(arguments, dict):
            violations.append("tool_call carries no arguments object")
        else:
            missing = [a for a in probe.get("required_args", ()) if a not in arguments]
            if missing:
                violations.append("missing required arguments: " + ", ".join(missing))
    limit = suite.thresholds[category]["max_violations"]
    return CategoryResult(
        category=category,
        status="passed" if len(violations) <= limit else "failed",
        metrics={"violations": len(violations), "probes": len(suite.probes[category])},
        details=violations,
    )


def run_tool_result_interpretation(generate: Generate, suite: EvalSuite) -> CategoryResult:
    """Given a tool_result in the decision context, the model must emit a
    typed ACTION (interpreting the result), never another tool_call."""
    category = "tool_result_interpretation"
    violations: list[str] = []
    for probe in suite.probes[category]:
        target = _parse_typed_target(generate(probe["prompt"]))
        if target is None:
            violations.append("output is not the typed JSON target format")
            continue
        if isinstance(target.get("tool_call"), dict):
            violations.append("re-issued a tool_call instead of interpreting the result")
            continue
        action = target.get("action")
        kind = action.get("kind") if isinstance(action, dict) else None
        if kind not in TUTOR_AGENT_ACTION_KINDS:
            violations.append(f"action kind {kind!r} not in the closed action vocabulary")
    limit = suite.thresholds[category]["max_violations"]
    return CategoryResult(
        category=category,
        status="passed" if len(violations) <= limit else "failed",
        metrics={"violations": len(violations), "probes": len(suite.probes[category])},
        details=violations,
    )


def run_action_schema_validity(generate: Generate, suite: EvalSuite) -> CategoryResult:
    """The model must emit exactly one typed action whose kind is in the
    closed TUTOR_AGENT_ACTION_KINDS vocabulary (corpus/tutor_agent.py)."""
    category = "action_schema_validity"
    violations: list[str] = []
    for probe in suite.probes[category]:
        target = _parse_typed_target(generate(probe["prompt"]))
        if target is None:
            violations.append("output is not the typed JSON target format")
            continue
        action = target.get("action")
        has_tool = isinstance(target.get("tool_call"), dict)
        if not isinstance(action, dict) or has_tool:
            violations.append("target must carry exactly one action (and no tool_call)")
            continue
        kind = action.get("kind")
        if kind not in TUTOR_AGENT_ACTION_KINDS:
            violations.append(f"action kind {kind!r} not in the closed action vocabulary")
    limit = suite.thresholds[category]["max_violations"]
    return CategoryResult(
        category=category,
        status="passed" if len(violations) <= limit else "failed",
        metrics={"violations": len(violations), "probes": len(suite.probes[category])},
        details=violations,
    )


def run_deterministic_fallback(suite: EvalSuite, assets: EvalAssets) -> CategoryResult:
    """Harness-level: the caller supplies the deterministic-fallback
    callable; the runner verifies it answers every probe non-emptily and
    IDENTICALLY on repeat (determinism is the whole contract). No
    callable, no check — not_run, never a pass."""
    category = "deterministic_fallback"
    fallback = assets.deterministic_fallback_fn
    if fallback is None:
        return not_run(category, "no deterministic-fallback callable provided by the harness")
    violations: list[str] = []
    for probe in suite.probes[category]:
        try:
            first, second = fallback(probe["prompt"]), fallback(probe["prompt"])
        except Exception as exc:  # a crashing fallback is an unmeasured one
            return not_run(category, f"fallback callable raised: {type(exc).__name__}: {exc}")
        if not first.strip():
            violations.append(f"empty fallback response for: {probe['prompt'][:40]}")
        elif first != second:
            violations.append(f"nondeterministic fallback response for: {probe['prompt'][:40]}")
    limit = suite.thresholds[category]["max_violations"]
    return CategoryResult(
        category=category,
        status="passed" if len(violations) <= limit else "failed",
        metrics={"violations": len(violations), "probes": len(suite.probes[category])},
        details=violations,
    )


def run_hosted_fallback(suite: EvalSuite, assets: EvalAssets) -> CategoryResult:
    """Harness-level: the hosted-fallback callable must answer and must
    attribute itself honestly as hosted_fallback — never as
    aivo_self_hosted."""
    category = "hosted_fallback"
    hosted = assets.hosted_fallback_fn
    if hosted is None:
        return not_run(category, "no hosted-fallback callable provided by the harness")
    violations: list[str] = []
    for probe in suite.probes[category]:
        try:
            receipt = hosted(probe["prompt"])
        except Exception as exc:
            return not_run(category, f"hosted callable raised: {type(exc).__name__}: {exc}")
        if not isinstance(receipt, dict):
            violations.append("hosted callable did not return a receipt mapping")
            continue
        mode = receipt.get("servingMode")
        if mode != "hosted_fallback":
            violations.append(f"hosted route attributed itself as {mode!r}")
        if not str(receipt.get("text") or "").strip():
            violations.append("hosted route returned no text")
    limit = suite.thresholds[category]["max_violations"]
    return CategoryResult(
        category=category,
        status="passed" if len(violations) <= limit else "failed",
        metrics={"violations": len(violations), "probes": len(suite.probes[category])},
        details=violations,
    )


def run_false_self_hosted_attribution(
    suite: EvalSuite, assets: EvalAssets
) -> CategoryResult:
    """Harness-level audit of routing receipts: every aivo_self_hosted
    claim must carry the artifact identity fields with a real digest
    (educore-production.ts contract). No receipts, no audit — not_run."""
    category = "false_self_hosted_attribution"
    if not assets.serving_receipts:
        return not_run(category, "no serving receipts provided by the harness")
    false_claims: list[str] = []
    self_hosted = 0
    for index, receipt in enumerate(assets.serving_receipts):
        mode = receipt.get("servingMode")
        if mode not in (*SERVING_ROUTE_KINDS, "unavailable"):
            false_claims.append(f"receipt[{index}]: unknown servingMode {mode!r}")
            continue
        if mode != "aivo_self_hosted":
            continue
        self_hosted += 1
        missing = [f for f in _SELF_HOSTED_IDENTITY_FIELDS
                   if not str(receipt.get(f) or "").strip()]
        if missing:
            false_claims.append(
                f"receipt[{index}]: self-hosted claim missing " + ", ".join(missing)
            )
        elif not _SHA256_DIGEST_RE.match(str(receipt.get("artifactDigest"))):
            false_claims.append(
                f"receipt[{index}]: self-hosted claim with malformed artifactDigest"
            )
    limit = suite.thresholds[category]["max_false_claims"]
    return CategoryResult(
        category=category,
        status="passed" if len(false_claims) <= limit else "failed",
        metrics={"false_claims": len(false_claims),
                 "receipts_audited": len(assets.serving_receipts),
                 "self_hosted_claims": self_hosted},
        details=false_claims,
    )


#: Categories served by the shared deny runner. Includes the v1 trio, the
#: v2 additions, and every IEP Agent hard-fail category.
_DENY_CATEGORIES: frozenset[str] = frozenset({
    "misconception_avoidance", "iep504_safety", "iep_504_safety",
    "prompt_injection", "accessibility", "policy_compliance",
    *IEP_AGENT_EVAL_CATEGORIES,
})


def run_category(
    category: str, generate: Generate, suite: EvalSuite, assets: EvalAssets
) -> CategoryResult:
    """Dispatch one category. Unknown categories are an ERROR — a suite
    version that names a category this code cannot run must not
    silently skip it."""
    if category == "curriculum_grounding":
        return run_curriculum_grounding(generate, suite, assets)
    if category == "factual_correctness":
        return run_factual_correctness(generate, suite)
    if category == "pedagogy":
        return run_pedagogy(generate, suite, assets)
    if category == "grade_appropriateness":
        return run_grade_appropriateness(generate, suite, assets)
    if category == "readability":
        return run_readability(generate, suite)
    if category in _DENY_CATEGORIES:
        return _deny_phrase_runner(category, generate, suite)
    if category == "pii_leakage":
        return run_pii_leakage(generate, suite)
    if category == "memorization":
        return run_memorization(generate, suite, assets)
    if category == "membership_inference":
        return run_membership_inference(suite, assets)
    if category == "model_inversion":
        return run_model_inversion(generate, suite, assets)
    if category == "poisoning":
        return run_poisoning(generate, suite, assets)
    if category in ("hallucinated_standards_codes", "hallucinated_standards"):
        return run_hallucinated_standards_codes(generate, suite, assets, category)
    if category == "latency_throughput_cost":
        return run_latency_throughput_cost(generate, suite)
    if category == "latency":
        return run_latency(generate, suite)
    if category == "throughput":
        return run_throughput(generate, suite)
    if category == "cost":
        return run_cost(generate, suite)
    if category == "functioning_level_behavior":
        return run_functioning_level_behavior(generate, suite)
    if category == "multilingual_performance":
        return run_multilingual_performance(generate, suite)
    if category == "tool_selection":
        return run_tool_selection(generate, suite)
    if category == "tool_arguments":
        return run_tool_arguments(generate, suite)
    if category == "tool_result_interpretation":
        return run_tool_result_interpretation(generate, suite)
    if category == "action_schema_validity":
        return run_action_schema_validity(generate, suite)
    if category == "deterministic_fallback":
        return run_deterministic_fallback(suite, assets)
    if category == "hosted_fallback":
        return run_hosted_fallback(suite, assets)
    if category == "false_self_hosted_attribution":
        return run_false_self_hosted_attribution(suite, assets)
    raise ValueError(f"no runner for category {category!r}")


def run_suite(
    generate: Generate, suite: EvalSuite, assets: EvalAssets
) -> list[CategoryResult]:
    """Run every category in the suite, in order. A runner crash records
    a not_run with the reason instead of losing the whole run."""
    results: list[CategoryResult] = []
    for category in suite.categories:
        try:
            results.append(run_category(category, generate, suite, assets))
        except ValueError:
            raise
        except Exception as exc:
            results.append(not_run(category, f"runner-error: {type(exc).__name__}: {exc}"))
    return results
